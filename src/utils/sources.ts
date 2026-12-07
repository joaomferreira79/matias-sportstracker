import type { Category, SportEvent } from '../model/types';
import { compareEvents, eventDay, eventTime, isUpcoming, listable } from './events';
import { daysBetween, MONTHS_LONG, WEEKDAYS_LONG, weekdayOf } from './time';

// Derivações por fonte para o Início (destaque e fila de avatares) e para as
// páginas de fonte. Funções puras, testadas em sources.test.ts.

/** Fontes com página e avatar no Início, por esta ordem. */
export const HOME_SOURCES: Category[] = ['tomas', 'vasco', 'benfica', 'selecao', 'f1'];

/** Nome curto na fila de avatares ("Portugal", "F1"). */
export const SOURCE_SHORT: Record<Category, string> = {
  tomas: 'Tomás',
  vasco: 'Vasco',
  benfica: 'Benfica',
  selecao: 'Portugal',
  f1: 'F1',
  other: 'Outros',
};

const live = (e: SportEvent) => e.status !== 'cancelled';

/** Próximos eventos de uma fonte (sem o "pai" do GP; inclui adiados, que já não contam como próximos). */
export function upcomingOf(events: SportEvent[], category: Category, now: Date, tz: string, today: string): SportEvent[] {
  return events.filter((e) => e.category === category && listable(e) && live(e) && isUpcoming(e, now, tz, today)).sort(compareEvents);
}

/**
 * Um diapositivo por fonte com eventos: o próximo evento de cada uma,
 * ordenados por data — o primeiro é sempre o mais próximo de todos.
 */
export function heroSlides(events: SportEvent[], now: Date, tz: string, today: string, sources: Category[] = HOME_SOURCES): SportEvent[] {
  const out: SportEvent[] = [];
  for (const c of sources) {
    const next = upcomingOf(events, c, now, tz, today).find((e) => e.status !== 'postponed');
    if (next) out.push(next);
  }
  return out.sort(compareEvents);
}

/** Últimos resultados de uma fonte, do mais recente para o mais antigo. */
export function resultsOf(events: SportEvent[], category: Category, limit = 6): SportEvent[] {
  return events
    .filter((e) => e.category === category && e.status === 'finished' && !!e.result && e.kind === 'match')
    .sort((a, b) => compareEvents(b, a))
    .slice(0, limit);
}

/** V/E/D do ponto de vista da nossa equipa ("3-1" ou "3–1", casa primeiro). */
export function resultLetter(ev: SportEvent): 'V' | 'E' | 'D' | null {
  const m = /(\d+)\s*[-–:]\s*(\d+)/.exec(ev.result ?? '');
  if (!m || !ev.homeAway || ev.homeAway === 'neutral') return null;
  const [h, a] = [Number(m[1]), Number(m[2])];
  const [mine, other] = ev.homeAway === 'home' ? [h, a] : [a, h];
  return mine > other ? 'V' : mine < other ? 'D' : 'E';
}

/** "Qua 16:00" esta semana, "27 mar" mais à frente (com o ano, se faltar quase um ano). */
export function shortNext(ev: SportEvent, tz: string, today: string): string {
  const day = eventDay(ev, tz);
  const diff = daysBetween(today, day);
  if (diff >= 0 && diff < 7) {
    const t = eventTime(ev, tz);
    const wd = diff === 0 ? 'Hoje' : WEEKDAYS_LONG[weekdayOf(day)].slice(0, 3);
    return t ? `${wd} ${t}` : wd;
  }
  const [y, m, d] = day.split('-').map(Number);
  const mon = MONTHS_LONG[m - 1].slice(0, 3).toLowerCase();
  return `${d} ${mon}${diff > 300 ? ` ${y}` : ''}`;
}

/** Há evento desta fonte nos próximos 7 dias (anel no avatar). */
export function hasEventThisWeek(next: SportEvent | undefined, tz: string, today: string): boolean {
  if (!next) return false;
  const diff = daysBetween(today, eventDay(next, tz));
  return diff >= 0 && diff < 7;
}
