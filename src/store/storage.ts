// Persistência local (localStorage no iPhone). Nada pessoal sai do dispositivo.

export function readJson<T>(key: string, fallback: T, storage: 'local' | 'session' = 'local'): T {
  try {
    const s = storage === 'local' ? globalThis.localStorage : globalThis.sessionStorage;
    const raw = s?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown, storage: 'local' | 'session' = 'local') {
  try {
    const s = storage === 'local' ? globalThis.localStorage : globalThis.sessionStorage;
    s?.setItem(key, JSON.stringify(value));
  } catch {
    // Quota cheia ou modo privado: a app continua a funcionar em memória.
  }
}

export function removeKey(key: string) {
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
    // ignorado
  }
}

export const KEYS = {
  sources: 'ms_sources_v1',
  manual: 'ms_manual_v1',
  prefs: 'ms_prefs_v1',
  planning: 'ms_planning_v1',
};
