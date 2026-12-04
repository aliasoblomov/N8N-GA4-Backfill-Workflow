function prepareReport(pages, report, config, daily) {
  function prepare() {
    const { dimensions, metrics, columns } = report;
    const rows = [];
    const keys = new Set();
    const warnings = new Set();
    let expected;
    for (const page of pages) {
      if (page.error) throw new Error('Google Analytics request failed. Check the report node.');
      const count = page.rowCount ?? 0;
      const pageRows = page.rows ?? [];
      if (!Number.isSafeInteger(count) || count < 0 || !Array.isArray(pageRows) ||
          (expected !== undefined && count !== expected) ||
          (count > 0 && pageRows.length === 0)) {
        throw new Error('GA4 report page was incomplete or changed during pagination.');
      }
      if (!Object.hasOwn(page, 'rowCount') && !Array.isArray(page.dimensionHeaders)) {
        throw new Error('GA4 did not return a report response.');
      }
      expected = count;
      const metadata = page.metadata ?? {};
      if (metadata.dataTruncationReasons?.length) throw new Error('GA4 reported data truncation.');
      for (const field of ['subjectToThresholding', 'dataLossFromOtherRow', 'samplingMetadatas']) {
        if (Array.isArray(metadata[field]) ? metadata[field].length : metadata[field]) warnings.add(field);
      }
      const dimensionNames = (page.dimensionHeaders ?? []).map(h => h.name);
      const metricNames = (page.metricHeaders ?? []).map(h => h.name);
      if (pageRows.length && (JSON.stringify(dimensionNames) !== JSON.stringify(dimensions) ||
          JSON.stringify(metricNames) !== JSON.stringify(metrics))) {
        throw new Error('Unexpected GA4 report headers. Check the report definition.');
      }
      for (const row of pageRows) {
        const d = row.dimensionValues?.map(value => value.value);
        const m = row.metricValues?.map(value => value.value);
        if (d?.length !== dimensions.length || m?.length !== metrics.length ||
            [...d, ...m].some(value => typeof value !== 'string')) {
          throw new Error('GA4 returned a malformed report row.');
        }
        const key = JSON.stringify(d);
        if (keys.has(key)) throw new Error('GA4 returned repeated report dimension keys.');
        keys.add(key);
        const values = [...d, ...m];
        const record = Object.fromEntries([...dimensions, ...metrics].map((name, i) => [name, values[i]]));
        const day = record.date;
        const isoDay = day.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
        const timestamp = new Date(isoDay + 'T00:00:00Z');
        if (!/^\d{8}$/.test(day) || Number.isNaN(timestamp.getTime()) ||
            timestamp.toISOString().slice(0, 10) !== isoDay ||
            isoDay < config.startDate || isoDay > config.endDate) {
          throw new Error('GA4 returned a date outside the report range or an invalid date.');
        }
        for (const [name, type] of columns) {
          if (type === 'INT64' && !/^-?\d+$/.test(record[name])) {
            throw new Error('Invalid GA4 integer metric: ' + name);
          }
          if (type === 'FLOAT64' && (!record[name].trim() || !Number.isFinite(Number(record[name])))) {
            throw new Error('Invalid GA4 numeric metric: ' + name);
          }
        }
        rows.push(record);
      }
    }
    if (expected === undefined || rows.length !== expected) {
      throw new Error('GA4 returned fewer or more rows than rowCount.');
    }
    if (!rows.length) return { status: 'empty', payload: 'Existing table preserved.' };
    const payload = JSON.stringify(rows);
    // Leave room for escaping and the rest of the jobs.insert request (10 MB).
    // UTF-16 code units times three is an upper bound on UTF-8 bytes.
    if (JSON.stringify(payload).length * 3 > 8_000_000) {
      throw new Error('Report payload exceeds the safe query-job limit. Use a smaller date range.');
    }
    const start = config.startDate.replaceAll('-', '');
    const end = config.endDate.replaceAll('-', '');
    const suffix = daily ? start : start + '_' + end;
    const target = [config.project_id, config.dataset_id, report.table + '_' + suffix].join('.');
    return {
      status: warnings.size ? 'loaded with GA4 warnings: ' + [...warnings].join(', ') : 'loaded',
      payload,
      target,
    };
  }
  try {
    return prepare();
  } catch (error) {
    return { status: 'failed', payload: error.message };
  }
}
