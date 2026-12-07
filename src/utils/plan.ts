import type { Category, SportEvent } from '../model/types';
import { estimateTravelMin } from './conflicts';
import { compareEvents, endDate, eventDay, eventIds, hasCoords, haversineKm, isActive, listable, startDate } from './events';

// Planeamento "Vou / Vejo": a que eventos se vai (e a que horas sair de casa)
// e quais se vêem na TV. Tudo puro — o tempo de viagem chega por uma função
// (`TravelFn`), para os testes e para a cache de rotas (OSRM) partilharem a
// mesma lógica.

export type Attendance = 'vou' | 'vejo';

export interface Point {
  lat: number;
  lon: number;
}

export interface Home extends Point {
  label: string;
}

export interface PlanSettings {
  /** Escolhas por evento (id actual ou antigo → vou/vejo). */
  attendance: Record<string, Attendance>;
  /** Valor por omissão de cada fonte (sobrepõe-se a `DEFAULT_ATTENDANCE`). */
  defaultAttendance: Partial<Record<Category, Attendance>>;
  /** Folga à chegada, em minutos, por fonte. */
  marginMin: Partial<Record<Category, number>>;
  /** Duração de um evento, em minutos, por fonte (para conflitos). */
  durationMin: Partial<Record<Category, number>>;
  home: Home | null;
}

export const DEFAULT_ATTENDANCE: Record<Category, Attendance> = {
  tomas: 'vou',
  vasco: 'vou',
  benfica: 'vejo',
  selecao: 'vejo',
  f1: 'vejo',
  other: 'vou',
};

export const DEFAULT_MARGIN_MIN = 15;
export const DEFAULT_DURATION_MIN: Record<Category, number> = {
  tomas: 105,
  vasco: 105,
  benfica: 120,
  selecao: 120,
  f1: 120,
  other: 120,
};

export const EMPTY_PLAN: PlanSettings = { attendance: {}, defaultAttendance: {}, marginMin: {}, durationMin: {}, home: null };

/** Uma deslocação: minutos, km por estrada e se é estimativa (sem rota real). */
export interface Leg {
  min: number;
  km: number;
  estimated: boolean;
}

export type TravelFn = (from: Point, to: Point) => Leg;

/** Estimativa sem rede: linha recta × 1,3 a 70 km/h. */
export const estimateLeg: TravelFn = (from, to) => {
  const km = haversineKm(from, to);
  return { min: estimateTravelMin(km), km: Math.round(km * 1.3), estimated: true };
};

export function defaultAttendanceFor(category: Category, s: Pick<PlanSettings, 'defaultAttendance'>): Attendance {
  return s.defaultAttendance[category] ?? DEFAULT_ATTENDANCE[category];
}

/** Vou ou Vejo: escolha guardada (por qualquer id do evento) ou o valor da fonte. */
export function attendanceOf(ev: SportEvent, s: Pick<PlanSettings, 'attendance' | 'defaultAttendance'>): Attendance {
  for (const id of eventIds(ev)) {
    const v = s.attendance[id];
    if (v) return v;
  }
  return defaultAttendanceFor(ev.category, s);
}

/** Guarda a escolha pelo id actual e apaga as dos ids antigos do mesmo evento. */
export function withAttendance(map: Record<string, Attendance>, ev: SportEvent, value: Attendance): Record<string, Attendance> {
  const next = { ...map };
  for (const id of eventIds(ev)) delete next[id];
  next[ev.id] = value;
  return next;
}

export function marginFor(category: Category, s: Pick<PlanSettings, 'marginMin'>): number {
  return s.marginMin[category] ?? DEFAULT_MARGIN_MIN;
}

/** Fim para efeitos de planeamento: duração configurada, senão o fim da fonte, senão a duração por omissão. */
export function planEnd(ev: SportEvent, s: Pick<PlanSettings, 'durationMin'>): Date {
  const configured = s.durationMin[ev.category];
  if (configured != null) return new Date(startDate(ev).getTime() + configured * 60000);
  if (ev.end) return endDate(ev);
  return new Date(startDate(ev).getTime() + DEFAULT_DURATION_MIN[ev.category] * 60000);
}

/** Entra nas contas de viagem: tem hora, local e não foi cancelado/adiado. */
export function plannable(ev: SportEvent): ev is SportEvent & Point {
  return ev.kind !== 'gp' && !ev.timeTbc && isActive(ev) && hasCoords(ev);
}

function legBetween(from: Point, to: Point, travel: TravelFn): Leg {
  // Mesmo recinto (ou campos vizinhos): não há deslocação.
  if (haversineKm(from, to) < 0.5) return { min: 0, km: 0, estimated: false };
  return travel(from, to);
}

