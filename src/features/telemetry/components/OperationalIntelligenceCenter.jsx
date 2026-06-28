import { memo, useCallback, useMemo, useState } from 'react';
import { ChartCanvas } from './ChartCanvas';
import { formatCurrency, formatInteger, formatPercent } from '../utils/formatters';

const PALETTE = [
  '#2563eb',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#dc2626',
  '#0891b2',
  '#4f46e5',
  '#65a30d',
  '#be123c',
  '#0f766e',
  '#9333ea',
  '#ea580c',
];

const STATUS_COLORS = {
  Active: '#d97706',
  Completed: '#059669',
  Planned: '#2563eb',
  Failed: '#dc2626',
  Unknown: '#71717a',
};

function formatSnapshotTime(timestamp) {
  if (!timestamp) return 'No snapshot';
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(new Date(timestamp));
}

function groupRows(rows, field) {
  const groups = new Map();

  for (const row of rows) {
    const key = row[field] || 'Unassigned';
    const group = groups.get(key) ?? {
      key,
      count: 0,
      budget: 0,
      savings: 0,
      robots: 0,
      hours: 0,
      roiSum: 0,
      aiCount: 0,
      cloudCount: 0,
      failedCount: 0,
    };

    group.count += 1;
    group.budget += row.budget_usd;
    group.savings += row.annual_savings_usd;
    group.robots += row.robots_deployed;
    group.hours += row.employee_hours_saved;
    group.roiSum += row.roi_percent;
    if (String(row.ai_enabled).toLowerCase() === 'yes') group.aiCount += 1;
    if (String(row.cloud_deployment).toLowerCase() === 'yes') group.cloudCount += 1;
    if (String(row.project_status).toLowerCase() === 'failed') group.failedCount += 1;
    groups.set(key, group);
  }

  return Array.from(groups.values()).map((group) => {
    const count = Math.max(1, group.count);
    return {
      ...group,
      avgRoi: parseFloat((group.roiSum / count).toFixed(2)),
      aiRate: parseFloat(((group.aiCount / count) * 100).toFixed(2)),
      cloudRate: parseFloat(((group.cloudCount / count) * 100).toFixed(2)),
      savingsPerProject: parseFloat((group.savings / count).toFixed(2)),
      savingsPerRobot: parseFloat((group.savings / Math.max(1, group.robots)).toFixed(2)),
    };
  });
}

function sortByMetric(rows, key, direction = 'desc') {
  const multiplier = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const delta = (a[key] ?? 0) - (b[key] ?? 0);
    if (delta !== 0) return delta * multiplier;
    return String(a.key ?? a.project_id).localeCompare(String(b.key ?? b.project_id));
  });
}

function rankProjects(rows, key, direction = 'desc') {
  const multiplier = direction === 'asc' ? 1 : -1;
  return [...rows]
    .sort((a, b) => {
      const delta = (a[key] ?? 0) - (b[key] ?? 0);
      if (delta !== 0) return delta * multiplier;
      return a.project_id.localeCompare(b.project_id);
    })
    .slice(0, 10);
}

