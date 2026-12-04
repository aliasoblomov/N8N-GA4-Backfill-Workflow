/**
 * Exercise both exported workflows in a real local n8n runtime. Only the GA4
 * endpoint and BigQuery job runner are substituted. Set N8N_BIN if needed.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const state = await mkdtemp(join(tmpdir(), 'ga4-n8n-smoke-'));
const executable = process.env.N8N_BIN || 'n8n';
const env = {
  ...process.env,
  N8N_USER_FOLDER: state,
  N8N_DIAGNOSTICS_ENABLED: 'false',
  N8N_VERSION_NOTIFICATIONS_ENABLED: 'false',
  N8N_SSRF_PROTECTION_ENABLED: 'false',
  N8N_LOG_LEVEL: 'info',
};
const templates = ['N8N-GA4-Backfill-Workflow.json', 'N8N-GA4-Backfill-Workflow-Daily-Update.json'];

function n8n(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { env });
    let text = '';
    child.stdout.on('data', chunk => { text += chunk; });
    child.stderr.on('data', chunk => { text += chunk; });
    child.on('error', reject);
    const timeout = setTimeout(() => child.kill('SIGTERM'), 90_000);
    child.on('exit', status => {
      clearTimeout(timeout);
      resolve({ status, text });
    });
  });
}

async function testWorkflow(file, failReport) {
  const daily = file.includes('-Daily');
  const offsets = new Map();
  const requestErrors = [];
  const server = createServer(async (req, res) => {
    try {
      let source = '';
      for await (const chunk of req) source += chunk;
      const body = JSON.parse(source);
      assert.equal(req.method, 'POST');
      assert.equal(body.limit, 1);
      const dimensions = body.dimensions.map(value => value.name);
      const metrics = body.metrics.map(value => value.name);
      const key = dimensions.join(',') + '/' + metrics.join(',');
      const seen = offsets.get(key) ?? [];
      const offset = Number(body.offset);
      assert.equal(offset, seen.length);
      seen.push(offset);
      offsets.set(key, seen);
      const dates = body.dateRanges[0];
      assert.equal(dates.startDate, '2025-03-01');
      assert.equal(dates.endDate, daily ? '2025-03-01' : '2025-03-02');
      res.setHeader('Content-Type', 'application/json');
      if (failReport && metrics.includes('eventValue')) {
        res.statusCode = 500;
        res.end(JSON.stringify({ error: { message: 'mock report failure' } }));
        return;
      }
      const date = (offset === 0 ? dates.startDate : dates.endDate).replaceAll('-', '');
      res.end(JSON.stringify({
        dimensionHeaders: body.dimensions,
        metricHeaders: body.metrics,
        rows: [{
          dimensionValues: dimensions.map(name => ({ value: name === 'date' ? date : "test's row " + offset })),
          metricValues: metrics.map(() => ({ value: '0' })),
        }],
        rowCount: daily && dimensions.length === 1 ? 1 : 2,
      }));
    } catch (error) {
      requestErrors.push(error.message);
      res.statusCode = 400;
      res.end();
    }
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const workflow = JSON.parse(await readFile(new URL('../' + file, import.meta.url), 'utf8'));
    workflow.id = 'maintenance-' + (daily ? 'daily' : failReport ? 'error' : 'history');
    workflow.name = workflow.id;
    for (const node of workflow.nodes) {
      if (node.type.endsWith('scheduleTrigger')) {
        node.type = 'n8n-nodes-base.manualTrigger';
        node.typeVersion = 1;
        node.parameters = {};
      }
      if (node.name === 'Backfill Config') {
        const fixture = { 'GA4 Property ID': '123', project_id: 'sample-project', startDate: '2025-03-01' };
        if (!daily) fixture.endDate = '2025-03-02';
        for (const entry of node.parameters.assignments.assignments) entry.value = fixture[entry.name] ?? entry.value;
      }
      if (node.name.startsWith('GA4 - ')) {
        node.parameters.url = 'http://127.0.0.1:' + server.address().port + '/runReport';
        node.parameters.authentication = 'none';
        delete node.parameters.nodeCredentialType;
        node.parameters.jsonBody = node.parameters.jsonBody.replace('"limit": 10000', '"limit": 1');
      }
      if (node.name.startsWith('BQ - ')) {
        const { sqlQuery, options } = node.parameters;
        node.type = 'n8n-nodes-base.set';
        node.typeVersion = 3.4;
        node.parameters = {
          assignments: { assignments: [
            { id: 'sql', name: 'sql', type: 'string', value: sqlQuery },
            ...options.queryParameters.namedParameters.map(parameter => ({
              id: parameter.name, name: parameter.name === 'payload' ? 'detail' : parameter.name,
              type: 'string', value: parameter.value,
            })),
          ] },
          options: {},
        };
      }
    }
    const input = join(state, workflow.id + '.json');
    await writeFile(input, JSON.stringify(workflow));
    const imported = await n8n(['import:workflow', '--input=' + input]);
    assert.equal(imported.status, 0, imported.text);
    const result = await n8n(['execute', '--id=' + workflow.id, '--rawOutput']);
    if (failReport) {
      assert.equal(result.status, 1, result.text.slice(-2500));
      assert.match(result.text, /1 GA4 reports failed/);
    } else {
      assert.equal(result.status, 0, result.text.slice(-2500));
      assert.match(result.text, /"failed":\s*0/);
      assert.match(result.text, /CREATE OR REPLACE TABLE `sample-project\.ga4_reports\.ga4_all_metrics_data_/);
    }
    assert.deepEqual(requestErrors, []);
    assert.equal(offsets.size, 13);
    assert.equal([...offsets.values()].flat().length, daily || failReport ? 25 : 26);
    console.log('Passed ' + workflow.id);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

try {
  for (const file of templates) {
    const input = new URL('../' + file, import.meta.url).pathname;
    const result = await n8n(['import:workflow', '--input=' + input]);
    assert.equal(result.status, 0, result.text.slice(-2500));
    assert.match(result.text, /Successfully imported 1 workflow/);
    await testWorkflow(file, false);
  }
  await testWorkflow(templates[0], true);
} finally {
  await rm(state, { recursive: true, force: true });
}
