import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SportEvent } from '../model/types';
import { CATEGORIES, F1_SESSIONS, SOURCE_LABEL } from '../model/categories';
import { useEvents } from '../store/EventsContext';
import { usePlanning } from '../store/PlanningContext';
import { usePlanSettings, useTravel, useVouConflicts } from '../store/usePlan';
import { compareEvents, eventDay, eventTime, hasCoords, isHiddenEvent, venueDay, venueLocalTime } from '../utils/events';
import { attendanceOf, departureTime, describeVouConflict, type Attendance } from '../utils/plan';
import { countdown } from '../utils/countdown';
import { formatDayLong, formatDayMedium, formatRangeSoft, timeInTz, tzLabel } from '../utils/time';
import { f1CityPt, f1FlagOf, gpNamePt } from '../utils/f1';
import { SOURCE_SHORT } from '../utils/sources';
import { ALERT, BG, HAIRLINE, INK, LABEL, MUTED, RADIUS, SPACE, SURFACE_2, TEXT } from '../theme';
import { Button, Card, EmptyState, IconButton, Pill } from '../components/ui';
import { eventHeadline, legText, matchSides, placeLabel, StatusPill } from '../components/EventCard';
import { Avatar, TeamCrest } from '../components/Brand';
import { GLASS, IdentityBackdrop } from '../components/Identity';
import { OpponentBlock, useOpponent } from '../components/Opponent';
import { MapChooser, relativeTime, useNow } from '../components/SyncStatus';
import { Icon, type IconName } from '../components/Icon';
import { useGo, useRootNav, type RootStackParamList } from '../navigation';

// Detalhe de um evento, no estilo do destaque do Início: o topo tem a
// identidade de quem joga (gradiente, curvas de nível, emblemas) e diz tudo o
// que é "quando" — a data/hora aparece só aí; o corpo fica com o local, o
// contexto, as sessões do GP e a fonte.

