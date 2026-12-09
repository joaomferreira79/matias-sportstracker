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
  istanbul: 'Europe/Istanbul',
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

// Plano B: o calendário aberto do f1calendar.com (sportstimes/f1, CORS aberto)
// publica a época seguinte muito antes da Jolpica. As horas vêm em UTC, mas
// com `tbc` são provisórias. Gera os mesmos ids (época-ronda-sessão), por isso
// quando a Jolpica publicar a época os eventos são substituídos, sem duplicar.
export const SPORTSTIMES_BASE = 'https://raw.githubusercontent.com/sportstimes/f1/main/_db/f1';
export const SPORTSTIMES_NAME = 'f1calendar.com (sportstimes/f1)';

export interface STRace {
  name: string;
  location: string;
  latitude?: number;
  longitude?: number;
  round: number;
  slug?: string;
  tbc?: boolean;
  sessions: Partial<Record<'fp1' | 'fp2' | 'fp3' | 'sprintQualifying' | 'sprint' | 'qualifying' | 'gp', string>>;
}

// Circuito pela `location` da sportstimes, com os nomes da Jolpica (assim a troca
// de fonte não aparece como "local alterado"): id, circuito, localidade, país.
const ST_CIRCUITS: Record<string, [string, string, string, string]> = {
  Sakhir: ['bahrain', 'Bahrain International Circuit', 'Sakhir', 'Bahrain'],
  Jeddah: ['jeddah', 'Jeddah Corniche Circuit', 'Jeddah', 'Saudi Arabia'],
  Melbourne: ['albert_park', 'Albert Park Grand Prix Circuit', 'Melbourne', 'Australia'],
  Suzuka: ['suzuka', 'Suzuka Circuit', 'Suzuka', 'Japan'],
  Shanghai: ['shanghai', 'Shanghai International Circuit', 'Shanghai', 'China'],
  Miami: ['miami', 'Miami International Autodrome', 'Miami', 'USA'],
  Montreal: ['villeneuve', 'Circuit Gilles Villeneuve', 'Montreal', 'Canada'],
  'Monte Carlo': ['monaco', 'Circuit de Monaco', 'Monte Carlo', 'Monaco'],
  Portimao: ['portimao', 'Autódromo Internacional do Algarve', 'Portimão', 'Portugal'],
  Silverstone: ['silverstone', 'Silverstone Circuit', 'Silverstone', 'UK'],
  Spielberg: ['red_bull_ring', 'Red Bull Ring', 'Spielberg', 'Austria'],
  'Spa-Francorchamps': ['spa', 'Circuit de Spa-Francorchamps', 'Spa', 'Belgium'],
  Budapest: ['hungaroring', 'Hungaroring', 'Budapest', 'Hungary'],
  Zandvoort: ['zandvoort', 'Circuit Park Zandvoort', 'Zandvoort', 'Netherlands'],
  Monza: ['monza', 'Autodromo Nazionale di Monza', 'Monza', 'Italy'],
  Barcelona: ['catalunya', 'Circuit de Barcelona-Catalunya', 'Barcelona', 'Spain'],
  Madrid: ['madring', 'Madring', 'Madrid', 'Spain'],
  Baku: ['baku', 'Baku City Circuit', 'Baku', 'Azerbaijan'],
  Istanbul: ['istanbul', 'Istanbul Park', 'Istanbul', 'Turkey'],
  Singapore: ['marina_bay', 'Marina Bay Street Circuit', 'Marina Bay', 'Singapore'],
  Austin: ['americas', 'Circuit of the Americas', 'Austin', 'USA'],
  'Mexico City': ['rodriguez', 'Autódromo Hermanos Rodríguez', 'Mexico City', 'Mexico'],
  'Sao Paulo': ['interlagos', 'Autódromo José Carlos Pace', 'São Paulo', 'Brazil'],
  'Las Vegas': ['vegas', 'Las Vegas Strip Street Circuit', 'Las Vegas', 'USA'],
  Doha: ['losail', 'Lusail International Circuit', 'Lusail', 'Qatar'],
  'Yas Marina': ['yas_marina', 'Yas Marina Circuit', 'Abu Dhabi', 'UAE'],
};

function stSession(iso?: string): JSession | undefined {
  return iso ? { date: iso.slice(0, 10), time: iso.slice(11, 19) + 'Z' } : undefined;
}

/** Corrida da sportstimes → eventos iguais aos da Jolpica; com `tbc`, horas provisórias. */
export function sportstimesToEvents(r: STRace, season: number, syncedAt: string, now: Date = new Date()): SportEvent[] {
  const [circuitId, circuitName, locality, country] = ST_CIRCUITS[r.location] ?? [r.slug ?? r.location, r.location, r.location, r.name];
  const gp = stSession(r.sessions.gp);
  if (!gp) return [];
  const race: JRace = {
    season: String(season),
    round: String(r.round),
    url: 'https://f1calendar.com/',
    raceName: `${r.name} Grand Prix`,
    Circuit: { circuitId, circuitName, Location: { lat: String(r.latitude ?? NaN), long: String(r.longitude ?? NaN), locality, country } },
    date: gp.date,
    time: gp.time,
    FirstPractice: stSession(r.sessions.fp1),
    SecondPractice: stSession(r.sessions.fp2),
    ThirdPractice: stSession(r.sessions.fp3),
    SprintQualifying: stSession(r.sessions.sprintQualifying),
    Sprint: stSession(r.sessions.sprint),
    Qualifying: stSession(r.sessions.qualifying),
  };
  return raceToEvents(race, syncedAt, now).map((e) => ({
    ...e,
    sourceName: SPORTSTIMES_NAME,
    status: r.tbc && e.status === 'scheduled' ? 'provisional' : e.status,
  }));
}

async function jolpicaRaces(season: number, signal?: AbortSignal): Promise<JRace[]> {
  const res = await fetch(`${JOLPICA_BASE}/${season}/races/?limit=100`, { signal });
  if (!res.ok) throw new Error(`Jolpica HTTP ${res.status}`);
  const json = await res.json();
  return json?.MRData?.RaceTable?.Races ?? [];
}

async function sportstimesRaces(season: number, signal?: AbortSignal): Promise<STRace[]> {
  const res = await fetch(`${SPORTSTIMES_BASE}/${season}.json`, { signal });
  if (!res.ok) throw new Error(`sportstimes HTTP ${res.status}`);
  const json = await res.json();
  return json?.races ?? [];
}

export async function fetchF1(signal?: AbortSignal, now: Date = new Date()): Promise<{ events: SportEvent[] }> {
  const year = now.getUTCFullYear();
  // No último trimestre já interessa o calendário seguinte (quando publicado).
  const seasons = now.getUTCMonth() >= 9 ? [year, year + 1] : [year];
  const syncedAt = now.toISOString();
  const events: SportEvent[] = [];
  for (const season of seasons) {
    let races: JRace[] = [];
    let jolpicaError: unknown;
    try {
      races = await jolpicaRaces(season, signal);
    } catch (e) {
      if (signal?.aborted) throw e;
      jolpicaError = e;
    }
    // A Jolpica tem prioridade; só sem dados é que se usa a sportstimes.
    if (races.length) {
      for (const r of races) events.push(...raceToEvents(r, syncedAt, now));
      continue;
    }
    try {
      for (const r of await sportstimesRaces(season, signal)) events.push(...sportstimesToEvents(r, season, syncedAt, now));
    } catch (e) {
      if (signal?.aborted) throw e;
      if (season === year && jolpicaError) throw jolpicaError;
    }
  }
  return { events };
}
