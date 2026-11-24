import { Image } from 'expo-image';
import { Text, View } from 'react-native';

import { F, makeStyles } from '@/theme';

import { Tape } from './scrapbook';

/**
 * Profile picture as a taped polaroid (V1's running passport). Without a photo it shows the
 * initials, typewritten.
 */
export function Polaroid({ uri, name, size = 104, tilt = -3 }: { uri: string | null; name: string | null; size?: number; tilt?: number }) {
  const s = useStyles();
  const initials =
    (name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || '?';
  return (
    <View
      style={[s.frame, { width: size + 12, transform: [{ rotate: `${tilt}deg` }] }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={uri ? `Profile photo of ${name ?? 'you'}` : `No profile photo. Initials ${initials}`}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" />
      ) : (
        <View style={[s.blank, { width: size, height: size }]}>
          <Text style={[s.initials, { fontSize: size * 0.36 }]}>{initials}</Text>
        </View>
      )}
      <View style={{ height: size * 0.18 }} />
      <Tape width={size * 0.45} angle={-4} style={{ top: -6, left: size * 0.3 }} />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  frame: {
    backgroundColor: c.dark ? '#EFE6D4' : '#FFFDF7',
    padding: 6,
    paddingBottom: 0,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  blank: { backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  initials: { color: c.accent, fontFamily: F.zine },
}));
