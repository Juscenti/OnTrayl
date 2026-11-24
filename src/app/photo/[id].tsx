import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Label } from '@/components/kit';
import { Tape } from '@/components/scrapbook';
import { db } from '@/db';
import type { Pin } from '@/db/types';
import { fileExists } from '@/lib/pins';
import { shortDateTime } from '@/lib/time';
import { F, makeStyles } from '@/theme';

/**
 * A photo pin, full size. The photo keeps its own proportions (never cropped or stretched),
 * shown as a print taped onto the page, with its category, note and date underneath.
 */
export default function PhotoViewer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [pin, setPin] = useState<Pin | null>(null);
  const [ratio, setRatio] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    db.getFirstAsync<Pin>('SELECT * FROM pins WHERE id = ?', Number(id)).then(setPin);
  }, [id]);

  // Fit the photo inside the screen at its own aspect ratio.
  const maxW = width - 40;
  const maxH = height - insets.top - insets.bottom - 200;
  const r = ratio ?? 4 / 3;
  const w = Math.min(maxW, maxH * r);
  const h = w / r;
  const missing = failed || (pin != null && !fileExists(pin.file_uri));

  return (
    <View style={[s.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close photo" onPress={() => router.back()} hitSlop={12} style={s.close}>
        <Text style={s.closeText}>✕ close</Text>
      </Pressable>

      <View style={s.center}>
        {pin && !missing ? (
          <View style={[s.print, { width: w + 16 }]}>
            <Image
              source={{ uri: pin.file_uri! }}
              style={{ width: w, height: h }}
              contentFit="contain"
              onLoad={(e) => {
                const { width: iw, height: ih } = e.source;
                if (iw && ih) setRatio(iw / ih);
              }}
              onError={() => setFailed(true)}
              accessibilityLabel={pin.text ?? 'Photo pin'}
            />
            <Tape width={70} angle={-6} style={{ top: -8, left: 24 }} />
            <Tape width={60} angle={5} style={{ top: -8, right: 28 }} />
          </View>
        ) : pin ? (
          <View style={s.missing}>
            <Text style={s.missingTitle}>Photo missing</Text>
            <Label style={{ textAlign: 'center' }}>
              This photo’s file isn’t on this phone, so it can’t be shown. Delete the pin and drop it again.
            </Label>
          </View>
        ) : null}
      </View>

      {pin ? (
        <View style={s.caption}>
          {pin.text ? <Text style={s.note}>“{pin.text}”</Text> : null}
          <Label style={{ textAlign: 'center' }}>
            {[pin.category, pin.visibility === 'private' ? 'just you' : pin.visibility, shortDateTime(pin.created_at)]
              .filter(Boolean)
              .join(' · ')}
          </Label>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  close: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  closeText: { color: c.accentInk, fontFamily: F.monoBold, fontSize: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  print: {
    backgroundColor: c.dark ? '#EFE6D4' : '#FFFDF7',
    padding: 8,
    paddingBottom: 26,
    transform: [{ rotate: '-1deg' }],
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
    alignItems: 'center',
  },
  missing: { alignItems: 'center', gap: 8, padding: 24 },
  missingTitle: { color: c.brick, fontFamily: F.zine, fontSize: 26 },
  caption: { alignItems: 'center', gap: 6, paddingHorizontal: 24 },
  note: { color: c.text, fontFamily: F.hand, fontSize: 24, textAlign: 'center' },
}));
