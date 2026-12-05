import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SportEvent } from '../model/types';
import { CATEGORIES, CATEGORY_ORDER, F1_SESSIONS } from '../model/categories';
import { usePlanning, type CalendarView } from '../store/PlanningContext';
import { useConflicts, useSelection } from '../store/useSelection';
import { useEvents } from '../store/EventsContext';
import { eventDay, eventTime } from '../utils/events';
import { groupByDay, matchesFilters, selectEvents } from '../utils/select';
import {
  addDays,
  addMonths,
  daysBetween,
  eachDay,
  endOfMonth,
  formatDayLong,
  formatMonthYear,
  formatRange,
  startOfMonth,
  startOfWeek,
  timeInTz,
  WEEKDAYS_SHORT,
  weekdayOf,
  zonedParts,
} from '../utils/time';
import { ACCENT, ACCENT_INK, ALERT, HAIRLINE, INK, LABEL, LABEL_TEXT, MUTED, RADIUS, SPACE, SURFACE, SURFACE_2, TEXT, tint } from '../theme';
import { Screen } from '../components/Screen';
import { Button, Card, EmptyState, IconButton, Segmented } from '../components/ui';
import { DayList, eventHeadline } from '../components/EventCard';
import { FilterBar, RangeSummary } from '../components/FilterBar';
import { SyncBanner } from '../components/SyncStatus';
import { Icon } from '../components/Icon';
import { useGo } from '../navigation';

const VIEWS: { value: CalendarView; label: string }[] = [
  { value: 'month', label: 'Mês' },
  { value: 'week', label: 'Semana' },
  { value: 'day', label: 'Dia' },
  { value: 'list', label: 'Lista' },
];

// Semana começa à segunda (convenção portuguesa).
const WD_ORDER = [1, 2, 3, 4, 5, 6, 0];

