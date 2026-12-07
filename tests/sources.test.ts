import { describe, expect, it } from 'vitest';
import type { SportEvent } from '../src/model/types';
import { hasEventThisWeek, heroSlides, resultLetter, resultsOf, shortNext } from '../src/utils/sources';

const LIS = 'Europe/Lisbon';
const NOW = new Date('2026-12-07T10:00:00Z');
const TODAY = '2026-12-07';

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

describe('heroSlides', () => {
  it('dá o próximo de cada fonte, o mais próximo primeiro, sem passados, cancelados nem o pai do GP', () => {
    const events = [
      ev({ id: 'b2', category: 'benfica', source: 'benfica', start: '2026-12-14T20:00:00Z' }),
      ev({ id: 'b1', category: 'benfica', source: 'benfica', start: '2026-12-10T20:00:00Z' }),
      ev({ id: 't0', start: '2026-12-05T15:00:00Z', status: 'finished', result: '0-1' }),
      ev({ id: 'tx', start: '2026-12-08T15:00:00Z', status: 'cancelled' }),
      ev({ id: 't1', start: '2026-12-09T16:00:00Z' }),
      ev({ id: 'gp', category: 'f1', source: 'f1', kind: 'gp', start: '2027-03-05T01:30:00Z' }),
      ev({ id: 'fp1', category: 'f1', source: 'f1', kind: 'session', start: '2027-03-06T01:30:00Z' }),
      ev({ id: 'p1', category: 'selecao', source: 'selecao', start: '2027-03-27T19:45:00Z' }),
    ];
    expect(heroSlides(events, NOW, LIS, TODAY).map((e) => e.id)).toEqual(['t1', 'b1', 'fp1', 'p1']);
  });
});

describe('resultados', () => {
  it('lê V/E/D do ponto de vista da nossa equipa', () => {
    expect(resultLetter(ev({ id: 'a', start: '2026-12-05T15:00:00Z', homeAway: 'away', result: '1-0' }))).toBe('D');
    expect(resultLetter(ev({ id: 'b', start: '2026-11-29T15:00:00Z', homeAway: 'home', result: '3–1' }))).toBe('V');
    expect(resultLetter(ev({ id: 'c', start: '2026-11-22T15:00:00Z', homeAway: 'home', result: '2-2' }))).toBe('E');
    expect(resultLetter(ev({ id: 'd', start: '2026-11-22T15:00:00Z', homeAway: 'neutral', result: '2-0' }))).toBeNull();
  });

  it('ordena do mais recente para o mais antigo', () => {
    const r = resultsOf(
      [
        ev({ id: 'old', start: '2026-11-29T15:00:00Z', status: 'finished', result: '3-1' }),
        ev({ id: 'new', start: '2026-12-05T15:00:00Z', status: 'finished', result: '1-0' }),
        ev({ id: 'noscore', start: '2026-12-06T15:00:00Z', status: 'finished' }),
      ],
      'tomas'
    );
    expect(r.map((e) => e.id)).toEqual(['new', 'old']);
  });
});

describe('shortNext', () => {
  it('dia da semana e hora nos próximos 7 dias; data curta depois', () => {
    const wed = ev({ id: 'w', start: '2026-12-09T16:00:00Z' });
    expect(shortNext(wed, LIS, TODAY)).toBe('Qua 16:00');
    expect(hasEventThisWeek(wed, LIS, TODAY)).toBe(true);
    const mar = ev({ id: 'm', start: '2027-03-27T19:45:00Z' });
    expect(shortNext(mar, LIS, TODAY)).toBe('27 mar');
    expect(hasEventThisWeek(mar, LIS, TODAY)).toBe(false);
  });
});
