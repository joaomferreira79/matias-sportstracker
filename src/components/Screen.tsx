import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ACCENT, BG, INK, LABEL_TEXT, MUTED, SPACE } from '../theme';
import { Icon } from './Icon';

/** Espaço no fim do scroll (já não há tab bar; o Início tem o botão Agenda). */
export const BOTTOM_GAP = 24;

/** Ecrã com título grande ao estilo iOS, zona segura e espaço no fim. */
export function Screen({
  title,
  eyebrow,
  right,
  children,
  scroll = true,
  padded = true,
  header,
  scrollRef,
  customHead,
  subtitle,
  onBack,
  backLabel = 'Voltar',
  ...rest
}: {
  title: string;
  eyebrow?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  header?: React.ReactNode;
  scrollRef?: React.Ref<ScrollView>;
  /** Substitui o título grande (ex.: hero da Home). Recebe a margem superior segura. */
  customHead?: (topInset: number) => React.ReactNode;
  /** Linha por baixo do título (15, cinzento). */
  subtitle?: React.ReactNode;
  /** Ecrãs empilhados (Descobrir, …): botão de voltar por cima do título. */
  onBack?: () => void;
  backLabel?: string;
} & ScrollViewProps) {
  const insets = useSafeAreaInsets();
  const head = customHead ? customHead(insets.top) : (
    <View style={[sc.head, { paddingTop: insets.top + SPACE.md }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        {onBack ? (
          <Pressable onPress={onBack} style={sc.back} accessibilityRole="button" accessibilityLabel={backLabel} hitSlop={8}>
            <Icon name="chevron-left" size={20} color={ACCENT} />
            <Text style={sc.backText}>{backLabel}</Text>
          </Pressable>
        ) : null}
        {eyebrow ? <Text style={sc.eyebrow}>{eyebrow}</Text> : null}
        <Text style={sc.title} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (typeof subtitle === 'string' ? <Text style={sc.subtitle}>{subtitle}</Text> : subtitle) : null}
      </View>
      {right ? <View style={sc.right}>{right}</View> : null}
    </View>
  );
  const bottom = insets.bottom + BOTTOM_GAP + SPACE.xl;
  if (!scroll) {
    return (
      <View style={sc.root}>
        {head}
        {header}
        <View style={{ flex: 1 }}>{children}</View>
      </View>
    );
  }
  return (
    <View style={sc.root}>
      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingBottom: bottom }} keyboardShouldPersistTaps="handled" {...rest}>
        {head}
        {header}
        <View style={padded ? sc.pad : undefined}>{children}</View>
      </ScrollView>
    </View>
  );
}

const sc = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  head: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: SPACE.lg, paddingBottom: SPACE.md, gap: SPACE.sm },
  eyebrow: { ...LABEL_TEXT, color: MUTED, marginBottom: 2 },
  title: { fontSize: 28, fontWeight: '700', color: INK, letterSpacing: -0.3 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: -4 },
  pad: { paddingHorizontal: SPACE.lg },
  subtitle: { fontSize: 15, color: MUTED, marginTop: 2 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -6, marginBottom: SPACE.sm, alignSelf: 'flex-start', minHeight: 32 },
  backText: { fontSize: 17, color: ACCENT },
});