/** Hora de saída = início − viagem − margem. */
export function departureTime(ev: SportEvent, from: Point, s: Pick<PlanSettings, 'marginMin'>, travel: TravelFn): { leave: Date; leg: Leg } | null {
  if (!plannable(ev)) return null;
  const leg = legBetween(from, ev, travel);
  const leave = new Date(startDate(ev).getTime() - (leg.min + marginFor(ev.category, s)) * 60000);
  return { leave, leg };
}

export interface VouConflict {
  id: string;
  a: SportEvent;
  b: SportEvent;
  /** Minutos entre o fim de `a` e o início de `b` (negativo = sobreposição). */
  gapMin: number;
  leg: Leg;
}

// Para lá disto não se compara (dois eventos com 12 h de intervalo nunca chocam).
const WINDOW_MS = 12 * 3600000;

/**
 * Há conflito quando o fim do primeiro + a viagem entre os dois locais passa
 * do início do segundo. Eventos sem local (ou sem hora) ficam de fora.
 */
export function findVouConflicts(vou: SportEvent[], s: Pick<PlanSettings, 'durationMin'>, travel: TravelFn): VouConflict[] {
  const list = vou.filter(plannable).sort(compareEvents);
  const out: VouConflict[] = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    const aEnd = planEnd(a, s).getTime();
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      const bStart = startDate(b).getTime();
      if (bStart - aEnd > WINDOW_MS) break;
      const leg = legBetween(a, b, travel);
      if (aEnd + leg.min * 60000 > bStart) {
        out.push({ id: `${a.id}|${b.id}`, a, b, gapMin: Math.round((bStart - aEnd) / 60000), leg });
      }
    }
  }
  return out;
}

/** Nome curto do local, para frases como "Seixal → Alcochete". */
export function placeShort(ev: SportEvent): string {
  if (ev.city) return ev.city;
  if (!ev.venue) return 'local por confirmar';
  return ev.venue.split(/ [-–(]/)[0].trim() || ev.venue;
}

export function describeVouConflict(c: VouConflict): string {
  if (c.gapMin < 0 && c.leg.min === 0) return `Sobrepõem-se: ${placeShort(c.a)}, ${-c.gapMin} min`;
  return `Não dá a tempo: ${placeShort(c.a)} → ${placeShort(c.b)}, ${c.leg.estimated ? '~' : ''}${c.leg.min} min`;
}

const DIRECT_GAP_MS = 3 * 3600000;

export interface PlanStop {
  ev: SportEvent;
  /** De onde se sai: casa ou o evento anterior do mesmo dia. */
  from: 'home' | 'prev' | null;
  leave: Date | null;
  leg: Leg | null;
  /** Sem coordenadas: "local por confirmar". */
  noVenue: boolean;
}

export interface PlanDay {
  day: string;
  stops: PlanStop[];
  watch: SportEvent[];
}

/**
 * Itinerário por dia: os "Vou" com a hora de saída (de casa, ou do evento
 * anterior desse dia se dá para ir directo) e os "Vejo" à parte.
 */
export function buildPlan(events: SportEvent[], days: string[], tz: string, s: PlanSettings, travel: TravelFn): PlanDay[] {
  const wanted = new Set(days);
  const byDay = new Map<string, SportEvent[]>(days.map((d) => [d, []]));
  for (const ev of events) {
    if (!listable(ev)) continue;
    const d = eventDay(ev, tz);
    if (wanted.has(d)) byDay.get(d)!.push(ev);
  }
  return days.map((day) => {
    const list = byDay.get(day)!.sort(compareEvents);
    const stops: PlanStop[] = [];
    const watch: SportEvent[] = [];
    let prev: (SportEvent & Point) | null = null;
    for (const ev of list) {
      if (attendanceOf(ev, s) === 'vejo') {
        watch.push(ev);
        continue;
      }
      if (!plannable(ev)) {
        stops.push({ ev, from: null, leave: null, leg: null, noVenue: !hasCoords(ev) });
        continue;
      }
      // Com mais de 3 h livres entre os dois, volta-se a casa.
      const direct = prev && startDate(ev).getTime() - planEnd(prev, s).getTime() <= DIRECT_GAP_MS ? prev : null;
      const origin: Point | null = direct ?? s.home;
      const dep = origin ? departureTime(ev, origin, s, travel) : null;
      stops.push({ ev, from: origin ? (direct ? 'prev' : 'home') : null, leave: dep?.leave ?? null, leg: dep?.leg ?? null, noVenue: false });
      prev = ev;
    }
    return { day, stops, watch };
  });
}
