const NUMERIC_FIELDS = new Set([
  'robots_deployed',
  'budget_usd',
  'annual_savings_usd',
  'roi_percent',
  'employee_hours_saved',
]);

const DATE_FIELDS = new Set(['start_date', 'completion_date']);

const TEXT_SEARCH_FIELDS = [
  'project_id',
  'company_id',
  'project_name',
  'project_status',
  'automation_type',
  'department',
  'implementation_partner',
  'country',
  'industry',
  'ai_enabled',
  'cloud_deployment',
];

const DEFAULT_FILTERS = {
  automation_type: [],
  department: [],
  industry: [],
};

let rows = [];
let indexByInternalId = new Map();
let indexByProjectId = new Map();
let categories = {
  automation_type: [],
  department: [],
  industry: [],
};

let query = {
  search: '',
  filters: { ...DEFAULT_FILTERS },
  sorters: [],
};

let viewport = {
  scrollTop: 0,
  height: 640,
  rowHeight: 44,
  overscan: 9,
};

let activeIndexes = [];
let dirtyIndexes = true;
let lastComputeMs = 0;

let metrics = {
  baselineRows: 0,
  streamedRows: 0,
  batches: 0,
  lastBatchSize: 0,
  activeRobots: 0,
  cumulativeSavings: 0,
  lastAppliedAt: null,
};

function parseCsvLine(line) {
  const values = [];
  let current = '';
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"' && inQuotes && next === '"') {
      current += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === ',' && !inQuotes) {
      values.push(current);
      current = '';
      continue;
    }

    current += char;
  }

  values.push(current);
  return values;
}

