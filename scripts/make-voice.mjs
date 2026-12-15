// Records every coaching line with ElevenLabs into public/voice/. Run once, on your own computer:
//   read -s -p "ElevenLabs key: " ELEVENLABS_API_KEY; export ELEVENLABS_API_KEY
//   node scripts/make-voice.mjs
// The key is read from the terminal only. It is never written to a file or bundled into the app.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const key = process.env.ELEVENLABS_API_KEY?.trim();
if (!key) { console.error('ELEVENLABS_API_KEY is not set.'); process.exit(1); }
const root = new URL('..', import.meta.url);
const lines = JSON.parse(await readFile(new URL('src/ui/lines.json', root), 'utf8'));
const out = new URL('public/voice/', root);
await mkdir(out, { recursive: true });

async function call(path, init = {}) {
  const res = await fetch(`https://api.elevenlabs.io/v1/${path}`, { ...init, headers: { 'xi-api-key': key, ...init.headers } });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
  return res;
}

/** A warm female voice from your account, unless ELEVENLABS_VOICE_ID picks one. */
async function chooseVoice() {
  if (process.env.ELEVENLABS_VOICE_ID) return process.env.ELEVENLABS_VOICE_ID;
  try {
    const { voices } = await (await call('voices')).json();
    const female = voices.filter((v) => v.labels?.gender === 'female' && v.category === 'premade');
    const pick = female.find((v) => /sarah|matilda|jessica/i.test(v.name)) ?? female[0];
    if (pick) { console.log('Voice:', pick.name); return pick.voice_id; }
  } catch (e) { console.log('Could not list voices, using the default one.', e.message); }
  return 'EXAVITQu4vr4xnSDxMaL'; // Sarah
}

const voice = await chooseVoice();
let made = 0;
for (const [id, text] of Object.entries(lines)) {
  const res = await call(`text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2' }),
  });
  await writeFile(new URL(`${id}.mp3`, out), Buffer.from(await res.arrayBuffer()));
  console.log(`${++made}/${Object.keys(lines).length} ${id}`);
}
console.log('Done. Now run: npm run build && npx cap sync android');
