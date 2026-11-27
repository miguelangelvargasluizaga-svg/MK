import { db } from './db';

export type PersistenceStatus = 'concedida' | 'denegada' | 'no_disponible';

export interface StorageHealthReport {
  persisted: PersistenceStatus;
  usageBytes: number;
  quotaBytes: number;
  usagePercent: number;
  lowSpaceWarning: boolean;
  indexedDbWorking: boolean;
  serviceWorkerReady: boolean;
  cacheReady: boolean;
  offlineReady: boolean;
  checkedAt: string;
  details: string;
}

export async function requestPersistentStorage(): Promise<PersistenceStatus> {
  if (typeof navigator === 'undefined' || !navigator.storage || !navigator.storage.persist) {
    return 'no_disponible';
  }
  try {
    const already = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    if (already) return 'concedida';
    const granted = await navigator.storage.persist();
    return granted ? 'concedida' : 'denegada';
  } catch {
    return 'no_disponible';
  }
}

export async function runOfflineReadinessCheck(): Promise<StorageHealthReport> {
  const checkedAt = new Date().toISOString();
  const persisted = await requestPersistentStorage();

  let usageBytes = 0;
  let quotaBytes = 0;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage ?? 0;
      quotaBytes = est.quota ?? 0;
    } catch {
      // ignore
    }
  }

  const usagePercent = quotaBytes > 0 ? Number(((usageBytes / quotaBytes) * 100).toFixed(2)) : 0;
  const lowSpaceWarning = quotaBytes > 0 && (usagePercent >= 85 || quotaBytes - usageBytes < 20 * 1024 * 1024);

  // Real IndexedDB write / read / delete verification
  let indexedDbWorking = false;
  try {
    const testId = `__offline_probe_${Date.now()}_${Math.random().toString(36).slice(2, 8)}__`;
    const marker = `probe-${Date.now()}`;
    await db.changeHistory.put({
      id: testId,
      timestamp: checkedAt,
      projectId: testId,
      entityType: 'probe',
      entityId: testId,
      action: 'crear',
      summary: marker,
    });
    const readBack = await db.changeHistory.get(testId);
    if (readBack && readBack.summary === marker) {
      indexedDbWorking = true;
    }
    await db.changeHistory.delete(testId);
  } catch {
    indexedDbWorking = false;
  }

  // Service worker & cache storage readiness check
  let serviceWorkerReady = false;
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      serviceWorkerReady = Boolean(reg && (reg.active || reg.waiting || reg.installing));
    } catch {
      serviceWorkerReady = false;
    }
  }

  let cacheReady = false;
  if (typeof caches !== 'undefined') {
    try {
      const keys = await caches.keys();
      cacheReady = keys.length > 0;
    } catch {
      cacheReady = false;
    }
  }

  const offlineReady = indexedDbWorking && (serviceWorkerReady || cacheReady);

  let details = 'IndexedDB operativo.';
  if (!indexedDbWorking) {
    details = 'Error al escribir/leer registro de prueba en IndexedDB.';
  } else if (!serviceWorkerReady && !cacheReady) {
    details = 'Almacenamiento local operativo; Service Worker aún preparando recursos offline.';
  } else {
    details = 'Recursos offline e IndexedDB verificados con prueba de lectura/escritura.';
  }

  try {
    await db.localConfig.update('singleton', {
      lastOfflineCheckAt: checkedAt,
      offlineReadyVerified: offlineReady,
    });
  } catch {
    // ignore if singleton not yet initialized
  }

  return {
    persisted,
    usageBytes,
    quotaBytes,
    usagePercent,
    lowSpaceWarning,
    indexedDbWorking,
    serviceWorkerReady,
    cacheReady,
    offlineReady,
    checkedAt,
    details,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}