function parseNumeric(value, fallback = 0) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }

  if (value === null || value === undefined || value === '') {
    return fallback;
  }

  const normalized = String(value).replace(/[$,%\s]/g, '').replace(/,/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeText(value) {
  return String(value ?? '').trim();
}

function escapeCsvField(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function randomRange(min, max) {
  return Math.random() * (max - min) + min;
}

function randomInteger(min, max) {
  return Math.floor(randomRange(min, max + 1));
}

function clampNumeric(value, min, max) {
  const parsed = parseNumeric(value, min);
  return Math.min(max, Math.max(min, parsed));
}

function applyLiveMetricDrift(row, existingRow) {
  const anomaly = Math.random() > 0.965;
  const savingsBase = existingRow?.annual_savings_usd ?? row.annual_savings_usd;
  const hoursBase = existingRow?.employee_hours_saved ?? row.employee_hours_saved;
  const robotsBase = existingRow?.robots_deployed ?? row.robots_deployed;
  const roiBase = existingRow?.roi_percent ?? row.roi_percent;

  row.annual_savings_usd = clampNumeric(
    savingsBase + (anomaly ? randomInteger(-250000, 420000) : randomInteger(-4500, 9500)),
    0,
    999999999999,
  );
  row.employee_hours_saved = clampNumeric(
    hoursBase + (anomaly ? randomInteger(-2500, 5200) : randomInteger(-80, 180)),
    0,
    999999999,
  );
  row.robots_deployed = clampNumeric(
    robotsBase + (anomaly ? randomInteger(-3, 5) : randomInteger(-1, 2)),
    1,
    99999,
  );
  row.roi_percent = parseFloat(clampNumeric(
    roiBase + (anomaly ? randomRange(-95, 70) : randomRange(-1.6, 2.4)),
    -100,
    10000,
  ).toFixed(2));

  return row;
}

function buildSearch(row) {
  return TEXT_SEARCH_FIELDS.map((field) => normalizeText(row[field]).toLowerCase()).join(' ');
}

function normalizeRow(rawRow, fallbackIndex = 0, existingRow = null) {
  const normalized = existingRow ? { ...existingRow } : {};

  Object.entries(rawRow).forEach(([key, value]) => {
    if (key === 'internal_uid') {
      normalized.internal_uid = normalizeText(value);
      return;
    }

    if (NUMERIC_FIELDS.has(key)) {
      normalized[key] = parseNumeric(value);
      return;
    }

    normalized[key] = normalizeText(value);
  });

  normalized.internal_uid ||= `uid-row-${fallbackIndex}`;
  normalized.project_id ||= `PRJ-${fallbackIndex}`;
  normalized.company_id ||= '';
  normalized.project_name ||= '';
  normalized.project_status ||= '';
  normalized.automation_type ||= '';
  normalized.department ||= '';
  normalized.implementation_partner ||= '';
  normalized.country ||= '';
  normalized.industry ||= '';
  normalized.ai_enabled ||= '';
  normalized.cloud_deployment ||= '';
  normalized.robots_deployed = parseNumeric(normalized.robots_deployed);
  normalized.budget_usd = parseNumeric(normalized.budget_usd);
  normalized.annual_savings_usd = parseNumeric(normalized.annual_savings_usd);
  normalized.roi_percent = parseNumeric(normalized.roi_percent);
  normalized.employee_hours_saved = parseNumeric(normalized.employee_hours_saved);
  normalized._search = buildSearch(normalized);
  normalized._alertUntil ||= 0;

  return normalized;
}

function parseCsv(csvText) {
  const lines = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const headerLine = lines.find((line) => line.trim());

  if (!headerLine) {
    return [];
  }

  const delimiter = headerLine.split('\t').length > headerLine.split(',').length ? '\t' : ',';
  const headers = delimiter === '\t'
    ? headerLine.split('\t').map((header) => header.trim())
    : parseCsvLine(headerLine).map((header) => header.trim());

  const parsed = [];
  const categorySets = {
    automation_type: new Set(),
    department: new Set(),
    industry: new Set(),
  };

  for (let lineIndex = 1; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    if (!line.trim()) continue;

    const values = delimiter === '\t' ? line.split('\t') : parseCsvLine(line);
    if (values.length !== headers.length) continue;

    const rawRow = { internal_uid: `uid-row-${lineIndex}` };
    headers.forEach((header, valueIndex) => {
      rawRow[header] = values[valueIndex];
    });

    const row = normalizeRow(rawRow, lineIndex);
    parsed.push(row);

    Object.keys(categorySets).forEach((field) => {
      if (row[field]) categorySets[field].add(row[field]);
    });
  }

  categories = Object.fromEntries(
    Object.entries(categorySets).map(([field, set]) => [
      field,
      Array.from(set).sort((a, b) => a.localeCompare(b)),
    ]),
  );

  return parsed;
}

function rebuildIndexes() {
  indexByInternalId = new Map();
  indexByProjectId = new Map();

  rows.forEach((row, index) => {
    indexByInternalId.set(row.internal_uid, index);
    if (row.project_id) {
      indexByProjectId.set(row.project_id, index);
    }
  });
}

function compareValues(aRow, bRow, sorter) {
  const key = sorter.key;
  const direction = sorter.direction === 'desc' ? -1 : 1;
  const aValue = aRow[key];
  const bValue = bRow[key];

  if (NUMERIC_FIELDS.has(key)) {
    return (parseNumeric(aValue) - parseNumeric(bValue)) * direction;
  }

  if (DATE_FIELDS.has(key)) {
    return (new Date(aValue).getTime() - new Date(bValue).getTime()) * direction;
  }

  return String(aValue ?? '').localeCompare(String(bValue ?? '')) * direction;
}

function matchesFilters(row) {
  return Object.entries(query.filters).every(([field, selectedValues]) => {
    if (!selectedValues.length) return true;
    return selectedValues.includes(row[field]);
  });
}

function matchesSearch(row) {
  const terms = query.search
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.trim())
    .filter(Boolean);

  if (!terms.length) return true;
  return terms.every((term) => row._search.includes(term));
}

function computeActiveIndexes() {
  const started = performance.now();
  const filteredIndexes = [];

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    if (matchesFilters(row) && matchesSearch(row)) {
      filteredIndexes.push(index);
    }
  }

  if (query.sorters.length) {
    filteredIndexes.sort((aIndex, bIndex) => {
      const aRow = rows[aIndex];
      const bRow = rows[bIndex];

      for (const sorter of query.sorters) {
        const result = compareValues(aRow, bRow, sorter);
        if (result !== 0) return result;
      }

      return aRow.internal_uid.localeCompare(bRow.internal_uid);
    });
  }

  activeIndexes = filteredIndexes;
  dirtyIndexes = false;
  lastComputeMs = performance.now() - started;
}

