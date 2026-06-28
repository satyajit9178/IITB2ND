const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const compactCurrencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const integerFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

const compactIntegerFormatter = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

export function clampNumber(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function parseNumeric(value, fallback = 0) {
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

export function formatCurrency(value, compact = false) {
  const safeValue = clampNumber(parseNumeric(value), 0);
  return compact
    ? compactCurrencyFormatter.format(safeValue)
    : currencyFormatter.format(safeValue);
}

export function formatInteger(value, compact = false) {
  const safeValue = clampNumber(parseNumeric(value), 0);
  return compact
    ? compactIntegerFormatter.format(safeValue)
    : integerFormatter.format(safeValue);
}

export function formatPercent(value) {
  const safeValue = clampNumber(parseNumeric(value), -100, 10000);
  return `${safeValue.toFixed(2)}%`;
}

export function formatDate(value) {
  if (!value) return 'Open';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  }).format(parsed);
}

export function formatLatency(value) {
  if (!Number.isFinite(value)) return '0 ms';
  return `${Math.max(0, Math.round(value))} ms`;
}
