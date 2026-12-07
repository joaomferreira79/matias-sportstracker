import type { SportEvent } from '../model/types';
import { daysBetween, timeInTz } from './time';
import { eventDay } from './events';

// Contagem decrescente (mesmos estados do Matias Foot). Sem hora conhecida
// nunca diz "a decorrer" nem os minutos.

export type CountdownLevel = 'days' | 'tomorrow' | 'today' | 'soon' | 'live';

export interface CountdownInfo {
  level: CountdownLevel;
  text: string;
}

export function countdown(ev: SportEvent, now: Date, tz: string, today: string): CountdownInfo | null {
  if (ev.status === 'cancelled' || ev.status === 'postponed' || ev.status === 'finished') return null;
  const days = daysBetween(today, eventDay(ev, tz));
  if (!ev.timeTbc) {
    const start = Date.parse(ev.start);
    const end = Date.parse(ev.end ?? ev.start);
    const min = (start - now.getTime()) / 60000;
    if (min <= 0) return now.getTime() < end ? { level: 'live', text: 'A decorrer' } : null;
    if (min < 180) {
      const m = Math.ceil(min);
      const h = Math.floor(m / 60);
      const r = m % 60;
      return { level: 'soon', text: h ? `Daqui a ${h}h${String(r).padStart(2, '0')}` : `Daqui a ${m} min` };
    }
  }
  if (days < 0) return null;
  const at = ev.timeTbc ? '' : ` · ${timeInTz(new Date(ev.start), tz)}`;
  if (days === 0) return { level: 'today', text: `Hoje${at}` };
  if (days === 1) return { level: 'tomorrow', text: `Amanhã${at}` };
  return { level: 'days', text: `Daqui a ${days} dias` };
}