function buildSummary(indexes) {
  const departments = new Map();
  const statusCounts = new Map();
  let aiEnabled = 0;
  let cloudEnabled = 0;
  let totalRobots = 0;
  let totalSavings = 0;

  for (const index of indexes) {
    const row = rows[index];
    const department = row.department || 'Unassigned';
    const status = row.project_status || 'Unknown';
    const departmentEntry = departments.get(department) ?? {
      department,
      count: 0,
      savings: 0,
      robots: 0,
    };

    departmentEntry.count += 1;
    departmentEntry.savings += row.annual_savings_usd;
    departmentEntry.robots += row.robots_deployed;
    departments.set(department, departmentEntry);

    statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
    if (String(row.ai_enabled).toLowerCase() === 'yes') aiEnabled += 1;
    if (String(row.cloud_deployment).toLowerCase() === 'yes') cloudEnabled += 1;
    totalRobots += row.robots_deployed;
    totalSavings += row.annual_savings_usd;
  }

  const departmentSummary = Array.from(departments.values())
    .sort((a, b) => b.count - a.count || b.savings - a.savings)
    .slice(0, 8);

  return {
    departmentSummary,
    statusCounts: Object.fromEntries(statusCounts),
    aiEnabled,
    cloudEnabled,
    totalRobots,
    totalSavings,
    filteredRows: indexes.length,
  };
}

function getVisibleRows(indexes) {
  const { scrollTop, height, rowHeight, overscan } = viewport;
  const totalRows = indexes.length;
  const startIndex = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const visibleCount = Math.ceil(height / rowHeight) + overscan * 2;
  const endIndex = Math.min(totalRows, startIndex + visibleCount);
  const now = Date.now();

  const visibleRows = [];

  for (let index = startIndex; index < endIndex; index += 1) {
    const row = rows[indexes[index]];
    visibleRows.push({
      internal_uid: row.internal_uid,
      project_id: row.project_id,
      company_id: row.company_id,
      project_name: row.project_name,
      start_date: row.start_date,
      completion_date: row.completion_date,
      project_status: row.project_status,
      automation_type: row.automation_type,
      robots_deployed: row.robots_deployed,
      budget_usd: row.budget_usd,
      annual_savings_usd: row.annual_savings_usd,
      roi_percent: row.roi_percent,
      department: row.department,
      implementation_partner: row.implementation_partner,
      country: row.country,
      industry: row.industry,
      employee_hours_saved: row.employee_hours_saved,
      ai_enabled: row.ai_enabled,
      cloud_deployment: row.cloud_deployment,
      _alert: row._alertUntil > now,
    });
  }

  return {
    visibleRows,
    startIndex,
    endIndex,
    totalRows,
    totalHeight: totalRows * viewport.rowHeight,
    offsetY: startIndex * viewport.rowHeight,
  };
}

function publish(reason = 'update') {
  if (dirtyIndexes) {
    computeActiveIndexes();
  }

  const visible = getVisibleRows(activeIndexes);
  const summary = buildSummary(activeIndexes);

  self.postMessage({
    type: 'snapshot',
    reason,
    payload: {
      ...visible,
      rows: visible.visibleRows,
      categories,
      metrics,
      summary,
      computeMs: lastComputeMs,
      query,
    },
  });
}

function applyBatch(batch) {
  if (!Array.isArray(batch) || !batch.length) return;

  metrics.streamedRows += batch.length;
  metrics.batches += 1;
  metrics.lastBatchSize = batch.length;
  metrics.lastAppliedAt = Date.now();

  for (const incomingRow of batch) {
    const incomingId = normalizeText(incomingRow.internal_uid);
    const incomingProjectId = normalizeText(incomingRow.project_id);
    let rowIndex = incomingId ? indexByInternalId.get(incomingId) : undefined;

    if (rowIndex === undefined && incomingProjectId) {
      rowIndex = indexByProjectId.get(incomingProjectId);
    }

    const existingRow = rowIndex === undefined ? null : rows[rowIndex];
    const normalized = applyLiveMetricDrift(
      normalizeRow(incomingRow, rows.length + 1, existingRow),
      existingRow,
    );

    metrics.activeRobots += normalized.robots_deployed;
    metrics.cumulativeSavings += normalized.annual_savings_usd;

    const failedStatus = normalized.project_status.toLowerCase() === 'failed';
    if (failedStatus || normalized.roi_percent < 0) {
      normalized._alertUntil = Date.now() + 1400;
    }

    if (rowIndex === undefined) {
      rows.push(normalized);
      rowIndex = rows.length - 1;
    } else {
      rows[rowIndex] = normalized;
    }

    indexByInternalId.set(normalized.internal_uid, rowIndex);
    if (normalized.project_id) {
      indexByProjectId.set(normalized.project_id, rowIndex);
    }
  }

  dirtyIndexes = true;
}

