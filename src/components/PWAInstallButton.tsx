import React, {useState} from 'react';
import {Download, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#D4DBD0] bg-white px-3 py-2 text-xs font-semibold text-[#18221B] transition-colors hover:bg-[#EEF2EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B4332] whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4 text-[#1B4332]" aria-hidden="true" />
        <span>Instalar en celular</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#D4DBD0] bg-white px-3 py-2 text-xs font-semibold text-[#18221B] transition-colors hover:bg-[#EEF2EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B4332] whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4 text-[#1B4332]" aria-hidden="true" />
          <span>Instalar App</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-sm rounded-2xl border border-[#E2E6DF] bg-white p-6 shadow-xl">
              <div className="flex items-start justify-between gap-4">
                <h3
                  id="ios-install-title"
                  className="text-lg font-bold text-[#18221B]"
                >
                  Instalar en iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar"
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-[#526056] hover:bg-[#F1F4EE]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-2 text-sm text-[#3A473D]">
                <li>
                  1. Toca el botón <strong>Compartir</strong> en la barra de
                  Safari.
                </li>
                <li>
                  2. Desliza hacia abajo y selecciona{' '}
                  <strong>Agregar a inicio</strong>.
                </li>
                <li>
                  3. Así podrás abrir <strong>Finca El Retiro</strong> sin
                  internet desde tu pantalla principal.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 h-11 w-full rounded-xl bg-[#1B4332] text-sm font-semibold text-white transition-colors hover:bg-[#143325]"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
