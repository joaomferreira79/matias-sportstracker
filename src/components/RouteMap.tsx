import React, { useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Platform, StyleSheet, Text, View } from 'react-native';
import type { Category, SportEvent } from '../model/types';
import { CATEGORIES } from '../model/categories';
import { useThemeMode } from '../store/ThemeContext';
import type { PlanDay, Point } from '../utils/plan';
import { hasCoords } from '../utils/events';
import { MUTED, SURFACE_2 } from '../theme';
import { brandMark } from './Brand';

// Mapa dos "Vou": casa, os locais e a rota (linhas rectas entre paragens, na
// ordem do itinerário). Usado em pequeno no Início (estático) e em ecrã
// inteiro no Mapa.

const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/positron';
const STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';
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

export interface MapSpot {
  key: string;
  lat: number;
  lon: number;
  category: Category;
  events: SportEvent[];
  conflict: boolean;
  approx: boolean;
}

export interface RouteData {
  spots: MapSpot[];
  /** Cada linha é uma sequência [lon, lat]. */
  lines: [number, number][][];
}

/** Locais (um por fonte e recinto) e linhas do itinerário a partir do plano. */
export function routeData(days: PlanDay[], home: Point | null, conflictIds: Set<string>): RouteData {
  const m = new Map<string, MapSpot>();
  const lines: [number, number][][] = [];
  for (const d of days) {
    let line: [number, number][] = [];
    for (const stop of d.stops) {
      const ev = stop.ev;
      if (!hasCoords(ev)) continue;
      const key = `${ev.lat.toFixed(3)},${ev.lon.toFixed(3)}:${ev.category}`;
      const s = m.get(key);
      if (s) {
        s.events.push(ev);
        s.conflict = s.conflict || conflictIds.has(ev.id);
      } else m.set(key, { key, lat: ev.lat, lon: ev.lon, category: ev.category, events: [ev], conflict: conflictIds.has(ev.id), approx: ev.locationPrecision === 'club' });
      if (stop.from === 'prev' && line.length) line.push([ev.lon, ev.lat]);
      else {
        if (line.length > 1) lines.push(line);
        line = home ? [[home.lon, home.lat], [ev.lon, ev.lat]] : [[ev.lon, ev.lat]];
      }
    }
    if (line.length > 1) lines.push(line);
  }
  return { spots: [...m.values()], lines };
}

function pinElement(spot: MapSpot, small: boolean): HTMLElement {
  const cat = CATEGORIES[spot.category];
  const mark = brandMark(spot.category);
  const el = document.createElement('button');
  el.className = small ? 'ms-pin sm' : 'ms-pin';
  el.style.setProperty('--pin', spot.conflict ? 'var(--ms-loss)' : spot.category === 'f1' || spot.category === 'selecao' ? cat.hex : cat.solid);
  const c = document.createElement('div');
  c.className = mark.kind === 'crest' ? 'ms-pin-c crest' : 'ms-pin-c';
  if (spot.category === 'other') {
    c.style.background = cat.solid;
    c.innerHTML =
      '<svg width="60%" height="60%" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5v1.5A3.5 3.5 0 0 0 7.6 11M17 6h2.5v1.5a3.5 3.5 0 0 1-3.1 3.5M12 14v3.5M9.5 17.5h5l.5 3.5h-6z"/></svg>';
  } else if (mark.kind === 'text') {
    c.style.background = mark.bg ?? cat.solid;
    c.style.color = mark.ink ?? '#FFFFFF';
    c.textContent = mark.text ?? '';
  } else {
    c.style.background = `${mark.kind === 'crest' ? '#FFFFFF' : cat.solid} url(${mark.src}) center/${mark.kind === 'crest' ? '72%' : 'cover'} no-repeat`;
  }
  if (spot.approx) c.style.borderStyle = 'dashed';
  el.appendChild(c);
  if (spot.events.length > 1) {
    const n = document.createElement('span');
    n.className = 'ms-pin-n';
    n.textContent = String(spot.events.length);
    el.appendChild(n);
  }
  const where = spot.events[0].venue ?? spot.events[0].city ?? '';
  el.setAttribute('aria-label', `${cat.label}${where ? ` em ${where}` : ''}`);
  return el;
}

