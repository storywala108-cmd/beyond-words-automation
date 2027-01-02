// Thumbnail of the micro drama, 1280x720 (owner 2027-01-02: the words must hit harder, a new style of letters, a new colour behind the words; the picture stays as it was).
// Words: no "क्या / क्यों" question any more, but  clock = a number that presses | talk = a sharp line someone really says | twist = two facts that clash.
// Style follows the words: clock → giant number in a block, talk → speech bubble, twist → two slanting bars. Never brush strokes, never over a face.
// node scripts/drama/thumb.js back.jpg hero.png out.jpg '{"kind":"clock","num":"11","unit":"मिनट में","text":"पति चाहिए!"}' [palette] [options json]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../lib.js';
const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium-browser'].find(p => p && fs.existsSync(p));
// [main block, letters on it, second block, letters on it]: changes with every episode
export const PALETTES = [['#ff1464', '#ffffff', '#ffffff', '#14062e'], ['#5a14ff', '#ffffff', '#c8ff1e', '#14062e'], ['#00c2b8', '#04122b', '#ffffff', '#04122b'], ['#ff5a00', '#ffffff', '#14062e', '#ffffff']];

export function dramaThumb(back, hero, out, words, n = 0, { sx = 0.7, heroX = -110, heroH = 740, heroY = -4, L = 500, R = 1256, B = 700, cx = 960, width = 1280, lift = 0 } = {}) {
  const u = f => pathToFileURL(path.resolve(f)).href, C = PALETTES[n % PALETTES.length]; out = path.resolve(out);
  const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:P;src:url(${u(path.join(ROOT, 'fonts', 'Poppins-Black.ttf'))})}@font-face{font-family:M;src:url(${u(path.join(ROOT, 'fonts', 'Mukta-ExtraBold.ttf'))})}
