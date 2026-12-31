import { ChevronLeft, Star } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Line } from '../data/network';
import { goBack } from '../utils/hooks';
import { toggleFavorite, useStore } from '../utils/store';

export function LineBadge({ line, small }: { line: Line; small?: boolean }) {
  return (
    <span
      style={{ background: line.color, color: line.text }}
      className={`inline-flex shrink-0 items-center justify-center rounded-lg font-extrabold tabular-nums ring-1 ring-black/10 dark:ring-white/20 ${
        small ? 'h-6 min-w-8 px-1.5 text-xs' : 'h-9 min-w-12 px-2 text-base'
      }`}
    >
      <span className="sr-only">Línea </span>
      {line.id}
    </span>
  );
}

/** Cabecera de las pantallas interiores, siempre a mano con el pulgar. */
export function PageHeader({
  title,
  subtitle,
  back,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back: string;
  children?: ReactNode;
}) {
  return (
    <header className="x-safe sticky top-0 z-20 border-b border-stone-200 bg-paper/95 pt-[env(safe-area-inset-top)] backdrop-blur dark:border-white/10 dark:bg-night/95">
      <div className="mx-auto flex min-h-16 max-w-2xl items-center gap-2 py-2">
        <button
          type="button"
          onClick={() => goBack(back)}
          aria-label="Volver"
          className="-ml-2 flex size-12 shrink-0 items-center justify-center rounded-full active:bg-stone-200 dark:active:bg-white/10"
        >
          <ChevronLeft className="size-7" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg leading-tight font-bold text-balance">{title}</h1>
          {subtitle && <p className="muted text-sm">{subtitle}</p>}
        </div>
        {children}
      </div>
    </header>
  );
}

export function FavoriteButton({ id, name }: { id: string; name: string }) {
  const active = useStore().favorites.includes(id);
  return (
    <button
      type="button"
      onClick={() => toggleFavorite(id)}
      aria-pressed={active}
      aria-label={`${active ? 'Quitar de' : 'Guardar en'} favoritas: ${name}`}
      className="flex size-12 shrink-0 items-center justify-center rounded-full active:bg-stone-200 dark:active:bg-white/10"
    >
      <Star
        className={`size-6 ${active ? 'fill-amber-400 text-amber-500' : 'text-stone-500 dark:text-stone-400'}`}
        aria-hidden="true"
      />
    </button>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return <main className="x-safe mx-auto max-w-2xl space-y-5 pt-4 pb-32">{children}</main>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="card muted p-5 text-center text-[15px]">{children}</p>;
}