export default function CalendarScreen() {
  const p = usePlanning();
  const go = useGo();
  const { events } = useEvents();
  const { selected, tz } = useSelection();
  const conflicts = useConflicts();
  const [rangeMode, setRangeMode] = useState(false);
  const [pendingStart, setPendingStart] = useState<string | null>(null);

  // Eventos filtrados (sem período) para os indicadores da grelha.
  const filteredAll = useMemo(() => events.filter((e) => e.kind !== 'gp' && matchesFilters(e, p.filters)), [events, p.filters]);
  const byDay = useMemo(() => {
    const m = new Map<string, SportEvent[]>();
    for (const e of filteredAll) {
      const d = eventDay(e, tz);
      const l = m.get(d);
      if (l) l.push(e);
      else m.set(d, [e]);
    }
    return m;
  }, [filteredAll, tz]);

  const setView = (v: CalendarView) => {
    p.setView(v);
    setRangeMode(false);
    setPendingStart(null);
    const f = p.focus;
    if (v === 'month') p.setPeriod({ start: startOfMonth(f), end: endOfMonth(f) }, 'month', f);
    if (v === 'week') {
      const s = startOfWeek(f);
      p.setPeriod({ start: s, end: addDays(s, 6) }, 'custom', f);
    }
    if (v === 'day') p.selectDay(p.range.start === p.range.end ? p.range.start : f);
  };

  const shift = (dir: 1 | -1) => {
    const f = p.focus;
    if (p.view === 'month') {
      const m = addMonths(startOfMonth(f), dir);
      p.setPeriod({ start: m, end: endOfMonth(m) }, 'month', m);
    } else if (p.view === 'week') {
      const s = addDays(startOfWeek(f), 7 * dir);
      p.setPeriod({ start: s, end: addDays(s, 6) }, 'custom', s);
    } else if (p.view === 'day') {
      p.selectDay(addDays(p.range.start, dir));
    } else {
      const len = daysBetween(p.range.start, p.range.end) + 1;
      p.setPeriod({ start: addDays(p.range.start, len * dir), end: addDays(p.range.end, len * dir) }, 'custom');
    }
  };

  const goToday = () => {
    if (p.view === 'month') p.setPeriod({ start: startOfMonth(p.today), end: endOfMonth(p.today) }, 'month', p.today);
    else if (p.view === 'week') {
      const s = startOfWeek(p.today);
      p.setPeriod({ start: s, end: addDays(s, 6) }, 'week', p.today);
    } else if (p.view === 'day') p.selectDay(p.today);
    else p.setPreset('next30');
  };

  const onDay = (d: string) => {
    if (rangeMode) {
      if (!pendingStart) {
        setPendingStart(d);
        p.setRange({ start: d, end: d });
      } else {
        p.setRange({ start: pendingStart, end: d });
        setPendingStart(null);
        setRangeMode(false);
      }
      return;
    }
    p.selectDay(d);
  };

  const navTitle =
    p.view === 'month'
      ? formatMonthYear(p.focus)
      : p.view === 'week'
        ? formatRange(startOfWeek(p.focus), addDays(startOfWeek(p.focus), 6))
        : p.view === 'day'
          ? formatDayLong(p.range.start)
          : formatRange(p.range.start, p.range.end);

  const groups = groupByDay(selected, tz);

  return (
    <Screen
      title="Calendário"
      padded={false}
      right={
        <>
          <IconButton name="map" label="Ver no mapa" onPress={() => go.tab('Map')} />
          <IconButton name="plus" label="Novo evento" onPress={() => go.newEvent(p.range.start === p.range.end ? p.range.start : undefined)} color={ACCENT} />
        </>
      }
      header={
        <View style={{ gap: SPACE.md, paddingBottom: SPACE.md }}>
          <View style={{ paddingHorizontal: SPACE.lg }}>
            <Segmented options={VIEWS} value={p.view} onChange={setView} />
          </View>
          <FilterBar showPresets={p.view === 'list'} />
        </View>
      }
    >
      <View style={{ paddingHorizontal: SPACE.lg }}>
        <SyncBanner />
        <View style={cs.nav}>
          <IconButton name="chevron-left" label="Anterior" onPress={() => shift(-1)} />
          <Pressable onPress={goToday} style={{ flex: 1, alignItems: 'center' }} accessibilityRole="button" accessibilityLabel="Ir para hoje">
            <Text style={cs.navTitle}>{navTitle}</Text>
            <Text style={cs.navToday}>Hoje</Text>
          </Pressable>
          <IconButton name="chevron-right" label="Seguinte" onPress={() => shift(1)} />
        </View>

        {p.view === 'month' ? (
          <>
            <MonthGrid focus={p.focus} today={p.today} byDay={byDay} range={p.range} conflictIds={conflicts.ids} onDay={onDay} />
            <View style={cs.rangeRow}>
              <Pressable
                onPress={() => {
                  setRangeMode((m) => !m);
                  setPendingStart(null);
                }}
                style={[cs.rangeBtn, rangeMode && { backgroundColor: tint(ACCENT, 14), borderColor: tint(ACCENT, 60) }]}
                accessibilityRole="button"
              >
                <Icon name="calendar" size={15} color={rangeMode ? ACCENT : MUTED} />
                <Text style={[cs.rangeBtnText, rangeMode && { color: ACCENT }]}>
                  {rangeMode ? (pendingStart ? 'Toque no último dia' : 'Toque no primeiro dia') : 'Seleccionar período'}
                </Text>
              </Pressable>
            </View>
          </>
        ) : null}
        {p.view === 'week' ? <WeekGrid start={startOfWeek(p.focus)} today={p.today} byDay={byDay} range={p.range} conflictIds={conflicts.ids} onDay={(d) => { p.selectDay(d); }} /> : null}
        {p.view === 'day' ? <DayTimeline day={p.range.start} events={selected} tz={tz} onOpen={go.event} conflictIds={conflicts.ids} selectedId={p.selectedEventId} /> : null}
      </View>

      <View style={{ paddingHorizontal: SPACE.lg, marginTop: SPACE.lg }}>
        {p.view !== 'day' ? (
          <View style={cs.agendaHead}>
            <RangeSummary count={selected.length} />
            <Button label="Mapa" icon="map" kind="secondary" onPress={() => go.tab('Map')} style={{ minHeight: 40 }} />
          </View>
        ) : null}
        {p.view !== 'day' ? (
          groups.length ? (
            <DayList groups={groups} tz={tz} today={p.today} onOpen={go.event} conflictIds={conflicts.ids} selectedId={p.selectedEventId} />
          ) : (
            <Card>
              <EmptyState label="Sem eventos neste período" detail="Ajuste os filtros ou escolha outro período." icon="calendar" />
            </Card>
          )
        ) : null}
      </View>
    </Screen>
  );
}

