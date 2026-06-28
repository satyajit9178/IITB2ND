import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_LAYOUT } from '../../../constants/layout';
import { GRID_COLUMNS, GRID_OVERSCAN, ROW_HEIGHT } from '../../../constants/columns';
import { useLocalStorage } from '../../../hooks/useLocalStorage';
import { downloadCsvString } from '../utils/csvExport';

const CSV_URL = '/rpa_database_2026.csv';
const STREAM_BOOT_TIMEOUT_MS = 10000;

const INITIAL_SNAPSHOT = {
  rows: [],
  startIndex: 0,
  endIndex: 0,
  totalRows: 0,
  totalHeight: 0,
  offsetY: 0,
  categories: {
    automation_type: [],
    department: [],
    industry: [],
  },
  metrics: {
    baselineRows: 0,
    streamedRows: 0,
    batches: 0,
    lastBatchSize: 0,
    activeRobots: 0,
    cumulativeSavings: 0,
    lastAppliedAt: null,
  },
  summary: {
    departmentSummary: [],
    statusCounts: {},
    aiEnabled: 0,
    cloudEnabled: 0,
    totalRobots: 0,
    totalSavings: 0,
    filteredRows: 0,
  },
  computeMs: 0,
};

function nextSorters(currentSorters, columnKey, isMultiSort) {
  const existingIndex = currentSorters.findIndex((sorter) => sorter.key === columnKey);

  if (!isMultiSort) {
    if (existingIndex === -1) {
      return [{ key: columnKey, direction: 'asc' }];
    }

    const currentDirection = currentSorters[existingIndex].direction;
    if (currentDirection === 'asc') {
      return [{ key: columnKey, direction: 'desc' }];
    }

    return [];
  }

  if (existingIndex === -1) {
    return [...currentSorters, { key: columnKey, direction: 'asc' }];
  }

  const next = [...currentSorters];
  const currentDirection = next[existingIndex].direction;

  if (currentDirection === 'asc') {
    next[existingIndex] = { key: columnKey, direction: 'desc' };
    return next;
  }

  next.splice(existingIndex, 1);
  return next;
}

