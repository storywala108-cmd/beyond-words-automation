// The editor of the micro drama: clips → film with burned Hindi subtitles (never two at once), name tags, title, end card, own sound effects,
// the owner's suspense music 11 LU under the voices, one colour look, −14 LUFS; then title + thumbnail and 4 Shorts in 9:16.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT, env, aiJson, fluxRaw, hissIn, log } from '../lib.js';
import { gradeOf, lufs, dur } from '../film.js';
import { look } from '../eye.js';
import { dramaThumb } from './thumb.js';
import { musicBed } from './music.js';
import { pack, saveSeries } from './write.js';
import { portrait } from './shots.js';

const FPS = 25, W = 1920, H = 1080, PY = process.env.PYTHON || 'python';
const COL = 'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv';
const X264 = (crf, p = 'veryfast') => ['-c:v', 'libx264', '-preset', p, '-crf', String(crf), '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'];
const ff = (a, cwd) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: ['ignore', 'inherit', 'inherit'], cwd });
const ffAll = (jobs, dir) => { if (!jobs.length) return; const f = path.join(dir, 'pool.json'); fs.writeFileSync(f, JSON.stringify(jobs)); execFileSync(PY, ['-I', path.join(ROOT, 'scripts', 'pool.py'), f], { stdio: 'inherit' }); };
const LUT = { tense: 'suspense', sad: 'sad', love: 'epic', reveal: 'war' };
const GAIN = { impact: 0.55, heart: 0.6, whoosh: 0.35, glass: 0.4, door: 0.5, phone: 0.35, tick: 0.45 };
const fontUrl = (n, f) => `@font-face{font-family:${n};src:url(data:font/ttf;base64,${fs.readFileSync(path.join(ROOT, 'fonts', f)).toString('base64')})}`;
const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

// ---- words on the picture: drawn by Chrome (libass breaks Hindi conjuncts), many at once -------------------------------------------------
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium-browser'].find(p => p && fs.existsSync(p));
// strips: [{png, html}], all w×h: one tall page is photographed, then cut, so 70 subtitles take seconds
function draw(strips, css, w, h, dir) {
  const key = s => `${w}x${h}|${css}|${s.html}`, same = s => fs.existsSync(s.png) && fs.existsSync(s.png + '.txt') && fs.readFileSync(s.png + '.txt', 'utf8') === key(s);   // changed words are drawn anew
  const todo = strips.filter(s => !same(s)), N = 16;
  for (let i = 0; i < todo.length; i += N) {
    const part = todo.slice(i, i + N), f = path.join(dir, `_draw${i}.html`), sheet = path.join(dir, `_draw${i}.png`);
    fs.writeFileSync(f, `<!doctype html><meta charset="utf-8"><style>${fontUrl('M', 'Mukta-ExtraBold.ttf')}${fontUrl('K', 'Khand-Bold.ttf')}*{margin:0;box-sizing:border-box}html,body{width:${w}px;height:${h * part.length}px;background:transparent;overflow:hidden}` +
      `.r{position:absolute;left:0;width:${w}px;height:${h}px;overflow:hidden}${css}</style>${part.map((s, k) => `<div class="r" style="top:${k * h}px">${s.html}</div>`).join('')}`);
    execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-sandbox', '--default-background-color=00000000', `--window-size=${w},${h * part.length}`, `--screenshot=${path.resolve(sheet)}`, '--virtual-time-budget=2500', pathToFileURL(path.resolve(f)).href], { stdio: 'ignore' });
    ff(['-i', sheet, '-filter_complex', `[0:v]split=${part.length}${part.map((_, k) => `[a${k}]`).join('')};` + part.map((_, k) => `[a${k}]crop=${w}:${h}:0:${k * h}[o${k}]`).join(';'), ...part.flatMap((s, k) => ['-map', `[o${k}]`, '-frames:v', '1', s.png])]);
    fs.rmSync(f); fs.rmSync(sheet); for (const x of part) fs.writeFileSync(x.png + '.txt', key(x));
  }
}
// one transparent track: blank, text, blank … → two texts can never stand there at the same time
function track(list, total, w, h, dir, name) {
  const blank = path.join(dir, `blank_${w}x${h}.png`); if (!fs.existsSync(blank)) ff(['-f', 'lavfi', '-i', `color=black@0:s=${w}x${h},format=rgba`, '-frames:v', '1', blank]);
  let at = 0, t = ''; const q = f => path.resolve(f).replace(/\\/g, '/'), add = (f, n) => { if (n > 0) t += `file '${q(f)}'\noption framerate ${FPS}\nduration ${(n / FPS).toFixed(4)}\n`; };
  const end = Math.round(total * FPS);
  for (const x of [...list].sort((a, b) => a.from - b.from)) { const a = Math.max(at, Math.round(x.from * FPS)), b = Math.min(end, Math.round(x.to * FPS)); if (b - a < 4) continue; add(blank, a - at); add(x.png, b - a); at = b; }
  add(blank, end - at); t += `file '${q(blank)}'\n`; const f = path.join(dir, `${name}.txt`); fs.writeFileSync(f, t); return ['-f', 'concat', '-safe', '0', '-i', f];
}
// a spoken line → short subtitle pieces with their times (by length of the words)
export function pieces(x, at, max = 34) {
  const len = t => [...t].length, clauses = x.say.match(/[^।?!,]+?(?:\.{3}|[।?!,]+|$)/gu).map(t => t.trim()).filter(Boolean), out = [];
  // whole clauses first; a long one is shared evenly, so no single word is left over
  for (const c of clauses) {
    if (out.length && /,$/.test(out.at(-1)) && len(out.at(-1)) + len(c) < max) { out[out.length - 1] += ' ' + c; continue; }
    const w = c.split(/\s+/), n = Math.ceil(len(c) / max); let k = 0;
    for (let i = 0; i < n; i++) { const left = w.slice(k).join(' '), goal = len(left) / (n - i); let t = '';
      while (k < w.length && (i === n - 1 || !t || len(t + ' ' + w[k]) - goal <= goal - len(t))) t = t ? t + ' ' + w[k++] : w[k++]; if (t) out.push(t); }
  }
  const n = out.map(t => len(t) + (/[।?!.]$/.test(t) ? 7 : /,$/.test(t) ? 4 : 1)), sum = n.reduce((a, b) => a + b, 0); let t = at + 0.02;
  return out.map((text, i) => { const d = (x.voice + 0.12) * n[i] / sum, r = { text, from: t, to: t + d }; t += d; return r; });
}

