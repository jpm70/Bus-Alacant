import type { Line, Stop } from '../data/network';

export interface TimelineItem {
  stop: Stop;
  time?: string;
  dim?: boolean;
  current?: boolean;
}

export function StopTimeline({ line, items }: { line: Line; items: TimelineItem[] }) {
  return (
    <ol className="card overflow-hidden py-2">
      {items.map(({ stop, time, dim, current }, i) => (
        <li key={i}>
          <a
            href={`#/parada/${stop.id}/${line.id}`}
            aria-current={current ? 'step' : undefined}
            className={`flex min-h-12 items-stretch gap-3 px-4 active:bg-stone-100 dark:active:bg-white/5 ${
              current ? 'bg-stone-100 dark:bg-white/10' : ''
            }`}
          >
            <span className="relative flex w-4 shrink-0 items-center justify-center" aria-hidden="true">
              <span
                style={{ background: line.color }}
                className={`absolute left-1/2 w-1 -translate-x-1/2 ${i === 0 ? 'top-1/2' : 'top-0'} ${
                  i === items.length - 1 ? 'bottom-1/2' : 'bottom-0'
                }`}
              />
              <span
                style={{ borderColor: line.color }}
                className={`relative rounded-full border-[3px] bg-white dark:bg-night ${current ? 'size-4.5' : 'size-3'}`}
              />
            </span>
            <span className={`flex min-w-0 flex-1 items-center py-2 leading-snug ${current ? 'font-bold' : ''} ${dim && !current ? 'muted' : ''}`}>
              {stop.name}
            </span>
            {time && (
              <span className={`flex items-center tabular-nums ${dim && !current ? 'muted' : 'font-semibold'}`}>{time}</span>
            )}
          </a>
        </li>
      ))}
    </ol>
  );
}
