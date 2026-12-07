import { useEffect, useMemo, useState } from 'react';
import type { SportEvent } from '../model/types';
import { attendanceOf, buildPlan, estimateLeg, findVouConflicts, type Attendance, type Leg, type PlanDay, type PlanSettings, type Point, type TravelFn, type VouConflict } from '../utils/plan';
import { eachDay } from '../utils/time';
import { isUpcoming } from '../utils/events';
import { readJson, writeJson } from './storage';
import { useEvents } from './EventsContext';
import { usePlanning } from './PlanningContext';

// Tempos de viagem reais (OSRM via /api/route) com cache local. Enquanto a
// rota não chega — ou se o pedido falhar — usa-se a estimativa por distância,
// marcada como tal (`estimated`), e o ecrã mostra "~".

const ROUTES_KEY = 'ms_routes_v1';
const ROUTE_TTL_MS = 30 * 86400000;
const RETRY_MS = 10 * 60000;

interface RouteEntry {
  min: number;
  km: number;
  at: number;
}

let routes: Record<string, RouteEntry> = readJson<Record<string, RouteEntry>>(ROUTES_KEY, {});
const pending = new Set<string>();
const failedAt = new Map<string, number>();
const listeners = new Set<() => void>();

// ~100 m: chega para tempos de viagem e não envia a morada exacta.
const coord = (p: Point) => `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;

function fetchRoute(from: Point, to: Point, key: string) {
  if (pending.has(key)) return;
  const failed = failedAt.get(key);
  if (failed && Date.now() - failed < RETRY_MS) return;
  if (typeof fetch === 'undefined' || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  pending.add(key);
  fetch(`/api/route?from=${coord(from)}&to=${coord(to)}`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((j: { min?: number; km?: number }) => {
      if (typeof j.min !== 'number' || typeof j.km !== 'number') throw new Error('resposta inválida');
      routes = { ...routes, [key]: { min: j.min, km: j.km, at: Date.now() } };
      writeJson(ROUTES_KEY, routes);
      listeners.forEach((l) => l());
    })
    .catch(() => failedAt.set(key, Date.now()))
    .finally(() => pending.delete(key));
}

/** Função de viagem: rota em cache, senão estimativa (e pede a rota em segundo plano). */
export function useTravel(): TravelFn {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const l = () => setVersion((v) => v + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return useMemo<TravelFn>(() => {
    const queue: [Point, Point, string][] = [];
    const fn: TravelFn = (from, to): Leg => {
      const key = `${coord(from)};${coord(to)}`;
      const hit = routes[key];
      if (hit && Date.now() - hit.at < ROUTE_TTL_MS) return { min: hit.min, km: hit.km, estimated: false };
      queue.push([from, to, key]);
      // Fora do render: os pedidos saem depois de o ecrã pintar.
      if (queue.length === 1) setTimeout(() => queue.splice(0).forEach(([a, b, k]) => fetchRoute(a, b, k)), 0);
      return estimateLeg(from, to);
    };
    return fn;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);
}

export function usePlanSettings(): PlanSettings {
  const { prefs } = useEvents();
  return useMemo(
    () => ({
      attendance: prefs.attendance,
      defaultAttendance: prefs.defaultAttendance,
      marginMin: prefs.marginMin,
      durationMin: prefs.durationMin,
      home: prefs.home,
    }),
    [prefs.attendance, prefs.defaultAttendance, prefs.marginMin, prefs.durationMin, prefs.home]
  );
}

export function useAttendance(ev: SportEvent | null | undefined): Attendance | null {
  const s = usePlanSettings();
  return ev ? attendanceOf(ev, s) : null;
}

/** Itinerário (Vou com hora de saída + Vejo) para os dias de um período. */
export function usePlan(start: string, end: string): PlanDay[] {
  const { events, prefs } = useEvents();
  const s = usePlanSettings();
  const travel = useTravel();
  return useMemo(() => buildPlan(events, eachDay(start, end), prefs.timezone, s, travel), [events, start, end, prefs.timezone, s, travel]);
}

/** Conflitos entre os "Vou" que ainda não passaram. */
export function useVouConflicts(): { list: VouConflict[]; ids: Set<string> } {
  const { events, prefs } = useEvents();
  const { today } = usePlanning();
  const s = usePlanSettings();
  const travel = useTravel();
  return useMemo(() => {
    const now = new Date();
    const vou = events.filter((e) => attendanceOf(e, s) === 'vou' && isUpcoming(e, now, prefs.timezone, today));
    const list = findVouConflicts(vou, s, travel);
    const ids = new Set<string>();
    for (const c of list) {
      ids.add(c.a.id);
      ids.add(c.b.id);
    }
    return { list, ids };
  }, [events, s, travel, prefs.timezone, today]);
}
