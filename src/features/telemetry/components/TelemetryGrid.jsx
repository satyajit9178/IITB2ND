import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { GRID_COLUMNS, ROW_HEIGHT, SORT_HINT_COLUMNS } from '../../../constants/columns';
import { formatCurrency, formatDate, formatInteger, formatPercent } from '../utils/formatters';

function getSortMeta(sorters, columnKey) {
  const index = sorters.findIndex((sorter) => sorter.key === columnKey);
  if (index === -1) return null;
  return {
    priority: index + 1,
    direction: sorters[index].direction,
  };
}

function StatusBadge({ status }) {
  const normalized = String(status || 'Unknown').toLowerCase();
  const classes = {
    active: 'bg-amber-100 text-amber-900 border-amber-300',
    completed: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    failed: 'bg-red-100 text-red-800 border-red-300',
    planned: 'bg-blue-100 text-blue-800 border-blue-300',
  };

  return (
    <span className={`inline-flex max-w-full items-center rounded border px-2 py-1 text-xs font-black ${classes[normalized] ?? 'bg-zinc-100 text-zinc-700 border-zinc-300'}`}>
      <span className="truncate">{status || 'Unknown'}</span>
    </span>
  );
}

function BoolBadge({ value }) {
  const enabled = String(value).toLowerCase() === 'yes';
  return (
    <span className={`inline-flex rounded border px-2 py-1 text-xs font-black ${
      enabled
        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
        : 'border-zinc-300 bg-stone-50 text-zinc-600'
    }`}
    >
      {enabled ? 'Yes' : 'No'}
    </span>
  );
}

function renderCell(row, column) {
  const value = row[column.key];

  if (column.key === 'project_status') {
    return <StatusBadge status={value} />;
  }

  if (column.key === 'ai_enabled' || column.key === 'cloud_deployment') {
    return <BoolBadge value={value} />;
  }

  if (column.money) {
    return formatCurrency(value);
  }

  if (column.percent) {
    return formatPercent(value);
  }

  if (column.numeric) {
    return formatInteger(value);
  }

  if (column.key === 'start_date' || column.key === 'completion_date') {
    return formatDate(value);
  }

  return value || '-';
}

const GridRow = memo(function GridRow({ row, columns, gridTemplateColumns, slotIndex }) {
  return (
    <div
      className={`telemetry-row absolute left-0 right-0 grid border-b border-zinc-200 text-sm ${
        row._alert ? 'row-alert' : ''
      }`}
      style={{
        gridTemplateColumns,
        height: ROW_HEIGHT,
        transform: `translateY(${slotIndex * ROW_HEIGHT}px)`,
      }}
    >
      {columns.map((column) => (
        <div
          key={column.key}
          className={`flex min-w-0 items-center px-3 ${
            column.align === 'right' ? 'justify-end text-right font-mono' : 'justify-start'
          }`}
          title={String(row[column.key] ?? '')}
        >
          <span className="truncate">{renderCell(row, column)}</span>
        </div>
      ))}
    </div>
  );
});

function GridHeader({ columns, gridTemplateColumns, sorters, onSort }) {
  return (
    <div
      className="grid min-w-max border-b border-zinc-300 bg-zinc-950 text-xs font-black uppercase tracking-[0.1em] text-zinc-100"
      style={{ gridTemplateColumns }}
    >
      {columns.map((column) => {
        const sortMeta = getSortMeta(sorters, column.key);
        const isRubricSort = SORT_HINT_COLUMNS.has(column.key);

        return (
          <button
            key={column.key}
            type="button"
            disabled={!column.sortable}
            onClick={(event) => onSort(column.key, event.shiftKey)}
            className={`flex h-11 min-w-0 items-center gap-2 border-r border-zinc-800 px-3 text-left last:border-r-0 ${
              column.align === 'right' ? 'justify-end' : 'justify-start'
            } ${column.sortable ? 'hover:bg-zinc-800' : ''}`}
          >
            <span className="truncate">{column.label}</span>
            {sortMeta ? (
              <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-950">
                {sortMeta.direction === 'asc' ? 'ASC' : 'DESC'} {sortMeta.priority}
              </span>
            ) : isRubricSort ? (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function TelemetryGrid({
  rows = [],
  startIndex = 0,
  endIndex = 0,
  totalRows = 0,
  totalHeight = 0,
  offsetY = 0,
  sorters = [],
  onSort,
  onViewportChange,
}) {
  const scrollerRef = useRef(null);
  const rafRef = useRef(null);
  const gridTemplateColumns = useMemo(
    () => GRID_COLUMNS.map((column) => column.width).join(' '),
    [],
  );

  const updateViewport = useCallback(() => {
    const element = scrollerRef.current;
    if (!element) return;

    onViewportChange({
      scrollTop: element.scrollTop,
      height: element.clientHeight,
    });
  }, [onViewportChange]);

  const handleScroll = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      updateViewport();
    });
  }, [updateViewport]);

  useEffect(() => {
    updateViewport();
  }, [updateViewport]);

  useEffect(() => {
    const element = scrollerRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(updateViewport);
    observer.observe(element);
    return () => observer.disconnect();
  }, [updateViewport]);

  useEffect(() => () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
  }, []);

  return (
    <section className="overflow-hidden rounded border border-zinc-300 bg-white shadow-panel">
      <div className="flex flex-col gap-1 border-b border-zinc-200 p-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-zinc-600">Virtual DOM Grid</p>
          <h2 className="mt-1 text-lg font-black text-zinc-950">Telemetry Matrix</h2>
        </div>
        <span className="font-mono text-sm font-bold text-zinc-500">
          {totalRows.toLocaleString()} rows / window {Math.min(startIndex + 1, totalRows).toLocaleString()}-
          {endIndex.toLocaleString()}
        </span>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-max">
          <GridHeader
            columns={GRID_COLUMNS}
            gridTemplateColumns={gridTemplateColumns}
            sorters={sorters}
            onSort={onSort}
          />

          <div
            ref={scrollerRef}
            onScroll={handleScroll}
            className="h-[58vh] min-h-[500px] overflow-auto bg-stone-50"
          >
            <div
              className="relative min-w-max"
              style={{
                height: Math.max(totalHeight, ROW_HEIGHT),
              }}
            >
              <div
                className="absolute left-0 right-0 top-0"
                style={{ transform: `translateY(${offsetY}px)` }}
              >
                {rows.map((row, slotIndex) => (
                  <GridRow
                    key={`slot-${slotIndex}`}
                    row={row}
                    columns={GRID_COLUMNS}
                    gridTemplateColumns={gridTemplateColumns}
                    slotIndex={slotIndex}
                  />
                ))}
              </div>

              {!rows.length ? (
                <div className="absolute inset-x-0 top-10 mx-auto w-fit rounded border border-zinc-300 bg-white px-4 py-3 text-sm font-bold text-zinc-500">
                  No rows match the current view
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