function createMetricGroup(key) {
  return {
    key: key || 'Unassigned',
    count: 0,
    budget: 0,
    savings: 0,
    robots: 0,
    hours: 0,
    roiSum: 0,
    aiCount: 0,
    cloudCount: 0,
    failedCount: 0,
    activeCount: 0,
    completedCount: 0,
    plannedCount: 0,
  };
}

function addRowToGroup(group, row) {
  group.count += 1;
  group.budget += row.budget_usd;
  group.savings += row.annual_savings_usd;
  group.robots += row.robots_deployed;
  group.hours += row.employee_hours_saved;
  group.roiSum += row.roi_percent;

  if (String(row.ai_enabled).toLowerCase() === 'yes') group.aiCount += 1;
  if (String(row.cloud_deployment).toLowerCase() === 'yes') group.cloudCount += 1;

  const status = String(row.project_status).toLowerCase();
  if (status === 'failed') group.failedCount += 1;
  if (status === 'active') group.activeCount += 1;
  if (status === 'completed') group.completedCount += 1;
  if (status === 'planned') group.plannedCount += 1;
}

function finalizeMetricGroup(group) {
  const count = Math.max(1, group.count);
  return {
    key: group.key,
    count: group.count,
    budget: Math.round(group.budget),
    savings: Math.round(group.savings),
    robots: Math.round(group.robots),
    hours: Math.round(group.hours),
    avgRoi: parseFloat((group.roiSum / count).toFixed(2)),
    savingsPerRobot: parseFloat((group.savings / Math.max(1, group.robots)).toFixed(2)),
    savingsPerProject: parseFloat((group.savings / count).toFixed(2)),
    aiRate: parseFloat(((group.aiCount / count) * 100).toFixed(2)),
    cloudRate: parseFloat(((group.cloudCount / count) * 100).toFixed(2)),
    failedCount: group.failedCount,
    activeCount: group.activeCount,
    completedCount: group.completedCount,
    plannedCount: group.plannedCount,
  };
}

function groupByField(indexes, field) {
  const groups = new Map();

  for (const index of indexes) {
    const row = rows[index];
    const key = row[field] || 'Unassigned';
    const group = groups.get(key) ?? createMetricGroup(key);
    addRowToGroup(group, row);
    groups.set(key, group);
  }

  return Array.from(groups.values()).map(finalizeMetricGroup);
}

function sortMetricGroups(groups, key, direction = 'desc') {
  const multiplier = direction === 'asc' ? 1 : -1;
  return [...groups].sort((a, b) => {
    const delta = (a[key] ?? 0) - (b[key] ?? 0);
    if (delta !== 0) return delta * multiplier;
    return a.key.localeCompare(b.key);
  });
}

function compactProject(row) {
  return {
    project_id: row.project_id,
    company_id: row.company_id,
    project_name: row.project_name,
    project_status: row.project_status,
    automation_type: row.automation_type,
    department: row.department,
    implementation_partner: row.implementation_partner,
    country: row.country,
    industry: row.industry,
    robots_deployed: row.robots_deployed,
    budget_usd: row.budget_usd,
    annual_savings_usd: row.annual_savings_usd,
    roi_percent: row.roi_percent,
    employee_hours_saved: row.employee_hours_saved,
    ai_enabled: row.ai_enabled,
    cloud_deployment: row.cloud_deployment,
  };
}

function rankProjects(indexes, key, direction = 'desc', limit = 10) {
  const multiplier = direction === 'asc' ? 1 : -1;
  return indexes
    .map((index) => rows[index])
    .sort((a, b) => {
      const delta = (a[key] ?? 0) - (b[key] ?? 0);
      if (delta !== 0) return delta * multiplier;
      return a.project_id.localeCompare(b.project_id);
    })
    .slice(0, limit)
    .map(compactProject);
}

function buildInsight(text, severity = 'info') {
  return { text, severity };
}

