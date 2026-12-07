import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { SourceId, SourceState, SportEvent } from '../model/types';
import { dropExcludedCompetitions, fetchMatiasFoot } from '../data/adapters/matiasFoot';
import { fetchBenfica } from '../data/adapters/benfica';
import { fetchSelecao } from '../data/adapters/selecao';
import { fetchF1 } from '../data/adapters/f1';
import { mergeSourceEvents } from '../utils/sync';
import { eventIds, isHiddenEvent } from '../utils/events';
import { DEFAULT_TZ } from '../utils/time';
import { displaySport } from '../utils/sports';
import { KEYS, readJson, writeJson } from './storage';
import { withAttendance, type Attendance, type Home, type PlanSettings } from '../utils/plan';

// Estado central de dados: fontes sincronizadas (com cache local), eventos
// manuais e preferências persistentes (fontes seguidas, fuso, escondidos).

export type RemoteSource = Exclude<SourceId, 'manual'>;
export const REMOTE_SOURCES: RemoteSource[] = ['tomas', 'vasco', 'benfica', 'selecao', 'f1'];

// Intervalos mínimos entre sincronizações automáticas (o botão "Actualizar"
// ignora-os). Mantêm os pedidos às fontes no mínimo.
const SYNC_TTL_MS: Record<RemoteSource, number> = {
  tomas: 30 * 60000,
  vasco: 30 * 60000,
  benfica: 3 * 3600000,
  selecao: 3 * 3600000,
  f1: 6 * 3600000,
};

const FETCHERS: Record<RemoteSource, (signal: AbortSignal) => Promise<{ events: SportEvent[]; upstreamUpdatedAt?: string | null }>> = {
  tomas: (s) => fetchMatiasFoot('tomas', s),
  vasco: (s) => fetchMatiasFoot('vasco', s),
  benfica: (s) => fetchBenfica(s),
  selecao: (s) => fetchSelecao(s),
  f1: (s) => fetchF1(s),
};

export interface Prefs {
  enabled: Record<RemoteSource, boolean>;
  timezone: string;
  hiddenIds: string[];
  /** Competições deixadas de seguir (códigos), persistente. */
  unfollowedCompetitions: string[];
  /** Vou / Vejo por evento (id → escolha); resolvido também pelos ids antigos. */
  attendance: Record<string, Attendance>;
  defaultAttendance: PlanSettings['defaultAttendance'];
  marginMin: PlanSettings['marginMin'];
  durationMin: PlanSettings['durationMin'];
  /** Morada de casa — só neste dispositivo. */
  home: Home | null;
}

const DEFAULT_PREFS: Prefs = {
  enabled: { tomas: true, vasco: true, benfica: true, selecao: true, f1: true },
  timezone: DEFAULT_TZ,
  hiddenIds: [],
  unfollowedCompetitions: [],
  attendance: {},
  defaultAttendance: {},
  marginMin: {},
  durationMin: {},
  home: null,
};

const EMPTY_SOURCE: SourceState = { events: [], lastSync: null, lastAttempt: null, error: null };

type Sources = Record<RemoteSource, SourceState>;

function loadSources(): Sources {
  const saved = readJson<Partial<Sources>>(KEYS.sources, {});
  // Caches antigas podem ainda ter jogos de competições entretanto excluídas.
  const mf = (s?: SourceState): SourceState => (s ? { ...s, events: dropExcludedCompetitions(s.events) } : EMPTY_SOURCE);
  return {
    tomas: mf(saved.tomas),
    vasco: mf(saved.vasco),
    benfica: saved.benfica ?? EMPTY_SOURCE,
    selecao: saved.selecao ?? EMPTY_SOURCE,
    f1: saved.f1 ?? EMPTY_SOURCE,
  };
}

function loadPrefs(): Prefs {
  const p = readJson<Partial<Prefs>>(KEYS.prefs, {});
  // `mf:<jogador>:null` vinha dos jogos futuros sem id (antes da chave estável): já não corresponde a nenhum jogo.
  const hiddenIds = (p.hiddenIds ?? []).filter((id) => !/^mf:[a-z]+:null$/.test(id));
  return { ...DEFAULT_PREFS, ...p, hiddenIds, enabled: { ...DEFAULT_PREFS.enabled, ...(p.enabled ?? {}) } };
}

