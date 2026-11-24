import { Pressable, Text, View } from 'react-native';

import type { GoalType } from '@/db/types';
import { hm, M_PER_MI } from '@/lib/units';
import { useSettings } from '@/store/settings';
import { F, makeStyles } from '@/theme';

import { Choice } from './settings-ui';

const TIME_STEP = 30 * 60;

/** Weekly goal type and amount. Used in Settings and the goal sheet from Home. */
export function GoalEditor() {
  const { goal_type, goal_value, units, set } = useSettings();
  const s = useStyles();
  const unitM = units === 'mi' ? M_PER_MI : 1000;
  const step = goal_type === 'time' ? TIME_STEP : 5 * unitM;
  const shown = goal_type === 'time' ? hm(goal_value) : `${Math.round(goal_value / unitM)} ${units}`;

  function setType(t: GoalType) {
    if (t === goal_type) return;
    set({ goal_type: t, goal_value: t === 'time' ? 4 * 3600 : units === 'mi' ? 15 * M_PER_MI : 25000 });
  }

  return (
    <View style={{ gap: 14 }}>
      <Choice<GoalType>
        value={goal_type}
        onChange={setType}
        options={[
          { value: 'time', label: 'Time' },
          { value: 'distance', label: 'Distance' },
        ]}
      />
      <View style={s.stepper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Decrease goal"
          onPress={() => set({ goal_value: Math.max(step, goal_value - step) })}
          style={s.stepBtn}>
          <Text style={s.stepSign}>−</Text>
        </Pressable>
        <Text style={s.stepValue} accessibilityLiveRegion="polite">
          {shown}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Increase goal"
          onPress={() => set({ goal_value: goal_value + step })}
          style={s.stepBtn}>
          <Text style={s.stepSign}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: c.accentInk,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepSign: { color: c.accentInk, fontFamily: F.display, fontSize: 26, lineHeight: 30 },
  stepValue: { color: c.text, fontFamily: F.displayBold, fontSize: 34, lineHeight: 42 },
}));
