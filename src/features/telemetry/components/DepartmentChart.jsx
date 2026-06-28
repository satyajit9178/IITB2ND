import { formatCurrency, formatInteger } from '../utils/formatters';

export function DepartmentChart({ summary }) {
  const rows = summary.departmentSummary ?? [];
  const maxCount = rows.reduce((max, row) => Math.max(max, row.count), 1);

  return (
    <section className="rounded border border-zinc-300 bg-white p-4 shadow-panel">
      <div className="flex flex-col gap-1 border-b border-zinc-200 pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-700">Department Analytics</p>
          <h2 className="mt-1 text-lg font-black text-zinc-950">Operational Load</h2>
        </div>
        <span className="font-mono text-sm font-bold text-zinc-500">
          {formatInteger(summary.filteredRows)} matching rows
        </span>
      </div>

      <div className="mt-4 grid gap-3">
        {rows.map((row) => (
          <div key={row.department} className="grid gap-1">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate font-bold text-zinc-800">{row.department}</span>
              <span className="font-mono font-semibold text-zinc-500">
                {formatInteger(row.count)} / {formatCurrency(row.savings, true)}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded bg-stone-200">
              <div
                className="h-full rounded bg-blue-600"
                style={{ width: `${Math.max(5, (row.count / maxCount) * 100)}%` }}
              />
            </div>
          </div>
        ))}

        {!rows.length ? (
          <p className="rounded border border-zinc-200 bg-stone-50 px-3 py-6 text-center text-sm font-semibold text-zinc-500">
            No matching rows
          </p>
        ) : null}
      </div>
    </section>
  );
}
