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
import { brandMark } from '../components/Brand';
import { regionOf, type Region } from '../utils/region';

const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/positron';
const STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';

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

// Portugal = continente + Madeira + Açores. Tudo o resto é "Fora de Portugal".
const PT_MAINLAND: [[number, number], [number, number]] = [[-9.6, 36.9], [-6.1, 42.2]];

/** Etiquetas em português/latim (sem cirílico/árabe): name:pt → name:latin → name. */
const LABEL_EXPR = ['coalesce', ['get', 'name:pt'], ['get', 'name:latin'], ['get', 'name']];
function localizeLabels(map: any) {
  const layers = map.getStyle()?.layers ?? [];
  for (const l of layers) {
    if (l.type !== 'symbol') continue;
    const tf = map.getLayoutProperty(l.id, 'text-field');
    if (!tf || !/name/.test(JSON.stringify(tf))) continue;
    try {
      map.setLayoutProperty(l.id, 'text-field', LABEL_EXPR);
    } catch {
      /* camada sem suporte: mantém o original */
    }
  }
}

interface Pin {
  key: string;
  spot: Spot;
  category: SportEvent['category'];
  events: SportEvent[];
  offset: [number, number];
}

/** Um marcador por fonte em cada local; fontes diferentes no mesmo local abrem em leque. */
export function pinsFor(spots: Spot[]): Pin[] {
  const out: Pin[] = [];
  for (const s of spots) {
    const cats = CATEGORY_ORDER.filter((c) => s.events.some((e) => e.category === c));
    cats.forEach((c, i) =>
      out.push({
        key: `${s.key}:${c}`,
        spot: s,
        category: c,
        events: s.events.filter((e) => e.category === c),
        offset: [(i - (cats.length - 1) / 2) * 34, 0],
      })
    );
  }
  return out;
}

