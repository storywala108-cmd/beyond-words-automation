// Free AI (lib.js aiJson: Gemini → fallbacks) turns one narration scene into a stick-figure animation spec for anim.js.
import { aiJson } from './lib.js';
import { KINDS } from './anim.js';

const POSES = ['stand', 'sad', 'think', 'point', 'cheer', 'crossed', 'phone', 'give', 'walk'];
const ICONS = ['house', 'money', 'heart', 'phone', 'question', 'clock', 'paper', 'hospital', 'bag'];

const GUIDE = `You design ONE scene of a minimalist stick-figure explainer animation (cream paper, black line stick figures,
one red accent) that illustrates a line of Hindi narration from a family-drama story. Pick the template that shows the
MEANING best, and fill only its fields. All visible text in natural Hindi (Devanagari), very short.
Templates (kind):
- talk: two people, one speaks. fields: figures [{name, pose, red}] x2, line (what is said, ≤8 words), side ("left"|"right" = who speaks)
- think: one person thinking/feeling. fields: figures [{name, pose}], line (thought, ≤7 words), icon
- number: a key amount/count/age/years. fields: number (digits only), prefix ("₹" or ""), unit (e.g. "साल", "लाख"), label (≤5 words), dots (8-60), share (0-1 of dots that turn red)
- meter: compare 2-3 feelings/things as bars. fields: bars [{label (1 word), value 0-1, red}], pose
- crowd: one person alone/different among others. fields: count 4-9, odd (index), oddPose, pose, line (≤7 words)
- phone: a call / message / chat. fields: name, pose ("phone"), messages [≤3 short lines], badge (e.g. "3" or "")
- money: money given/asked/refused between two people. fields: figures [{name, pose, red}] x2, amount (e.g. "₹30,000"), refused (bool)
- timeline: years/events in order. fields: events [{when, what (≤4 words), red}] 2-5
- crosslist: things lost/refused/broken. fields: items [{icon, label (1-2 words)}] 1-4
- house: the family home / property. fields: figures [{name, pose, red}] 0-4, line (≤7 words), crack (bool: home breaking apart)
Poses: ${POSES.join(', ')}. Icons: ${ICONS.join(', ')}. Mark the wrongdoer / key person with red:true.
Also: headline (3-6 Hindi words naming the moment) and red (ONE word of the headline to colour red).
Use the story's real names. Never violence, never sexual content. Return JSON only.`;

export async function animSpec(sceneText, context = '') {
  const { data } = await aiJson(`${GUIDE}\n\nStory so far (for names): ${String(context).slice(0, 600)}\n\nNarration line: ${sceneText}\n\n` +
    `Return JSON {"kind":"one of ${KINDS.join('|')}","headline":"...","red":"...", ...template fields}`, {
    temperature: 0.7,
    check: d => {
      if (!KINDS.includes(d.kind)) throw new Error('bad kind ' + d.kind);
      if (!d.headline) throw new Error('no headline');
      for (const f of d.figures || []) if (!POSES.includes(f.pose)) f.pose = 'stand';
      if (d.pose && !POSES.includes(d.pose)) d.pose = 'stand';
      if (d.icon && !ICONS.includes(d.icon)) d.icon = 'question';
      for (const it of d.items || []) if (!ICONS.includes(it.icon)) it.icon = 'question';
      if (d.kind === 'number' && !String(d.number || '').match(/\d/)) throw new Error('number needs digits');
      return d;
    },
  });
  return data;
}