function generateInsights(summary, grouped) {
  const insights = [];
  const bestDepartment = grouped.departmentsBySavings[0];
  const weakestDepartment = grouped.departmentsByRoiAsc[0];
  const bestAutomation = grouped.automationByRoi[0];
  const topCountry = grouped.countriesBySavings[0];
  const exposedIndustry = grouped.industriesByCount[0];
  const filteredRows = Math.max(1, summary.filteredRows);
  const cloudRate = (summary.cloudEnabled / filteredRows) * 100;
  const aiRate = (summary.aiEnabled / filteredRows) * 100;

  if (bestDepartment) {
    insights.push(buildInsight(`${bestDepartment.key} is carrying the strongest savings load with ${Math.round(bestDepartment.savings).toLocaleString()} USD in annualized impact.`, 'success'));
  }

  if (weakestDepartment) {
    insights.push(buildInsight(`${weakestDepartment.key} has the lowest average ROI in the current snapshot, making it the best candidate for operating model review.`, weakestDepartment.avgRoi < 50 ? 'risk' : 'warning'));
  }

  if (bestAutomation) {
    insights.push(buildInsight(`${bestAutomation.key} is the highest-return automation pattern by average ROI, useful for expansion planning.`, 'success'));
  }

  if (topCountry) {
    insights.push(buildInsight(`${topCountry.key} is the largest country-level savings contributor in this paused dataset.`, 'info'));
  }

  if (exposedIndustry) {
    insights.push(buildInsight(`${exposedIndustry.key} is the most represented industry, so portfolio conclusions are most statistically reliable there.`, 'info'));
  }

  insights.push(buildInsight(`AI adoption is ${aiRate.toFixed(1)}% and cloud deployment is ${cloudRate.toFixed(1)}%, showing where the modernization runway is still open.`, aiRate < 50 || cloudRate < 50 ? 'warning' : 'success'));

  return insights;
}

