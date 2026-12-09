import React, { useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Category } from '../model/types';
import { DEFAULT_DURATION_MIN, DEFAULT_MARGIN_MIN, defaultAttendanceFor, type Attendance, type Home } from '../utils/plan';
import { REMOTE_SOURCES, useEvents, type RemoteSource } from '../store/EventsContext';
import { useThemeMode } from '../store/ThemeContext';
import { DEFAULT_TZ, tzLabel } from '../utils/time';
import { ACCENT, ALERT, HAIRLINE, INK, LABEL, MUTED, RADIUS, SPACE, SURFACE_2, TEXT } from '../theme';
import { Screen } from '../components/Screen';
import { Button, Card, ListRow, SectionHeader, Segmented, Sheet, Toggle } from '../components/ui';
import { relativeTime, useNow } from '../components/SyncStatus';
import { Icon } from '../components/Icon';
import { useGo } from '../navigation';

const SOURCE_NAME: Record<RemoteSource, string> = { tomas: 'Tomás', vasco: 'Vasco', benfica: 'SL Benfica', selecao: 'Seleção Nacional', f1: 'Fórmula 1' };

function deviceTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TZ;
  } catch {
    return DEFAULT_TZ;
  }
}

const TIMEZONES = [
  { tz: 'Europe/Lisbon', label: 'Lisboa / Porto' },
  { tz: 'Atlantic/Madeira', label: 'Madeira' },
  { tz: 'Atlantic/Azores', label: 'Açores' },
  { tz: 'Europe/London', label: 'Londres' },
  { tz: 'Europe/Madrid', label: 'Madrid / Paris' },
];

