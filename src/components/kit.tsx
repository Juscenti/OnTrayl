import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

/**
 * Trayl design kit: a blend of the three concepts in docs/design.
 * - V2: calm paper layout, serif headings, typewriter labels, hairline rules.
 * - V1: ticket cards with a perforated stub and serial number, stamp-style results.
 * - V3: forest green as the main colour, and a huge gap readout.
 * Palette from the shared UI kit: Hunter #1E4D3A, Brick #B5452B, Mustard #D8A32E, Paper #F1EADB.
 */
export const C = {
  bg: '#F1EADB', // paper
  panel: '#F8F3E7', // card, a shade lighter than paper
  panelHi: '#E8DFCB', // inputs, pressed, sunk areas
  line: '#D6C9AE', // hairlines and perforations
  text: '#1C2A22', // ink, a green-black
  dim: '#6B6656', // labels and units
  onAccent: '#F8F3E7', // text on green or brick
  accent: '#1E4D3A', // hunter: you, primary actions
  accentSoft: '#DCE5D6', // green tint for highlighted cards
  ghost: '#8A8272', // the ghost: warm grey, drawn hollow and dashed
  ahead: '#2E6B4A',
  behind: '#B5452B', // brick
  brick: '#B5452B',
  mustard: '#D8A32E',
  mustardInk: '#8A6410', // mustard dark enough for text on paper
  locked: '#9C9481',
  unlocked: '#D8A32E',
  heard: '#1E4D3A',
  zone: '#B5452B',
};

/** Font families, loaded in the root layout. */
export const F = {
  display: 'Oswald_600SemiBold', // big numbers and stamps
  displayBold: 'Oswald_700Bold',
  serif: 'Newsreader_500Medium', // headings
  serifItalic: 'Newsreader_400Regular_Italic',
  body: 'Newsreader_400Regular',
  mono: 'IBMPlexMono_400Regular', // typewriter labels and data
  monoBold: 'IBMPlexMono_600SemiBold',
};

type ButtonProps = {
  title: string;
  onPress?: () => void;
  onLongPress?: () => void;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  busy?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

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
}: ButtonProps) {
  const look = BUTTON_LOOK[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.button,
        look.box,
        { opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        style,
      ]}>
      {busy ? (
        <ActivityIndicator color={look.text.color} />
      ) : (
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.buttonText, look.text]}>
          {title.toUpperCase()}
        </Text>
      )}
    </Pressable>
  );
}

const BUTTON_LOOK: Record<NonNullable<ButtonProps['kind']>, { box: ViewStyle; text: TextStyle }> = {
  primary: { box: { backgroundColor: C.accent }, text: { color: C.onAccent } },
  danger: { box: { backgroundColor: C.brick }, text: { color: C.onAccent } },
  secondary: {
    box: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: C.text },
    text: { color: C.text },
  },
  ghost: {
    box: { backgroundColor: C.panel, borderWidth: 1.5, borderColor: C.accent, borderStyle: 'dashed' },
    text: { color: C.accent },
  },
};

/** A number with its unit/label underneath, e.g. 3.42 over KM. */
export function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Label>{label}</Label>
    </View>
  );
}

export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, style]}>{children}</View>;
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
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.ticket, tint ? { backgroundColor: tint } : null, style]}>
      <View style={styles.ticketBody}>{children}</View>
      {serial != null && (
        <View style={styles.stub}>
          <Text style={styles.serial} numberOfLines={1}>
            {String(serial).padStart(5, '0')}
          </Text>
        </View>
      )}
    </View>
  );
}

/** A stamped result, slightly askew, e.g. "+12 M · 4 S AHEAD". */
export function Stamp({ children, color = C.accent, style }: { children: ReactNode; color?: string; style?: ViewStyle }) {
  return (
    <View style={[styles.stamp, { borderColor: color }, style]}>
      <Text style={[styles.stampText, { color }]}>{children}</Text>
    </View>
  );
}

/** Screen header: typewriter eyebrow, serif title, short brick rule (V2). */
export function Title({ children, eyebrow }: { children: ReactNode; eyebrow?: string }) {
  return (
    <View style={{ gap: 4 }}>
      {eyebrow ? <Label>{eyebrow}</Label> : null}
      <Text style={styles.title}>{children}</Text>
      <View style={styles.rule} />
    </View>
  );
}

export function H({ children }: { children: ReactNode }) {
  return <Text style={styles.h}>{children}</Text>;
}

export function P({ children, dim }: { children: ReactNode; dim?: boolean }) {
  return <Text style={[styles.p, dim && { color: C.dim }]}>{children}</Text>;
}

/** Small typewriter caps label. */
export function Label({ children, color, style }: { children: ReactNode; color?: string; style?: TextStyle }) {
  return <Text style={[styles.label, color ? { color } : null, style]}>{children}</Text>;
}

export function Row({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function Divider() {
  return <View style={styles.divider} />;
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
  return (
    <View style={styles.segmented}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, on && styles.segmentOn]}>
            <Text style={[styles.segmentText, on && { color: C.accent }]}>{o.label.toUpperCase()}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const inputStyle: TextStyle = {
  backgroundColor: C.panel,
  color: C.text,
  borderRadius: 6,
  borderWidth: 1,
  borderColor: C.line,
  paddingHorizontal: 14,
  minHeight: 48,
  fontSize: 16,
  fontFamily: F.mono,
};

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    paddingHorizontal: 18,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: F.monoBold, fontSize: 15, letterSpacing: 1.2 },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { color: C.text, fontFamily: F.display, fontSize: 30, lineHeight: 38, fontVariant: ['tabular-nums'] },
  panel: {
    backgroundColor: C.panel,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.line,
    padding: 16,
    gap: 12,
  },
  ticket: {
    flexDirection: 'row',
    backgroundColor: C.panel,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: C.line,
    overflow: 'hidden',
  },
  ticketBody: { flex: 1, padding: 14, gap: 4 },
  stub: {
    width: 34,
    borderLeftWidth: 1.5,
    borderLeftColor: C.line,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  serial: {
    color: C.brick,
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
  title: { color: C.accent, fontFamily: F.serif, fontSize: 34, lineHeight: 40 },
  rule: { width: 28, height: 2, backgroundColor: C.brick, marginTop: 6 },
  h: { color: C.accent, fontFamily: F.serif, fontSize: 22, lineHeight: 28 },
  p: { color: C.text, fontFamily: F.body, fontSize: 16, lineHeight: 22 },
  label: { color: C.dim, fontFamily: F.mono, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  divider: { height: 1, backgroundColor: C.line },
  segmented: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line },
  segment: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -1,
  },
  segmentOn: { borderBottomColor: C.accent },
  segmentText: { color: C.dim, fontFamily: F.monoBold, fontSize: 12, letterSpacing: 1 },
});
