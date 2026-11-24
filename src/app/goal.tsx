import { router } from 'expo-router';
import { View } from 'react-native';

import { GoalEditor } from '@/components/goal-editor';
import { Button, Label, P, Segmented } from '@/components/kit';
import { SheetHeader } from '@/components/sheet-header';
import type { WeekStart } from '@/db/types';
import { useSettings } from '@/store/settings';
import { makeStyles } from '@/theme';

/** Weekly goal sheet, opened by tapping the goal on Home. */
export default function GoalSheet() {
  const s = useStyles();
  const { week_start, set } = useSettings();
  return (
    <View style={s.root}>
      <SheetHeader title="Weekly goal" />
      <P dim>Time goals count moving time. Distance goals count every run.</P>
      <GoalEditor />
      <Label>Week starts on</Label>
      <Segmented<WeekStart>
        value={week_start}
        onChange={(v) => set({ week_start: v })}
        options={[
          { value: 'mon', label: 'Monday' },
          { value: 'sun', label: 'Sunday' },
        ]}
      />
      <Button title="Done" onPress={() => router.back()} />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg, paddingTop: 30, paddingHorizontal: 26, paddingBottom: 24, gap: 16 },
}));
