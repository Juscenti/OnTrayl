import { requireOptionalNativeModule } from 'expo';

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

export function say(text: string) {
  try {
    getSpeech()?.speak(text, { rate: 1.05 });
  } catch {
    // no speech engine available
  }
}

export const cuesAvailable = () => getSpeech() != null;
