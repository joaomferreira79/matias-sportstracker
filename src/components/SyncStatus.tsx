import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { SportEvent } from '../model/types';
import { REMOTE_SOURCES, useEvents } from '../store/EventsContext';
import { SOURCE_LABEL } from '../model/categories';
import { MUTED, RADIUS, SPACE, WARN_BG, WARN_BORDER, WARN_INK } from '../theme';
import { Icon } from './Icon';
import { ListRow, Sheet } from './ui';

// Aviso de dados desactualizados (36 h, como no Matias Foot) e de modo offline.
// Nunca se mostra um calendário antigo sem dizer quando foi actualizado.

export const STALE_MS = 36 * 3600000;

export function relativeTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'nunca';
  const m = Math.round((now - Date.parse(iso)) / 60000);
  if (m < 1) return 'agora mesmo';
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 36) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} dias`;
}

export function useNow(intervalMs = 30000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function SyncBanner() {
  const { sources, prefs, online, sync } = useEvents();
  const now = Date.now();
  const enabled = REMOTE_SOURCES.filter((s) => prefs.enabled[s]);
  const stale = enabled.filter((s) => {
    const st = sources[s];
    return !st.lastSync || now - Date.parse(st.lastSync) > STALE_MS;
  });
  const failing = enabled.filter((s) => sources[s].error);
  if (online && !stale.length && !failing.length) return null;
  let text: string;
  if (!online) {
    const oldest = enabled.map((s) => sources[s].lastSync).filter(Boolean).sort()[0];
    text = `Sem ligação. A mostrar dados guardados (${relativeTime(oldest, now)}).`;
  } else if (stale.length) {
    text = `${stale.map((s) => SOURCE_LABEL[s]).join(', ')}: dados com mais de 36 h. Toque para actualizar.`;
  } else {
    text = `Falha a actualizar ${failing.map((s) => SOURCE_LABEL[s]).join(', ')}. A mostrar a última cópia.`;
  }
  return (
    <Pressable onPress={() => sync(undefined, true)} style={sb.banner} accessibilityRole="button">
      <Icon name={online ? 'alert' : 'cloud-off'} size={16} color={WARN_INK} />
      <Text style={sb.text}>{text}</Text>
    </Pressable>
  );
}

export function SyncingDot() {
  const { syncing } = useEvents();
  const busy = Object.values(syncing).some(Boolean);
  if (!busy) return null;
  return <Text style={{ fontSize: 12, color: MUTED }}>A actualizar…</Text>;
}

/** Abrir direcções na app de mapas preferida (Apple Maps, Google Maps, Waze). */
export function MapChooser({ ev, visible, onClose }: { ev: SportEvent; visible: boolean; onClose: () => void }) {
  const has = typeof ev.lat === 'number' && typeof ev.lon === 'number';
  const q = has ? `${ev.lat},${ev.lon}` : encodeURIComponent([ev.venue, ev.city].filter(Boolean).join(', '));
  const open = (url: string) => {
    onClose();
    Linking.openURL(url);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Abrir direcções">
      <ListRow icon="map" title="Apple Maps" onPress={() => open(`https://maps.apple.com/?daddr=${q}`)} right={<Icon name="external" size={16} color={MUTED} />} />
      <ListRow icon="navigation" title="Google Maps" onPress={() => open(`https://www.google.com/maps/dir/?api=1&destination=${q}`)} right={<Icon name="external" size={16} color={MUTED} />} />
      <ListRow
        icon="car"
        title="Waze"
        onPress={() => open(has ? `https://waze.com/ul?ll=${q}&navigate=yes` : `https://waze.com/ul?q=${q}&navigate=yes`)}
        right={<Icon name="external" size={16} color={MUTED} />}
      />
      {ev.locationPrecision === 'club' ? (
        <Text style={{ fontSize: 12, color: MUTED, marginTop: SPACE.sm }}>
          Localização aproximada: recinto habitual do clube da casa. Confirme antes de sair.
        </Text>
      ) : null}
    </Sheet>
  );
}

const sb = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    backgroundColor: WARN_BG,
    borderColor: WARN_BORDER,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACE.md,
    paddingVertical: 10,
    marginBottom: SPACE.md,
  },
  text: { flex: 1, fontSize: 13, color: WARN_INK, fontWeight: '600', lineHeight: 18 },
});