function buildAnalyticsReport() {
  if (dirtyIndexes) {
    computeActiveIndexes();
  }

  const indexes = activeIndexes;
  const summary = buildSummary(indexes);
  const departments = groupByField(indexes, 'department');
  const countries = groupByField(indexes, 'country');
  const industries = groupByField(indexes, 'industry');
  const automationTypes = groupByField(indexes, 'automation_type');
  const statuses = groupByField(indexes, 'project_status');
  const aiAdoption = groupByField(indexes, 'ai_enabled');
  const cloudAdoption = groupByField(indexes, 'cloud_deployment');
  const reportRows = indexes.map((index) => compactProject(rows[index]));

  const grouped = {
    departmentsBySavings: sortMetricGroups(departments, 'savings').slice(0, 12),
    departmentsByRoi: sortMetricGroups(departments, 'avgRoi').slice(0, 12),
    departmentsByRoiAsc: sortMetricGroups(departments, 'avgRoi', 'asc').slice(0, 12),
    countriesBySavings: sortMetricGroups(countries, 'savings').slice(0, 12),
    industriesByCount: sortMetricGroups(industries, 'count').slice(0, 12),
    industriesBySavings: sortMetricGroups(industries, 'savings').slice(0, 12),
    automationByRoi: sortMetricGroups(automationTypes, 'avgRoi').slice(0, 12),
    automationBySavings: sortMetricGroups(automationTypes, 'savings').slice(0, 12),
    statuses: sortMetricGroups(statuses, 'count').slice(0, 8),
    aiAdoption: sortMetricGroups(aiAdoption, 'count').slice(0, 4),
    cloudAdoption: sortMetricGroups(cloudAdoption, 'count').slice(0, 4),
  };

  const totals = reportRows.reduce((acc, row) => {
    acc.budget += row.budget_usd;
    acc.savings += row.annual_savings_usd;
    acc.robots += row.robots_deployed;
    acc.hours += row.employee_hours_saved;
    acc.roiSum += row.roi_percent;
    return acc;
  }, { budget: 0, savings: 0, robots: 0, hours: 0, roiSum: 0 });

  const filteredRows = Math.max(1, reportRows.length);

  return {
    generatedAt: Date.now(),
    query,
    metrics,
    rows: reportRows,
    dataset: {
      baselineRows: metrics.baselineRows,
      filteredRows: reportRows.length,
      streamedRows: metrics.streamedRows,
      batches: metrics.batches,
      totalBudget: Math.round(totals.budget),
      totalSavings: Math.round(totals.savings),
      totalRobots: Math.round(totals.robots),
      totalHours: Math.round(totals.hours),
      avgRoi: parseFloat((totals.roiSum / filteredRows).toFixed(2)),
      aiRate: parseFloat(((summary.aiEnabled / filteredRows) * 100).toFixed(2)),
      cloudRate: parseFloat(((summary.cloudEnabled / filteredRows) * 100).toFixed(2)),
    },
    grouped,
    rankings: {
      topSavingsProjects: rankProjects(indexes, 'annual_savings_usd', 'desc', 10),
      bottomSavingsProjects: rankProjects(indexes, 'annual_savings_usd', 'asc', 10),
      topRoiProjects: rankProjects(indexes, 'roi_percent', 'desc', 10),
      bottomRoiProjects: rankProjects(indexes, 'roi_percent', 'asc', 10),
      topDepartments: grouped.departmentsBySavings.slice(0, 10),
      bottomDepartments: grouped.departmentsByRoiAsc.slice(0, 10),
    },
    insights: generateInsights(summary, grouped),
    chartNotes: {
      department: {
        question: 'Which operating groups create the largest measurable savings?',
        why: 'A combined savings and ROI view separates high-volume departments from genuinely efficient ones.',
      },
      roi: {
        question: 'Which automation patterns deserve additional investment?',
        why: 'Ranking automation types by ROI highlights reusable process patterns, not just large departments.',
      },
      country: {
        question: 'Where is the global value pool concentrated?',
        why: 'Country-level savings shows geographic concentration risk and expansion opportunities.',
      },
      industry: {
        question: 'Which market verticals dominate the portfolio?',
        why: 'Industry mix reveals where the dataset is strongest and where conclusions need caution.',
      },
      status: {
        question: 'How healthy is the execution pipeline?',
        why: 'Status distribution exposes delivery risk between active, planned, completed, and failed initiatives.',
      },
      adoption: {
        question: 'How modern is the automation estate?',
        why: 'AI and cloud adoption rates show whether value is coming from modern deployment patterns.',
      },
      portfolio: {
        question: 'Which portfolios combine scale, efficiency, and complexity?',
        why: 'A bubble view places ROI, savings, and project count in one decision surface for executive review.',
      },
    },
  };
}
self.onmessage = (event) => {
  const { type, payload } = event.data ?? {};

  if (type === 'initCsv') {
    rows = parseCsv(payload.csvText);
    rebuildIndexes();
    activeIndexes = rows.map((_, index) => index);
    metrics = {
      baselineRows: rows.length,
      streamedRows: 0,
      batches: 0,
      lastBatchSize: 0,
      activeRobots: 0,
      cumulativeSavings: 0,
      lastAppliedAt: null,
    };
    dirtyIndexes = true;
    publish('ready');
    return;
  }

  if (type === 'applyBatch') {
    applyBatch(payload.batch);
    publish('stream');
    return;
  }

  if (type === 'setQuery') {
    query = {
      search: payload.search ?? query.search,
      filters: payload.filters ?? query.filters,
      sorters: payload.sorters ?? query.sorters,
    };
    dirtyIndexes = true;
    publish('query');
    return;
  }

  if (type === 'setViewport') {
    viewport = { ...viewport, ...payload };
    publish('viewport');
    return;
  }

  if (type === 'generateAnalytics') {
    self.postMessage({
      type: 'analyticsReport',
      payload: buildAnalyticsReport(),
    });
    return;
  }

  if (type === 'exportSnapshot') {
    if (dirtyIndexes) {
      computeActiveIndexes();
    }

    const columnKeys = payload.columnKeys;
    const columnLabels = payload.columnLabels;

    // Build CSV entirely in the worker — zero main-thread blocking
    const parts = [];

    // Header row
    parts.push(columnLabels.map(escapeCsvField).join(','));

    // Data rows — iterate activeIndexes which is already filtered + searched + sorted
    for (let i = 0; i < activeIndexes.length; i += 1) {
      const row = rows[activeIndexes[i]];
      const fields = [];
      for (let c = 0; c < columnKeys.length; c += 1) {
        fields.push(escapeCsvField(row[columnKeys[c]]));
      }
      parts.push(fields.join(','));
    }

    self.postMessage({
      type: 'exportReady',
      payload: {
        csv: parts.join('\n'),
        rowCount: activeIndexes.length,
      },
    });
  }
};

