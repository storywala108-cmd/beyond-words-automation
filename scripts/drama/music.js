// Suspense music under the whole episode (owner: "हमेशा सस्पेंस से भरा और ड्रामेटिक"): his own tracks, only their full parts, a different one leads each episode.
// They live in his Drive folder (never in the public repo).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, log } from '../lib.js';
export const MUSIC_FOLDER = 'Beyond Words Music';
export const TRACKS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'drama_music.json'), 'utf8'));
const DIR = path.join(ROOT, 'music');
async function local(t) {
  const f = path.join(DIR, `${t.name}.mp3`); if (fs.existsSync(f)) return f;
  const { folder, list, download } = await import('../drive.js'); fs.mkdirSync(DIR, { recursive: true });
  const hit = (await list(await folder(MUSIC_FOLDER))).find(x => x.name === `${t.name}.mp3`); if (!hit) throw new Error(`music "${t.name}" is not in the Drive folder ${MUSIC_FOLDER}`);
  await download(hit.id, f); return f;
}
export async function musicBed(out, seconds, n = 1) {
  const parts = []; let have = 0, k = (n - 1) % TRACKS.length;
  while (have < seconds + 1) { const t = TRACKS[k++ % TRACKS.length]; parts.push({ f: await local(t), t }); have += t.to - t.from - 3; }
  let g = parts.map((_, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-16:TP=-2:LRA=9,aresample=48000[p${i}]`).join(';'), last = '[p0]';
  for (let i = 1; i < parts.length; i++) { g += `;${last}[p${i}]acrossfade=d=3[x${i}]`; last = `[x${i}]`; }
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...parts.flatMap(p => ['-ss', String(p.t.from), '-t', String(p.t.to - p.t.from), '-i', p.f]), '-filter_complex', g, '-map', last, '-t', seconds.toFixed(2), out], { stdio: ['ignore', 'inherit', 'inherit'] });
  const names = [...new Set(parts.map(p => p.t.name))]; log('music:', names.join(' → ')); return { file: out, names };
}