function DayCell({
  d,
  inMonth,
  today,
  list,
  inRange,
  edge,
  conflict,
  onPress,
  roundL,
  roundR,
}: {
  d: string;
  inMonth: boolean;
  today: string;
  list: SportEvent[];
  inRange: boolean;
  edge: boolean;
  conflict: boolean;
  onPress: () => void;
  roundL?: boolean;
  roundR?: boolean;
}) {
  const cats = CATEGORY_ORDER.filter((c) => list.some((e) => e.category === c));
  const isToday = d === today;
  // A faixa do período é contínua: só arredonda nas pontas e nos limites da linha.
  const band = inRange
    ? [cs.cellRange, roundL && { borderTopLeftRadius: 10, borderBottomLeftRadius: 10 }, roundR && { borderTopRightRadius: 10, borderBottomRightRadius: 10 }]
    : null;
  return (
    <Pressable onPress={onPress} style={[cs.cell, band]} accessibilityRole="button" accessibilityLabel={`${formatDayLong(d)}, ${list.length} eventos`}>
      <View style={[cs.num, isToday && cs.numToday, edge && cs.numEdge]}>
        <Text style={[cs.numText, !inMonth && { color: LABEL }, isToday && { color: ACCENT }, edge && { color: ACCENT_INK }]}>{Number(d.slice(8))}</Text>
      </View>
      <View style={cs.cellDots}>
        {cats.slice(0, 3).map((c) => (
          <View key={c} style={[cs.cellDot, { backgroundColor: CATEGORIES[c].color, opacity: inMonth ? 1 : 0.4 }]} />
        ))}
      </View>
      <Text style={cs.cellMore}>{list.length > 1 ? list.length : ' '}</Text>
      {conflict ? <View style={cs.cellConflict} /> : <View style={{ height: 3 }} />}
    </Pressable>
  );
}

function MonthGrid({
  focus,
  today,
  byDay,
  range,
  conflictIds,
  onDay,
}: {
  focus: string;
  today: string;
  byDay: Map<string, SportEvent[]>;
  range: { start: string; end: string };
  conflictIds: Set<string>;
  onDay: (d: string) => void;
}) {
  const first = startOfMonth(focus);
  const last = endOfMonth(focus);
  const gridStart = startOfWeek(first);
  const gridEnd = addDays(startOfWeek(last), 6);
  const days = eachDay(gridStart, gridEnd);
  const month = focus.slice(0, 7);
  const rangeIsMonth = range.start === first && range.end === last;
  return (
    <Card padded={false} style={{ padding: SPACE.sm }}>
      <View style={cs.wdRow}>
        {WD_ORDER.map((w) => (
          <Text key={w} style={cs.wd}>
            {WEEKDAYS_SHORT[w]}
          </Text>
        ))}
      </View>
      <View style={cs.grid}>
        {days.map((d, i) => {
          const list = byDay.get(d) ?? [];
          const inR = !rangeIsMonth && d >= range.start && d <= range.end;
          return (
            <DayCell
              key={d}
              d={d}
              roundL={d === range.start || i % 7 === 0}
              roundR={d === range.end || i % 7 === 6}
              inMonth={d.slice(0, 7) === month}
              today={today}
              list={list}
              inRange={inR}
              edge={inR && (d === range.start || d === range.end)}
              conflict={list.some((e) => conflictIds.has(e.id))}
              onPress={() => onDay(d)}
            />
          );
        })}
      </View>
    </Card>
  );
}

