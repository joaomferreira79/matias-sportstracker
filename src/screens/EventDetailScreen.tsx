import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SportEvent } from '../model/types';
import { CATEGORIES, F1_SESSIONS, SOURCE_LABEL, categoryStripe } from '../model/categories';
import { useEvents } from '../store/EventsContext';
import { usePlanning } from '../store/PlanningContext';
import { useConflicts } from '../store/useSelection';
import { compareEvents, eventDay, eventTime, hasCoords, isHiddenEvent, venueDay, venueLocalTime } from '../utils/events';
import { CONFLICT_LABEL, describeConflict } from '../utils/conflicts';
import { countdown } from '../utils/countdown';
import { formatDayDetail, formatDayLong, formatDayRelative, formatDayShort, timeInTz, tzLabel } from '../utils/time';
import { ACCENT, ALERT, BG, HAIRLINE, INK, LABEL, LABEL_TEXT, MUTED, RADIUS, SPACE, SURFACE_2, TEXT, tint } from '../theme';
import { Button, Card, EmptyState, IconButton, Pill } from '../components/ui';
import { eventHeadline, matchSides, StatusPill } from '../components/EventCard';
import { Avatar, TeamCrest } from '../components/Brand';
import { OpponentBlock, useOpponent } from '../components/Opponent';
import { MapChooser, relativeTime, useNow } from '../components/SyncStatus';
import { Icon, type IconName } from '../components/Icon';
import { useGo, useRootNav, type RootStackParamList } from '../navigation';

