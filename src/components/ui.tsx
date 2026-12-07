import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ACCENT,
  ACCENT_INK,
  BACKDROP,
  CARD_SHADOW,
  HAIRLINE,
  INK,
  LABEL,
  LABEL_TEXT,
  MUTED,
  RADIUS,
  SPACE,
  SURFACE,
  SURFACE_2,
  TEXT,
  darken,
  hexToRgb,
  tint,
} from '../theme';
import { Icon, type IconName } from './Icon';

// Primitivos partilhados por todos os ecrãs: cartões arredondados com sombra
// suave, texto em sentence case, alvos de toque ≥ 44 px, estados de pressão
// discretos.

export function Card({ children, style, onPress, padded = true }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; padded?: boolean }) {
  const body = [s.card, padded && s.cardPad, style];
  if (!onPress) return <View style={body}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [body, pressed && s.pressed]} accessibilityRole="button">
      {children}
    </Pressable>
  );
}

export function Label({ children, color = LABEL, style }: { children: React.ReactNode; color?: string; style?: object }) {
  return <Text style={[LABEL_TEXT, { color }, style]}>{children}</Text>;
}

export function SectionHeader({ title, action, onAction, right }: { title: string; action?: string; onAction?: () => void; right?: React.ReactNode }) {
  return (
    <View style={s.section}>
      <Label>{title}</Label>
      {right}
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button">
          <Text style={s.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Pílula: preenchida (ex.: CASA) ou contornada (ex.: FORA). */
export function Pill({ label, color = MUTED, filled = false, small = false }: { label: string; color?: string; filled?: boolean; small?: boolean }) {
  return (
    <View
      style={[
        s.pill,
        small && s.pillSmall,
        filled ? { backgroundColor: color, borderColor: color } : { borderColor: tint(color, 55), backgroundColor: tint(color, 8) },
      ]}
    >
      <Text style={[s.pillText, small && s.pillTextSmall, { color: filled ? '#FFFFFF' : color }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
  color = ACCENT,
  dot,
  icon,
  leading,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  color?: string;
  dot?: string;
  icon?: IconName;
  /** Ícone próprio (p.ex. o da modalidade); recebe a cor do estado. */
  leading?: (color: string) => React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [s.chip, active ? { backgroundColor: tint(color, 14), borderColor: tint(color, 60) } : null, pressed && s.pressed]}
    >
      {dot ? <View style={[s.chipDot, { backgroundColor: dot, opacity: active ? 1 : 0.35 }]} /> : null}
      {icon ? <Icon name={icon} size={15} color={active ? color : MUTED} /> : null}
      {leading ? leading(active ? color : MUTED) : null}
      <Text style={[s.chipText, { color: active ? INK : MUTED }]}>{label}</Text>
    </Pressable>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={s.seg} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.segItem, on && s.segOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[s.segText, on && s.segTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Button({
  label,
  onPress,
  icon,
  kind = 'primary',
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'quiet' | 'quiet-danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const fg =
    kind === 'primary'
      ? ACCENT_INK
      : kind === 'danger' || kind === 'quiet-danger'
        ? 'var(--ms-loss)'
        : kind === 'ghost'
          ? ACCENT
          : kind === 'quiet'
            ? MUTED
            : INK;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        s.btn,
        kind === 'primary' && { backgroundColor: ACCENT },
        kind === 'secondary' && { backgroundColor: SURFACE_2, borderColor: HAIRLINE, borderWidth: 1 },
        kind === 'danger' && { backgroundColor: tint('var(--ms-loss)', 10) },
        (kind === 'ghost' || kind === 'quiet' || kind === 'quiet-danger') && { backgroundColor: 'transparent' },
        pressed && s.pressed,
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text style={[s.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ name, onPress, label, color = INK, active, size = 20 }: { name: IconName; onPress: () => void; label: string; color?: string; active?: boolean; size?: number }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [s.iconBtn, active && { backgroundColor: tint(ACCENT, 14) }, pressed && s.pressed]}
    >
      <Icon name={name} size={size} color={active ? ACCENT : color} />
    </Pressable>
  );
}

export function EmptyState({ label, detail, icon = 'calendar', tone = 'neutral', action }: { label: string; detail?: string; icon?: IconName; tone?: 'neutral' | 'warn'; action?: React.ReactNode }) {
  const c = tone === 'warn' ? 'var(--ms-warn-ink)' : MUTED;
  return (
    <View style={s.empty}>
      <View style={[s.emptyIcon, { backgroundColor: tone === 'warn' ? 'var(--ms-warn-bg)' : SURFACE_2 }]}>
        <Icon name={icon} size={22} color={c} />
      </View>
      <Text style={[s.emptyLabel, { color: tone === 'warn' ? c : TEXT }]}>{label}</Text>
      {detail ? <Text style={s.emptyDetail}>{detail}</Text> : null}
      {action}
    </View>
  );
}

/** Faixa de gradiente sem dependências (24 fatias, cor base como fallback). Exige hex. */
export function GradientBand({ from, to, height = 4, style }: { from: string; to?: string; height?: number; style?: StyleProp<ViewStyle> }) {
  const end = to ?? darken(from, 0.62);
  const [r1, g1, b1] = hexToRgb(from);
  const [r2, g2, b2] = hexToRgb(end);
  const n = 24;
  return (
    <View style={[{ height, flexDirection: 'row', backgroundColor: from, overflow: 'hidden' }, style]}>
      {Array.from({ length: n }, (_, i) => {
        const t = i / (n - 1);
        const c = `rgb(${Math.round(r1 + (r2 - r1) * t)}, ${Math.round(g1 + (g2 - g1) * t)}, ${Math.round(b1 + (b2 - b1) * t)})`;
        return <View key={i} style={{ flex: 1, backgroundColor: c }} />;
      })}
    </View>
  );
}

/** Folha inferior (bottom sheet) modal, com zona segura. */
export function Sheet({ visible, onClose, title, children, scroll = true }: { visible: boolean; onClose: () => void; title?: string; children: React.ReactNode; scroll?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.sheetWrap}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: BACKDROP }]} onPress={onClose} accessibilityLabel="Fechar" />
        <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, SPACE.lg) }]}>
          <View style={s.grabber} />
          {title ? (
            <View style={s.sheetHead}>
              <Text style={s.sheetTitle}>{title}</Text>
              <IconButton name="close" label="Fechar" onPress={onClose} color={MUTED} />
            </View>
          ) : null}
          {scroll ? <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: SPACE.lg }}>{children}</ScrollView> : children}
        </View>
      </View>
    </Modal>
  );
}

