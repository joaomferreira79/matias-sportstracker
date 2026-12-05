import { describe, expect, it } from 'vitest';
import { opponentPreview } from '../src/utils/insights';

const standings = [
  { position: 1, name: 'Farense', pts: 30, played: 12, goalDiff: '+20' },
  { position: 2, name: 'Benfica', pts: 28, played: 12, goalDiff: '+18' },
  { position: 3, name: 'Arronches e Benfica', pts: 10, played: 12, goalDiff: '-3' },
];
const games = [
  { date: '2026-10-01', homeTeam: 'Benfica', awayTeam: 'Farense', score: '2-1', phase: 'J3' },
  { date: '2026-11-01', homeTeam: 'Farense', awayTeam: 'Arronches e Benfica', score: '0-0', phase: 'J7' },
  { date: '2026-11-20', homeTeam: 'Olhanense', awayTeam: 'Farense', score: '1-3', phase: 'J9' },
  { date: '2026-12-20', homeTeam: 'Farense', awayTeam: 'Olhanense', score: '5-0', phase: 'J12' },
  { date: '2026-12-27', homeTeam: 'Farense', awayTeam: 'Louletano', score: null, phase: 'J13' },
];

describe('opponentPreview', () => {
  it('devolve posição, forma (antes do jogo) e confronto anterior', () => {
    const info = opponentPreview({ homeTeam: 'Farense', awayTeam: 'Benfica' }, games, standings, 'Benfica', '2026-12-05');
    expect(info).toMatchObject({ name: 'Farense', position: 1, total: 3, pts: 30 });
    expect(info!.form).toEqual(['V', 'E', 'D']);
    expect(info!.firstLeg).toMatchObject({ mine: 2, other: 1, result: 'V', home: true, phase: 'J3' });
  });

  it('compara nomes por igualdade normalizada, nunca por substring', () => {
    expect(opponentPreview({ homeTeam: 'Farense', awayTeam: 'Benfica B' }, games, standings, 'Benfica')).toBeNull();
    expect(opponentPreview({ homeTeam: 'Benfica', awayTeam: 'Desconhecido' }, games, standings, 'Benfica')).toBeNull();
  });

  it('sem classificação (prova a eliminar) devolve null', () => {
    expect(opponentPreview({ homeTeam: 'Farense', awayTeam: 'Benfica' }, games, [], 'Benfica')).toBeNull();
  });
});

import { regionOf } from '../src/utils/region';

describe('regionOf', () => {
  it('Madeira e Açores são Portugal; Abu Dhabi e Madrid não', () => {
    expect(regionOf(38.75269, -9.18469)).toBe('continente');
    expect(regionOf(32.67062, -16.88356)).toBe('madeira');
    expect(regionOf(37.74, -25.67)).toBe('acores');
    expect(regionOf(24.4672, 54.6031)).toBe('fora');
    expect(regionOf(40.45, -3.69)).toBe('fora');
  });
});
