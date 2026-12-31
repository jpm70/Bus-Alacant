import { Search, X } from 'lucide-react';

export function SearchBox({
  value,
  onChange,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoFocus?: boolean;
}) {
  return (
    <form role="search" className="relative" onSubmit={(e) => {
      e.preventDefault();
      // «Buscar» en el teclado del móvil: se cierra para ver los resultados.
      (document.activeElement as HTMLElement | null)?.blur();
    }}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-stone-500" aria-hidden="true" />
      <input
        type="text"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-h-13 w-full rounded-2xl bg-white pr-12 pl-11 text-ink ring-1 ring-stone-300 placeholder:text-stone-500 dark:bg-coal dark:text-white dark:ring-white/20 dark:placeholder:text-stone-400"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Borrar"
          className="absolute top-1/2 right-0.5 flex size-12 -translate-y-1/2 items-center justify-center text-stone-500"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      )}
    </form>
  );
}
