// Spoken alerts, one at a time. Uses the phone's own speech engine, so it works offline.
import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

const QUIET_MS = 3000;   // pause between two alerts
const GIVE_UP_MS = 9000; // free the channel if the engine never reports the end

let busy = false;
let quietUntil = 0;
let turn = 0;

const native = () => Capacitor.isNativePlatform();
const web = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);

/** Call from a tap: iPhone Safari only allows speech that the user has unlocked. */
export function primeVoice() {
  if (!native()) web()?.speak(new SpeechSynthesisUtterance(' '));
}

/** Speaks and returns true, or returns false if a voice is already talking. Never queues. */
export function say(text: string): boolean {
  if (busy || Date.now() < quietUntil) return false;
  const mine = ++turn;
  busy = true;
  const done = () => {
    if (mine !== turn || !busy) return;
    busy = false;
    quietUntil = Date.now() + QUIET_MS;
  };
  setTimeout(done, GIVE_UP_MS);
  if (native()) {
    TextToSpeech.speak({ text, lang: 'en-US', rate: 1 }).then(done, done);
    return true;
  }
  const engine = web();
  if (!engine) { busy = false; return false; }
  const line = new SpeechSynthesisUtterance(text);
  line.lang = 'en-US';
  line.onend = done;
  line.onerror = done;
  engine.speak(line);
  return true;
}

export function hush() {
  turn++;
  busy = false;
  quietUntil = 0;
  if (native()) TextToSpeech.stop().catch(() => {});
  else web()?.cancel();
}
