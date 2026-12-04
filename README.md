# n8n GA4 backfill to BigQuery

Import an n8n workflow to load 13 aggregate Google Analytics Data API reports into BigQuery. Use a manual run for historical reports or a scheduled run to refresh a daily snapshot.

GA4 Data API reports contain dimensions and metrics at the requested grain. They cannot reconstruct historical native `events_YYYYMMDD` exports, event sequences, or nested event parameters. Use [Bigquery-GA4-Queries](https://github.com/aliasoblomov/Bigquery-GA4-Queries) to analyze raw GA4 exports. [Backfill-GA4-to-BigQuery](https://github.com/aliasoblomov/Backfill-GA4-to-BigQuery) provides a Python and notebook route for aggregate reporting. Google also offers a [managed transfer for supported aggregate reports](https://docs.cloud.google.com/bigquery/docs/google-analytics-4-transfer).

## Setup

1. Enable the Google Analytics Data API and BigQuery API. Create a BigQuery dataset for reports. Grant the Analytics identity read access to the GA4 property. Grant the BigQuery identity BigQuery Job User on the job project and BigQuery Data Editor on the destination dataset.
2. In n8n, use **Import from File** and select a workflow.

   | Workflow | Dates to configure | Example destination |
   |---|---|---|
   | [Historical](N8N-GA4-Backfill-Workflow.json) | Inclusive `startDate` and `endDate`; enter both | `ga4_all_metrics_data_20250101_20250131` |
   | [Daily](N8N-GA4-Backfill-Workflow-Daily-Update.json) | Leave both empty for two days ago, or use one date for a replay | `ga4_all_metrics_data_20250131` |

3. Set **Backfill Config** to the numeric GA4 property ID, BigQuery project and dataset IDs, and the property's IANA timezone. Use one property per destination dataset. Keep daily and historical table suffixes distinct.
4. Select a Google Analytics OAuth credential on each **GA4** HTTP Request node and a BigQuery credential on each **BQ** node. For self-hosted n8n, configure the OAuth callback from your n8n credential screen. The **Send a text message** node is disabled by default. To use Telegram, select its credential, set the chat ID, and enable the node.
5. Manually run one finalized date against a disposable dataset. Confirm the branch outcomes in the **Code** node, check the 13 report tables, then rerun the same date and verify row counts. Set the workflow timezone to match your property before publishing the daily workflow. The daily trigger defaults to 00:27 in the configured n8n timezone.

[Google credentials in n8n](https://docs.n8n.io/integrations/builtin/credentials/google/) · [n8n Schedule Trigger](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.scheduletrigger/) · [BigQuery IAM roles](https://docs.cloud.google.com/bigquery/docs/access-control)

## What a run writes

See the [quick reference](QUICK_REFERENCE.md), [BigQuery schema](BIGQUERY_SCHEMA_DOCUMENTATION.md), and [CSV schema reference](bigquery_schema_reference.csv) for all 13 tables. For example, after a one-day historical load:

```sql
SELECT date, sessions, purchaseRevenue
FROM `your-project.ga4_reports.ga4_all_metrics_data_20250131_20250131`;
```

Each branch validates the GA4 pages and replaces its destination in a single BigQuery statement. Rerunning the same date range writes to the same table. Empty or incomplete reports preserve the existing table. Branches publish independently. After a partial run, inspect the branch report and rerun the same date range to refresh the affected tables.

Use one non-overlapping set of historical or daily tables when analyzing a period. Distinct users and rates need a fresh report or appropriate denominators. A two-day lag reduces exposure to recent processing changes. Some reports may continue to change later.

## Customize and troubleshoot

- When editing a report, keep the HTTP request dimensions and metrics, Prepare node definition, and BigQuery columns in sync. See Google's [dimension and metric compatibility endpoint](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/checkCompatibility).
- The workflow reports GA4 thresholding, sampling and high-cardinality warnings when the API supplies those flags. It stops a branch on explicit truncation, invalid fields or conflicting row counts. The request job also has a conservative payload limit. If a historical range exceeds it, split the date range. If a single day exceeds it, reduce report cardinality or use a loader suited to larger loads.
- Review your n8n execution retention settings before running against sensitive properties. Execution data can include aggregate report rows, page URLs and transaction IDs.
- The previous workflow used positional dimension indexes. When upgrading, inspect older data for misassigned geography, first-user campaign/source, or transaction values. Import the new template and rerun affected periods after reviewing existing destination tables. Older daily shards can contain several dates under a single-date table name. Check and repair them before combining periods. BigQuery permissions for a replacement are required.

## Community Adoption

Himanshu Sharma links this repository in a walkthrough of the Analytics and BigQuery workflow and recommends it as a study example. [How to use n8n to backfill GA4 data in BigQuery](https://www.linkedin.com/pulse/how-use-n8n-backfill-ga4-data-bigquery-himanshu-sharma-9dxke)

See [contributing](CONTRIBUTING.md), the [changelog](CHANGELOG.md), and the [MIT license](LICENSE).
