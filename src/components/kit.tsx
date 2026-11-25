import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { F, makeStyles, useTheme, type Palette } from '@/theme';

import { Splotch } from './splotch';

/**
 * Trayl design kit: a blend of the three concepts in docs/design.
 * V2 cream paper layout, serif headings, typewriter labels and hairlines; V1 tickets and stamps;
 * V3 forest-green accents and huge numbers. All colours come from the active theme.
 */
export { F };

type ButtonKind = 'primary' | 'secondary' | 'danger' | 'ghost' | 'pal';

type ButtonProps = {
  title: string;
  onPress?: () => void;
  onLongPress?: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  subtitle?: string;
};

/** Paint colour and ink for each kind. Every button is a paint splotch (see splotch.tsx). */
function buttonLook(c: Palette, kind: ButtonKind): { fill: string; text: TextStyle } {
  switch (kind) {
    case 'primary':
      return { fill: c.accent, text: { color: c.onAccent } };
    case 'danger':
      return { fill: c.brick, text: { color: c.onAccent } };
    case 'pal':
      return { fill: c.pal, text: { color: c.onAccent } };
    case 'ghost':
      return { fill: c.accentSoft, text: { color: c.accentInk } };
    default:
      return { fill: c.line, text: { color: c.text } };
  }
}

export function Button({
  title,
  onPress,
  onLongPress,
  kind = 'primary',
  disabled,
  busy,
  style,
  accessibilityLabel,
  accessibilityHint,
  subtitle,
}: ButtonProps) {
  const c = useTheme();
  const s = useStyles();
  const look = buttonLook(c, kind);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled || busy}
      style={({ pressed }) => [s.buttonOuter, { opacity: disabled ? 0.4 : pressed ? 0.8 : 1 }, pressed && s.pressed, style]}>
      <Splotch color={look.fill} seed={`${kind}:${title}`} style={s.splotch} bodyStyle={s.button}>
        {busy ? (
          <ActivityIndicator color={look.text.color as string} />
        ) : (
          <>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[s.buttonText, look.text]}>
              {title.toUpperCase()}
            </Text>
            {subtitle ? (
              <Text numberOfLines={1} style={[s.buttonSub, { color: look.text.color }]}>
                {subtitle}
              </Text>
            ) : null}
          </>
        )}
      </Splotch>
    </Pressable>
  );
}

/**
 * Press-and-hold button (UI rule 5): a bouncing phone can't trigger it.
 * Darker paint sweeps across the splotch while held; letting go early cancels.
 */
