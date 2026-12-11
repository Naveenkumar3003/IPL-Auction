export const MINI_GAMES_STORAGE_VERSION = 1;

export function readStorageJson(key, fallback) {
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.v !== MINI_GAMES_STORAGE_VERSION) {
      return fallback;
    }
    return parsed.data ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeStorageJson(key, data) {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({ v: MINI_GAMES_STORAGE_VERSION, data })
    );
    return true;
  } catch {
    return false;
  }
}