function deriveIntelligence(rows) {
  const departments = groupRows(rows, 'department');
  const countries = groupRows(rows, 'country');
  const industries = groupRows(rows, 'industry');
  const automationTypes = groupRows(rows, 'automation_type');
  const statuses = groupRows(rows, 'project_status');
  const aiGroups = groupRows(rows, 'ai_enabled');
  const cloudGroups = groupRows(rows, 'cloud_deployment');

  const totals = rows.reduce((acc, row) => {
    acc.budget += row.budget_usd;
    acc.savings += row.annual_savings_usd;
    acc.robots += row.robots_deployed;
    acc.hours += row.employee_hours_saved;
    acc.roiSum += row.roi_percent;
    if (String(row.ai_enabled).toLowerCase() === 'yes') acc.ai += 1;
    if (String(row.cloud_deployment).toLowerCase() === 'yes') acc.cloud += 1;
    return acc;
  }, { budget: 0, savings: 0, robots: 0, hours: 0, roiSum: 0, ai: 0, cloud: 0 });

  const rowCount = Math.max(1, rows.length);

  return {
    rows,
    totals: {
      ...totals,
      count: rows.length,
      avgRoi: totals.roiSum / rowCount,
      aiRate: (totals.ai / rowCount) * 100,
      cloudRate: (totals.cloud / rowCount) * 100,
    },
    departmentsBySavings: sortByMetric(departments, 'savings').slice(0, 12),
    departmentsByRoi: sortByMetric(departments, 'avgRoi').slice(0, 12),
    departmentsByRoiAsc: sortByMetric(departments, 'avgRoi', 'asc').slice(0, 12),
    countriesBySavings: sortByMetric(countries, 'savings').slice(0, 12),
    countriesByRoi: sortByMetric(countries, 'avgRoi').slice(0, 12),
    industriesBySavings: sortByMetric(industries, 'savings').slice(0, 10),
    industriesByCount: sortByMetric(industries, 'count').slice(0, 10),
    automationByRoi: sortByMetric(automationTypes, 'avgRoi').slice(0, 12),
    automationBySavings: sortByMetric(automationTypes, 'savings').slice(0, 12),
    statuses: sortByMetric(statuses, 'count').slice(0, 8),
    aiGroups,
    cloudGroups,
    topSavingsProjects: rankProjects(rows, 'annual_savings_usd', 'desc'),
    bottomSavingsProjects: rankProjects(rows, 'annual_savings_usd', 'asc'),
    topRoiProjects: rankProjects(rows, 'roi_percent', 'desc'),
    bottomRoiProjects: rankProjects(rows, 'roi_percent', 'asc'),
  };
}

function useScopedIntelligence(report, drilldown) {
  return useMemo(() => {
    const baseRows = report?.rows ?? [];
    const scopedRows = drilldown
      ? baseRows.filter((row) => String(row[drilldown.field] || 'Unassigned') === drilldown.value)
      : baseRows;

    return deriveIntelligence(scopedRows);
  }, [report, drilldown]);
}

function chartOptions(kind = 'default') {
  const grid = { color: '#e7e5e4' };
  const ticks = { color: '#52525b', font: { weight: '700' } };

  if (kind === 'horizontal') {
    return {
      indexAxis: 'y',
      scales: {
        x: { grid, ticks },
        y: { grid: { display: false }, ticks },
      },
    };
  }

  if (kind === 'dual') {
    return {
      scales: {
        x: { grid: { display: false }, ticks },
        y: { grid, ticks, beginAtZero: true },
        y1: {
          position: 'right',
          grid: { display: false },
          ticks,
          beginAtZero: true,
        },
      },
    };
  }

  if (kind === 'bubble') {
    return {
      parsing: false,
      scales: {
        x: { grid, ticks, title: { display: true, text: 'Average ROI %', color: '#3f3f46', font: { weight: '800' } } },
        y: { grid, ticks, title: { display: true, text: 'Annual Savings USD', color: '#3f3f46', font: { weight: '800' } } },
      },
      plugins: {
        tooltip: {
          callbacks: {
            label: (context) => {
              const raw = context.raw;
              return `${raw.label}: ROI ${raw.x.toFixed(2)}%, savings ${formatCurrency(raw.y)}`;
            },
          },
        },
      },
    };
  }

  return {
    scales: {
      x: { grid: { display: false }, ticks },
      y: { grid, ticks, beginAtZero: true },
    },
  };
}

function ExecutiveCard({ label, value, detail, tone = 'zinc' }) {
  const toneClass = {
    zinc: 'border-zinc-300 bg-white text-zinc-950',
    blue: 'border-blue-300 bg-blue-50 text-blue-950',
    emerald: 'border-emerald-300 bg-emerald-50 text-emerald-950',
    amber: 'border-amber-300 bg-amber-50 text-amber-950',
  };

  return (
    <article className={`rounded border p-4 shadow-sm ${toneClass[tone]}`}>
      <p className="text-xs font-black uppercase tracking-[0.18em] opacity-70">{label}</p>
      <p className="mt-2 font-mono text-2xl font-black tracking-normal">{value}</p>
      <p className="mt-1 text-xs font-bold opacity-70">{detail}</p>
    </article>
  );
}

