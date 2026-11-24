import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { F, makeStyles, useTheme } from '@/theme';

import { Label, Ticket, Toggle } from './kit';
import { Splotch } from './splotch';

/**
 * Settings building blocks in the app's own language: each section is a V1 ticket with a
 * typewriter heading and serial stub; choices are dabs of paint; toggles are paper-and-paint.
 */
export function Section({ n, title, note, children }: { n: number; title: string; note?: ReactNode; children: ReactNode }) {
  const s = useStyles();
  return (
    <Ticket serial={`SET-${String(n).padStart(2, '0')}`} style={s.section}>
      <View style={s.head}>
        <Text style={s.num}>{String(n).padStart(2, '0')}</Text>
        <Text style={s.title} accessibilityRole="header">
          {title.toUpperCase()}
        </Text>
        {note}
      </View>
      <View style={s.perf} />
      {children}
    </Ticket>
  );
}

/** A labelled row with an optional control on the right. */
export function Row({ label, note, children, first }: { label: string; note?: string; children?: ReactNode; first?: boolean }) {
  const s = useStyles();
  return (
    <View style={[s.row, first && { borderTopWidth: 0 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.label}>{label}</Text>
        {note ? <Label>{note}</Label> : null}
      </View>
      {children}
    </View>
  );
}

/** A row that opens another screen. */
export function NavRow({ label, note, onPress }: { label: string; note?: string; onPress: () => void }) {
  const s = useStyles();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.label}>{label}</Text>
        {note ? <Label>{note}</Label> : null}
      </View>
      <Text style={s.chev}>›</Text>
    </Pressable>
  );
}

/** Pick one: the chosen option is a dab of green paint, the rest are plain typewriter words. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const s = useStyles();
  const c = useTheme();
  return (
    <View style={s.choiceWrap}>
      {label ? <Label>{label}</Label> : null}
      <View style={s.choices} accessibilityRole="radiogroup">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={o.label}
              onPress={() => onChange(o.value)}
              style={s.choice}>
              {on ? (
                <Splotch color={c.accent} seed={`choice:${o.label}`} droplets={false} style={{ flexGrow: 1 }} bodyStyle={s.choiceBody}>
                  <Text style={[s.choiceText, { color: c.onAccent }]} numberOfLines={1} adjustsFontSizeToFit>
                    {o.label.toUpperCase()}
                  </Text>
                </Splotch>
              ) : (
                <View style={s.choiceBody}>
                  <Text style={s.choiceText} numberOfLines={1} adjustsFontSizeToFit>
                    {o.label.toUpperCase()}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Paper-and-paint switch (lives in the kit so every toggle in the app matches). */
export const PaintToggle = Toggle;

/** A row with a paint toggle. */
export function ToggleRow({ label, note, value, onChange, first }: { label: string; note?: string; value: boolean; onChange: (v: boolean) => void; first?: boolean }) {
  return (
    <Row label={label} note={note} first={first}>
      <PaintToggle label={label} value={value} onChange={onChange} />
    </Row>
  );
}

const useStyles = makeStyles((c) => ({
  section: { paddingBottom: 4 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  num: { color: c.brick, fontFamily: F.zine, fontSize: 18 },
  title: { color: c.accentInk, fontFamily: F.zine, fontSize: 20, letterSpacing: 1.5, flex: 1 },
  perf: { borderBottomWidth: 1.5, borderStyle: 'dashed', borderColor: c.line, marginTop: 8, marginBottom: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: c.line,
  },
  label: { color: c.text, fontFamily: F.body, fontSize: 17, lineHeight: 22 },
  chev: { color: c.accentInk, fontFamily: F.display, fontSize: 26 },
  choiceWrap: { gap: 6, paddingVertical: 8 },
  choices: { flexDirection: 'row', gap: 6 },
  choice: { flex: 1, minHeight: 44 },
  choiceBody: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  choiceText: { color: c.dim, fontFamily: F.monoBold, fontSize: 12, letterSpacing: 1 },
}));
