export function MultiSelectFilter({
  id,
  label,
  options,
  selected,
  isOpen,
  onOpenChange,
  onToggle,
  onClear,
}) {
  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={`${id}-menu`}
        onClick={() => onOpenChange(!isOpen)}
        className={`flex h-10 cursor-pointer items-center rounded border px-3 text-sm font-bold transition ${
          isOpen
            ? 'border-blue-700 bg-blue-50 text-blue-900 shadow-sm'
            : 'border-zinc-300 bg-stone-50 text-zinc-700 hover:bg-white'
        }`}
      >
        {label}
        {selected.length ? (
          <span className="ml-2 rounded bg-zinc-900 px-2 py-0.5 text-xs text-white">{selected.length}</span>
        ) : null}
      </button>

      {isOpen ? (
        <div
          id={`${id}-menu`}
          className="absolute left-0 z-30 mt-2 w-72 rounded border border-blue-200 bg-white p-3 shadow-panel"
        >
          <div className="max-h-72 overflow-y-auto pr-1">
            {options.map((option) => (
              <label
                key={option}
                className="flex min-h-9 items-center gap-2 rounded px-2 text-sm font-semibold text-zinc-700 hover:bg-blue-50"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(option)}
                  onChange={() => onToggle(option)}
                  className="h-4 w-4 accent-blue-700"
                />
                <span className="truncate">{option}</span>
              </label>
            ))}
          </div>

          {selected.length ? (
            <button
              type="button"
              onClick={onClear}
              className="mt-3 h-9 w-full rounded border border-zinc-300 text-sm font-bold text-zinc-700 hover:border-red-300 hover:text-red-700"
            >
              Clear {label}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}