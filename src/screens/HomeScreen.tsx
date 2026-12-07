import React, { useMemo, useRef, useState } from 'react';
import { Animated, Image, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SportEvent } from '../model/types';
import { CATEGORIES } from '../model/categories';
import { useEvents } from '../store/EventsContext';
import { usePlanning } from '../store/PlanningContext';
import { usePlan, usePlanSettings, useTravel, useVouConflicts } from '../store/usePlan';
import { attendanceOf, departureTime } from '../utils/plan';
import { compareEvents, eventDay, eventTime, isUpcoming, listable } from '../utils/events';
import { countdown } from '../utils/countdown';
import { addDays, formatDayMedium, timeInTz, weekendRange, WEEKDAYS_LONG, weekdayOf } from '../utils/time';
import { HOME_SOURCES, SOURCE_SHORT, hasEventThisWeek, heroSlides, shortNext, upcomingOf } from '../utils/sources';
import { f1FlagOf, f1GpNamePt, gpSessions, groupTv } from '../utils/f1';
import { F1_SESSIONS } from '../model/categories';
import { ALERT, BG, HAIRLINE, INK, MUTED, RADIUS, SPACE, SURFACE } from '../theme';
import { Avatar, BRAND_IMG, TeamCrest } from '../components/Brand';
import { GLASS, IdentityStack, type IdentityKey } from '../components/Identity';
import { eventHeadline, gpNameOf, legText, matchSides, placeLabel, statusText, VejoRow } from '../components/EventCard';
import { useEventSheet } from '../components/EventSheet';
import { SyncBanner, useNow } from '../components/SyncStatus';
import { Icon } from '../components/Icon';
import { useGo } from '../navigation';

// Início · Destaque dinâmico. No topo, o próximo evento de cada fonte num
// carrossel com a identidade de quem joga (o primeiro é sempre o mais
// próximo); por baixo, as fontes, o fim-de-semana e o que dá na TV. A Agenda
// abre no botão flutuante; as Definições na engrenagem.

const HERO_H = 412;

