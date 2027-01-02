// One episode of the micro-drama series, fully automatic (owner 2027-01-02 "isika automation kar do").
//   node scripts/drama/make.js plan    story → voices → shots → pictures → runs/farm.json for the clip machines
//   node scripts/drama/make.js film    clips → film, thumbnail, title, 4 Shorts
//   node scripts/drama/make.js queue   finished episode → Google Drive queue (publish.js and publish_shorts.js take it from there)
// Every step saves its result, so a stopped run goes on where it was.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, env, log } from '../lib.js';
import { currentSeries, writeEpisode, episodeDone, pack, rj, wj } from './write.js';
import { speakAll } from './voice.js';
import { planShots, paintAll } from './shots.js';

const RUNS = path.join(ROOT, 'runs'), what = process.argv[2] || 'plan', MACHINES = Number(env.CLIP_MACHINES || 18);
fs.mkdirSync(RUNS, { recursive: true });
const open = () => { for (const d of fs.readdirSync(RUNS).filter(d => d.startsWith('drama-')).sort()) { const f = path.join(RUNS, d, 'state.json'), s = rj(f, null); if (!s || s.stage === 'done') continue;
  // paths written on another machine are made to fit this one
  const dir = path.join(RUNS, d), here = p => { const q = p.replace(/\\/g, '/').split('/'); return path.join(dir, q.at(-2), q.at(-1)); };
  for (const x of s.items || []) if (x.wav) x.wav = here(x.wav); for (const h of s.shots || []) if (h.img) h.img = here(h.img);
  return { dir, f, s }; } return null; };
const save = r => wj(r.f, r.s);
// how long a wordless picture stays
const ACT = { impact: 2.6, glass: 2.2, door: 3.2, heart: 3.4, whoosh: 2.6 };

export function timeline(e, lines) {
  const out = [];
  e.scenes.forEach((sc, i) => sc.items.forEach((x, k) => { const id = `s${i + 1}i${String(k + 1).padStart(2, '0')}`, base = { id, scene: i, place: sc.place, mood: sc.mood, sfx: x.sfx };
    if (x.say) { const l = lines.find(l => l.id === id); out.push({ ...base, kind: 'line', who: x.who, tone: x.tone, say: x.say, wav: l.wav, voice: l.sec, sec: l.sec + 0.34 }); }
    else out.push({ ...base, kind: 'act', act: x.act, sec: ACT[x.sfx] || 2.5 }); }));
  const last = e.scenes.at(-1), l = lines.find(l => l.id === 'next');
  out.push({ id: 'next', scene: e.scenes.length - 1, place: last.place, mood: last.mood, kind: 'line', who: 'narrator', tone: e.next.tone, say: e.next.say, wav: l.wav, voice: l.sec, sec: l.sec + 1.2 });
  return out;
}

