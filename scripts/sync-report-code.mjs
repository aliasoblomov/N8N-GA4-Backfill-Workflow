import { readFileSync, writeFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const shared = read('scripts/prepare-report.js').trimEnd();
const boundary = '\n\n// Shared report validation\n';
const check = process.argv.includes('--check');
for (const file of ['N8N-GA4-Backfill-Workflow.json', 'N8N-GA4-Backfill-Workflow-Daily-Update.json']) {
  const original = read(file);
  const workflow = JSON.parse(original);
  for (const node of workflow.nodes.filter((item) => item.name.startsWith('Prepare - '))) {
    const definitions = node.parameters.jsCode.split(boundary)[0];
    node.parameters.jsCode = definitions + boundary + shared + [
      '',
      '',
      "const config = $('Validate Backfill Config').first().json;",
      'const pages = $input.all().map(item => item.json);',
      'return [{ json: prepareReport(pages, report, config, daily) }];',
    ].join('\n');
  }
  const expected = JSON.stringify(workflow, null, 2) + '\n';
  if (!check) writeFileSync(new URL('../' + file, import.meta.url), expected);
  else if (original !== expected) {
    console.error(file + ' has out-of-date report validation code.');
    process.exitCode = 1;
  }
}
