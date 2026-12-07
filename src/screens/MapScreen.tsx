import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SportEvent } from '../model/types';
import { usePlanning } from '../store/PlanningContext';
import { useEvents } from '../store/EventsContext';
import { usePlan, usePlanSettings, useVouConflicts } from '../store/usePlan';
import { describeVouConflict } from '../utils/plan';
import { eventDay, eventTime } from '../utils/events';
import { formatDayMedium, formatRangeSoft, timeInTz, weekendRange } from '../utils/time';
import { ACCENT, BG, HAIRLINE, INK, MUTED, RADIUS, SPACE, SURFACE } from '../theme';
import { RouteMap, routeData, type MapSpot } from '../components/RouteMap';
import { AlertLine, eventLine, legText, placeLabel } from '../components/EventCard';
import { TeamCrest } from '../components/Brand';
import { useEventSheet } from '../components/EventSheet';
import { Icon } from '../components/Icon';
import { useRootNav, type RootStackParamList } from '../navigation';

// Mapa em ecrã inteiro (abre a partir do Início). Só os "Vou" do período, a
// casa, a rota e, em baixo, o itinerário com as horas de saída e os conflitos.

export default function MapScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'Map'>>();
  const nav = useRootNav();
  const insets = useSafeAreaInsets();
  const { today } = usePlanning();
  const { prefs } = useEvents();
  const tz = prefs.timezone;
  const s = usePlanSettings();
  const conflicts = useVouConflicts();
  const wk = weekendRange(today);
  const start = route.params?.start ?? wk.start;
  const end = route.params?.end ?? wk.end;
  const days = usePlan(start, end);
  const data = useMemo(() => routeData(days, s.home, conflicts.ids), [days, s.home, conflicts.ids]);
  const [openSheet, sheet] = useEventSheet();
  const [expanded, setExpanded] = useState(true);
  const stops = days.flatMap((d) => d.stops);
  const inRange = (e: SportEvent) => {
    const d = eventDay(e, tz);
    return d >= start && d <= end;
  };
  const clashes = conflicts.list.filter((c) => inRange(c.a));

  const back = () => (nav.canGoBack() ? nav.goBack() : nav.navigate('Home'));
  const onSpot = (spot: MapSpot) => openSheet(spot.events[0]);

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <RouteMap data={data} home={s.home} onSpotPress={onSpot} padding={{ top: insets.top + 80, bottom: expanded ? 320 : 120, left: 48, right: 48 }} fitKey={String(expanded)} />
      <View style={[ms.top, { top: insets.top + SPACE.sm }]} pointerEvents="box-none">
        <Pressable onPress={back} style={ms.round} accessibilityRole="button" accessibilityLabel="Fechar o mapa">
          <Icon name="close" size={20} color={INK} />
        </Pressable>
        <View style={ms.titlePill}>
          <Text style={ms.title}>{start === wk.start && end === wk.end ? 'Este fim-de-semana' : formatRangeSoft(start, end)}</Text>
        </View>
      </View>

      <View style={[ms.panel, { paddingBottom: insets.bottom + SPACE.md }]}>
        <Pressable onPress={() => setExpanded((x) => !x)} style={ms.grab} accessibilityRole="button" accessibilityLabel={expanded ? 'Recolher' : 'Expandir'}>
          <View style={ms.grabBar} />
        </Pressable>
        {!stops.length ? (
          <Text style={ms.muted}>Sem jogos marcados com "Vou" neste período.</Text>
        ) : (
          <>
            <Text style={ms.summary}>
              {stops.length} {stops.length === 1 ? 'jogo' : 'jogos'}
              {clashes.length ? '' : ' · tudo encaixa'}
            </Text>
            {expanded ? (
              <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ gap: SPACE.xs }}>
                {clashes.map((c) => (
                  <AlertLine key={c.id} text={describeVouConflict(c)} />
                ))}
                {days
                  .filter((d) => d.stops.length)
                  .map((d) => (
                    <View key={d.day} style={{ marginTop: SPACE.sm }}>
                      <Text style={ms.day}>{formatDayMedium(d.day, today)}</Text>
                      {d.stops.map((stop) => (
                        <View key={stop.ev.id}>
                          {stop.leave && stop.leg ? (
                            <Text style={ms.leave}>
                              {timeInTz(stop.leave, tz)} {stop.from === 'prev' ? 'seguir directo' : 'sair de casa'} · {legText(stop.leg)}
                            </Text>
                          ) : null}
                          <Pressable onPress={() => openSheet(stop.ev)} style={ms.row} accessibilityRole="button">
                            <Text style={ms.time}>{eventTime(stop.ev, tz) ?? '—'}</Text>
                            {stop.ev.kind === 'match' && stop.ev.opponent && stop.ev.category !== 'other' ? (
                              <TeamCrest name={stop.ev.opponent} size={24} outline />
                            ) : null}
                            <View style={{ flex: 1 }}>
                              <Text style={ms.line1} numberOfLines={1}>
                                {eventLine(stop.ev)}
                              </Text>
                              <Text style={ms.muted} numberOfLines={1}>
                                {placeLabel(stop.ev) ?? 'Local por confirmar'}
                              </Text>
                            </View>
                            <Icon name="chevron-right" size={16} color={MUTED} />
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  ))}
                {!s.home ? <Text style={[ms.muted, { marginTop: SPACE.sm }]}>Defina a casa nas Definições para ver a hora de saída.</Text> : null}
              </ScrollView>
            ) : null}
          </>
        )}
      </View>
      {sheet}
    </View>
  );
}

const ms = StyleSheet.create({
  top: { position: 'absolute', left: SPACE.lg, right: SPACE.lg, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: SURFACE, alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.18)' } as any,
  titlePill: { backgroundColor: SURFACE, borderRadius: 999, paddingHorizontal: 14, height: 40, justifyContent: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.18)' } as any,
  title: { fontSize: 15, fontWeight: '600', color: INK },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: SURFACE, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, paddingHorizontal: SPACE.lg, borderTopWidth: StyleSheet.hairlineWidth, borderColor: HAIRLINE, boxShadow: '0 -4px 18px rgba(0,0,0,0.12)' } as any,
  grab: { alignItems: 'center', paddingVertical: 10 },
  grabBar: { width: 36, height: 5, borderRadius: 3, backgroundColor: HAIRLINE },
  summary: { fontSize: 17, fontWeight: '600', color: INK, marginBottom: SPACE.xs },
  day: { fontSize: 13, fontWeight: '600', color: MUTED, marginBottom: 2 },
  leave: { fontSize: 13, color: ACCENT, paddingLeft: 52, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, minHeight: 48 },
  time: { width: 44, fontSize: 15, fontWeight: '600', color: INK, fontVariant: ['tabular-nums'] },
  line1: { fontSize: 15, color: INK },
  muted: { fontSize: 13, color: MUTED },
});
