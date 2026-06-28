/**
 * Triggers a browser download of a CSV string.
 * The CSV string is expected to be fully built (header + rows + escaping)
 * before reaching this function — all heavy work happens in the Web Worker.
 */

function buildFilename() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  return `snapshot_${date}_${time}.csv`;
}

export function downloadCsvString(csvString) {
  // UTF-8 BOM so Excel and other tools detect encoding correctly
  const bom = '\uFEFF';
  const blob = new Blob([bom + csvString], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = buildFilename();
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();

  // Cleanup after a tick to ensure the download starts
  setTimeout(() => {
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }, 100);
}
