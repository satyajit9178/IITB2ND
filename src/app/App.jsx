import { useTelemetryEngine } from '../features/telemetry/hooks/useTelemetryEngine';
import { ControlBar } from '../features/telemetry/components/ControlBar';
import { DepartmentChart } from '../features/telemetry/components/DepartmentChart';
import { InfrastructurePanel } from '../features/telemetry/components/InfrastructurePanel';
import { KpiStrip } from '../features/telemetry/components/KpiStrip';
import { OperationalIntelligenceCenter } from '../features/telemetry/components/OperationalIntelligenceCenter';
import { StreamInspector } from '../features/telemetry/components/StreamInspector';
import { TelemetryGrid } from '../features/telemetry/components/TelemetryGrid';
import { formatInteger } from '../features/telemetry/utils/formatters';

function statusLabel(status) {
  if (status === 'loading-csv') return 'Loading CSV';
  if (status === 'streaming') return 'Stream Live';
  if (status === 'paused') return 'Paused';
  if (status === 'ready') return 'Ready';
  if (status === 'error') return 'Error';
  return 'Booting';
}

export default function App() {
  const telemetry = useTelemetryEngine();
  const { snapshot, layout, status, error } = telemetry;

  return (
    <main className="min-h-screen bg-stone-100 text-zinc-950">
      <div className="mx-auto flex min-h-screen w-full max-w-[1680px] flex-col gap-4 px-4 py-4 sm:px-5 lg:px-6">
        <header className="flex flex-col gap-3 border-b border-zinc-300 pb-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-emerald-700">
              Phase 2 Control Terminal
            </p>
            <h1 className="mt-2 text-2xl font-black tracking-normal text-zinc-950 sm:text-3xl">
              High-Density Enterprise RPA Monitor
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded border border-zinc-300 bg-white px-3 py-2 font-semibold text-zinc-700 shadow-sm">
              Baseline {formatInteger(snapshot.metrics.baselineRows)}
            </span>
            <span className="rounded border border-emerald-700 bg-emerald-50 px-3 py-2 font-bold text-emerald-800 shadow-sm">
              {statusLabel(status)}
            </span>
          </div>
        </header>

        {error ? (
          <section className="rounded border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            {error}
          </section>
        ) : null}

        {layout.kpis ? <KpiStrip metrics={snapshot.metrics} /> : null}

        <ControlBar telemetry={telemetry} />

        <div style={{ display: telemetry.isAnalyticsOpen ? undefined : 'none' }}>
          <OperationalIntelligenceCenter
            report={telemetry.analyticsReport}
            status={telemetry.analyticsStatus}
            onClear={telemetry.clearAnalyticsView}
          />
        </div>

        <section className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_360px]">
          <div className="flex min-w-0 flex-col gap-4">
            {layout.analytics ? <DepartmentChart summary={snapshot.summary} /> : null}
            {layout.grid ? (
              <TelemetryGrid
                rows={snapshot.rows}
                startIndex={snapshot.startIndex}
                endIndex={snapshot.endIndex}
                totalRows={snapshot.totalRows}
                totalHeight={snapshot.totalHeight}
                offsetY={snapshot.offsetY}
                sorters={telemetry.sorters}
                onSort={telemetry.toggleSort}
                onViewportChange={telemetry.setViewport}
              />
            ) : null}
          </div>

          <aside className="flex min-w-0 flex-col gap-4">
            {layout.infrastructure ? <InfrastructurePanel summary={snapshot.summary} /> : null}
            {layout.stream ? (
              <StreamInspector
                status={status}
                snapshot={snapshot}
                queueState={telemetry.queueState}
                isPaused={telemetry.isPaused}
              />
            ) : null}
          </aside>
        </section>
      </div>
    </main>
  );
}
