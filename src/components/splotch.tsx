import { useMemo, useState, type ReactNode } from 'react';
import { TurboModuleRegistry, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { darken, FOOT, paintShape } from '@/lib/paint';

type SvgModule = typeof import('react-native-svg');
/**
 * react-native-svg is native. Expo Go ships it; dev builds made before it was added don't, so
 * check for its native module and fall back to the plain-View daub below.
 */
const svg: SvgModule | null = (() => {
  try {
    if (!TurboModuleRegistry.get('RNSVGSvgViewModule')) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- must stay lazy (see above)
    return require('react-native-svg') as SvgModule;
  } catch {
    return null;
  }
})();

/**
 * Rough paint swatch: ragged outline, bristle streaks dragged off the ends, spatter and faint
 * brush texture, drawn with SVG behind the content. Seeded from `seed` so it never jitters.
 */
export function Splotch(props: SplotchProps) {
  return svg ? <PaintSwatch {...props} svg={svg} /> : <ViewSplotch {...props} />;
}

type SplotchProps = {
  color: string;
  seed: string;
  children?: ReactNode;
  /** Outer box (size, flex, margins). */
  style?: StyleProp<ViewStyle>;
  /** Inner body (padding, alignment, overflow). */
  bodyStyle?: StyleProp<ViewStyle>;
  droplets?: boolean;
};

function PaintSwatch({ color, seed, children, style, bodyStyle, droplets = true, svg: S }: SplotchProps & { svg: SvgModule }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const shape = useMemo(() => (size ? paintShape(seed, size.w, size.h) : null), [seed, size]);
  const { default: Svg, Path, Circle, Ellipse, G } = S;
  const foot = darken(color);
  return (
    <View
      style={style}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (!size || Math.abs(size.w - width) > 1 || Math.abs(size.h - height) > 1) setSize({ w: width, h: height });
      }}>
      {shape && size ? (
        <Svg
          pointerEvents="none"
          width={size.w + shape.pad * 2}
          height={size.h + shape.pad * 2}
          style={{ position: 'absolute', left: -shape.pad, top: -shape.pad }}>
          {shape.streaks.map((k, i) => (
            <Path key={`s${i}`} d={k.d} stroke={color} strokeWidth={k.width} strokeOpacity={k.opacity} strokeLinecap="round" fill="none" />
          ))}
          <Path d={shape.body} fill={color} />
          {droplets && shape.dots.map((d, i) => <Circle key={`d${i}`} cx={d.cx} cy={d.cy} r={d.r} fill={color} />)}
          {/* Footsteps in a darker shade of the paint, walking along the bottom. */}
          {shape.steps.map((st, i) => (
            <G key={`f${i}`} transform={`translate(${st.x} ${st.y}) rotate(${st.angle}) scale(${st.left ? -1 : 1} 1)`} fill={foot}>
              <Ellipse cx={FOOT.sole.cx} cy={FOOT.sole.cy} rx={FOOT.sole.rx} ry={FOOT.sole.ry} />
              <Ellipse cx={FOOT.heel.cx} cy={FOOT.heel.cy} rx={FOOT.heel.rx} ry={FOOT.heel.ry} />
              {FOOT.toes.map((t, j) => (
                <Circle key={j} cx={t.cx} cy={t.cy} r={t.r} />
              ))}
            </G>
          ))}
          {shape.texture.map((k, i) => (
            <Path
              key={`t${i}`}
              d={k.d}
              stroke={k.light ? '#FFFFFF' : '#000000'}
              strokeOpacity={k.opacity}
              strokeWidth={k.width}
              strokeLinecap="round"
              fill="none"
            />
          ))}
        </Svg>
      ) : null}
      {/* Solid until measured, so there's no empty first frame. */}
      <View style={[{ flex: 1, backgroundColor: shape ? 'transparent' : color, borderRadius: 10 }, bodyStyle]}>
        {children}
      </View>
    </View>
  );
}

