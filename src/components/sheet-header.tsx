import { Text, View } from 'react-native';

import { F, makeStyles } from '@/theme';

import { Label } from './kit';

/**
 * Title for bottom sheets. The native header is hidden on sheets (it overlapped the content and
 * clipped the paint buttons), so sheets draw their own, clear of the grabber.
 */
export function SheetHeader({ title, eyebrow }: { title: string; eyebrow?: string }) {
  const s = useStyles();
  return (
    <View style={s.root}>
      {eyebrow ? <Label>{eyebrow}</Label> : null}
      <Text style={s.title} accessibilityRole="header">
        {title}
      </Text>
      <View style={s.rule} />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { gap: 2, marginBottom: 14 },
  title: { color: c.accentInk, fontFamily: F.serif, fontSize: 28, lineHeight: 34 },
  rule: { width: 28, height: 2, backgroundColor: c.brick, marginTop: 6 },
}));