function ChartCard({ title, question, why, type, data, options, drillField, resolveDrill, onDrill }) {
  const handleElementClick = useCallback((element, chart) => {
    if (!drillField) return;
    const raw = chart.data.datasets[element.datasetIndex]?.data?.[element.index];
    const label = resolveDrill?.(raw, element, chart) ?? chart.data.labels?.[element.index] ?? raw?.label;
    if (label) onDrill({ field: drillField, value: String(label) });
  }, [drillField, onDrill, resolveDrill]);

  return (
    <article className="rounded border border-zinc-300 bg-white p-4 shadow-panel">
      <div className="border-b border-zinc-200 pb-3">
        <h3 className="text-base font-black text-zinc-950">{title}</h3>
        <p className="mt-1 text-sm font-bold text-zinc-600">Question: {question}</p>
        <p className="mt-1 text-xs font-semibold leading-relaxed text-zinc-500">Why this view: {why}</p>
      </div>
      <div className="mt-4 h-80">
        <ChartCanvas type={type} data={data} options={options} onElementClick={handleElementClick} />
      </div>
    </article>
  );
}

function InsightList({ insights }) {
  const tone = {
    success: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    warning: 'border-amber-300 bg-amber-50 text-amber-900',
    risk: 'border-red-300 bg-red-50 text-red-900',
    info: 'border-blue-300 bg-blue-50 text-blue-900',
  };

  return (
    <section className="rounded border border-zinc-300 bg-white p-4 shadow-panel">
      <div className="border-b border-zinc-200 pb-3">
        <p className="text-xs font-black uppercase tracking-[0.2em] text-blue-700">Generated Business Insights</p>
        <h3 className="mt-1 text-lg font-black text-zinc-950">Operational Narrative</h3>
      </div>
      <div className="mt-3 grid gap-2">
        {insights.map((insight, index) => (
          <div key={`${insight.text}-${index}`} className={`rounded border px-3 py-2 text-sm font-bold ${tone[insight.severity] ?? tone.info}`}>
            {insight.text}
          </div>
        ))}
      </div>
    </section>
  );
}

