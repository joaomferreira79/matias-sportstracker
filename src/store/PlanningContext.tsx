import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Category, F1SessionType } from '../model/types';
import { CATEGORY_ORDER, F1_SESSION_ORDER } from '../model/categories';
import type { DateRange, Filters } from '../utils/select';
import { addDays, endOfMonth, startOfMonth, startOfWeek, todayKey, weekendRange } from '../utils/time';
import { KEYS, readJson, writeJson } from './storage';
import { useTz } from './EventsContext';

// Contexto de planeamento PARTILHADO entre calendário e mapa: o mesmo período,
// as mesmas categorias e os mesmos filtros. Trocar de separador não perde nada
// (fica em sessionStorage, por isso também sobrevive a um recarregar).

export type RangePreset = 'today' | 'weekend' | 'week' | 'next30' | 'month' | 'day' | 'custom';
export type CalendarView = 'month' | 'week' | 'day' | 'list';

interface PlanningState {
  range: DateRange;
  preset: RangePreset;
  filters: Filters;
  /** Dia que ancora o calendário (mês/semana/dia mostrados). */
  focus: string;
  view: CalendarView;
  /** Evento destacado (ex.: aberto a partir do mapa ou "ver no mapa"). */
  selectedEventId: string | null;
}

interface PlanningCtx extends PlanningState {
  today: string;
  setPreset: (p: Exclude<RangePreset, 'custom' | 'day'>) => void;
  selectDay: (day: string) => void;
  setRange: (r: DateRange) => void;
  /** Período explícito com o preset que o descreve (ex.: navegar meses). */
  setPeriod: (r: DateRange, preset: RangePreset, focus?: string) => void;
  toggleCategory: (c: Category) => void;
  setCategories: (c: Category[]) => void;
  toggleCompetition: (code: string) => void;
  toggleSessionType: (t: F1SessionType) => void;
  resetFilters: () => void;
  setFocus: (day: string) => void;
  setView: (v: CalendarView) => void;
  selectEvent: (id: string | null) => void;
  /** Foca um evento: período = o dia dele, calendário nesse dia, evento seleccionado. */
  focusEvent: (id: string, day: string) => void;
}

const DEFAULT_FILTERS: Filters = {
  categories: CATEGORY_ORDER,
  hiddenCompetitions: [],
  sessionTypes: F1_SESSION_ORDER,
};

export function presetRange(p: RangePreset, today: string, focus: string = today): DateRange {
  switch (p) {
    case 'today':
      return { start: today, end: today };
    case 'weekend':
      return weekendRange(today);
    case 'week': {
      const s = startOfWeek(today);
      return { start: s, end: addDays(s, 6) };
    }
    case 'month':
      return { start: startOfMonth(focus), end: endOfMonth(focus) };
    case 'next30':
    default:
      return { start: today, end: addDays(today, 29) };
  }
}

const Ctx = createContext<PlanningCtx | null>(null);

