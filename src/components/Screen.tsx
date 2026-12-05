import React from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BG, INK, LABEL_TEXT, MUTED, SPACE } from '../theme';

export const TAB_BAR_HEIGHT = 58;

/** Ecrã com título grande ao estilo iOS, zona segura e espaço para a tab bar. */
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
} & ScrollViewProps) {
  const insets = useSafeAreaInsets();
  const head = customHead ? customHead(insets.top) : (
    <View style={[sc.head, { paddingTop: insets.top + SPACE.md }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        {eyebrow ? <Text style={sc.eyebrow}>{eyebrow}</Text> : null}
        <Text style={sc.title} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
      </View>
      {right ? <View style={sc.right}>{right}</View> : null}
    </View>
  );
  const bottom = insets.bottom + TAB_BAR_HEIGHT + SPACE.xl;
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
  title: { fontSize: 32, fontWeight: '800', color: INK, letterSpacing: -0.6 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: -4 },
  pad: { paddingHorizontal: SPACE.lg },
});