export function HoldButton({
  title,
  onComplete,
  kind = 'primary',
  holdMs = 800,
  style,
  hint = 'Press and hold',
}: {
  title: string;
  onComplete: () => void;
  kind?: ButtonKind;
  holdMs?: number;
  style?: StyleProp<ViewStyle>;
  hint?: string;
}) {
  const c = useTheme();
  const s = useStyles();
  const look = buttonLook(c, kind);
  const [progress] = useState(() => new Animated.Value(0));
  const anim = useRef<Animated.CompositeAnimation | null>(null);

  function start() {
    anim.current = Animated.timing(progress, {
      toValue: 1,
      duration: holdMs,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    anim.current.start(({ finished }) => {
      if (finished) {
        progress.setValue(0);
        onComplete();
      }
    });
  }
  function cancel() {
    anim.current?.stop();
    Animated.timing(progress, { toValue: 0, duration: 150, useNativeDriver: false }).start();
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={`${hint} to ${title.toLowerCase()}`}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={onComplete}
      onPressIn={start}
      onPressOut={cancel}
      style={[s.buttonOuter, style]}>
      <Splotch color={look.fill} seed={`hold:${kind}:${title}`} style={s.splotch} bodyStyle={[s.button, { overflow: 'hidden' }]}>
        <Animated.View
          pointerEvents="none"
          style={[
            s.holdFill,
            {
              backgroundColor: kind === 'secondary' || kind === 'ghost' ? c.accent : 'rgba(0,0,0,0.25)',
              opacity: kind === 'secondary' || kind === 'ghost' ? 0.35 : 1,
              width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
            },
          ]}
        />
        <Text numberOfLines={1} adjustsFontSizeToFit style={[s.buttonText, look.text]}>
          {title.toUpperCase()}
        </Text>
        <Text numberOfLines={1} style={[s.buttonSub, { color: look.text.color }]}>
          {hint.toLowerCase()}
        </Text>
      </Splotch>
    </Pressable>
  );
}

/** A number with its unit/label underneath, e.g. 3.42 over KM. */
export function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const s = useStyles();
  return (
    <View style={s.stat}>
      <Text style={[s.statValue, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Label>{label}</Label>
    </View>
  );
}

/** A small stat card for grids: label on top, big number, optional note. */
export function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  const s = useStyles();
  return (
    <View style={s.tile} accessible accessibilityLabel={`${label}: ${value}${note ? `, ${note}` : ''}`}>
      <Label numberOfLines={1}>{label}</Label>
      <Text style={s.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {note ? <Label numberOfLines={1}>{note}</Label> : null}
    </View>
  );
}

export function ProgressBar({ pct, color }: { pct: number; color?: string }) {
  const c = useTheme();
  const s = useStyles();
  return (
    <View style={s.bar}>
      <View style={[s.barFill, { width: `${Math.max(0, Math.min(1, pct)) * 100}%`, backgroundColor: color ?? c.accent }]} />
    </View>
  );
}

export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useStyles();
  return <View style={[s.panel, style]}>{children}</View>;
}

/** V1's ticket: a card with a perforated stub carrying a serial number. */
export function Ticket({
  children,
  serial,
  tint,
  style,
}: {
  children: ReactNode;
  serial?: string | number;
  tint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const s = useStyles();
  return (
    <View style={[s.ticket, tint ? { backgroundColor: tint } : null, style]}>
      <View style={s.ticketBody}>{children}</View>
      {serial != null && (
        <View style={s.stub}>
          <Text style={s.serial} numberOfLines={1}>
            {String(serial).padStart(5, '0')}
          </Text>
        </View>
      )}
    </View>
  );
}

/** A stamped result, slightly askew, e.g. "GHOST BEATEN BY 0:12". */
export function Stamp({ children, color, style }: { children: ReactNode; color?: string; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const s = useStyles();
  const col = color ?? c.accentInk;
  return (
    <View style={[s.stamp, { borderColor: col }, style]}>
      <Text style={[s.stampText, { color: col }]}>{children}</Text>
    </View>
  );
}

/** Screen header: typewriter eyebrow, serif title, short brick rule (V2). */
export function Title({ children, eyebrow, right }: { children: ReactNode; eyebrow?: string; right?: ReactNode }) {
  const s = useStyles();
  return (
    <View style={{ gap: 4 }}>
      {eyebrow ? <Label>{eyebrow}</Label> : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <Text style={[s.title, { flex: 1 }]} accessibilityRole="header">
          {children}
        </Text>
        {right}
      </View>
      <View style={s.rule} />
    </View>
  );
}

export function H({ children }: { children: ReactNode }) {
  const s = useStyles();
  return (
    <Text style={s.h} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function P({ children, dim, style }: { children: ReactNode; dim?: boolean; style?: StyleProp<TextStyle> }) {
  const c = useTheme();
  const s = useStyles();
  return <Text style={[s.p, dim && { color: c.dim }, style]}>{children}</Text>;
}

/** Small typewriter caps label. */
export function Label({
  children,
  color,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const s = useStyles();
  return (
    <Text style={[s.label, color ? { color } : null, style]} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useStyles();
  return <View style={[s.row, style]}>{children}</View>;
}

export function Divider() {
  const s = useStyles();
  return <View style={s.divider} />;
}

/** Underlined tabs, as in the designs' ghost-mode switcher. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const s = useStyles();
  return (
    <View style={s.segmented} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[s.segment, on && s.segmentOn]}>
            <Text style={[s.segmentText, on && s.segmentTextOn]} numberOfLines={1} adjustsFontSizeToFit>
              {o.label.toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Pill chip for filters and categories. */
export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress?: () => void }) {
  const s = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      style={[s.chip, on && s.chipOn]}>
      <Text style={[s.chipText, on && s.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

/** A settings row with a label and a control on the right. */
export function SettingRow({ label, note, children }: { label: string; note?: string; children?: ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.settingRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.settingLabel}>{label}</Text>
        {note ? <Label>{note}</Label> : null}
      </View>
      {children}
    </View>
  );
}

/** Paper-and-paint switch: a paper slot; ON fills with green paint, says so, and the knob slides over. */
export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const c = useTheme();
  const s = useStyles();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      hitSlop={8}
      style={s.toggleHit}>
      <View style={[s.track, value ? { backgroundColor: c.accent, borderColor: c.accent } : null]}>
        <Text style={[s.toggleWord, value ? { color: c.onAccent, left: 9 } : { right: 8 }]}>{value ? 'ON' : 'OFF'}</Text>
        <View style={[s.knob, value ? { right: 3 } : { left: 3 }]} />
      </View>
    </Pressable>
  );
}

/** Fades content in once, for screens that load data. */
export function FadeIn({ children }: { children: ReactNode }) {
  const [o] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(o, { toValue: 1, duration: 200, useNativeDriver: true }).start();
  }, [o]);
  return <Animated.View style={{ opacity: o, flex: 1 }}>{children}</Animated.View>;
}

export const useInputStyle = makeStyles((c) => ({
  input: {
    backgroundColor: c.panel,
    color: c.text,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: c.line,
    paddingHorizontal: 14,
    minHeight: 48,
    fontSize: 16,
    fontFamily: F.mono,
  },
}));

const useStyles = makeStyles((c) => ({
  // Outer box takes the caller's layout (flex, minHeight); a small margin leaves room for the
  // paint bulges and spatter so neighbours don't touch.
  buttonOuter: { minHeight: 52, marginVertical: 3, marginHorizontal: 2 },
  pressed: { transform: [{ scale: 0.97 }] },
  splotch: { flexGrow: 1 },
  button: {
    minHeight: 52,
    paddingHorizontal: 18,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: F.monoBold, fontSize: 15, letterSpacing: 1.2 },
  buttonSub: { fontFamily: F.mono, fontSize: 11, opacity: 0.85, marginTop: 2 },
  holdFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { color: c.text, fontFamily: F.display, fontSize: 30, lineHeight: 38, fontVariant: ['tabular-nums'] },
  tile: {
    flex: 1,
    backgroundColor: c.panel,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: c.line,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  tileValue: { color: c.text, fontFamily: F.display, fontSize: 24, lineHeight: 30, fontVariant: ['tabular-nums'] },
  bar: { height: 8, borderRadius: 4, backgroundColor: c.panelHi, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  panel: { backgroundColor: c.panel, borderRadius: 10, borderWidth: 1, borderColor: c.line, padding: 16, gap: 12 },
  ticket: {
    flexDirection: 'row',
    backgroundColor: c.panel,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: c.line,
    overflow: 'hidden',
  },
  ticketBody: { flex: 1, padding: 14, gap: 4 },
  stub: {
    width: 34,
    borderLeftWidth: 1.5,
    borderLeftColor: c.line,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  serial: {
    color: c.brick,
    fontFamily: F.mono,
    fontSize: 11,
    letterSpacing: 1,
    width: 80,
    textAlign: 'center',
    transform: [{ rotate: '90deg' }],
  },
  stamp: {
    alignSelf: 'center',
    borderWidth: 2.5,
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 4,
    transform: [{ rotate: '-2deg' }],
  },
  stampText: { fontFamily: F.displayBold, fontSize: 22, letterSpacing: 1, textAlign: 'center' },
  title: { color: c.accentInk, fontFamily: F.head, fontSize: 34, lineHeight: 40, letterSpacing: -0.7 },
  rule: { width: 28, height: 2, backgroundColor: c.brick, marginTop: 6 },
  h: { color: c.accentInk, fontFamily: F.head, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  p: { color: c.text, fontFamily: F.body, fontSize: 16, lineHeight: 22 },
  label: { color: c.dim, fontFamily: F.mono, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  divider: { height: 1, backgroundColor: c.line },
  segmented: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.line },
  segment: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -1,
  },
  segmentOn: { borderBottomColor: c.accentInk },
  segmentText: { color: c.dim, fontFamily: F.monoBold, fontSize: 12, letterSpacing: 1 },
  segmentTextOn: { color: c.accentInk },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.panel,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: c.accent, borderColor: c.accent },
  chipText: { color: c.text, fontFamily: F.mono, fontSize: 13 },
  chipTextOn: { color: c.onAccent },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    borderTopWidth: 1,
    borderTopColor: c.line,
    paddingVertical: 6,
  },
  settingLabel: { color: c.text, fontFamily: F.body, fontSize: 17 },
  toggleHit: { minHeight: 44, justifyContent: 'center' },
  track: {
    width: 64,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: c.line,
    backgroundColor: c.panelHi,
    justifyContent: 'center',
  },
  toggleWord: { position: 'absolute', color: c.dim, fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1 },
  knob: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: c.panel,
    borderWidth: 1,
    borderColor: c.line,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
}));

