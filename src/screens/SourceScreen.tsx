import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute, type RouteProp } from '@react-navigation/native';
import type { Category, SportEvent } from '../model/types';
import { CATEGORIES } from '../model/categories';
import { useEvents } from '../store/EventsContext';
import { usePlanning } from '../store/PlanningContext';
import { usePlanSettings } from '../store/usePlan';
import { attendanceOf } from '../utils/plan';
import { compareEvents, eventDay, eventTime, isUpcoming } from '../utils/events';
import { formatDayMedium, formatRangeSoft, MONTHS_LONG, WEEKDAYS_LONG, weekdayOf } from '../utils/time';
import { resultLetter, resultsOf, SOURCE_SHORT, upcomingOf } from '../utils/sources';
import { BG, DRAW, HAIRLINE, INK, LOSS, MUTED, RADIUS, SPACE, SURFACE, WIN } from '../theme';
import { Avatar, TeamCrest } from '../components/Brand';
import { GLASS, IdentityBackdrop } from '../components/Identity';
import { eventHeadline, VejoRow, VouCard, vouSubline } from '../components/EventCard';
import { useEventSheet } from '../components/EventSheet';
import { f1CityPt } from '../utils/f1';
import { useNow } from '../components/SyncStatus';
import { Icon } from '../components/Icon';
import { useGo, type RootStackParamList } from '../navigation';

// Página de uma fonte: cabeçalho com a identidade, próximos eventos e últimos
// resultados (quando a fonte os tem). Na F1, o fim-de-semana do GP com todas
// as sessões, ou "Fora de época".

const SUBTITLE: Partial<Record<Category, string>> = {
  benfica: 'Equipa principal',
  selecao: 'Seleção Nacional',
  f1: 'Campeonato do Mundo de Fórmula 1',
};