export async function makeFilm(r, s, save) {
  const st = r.s, e = st.e, dir = r.dir, T = path.join(dir, 'film'); fs.mkdirSync(T, { recursive: true });
  let at = 0; for (const x of st.items) { x.at = at; at += x.sec; } const total = Math.ceil(at * FPS) / FPS;
  // 1. pictures: every shot in exactly its frames, in 16:9 and in 9:16 (3:4 window on the face, blurred copy behind it)
  const jobs = [], segs = []; let moving = 0;
  for (const x of st.items) { const all = st.shots.filter(h => h.item === x.id); all.forEach((h, k) => {
    const d = x.sec / all.length, last = x === st.items.at(-1) && k === all.length - 1, f0 = Math.round((x.at + k * d) * FPS), f1 = last ? Math.round(total * FPS) : Math.round((x.at + (k + 1) * d) * FPS), n = f1 - f0, need = n / FPS;
    let clip = ['mot', 'alive'].map(p => path.join(dir, `${p}_${h.id}.mp4`)).find(f => fs.existsSync(f) && dur(f) > need * 0.7);
    if (clip && /mot_/.test(clip)) moving++;
    const slow = clip && !h.speaks ? Math.max(1, need / (dur(clip) - 0.05)) : 1;
    const src = clip ? ['-i', clip] : ['-loop', '1', '-framerate', String(FPS), '-t', String(need + 0.2), '-i', h.img];
    const base = clip ? `[0:v]setpts=${slow.toFixed(4)}*(PTS-STARTPTS),fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H},tpad=stop_mode=clone:stop_duration=1.5,`
      : `[0:v]scale=2880:1620:force_original_aspect_ratio=increase,crop=2880:1620,zoompan=z='1.03+0.0011*on':x='iw/2-iw/zoom/2':y='ih/2.3-ih/zoom/2.3':d=1:s=${W}x${H}:fps=${FPS},`;
    const o = path.join(T, `${h.id}.mp4`), v = path.join(T, `${h.id}_v.mp4`), cx = Math.round(Math.min(W - 810, Math.max(0, (h.focus ?? 50) / 100 * W - 405)) / 2) * 2;
    segs.push({ h, x, o, v, n, at: f0 / FPS });
    if (!fs.existsSync(o) || !fs.existsSync(v)) jobs.push([...src, '-filter_complex', `${base}${gradeOf(clip || h.img, LUT[h.mood] || 'suspense')},noise=alls=3:allf=t,setsar=1,trim=end_frame=${n},setpts=PTS-STARTPTS,format=yuv420p,${COL},split[a][b];` +
      `[b]crop=810:1080:${cx}:0,split[c][d];[c]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,gblur=sigma=12,eq=brightness=-0.16,scale=1080:1920[bg];[d]scale=1080:1440:flags=lanczos[fg];[bg][fg]overlay=0:250,format=yuv420p,${COL}[v]`,
      '-map', '[a]', '-frames:v', String(n), '-r', String(FPS), ...X264(15), '-an', o, '-map', '[v]', '-frames:v', String(n), '-r', String(FPS), ...X264(17), '-an', v]);
  }); }
  log(`${segs.length} shots, ${moving} of them real moving clips, ${total.toFixed(1)} s`); st.moving = moving;
  if (moving < segs.length * Number(process.env.MIN_MOVING ?? 0.7)) throw new Error(`only ${moving} of ${segs.length} shots move, the clip machines must run again`);
  ffAll(jobs, T);
  for (const [k, f] of [['o', 'video_raw.mp4'], ['v', 'vert_raw.mp4']]) { fs.writeFileSync(path.join(T, `${k}.txt`), segs.map(g => `file '${path.resolve(g[k]).replace(/\\/g, '/')}'`).join('\n')); ff(['-f', 'concat', '-safe', '0', '-i', path.join(T, `${k}.txt`), '-c', 'copy', path.join(dir, f)]); }

  // 2. sound: voices at their places, own effects, the owner's suspense music; no clip sound at all (no noise can get in)
  const say = st.items.filter(x => x.wav), voice = path.join(T, 'voice.wav');
  ff([...say.flatMap(x => ['-i', x.wav]), '-filter_complex', say.map((x, k) => `[${k}:a]adelay=${Math.round(x.at * 1000)}[a${k}]`).join(';') + ';' + say.map((_, k) => `[a${k}]`).join('') + `amix=inputs=${say.length}:normalize=0,apad,atrim=0:${total}[o]`, '-map', '[o]', voice]);
  const fx = st.items.filter(x => x.sfx && GAIN[x.sfx]).map(x => ({ n: x.sfx, at: x.at + (x.kind === 'line' ? 0 : 0.12), g: GAIN[x.sfx] }));
  st.items.forEach((x, i) => { if (i && x.place !== st.items[i - 1].place) fx.push({ n: 'whoosh', at: Math.max(0, x.at - 0.35), g: 0.22 }); });
  fx.push({ n: 'impact', at: st.items.at(-1).at + 0.02, g: 0.4 });
  const sfx = path.join(T, 'sfx.wav');
  ff([...fx.flatMap(x => ['-i', path.join(ROOT, 'assets', 'sfx', `${x.n}.wav`)]), '-filter_complex', fx.map((x, k) => `[${k}:a]aresample=48000,volume=${x.g},adelay=${Math.round(x.at * 1000)}[a${k}]`).join(';') + ';' + fx.map((_, k) => `[a${k}]`).join('') + `amix=inputs=${fx.length}:normalize=0,apad,atrim=0:${total}[o]`, '-map', '[o]', sfx]);
  const bed = await musicBed(path.join(T, 'music.wav'), total, st.n), V = lufs(voice), M = lufs(bed.file); st.music = bed.names;
  const mix = path.join(dir, 'mix.wav');
  ff(['-i', voice, '-i', sfx, '-i', bed.file, '-filter_complex', `[0:a]aformat=channel_layouts=stereo,asplit=2[vo][key];[2:a]aresample=48000,aformat=channel_layouts=stereo,volume=${(V - 11 - M).toFixed(1)}dB,afade=t=in:d=0.3,afade=t=out:st=${(total - 1.4).toFixed(2)}:d=1.4[m0];` +
    `[m0][key]sidechaincompress=threshold=0.06:ratio=1.6:attack=60:release=500[m];[1:a]aformat=channel_layouts=stereo[fx];[vo][fx][m]amix=inputs=3:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=192000,alimiter=limit=0.66:attack=2:release=60:level=disabled,aresample=48000,atrim=0:${total}[a]`, '-map', '[a]', mix]);
  const bad = hissIn(mix); if (bad.length) throw new Error(`static noise in the mix at ${JSON.stringify(bad)}`);
  log(`mix: voice ${V} LUFS, music 11 under it, ${fx.length} effects, whole ${lufs(mix)} LUFS`);

  // 3. words: subtitles, who is who (first time each person is seen speaking), title over the first wordless moment, end card
  const subs = say.flatMap(x => pieces(x, x.at).map(p => ({ ...p, who: x.who }))); subs.forEach((p, i) => { p.png = path.join(T, `sub${i}.png`); });
  draw(subs.map(p => ({ png: p.png, html: `<div class="s ${p.who === 'narrator' ? 'n' : ''}">${esc(p.text)}</div>` })),
    `.s{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:62px M;color:#fff;-webkit-text-stroke:12px #000;paint-order:stroke fill;text-shadow:0 5px 12px rgba(0,0,0,.7);white-space:nowrap}.n{color:#ffd95a}`, W, 130, T);
  const tags = [], seen = new Set();
  for (const g of segs) { const k = g.h.face || g.h.who[0]; if (!g.h.speaks || seen.has(k) || g.n < 1.4 * FPS) continue; seen.add(k); tags.push({ k, from: g.at + 0.25, to: Math.min(g.at + g.n / FPS - 0.05, g.at + 3.2), png: path.join(T, `tag_${k}.png`) }); }
  draw(tags.map(t => ({ png: t.png, html: `<div class="t"><b>${esc(s.cast[t.k].name)}</b>${s.cast[t.k].tag ? `<i>${esc(s.cast[t.k].tag)}</i>` : ''}</div>` })),
    `.t{position:absolute;left:90px;top:22px;padding:8px 34px 8px 26px;border-left:9px solid #e8323c;background:linear-gradient(90deg,rgba(0,0,0,.72),rgba(0,0,0,.45) 70%,transparent);color:#fff}.t b{display:block;font:60px/1.15 K}.t i{display:block;font:normal 32px/1.3 M;color:#ffd95a}`, 900, 180, T);
  const act = st.items.find((x, i) => i > 0 && x.kind === 'act') || st.items[1], ti = { from: act.at + 0.1, to: act.at + Math.max(act.sec, 2.2) - 0.05, png: path.join(T, 'title.png') }, nx = st.items.at(-1), plan = s.plan.find(p => p.n === st.n + 1);
  const end = { from: nx.at + nx.voice * 0.34, to: total, png: path.join(T, 'end.png') };
  const gold = 'background:linear-gradient(#fff6c8,#ffd24a 45%,#c98a12);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 4px 0 #3a2200) drop-shadow(0 10px 22px rgba(0,0,0,.9))';
  draw([{ png: ti.png, html: `<div class="g"></div><div class="c low"><div class="a">${esc(s.title)}</div><div class="b">एपिसोड ${st.n} · ${esc(e.title)}</div></div>` },
    { png: end.png, html: `<div class="d"></div><div class="c"><div class="b" style="margin:0 0 18px">${st.n < s.total ? 'अगला एपिसोड' : 'नई कहानी कल से'}</div><div class="a" style="font-size:132px">${esc(st.n < s.total ? plan?.title || `एपिसोड ${st.n + 1}` : s.title)}</div><div class="e"><span>सब्सक्राइब करें</span><span>फ़ॉलो करें</span></div></div>` }],
    `.c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding-bottom:150px;text-align:center}.a{font:190px/1.2 K;${gold};padding:0 30px}.b{font:58px/1.3 M;color:#fff;-webkit-text-stroke:10px #000;paint-order:stroke fill;margin-top:-6px}` +
    `.low{justify-content:flex-end;padding-bottom:64px}.g{position:absolute;left:0;right:0;bottom:0;height:46%;background:linear-gradient(transparent,rgba(4,6,16,.78))}.d{position:absolute;inset:0;background:rgba(4,6,16,.62)}.e{margin-top:34px;display:flex;gap:34px}.e span{font:50px/1 M;color:#fff;background:#d6121f;border-radius:16px;padding:24px 44px 18px}.e span+span{background:#1f5fe0}`, W, H, T);
  const fade = x => ['-loop', '1', '-framerate', String(FPS), '-t', (x.to - x.from).toFixed(3), '-i', x.png], fin = path.join(dir, 'final.mp4');
  ff(['-i', path.join(dir, 'video_raw.mp4'), '-i', mix, ...track(subs, total, W, 130, T, 'subs'), ...track(tags, total, 900, 180, T, 'tags'), ...fade(ti), ...fade(end), '-filter_complex',
    `[4:v]format=rgba,fade=t=in:d=0.25:alpha=1,fade=t=out:st=${(ti.to - ti.from - 0.25).toFixed(2)}:d=0.25:alpha=1,setpts=PTS+${ti.from.toFixed(3)}/TB[ti];[5:v]format=rgba,fade=t=in:d=0.4:alpha=1,setpts=PTS+${end.from.toFixed(3)}/TB[en];` +
    `[0:v][3:v]overlay=0:670:eof_action=pass[a];[a][ti]overlay=eof_action=pass[b];[b][en]overlay=eof_action=repeat:enable='gte(t,${end.from.toFixed(3)})'[c];[c][2:v]overlay=0:${H - 190}:eof_action=pass,format=yuv420p,${COL}[v]`,
    '-map', '[v]', '-map', '1:a', '-t', String(total), '-r', String(FPS), ...X264(18, 'medium'), '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', fin]);
  const noisy = hissIn(fin); if (noisy.length) { fs.renameSync(fin, fin + '.noisy'); throw new Error('static noise in the film'); }
  st.duration = dur(fin); log(`FILM ${st.duration.toFixed(1)} s`); save();

  // 4. title, description, thumbnail, Shorts
  st.pack ||= await pack(s, e); save();
  if (!fs.existsSync(path.join(dir, 'thumb.jpg'))) await thumbnail(st, s, dir);
  st.shorts = await shorts(st, s, dir, total, subs); save();
}