export function useTelemetryEngine() {
  const workerRef = useRef(null);
  const streamStartedRef = useRef(false);
  const pausedRef = useRef(false);
  const queuedRowsRef = useRef([]);
  const queuedBatchesRef = useRef(0);
  const queryRef = useRef({
    search: '',
    filters: {
      automation_type: [],
      department: [],
      industry: [],
    },
    sorters: [],
  });

  const [status, setStatus] = useState('booting');
  const [error, setError] = useState('');
  const [snapshot, setSnapshot] = useState(INITIAL_SNAPSHOT);
  const [isPaused, setIsPaused] = useState(false);
  const [queueState, setQueueState] = useState({ rows: 0, batches: 0 });
  const [search, setSearchState] = useState('');
  const [filters, setFilters] = useState(queryRef.current.filters);
  const [sorters, setSorters] = useState([]);
  const [layout, setLayout] = useLocalStorage('rpa-monitor-layout', DEFAULT_LAYOUT);
  const [analyticsReport, setAnalyticsReport] = useState(null);
  const [analyticsStatus, setAnalyticsStatus] = useState('idle');
  const [analyticsError, setAnalyticsError] = useState('');
  const [isAnalyticsOpen, setIsAnalyticsOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const snapshotVersionRef = useRef(0);
  const reportSnapshotVersionRef = useRef(-1);

  const postToWorker = useCallback((type, payload = {}) => {
    workerRef.current?.postMessage({ type, payload });
  }, []);

  const syncQuery = useCallback((partialQuery) => {
    queryRef.current = {
      ...queryRef.current,
      ...partialQuery,
    };
    postToWorker('setQuery', queryRef.current);
  }, [postToWorker]);

  useEffect(() => {
    const worker = new Worker(new URL('../workers/telemetry.worker.js', import.meta.url), {
      type: 'module',
    });

    workerRef.current = worker;
    let cancelled = false;

    worker.onmessage = (event) => {
      const { type, payload, reason } = event.data ?? {};

      if (type === 'analyticsReport') {
        setAnalyticsReport(payload);
        setAnalyticsStatus('ready');
        setAnalyticsError('');
        reportSnapshotVersionRef.current = snapshotVersionRef.current;
        return;
      }

      if (type === 'exportReady') {
        downloadCsvString(payload.csv);
        setIsExporting(false);
        return;
      }

      if (type !== 'snapshot') return;

      setSnapshot({
        ...payload,
        rows: payload.rows ?? payload.visibleRows ?? [],
      });
      if (reason === 'ready') {
        setStatus('ready');
      } else if (!pausedRef.current) {
        setStatus('streaming');
      }
    };

    worker.onerror = (workerError) => {
      setStatus('error');
      setError(workerError.message || 'Telemetry worker failed.');
    };

    async function loadCsv() {
      try {
        setStatus('loading-csv');
        const response = await fetch(CSV_URL);

        if (!response.ok) {
          throw new Error(`CSV request failed with HTTP ${response.status}`);
        }

        const csvText = await response.text();
        if (!cancelled) {
          worker.postMessage({ type: 'initCsv', payload: { csvText } });
        }
      } catch (loadError) {
        setStatus('error');
        setError(loadError.message || 'Could not load the CSV dataset.');
      }
    }

    loadCsv();

    return () => {
      cancelled = true;
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (status !== 'ready' || streamStartedRef.current) return;

    let bootTimer = window.setTimeout(() => {
      if (!streamStartedRef.current) {
        setStatus('error');
        setError('The official dataStream.js initializer was not found.');
      }
    }, STREAM_BOOT_TIMEOUT_MS);

    if (typeof window.initializeRpaStream === 'function') {
      streamStartedRef.current = true;
      window.clearTimeout(bootTimer);
      setStatus('streaming');

      window.initializeRpaStream((incomingBatch) => {
        if (pausedRef.current) {
          queuedRowsRef.current.push(...incomingBatch);
          queuedBatchesRef.current += 1;
          setQueueState({
            rows: queuedRowsRef.current.length,
            batches: queuedBatchesRef.current,
          });
          return;
        }

        postToWorker('applyBatch', { batch: incomingBatch });
      }, CSV_URL);
    }

    return () => window.clearTimeout(bootTimer);
  }, [postToWorker, status]);

  const setSearch = useCallback((value) => {
    setSearchState(value);
    syncQuery({ search: value });
  }, [syncQuery]);

  const toggleFilterValue = useCallback((field, value) => {
    setFilters((currentFilters) => {
      const selected = currentFilters[field] ?? [];
      const exists = selected.includes(value);
      const nextFieldValues = exists
        ? selected.filter((item) => item !== value)
        : [...selected, value];
      const nextFilters = {
        ...currentFilters,
        [field]: nextFieldValues,
      };

      syncQuery({ filters: nextFilters });
      return nextFilters;
    });
  }, [syncQuery]);

  const clearFilter = useCallback((field) => {
    setFilters((currentFilters) => {
      const nextFilters = {
        ...currentFilters,
        [field]: [],
      };

      syncQuery({ filters: nextFilters });
      return nextFilters;
    });
  }, [syncQuery]);

  const clearAllFilters = useCallback(() => {
    const nextFilters = {
      automation_type: [],
      department: [],
      industry: [],
    };
    setFilters(nextFilters);
    syncQuery({ filters: nextFilters });
  }, [syncQuery]);

  const toggleSort = useCallback((columnKey, isMultiSort = false) => {
    setSorters((currentSorters) => {
      const next = nextSorters(currentSorters, columnKey, isMultiSort);
      syncQuery({ sorters: next });
      return next;
    });
  }, [syncQuery]);

  const setViewport = useCallback((viewportState) => {
    postToWorker('setViewport', {
      rowHeight: ROW_HEIGHT,
      overscan: GRID_OVERSCAN,
      ...viewportState,
    });
  }, [postToWorker]);

  const requestAnalyticsView = useCallback(() => {
    if (!pausedRef.current) {
      setAnalyticsError('Pause the telemetry stream before generating Analytics View.');
      return;
    }

    // If we already have a cached report for this exact snapshot, just show it
    if (
      analyticsReport &&
      reportSnapshotVersionRef.current === snapshotVersionRef.current
    ) {
      setIsAnalyticsOpen(true);
      setAnalyticsStatus('ready');
      setAnalyticsError('');
      return;
    }

    // New snapshot — compute fresh analytics
    setIsAnalyticsOpen(true);
    setAnalyticsStatus('building');
    setAnalyticsError('');
    postToWorker('generateAnalytics');
  }, [postToWorker, analyticsReport]);

  const clearAnalyticsView = useCallback(() => {
    // Only toggle visibility — keep cached report alive
    setIsAnalyticsOpen(false);
    setAnalyticsError('');
  }, []);

  const exportSnapshot = useCallback(() => {
    if (isExporting) return;
    setIsExporting(true);
    
    postToWorker('exportSnapshot', {
      columnKeys: GRID_COLUMNS.map(c => c.key),
      columnLabels: GRID_COLUMNS.map(c => c.label),
    });
  }, [isExporting, postToWorker]);

  const togglePaused = useCallback(() => {
    setIsPaused((current) => {
      const nextPaused = !current;
      pausedRef.current = nextPaused;

      if (!nextPaused) {
        // Resuming — close analytics overlay & invalidate cached report
        setIsAnalyticsOpen(false);
        setAnalyticsReport(null);
        setAnalyticsStatus('idle');
        setAnalyticsError('');
        reportSnapshotVersionRef.current = -1;

        if (queuedRowsRef.current.length) {
          const batch = queuedRowsRef.current;
          queuedRowsRef.current = [];
          queuedBatchesRef.current = 0;
          setQueueState({ rows: 0, batches: 0 });
          postToWorker('applyBatch', { batch });
        }
      } else {
        // Pausing — new snapshot version
        snapshotVersionRef.current += 1;
        setStatus('paused');
      }

      return nextPaused;
    });
  }, [postToWorker]);

  const toggleLayout = useCallback((panelKey) => {
    setLayout((currentLayout) => ({
      ...currentLayout,
      [panelKey]: !currentLayout[panelKey],
    }));
  }, [setLayout]);

  const resetLayout = useCallback(() => {
    setLayout(DEFAULT_LAYOUT);
  }, [setLayout]);

  const hasActiveFilters = useMemo(
    () => Object.values(filters).some((values) => values.length > 0),
    [filters],
  );

  return {
    status,
    error,
    snapshot,
    isPaused,
    queueState,
    analyticsReport,
    analyticsStatus,
    analyticsError,
    isAnalyticsOpen,
    isExporting,
    search,
    filters,
    sorters,
    layout,
    hasActiveFilters,
    setSearch,
    toggleFilterValue,
    clearFilter,
    clearAllFilters,
    requestAnalyticsView,
    clearAnalyticsView,
    exportSnapshot,
    toggleSort,
    setViewport,
    togglePaused,
    toggleLayout,
    resetLayout,
  };
}

