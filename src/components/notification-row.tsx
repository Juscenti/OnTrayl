import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { markRead } from '@/db/notifications';
import type { AppNotification } from '@/db/types';
import { relativeTime } from '@/lib/time';
import { F, makeStyles } from '@/theme';

/** One notification: brick side bar (V3), typewriter title, deep link on tap. */
export function NotificationRow({ n, onRead }: { n: AppNotification; onRead?: () => void }) {
  const s = useStyles();
  async function open() {
    if (!n.read) {
      await markRead(n.id);
      onRead?.();
    }
    if (n.link) router.push(n.link as Href);
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${n.read ? '' : 'Unread. '}${n.title}. ${n.body ?? ''}`}
      onPress={open}
      style={({ pressed }) => [s.row, !n.read && s.unread, pressed && { opacity: 0.7 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[s.title, !n.read && s.titleUnread]} numberOfLines={2}>
          {n.title}
        </Text>
        {n.body ? (
          <Text style={s.body} numberOfLines={1}>
            {n.body}
          </Text>
        ) : null}
      </View>
      <Text style={s.when}>{relativeTime(n.created_at)}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderLeftWidth: 3,
    borderLeftColor: c.line,
    backgroundColor: c.panel,
    borderRadius: 6,
  },
  unread: { borderLeftColor: c.brick },
  title: { color: c.text, fontFamily: F.mono, fontSize: 14, lineHeight: 19 },
  titleUnread: { fontFamily: F.monoBold },
  body: { color: c.dim, fontFamily: F.body, fontSize: 14 },
  when: { color: c.dim, fontFamily: F.mono, fontSize: 11 },
}));