export default function EventDetailScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'Event'>>();
  const nav = useRootNav();
  const go = useGo();
  const insets = useSafeAreaInsets();
  const { byId, prefs, events, hideEvent, deleteManual } = useEvents();
  const planning = usePlanning();
  const conflicts = useConflicts();
  const now = useNow();
  const tz = prefs.timezone;
  const ev = byId.get(route.params?.id ?? '');
  const opponent = useOpponent(ev);
  const [mapOpen, setMapOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const close = () => (nav.canGoBack() ? nav.goBack() : nav.navigate('Tabs', { screen: 'Home' }));

  if (!ev) {
    return (
      <View style={[ds.root, { paddingTop: insets.top + SPACE.lg, paddingHorizontal: SPACE.lg }]}>
        <IconButton name="chevron-left" label="Voltar" onPress={close} />
        <EmptyState label="Evento não encontrado" detail="Pode ter sido removido pela fonte ou ainda não foi sincronizado." icon="alert" />
      </View>
    );
  }

  const cat = CATEGORIES[ev.category];
  const hidden = isHiddenEvent(ev, prefs.hiddenIds);
  const sessions = ev.kind === 'gp' ? [...byId.values()].filter((e) => e.parentId === ev.id).sort(compareEvents) : [];
  const parent = ev.parentId ? byId.get(ev.parentId) : undefined;
  const siblings = parent ? [...byId.values()].filter((e) => e.parentId === parent.id).sort(compareEvents) : [];
  const myConflicts = conflicts.list.filter((c) => c.a.id === ev.id || c.b.id === ev.id || sessions.some((s) => s.id === c.a.id || s.id === c.b.id));
  const day = eventDay(ev, tz);
  const time = eventTime(ev, tz);
  const local = venueLocalTime(ev, tz);
  const cd = ev.kind !== 'gp' ? countdown(ev, now, tz, planning.today) : null;
  const visible = events.some((e) => e.id === ev.id);

  const showInCalendar = () => {
    planning.focusEvent(ev.kind === 'gp' && sessions[0] ? sessions[0].id : ev.id, day);
    go.tab('Calendar');
  };
  const showOnMap = () => {
    planning.selectDay(day);
    if (ev.kind === 'gp' && sessions.length) planning.setRange({ start: eventDay(sessions[0], tz), end: eventDay(sessions[sessions.length - 1], tz) });
    planning.selectEvent(ev.id);
    go.tab('Map');
  };

  const kicker = ev.kind === 'session' && parent ? parent.title : ev.competition;
  const title = ev.kind === 'session' && ev.sessionType ? F1_SESSIONS[ev.sessionType].label : eventHeadline(ev);
  const sides = matchSides(ev);
  const finished = ev.status === 'finished' && ev.result;
  const extraPills = ev.status !== 'scheduled' || ev.sprintWeekend || hidden;

  return (
    <View style={ds.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + SPACE.xxl }}>
        <View style={[ds.hero, { backgroundColor: cat.solid, paddingTop: insets.top }]}>
          {categoryStripe(ev.category) ? <View style={[ds.heroStripe, { backgroundImage: categoryStripe(ev.category), backgroundColor: cat.hex } as object]} /> : null}
          <View style={ds.bar}>
            <IconButton name="chevron-left" label="Voltar" onPress={close} color="#FFFFFF" />
            <View style={{ flex: 1 }} />
            {ev.source === 'manual' ? <IconButton name="edit" label="Editar" onPress={() => go.editEvent(ev.id)} color="#FFFFFF" /> : null}
          </View>
          <View style={ds.heroHead}>
            <Avatar category={ev.category} size={48} ring="#FFFFFF" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={ds.heroEyebrow} numberOfLines={1}>
                {cat.label.toUpperCase()}
                {ev.kind === 'gp' ? ` · RONDA ${ev.round ?? ''}` : ''}
              </Text>
              {kicker ? (
                <Text style={ds.heroKicker} numberOfLines={2}>
                  {kicker}
                </Text>
              ) : null}
            </View>
            {cd ? (
              <View style={[ds.badge, cd.level === 'live' && { backgroundColor: 'var(--ms-loss)' }]}>
                <Text style={[ds.badgeText, { color: cd.level === 'live' ? '#FFFFFF' : cat.solid }]}>{cd.text}</Text>
              </View>
            ) : null}
          </View>
          {sides ? (
            <View style={ds.matchup}>
              <View style={ds.side}>
                <TeamCrest name={sides[0]} size={60} />
                <Text style={ds.sideName} numberOfLines={2}>
                  {sides[0]}
                </Text>
              </View>
              <Text style={[ds.vs, finished ? ds.score : null]}>{finished ? ev.result : 'vs'}</Text>
              <View style={ds.side}>
                <TeamCrest name={sides[1]} size={60} />
                <Text style={ds.sideName} numberOfLines={2}>
                  {sides[1]}
                </Text>
              </View>
            </View>
          ) : (
            <>
              <Text style={ds.heroTitle}>{title}</Text>
              {ev.result ? <Text style={ds.heroResult}>{ev.result}</Text> : null}
            </>
          )}
          <View style={ds.heroPills}>
            {ev.homeAway && ev.homeAway !== 'neutral' ? (
              <View style={[ds.outline, ev.homeAway === 'home' && { backgroundColor: '#FFFFFF' }]}>
                <Text style={[ds.outlineText, ev.homeAway === 'home' && { color: cat.solid }]}>{ev.homeAway === 'home' ? 'CASA' : 'FORA'}</Text>
              </View>
            ) : null}
            {ev.category === 'f1' ? (
              <View style={ds.outline}>
                <Icon name="tv" size={12} color="#FFFFFF" />
                <Text style={ds.outlineText}>VER NA TV · NÃO CONTA PARA CONFLITOS</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={ds.head}>
          {extraPills ? (
            <View style={ds.pills}>
              <StatusPill ev={ev} />
              {ev.sprintWeekend ? <Pill label="Fim-de-semana sprint" color={cat.color} /> : null}
              {hidden ? <Pill label="Escondido" color={MUTED} /> : null}
            </View>
          ) : null}
          {ev.changed ? (
            <View style={ds.changed}>
              <Icon name="alert" size={14} color="var(--ms-warn-ink)" />
              <Text style={ds.changedText}>
                Alterado pela fonte ({ev.changed.fields.map((f) => FIELD_LABEL[f] ?? f).join(', ')}) {relativeTime(ev.changed.at)}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={ds.body}>
          <Card padded={false}>
            <InfoRow icon="calendar" title={ev.kind === 'gp' && sessions.length ? `${formatDayShort(eventDay(sessions[0], tz))} – ${formatDayShort(eventDay(sessions[sessions.length - 1], tz))}` : formatDayLong(day)} detail={ev.kind === 'gp' ? undefined : formatDayDetail(day, planning.today, venueDay(ev, tz))} />
            {ev.kind !== 'gp' ? (
              <InfoRow
                icon="clock"
                title={time ? `${time}${ev.end && !ev.timeTbc ? ` – ${timeInTz(new Date(ev.end), tz)}` : ''}` : 'Hora a definir'}
                detail={time ? `${tzLabel(tz)}${local ? ` · ${local} hora local do evento` : ''}` : 'A fonte ainda não publicou a hora; data provisória.'}
                warn={!time}
              />
            ) : null}
            <InfoRow
              icon="pin"
              title={ev.venue ?? ev.city ?? 'Local desconhecido'}
              detail={
                ev.locationPrecision === 'club'
                  ? 'Localização aproximada (recinto habitual do clube da casa)'
                  : ev.locationPrecision === 'unknown' || !hasCoords(ev)
                    ? 'Sem coordenadas — não aparece no mapa'
                    : [ev.address, ev.city && !ev.address?.includes(ev.city) ? ev.city : null].filter(Boolean).join(', ') || undefined
              }
              onPress={hasCoords(ev) ? () => setMapOpen(true) : undefined}
              right={hasCoords(ev) ? <Text style={ds.link}>Direcções</Text> : undefined}
              last
            />
          </Card>

          <View style={ds.actions}>
            <Button label="No calendário" icon="calendar" kind="secondary" onPress={showInCalendar} style={{ flex: 1 }} />
            <Button label="No mapa" icon="map" kind="secondary" onPress={showOnMap} disabled={!hasCoords(ev) && !sessions.some(hasCoords)} style={{ flex: 1 }} />
          </View>

          {opponent ? (
            <>
              <Text style={ds.section}>Contexto do jogo</Text>
              <OpponentBlock info={opponent} />
            </>
          ) : null}

          {ev.kind === 'gp' ? <SessionList sessions={sessions} tz={tz} now={now} today={planning.today} onOpen={go.event} conflictIds={conflicts.ids} /> : null}
          {parent ? (
            <>
              <Text style={ds.section}>Fim-de-semana</Text>
              <Card padded={false} onPress={() => go.event(parent.id)}>
                <View style={ds.parentRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={ds.parentTitle}>{parent.title}</Text>
                    <Text style={ds.parentDetail}>
                      {siblings.length} sessões{parent.sprintWeekend ? ' · formato sprint' : ''}
                    </Text>
                  </View>
                  <Icon name="chevron-right" size={18} color={LABEL} />
                </View>
              </Card>
            </>
          ) : null}

          {myConflicts.length ? (
            <>
              <Text style={ds.section}>Conflitos</Text>
              <Card padded={false}>
                {myConflicts.map((c, i) => {
                  const other = c.a.id === ev.id || sessions.some((s) => s.id === c.a.id) ? c.b : c.a;
                  return (
                    <Pressable key={c.id} onPress={() => go.event(other.id)} style={[ds.conflict, i > 0 && { borderTopWidth: 1, borderTopColor: HAIRLINE }]}>
                      <View style={[ds.conflictBar, { backgroundColor: c.kind === 'close' ? tint(ALERT, 35) : ALERT }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={[LABEL_TEXT, { color: 'var(--ms-warn-ink)' }]}>{CONFLICT_LABEL[c.kind]}</Text>
                        <Text style={ds.conflictTitle}>{eventHeadline(other)}</Text>
                        <Text style={ds.conflictDetail}>{describeConflict(c)}</Text>
                      </View>
                      <Icon name="chevron-right" size={16} color={LABEL} />
                    </Pressable>
                  );
                })}
              </Card>
            </>
          ) : null}

          {ev.notes ? (
            <>
              <Text style={ds.section}>Notas</Text>
              <Card>
                <Text style={ds.notes}>{ev.notes}</Text>
              </Card>
            </>
          ) : null}

          <Text style={ds.section}>Fonte</Text>
          <Card padded={false}>
            <InfoRow icon="refresh" title={ev.sourceName} detail={ev.source === 'manual' ? 'Criado por si neste dispositivo' : `Sincronizado ${relativeTime(ev.lastSync)} · ${SOURCE_LABEL[ev.source]}`} />
            {ev.sourceUrl ? (
              <InfoRow
                icon="external"
                title="Abrir na fonte"
                onPress={() => {
                  if (typeof window !== 'undefined') window.open(ev.sourceUrl, '_blank', 'noopener');
                }}
                last
              />
            ) : null}
          </Card>

          <View style={{ gap: SPACE.sm, marginTop: SPACE.lg }}>
            {ev.source === 'manual' ? (
              confirmDelete ? (
                <View style={ds.actions}>
                  <Button label="Cancelar" kind="secondary" onPress={() => setConfirmDelete(false)} style={{ flex: 1 }} />
                  <Button
                    label="Apagar"
                    kind="danger"
                    icon="trash"
                    onPress={() => {
                      deleteManual(ev.id);
                      close();
                    }}
                    style={{ flex: 1 }}
                  />
                </View>
              ) : (
                <Button label="Apagar evento" kind="ghost" icon="trash" onPress={() => setConfirmDelete(true)} />
              )
            ) : (
              <Button
                label={hidden ? 'Voltar a mostrar' : 'Esconder este evento'}
                kind="ghost"
                icon={hidden ? 'eye' : 'eye-off'}
                onPress={() => hideEvent(ev.id, !hidden)}
              />
            )}
            {!visible && !hidden ? <Text style={ds.note}>Este evento não aparece no calendário porque a fonte ou a competição está desactivada em Descobrir.</Text> : null}
          </View>
        </View>
      </ScrollView>
      <MapChooser ev={ev} visible={mapOpen} onClose={() => setMapOpen(false)} />
    </View>
  );
}

const FIELD_LABEL: Record<string, string> = { start: 'data/hora', status: 'estado', venue: 'local', result: 'resultado', timeTbc: 'hora' };

function InfoRow({ icon, title, detail, onPress, right, warn, last }: { icon: IconName; title: string; detail?: string; onPress?: () => void; right?: React.ReactNode; warn?: boolean; last?: boolean }) {
  const body = (
    <View style={[ds.info, !last && { borderBottomWidth: 1, borderBottomColor: HAIRLINE }]}>
      <View style={[ds.infoIcon, warn && { backgroundColor: 'var(--ms-warn-bg)' }]}>
        <Icon name={icon} size={17} color={warn ? 'var(--ms-warn-ink)' : MUTED} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={ds.infoTitle}>{title}</Text>
        {detail ? <Text style={ds.infoDetail}>{detail}</Text> : null}
      </View>
      {right}
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.7 }} accessibilityRole="button">
      {body}
    </Pressable>
  ) : (
    body
  );
}

function SessionList({ sessions, tz, now, today, onOpen, conflictIds }: { sessions: SportEvent[]; tz: string; now: Date; today: string; onOpen: (id: string) => void; conflictIds: Set<string> }) {
  const days: { day: string; list: SportEvent[] }[] = [];
  for (const s of sessions) {
    const d = eventDay(s, tz);
    const last = days[days.length - 1];
    if (last && last.day === d) last.list.push(s);
    else days.push({ day: d, list: [s] });
  }
  if (!sessions.length) return null;
  return (
    <>
      <Text style={ds.section}>Sessões</Text>
      <Card padded={false}>
        {days.map(({ day, list }, i) => (
          <View key={day} style={i > 0 ? { borderTopWidth: 1, borderTopColor: HAIRLINE } : undefined}>
            <Text style={ds.sessDay}>{formatDayRelative(day, today)}</Text>
            {list.map((s) => {
              const meta = s.sessionType ? F1_SESSIONS[s.sessionType] : null;
              const cd = countdown(s, now, tz, today);
              const past = s.status === 'finished';
              const main = s.sessionType === 'RACE' || s.sessionType === 'SPRINT';
              return (
                <Pressable key={s.id} onPress={() => onOpen(s.id)} style={({ pressed }) => [ds.sess, pressed && { opacity: 0.7 }]} accessibilityRole="button">
                  <Text style={[ds.sessTime, past && { color: LABEL }]}>{eventTime(s, tz) ?? '—'}</Text>
                  <View style={[ds.sessCode, main && { backgroundColor: CATEGORIES.f1.color }]}>
                    <Text style={[ds.sessCodeText, main && { color: '#FFFFFF' }]}>{meta?.short ?? ''}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[ds.sessTitle, past && { color: MUTED }, main && { fontWeight: '800' }]}>{meta?.label ?? s.title}</Text>
                    {cd && !past ? <Text style={[ds.sessDetail, cd.level === 'live' && { color: ALERT }]}>{cd.text}</Text> : null}
                    {past ? <Text style={ds.sessDetail}>Terminada</Text> : null}
                  </View>
                  {conflictIds.has(s.id) ? <View style={ds.sessConflict} /> : null}
                  <Icon name="chevron-right" size={15} color={LABEL} />
                </Pressable>
              );
            })}
          </View>
        ))}
      </Card>
    </>
  );
}

const ds = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  hero: { paddingBottom: SPACE.xl, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden' },
  heroStripe: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 5 },
  heroHead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, marginTop: SPACE.xs },
  heroEyebrow: { ...LABEL_TEXT, color: 'rgba(255,255,255,0.75)' },
  heroKicker: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', marginTop: 2 },
  heroTitle: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', letterSpacing: -0.5, lineHeight: 35, paddingHorizontal: SPACE.lg, marginTop: SPACE.lg },
  heroResult: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', paddingHorizontal: SPACE.lg },
  badge: { backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  badgeText: { fontSize: 12, fontWeight: '900', letterSpacing: 0.6 },
  matchup: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: SPACE.lg, marginTop: SPACE.xl, gap: SPACE.sm },
  side: { flex: 1, alignItems: 'center', gap: SPACE.sm },
  sideName: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', textAlign: 'center', lineHeight: 21 },
  vs: { color: 'rgba(255,255,255,0.75)', fontSize: 16, fontWeight: '800', marginTop: 20, letterSpacing: 1 },
  score: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', marginTop: 10, letterSpacing: 0, fontVariant: ['tabular-nums'] },
  heroPills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, paddingHorizontal: SPACE.lg, marginTop: SPACE.lg },
  outline: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  outlineText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.sm, paddingTop: SPACE.sm },
  head: { paddingHorizontal: SPACE.lg, gap: 6, marginTop: SPACE.md },
  kicker: { fontSize: 14, color: MUTED, marginTop: 2 },
  title: { fontSize: 28, fontWeight: '800', color: INK, letterSpacing: -0.5, lineHeight: 33 },
  result: { fontSize: 22, fontWeight: '800', color: INK, fontVariant: ['tabular-nums'] },
  pills: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: SPACE.xs },
  changed: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'var(--ms-warn-bg)', borderRadius: RADIUS.sm, padding: SPACE.sm, marginTop: SPACE.sm },
  changedText: { fontSize: 12.5, color: 'var(--ms-warn-ink)', flex: 1 },
  body: { paddingHorizontal: SPACE.lg, marginTop: SPACE.lg },
  info: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, minHeight: 56 },
  infoIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: SURFACE_2, alignItems: 'center', justifyContent: 'center' },
  infoTitle: { fontSize: 15, fontWeight: '600', color: INK },
  infoDetail: { fontSize: 12.5, color: MUTED, marginTop: 2, lineHeight: 17 },
  link: { fontSize: 14, fontWeight: '700', color: ACCENT },
  actions: { flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.md },
  section: { ...LABEL_TEXT, color: LABEL, marginTop: SPACE.xl, marginBottom: SPACE.sm, marginLeft: 2 },
  parentRow: { flexDirection: 'row', alignItems: 'center', padding: SPACE.lg },
  parentTitle: { fontSize: 15, fontWeight: '700', color: INK },
  parentDetail: { fontSize: 13, color: MUTED, marginTop: 2 },
  conflict: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, paddingLeft: SPACE.lg },
  conflictBar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  conflictTitle: { fontSize: 14, fontWeight: '700', color: INK, marginTop: 2 },
  conflictDetail: { fontSize: 12.5, color: MUTED, marginTop: 2 },
  notes: { fontSize: 15, color: TEXT, lineHeight: 21 },
  note: { fontSize: 12.5, color: MUTED, textAlign: 'center', lineHeight: 17 },
  sessDay: { ...LABEL_TEXT, color: LABEL, paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, paddingBottom: 2 },
  sess: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingVertical: 10, minHeight: 50 },
  sessTime: { width: 44, fontSize: 15, fontWeight: '700', color: INK, fontVariant: ['tabular-nums'] },
  sessCode: { minWidth: 40, paddingHorizontal: 6, height: 24, borderRadius: 6, backgroundColor: SURFACE_2, alignItems: 'center', justifyContent: 'center' },
  sessCodeText: { fontSize: 11, fontWeight: '800', color: TEXT, letterSpacing: 0.4 },
  sessTitle: { fontSize: 15, fontWeight: '600', color: INK },
  sessDetail: { fontSize: 12, color: MUTED, marginTop: 1 },
  sessConflict: { width: 8, height: 8, borderRadius: 4, backgroundColor: ALERT },
});
