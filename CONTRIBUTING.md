# Contributing

Include the n8n version, workflow file, node name, expected report grain and a sanitized error or synthetic response. Remove credential references, identifying project and property values, and actual report data from exports.

Run `node scripts/sync-report-code.mjs` after updating the shared report validation and `node --test tests/*.test.mjs` to check both workflows. Verify that every modified report has a matching request, SQL schema and documentation. Preserve its table name and suffix convention. Credit original authors and include licensing information for any adapted material.

With n8n installed locally, run `node tests/n8n-smoke.mjs` to import both real templates and execute them against a loopback GA4 fixture and simulated BigQuery writes. Set `N8N_BIN` to a custom executable if needed.

Test changes against a disposable BigQuery dataset with an authorized GA4 property before enabling a schedule. Report import-only, local mock and live cloud results separately.
