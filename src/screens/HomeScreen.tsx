import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SportEvent } from '../model/types';
import { useEvents } from '../store/EventsContext';
import { usePlanning } from '../store/PlanningContext';
import { usePlan, usePlanSettings, useTravel, useVouConflicts } from '../store/usePlan';
import { attendanceOf, departureTime, describeVouConflict, placeShort, planEnd, type PlanDay } from '../utils/plan';
import { compareEvents, eventDay, eventTime, isUpcoming, listable } from '../utils/events';
import { formatDayMedium, formatRangeSoft, timeInTz, weekendRange } from '../utils/time';
import { ACCENT, ALERT, INK, MUTED, RADIUS, SPACE, SURFACE_2 } from '../theme';
import { Screen } from '../components/Screen';
import { EmptyState } from '../components/ui';
import { AlertLine, eventLine, legText, placeLabel, VejoRow, VouCard, vouSubline } from '../components/EventCard';
import { useEventSheet } from '../components/EventSheet';
import { RouteMap, routeData } from '../components/RouteMap';
import { SyncBanner, useNow } from '../components/SyncStatus';
import { Icon } from '../components/Icon';
import { useGo } from '../navigation';

// Início: "onde tenho de estar e o que quero ver este fim-de-semana?".
// Só o itinerário dos "Vou" (com a hora de saída), um mini-mapa com a rota
// e uma linha "Na TV" com os "Vejo". Mais nada.

export default function HomeScreen() {
  const { events, sources, prefs } = useEvents();
  const { today } = usePlanning();
  const s = usePlanSettings();
  const travel = useTravel();
  const tz = prefs.timezone;
  const now = useNow();
  const go = useGo();
  const conflicts = useVouConflicts();
  const [openSheet, sheet] = useEventSheet();

  const wk = weekendRange(today);
  const days = usePlan(wk.start, wk.end);
  const inWeekend = (e: SportEvent) => {
    const d = eventDay(e, tz);
    return d >= wk.start && d <= wk.end;
  };
  const weekendConflicts = conflicts.list.filter((c) => inWeekend(c.a));
  const vouCount = days.reduce((n, d) => n + d.stops.length, 0);
  const watch = days.flatMap((d) => d.watch);

  const upcoming = useMemo(() => events.filter((e) => listable(e) && isUpcoming(e, now, tz, today)).sort(compareEvents), [events, now, tz, today]);
  const nextVou = vouCount ? null : upcoming.find((e) => attendanceOf(e, s) === 'vou' && e.status !== 'cancelled' && !inWeekend(e));
  const nextWatch = watch.length ? null : upcoming.find((e) => attendanceOf(e, s) === 'vejo' && eventDay(e, tz) > wk.end && e.status !== 'cancelled');

  const route = useMemo(() => routeData(days, s.home, conflicts.ids), [days, s.home, conflicts.ids]);
  const loading = !events.length && Object.values(sources).some((x) => !x.lastAttempt);

  const status = weekendConflicts.length ? (
    <View style={hs.status}>
      <View style={[hs.dot, { backgroundColor: ALERT }]} />
      <Text style={[hs.statusText, { color: ALERT }]}>
        {weekendConflicts.length} {weekendConflicts.length === 1 ? 'conflito' : 'conflitos'}
      </Text>
    </View>
  ) : vouCount ? (
    <View style={hs.status}>
      <Icon name="check" size={16} color={MUTED} />
      <Text style={hs.statusText}>Tudo encaixa</Text>
    </View>
  ) : (
    <Text style={[hs.statusText, { marginTop: 4 }]}>Nada marcado</Text>
  );

  return (
    <Screen title="Este fim-de-semana" subtitle={formatRangeSoft(wk.start, wk.end)}>
      <SyncBanner />
      {status}

      {loading ? (
        <EmptyState label="A carregar…" icon="calendar" />
      ) : vouCount ? (
        <View style={{ marginTop: SPACE.sm }}>
          {!s.home ? (
            <Pressable onPress={() => go.tab('Settings')} style={hs.homeHint} accessibilityRole="button">
              <Icon name="home" size={16} color={ACCENT} />
              <Text style={hs.homeHintText}>Definir a casa para ver a hora de saída</Text>
            </Pressable>
          ) : null}
          {days.map((d) => (
            <Itinerary key={d.day} d={d} tz={tz} today={today} conflicts={weekendConflicts} onOpen={openSheet} />
          ))}
        </View>
      ) : nextVou ? (
        <View style={{ marginTop: SPACE.lg, gap: SPACE.sm }}>
          <Text style={hs.day}>Próximo compromisso</Text>
          <NextVou ev={nextVou} tz={tz} today={today} onOpen={openSheet} leaveText={s.home ? departureLine(nextVou) : null} />
        </View>
      ) : null}

      {route.spots.length ? (
        <Pressable onPress={() => go.map({ start: wk.start, end: wk.end })} style={hs.mini} accessibilityRole="button" accessibilityLabel="Abrir o mapa">
          <RouteMap data={route} home={s.home} interactive={false} small padding={36} />
          <View style={hs.miniOpen} pointerEvents="none">
            <Icon name="map" size={14} color={INK} />
            <Text style={hs.miniOpenText}>Mapa</Text>
          </View>
        </Pressable>
      ) : null}

      <View style={hs.tvHead}>
        <Text style={hs.tvTitle}>Na TV</Text>
        {!watch.length ? <Text style={hs.muted}>Nada este fim-de-semana</Text> : null}
      </View>
      {watch.map((e) => (
        <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={hs.tvDay}>{formatDayMedium(eventDay(e, tz)).slice(0, 3)}</Text>
          <View style={{ flex: 1 }}>
            <VejoRow ev={e} tz={tz} onPress={() => openSheet(e)} />
          </View>
        </View>
      ))}
      {nextWatch ? (
        <Pressable onPress={() => openSheet(nextWatch)} accessibilityRole="button">
          <Text style={hs.nextWatch}>
            A seguir: {formatDayMedium(eventDay(nextWatch, tz), today)} {eventTime(nextWatch, tz) ?? ''} · {eventLine(nextWatch)}
          </Text>
        </Pressable>
      ) : null}
      {sheet}
    </Screen>
  );

  function departureLine(ev: SportEvent): string | null {
    if (!s.home) return null;
    const dep = departureTime(ev, s.home, s, travel);
    return dep ? `Sair ${timeInTz(dep.leave, tz)} · ${legText(dep.leg)}` : null;
  }
}

