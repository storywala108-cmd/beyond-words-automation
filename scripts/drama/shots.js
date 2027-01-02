// Director + painter: the spoken episode becomes a list of shots (one picture each), every picture is painted with the people's portraits as
// reference and looked at by a vision model; wrong ones are painted again. (Method proven in Forgotten Gathas and the 2027-01-02 previews.)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, aiJson, fluxRaw, log } from '../lib.js';
import { look } from '../eye.js';

// "premium 3D animated film" look the owner approved 2027-01-02; never a studio's name
const MADE = 'Frame of a premium 3D animated feature film made in computer animation: every person, also in the background, is a stylized 3D animated character with a slightly large head, large glossy eyes, smooth skin and sculpted hair.';
const STYLE = 'High-end 3D animated feature film still, big expressive glossy eyes, individual faces, soft skin with subsurface scattering, finely groomed hair strands, richly detailed woven cloth, physically based materials, cinematic lighting with warm key light and cool rim light, ' +
  'shallow depth of field, global illumination, candid moment in the middle of an action. Everyone has exactly two arms. One single full-frame picture, walls and things without any writing.';
const pool = async (list, n, f) => { const q = [...list.entries()]; await Promise.all(Array.from({ length: n }, async () => { for (let x; (x = q.shift());) await f(x[1], x[0]); })); };

// items: [{id, kind: 'line'|'act', who, say, act, sec, scene}]
export async function planShots(items, s, e) {
  const cast = Object.entries(s.cast).map(([k, c]) => `${k} = ${c.name}: ${c.face}; in this episode wears ${e.wear?.[k] || c.dress}`).join('\n');
  const places = [...new Set(e.scenes.map(x => x.place))].map(p => `${p} = ${s.places[p]}`).join('\n');
  const out = [];
  const think = (q, o) => aiJson(q, { ...o, strong: true }).catch(e => { log('strong model not free:', e.message.slice(0, 100)); return aiJson(q, o); });      // a long answer needs the streaming models
  const ask = async (sub, before, extra = '') => (await think(
    `You are the director of photography of a 3D animated short drama in the fast style of Korean vertical dramas. PEOPLE:\n${cast}\nPLACES:\n${places}\nTHE WHOLE EPISODE for context: ${e.scenes.map((x, i) => `${i + 1}. ${x.items.map(y => y.act || `${y.who}: ${y.say}`).join(' / ')}`).join('\n')}\n` +
    (before ? `THE SHOTS BEFORE (use the same words for the same things):\n${before}\n` : '') + `\nMake the shots for these items, in this order (id, scene, place, seconds on screen):\n${sub.map(x => `${x.id} | scene ${x.scene + 1} | ${x.place}${Object.keys(e.scenes[x.scene]?.wear || {}).length ? ` (clothes here: ${JSON.stringify(e.scenes[x.scene].wear)})` : ''} | ${x.sec.toFixed(1)} s | ${x.kind === 'line' ? `${x.who} says (${x.tone}): ${x.say}` : `SEEN: ${x.act}`}`).join('\n')}\n\n` +
    `RULES\n- An item up to 4.5 s gets 1 shot, a longer one 2 shots (3 above 9 s). A line normally shows the SPEAKER's face while speaking; the second shot of a long line may show the listener's reaction or the thing that is talked about. Lines of the narrator show what he talks about.\n` +
    `- Change size and angle from shot to shot: extreme close-up, close, medium, over the shoulder, low angle, wide. Start every new place with a wider shot.\n- At most 2 cast people in one picture ("who", the most important first); other people only as blurred background. With 2 people say who is LEFT and who is RIGHT and name the clothes of each in capitals.\n` +
    `- "pic": English, 45-80 words, the exact frozen moment in which the action has just begun: who, where in the frame, body, hands, eyes, face, what is held, light, place. In the text call cast people by "the man/woman of image 1" and "of image 2" (order of "who"). Describe only what IS there, never what is absent. Every detail must be possible and agree with the shots before (wet hair stays wet, a removed helmet stays off, a ring that was given away is on the other hand). Background guests are elegant Korean people in dark suits and evening dresses.\n` +
    `- Clothes follow the story: a jacket that was given away or taken off is missing in ALL later shots until it is put on again (fill "wear" in each of them).\n- A thing that is seen in several shots (helmet, car, ring, bag, photo) gets ONE fixed description with colour, material and shape, and exactly these words every time. Weather stays outside: indoors a wet person has damp hair and dark wet shoulders. Faces stay beautiful and believable, never a grimace or a wink.\n- With 2 people the hair of each is named too (long wavy, short bob …).\n- A phone, letter or document is seen from behind or blurred, no readable writing. A photograph in a hand shows small faces.\n- "move" (owner: "आँख, होंठ, हाथ हिले, बोलता चलता लगे"): English, 25-45 words. Nobody is ever a statue. Say what the EYES do (look, blink, widen, fill), what the HANDS or arms do (gesture, grip, reach, drop), what the body does (steps forward, turns, leans, walks past), and hair, cloth, rain or light that moves with it. ` +
    `The speaker "speaks expressively, lips moving, natural blinking, gesturing with ...". In every scene somebody walks, turns or hands something over at least once; a walking person is painted in mid-step with room in front. Only movements that are physically easy in 3 seconds. Then the camera: slow push in, slow pull back, follows the walking person, or still.\n` +
    `- "face": cast key whose face the viewer must look at.\n${extra}Return JSON {"shots":[{"item":"id","who":["key"],"size":"close|medium|wide|extreme close","pic":"...","move":"...","face":"key or empty","wear":{"key":"only if the clothes differ from the list above since an earlier moment (jacket given away, coat put on): the complete clothes now"}}]}`,
    { temperature: 0.7, check: d => { if (!Array.isArray(d.shots)) throw new Error('no shots'); for (const x of sub) if (!d.shots.some(h => h.item === x.id)) throw new Error(`no shot for ${x.id}`); return d; } })).data.shots;
  // two scenes per question: small answers are careful answers
  const S = [...new Set(items.map(x => x.scene))];
  for (let i = 0; i < S.length; i += 2) {
    const sub = items.filter(x => S.slice(i, i + 2).includes(x.scene)), sh = await ask(sub, out.slice(-10).map(h => h.pic).join('\n'));
    for (const x of sub) { const most = x.sec > 9 ? 3 : x.sec > 4.5 ? 2 : 1;
      sh.filter(h => h.item === x.id).slice(0, most).forEach((h, k) => out.push({ ...h, id: `${x.id}_${k}`, who: (h.who || []).filter(w => s.cast[w]).slice(0, 2), scene: x.scene, place: x.place, mood: x.mood, speaks: x.kind === 'line' && x.who !== 'narrator' && (h.who || [])[0] === x.who, ...(x.kind === 'line' && x.who !== 'narrator' && (h.who || [])[0] === x.who ? { face: x.who } : {}), wear: { ...e.scenes[x.scene]?.wear, ...h.wear } })); }
  }
  log(`${out.length} shots for ${items.length} items`); return out;
}