function WeekGrid({
  start,
  today,
  byDay,
  range,
  conflictIds,
  onDay,
}: {
  start: string;
  today: string;
  byDay: Map<string, SportEvent[]>;
  range: { start: string; end: string };
  conflictIds: Set<string>;
  onDay: (d: string) => void;
}) {
  const days = eachDay(start, addDays(start, 6));
  const wholeWeek = range.start === start && range.end === days[6];
  return (
    <Card padded={false} style={{ padding: SPACE.sm }}>
      <View style={cs.wdRow}>
        {days.map((d) => (
          <Text key={d} style={cs.wd}>
            {WEEKDAYS_SHORT[weekdayOf(d)]}
          </Text>
        ))}
      </View>
      <View style={cs.grid}>
        {days.map((d) => {
          const list = byDay.get(d) ?? [];
          const inR = !wholeWeek && d >= range.start && d <= range.end;
          return (
            <DayCell key={d} d={d} inMonth today={today} list={list} inRange={inR} edge={inR} conflict={list.some((e) => conflictIds.has(e.id))} onPress={() => onDay(d)} />
          );
        })}
      </View>
    </Card>
  );
}

// ── Vista de dia: linha do tempo com colunas para sobreposições ─────────────

const HOUR_H = 56;

interface Placed {
  ev: SportEvent;
  top: number;
  height: number;
  col: number;
  cols: number;
}

function layoutDay(events: SportEvent[], day: string, tz: string, fromHour: number): Placed[] {
  const minutesOf = (iso: string) => {
    const z = zonedParts(new Date(iso), tz);
    const k = `${z.year}-${String(z.month).padStart(2, '0')}-${String(z.day).padStart(2, '0')}`;
    if (k < day) return 0;
    if (k > day) return 24 * 60;
    return z.hour * 60 + z.minute;
  };
  const items = events
    .map((ev) => {
      const s = minutesOf(ev.start);
      const e = Math.max(s + 30, ev.end ? minutesOf(ev.end) : s + 60);
      return { ev, s, e };
    })
    .sort((a, b) => a.s - b.s || b.e - a.e);
  const out: Placed[] = [];
  let cluster: { ev: SportEvent; s: number; e: number; col: number }[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const cols = Math.max(1, ...cluster.map((c) => c.col + 1));
    for (const c of cluster) out.push({ ev: c.ev, top: ((c.s - fromHour * 60) / 60) * HOUR_H, height: Math.max(26, ((c.e - c.s) / 60) * HOUR_H - 2), col: c.col, cols });
    cluster = [];
  };
  for (const it of items) {
    if (cluster.length && it.s >= clusterEnd) flush();
    const used = new Set(cluster.filter((c) => c.e > it.s).map((c) => c.col));
    let col = 0;
    while (used.has(col)) col++;
    cluster.push({ ...it, col });
    clusterEnd = Math.max(clusterEnd, it.e);
  }
  if (cluster.length) flush();
  return out;
}

