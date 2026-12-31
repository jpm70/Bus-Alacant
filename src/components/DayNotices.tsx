import { TriangleAlert } from 'lucide-react';
import { getNotices } from '../data/notices';

/** Desvíos y horarios especiales de un día. Sin líneas, los de toda la red. */
export function DayNotices({ date, lines }: { date: string; lines?: string[] }) {
  const notices = getNotices(date, lines);
  if (!notices.length) return null;
  return (
    <div className="flex gap-2.5 rounded-2xl bg-amber-100 px-3.5 py-2.5 text-sm leading-snug text-amber-950 dark:bg-amber-950 dark:text-amber-100">
      <TriangleAlert className="mt-0.5 size-4.5 shrink-0" aria-hidden="true" />
      <ul aria-label="Avisos" className="space-y-1.5">
        {notices.map((n) => (
          <li key={n.text}>
            {n.text}{' '}
            <a href={n.url} target="_blank" rel="noreferrer" className="font-semibold whitespace-nowrap underline underline-offset-2">
              Ver aviso
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
