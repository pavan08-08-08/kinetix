// Spoken alerts, one at a time. Uses the phone's own speech engine, so it works offline.
import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

const QUIET_MS = 3000;   // pause between two alerts
const GIVE_UP_MS = 9000; // free the channel if the engine never reports the end

let busy = false;
let quietUntil = 0;
let turn = 0;

// Short, kind coaching lines, one for each thing the app can flag.
const LINES: Record<string, string> = {
  squat_too_deep: 'Nice effort. Try not to go quite so low.',
  squat_depth: 'You are doing well. Try going just a little lower.',
  trunk_inclination: 'Gently lift your chest, you are leaning a bit forward.',
  lifting_transition: 'Easy does it. Lift a little more slowly.',
  movement_transition: 'Take your time, and move gently.',
  load_proximity: 'Bring them in a little closer to you.',
  stance: 'Try placing your feet a bit wider.',
  repeated_bending: 'You have been bending a lot. A short break would be good.',
  step_timing: 'Let us try a slow, even rhythm with each step.',
  gait_symmetry: 'Try to keep your left and right steps even.',
  trunk_alignment: 'Stand a little taller, and stay centred.',
  forward_head: 'Gently bring your head back over your shoulders.',
  neck_inclination: 'Lift your chin a little, and relax your neck.',
  shoulder_alignment: 'Sit up tall and relax your shoulders.',
  static_duration: 'You have been still for a while. How about a little stretch?',
  elbow_drift: 'Keep your elbow close to your side.',
  body_swing: 'Stay steady, and let your arm do the work.',
  hip_sag: 'Lift your hips a little, you are nearly there.',
  hip_pike: 'Lower your hips just a little.',
  uneven_arms: 'Try to press both arms together.',
  side_lean: 'Stand tall and keep your shoulders level.',
  wrist_position: 'Keep your wrists right above your elbows.',
};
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

/** Call from a tap: iPhone Safari only allows speech that the user has unlocked. */
export function primeVoice() {
  if (native()) TextToSpeech.getSupportedVoices().then((r) => { nativeVoice = pick(r.voices); }).catch(() => {});
  else web()?.speak(new SpeechSynthesisUtterance(' '));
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
    TextToSpeech.speak({ text, lang: 'en-US', ...TONE, ...(nativeVoice >= 0 ? { voice: nativeVoice } : {}) }).then(done, done);
    return true;
  }
  const engine = web();
  if (!engine) { busy = false; return false; }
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
  return true;
}

export function hush() {
  turn++;
  busy = false;
  quietUntil = 0;
  if (native()) TextToSpeech.stop().catch(() => {});
  else web()?.cancel();
}
