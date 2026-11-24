import { useMemo, type ReactNode } from 'react';
import { View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Paint-splotch shape (V1 flavour: V1's buttons are torn map scraps; ours are paint daubs).
 * An irregular rounded body, a few bulges that bleed past its edges, and a couple of spatter
 * droplets. Built from plain Views (no SVG) so it works in Expo Go and existing dev builds.
 * The shape is seeded from `seed` (usually the label), so a given button always looks the same.
 */
export function Splotch({
  color,
  seed,
  children,
  style,
  bodyStyle,
  droplets = true,
}: {
  color: string;
  seed: string;
  children?: ReactNode;
  /** Outer box (size, flex, margins). */
  style?: StyleProp<ViewStyle>;
  /** Inner body (padding, alignment, overflow). */
  bodyStyle?: StyleProp<ViewStyle>;
  droplets?: boolean;
}) {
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
