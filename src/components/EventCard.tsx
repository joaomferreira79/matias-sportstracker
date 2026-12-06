import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SportEvent } from '../model/types';
import { CATEGORIES, F1_SESSIONS, STATUS_LABEL } from '../model/categories';
import { eventTime, venueLocalTime } from '../utils/events';
import { formatDayRelative } from '../utils/time';
import type { DayGroup, ListItem } from '../utils/select';
import { ACCENT, ALERT, CARD_SHADOW, HAIRLINE, INK, LABEL, LABEL_TEXT, MUTED, RADIUS, SPACE, SURFACE, TEXT, tint } from '../theme';
import { Icon } from './Icon';
import { Pill } from './ui';
import { Avatar } from './Brand';

// Cartões de evento compactos, usados na Home, no calendário e no mapa.
// Regra: categoria = cor + etiqueta curta; CASA preenchida, FORA contornada;
// estado só aparece quando não é o normal (provisório, adiado, …).

export function StatusPill({ ev, small }: { ev: SportEvent; small?: boolean }) {
  if (ev.status === 'scheduled') return null;
  if (ev.status === 'finished') {
    return ev.result ? <Pill label={ev.result} color={INK} small={small} /> : <Pill label="Terminado" small={small} />;
  }
  const color = ev.status === 'provisional' ? 'var(--ms-warn-ink)' : 'var(--ms-loss)';
  const label = ev.status === 'provisional' && ev.timeTbc ? 'Hora a definir' : STATUS_LABEL[ev.status];
  return <Pill label={label} color={color} small={small} />;
}

export function HomeAwayPill({ ev, small }: { ev: SportEvent; small?: boolean }) {
  if (!ev.homeAway || ev.homeAway === 'neutral') return null;
  const c = CATEGORIES[ev.category].color;
  return <Pill label={ev.homeAway === 'home' ? 'Casa' : 'Fora'} color={c} filled={ev.homeAway === 'home'} small={small} />;
}

function matchTitle(ev: SportEvent): string {
  if (ev.kind === 'match' && ev.opponent && ev.homeAway && ev.homeAway !== 'neutral') {
    return ev.homeAway === 'home' ? `${ev.team ?? ''} vs ${ev.opponent}`.trim() : `${ev.opponent} vs ${ev.team ?? ''}`.trim();
  }
  return ev.title;
}

export function eventHeadline(ev: SportEvent): string {
  if (ev.kind === 'session' && ev.sessionType) return F1_SESSIONS[ev.sessionType].label;
  return matchTitle(ev);
}

/** [casa, fora] de um jogo com equipa e adversário conhecidos. */
export function matchSides(ev: SportEvent): [string, string] | null {
  if (ev.kind !== 'match' || !ev.team || !ev.opponent || !ev.homeAway || ev.homeAway === 'neutral') return null;
  return ev.homeAway === 'home' ? [ev.team, ev.opponent] : [ev.opponent, ev.team];
}

/** Nome do Grande Prémio a partir do título da sessão ("Qualificação · GP de Abu Dhabi"). */
export function gpNameOf(ev: SportEvent): string | null {
  return ev.kind === 'session' ? ev.title.split(' · ').slice(1).join(' · ') || null : null;
}

function locationLine(ev: SportEvent): string {
  if (!ev.venue && !ev.city) return 'Local desconhecido';
  const base = ev.venue ?? ev.city ?? '';
  return ev.locationPrecision === 'club' ? `${base} (aprox.)` : base;
}