function pinElement(pin: Pin, selected: boolean, conflict: boolean): HTMLButtonElement {
  const cat = CATEGORIES[pin.category];
  const mark = brandMark(pin.category);
  const el = document.createElement('button');
  el.className = selected ? 'ms-pin sel' : 'ms-pin';
  el.style.setProperty('--pin', pin.category === 'f1' ? cat.hex : cat.solid);
  const c = document.createElement('div');
  c.className = mark.kind === 'crest' ? 'ms-pin-c crest' : 'ms-pin-c';
  if (mark.kind === 'text') {
    c.style.background = pin.category === 'f1' ? '#17171F' : cat.solid;
    c.style.color = pin.category === 'f1' ? cat.hex : '#FFFFFF';
    c.textContent = mark.text ?? '';
  } else {
    c.style.background = `${mark.kind === 'crest' ? '#FFFFFF' : cat.solid} url(${mark.src}) center/${mark.kind === 'crest' ? '72%' : 'cover'} no-repeat`;
  }
  if (pin.spot.approx) c.style.borderStyle = 'dashed';
  if (conflict) c.style.outline = '2px solid var(--ms-loss)';
  el.appendChild(c);
  if (pin.events.length > 1) {
    const n = document.createElement('span');
    n.className = 'ms-pin-n';
    n.textContent = String(pin.events.length);
    el.appendChild(n);
  }
  if (selected) el.style.zIndex = '3';
  const where = pin.events[0].venue ?? pin.events[0].city ?? '';
  el.setAttribute('aria-label', `${cat.label}: ${pin.events.length} ${pin.events.length === 1 ? 'evento' : 'eventos'}${where ? ` em ${where}` : ''}`);
  return el;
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
  const pins = useMemo(() => pinsFor(spots), [spots]);
  const byRegion = useMemo(() => {
    const r: Record<Region, Spot[]> = { continente: [], madeira: [], acores: [], fora: [] };
    spots.forEach((s) => r[regionOf(s.lat, s.lon)].push(s));
    return r;
  }, [spots]);
  const countOf = (list: Spot[]) => list.reduce((n, s) => n + s.events.length, 0);
  const [region, setRegion] = useState<Region>('continente');
  const noLoc = useMemo(() => selected.filter((e) => !hasCoords(e)), [selected]);
  const spotsKey = spots.map((s) => `${s.key}:${s.events.map((e) => e.id).join('|')}`).join(';');
  const isSel = (e: SportEvent) => !!p.selectedEventId && (e.id === p.selectedEventId || e.parentId === p.selectedEventId);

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
          bounds: PT_MAINLAND,
          fitBoundsOptions: { padding: 24 },
          attributionControl: { compact: true },
          dragRotate: false,
          pitchWithRotate: false,
        });
        map.touchZoomRotate.disableRotation();
        mapRef.current = map;
        // Reaplicado a cada carregamento de estilo (inclui a troca claro/escuro).
        map.on('style.load', () => localizeLabels(map));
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
    for (const pin of pins) {
      const sel = pin.events.some(isSel);
      const el = pinElement(pin, sel, pin.events.some((e) => conflicts.ids.has(e.id)));
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setOpenSpot({ ...pin.spot, events: pin.events });
      });
      markersRef.current.push(
        new lib.Marker({ element: el, anchor: 'bottom', offset: pin.offset }).setLngLat([pin.spot.lon, pin.spot.lat]).addTo(map)
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, spotsKey, conflicts.ids, p.selectedEventId]);

  // Enquadramento: abre sempre em Portugal continental; só "salta" para um evento
  // quando chega focado a partir do detalhe ("No mapa").
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !p.selectedEventId) return;
    const s = spots.find((x) => x.events.some(isSel));
    if (!s) return;
    setRegion(regionOf(s.lat, s.lon));
    map.easeTo({ center: [s.lon, s.lat], zoom: Math.max(map.getZoom(), 9), duration: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, p.selectedEventId]);

  const fitTo = (list: Spot[], animate = true) => {
    const map = mapRef.current;
    const lib = libRef.current;
    if (!map || !lib) return;
    const duration = animate ? 700 : 0;
    if (!list.length) {
      map.fitBounds(PT_MAINLAND, { padding: 24, duration });
      return;
    }
    if (list.length === 1) {
      map.easeTo({ center: [list[0].lon, list[0].lat], zoom: 10, duration });
      return;
    }
    const b = new lib.LngLatBounds();
    list.forEach((s) => b.extend([s.lon, s.lat]));
    map.fitBounds(b, { padding: { top: 60, left: 50, right: 50, bottom: 60 }, maxZoom: 12, duration });
  };
  const fit = (animate = true) => {
    setRegion('continente');
    fitTo(byRegion.continente, animate);
  };
  const goRegion = (r: Region) => {
    if (r === region) return fit(true);
    setRegion(r);
    fitTo(byRegion[r], true);
  };
  const regionChips: { r: Region; label: string }[] = [
    { r: 'madeira', label: 'Madeira' },
    { r: 'acores', label: 'Açores' },
    { r: 'fora', label: 'Fora de Portugal' },
  ];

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
          <View style={{ gap: SPACE.sm, alignItems: 'flex-start', flexShrink: 1 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
              {region !== 'continente' ? (
                <Pressable onPress={() => fit(true)} style={[ms.chip, ms.chipStrong]} accessibilityRole="button">
                  <Icon name="locate" size={14} color="#FFFFFF" />
                  <Text style={[ms.chipText, { color: '#FFFFFF' }]}>Continente</Text>
                </Pressable>
              ) : null}
              {regionChips
                .filter(({ r }) => r !== region && byRegion[r].length)
                .map(({ r, label }) => (
                  <Pressable key={r} onPress={() => goRegion(r)} style={[ms.chip, r === 'fora' && ms.chipStrong]} accessibilityRole="button">
                    <Icon name="map" size={14} color={r === 'fora' ? '#FFFFFF' : MUTED} />
                    <Text style={[ms.chipText, r === 'fora' && { color: '#FFFFFF' }]}>
                      {label} · {countOf(byRegion[r])}
                    </Text>
                  </Pressable>
                ))}
            </View>
            {noLoc.length ? (
              <Pressable onPress={() => setShowNoLoc(true)} style={ms.chip} accessibilityRole="button">
                <Icon name="alert" size={14} color={MUTED} />
                <Text style={ms.chipText}>Sem localização: {noLoc.length}</Text>
              </Pressable>
            ) : null}
          </View>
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
  chipStrong: { backgroundColor: '#17171F', borderColor: '#17171F' },
  chipText: { fontSize: 13, fontWeight: '600', color: TEXT },
  fab: { width: 46, height: 46, borderRadius: 23, backgroundColor: SURFACE, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: HAIRLINE, boxShadow: CARD_SHADOW } as any,
  floatMsg: { position: 'absolute', alignSelf: 'center', backgroundColor: SURFACE, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: HAIRLINE },
  floatText: { fontSize: 13, color: TEXT, fontWeight: '600' },
  note: { fontSize: 13, color: MUTED, lineHeight: 18 },
});
