import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SportEvent } from '../model/types';
import { CATEGORIES, CATEGORY_ORDER, F1_SESSIONS, F1_SESSION_ORDER } from '../model/categories';
import { useEvents } from '../store/EventsContext';
import { usePlanning } from '../store/PlanningContext';
import { useConflicts } from '../store/useSelection';
import { eventDay, eventTime, isUpcoming, venueLocalTime } from '../utils/events';
import { groupByDay, selectEvents } from '../utils/select';
import { CONFLICT_LABEL, describeConflict, type Conflict } from '../utils/conflicts';
import { countdown } from '../utils/countdown';
import { addDays, eachDay, formatDayLong, formatDayRelative, formatRange, startOfWeek, weekendRange, WEEKDAYS_SHORT, weekdayOf } from '../utils/time';
import { ACCENT, ALERT, HAIRLINE, INK, LABEL, LABEL_TEXT, MUTED, RADIUS, SPACE, SURFACE_2, TEXT, tint } from '../theme';
import { Screen } from '../components/Screen';
import { Card, EmptyState, GradientBand, IconButton, Label, Pill, SectionHeader } from '../components/ui';
import { DayList, eventHeadline, HomeAwayPill, StatusPill } from '../components/EventCard';
import { SyncBanner, useNow } from '../components/SyncStatus';
import { Icon } from '../components/Icon';
import { useGo } from '../navigation';

const ALL = { categories: CATEGORY_ORDER, hiddenCompetitions: [], sessionTypes: F1_SESSION_ORDER };

export default function HomeScreen() {
  const { events, prefs, sources } = useEvents();
  const planning = usePlanning();
  const { today } = planning;
  const tz = prefs.timezone;
  const now = useNow();
  const go = useGo();
  const conflicts = useConflicts();

  const upcoming = useMemo(() => selectEvents(events, ALL, null, tz).filter((e) => isUpcoming(e, now, tz, today)), [events, tz, now, today]);
  const next = upcoming.find((e) => e.status !== 'cancelled' && e.status !== 'postponed');
  const wk = weekendRange(today);
  const weekendEvents = upcoming.filter((e) => {
    const d = eventDay(e, tz);
    return d >= wk.start && d <= wk.end;
  });
  const soonConflicts = conflicts.list.filter((c) => {
    const d = eventDay(c.a, tz);
    return d >= today && d <= addDays(today, 13) && isUpcoming(c.b, now, tz, today);
  });
  const later = upcoming.filter((e) => eventDay(e, tz) > wk.end).slice(0, 30);
  const hasAny = events.length > 0;
  const loading = !hasAny && Object.values(sources).some((s) => !s.lastAttempt);

  const openWeekendOnMap = () => {
    planning.setPreset('weekend');
    go.tab('Map');
  };

  return (
    <Screen
      eyebrow={formatDayLong(today).toUpperCase()}
      title="Matias Sports"
      right={<IconButton name="plus" label="Novo evento" onPress={() => go.newEvent()} color={ACCENT} />}
    >
      <SyncBanner />
      {next ? <NextCard ev={next} tz={tz} now={now} today={today} onPress={() => go.event(next.id)} conflict={conflicts.ids.has(next.id)} /> : null}
      {!hasAny ? (
        <Card>
          <EmptyState label={loading ? 'A carregar o calendário…' : 'Ainda sem eventos'} detail="As fontes activas sincronizam automaticamente. Pode também criar eventos manuais." icon="calendar" />
        </Card>
      ) : null}

      {soonConflicts.length ? <ConflictsCard conflicts={soonConflicts} tz={tz} today={today} onOpen={go.event} /> : null}

      <SectionHeader title={`Fim-de-semana · ${formatRange(wk.start, wk.end)}`} action="Ver no mapa" onAction={openWeekendOnMap} />
      {weekendEvents.length ? (
        <DayList groups={groupByDay(weekendEvents, tz)} tz={tz} today={today} onOpen={go.event} conflictIds={conflicts.ids} />
      ) : (
        <Card>
          <EmptyState label="Fim-de-semana livre" detail="Não há eventos marcados para sábado e domingo." icon="calendar" />
        </Card>
      )}

      <SectionHeader title="Esta semana" action="Calendário" onAction={() => { planning.setPreset('week'); planning.setView('week'); go.tab('Calendar'); }} />
      <WeekStrip
        events={upcoming.concat(selectEvents(events, ALL, { start: startOfWeek(today), end: addDays(today, -1) }, tz))}
        tz={tz}
        today={today}
        conflictIds={conflicts.ids}
        onDay={(d) => {
          planning.selectDay(d);
          planning.setView('day');
          go.tab('Calendar');
        }}
      />

      <SectionHeader title="A seguir" />
      {later.length ? (
        <DayList groups={groupByDay(later, tz)} tz={tz} today={today} onOpen={go.event} conflictIds={conflicts.ids} />
      ) : hasAny ? (
        <Card>
          <EmptyState label="Nada mais marcado" detail="Os próximos eventos aparecem aqui assim que forem publicados pelas fontes." />
        </Card>
      ) : null}
    </Screen>
  );
}

