import type { SportEvent } from '../model/types';
import { dateKeyInTz, timeInTz } from './time';

// Helpers de leitura sobre `SportEvent`, partilhados por todos os ecrãs.

export function startDate(ev: SportEvent): Date {
  return new Date(ev.start);
}

/** Todos os ids pelos quais o evento já foi conhecido (actual + aliases). */
export function eventIds(ev: Pick<SportEvent, 'id' | 'aliasIds'>): string[] {
  return ev.aliasIds?.length ? [ev.id, ...ev.aliasIds] : [ev.id];
}

/** Escondido pelo id actual ou por um id anterior (p.ex. antes de a MF dar id ao jogo). */
export function isHiddenEvent(ev: Pick<SportEvent, 'id' | 'aliasIds'>, hiddenIds: Iterable<string>): boolean {
  const set = hiddenIds instanceof Set ? (hiddenIds as Set<string>) : new Set(hiddenIds);
  return eventIds(ev).some((id) => set.has(id));
}

// Nomes que ficam mais curtos nas linhas; null = não é uma competição a mostrar.
const COMPETITION_SHORT: Record<string, string | null> = {
  'Liga Portugal': 'Liga',
  'Mundial 2026': 'Mundial',
  'Jogo oficial': null,
};

/** Competição em forma curta para as linhas ("Liga", "Taça da Liga", "I Div. Sub19"); nada na F1 nem sem competição. */
export function competitionShort(ev: Pick<SportEvent, 'source' | 'category' | 'competition' | 'competitionCode'>): string | null {
  if (ev.category === 'f1') return null;
  const name = ev.competition?.trim();
  if (!name) return null;
  if (name in COMPETITION_SHORT) return COMPETITION_SHORT[name];
  // Matias Foot: o nome curto da competição vem no código ("I Div. Sub19 - I Fase Série 2" → "I Div. Sub19").
  if ((ev.source === 'tomas' || ev.source === 'vasco') && ev.competitionCode) return ev.competitionCode;
  return name.split(' - ')[0].trim();
}

/** Fim efectivo (ou início, se não houver fim). */
export function endDate(ev: SportEvent): Date {
  return new Date(ev.end ?? ev.start);
}

/** Dia do evento no fuso do utilizador. Sem hora, vale o dia local da fonte. */
export function eventDay(ev: SportEvent, tz: string): string {
  if (ev.timeTbc && ev.localDate) return ev.localDate;
  return dateKeyInTz(startDate(ev), tz);
}

/** Dia de fim (para eventos que atravessam dias, como um GP). */
export function eventEndDay(ev: SportEvent, tz: string): string {
  if (ev.timeTbc && ev.localDate) return ev.localDate;
  return dateKeyInTz(new Date(endDate(ev).getTime() - 1000), tz) < eventDay(ev, tz)
    ? eventDay(ev, tz)
    : dateKeyInTz(new Date(endDate(ev).getTime() - 1000), tz);
}

/** "HH:MM" no fuso do utilizador, ou null se a hora não está definida. */
export function eventTime(ev: SportEvent, tz: string): string | null {
  if (ev.timeTbc) return null;
  return timeInTz(startDate(ev), tz);
}

/** Hora local do recinto, quando difere do fuso do utilizador. */
export function venueLocalTime(ev: SportEvent, tz: string): string | null {
  if (ev.timeTbc || !ev.timezone || ev.timezone === tz || ev.timezone === 'UTC') return null;
  const mine = timeInTz(startDate(ev), tz);
  const theirs = timeInTz(startDate(ev), ev.timezone);
  return mine === theirs ? null : theirs;
}

/** Dia no fuso do local do evento, quando difere do dia no fuso do utilizador. */
export function venueDay(ev: SportEvent, tz: string): string | null {
  if (ev.timeTbc || !ev.timezone || ev.timezone === tz) return null;
  const theirs = dateKeyInTz(startDate(ev), ev.timezone);
  return theirs === eventDay(ev, tz) ? null : theirs;
}

export function isActive(ev: SportEvent): boolean {
  return ev.status !== 'cancelled' && ev.status !== 'postponed';
}

/** Ainda não terminou (inclui os que estão a decorrer e os do dia sem hora). */
export function isUpcoming(ev: SportEvent, now: Date, tz: string, today: string): boolean {
  if (ev.status === 'finished') return false;
  if (ev.timeTbc) return eventDay(ev, tz) >= today;
  return endDate(ev).getTime() > now.getTime();
}

// Sem hora vai para o fim do dia (a hora é desconhecida, não é 00:00).
function sortKey(ev: SportEvent): number {
  const t = Date.parse(ev.start);
  return ev.timeTbc ? t + 86399000 : t;
}

export function compareEvents(a: SportEvent, b: SportEvent): number {
  const d = sortKey(a) - sortKey(b);
  if (d) return d;
  return a.id.localeCompare(b.id);
}

/** Itens de lista: sessões de F1 ficam como filhas do GP; o GP-pai não aparece solto. */
export function listable(ev: SportEvent): boolean {
  return ev.kind !== 'gp';
}

export function hasCoords(ev: SportEvent): ev is SportEvent & { lat: number; lon: number } {
  return typeof ev.lat === 'number' && typeof ev.lon === 'number';
}

export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
