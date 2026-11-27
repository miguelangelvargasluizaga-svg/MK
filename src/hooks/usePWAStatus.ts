import { useCallback, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { runOfflineReadinessCheck, type StorageHealthReport } from '../database/storageHealth';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [preparingOffline, setPreparingOffline] = useState<boolean>(true);
  const [swOfflineReady, setSwOfflineReady] = useState<boolean>(false);
  const [needRefresh, setNeedRefresh] = useState<boolean>(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateSwFn, setUpdateSwFn] = useState<((reloadPage?: boolean) => Promise<void>) | null>(null);

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [isIOS, setIsIOS] = useState<boolean>(false);
  const [storageHealth, setStorageHealth] = useState<StorageHealthReport | null>(null);

  const refreshStorageHealth = useCallback(async () => {
    const report = await runOfflineReadinessCheck();
    setStorageHealth(report);
    setPreparingOffline(false);
    return report;
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setNeedRefresh(true);
        },
        onOfflineReady() {
          setSwOfflineReady(true);
          setPreparingOffline(false);
          void refreshStorageHealth();
        },
        onRegisterError(err) {
          setPreparingOffline(false);
          setUpdateError(
            err instanceof Error
              ? `Error en registro offline: ${err.message}`
              : 'No se pudo inicializar el Service Worker.'
          );
        },
      });
      setUpdateSwFn(() => updateSW);
    } catch {
      setPreparingOffline(false);
    }

    void refreshStorageHealth();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [refreshStorageHealth]);

  const triggerInstall = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  const applySafeUpdate = async () => {
    setUpdateError(null);
    try {
      if (updateSwFn) {
        await updateSwFn(true);
      } else {
        window.location.reload();
      }
    } catch {
      setUpdateError(
        'No se pudo aplicar la actualización. Sus datos en IndexedDB permanecen intactos; recargue manualmente cuando disponga de conexión.'
      );
    }
  };

  const recoverFailedUpdate = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      }
      setUpdateError(null);
      await refreshStorageHealth();
    } catch {
      setUpdateError('Recuperación fallida; continúe trabajando localmente con la versión en caché.');
    }
  };

  return {
    isOnline,
    preparingOffline,
    swOfflineReady,
    needRefresh,
    updateError,
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    storageHealth,
    triggerInstall,
    applySafeUpdate,
    recoverFailedUpdate,
    refreshStorageHealth,
  };
}
