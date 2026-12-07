import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SportEvent } from '../model/types';
import { useEvents } from '../store/EventsContext';
import { usePlanSettings, useTravel } from '../store/usePlan';
import { attendanceOf, departureTime, type Attendance } from '../utils/plan';
import { eventDay, eventTime } from '../utils/events';
import { formatDayMedium, timeInTz } from '../utils/time';
import { INK, MUTED, SPACE } from '../theme';
import { useGo } from '../navigation';
import { Button, Segmented, Sheet } from './ui';
import { Avatar, OpponentBadge } from './Brand';
import { eventLine, legText, placeLabel, statusText } from './EventCard';

export const ATTENDANCE_OPTIONS: { value: Attendance; label: string }[] = [
  { value: 'vou', label: 'Vou' },
  { value: 'vejo', label: 'Vejo' },
];

/** Vou/Vejo de um evento, gravado no dispositivo. */
export function AttendanceSwitch({ ev }: { ev: SportEvent }) {
  const { setAttendance } = useEvents();
  const s = usePlanSettings();
  return <Segmented options={ATTENDANCE_OPTIONS} value={attendanceOf(ev, s)} onChange={(v) => setAttendance(ev, v)} />;
}

/** "Sair 14:30 de casa · 25 min" para um Vou com casa e local conhecidos. */
export function useDepartureLine(ev: SportEvent | null): string | null {
  const s = usePlanSettings();
  const travel = useTravel();
  const { prefs } = useEvents();
  if (!ev || attendanceOf(ev, s) !== 'vou') return null;
  if (!placeLabel(ev)) return 'Local por confirmar';
  if (!s.home) return 'Defina a casa nas Definições para ver a hora de saída';
  const dep = departureTime(ev, s.home, s, travel);
  if (!dep) return null;
  return `Sair ${timeInTz(dep.leave, prefs.timezone)} de casa · ${legText(dep.leg)}`;
}

/** Folha rápida de um evento: resumo, Vou/Vejo e "Ver detalhe". */
export function useEventSheet(): [(ev: SportEvent) => void, React.ReactNode] {
  const [ev, setEv] = useState<SportEvent | null>(null);
  const open = useCallback((e: SportEvent) => setEv(e), []);
  const node = <EventSheet ev={ev} onClose={() => setEv(null)} />;
  return [open, node];
}

function EventSheet({ ev, onClose }: { ev: SportEvent | null; onClose: () => void }) {
  const { prefs, byId } = useEvents();
  const go = useGo();
  // Acompanha a versão mais recente (ex.: depois de mudar Vou/Vejo).
  const cur = ev ? (byId.get(ev.id) ?? ev) : null;
  const departure = useDepartureLine(cur);
  const tz = prefs.timezone;
  if (!cur) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;
  const time = eventTime(cur, tz);
  const status = statusText(cur);
  const meta = [formatDayMedium(eventDay(cur, tz)), time ?? 'hora a definir', status].filter(Boolean).join(' · ');
  return (
    <Sheet visible onClose={onClose}>
      <View style={{ gap: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: SPACE.sm }}>
        <View style={es.head}>
          <View>
            <Avatar category={cur.category} sport={cur.sport} size={44} />
            <OpponentBadge ev={cur} size={24} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={es.title} numberOfLines={2}>
              {eventLine(cur)}
            </Text>
            <Text style={es.meta}>{meta}</Text>
          </View>
        </View>
        <View style={{ gap: 4 }}>
          <Text style={es.line}>{placeLabel(cur) ?? 'Local por confirmar'}</Text>
          {cur.competition ? <Text style={es.small}>{cur.competition}</Text> : null}
          {departure && placeLabel(cur) ? <Text style={es.small}>{departure}</Text> : null}
        </View>
        <AttendanceSwitch ev={cur} />
        <Button
          label="Ver detalhe"
          kind="secondary"
          onPress={() => {
            onClose();
            go.event(cur.id);
          }}
        />
      </View>
    </Sheet>
  );
}

const es = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  title: { fontSize: 17, fontWeight: '600', color: INK },
  meta: { fontSize: 15, color: MUTED, marginTop: 2 },
  line: { fontSize: 15, color: INK },
  small: { fontSize: 13, color: MUTED },
});
