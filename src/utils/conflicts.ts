import type { SportEvent } from '../model/types';
import { endDate, hasCoords, haversineKm, isActive, startDate } from './events';

// Conflitos entre eventos, por gravidade:
// - `overlap`: os intervalos de tempo sobrepõem-se;
// - `travel`: não se sobrepõem, mas a deslocação estimada entre os dois
//   recintos não cabe no intervalo. Só é calculado quando AMBOS têm
//   coordenadas e são eventos a que se vai presencialmente (não F1);
// - `close`: começam com menos de `CLOSE_GAP_MIN` minutos de intervalo.
// Eventos sem hora definida, adiados ou cancelados ficam de fora — não se
// afirma um conflito sem informação suficiente.

export type ConflictKind = 'overlap' | 'travel' | 'close';

export interface Conflict {
  id: string;
  kind: ConflictKind;
  a: SportEvent;
  b: SportEvent;
  /** Minutos entre o fim de `a` e o início de `b` (negativo = sobreposição). */
  gapMin: number;
  distanceKm?: number;
  travelMin?: number;
}

export const CLOSE_GAP_MIN = 120;
// Estimativa conservadora: linha recta × 1,3 (estrada) a 70 km/h de média.
const ROAD_FACTOR = 1.3;
const AVG_KMH = 70;

function attended(ev: SportEvent): boolean {
  return ev.category !== 'f1';
}

export function estimateTravelMin(km: number): number {
  return Math.round(((km * ROAD_FACTOR) / AVG_KMH) * 60);
}

export function findConflicts(events: SportEvent[]): Conflict[] {
  const list = events
    .filter((e) => e.kind !== 'gp' && !e.timeTbc && isActive(e))
    .sort((x, y) => x.start.localeCompare(y.start));
  const out: Conflict[] = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    const aEnd = endDate(a).getTime();
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      const bStart = startDate(b).getTime();
      if (bStart - aEnd > CLOSE_GAP_MIN * 60000) {
        // Ordenados por início: um `b` posterior só pode ainda sobrepor-se se
        // `a` for longo. Como `aEnd` é fixo, os seguintes também estão longe.
        break;
      }
      // Sessões do mesmo GP não "chocam" entre si.
      if (a.parentId && a.parentId === b.parentId) continue;
      const gapMin = Math.round((bStart - aEnd) / 60000);
      let kind: ConflictKind = gapMin < 0 ? 'overlap' : 'close';
      let distanceKm: number | undefined;
      let travelMin: number | undefined;
      if (attended(a) && attended(b) && hasCoords(a) && hasCoords(b)) {
        distanceKm = Math.round(haversineKm(a, b));
        travelMin = estimateTravelMin(distanceKm);
        if (kind === 'close' && distanceKm > 1 && travelMin > gapMin) kind = 'travel';
      }
      out.push({ id: `${a.id}|${b.id}`, kind, a, b, gapMin, distanceKm, travelMin });
    }
  }
  return out;
}

export function conflictIds(conflicts: Conflict[]): Set<string> {
  const s = new Set<string>();
  for (const c of conflicts) {
    s.add(c.a.id);
    s.add(c.b.id);
  }
  return s;
}

export const CONFLICT_LABEL: Record<ConflictKind, string> = {
  overlap: 'Sobreposição',
  travel: 'Deslocação apertada',
  close: 'Muito próximos',
};

export function describeConflict(c: Conflict): string {
  if (c.kind === 'overlap') return `Os horários sobrepõem-se em ${Math.abs(c.gapMin)} min.`;
  if (c.kind === 'travel')
    return `${c.gapMin} min entre os dois, mas a deslocação estimada é de ~${c.travelMin} min (${c.distanceKm} km em linha recta; estimativa).`;
  return `Só ${c.gapMin} min entre o fim de um e o início do outro.`;
}
