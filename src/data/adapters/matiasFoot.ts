import type { SportEvent } from '../../model/types';
import { zonedToUtc } from '../../utils/time';
import { normName, resolveLocation } from '../venues';

// Jogos do Tomás e do Vasco: reutiliza a API estática do Matias Foot (que já
// sincroniza o zerozero.pt localmente). Não há aqui um segundo scraper — só
// leitura dos JSON públicos, que têm CORS `*`.

export const MF_BASE = 'https://matiasbrotherfoot.vercel.app';
const MF_TZ = 'Europe/Lisbon';
// Formação: 2×40 ou 2×45 + intervalo. Usado só para conflitos/calendário.
const MATCH_MINUTES = 105;

export interface MfCompetition {
  id: string;
  name: string;
  shortName: string;
}
export interface MfPlayer {
  id: 'tomas' | 'vasco';
  name: string;
  team: string;
  competitions: MfCompetition[];
}

export interface MfGame {
  /** Id do jogo no zerozero; a MF devolve `null` nos jogos futuros. */
  id: string | null;
  date: string;
  time?: string | null;
  homeTeam: string;
  awayTeam: string;
  score?: string | null;
  gameUrl?: string;
  phase?: string;
  isTeamGame?: boolean;
  isPlayed?: boolean;
  isFuture?: boolean;
  venue?: string | null;
  postponed?: boolean;
}

// Configuração verificada em /api/players (usada se esse endpoint falhar).
export const MF_FALLBACK_PLAYERS: MfPlayer[] = [
  {
    id: 'tomas',
    name: 'Tomás',
    team: 'Benfica',
    competitions: [
      { id: '220688', name: 'I Div. Sub19 - I Fase Série 2', shortName: 'I Div. Sub19' },
      { id: '224154', name: 'UEFA Youth League', shortName: 'Youth League' },
    ],
  },
  {
    id: 'vasco',
    name: 'Vasco',
    team: 'Sporting',
    competitions: [
      { id: '222599', name: 'II Div. Sub17 - I Fase Série C', shortName: 'II Div. Sub17' },
      { id: '220208', name: 'I Div. Sub17 - Série 2', shortName: 'I Div. Sub17' },
    ],
  },
];

function isTeam(name: string, team: string): boolean {
  const n = normName(name);
  const t = normName(team);
  return n === t || n.startsWith(t + ' ');
}

// ── Competições excluídas por jogador ───────────────────────────────────────
// Configuração no código: os jogos destas competições não entram na app
// (Início, calendário, mapa, conflitos). Compara pelo id da edição no
// zerozero ou pelo nome normalizado (nome oficial e o que a MF usa).
export interface ExcludedCompetition {
  id?: string;
  names: string[];
}

export const EXCLUDED_COMPETITIONS: Record<'tomas' | 'vasco', ExcludedCompetition[]> = {
  tomas: [],
  vasco: [
    {
      // zerozero edição 220208, "I Divisão Sub-17 Série 2"; na MF "I Div. Sub17 - Série 2".
      id: '220208',
      names: ['Campeonato Nacional Sub17 - I Divisão', 'I Div. Sub17 - Série 2', 'I Divisão Sub-17 Série 2'],
    },
  ],
};

export function isExcludedCompetition(
  player: string,
  comp: { id?: string; name?: string },
  config: Record<string, ExcludedCompetition[]> = EXCLUDED_COMPETITIONS
): boolean {
  const rules = config[player];
  if (!rules?.length) return false;
  const name = comp.name ? normName(comp.name) : '';
  return rules.some((r) => (!!r.id && r.id === comp.id) || (!!name && r.names.some((n) => normName(n) === name)));
}

/** Remove os eventos de competições excluídas (também limpa caches antigas). */
export function dropExcludedCompetitions(events: SportEvent[]): SportEvent[] {
  return events.filter((e) => !isExcludedCompetition(e.source, { id: e.competitionId, name: e.competition }));
}

/**
 * Chave estável para jogos sem id na MF (jogos futuros): data + equipas.
 * Uma equipa não joga duas vezes no mesmo dia contra o mesmo adversário, por
 * isso a competição não é precisa — e não a incluir permite que o mesmo jogo
 * listado em duas competições continue a ser deduplicado.
 */