export default function EventDetailScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'Event'>>();
  const nav = useRootNav();
  const go = useGo();
  const insets = useSafeAreaInsets();
  const { byId, prefs, events, hideEvent, deleteManual, setAttendance } = useEvents();
  const planning = usePlanning();
  const conflicts = useVouConflicts();
  const plan = usePlanSettings();
  const travel = useTravel();
  const now = useNow();
  const tz = prefs.timezone;
  const ev = byId.get(route.params?.id ?? '');
  const opponent = useOpponent(ev);
  const [mapOpen, setMapOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const close = () => (nav.canGoBack() ? nav.goBack() : nav.navigate('Home'));

  if (!ev) {
    return (
      <View style={[ds.root, { paddingTop: insets.top + SPACE.lg, paddingHorizontal: SPACE.lg }]}>
        <IconButton name="chevron-left" label="Voltar" onPress={close} />
        <EmptyState label="Evento não encontrado" detail="Pode ter sido removido pela fonte ou ainda não foi sincronizado." icon="alert" />
      </View>
    );
  }

  const isF1 = ev.category === 'f1';
  const hidden = isHiddenEvent(ev, prefs.hiddenIds);
  const sessions = ev.kind === 'gp' ? [...byId.values()].filter((e) => e.parentId === ev.id).sort(compareEvents) : [];
  const parent = ev.parentId ? byId.get(ev.parentId) : undefined;
  const siblings = parent ? [...byId.values()].filter((e) => e.parentId === parent.id).sort(compareEvents) : [];
  const myConflicts = conflicts.list.filter((c) => c.a.id === ev.id || c.b.id === ev.id || sessions.some((s) => s.id === c.a.id || s.id === c.b.id));
  const day = eventDay(ev, tz);
  const time = eventTime(ev, tz);
  const local = venueLocalTime(ev, tz);
  const localDay = venueDay(ev, tz);
  const visible = events.some((e) => e.id === ev.id);
  const sides = matchSides(ev);
  const finished = ev.status === 'finished' && ev.result;

  // Topo: quem, o quê e quando (uma só vez).
  const who = SOURCE_SHORT[ev.category];
  const gpName = ev.kind === 'gp' ? gpNamePt(ev) ?? ev.title : parent ? gpNamePt(parent) ?? gpNamePt(ev) : gpNamePt(ev);
  const eyebrow =
    ev.kind === 'gp' ? (ev.round ? `${who} · ronda ${ev.round}` : who) : ev.kind === 'session' ? [who, gpName].filter(Boolean).join(' · ') : [who, ev.competition].filter(Boolean).join(' · ');
  const title = ev.kind === 'gp' ? gpName ?? ev.title : eventHeadline(ev);
  const flag = isF1 ? f1FlagOf(ev) ?? (parent ? f1FlagOf(parent) : undefined) : undefined;
  const year = day.slice(0, 4) !== planning.today.slice(0, 4) ? ` ${day.slice(0, 4)}` : '';
  const when =
    ev.kind === 'gp'
      ? sessions.length
        ? `${formatRangeSoft(eventDay(sessions[0], tz), eventDay(sessions[sessions.length - 1], tz))}${year}`
        : `${formatDayMedium(day)}${year}`
      : `${formatDayMedium(day)}${year} · ${time ? `${time}${ev.end && !ev.timeTbc ? `–${timeInTz(new Date(ev.end), tz)}` : ''}` : 'hora a definir'}`;
  const meta = [when, ev.kind === 'gp' && ev.sprintWeekend ? 'formato sprint' : null, ev.homeAway === 'home' ? 'em casa' : ev.homeAway === 'away' ? 'fora' : null]
    .filter(Boolean)
    .join(' · ');

  // Chips: tempo relativo (no GP, a próxima sessão), saída ou TV, e Vou/Vejo.
  const nextSession = sessions.find((s) => Date.parse(s.end ?? s.start) > now.getTime());
  const cdTarget = ev.kind === 'gp' ? nextSession : ev;
  const cd = cdTarget ? countdown(cdTarget, now, tz, planning.today) : null;
  const cdText = cd ? (ev.kind === 'gp' && nextSession?.sessionType ? `${F1_SESSIONS[nextSession.sessionType].short} ${cd.text.charAt(0).toLowerCase()}${cd.text.slice(1)}` : cd.text) : null;
  const attendance = ev.kind !== 'gp' ? attendanceOf(ev, plan) : null;
  const dep = attendance === 'vou' && plan.home && placeLabel(ev) ? departureTime(ev, plan.home, plan, travel) : null;

  const placeDetail =
    ev.locationPrecision === 'club'
      ? 'Localização aproximada (recinto habitual do clube da casa)'
      : ev.locationPrecision === 'unknown' || !hasCoords(ev)
        ? 'Sem coordenadas — não aparece no mapa'
        : isF1
          ? f1CityPt(ev)
          : [ev.address, ev.city && !ev.address?.includes(ev.city) ? ev.city : null].filter(Boolean).join(', ') || undefined;

  return (
    <View style={ds.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + SPACE.xxl }}>
        <View style={[ds.hero, { paddingTop: insets.top }]}>
          <IdentityBackdrop id={ev.category} />
          <View style={ds.bar}>
            <Pressable onPress={close} style={({ pressed }) => [ds.round, GLASS, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Voltar" hitSlop={6}>
              <Icon name="chevron-left" size={20} color="#FFFFFF" />
            </Pressable>
            {ev.source === 'manual' ? (
              <Pressable onPress={() => go.editEvent(ev.id)} style={({ pressed }) => [ds.round, GLASS, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Editar" hitSlop={6}>
                <Icon name="edit" size={18} color="#FFFFFF" />
              </Pressable>
            ) : null}
          </View>

          <View style={ds.eyebrow}>
            <Avatar category={ev.category} sport={ev.sport} size={26} ring="rgba(255,255,255,0.85)" />
            <Text style={ds.eyebrowText} numberOfLines={1}>
              {eyebrow}
            </Text>
          </View>

          <View style={ds.crests}>
            {flag ? (
              <View>
                <View style={[ds.crestShadow, ds.flag]}>
                  <Image source={{ uri: flag }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel={gpName ?? title} />
                </View>
                <View style={ds.flagBadge}>
                  <Avatar category="f1" size={32} ring="#FFFFFF" />
                </View>
              </View>
            ) : sides ? (
              <>
                <View style={ds.crestShadow}>
                  <TeamCrest name={sides[0]} size={92} />
                </View>
                <Text style={finished ? ds.score : ds.vs}>{finished ? ev.result : 'vs'}</Text>
                <View style={ds.crestShadow}>
                  <TeamCrest name={sides[1]} size={92} />
                </View>
              </>
            ) : (
              <View style={ds.crestShadow}>
                <Avatar category={ev.category} sport={ev.sport} size={92} />
              </View>
            )}
          </View>

          <Text style={ds.title}>{title}</Text>
          {!sides && ev.result ? <Text style={ds.resultLine}>{ev.result}</Text> : null}
          <Text style={ds.meta}>{meta}</Text>

          <View style={ds.chips}>
            {cdText ? (
              <View style={[ds.chip, GLASS, cd?.level === 'live' && { backgroundColor: ALERT, borderColor: ALERT }]}>
                <Text style={ds.chipText}>{cdText}</Text>
              </View>
            ) : null}
            {attendance === 'vou' ? (
              !placeLabel(ev) || (plan.home && !dep) ? (
                <View style={[ds.chip, GLASS]}>
                  <Text style={ds.chipText}>Local por confirmar</Text>
                </View>
              ) : !plan.home ? (
                <Pressable onPress={go.settings} style={({ pressed }) => [ds.chip, GLASS, pressed && { opacity: 0.7 }]} accessibilityRole="button">
                  <Icon name="home" size={16} color="#FFFFFF" />
                  <Text style={ds.chipText}>Definir casa</Text>
                </Pressable>
              ) : dep ? (
                <Pressable
                  onPress={hasCoords(ev) ? () => go.map({ start: day, end: day, focus: ev.id }) : undefined}
                  style={({ pressed }) => [ds.chip, GLASS, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Sair ${timeInTz(dep.leave, tz)} · ${legText(dep.leg)}. Abrir o mapa`}
                >
                  <Icon name="car" size={16} color="#FFFFFF" />
                  <Text style={ds.chipText}>
                    Sair {timeInTz(dep.leave, tz)} · {legText(dep.leg)}
                  </Text>
                </Pressable>
              ) : null
            ) : attendance === 'vejo' ? (
              <View style={[ds.chip, GLASS]}>
                <Icon name="tv" size={16} color="#FFFFFF" />
                <Text style={ds.chipText}>TV</Text>
              </View>
            ) : null}
          </View>
          {attendance ? <AttendanceToggle value={attendance} onChange={(v) => setAttendance(ev, v)} /> : null}
        </View>

        {ev.status !== 'scheduled' && !(ev.status === 'finished' && ev.result) || hidden || ev.changed ? (
          <View style={ds.head}>
            <View style={ds.pills}>
              {ev.status !== 'finished' ? <StatusPill ev={ev} /> : null}
              {hidden ? <Pill label="Escondido" color={MUTED} /> : null}
            </View>
            {ev.changed ? (
              <View style={ds.changed}>
                <Icon name="alert" size={14} color="var(--ms-warn-ink)" />
                <Text style={ds.changedText}>
                  Alterado pela fonte ({ev.changed.fields.map((f) => FIELD_LABEL[f] ?? f).join(', ')}) {relativeTime(ev.changed.at)}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={ds.body}>
          <Card padded={false}>
            <InfoRow
              icon="pin"
              title={ev.venue ?? (isF1 ? f1CityPt(ev) : ev.city) ?? 'Local desconhecido'}
              detail={ev.venue || !isF1 ? placeDetail : undefined}
              onPress={hasCoords(ev) ? () => setMapOpen(true) : undefined}
              right={hasCoords(ev) ? <Text style={ds.link}>Direcções</Text> : undefined}
              last={ev.kind === 'gp' || (!!time && !local)}
            />
            {ev.kind !== 'gp' && !time ? <InfoRow icon="clock" title="Hora a definir" detail="A fonte ainda não publicou a hora; data provisória." warn last /> : null}
            {ev.kind !== 'gp' && time && local ? (
              <InfoRow icon="clock" title={`${local} no local do evento`} detail={`${localDay ? `${formatDayLong(localDay)} · ` : ''}as horas acima são de ${tzLabel(tz)}`} last />
            ) : null}
          </Card>

          {opponent ? (
            <>
              <Text style={ds.section}>Contexto do jogo</Text>
              <OpponentBlock info={opponent} />
            </>
          ) : null}

          {ev.kind === 'gp' ? <SessionList sessions={sessions} nextId={nextSession?.id} tz={tz} now={now} today={planning.today} onOpen={go.event} conflictIds={conflicts.ids} /> : null}
          {parent ? (
            <>
              <Text style={ds.section}>Fim-de-semana</Text>
              <Card padded={false} onPress={() => go.event(parent.id)}>
                <View style={ds.parentRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={ds.parentTitle}>{gpName ?? eventHeadline(parent)}</Text>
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
                      <View style={[ds.conflictBar, { backgroundColor: ALERT }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={ds.conflictTitle}>{eventHeadline(other)}</Text>
                        <Text style={[ds.conflictDetail, { color: ALERT }]}>{describeVouConflict(c)}</Text>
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
            <InfoRow
              icon="refresh"
              title={ev.sourceName}
              detail={ev.source === 'manual' ? 'Criado por si neste dispositivo' : `Sincronizado ${relativeTime(ev.lastSync)} · ${SOURCE_LABEL[ev.source]}`}
              last={!ev.sourceUrl}
            />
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
                <Button label="Apagar evento" kind="quiet-danger" icon="trash" onPress={() => setConfirmDelete(true)} />
              )
            ) : (
              <Button
                label={hidden ? 'Voltar a mostrar' : 'Esconder este evento'}
                kind="quiet"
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

/** Vou / Vejo em vidro, no topo. */
function AttendanceToggle({ value, onChange }: { value: Attendance; onChange: (v: Attendance) => void }) {
  const opts: { v: Attendance; label: string }[] = [
    { v: 'vou', label: 'Vou' },
    { v: 'vejo', label: 'Vejo' },
  ];
  return (
    <View style={[ds.toggle, GLASS]} accessibilityRole="tablist">
      {opts.map((o) => {
        const on = o.v === value;
        return (
          <Pressable key={o.v} onPress={() => onChange(o.v)} style={[ds.toggleItem, on && ds.toggleOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[ds.toggleText, on && ds.toggleTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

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

function SessionList({
  sessions,
  nextId,
  tz,
  now,
  today,
  onOpen,
  conflictIds,
}: {
  sessions: SportEvent[];
  nextId?: string;
  tz: string;
  now: Date;
  today: string;
  onOpen: (id: string) => void;
  conflictIds: Set<string>;
}) {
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
            <Text style={ds.sessDay}>{formatDayMedium(day, today)}</Text>
            {list.map((s) => {
              const past = Date.parse(s.end ?? s.start) < now.getTime() || s.status === 'finished';
              const isNext = s.id === nextId;
              const cd = isNext ? countdown(s, now, tz, today) : null;
              return (
                <Pressable key={s.id} onPress={() => onOpen(s.id)} style={({ pressed }) => [ds.sess, pressed && { opacity: 0.7 }]} accessibilityRole="button">
                  <Text style={[ds.sessTime, past && { color: LABEL }]}>{eventTime(s, tz) ?? '—'}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[ds.sessTitle, past && { color: MUTED }, isNext && { fontWeight: '600' }]}>{s.sessionType ? F1_SESSIONS[s.sessionType].label : s.title}</Text>
                    {cd?.level === 'live' ? <Text style={[ds.sessDetail, { color: ALERT }]}>{cd.text}</Text> : null}
                  </View>
                  {isNext ? <View style={[ds.sessNext, { backgroundColor: CATEGORIES.f1.color }]} /> : null}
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

const WHITE_80 = 'rgba(255,255,255,0.82)';

const ds = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  hero: {
    overflow: 'hidden',
    alignItems: 'center',
    paddingBottom: SPACE.xl,
    paddingHorizontal: SPACE.xl,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    boxShadow: '0 18px 40px rgba(8,16,32,0.28)',
  } as any,
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch', marginHorizontal: -SPACE.sm, paddingTop: SPACE.sm },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, maxWidth: '100%', marginTop: SPACE.xs },
  eyebrowText: { fontSize: 15, fontWeight: '600', color: '#FFFFFF', flexShrink: 1 },
  crests: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xl, marginTop: SPACE.xl, marginBottom: SPACE.lg, minHeight: 92 },
  crestShadow: { borderRadius: 999, boxShadow: '0 14px 30px rgba(0,0,0,0.35)' } as any,
  vs: { fontSize: 15, color: WHITE_80 },
  score: { fontSize: 28, fontWeight: '600', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  flag: { width: 84, height: 84, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)' },
  flagBadge: { position: 'absolute', right: -10, bottom: -4, borderRadius: 999, boxShadow: '0 6px 14px rgba(0,0,0,0.4)' } as any,
  title: { fontSize: 28, fontWeight: '600', color: '#FFFFFF', textAlign: 'center', letterSpacing: -0.3, lineHeight: 33 },
  resultLine: { fontSize: 28, fontWeight: '600', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  meta: { fontSize: 15, color: WHITE_80, textAlign: 'center', marginTop: SPACE.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.sm, marginTop: SPACE.lg },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: RADIUS.pill, paddingHorizontal: 14, minHeight: 34 },
  chipText: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  toggle: { flexDirection: 'row', borderRadius: RADIUS.pill, padding: 3, marginTop: SPACE.md, width: 200 },
  toggleItem: { flex: 1, minHeight: 32, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.pill },
  toggleOn: { backgroundColor: '#FFFFFF', boxShadow: '0 2px 8px rgba(0,0,0,0.25)' } as any,
  toggleText: { fontSize: 15, color: '#FFFFFF' },
  toggleTextOn: { fontWeight: '600', color: '#0B1A2E' },
  head: { paddingHorizontal: SPACE.lg, gap: 6, marginTop: SPACE.lg },
  pills: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  changed: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'var(--ms-warn-bg)', borderRadius: RADIUS.sm, padding: SPACE.sm },
  changedText: { fontSize: 13, color: 'var(--ms-warn-ink)', flex: 1 },
  body: { paddingHorizontal: SPACE.lg, marginTop: SPACE.lg },
  info: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, minHeight: 56 },
  infoIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: SURFACE_2, alignItems: 'center', justifyContent: 'center' },
  infoTitle: { fontSize: 15, fontWeight: '600', color: INK },
  infoDetail: { fontSize: 13, color: MUTED, marginTop: 2, lineHeight: 17 },
  link: { fontSize: 15, fontWeight: '600', color: INK },
  actions: { flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.md },
  section: { fontSize: 15, fontWeight: '600', color: INK, marginTop: SPACE.xl, marginBottom: SPACE.sm, marginLeft: 2 },
  parentRow: { flexDirection: 'row', alignItems: 'center', padding: SPACE.lg },
  parentTitle: { fontSize: 15, fontWeight: '600', color: INK },
  parentDetail: { fontSize: 13, color: MUTED, marginTop: 2 },
  conflict: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, paddingLeft: SPACE.lg },
  conflictBar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  conflictTitle: { fontSize: 15, fontWeight: '600', color: INK, marginTop: 2 },
  conflictDetail: { fontSize: 13, color: MUTED, marginTop: 2 },
  notes: { fontSize: 15, color: TEXT, lineHeight: 21 },
  note: { fontSize: 13, color: MUTED, textAlign: 'center', lineHeight: 17 },
  sessDay: { fontSize: 13, color: MUTED, paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, paddingBottom: 2 },
  sess: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingVertical: 10, minHeight: 48 },
  sessTime: { width: 48, fontSize: 15, fontWeight: '600', color: INK, fontVariant: ['tabular-nums'] },
  sessTitle: { fontSize: 15, color: INK },
  sessDetail: { fontSize: 13, color: MUTED, marginTop: 1 },
  sessNext: { width: 8, height: 8, borderRadius: 4 },
  sessConflict: { width: 8, height: 8, borderRadius: 4, backgroundColor: ALERT },
});
