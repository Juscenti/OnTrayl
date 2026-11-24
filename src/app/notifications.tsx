import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable } from 'react-native';

import { Label, P } from '@/components/kit';
import { NotificationRow } from '@/components/notification-row';
import { listNotifications, markAllRead } from '@/db/notifications';
import type { AppNotification } from '@/db/types';
import { makeStyles, useTheme } from '@/theme';

/** Every notification, newest first, with mark-all-read. Tapping one deep-links. */
export default function NotificationsScreen() {
  const s = useStyles();
  const c = useTheme();
  const [items, setItems] = useState<AppNotification[]>([]);
  const load = useCallback(() => {
    listNotifications().then(setItems);
  }, []);
  useFocusEffect(load);
  const unread = items.some((n) => !n.read);

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Notifications',
          headerRight: () =>
            unread ? (
              <Pressable accessibilityRole="button" onPress={() => markAllRead().then(load)} hitSlop={10}>
                <Label color={c.accentInk}>Mark all read</Label>
              </Pressable>
            ) : null,
        }}
      />
      <FlatList
        style={s.root}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        data={items}
        keyExtractor={(n) => String(n.id)}
        renderItem={({ item }) => <NotificationRow n={item} onRead={load} />}
        ListEmptyComponent={<P dim>No notifications yet.</P>}
      />
    </>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
}));