interface EventsCtx {
  /** Todos os eventos visíveis: fontes activas + manuais, sem os escondidos. */
  events: SportEvent[];
  byId: Map<string, SportEvent>;
  sources: Sources;
  syncing: Partial<Record<RemoteSource, boolean>>;
  manual: SportEvent[];
  prefs: Prefs;
  online: boolean;
  sync: (src?: RemoteSource, force?: boolean) => Promise<void>;
  setPrefs: (p: Partial<Prefs>) => void;
  setSourceEnabled: (src: RemoteSource, on: boolean) => void;
  saveManual: (ev: SportEvent) => void;
  deleteManual: (id: string) => void;
  hideEvent: (id: string, hidden: boolean) => void;
  setAttendance: (ev: SportEvent, value: Attendance) => void;
  importData: (data: unknown) => string | null;
  exportData: () => object;
  clearCache: () => void;
}

const Ctx = createContext<EventsCtx | null>(null);

export function EventsProvider({ children }: { children: React.ReactNode }) {
  const [sources, setSources] = useState<Sources>(loadSources);
  const [manual, setManual] = useState<SportEvent[]>(() => readJson<SportEvent[]>(KEYS.manual, []));
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs);
  const [syncing, setSyncing] = useState<Partial<Record<RemoteSource, boolean>>>({});
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  const sourcesRef = useRef(sources);
  sourcesRef.current = sources;
  const inFlight = useRef<Partial<Record<RemoteSource, boolean>>>({});

  useEffect(() => writeJson(KEYS.sources, sources), [sources]);
  useEffect(() => writeJson(KEYS.manual, manual), [manual]);
  useEffect(() => writeJson(KEYS.prefs, prefs), [prefs]);

  const syncOne = useCallback(async (src: RemoteSource, force: boolean) => {
    const cur = sourcesRef.current[src];
    if (inFlight.current[src]) return;
    const ttl = cur.error ? 2 * 60000 : SYNC_TTL_MS[src];
    if (!force && cur.lastAttempt && Date.now() - Date.parse(cur.lastAttempt) < ttl) return;
    inFlight.current[src] = true;
    setSyncing((s) => ({ ...s, [src]: true }));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    const attempt = new Date().toISOString();
    try {
      const r = await FETCHERS[src](ctrl.signal);
      setSources((all) => ({
        ...all,
        [src]: {
          events: dropExcludedCompetitions(mergeSourceEvents(all[src].events, r.events)),
          lastSync: attempt,
          lastAttempt: attempt,
          error: null,
          upstreamUpdatedAt: r.upstreamUpdatedAt ?? all[src].upstreamUpdatedAt ?? null,
        },
      }));
    } catch (e) {
      const msg = ctrl.signal.aborted ? 'Tempo de resposta excedido' : e instanceof Error ? e.message : String(e);
      // Falhou: mantém-se a última cópia boa, com a data dela à vista.
      setSources((all) => ({ ...all, [src]: { ...all[src], lastAttempt: attempt, error: msg } }));
    } finally {
      clearTimeout(timer);
      inFlight.current[src] = false;
      setSyncing((s) => ({ ...s, [src]: false }));
    }
  }, []);

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const sync = useCallback(
    async (src?: RemoteSource, force = false) => {
      const list = src ? [src] : REMOTE_SOURCES.filter((s) => prefsRef.current.enabled[s]);
      await Promise.all(list.map((s) => syncOne(s, force)));
    },
    [syncOne]
  );

  // Sincroniza ao abrir, ao voltar à app e ao recuperar a rede.
  useEffect(() => {
    sync();
    if (typeof document === 'undefined') return;
    const onVis = () => document.visibilityState === 'visible' && sync();
    const onOnline = () => {
      setOnline(true);
      sync();
    };
    const onOffline = () => setOnline(false);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [sync]);

  // Eventos manuais antigos sem escolha explícita: a palavra-chave do título dá o desporto (ver displaySport).
  const manualShown = useMemo(
    () => manual.map((e) => {
      const sport = displaySport(e);
      return sport === e.sport ? e : { ...e, sport };
    }),
    [manual]
  );

  const events = useMemo(() => {
    const hidden = new Set(prefs.hiddenIds);
    const unfollowed = new Set(prefs.unfollowedCompetitions);
    const out: SportEvent[] = [];
    for (const s of REMOTE_SOURCES) {
      if (!prefs.enabled[s]) continue;
      for (const e of sources[s].events) {
        if (isHiddenEvent(e, hidden)) continue;
        if (e.competitionCode && unfollowed.has(`${s}:${e.competitionCode}`)) continue;
        out.push(e);
      }
    }
    return out.concat(manualShown);
  }, [sources, manualShown, prefs]);

  const byId = useMemo(() => {
    const m = new Map<string, SportEvent>();
    // Inclui escondidos e fontes desligadas: um link para um evento continua a abrir.
    // Os aliases (ids antigos) vêm primeiro para o id actual ganhar em caso de choque.
    for (const s of REMOTE_SOURCES) for (const e of sources[s].events) for (const a of e.aliasIds ?? []) if (!m.has(a)) m.set(a, e);
    for (const s of REMOTE_SOURCES) for (const e of sources[s].events) m.set(e.id, e);
    for (const e of manualShown) m.set(e.id, e);
    return m;
  }, [sources, manualShown]);
  const byIdRef = useRef(byId);
  byIdRef.current = byId;

  const setPrefs = useCallback((p: Partial<Prefs>) => setPrefsState((cur) => ({ ...cur, ...p })), []);

  const setSourceEnabled = useCallback(
    (src: RemoteSource, on: boolean) => {
      setPrefsState((cur) => ({ ...cur, enabled: { ...cur.enabled, [src]: on } }));
      if (on) syncOne(src, false);
    },
    [syncOne]
  );

  const saveManual = useCallback((ev: SportEvent) => {
    setManual((list) => {
      const i = list.findIndex((e) => e.id === ev.id);
      if (i < 0) return [...list, ev];
      const next = list.slice();
      next[i] = ev;
      return next;
    });
  }, []);

  const deleteManual = useCallback((id: string) => setManual((list) => list.filter((e) => e.id !== id)), []);

  const hideEvent = useCallback((id: string, hidden: boolean) => {
    setPrefsState((cur) => {
      if (hidden) return { ...cur, hiddenIds: [...new Set([...cur.hiddenIds, id])] };
      // Mostrar remove também os ids antigos do mesmo evento.
      const ev = byIdRef.current.get(id);
      const drop = new Set(ev ? [id, ...eventIds(ev)] : [id]);
      return { ...cur, hiddenIds: cur.hiddenIds.filter((x) => !drop.has(x)) };
    });
  }, []);

  const setAttendance = useCallback((ev: SportEvent, value: Attendance) => {
    setPrefsState((cur) => ({ ...cur, attendance: withAttendance(cur.attendance, ev, value) }));
  }, []);

  const exportData = useCallback(
    () => ({ app: 'matias-sports', version: 1, exportedAt: new Date().toISOString(), manual, prefs }),
    [manual, prefs]
  );

  const importData = useCallback((data: unknown): string | null => {
    const d = data as { app?: string; manual?: SportEvent[]; prefs?: Partial<Prefs> };
    if (!d || d.app !== 'matias-sports' || !Array.isArray(d.manual)) return 'Ficheiro inválido: não é uma cópia do Matias Sports.';
    const valid = d.manual.filter((e) => e && typeof e.id === 'string' && e.id.startsWith('manual:') && typeof e.start === 'string');
    // Junta por id: importar duas vezes não duplica.
    setManual((list) => {
      const m = new Map(list.map((e) => [e.id, e]));
      for (const e of valid) m.set(e.id, e);
      return [...m.values()];
    });
    if (d.prefs) setPrefsState((cur) => ({ ...cur, ...d.prefs, enabled: { ...cur.enabled, ...(d.prefs?.enabled ?? {}) } }));
    return null;
  }, []);

  const clearCache = useCallback(() => {
    setSources({ tomas: EMPTY_SOURCE, vasco: EMPTY_SOURCE, benfica: EMPTY_SOURCE, selecao: EMPTY_SOURCE, f1: EMPTY_SOURCE });
    setTimeout(() => sync(undefined, true), 0);
  }, [sync]);

  const value = useMemo<EventsCtx>(
    () => ({
      events,
      byId,
      sources,
      syncing,
      manual,
      prefs,
      online,
      sync,
      setPrefs,
      setSourceEnabled,
      saveManual,
      deleteManual,
      hideEvent,
      setAttendance,
      importData,
      exportData,
      clearCache,
    }),
    [events, byId, sources, syncing, manual, prefs, online, sync, setPrefs, setSourceEnabled, saveManual, deleteManual, hideEvent, setAttendance, importData, exportData, clearCache]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useEvents(): EventsCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useEvents fora do EventsProvider');
  return c;
}

export function useTz(): string {
  return useEvents().prefs.timezone;
}
