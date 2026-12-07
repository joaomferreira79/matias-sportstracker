import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Category, Sport, SportEvent } from '../model/types';
import { CATEGORIES, CATEGORY_ORDER } from '../model/categories';
import { useEvents } from '../store/EventsContext';
import { usePlanning } from '../store/PlanningContext';
import { knownVenues, normName } from '../data/venues';
import { findDuplicates } from '../utils/sync';
import { dateKeyInTz, formatDayLong, timeInTz, zonedToUtc } from '../utils/time';
import { eventHeadline } from '../components/EventCard';
import { ACCENT, BG, HAIRLINE, INK, LABEL, LABEL_TEXT, MUTED, RADIUS, SPACE, SURFACE, SURFACE_2, TEXT } from '../theme';
import { Button, Card, Chip, IconButton } from '../components/ui';
import { Icon } from '../components/Icon';
import { SportIcon } from '../components/Brand';
import { useRootNav, type RootStackParamList } from '../navigation';
import { autoSport, sportInfo, SPORTS as SPORT_LIST } from '../utils/sports';

// "Outro" primeiro (é o valor inicial), depois as mais prováveis.
const CHIP_ORDER: Sport[] = ['other', 'football', 'f1', 'tennis', 'padel', 'golf', 'running', 'swimming', 'cycling', 'basketball', 'volleyball', 'handball', 'rugby', 'hockey', 'surf', 'ski', 'motogp'];
const SPORTS = CHIP_ORDER.map((v) => SPORT_LIST.find((s) => s.value === v)!);

function newId(): string {
  const r = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `manual:${r}`;
}

