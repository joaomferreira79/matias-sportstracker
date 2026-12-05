import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CATEGORIES, CATEGORY_ORDER, F1_SESSIONS, F1_SESSION_ORDER } from '../model/categories';
import { filtersActive, usePlanning, type RangePreset } from '../store/PlanningContext';
import { useEvents } from '../store/EventsContext';
import { competitionOptions } from '../store/useSelection';
import { formatRange } from '../utils/time';
import { ACCENT, HAIRLINE, INK, MUTED, RADIUS, SPACE, SURFACE, tint } from '../theme';
import { Icon } from './Icon';
import { Button, Chip, Label, Sheet } from './ui';

// Barra de filtros ÚNICA, usada no calendário e no mapa. Lê e escreve no
// PlanningContext — por isso mudar um filtro num ecrã muda-o no outro.

const PRESETS: { id: Exclude<RangePreset, 'custom' | 'day'>; label: string }[] = [
  { id: 'today', label: 'Hoje' },
  { id: 'weekend', label: 'Fim-de-semana' },
  { id: 'week', label: 'Semana' },
  { id: 'next30', label: '30 dias' },
  { id: 'month', label: 'Mês' },
];

export function RangeSummary({ count, noLocation }: { count: number; noLocation?: number }) {
  const { range, preset } = usePlanning();
  const label = PRESETS.find((p) => p.id === preset)?.label;
  return (
    <View style={fs.summary}>
      <Text style={fs.summaryRange}>
        {formatRange(range.start, range.end)}
        {label && preset !== 'month' ? <Text style={fs.summaryPreset}>{`  ·  ${label}`}</Text> : null}
      </Text>
      <Text style={fs.summaryCount}>
        {count} {count === 1 ? 'evento' : 'eventos'}
        {noLocation ? ` · ${noLocation} sem local` : ''}
      </Text>
    </View>
  );
}

export function FilterBar({ showPresets = true }: { showPresets?: boolean }) {
  const p = usePlanning();
  const [open, setOpen] = useState(false);
  const n = filtersActive(p.filters);
  return (
    <View style={{ gap: SPACE.sm }}>
      {showPresets ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={fs.scroll}>
          {PRESETS.map((x) => (
            <Chip key={x.id} label={x.label} active={p.preset === x.id} onPress={() => p.setPreset(x.id)} />
          ))}
          {p.preset === 'custom' || p.preset === 'day' ? <Chip label={p.preset === 'day' ? 'Dia' : 'Período'} active onPress={() => {}} /> : null}
        </ScrollView>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={fs.scroll}>
        <Pressable onPress={() => setOpen(true)} style={[fs.moreBtn, n > 0 && { borderColor: tint(ACCENT, 60), backgroundColor: tint(ACCENT, 12) }]} accessibilityRole="button" accessibilityLabel="Mais filtros">
          <Icon name="filter" size={16} color={n > 0 ? ACCENT : INK} />
          {n > 0 ? <Text style={fs.moreCount}>{n}</Text> : null}
        </Pressable>
        {CATEGORY_ORDER.map((c) => (
          <Chip key={c} label={CATEGORIES[c].label} dot={CATEGORIES[c].color} color={CATEGORIES[c].color} active={p.filters.categories.includes(c)} onPress={() => p.toggleCategory(c)} />
        ))}
      </ScrollView>
      <FilterSheet visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

function FilterSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const p = usePlanning();
  const { events } = useEvents();
  const comps = useMemo(() => competitionOptions(events), [events]);
  return (
    <Sheet visible={visible} onClose={onClose} title="Filtros">
      <Label style={fs.groupLabel}>Categorias</Label>
      <View style={fs.wrap}>
        {CATEGORY_ORDER.map((c) => (
          <Chip key={c} label={CATEGORIES[c].label} dot={CATEGORIES[c].color} color={CATEGORIES[c].color} active={p.filters.categories.includes(c)} onPress={() => p.toggleCategory(c)} />
        ))}
      </View>
      {comps.length ? (
        <>
          <Label style={fs.groupLabel}>Competições</Label>
          <View style={fs.wrap}>
            {comps.map((c) => (
              <Chip
                key={c.code}
                label={c.label}
                dot={CATEGORIES[c.category].color}
                color={CATEGORIES[c.category].color}
                active={!p.filters.hiddenCompetitions.includes(c.code)}
                onPress={() => p.toggleCompetition(c.code)}
              />
            ))}
          </View>
        </>
      ) : null}
      <Label style={fs.groupLabel}>Sessões de Fórmula 1</Label>
      <View style={fs.wrap}>
        {F1_SESSION_ORDER.map((t) => (
          <Chip key={t} label={F1_SESSIONS[t].label} color={CATEGORIES.f1.color} active={p.filters.sessionTypes.includes(t)} onPress={() => p.toggleSessionType(t)} />
        ))}
      </View>
      <Text style={fs.note}>Os filtros aplicam-se ao calendário e ao mapa.</Text>
      <View style={{ flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.lg, marginBottom: SPACE.sm }}>
        <Button label="Repor" kind="secondary" onPress={p.resetFilters} style={{ flex: 1 }} />
        <Button label="Feito" onPress={onClose} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

const fs = StyleSheet.create({
  scroll: { gap: SPACE.sm, paddingHorizontal: SPACE.lg },
  moreBtn: { width: 44, minHeight: 36, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: HAIRLINE, backgroundColor: SURFACE, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 2 },
  moreCount: { fontSize: 12, fontWeight: '800', color: ACCENT },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  groupLabel: { marginTop: SPACE.lg, marginBottom: SPACE.sm },
  note: { fontSize: 12, color: MUTED, marginTop: SPACE.lg },
  summary: { paddingHorizontal: SPACE.lg, gap: 2 },
  summaryRange: { fontSize: 15, fontWeight: '700', color: INK },
  summaryPreset: { fontSize: 13, fontWeight: '500', color: MUTED },
  summaryCount: { fontSize: 12, color: MUTED },
});
