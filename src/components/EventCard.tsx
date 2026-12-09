import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SportEvent } from '../model/types';
import { CATEGORIES, F1_SESSIONS, STATUS_LABEL, categoryStripe } from '../model/categories';
import { competitionShort, eventTime } from '../utils/events';
import { gpNamePt } from '../utils/f1';
import type { Leg } from '../utils/plan';
import { ALERT, CARD_SHADOW, INK, MUTED, RADIUS, SPACE, SURFACE } from '../theme';
import { Pill } from './ui';
import { Avatar, OpponentBadge, TeamCrest } from './Brand';

// Dois formatos de evento, e só dois:
// - "Vou": cartão de 2 linhas com a foto/emblema e a faixa de cor da pessoa;
// - "Vejo": linha compacta, toda a cinzento, com "TV".
// O formato já diz se é Vou ou Vejo; a cor fica para a pessoa e os alertas.

export function StatusPill({ ev, small }: { ev: SportEvent; small?: boolean }) {
  const t = statusText(ev);
  if (!t) return null;
  const alert = ev.status === 'cancelled' || ev.status === 'postponed';
  return <Pill label={t} color={alert ? ALERT : MUTED} small={small} />;
}

/** Estado quando não é o normal: "Adiado", "Hora a definir", resultado, … */
export function statusText(ev: SportEvent): string | null {
  if (ev.status === 'scheduled') return null;
  if (ev.status === 'finished') return ev.result ?? STATUS_LABEL.finished;
  if (ev.status === 'provisional' && ev.timeTbc) return 'Hora a definir';
  return STATUS_LABEL[ev.status];
}

/** "Benfica – CD Mafra" (casa primeiro), sessão de F1 ou o título. */
export function eventHeadline(ev: SportEvent): string {
  if (ev.kind === 'session' && ev.sessionType) return F1_SESSIONS[ev.sessionType].label;
  const sides = matchSides(ev);
  if (sides) return `${sides[0]} – ${sides[1]}`;
  return ev.kind === 'gp' ? gpNamePt(ev) ?? ev.title : ev.title;
}

/** Título para linhas soltas: as sessões de F1 levam o nome do GP. */
export function eventLine(ev: SportEvent): string {
  const gp = gpNameOf(ev);
  return gp ? `${eventHeadline(ev)} · ${gp.replace(/^Grande Prémio d[aoe]s? /i, 'GP ')}` : eventHeadline(ev);
}

/** [casa, fora] de um jogo com equipa e adversário conhecidos. */
export function matchSides(ev: SportEvent): [string, string] | null {
  if (ev.kind !== 'match' || !ev.team || !ev.opponent || !ev.homeAway || ev.homeAway === 'neutral') return null;
  return ev.homeAway === 'home' ? [ev.team, ev.opponent] : [ev.opponent, ev.team];
}

/** Nome do Grande Prémio, em português, a partir do título da sessão ("Qualificação · Australian GP" → "GP da Austrália"). */
export function gpNameOf(ev: SportEvent): string | null {
  return ev.kind === 'session' ? gpNamePt(ev) : null;
}

/** "Campus Seixal", "Estádio da Luz (aprox.)" ou null. */
export function placeLabel(ev: SportEvent): string | null {
  const base = ev.venue ?? ev.city;
  if (!base) return null;
  return ev.locationPrecision === 'club' ? `${base} (aprox.)` : base;
}

/** "25 min", "~25 min" (estimativa) ou "1 h 05". */
export function legText(leg: Pick<Leg, 'min' | 'estimated'>): string {
  const m = leg.min;
  const t = m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
  return `${leg.estimated ? '~' : ''}${t}`;
}

/** Segunda linha do cartão Vou: local · viagem (ou "local por confirmar"); o cartão junta-lhe a competição à frente. */
export function vouSubline(ev: SportEvent, leg: Pick<Leg, 'min' | 'estimated'> | null): string {
  const place = placeLabel(ev);
  const parts = [statusText(ev), place ?? 'Local por confirmar', place && leg && leg.min > 0 ? legText(leg) : null];
  return parts.filter(Boolean).join(' · ');
}

export function Stripe({ ev, width = 5 }: { ev: SportEvent; width?: number }) {
  const cat = CATEGORIES[ev.category];
  const special = categoryStripe(ev.category, true);
  return <View style={[{ width, alignSelf: 'stretch', backgroundColor: cat.color }, special ? ({ background: special } as any) : null]} />;
}