export function PlanningProvider({ children }: { children: React.ReactNode }) {
  const tz = useTz();
  const [today, setToday] = useState(() => todayKey(tz));
  const [state, setState] = useState<PlanningState>(() => {
    const saved = readJson<PlanningState | null>(KEYS.planning, null, 'session');
    if (saved?.range && saved.filters) return { ...saved, selectedEventId: null };
    const t = todayKey(tz);
    return { range: presetRange('next30', t), preset: 'next30', filters: DEFAULT_FILTERS, focus: t, view: 'month', selectedEventId: null };
  });

  useEffect(() => writeJson(KEYS.planning, state, 'session'), [state]);

  // Mudar de dia com a app aberta (ou trocar de fuso) reavalia "hoje" e,
  // nos períodos relativos, o próprio período.
  useEffect(() => {
    const tick = () => {
      const t = todayKey(tz);
      setToday((prev) => {
        if (prev !== t) {
          setState((s) =>
            ['today', 'weekend', 'week', 'next30'].includes(s.preset) ? { ...s, range: presetRange(s.preset, t) } : s
          );
        }
        return t;
      });
    };
    tick();
    const id = setInterval(tick, 60000);
    return () => clearInterval(id);
  }, [tz]);

  const setPreset = useCallback(
    (p: Exclude<RangePreset, 'custom' | 'day'>) =>
      setState((s) => {
        const range = presetRange(p, today, p === 'month' ? s.focus : today);
        return { ...s, preset: p, range, focus: p === 'month' ? s.focus : range.start };
      }),
    [today]
  );

  const selectDay = useCallback((day: string) => setState((s) => ({ ...s, preset: 'day', range: { start: day, end: day }, focus: day })), []);

  const setRange = useCallback(
    (r: DateRange) =>
      setState((s) => {
        const range = r.start <= r.end ? r : { start: r.end, end: r.start };
        return { ...s, preset: range.start === range.end ? 'day' : 'custom', range, focus: range.start };
      }),
    []
  );

  const setPeriod = useCallback(
    (range: DateRange, preset: RangePreset, focus?: string) => setState((s) => ({ ...s, range, preset, focus: focus ?? range.start })),
    []
  );

  const toggleCategory = useCallback(
    (c: Category) =>
      setState((s) => {
        const has = s.filters.categories.includes(c);
        const categories = has ? s.filters.categories.filter((x) => x !== c) : CATEGORY_ORDER.filter((x) => x === c || s.filters.categories.includes(x));
        return { ...s, filters: { ...s.filters, categories } };
      }),
    []
  );

  const setCategories = useCallback((categories: Category[]) => setState((s) => ({ ...s, filters: { ...s.filters, categories } })), []);

  const toggleCompetition = useCallback(
    (code: string) =>
      setState((s) => {
        const h = s.filters.hiddenCompetitions;
        return { ...s, filters: { ...s.filters, hiddenCompetitions: h.includes(code) ? h.filter((x) => x !== code) : [...h, code] } };
      }),
    []
  );

  const toggleSessionType = useCallback(
    (t: F1SessionType) =>
      setState((s) => {
        const cur = s.filters.sessionTypes;
        const sessionTypes = cur.includes(t) ? cur.filter((x) => x !== t) : F1_SESSION_ORDER.filter((x) => x === t || cur.includes(x));
        return { ...s, filters: { ...s.filters, sessionTypes } };
      }),
    []
  );

  const resetFilters = useCallback(() => setState((s) => ({ ...s, filters: DEFAULT_FILTERS })), []);
  const setFocus = useCallback((focus: string) => setState((s) => ({ ...s, focus })), []);
  const setView = useCallback((view: CalendarView) => setState((s) => ({ ...s, view })), []);
  const selectEvent = useCallback((selectedEventId: string | null) => setState((s) => ({ ...s, selectedEventId })), []);
  const focusEvent = useCallback(
    (id: string, day: string) =>
      setState((s) => ({ ...s, preset: 'day', range: { start: day, end: day }, focus: day, view: 'day', selectedEventId: id })),
    []
  );

  const value = useMemo<PlanningCtx>(
    () => ({
      ...state,
      today,
      setPreset,
      selectDay,
      setRange,
      setPeriod,
      toggleCategory,
      setCategories,
      toggleCompetition,
      toggleSessionType,
      resetFilters,
      setFocus,
      setView,
      selectEvent,
      focusEvent,
    }),
    [state, today, setPreset, selectDay, setRange, setPeriod, toggleCategory, setCategories, toggleCompetition, toggleSessionType, resetFilters, setFocus, setView, selectEvent, focusEvent]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePlanning(): PlanningCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('usePlanning fora do PlanningProvider');
  return c;
}

export function filtersActive(f: Filters): number {
  return (
    (f.categories.length < CATEGORY_ORDER.length ? 1 : 0) +
    f.hiddenCompetitions.length +
    (f.sessionTypes.length < F1_SESSION_ORDER.length ? 1 : 0)
  );
}