*{margin:0}html,body{width:1280px;height:720px;overflow:hidden;background:#111}
.sub{position:absolute;left:${cx - width * sx}px;top:0;width:${width}px;filter:saturate(1.25) contrast(1.05) brightness(1.18)}.mir{left:${cx - width * sx - width + 1}px;transform:scaleX(-1)}
.hero{position:absolute;left:${heroX}px;top:${heroY}px;height:${heroH}px;filter:saturate(1.15) contrast(1.05) brightness(1.1) drop-shadow(3px 0 0 #fff) drop-shadow(-3px 0 0 #fff) drop-shadow(0 -3px 0 #fff) drop-shadow(0 0 24px rgba(0,0,0,.55))}
svg{position:absolute;left:0;top:0}</style><img class="sub mir" src="${u(back)}"><img class="sub" src="${u(back)}"><img class="hero" src="${u(hero)}">
<svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg"><defs><filter id="sh" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="9" stdDeviation="9" flood-color="#000" flood-opacity=".6"/></filter></defs><g id="g"${lift ? ` transform="translate(${R * (1 - lift)} ${B * (1 - lift)}) scale(${lift})"` : ''}></g></svg><script>
const W=${JSON.stringify(words)},C=${JSON.stringify(C)},L=${L},R=${R},B=${B},G=document.getElementById('g'),ctx=document.createElement('canvas').getContext('2d'),F='P,M';
const el=(n,a,t,p=G)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',n);for(const k in a)e.setAttribute(k,a[k]);if(t!==undefined)e.textContent=t;p.append(e);return e};
const ink=t=>{ctx.font='200px '+F;const q=ctx.measureText(t);return{l:q.actualBoundingBoxLeft/200,w:(q.actualBoundingBoxLeft+q.actualBoundingBoxRight)/200,a:q.actualBoundingBoxAscent/200,d:q.actualBoundingBoxDescent/200}};
const size=(t,w,h)=>{const q=ink(t);return Math.min(w/q.w,h/(q.a+q.d))};
// the ink of the text starts exactly at x / y
const put=(t,x,y,fs,fill,p)=>{const q=ink(t);el('text',{x:x+q.l*fs,y:y+q.a*fs,'font-size':fs,'font-family':F,fill},t,p);return{w:q.w*fs,h:(q.a+q.d)*fs}};
const box=(t,fs)=>{const q=ink(t);return{w:q.w*fs,h:(q.a+q.d)*fs}};
const slant=(x,y,w,h,s,fill,p)=>el('path',{d:'M'+(x+s)+' '+y+'L'+(x+w+s)+' '+y+'L'+(x+w-s)+' '+(y+h)+'L'+(x-s)+' '+(y+h)+'Z',fill},undefined,p);
const draw={
 twist(){const px=30,py=20,w=R-L-70,T=W.text.split('|'),f2=size(T[1],w-2*px,122),b2=box(T[1],f2),f1=size(T[0],w*.84-2*px,92),b1=box(T[0],f1),h2=b2.h+2*py,h1=b1.h+2*py-4,y2=B-h2,y1=y2-h1+12,g=el('g',{filter:'url(#sh)',transform:'rotate(-3 '+(L+R)/2+' '+B+')'});
  const x2=R-26-b2.w-2*px,x1=Math.max(L+10,x2-16);slant(x2,y2,b2.w+2*px,h2,13,C[0],g);put(T[1],x2+px,y2+py,f2,C[1],g);slant(x1,y1,b1.w+2*px,h1,11,C[2],g);put(T[0],x1+px,y1+py-2,f1,C[3],g)},
 clock(){const g=el('g',{filter:'url(#sh)',transform:'rotate(-3 '+(L+R)/2+' '+B+')'}),H=272,f0=size(W.num,300,H-56),b0=box(W.num,f0),w0=b0.w+60,x0=L+10,y0=B-H,x1=x0+w0+8,w1=R-16-x1;
  const fu=size(W.unit,w1-56,76),bu=box(W.unit,fu),ft=size(W.text,w1-56,122),bt=box(W.text,ft),hu=bu.h+34,ht=H-hu-8;
  slant(x0,y0,w0,H,12,C[0],g);put(W.num,x0+30,y0+(H-b0.h)/2,f0,C[1],g);slant(x1+12,y0,bu.w+52,hu,6,C[2],g);put(W.unit,x1+38,y0+17,fu,C[3],g);
  slant(x1,y0+hu+8,w1,ht,8,C[0],g);put(W.text,x1+(w1-bt.w)/2,y0+hu+8+(ht-bt.h)/2,ft,C[1],g)},
 talk(){const T=W.text.split('|'),g=el('g',{filter:'url(#sh)',transform:'rotate(-2 '+(L+R)/2+' '+B+')'}),w=R-L-40,px=44,f1=size(T[0],w*.8,62),b1=box(T[0],f1),f2=size(T[1],w-2*px,112),b2=box(T[1],f2),H=b1.h+b2.h+70,bw=Math.max(b1.w,b2.w)+2*px,x=R-16-bw,y=B-10-H,t=Math.min(x+bw-90,Math.max(x+70,W.tailX||960));
  const d=(k)=>'M'+(x+36+k)+' '+(y+k)+'H'+(t-34+k)+'L'+(t+10+k)+' '+(y-34+k)+'L'+(t+26+k)+' '+(y+k)+'H'+(x+bw-36+k)+'Q'+(x+bw+k)+' '+(y+k)+' '+(x+bw+k)+' '+(y+36+k)+'V'+(y+H-36+k)+'Q'+(x+bw+k)+' '+(y+H+k)+' '+(x+bw-36+k)+' '+(y+H+k)+'H'+(x+36+k)+'Q'+(x+k)+' '+(y+H+k)+' '+(x+k)+' '+(y+H-36+k)+'V'+(y+36+k)+'Q'+(x+k)+' '+(y+k)+' '+(x+36+k)+' '+(y+k)+'Z';
  el('path',{d:d(12),fill:C[0]},undefined,g);el('path',{d:d(0),fill:'#fff',stroke:'#14062e','stroke-width':7,'stroke-linejoin':'round'},undefined,g);
  put(T[0],x+(bw-b1.w)/2,y+26,f1,'#14062e',g);put(T[1],x+(bw-b2.w)/2,y+H-24-b2.h,f2,C[0],g)}};
(async()=>{await document.fonts.load('200px P','सक1');await document.fonts.load('200px M','स');draw[W.kind]();document.title='ok'})();
</script>`;
  const f = out + '.html', png = out + '.png'; fs.writeFileSync(f, html);
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--no-sandbox', '--window-size=1280,720', `--screenshot=${png}`, '--virtual-time-budget=4000', pathToFileURL(f).href], { stdio: 'ignore' });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-q:v', '2', out]); fs.unlinkSync(f); fs.unlinkSync(png); return out;
}
if (process.argv[1]?.replace(/\\/g, '/').endsWith('drama/thumb.js')) { const [b, h, o, w, n, opt] = process.argv.slice(2); dramaThumb(b, h, o, JSON.parse(w), Number(n || 0), opt ? JSON.parse(opt) : {}); console.log('thumb', o); }
