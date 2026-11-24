import { useState } from 'react';
import { Alert } from 'react-native';

import { authService, useAuth } from '@/lib/auth';
import { syncAll } from '@/lib/sync';

import { Button, H, Label, P, Panel, Row } from './kit';

/** Account: who's signed in, sync (Supabase only) and log out. */
export function AccountPanel() {
  const { user, logOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const kind = authService().kind;

  async function sync() {
    setBusy(true);
    try {
      const r = await syncAll();
      Alert.alert(
        'Synced',
        `${r.runs} runs and ${r.clips} sounds uploaded.` +
          (r.skippedClips ? ` ${r.skippedClips} sounds inside privacy zones stayed on this phone.` : ''),
      );
    } catch (e) {
      Alert.alert('Sync failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function confirmLogOut() {
    Alert.alert('Log out?', 'Your runs stay on this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => logOut() },
    ]);
  }

  return (
    <Panel>
      <H>{user?.name ?? 'Account'}</H>
      <P dim>{user?.email}</P>
      <Label>{kind === 'supabase' ? 'Synced account' : 'Offline account on this phone'}</Label>
      <Row>
        {kind === 'supabase' ? <Button title="Sync now" kind="secondary" onPress={sync} busy={busy} style={{ flex: 1 }} /> : null}
        <Button title="Log out" kind="secondary" onPress={confirmLogOut} style={{ flex: 1 }} />
      </Row>
    </Panel>
  );
}