export function mfFallbackKey(g: Pick<MfGame, 'date' | 'homeTeam' | 'awayTeam'>, player: Pick<MfPlayer, 'id'>): string {
  const slug = (s: string) => normName(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';
  return `mf:${player.id}:${g.date}:${slug(g.homeTeam)}-v-${slug(g.awayTeam)}`;
}

function hasRealId(id: unknown): id is string | number {
  return (typeof id === 'string' && id.trim() !== '' && id !== 'null' && id !== 'undefined') || typeof id === 'number';
}

export function mfGameToEvent(
  g: MfGame,
  player: MfPlayer,
  comp: MfCompetition,
  syncedAt: string
): SportEvent {
  const timed = !!g.time && /^\d{1,2}:\d{2}$/.test(g.time);
  const start = zonedToUtc(g.date, timed ? g.time! : '00:00', MF_TZ);
  const end = timed ? new Date(start.getTime() + MATCH_MINUTES * 60000) : undefined;
  const home = isTeam(g.homeTeam, player.team);
  const away = isTeam(g.awayTeam, player.team);
  const homeAway = home ? 'home' : away ? 'away' : 'neutral';
  const ourTeam = home ? g.homeTeam : away ? g.awayTeam : player.team;
  const opponent = home ? g.awayTeam : g.homeTeam;
  const played = !!g.isPlayed || !!(g.score && /\d/.test(g.score));
  const status = g.postponed ? 'postponed' : played ? 'finished' : timed ? 'scheduled' : 'provisional';
  const loc = resolveLocation({ venueName: g.venue, homeTeam: g.homeTeam, level: 'youth' });
  // Id real do zerozero quando existe; senão a chave sintética. Quando o id
  // real chega, a chave sintética fica como alias (o evento continua escondido).
  const fallback = mfFallbackKey(g, player);
  const real = hasRealId(g.id);

  return {
    id: real ? `mf:${player.id}:${g.id}` : fallback,
    aliasIds: real ? [fallback] : undefined,
    source: player.id,
    externalId: real ? String(g.id) : undefined,
    sport: 'football',
    category: player.id,
    kind: 'match',
    competition: comp.name,
    competitionCode: comp.shortName,
    competitionId: comp.id,
    title: `${g.homeTeam} – ${g.awayTeam}`,
    start: start.toISOString(),
    end: end?.toISOString(),
    timezone: MF_TZ,
    timeTbc: !timed || undefined,
    localDate: g.date,
    ...loc,
    participants: [
      { name: g.homeTeam, role: 'home' },
      { name: g.awayTeam, role: 'away' },
      { name: player.name, role: 'player' },
    ],
    homeAway,
    team: ourTeam,
    opponent,
    player: player.id,
    status,
    result: played && g.score ? g.score : undefined,
    sourceName: 'zerozero.pt via Matias Foot',
    sourceUrl: g.gameUrl,
    lastSync: syncedAt,
    notes: g.phase ? `Jornada/fase: ${g.phase}` : undefined,
  };
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal, cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url.replace(MF_BASE, '')}`);
  return res.json() as Promise<T>;
}

export async function fetchMatiasFoot(
  playerId: 'tomas' | 'vasco',
  signal?: AbortSignal
): Promise<{ events: SportEvent[]; upstreamUpdatedAt: string | null }> {
  let players = MF_FALLBACK_PLAYERS;
  try {
    players = await getJson<MfPlayer[]>(`${MF_BASE}/api/players`, signal);
  } catch {
    // Configuração local verificada chega para continuar.
  }
  const player = players.find((p) => p.id === playerId) ?? MF_FALLBACK_PLAYERS.find((p) => p.id === playerId)!;
  const syncedAt = new Date().toISOString();
  const byId = new Map<string, SportEvent>();
  let upstream = 0;
  const comps = player.competitions.filter((c) => /^\d+$/.test(c.id) && !isExcludedCompetition(player.id, c));
  const results = await Promise.all(
    comps.map((c) =>
      getJson<{ data: MfGame[]; updatedAt?: number }>(`${MF_BASE}/api/calendar/${player.id}/${c.id}`, signal).then((r) => ({ c, r }))
    )
  );
  for (const { c, r } of results) {
    if (r.updatedAt && r.updatedAt > upstream) upstream = r.updatedAt;
    for (const g of r.data ?? []) {
      if (!g.isTeamGame || !g.date) continue;
      const ev = mfGameToEvent(g, player, c, syncedAt);
      // O mesmo jogo pode aparecer em duas competições: o id é estável.
      if (!byId.has(ev.id)) byId.set(ev.id, ev);
    }
  }
  return { events: [...byId.values()], upstreamUpdatedAt: upstream ? new Date(upstream).toISOString() : null };
}
