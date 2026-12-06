import React, { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { REMOTE_SOURCES, useEvents, type RemoteSource } from '../store/EventsContext';
import { useThemeMode } from '../store/ThemeContext';
import { DEFAULT_TZ, tzLabel } from '../utils/time';
import { ACCENT, HAIRLINE, INK, LABEL, MUTED, SPACE, TEXT } from '../theme';
import { Screen } from '../components/Screen';
import { Button, Card, ListRow, SectionHeader, Segmented, Sheet } from '../components/ui';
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
    <Screen title="Definições">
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

      <SectionHeader title="Sincronização" action="Actualizar tudo" onAction={() => ev.sync(undefined, true)} />
      <Card padded={false}>
        {REMOTE_SOURCES.map((src, i) => {
          const st = ev.sources[src];
          const on = ev.prefs.enabled[src];
          const status = !on ? 'Desactivada' : ev.syncing[src] ? 'A sincronizar…' : st.error ? `Erro: ${st.error}` : st.lastSync ? `Actualizado ${relativeTime(st.lastSync)}` : 'Ainda não sincronizado';
          return (
            <View key={src} style={[ss.srcRow, i > 0 && { borderTopWidth: 1, borderTopColor: HAIRLINE }]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={ss.srcTitle}>{SOURCE_NAME[src]}</Text>
                <Text style={[ss.srcDetail, st.error && on ? { color: 'var(--ms-loss)' } : null]} numberOfLines={2}>
                  {status}
                  {on && st.upstreamUpdatedAt ? ` · dados da fonte de ${relativeTime(st.upstreamUpdatedAt)}` : ''}
                </Text>
              </View>
              {on ? (
                <Pressable onPress={() => ev.sync(src, true)} style={ss.refresh} accessibilityRole="button" accessibilityLabel={`Actualizar ${SOURCE_NAME[src]}`}>
                  <Icon name="refresh" size={18} color={ACCENT} />
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </Card>
      <Text style={ss.note}>
        {ev.online ? 'Actualização automática ao abrir a app: jogos dos miúdos a cada 30 min, Benfica a cada 3 h, F1 a cada 6 h.' : 'Sem ligação. A mostrar os últimos dados guardados.'}
      </Text>

      <SectionHeader title="Eventos" />
      <Card padded={false}>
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
          <Text style={{ fontWeight: '800', color: INK }}>Matias Sports</Text> · da família Matias Foot
        </Text>
        <Text style={ss.credits}>
          Futebol de formação: zerozero.pt via Matias Foot. Benfica: fixtur.es. Fórmula 1: Jolpica-F1 (dados não oficiais). Mapa: © OpenStreetMap, OpenFreeMap, MapLibre. Os horários podem mudar; confirme sempre na fonte oficial.
        </Text>
      </Card>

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

const ss = StyleSheet.create({
  srcRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, minHeight: 56 },
  srcTitle: { fontSize: 15, fontWeight: '700', color: INK },
  srcDetail: { fontSize: 12.5, color: MUTED, marginTop: 2 },
  refresh: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 12, color: MUTED, marginTop: SPACE.sm, lineHeight: 17, paddingHorizontal: 2 },
  div: { height: 1, backgroundColor: HAIRLINE, marginLeft: SPACE.lg },
  about: { fontSize: 15, color: TEXT },
  credits: { fontSize: 12, color: MUTED, marginTop: SPACE.sm, lineHeight: 17 },
  restore: { fontSize: 14, fontWeight: '700', color: ACCENT },
});
