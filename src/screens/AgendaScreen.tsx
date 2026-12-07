import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import type { SportEvent } from '../model/types';
import { useEvents } from '../store/EventsContext';
import { usePlanning } from '../store/PlanningContext';
import { usePlanSettings, useTravel, useVouConflicts } from '../store/usePlan';
import { attendanceOf, departureTime, describeVouConflict } from '../utils/plan';
import { compareEvents, eventDay, isUpcoming, listable } from '../utils/events';
import { formatDayLong, formatDayMedium } from '../utils/time';
import { ACCENT, LABEL, MUTED, RADIUS, SPACE } from '../theme';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { EmptyState } from '../components/ui';
import { AlertLine, VejoRow, VouCard, vouSubline } from '../components/EventCard';
import { useEventSheet } from '../components/EventSheet';
import { SyncBanner, useNow } from '../components/SyncStatus';
import { useGo, useRootNav, type RootStackParamList } from '../navigation';

// Agenda: uma lista por dia. "Vou" em cartão (local · viagem a partir de
// casa), "Vejo" em linha compacta com "TV". Fontes sem eventos não aparecem
// porque não há nada delas na lista.

const MAX_DAYS = 60;

export default function AgendaScreen() {
  const { events, prefs, sources } = useEvents();
  const { today } = usePlanning();
  const go = useGo();
  const nav = useRootNav();
  const route = useRoute<RouteProp<RootStackParamList, 'Agenda'>>();
  const highlight = route.params?.highlight;
  const [flash, setFlash] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const s = usePlanSettings();
  const travel = useTravel();
  const conflicts = useVouConflicts();
  const tz = prefs.timezone;
  const now = useNow();
  const [openSheet, sheet] = useEventSheet();

  const groups = useMemo(() => {
    const m = new Map<string, SportEvent[]>();
    for (const e of events.filter((x) => listable(x) && isUpcoming(x, now, tz, today)).sort(compareEvents)) {
      const d = eventDay(e, tz);
      const list = m.get(d);
      if (list) list.push(e);
      else if (m.size < MAX_DAYS) m.set(d, [e]);
    }
    return [...m.entries()];
  }, [events, now, tz, today]);
  // Evento acabado de criar a partir da Agenda: rola até ele e destaca-o por
  // instantes. Se ficar fora da lista (já passou), diz para que dia ficou.
  useEffect(() => {
    if (!highlight) return;
    nav.setParams({ highlight: undefined });
    const inList = groups.some(([, list]) => list.some((e) => e.id === highlight));
    if (!inList) {
      const ev = events.find((e) => e.id === highlight);
      setNotice(ev ? `Evento guardado para ${formatDayLong(eventDay(ev, tz))}.` : 'Evento guardado.');
      const t = setTimeout(() => setNotice(null), 4000);
      return () => clearTimeout(t);
    }
    setFlash(highlight);
    const raf = requestAnimationFrame(() => {
      if (typeof document !== 'undefined') document.getElementById(`ev-${highlight}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    const t = setTimeout(() => setFlash(null), 2600);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [highlight]); // eslint-disable-line react-hooks/exhaustive-deps

  const addButton = (
    <Pressable onPress={() => go.newEvent()} style={as.add} accessibilityRole="button" accessibilityLabel="Novo evento" hitSlop={6}>
      <Icon name="plus" size={20} color="#FFFFFF" strokeWidth={2.5} />
    </Pressable>
  );

  const loading = !events.length && Object.values(sources).some((x) => !x.lastAttempt);

  return (
    <Screen title="Agenda" onBack={go.back} backLabel="Início" right={addButton}>
      <SyncBanner />
      {notice ? <Text style={as.notice}>{notice}</Text> : null}
      {!groups.length ? (
        <EmptyState label={loading ? 'A carregar…' : 'Sem eventos marcados'} detail={loading ? undefined : 'As fontes activas sincronizam sozinhas. Toque em + para criar um evento.'} icon="calendar" />
      ) : null}
      {groups.map(([day, list]) => (
        <View key={day} style={{ marginTop: SPACE.lg, gap: SPACE.sm }}>
          <View style={as.dayRow}>
            <Text style={as.day}>{formatDayMedium(day, today)}</Text>
            <Pressable onPress={() => go.newEvent(day)} style={as.dayAdd} accessibilityRole="button" accessibilityLabel={`Novo evento em ${formatDayLong(day)}`} hitSlop={10}>
              <Icon name="plus" size={15} color={LABEL} />
            </Pressable>
          </View>
          {conflicts.list
            .filter((c) => eventDay(c.a, tz) === day)
            .map((c) => (
              <AlertLine key={c.id} text={describeVouConflict(c)} />
            ))}
          {list.map((e) => {
            let row: React.ReactNode;
            if (attendanceOf(e, s) === 'vejo') row = <VejoRow ev={e} tz={tz} onPress={() => openSheet(e)} />;
            else {
              const dep = s.home ? departureTime(e, s.home, s, travel) : null;
              row = <VouCard ev={e} tz={tz} line2={vouSubline(e, dep?.leg ?? null)} alert={conflicts.ids.has(e.id)} onPress={() => openSheet(e)} />;
            }
            return (
              <View key={e.id} nativeID={`ev-${e.id}`} style={[as.item, flash === e.id && as.flash]}>
                {row}
              </View>
            );
          })}
        </View>
      ))}
      {sheet}
    </Screen>
  );
}

const as = StyleSheet.create({
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  day: { fontSize: 15, fontWeight: '600', color: MUTED },
  dayAdd: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', marginRight: -6, borderRadius: RADIUS.pill },
  add: { width: 36, height: 36, borderRadius: RADIUS.pill, backgroundColor: ACCENT, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  item: { borderRadius: RADIUS.md, outlineWidth: 2, outlineStyle: 'solid', outlineColor: 'transparent', outlineOffset: 2, transitionProperty: 'outline-color', transitionDuration: '600ms' } as any,
  flash: { outlineColor: ACCENT } as any,
  notice: { fontSize: 13, color: MUTED, marginTop: SPACE.sm },
});
