// Antevisão do adversário (porta de frontend/src/utils/insights.ts do Matias
// Foot): posição, forma nos últimos 5 e confronto anterior na prova. Tudo é
// derivado do calendário completo + classificação que a API do Matias Foot já
// expõe — sem scraping nem endpoint novo.
//
// Nomes de equipa: igualdade exacta depois de normalizar, nunca substring
// ("Arronches e Benfica" não é o Benfica).

export interface MfStandingsRow {
  position: number;
  name: string;
  pts: number;
  played: number;
  goalDiff: string;
  isHighlighted?: boolean;
}

export interface MfCalendarGame {
  date: string;
  homeTeam: string;
  awayTeam: string;
  score?: string | null;
  phase?: string;
}

export type Letter = 'V' | 'E' | 'D';

export interface OpponentInfo {
  name: string;
  position: number;
  total: number;
  pts: number;
  played: number;
  goalDiff: string;
  /** Últimos 5 jogos do adversário, do mais recente para o mais antigo. */
  form: Letter[];
  /** Jogo anterior entre os dois nesta prova, do ponto de vista da NOSSA equipa. */
  firstLeg: { mine: number; other: number; result: Letter; home: boolean; phase?: string } | null;
}

const norm = (s: string) =>
  (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const same = (a: string, b: string) => norm(a) === norm(b);
const letter = (mine: number, other: number): Letter => (mine > other ? 'V' : mine < other ? 'D' : 'E');

function parseScore(score?: string | null): [number, number] | null {
  const m = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(score || '');
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/**
 * @param next jogo a antever (nomes tal como no calendário do Matias Foot)
 * @param games calendário completo da prova
 * @param standings classificação da prova (vazia em provas a eliminar → null)
 * @param myTeam nome da nossa equipa no calendário
 * @param before só conta jogos anteriores a esta data (AAAA-MM-DD), para não
 *   "ver o futuro" ao abrir um jogo já disputado
 */
export function opponentPreview(
  next: { homeTeam: string; awayTeam: string },
  games: MfCalendarGame[],
  standings: MfStandingsRow[],
  myTeam: string,
  before?: string
): OpponentInfo | null {
  const homeIsMine = same(next.homeTeam, myTeam);
  if (!homeIsMine && !same(next.awayTeam, myTeam)) return null;
  const opp = homeIsMine ? next.awayTeam : next.homeTeam;
  const row = standings.find((r) => same(r.name, opp));
  if (!row) return null;

  const played = games
    .filter((g) => parseScore(g.score) && g.date && (!before || g.date < before))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const form = played
    .filter((g) => same(g.homeTeam, opp) || same(g.awayTeam, opp))
    .slice(0, 5)
    .map((g) => {
      const [h, a] = parseScore(g.score)!;
      return same(g.homeTeam, opp) ? letter(h, a) : letter(a, h);
    });

  const meeting = played.find(
    (g) => (same(g.homeTeam, myTeam) && same(g.awayTeam, opp)) || (same(g.homeTeam, opp) && same(g.awayTeam, myTeam))
  );
  let firstLeg: OpponentInfo['firstLeg'] = null;
  if (meeting) {
    const [h, a] = parseScore(meeting.score)!;
    const home = same(meeting.homeTeam, myTeam);
    const mine = home ? h : a;
    const other = home ? a : h;
    firstLeg = { mine, other, result: letter(mine, other), home, phase: meeting.phase };
  }

  return {
    name: row.name,
    position: row.position,
    total: standings.length,
    pts: row.pts,
    played: row.played,
    goalDiff: row.goalDiff,
    form,
    firstLeg,
  };
}