export default function HomeScreen() {
  const { events, sources, prefs } = useEvents();
  const { today } = usePlanning();
  const s = usePlanSettings();
  const travel = useTravel();
  const tz = prefs.timezone;
  const now = useNow();
  const go = useGo();
  const insets = useSafeAreaInsets();
  const conflicts = useVouConflicts();
  const [openSheet, sheet] = useEventSheet();

  const slides = useMemo(() => heroSlides(events, now, tz, today), [events, now, tz, today]);
  const nextBy = useMemo(() => {
    const m = new Map<string, SportEvent | undefined>();
    for (const c of HOME_SOURCES) m.set(c, upcomingOf(events, c, now, tz, today).find((e) => e.status !== 'postponed'));
    return m;
  }, [events, now, tz, today]);

  const wk = weekendRange(today);
  const days = usePlan(wk.start, wk.end);
  const vouCount = days.reduce((n, d) => n + d.stops.length, 0);
  const weekendConflicts = conflicts.list.filter((c) => {
    const d = eventDay(c.a, tz);
    return d >= wk.start && d <= wk.end;
  });

  const horizon = addDays(today, 6);
  const tv = useMemo(
    () =>
      events
        .filter((e) => listable(e) && e.status !== 'cancelled' && attendanceOf(e, s) === 'vejo' && isUpcoming(e, now, tz, today) && eventDay(e, tz) <= horizon)
        .sort(compareEvents),
    [events, s, now, tz, today, horizon]
  );
  // As sessões do mesmo GP numa só linha ("GP da Austrália · 5 sessões").
  const tvItems = useMemo(() => groupTv(tv).slice(0, 5), [tv]);

  const loading = !events.length && Object.values(sources).some((x) => !x.lastAttempt);

  // Carrossel: a posição horizontal faz a transição entre as identidades.
  const [w, setW] = useState(390);
  const [page, setPage] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const pager = useRef<ScrollView>(null);
  const ids: IdentityKey[] = slides.length ? slides.map((e) => e.category) : ['frio'];
  // Cada camada cobre as de baixo à medida que o seu diapositivo entra.
  const opacities = ids.map((_, i) =>
    i === 0 ? x.interpolate({ inputRange: [0, 1], outputRange: [1, 1] }) : x.interpolate({ inputRange: [(i - 1) * w, i * w], outputRange: [0, 1], extrapolate: 'clamp' })
  );
  const onLayout = (e: LayoutChangeEvent) => setW(Math.round(e.nativeEvent.layout.width) || 390);
  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { x } } }], {
    useNativeDriver: false,
    listener: (e: any) => {
      const p = Math.round(e.nativeEvent.contentOffset.x / w);
      if (p !== page) setPage(p);
    },
  });

  const departure = (ev: SportEvent) => {
    if (attendanceOf(ev, s) !== 'vou') return null;
    if (!s.home) return { kind: 'home' as const };
    const dep = departureTime(ev, s.home, s, travel);
    return dep ? { kind: 'leave' as const, text: `Sair ${timeInTz(dep.leave, tz)} · ${legText(dep.leg)}` } : { kind: 'place' as const };
  };

  return (
    <View style={hs.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 112 }} showsVerticalScrollIndicator={false}>
        <View style={[hs.hero, { height: HERO_H + insets.top }]} onLayout={onLayout}>
          <IdentityStack ids={ids} opacities={opacities} />

          <View style={[hs.top, { paddingTop: insets.top + SPACE.sm }]}>
            <View style={hs.brand}>
              <Image source={{ uri: BRAND_IMG.mark }} style={{ width: 24, height: 28 }} resizeMode="contain" accessibilityIgnoresInvertColors />
              <Text style={hs.brandText}>Matias Sports</Text>
            </View>
            <Pressable onPress={go.settings} style={({ pressed }) => [hs.gear, GLASS, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Definições" hitSlop={6}>
              <Icon name="settings" size={20} color="#FFFFFF" />
            </Pressable>
          </View>

          {slides.length ? (
            <Animated.ScrollView
              ref={pager as any}
              nativeID="hero-pager"
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={onScroll}
              style={{ flex: 1 }}
            >
              {slides.map((ev) => (
                <Slide key={ev.id} ev={ev} sessions={ev.category === 'f1' ? gpSessions(events, ev) : []} width={w} tz={tz} today={today} now={now} departure={departure(ev)} onOpen={() => go.event(ev.id)} onLeave={() => go.map({ start: eventDay(ev, tz), end: eventDay(ev, tz), focus: ev.id })} onHome={go.settings} />
              ))}
            </Animated.ScrollView>
          ) : (
            <View style={[hs.slide, { width: w, justifyContent: 'center' }]}>
              <Text style={hs.title}>{loading ? 'A carregar…' : 'Nada marcado'}</Text>
              {!loading ? <Text style={hs.meta}>Adicione fontes nas Definições</Text> : null}
            </View>
          )}

          {slides.length > 1 ? (
            <View style={hs.dots} accessibilityRole="tablist">
              {slides.map((ev, i) => (
                <Pressable
                  key={ev.id}
                  onPress={() => pager.current?.scrollTo({ x: i * w, animated: true })}
                  hitSlop={6}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: i === page }}
                  accessibilityLabel={SOURCE_SHORT[ev.category]}
                  style={[hs.dot, i === page && hs.dotOn]}
                />
              ))}
            </View>
          ) : null}
        </View>

        {/* Colunas iguais, sem scroll: as 5 fontes e o "+" cabem a 390 px. */}
        <View style={hs.avatars}>
          {HOME_SOURCES.filter((c) => c === 'other' || prefs.enabled[c as keyof typeof prefs.enabled]).map((c) => {
            const next = nextBy.get(c);
            const ring = hasEventThisWeek(next, tz, today);
            const sub = next ? shortNext(next, tz, today) : c === 'f1' ? 'Pausa' : '—';
            const subLabel = next ? sub : c === 'f1' ? 'fora de época' : 'sem jogos marcados';
            return (
              <Pressable key={c} onPress={() => go.source(c)} style={({ pressed }) => [hs.av, pressed && { opacity: 0.7 }]} accessibilityRole="button"               accessibilityLabel={`${SOURCE_SHORT[c]}: ${subLabel}`}>
                <View style={[hs.ring, { borderColor: ring ? CATEGORIES[c].color : 'transparent' }, !next && { opacity: 0.5 }]}>
                                <Avatar category={c} size={48} />
                </View>
                <Text style={[hs.avName, !next && { color: MUTED }]} numberOfLines={1}>
                  {SOURCE_SHORT[c]}
                </Text>
                <Text style={hs.avNext} numberOfLines={1}>
                  {sub}
                </Text>
              </Pressable>
            );
          })}
          <Pressable onPress={go.discover} style={({ pressed }) => [hs.av, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Adicionar fonte">
            <View style={hs.ring}>
              <View style={hs.add}>
                <Icon name="plus" size={22} color={MUTED} />
              </View>
            </View>
            <Text style={[hs.avName, { color: MUTED }]} numberOfLines={1}>
              Adicionar
            </Text>
          </Pressable>
        </View>

        <View style={hs.pad}>
          <SyncBanner />
          <Pressable onPress={() => go.map({ start: wk.start, end: wk.end })} style={({ pressed }) => [hs.weekend, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel="Abrir o plano do fim-de-semana">
            {weekendConflicts.length ? <View style={hs.alertDot} /> : <Icon name={vouCount ? 'check' : 'calendar'} size={18} color={MUTED} />}
            <Text style={hs.weekendText} numberOfLines={1}>
              Fim-de-semana
              {vouCount ? ` · ${vouCount} ${vouCount === 1 ? 'jogo' : 'jogos'} · ` : ' · nada marcado'}
              {vouCount ? (
                weekendConflicts.length ? (
                  <Text style={{ color: ALERT, fontWeight: '600' }}>
                    {weekendConflicts.length} {weekendConflicts.length === 1 ? 'conflito' : 'conflitos'}
                  </Text>
                ) : (
                  'tudo encaixa'
                )
              ) : null}
            </Text>
            <Icon name="chevron-right" size={18} color={MUTED} />
          </Pressable>

          <Text style={hs.section}>Na TV</Text>
          {tvItems.length ? (
            tvItems.map((it) => {
              const e = it.type === 'gp' ? it.sessions[0] : it.event;
              return (
                <View key={it.type === 'gp' ? it.parentId : e.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={hs.tvDay}>{WEEKDAYS_LONG[weekdayOf(eventDay(e, tz))].slice(0, 3)}</Text>
                  <View style={{ flex: 1 }}>
                    {it.type === 'gp' ? (
                      <VejoRow ev={e} tz={tz} title={`${it.title} · ${it.sessions.length} sessões`} onPress={() => go.event(it.parentId)} />
                    ) : (
                      <VejoRow ev={e} tz={tz} onPress={() => openSheet(e)} />
                    )}
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={hs.muted}>Nada nos próximos dias</Text>
          )}
        </View>
      </ScrollView>

      <Pressable onPress={go.agenda} style={({ pressed }) => [hs.fab, { bottom: insets.bottom + 20 }, pressed && { transform: [{ scale: 0.97 }] }]} accessibilityRole="button" accessibilityLabel="Abrir a agenda">
        <Icon name="calendar" size={20} color="#FFFFFF" />
        <Text style={hs.fabText}>Agenda</Text>
      </Pressable>
      {sheet}
    </View>
  );
}

type Departure = { kind: 'leave'; text: string } | { kind: 'home' } | { kind: 'place' } | null;

function Slide({
  ev,
  sessions,
  width,
  tz,
  today,
  now,
  departure,
  onOpen,
  onLeave,
  onHome,
}: {
  ev: SportEvent;
  sessions: SportEvent[];
  width: number;
  tz: string;
  today: string;
  now: Date;
  departure: Departure;
  onOpen: () => void;
  onLeave: () => void;
  onHome: () => void;
}) {
  const sides = matchSides(ev);
  const gp = gpNameOf(ev);
  const isF1 = ev.category === 'f1';
  const who = SOURCE_SHORT[ev.category];
  // F1 com o fim-de-semana: bandeira, nome do GP em português e as sessões por dia.
  const weekend = isF1 && gp && sessions.length > 1;
  const eyebrow = weekend && ev.round ? `${who} · ronda ${ev.round}` : isF1 ? `${who} · próxima sessão` : ev.kind === 'match' ? `${who} · próximo jogo` : who;
  const title = weekend ? f1GpNamePt(gp!, ev) : isF1 && gp ? gp : eventHeadline(ev);
  const time = eventTime(ev, tz);
  const circuit = ev.venue?.replace(/\s+(Grand Prix\s+)?Circuit$/i, '');
  const meta = weekend
    ? [circuit, ev.city?.split(',')[0]].filter(Boolean).join(' · ')
    : [isF1 && gp ? eventHeadline(ev) : null, formatDayMedium(eventDay(ev, tz)), ev.timeTbc ? 'Hora a definir' : time, placeLabel(ev)].filter(Boolean).join(' · ');
  const cd = countdown(ev, now, tz, today);
  const chip = weekend && cd ? `${F1_SESSIONS[ev.sessionType!]?.short ?? ''} ${cd.text.charAt(0).toLowerCase()}${cd.text.slice(1)}`.trim() : cd?.text ?? statusText(ev);
  const flag = weekend ? f1FlagOf(ev) : undefined;
  const byDay = weekend
    ? sessions.reduce<{ day: string; items: SportEvent[] }[]>((acc, e) => {
        const d = eventDay(e, tz);
        const last = acc[acc.length - 1];
        if (last && last.day === d) last.items.push(e);
        else acc.push({ day: d, items: [e] });
        return acc;
      }, [])
    : [];

  return (
    <View style={[hs.slide, { width }]}>
      <Pressable onPress={onOpen} style={{ alignItems: 'center', alignSelf: 'stretch' }} accessibilityRole="button" accessibilityLabel={`${who}: ${title}. Abrir o detalhe`}>
        <View style={hs.eyebrow}>
          <Avatar category={ev.category} size={26} ring="rgba(255,255,255,0.85)" />
          <Text style={hs.eyebrowText} numberOfLines={1}>
            {eyebrow}
          </Text>
        </View>

        <View style={[hs.crests, weekend && hs.crestsF1]}>
          {flag ? (
            <View>
              <View style={[hs.crestShadow, hs.flag]}>
                <Image source={{ uri: flag }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel={title} />
              </View>
              <View style={hs.flagBadge}>
                <Avatar category="f1" size={32} ring="#FFFFFF" />
              </View>
            </View>
          ) : sides ? (
            <>
              <View style={hs.crestShadow}>
                <TeamCrest name={sides[0]} size={92} />
              </View>
              <Text style={hs.vs}>vs</Text>
              <View style={hs.crestShadow}>
                <TeamCrest name={sides[1]} size={92} />
              </View>
            </>
          ) : (
            <View style={hs.crestShadow}>
              <Avatar category={ev.category} size={92} />
            </View>
          )}
        </View>

        <Text style={hs.title} numberOfLines={2}>
          {title}
        </Text>
        <Text style={hs.meta} numberOfLines={weekend ? 1 : 2}>
          {meta}
        </Text>
        {weekend ? (
          <View style={hs.strip}>
            {byDay.map(({ day, items }) => (
              <View key={day} style={[hs.stripDay, GLASS]}>
                <Text style={hs.stripLabel}>
                  {WEEKDAYS_LONG[weekdayOf(day)].slice(0, 3)} {Number(day.slice(8))}
                </Text>
                {items.map((e) => {
                  const isNext = e.id === ev.id;
                  const done = e.end ? Date.parse(e.end) < now.getTime() : Date.parse(e.start) < now.getTime();
                  return (
                    <View key={e.id} style={[hs.sess, isNext && hs.sessNext, done && { opacity: 0.5 }]}>
                      <Text style={[hs.sessText, isNext && { fontWeight: '600' }]}>{STRIP_LABEL[e.sessionType!] ?? F1_SESSIONS[e.sessionType!]?.short ?? '—'}</Text>
                      <Text style={hs.sessText}>{eventTime(e, tz)}</Text>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        ) : null}
      </Pressable>

      <View style={[hs.chips, weekend && { marginTop: SPACE.md }]}>
        {chip ? (
          <View style={[hs.chip, GLASS]}>
            <Text style={hs.chipText}>{chip}</Text>
          </View>
        ) : null}
        {departure?.kind === 'leave' ? (
          <Pressable onPress={onLeave} style={({ pressed }) => [hs.chip, GLASS, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={`${departure.text}. Abrir o mapa`}>
            <Icon name="car" size={16} color="#FFFFFF" />
            <Text style={hs.chipText}>{departure.text}</Text>
          </Pressable>
        ) : departure?.kind === 'home' ? (
          <Pressable onPress={onHome} style={({ pressed }) => [hs.chip, GLASS, pressed && { opacity: 0.7 }]} accessibilityRole="button">
            <Icon name="home" size={16} color="#FFFFFF" />
            <Text style={hs.chipText}>Definir casa</Text>
          </Pressable>
        ) : departure?.kind === 'place' ? (
          <View style={[hs.chip, GLASS]}>
            <Text style={hs.chipText}>Local por confirmar</Text>
          </View>
        ) : (
          <View style={[hs.chip, GLASS]}>
            <Icon name="tv" size={16} color="#FFFFFF" />
            <Text style={hs.chipText}>TV</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const WHITE_80 = 'rgba(255,255,255,0.82)';
// Faixa do fim-de-semana da F1: "QUA" confundia-se com quarta-feira.
const STRIP_LABEL: Record<string, string> = { SQ: 'Q. sprint', SPRINT: 'Sprint', QUALI: 'Qualif.', RACE: 'Corrida' };

const hs = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  hero: { overflow: 'hidden', borderBottomLeftRadius: 28, borderBottomRightRadius: 28, boxShadow: '0 18px 40px rgba(8,16,32,0.28)' } as any,
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.lg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  brandText: { fontSize: 17, fontWeight: '600', color: '#FFFFFF' },
  gear: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  slide: { paddingHorizontal: SPACE.xl, paddingTop: SPACE.lg, alignItems: 'center' },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, maxWidth: '100%' },
  eyebrowText: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  crests: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xl, marginTop: SPACE.xl, marginBottom: SPACE.lg, minHeight: 96 },
  crestShadow: { borderRadius: 999, boxShadow: '0 14px 30px rgba(0,0,0,0.35)' } as any,
  vs: { fontSize: 15, color: WHITE_80 },
  crestsF1: { marginTop: SPACE.md, marginBottom: SPACE.sm, minHeight: 72 },
  flag: { width: 72, height: 72, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)' },
  flagBadge: { position: 'absolute', right: -10, bottom: -4, borderRadius: 999, boxShadow: '0 6px 14px rgba(0,0,0,0.4)' } as any,
  strip: { flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.md, alignSelf: 'stretch' },
  stripDay: { flex: 1, borderRadius: 14, paddingVertical: 6, paddingHorizontal: 6, gap: 2 },
  stripLabel: { fontSize: 13, color: WHITE_80, textAlign: 'center', marginBottom: 2 },
  sess: { flexDirection: 'row', justifyContent: 'space-between', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  sessNext: { backgroundColor: '#FF4F1F', boxShadow: '0 4px 12px rgba(255,79,31,0.45)' } as any,
  sessText: { fontSize: 13, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  title: { fontSize: 28, fontWeight: '600', color: '#FFFFFF', textAlign: 'center', letterSpacing: -0.3, lineHeight: 33 },
  meta: { fontSize: 15, color: WHITE_80, textAlign: 'center', marginTop: SPACE.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.sm, marginTop: SPACE.lg },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: RADIUS.pill, paddingHorizontal: 14, minHeight: 34 },
  chipText: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  dots: { position: 'absolute', left: 0, right: 0, bottom: 16, flexDirection: 'row', justifyContent: 'center', gap: 7 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.4)' },
  dotOn: { width: 20, backgroundColor: '#FFFFFF' },
  avatars: { flexDirection: 'row', paddingHorizontal: SPACE.sm, paddingTop: SPACE.xl, paddingBottom: SPACE.sm },
  av: { flex: 1, minWidth: 0, alignItems: 'center' },
  ring: { width: 56, height: 56, borderRadius: 28, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center', borderColor: 'transparent' },
  add: { width: 48, height: 48, borderRadius: 24, borderWidth: 1.5, borderStyle: 'dashed', borderColor: MUTED, alignItems: 'center', justifyContent: 'center' },
  avName: { fontSize: 13, fontWeight: '600', color: INK, marginTop: 6 },
  avNext: { fontSize: 13, color: MUTED, marginTop: 1 },
  pad: { paddingHorizontal: SPACE.lg },
  weekend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    marginTop: SPACE.md,
    minHeight: 56,
    paddingHorizontal: SPACE.lg,
    borderRadius: RADIUS.lg,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: HAIRLINE,
    boxShadow: 'var(--ms-card-shadow)',
  } as any,
  weekendText: { flex: 1, fontSize: 15, color: INK },
  alertDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: ALERT, marginHorizontal: 4 },
  section: { fontSize: 15, fontWeight: '600', color: INK, marginTop: SPACE.xl, marginBottom: SPACE.xs, paddingHorizontal: 2 },
  tvDay: { width: 36, fontSize: 13, color: MUTED },
  muted: { fontSize: 15, color: MUTED, paddingHorizontal: 2 },
  fab: {
    position: 'absolute',
    right: SPACE.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    height: 54,
    paddingHorizontal: 22,
    borderRadius: 27,
    backgroundImage: 'linear-gradient(135deg, #2A6EF0 0%, #1556D6 100%)',
    boxShadow: '0 12px 28px rgba(21,86,214,0.42), 0 2px 6px rgba(8,16,32,0.2)',
  } as any,
  fabText: { fontSize: 17, fontWeight: '600', color: '#FFFFFF' },
});