function DayTimeline({
  day,
  events,
  tz,
  onOpen,
  conflictIds,
  selectedId,
}: {
  day: string;
  events: SportEvent[];
  tz: string;
  onOpen: (id: string) => void;
  conflictIds: Set<string>;
  selectedId: string | null;
}) {
  const timed = events.filter((e) => !e.timeTbc && eventDay(e, tz) === day);
  const tbc = events.filter((e) => e.timeTbc || eventDay(e, tz) !== day);
  const hours = timed.map((e) => zonedParts(new Date(e.start), tz).hour);
  const from = Math.max(0, Math.min(9, ...hours) - (hours.length ? 1 : 0));
  const to = Math.min(24, Math.max(22, ...hours.map((h) => h + 3)));
  const placed = layoutDay(timed, day, tz, from);
  const [width, setWidth] = useState(0);
  if (!events.length) {
    return (
      <Card>
        <EmptyState label="Dia livre" detail="Sem eventos para os filtros activos." icon="calendar" />
      </Card>
    );
  }
  return (
    <View style={{ gap: SPACE.md }}>
      {tbc.length ? (
        <Card padded={false} style={{ padding: SPACE.md, gap: SPACE.sm }}>
          <Text style={[LABEL_TEXT, { color: 'var(--ms-warn-ink)' }]}>Hora a definir</Text>
          {tbc.map((e) => (
            <Pressable key={e.id} onPress={() => onOpen(e.id)} style={cs.tbcRow}>
              <View style={[cs.cellDot, { backgroundColor: CATEGORIES[e.category].color }]} />
              <Text style={cs.tbcText} numberOfLines={1}>
                {eventHeadline(e)}
              </Text>
            </Pressable>
          ))}
        </Card>
      ) : null}
      <Card padded={false} style={{ paddingVertical: SPACE.md, paddingRight: SPACE.sm }}>
        <View style={{ flexDirection: 'row' }}>
          <View style={{ width: 48 }}>
            {Array.from({ length: to - from }, (_, i) => (
              <Text key={i} style={[cs.hour, { height: HOUR_H }]}>
                {String(from + i).padStart(2, '0')}:00
              </Text>
            ))}
          </View>
          <View style={{ flex: 1, height: (to - from) * HOUR_H }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {Array.from({ length: to - from }, (_, i) => (
              <View key={i} style={[cs.hourLine, { top: i * HOUR_H }]} />
            ))}
            {width
              ? placed.map(({ ev, top, height, col, cols }) => {
                  const cat = CATEGORIES[ev.category];
                  const w = (width - 4) / cols;
                  const sel = selectedId === ev.id;
                  return (
                    <Pressable
                      key={ev.id}
                      onPress={() => onOpen(ev.id)}
                      style={[
                        cs.block,
                        { top, height, left: col * w, width: w - 3, backgroundColor: tint(cat.color, 16), borderLeftColor: cat.color },
                        sel && { borderColor: ACCENT, borderWidth: 2 },
                      ]}
                      accessibilityRole="button"
                    >
                      <Text style={cs.blockTime}>
                        {eventTime(ev, tz)}
                        {ev.end ? `–${timeInTz(new Date(ev.end), tz)}` : ''}
                        {conflictIds.has(ev.id) ? '  ·  conflito' : ''}
                      </Text>
                      <Text style={cs.blockTitle} numberOfLines={height > 50 ? 2 : 1}>
                        {ev.kind === 'session' && ev.sessionType ? `${F1_SESSIONS[ev.sessionType].label} · ${ev.title.split(' · ').slice(1).join(' · ')}` : eventHeadline(ev)}
                      </Text>
                    </Pressable>
                  );
                })
              : null}
          </View>
        </View>
      </Card>
    </View>
  );
}

const cs = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACE.sm },
  navTitle: { fontSize: 17, fontWeight: '800', color: INK, textTransform: 'capitalize' },
  navToday: { fontSize: 11, fontWeight: '700', color: ACCENT, marginTop: 1 },
  wdRow: { flexDirection: 'row', marginBottom: 4 },
  wd: { flex: 1, textAlign: 'center', ...LABEL_TEXT, fontSize: 10, color: LABEL },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 4, minHeight: 58 },
  cellRange: { backgroundColor: tint(ACCENT, 10) },
  num: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  numToday: { borderWidth: 1.5, borderColor: ACCENT },
  numEdge: { backgroundColor: ACCENT, borderWidth: 0 },
  numText: { fontSize: 15, fontWeight: '700', color: INK, fontVariant: ['tabular-nums'] },
  cellDots: { flexDirection: 'row', gap: 3, height: 6, marginTop: 2 },
  cellDot: { width: 6, height: 6, borderRadius: 3 },
  cellMore: { fontSize: 9, fontWeight: '700', color: LABEL, height: 11, lineHeight: 11 },
  cellConflict: { width: 14, height: 3, borderRadius: 2, backgroundColor: ALERT },
  rangeRow: { flexDirection: 'row', justifyContent: 'center', marginTop: SPACE.sm },
  rangeBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: HAIRLINE, backgroundColor: SURFACE },
  rangeBtnText: { fontSize: 13, fontWeight: '600', color: MUTED },
  agendaHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACE.md, marginHorizontal: -SPACE.lg, paddingRight: SPACE.lg },
  hour: { fontSize: 11, color: LABEL, textAlign: 'right', paddingRight: 8, marginTop: -7, fontVariant: ['tabular-nums'] },
  hourLine: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: HAIRLINE },
  block: { position: 'absolute', borderRadius: 8, borderLeftWidth: 3, paddingHorizontal: 6, paddingVertical: 3, overflow: 'hidden', borderColor: 'transparent' },
  blockTime: { fontSize: 10.5, fontWeight: '700', color: TEXT },
  blockTitle: { fontSize: 12.5, fontWeight: '700', color: INK },
  tbcRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, minHeight: 32 },
  tbcText: { flex: 1, fontSize: 14, color: INK, fontWeight: '600' },
});