// ---- thumbnail: face with feeling in front, the opponent behind, hard words in coloured blocks (thumb.js) --------------------------------------------------------
async function thumbnail(st, s, dir) {
  const t = st.pack.thumb, e = st.e, hk = t.hero, ok = t.other, A = 'Frame of a premium 3D animated feature film made in computer animation, stylized 3D animated characters, large glossy eyes, smooth skin, sculpted hair, bright punchy light, rich colours, no writing. ';
  const hr = await portrait(hk, s, e.wear?.[hk], dir), or = await portrait(ok, s, e.wear?.[ok], dir), P = path.join(dir, 'thumb'); fs.mkdirSync(P, { recursive: true });
  const who = k => `Image 1 only shows WHO this person is: ${s.cast[k].face}, wearing ${e.wear?.[k] || s.cast[k].dress}; keep exactly this face, hair and clothes.`;
  let hero, back;
  for (let k = 0; k < 3; k++) { hero = path.join(P, `hero${k}.jpg`);
    await fluxRaw(`${A}Portrait of exactly one person from the chest up, in the middle, free space on both sides of the shoulders and above the hair: ${t.feeling}. Very strong readable feeling, eyes wide and shining, turned slightly to the right. Plain light grey studio wall. ${who(hk)}`, hero, { width: 1024, height: 1024, refs: [hr] });
    const v = await look('A portrait for a thumbnail, 3D animated film look. JSON {"ok":bool (exactly one person, face, hair and both shoulders completely inside the picture, strong feeling, eyes and mouth well made, plain background)}', [hero], d => { if (typeof d.ok !== 'boolean') throw new Error('bad'); return d; }); if (!v || v.data.ok) break; }
  for (let k = 0; k < 3; k++) { back = path.join(P, `back${k}.jpg`);
    await fluxRaw(`${A}Medium shot, one person on the right half of the picture, whole head in the upper half of the picture, chin above the middle, left half calm background: ${t.other_pic}. Place: ${s.places[e.scenes[0].place]}. ${who(ok)}`, back, { refs: [or] });
    const v = await look('Background picture of a thumbnail, 3D animated film look. JSON {"ok":bool (one clear main person with a well made face, hands normal, no writing),"face_x":0-100,"face_y":0-100}', [back], d => { if (typeof d.ok !== 'boolean') throw new Error('bad'); return d; }); if (v) st.thumbFace = v.data.face_x; if (!v || v.data.ok) break; }
  const cut = path.join(P, 'hero.png'); execFileSync(PY, [path.join(ROOT, 'scripts', 'cutout.py'), hero, cut], { stdio: 'inherit' });
  const sx = Math.min(0.85, Math.max(0.5, (st.thumbFace ?? 70) / 100));
  const th = path.join(dir, 'thumb.jpg'), make = lift => dramaThumb(back, cut, th, t.words, st.n - 1, { sx, lift });
  make(0); const v = await look('A finished video thumbnail with Hindi words in coloured blocks or a speech bubble. JSON {"covered":bool (a block or bubble lies over the eyes, nose or mouth of a person),"cut":bool (letters are cut off or run out of their block)}', [th], d => { if (typeof d.covered !== 'boolean') throw new Error('bad'); return d; });
  if (v?.data.covered || v?.data.cut) make(0.8);   // smaller words, lower
  s.lastThumb = t.words.kind; saveSeries(s); log('thumbnail:', t.words.kind, t.words.num || '', t.words.unit || '', t.words.text);
}

