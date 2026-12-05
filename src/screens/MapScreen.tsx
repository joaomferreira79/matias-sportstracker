import React, { useEffect, useMemo, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SportEvent } from '../model/types';
import { CATEGORIES, CATEGORY_ORDER } from '../model/categories';
import { usePlanning } from '../store/PlanningContext';
import { useSelection, useConflicts } from '../store/useSelection';
import { useThemeMode } from '../store/ThemeContext';
import { hasCoords } from '../utils/events';
import { groupByDay } from '../utils/select';
import { formatRange } from '../utils/time';
import { ACCENT, BG, CARD_SHADOW, HAIRLINE, INK, MUTED, RADIUS, SPACE, SURFACE, TEXT } from '../theme';
import { FilterBar } from '../components/FilterBar';
import { Button, EmptyState, IconButton, Sheet } from '../components/ui';
import { DayList } from '../components/EventCard';
import { Icon } from '../components/Icon';
import { TAB_BAR_HEIGHT } from '../components/Screen';
import { useGo } from '../navigation';

const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/positron';
const STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';
const PORTUGAL: [number, number] = [-8.6, 39.6];

interface Spot {
  key: string;
  lat: number;
  lon: number;
  events: SportEvent[];
  approx: boolean;
}

/** Agrupa eventos pelo mesmo local (coordenadas arredondadas a ~100 m). */
export function groupSpots(events: SportEvent[]): Spot[] {
  const m = new Map<string, Spot>();
  for (const e of events) {
    if (!hasCoords(e)) continue;
    const key = `${e.lat.toFixed(3)},${e.lon.toFixed(3)}`;
    const s = m.get(key);
    if (s) {
      s.events.push(e);
      s.approx = s.approx && e.locationPrecision === 'club';
    } else m.set(key, { key, lat: e.lat, lon: e.lon, events: [e], approx: e.locationPrecision === 'club' });
  }
  return [...m.values()];
}

function markerBackground(events: SportEvent[]): string {
  const cats = CATEGORY_ORDER.filter((c) => events.some((e) => e.category === c));
  if (cats.length === 1) return CATEGORIES[cats[0]].hex;
  const step = 360 / cats.length;
  return `conic-gradient(${cats.map((c, i) => `${CATEGORIES[c].hex} ${i * step}deg ${(i + 1) * step}deg`).join(',')})`;
}

function markerLabel(events: SportEvent[]): string {
  if (events.length > 1) return String(events.length);
  return CATEGORIES[events[0].category].short;
}

