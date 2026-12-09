import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Category, SportEvent } from '../model/types';
import { CATEGORIES } from '../model/categories';
import { REMOTE_SOURCES, useEvents, type RemoteSource } from '../store/EventsContext';
import { usePlanning } from '../store/PlanningContext';
import { competitionOptions } from '../store/useSelection';
import { compareEvents, eventDay, hasCoords, haversineKm, isHiddenEvent, isUpcoming } from '../utils/events';
import { normName } from '../data/venues';
import { formatDayRelative } from '../utils/time';
import { HAIRLINE, INK, LABEL, LABEL_TEXT, MUTED, RADIUS, SPACE, SURFACE_2, TEXT, tint } from '../theme';
import { Screen } from '../components/Screen';
import { Card, EmptyState, GradientBand, Pill, SectionHeader, Toggle } from '../components/ui';
import { eventHeadline, gpNameOf, placeLabel, VouCard } from '../components/EventCard';
import { relativeTime, useNow } from '../components/SyncStatus';
import { Icon, type IconName } from '../components/Icon';
import { useGo, useRootNav } from '../navigation';

const SOURCE_META: Record<RemoteSource, { title: string; detail: string; icon: IconName; provider: string }> = {
  tomas: { title: 'Tomás', detail: 'Jogos da equipa do Tomás', icon: 'ball', provider: 'zerozero.pt via Matias Foot' },
  vasco: { title: 'Vasco', detail: 'Jogos das equipas do Vasco (A e B)', icon: 'ball', provider: 'zerozero.pt via Matias Foot' },
  benfica: { title: 'SL Benfica', detail: 'Equipa principal: Liga, Taças e UEFA', icon: 'star', provider: 'fixtur.es (calendário ICS)' },
  selecao: { title: 'Seleção Nacional', detail: 'Equipa A: Liga das Nações, qualificações, fases finais e particulares', icon: 'flag', provider: 'fixtur.es (calendário ICS)' },
  f1: { title: 'Fórmula 1', detail: 'Todos os Grandes Prémios e sessões', icon: 'car', provider: 'Jolpica-F1 (sucessor do Ergast) · f1calendar.com' },
};

const COMING_SOON: { title: string; detail: string; icon: IconName }[] = [
  { title: 'MotoGP', detail: 'Sem API pública oficial; avaliar feed', icon: 'car' },
  { title: 'Ténis', detail: 'Grand Slams e ATP — por avaliar', icon: 'star' },
  { title: 'Basquetebol', detail: 'Por avaliar', icon: 'ball' },
  { title: 'Ciclismo', detail: 'Volta a Portugal, Grandes Voltas', icon: 'navigation' },
];

const HOME = { lat: 38.7223, lon: -9.1393 }; // Lisboa (referência para "perto")

interface Suggestion {
  ev: SportEvent;
  reason: string;
}

/** Regras simples e explicáveis (sem IA). */
function buildSuggestions(pool: SportEvent[], now: Date, tz: string, today: string, busyDays: Set<string>): Suggestion[] {
  const out: Suggestion[] = [];
  const seen = new Set<string>();
  const push = (ev: SportEvent, reason: string) => {
    if (seen.has(ev.id) || out.length >= 6) return;
    seen.add(ev.id);
    out.push({ ev, reason });
  };
  const upcoming = pool.filter((e) => isUpcoming(e, now, tz, today) && e.status !== 'cancelled').sort(compareEvents);
  for (const e of upcoming) {
    if (e.category === 'benfica' && /UEFA|Champions|Europa|Conference/i.test(e.competition ?? '')) push(e, 'Segue o Benfica · noite europeia');
  }
  for (const e of upcoming) {
    if (e.category === 'f1' && e.sessionType === 'RACE' && hasCoords(e) && haversineKm(HOME, e) < 1500) push(e, `Grande Prémio a ${Math.round(haversineKm(HOME, e))} km de Lisboa`);
  }
  for (const e of upcoming) {
    if (e.category === 'benfica' && e.homeAway === 'home' && !busyDays.has(eventDay(e, tz))) push(e, 'Jogo na Luz num dia sem jogos do Tomás e do Vasco');
  }
  for (const e of upcoming) {
    if (e.category === 'f1' && e.sessionType === 'SPRINT') push(e, 'Fim-de-semana sprint: corrida extra ao sábado');
  }
  return out.slice(0, 6);
}