/** Aceita "38.7527, -9.1847" (também com ponto-e-vírgula ou espaço). */
export function parseCoords(s: string): { lat: number; lon: number } | null | 'invalid' {
  const t = s.trim();
  if (!t) return null;
  const m = t.match(/^(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return 'invalid';
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return 'invalid';
  return { lat, lon };
}

export default function EventFormScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'EventForm'>>();
  const nav = useRootNav();
  const insets = useSafeAreaInsets();
  const { byId, prefs, events, saveManual } = useEvents();
  const { today } = usePlanning();
  const tz = prefs.timezone;
  const editing = route.params?.id ? byId.get(route.params.id) : undefined;

  const [title, setTitle] = useState(editing?.title ?? '');
  const [sport, setSport] = useState<Sport>(editing?.sport ?? 'other');
  // Tocou num chip: a escolha dele prevalece sobre a detecção pelo título.
  const [sportChosen, setSportChosen] = useState(!!editing?.sportChosen);
  const onTitle = (t: string) => {
    setTitle(t);
    setSport((cur) => autoSport(t, sportChosen, cur, editing?.sport ?? 'other'));
  };
  const pickSport = (s: Sport) => {
    setSport(s);
    setSportChosen(true);
  };
  const [category, setCategory] = useState<Category>(editing?.category ?? 'other');
  const [competition, setCompetition] = useState(editing?.competition ?? '');
  const [date, setDate] = useState(editing ? (editing.localDate ?? dateKeyInTz(new Date(editing.start), tz)) : (route.params?.day ?? today));
  const [startTime, setStartTime] = useState(editing && !editing.timeTbc ? timeInTz(new Date(editing.start), tz) : '');
  const [endTime, setEndTime] = useState(editing?.end && !editing.timeTbc ? timeInTz(new Date(editing.end), tz) : '');
  const [venue, setVenue] = useState(editing?.venue ?? '');
  const [city, setCity] = useState(editing?.city ?? '');
  const [coords, setCoords] = useState(editing?.lat != null && editing?.lon != null ? `${editing.lat}, ${editing.lon}` : '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [dupesAck, setDupesAck] = useState(false);

  const venues = useMemo(() => knownVenues(), []);
  const venueMatches = useMemo(() => {
    const q = normName(venue);
    if (q.length < 2) return [];
    const exact = venues.find((v) => normName(v.name) === q);
    if (exact) return [];
    return venues.filter((v) => normName(v.name).includes(q)).slice(0, 4);
  }, [venue, venues]);

  const close = () => (nav.canGoBack() ? nav.goBack() : nav.navigate('Home'));

  const build = (): SportEvent | string => {
    if (!title.trim()) return 'Indique um título.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'Data inválida.';
    if (startTime && !/^\d{2}:\d{2}$/.test(startTime)) return 'Hora de início inválida.';
    if (endTime && !startTime) return 'Indique a hora de início.';
    if (endTime && !/^\d{2}:\d{2}$/.test(endTime)) return 'Hora de fim inválida.';
    const c = parseCoords(coords);
    if (c === 'invalid') return 'Coordenadas inválidas. Use o formato "38.7527, -9.1847".';
    const known = venue.trim() ? venues.find((v) => normName(v.name) === normName(venue)) : undefined;
    const loc = c ?? (known ? { lat: known.lat, lon: known.lon } : null);
    const tbc = !startTime;
    const start = zonedToUtc(date, tbc ? '00:00' : startTime, tz);
    let end: Date | undefined;
    if (!tbc) {
      end = endTime ? zonedToUtc(date, endTime, tz) : new Date(start.getTime() + sportInfo(sport).minutes * 60000);
      if (end <= start) end = new Date(end.getTime() + 24 * 3600000); // termina depois da meia-noite
    }
    const nowIso = new Date().toISOString();
    return {
      id: editing?.id ?? newId(),
      source: 'manual',
      sport,
      sportChosen: sportChosen || undefined,
      category,
      kind: 'custom',
      competition: competition.trim() || undefined,
      competitionCode: competition.trim() ? normName(competition).toUpperCase().slice(0, 12) : undefined,
      title: title.trim(),
      start: start.toISOString(),
      end: end?.toISOString(),
      timezone: tz,
      timeTbc: tbc || undefined,
      localDate: date,
      venue: venue.trim() || undefined,
      city: city.trim() || undefined,
      lat: loc?.lat,
      lon: loc?.lon,
      locationPrecision: loc ? 'venue' : 'unknown',
      participants: [],
      status: 'scheduled',
      sourceName: 'Evento manual',
      lastSync: nowIso,
      notes: notes.trim() || undefined,
    };
  };

  const candidate = build();
  const dupes = typeof candidate === 'string' ? [] : findDuplicates(candidate, events, tz);

  const save = () => {
    const ev = build();
    if (typeof ev === 'string') {
      setError(ev);
      return;
    }
    if (dupes.length && !dupesAck) {
      setError('Parece já existir um evento igual. Confirme abaixo para guardar mesmo assim.');
      return;
    }
    saveManual(ev);
    const routes = nav.getState()?.routes ?? [];
    // Aberto a partir da Agenda: volta lá e destaca o evento guardado.
    if (routes[routes.length - 2]?.name === 'Agenda') nav.popTo('Agenda', { highlight: ev.id });
    else close();
  };

  return (
    <View style={[fs.root, { paddingTop: insets.top }]}>
      <View style={fs.bar}>
        <IconButton name="close" label="Cancelar" onPress={close} />
        <Text style={fs.barTitle}>{editing ? 'Editar evento' : 'Novo evento'}</Text>
        <Pressable onPress={save} style={fs.save} accessibilityRole="button">
          <Text style={fs.saveText}>Guardar</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: SPACE.lg, paddingBottom: insets.bottom + SPACE.xxl, gap: SPACE.lg }} keyboardShouldPersistTaps="handled">
        <Card padded={false}>
          <Field label="Título">
            <TextInput value={title} onChangeText={onTitle} placeholder="Ex.: Aula de golfe" placeholderTextColor={LABEL} style={fs.input} autoFocus={!editing} />
          </Field>
          <Field label="Competição" last>
            <TextInput value={competition} onChangeText={setCompetition} placeholder="Opcional" placeholderTextColor={LABEL} style={fs.input} />
          </Field>
        </Card>

        <View>
          <Text style={fs.section}>Desporto</Text>
          <View style={fs.chips}>
            {SPORTS.map((s) => (
              <Chip key={s.value} label={s.label} active={sport === s.value} onPress={() => pickSport(s.value)} leading={(c) => <SportIcon sport={s.value} size={16} color={c} />} />
            ))}
          </View>
          {!sportChosen && sport !== 'other' && title.trim() ? <Text style={fs.auto}>Escolhido pelo título. Toque noutro para mudar.</Text> : null}
        </View>
        <View>
          <Text style={fs.section}>Categoria</Text>
          <View style={fs.chips}>
            {CATEGORY_ORDER.map((c) => (
              <Chip key={c} label={CATEGORIES[c].label} active={category === c} onPress={() => setCategory(c)} dot={CATEGORIES[c].color} color={CATEGORIES[c].color} />
            ))}
          </View>
        </View>

        <Card padded={false}>
          <Field label="Data">
            <WebInput type="date" value={date} onChange={setDate} />
          </Field>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ flex: 1, borderRightWidth: 1, borderRightColor: HAIRLINE }}>
              <Field label="Início">
                <WebInput type="time" value={startTime} onChange={setStartTime} />
              </Field>
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Fim">
                <WebInput type="time" value={endTime} onChange={setEndTime} />
              </Field>
            </View>
          </View>
          <Text style={fs.hint}>
            {formatDayLong(date)}
            {startTime ? '' : ' · sem hora: fica como "hora a definir"'} · fuso {tz}
          </Text>
        </Card>

        <Card padded={false}>
          <Field label="Recinto">
            <TextInput value={venue} onChangeText={setVenue} placeholder="Ex.: Estádio da Luz" placeholderTextColor={LABEL} style={fs.input} />
          </Field>
          {venueMatches.length ? (
            <View style={fs.suggest}>
              {venueMatches.map((v) => (
                <Pressable key={v.name} onPress={() => setVenue(v.name)} style={fs.suggestRow}>
                  <Icon name="pin" size={14} color={MUTED} />
                  <Text style={fs.suggestText}>{v.name}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <Field label="Localidade">
            <TextInput value={city} onChangeText={setCity} placeholder="Ex.: Lisboa" placeholderTextColor={LABEL} style={fs.input} />
          </Field>
          <Field label="Coordenadas" last>
            <TextInput value={coords} onChangeText={setCoords} placeholder="lat, lon (opcional)" placeholderTextColor={LABEL} style={fs.input} inputMode="decimal" />
          </Field>
          <Text style={fs.hint}>Para aparecer no mapa, escolha um recinto conhecido ou cole as coordenadas (ex.: do Google Maps). Sem coordenadas o evento fica sem localização.</Text>
        </Card>

        <Card padded={false}>
          <Field label="Notas" last>
            <TextInput value={notes} onChangeText={setNotes} placeholder="Opcional" placeholderTextColor={LABEL} style={[fs.input, { minHeight: 80, textAlignVertical: 'top' }]} multiline />
          </Field>
        </Card>

        {dupes.length ? (
          <Card style={{ backgroundColor: 'var(--ms-warn-bg)', borderColor: 'var(--ms-warn-border)' }}>
            <Text style={[LABEL_TEXT, { color: 'var(--ms-warn-ink)' }]}>Possível duplicado</Text>
            {dupes.slice(0, 3).map((d) => (
              <Text key={d.id} style={fs.dupe}>
                · {eventHeadline(d)} ({d.sourceName})
              </Text>
            ))}
            <Pressable onPress={() => setDupesAck((v) => !v)} style={fs.ack} accessibilityRole="checkbox" accessibilityState={{ checked: dupesAck }}>
              <View style={[fs.box, dupesAck && { backgroundColor: ACCENT, borderColor: ACCENT }]}>{dupesAck ? <Icon name="check" size={13} color="#FFFFFF" strokeWidth={3} /> : null}</View>
              <Text style={fs.ackText}>Guardar mesmo assim</Text>
            </Pressable>
          </Card>
        ) : null}

        {error ? <Text style={fs.error}>{error}</Text> : null}
        <Button label={editing ? 'Guardar alterações' : 'Criar evento'} onPress={save} />
      </ScrollView>
    </View>
  );
}

function Field({ label, children, last }: { label: string; children: React.ReactNode; last?: boolean }) {
  return (
    <View style={[fs.field, !last && { borderBottomWidth: 1, borderBottomColor: HAIRLINE }]}>
      <Text style={fs.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

/** Inputs nativos de data/hora do Safari (rodas iOS). */
function WebInput({ type, value, onChange }: { type: 'date' | 'time'; value: string; onChange: (v: string) => void }) {
  return React.createElement('input', {
    type,
    value,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
    style: {
      font: 'inherit',
      fontSize: 16,
      color: 'var(--ms-ink)',
      background: 'transparent',
      border: 'none',
      outline: 'none',
      padding: 0,
      minHeight: 28,
      width: '100%',
      colorScheme: 'light dark',
    },
  });
}

const fs = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.sm, paddingVertical: SPACE.sm, borderBottomWidth: 1, borderBottomColor: HAIRLINE, backgroundColor: SURFACE },
  barTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: INK },
  save: { paddingHorizontal: SPACE.md, minHeight: 44, justifyContent: 'center' },
  saveText: { fontSize: 16, fontWeight: '700', color: ACCENT },
  field: { paddingHorizontal: SPACE.lg, paddingVertical: 10, gap: 2 },
  fieldLabel: { ...LABEL_TEXT, fontSize: 10.5, color: LABEL },
  input: { fontSize: 16, color: INK, paddingVertical: 4, outlineStyle: 'none' } as any,
  section: { ...LABEL_TEXT, color: LABEL, marginBottom: SPACE.sm, marginLeft: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  auto: { fontSize: 13, color: MUTED, marginTop: SPACE.sm, marginLeft: 2 },
  hint: { fontSize: 12, color: MUTED, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.md, paddingTop: SPACE.xs, lineHeight: 17 },
  suggest: { backgroundColor: SURFACE_2, marginHorizontal: SPACE.md, borderRadius: RADIUS.sm, marginBottom: SPACE.sm },
  suggestRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingHorizontal: SPACE.md, minHeight: 40 },
  suggestText: { fontSize: 14, color: TEXT },
  dupe: { fontSize: 13, color: 'var(--ms-warn-ink)', marginTop: 4 },
  ack: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginTop: SPACE.md, minHeight: 32 },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: MUTED, alignItems: 'center', justifyContent: 'center' },
  ackText: { fontSize: 14, fontWeight: '600', color: INK },
  error: { fontSize: 13.5, color: 'var(--ms-loss)', textAlign: 'center' },
});
