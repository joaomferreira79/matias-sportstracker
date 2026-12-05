import { useMemo } from 'react';
import type { Category, SportEvent } from '../model/types';
import { CATEGORY_ORDER } from '../model/categories';
import { selectEvents } from '../utils/select';
import { conflictIds, findConflicts } from '../utils/conflicts';
import { useEvents } from './EventsContext';
import { usePlanning } from './PlanningContext';

// Selector partilhado: calendário e mapa chamam ESTE hook e recebem os mesmos
// eventos (mesmos ids) para o mesmo período e filtros.

export function useSelection(opts: { ignoreRange?: boolean } = {}) {
  const { events, prefs } = useEvents();
  const { filters, range } = usePlanning();
  const tz = prefs.timezone;
  const selected = useMemo(() => selectEvents(events, filters, opts.ignoreRange ? null : range, tz), [events, filters, range, tz, opts.ignoreRange]);
  return { selected, tz };
}

/** Conflitos calculados sobre TODOS os eventos activos (não só os filtrados). */
export function useConflicts() {
  const { events } = useEvents();
  return useMemo(() => {
    const list = findConflicts(events);
    return { list, ids: conflictIds(list) };
  }, [events]);
}

export interface CompetitionOption {
  code: string;
  label: string;
  category: Category;
}

export function competitionOptions(events: SportEvent[]): CompetitionOption[] {
  const m = new Map<string, CompetitionOption>();
  for (const e of events) {
    if (!e.competitionCode || e.category === 'f1') continue;
    if (!m.has(e.competitionCode)) m.set(e.competitionCode, { code: e.competitionCode, label: e.competition ?? e.competitionCode, category: e.category });
  }
  return [...m.values()].sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || a.label.localeCompare(b.label));
}
