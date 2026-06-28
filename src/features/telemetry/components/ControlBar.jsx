import { useCallback, useEffect, useRef, useState } from 'react';
import { FILTER_FIELDS } from '../../../constants/columns';
import { DEFAULT_LAYOUT, LAYOUT_LABELS } from '../../../constants/layout';
import { MultiSelectFilter } from './MultiSelectFilter';

export function ControlBar({ telemetry }) {
  const controlsRef = useRef(null);
  const [openMenu, setOpenMenu] = useState(null);
  const {
    snapshot,
    search,
    filters,
    isPaused,
    queueState,
    analyticsStatus,
    analyticsError,
    layout,
    hasActiveFilters,
    setSearch,
    toggleFilterValue,
    clearFilter,
    clearAllFilters,
    requestAnalyticsView,
    exportSnapshot,
    togglePaused,
    toggleLayout,
    resetLayout,
    isExporting,
  } = telemetry;

  const setExclusiveMenu = useCallback((menuKey, isOpen) => {
    setOpenMenu(isOpen ? menuKey : null);
  }, []);

  useEffect(() => {
    function handlePointerDown(event) {
      if (!controlsRef.current?.contains(event.target)) {
        setOpenMenu(null);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpenMenu(null);
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <section ref={controlsRef} className="rounded border border-zinc-300 bg-white p-3 shadow-panel">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-1 flex-col gap-3 lg:flex-row lg:items-center">
          <button
            type="button"
            onClick={togglePaused}
            className={`h-10 rounded border px-4 text-sm font-black uppercase tracking-[0.12em] transition ${
              isPaused
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-zinc-900 bg-zinc-950 text-white hover:bg-zinc-800'
            }`}
          >
            {isPaused ? 'Play' : 'Pause'}
          </button>

          <button
            type="button"
            onClick={requestAnalyticsView}
            disabled={!isPaused || analyticsStatus === 'building'}
            className={`h-10 rounded border px-4 text-sm font-black uppercase tracking-[0.12em] transition ${
              isPaused
                ? 'border-blue-700 bg-blue-700 text-white hover:bg-blue-800'
                : 'cursor-not-allowed border-zinc-300 bg-zinc-100 text-zinc-400'
            }`}
          >
            {analyticsStatus === 'building' ? 'Building...' : 'Analytics View'}
          </button>

          <button
            type="button"
            onClick={exportSnapshot}
            disabled={!isPaused || isExporting}
            className={`h-10 rounded border px-4 text-sm font-black uppercase tracking-[0.12em] transition ${
              isPaused
                ? 'border-purple-700 bg-purple-700 text-white hover:bg-purple-800'
                : 'cursor-not-allowed border-zinc-300 bg-zinc-100 text-zinc-400'
            }`}
          >
            {isExporting ? 'Exporting...' : 'Snapshot Export'}
          </button>

          <div className="min-w-0 flex-1">
            <label className="sr-only" htmlFor="global-search">
              Search telemetry fields
            </label>
            <input
              id="global-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search project, company, partner, country"
              className="h-10 w-full rounded border border-zinc-300 bg-stone-50 px-3 text-sm font-semibold outline-none transition placeholder:text-zinc-400 focus:border-blue-600 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {FILTER_FIELDS.map((field) => (
              <MultiSelectFilter
                key={field.key}
                id={`filter-${field.key}`}
                label={field.label}
                options={snapshot.categories[field.key] ?? []}
                selected={filters[field.key] ?? []}
                isOpen={openMenu === field.key}
                onOpenChange={(isOpen) => setExclusiveMenu(field.key, isOpen)}
                onToggle={(value) => toggleFilterValue(field.key, value)}
                onClear={() => clearFilter(field.key)}
              />
            ))}

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="h-10 rounded border border-zinc-300 bg-white px-3 text-sm font-bold text-zinc-700 hover:border-red-300 hover:text-red-700"
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPaused ? (
            <span className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
              Queue {queueState.rows} rows / {queueState.batches} batches
            </span>
          ) : null}

          <div className="relative">
            <button
              type="button"
              aria-expanded={openMenu === 'layout'}
              aria-controls="layout-menu"
              onClick={() => setExclusiveMenu('layout', openMenu !== 'layout')}
              className={`flex h-10 cursor-pointer items-center rounded border px-3 text-sm font-bold transition ${
                openMenu === 'layout'
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900 shadow-sm'
                  : 'border-zinc-300 bg-stone-50 text-zinc-700 hover:bg-white'
              }`}
            >
              Layout
            </button>

            {openMenu === 'layout' ? (
              <div
                id="layout-menu"
                className="absolute right-0 z-30 mt-2 w-64 rounded border border-emerald-200 bg-white p-3 shadow-panel"
              >
                <div className="grid gap-2">
                  {Object.keys(DEFAULT_LAYOUT).map((panelKey) => (
                    <label key={panelKey} className="flex items-center gap-2 text-sm font-semibold text-zinc-700">
                      <input
                        type="checkbox"
                        checked={Boolean(layout[panelKey])}
                        onChange={() => toggleLayout(panelKey)}
                        className="h-4 w-4 accent-emerald-700"
                      />
                      {LAYOUT_LABELS[panelKey]}
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={resetLayout}
                  className="mt-3 h-9 w-full rounded border border-zinc-300 text-sm font-bold text-zinc-700 hover:border-emerald-700 hover:text-emerald-800"
                >
                  Reset Layout
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {analyticsError ? (
        <div className="mt-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
          {analyticsError}
        </div>
      ) : null}
    </section>
  );
}