// ---- Shorts: the episode in up to 4 parts, each ≤ 43 s (Instagram), each ends at an open moment and sends to the full episode ----------------
async function shorts(st, s, dir, total, subs) {
  const T = path.join(dir, 'film'), want = Number(env.SHORTS_PER_VIDEO || 4), stop = st.items.at(-1).at, target = Math.min(42.5, Math.max(28, stop / want)), cutsAt = [0];
  for (const x of st.items.slice(1)) { const from = cutsAt.at(-1); if (cutsAt.length > want) break;
    const len = x.at + x.sec - from; if (len > 43 || (x.at - from >= target - 2.5 && x.at - from >= 22)) cutsAt.push(x.at); }
  const parts = []; for (let i = 0; i < Math.min(want, cutsAt.length); i++) { const a = cutsAt[i], b = Math.min(cutsAt[i + 1] ?? stop, stop, a + 43); if (b - a >= 15) parts.push({ a, b }); }
  let hooks = [];
  try { const { data } = await aiJson(`Hindi micro drama "${s.title}", episode ${st.n}, cut into ${parts.length} Shorts:\n${parts.map((p, i) => `PART ${i + 1}: ${st.items.filter(x => x.at >= p.a - 0.01 && x.at < p.b - 0.1).map(x => x.say ? `${s.cast[x.who]?.name || 'सूत्रधार'}: ${x.say}` : `(${x.act})`).join(' ')}`).join('\n')}\n` +
    `For each part: "hook" = 3-6 Hindi words for the top of the screen that make one stop scrolling, true to this part; "title" = Hindi title, max 62 characters, curious and honest. Return JSON {"shorts":[{"hook":"","title":""}]}`, { temperature: 0.7, check: d => { if (!(d.shorts?.length >= parts.length)) throw new Error('too few'); return d; } }); hooks = data.shorts; }
  catch (e) { log('hooks by AI failed, plain ones used:', e.message.slice(0, 100)); }
  const out = [];
  for (const [i, p] of parts.entries()) {
    const len = p.b - p.a, d = Math.min(44, len + 0), hook = String(hooks[i]?.hook || st.e.title).replace(/[|]/g, ' '), ov = path.join(T, `sh${i}.png`);
    draw([{ png: ov, html: `<div class="p">${esc(s.title)} · एपिसोड ${st.n} · भाग ${i + 1}/${parts.length}</div><div class="h">${esc(hook)}</div><div class="f">पूरा एपिसोड YouTube पर · Beyond Words</div>` }],
      `.p{position:absolute;left:0;right:0;top:96px;text-align:center;font:40px/1 M;color:#ffd95a;-webkit-text-stroke:8px #000;paint-order:stroke fill}.h{position:absolute;left:30px;right:30px;top:146px;text-align:center;font:${[...hook].length > 24 ? 76 : 92}px/1.15 K;color:#fff;-webkit-text-stroke:14px #000;paint-order:stroke fill;white-space:nowrap}` +
      `.f{position:absolute;left:0;right:0;top:1592px;text-align:center;font:38px/1 M;color:#fff;-webkit-text-stroke:8px #000;paint-order:stroke fill}`, 1080, 1920, T);
    const cap = st.items.filter(x => x.wav && x.at >= p.a - 0.01 && x.at < p.b - 0.1).flatMap(x => pieces(x, x.at - p.a, 22).map(q => ({ ...q, who: x.who }))); cap.forEach((q, k) => { q.png = path.join(T, `sc${i}_${k}.png`); });
    draw(cap.map(q => ({ png: q.png, html: `<div class="s ${q.who === 'narrator' ? 'n' : ''}">${esc(q.text)}</div>` })), `.s{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;font:84px/1.1 M;color:#fff;-webkit-text-stroke:16px #000;paint-order:stroke fill;white-space:nowrap}.n{color:#ffd95a}`, 1080, 170, T);
    const f = `short${i}.mp4`;
    ff(['-ss', p.a.toFixed(3), '-t', d.toFixed(3), '-i', path.join(dir, 'vert_raw.mp4'), '-ss', p.a.toFixed(3), '-t', d.toFixed(3), '-i', path.join(dir, 'mix.wav'), '-i', ov, ...track(cap, d, 1080, 170, T, `cap${i}`), '-filter_complex',
      `[0:v]setpts=PTS-STARTPTS[z];[z][2:v]overlay=0:0[a];[a][3:v]overlay=0:1330:eof_action=pass,format=yuv420p,${COL}[v];[1:a]asetpts=PTS-STARTPTS,afade=t=out:st=${(d - 0.35).toFixed(2)}:d=0.35[au]`, '-map', '[v]', '-map', '[au]', '-t', d.toFixed(3), '-r', String(FPS), ...X264(20), '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', path.join(dir, f)]);
    out.push({ file: f, title: [...String(hooks[i]?.title || `${s.title} एपिसोड ${st.n}, भाग ${i + 1}`)].slice(0, 80).join(''), hook, start: p.a, dur: d, tags: '#shorts #kdrama #hindidrama #lovestory #revenge #beyondwords', part: i + 1, parts: parts.length, series: s.title, episode: st.n });
    log(`short ${i + 1}/${parts.length}: ${d.toFixed(0)} s, ${hook}`);
  }
  fs.writeFileSync(path.join(dir, 'shorts.json'), JSON.stringify(out, null, 1)); return out;
}

