// The writers' room of the micro-drama series (owner 2027-01-02: Korean/Chinese characters, love + revenge, hidden identity, Hindi speech,
// episode by episode, every episode stops at a cliffhanger and calls for the next one, Subscribe and Follow).
// One series file = its memory: cast, places, plan, secret, recaps. When a series is over, a new one is invented from what people watch now.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, aiJson, log } from '../lib.js';
import { rulesFor } from '../rules.js';

const DATA = path.join(ROOT, 'data', 'drama'), STATE = path.join(ROOT, 'state', 'drama');
export const rj = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
export const wj = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(o, null, 1)); fs.renameSync(f + '.tmp', f); };
const sfile = id => path.join(STATE, `${id}.json`), efile = (id, n) => `${id}_E${String(n).padStart(2, '0')}.json`;
export const SFX = ['impact', 'heart', 'whoosh', 'glass', 'door', 'phone', 'tick'], MOODS = ['tense', 'sad', 'love', 'reveal'];
const VOICES = { man: ['Orus', 'Fenrir', 'Algieba', 'Sadaltager', 'Puck', 'Iapetus', 'Enceladus', 'Alnilam'], woman: ['Leda', 'Kore', 'Aoede', 'Gacrux', 'Sulafat', 'Despina', 'Vindemiatrix'] };
const words = s => String(s).split(/\s+/).filter(w => /[ऀ-ॿ]/.test(w)).length;
const NUM = ['', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ', 'दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस', 'बीस', 'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस', 'तीस', 'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस', 'चालीस'];

// ---- the running series -------------------------------------------------------------------------------------------------------
export async function currentSeries() {
  const idx = path.join(STATE, 'index.json'), all = rj(idx, ['sau-din-ka-pati']);
  let s = rj(sfile(all.at(-1)), null) || rj(path.join(DATA, `${all.at(-1)}.json`), null);
  if (!s || s.done.length >= s.total) { s = await newSeries(all); all.push(s.id); }
  wj(idx, all); wj(sfile(s.id), s); return s;
}
export const saveSeries = s => wj(sfile(s.id), s);

const RULES = `THE SHOW: a Korean-style micro drama told in natural spoken Hindi (Devanagari). People, names, clothes and places are Korean (or Chinese), only the speech is Hindi.
Love story + revenge + hidden identity. Simple words a viewer in a small Indian town speaks every day; short, sharp, quotable lines; no bookish Hindi, no English words except everyday ones written in Devanagari (कंपनी, डिलीवरी, होटल).
RULES
1. ORIGINAL story and lines. Never copy an existing drama, film or book.
2. The first 3 seconds are already inside a shock, an insult or a danger. No greeting, no slow start, no explaining narrator.
3. Every scene turns something around: somebody wins, loses, learns or hides something. Humiliation is always answered later with quiet strength.
4. Show feelings in actions and looks, not in explanations. At least one warm or romantic moment and at least one moment in which the proud ones are put to shame.
5. The episode answers the question of the last one early, then opens a bigger one. It ends at the very moment of the biggest shock (never solved).
6. Everybody acts for a reason and knows only what he or she can know. Nothing contradicts earlier episodes.
7. Clean family content: adults only, no vulgar scene, no bedroom scene, nothing worse than a kiss on the forehead, no blood, no cruelty shown, no real people, companies or brands.
8. The narrator speaks at most once in an episode (one sentence that raises the danger), never to tell what is seen.`;

const SHAPE = `JSON {"title":"max 5 words, Devanagari","scenes":[{"place":"place key","mood":"tense|sad|love|reveal","wear":{"cast key":"only when the clothes of this scene differ from \"wear\" below: English, complete clothes"},"items":[
 {"act":"what is SEEN without words, one sentence in Hindi","sfx":"optional: ${SFX.join('|')}"} or {"who":"cast key or narrator","tone":"2-5 English words for the voice actor","say":"the line"}]}],
 "wear":{"cast key":"English: complete clothes in this episode, modest, with colours"},
 "new_cast":{"key":{"name":"Devanagari","role":"Hindi, max 4 words","tag":"Hindi, max 4 words for the screen, never gives a secret away","sex":"man|woman","age":number,"face":"English: a NN-year-old Korean man/woman, face shape, eyes, hair","dress":"English"}},
 "new_places":{"key":"English, one sentence: the place, its light, materials, details; no writing"},
 "question":"one short Hindi question that burns after the last picture (max 12 words)",
 "recap":"3-4 Hindi sentences: what happened, who now knows what"}`;

function checkEpisode(e, s, { min = 190, max = 340 } = {}) {
  const P = []; e.new_cast ||= {}; e.new_places ||= {}; e.wear ||= {};
  const cast = { ...s.cast, ...e.new_cast }, places = { ...s.places, ...e.new_places };
  if (!Array.isArray(e.scenes) || e.scenes.length < 4 || e.scenes.length > 8) throw new Error('too few or too many scenes');
  let n = 0, narr = 0; const seen = new Set();
  for (const [i, sc] of e.scenes.entries()) {
    if (!places[sc.place]) P.push(`scene ${i + 1}: unknown place "${sc.place}"`);
    if (!MOODS.includes(sc.mood)) sc.mood = 'tense';
    sc.items = (sc.items || []).filter(x => x.act || x.say);
    for (const x of sc.items) {
      if (x.sfx && !SFX.includes(x.sfx)) delete x.sfx;
      if (!x.say) continue;
      if (x.who === 'narrator') narr++; else if (!cast[x.who]) P.push(`unknown speaker "${x.who}"`);
      if (/[A-Za-z]/.test(x.say)) P.push(`Latin letters in "${x.say}"`);
      if (words(x.say) > 30) P.push(`too long to say: "${x.say.slice(0, 60)}"`);
      if (seen.has(x.say)) P.push(`said twice: "${x.say}"`); seen.add(x.say); n += words(x.say);
    }
  }
  if (n < min) P.push(`only ${n} spoken words, at least ${min} needed`);
  if (n > max) P.push(`${n} spoken words, at most ${max} allowed`);
  if (narr > 1) P.push('the narrator speaks more than once');
  if (!e.scenes.at(-1).items.at(-1)?.act) P.push('the last item must be the shocking picture (act), not a line');
  if (Object.keys(e.new_cast).length > 2) P.push('more than 2 new people');
  if (!e.question || !e.recap) P.push('question or recap missing');
  return { problems: P, words: n };
}

export async function writeEpisode(s, n) {
  const ready = rj(path.join(DATA, efile(s.id, n)), null) || rj(path.join(STATE, efile(s.id, n)), null);
  if (ready) return finish(s, n, ready);
  await extendPlan(s, n);
  const plan = s.plan.find(p => p.n === n), prev = rj(path.join(STATE, efile(s.id, n - 1)), null) || rj(path.join(DATA, efile(s.id, n - 1)), null);
  const sample = rj(path.join(DATA, 'sau-din-ka-pati_E01.json'), null);
  const brief = `SERIES "${s.title}" (${s.total} episodes), ${s.world}. ${s.logline}\nTHE TRUTH only we know (reveal it step by step, only when the plan says so): ${s.secret}\n` +
    `CAST: ${Object.entries(s.cast).map(([k, c]) => `${k} = ${c.name}, ${c.age}, ${c.role}`).join('; ')}\nPLACES: ${Object.entries(s.places).map(([k, p]) => `${k} = ${p}`).join(' | ')}\n` +
    `STORY SO FAR:\n${s.done.map(d => `${d.n}. ${d.recap}`).join('\n')}\n` + (prev ? `LAST SCENE OF THE PREVIOUS EPISODE:\n${JSON.stringify(prev.scenes.at(-1))}\nThey wore: ${JSON.stringify({ ...prev.wear, ...prev.scenes.at(-1).wear })}. A scene that goes straight on from there keeps exactly these clothes (scene "wear"); a new day means fresh, different everyday clothes.\n` : '') +
    `NOW WRITE EPISODE ${n}: "${plan.title}". It must end exactly here: ${plan.cliff}\nAFTER IT COMES: ${s.plan.filter(p => p.n > n).slice(0, 2).map(p => `${p.n}: ${p.cliff}`).join(' | ') || 'the end of the series'}\n` + (n === s.total ? 'This is the LAST episode: everything is solved, the guilty are punished, love wins; end on a happy picture with a last small surprise.\n' : '');
  const sys = `You are the head writer of the most watched short drama app. ${RULES}`;
  let best = null;
  for (let k = 0, fix = ''; k < 3; k++) {
    const { data, model } = await aiJson(`${brief}\nThis is an episode the owner loves; match its rhythm, line length and density, not its content:\n${JSON.stringify({ title: sample.title, scenes: sample.scenes })}\n\n` +
      `5-7 scenes, 230-300 spoken words, 22-30 spoken lines, 8-12 acts. ${fix}\nReturn ${SHAPE}`, { system: sys, strong: k < 2, temperature: 0.95, check: d => { checkEpisode(d, s); return d; } });
    const c = checkEpisode(data, s); log(`episode ${n} written by ${model}: ${c.words} words, ${c.problems.length} faults`);
    if (!best || c.problems.length < best.p) best = { e: data, p: c.problems.length, problems: c.problems };
    if (!c.problems.length) break; fix = `Your last version had these faults, avoid them: ${c.problems.join('; ')}.`;
  }
  // script doctor: a test viewer with the thumb over the screen
  try {
    const { data, model } = await aiJson(`${brief}\nDRAFT:\n${JSON.stringify(best.e)}\n\nRead it like a viewer with the thumb over the screen. Where would you swipe away? Which line sounds translated, bookish or explains too much? Which turn is illogical, ` +
      `who knows something he cannot know, which action is impossible to film? ${best.problems.length ? 'Also repair: ' + best.problems.join('; ') + '. ' : ''}Repair all of that, keep what is strong, keep the ending. Return the complete improved episode in the same form: ${SHAPE}`,
    { system: sys, strong: true, temperature: 0.5, check: d => { checkEpisode(d, s); return d; } });
    const c = checkEpisode(data, s); log(`script doctor (${model}): ${c.words} words, ${c.problems.length} faults`);
    if (c.problems.length <= best.p) best = { e: data, p: c.problems.length, problems: c.problems };
  } catch (e) { log('script doctor skipped:', e.message.slice(0, 120)); }
  if (best.p > 2) throw new Error('episode not good enough: ' + best.problems.join('; '));
  return finish(s, n, { n, ...best.e, title: best.e.title || plan.title });
}

function finish(s, n, e) {
  for (const [k, c] of Object.entries(e.new_cast || {})) if (!s.cast[k]) {
    const sex = c.sex === 'woman' ? 'woman' : 'man', used = Object.values(s.cast).map(x => x.voice);
    s.cast[k] = { ...c, sex, voice: VOICES[sex].find(v => !used.includes(v)) || VOICES[sex][Object.keys(s.cast).length % VOICES[sex].length] };
  }
  Object.assign(s.places, e.new_places || {});
  const last = n === s.total, num = NUM[n + 1] || String(n + 1);
  e.n = n;
  e.next ||= { tone: 'deep, suspenseful, inviting', say: last ? `${e.question || ''} नई कहानी कल से। चैनल को सब्सक्राइब और फ़ॉलो कर लीजिए।`.trim()
    : `${e.question} एपिसोड ${num} में देखिए। अगला हिस्सा छूटे नहीं, इसलिए सब्सक्राइब और फ़ॉलो कर लीजिए।` };
  wj(path.join(STATE, efile(s.id, n)), e); saveSeries(s); return e;
}
export function episodeDone(s, n, run) {
  const e = rj(path.join(STATE, efile(s.id, n)), {}); if (!s.done.some(d => d.n === n)) s.done.push({ n, run, title: e.title, recap: e.recap || '' });
  s.done.sort((a, b) => a.n - b.n); saveSeries(s);
}

// the plan always reaches at least 5 episodes ahead
async function extendPlan(s, n) {
  const have = Math.max(...s.plan.map(p => p.n)); if (have >= Math.min(s.total, n + 5)) return;
  const to = Math.min(s.total, have + 10);
  const { data, model } = await aiJson(`SERIES "${s.title}", ${s.total} episodes, ${s.world}. ${s.logline}\nTRUTH: ${s.secret}\nCAST: ${Object.entries(s.cast).map(([k, c]) => `${k} = ${c.name}, ${c.role}`).join('; ')}\n` +
    `STORY SO FAR:\n${s.done.map(d => `${d.n}. ${d.recap}`).join('\n')}\nPLAN SO FAR:\n${s.plan.map(p => `${p.n}. ${p.title}: ${p.cliff}`).join('\n')}\n\nPlan episodes ${have + 1} to ${to}. Every episode has its own shock at the end, each of a different kind ` +
    `(a secret heard, a face recognised, a betrayal, a rescue, a choice, a return, a proof, a lie that works). Love grows in small steps and is put to the test. ${to === s.total ? `Episode ${s.total} ends the story: the truth, justice, love.` : 'The big truth is not told completely yet.'} ` +
    `Hindi in Devanagari. Return JSON {"plan":[{"n":${have + 1},"title":"max 6 words, makes curious","cliff":"1-2 sentences: what happens and the exact last picture"}]}`,
  { system: RULES, strong: true, check: d => { if (!(d.plan?.length >= to - have)) throw new Error('too few'); return d; } });
  data.plan.slice(0, to - have).forEach((p, i) => s.plan.push({ n: have + 1 + i, title: p.title, cliff: p.cliff })); saveSeries(s); log(`plan up to episode ${to} (${model})`);
}

// a new series when the old one is over: what Hindi viewers of Korean/Chinese dramas watch most right now gives the KIND of story, never the story
async function newSeries(old) {
  let hits = [];
  try { const { topRecent } = await import('../yt.js');
    for (const q of ['hindi dubbed chinese drama hidden billionaire', 'korean drama hindi dubbed love revenge', 'hindi dubbed contract marriage CEO drama', 'kdrama explained in hindi'])
      hits.push(...(await topRecent(q, 45, 15)).map(v => v.title || v.snippet?.title)); } catch (e) { log('trend look skipped:', e.message.slice(0, 120)); }
  const before = old.map(id => rj(sfile(id), null)).filter(Boolean).map(s => `${s.title}: ${s.logline}`);
  const sample = rj(path.join(DATA, 'sau-din-ka-pati.json'), {});
  const { data, model } = await aiJson(`Invent our next series, 30 episodes of 3 minutes.\nTITLES WATCHED MOST BY HINDI VIEWERS IN THE LAST 45 DAYS (only to feel which KIND of conflict works now):\n${hits.filter(Boolean).slice(0, 50).join('\n')}\n\n` +
    `OUR SERIES SO FAR (the new one must be clearly different in situation, professions, secret and names):\n${before.join('\n')}\n\nReturn the same JSON form as this example, with your own content: ${JSON.stringify({ ...sample, done: [], cast: sample.cast, plan: sample.plan })}\n` +
    `"id" = short Latin slug. 5-6 people, each with an own face (hair, face shape, age clearly different) and own clothes colour. "voice" from: men ${VOICES.man.join(', ')}; women ${VOICES.woman.join(', ')}, all different. 3-4 places. Plan episodes 1-10; episode 1 = its strongest hook.`,
  { system: RULES, strong: true, check: d => { if (!d.id || !d.title || Object.keys(d.cast || {}).length < 4 || !(d.plan?.length >= 8) || !d.secret || old.includes(d.id)) throw new Error('no usable series'); return d; } });
  const s = { ...data, id: String(data.id).toLowerCase().replace(/[^a-z0-9-]+/g, '-'), total: 30, done: [], world: data.world || sample.world, era: 'the present day' };
  s.plan.forEach((p, i) => { p.n = i + 1; }); log(`NEW SERIES (${model}): ${s.title}`); return s;
}

// ---- title, description, tags, thumbnail words ----------------------------------------------------------------------------------
// owner 2027-01-02: thumbnail words must hit; no question any more
const THUMB_RULES = `THUMBNAIL WORDS: read in half a second on a phone, no question words (क्या, क्यों, कैसे, कौन), no "देखिए", everyday Hindi, only what really happens in this episode (its most shocking object, number or sentence is welcome, the big secret of the whole series is not). A stranger who knows nothing of the story must feel the shock at once. Choose the strongest kind:
clock = a real number from the episode that presses; num + unit + text, text max 12 characters. Example 11 / मिनट में / पति चाहिए!
talk = a sharp line the person "other" really says in this episode (may be shortened), text = "short line|hard line", each max 15 characters. Example रो मत दीदी!|दुल्हन बदल गई!
twist = two facts that clash, text = "line|line", each max 16 characters, one or two easy English words welcome. Example मंगेतर OUT|डिलीवरी बॉय IN`;
const long = t => [...new Intl.Segmenter('hi', { granularity: 'grapheme' }).segment(t || '')].length;
export function thumbFault(w, text = '') {
  if (!w || !['clock', 'talk', 'twist'].includes(w.kind) || !w.text) return 'kind or text missing';
  if (/(^|[ |])(क्या|क्यों|कैसे|कौन|देखिए)([ |?!]|$)/.test(w.text)) return 'no question words';
  if (w.kind === 'clock') return !/^[0-9]{1,3}$/.test(w.num || '') ? 'num must be 1-3 digits' : !w.unit || long(w.unit) > 9 ? 'unit too long' : w.text.includes('|') || long(w.text) > 12 ? 'text must be one line, max 12 characters' : '';
  const l = w.text.split('|').map(x => x.trim()); return l.length !== 2 || l.some(x => !x || long(x) > 16) ? 'two lines, each max 16 characters' : '';
}
export async function pack(s, e) {
  const text = e.scenes.flatMap(x => x.items).map(x => x.say ? `${s.cast[x.who]?.name || 'सूत्रधार'}: ${x.say}` : `(${x.act})`).join('\n');
  const { data } = await aiJson(`Episode ${e.n} "${e.title}" of the Hindi micro drama "${s.title}":\n${text}\n${rulesFor('title')}\n${THUMB_RULES}${s.lastThumb ? ` The last episode used kind "${s.lastThumb}": take another one.` : ''}\nReturn JSON {"hook":"Hindi title, max 55 characters, the strongest true moment as an open question or shock; no episode number, no series name, max 1 emoji at the end",` +
    `"desc":"3 short Hindi sentences that make one want to watch, without giving the end away","tags":["12 English/Hindi search words people type for such dramas"],` +
    `"thumb":{"words":{"kind":"clock | talk | twist","num":"clock only: a number from the episode, 1-3 digits","unit":"clock only: the word after the number, max 9 characters, like मिनट में / दिन का","text":"see THUMBNAIL WORDS"},"hero":"cast key of the person who suffers or hides something","feeling":"English: face and eyes of the hero at that moment","other":"cast key of the opponent or the partner","other_pic":"English: what the other person does, face clearly seen"}}`,
  { strong: true, temperature: 0.8, check: d => { if (!d.hook || !s.cast[d.thumb?.hero] || !s.cast[d.thumb?.other] || d.thumb.hero === d.thumb.other) throw new Error('no usable pack'); const bad = thumbFault(d.thumb.words, text); if (bad) throw new Error('thumbnail words: ' + bad); return d; } });
  const tail = ` | ${s.title} एपिसोड ${e.n}`; let hook = String(data.hook).trim();
  while ([...(hook + tail)].length > 100) hook = hook.split(' ').slice(0, -1).join(' ');
  // eight more ideas, then a strict judge who has not written them: one weak idea must never become the thumbnail
  try { const { data: c } = await aiJson(`Episode "${e.title}" of the Hindi micro drama "${s.title}":\n${text}\n${THUMB_RULES}\nWrite 8 very different ideas, at least 2 of every kind. Return JSON {"ideas":[{"kind":"","num":"","unit":"","text":""}]}`,
      { temperature: 1, check: d => { d.ideas = (d.ideas || []).filter(w => !thumbFault(w)); if (d.ideas.length < 3) throw new Error('too few usable ideas'); return d; } });
    const all = [data.thumb.words, ...c.ideas].filter(w => w.kind !== s.lastThumb || c.ideas.every(x => x.kind === s.lastThumb)), show = w => w.kind === 'clock' ? `${w.num} ${w.unit} ${w.text}` : w.text.replace('|', ' / ');
    const { data: j } = await aiJson(`You are a strict thumbnail editor for a Hindi drama channel. The episode:\n${text}\n\nWORDS:\n${all.map((w, i) => `${i}: (${w.kind}) ${show(w)}`).join('\n')}\n\nA stranger scrolls past on a phone and sees only the words and two faces. Which words stop the thumb? Throw out everything that is untrue for this episode, unclear without the story, flat, or not natural Hindi; "talk" must be a line really said by ${s.cast[data.thumb.other].name}. Return JSON {"best":number,"why":"short"}`,
      { strong: true, temperature: 0.2, check: d => { if (!all[d.best]) throw new Error('no choice'); return d; } });
    data.thumb.words = all[j.best]; log('thumbnail ideas:', all.map(show).join(' • '), '→', show(all[j.best])); } catch (x) { log('thumbnail ideas skipped:', x.message.slice(0, 100)); }
  return { ...data, title: hook + tail, hook };
}
