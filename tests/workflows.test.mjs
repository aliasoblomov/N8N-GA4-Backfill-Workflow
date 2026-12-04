import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const files = ['N8N-GA4-Backfill-Workflow.json', 'N8N-GA4-Backfill-Workflow-Daily-Update.json'];
const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const readWorkflow = (file) => JSON.parse(read(file));
const cfg = { project_id: 'sample-project', dataset_id: 'reports', startDate: '2025-03-01', endDate: '2025-03-01' };

function page(rows, rowCount = rows.length, metadata = {}) {
  return {
    rowCount, metadata,
    dimensionHeaders: [{ name: 'date' }, { name: 'itemName' }],
    metricHeaders: [{ name: 'itemPurchaseQuantity' }, { name: 'itemRevenue' }],
    rows: rows.map(([name, count, value]) => ({
      dimensionValues: [{ value: '20250301' }, { value: name }],
      metricValues: [{ value: count }, { value }],
    })),
  };
}

function prepare(workflow, pages) {
  const node = workflow.nodes.find(n => n.name === 'Prepare - ga4_data_item_name');
  return runInNewContext('(function () { ' + node.parameters.jsCode + ' })()', {
    $: () => ({ first: () => ({ json: cfg }) }),
    $input: { all: () => pages.map(json => ({ json })) },
  })[0].json;
}

for (const file of files) {
  const workflow = readWorkflow(file);
  const daily = file.includes('-Daily');
  test(file + ' ships 13 credential-free report branches with consistent schemas', () => {
    const names = new Set(workflow.nodes.map(node => node.name));
    assert.equal(workflow.active, false);
    assert.equal(names.size, workflow.nodes.length);
    assert.equal(workflow.nodes.filter(node => node.name.startsWith('GA4 - ')).length, 13);
    assert.equal(workflow.nodes.filter(node => node.name.startsWith('BQ - ')).length, 13);
    for (const [source, outputs] of Object.entries(workflow.connections)) {
      assert(names.has(source));
      for (const targets of outputs.main) {
        for (const target of targets) assert(names.has(target.node));
      }
    }
    const schemas = Object.create(null);
    const schemaRows = read('bigquery_schema_reference.csv').trimEnd().split('\n').slice(1);
    for (const row of schemaRows) {
      const [table, column, kind] = row.split(',');
      (schemas[table] ??= []).push([column, kind]);
    }
    for (const node of workflow.nodes) {
      assert(!('credentials' in node));
      if (!node.name.startsWith('GA4 - ')) continue;
      const next = workflow.connections[node.name].main[0][0].node;
      const sink = workflow.connections[next].main[0][0].node;
      const prep = workflow.nodes.find(n => n.name === next);
      const bq = workflow.nodes.find(n => n.name === sink);
      const report = JSON.parse(prep.parameters.jsCode.split(';')[0].replace('const report = ', ''));
      assert.deepEqual(Object.fromEntries(report.columns), Object.fromEntries(schemas[report.table]), report.table);
      assert.equal(node.parameters.nodeCredentialType, 'googleAnalyticsOAuth2');
      assert.equal(node.parameters.options.pagination.pagination.parameters.parameters[0].type, 'body');
      assert.match(node.parameters.jsonBody, /"orderBys"/);
      assert.match(bq.parameters.sqlQuery, /CREATE OR REPLACE TABLE[\s\S]+AS\\nSELECT/);
      assert.doesNotMatch(bq.parameters.sqlQuery, /INSERT INTO/);
      assert.match(bq.parameters.sqlQuery, /JSON_QUERY_ARRAY\(@payload\)/);
    }
    assert.equal(workflow.nodes.find(node => node.name === 'Send a text message').disabled, true);
    if (daily) {
      const schedule = workflow.nodes.find(node => node.name === 'Schedule Trigger');
      assert.equal(schedule.parameters.rule.interval[0].field, 'days');
    }
  });

  test(file + ' preserves special characters, integer precision and zero across pages', () => {
    const quote = "L'équipe \\ café\nnew line";
    const result = prepare(workflow, [page([[quote, '9007199254740993', '0']], 2), page([['Two', '0', '1.25']], 2)]);
    assert.equal(result.status, 'loaded');
    assert.equal(result.target, 'sample-project.reports.ga4_data_item_name_20250301' + (daily ? '' : '_20250301'));
    assert.deepEqual(JSON.parse(result.payload), [
      { date: '20250301', itemName: quote, itemPurchaseQuantity: '9007199254740993', itemRevenue: '0' },
      { date: '20250301', itemName: 'Two', itemPurchaseQuantity: '0', itemRevenue: '1.25' },
    ]);
  });

  test(file + ' refuses empty replacement and unsafe report responses', () => {
    assert.equal(prepare(workflow, [page([])]).status, 'empty');
    assert.equal(prepare(workflow, [page([['one', '0', '0']], 2)]).status, 'failed');
    assert.equal(prepare(workflow, [page([['one', '0', '0']], 2), page([['one', '0', '0']], 2)]).status, 'failed');
    assert.equal(prepare(workflow, [page([['one', '0', '0']], 1, { dataTruncationReasons: ['test'] })]).status, 'failed');
    assert.equal(prepare(workflow, [page([['one', '0', '0']], 1, { dataLossFromOtherRow: true })]).status,
      'loaded with GA4 warnings: dataLossFromOtherRow');
    assert.equal(prepare(workflow, [page([['one', 'NaN', '0']])]).status, 'failed');
    assert.equal(prepare(workflow, [page([['x'.repeat(2_700_000), '0', '0']])]).status, 'failed');
    const invalid = page([['one', '0', '0']]);
    invalid.rows[0].dimensionValues[0].value = '20250230';
    assert.equal(prepare(workflow, [invalid]).status, 'failed');
    assert.equal(prepare(workflow, [{ error: 'API error' }]).status, 'failed');
  });
}
