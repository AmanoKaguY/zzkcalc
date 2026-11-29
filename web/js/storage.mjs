import { STORE_KEY } from './config.mjs';

const API_STORAGE_URL = '/api/storage';

let desktopBackendAvailable = false;
let saveTimer = null;
let latestPayload = null;

function isHttpOrigin() {
  return window.location.protocol === 'http:' || window.location.protocol === 'https:';
}

export async function loadPersistedStateRaw() {
  if (isHttpOrigin()) {
    try {
      const res = await fetch(API_STORAGE_URL, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        desktopBackendAvailable = true;
        if (data && data.state && typeof data.state === 'object' && Object.keys(data.state).length > 0) {
          try {
            window.localStorage.setItem(STORE_KEY, JSON.stringify(data.state));
          } catch {
            // Ignore localStorage quota errors.
          }
          return { state: data.state, fromDisk: true };
        }
        return { state: null, fromDisk: false };
      }
    } catch {
      desktopBackendAvailable = false;
    }
  }

  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (raw) return { state: JSON.parse(raw), fromDisk: false };
  } catch {
    // Ignore storage read errors.
  }
  return { state: null, fromDisk: false };
}

function mirrorLocal(stateObj) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(stateObj));
  } catch {
    // Ignore quota errors.
  }
}

async function flushToDisk(stateObj, keepalive = false) {
  if (!desktopBackendAvailable || !stateObj) return;
  const body = JSON.stringify({ state: stateObj });
  if (keepalive && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon(API_STORAGE_URL, blob)) return;
    } catch {
      // Fall through to fetch keepalive.
    }
  }
  try {
    await fetch(API_STORAGE_URL, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive,
    });
  } catch {
    // Non-fatal; localStorage still holds the mirror.
  }
}

export function saveStateNow(stateObj) {
  latestPayload = stateObj;
  clearTimeout(saveTimer);
  mirrorLocal(stateObj);
  void flushToDisk(stateObj, false);
}

export function scheduleSaveState(stateObj) {
  latestPayload = stateObj;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    mirrorLocal(stateObj);
    void flushToDisk(stateObj, false);
  }, 140);
}

export function installUnloadFlush() {
  const flushNow = () => {
    if (!latestPayload) return;
    clearTimeout(saveTimer);
    mirrorLocal(latestPayload);
    void flushToDisk(latestPayload, true);
  };

  window.addEventListener('beforeunload', flushNow);
  window.addEventListener('pagehide', flushNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushNow();
  });
}