function Itinerary({ d, tz, today, conflicts, onOpen }: { d: PlanDay; tz: string; today: string; conflicts: ReturnType<typeof useVouConflicts>['list']; onOpen: (e: SportEvent) => void }) {
  const s = usePlanSettings();
  return (
    <View style={{ marginTop: SPACE.lg }}>
      <Text style={hs.day}>{formatDayMedium(d.day, today)}</Text>
      {!d.stops.length ? <Text style={[hs.muted, { paddingLeft: 56, marginTop: SPACE.xs }]}>Livre</Text> : null}
      {d.stops.map((stop) => {
        const ev = stop.ev;
        const clash = conflicts.find((c) => c.b.id === ev.id);
        const who = ev.category === 'tomas' || ev.category === 'vasco' ? ev.category === 'tomas' ? 'Tomás' : 'Vasco' : null;
        const place = placeLabel(ev);
        const line1 = who ? `${who}, ${placeShort(ev)}` : eventLine(ev);
        const end = timeInTz(planEnd(ev, s), tz);
        const line2 = who ? [eventLine(ev), place ? `termina ${end}` : null].filter(Boolean).join(' · ') : vouSubline(ev, null);
        return (
          <View key={ev.id}>
            {clash ? (
              <View style={hs.stepRow}>
                <Text style={hs.stepTime} />
                <View style={{ flex: 1, paddingBottom: SPACE.sm }}>
                  <AlertLine text={describeVouConflict(clash)} />
                </View>
              </View>
            ) : stop.leave && stop.leg ? (
              <View style={hs.stepRow}>
                <Text style={hs.stepTime}>{timeInTz(stop.leave, tz)}</Text>
                <Text style={[hs.muted, { flex: 1, paddingBottom: SPACE.sm }]}>
                  {stop.from === 'prev' ? 'Seguir directo' : 'Sair de casa'}
                  {stop.leg.min > 0 ? ` · ${legText(stop.leg)}` : ''}
                </Text>
              </View>
            ) : null}
            <View style={hs.stepRow}>
              <Text style={[hs.stepTime, { paddingTop: 20 }]}>{eventTime(ev, tz) ?? '—'}</Text>
              <View style={{ flex: 1, marginBottom: SPACE.sm }}>
                <VouCard ev={ev} tz={tz} showTime={false} line1={line1} line2={line2} avatar={34} alert={!!clash || conflicts.some((c) => c.a.id === ev.id)} onPress={() => onOpen(ev)} />
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function NextVou({ ev, tz, today, onOpen, leaveText }: { ev: SportEvent; tz: string; today: string; onOpen: (e: SportEvent) => void; leaveText: string | null }) {
  return (
    <View style={{ gap: SPACE.xs }}>
      <Text style={hs.muted}>
        {formatDayMedium(eventDay(ev, tz), today)}
        {leaveText ? ` · ${leaveText}` : ''}
      </Text>
      <VouCard ev={ev} tz={tz} line2={vouSubline(ev, null)} onPress={() => onOpen(ev)} />
    </View>
  );
}

const hs = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginTop: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 15, fontWeight: '600', color: MUTED },
  day: { fontSize: 15, fontWeight: '600', color: MUTED, marginBottom: SPACE.sm },
  muted: { fontSize: 15, color: MUTED },
  stepRow: { flexDirection: 'row', gap: SPACE.md, alignItems: 'flex-start' },
  stepTime: { width: 44, textAlign: 'right', fontSize: 15, color: MUTED, fontVariant: ['tabular-nums'] },
  homeHint: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, backgroundColor: SURFACE_2, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, minHeight: 44, marginTop: SPACE.md },
  homeHintText: { fontSize: 15, color: ACCENT, flex: 1 },
  mini: { height: 178, borderRadius: 16, overflow: 'hidden', marginTop: SPACE.lg, backgroundColor: SURFACE_2 },
  miniOpen: { position: 'absolute', right: 10, top: 10, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'var(--ms-surface)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 } as any,
  miniOpenText: { fontSize: 13, color: INK },
  tvHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: SPACE.lg, marginBottom: SPACE.xs, paddingHorizontal: 2 },
  tvTitle: { fontSize: 15, fontWeight: '600', color: INK },
  tvDay: { width: 32, fontSize: 13, color: MUTED },
  nextWatch: { fontSize: 13, color: MUTED, textAlign: 'right', paddingHorizontal: 2, marginTop: 2 },
});
