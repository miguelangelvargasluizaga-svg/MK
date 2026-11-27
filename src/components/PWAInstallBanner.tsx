import React, { useState } from 'react';
import { Download, RefreshCw, Share, X } from 'lucide-react';

interface PWAInstallBannerProps {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  needRefresh: boolean;
  updateError: string | null;
  onInstall: () => Promise<boolean>;
  onApplyUpdate: () => Promise<void>;
  onRecoverUpdate: () => Promise<void>;
}

export const PWAInstallButton: React.FC<{
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstall: () => Promise<boolean>;
}> = ({ isInstallable, isInstalled, isIOS, onInstall }) => {
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void onInstall()}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#27826B] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1f6a57] whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4" />
        Instalar aplicación
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#142D43] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0"
        >
          <Share className="h-3.5 w-3.5" />
          Instalar en iOS
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="ios-install-title">
            <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-start justify-between gap-2">
                <h3 id="ios-install-title" className="text-base font-semibold text-[#142D43] dark:text-white">
                  Instalar INFRACHECK en iPhone / iPad
                </h3>
                <button
                  type="button"
                  aria-label="Cerrar guía"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 list-decimal space-y-2 pl-4 text-sm text-slate-700 dark:text-slate-300">
                <li>Toque el botón <strong>Compartir</strong> en la barra de Safari.</li>
                <li>Seleccione <strong>Agregar a inicio</strong>.</li>
                <li>Abra la app desde el ícono y verifique la preparación offline en Inicio.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[44px] rounded-lg bg-[#142D43] py-2 text-sm font-medium text-white hover:bg-[#1e405e]"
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

export const PWAUpdateBanner: React.FC<Pick<
  PWAInstallBannerProps,
  'needRefresh' | 'updateError' | 'onApplyUpdate' | 'onRecoverUpdate'
>> = ({ needRefresh, updateError, onApplyUpdate, onRecoverUpdate }) => {
  if (!needRefresh && !updateError) return null;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100"
    >
      <div className="flex items-center gap-2 font-medium">
        <RefreshCw className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
        <span>
          {updateError
            ? updateError
            : 'Actualización disponible. Sus datos en IndexedDB se conservarán intactos al actualizar.'}
        </span>
      </div>
      <div className="flex items-center gap-2">
        {needRefresh && (
          <button
            type="button"
            onClick={() => void onApplyUpdate()}
            className="min-h-[36px] rounded-lg bg-[#142D43] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1f4261]"
          >
            Aplicar actualización segura
          </button>
        )}
        {updateError && (
          <button
            type="button"
            onClick={() => void onRecoverUpdate()}
            className="min-h-[36px] rounded-lg border border-amber-600 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:text-amber-100"
          >
            Reintentar recuperación
          </button>
        )}
      </div>
    </div>
  );
};
