import type { ReactNode } from 'react';
import { Text, TurboModuleRegistry, View, type StyleProp, type ViewStyle } from 'react-native';

import { F, useTheme } from '@/theme';

type SvgModule = typeof import('react-native-svg');
const svg: SvgModule | null = (() => {
  try {
    if (!TurboModuleRegistry.get('RNSVGSvgViewModule')) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- native; may be missing on older builds
    return require('react-native-svg') as SvgModule;
  } catch {
    return null;
  }
})();

/** A strip of masking tape: translucent, slightly crooked, with torn ends. */
export function Tape({ width = 34, angle = -8, style }: { width?: number; angle?: number; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width,
          height: 11,
          backgroundColor: c.dark ? 'rgba(226,178,76,0.35)' : 'rgba(216,190,130,0.62)',
          borderLeftWidth: 1.5,
          borderRightWidth: 1.5,
          borderStyle: 'dashed',
          borderColor: c.dark ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.55)',
          transform: [{ rotate: `${angle}deg` }],
          zIndex: 2,
        },
        style,
      ]}
    />
  );
}

/** Wraps a photo (or any card) with tape across two corners, scrapbook-style. */
export function Taped({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      {children}
      <Tape width={22} angle={-35} style={{ left: -7, top: 2 }} />
      <Tape width={22} angle={32} style={{ right: -7, top: 2 }} />
    </View>
  );
}

/** A wire paper clip holding a card to the page. */
export function PaperClip({ style }: { style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const wire = c.dark ? '#B9B1A2' : '#7D7A73';
  if (svg) {
    const { default: Svg, Path } = svg;
    return (
      <View pointerEvents="none" style={[{ position: 'absolute', zIndex: 3, transform: [{ rotate: '-14deg' }] }, style]}>
        <Svg width={16} height={38} viewBox="0 0 16 38">
          <Path
            d="M5 30 V7 a3.5 3.5 0 0 1 7 0 V31 a5.5 5.5 0 0 1 -11 0 V11"
            stroke={wire}
            strokeWidth={1.8}
            fill="none"
            strokeLinecap="round"
          />
        </Svg>
      </View>
    );
  }
  return (
    <View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          zIndex: 3,
          width: 12,
          height: 34,
          borderRadius: 6,
          borderWidth: 1.8,
          borderColor: wire,
          transform: [{ rotate: '-14deg' }],
        },
        style,
      ]}>
      <View style={{ position: 'absolute', left: 2, top: 4, width: 5, height: 22, borderRadius: 3, borderWidth: 1.6, borderColor: wire }} />
    </View>
  );
}

type Arrow = 'left' | 'right' | 'down-left' | 'down-right' | 'none';

/**
 * A handwritten margin note (V1): a short scribble in Caveat with a hand-drawn arrow.
 * Use sparingly; one or two per screen.
 */
export function MarginNote({
  text,
  arrow = 'none',
  color,
  angle = -4,
  style,
}: {
  text: string;
  arrow?: Arrow;
  color?: string;
  angle?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const ink = color ?? c.brick;
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel={text}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 2, transform: [{ rotate: `${angle}deg` }] }, style]}>
      {arrow === 'left' || arrow === 'down-left' ? <HandArrow dir={arrow} color={ink} /> : null}
      <Text style={{ fontFamily: F.hand, fontSize: 20, lineHeight: 22, color: ink }}>{text}</Text>
      {arrow === 'right' || arrow === 'down-right' ? <HandArrow dir={arrow} color={ink} /> : null}
    </View>
  );
}

function HandArrow({ dir, color }: { dir: Exclude<Arrow, 'none'>; color: string }) {
  if (!svg) {
    const glyph = { left: '←', right: '→', 'down-left': '↙', 'down-right': '↘' }[dir];
    return <Text style={{ fontFamily: F.hand, fontSize: 22, color }}>{glyph}</Text>;
  }
  const { default: Svg, Path } = svg;
  // A wobbly curve with an open arrowhead, drawn pointing left; mirrored / rotated per direction.
  const flip = dir === 'right' || dir === 'down-right' ? -1 : 1;
  const down = dir.startsWith('down');
  return (
    <View style={{ transform: [{ scaleX: flip }, { rotate: down ? '-35deg' : '0deg' }] }}>
      <Svg width={30} height={18} viewBox="0 0 30 18">
        <Path d="M28 10 C 21 4, 13 15, 4 9" stroke={color} strokeWidth={1.7} fill="none" strokeLinecap="round" />
        <Path d="M9 4.5 L 3.5 9 L 9.5 12.5" stroke={color} strokeWidth={1.7} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}
