import { describe, expect, it } from 'vitest';
import type { SportEvent } from '../src/model/types';
import {
  EMPTY_PLAN,
  attendanceOf,
  buildPlan,
  departureTime,
  describeVouConflict,
  findVouConflicts,
  withAttendance,
  type PlanSettings,
  type TravelFn,
} from '../src/utils/plan';

const LIS = 'Europe/Lisbon';
const CAMPUS = { lat: 38.6408, lon: -9.09066, city: 'Seixal', venue: 'Benfica Campus' };
const ALCOCHETE = { lat: 38.72957, lon: -8.84888, city: 'Alcochete', venue: 'Academia Sporting' };
const HOME = { label: 'Casa', lat: 38.7537, lon: -9.1446 };

// Viagens fixas para os testes não dependerem da fórmula de estimativa.
const fixed = (min: number): TravelFn => () => ({ min, km: 30, estimated: false });

function ev(p: Partial<SportEvent> & { id: string; start: string }): SportEvent {
  return {
    source: 'tomas',
    sport: 'football',
    category: 'tomas',
    kind: 'match',
    title: p.id,
    timezone: LIS,
    locationPrecision: 'venue',
    participants: [],
    status: 'scheduled',
    sourceName: 'teste',
    lastSync: '2026-12-07T00:00:00Z',
    ...p,
  };
}

const plan = (p: Partial<PlanSettings> = {}): PlanSettings => ({ ...EMPTY_PLAN, home: HOME, ...p });

describe('vou / vejo', () => {
  it('usa o valor da fonte por omissão: filhos vou, Benfica/Seleção/F1 vejo', () => {
    expect(attendanceOf(ev({ id: 'a', start: '2026-12-12T15:00:00Z' }), plan())).toBe('vou');
    expect(attendanceOf(ev({ id: 'b', start: '2026-12-12T15:00:00Z', category: 'benfica', source: 'benfica' }), plan())).toBe('vejo');
    expect(attendanceOf(ev({ id: 'c', start: '2026-12-12T15:00:00Z', category: 'f1', source: 'f1' }), plan())).toBe('vejo');
  });

  it('a escolha sobrevive à mudança de id (aliasIds) e não deixa ids antigos', () => {
    const before = ev({ id: 'mf:tomas:2026-12-12:benfica-v-mafra', start: '2026-12-12T15:00:00Z' });
    const map = withAttendance({}, before, 'vejo');
    const after = { ...before, id: 'mf:tomas:999', aliasIds: [before.id] };
    expect(attendanceOf(after, plan({ attendance: map }))).toBe('vejo');
    const map2 = withAttendance(map, after, 'vou');
    expect(map2).toEqual({ 'mf:tomas:999': 'vou' });
  });
});

describe('hora de saída', () => {
  it('é o início menos a viagem menos a margem (15 min por omissão)', () => {
    const game = ev({ id: 'g', start: '2026-12-12T15:00:00Z', ...CAMPUS });
    const d = departureTime(game, HOME, plan(), fixed(25))!;
    expect(d.leave.toISOString()).toBe('2026-12-12T14:20:00.000Z');
    expect(d.leg.min).toBe(25);
  });

  it('respeita a margem configurada por fonte', () => {
    const game = ev({ id: 'g', start: '2026-12-12T15:00:00Z', ...CAMPUS });
    const d = departureTime(game, HOME, plan({ marginMin: { tomas: 45 } }), fixed(25))!;
    expect(d.leave.toISOString()).toBe('2026-12-12T13:50:00.000Z');
  });

  it('sem local (ou sem hora) não há hora de saída', () => {
    expect(departureTime(ev({ id: 'x', start: '2026-12-12T15:00:00Z', locationPrecision: 'unknown' }), HOME, plan(), fixed(25))).toBeNull();
    expect(departureTime(ev({ id: 'y', start: '2026-12-12T00:00:00Z', timeTbc: true, ...CAMPUS }), HOME, plan(), fixed(25))).toBeNull();
  });
});

describe('conflitos entre "vou"', () => {
  const a = ev({ id: 'a', start: '2026-12-12T11:00:00Z', end: '2026-12-12T12:00:00Z', ...CAMPUS });

  it('há conflito quando fim + viagem passa do início do seguinte', () => {
    const b = ev({ id: 'b', start: '2026-12-12T12:30:00Z', category: 'vasco', ...ALCOCHETE });
    const c = findVouConflicts([b, a], plan(), fixed(40));
    expect(c).toHaveLength(1);
    expect(c[0].a.id).toBe('a');
    expect(c[0].gapMin).toBe(30);
    expect(describeVouConflict(c[0])).toBe('Não dá a tempo: Seixal → Alcochete, 40 min');
  });

  it('não há conflito quando a viagem cabe no intervalo', () => {
    const b = ev({ id: 'b', start: '2026-12-12T13:00:00Z', ...ALCOCHETE });
    expect(findVouConflicts([a, b], plan(), fixed(40))).toHaveLength(0);
  });

  it('usa a duração configurada por fonte em vez do fim da fonte', () => {
    const b = ev({ id: 'b', start: '2026-12-12T13:00:00Z', ...ALCOCHETE });
    expect(findVouConflicts([a, b], plan({ durationMin: { tomas: 105 } }), fixed(40))).toHaveLength(1);
  });

  it('eventos sem local ficam fora do cálculo', () => {
    const b = ev({ id: 'b', start: '2026-12-12T11:30:00Z', locationPrecision: 'unknown' });
    expect(findVouConflicts([a, b], plan(), fixed(40))).toHaveLength(0);
  });
});

describe('itinerário do fim-de-semana', () => {
  it('separa vou e vejo e encadeia a saída a partir do evento anterior', () => {
    const a = ev({ id: 'a', start: '2026-12-12T11:00:00Z', end: '2026-12-12T12:00:00Z', ...CAMPUS });
    const b = ev({ id: 'b', start: '2026-12-12T13:30:00Z', category: 'vasco', ...ALCOCHETE });
    const tv = ev({ id: 'tv', start: '2026-12-12T20:00:00Z', category: 'benfica', source: 'benfica' });
    const nv = ev({ id: 'nv', start: '2026-12-13T10:00:00Z', locationPrecision: 'unknown' });
    const [sat, sun] = buildPlan([tv, b, a, nv], ['2026-12-12', '2026-12-13'], LIS, plan(), fixed(30));
    expect(sat.stops.map((s) => [s.ev.id, s.from])).toEqual([
      ['a', 'home'],
      ['b', 'prev'],
    ]);
    expect(sat.stops[1].leave!.toISOString()).toBe('2026-12-12T12:45:00.000Z');
    expect(sat.watch.map((e) => e.id)).toEqual(['tv']);
    expect(sun.stops[0]).toMatchObject({ noVenue: true, leave: null });
  });
});