// ---- finished episode → Drive queue -----------------------------------------------------------------------------------------------------------
export async function queue(dir) {
  const { folder, list, uploadFile, QUEUE } = await import('../drive.js'), { currentSeries } = await import('./write.js');
  const st = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')), s = await currentSeries(), p = st.pack, next = s.plan.find(x => x.n === st.n + 1);
  const tags = [...new Set(['korean drama in hindi', 'hindi drama series', 'love story', 'revenge drama', ...(p.tags || [])])].slice(0, 15);
  const meta = { run: st.id, topic: `${s.title} ${st.n}`, title: p.title, tags, duration: st.duration, hashtags: '#kdrama #hindidrama #lovestory #revenge', category: 'drama', seriesId: s.id, episode: st.n, seriesTitle: s.title,
    description: `${p.desc}\n\nसीरीज़: ${s.title} (एपिसोड ${st.n})${next ? `\nअगला एपिसोड कल शाम 7 बजे: ${next.title}` : ''}\nकोई हिस्सा न छूटे, इसलिए चैनल को सब्सक्राइब कीजिए।\n\n#kdrama #hindidrama #lovestory #revenge #beyondwords\n\n` +
      'Disclaimer: This is an original work of fiction. Names, characters, companies and events are imaginary. Visuals and voices are AI-generated.' };
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 1));
  const qid = await folder(QUEUE), have = (await list(qid)).filter(f => f.appProperties?.run === st.id).map(f => f.name);
  // the film goes last: an episode counts as ready only when everything else is there
  const files = [['thumb.jpg', 'image/jpeg'], ['meta.json', 'application/json'], ...st.shorts.map(x => [x.file, 'video/mp4']), ['shorts.json', 'application/json'], ['final.mp4', 'video/mp4']];
  for (const [f, mime] of files) { const name = `${st.id}__${f}`; if (have.includes(name)) continue; log('to Drive:', f); await uploadFile(path.join(dir, f), name, qid, mime, { run: st.id, kind: f }); }
  log('QUEUED:', meta.title);
}