function NextCard({ ev, tz, now, today, onPress, conflict }: { ev: SportEvent; tz: string; now: Date; today: string; onPress: () => void; conflict: boolean }) {
  const cat = CATEGORIES[ev.category];
  const cd = countdown(ev, now, tz, today);
  const time = eventTime(ev, tz);
  const local = venueLocalTime(ev, tz);
  const day = eventDay(ev, tz);
  const gpName = ev.kind === 'session' ? ev.title.split(' · ').slice(1).join(' · ') : null;
  const live = cd?.level === 'live';
  return (
    <Card padded={false} onPress={onPress} style={{ overflow: 'hidden' }}>
      <GradientBand from={cat.hex} height={6} />
      <View style={hs.nextBody}>
        <View style={hs.nextTop}>
          <Label color={cat.color}>Próximo · {cat.label}</Label>
          {cd ? (
            <View style={[hs.cd, live && { backgroundColor: 'var(--ms-loss)' }]}>
              {live ? <View style={hs.liveDot} /> : null}
              <Text style={[hs.cdText, live && { color: '#FFFFFF' }]}>{cd.text}</Text>
            </View>
          ) : null}
        </View>
        {gpName ? <Text style={hs.nextKicker}>{gpName}</Text> : ev.competition ? <Text style={hs.nextKicker}>{ev.competition}</Text> : null}
        <Text style={hs.nextTitle} numberOfLines={2}>
          {eventHeadline(ev)}
        </Text>
        <View style={hs.nextMeta}>
          <Icon name="clock" size={15} color={MUTED} />
          <Text style={hs.nextMetaText}>
            {formatDayRelative(day, today)}
            {time ? ` · ${time}` : ' · hora a definir'}
            {local ? `  (${local} local)` : ''}
          </Text>
        </View>
        <View style={hs.nextMeta}>
          <Icon name="pin" size={15} color={MUTED} />
          <Text style={hs.nextMetaText} numberOfLines={1}>
            {ev.venue ?? ev.city ?? 'Local desconhecido'}
            {ev.locationPrecision === 'club' ? ' (aprox.)' : ''}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: SPACE.sm, flexWrap: 'wrap' }}>
          <HomeAwayPill ev={ev} />
          <StatusPill ev={ev} />
          {ev.sprintWeekend ? <Pill label="Sprint" color={cat.color} /> : null}
          {conflict ? <Pill label="Conflito" color={ALERT} /> : null}
        </View>
      </View>
    </Card>
  );
}

function ConflictsCard({ conflicts, tz, today, onOpen }: { conflicts: Conflict[]; tz: string; today: string; onOpen: (id: string) => void }) {
  const shown = conflicts.slice(0, 3);
  const name = (e: SportEvent) => (e.kind === 'session' && e.sessionType ? `F1 ${F1_SESSIONS[e.sessionType].short}` : `${CATEGORIES[e.category].label}`);
  return (
    <>
      <SectionHeader title={`Conflitos · próximos 14 dias`} right={<Text style={hs.conflictCount}>{conflicts.length}</Text>} />
      <Card padded={false}>
        {shown.map((c, i) => (
          <Pressable key={c.id} onPress={() => onOpen(c.a.id)} style={({ pressed }) => [hs.conflictRow, i > 0 && { borderTopWidth: 1, borderTopColor: HAIRLINE }, pressed && { opacity: 0.7 }]}>
            <View style={[hs.conflictMark, { backgroundColor: c.kind === 'close' ? tint(ALERT, 35) : ALERT }]} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[LABEL_TEXT, { color: c.kind === 'close' ? MUTED : 'var(--ms-warn-ink)' }]}>
                {CONFLICT_LABEL[c.kind]} · {formatDayRelative(eventDay(c.a, tz), today)}
              </Text>
              <Text style={hs.conflictTitle} numberOfLines={1}>
                {name(c.a)} {eventTime(c.a, tz)} · {name(c.b)} {eventTime(c.b, tz)}
              </Text>
              <Text style={hs.conflictDetail} numberOfLines={2}>
                {describeConflict(c)}
              </Text>
            </View>
            <Icon name="chevron-right" size={16} color={LABEL} />
          </Pressable>
        ))}
        {conflicts.length > shown.length ? <Text style={hs.more}>+ {conflicts.length - shown.length} no calendário</Text> : null}
      </Card>
    </>
  );
}

