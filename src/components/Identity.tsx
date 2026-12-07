import React from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { Category } from '../model/types';

// Fundo de identidade do destaque do Início e do cabeçalho das páginas de
// fonte: o gradiente de quem joga (igual em claro e escuro), uma luz radial
// suave e, por cima, as curvas de nível da paleta Frio em baixa opacidade —
// a assinatura da marca. Desenho próprio, sem fotos.

export type IdentityKey = Category | 'frio';

interface Identity {
  /** Gradiente de base (CSS). */
  base: string;
  /** Faixa ou traço próprio (Seleção: verde e vermelho; F1: traço laranja). */
  accent?: 'flag' | 'f1';
}

export const IDENTITY: Record<IdentityKey, Identity> = {
  tomas: { base: 'radial-gradient(120% 90% at 75% 18%, #F03A3A 0%, #CC0000 40%, #6A0404 100%)' },
  vasco: { base: 'radial-gradient(120% 90% at 75% 18%, #2BCF82 0%, #00A859 40%, #004A29 100%)' },
  benfica: { base: 'radial-gradient(120% 90% at 75% 18%, #C8243A 0%, #8E0F1C 42%, #3C050C 100%)' },
  selecao: { base: 'radial-gradient(120% 90% at 75% 18%, #2E6CC0 0%, #123A6E 45%, #061529 100%)', accent: 'flag' },
  f1: { base: 'radial-gradient(120% 90% at 75% 18%, #3A3A48 0%, #17171F 52%, #08080C 100%)', accent: 'f1' },
  other: { base: 'radial-gradient(120% 90% at 75% 18%, #6A7BA0 0%, #3E4A66 45%, #1A2030 100%)' },
  frio: { base: 'radial-gradient(120% 90% at 75% 18%, #2A6EF0 0%, #123E8F 45%, #0B1A2E 100%)' },
};

/** Curvas de nível (paleta Frio) como imagem SVG em data URI, geradas uma vez. */
const CONTOURS = (() => {
  const paths: string[] = [];
  const centers: [number, number, number][] = [
    [300, 130, 15],
    [60, 360, 11],
  ];
  for (const [cx, cy, n] of centers) {
    for (let k = 1; k <= n; k++) {
      const r = k * 22;
      let d = '';
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        const w = r + Math.sin(a * 3 + k * 0.7) * (4 + k * 0.6) + Math.cos(a * 5 - k) * 3;
        d += (i ? 'L' : 'M') + (cx + Math.cos(a) * w * 1.25).toFixed(1) + ' ' + (cy + Math.sin(a) * w * 0.85).toFixed(1);
      }
      paths.push(`<path d="${d}Z" fill="none" stroke="#5BD8F5" stroke-opacity="${(0.34 * (1 - k / (n + 4))).toFixed(3)}" stroke-width="1"/>`);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 480" preserveAspectRatio="xMidYMid slice">${paths.join('')}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
})();

const GLOW = 'radial-gradient(70% 55% at 12% 88%, rgba(18,181,168,0.26) 0%, rgba(18,181,168,0) 100%), radial-gradient(60% 50% at 80% 12%, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 100%)';
const F1_STROKE = 'linear-gradient(112deg, transparent 0 66%, rgba(255,79,31,0.0) 66%, rgba(255,79,31,0.35) 66.6%, #FF4F1F 67%, #FF7A3D 67.9%, rgba(255,79,31,0.35) 68.3%, transparent 69%)';
const FLAG = 'linear-gradient(90deg, #046A38 0 40%, #DA291C 40% 100%)';

/** Camadas de fundo de uma identidade (preenche o pai). */
export function IdentityBackdrop({ id, style, contours = true }: { id: IdentityKey; style?: StyleProp<ViewStyle>; contours?: boolean }) {
  const it = IDENTITY[id] ?? IDENTITY.frio;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <View style={[StyleSheet.absoluteFill, { backgroundImage: it.base } as any]} />
      <View style={[StyleSheet.absoluteFill, { backgroundImage: GLOW } as any]} />
      {it.accent === 'f1' ? <View style={[StyleSheet.absoluteFill, { backgroundImage: F1_STROKE, opacity: 0.9 } as any]} /> : null}
      {contours ? <View style={[StyleSheet.absoluteFill, { backgroundImage: CONTOURS, backgroundSize: 'cover', backgroundPosition: 'center' } as any]} /> : null}
      {it.accent === 'flag' ? <View style={[ib.flag, { backgroundImage: FLAG } as any]} /> : null}
    </View>
  );
}

/** Pilha de fundos com transição: cada camada tem a opacidade que o carrossel lhe dá. */
export function IdentityStack({ ids, opacities }: { ids: IdentityKey[]; opacities: Animated.AnimatedInterpolation<number>[] }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {ids.map((id, i) => (
        <Animated.View key={`${id}-${i}`} style={[StyleSheet.absoluteFill, { opacity: opacities[i] ?? 1 }]}>
          <IdentityBackdrop id={id} contours={false} />
        </Animated.View>
      ))}
      <View style={[StyleSheet.absoluteFill, { backgroundImage: CONTOURS, backgroundSize: 'cover', backgroundPosition: 'center' } as any]} />
    </View>
  );
}

/** Vidro sobre o fundo de identidade (chips, botões). */
export const GLASS: ViewStyle = {
  backgroundColor: 'rgba(255,255,255,0.16)',
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.28)',
  backdropFilter: 'blur(14px) saturate(160%)',
  WebkitBackdropFilter: 'blur(14px) saturate(160%)',
} as any;

const ib = StyleSheet.create({
  flag: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 6 },
});
