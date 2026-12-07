import React, { useMemo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Category, SportEvent } from '../model/types';
import { CATEGORIES, CATEGORY_ORDER, F1_SESSIONS, F1_SESSION_ORDER, categoryStripe } from '../model/categories';
import { useEvents } from '../store/EventsContext';
import { usePlanning } from '../store/PlanningContext';
import { useConflicts } from '../store/useSelection';
import { eventDay, eventTime, isUpcoming, venueLocalTime } from '../utils/events';
import { selectEvents } from '../utils/select';
import { countdown } from '../utils/countdown';
import { addDays, eachDay, formatDayLong, formatDayShort, MONTHS_SHORT, startOfWeek, weekendRange, WEEKDAYS_LONG, WEEKDAYS_SHORT, weekdayOf } from '../utils/time';
import { ACCENT, ALERT, BG, CARD_SHADOW, HAIRLINE, INK, LABEL, LABEL_TEXT, MUTED, RADIUS, SPACE, SURFACE, tint } from '../theme';
import { Screen } from '../components/Screen';
import { Card, EmptyState, SectionHeader } from '../components/ui';
import { eventHeadline, gpNameOf, matchSides, StatusPill } from '../components/EventCard';
import { SyncBanner, useNow } from '../components/SyncStatus';
import { Icon } from '../components/Icon';
import { Avatar, BRAND_IMG, TeamCrest } from '../components/Brand';
import { useGo } from '../navigation';

const ALL = { categories: CATEGORY_ORDER, hiddenCompetitions: [], sessionTypes: F1_SESSION_ORDER };
const SOURCES: Category[] = ['tomas', 'vasco', 'benfica', 'selecao', 'f1'];
const WHITE = '#FFFFFF';
const WHITE_70 = 'rgba(255,255,255,0.72)';
const WHITE_20 = 'rgba(255,255,255,0.2)';
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "HOJE · 11:00", "AMANHÃ · 15:30" ou "SÁB 13 DEZ · 20:15". */
function whenBadge(ev: SportEvent, tz: string, now: Date, today: string): string {
  const cd = countdown(ev, now, tz, today);
  if (cd && (cd.level === 'live' || cd.level === 'today' || cd.level === 'tomorrow' || cd.level === 'soon')) return cd.text;
  const t = eventTime(ev, tz);
  return `${formatDayShort(eventDay(ev, tz))}${t ? ` · ${t}` : ''}`;
}