/*
 * Paint-splotch shape (V1 flavour: V1's buttons are torn map scraps; ours are paint daubs).
 * An irregular rounded body, a few bulges that bleed past its edges, and a couple of spatter
 * droplets. Built from plain Views (no SVG) so it works in Expo Go and existing dev builds.
 * The shape is seeded from `seed` (usually the label), so a given button always looks the same.
 */
/** Fallback for builds without SVG: rounded daub with bulges and droplets. */
function ViewSplotch({ color, seed, children, style, bodyStyle, droplets = true }: SplotchProps) {
  const shape = useMemo(() => makeShape(seed), [seed]);
  return (
    <View style={[{ transform: [{ rotate: `${shape.tilt}deg` }] }, style]}>
      {shape.bulges.map((b, i) => (
        <View
          key={`b${i}`}
          pointerEvents="none"
          style={{
            position: 'absolute',
            backgroundColor: color,
            width: b.w,
            height: b.h,
            borderRadius: Math.max(b.w, b.h),
            ...b.pos,
            transform: [{ rotate: `${b.rot}deg` }],
          }}
        />
      ))}
      {droplets &&
        shape.drops.map((d, i) => (
          <View
            key={`d${i}`}
            pointerEvents="none"
            style={{ position: 'absolute', backgroundColor: color, width: d.size, height: d.size, borderRadius: d.size, ...d.pos }}
          />
        ))}
      <View
        style={[
          {
            flex: 1,
            backgroundColor: color,
            borderTopLeftRadius: shape.r[0],
            borderTopRightRadius: shape.r[1],
            borderBottomRightRadius: shape.r[2],
            borderBottomLeftRadius: shape.r[3],
          },
          bodyStyle,
        ]}>
        {children}
      </View>
    </View>
  );
}

type Pos = { left?: DimensionValue; right?: DimensionValue; top?: DimensionValue; bottom?: DimensionValue };

/** Small deterministic PRNG (mulberry32) seeded from a string hash. */
function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeShape(seed: string) {
  const r = rng(seed || 'splotch');
  const between = (a: number, b: number) => a + r() * (b - a);
  const pct = (a: number, b: number) => `${Math.round(between(a, b))}%` as DimensionValue;

  // Uneven corners: one or two very round, the rest tighter, like a dabbed brush.
  const radii = [between(10, 30), between(8, 26), between(12, 32), between(6, 22)];

  // Bulges bleed 3–7 px past an edge. One on each long edge, plus one on a short edge.
  const bulges: { w: number; h: number; rot: number; pos: Pos }[] = [
    { w: between(26, 46), h: between(14, 22), rot: between(-12, 12), pos: { top: -between(3, 7), left: pct(10, 55) } },
    { w: between(30, 54), h: between(14, 22), rot: between(-12, 12), pos: { bottom: -between(3, 7), right: pct(8, 50) } },
    r() < 0.5
      ? { w: between(14, 22), h: between(22, 34), rot: between(-15, 15), pos: { left: -between(3, 6), top: pct(15, 45) } }
      : { w: between(14, 22), h: between(22, 34), rot: between(-15, 15), pos: { right: -between(3, 6), top: pct(15, 45) } },
  ];
  if (r() < 0.6) {
    bulges.push({ w: between(18, 30), h: between(12, 18), rot: between(-20, 20), pos: { top: -between(2, 5), right: pct(10, 35) } });
  }

  // Spatter: two or three droplets just off the body, near a corner.
  const drops: { size: number; pos: Pos }[] = [
    { size: between(4, 7), pos: { right: -between(9, 14), top: pct(5, 30) } },
    { size: between(3, 5), pos: { left: -between(8, 13), bottom: pct(5, 35) } },
  ];
  if (r() < 0.5) drops.push({ size: between(2.5, 4), pos: { right: -between(16, 22), top: pct(30, 50) } });

  return { r: radii, bulges, drops, tilt: between(-1.2, 1.2) };
}