function farm(r) {
  const st = r.s;
  const sec = h => { const x = st.items.find(x => x.id === h.item), all = st.shots.filter(y => y.item === h.item).length; return x.sec / all; }, rel = f => path.relative(ROOT, f).replace(/\\/g, '/');
  // the part of the line that is heard during this shot: the lips follow exactly this sound
  const lipWav = h => { if (!h.speaks) return {}; const x = st.items.find(x => x.id === h.item), all = st.shots.filter(y => y.item === h.item), k = all.indexOf(h), d = sec(h), f = path.join(r.dir, 'voice', `lip_${h.id}.wav`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', x.wav, '-af', `apad=whole_dur=${(x.sec + 0.5).toFixed(3)},atrim=${(k * d).toFixed(3)}:${((k + 1) * d).toFixed(3)},asetpts=PTS-STARTPTS`, f]);
    return { wav: rel(f), side: h.who.length > 1 ? String(Math.round(h.focus)) : 'big' }; };
  const todo = st.shots.filter(h => h.score !== undefined && fs.existsSync(h.img) && !fs.existsSync(path.join(r.dir, `mot_${h.id}.mp4`)));
  // trials 2027-01-02: a face that fills the picture stays perfect at 704x416 (50 min a shot); smaller faces melt there and need 1280x704 (49 frames, 95 min)
  const big = h => h.who.length > 1 || !/close/.test(h.size), load = Array(MACHINES).fill(0);
  const jobs = todo.map((h, i) => ({ image: rel(h.img), seconds: sec(h), out: `mot_${h.id}.mp4`, seed: 7 + i, ...(big(h) ? { size: [1280, 704], frames: 49 } : {}),
    prompt: `High quality 3D animated feature film, sharp stable faces, natural weight and smooth motion. ${h.move.replace(/[^.]*\b(push|pull|zoom|pan|pans|dolly|tilt|orbit|camera)\b[^.]*\.?\s*$/i, '').trim()} The faces keep exactly their identity and their mood, things stay in the hands that hold them, nobody new appears. Still camera.`, ...lipWav(h) }));
  // the long ones are dealt out first, always to the machine with the least work
  for (const [j, min] of jobs.map(j => [j, (j.size ? 85 : 41) + (j.wav ? 9 : 0)]).sort((a, b) => b[1] - a[1])) { const k = load.indexOf(Math.min(...load)); load[k] += min; j.m = k + 1; }
  wj(path.join(RUNS, 'farm.json'), { dir: rel(r.dir), seed: 7, agnes: [], cpu: jobs, still: todo.map((h, i) => ({ img: rel(h.img), out: `alive_${h.id}.mp4`, seconds: sec(h) + 0.3, move: i })) });
  log(`${jobs.length} shots for ${MACHINES} clip machines, about ${Math.max(...load)} minutes`);
  if (st.stage === 'paint' && !jobs.length) { fs.rmSync(path.join(RUNS, 'farm.json'), { force: true }); return; }
  st.round = (st.round || 0) + 1; save(r);
}

async function plan() {
  let r = open();
  if (!r) {
    if (env.DRIVE_REFRESH_TOKEN && process.env.DRY !== 'true') { const { folder, list, QUEUE } = await import('../drive.js');
      const ready = new Set((await list(await folder(QUEUE))).filter(f => f.appProperties?.kind === 'final.mp4' && /^drama-/.test(f.appProperties.run)).map(f => f.appProperties.run)).size, want = Number(env.BUFFER_TARGET || 4);
      if (ready >= want) { log(`stock full: ${ready} episodes ready (target ${want}) → nothing to make`); return; } log(`stock ${ready}/${want} → the next episode`); }
    const s = await currentSeries(), n = (s.done.at(-1)?.n || 0) + 1, id = `drama-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}-${s.id}-e${String(n).padStart(2, '0')}`;
    r = { dir: path.join(RUNS, id), f: path.join(RUNS, id, 'state.json'), s: { id, series: s.id, n, stage: 'script' } }; save(r); log('EPISODE', n, 'of', s.title);
  }
  const st = r.s, s = await currentSeries();
  if (st.stage === 'script') { st.e = await writeEpisode(s, st.n); st.stage = 'voice'; save(r); }
  if (st.stage === 'voice') {
    const lines = st.e.scenes.flatMap((sc, i) => sc.items.map((x, k) => ({ ...x, id: `s${i + 1}i${String(k + 1).padStart(2, '0')}` }))).filter(x => x.say).concat({ id: 'next', who: 'narrator', ...st.e.next });
    await speakAll(lines, s, r.dir); st.items = timeline(st.e, lines); log(`length ${st.items.reduce((a, x) => a + x.sec, 0).toFixed(0)} s`); st.stage = 'shots'; save(r);
  }
  if (st.stage === 'shots') { st.shots = await planShots(st.items, s, st.e); st.stage = 'paint'; save(r); }
  // pictures used up for today: the clip machines already start with the finished ones, the rest follows in the next run
  if (st.stage === 'paint') { try { await paintAll(st.shots, s, st.e, r.dir); st.stage = 'clips'; } catch (e) { if (!e.quota) throw e; log('free pictures used up, the rest is painted in the next run:', e.message.slice(0, 90)); } finally { save(r); } }
  if (st.stage === 'clips' || st.stage === 'paint') farm(r);
  if (st.stage === 'ready') log('a finished episode waits for the owner:', st.id);
}

// work in progress travels between machines through the owner's own Drive (pictures of an unpublished episode never lie in the public repo)
async function carry(way) {
  const { folder, list, uploadFile, download, remove } = await import('../drive.js'), fid = await folder('Beyond Words Work'), have = (await list(fid)).filter(f => f.name === 'work.tar'), t = path.join(ROOT, 'work.tar');
  if (way === 'push') { const r = open(); execFileSync('tar', ['-cf', 'work.tar', '-C', 'runs', path.basename(r.dir), ...(fs.existsSync(path.join(RUNS, 'farm.json')) ? ['farm.json'] : [])], { cwd: ROOT }); await uploadFile(t, 'work.tar', fid, 'application/x-tar', {}); for (const f of have) await remove(f.id); log('work saved in Drive'); }
  else if (have.length) { await download(have.at(-1).id, t); execFileSync('tar', ['-xf', 'work.tar', '-C', 'runs'], { cwd: ROOT }); for (const f of have) await remove(f.id); log('work taken from Drive'); } else log('no carried work');
  fs.rmSync(t, { force: true });
}

if (what === 'push' || what === 'pull') await carry(what);
else if (what === 'plan') { try { await plan(); } catch (e) { if (!e.quota && !e.wait) throw e; log('free allowance used up, the next run goes on here:', e.message.slice(0, 120)); } }
else if (what === 'film') { const r = open(); if (r?.s.stage === 'paint') { fs.rmSync(path.join(RUNS, 'farm.json'), { force: true }); log('clips kept:', fs.readdirSync(r.dir).filter(f => f.startsWith('mot_')).length, '- the last pictures come with the next run'); process.exit(0); }
  if (!r || r.s.stage !== 'clips') throw new Error('no episode waits for its film'); if (r.s.round >= 4) process.env.MIN_MOVING ||= '0'; const { makeFilm } = await import('./edit.js'); await makeFilm(r, await currentSeries(), () => save(r)); r.s.stage = 'ready'; save(r); fs.rmSync(path.join(RUNS, 'farm.json'), { force: true }); }
else if (what === 'queue') { const r = open(); if (r?.s.stage !== 'ready') { log('nothing to queue'); process.exit(0); } const { queue } = await import('./edit.js'); await queue(r.dir); episodeDone(await currentSeries(), r.s.n, r.s.id); r.s.stage = 'done'; save(r);
  for (const f of fs.readdirSync(r.dir)) if (f !== 'state.json') fs.rmSync(path.join(r.dir, f), { recursive: true, force: true }); }