export default function HomeScreen() {
  const { events, sources } = useEvents();
  const { prefs } = useEvents();
  const planning = usePlanning();
  const { today } = planning;
  const tz = prefs.timezone;
  const now = useNow();
  const go = useGo();
  const conflicts = useConflicts();

  const upcoming = useMemo(() => selectEvents(events, ALL, null, tz).filter((e) => isUpcoming(e, now, tz, today)), [events, tz, now, today]);
  const active = (e: SportEvent) => e.status !== 'cancelled' && e.status !== 'postponed';
  // O hero é o próximo evento presencial; a F1 (TV) tem o seu cartão na grelha.
  const next = upcoming.find((e) => active(e) && e.category !== 'f1') ?? upcoming.find(active);
  const wk = weekendRange(today);
  const weekendEvents = upcoming.filter((e) => {
    const d = eventDay(e, tz);
    return d >= wk.start && d <= wk.end;
  });
  const soonConflicts = conflicts.list.filter((c) => {
    const d = eventDay(c.a, tz);
    return d >= today && d <= addDays(today, 13) && isUpcoming(c.b, now, tz, today);
  });
  // Resumo da agenda: o mesmo período e filtros que a lista do Calendário abre (próximos 30 dias).
  const agendaEnd = addDays(today, 29);
  const agendaCount = useMemo(
    () => selectEvents(events, planning.filters, { start: today, end: agendaEnd }, tz).length,
    [events, planning.filters, today, agendaEnd, tz]
  );
  const agendaConflicts = conflicts.list.filter((c) => {
    const d = eventDay(c.a, tz);
    return d >= today && d <= agendaEnd;
  }).length;
  const hasAny = events.length > 0;
  const loading = !hasAny && Object.values(sources).some((s) => !s.lastAttempt);

  const openWeekendOnMap = () => {
    planning.setPreset('weekend');
    go.tab('Map');
  };
  const openAgenda = () => {
    planning.setPreset('next30');
    planning.setView('list');
    go.tab('Calendar');
  };
  const agendaSummary = [
    agendaCount === 0 ? 'Sem eventos nos próximos 30 dias' : `${agendaCount} ${agendaCount === 1 ? 'evento' : 'eventos'} nos próximos 30 dias`,
    agendaConflicts ? `${agendaConflicts} ${agendaConflicts === 1 ? 'conflito' : 'conflitos'}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const openConflicts = () => {
    planning.setPreset('month');
    planning.setView('list');
    go.tab('Calendar');
  };

  return (
    <Screen
      title="Matias Sports"
      customHead={(top) => (
        <View style={hs.hero}>
          <View style={hs.heroPitch} />
          <View style={hs.heroChecks} />
          <Image source={{ uri: BRAND_IMG.mark }} style={hs.heroPin} resizeMode="contain" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
          <View style={hs.heroFade} />
          <View style={[hs.heroInner, { paddingTop: top + SPACE.md }]}>
            <View style={hs.heroTop}>
              <Image source={{ uri: BRAND_IMG.mark }} style={hs.brandMark} resizeMode="contain" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={hs.brandName} accessibilityRole="header">
                  Matias Sports
                </Text>
                <Text style={hs.heroDate}>{capitalize(formatDayLong(today))}</Text>
              </View>
              <Pressable onPress={() => go.newEvent()} style={({ pressed }) => [hs.plus, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Novo evento" hitSlop={8}>
                <Icon name="plus" size={20} color={WHITE} />
              </Pressable>
            </View>
            {soonConflicts.length ? (
              <Pressable onPress={openConflicts} style={({ pressed }) => [hs.conflictPill, pressed && { opacity: 0.8 }]} accessibilityRole="button">
                <View style={hs.conflictDot} />
                <Text style={hs.conflictPillText}>
                  {soonConflicts.length} {soonConflicts.length === 1 ? 'conflito' : 'conflitos'} nos próximos 14 dias
                </Text>
                <Icon name="chevron-right" size={13} color={WHITE} />
              </Pressable>
            ) : null}
            {next ? <NextHero ev={next} tz={tz} now={now} today={today} onPress={() => go.event(next.id)} conflict={conflicts.ids.has(next.id)} /> : null}
          </View>
        </View>
      )}
    >
      <SyncBanner />
      {!hasAny ? (
        <Card>
          <EmptyState label={loading ? 'A carregar o calendário…' : 'Ainda sem eventos'} detail="As fontes activas sincronizam automaticamente. Pode também criar eventos manuais." icon="calendar" />
        </Card>
      ) : null}

      <SectionHeader title="Fim-de-semana" action="Ver no mapa" onAction={openWeekendOnMap} />
      <View style={{ gap: SPACE.md }}>
        {eachDay(wk.start, wk.end)
          .filter((d) => d >= today)
          .map((d) => (
            <WeekendDay key={d} day={d} today={today} tz={tz} events={weekendEvents.filter((e) => eventDay(e, tz) === d)} conflictIds={conflicts.ids} onOpen={go.event} />
          ))}
      </View>

      <SectionHeader title="Por fonte" />
      <View style={hs.grid}>
        {SOURCES.map((c) => (
          <SourceTile key={c} category={c} ev={upcoming.find((e) => e.category === c && active(e))} tz={tz} now={now} today={today} onPress={go.event} />
        ))}
      </View>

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

      {hasAny ? (
        <>
          <SectionHeader title="Próximas semanas" />
          <Pressable
            onPress={openAgenda}
            style={({ pressed }) => [hs.agenda, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={`Ver agenda completa: ${agendaSummary}`}
          >
            <View style={hs.agendaIcon}>
              <Icon name="calendar" size={22} color={WHITE} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={hs.agendaTitle}>Ver agenda completa</Text>
              <Text style={hs.agendaSub} numberOfLines={1}>
                {agendaSummary}
              </Text>
            </View>
            {agendaConflicts ? <View style={hs.rowConflict} /> : null}
            <Icon name="chevron-right" size={16} color={MUTED} />
          </Pressable>
        </>
      ) : null}
    </Screen>
  );
}

// ── Hero do próximo evento: cartão sólido na cor da fonte ──────────────────

function NextHero({ ev, tz, now, today, onPress, conflict }: { ev: SportEvent; tz: string; now: Date; today: string; onPress: () => void; conflict: boolean }) {
  const cat = CATEGORIES[ev.category];
  const cd = countdown(ev, now, tz, today);
  const live = cd?.level === 'live';
  const local = venueLocalTime(ev, tz);
  const sides = matchSides(ev);
  const gp = gpNameOf(ev);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [hs.next, { backgroundColor: cat.solid }, pressed && { opacity: 0.92 }]} accessibilityRole="button" accessibilityLabel={`Próximo: ${eventHeadline(ev)}`}>
      {categoryStripe(ev.category, true) ? <View style={[hs.nextStripe, { backgroundImage: categoryStripe(ev.category, true), backgroundColor: cat.hex } as object]} /> : null}
      <View style={hs.nextTop}>
        <Avatar category={ev.category} size={46} ring={WHITE} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={hs.nextEyebrow} numberOfLines={1}>
            PRÓXIMO · {(ev.category === 'f1' ? 'F1' : cat.label).toUpperCase()}
          </Text>
          <Text style={hs.nextComp} numberOfLines={1}>
            {gp ?? ev.competition ?? ev.competitionCode ?? ''}
          </Text>
        </View>
        <View style={[hs.badge, live && { backgroundColor: 'var(--ms-loss)' }]}>
          {live ? <View style={hs.liveDot} /> : null}
          <Text style={[hs.badgeText, { color: live ? WHITE : cat.solid }]}>{whenBadge(ev, tz, now, today)}</Text>
        </View>
      </View>

      {sides ? (
        <View style={hs.matchup}>
          <View style={hs.side}>
            <TeamCrest name={sides[0]} size={50} />
            <Text style={hs.sideName} numberOfLines={2}>
              {sides[0]}
            </Text>
          </View>
          <Text style={hs.vs}>vs</Text>
          <View style={hs.side}>
            <TeamCrest name={sides[1]} size={50} />
            <Text style={hs.sideName} numberOfLines={2}>
              {sides[1]}
            </Text>
          </View>
        </View>
      ) : (
        <Text style={hs.nextTitle} numberOfLines={2}>
          {eventHeadline(ev)}
        </Text>
      )}

      <View style={hs.nextFoot}>
        {ev.homeAway && ev.homeAway !== 'neutral' ? (
          <View style={[hs.outline, ev.homeAway === 'home' && { backgroundColor: WHITE }]}>
            <Text style={[hs.outlineText, ev.homeAway === 'home' && { color: cat.solid }]}>{ev.homeAway === 'home' ? 'CASA' : 'FORA'}</Text>
          </View>
        ) : null}
        {ev.category === 'f1' ? (
          <View style={hs.outline}>
            <Icon name="tv" size={12} color={WHITE} />
            <Text style={hs.outlineText}>VER NA TV{local ? ` · ${local} LOCAL` : ''}</Text>
          </View>
        ) : null}
        {ev.status !== 'scheduled' ? <StatusPill ev={ev} small /> : null}
        {conflict ? (
          <View style={[hs.outline, { borderColor: '#FFD166' }]}>
            <Text style={[hs.outlineText, { color: '#FFD166' }]}>CONFLITO</Text>
          </View>
        ) : null}
      </View>
      {ev.category !== 'f1' ? (
        <View style={hs.venue}>
          <Icon name="pin" size={13} color={WHITE_70} />
          <Text style={hs.venueText} numberOfLines={1}>
            {ev.venue ?? ev.city ?? 'Local desconhecido'}
            {ev.locationPrecision === 'club' ? ' (aprox.)' : ''}
          </Text>
        </View>
      ) : (
        <View style={hs.venue}>
          <Icon name="pin" size={13} color={WHITE_70} />
          <Text style={hs.venueText} numberOfLines={1}>
            {[ev.venue, ev.city].filter(Boolean).join(' · ')}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

// ── Fim-de-semana: um cartão grande por dia ────────────────────────────────

type Row = { key: string; ev: SportEvent; time: string | null; title: string; sub: string; ids: string[] };

function dayRows(list: SportEvent[], tz: string): Row[] {
  const rows: Row[] = [];
  const gps = new Map<string, Row>();
  for (const e of list) {
    if (e.kind === 'session' && e.parentId) {
      const short = e.sessionType ? F1_SESSIONS[e.sessionType].label : e.title;
      const t = eventTime(e, tz);
      const g = gps.get(e.parentId);
      if (g) {
        g.sub += ` · ${short} ${t ?? ''}`.trimEnd();
        g.ids.push(e.id);
        continue;
      }
      const row: Row = { key: e.parentId, ev: e, time: t, title: gpNameOf(e) ?? 'Fórmula 1', sub: `${short} ${t ?? ''}`.trimEnd(), ids: [e.id] };
      gps.set(e.parentId, row);
      rows.push(row);
      continue;
    }
    const sides = matchSides(e);
    rows.push({
      key: e.id,
      ev: e,
      time: eventTime(e, tz),
      title: sides ? `${sides[0]} vs ${sides[1]}` : eventHeadline(e),
      sub: [e.competition ?? e.competitionCode, e.venue ?? e.city].filter(Boolean).join(' · '),
      ids: [e.id],
    });
  }
  return rows;
}

function WeekendDay({ day, today, tz, events, conflictIds, onOpen }: { day: string; today: string; tz: string; events: SportEvent[]; conflictIds: Set<string>; onOpen: (id: string) => void }) {
  const [, m, d] = day.split('-').map(Number);
  const rows = dayRows(events, tz);
  const isToday = day === today;
  return (
    <View style={hs.dayCard}>
      <View style={hs.dayHead}>
        <View style={hs.dayNum}>
          <Text style={hs.dayNumText}>{d}</Text>
          <Text style={hs.dayMonth}>{MONTHS_SHORT[m - 1]}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={hs.dayName}>{WEEKDAYS_LONG[weekdayOf(day)].toUpperCase()}</Text>
          <Text style={hs.dayCount}>
            {isToday ? 'Hoje · ' : ''}
            {rows.length ? `${rows.length} ${rows.length === 1 ? 'evento' : 'eventos'}` : 'Livre'}
          </Text>
        </View>
        <View style={hs.stack}>
          {[...new Set(rows.map((r) => r.ev.category))].slice(0, 4).map((c, i) => (
            <Avatar key={c} category={c} size={28} ring={SURFACE} style={{ marginLeft: i ? -8 : 0 }} />
          ))}
        </View>
      </View>
      {rows.map((r) => {
        const cat = CATEGORIES[r.ev.category];
        const dimmed = r.ev.status === 'cancelled' || r.ev.status === 'postponed';
        return (
          <Pressable key={r.key} onPress={() => onOpen(r.ev.kind === 'session' && r.ev.parentId ? r.ev.parentId : r.ev.id)} style={({ pressed }) => [hs.row, pressed && { opacity: 0.7 }]} accessibilityRole="button">
            <View style={[hs.rowBar, { backgroundColor: cat.hex }]} />
            <Text style={[hs.rowTime, !r.time && { color: 'var(--ms-warn-ink)', fontSize: 12 }]}>{r.time ?? 'A DEF.'}</Text>
            <Avatar category={r.ev.category} size={30} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[hs.rowTitle, dimmed && { textDecorationLine: 'line-through', color: MUTED }]} numberOfLines={1}>
                {r.title}
              </Text>
              <Text style={hs.rowSub} numberOfLines={1}>
                {r.sub}
              </Text>
            </View>
            {r.ev.category === 'f1' ? <Icon name="tv" size={15} color={LABEL} /> : null}
            {r.ids.some((id) => conflictIds.has(id)) ? <View style={hs.rowConflict} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

// ── Grelha de fontes: cartões sólidos com o próximo evento de cada uma ────

function SourceTile({ category, ev, tz, now, today, onPress }: { category: Category; ev?: SportEvent; tz: string; now: Date; today: string; onPress: (id: string) => void }) {
  const cat = CATEGORIES[category];
  let line = 'Sem eventos marcados';
  if (ev) {
    if (ev.kind === 'session') line = gpNameOf(ev) ?? eventHeadline(ev);
    else if (ev.opponent) line = `${ev.homeAway === 'away' ? '@' : 'vs'} ${ev.opponent}`;
    else line = eventHeadline(ev);
  }
  return (
    <Pressable
      onPress={() => ev && onPress(ev.kind === 'session' && ev.parentId ? ev.parentId : ev.id)}
      disabled={!ev}
      style={({ pressed }) => [hs.tile, { backgroundColor: cat.solid }, pressed && { opacity: 0.88 }]}
      accessibilityRole="button"
      accessibilityLabel={`${cat.label}: ${line}`}
    >
      {categoryStripe(category) ? <View style={[hs.tileStripe, { backgroundImage: categoryStripe(category), backgroundColor: cat.hex } as object]} /> : null}
      <View style={hs.tileTop}>
        <Avatar category={category} size={34} ring={WHITE} />
        <Text style={hs.tileLabel} numberOfLines={1}>
          {cat.label.toUpperCase()}
        </Text>
      </View>
      <Text style={hs.tileLine} numberOfLines={2}>
        {line}
      </Text>
      {ev ? (
        <View style={hs.tileBadge}>
          <Text style={[hs.tileBadgeText, { color: cat.solid }]} numberOfLines={1}>
            {whenBadge(ev, tz, now, today)}
          </Text>
        </View>
      ) : null}
    </Pressable>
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
                  <View key={c} style={[hs.dot, { backgroundColor: CATEGORIES[c].hex, opacity: past ? 0.4 : 1 }]} />
                ))}
              </View>
              {list.some((e) => conflictIds.has(e.id)) && !past ? <View style={hs.weekConflict} /> : <View style={{ height: 4 }} />}
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

const hs = StyleSheet.create({
  // Hero próprio na paleta Frio do ícone: gradiente azul-noite → cobalto (→ turquesa no claro),
  // com o motivo do pin (relvado às riscas, xadrez) em baixa opacidade.
  hero: { position: 'relative', overflow: 'hidden', backgroundColor: '#0B1A2E', backgroundImage: 'var(--ms-hero-bg)', marginBottom: SPACE.sm } as object,
  heroPitch: { position: 'absolute', top: 0, right: 0, width: '62%', height: '58%', opacity: 0.5, backgroundImage: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.07) 0 22px, rgba(255,255,255,0) 22px 44px)', maskImage: 'linear-gradient(200deg, #000 20%, transparent 75%)', WebkitMaskImage: 'linear-gradient(200deg, #000 20%, transparent 75%)' } as object,
  heroChecks: { position: 'absolute', top: 0, left: 0, width: 120, height: 110, opacity: 0.07, backgroundImage: 'conic-gradient(#fff 25%, transparent 0 50%, #fff 0 75%, transparent 0)', backgroundSize: '22px 22px', maskImage: 'linear-gradient(135deg, #000 10%, transparent 70%)', WebkitMaskImage: 'linear-gradient(135deg, #000 10%, transparent 70%)' } as object,
  heroPin: { position: 'absolute', right: -46, top: 18, width: 190, height: 275, opacity: 0.16, transform: [{ rotate: '12deg' }] },
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 70, backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0), var(--ms-bg))` } as object,
  heroInner: { paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginBottom: SPACE.sm },
  brandMark: { width: 30, height: 43 },
  brandName: { color: WHITE, fontSize: 24, fontWeight: '800', letterSpacing: -0.4, lineHeight: 28 },
  heroDate: { color: WHITE_70, fontSize: 13, fontWeight: '600', marginTop: 1 },
  plus: { width: 38, height: 38, borderRadius: 19, backgroundColor: WHITE_20, alignItems: 'center', justifyContent: 'center' },
  conflictPill: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: SPACE.sm, paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.pill, backgroundColor: 'rgba(240,180,41,0.22)', borderWidth: 1, borderColor: 'rgba(240,180,41,0.6)' },
  conflictDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#F0B429' },
  conflictPillText: { color: WHITE, fontSize: 12, fontWeight: '700' },
  next: { marginTop: SPACE.lg, borderRadius: 22, padding: SPACE.lg, gap: SPACE.md, overflow: 'hidden', boxShadow: '0 10px 30px rgba(0,0,0,0.35)' } as object,
  nextStripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 6 },
  nextTop: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  nextEyebrow: { ...LABEL_TEXT, color: WHITE_70 },
  nextComp: { color: WHITE, fontSize: 15, fontWeight: '700', marginTop: 2 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: WHITE, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 6 },
  badgeText: { fontSize: 12, fontWeight: '900', letterSpacing: 0.6 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: WHITE },
  matchup: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: SPACE.md, paddingVertical: SPACE.xs },
  side: { flex: 1, alignItems: 'center', gap: SPACE.sm },
  sideName: { color: WHITE, fontSize: 16, fontWeight: '800', textAlign: 'center', lineHeight: 20 },
  vs: { color: WHITE_70, fontSize: 15, fontWeight: '800', marginTop: 16, letterSpacing: 1 },
  nextTitle: { color: WHITE, fontSize: 26, fontWeight: '900', letterSpacing: -0.4, lineHeight: 31 },
  nextFoot: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  outline: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderColor: WHITE, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 3 },
  outlineText: { color: WHITE, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  venue: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: -2 },
  venueText: { color: WHITE_70, fontSize: 13, flexShrink: 1 },
  dayCard: { backgroundColor: SURFACE, borderRadius: RADIUS.lg, overflow: 'hidden', ...CARD_SHADOW },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, paddingLeft: SPACE.lg },
  dayNum: { width: 48, height: 48, borderRadius: 14, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
  dayNumText: { color: BG, fontSize: 20, fontWeight: '900', lineHeight: 22 },
  dayMonth: { color: BG, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  dayName: { color: INK, fontSize: 17, fontWeight: '900', letterSpacing: 2.5 },
  dayCount: { color: MUTED, fontSize: 13, marginTop: 1 },
  stack: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: 10, paddingRight: SPACE.md, borderTopWidth: 1, borderTopColor: HAIRLINE },
  rowBar: { width: 4, alignSelf: 'stretch', borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  rowTime: { width: 46, fontSize: 15, fontWeight: '800', color: INK, fontVariant: ['tabular-nums'] },
  rowTitle: { fontSize: 15, fontWeight: '700', color: INK },
  rowSub: { fontSize: 12.5, color: MUTED, marginTop: 1 },
  rowConflict: { width: 8, height: 8, borderRadius: 4, backgroundColor: ALERT },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.md },
  tile: { width: '47.5%', flexGrow: 1, minHeight: 138, borderRadius: RADIUS.lg, padding: SPACE.md, gap: SPACE.sm, overflow: 'hidden', ...CARD_SHADOW } as object,
  tileStripe: { position: 'absolute', left: 0, top: 0, right: 0, height: 4 },
  tileTop: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  tileLabel: { color: WHITE, fontSize: 13, fontWeight: '900', letterSpacing: 1.5, flexShrink: 1 },
  tileLine: { color: WHITE, fontSize: 15, fontWeight: '700', lineHeight: 19, flex: 1 },
  tileBadge: { alignSelf: 'flex-start', backgroundColor: WHITE, borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3, maxWidth: '100%' } as object,
  tileBadgeText: { fontSize: 10.5, fontWeight: '900', letterSpacing: 0.4 },
  week: { flexDirection: 'row', padding: SPACE.sm, gap: 2 },
  weekDay: { flex: 1, alignItems: 'center', paddingVertical: SPACE.sm, borderRadius: 12, gap: 3, minHeight: 72 },
  weekWd: { ...LABEL_TEXT, fontSize: 10, color: LABEL },
  weekNum: { fontSize: 18, fontWeight: '800', color: INK },
  dots: { flexDirection: 'row', gap: 3, height: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  agenda: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, backgroundColor: SURFACE, borderRadius: RADIUS.lg, ...CARD_SHADOW },
  agendaIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#1556D6', alignItems: 'center', justifyContent: 'center' },
  agendaTitle: { color: INK, fontSize: 16, fontWeight: '800' },
  agendaSub: { color: MUTED, fontSize: 13, marginTop: 2 },
  weekConflict: { width: 14, height: 3, borderRadius: 2, backgroundColor: ALERT, marginTop: 1 },
});
