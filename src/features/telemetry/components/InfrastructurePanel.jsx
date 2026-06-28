import { formatCurrency, formatInteger, formatPercent } from '../utils/formatters';

function StatLine({ label, value, tone = 'zinc' }) {
  const toneClass = {
    zinc: 'text-zinc-900',
    emerald: 'text-emerald-800',
    amber: 'text-amber-800',
    red: 'text-red-800',
  };

  return (
    <div className="flex items-center justify-between gap-3 border-b border-zinc-200 py-2 last:border-b-0">
      <span className="text-sm font-semibold text-zinc-500">{label}</span>
      <span className={`font-mono text-sm font-black ${toneClass[tone]}`}>{value}</span>
    </div>
  );
}

export function InfrastructurePanel({ summary }) {
  const filteredRows = Math.max(1, summary.filteredRows);
  const aiPercent = (summary.aiEnabled / filteredRows) * 100;
  const cloudPercent = (summary.cloudEnabled / filteredRows) * 100;
  const failedCount = summary.statusCounts?.Failed ?? 0;
  const activeCount = summary.statusCounts?.Active ?? 0;
  const completedCount = summary.statusCounts?.Completed ?? 0;
  const plannedCount = summary.statusCounts?.Planned ?? 0;

  return (
    <section className="rounded border border-zinc-300 bg-white p-4 shadow-panel">
      <div className="border-b border-zinc-200 pb-3">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">Infrastructure</p>
        <h2 className="mt-1 text-lg font-black text-zinc-950">Deployment State</h2>
      </div>

      <div className="mt-3">
        <StatLine label="AI Enabled" value={formatPercent(aiPercent)} tone="emerald" />
        <StatLine label="Cloud Deployment" value={formatPercent(cloudPercent)} tone="emerald" />
        <StatLine label="Active Projects" value={formatInteger(activeCount)} tone="amber" />
        <StatLine label="Completed Projects" value={formatInteger(completedCount)} />
        <StatLine label="Planned Projects" value={formatInteger(plannedCount)} />
        <StatLine label="Failed Projects" value={formatInteger(failedCount)} tone={failedCount ? 'red' : 'zinc'} />
        <StatLine label="Filtered Robots" value={formatInteger(summary.totalRobots, true)} />
        <StatLine label="Filtered Savings" value={formatCurrency(summary.totalSavings, true)} />
      </div>
    </section>
  );
}