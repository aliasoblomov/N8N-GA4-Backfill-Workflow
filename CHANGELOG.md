# Changelog

## Unreleased · Reliable n8n report snapshots

- Replaced shared Analytics node pagination with explicit Data API request-body pagination and validated response headers, row counts, date ranges and duplicate keys.
- Switched to bound BigQuery parameters and a single atomic table replacement per report. Empty or incomplete results preserve existing tables.
- Fixed date and field alignment while keeping the 13 table schemas and naming conventions.
- Shipped inactive, credential-free workflows and a one-date daily configuration. Disabled Telegram by default and added named branch outcomes.
- Incorporated [@GiacomoGal's schema reference](https://github.com/aliasoblomov/N8N-GA4-Backfill-Workflow/pull/1) with attribution and corrections to examples and field types.
- Added workflow fixture tests and CI.

### Migration and verification

Import the replacement files, set your property timezone, confirm the date inputs, and reselect GA4 and BigQuery credentials. Validate a short date range in a new dataset. Republish the daily workflow only after reviewing the schedule. The workflows can handle reports within the BigQuery query-job payload limit. For high-cardinality reports, use smaller report windows or a loader designed for larger payloads. Branches publish independently.

Local tests validate workflow structure, report schemas, generated code, pagination guards, escaped strings and malformed results. Both templates imported into n8n 2.49.9. Historical and daily executions and an individual report failure passed in that runtime with a mock GA4 endpoint and simulated BigQuery jobs. An import on n8n 3.4.4 remains unverified because the local Docker image could not be unpacked. A live run against Google Analytics and BigQuery requires an authorized GA4 property and a disposable destination dataset.