export default function SourceScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'Source'>>();
  const id = (CATEGORIES[route.params?.id] ? route.params.id : 'tomas') as Category;
  const cat = CATEGORIES[id];
  const { events, prefs } = useEvents();
  const { today } = usePlanning();
  const s = usePlanSettings();
  const tz = prefs.timezone;
  const now = useNow();
  const go = useGo();
  const insets = useSafeAreaInsets();
  const [openSheet, sheet] = useEventSheet();

  const upcoming = useMemo(() => upcomingOf(events, id, now, tz, today), [events, id, now, tz, today]);
  const results = useMemo(() => resultsOf(events, id), [events, id]);
  const team = useMemo(() => {
    const t = [...upcoming, ...results].find((e) => e.team)?.team;
    return id === 'tomas' || id === 'vasco' ? t : undefined;
  }, [upcoming, results, id]);
  const subtitle = SUBTITLE[id] ?? team ?? cat.label;
  const count = upcoming.length;
  const countText = id === 'f1' ? null : count ? `${count} ${count === 1 ? 'jogo marcado' : 'jogos marcados'}` : 'Sem jogos marcados';

  const byDay = useMemo(() => {
    const m = new Map<string, SportEvent[]>();
    for (const e of upcoming.slice(0, 14)) {
      const d = eventDay(e, tz);
      m.set(d, [...(m.get(d) ?? []), e]);
    }
    return [...m.entries()];
  }, [upcoming, tz]);

  return (
    <View style={ss.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + SPACE.xxl }}>
        <View style={[ss.head, { paddingTop: insets.top + SPACE.sm }]}>
          <IdentityBackdrop id={id} />
          <Pressable onPress={go.back} style={({ pressed }) => [ss.back, GLASS, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Voltar" hitSlop={6}>
            <Icon name="chevron-left" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={ss.headBody}>
            <View style={ss.avatarShadow}>
              <Avatar category={id} size={84} ring="rgba(255,255,255,0.9)" />
            </View>
            <Text style={ss.name} accessibilityRole="header">
              {id === 'selecao' ? 'Portugal' : id === 'f1' ? cat.label : SOURCE_SHORT[id]}
            </Text>
            <Text style={ss.sub} numberOfLines={1}>
              {[subtitle, countText].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>

        <View style={ss.pad}>
          {id === 'f1' ? (
            <F1Weekend events={events} now={now} tz={tz} today={today} onOpen={openSheet} onDetail={go.event} />
          ) : (
            <>
              <Text style={ss.section}>Próximos</Text>
              {byDay.length ? (
                byDay.map(([day, list]) => (
                  <View key={day} style={{ marginBottom: SPACE.md }}>
                    <Text style={ss.day}>{formatDayMedium(day, today)}</Text>
                    <View style={{ gap: SPACE.sm }}>
                      {list.map((e) =>
                        attendanceOf(e, s) === 'vou' ? (
                          <VouCard key={e.id} ev={e} tz={tz} line2={vouSubline(e, null)} onPress={() => openSheet(e)} />
                        ) : (
                          <VejoRow key={e.id} ev={e} tz={tz} onPress={() => openSheet(e)} />
                        )
                      )}
                    </View>
                  </View>
                ))
              ) : (
                <Text style={ss.muted}>Sem jogos marcados</Text>
              )}

              {results.length ? (
                <>
                  <Text style={ss.section}>Últimos resultados</Text>
                  <View style={ss.card}>
                    {results.map((e, i) => (
                      <ResultRow key={e.id} ev={e} tz={tz} first={i === 0} onPress={() => go.event(e.id)} />
                    ))}
                  </View>
                </>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
      {sheet}
    </View>
  );
}

function shortDate(day: string): string {
  const [, m, d] = day.split('-').map(Number);
  return `${d} ${MONTHS_LONG[m - 1].slice(0, 3).toLowerCase()}`;
}

const LETTER_COLOR = { V: WIN, E: DRAW, D: LOSS } as const;

function ResultRow({ ev, tz, first, onPress }: { ev: SportEvent; tz: string; first: boolean; onPress: () => void }) {
  const l = resultLetter(ev);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [ss.result, !first && ss.rule, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={`${eventHeadline(ev)} ${ev.result}`}>
      <Text style={ss.resDate}>{shortDate(eventDay(ev, tz))}</Text>
      {ev.opponent ? <TeamCrest name={ev.opponent} size={22} outline /> : null}
      <Text style={ss.resTitle} numberOfLines={1}>
        {eventHeadline(ev)}
      </Text>
      <Text style={ss.score}>{ev.result}</Text>
      {l ? (
        <View style={[ss.letter, { backgroundColor: LETTER_COLOR[l] }]}>
          <Text style={ss.letterText}>{l}</Text>
        </View>
      ) : (
        <View style={{ width: 24 }} />
      )}
    </Pressable>
  );
}

function F1Weekend({
  events,
  now,
  tz,
  today,
  onOpen,
  onDetail,
}: {
  events: SportEvent[];
  now: Date;
  tz: string;
  today: string;
  onOpen: (e: SportEvent) => void;
  onDetail: (id: string) => void;
}) {
  const f1 = events.filter((e) => e.category === 'f1');
  const gps = f1.filter((e) => e.kind === 'gp').sort(compareEvents);
  const sessionsOf = (gp: SportEvent) => f1.filter((e) => e.parentId === gp.id).sort(compareEvents);
  const next = gps.find((g) => sessionsOf(g).some((x) => isUpcoming(x, now, tz, today)) || eventDay(g, tz) >= today);
  const last = [...gps].reverse().find((g) => g !== next && eventDay(g, tz) < today);

  if (!next) {
    return (
      <>
        <View style={[ss.card, ss.offCard]}>
          <Text style={ss.offTitle}>Fora de época</Text>
          <Text style={ss.muted}>Ainda não há data para o próximo Grande Prémio.</Text>
        </View>
        {last ? (
          <>
            <Text style={ss.section}>Último Grande Prémio</Text>
            <Pressable onPress={() => onDetail(last.id)} style={({ pressed }) => [ss.card, ss.lastRow, pressed && { opacity: 0.7 }]} accessibilityRole="button">
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={ss.gpLine} numberOfLines={1}>
                  {eventHeadline(last)}
                </Text>
                <Text style={ss.muted} numberOfLines={1}>
                  {[formatRangeSoft(eventDay(last, tz), last.end ? eventDay({ ...last, start: last.end }, tz) : eventDay(last, tz)), f1CityPt(last)].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Icon name="chevron-right" size={18} color={MUTED} />
            </Pressable>
          </>
        ) : null}
      </>
    );
  }

  const sessions = sessionsOf(next);
  const nextSession = sessions.find((x) => isUpcoming(x, now, tz, today));
  const endDay = sessions.length ? eventDay(sessions[sessions.length - 1], tz) : eventDay(next, tz);
  return (
    <>
      <Text style={ss.section}>{eventDay(next, tz) <= today ? 'Este fim-de-semana' : 'Próximo Grande Prémio'}</Text>
      <View style={ss.card}>
        <Pressable onPress={() => onDetail(next.id)} style={({ pressed }) => [ss.gpHead, pressed && { opacity: 0.7 }]} accessibilityRole="button">
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={ss.gpLine} numberOfLines={2}>
              {eventHeadline(next)}
            </Text>
            <Text style={ss.muted} numberOfLines={1}>
              {[formatRangeSoft(sessions.length ? eventDay(sessions[0], tz) : eventDay(next, tz), endDay), f1CityPt(next), next.sprintWeekend ? 'Sprint' : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Icon name="chevron-right" size={18} color={MUTED} />
        </Pressable>
        {sessions.map((x) => {
          const day = eventDay(x, tz);
          const past = !isUpcoming(x, now, tz, today);
          const isNext = x === nextSession;
          return (
            <Pressable key={x.id} onPress={() => onOpen(x)} style={({ pressed }) => [ss.session, ss.rule, pressed && { opacity: 0.6 }]} accessibilityRole="button">
              <Text style={[ss.sesDay, past && ss.past]}>{WEEKDAYS_LONG[weekdayOf(day)].slice(0, 3)}</Text>
              <Text style={[ss.sesTime, past && ss.past]}>{eventTime(x, tz) ?? '—'}</Text>
              <Text style={[ss.sesLabel, past && ss.past, isNext && { fontWeight: '600' }]} numberOfLines={1}>
                {eventHeadline(x)}
              </Text>
              {isNext ? <View style={ss.nextDot} /> : null}
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const ss = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  head: { overflow: 'hidden', borderBottomLeftRadius: 28, borderBottomRightRadius: 28, paddingBottom: SPACE.xl, boxShadow: '0 14px 34px rgba(8,16,32,0.24)' } as any,
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginLeft: SPACE.lg },
  headBody: { alignItems: 'center', paddingHorizontal: SPACE.xl, marginTop: SPACE.xs },
  avatarShadow: { borderRadius: 999, boxShadow: '0 14px 30px rgba(0,0,0,0.35)' } as any,
  name: { fontSize: 28, fontWeight: '600', color: '#FFFFFF', marginTop: SPACE.md, letterSpacing: -0.3 },
  sub: { fontSize: 15, color: 'rgba(255,255,255,0.82)', marginTop: 2 },
  pad: { paddingHorizontal: SPACE.lg },
  section: { fontSize: 17, fontWeight: '600', color: INK, marginTop: SPACE.xl, marginBottom: SPACE.md },
  day: { fontSize: 15, fontWeight: '600', color: MUTED, marginBottom: SPACE.sm },
  muted: { fontSize: 15, color: MUTED },
  card: { backgroundColor: SURFACE, borderRadius: RADIUS.md, overflow: 'hidden', boxShadow: 'var(--ms-card-shadow)' } as any,
  rule: { borderTopWidth: 1, borderTopColor: HAIRLINE },
  result: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 48, paddingHorizontal: SPACE.lg },
  resDate: { width: 48, fontSize: 13, color: MUTED },
  resTitle: { flex: 1, fontSize: 15, color: INK },
  score: { fontSize: 15, fontWeight: '600', color: INK, fontVariant: ['tabular-nums'] },
  letter: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  letterText: { fontSize: 13, fontWeight: '600', color: '#FFFFFF' },
  offCard: { padding: SPACE.lg, marginTop: SPACE.xl, gap: SPACE.xs },
  offTitle: { fontSize: 17, fontWeight: '600', color: INK },
  lastRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.lg },
  gpHead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.lg },
  gpLine: { fontSize: 17, fontWeight: '600', color: INK },
  session: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 46, paddingHorizontal: SPACE.lg },
  sesDay: { width: 32, fontSize: 13, color: MUTED },
  sesTime: { width: 44, fontSize: 15, color: INK, fontVariant: ['tabular-nums'] },
  sesLabel: { flex: 1, fontSize: 15, color: INK },
  past: { color: MUTED },
  nextDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: CATEGORIES.f1.hex },
});
