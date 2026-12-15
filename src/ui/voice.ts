// Spoken alerts, one at a time. Uses the phone's own speech engine, so it works offline.
import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import lines from './lines.json';

const QUIET_MS = 3000;   // pause between two alerts
const GIVE_UP_MS = 9000; // free the channel if the engine never reports the end

let busy = false;
let quietUntil = 0;
let turn = 0;

// Short, kind coaching lines, one for each thing the app can flag.
const LINES: Record<string, string> = lines;
export const coach = (checkId: string, fix: string) => LINES[checkId] ?? `Small adjustment. ${fix}`;

// Softer, more natural voices first. Only voices that work offline are used.
const LIKED = [/premium|enhanced|natural/i, /samantha|ava|allison|serena|karen|moira|veena/i, /google uk english female|google us english/i, /en-(us|in|gb)-x-(tpf|sfg|ahp|cxx|fis)-local/i];
const pick = (voices: SpeechSynthesisVoice[]) => {
  const usable = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  for (const like of LIKED) {
    const i = voices.findIndex((v) => usable.includes(v) && v.localService && like.test(`${v.name} ${v.voiceURI}`));
    if (i >= 0) return i;
  }
  return -1;
};
const TONE = { rate: 0.95, pitch: 1.08 };
let nativeVoice = -1;

const native = () => Capacitor.isNativePlatform();
const web = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);

// Recorded clips (public/voice/<check>.mp3, made by scripts/make-voice.mjs) are used when present.
let player: HTMLAudioElement | null = null;
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';

/** Call from a tap: iPhone Safari only allows sound that the user has unlocked. */
export function primeVoice() {
  if (typeof Audio !== 'undefined') {
    player ??= new Audio();
    player.onended = player.onerror = null;
    player.src = SILENCE;
    player.play()?.catch(() => {});
  }
  if (native()) TextToSpeech.getSupportedVoices().then((r) => { nativeVoice = pick(r.voices); }).catch(() => {});
  else web()?.speak(new SpeechSynthesisUtterance(' '));
}

/** Speaks and returns true, or returns false if a voice is already talking. Never queues. */
export function say(text: string, clip?: string): boolean {
  if (busy || Date.now() < quietUntil) return false;
  const mine = ++turn;
  busy = true;
  const done = () => {
    if (mine !== turn || !busy) return;
    busy = false;
    quietUntil = Date.now() + QUIET_MS;
  };
  setTimeout(done, GIVE_UP_MS);
  if (player && clip && clip in LINES) {
    let fellBack = false;
    const fallback = () => {
      if (fellBack || mine !== turn || !busy) return;
      fellBack = true;
      speakAloud(text, done);
    };
    player.onended = done;
    player.onerror = fallback; // no clip recorded for this check
    player.src = `${import.meta.env.BASE_URL}voice/${clip}.mp3`;
    player.play()?.catch(fallback);
    return true;
  }
  speakAloud(text, done);
  return true;
}

/** The phone's own speech engine. */
function speakAloud(text: string, done: () => void) {
  if (native()) {
    TextToSpeech.speak({ text, lang: 'en-US', ...TONE, ...(nativeVoice >= 0 ? { voice: nativeVoice } : {}) }).then(done, done);
    return;
  }
  const engine = web();
  if (!engine) { done(); return; }
  const line = new SpeechSynthesisUtterance(text);
  line.lang = 'en-US';
  line.rate = TONE.rate;
  line.pitch = TONE.pitch;
  const voices = engine.getVoices?.() ?? [];
  const chosen = pick(voices);
  if (chosen >= 0) line.voice = voices[chosen];
  line.onend = done;
  line.onerror = done;
  engine.speak(line);
}

export function hush() {
  turn++;
  busy = false;
  quietUntil = 0;
  player?.pause();
  if (native()) TextToSpeech.stop().catch(() => {});
  else web()?.cancel();
}