export default function DiscoverScreen() {
  const { sources, prefs, setPrefs, setSourceEnabled, byId, syncing } = useEvents();
  const { today } = usePlanning();
  const go = useGo();
  const nav = useRootNav();
  const now = useNow(60000);
  const tz = prefs.timezone;
  const [query, setQuery] = useState('');
  const [openSource, setOpenSource] = useState<RemoteSource | null>(null);

  const all = useMemo(() => [...byId.values()], [byId]);
  const busyDays = useMemo(() => new Set(all.filter((e) => e.category === 'tomas' || e.category === 'vasco').map((e) => eventDay(e, tz))), [all, tz]);
  const suggestions = useMemo(() => buildSuggestions(all.filter((e) => e.source !== 'manual' && prefs.enabled[e.source as RemoteSource] && !isHiddenEvent(e, prefs.hiddenIds)), now, tz, today, busyDays), [all, prefs, now, tz, today, busyDays]);

  const results = useMemo(() => {
    const q = normName(query);
    if (q.length < 2) return [];
    return all
      .filter((e) => e.kind !== 'session')
      .filter((e) => normName([e.title, e.competition, e.venue, e.city, e.opponent].filter(Boolean).join(' ')).includes(q))
      .filter((e) => isUpcoming(e, now, tz, today) || e.kind === 'gp')
      .sort(compareEvents)
      .slice(0, 20);
  }, [query, all, now, tz, today]);

  const toggleCompetition = (src: RemoteSource, code: string) => {
    const key = `${src}:${code}`;
    const cur = prefs.unfollowedCompetitions;
    setPrefs({ unfollowedCompetitions: cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key] });
  };

  return (
    <Screen title="Descobrir" onBack={() => (nav.canGoBack() ? nav.goBack() : go.settings())}>
      <View style={ds.search}>
        <Icon name="search" size={17} color={MUTED} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Procurar equipa, competição, recinto…" placeholderTextColor={LABEL} style={ds.searchInput} accessibilityLabel="Procurar" />
        {query ? (
          <Pressable onPress={() => setQuery('')} accessibilityLabel="Limpar">
            <Icon name="close" size={16} color={MUTED} />
          </Pressable>
        ) : null}
      </View>

      {query.trim().length >= 2 ? (
        <>
          <SectionHeader title={`Resultados · ${results.length}`} />
          {results.length ? (
            <View style={{ gap: SPACE.sm }}>
              {results.map((e) => (
                <VouCard key={e.id} ev={e} tz={tz} line2={[formatDayRelative(eventDay(e, tz), today), placeLabel(e)].filter(Boolean).join(' · ')} onPress={() => go.event(e.id)} />
              ))}
            </View>
          ) : (
            <Card>
              <EmptyState label="Sem resultados" detail="A pesquisa abrange os eventos das fontes já carregadas. Pesquisa livre noutras equipas chega numa próxima versão." icon="search" />
            </Card>
          )}
        </>
      ) : null}

      <SectionHeader title="As minhas fontes" />
      <View style={{ gap: SPACE.sm }}>
        {REMOTE_SOURCES.map((src) => {
          const meta = SOURCE_META[src];
          const cat = CATEGORIES[src as Category];
          const st = sources[src];
          const on = prefs.enabled[src];
          const comps = competitionOptions(st.events);
          const upcoming = st.events.filter((e) => e.kind !== 'gp' && isUpcoming(e, now, tz, today)).length;
          const open = openSource === src;
          return (
            <Card key={src} padded={false} style={{ overflow: 'hidden' }}>
              <View style={{ flexDirection: 'row' }}>
                <View style={{ width: 4, backgroundColor: on ? cat.color : HAIRLINE }} />
                <View style={{ flex: 1 }}>
                  <View style={ds.srcRow}>
                    <View style={[ds.srcIcon, { backgroundColor: tint(cat.color, on ? 16 : 6) }]}>
                      <Icon name={meta.icon} size={19} color={on ? cat.color : MUTED} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={ds.srcTitle}>{meta.title}</Text>
                      <Text style={ds.srcDetail} numberOfLines={1}>
                        {meta.detail}
                      </Text>
                    </View>
                    <Toggle value={on} onChange={(v) => setSourceEnabled(src, v)} label={`Seguir ${meta.title}`} />
                  </View>
                  <Pressable onPress={() => setOpenSource(open ? null : src)} style={ds.srcFoot} accessibilityRole="button">
                    <Text style={ds.srcMeta} numberOfLines={1}>
                      {syncing[src] ? 'A sincronizar…' : st.error && !st.lastSync ? 'Fonte indisponível' : `${upcoming} próximos · ${relativeTime(st.lastSync)}`}
                    </Text>
                    {comps.length ? (
                      <>
                        <Text style={ds.srcMeta}>{comps.length} competições</Text>
                        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={15} color={MUTED} />
                      </>
                    ) : null}
                  </Pressable>
                  {open && comps.length ? (
                    <View style={ds.comps}>
                      {comps.map((c) => {
                        const followed = !prefs.unfollowedCompetitions.includes(`${src}:${c.code}`);
                        return (
                          <View key={c.code} style={ds.compRow}>
                            <Text style={[ds.compLabel, !followed && { color: MUTED }]} numberOfLines={1}>
                              {c.label}
                            </Text>
                            <Toggle value={followed} onChange={() => toggleCompetition(src, c.code)} label={`Seguir ${c.label}`} />
                          </View>
                        );
                      })}
                      <Text style={ds.provider}>Fonte: {meta.provider}</Text>
                    </View>
                  ) : open ? (
                    <Text style={[ds.provider, { paddingHorizontal: SPACE.lg, paddingBottom: SPACE.md }]}>Fonte: {meta.provider}</Text>
                  ) : null}
                </View>
              </View>
            </Card>
          );
        })}
      </View>

      <SectionHeader title="Sugestões" />
      {suggestions.length ? (
        <View style={{ gap: SPACE.sm }}>
          {suggestions.map(({ ev, reason }) => {
            const cat = CATEGORIES[ev.category];
            return (
              <Card key={ev.id} padded={false} onPress={() => go.event(ev.kind === 'session' && ev.parentId ? ev.parentId : ev.id)} style={{ overflow: 'hidden' }}>
                <GradientBand from={cat.hex} height={3} />
                <View style={{ padding: SPACE.md, paddingHorizontal: SPACE.lg, gap: 3 }}>
                  <Text style={[LABEL_TEXT, { color: cat.color }]}>{reason}</Text>
                  <Text style={ds.sugTitle} numberOfLines={1}>
                    {ev.kind === 'session' ? gpNameOf(ev) ?? ev.title : eventHeadline(ev)}
                  </Text>
                  <Text style={ds.sugDetail}>
                    {formatDayRelative(eventDay(ev, tz), today)}
                    {ev.venue ? ` · ${ev.venue}` : ''}
                  </Text>
                </View>
              </Card>
            );
          })}
          <Text style={ds.rules}>Sugestões baseadas em regras simples: competições europeias, proximidade a Lisboa, dias livres da família e formatos especiais.</Text>
        </View>
      ) : (
        <Card>
          <EmptyState label="Sem sugestões de momento" detail="Active mais fontes para receber sugestões." icon="compass" />
        </Card>
      )}

      <SectionHeader title="Brevemente" />
      <View style={ds.soonGrid}>
        {COMING_SOON.map((c) => (
          <View key={c.title} style={ds.soon}>
            <Icon name={c.icon} size={18} color={MUTED} />
            <Text style={ds.soonTitle}>{c.title}</Text>
            <Text style={ds.soonDetail}>{c.detail}</Text>
            <Pill label="Em breve" small />
          </View>
        ))}
      </View>
      <Text style={ds.rules}>Só são mostradas fontes com dados fiáveis e gratuitos. Para outros eventos, use “Novo evento”.</Text>
    </Screen>
  );
}