export function EventCard({
  ev,
  tz,
  onPress,
  conflict,
  selected,
  showDay,
  today,
}: {
  ev: SportEvent;
  tz: string;
  onPress: () => void;
  conflict?: boolean;
  selected?: boolean;
  showDay?: string;
  today?: string;
}) {
  const cat = CATEGORIES[ev.category];
  const time = eventTime(ev, tz);
  const local = venueLocalTime(ev, tz);
  const dimmed = ev.status === 'cancelled' || ev.status === 'postponed';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${cat.label}: ${eventHeadline(ev)}`}
      style={({ pressed }) => [st.card, selected && { borderColor: ACCENT, borderWidth: 2 }, pressed && { opacity: 0.75 }]}
    >
      <View style={[st.bar, { backgroundColor: cat.hex }]} />
      <View style={st.timeCol}>
        {showDay && today ? <Text style={st.dayLabel}>{formatDayRelative(showDay, today).toUpperCase()}</Text> : null}
        <Text style={[st.time, !time && st.timeTbc, dimmed && st.strike]}>{time ?? 'A DEF.'}</Text>
        {local ? <Text style={st.localTime}>{local} local</Text> : null}
      </View>
      <View style={st.body}>
        <View style={st.topRow}>
          <Avatar category={ev.category} size={20} />
          <Text style={[LABEL_TEXT, { color: cat.color }]}>{cat.label.toUpperCase()}</Text>
          {ev.competitionCode || ev.competition ? (
            <Text style={st.comp} numberOfLines={1}>
              {ev.kind === 'session' ? ev.title.split(' · ').slice(1).join(' · ') : (ev.competition ?? ev.competitionCode)}
            </Text>
          ) : null}
          {ev.category === 'f1' ? <Pill label="TV" color={MUTED} small /> : null}
        </View>
        <Text style={[st.title, dimmed && st.strike]} numberOfLines={2}>
          {eventHeadline(ev)}
        </Text>
        <View style={st.metaRow}>
          <Icon name="pin" size={13} color={ev.locationPrecision === 'unknown' ? LABEL : MUTED} />
          <Text style={[st.meta, ev.locationPrecision === 'unknown' && { color: LABEL }]} numberOfLines={1}>
            {locationLine(ev)}
          </Text>
        </View>
        <View style={st.pills}>
          <HomeAwayPill ev={ev} small />
          <StatusPill ev={ev} small />
          {ev.changed ? <Pill label="Alterado" color={ACCENT} small /> : null}
          {ev.source === 'manual' ? <Pill label="Manual" small /> : null}
        </View>
      </View>
      {conflict ? (
        <View style={st.conflict} accessibilityLabel="Conflito de horário">
          <View style={st.conflictDot} />
        </View>
      ) : null}
    </Pressable>
  );
}

export function GpCard({
  title,
  sessions,
  tz,
  onOpenSession,
  onOpenGp,
  conflictIds,
  selectedId,
}: {
  title: string;
  sessions: SportEvent[];
  tz: string;
  onOpenSession: (id: string) => void;
  onOpenGp: () => void;
  conflictIds?: Set<string>;
  selectedId?: string | null;
}) {
  const [open, setOpen] = useState(true);
  const cat = CATEGORIES.f1;
  const sprint = sessions[0]?.sprintWeekend;
  return (
    <View style={[st.card, { flexDirection: 'column' }]}>
      <Pressable onPress={onOpenGp} style={({ pressed }) => [st.gpHead, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <Avatar category="f1" size={34} ring={cat.hex} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={st.topRow}>
            <Text style={[LABEL_TEXT, { color: cat.hex }]}>FÓRMULA 1</Text>
            {sessions[0]?.round ? <Text style={st.gpRound}>Ronda {sessions[0].round}</Text> : null}
            {sprint ? <Pill label="Sprint" color={cat.hex} small /> : null}
          </View>
          <Text style={st.gpTitle} numberOfLines={1}>
            {title}
          </Text>
        </View>
        <Pressable onPress={() => setOpen((o) => !o)} hitSlop={10} style={st.expand} accessibilityRole="button" accessibilityLabel={open ? 'Recolher sessões' : 'Expandir sessões'}>
          <Text style={[st.expandText, { color: '#C9CBD3' }]}>{sessions.length}</Text>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color="#C9CBD3" />
        </Pressable>
      </Pressable>
      <View>
        {open
          ? sessions.map((s) => {
              const t = eventTime(s, tz);
              const sel = selectedId === s.id;
              return (
                <Pressable
                  key={s.id}
                  onPress={() => onOpenSession(s.id)}
                  style={({ pressed }) => [st.session, sel && { backgroundColor: tint(ACCENT, 10) }, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                >
                  <Text style={[st.sessionTime, !t && st.timeTbc]}>{t ?? 'A DEF.'}</Text>
                  <Text style={[st.sessionLabel, s.sessionType === 'RACE' && { fontWeight: '800' }]} numberOfLines={1}>
                    {s.sessionType ? F1_SESSIONS[s.sessionType].label : s.title}
                  </Text>
                  {s.status !== 'scheduled' ? <StatusPill ev={s} small /> : null}
                  {conflictIds?.has(s.id) ? <View style={st.conflictDot} /> : null}
                </Pressable>
              );
            })
          : null}
      </View>
    </View>
  );
}

export function ListItemView({
  item,
  tz,
  onOpen,
  conflictIds,
  selectedId,
}: {
  item: ListItem;
  tz: string;
  onOpen: (id: string) => void;
  conflictIds?: Set<string>;
  selectedId?: string | null;
}) {
  if (item.type === 'gp') {
    return (
      <GpCard
        title={item.title}
        sessions={item.sessions}
        tz={tz}
        onOpenSession={onOpen}
        onOpenGp={() => onOpen(item.parentId)}
        conflictIds={conflictIds}
        selectedId={selectedId}
      />
    );
  }
  return <EventCard ev={item.event} tz={tz} onPress={() => onOpen(item.event.id)} conflict={conflictIds?.has(item.event.id)} selected={selectedId === item.event.id} />;
}

export function DayList({
  groups,
  tz,
  today,
  onOpen,
  conflictIds,
  selectedId,
}: {
  groups: DayGroup[];
  tz: string;
  today: string;
  onOpen: (id: string) => void;
  conflictIds?: Set<string>;
  selectedId?: string | null;
}) {
  return (
    <View style={{ gap: SPACE.lg }}>
      {groups.map((g) => (
        <View key={g.day} style={{ gap: SPACE.sm }}>
          <View style={st.dayHead}>
            <Text style={[st.dayHeadText, g.day === today && { color: ACCENT }]}>{formatDayRelative(g.day, today)}</Text>
            <View style={st.dayRule} />
          </View>
          {g.items.map((it) => (
            <ListItemView key={it.type === 'gp' ? `${it.parentId}@${g.day}` : it.event.id} item={it} tz={tz} onOpen={onOpen} conflictIds={conflictIds} selectedId={selectedId} />
          ))}
        </View>
      ))}
    </View>
  );
}

export const st = StyleSheet.create({
  card: { flexDirection: 'row', backgroundColor: SURFACE, borderRadius: RADIUS.md, overflow: 'hidden', borderWidth: 1, borderColor: 'transparent', ...CARD_SHADOW },
  bar: { width: 6 },
  timeCol: { width: 70, paddingVertical: SPACE.md, paddingLeft: SPACE.md, paddingRight: SPACE.md, gap: 2 },
  dayLabel: { ...LABEL_TEXT, fontSize: 9, color: LABEL },
  time: { fontSize: 14, fontWeight: '700', color: INK, fontVariant: ['tabular-nums'], lineHeight: 20 },
  timeTbc: { fontSize: 12, color: 'var(--ms-warn-ink)', fontWeight: '800', letterSpacing: 0.4 },
  localTime: { fontSize: 10, color: LABEL, fontWeight: '600' },
  strike: { textDecorationLine: 'line-through', color: MUTED },
  body: { flex: 1, minWidth: 0, paddingVertical: SPACE.md, paddingRight: SPACE.md, gap: 3 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  comp: { fontSize: 12, color: MUTED, flexShrink: 1 },
  title: { fontSize: 15, fontWeight: '700', color: INK, lineHeight: 20 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta: { fontSize: 12.5, color: MUTED, flexShrink: 1 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  conflict: { paddingTop: SPACE.md, paddingRight: SPACE.md },
  conflictDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ALERT },
  gpHead: { flexDirection: 'row', alignItems: 'center', padding: SPACE.md, gap: SPACE.md, backgroundColor: '#17171F' },
  gpRound: { fontSize: 12, color: '#A9ABB5' },
  gpTitle: { fontSize: 16, fontWeight: '800', color: '#FFFFFF', lineHeight: 21 },
  expand: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32, paddingHorizontal: 6 },
  expandText: { fontSize: 12, fontWeight: '700', color: MUTED },
  session: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 40, paddingHorizontal: SPACE.md, borderTopWidth: 1, borderTopColor: HAIRLINE },
  sessionTime: { width: 48, fontSize: 14, fontWeight: '800', color: INK, fontVariant: ['tabular-nums'] },
  sessionLabel: { flex: 1, fontSize: 14, color: TEXT },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingHorizontal: 2 },
  dayHeadText: { ...LABEL_TEXT, color: MUTED },
  dayRule: { flex: 1, height: 1, backgroundColor: HAIRLINE },
});
