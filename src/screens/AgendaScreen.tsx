import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SportEvent } from '../model/types';
import { useEvents } from '../store/EventsContext';
import { usePlanning } from '../store/PlanningContext';
import { usePlanSettings, useTravel, useVouConflicts } from '../store/usePlan';
import { attendanceOf, departureTime, describeVouConflict } from '../utils/plan';
import { compareEvents, eventDay, isUpcoming, listable } from '../utils/events';
import { formatDayMedium } from '../utils/time';
import { MUTED, SPACE } from '../theme';
import { Screen } from '../components/Screen';
import { EmptyState } from '../components/ui';
import { AlertLine, VejoRow, VouCard, vouSubline } from '../components/EventCard';
import { useEventSheet } from '../components/EventSheet';
import { SyncBanner, useNow } from '../components/SyncStatus';
import { useGo } from '../navigation';

// Agenda: uma lista por dia. "Vou" em cartão (local · viagem a partir de
// casa), "Vejo" em linha compacta com "TV". Fontes sem eventos não aparecem
// porque não há nada delas na lista.

const MAX_DAYS = 60;

export default function AgendaScreen() {
  const { events, prefs, sources } = useEvents();
  const { today } = usePlanning();
  const go = useGo();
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
  const loading = !events.length && Object.values(sources).some((x) => !x.lastAttempt);

  return (
    <Screen title="Agenda" onBack={go.back} backLabel="Início">
      <SyncBanner />
      {!groups.length ? (
        <EmptyState label={loading ? 'A carregar…' : 'Sem eventos marcados'} detail={loading ? undefined : 'As fontes activas sincronizam sozinhas. Eventos manuais em Definições.'} icon="calendar" />
      ) : null}
      {groups.map(([day, list]) => (
        <View key={day} style={{ marginTop: SPACE.lg, gap: SPACE.sm }}>
          <Text style={as.day}>{formatDayMedium(day, today)}</Text>
          {conflicts.list
            .filter((c) => eventDay(c.a, tz) === day)
            .map((c) => (
              <AlertLine key={c.id} text={describeVouConflict(c)} />
            ))}
          {list.map((e) => {
            if (attendanceOf(e, s) === 'vejo') return <VejoRow key={e.id} ev={e} tz={tz} onPress={() => openSheet(e)} />;
            const dep = s.home ? departureTime(e, s.home, s, travel) : null;
            return <VouCard key={e.id} ev={e} tz={tz} line2={vouSubline(e, dep?.leg ?? null)} alert={conflicts.ids.has(e.id)} onPress={() => openSheet(e)} />;
          })}
        </View>
      ))}
      {sheet}
    </Screen>
  );
}

const as = StyleSheet.create({
  day: { fontSize: 15, fontWeight: '600', color: MUTED },
});
