# GA4 BigQuery Tables - Quick Reference

## 📊 13 Tables Available

### Traffic & Acquisition (4 tables)
| Table | Key Dimensions | Primary Use Case |
|-------|---------------|------------------|
| `ga4_data_session_channel_group` | Channel Group | Channel performance comparison |
| `ga4_data_session_source_campaign_medium` | Source, Medium, Campaign | Campaign tracking & attribution |
| `ga4_data_first_user_source_medium` | First User Source/Medium | First-touch attribution |
| `ga4_data_first_user_channel_group` | First User Channel | New user acquisition tracking |

### Geographic & Device (2 tables)
| Table | Key Dimensions | Primary Use Case |
|-------|---------------|------------------|
| `ga4_data_country_language_city` | Country, City, Language | Geographic analysis & localization |
| `ga4_data_browser_os_device` | Browser, OS, Device | Mobile vs Desktop, UX optimization |

### E-commerce (2 tables)
| Table | Key Dimensions | Primary Use Case |
|-------|---------------|------------------|
| `ga4_transaction_items` | Transaction ID, Item Name | Granular transaction analysis |
| `ga4_data_item_name` | Item Name | Product performance tracking |

### Advertising (1 table)
| Table | Key Dimensions | Primary Use Case |
|-------|---------------|------------------|
| `ga4_ads_data` | Source, Campaign | ROAS analysis, ad optimization |

### Engagement & Behavior (4 tables)
| Table | Key Dimensions | Primary Use Case |
|-------|---------------|------------------|
| `ga4_all_metrics_data` | Date only | Daily KPI dashboard |
| `ga4_event_metrics_data` | Event Name | Event volume and value |
| `ga4_page_location_data` | Page URL | Content performance |
| `ga4_landing_page_data` | Landing page path | Entry point optimization |

---

## 🎯 Common Use Cases - Which Table to Use?

| What You Need | Use This Table |
|---------------|---------------|
| Daily revenue trends | `ga4_all_metrics_data` |
| Which channels drive sales | `ga4_data_session_channel_group` |
| Campaign ROAS | `ga4_ads_data` |
| Top selling products | `ga4_data_item_name` or `ga4_transaction_items` |
| Mobile vs Desktop conversion | `ga4_data_browser_os_device` |
| Top countries by revenue | `ga4_data_country_language_city` |
| Best landing pages | `ga4_landing_page_data` |
| First-touch attribution | `ga4_data_first_user_channel_group` |
| Event volume | `ga4_event_metrics_data` |
| UTM parameter analysis | `ga4_data_session_source_campaign_medium` |

---

## Query tips

### Read one historical snapshot

```sql
SELECT date, sessions, purchaseRevenue
FROM `your-project.ga4_reports.ga4_all_metrics_data_20250101_20250131`
ORDER BY date;
```

For daily shards, filter `_TABLE_SUFFIX` and restrict it to eight digits.
Use one non-overlapping set of tables for each period. Requery GA4 at the
desired grain for distinct users or rollups of ratios.

## 📁 File Naming Convention

Historical tables use `{table_name}_{YYYYMMDD}_{YYYYMMDD}`. Daily tables use `{table_name}_{YYYYMMDD}`.

**Examples:**
- January 2025: `ga4_all_metrics_data_20250101_20250131`
- Jan-Feb 2025: `ga4_all_metrics_data_20250101_20250228`
- Full year: `ga4_all_metrics_data_20250101_20251231`

---

## Metric types

Counts are generally `INT64`. Currency values and rates use `FLOAT64`.
Money follows the property reporting currency. Report dates follow its timezone.

See the [full schema](BIGQUERY_SCHEMA_DOCUMENTATION.md) and [CSV reference](bigquery_schema_reference.csv).
