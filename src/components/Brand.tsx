import React, { useState } from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { Category, Sport } from '../model/types';
import { CATEGORIES } from '../model/categories';
import { nationFlag } from '../data/nations';
import { teamInitials, useCrest } from '../data/crests';
import { sportInfo } from '../utils/sports';

// Identidade visual por fonte: foto (Tomás, Vasco), emblema (Benfica, Seleção
// com a bandeira) ou distintivo de texto (F1, outros). As imagens vêm do Matias
// Foot ou são desenho próprio (cópias em public/brand), servidas como URLs
// simples para funcionarem também nos marcadores DOM do mapa.

export const BRAND_IMG = {
  tomas: '/brand/tomas.jpg',
  vasco: '/brand/vasco.jpg',
  benfica: '/brand/benfica.png',
  sporting: '/brand/sporting.png',
  /** Seleção: bandeira de Portugal em círculo (símbolo nacional, desenho próprio; sem o emblema da FPF). */
  selecao: '/brand/selecao.svg',
  /** Marca própria (pin do ícone, paleta Frio), sem fundo. */
  mark: '/brand/mark.svg',
} as const;

export interface BrandMark {
  kind: 'photo' | 'crest' | 'text';
  src?: string;
  text?: string;
  /** Distintivo de texto: fundo e cor do texto (por omissão, cor sólida da fonte e branco). */
  bg?: string;
  ink?: string;
}

export function brandMark(category: Category): BrandMark {
  switch (category) {
    case 'tomas':
      return { kind: 'photo', src: BRAND_IMG.tomas };
    case 'vasco':
      return { kind: 'photo', src: BRAND_IMG.vasco };
    case 'benfica':
      return { kind: 'crest', src: BRAND_IMG.benfica };
    case 'f1':
      return { kind: 'text', text: 'F1', bg: '#17171F', ink: '#FF4F1F' };
    case 'selecao':
      return { kind: 'crest', src: BRAND_IMG.selecao };
    default:
      return { kind: 'text', text: '•' };
  }
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Emblema conhecido para um nome de equipa (só os clubes da família). */
export function crestFor(team?: string): string | undefined {
  if (!team) return undefined;
  const n = norm(team);
  if (/\bbenfica\b/.test(n)) return BRAND_IMG.benfica;
  if (/\bsporting\b/.test(n) && !/braga|espinho|covilha/.test(n)) return BRAND_IMG.sporting;
  if (/^portugal$/.test(n.trim())) return BRAND_IMG.selecao;
  return undefined;
}

/** Ícone de traço da modalidade (glifo partilhado com o pin do mapa); sem modalidade própria, um troféu. */
export function SportIcon({ sport, size = 20, color = 'currentColor', strokeWidth = 1.9 }: { sport?: Sport; size?: number; color?: string; strokeWidth?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
      dangerouslySetInnerHTML={{ __html: sportInfo(sport).glyph }}
    />
  );
}

/** Avatar circular: foto, emblema em fundo branco, distintivo de texto ou (Outros) ícone da modalidade. */
export function Avatar({ category, size = 40, ring, style, sport }: { category: Category; size?: number; ring?: string; style?: StyleProp<ViewStyle>; sport?: Sport }) {
  const mark = brandMark(category);
  const cat = CATEGORIES[category];
  const base: ViewStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: ring ? Math.max(2, Math.round(size / 18)) : 0,
    borderColor: ring ?? 'transparent',
  };
  if (mark.kind === 'photo') {
    return (
      <View style={[base, { backgroundColor: cat.solid }, style]}>
        <Image source={{ uri: mark.src }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel={cat.label} />
      </View>
    );
  }
  if (mark.kind === 'crest') {
    return (
      <View style={[base, { backgroundColor: '#FFFFFF' }, style]}>
        <Image source={{ uri: mark.src }} style={{ width: size * 0.72, height: size * 0.72 }} resizeMode="contain" accessibilityLabel={cat.label} />
      </View>
    );
  }
  if (category === 'other') {
    return (
      <View style={[base, { backgroundColor: cat.solid }, style]}>
        <SportIcon sport={sport} size={Math.round(size * 0.54)} color="#FFFFFF" strokeWidth={size >= 60 ? 1.5 : 1.9} />
      </View>
    );
  }
  return (
    <View style={[base, { backgroundColor: mark.bg ?? cat.solid }, style]}>
      <Text style={{ color: mark.ink ?? '#FFFFFF', fontSize: size * 0.36, fontWeight: '900', fontStyle: 'italic', letterSpacing: -0.5 }}>
        {mark.text}
      </Text>
    </View>
  );
}

/** Emblema de clube num círculo branco (confrontos); selecções com a bandeira redonda. Sem emblema conhecido → iniciais. */
export function TeamCrest({ name, size = 44, outline }: { name: string; size?: number; outline?: boolean }) {
  const known = crestFor(name);
  const flag = known ? undefined : nationFlag(name);
  const remote = useCrest(known || flag ? undefined : name);
  const src = known ?? remote;
  const [broken, setBroken] = useState<string | null>(null);
  if (flag) {
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#FFFFFF', overflow: 'hidden', borderWidth: outline ? 1 : 0, borderColor: 'var(--ms-hairline)' }}>
        <Image source={{ uri: flag }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel={name} />
      </View>
    );
  }
  const showImg = !!src && broken !== src;
  const initials = teamInitials(name);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: outline ? 1 : 0, borderColor: 'var(--ms-hairline)' }}>
      {showImg ? (
        <Image source={{ uri: src }} style={{ width: size * 0.74, height: size * 0.74 }} resizeMode="contain" accessibilityLabel={name} onError={() => setBroken(src!)} />
      ) : (
        <Text style={{ color: '#3A3F47', fontSize: size * (initials.length > 2 ? 0.27 : 0.34), fontWeight: '600' }} accessibilityLabel={name}>
          {initials}
        </Text>
      )}
    </View>
  );
}

/** Emblema do adversário pequeno sobre o canto do avatar da fonte (linhas da Agenda, folha, páginas de fonte). */
export function OpponentBadge({ ev, size }: { ev: { kind?: string; opponent?: string; category: Category }; size: number }) {
  if (ev.kind !== 'match' || !ev.opponent || ev.category === 'other') return null;
  return (
    <View style={{ position: 'absolute', right: -Math.round(size * 0.3), bottom: -Math.round(size * 0.18), borderRadius: size, ...({ boxShadow: '0 1px 3px rgba(0,0,0,0.25)' } as any) }}>
      <TeamCrest name={ev.opponent} size={size} outline />
    </View>
  );
}