export default function SettingsScreen() {
  const ev = useEvents();
  const { mode, setMode } = useThemeMode();
  const go = useGo();
  useNow(30000);
  const [tzOpen, setTzOpen] = useState(false);
  const [homeOpen, setHomeOpen] = useState(false);
  const [srcOpen, setSrcOpen] = useState<RemoteSource | null>(null);
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const tz = ev.prefs.timezone;
  const dev = deviceTz();
  const tzOptions = TIMEZONES.some((t) => t.tz === dev) ? TIMEZONES : [...TIMEZONES, { tz: dev, label: `Dispositivo (${dev})` }];

  const exportJson = () => {
    const data = JSON.stringify(ev.exportData(), null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `matias-sports-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setMessage('Cópia exportada.');
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const err = ev.importData(JSON.parse(await file.text()));
      setMessage(err ?? 'Dados importados.');
    } catch {
      setMessage('Ficheiro inválido.');
    }
  };

  return (
    <Screen title="Definições" onBack={go.back} backLabel="Início">
      <SectionHeader title="Casa" />
      <Card padded={false}>
        <ListRow
          icon="home"
          title={ev.prefs.home ? ev.prefs.home.label : 'Definir a morada de casa'}
          detail={ev.prefs.home ? 'Ponto de partida para a hora de saída' : 'Para calcular a hora de saída e o tempo de viagem'}
          onPress={() => setHomeOpen(true)}
          right={<Icon name="chevron-right" size={16} color={LABEL} />}
        />
      </Card>
      <Text style={ss.note}>Guardada só neste dispositivo.</Text>

      <SectionHeader title="Fontes" />
      <Card padded={false}>
        {REMOTE_SOURCES.map((src, i) => {
          const st = ev.sources[src];
          const on = ev.prefs.enabled[src];
          const att = defaultAttendanceFor(src as Category, ev.prefs);
          const status = !on ? 'Desactivada' : ev.syncing[src] ? 'A sincronizar…' : st.error ? `Erro: ${st.error}` : st.lastSync ? `Actualizado ${relativeTime(st.lastSync)}` : 'Ainda não sincronizado';
          return (
            <Pressable key={src} onPress={() => setSrcOpen(src)} style={[ss.srcRow, i > 0 && { borderTopWidth: 1, borderTopColor: HAIRLINE }]} accessibilityRole="button">
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={ss.srcTitle}>{SOURCE_NAME[src]}</Text>
                <Text style={[ss.srcDetail, st.error && on ? { color: ALERT } : null]} numberOfLines={1}>
                  {on ? `${att === 'vou' ? 'Vou' : 'Vejo'} · ` : ''}
                  {status}
                </Text>
              </View>
              <Icon name="chevron-right" size={16} color={LABEL} />
            </Pressable>
          );
        })}
      </Card>
      <Text style={ss.note}>{ev.online ? 'Actualizam sozinhas ao abrir a app.' : 'Sem ligação. A mostrar os últimos dados guardados.'}</Text>

      <SectionHeader title="Aparência" />
      <Segmented
        options={[
          { value: 'auto', label: 'Auto' },
          { value: 'light', label: 'Claro' },
          { value: 'dark', label: 'Escuro' },
        ]}
        value={mode}
        onChange={setMode}
      />

      <SectionHeader title="Fuso horário" />
      <Card padded={false}>
        <ListRow icon="clock" title={tzOptions.find((t) => t.tz === tz)?.label ?? tz} detail={`${tzLabel(tz)} · todas as horas são mostradas neste fuso`} onPress={() => setTzOpen(true)} right={<Icon name="chevron-right" size={16} color={LABEL} />} />
      </Card>

      <SectionHeader title="Mais" />
      <Card padded={false}>
        <ListRow icon="compass" title="Descobrir" detail="Competições, sugestões e outras fontes" onPress={() => go.discover()} right={<Icon name="chevron-right" size={16} color={LABEL} />} />
        <View style={ss.div} />
        <ListRow icon="plus" title="Novo evento manual" onPress={() => go.newEvent()} right={<Icon name="chevron-right" size={16} color={LABEL} />} />
        <View style={ss.div} />
        <ListRow icon="eye-off" title="Eventos escondidos" detail={`${ev.prefs.hiddenIds.length} escondidos`} onPress={() => setHiddenOpen(true)} right={<Icon name="chevron-right" size={16} color={LABEL} />} />
        <View style={ss.div} />
        <ListRow icon="external" title="Exportar cópia (JSON)" detail={`${ev.manual.length} eventos manuais e preferências`} onPress={exportJson} />
        <View style={ss.div} />
        <ListRow icon="refresh" title="Importar cópia" detail="Junta eventos manuais de um ficheiro exportado" onPress={() => fileRef.current?.click()} />
      </Card>
      {Platform.OS === 'web'
        ? React.createElement('input', {
            ref: fileRef,
            type: 'file',
            accept: 'application/json,.json',
            style: { display: 'none' },
            onChange: (e: { target: HTMLInputElement }) => {
              onFile(e.target.files?.[0]);
              e.target.value = '';
            },
          })
        : null}
      {message ? <Text style={[ss.note, { color: TEXT }]}>{message}</Text> : null}

      <SectionHeader title="Dados" />
      {confirmClear ? (
        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          <Button label="Cancelar" kind="secondary" onPress={() => setConfirmClear(false)} style={{ flex: 1 }} />
          <Button
            label="Limpar"
            kind="danger"
            onPress={() => {
              ev.clearCache();
              setConfirmClear(false);
              setMessage('Cache limpa. A sincronizar de novo…');
            }}
            style={{ flex: 1 }}
          />
        </View>
      ) : (
        <Button label="Limpar dados sincronizados" kind="ghost" icon="trash" onPress={() => setConfirmClear(true)} />
      )}
      <Text style={ss.note}>Os eventos manuais e as preferências ficam guardados apenas neste dispositivo. Limpar a cache não os apaga.</Text>

      <SectionHeader title="Sobre" />
      <Card>
        <Text style={ss.about}>
          <Text style={{ fontWeight: '600', color: INK }}>Matias Sports</Text>
        </Text>
        <Text style={ss.credits}>
          Futebol de formação: zerozero.pt via Matias Foot. Benfica: fixtur.es. Fórmula 1: Jolpica-F1 (dados não oficiais) e f1calendar.com (sportstimes/f1) enquanto a época seguinte não chega à Jolpica. Mapa: © OpenStreetMap, OpenFreeMap, MapLibre. Os horários podem mudar; confirme sempre na fonte oficial.
        </Text>
      </Card>

      <HomeSheet visible={homeOpen} onClose={() => setHomeOpen(false)} home={ev.prefs.home} onSave={(home) => ev.setPrefs({ home })} />
      {srcOpen ? <SourceSheet src={srcOpen} onClose={() => setSrcOpen(null)} /> : null}

      <Sheet visible={tzOpen} onClose={() => setTzOpen(false)} title="Fuso horário">
        <Card padded={false}>
          {tzOptions.map((t, i) => (
            <React.Fragment key={t.tz}>
              {i > 0 ? <View style={ss.div} /> : null}
              <ListRow
                title={t.label}
                detail={tzLabel(t.tz)}
                onPress={() => {
                  ev.setPrefs({ timezone: t.tz });
                  setTzOpen(false);
                }}
                right={t.tz === tz ? <Icon name="check" size={18} color={ACCENT} /> : undefined}
              />
            </React.Fragment>
          ))}
        </Card>
      </Sheet>

      <Sheet visible={hiddenOpen} onClose={() => setHiddenOpen(false)} title="Eventos escondidos">
        {ev.prefs.hiddenIds.length ? (
          <Card padded={false}>
            {ev.prefs.hiddenIds.map((id, i) => {
              const e = ev.byId.get(id);
              return (
                <React.Fragment key={id}>
                  {i > 0 ? <View style={ss.div} /> : null}
                  <ListRow title={e?.title ?? 'Evento já não disponível'} detail={e?.competition} onPress={() => ev.hideEvent(id, false)} right={<Text style={ss.restore}>Mostrar</Text>} />
                </React.Fragment>
              );
            })}
          </Card>
        ) : (
          <Text style={ss.note}>Não há eventos escondidos.</Text>
        )}
      </Sheet>
    </Screen>
  );
}

const MARGIN_OPTIONS = ['0', '10', '15', '30', '45'] as const;
const DURATION_OPTIONS = ['60', '90', '105', '120', '150'] as const;
const nearest = (opts: readonly string[], v: number) => opts.reduce((a, b) => (Math.abs(Number(b) - v) < Math.abs(Number(a) - v) ? b : a));

function SourceSheet({ src, onClose }: { src: RemoteSource; onClose: () => void }) {
  const ev = useEvents();
  const cat = src as Category;
  const st = ev.sources[src];
  const on = ev.prefs.enabled[src];
  const att = defaultAttendanceFor(cat, ev.prefs);
  const margin = ev.prefs.marginMin[cat] ?? DEFAULT_MARGIN_MIN;
  const duration = ev.prefs.durationMin[cat] ?? DEFAULT_DURATION_MIN[cat];
  return (
    <Sheet visible onClose={onClose} title={SOURCE_NAME[src]}>
      <View style={{ gap: SPACE.lg, paddingBottom: SPACE.lg }}>
        <View style={ss.toggleRow}>
          <Text style={ss.srcTitle}>Mostrar esta fonte</Text>
          <Toggle value={on} onChange={(v) => ev.setSourceEnabled(src, v)} label="Mostrar esta fonte" />
        </View>
        <View style={{ gap: SPACE.sm }}>
          <Text style={ss.label}>Por omissão</Text>
          <Segmented<Attendance>
            options={[
              { value: 'vou', label: 'Vou' },
              { value: 'vejo', label: 'Vejo' },
            ]}
            value={att}
            onChange={(v) => ev.setPrefs({ defaultAttendance: { ...ev.prefs.defaultAttendance, [cat]: v } })}
          />
          <Text style={ss.hint}>Pode mudar cada jogo na sua folha.</Text>
        </View>
        <View style={{ gap: SPACE.sm }}>
          <Text style={ss.label}>Chegar antes (min)</Text>
          <Segmented options={MARGIN_OPTIONS.map((v) => ({ value: v, label: v }))} value={nearest(MARGIN_OPTIONS, margin)} onChange={(v) => ev.setPrefs({ marginMin: { ...ev.prefs.marginMin, [cat]: Number(v) } })} />
        </View>
        <View style={{ gap: SPACE.sm }}>
          <Text style={ss.label}>Duração (min)</Text>
          <Segmented options={DURATION_OPTIONS.map((v) => ({ value: v, label: v }))} value={nearest(DURATION_OPTIONS, duration)} onChange={(v) => ev.setPrefs({ durationMin: { ...ev.prefs.durationMin, [cat]: Number(v) } })} />
          <Text style={ss.hint}>Usada para ver se dá tempo de chegar ao jogo seguinte.</Text>
        </View>
        <View style={ss.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={ss.srcTitle}>Sincronização</Text>
            <Text style={[ss.srcDetail, st.error ? { color: ALERT } : null]}>{ev.syncing[src] ? 'A sincronizar…' : st.error ? `Erro: ${st.error}` : st.lastSync ? `Actualizado ${relativeTime(st.lastSync)}` : 'Ainda não sincronizado'}</Text>
          </View>
          {on ? (
            <Pressable onPress={() => ev.sync(src, true)} style={ss.refresh} accessibilityRole="button" accessibilityLabel={`Actualizar ${SOURCE_NAME[src]}`}>
              <Icon name="refresh" size={18} color={ACCENT} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Sheet>
  );
}

function HomeSheet({ visible, onClose, home, onSave }: { visible: boolean; onClose: () => void; home: Home | null; onSave: (h: Home | null) => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Home[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = (h: Home | null) => {
    onSave(h);
    setQ('');
    setResults(null);
    setError(null);
    onClose();
  };
  const search = async () => {
    if (q.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`/api/geocode?q=${encodeURIComponent(q.trim())}`);
      if (!r.ok) throw new Error();
      const list = (await r.json()) as Home[];
      setResults(list);
    } catch {
      setError('Não foi possível pesquisar. Tente outra vez.');
    } finally {
      setBusy(false);
    }
  };
  const locate = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Localização indisponível neste dispositivo.');
      return;
    }
    setBusy(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lon = Number(pos.coords.longitude.toFixed(5));
        let label = 'A minha localização';
        try {
          const r = await fetch(`/api/geocode?lat=${lat}&lon=${lon}`);
          if (r.ok) label = ((await r.json()) as Home).label || label;
        } catch {
          /* fica a etiqueta genérica */
        }
        setBusy(false);
        save({ lat, lon, label });
      },
      () => {
        setBusy(false);
        setError('Sem acesso à localização.');
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Casa">
      <View style={{ gap: SPACE.md, paddingBottom: SPACE.lg }}>
        {home ? <Text style={ss.hint}>Actual: {home.label}</Text> : null}
        <View style={ss.search}>
          <Icon name="search" size={17} color={MUTED} />
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={search} returnKeyType="search" placeholder="Rua, número, localidade" placeholderTextColor={LABEL} style={ss.searchInput} accessibilityLabel="Morada" />
          {busy ? <ActivityIndicator size="small" /> : null}
        </View>
        <Button label="Procurar" kind="secondary" onPress={search} disabled={q.trim().length < 3 || busy} />
        {results ? (
          results.length ? (
            <Card padded={false}>
              {results.map((r, i) => (
                <React.Fragment key={`${r.lat},${r.lon}`}>
                  {i > 0 ? <View style={ss.div} /> : null}
                  <ListRow icon="pin" title={r.label} onPress={() => save(r)} />
                </React.Fragment>
              ))}
            </Card>
          ) : (
            <Text style={ss.hint}>Sem resultados.</Text>
          )
        ) : null}
        <Button label="Usar a minha localização" kind="ghost" icon="locate" onPress={locate} disabled={busy} />
        {home ? <Button label="Remover a casa" kind="ghost" icon="trash" onPress={() => save(null)} /> : null}
        {error ? <Text style={[ss.hint, { color: ALERT }]}>{error}</Text> : null}
        <Text style={ss.hint}>A morada fica só neste dispositivo. A pesquisa usa o OpenStreetMap.</Text>
      </View>
    </Sheet>
  );
}

const ss = StyleSheet.create({
  srcRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, minHeight: 56 },
  srcTitle: { fontSize: 15, fontWeight: '600', color: INK },
  srcDetail: { fontSize: 13, color: MUTED, marginTop: 2 },
  refresh: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 13, color: MUTED, marginTop: SPACE.sm, lineHeight: 18, paddingHorizontal: 2 },
  div: { height: 1, backgroundColor: HAIRLINE, marginLeft: SPACE.lg },
  about: { fontSize: 15, color: TEXT },
  credits: { fontSize: 13, color: MUTED, marginTop: SPACE.sm, lineHeight: 18 },
  restore: { fontSize: 15, fontWeight: '600', color: ACCENT },
  label: { fontSize: 13, fontWeight: '600', color: MUTED },
  hint: { fontSize: 13, color: MUTED, lineHeight: 18 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md, minHeight: 44 },
  search: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, backgroundColor: SURFACE_2, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, minHeight: 44 },
  searchInput: { flex: 1, fontSize: 17, color: INK, outlineStyle: 'none' } as any,
});
