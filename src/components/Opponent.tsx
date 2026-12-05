import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SportEvent } from '../model/types';
import { MF_BASE, MF_FALLBACK_PLAYERS } from '../data/adapters/matiasFoot';
import { opponentPreview, type Letter, type MfCalendarGame, type MfStandingsRow, type OpponentInfo } from '../utils/insights';
import { HAIRLINE, INK, LABEL, LABEL_TEXT, MUTED, RADIUS, SPACE, SURFACE, CARD_SHADOW } from '../theme';
import { TeamCrest } from './Brand';

// Contexto de jogo como no Matias Foot: posição e forma do adversário e o
// confronto anterior, a partir do calendário completo + classificação da prova.

type Loaded = { games: MfCalendarGame[]; standings: MfStandingsRow[] };
const cache = new Map<string, Promise<Loaded>>();

function load(player: string, compId: string): Promise<Loaded> {
  const key = `${player}/${compId}`;
  let p = cache.get(key);
  if (!p) {
    const get = (path: string) => fetch(`${MF_BASE}${path}`).then((r) => (r.ok ? r.json() : { data: [] }));
    p = Promise.all([get(`/api/calendar/${key}`), get(`/api/standings/${key}`)]).then(([c, s]) => ({
      games: Array.isArray(c?.data) ? c.data : [],
      standings: Array.isArray(s?.data) ? s.data : [],
    }));
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

/** Id da prova: do evento ou, em caches antigas, pelo nome na configuração verificada. */
function competitionIdOf(ev: SportEvent): string | undefined {
  if (ev.competitionId) return ev.competitionId;
  const player = MF_FALLBACK_PLAYERS.find((p) => p.id === ev.player);
  return player?.competitions.find((c) => c.name === ev.competition || c.shortName === ev.competitionCode)?.id;
}

export function useOpponent(ev: SportEvent | undefined): OpponentInfo | null {
  const [info, setInfo] = useState<OpponentInfo | null>(null);
  const player = ev?.player;
  const compId = ev ? competitionIdOf(ev) : undefined;
  const home = ev?.participants.find((p) => p.role === 'home')?.name;
  const away = ev?.participants.find((p) => p.role === 'away')?.name;
  const team = ev?.team;
  const day = ev?.localDate;
  useEffect(() => {
    setInfo(null);
    if (!player || !compId || !home || !away || !team) return;
    let alive = true;
    load(player, compId)
      .then(({ games, standings }) => {
        if (alive) setInfo(opponentPreview({ homeTeam: home, awayTeam: away }, games, standings, team, day));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [player, compId, home, away, team, day]);
  return info;
}

const LETTER_COLOR: Record<Letter, string> = { V: 'var(--ms-win)', E: 'var(--ms-draw)', D: 'var(--ms-loss)' };

function Square({ r }: { r: Letter }) {
  return (
    <View style={[ob.sq, { backgroundColor: LETTER_COLOR[r] }]}>
      <Text style={ob.sqText}>{r}</Text>
    </View>
  );
}

export function OpponentBlock({ info }: { info: OpponentInfo }) {
  const gd = Number(info.goalDiff);
  const gdLabel = isNaN(gd) ? info.goalDiff : gd > 0 ? `+${gd}` : String(gd);
  return (
    <View style={ob.card}>
      <View style={ob.top}>
        <TeamCrest name={info.name} size={44} outline />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[LABEL_TEXT, { color: LABEL }]} numberOfLines={1}>
            ADVERSÁRIO
          </Text>
          <Text style={ob.name} numberOfLines={1}>
            {info.name}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={ob.pos}>
            {info.position}.º<Text style={ob.of}> de {info.total}</Text>
          </Text>
          <Text style={ob.meta}>
            {info.pts} pts · {info.played} J · DG {gdLabel}
          </Text>
        </View>
      </View>
      {info.form.length ? (
        <View style={ob.row}>
          <Text style={ob.key}>FORMA · ÚLT. {info.form.length}</Text>
          <View style={ob.squares}>
            {info.form.map((r, i) => (
              <Square key={i} r={r} />
            ))}
          </View>
        </View>
      ) : null}
      <View style={ob.row}>
        <Text style={ob.key}>CONFRONTO ANTERIOR</Text>
        {info.firstLeg ? (
          <View style={ob.squares}>
            <Square r={info.firstLeg.result} />
            <Text style={ob.leg}>
              {info.firstLeg.mine}–{info.firstLeg.other} {info.firstLeg.home ? 'CASA' : 'FORA'}
              {info.firstLeg.phase ? ` · ${info.firstLeg.phase}` : ''}
            </Text>
          </View>
        ) : (
          <Text style={ob.none}>1.º confronto da época</Text>
        )}
      </View>
    </View>
  );
}

const ob = StyleSheet.create({
  card: { backgroundColor: SURFACE, borderRadius: RADIUS.lg, overflow: 'hidden', ...CARD_SHADOW },
  top: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.lg, paddingBottom: SPACE.md },
  name: { fontSize: 17, fontWeight: '800', color: INK, marginTop: 1 },
  pos: { fontSize: 26, fontWeight: '900', color: INK, letterSpacing: -0.5 },
  of: { fontSize: 13, fontWeight: '700', color: MUTED, letterSpacing: 0 },
  meta: { fontSize: 12, color: MUTED, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, borderTopWidth: 1, borderTopColor: HAIRLINE },
  key: { ...LABEL_TEXT, color: LABEL },
  squares: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sq: { width: 24, height: 24, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  sqText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  leg: { fontSize: 13, fontWeight: '700', color: INK, marginLeft: 4 },
  none: { fontSize: 13, color: MUTED },
});
