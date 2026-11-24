import { router } from 'expo-router';
import { useEffect } from 'react';
import { Share, Text, View } from 'react-native';

import { Countdown } from '@/components/countdown';
import { Button, Label, P, Panel, Ticket } from '@/components/kit';
import { useAuth } from '@/lib/auth';
import { useTogether } from '@/store/together';
import { F, makeStyles, useTheme } from '@/theme';

/** Friends room: share the code, see who's in; the host starts and everyone counts down together. */
export default function Lobby() {
  const s = useStyles();
  const c = useTheme();
  const myId = useAuth((a) => a.user?.id);
  const { phase, room, startRoom, beginRun, reset } = useTogether();
  const amHost = room?.peers.find((p) => p.id === myId)?.host ?? false;

  useEffect(() => {
    if (phase === 'running') router.dismissTo('/');
  }, [phase]);

  if (!room) {
    return (
      <View style={s.root}>
        <P dim>No room. Go back and create or join one.</P>
      </View>
    );
  }

  return (
    <View style={s.root}>
      <Ticket serial="ROOM">
        <Label>Room code</Label>
        <Text style={s.code} accessibilityLabel={`Room code ${room.code.split('').join(' ')}`} selectable>
          {room.code}
        </Text>
        <Button
          title="Share code"
          kind="secondary"
          onPress={() => Share.share({ message: `Run with me on Trayl. Room code: ${room.code}` })}
        />
      </Ticket>

      <Panel>
        <Label>In the room ({room.peers.length})</Label>
        {room.peers.map((p) => (
          <View key={p.id} style={s.peer}>
            <View style={[s.mark, p.id === myId ? s.you : s.pal]} />
            <Text style={s.peerName}>
              {p.id === myId ? 'You' : p.name}
              {p.host ? ' · host' : ''}
            </Text>
          </View>
        ))}
        {room.peers.length < 2 ? <Label color={c.mustardInk}>Waiting for someone to join…</Label> : null}
      </Panel>

      {room.startAt ? (
        <Countdown startAt={room.startAt} onZero={beginRun} />
      ) : amHost ? (
        <Button title="Start the run" onPress={startRoom} disabled={room.peers.length < 2} style={{ minHeight: 72 }} />
      ) : (
        <P dim style={{ textAlign: 'center' }}>Waiting for the host to start…</P>
      )}

      <Button
        title="Leave room"
        kind="ghost"
        onPress={async () => {
          await reset();
          router.back();
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg, padding: 16, gap: 14 },
  code: { color: c.accentInk, fontFamily: F.displayBold, fontSize: 56, letterSpacing: 8, lineHeight: 64 },
  peer: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  mark: { width: 14, height: 14 },
  you: { borderRadius: 7, backgroundColor: c.accent },
  pal: { borderRadius: 2, backgroundColor: c.pal },
  peerName: { color: c.text, fontFamily: F.body, fontSize: 17 },
}));
