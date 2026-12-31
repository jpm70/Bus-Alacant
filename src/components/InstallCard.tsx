import { Download, Share, X } from 'lucide-react';
import { isIOS, isStandalone, useInstall } from '../utils/hooks';
import { update, useStore } from '../utils/store';

export function InstallCard({ always }: { always?: boolean }) {
  const { canPrompt, prompt } = useInstall();
  const { hideInstall } = useStore();
  if (isStandalone() || (hideInstall && !always)) return null;
  const ios = isIOS();
  if (!ios && !canPrompt && !always) return null;

  return (
    <section className="card relative p-4 pr-12">
      <h2 className="font-bold">Ponla en tu pantalla de inicio</h2>
      <p className="muted mt-1 text-[15px]">
        {ios ? (
          <>
            En Safari, pulsa Compartir <Share className="inline size-4 -translate-y-0.5" aria-hidden="true" /> y
            después «Añadir a pantalla de inicio». Se abrirá como una app y funcionará sin conexión.
          </>
        ) : canPrompt ? (
          'Se abre como una app y funciona sin conexión.'
        ) : (
          'En el menú del navegador, elige «Instalar aplicación» o «Añadir a pantalla de inicio».'
        )}
      </p>
      {canPrompt && (
        <button type="button" onClick={prompt} className="btn-primary mt-3">
          <Download className="size-5" aria-hidden="true" />
          Instalar
        </button>
      )}
      {!always && (
        <button
          type="button"
          onClick={() => update({ hideInstall: true })}
          aria-label="Ocultar"
          className="absolute top-1 right-1 flex size-11 items-center justify-center text-stone-500"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      )}
    </section>
  );
}