// one portrait per person and outfit; the face always comes from the first approved portrait
export async function portrait(k, s, dress, dir) {
  const base = path.join(ROOT, 'assets', 'cast', `c_${k}.jpg`), seriesBase = path.join(ROOT, 'state', 'drama', 'cast', `${s.id}_${k}.jpg`), c = s.cast[k];
  const first = s.id === 'sau-din-ka-pati' && fs.existsSync(base) ? base : seriesBase;
  const ask = (d, more = '') => `3D animated feature film. Costume portrait of one person: ${c.face}, wearing ${d}. Looking just past the camera, calm, close portrait of only the head, neck, shoulders and upper chest, no hands visible, exactly one person, plain dark warm wall behind. ${more}${MADE} ${STYLE}`;
  const good = async f => { const r = await look(`Portrait for a 3D animated film (stylised face is right). It must show exactly one person: ${c.sex}, about ${c.age} years old, Korean: ${c.face}. Return JSON {"ok":bool (sex, rough age, hair and look fit, one person, no deformity, 3D animated look),"why":"short"}`, [f], d => { if (typeof d.ok !== 'boolean') throw new Error('bad reply'); return d; }); return !r || r.data.ok; };
  if (!fs.existsSync(first)) { fs.mkdirSync(path.dirname(first), { recursive: true });
    for (let t = 0; t < 4; t++) { await fluxRaw(ask(c.dress), first, { width: 512, height: 512 }); if (await good(first)) break; } log('portrait', k); }
  if (!dress || dress === c.dress) return first;
  const f = path.join(dir, `c_${k}_${crypto.createHash('md5').update(dress).digest('hex').slice(0, 6)}.jpg`);
  if (!fs.existsSync(f)) await fluxRaw(ask(dress, `Image 1 only shows WHO this person is: keep exactly this face, age and hair; the clothes are new: ${dress}. `), f, { width: 512, height: 512, refs: [first] });
  return f;
}

