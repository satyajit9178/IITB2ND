import { formatCurrency, formatInteger, formatLatency } from '../utils/formatters';

function InspectorRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-zinc-200 py-2 last:border-b-0">
      <span className="text-sm font-semibold text-zinc-500">{label}</span>
      <span className="font-mono text-sm font-black text-zinc-950">{value}</span>
    </div>
  );
}

function formatLastApplied(timestamp) {
  if (!timestamp) return 'Waiting';
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(timestamp));
}

export function StreamInspector({ status, snapshot, queueState, isPaused }) {
  const { metrics } = snapshot;

  return (
    <section className="rounded border border-zinc-300 bg-white p-4 shadow-panel">
      <div className="flex items-start justify-between gap-3 border-b border-zinc-200 pb-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">Stream Inspector</p>
          <h2 className="mt-1 text-lg font-black text-zinc-950">Pipeline Health</h2>
        </div>
        <span
          className={`rounded px-2 py-1 text-xs font-black uppercase tracking-[0.12em] ${
            isPaused ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'
          }`}
        >
          {status}
        </span>
      </div>

      <div className="mt-3">
        <InspectorRow label="Batches" value={formatInteger(metrics.batches)} />
        <InspectorRow label="Latest Payload" value={formatInteger(metrics.lastBatchSize)} />
        <InspectorRow label="Queued Rows" value={formatInteger(queueState.rows)} />
        <InspectorRow label="Queued Batches" value={formatInteger(queueState.batches)} />
        <InspectorRow label="Filtered Rows" value={formatInteger(snapshot.totalRows)} />
        <InspectorRow label="Visible Window" value={`${formatInteger(snapshot.startIndex + 1)}-${formatInteger(snapshot.endIndex)}`} />
        <InspectorRow label="Query Compute" value={formatLatency(snapshot.computeMs)} />
        <InspectorRow label="Last Tick" value={formatLastApplied(metrics.lastAppliedAt)} />
        <InspectorRow label="Savings Streamed" value={formatCurrency(metrics.cumulativeSavings, true)} />
      </div>
    </section>
  );
}
