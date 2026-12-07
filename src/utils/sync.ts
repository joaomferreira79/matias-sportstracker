import type { SportEvent } from '../model/types';
import { normName } from '../data/venues';
import { eventDay } from './events';

// Sincronização sem duplicados: o id interno é estável por fonte (id do
// zerozero, UID do ICS, época-ronda-sessão), por isso um upsert por id
// actualiza o registo em vez de criar outro. As mudanças relevantes (data,
// hora, estado) ficam marcadas durante 7 dias para a UI mostrar "ALTERADO".

const CHANGE_TTL_MS = 7 * 86400000;

function fieldsChanged(prev: SportEvent, next: SportEvent): string[] {
  const f: string[] = [];
  if (prev.start !== next.start || !!prev.timeTbc !== !!next.timeTbc) f.push('data/hora');
  // Terminar é a evolução normal de um evento, não uma "alteração".
  if (prev.status !== next.status && next.status !== 'finished' && !(prev.status === 'provisional' && next.status === 'scheduled'))
    f.push('estado');
  if ((prev.venue ?? '') !== (next.venue ?? '') && prev.venue && next.venue) f.push('local');
  return f;
}

export function mergeSourceEvents(prev: SportEvent[], next: SportEvent[], now: Date = new Date()): SportEvent[] {
  const before = new Map<string, SportEvent>();
  // Indexa também pelos aliases: um jogo da MF que ganha id real não perde o "ALTERADO".
  for (const e of prev) for (const id of [e.id, ...(e.aliasIds ?? [])]) if (!before.has(id)) before.set(id, e);
  const nowIso = now.toISOString();
  return next.map((n) => {
    const p = before.get(n.id) ?? n.aliasIds?.map((a) => before.get(a)).find(Boolean);
    if (!p) return n;
    const fields = fieldsChanged(p, n);
    if (fields.length) return { ...n, changed: { fields, at: nowIso } };
    if (p.changed && now.getTime() - Date.parse(p.changed.at) < CHANGE_TTL_MS) return { ...n, changed: p.changed };
    return n;
  });
}

// ── Duplicados (eventos manuais vs. importados) ──────────────────────────

function tokens(s: string): Set<string> {
  return new Set(
    normName(s)
      .split(' ')
      .filter((t) => t.length > 2 && !['vs', 'contra', 'jogo', 'the'].includes(t))
  );
}

export function titleSimilarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  let common = 0;
  ta.forEach((t) => {
    if (tb.has(t)) common++;
  });
  return common / Math.min(ta.size, tb.size);
}

/**
 * Possíveis duplicados de `candidate`: mesmo dia, horas a ±60 min (ou sem
 * hora num dos lados) e títulos parecidos.
 */
export function findDuplicates(candidate: SportEvent, all: SportEvent[], tz: string): SportEvent[] {
  const day = eventDay(candidate, tz);
  const t = Date.parse(candidate.start);
  return all.filter((e) => {
    if (e.id === candidate.id || e.kind === 'gp') return false;
    if (eventDay(e, tz) !== day) return false;
    const timeClose = candidate.timeTbc || e.timeTbc || Math.abs(Date.parse(e.start) - t) <= 60 * 60000;
    return timeClose && titleSimilarity(candidate.title, e.title) >= 0.5;
  });
}
