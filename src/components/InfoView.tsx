import type { ReactNode } from 'react';
import { TIMETABLE } from '../data/network';
import { isIOS } from '../utils/hooks';
import { Theme, update, useStore } from '../utils/store';
import { formatDateShort } from '../utils/time';
import { InstallCard } from './InstallCard';
import { Page } from './ui';

const OFFICIAL_APP = {
  ios: 'https://apps.apple.com/es/app/alicante-bus/id1040157627',
  android: 'https://play.google.com/store/apps/details?id=com.cuatroochenta.subusalicante',
};

const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
    {children}
  </a>
);

const THEMES: Array<[Theme, string]> = [
  ['auto', 'Automático'],
  ['light', 'Claro'],
  ['dark', 'Oscuro'],
];

export function InfoView() {
  const { theme } = useStore();
  return (
    <>
      <header className="x-safe mx-auto max-w-2xl pt-[max(1.25rem,env(safe-area-inset-top))]">
        <h1 className="px-1 pt-2 text-2xl font-extrabold tracking-tight">Información</h1>
      </header>
      <Page>
        <section className="card space-y-3 p-4 text-[15px] leading-relaxed">
          <h2 className="text-base font-bold">Horas previstas, no tiempo real</h2>
          <p>
            Esta app usa el horario oficial. No sabe dónde está cada bus ni si va con retraso. Para ver la espera en
            directo y los avisos, usa la{' '}
            <Out href={isIOS() ? OFFICIAL_APP.ios : OFFICIAL_APP.android}>app oficial Alicante Bus</Out>.
          </p>
          <p>
            En fiestas locales y días con calles cortadas puede haber cambios que el horario no recoja. Compruébalo en
            la <Out href="https://alicante.vectalia.es/">web de Vectalia</Out>, donde también están las tarifas.
          </p>
        </section>

        <section className="card space-y-3 p-4 text-[15px] leading-relaxed">
          <h2 className="text-base font-bold">El horario guardado</h2>
          <p>
            Descargado el <strong>{formatDateShort(TIMETABLE.checkedAt)}</strong>. Llega hasta el{' '}
            <strong>{formatDateShort(TIMETABLE.validTo)}</strong> y se renueva cada madrugada. Para recibirlo basta con
            abrir la app con conexión.
          </p>
          <p>
            El fichero oficial trae errores en los días en que circula cada línea. Aquí se corrigen con lo que publican
            Vectalia y el Ayuntamiento: festivos con horario de domingo, nocturnos solo en fin de semana y vísperas, y
            mercadillo los jueves y sábados.
          </p>
          <p>
            Cubre el bus urbano de Alicante. No incluye las líneas 191 y 192 (días de partido), la lanzadera del
            castillo ni las líneas a San Vicente, Mutxamel, El Campello, la Universidad
            o el aeropuerto.
          </p>
        </section>

        <section className="card space-y-3 p-4">
          <h2 className="font-bold">Aspecto</h2>
          <div role="group" aria-label="Aspecto" className="flex flex-wrap gap-2">
            {THEMES.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={theme === value} onClick={() => update({ theme: value })} className={`chip ${theme === value ? 'chip-on' : ''}`}>
                {label}
              </button>
            ))}
          </div>
        </section>

        <InstallCard always />

        <section className="muted space-y-3 px-1 text-sm leading-relaxed">
          <p>
            Tus paradas y tu ubicación se quedan en este móvil. No hay cuentas, publicidad ni estadísticas de uso.
          </p>
          <p>
            App no oficial, sin relación con Vectalia, la UTE MIA ni el Ayuntamiento de Alicante. Horario: datos de{' '}
            <Out href="https://nap.transportes.gob.es/">UTE MIA en el Punto de Acceso Nacional</Out> (Ministerio de
            Transportes), a través de <Out href="https://mobilitydatabase.org/feeds/gtfs/mdb-2822">Mobility Database</Out>.
          </p>
          <p>
            ¿Vas en tranvía? Prueba <Out href="https://jpm70.github.io/TRAM-Alacant/">TRAM Alacant</Out>. El código de
            esta app está en <Out href="https://github.com/jpm70/Bus-Alacant">GitHub</Out>.
          </p>
        </section>
      </Page>
    </>
  );
}