function RankingTable({ title, rows, metricKey, metricLabel, metricFormatter }) {
  return (
    <section className="rounded border border-zinc-300 bg-white p-4 shadow-panel">
      <div className="border-b border-zinc-200 pb-3">
        <h3 className="text-base font-black text-zinc-950">{title}</h3>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead className="text-xs font-black uppercase tracking-[0.12em] text-zinc-500">
            <tr>
              <th className="py-2 pr-3">Rank</th>
              <th className="py-2 pr-3">Project</th>
              <th className="py-2 pr-3">Department</th>
              <th className="py-2 pr-3">Country</th>
              <th className="py-2 pr-3 text-right">{metricLabel}</th>
            </tr>
          </thead>
          <tbody className="font-semibold text-zinc-700">
            {rows.map((row, index) => (
              <tr key={`${title}-${row.project_id}`} className="border-t border-zinc-200">
                <td className="py-2 pr-3 font-mono text-zinc-500">#{index + 1}</td>
                <td className="py-2 pr-3">
                  <div className="font-black text-zinc-900">{row.project_id}</div>
                  <div className="max-w-[260px] truncate text-xs text-zinc-500">{row.project_name}</div>
                </td>
                <td className="py-2 pr-3">{row.department}</td>
                <td className="py-2 pr-3">{row.country}</td>
                <td className="py-2 pr-3 text-right font-mono font-black text-zinc-950">{metricFormatter(row[metricKey])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DrilldownPanel({ drilldown, intelligence, onClear }) {
  if (!drilldown) return null;

  return (
    <section className="rounded border border-blue-300 bg-blue-50 p-4 shadow-panel">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-blue-700">Drilldown Scope</p>
          <h3 className="mt-1 text-lg font-black text-blue-950">{drilldown.field}: {drilldown.value}</h3>
          <p className="mt-1 text-sm font-bold text-blue-800">
            {formatInteger(intelligence.totals.count)} projects, {formatCurrency(intelligence.totals.savings)} savings, {formatPercent(intelligence.totals.avgRoi)} average ROI
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="h-10 rounded border border-blue-700 bg-white px-4 text-sm font-black text-blue-800 hover:bg-blue-100"
        >
          Clear Drilldown
        </button>
      </div>
    </section>
  );
}

export const OperationalIntelligenceCenter = memo(function OperationalIntelligenceCenter({ report, status, onClear }) {
  const [drilldown, setDrilldown] = useState(null);
  const intelligence = useScopedIntelligence(report, drilldown);

  const notes = report?.chartNotes ?? {};
  const rows = report?.rows ?? [];

  const chartData = useMemo(() => {
    const departments = intelligence.departmentsBySavings;
    const automations = intelligence.automationByRoi;
    const countries = intelligence.countriesBySavings;
    const industries = intelligence.industriesByCount;
    const statuses = intelligence.statuses;
    const adoptionLabels = ['AI adoption', 'Cloud deployment'];
    const adoptionValues = [intelligence.totals.aiRate, intelligence.totals.cloudRate];

    return {
      department: {
        labels: departments.map((item) => item.key),
        datasets: [
          {
            type: 'bar',
            label: 'Annual savings',
            data: departments.map((item) => Math.round(item.savings)),
            backgroundColor: '#2563eb',
            borderRadius: 4,
            yAxisID: 'y',
          },
          {
            type: 'line',
            label: 'Average ROI %',
            data: departments.map((item) => item.avgRoi),
            borderColor: '#d97706',
            backgroundColor: '#d97706',
            tension: 0.35,
            yAxisID: 'y1',
          },
        ],
      },
      portfolio: {
        datasets: [
          {
            label: 'Department portfolios',
            data: departments.map((item, index) => ({
              x: item.avgRoi,
              y: item.savings,
              r: Math.min(28, Math.max(7, item.count / 35)),
              label: item.key,
            })),
            backgroundColor: departments.map((_, index) => `${PALETTE[index % PALETTE.length]}bb`),
            borderColor: departments.map((_, index) => PALETTE[index % PALETTE.length]),
          },
        ],
      },
      automation: {
        labels: automations.map((item) => item.key),
        datasets: [
          {
            label: 'Average ROI %',
            data: automations.map((item) => item.avgRoi),
            backgroundColor: automations.map((_, index) => PALETTE[index % PALETTE.length]),
            borderRadius: 4,
          },
        ],
      },
      country: {
        labels: countries.map((item) => item.key),
        datasets: [
          {
            label: 'Annual savings',
            data: countries.map((item) => Math.round(item.savings)),
            backgroundColor: countries.map((_, index) => PALETTE[index % PALETTE.length]),
            borderRadius: 4,
          },
        ],
      },
      industry: {
        labels: industries.map((item) => item.key),
        datasets: [
          {
            label: 'Project count',
            data: industries.map((item) => item.count),
            backgroundColor: industries.map((_, index) => `${PALETTE[index % PALETTE.length]}cc`),
            borderColor: industries.map((_, index) => PALETTE[index % PALETTE.length]),
          },
        ],
      },
      status: {
        labels: statuses.map((item) => item.key),
        datasets: [
          {
            label: 'Projects',
            data: statuses.map((item) => item.count),
            backgroundColor: statuses.map((item, index) => STATUS_COLORS[item.key] ?? PALETTE[index % PALETTE.length]),
            borderWidth: 1,
          },
        ],
      },
      adoption: {
        labels: adoptionLabels,
        datasets: [
          {
            label: 'Adoption rate %',
            data: adoptionValues,
            backgroundColor: ['#05966999', '#2563eb99'],
            borderColor: ['#059669', '#2563eb'],
            borderWidth: 2,
          },
        ],
      },
      topBottomDepartments: {
        labels: [
          ...intelligence.departmentsByRoi.slice(0, 6).map((item) => item.key),
          ...intelligence.departmentsByRoiAsc.slice(0, 6).map((item) => item.key),
        ],
        datasets: [
          {
            label: 'Average ROI %',
            data: [
              ...intelligence.departmentsByRoi.slice(0, 6).map((item) => item.avgRoi),
              ...intelligence.departmentsByRoiAsc.slice(0, 6).map((item) => item.avgRoi),
            ],
            backgroundColor: [
              ...intelligence.departmentsByRoi.slice(0, 6).map(() => '#059669'),
              ...intelligence.departmentsByRoiAsc.slice(0, 6).map(() => '#dc2626'),
            ],
            borderRadius: 4,
          },
        ],
      },
    };
  }, [intelligence]);

  const insights = useMemo(() => {
    if (drilldown) {
      return [
        { severity: 'info', text: `The intelligence center is filtered to ${drilldown.value}; every chart and ranking below is recalculated from that scope.` },
        { severity: 'success', text: `${formatCurrency(intelligence.totals.savings)} in annual savings is represented by this drilldown segment.` },
        { severity: intelligence.totals.avgRoi < 50 ? 'warning' : 'success', text: `Average ROI for this scope is ${formatPercent(intelligence.totals.avgRoi)}, with ${formatInteger(intelligence.totals.robots)} robots deployed.` },
      ];
    }

    return report?.insights ?? [];
  }, [drilldown, intelligence, report]);

  if (status === 'building') {
    return (
      <section className="rounded border border-blue-300 bg-blue-50 p-6 text-center shadow-panel">
        <p className="text-sm font-black uppercase tracking-[0.2em] text-blue-700">Building Analytics View</p>
        <h2 className="mt-2 text-2xl font-black text-blue-950">Freezing the paused telemetry dataset</h2>
      </section>
    );
  }

  if (!report) return null;

  if (!rows.length) {
    return (
      <section className="rounded border border-zinc-300 bg-white p-8 text-center shadow-panel">
        <p className="text-xs font-black uppercase tracking-[0.2em] text-zinc-500">Operational Intelligence Center</p>
        <h2 className="mt-2 text-2xl font-black text-zinc-950">No paused rows match the current controls</h2>
        <p className="mt-2 text-sm font-semibold text-zinc-500">Clear filters or search terms, pause the stream again, and regenerate the analytics snapshot.</p>
      </section>
    );
  }

  return (
    <section className="grid gap-4 rounded border border-zinc-300 bg-zinc-950 p-4 text-zinc-950 shadow-panel">
      <div className="flex flex-col gap-3 border-b border-zinc-700 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.24em] text-blue-300">Paused Snapshot Analytics</p>
          <h2 className="mt-2 text-2xl font-black text-white sm:text-3xl">Operational Intelligence Center</h2>
          <p className="mt-2 max-w-4xl text-sm font-semibold leading-relaxed text-zinc-300">
            This view turns the frozen telemetry state into an executive operating story across savings, ROI, geography, industry exposure, automation strategy, AI adoption, and deployment health.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded border border-zinc-600 bg-zinc-900 px-3 py-2 text-xs font-black text-zinc-200">
            Snapshot {formatSnapshotTime(report.generatedAt)}
          </span>
          <button
            type="button"
            onClick={onClear}
            className="h-10 rounded border border-zinc-500 bg-zinc-900 px-4 text-sm font-black text-white hover:bg-zinc-800"
          >
            Close Analytics
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <ExecutiveCard label="Projects Analyzed" value={formatInteger(intelligence.totals.count)} detail={`${formatInteger(report.dataset.baselineRows)} baseline rows available`} tone="blue" />
        <ExecutiveCard label="Annual Savings" value={formatCurrency(intelligence.totals.savings, true)} detail={`${formatCurrency(intelligence.totals.budget, true)} budget represented`} tone="emerald" />
        <ExecutiveCard label="Average ROI" value={formatPercent(intelligence.totals.avgRoi)} detail={`${formatInteger(intelligence.totals.hours, true)} hours saved`} tone="amber" />
        <ExecutiveCard label="Modernization" value={`${formatPercent(intelligence.totals.aiRate)} AI`} detail={`${formatPercent(intelligence.totals.cloudRate)} cloud deployment`} tone="zinc" />
      </div>

      <DrilldownPanel drilldown={drilldown} intelligence={intelligence} onClear={() => setDrilldown(null)} />
      <InsightList insights={insights} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard
          title="Department Value Command Map"
          question={notes.department?.question}
          why={notes.department?.why}
          type="bar"
          data={chartData.department}
          options={chartOptions('dual')}
          drillField="department"
          onDrill={setDrilldown}
        />
        <ChartCard
          title="Portfolio Bubble Map"
          question={notes.portfolio?.question}
          why={notes.portfolio?.why}
          type="bubble"
          data={chartData.portfolio}
          options={chartOptions('bubble')}
          drillField="department"
          resolveDrill={(raw) => raw?.label}
          onDrill={setDrilldown}
        />
        <ChartCard
          title="Automation Type ROI Ladder"
          question={notes.roi?.question}
          why={notes.roi?.why}
          type="bar"
          data={chartData.automation}
          options={chartOptions('horizontal')}
          drillField="automation_type"
          onDrill={setDrilldown}
        />
        <ChartCard
          title="Country Savings Heatline"
          question={notes.country?.question}
          why={notes.country?.why}
          type="bar"
          data={chartData.country}
          options={chartOptions('horizontal')}
          drillField="country"
          onDrill={setDrilldown}
        />
        <ChartCard
          title="Industry Exposure Radar"
          question={notes.industry?.question}
          why={notes.industry?.why}
          type="polarArea"
          data={chartData.industry}
          options={{ plugins: { legend: { position: 'right' } } }}
          drillField="industry"
          onDrill={setDrilldown}
        />
        <ChartCard
          title="Project Status Distribution"
          question={notes.status?.question}
          why={notes.status?.why}
          type="doughnut"
          data={chartData.status}
          options={{ plugins: { legend: { position: 'right' } } }}
          drillField="project_status"
          onDrill={setDrilldown}
        />
        <ChartCard
          title="AI And Cloud Adoption Scorecard"
          question={notes.adoption?.question}
          why={notes.adoption?.why}
          type="radar"
          data={chartData.adoption}
          options={{ scales: { r: { beginAtZero: true, max: 100, ticks: { color: '#52525b' }, grid: { color: '#e7e5e4' }, pointLabels: { color: '#3f3f46', font: { weight: '800' } } } } }}
          onDrill={setDrilldown}
        />
        <ChartCard
          title="Best Vs Weakest Department ROI"
          question="Which departments are outperforming and underperforming on efficiency?"
          why="A paired ROI ranking puts top and bottom departments in the same frame so leaders can compare playbooks and remediation targets."
          type="bar"
          data={chartData.topBottomDepartments}
          options={chartOptions()}
          drillField="department"
          onDrill={setDrilldown}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <RankingTable title="Top 10 Savings Projects" rows={intelligence.topSavingsProjects} metricKey="annual_savings_usd" metricLabel="Savings" metricFormatter={formatCurrency} />
        <RankingTable title="Bottom 10 Savings Projects" rows={intelligence.bottomSavingsProjects} metricKey="annual_savings_usd" metricLabel="Savings" metricFormatter={formatCurrency} />
        <RankingTable title="Top 10 ROI Projects" rows={intelligence.topRoiProjects} metricKey="roi_percent" metricLabel="ROI" metricFormatter={formatPercent} />
        <RankingTable title="Bottom 10 ROI Projects" rows={intelligence.bottomRoiProjects} metricKey="roi_percent" metricLabel="ROI" metricFormatter={formatPercent} />
      </div>
    </section>
  );
});