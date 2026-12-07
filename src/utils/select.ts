import type { Category, F1SessionType, SportEvent } from '../model/types';
import { compareEvents, eventDay, eventEndDay } from './events';
import { gpNamePt } from './f1';

// Selector único para calendário e mapa: os dois ecrãs recebem exactamente o
// mesmo conjunto de eventos para os mesmos filtros. É isto que garante que
// "o que vejo no calendário é o que vejo no mapa".

export interface Filters {
  categories: Category[];
  /** Códigos de competição escondidos (ex.: TDL). */
  hiddenCompetitions: string[];
  /** Tipos de sessão de F1 visíveis. */
  sessionTypes: F1SessionType[];
}

export interface DateRange {
  start: string;
  end: string;
}

export function matchesFilters(ev: SportEvent, f: Filters): boolean {
  if (!f.categories.includes(ev.category)) return false;
  if (ev.competitionCode && f.hiddenCompetitions.includes(ev.competitionCode)) return false;
  if (ev.kind === 'session' && ev.sessionType && !f.sessionTypes.includes(ev.sessionType)) return false;
  return true;
}

export function inRange(ev: SportEvent, r: DateRange, tz: string): boolean {
  return eventDay(ev, tz) <= r.end && eventEndDay(ev, tz) >= r.start;
}

/** Eventos listáveis (sem o GP-pai) que passam filtros e período, ordenados. */
export function selectEvents(all: SportEvent[], f: Filters, r: DateRange | null, tz: string): SportEvent[] {
  return all
    .filter((e) => e.kind !== 'gp' && matchesFilters(e, f) && (!r || inRange(e, r, tz)))
    .sort(compareEvents);
}

export interface DayGroup {
  day: string;
  items: ListItem[];
}

export type ListItem =
  | { type: 'event'; event: SportEvent }
  /** Sessões de F1 do mesmo GP no mesmo dia, agrupadas num só cartão. */
  | { type: 'gp'; parentId: string; title: string; sessions: SportEvent[] };

export function groupByDay(events: SportEvent[], tz: string): DayGroup[] {
  const days = new Map<string, SportEvent[]>();
  for (const e of events) {
    const d = eventDay(e, tz);
    const list = days.get(d);
    if (list) list.push(e);
    else days.set(d, [e]);
  }
  const out: DayGroup[] = [];
  for (const [day, list] of [...days.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const items: ListItem[] = [];
    const gpIndex = new Map<string, number>();
    for (const e of list) {
      if (e.kind === 'session' && e.parentId) {
        const idx = gpIndex.get(e.parentId);
        if (idx !== undefined) {
          (items[idx] as Extract<ListItem, { type: 'gp' }>).sessions.push(e);
          continue;
        }
        gpIndex.set(e.parentId, items.length);
        items.push({ type: 'gp', parentId: e.parentId, title: gpNamePt(e) ?? e.title, sessions: [e] });
      } else {
        items.push({ type: 'event', event: e });
      }
    }
    out.push({ day, items });
  }
  return out;
}
