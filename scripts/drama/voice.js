// Every character has an own voice (Gemini TTS, free: 10 calls a day per model). All lines of one person are spoken in ONE call, each with its
// direction in [brackets] (heard 2027-01-02: directions are acted, not read aloud), then cut line by line with word times.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, TTS_MODELS, tts, hissIn, log } from '../lib.js';

const ff = a => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: ['ignore', 'inherit', 'inherit'] });
export const dur = f => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
const words = s => s.split(/\s+/).filter(Boolean).length;

// lines: [{id, who, tone, say}] → every line gets l.wav and l.sec
export async function speakAll(lines, s, dir) {
  const V = path.join(dir, 'voice'); fs.mkdirSync(V, { recursive: true });
  const by = {}; for (const l of lines) (by[l.who] ||= []).push(l);
  let order = [...TTS_MODELS].reverse();                                        // 3.1 takes directions best
  for (const [who, ls] of Object.entries(by)) {
    const out = l => path.join(V, `${l.id}.wav`);
    if (ls.every(l => fs.existsSync(out(l)))) { ls.forEach(l => { l.wav = out(l); l.sec = dur(l.wav); }); continue; }
    const voice = who === 'narrator' ? 'Charon' : s.cast[who].voice; let ok = false, last;
    for (let k = 0; k < 3 && !ok; k++) {
      const raw = path.join(V, `_${who}.wav`), txt = path.join(V, `_${who}.json`);
      try {
        const said = JSON.stringify(ls.map(l => l.say)), have = k === 0 && fs.existsSync(raw) && fs.existsSync(txt) && fs.readFileSync(txt, 'utf8') === said;   // a take that is already there is used again
        const r = have ? { model: 'kept take', seconds: dur(raw) } : await tts(ls.map(l => `[${l.tone || 'natural'}] ${l.say}`).join('\n\n'), raw, { voice, models: order });
        fs.writeFileSync(txt, said);
        // (2027-01-02: word matching alone put the next line's words into a line → split.py weighs all real pauses)
        const a = JSON.parse(execFileSync('python', ['-X', 'utf8', '-I', path.join(ROOT, 'scripts', 'drama', 'split.py'), raw, txt, path.join(V, `_${who}_`)], { encoding: 'utf8', maxBuffer: 1e8 }).trim().split('\n').at(-1));
        log(`voice ${who} (${voice}, ${r.model}): ${r.seconds.toFixed(1)} s, ${ls.length} lines, fit ${a.score} (0 = perfect) [${a.each.join(' ')}]`);
        if (a.score > 1 || Math.max(...a.each) > 1.5) throw new Error('the lines were not spoken as written');
        ls.forEach((l, i) => {
          const c = path.join(V, `_${who}_${String(i).padStart(3, '0')}.wav`), q = path.join(V, `_${l.id}.wav`);
          // silence off at both ends, long thinking pauses shortened, tempo lifted when the actor drags
          ff(['-i', c, '-af', 'highpass=f=70,silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.04,areverse,silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.10,areverse,silenceremove=stop_periods=-1:stop_duration=0.65:stop_threshold=-40dB:stop_silence=0.55', q]);
          const d = dur(q); if (d < 0.25) throw new Error(`line lost: ${l.say}`);
          const tempo = Math.min(1.22, Math.max(1, d / (words(l.say) * 0.47 + 0.35)));
          ff(['-i', q, '-af', `atempo=${tempo.toFixed(3)},loudnorm=I=-18:TP=-2:LRA=7,aresample=48000,afade=t=in:d=0.01,areverse,afade=t=in:d=0.03,areverse`, '-ac', '1', out(l)]);
          const z = hissIn(out(l), { fix: true }); if (z.length) log('noise silenced in line', l.id);
          l.wav = out(l); l.sec = dur(l.wav); fs.rmSync(c); fs.rmSync(q);
        });
        ok = true;
      } catch (e) { last = e; log(`voice ${who} try ${k + 1}:`, e.message.slice(0, 160)); order = [...order.slice(1), order[0]]; }
    }
    if (!ok) throw last;
  }
}