export function VouCard({
  ev,
  tz,
  line1,
  line2,
  onPress,
  alert,
  showTime = true,
  avatar = 38,
}: {
  ev: SportEvent;
  tz: string;
  line1?: string;
  line2: string;
  onPress: () => void;
  alert?: boolean;
  showTime?: boolean;
  avatar?: number;
}) {
  const cat = CATEGORIES[ev.category];
  const time = eventTime(ev, tz);
  const dimmed = ev.status === 'cancelled' || ev.status === 'postponed';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${cat.label}: ${eventLine(ev)}`}
      style={({ pressed }) => [st.vou, alert && st.vouAlert, pressed && { opacity: 0.75 }]}
    >
      <Stripe ev={ev} />
      <View style={st.vouBody}>
        <View>
          <Avatar category={ev.category} sport={ev.sport} size={avatar} ring={cat.color} />
          <OpponentBadge ev={ev} size={Math.round(avatar * 0.55)} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.l1, dimmed && st.strike]} numberOfLines={1}>
            {showTime ? <Text style={st.time}>{time ?? 'A definir'}</Text> : null}
            {showTime ? '  ' : ''}
            {line1 ?? eventLine(ev)}
          </Text>
          <Text style={st.l2} numberOfLines={1}>
            {[competitionShort(ev), line2].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

export function VejoRow({ ev, tz, onPress, title }: { ev: SportEvent; tz: string; onPress: () => void; title?: string }) {
  const time = eventTime(ev, tz);
  const status = statusText(ev);
  const dimmed = ev.status === 'cancelled' || ev.status === 'postponed';
  const line = title ?? eventLine(ev);
  const comp = competitionShort(ev);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${CATEGORIES[ev.category].label}: ${line}, na TV`} style={({ pressed }) => [st.vejo, pressed && { opacity: 0.6 }]}>
      <Text style={st.vejoTime}>{time ?? '—'}</Text>
      <View style={st.vejoMarks}>
        <Avatar category={ev.category} sport={ev.sport} size={20} />
        {ev.kind === 'match' && ev.opponent && ev.category !== 'other' ? (
          <View style={{ marginLeft: -5 }}>
            <TeamCrest name={ev.opponent} size={20} outline />
          </View>
        ) : null}
      </View>
      {/* Até 2 linhas, para a competição nunca ficar cortada nos títulos longos. */}
      <Text style={[st.vejoTitle, dimmed && st.strike]} numberOfLines={comp ? 2 : 1}>
        {line}
        {comp ? <Text style={{ color: MUTED }}>{` · ${comp}`}</Text> : null}
        {status ? <Text style={{ color: dimmed ? ALERT : MUTED }}>{`  ${status}`}</Text> : null}
      </Text>
      <Text style={st.tv}>TV</Text>
    </Pressable>
  );
}

/** Alerta numa linha só (conflitos). */
export function AlertLine({ text, onPress }: { text: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={st.alert} accessibilityRole={onPress ? 'button' : undefined}>
      <View style={st.alertDot} />
      <Text style={st.alertText} numberOfLines={2}>
        {text}
      </Text>
    </Pressable>
  );
}

export const st = StyleSheet.create({
  vou: { flexDirection: 'row', backgroundColor: SURFACE, borderRadius: RADIUS.md, overflow: 'hidden', borderWidth: 1, borderColor: 'transparent', ...CARD_SHADOW },
  vouAlert: { borderColor: ALERT },
  vouBody: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: 11, paddingHorizontal: 14 },
  l1: { fontSize: 17, fontWeight: '600', color: INK },
  time: { fontVariant: ['tabular-nums'] },
  l2: { fontSize: 13, color: MUTED, marginTop: 2 },
  strike: { textDecorationLine: 'line-through', color: MUTED },
  vejo: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36, paddingHorizontal: 4 },
  vejoTime: { width: 44, fontSize: 15, color: MUTED, fontVariant: ['tabular-nums'] },
  vejoMarks: { flexDirection: 'row', alignItems: 'center', width: 35 },
  vejoTitle: { flex: 1, fontSize: 15, color: INK },
  tv: { fontSize: 13, color: MUTED },
  alert: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingVertical: 4 },
  alertDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ALERT },
  alertText: { flex: 1, fontSize: 15, fontWeight: '600', color: ALERT },
});
