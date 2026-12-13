// Generates the town games' sound effects with ElevenLabs, then trims, peak-normalises to -3 dBFS and encodes Ogg.
// node tools/audio/elevenlabs-sfx.mjs <path to .env.local with ELEVENLABS_API_KEY> <raw folder, outside the repo> public/audio/sfx/games [name...]
// Raw takes are kept and reused, so a re-run re-cuts without paying again; delete one to regenerate it.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';

const [envFile, rawDir, outDir, ...only] = process.argv.slice(2);
const key = readFileSync(envFile, 'utf8').match(/^ELEVENLABS_API_KEY=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, '');
if (!key) throw new Error('no ELEVENLABS_API_KEY');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
mkdirSync(rawDir, { recursive: true }); mkdirSync(outDir, { recursive: true });

const SOUNDS = {
  'tennis-hit': [0.6, 'A single crisp tennis ball struck hard by a racket, sharp pop, close up, no reverb'],
  'tennis-bounce': [0.5, 'A single tennis ball bouncing once on a grass lawn, soft thump, close up'],
  'tennis-net': [0.7, 'A tennis ball hitting the net, soft rustling mesh thud'],
  'tennis-point': [1.2, 'Magical fairy chime sparkle, short bright twinkling arpeggio, game point scored'],
  'inn-bell': [1.0, 'A small brass shop door bell rings twice as a guest enters a Japanese inn'],
  'inn-splash': [1.2, 'A person slowly lowering into a hot spring bath, gentle water splash and slosh'],
  'inn-stoke': [1.2, 'Throwing a wooden log into a stove fire, wood thud then fire whoosh and crackle'],
  'inn-tip': [0.8, 'A few coins dropped into a small wooden tray, cheerful clink'],
  'snow-throw': [0.5, 'Quick whoosh of a snowball thrown through the air'],
  'snow-hit': [0.6, 'A snowball splatting on a person, soft crunchy splat, close up'],
  'snow-thud': [0.6, 'A snowball hitting a packed snow wall, dull crunchy thud'],
  'snow-ouch': [0.9, 'Loud wet snowball splat hitting a knight in metal armour, crunchy snow impact and metal clank'],
  'bike-count': [0.4, 'Single short electronic race countdown beep, mid pitch'],
  'bike-go': [0.8, 'Single long high electronic race start beep, bright'],
  'bike-boost': [1.0, 'Motorbike turbo boost, engine revs up with a rushing whoosh'],
  'bike-ramp': [0.8, 'Dirt bike launching off a ramp, engine rev and air whoosh'],
  'bike-land': [0.6, 'Dirt bike landing on sand, heavy suspension thump with sand crunch'],
  'bike-crash': [1.0, 'Small motorbike crashing into a cactus and rocks, plastic and metal clatter, sand'],
  'bike-lap': [1.0, 'Racing lap bell, a bright single ding ding'],
};

const run = (args) => execFileSync(FFMPEG, args, { stdio: ['ignore', 'pipe', 'pipe'] });
for (const [name, [seconds, text]] of Object.entries(SOUNDS)) {
  if (only.length && !only.includes(name)) continue;
  const raw = join(rawDir, `${name}.mp3`);
  if (!existsSync(raw)) {
    const res = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({ text, duration_seconds: Math.max(0.5, seconds), prompt_influence: 0.6 }),
    });
    if (!res.ok) { console.log(name, 'FAILED', res.status, (await res.text()).slice(0, 200)); continue; }
    writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
  }
  // Trim leading silence, measure the peak, and gain it to -3 dBFS; mono, short fade out.
  const trimmed = join(rawDir, `${name}.wav`);
  run(['-y', '-i', raw, '-af', `silenceremove=start_periods=1:start_threshold=-45dB,atrim=0:${seconds + 0.4},afade=t=out:st=${seconds + 0.25}:d=0.15`, '-ac', '1', '-ar', '44100', trimmed]);
  const err = spawnSync(FFMPEG, ['-i', trimmed, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const peak = Number(err.match(/max_volume: (-?[\d.]+) dB/)?.[1] ?? 0);
  const gain = (-3 - peak).toFixed(2);
  run(['-y', '-i', trimmed, '-af', `volume=${gain}dB`, '-c:a', 'libvorbis', '-q:a', '4', join(outDir, `${name}.ogg`)]);
  console.log(name, 'ok', 'peak', peak, 'gain', gain);
}
