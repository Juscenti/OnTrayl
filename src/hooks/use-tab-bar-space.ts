import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Space to leave at the bottom of a tab screen so content isn't hidden under the tab bar.
 * iOS draws tab content underneath its translucent bar (49 pt + the home indicator);
 * Android lays content out above the bar.
 */
export function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'ios' ? insets.bottom + 49 + 10 : 12;
}
