import type { F1SessionType, SportEvent } from '../../model/types';
import { F1_SESSIONS, F1_SESSION_ORDER } from '../../model/categories';

// Fórmula 1 via Jolpica-F1 (sucessor da Ergast): gratuito, sem chave, CORS
// aberto, com todas as sessões em UTC e as coordenadas do circuito. Limites
// públicos: 4 pedidos/s e 500/h — fazemos 1-2 pedidos a cada 6h.

export const JOLPICA_BASE = 'https://api.jolpi.ca/ergast/f1';

interface JSession {
  date: string;
  time?: string;
}
export interface JRace {
  season: string;
  round: string;
  url?: string;
  raceName: string;
  Circuit: {
    circuitId: string;
    circuitName: string;
    Location: { lat: string; long: string; locality: string; country: string };
  };
  date: string;
  time?: string;
  FirstPractice?: JSession;
  SecondPractice?: JSession;
  ThirdPractice?: JSession;
  SprintQualifying?: JSession;
  /** Nome usado em 2023 para a qualificação sprint. */
  SprintShootout?: JSession;
  Sprint?: JSession;
  Qualifying?: JSession;
}

// Fuso local de cada circuito, para mostrar também a "hora local do evento".
// Circuitos novos sem entrada ficam com UTC (a hora mostrada ao utilizador está
// sempre certa — só a referência local é que não aparece).
const CIRCUIT_TZ: Record<string, string> = {
  albert_park: 'Australia/Melbourne',
  shanghai: 'Asia/Shanghai',
  suzuka: 'Asia/Tokyo',
  bahrain: 'Asia/Bahrain',
  jeddah: 'Asia/Riyadh',
  miami: 'America/New_York',
  villeneuve: 'America/Toronto',
  monaco: 'Europe/Monaco',
  catalunya: 'Europe/Madrid',
  madring: 'Europe/Madrid',
  red_bull_ring: 'Europe/Vienna',
  silverstone: 'Europe/London',
  spa: 'Europe/Brussels',
  hungaroring: 'Europe/Budapest',
  zandvoort: 'Europe/Amsterdam',
  monza: 'Europe/Rome',
  imola: 'Europe/Rome',
  baku: 'Asia/Baku',
  sepang: 'Asia/Kuala_Lumpur',
  marina_bay: 'Asia/Singapore',
  americas: 'America/Chicago',
  rodriguez: 'America/Mexico_City',
  interlagos: 'America/Sao_Paulo',
  vegas: 'America/Los_Angeles',
  losail: 'Asia/Qatar',
  yas_marina: 'Asia/Dubai',
  portimao: 'Europe/Lisbon',
};

// "Australian Grand Prix" → "GP da Austrália" fica bonito mas exige uma tabela
// por país; mantemos o nome oficial em inglês, que é o que se vê na TV.
function gpTitle(raceName: string): string {
  return raceName.replace(/Grand Prix/i, 'GP').trim();
}

function toIso(s: JSession): { iso: string; timed: boolean } {
  if (s.time) return { iso: `${s.date}T${s.time.endsWith('Z') ? s.time : s.time + 'Z'}`, timed: true };
  return { iso: `${s.date}T00:00:00Z`, timed: false };
}

export function raceToEvents(r: JRace, syncedAt: string, now: Date = new Date()): SportEvent[] {
  const lat = Number(r.Circuit.Location.lat);
  const lon = Number(r.Circuit.Location.long);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lon);
  const tz = CIRCUIT_TZ[r.Circuit.circuitId] ?? 'UTC';
  const parentId = `f1:${r.season}-${r.round}`;
  const sprint = !!r.Sprint;
  const raw: Partial<Record<F1SessionType, JSession | undefined>> = {
    FP1: r.FirstPractice,
    FP2: r.SecondPractice,
    FP3: r.ThirdPractice,
    SQ: r.SprintQualifying ?? r.SprintShootout,
    SPRINT: r.Sprint,
    QUALI: r.Qualifying,
    RACE: { date: r.date, time: r.time },
  };
  const location = {
    venue: r.Circuit.circuitName,
    city: `${r.Circuit.Location.locality}, ${r.Circuit.Location.country}`,
    address: undefined,
    lat: hasCoords ? lat : undefined,
    lon: hasCoords ? lon : undefined,
    locationPrecision: hasCoords ? ('venue' as const) : ('unknown' as const),
  };
  const title = gpTitle(r.raceName);
  const sessions: SportEvent[] = [];
  for (const type of F1_SESSION_ORDER) {
    const s = raw[type];
    if (!s?.date) continue;
    const { iso, timed } = toIso(s);
    const startMs = Date.parse(iso);
    const endMs = startMs + F1_SESSIONS[type].minutes * 60000;
    sessions.push({
      id: `${parentId}:${type}`,
      source: 'f1',
      externalId: `${r.season}-${r.round}-${type}`,
      sport: 'f1',
      category: 'f1',
      kind: 'session',
      competition: `Fórmula 1 ${r.season}`,
      competitionCode: 'F1',
      title: `${F1_SESSIONS[type].label} · ${title}`,
      start: new Date(startMs).toISOString(),
      end: timed ? new Date(endMs).toISOString() : undefined,
      timezone: tz,
      timeTbc: !timed || undefined,
      localDate: s.date,
      ...location,
      participants: [],
      status: !timed ? 'provisional' : endMs < now.getTime() ? 'finished' : 'scheduled',
      sourceName: 'Jolpica-F1',
      sourceUrl: r.url,
      lastSync: syncedAt,
      parentId,
      sessionType: type,
      sprintWeekend: sprint,
      round: Number(r.round),
    });
  }
  if (!sessions.length) return [];
  const first = sessions[0];
  const last = sessions[sessions.length - 1];
  const gp: SportEvent = {
    ...first,
    id: parentId,
    externalId: `${r.season}-${r.round}`,
    kind: 'gp',
    title,
    start: first.start,
    end: last.end ?? last.start,
    localDate: first.localDate,
    timeTbc: undefined,
    status: sessions.every((s) => s.status === 'finished')
      ? 'finished'
      : sessions.some((s) => s.status === 'provisional')
        ? 'provisional'
        : 'scheduled',
    parentId: undefined,
    sessionType: undefined,
    notes: sprint ? 'Fim-de-semana com formato Sprint.' : undefined,
  };
  return [gp, ...sessions];
}

export async function fetchF1(signal?: AbortSignal, now: Date = new Date()): Promise<{ events: SportEvent[] }> {
  const year = now.getUTCFullYear();
  // No último trimestre já interessa o calendário seguinte (quando publicado).
  const seasons = now.getUTCMonth() >= 9 ? [year, year + 1] : [year];
  const syncedAt = now.toISOString();
  const events: SportEvent[] = [];
  for (const season of seasons) {
    const res = await fetch(`${JOLPICA_BASE}/${season}/races/?limit=100`, { signal });
    if (!res.ok) {
      if (season === year) throw new Error(`Jolpica HTTP ${res.status}`);
      continue;
    }
    const json = await res.json();
    const races: JRace[] = json?.MRData?.RaceTable?.Races ?? [];
    for (const r of races) events.push(...raceToEvents(r, syncedAt, now));
  }
  return { events };
}