export function Row({ children, style, gap = SPACE.sm }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: HAIRLINE }} />;
}

export function ListRow({ title, detail, right, onPress, icon }: { title: string; detail?: string; right?: React.ReactNode; onPress?: () => void; icon?: IconName }) {
  const content = (
    <>
      {icon ? (
        <View style={s.listIcon}>
          <Icon name={icon} size={18} color={ACCENT} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.listTitle} numberOfLines={1}>
          {title}
        </Text>
        {detail ? (
          <Text style={s.listDetail} numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      {right}
    </>
  );
  if (!onPress) return <View style={s.listRow}>{content}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.listRow, pressed && s.pressed]} accessibilityRole="button">
      {content}
    </Pressable>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }} accessibilityLabel={label} hitSlop={8}>
      <View style={[s.toggle, { backgroundColor: value ? 'var(--ms-win)' : HAIRLINE }]}>
        <View style={[s.knob, { transform: [{ translateX: value ? 20 : 0 }] }]} />
      </View>
    </Pressable>
  );
}

export const s = StyleSheet.create({
  card: { backgroundColor: SURFACE, borderRadius: RADIUS.lg, ...CARD_SHADOW },
  cardPad: { padding: SPACE.lg },
  pressed: { opacity: 0.7 },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACE.xl, marginBottom: SPACE.sm, paddingHorizontal: 2, gap: SPACE.sm },
  sectionAction: { color: ACCENT, fontSize: 15, fontWeight: '400' },
  pill: { borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  pillSmall: { paddingHorizontal: 6, paddingVertical: 1 },
  pillText: { fontSize: 13, fontWeight: '600' },
  pillTextSmall: { fontSize: 13 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: HAIRLINE, backgroundColor: SURFACE },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontSize: 15, fontWeight: '400' },
  seg: { flexDirection: 'row', backgroundColor: SURFACE_2, borderRadius: 12, padding: 3, borderWidth: 1, borderColor: HAIRLINE },
  segItem: { flex: 1, minHeight: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 9, paddingHorizontal: 8 },
  segOn: { backgroundColor: SURFACE, boxShadow: '0 1px 4px rgba(16,24,40,0.12)' } as any,
  segText: { fontSize: 15, fontWeight: '400', color: MUTED },
  segTextOn: { color: INK, fontWeight: '600' },
  btn: { minHeight: 48, borderRadius: 14, paddingHorizontal: SPACE.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm },
  btnText: { fontSize: 17, fontWeight: '600' },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingVertical: SPACE.xl, paddingHorizontal: SPACE.lg, gap: SPACE.sm },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  emptyLabel: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  emptyDetail: { fontSize: 13, color: MUTED, textAlign: 'center', lineHeight: 18, maxWidth: 300 },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: SURFACE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '86%',
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingTop: SPACE.sm,
  },
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: HAIRLINE, marginBottom: SPACE.xs },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: SPACE.lg, paddingRight: SPACE.xs },
  sheetTitle: { fontSize: 17, fontWeight: '600', color: INK, flex: 1 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 56, paddingVertical: SPACE.sm },
  listIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: tint(ACCENT, 12), alignItems: 'center', justifyContent: 'center' },
  listTitle: { fontSize: 15, fontWeight: '400', color: INK },
  listDetail: { fontSize: 13, color: MUTED, marginTop: 2, lineHeight: 17 },
  toggle: { width: 50, height: 30, borderRadius: 15, padding: 2 },
  knob: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', boxShadow: '0 1px 3px rgba(0,0,0,0.25)' } as any,
});