export default function MapScreen() {
  const { selected, tz } = useSelection();
  const p = usePlanning();
  const go = useGo();
  const conflicts = useConflicts();
  const { dark } = useThemeMode();
  const insets = useSafeAreaInsets();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const libRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [openSpot, setOpenSpot] = useState<Spot | null>(null);
  const [showNoLoc, setShowNoLoc] = useState(false);

  const spots = useMemo(() => groupSpots(selected), [selected]);
  const noLoc = useMemo(() => selected.filter((e) => !hasCoords(e)), [selected]);
  const spotsKey = spots.map((s) => `${s.key}:${s.events.map((e) => e.id).join('|')}`).join(';');

  // Inicialização (apenas web; carregamento lazy para não pesar no arranque).
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let cancelled = false;
    (async () => {
      try {
        const lib: any = await import('maplibre-gl');
        if (cancelled || !containerRef.current) return;
        const maplibre = lib.default ?? lib;
        libRef.current = maplibre;
        const map = new maplibre.Map({
          container: containerRef.current,
          style: dark ? STYLE_DARK : STYLE_LIGHT,
          center: PORTUGAL,
          zoom: 5.2,
          attributionControl: { compact: true },
          dragRotate: false,
          pitchWithRotate: false,
        });
        map.touchZoomRotate.disableRotation();
        mapRef.current = map;
        map.on('load', () => !cancelled && setReady(true));
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tema claro/escuro do mapa.
  useEffect(() => {
    if (!ready || !mapRef.current) return;
    mapRef.current.setStyle(dark ? STYLE_DARK : STYLE_LIGHT);
  }, [dark, ready]);

  // Marcadores + enquadramento automático.
  useEffect(() => {
    const map = mapRef.current;
    const lib = libRef.current;
    if (!ready || !map || !lib) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    for (const s of spots) {
      const el = document.createElement('button');
      el.className = 'ms-marker';
      const n = s.events.length;
      const size = n > 1 ? 36 : 34;
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      el.style.background = markerBackground(s.events);
      if (s.approx) el.style.borderStyle = 'dashed';
      if (s.events.some((e) => conflicts.ids.has(e.id))) el.style.outline = '2px solid var(--ms-loss)';
      if (p.selectedEventId && s.events.some((e) => e.id === p.selectedEventId)) {
        el.style.transform = 'scale(1.2)';
        el.style.zIndex = '2';
      }
      el.textContent = markerLabel(s.events);
      el.setAttribute('aria-label', `${n} ${n === 1 ? 'evento' : 'eventos'}: ${s.events[0].venue ?? s.events[0].city ?? ''}`);
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setOpenSpot(s);
      });
      markersRef.current.push(new lib.Marker({ element: el }).setLngLat([s.lon, s.lat]).addTo(map));
    }
    fit(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, spotsKey, conflicts.ids, p.selectedEventId]);

  const fit = (animate = true) => {
    const map = mapRef.current;
    const lib = libRef.current;
    if (!map || !lib || !spots.length) return;
    const pad = { top: 40, left: 40, right: 40, bottom: 40 };
    if (spots.length === 1) {
      map.easeTo({ center: [spots[0].lon, spots[0].lat], zoom: 11, duration: animate ? 600 : 0 });
      return;
    }
    const b = new lib.LngLatBounds();
    spots.forEach((s) => b.extend([s.lon, s.lat]));
    map.fitBounds(b, { padding: pad, maxZoom: 12, duration: animate ? 700 : 0 });
  };

  const openGroups = openSpot ? groupByDay(openSpot.events, tz) : [];
  const bottomPad = insets.bottom + TAB_BAR_HEIGHT;

  return (
    <View style={ms.root}>
      <View style={[ms.top, { paddingTop: insets.top + SPACE.sm }]}>
        <View style={ms.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={ms.title}>Mapa</Text>
            <Text style={ms.sub}>
              {formatRange(p.range.start, p.range.end)} · {selected.length} {selected.length === 1 ? 'evento' : 'eventos'}
            </Text>
          </View>
          <IconButton name="calendar" label="Ver no calendário" onPress={() => go.tab('Calendar')} />
        </View>
        <FilterBar showPresets />
      </View>

      <View style={{ flex: 1 }}>
        {Platform.OS === 'web' ? (
          // eslint-disable-next-line react/no-unknown-property
          <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
        ) : null}
        {failed ? (
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: BG }]}>
            <EmptyState label="Mapa indisponível" detail="Não foi possível carregar o mapa. Verifique a ligação." icon="cloud-off" />
          </View>
        ) : null}

        {!failed && ready && !spots.length ? (
          <View style={[ms.floatMsg, { top: SPACE.md }]} pointerEvents="none">
            <Text style={ms.floatText}>Sem eventos com localização neste período</Text>
          </View>
        ) : null}

        <View style={[ms.ctrls, { bottom: bottomPad + SPACE.md }]}>
          {noLoc.length ? (
            <Pressable onPress={() => setShowNoLoc(true)} style={ms.chip} accessibilityRole="button">
              <Icon name="alert" size={14} color={MUTED} />
              <Text style={ms.chipText}>Sem localização: {noLoc.length}</Text>
            </Pressable>
          ) : (
            <View />
          )}
          {spots.length ? (
            <Pressable onPress={() => fit(true)} style={ms.fab} accessibilityRole="button" accessibilityLabel="Enquadrar eventos">
              <Icon name="locate" size={20} color={ACCENT} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <Sheet
        visible={!!openSpot}
        onClose={() => setOpenSpot(null)}
        title={openSpot ? (openSpot.events[0].venue ?? openSpot.events[0].city ?? 'Local') : ''}
      >
        {openSpot ? (
          <View style={{ gap: SPACE.md }}>
            {openSpot.approx ? <Text style={ms.note}>Localização aproximada (sede do clube). O local exacto pode variar.</Text> : null}
            <DayList
              groups={openGroups}
              tz={tz}
              today={p.today}
              conflictIds={conflicts.ids}
              selectedId={p.selectedEventId}
              onOpen={(id) => {
                setOpenSpot(null);
                p.selectEvent(id);
                go.event(id);
              }}
            />
          </View>
        ) : null}
      </Sheet>

      <Sheet visible={showNoLoc} onClose={() => setShowNoLoc(false)} title="Sem localização">
        <View style={{ gap: SPACE.md }}>
          <Text style={ms.note}>Estes eventos não têm coordenadas fiáveis. Não são inventadas posições; pode corrigir o local nos eventos manuais.</Text>
          <DayList
            groups={groupByDay(noLoc, tz)}
            tz={tz}
            today={p.today}
            conflictIds={conflicts.ids}
            onOpen={(id) => {
              setShowNoLoc(false);
              go.event(id);
            }}
          />
          <Button label="Fechar" kind="secondary" onPress={() => setShowNoLoc(false)} />
        </View>
      </Sheet>
    </View>
  );
}

const ms = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  top: { backgroundColor: BG, paddingBottom: SPACE.sm, gap: SPACE.sm, borderBottomWidth: 1, borderBottomColor: HAIRLINE, zIndex: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.lg },
  title: { fontSize: 28, fontWeight: '800', color: INK, letterSpacing: -0.5 },
  sub: { fontSize: 13, color: MUTED, marginTop: 1 },
  ctrls: { position: 'absolute', left: SPACE.lg, right: SPACE.lg, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: SURFACE, borderRadius: RADIUS.pill, paddingHorizontal: 12, minHeight: 36, borderWidth: 1, borderColor: HAIRLINE, boxShadow: CARD_SHADOW } as any,
  chipText: { fontSize: 13, fontWeight: '600', color: TEXT },
  fab: { width: 46, height: 46, borderRadius: 23, backgroundColor: SURFACE, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: HAIRLINE, boxShadow: CARD_SHADOW } as any,
  floatMsg: { position: 'absolute', alignSelf: 'center', backgroundColor: SURFACE, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: HAIRLINE },
  floatText: { fontSize: 13, color: TEXT, fontWeight: '600' },
  note: { fontSize: 13, color: MUTED, lineHeight: 18 },
});
