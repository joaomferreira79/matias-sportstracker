import { describe, expect, it } from 'vitest';
import type { SportEvent } from '../src/model/types';
import { f1CityPt, gpNamePt, groupTv } from '../src/utils/f1';

function ev(p: Partial<SportEvent> & { id: string; start: string }): SportEvent {
  return {
    source: 'f1',
    sport: 'motorsport',
    category: 'f1',
    kind: 'session',
    title: p.id,
    timezone: 'Australia/Melbourne',
    locationPrecision: 'venue',
    participants: [],
    status: 'scheduled',
    sourceName: 'teste',
    lastSync: '2027-03-01T00:00:00Z',
    ...p,
  } as SportEvent;
}

const AUS = { parentId: 'f1:2027-1', city: 'Melbourne, Australia' };
const s = (type: string, start: string) => ev({ ...AUS, id: `f1:2027-1:${type}`, start, title: `${type} · Australian GP` });

describe('groupTv', () => {
  it('junta as sessões do mesmo GP numa linha, na posição da próxima, com o nome em português', () => {
    const benfica = ev({ id: 'b', category: 'benfica', source: 'benfica', sport: 'football', kind: 'match', start: '2027-03-05T03:00:00Z' });
    const items = groupTv([
      s('FP1', '2027-03-05T01:30:00Z'),
      benfica,
      s('FP2', '2027-03-05T05:00:00Z'),
      s('QUALI', '2027-03-06T05:00:00Z'),
      s('RACE', '2027-03-07T04:00:00Z'),
    ]);
    expect(items).toHaveLength(2);
    const gp = items[0];
    expect(gp.type).toBe('gp');
    if (gp.type !== 'gp') return;
    expect(gp.parentId).toBe('f1:2027-1');
    expect(gp.title).toBe('GP da Austrália');
    expect(gp.sessions.map((x) => x.id)).toEqual(['f1:2027-1:FP1', 'f1:2027-1:FP2', 'f1:2027-1:QUALI', 'f1:2027-1:RACE']);
    expect(items[1]).toEqual({ type: 'event', event: benfica });
  });

  it('separa GP diferentes e deixa como linha normal um GP com uma só sessão', () => {
    const other = ev({ parentId: 'f1:2027-2', city: 'Shanghai, China', id: 'f1:2027-2:FP1', start: '2027-03-12T03:30:00Z', title: 'FP1 · Chinese GP' });
    const items = groupTv([s('RACE', '2027-03-07T04:00:00Z'), other]);
    expect(items.map((i) => i.type)).toEqual(['event', 'event']);
  });
});

describe('gpNamePt', () => {
  it('traduz o GP-pai e a sessão', () => {
    expect(gpNamePt(ev({ ...AUS, id: 'f1:2027-1', kind: 'gp', parentId: undefined, title: 'Australian GP', start: '2027-03-05T00:00:00Z' }))).toBe('GP da Austrália');
    expect(gpNamePt(s('QUALI', '2027-03-06T05:00:00Z'))).toBe('GP da Austrália');
  });
});

describe('f1CityPt', () => {
  it('traduz o país e mantém a cidade; país desconhecido fica como está', () => {
    expect(f1CityPt(ev({ id: 'a', start: '2027-03-05T01:30:00Z', city: 'Melbourne, Australia' }))).toBe('Melbourne, Austrália');
    expect(f1CityPt(ev({ id: 'b', start: '2027-03-05T01:30:00Z', city: 'Spielberg, Austria' }))).toBe('Spielberg, Áustria');
    expect(f1CityPt(ev({ id: 'c', start: '2027-03-05T01:30:00Z', city: 'Lusail, Atlantis' }))).toBe('Lusail, Atlantis');
  });
});
