// Datas e fusos horários sem dependências: tudo assenta em `Intl` com fusos
// IANA, por isso a hora de Verão é tratada pelo próprio motor do browser.
//
// Convenções:
// - instantes guardam-se em ISO-8601 UTC;
// - um "dia" é uma chave `YYYY-MM-DD` num fuso concreto (por omissão, o do
//   utilizador). Aritmética de dias faz-se sobre a chave, nunca com
//   `new Date('YYYY-MM-DD')` (que é UTC e muda de dia em Lisboa no Verão).

export const DEFAULT_TZ = 'Europe/Lisbon';

export const WEEKDAYS_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
export const WEEKDAYS_LONG = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const MONTHS_SHORT = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
export const MONTHS_LONG = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

export interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function zonedParts(date: Date, tz: string): ZonedParts {
  const out: Record<string, number> = {};
  for (const p of fmt(tz).formatToParts(date)) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour === 24 ? 0 : out.hour,
    minute: out.minute,
    second: out.second,
  };
}

/** Diferença (ms) entre a hora de parede no fuso e UTC, nesse instante. */
function offsetMs(date: Date, tz: string): number {
  const p = zonedParts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * Hora de parede num fuso → instante UTC. Duas iterações resolvem as mudanças
 * de hora; numa hora inexistente (salto de Primavera) avança para a seguinte.
 */
export function zonedToUtc(dateKey: string, time: string, tz: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm || 0);
  let guess = wall - offsetMs(new Date(wall), tz);
  guess = wall - offsetMs(new Date(guess), tz);
  return new Date(guess);
}

export function dateKeyInTz(date: Date, tz: string): string {
  const p = zonedParts(date, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function timeInTz(date: Date, tz: string): string {
  const p = zonedParts(date, tz);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function todayKey(tz: string, now: Date = new Date()): string {
  return dateKeyInTz(now, tz);
}

// ── Aritmética sobre chaves de dia ────────────────────────────────────────

function keyToUtcNoon(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

function utcToKey(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(key: string, n: number): string {
  const d = keyToUtcNoon(key);
  d.setUTCDate(d.getUTCDate() + n);
  return utcToKey(d);
}

export function addMonths(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1, 12));
  return utcToKey(d);
}

/** 0 = domingo … 6 = sábado. */
export function weekdayOf(key: string): number {
  return keyToUtcNoon(key).getUTCDay();
}

/** Semana de segunda a domingo (convenção portuguesa). */
export function startOfWeek(key: string): string {
  const wd = weekdayOf(key);
  return addDays(key, wd === 0 ? -6 : 1 - wd);
}

export function startOfMonth(key: string): string {
  return key.slice(0, 8) + '01';
}

export function endOfMonth(key: string): string {
  return addDays(addMonths(startOfMonth(key), 1), -1);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((keyToUtcNoon(b).getTime() - keyToUtcNoon(a).getTime()) / 86400000);
}

/** Fim-de-semana corrente (se hoje é sábado/domingo) ou o próximo. */
export function weekendRange(today: string): { start: string; end: string } {
  const wd = weekdayOf(today);
  if (wd === 6) return { start: today, end: addDays(today, 1) };
  if (wd === 0) return { start: addDays(today, -1), end: today };
  const sat = addDays(today, 6 - wd);
  return { start: sat, end: addDays(sat, 1) };
}

export function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  for (let k = start; k <= end; k = addDays(k, 1)) out.push(k);
  return out;
}

// ── Formatação ────────────────────────────────────────────────────────────

/** "SÁB 6 DEZ" */
export function formatDayShort(key: string): string {
  const [, m, d] = key.split('-').map(Number);
  return `${WEEKDAYS_SHORT[weekdayOf(key)]} ${d} ${MONTHS_SHORT[m - 1]}`;
}

/** "Sábado, 6 de Dezembro" */
export function formatDayLong(key: string): string {
  const [, m, d] = key.split('-').map(Number);
  return `${WEEKDAYS_LONG[weekdayOf(key)]}, ${d} de ${MONTHS_LONG[m - 1]}`;
}

/** "Sábado, 12 dez" (ou "Hoje"/"Amanhã" quando se passa `today`). */
export function formatDayMedium(key: string, today?: string): string {
  if (today) {
    const diff = daysBetween(today, key);
    if (diff === 0) return 'Hoje';
    if (diff === 1) return 'Amanhã';
  }
  const [, m, d] = key.split('-').map(Number);
  return `${WEEKDAYS_LONG[weekdayOf(key)]}, ${d} ${MONTHS_LONG[m - 1].slice(0, 3).toLowerCase()}`;
}

/** "Hoje", "Amanhã" ou "Sábado, 6 de Dezembro". */
export function formatDayRelative(key: string, today: string): string {
  const diff = daysBetween(today, key);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Amanhã';
  if (diff === -1) return 'Ontem';
  return formatDayLong(key);
}

/**
 * Subtítulo da linha da data no detalhe: só o que o título ("Sábado, 27 de
 * Março") não diz — o ano, se não for o corrente, e o dia no local do evento,
 * se for outro (jogos noutros fusos). Sem nada a acrescentar → undefined (o
 * tempo relativo já aparece no distintivo do cabeçalho).
 */
export function formatDayDetail(key: string, today: string, venueKey?: string | null): string | undefined {
  const parts: string[] = [];
  const year = key.slice(0, 4);
  if (year !== today.slice(0, 4)) parts.push(year);
  if (venueKey && venueKey !== key) parts.push(`${formatDayLong(venueKey)} no local do evento`);
  return parts.length ? parts.join(' · ') : undefined;
}
export function formatMonthYear(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS_LONG[m - 1]} ${y}`;
}

/** "6–7 DEZ" ou "28 NOV – 4 DEZ" */
export function formatRange(start: string, end: string): string {
  const [, m1, d1] = start.split('-').map(Number);
  const [, m2, d2] = end.split('-').map(Number);
  if (start === end) return formatDayShort(start);
  if (m1 === m2) return `${d1}–${d2} ${MONTHS_SHORT[m1 - 1]}`;
  return `${d1} ${MONTHS_SHORT[m1 - 1]} – ${d2} ${MONTHS_SHORT[m2 - 1]}`;
}

/** "12–13 dez" ou "28 nov – 4 dez" (sentence case). */
export function formatRangeSoft(start: string, end: string): string {
  const [, m1, d1] = start.split('-').map(Number);
  const [, m2, d2] = end.split('-').map(Number);
  const mon = (m: number) => MONTHS_LONG[m - 1].slice(0, 3).toLowerCase();
  if (start === end) return `${d1} ${mon(m1)}`;
  if (m1 === m2) return `${d1}–${d2} ${mon(m1)}`;
  return `${d1} ${mon(m1)} – ${d2} ${mon(m2)}`;
}

export function tzLabel(tz: string, at: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'short' }).formatToParts(at);
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? tz;
  } catch {
    return tz;
  }
}