function homeElement(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'ms-home';
  el.setAttribute('aria-label', 'Casa');
  el.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ms-bg)" stroke-width="2.6" stroke-linejoin="round"><path d="M4 10.5 12 4l8 6.5V20h-5v-6H9v6H4z"/></svg>';
  return el;
}

const LINE_SRC = 'ms-route';

export function RouteMap({
  data,
  home,
  interactive = true,
  small = false,
  padding = 48,
  onSpotPress,
  fitKey,
}: {
  data: RouteData;
  home: Point | null;
  interactive?: boolean;
  small?: boolean;
  padding?: number | { top: number; bottom: number; left: number; right: number };
  onSpotPress?: (spot: MapSpot) => void;
  /** Muda → volta a enquadrar. */
  fitKey?: string;
}) {
  const { dark } = useThemeMode();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const libRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const pressRef = useRef(onSpotPress);
  pressRef.current = onSpotPress;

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
          interactive,
          dragRotate: false,
          pitchWithRotate: false,
        });
        if (interactive) map.touchZoomRotate.disableRotation();
        mapRef.current = map;
        map.on('style.load', () => {
          localizeLabels(map);
          addLines(map);
        });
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

  const dataRef = useRef(data);
  dataRef.current = data;
  const addLines = (map: any) => {
    const geo = { type: 'FeatureCollection', features: dataRef.current.lines.map((c) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } })) };
    const src = map.getSource(LINE_SRC);
    if (src) {
      src.setData(geo);
      return;
    }
    map.addSource(LINE_SRC, { type: 'geojson', data: geo });
    map.addLayer({ id: `${LINE_SRC}-casing`, type: 'line', source: LINE_SRC, paint: { 'line-color': '#FFFFFF', 'line-width': 6, 'line-opacity': 0.7 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
    map.addLayer({ id: LINE_SRC, type: 'line', source: LINE_SRC, paint: { 'line-color': '#1556D6', 'line-width': 3, 'line-dasharray': [1.5, 1.5] }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  };

  useEffect(() => {
    if (!ready || !mapRef.current) return;
    mapRef.current.setStyle(dark ? STYLE_DARK : STYLE_LIGHT);
  }, [dark, ready]);

  const spotsKey = data.spots.map((s) => `${s.key}:${s.events.length}:${s.conflict}`).join(';') + `|${home ? `${home.lat},${home.lon}` : ''}|${data.lines.length}`;

  useEffect(() => {
    const map = mapRef.current;
    const lib = libRef.current;
    if (!ready || !map || !lib) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    if (map.isStyleLoaded()) addLines(map);
    if (home) markersRef.current.push(new lib.Marker({ element: homeElement() }).setLngLat([home.lon, home.lat]).addTo(map));
    for (const spot of data.spots) {
      const el = pinElement(spot, small);
      if (interactive) {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          pressRef.current?.(spot);
        });
      } else el.style.pointerEvents = 'none';
      markersRef.current.push(new lib.Marker({ element: el, anchor: 'bottom' }).setLngLat([spot.lon, spot.lat]).addTo(map));
    }
    const pts: [number, number][] = data.spots.map((s) => [s.lon, s.lat]);
    if (home) pts.push([home.lon, home.lat]);
    if (!pts.length) map.fitBounds(PT_MAINLAND, { padding: 24, duration: 0 });
    else if (pts.length === 1) map.jumpTo({ center: pts[0], zoom: 11 });
    else {
      const b = new lib.LngLatBounds();
      pts.forEach((p) => b.extend(p));
      map.fitBounds(b, { padding, maxZoom: 12, duration: 0 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, spotsKey, fitKey]);

  return (
    <View style={StyleSheet.absoluteFill}>
      {Platform.OS === 'web' ? (
        // eslint-disable-next-line react/no-unknown-property
        <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
      ) : null}
      {failed ? (
        <View style={[StyleSheet.absoluteFill, rm.failed]}>
          <Text style={rm.failedText}>Mapa indisponível</Text>
        </View>
      ) : null}
    </View>
  );
}

const rm = StyleSheet.create({
  failed: { alignItems: 'center', justifyContent: 'center', backgroundColor: SURFACE_2 },
  failedText: { fontSize: 13, color: MUTED },
});