const wears = (h, s, e, k) => h.wear?.[k] || e.wear?.[k] || s.cast[k].dress;
const promptOf = (h, s, e, fix) => `${MADE} Caught in the middle of the action. ${h.size ? h.size[0].toUpperCase() + h.size.slice(1) + ' shot. ' : ''}${h.pic} Place: ${s.places[h.place]}. ${fix ? fix + ' ' : ''}` +
  h.who.map((k, n) => `Image ${n + 1} only shows WHO this person is: ${s.cast[k].face}, wearing ${wears(h, s, e, k)}; keep exactly this face, age, hair and clothes, but not the pose and not the look into the camera.`).join(' ') + ' ' + STYLE;

const WEIGHT = { look_ok: 4, people_ok: 5, clothes_ok: 3, face_ok: 3, body_ok: 4, no_writing: 2, action_ok: 2, natural_ok: 2 };
async function inspect(f, h, s, e, refs) {
  const r = await look(`You are the strict supervisor of a 3D animated Korean drama film. Picture 1 is a frame made for this shot: "${h.pic}" Place: ${s.places[h.place]}.\n` +
    (h.who.length ? h.who.map((k, n) => `Picture ${n + 2} is the approved portrait of ${s.cast[k].name} (${s.cast[k].sex}, ${s.cast[k].age}), who wears ${wears(h, s, e, k)} and is called "of image ${n + 1}" in the text.`).join(' ') + '\n' : '') +
    `Judge only what you clearly see, ignore taste. Return JSON {"look_ok":bool (true for a stylised 3D animated film picture; false when it looks like a photo or live-action footage of real actors, or a flat drawing),"people_ok":bool (the named people are there, each once, right sex and age; nobody doubled),` +
    `"clothes_ok":bool (each wears the own clothes, not swapped),"face_ok":bool (faces and hair fit the portraits; true if none),"body_ok":bool (hands, fingers, arms, things held are normal; nothing melts together),"no_writing":bool (no big letters or signs),"action_ok":bool (shows the moment of the text),` +
    `"natural_ok":bool (false when people pose in a row staring at the camera),"face_x":0-100 (horizontal middle of the face of ${h.face && s.cast[h.face] ? s.cast[h.face].name : 'the main subject'}, 0 = left edge),"face_y":0-100,"problems":["short"],"fix":"one short positive sentence for the painter: what must be seen instead"}`,
  [f, ...refs], d => { if (typeof d.people_ok !== 'boolean') throw new Error('bad reply'); return d; });
  if (!r) return { score: 1, problems: ['not checked'], x: 50, fix: '' };
  const d = r.data, bad = Object.keys(WEIGHT).filter(k => d[k] === false);
  return { score: bad.reduce((n, k) => n + WEIGHT[k], 0), bad, problems: (d.problems || []).slice(0, 3), fix: String(d.fix || '').slice(0, 220), x: Number(d.face_x) >= 0 ? Number(d.face_x) : 50 };
}

export async function paintAll(shots, s, e, dir, { tries = 3, only } = {}) {
  const P = path.join(dir, 'pic'); fs.mkdirSync(P, { recursive: true }); const refs = {};
  await pool([...new Map(shots.flatMap(h => h.who.map(k => [k + '|' + wears(h, s, e, k), [k, wears(h, s, e, k)]]))).entries()], 3, async ([id, [k, dress]]) => { refs[id] = await portrait(k, s, dress, dir); });
  const refOf = (h, k) => refs[k + '|' + wears(h, s, e, k)], BUDGET = Number(process.env.PICTURES || 86);      // free pictures a day: about 93
  let n = 0, again = 0;
  await pool(shots.filter(h => !only || only.includes(h.id)), 4, async h => {
    const f = path.join(P, `${h.id}.jpg`); h.img = f; if (fs.existsSync(f) && h.score !== undefined) return;
    let best = null, fix = h.fix || '';
    for (let t = 0; t < tries; t++) {
      const g = path.join(P, `${h.id}_t${t}.jpg`);
      await fluxRaw(promptOf(h, s, e, fix), g, { refs: h.who.map(k => refOf(h, k)) }); n++;
      const v = await inspect(g, h, s, e, h.who.map(k => refOf(h, k)));
      if (!best || v.score < best.v.score) best = { g, v };
      if (v.score <= 1 || (v.score <= 2 && t) || n > BUDGET - 8) break; fix = v.fix; if (t + 1 < tries) { again++; log(`picture ${h.id} again:`, (v.bad || []).join(','), '|', v.problems.join('; ').slice(0, 110)); }
    }
    fs.copyFileSync(best.g, f); h.score = best.v.score; h.focus = best.v.x; for (let t = 0; t < tries; t++) fs.rmSync(path.join(P, `${h.id}_t${t}.jpg`), { force: true });
  });
  log(`${n} pictures painted, ${again} repainted, still doubtful: ${shots.filter(h => h.score > 1).map(h => `${h.id}(${h.score})`).join(' ') || 'none'}`);
}
