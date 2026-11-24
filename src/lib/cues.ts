import { requireOptionalNativeModule } from 'expo';
import { setAudioModeAsync } from 'expo-audio';

import { useSettings } from '@/store/settings';

// Spoken cues. expo-speech is a native module that only exists in dev builds made after it was
// added. Check for it first: merely requiring expo-speech without it raises an uncaught error
// in development, even inside try/catch.
type SpeechModule = typeof import('expo-speech');

let speech: SpeechModule | null | undefined;
function getSpeech(): SpeechModule | null {
  if (speech === undefined) {
    if (!requireOptionalNativeModule('ExpoSpeech')) {
      speech = null;
    } else {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- must stay lazy (see above)
      speech = require('expo-speech') as SpeechModule;
    }
  }
  return speech;
}

/**
 * Audio is the main screen (rule 3): cues and pins DUCK the runner's music, never stop it.
 * Duck while something of ours is playing, then hand volume back.
 */
let ducks = 0;
export async function duck() {
  ducks++;
  await setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: 'duckOthers',
  }).catch(() => {});
}
export async function unduck() {
  ducks = Math.max(0, ducks - 1);
  if (ducks) return;
  await setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: 'mixWithOthers',
  }).catch(() => {});
}

export function say(text: string) {
  const s = getSpeech();
  if (!s || !useSettings.getState().voice_cues) return;
  const done = () => {
    unduck();
  };
  duck().then(() => {
    try {
      s.speak(text, { rate: 1.05, onDone: done, onStopped: done, onError: done });
    } catch {
      unduck();
    }
  });
}

export const cuesAvailable = () => getSpeech() != null;