function WeekStrip({ events, tz, today, onDay, conflictIds }: { events: SportEvent[]; tz: string; today: string; onDay: (d: string) => void; conflictIds: Set<string> }) {
  const start = startOfWeek(today);
  const days = eachDay(start, addDays(start, 6));
  const byDay = new Map<string, SportEvent[]>();
  for (const e of events) {
    const d = eventDay(e, tz);
    if (d < start || d > days[6]) continue;
    const l = byDay.get(d);
    if (l) l.push(e);
    else byDay.set(d, [e]);
  }
  const total = [...byDay.values()].reduce((n, l) => n + l.length, 0);
  const counts = CATEGORY_ORDER.map((c) => ({ c, n: [...byDay.values()].flat().filter((e) => e.category === c).length })).filter((x) => x.n);
  return (
    <Card padded={false}>
      <View style={hs.week}>
        {days.map((d) => {
          const list = byDay.get(d) ?? [];
          const cats = CATEGORY_ORDER.filter((c) => list.some((e) => e.category === c));
          const isToday = d === today;
          const past = d < today;
          return (
            <Pressable key={d} onPress={() => onDay(d)} style={({ pressed }) => [hs.weekDay, isToday && { backgroundColor: tint(ACCENT, 12) }, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={`${formatDayLong(d)}: ${list.length} eventos`}>
              <Text style={[hs.weekWd, isToday && { color: ACCENT }]}>{WEEKDAYS_SHORT[weekdayOf(d)]}</Text>
              <Text style={[hs.weekNum, past && { color: LABEL }, isToday && { color: ACCENT }]}>{Number(d.slice(8))}</Text>
              <View style={hs.dots}>
                {cats.slice(0, 3).map((c) => (
                  <View key={c} style={[hs.dot, { backgroundColor: CATEGORIES[c].color, opacity: past ? 0.4 : 1 }]} />
                ))}
              </View>
              {list.some((e) => conflictIds.has(e.id)) && !past ? <View style={hs.weekConflict} /> : <View style={{ height: 4 }} />}
            </Pressable>
          );
        })}
      </View>
      <View style={hs.weekFoot}>
        <Text style={hs.weekTotal}>
          {total} {total === 1 ? 'evento' : 'eventos'} esta semana
        </Text>
        <View style={{ flexDirection: 'row', gap: SPACE.md, flexWrap: 'wrap' }}>
          {counts.map(({ c, n }) => (
            <View key={c} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={[hs.dot, { backgroundColor: CATEGORIES[c].color }]} />
              <Text style={hs.weekCount}>
                {CATEGORIES[c].short} {n}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
}

const hs = StyleSheet.create({
  nextBody: { padding: SPACE.lg, gap: 6 },
  nextTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.sm },
  cd: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: SURFACE_2, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 4 },
  cdText: { ...LABEL_TEXT, fontSize: 11, color: INK },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' },
  nextKicker: { fontSize: 13, color: MUTED, marginTop: 4 },
  nextTitle: { fontSize: 24, fontWeight: '800', color: INK, letterSpacing: -0.4, lineHeight: 29 },
  nextMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  nextMetaText: { fontSize: 14, color: TEXT, flexShrink: 1 },
  conflictCount: { fontSize: 12, fontWeight: '800', color: 'var(--ms-warn-ink)', marginRight: 'auto' },
  conflictRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, paddingLeft: SPACE.lg },
  conflictMark: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  conflictTitle: { fontSize: 14, fontWeight: '700', color: INK, marginTop: 2 },
  conflictDetail: { fontSize: 12.5, color: MUTED, marginTop: 2, lineHeight: 17 },
  more: { fontSize: 13, color: MUTED, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.md },
  week: { flexDirection: 'row', padding: SPACE.sm, gap: 2 },
  weekDay: { flex: 1, alignItems: 'center', paddingVertical: SPACE.sm, borderRadius: 12, gap: 3, minHeight: 72 },
  weekWd: { ...LABEL_TEXT, fontSize: 10, color: LABEL },
  weekNum: { fontSize: 18, fontWeight: '800', color: INK },
  dots: { flexDirection: 'row', gap: 3, height: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  weekConflict: { width: 14, height: 3, borderRadius: 2, backgroundColor: ALERT, marginTop: 1 },
  weekFoot: { borderTopWidth: 1, borderTopColor: HAIRLINE, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, gap: 6 },
  weekTotal: { fontSize: 13, fontWeight: '600', color: TEXT },
  weekCount: { fontSize: 12, fontWeight: '700', color: MUTED },
});
