import { supabase } from './supabase.ts';

export const APP_VERSION = '1.2';
export const APP_VERSION_LABEL = `ZamConnect v${APP_VERSION}`;
export const SUPABASE_APP_CONFIG_TABLE = 'app_config';

export function normalizeVersionString(raw?: string | null): string {
  return (raw || '')
    .trim()
    .replace(/^zamconnect\s*/i, '')
    .replace(/^v/i, '')
    .trim();
}

/**
 * Compares two numeric/semver version strings.
 * Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareVersions(a: string, b: string): number {
  const pa = normalizeVersionString(a)
    .split('.')
    .map((n) => parseInt(n.replace(/\D+/g, ''), 10) || 0);
  const pb = normalizeVersionString(b)
    .split('.')
    .map((n) => parseInt(n.replace(/\D+/g, ''), 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export interface RemoteVersionCheckResult {
  hasUpdate: boolean;
  remoteVersion: string | null;
  currentVersion: string;
}

/**
 * Checks Supabase `app_config` table on every app open.
 * Supports flexible schemas:
 *  - column `version` or `latest_version` or `app_version`
 *  - key/value rows (`key = 'version' | 'app_version' | 'latest_version'`, `value`)
 */
export async function checkRemoteAppVersion(): Promise<RemoteVersionCheckResult> {
  try {
    const { data, error } = await supabase
      .from(SUPABASE_APP_CONFIG_TABLE)
      .select('*')
      .limit(20);

    if (error || !Array.isArray(data) || data.length === 0) {
      return {
        hasUpdate: false,
        remoteVersion: null,
        currentVersion: APP_VERSION,
      };
    }

    let latestFound: string | null = null;

    for (const row of data as Record<string, unknown>[]) {
      const candidates: unknown[] = [
        row.version,
        row.latest_version,
        row.app_version,
      ];

      const rowKey = String(row.key ?? row.name ?? '').trim().toLowerCase();
      if (
        rowKey === 'version' ||
        rowKey === 'app_version' ||
        rowKey === 'latest_version' ||
        rowKey === 'pwa_version'
      ) {
        candidates.push(row.value);
      }

      for (const c of candidates) {
        if (typeof c === 'string' || typeof c === 'number') {
          const clean = normalizeVersionString(String(c));
          if (!clean || !/\d/.test(clean)) continue;
          if (!latestFound || compareVersions(clean, latestFound) > 0) {
            latestFound = clean;
          }
        }
      }
    }

    if (latestFound && compareVersions(latestFound, APP_VERSION) > 0) {
      return {
        hasUpdate: true,
        remoteVersion: latestFound,
        currentVersion: APP_VERSION,
      };
    }

    return {
      hasUpdate: false,
      remoteVersion: latestFound,
      currentVersion: APP_VERSION,
    };
  } catch {
    return {
      hasUpdate: false,
      remoteVersion: null,
      currentVersion: APP_VERSION,
    };
  }
}

let activeRegistration: ServiceWorkerRegistration | null = null;
let waitingWorkerRef: ServiceWorker | null = null;

export function registerAppServiceWorker(
  onUpdateReady: (waiting: ServiceWorker | null) => void
): () => void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return () => undefined;
  }

  let disposed = false;

  const checkForSWUpdate = async () => {
    try {
      if (activeRegistration) {
        await activeRegistration.update();
      }
    } catch {
      // Ignore transient offline update check errors
    }
  };

  const watchInstalling = (reg: ServiceWorkerRegistration) => {
    if (reg.waiting && navigator.serviceWorker.controller) {
      waitingWorkerRef = reg.waiting;
      if (!disposed) onUpdateReady(reg.waiting);
    }

    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (
          installing.state === 'installed' &&
          navigator.serviceWorker.controller
        ) {
          waitingWorkerRef = installing;
          if (!disposed) onUpdateReady(installing);
        }
      });
    });
  };

  navigator.serviceWorker
    .register('/sw.js', { scope: '/', updateViaCache: 'none' })
    .then((reg) => {
      if (disposed) return;
      activeRegistration = reg;
      watchInstalling(reg);
      // Force an update check immediately on every app open
      reg.update().catch(() => undefined);
    })
    .catch((err) => {
      console.warn('[PWA] Service worker registration skipped:', err);
    });

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      checkForSWUpdate();
    }
  };
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    disposed = true;
    document.removeEventListener('visibilitychange', handleVisibility);
  };
}

export async function triggerManualServiceWorkerCheck(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const reg =
      activeRegistration ||
      (await navigator.serviceWorker.getRegistration('/'));
    if (!reg) return false;
    await reg.update();
    if (reg.waiting) {
      waitingWorkerRef = reg.waiting;
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Clears old Cache Storage entries, activates any waiting Service Worker,
 * and reloads the app in place WITHOUT touching localStorage, sessionStorage,
 * cookies, or IndexedDB — so the user stays LOGGED IN with profile & chats intact.
 */
export async function applyAppUpdate(
  explicitWaiting?: ServiceWorker | null
): Promise<void> {
  try {
    // 1. Tell active service worker (if any) to clear its caches
    const targetWorker = explicitWaiting || waitingWorkerRef;
    if (targetWorker) {
      targetWorker.postMessage({ type: 'CLEAR_OLD_CACHES' });
    } else if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'CLEAR_OLD_CACHES',
      });
    }

    // 2. Delete all old Cache Storage entries directly (never touches localStorage / Supabase auth)
    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }

    // 3. Promote waiting Service Worker to active immediately
    if (targetWorker) {
      let reloaded = false;
      const reloadOnce = () => {
        if (reloaded) return;
        reloaded = true;
        window.location.reload();
      };
      navigator.serviceWorker?.addEventListener('controllerchange', reloadOnce, {
        once: true,
      });
      targetWorker.postMessage({ type: 'SKIP_WAITING' });
      window.setTimeout(reloadOnce, 600);
      return;
    }

    // 4. Otherwise trigger SW update check and reload cleanly to fresh version
    if (activeRegistration) {
      await activeRegistration.update().catch(() => undefined);
    }
  } catch {
    // Even if cache clearing fails, still reload cleanly
  }

  window.location.reload();
}
