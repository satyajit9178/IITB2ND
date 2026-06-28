import { formatCurrency, formatInteger } from '../utils/formatters';

function MetricCard({ label, value, tone, detail }) {
  const toneClasses = {
    emerald: 'border-emerald-500 bg-emerald-50 text-emerald-900',
    blue: 'border-blue-500 bg-blue-50 text-blue-900',
    amber: 'border-amber-500 bg-amber-50 text-amber-950',
  };

  return (
    <article className={`rounded border-l-4 bg-white p-4 shadow-panel ${toneClasses[tone]}`}>
      <p className="text-xs font-bold uppercase tracking-[0.18em] opacity-70">{label}</p>
      <p className="mt-2 font-mono text-2xl font-black tracking-normal sm:text-3xl">{value}</p>
      <p className="mt-1 text-xs font-semibold opacity-70">{detail}</p>
    </article>
  );
}

export function KpiStrip({ metrics }) {
  return (
    <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <MetricCard
        label="Total Streamed Rows"
        value={formatInteger(metrics.streamedRows)}
        detail={`${formatInteger(metrics.batches)} batches received`}
        tone="blue"
      />
      <MetricCard
        label="Active Robots Deployed"
        value={formatInteger(metrics.activeRobots, true)}
        detail={`${formatInteger(metrics.lastBatchSize)} rows in latest payload`}
        tone="emerald"
      />
      <MetricCard
        label="Global Cumulative Savings"
        value={formatCurrency(metrics.cumulativeSavings, true)}
        detail="Running sum from received telemetry"
        tone="amber"
      />
    </section>
  );
}