const ds = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, backgroundColor: SURFACE_2, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, minHeight: 44 },
  searchInput: { flex: 1, fontSize: 15, color: INK, paddingVertical: 8, outlineStyle: 'none' } as any,
  srcRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, paddingLeft: SPACE.lg },
  srcIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  srcTitle: { fontSize: 15, fontWeight: '600', color: INK },
  srcDetail: { fontSize: 13, color: MUTED, marginTop: 1 },
  srcFoot: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.md, minHeight: 28 },
  srcMeta: { fontSize: 13, color: MUTED, fontWeight: '600', flexShrink: 1 },
  comps: { borderTopWidth: 1, borderTopColor: HAIRLINE, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm },
  compRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md, minHeight: 44 },
  compLabel: { flex: 1, fontSize: 15, color: TEXT, fontWeight: '600' },
  provider: { fontSize: 13.5, color: LABEL, marginTop: SPACE.xs },
  sugTitle: { fontSize: 15, fontWeight: '600', color: INK },
  sugDetail: { fontSize: 13, color: MUTED },
  rules: { fontSize: 13, color: LABEL, marginTop: SPACE.sm, lineHeight: 17, paddingHorizontal: 2 },
  soonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  soon: { width: '48.5%', backgroundColor: SURFACE_2, borderRadius: RADIUS.md, padding: SPACE.md, gap: 4, borderWidth: 1, borderColor: HAIRLINE, borderStyle: 'dashed' } as any,
  soonTitle: { fontSize: 15, fontWeight: '600', color: TEXT, marginTop: 2 },
  soonDetail: { fontSize: 13, color: MUTED, lineHeight: 16, marginBottom: 4 },
});
