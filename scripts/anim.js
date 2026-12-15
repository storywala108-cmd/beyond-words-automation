// Stick-figure explainer animation (owner 2026-12-12): cream paper, black ink stick figures, one red accent,
// drawn-on lines, counters, meters, bubbles — in the style of a code-made SVG explainer. Our own engine, no packages:
// an HTML page draws frame t with render(t); headless Chrome is driven over the DevTools protocol (Node's own
// WebSocket) and every frame is piped to FFmpeg. Runs on the laptop and on GitHub Actions alike.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT, log } from './lib.js';

const W = 1920, H = 1080, FPS = 30;
const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium-browser']
  .find(p => p && fs.existsSync(p));
const font = f => `data:font/ttf;base64,${fs.readFileSync(path.join(ROOT, 'fonts', f)).toString('base64')}`;

export const KINDS = ['talk', 'think', 'number', 'meter', 'crowd', 'phone', 'money', 'timeline', 'crosslist', 'house'];

// ---------- the page: everything below runs inside Chrome ----------
const ENGINE = String.raw`
const W=1920,H=1080,INK='#1b1b1b',RED='#d23a2f',PAPER='#f2ede3',SOFT='#8c857a';
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const P=(t,a,b)=>cl((t-a)/(b-a));                       // progress 0..1 of t between a and b
const E=x=>1-Math.pow(1-cl(x),3);                      // ease out cubic
const EB=x=>{x=cl(x);const c=1.7;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2);} // ease out back
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// a stroke that draws itself: d = path, k = 0..1 drawn
const L=(d,k,w=7,c=INK,extra='')=>k<=0?'':'<path d="'+d+'" pathLength="1" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 1" stroke-dashoffset="'+(1-cl(k))+'" '+extra+'/>';
const T=(x,y,s,txt,size=44,c=INK,anchor='middle',weight=800)=>'<text x="'+x+'" y="'+y+'" font-family="M" font-weight="'+weight+'" font-size="'+size+'" fill="'+c+'" text-anchor="'+anchor+'" opacity="'+cl(s)+'">'+esc(txt)+'</text>';

// stick figure at (x,y) feet line, scale s, pose, drawn k, time t, accent c
function fig(x,y,s,pose,k,t,c=INK,face=''){
  const br=Math.sin(t*2.4)*3;                          // breathing
  const g=(a)=>E(P(k,a,a+0.35));
  let hx=0,hy=-178+br, tilt=0;
  if(pose==='sad'){hx=10;hy=-170+br;tilt=12}
  let o='<g transform="translate('+x+','+y+') scale('+s+')">';
  // legs
  let l1='M0,-60 L-30,0', l2='M0,-60 L30,0';
  if(pose==='walk'){const w=Math.sin(t*6)*24;l1='M0,-60 L'+(-w)+',0';l2='M0,-60 L'+w+',0'}
  o+=L(l1,g(0.45),8,c)+L(l2,g(0.5),8,c);
  // body
  o+=L('M'+(hx*0.4)+','+(hy+34)+' L0,-60',g(0.2),8,c);
  // arms
  const sh=(hy+62)*1, sx=hx*0.3;
  const wave=Math.sin(t*3)*6;
  const arms={
    stand:['M'+sx+','+sh+' L-34,'+(sh+70),'M'+sx+','+sh+' L34,'+(sh+70)],
    sad:['M'+sx+','+sh+' L-22,'+(sh+78),'M'+sx+','+sh+' L26,'+(sh+78)],
    think:['M'+sx+','+sh+' L-34,'+(sh+70),'M'+sx+','+sh+' L34,'+(sh+40)+' L12,'+(hy+30)],
    point:['M'+sx+','+sh+' L-34,'+(sh+70),'M'+sx+','+sh+' L'+(92+wave)+','+(sh-12)],
    cheer:['M'+sx+','+sh+' L-50,'+(sh-60+wave),'M'+sx+','+sh+' L50,'+(sh-60-wave)],
    crossed:['M'+sx+','+sh+' L-30,'+(sh+40)+' L24,'+(sh+30),'M'+sx+','+sh+' L30,'+(sh+40)+' L-24,'+(sh+30)],
    phone:['M'+sx+','+sh+' L-30,'+(sh+46)+' L-6,'+(sh+26),'M'+sx+','+sh+' L30,'+(sh+46)+' L6,'+(sh+26)],
    give:['M'+sx+','+sh+' L-34,'+(sh+70),'M'+sx+','+sh+' L'+(80+wave*0.5)+','+(sh+20)],
    walk:['M'+sx+','+sh+' L'+(-30-wave*2)+','+(sh+64),'M'+sx+','+sh+' L'+(30+wave*2)+','+(sh+64)],
  }[pose]||null;
  const A=arms||['M'+sx+','+sh+' L-34,'+(sh+70),'M'+sx+','+sh+' L34,'+(sh+70)];
  o+=L(A[0],g(0.3),8,c)+L(A[1],g(0.35),8,c);
  if(pose==='phone'&&k>0.6) o+='<rect x="-16" y="'+(sh+2)+'" width="32" height="52" rx="6" fill="'+INK+'" opacity="'+E(P(k,0.6,0.9))+'"/><rect x="-11" y="'+(sh+8)+'" width="22" height="34" rx="2" fill="#cfe3ff" opacity="'+E(P(k,0.7,1))+'"/>';
  // head
  o+='<g transform="rotate('+tilt+' '+hx+' '+hy+')">'+L('M'+(hx-30)+','+hy+' a30,30 0 1,0 60,0 a30,30 0 1,0 -60,0',g(0),8,c);
  if(k>0.7){const op=E(P(k,0.7,1));
    if(pose==='sad') o+='<path d="M'+(hx-10)+','+(hy+12)+' q10,-8 20,0" stroke="'+c+'" stroke-width="4" fill="none" opacity="'+op+'"/>';
    else if(pose==='cheer') o+='<path d="M'+(hx-11)+','+(hy+8)+' q11,10 22,0" stroke="'+c+'" stroke-width="4" fill="none" opacity="'+op+'"/>';
    o+='<circle cx="'+(hx-9)+'" cy="'+(hy-4)+'" r="3.4" fill="'+c+'" opacity="'+op+'"/><circle cx="'+(hx+9)+'" cy="'+(hy-4)+'" r="3.4" fill="'+c+'" opacity="'+op+'"/>';}
  o+='</g>';
  if(face) o+=T(hx,-240,E(P(k,0.8,1)),face,30,c==RED?RED:SOFT);
  return o+'</g>';
}
function bubble(x,y,w,h,txt,s,think=false,tailX=null){
  if(s<=0) return '';
  const sc=EB(s), tx=tailX??x+w*0.3;
  let o='<g transform="translate('+(x+w/2)+','+(y+h/2)+') scale('+sc+') translate('+(-x-w/2)+','+(-y-h/2)+')">';
  o+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="34" fill="#fffdf8" stroke="'+INK+'" stroke-width="5"/>';
  if(think) o+='<circle cx="'+(tx)+'" cy="'+(y+h+26)+'" r="12" fill="#fffdf8" stroke="'+INK+'" stroke-width="4"/><circle cx="'+(tx-18)+'" cy="'+(y+h+58)+'" r="7" fill="#fffdf8" stroke="'+INK+'" stroke-width="4"/>';
  else o+='<path d="M'+(tx-18)+','+(y+h-2)+' L'+(tx-30)+','+(y+h+44)+' L'+(tx+18)+','+(y+h-2)+'" fill="#fffdf8" stroke="'+INK+'" stroke-width="5" stroke-linejoin="round"/><rect x="'+(tx-22)+'" y="'+(y+h-8)+'" width="44" height="10" fill="#fffdf8"/>';
  const th=h>260?150:h-28;                              // tall bubble = text row on top (icon row below)
  o+='<foreignObject x="'+(x+24)+'" y="'+(y+14)+'" width="'+(w-48)+'" height="'+th+'"><div xmlns="http://www.w3.org/1999/xhtml" class="bt">'+esc(txt)+'</div></foreignObject>';
  return o+'</g>';
}
function icon(name,x,y,s,k){ // simple line icons
  const g=v=>L(v,k,6);
  const tr='<g transform="translate('+x+','+y+') scale('+s+')">';
  const m={
    house:g('M-60,10 L0,-45 L60,10')+g('M-45,0 L-45,60 L45,60 L45,0')+g('M-12,60 L-12,25 L12,25 L12,60'),
    money:g('M-55,-30 h110 v60 h-110 z')+g('M0,-14 a14,14 0 1,0 0.1,0'),
    heart:g('M0,40 C-70,-10 -40,-60 0,-25 C40,-60 70,-10 0,40'),
    phone:g('M-30,-55 h60 a8,8 0 0 1 8,8 v94 a8,8 0 0 1 -8,8 h-60 a8,8 0 0 1 -8,-8 v-94 a8,8 0 0 1 8,-8')+g('M-8,40 h16'),
    question:g('M-22,-30 C-22,-62 26,-62 26,-30 C26,-8 0,-6 0,16')+'<circle cx="0" cy="40" r="6" fill="'+INK+'" opacity="'+cl(k)+'"/>',
    clock:g('M0,-50 a50,50 0 1,0 0.1,0')+g('M0,0 L0,-32')+g('M0,0 L24,10'),
    paper:g('M-40,-55 h56 l24,24 v86 h-80 z')+g('M-24,-20 h48')+g('M-24,0 h48')+g('M-24,20 h30'),
    hospital:g('M-50,-50 h100 v100 h-100 z')+L('M0,-28 v56 M-28,0 h56',k,10,RED),
    bag:g('M-45,-20 h90 v70 h-90 z')+g('M-20,-20 v-18 h40 v18'),
  }[name]||'';
  return tr+m+'</g>';
}
function headline(txt,red,t){
  const words=String(txt||'').split(/\s+/).filter(Boolean);
  return '<div class="hl">'+words.map((w,i)=>{const s=E(P(t,0.1+i*0.07,0.5+i*0.07));
    const isR=red&&w.replace(/[।,!?.]/g,'').includes(String(red).replace(/[।,!?.]/g,''));
    return '<span style="opacity:'+s+';transform:translateY('+((1-s)*18)+'px);color:'+(isR?RED:INK)+'">'+esc(w)+'</span>';}).join(' ')+'</div>';
}
const ground=(k,x1=260,x2=1660,y=840)=>L('M'+x1+','+y+' L'+x2+','+y,k,4,'#b9b1a3');

// ---------- scene templates: (t, D, p) → svg ----------
const K={
talk(t,D,p){ // two people, one speaks
  const a=p.figures?.[0]||{}, b=p.figures?.[1]||{};
  let o=ground(E(P(t,0,0.8)));
  o+=fig(700,840,1.25,a.pose||'point',E(P(t,0.2,1.3)),t,a.red?RED:INK,a.name);
  o+=fig(1220,840,1.25,b.pose||'crossed',E(P(t,0.5,1.6)),t,b.red?RED:INK,b.name);
  o+=bubble(p.side==='right'?1010:430,250,520,190,p.line,P(t,1.4,1.9),false,p.side==='right'?1200:700);
  return o;},
think(t,D,p){ // one person thinking about something
  const a=p.figures?.[0]||{};
  let o=ground(E(P(t,0,0.8)),500,1420);
  o+=fig(820,840,1.35,a.pose||'think',E(P(t,0.2,1.3)),t,a.red?RED:INK,a.name);
  if(p.icon){ // text on top, icon in its own row below it (never over the words)
    o+=bubble(960,170,560,330,p.line||'',P(t,1.2,1.7),true,1000);
    if(t>1.5) o+='<g opacity="'+E(P(t,1.5,1.9))+'">'+icon(p.icon,1240,405,1.0,E(P(t,1.6,2.6)))+'</g>';
  } else o+=bubble(980,230,500,230,p.line||'',P(t,1.2,1.7),true,1010);
  return o;},
number(t,D,p){ // big counter + label + dot grid
  const n=Number(String(p.number||0).replace(/[^\d.]/g,''))||0, v=Math.round(n*E(P(t,0.4,Math.min(D-0.8,2.6))));
  const shown=(p.prefix||'')+v.toLocaleString('en-IN')+(p.unit?' '+p.unit:'');
  let o='<text x="470" y="560" font-family="P" font-weight="900" font-size="210" fill="'+(p.red?RED:INK)+'" text-anchor="middle" opacity="'+E(P(t,0.2,0.6))+'">'+esc(shown)+'</text>';
  o+=T(470,650,E(P(t,0.8,1.2)),p.label||'',46,SOFT);
  const dots=Math.min(60,Math.max(8,Math.round(p.dots||40))), lit=Math.round(dots*cl(p.share??0.25));
  for(let i=0;i<dots;i++){const cx=1000+(i%10)*62, cy=300+Math.floor(i/10)*62, s=E(P(t,0.6+i*0.02,0.9+i*0.02));
    o+='<circle cx="'+cx+'" cy="'+cy+'" r="'+(18*s)+'" fill="'+(i<lit&&t>1.8?RED:'none')+'" stroke="'+(i<lit&&t>1.8?RED:INK)+'" stroke-width="4"/>';}
  return o;},
meter(t,D,p){ // two bars: e.g. trust vs doubt
  const bars=(p.bars||[{label:'',value:0.8},{label:'',value:0.2,red:true}]).slice(0,3);
  let o=fig(520,840,1.2,p.pose||'stand',E(P(t,0.1,1.1)),t);
  bars.forEach((b,i)=>{const x=980+i*240, h=440, v=cl(b.value)*E(P(t,0.8+i*0.3,2.2+i*0.3));
    o+='<rect x="'+x+'" y="'+(840-h)+'" width="120" height="'+h+'" rx="14" fill="none" stroke="'+INK+'" stroke-width="5" opacity="'+E(P(t,0.3,0.7))+'"/>';
    o+='<rect x="'+(x+10)+'" y="'+(830-(h-20)*v)+'" width="100" height="'+((h-20)*v)+'" rx="8" fill="'+(b.red?RED:INK)+'"/>';
    o+=T(x+60,895,E(P(t,0.6,1)),b.label,38);});
  return o;},
crowd(t,D,p){ // a row of people, one stands apart / is red
  const n=Math.min(9,Math.max(4,p.count||7)), odd=Math.min(n-1,p.odd??Math.floor(n/2)); let o=ground(E(P(t,0,0.8)),180,1740);
  for(let i=0;i<n;i++){const x=300+i*(1320/(n-1)); const isO=i===odd;
    o+=fig(x,840,0.95,isO?(p.oddPose||'sad'):(p.pose||'stand'),E(P(t,0.15+i*0.08,1+i*0.08)),t,isO&&t>1.6?RED:INK);}
  if(p.line) o+=T(960,240,E(P(t,1.8,2.3)),p.line,48);
  return o;},
phone(t,D,p){ // big phone with a message + person
  let o=fig(560,840,1.3,p.pose||'phone',E(P(t,0.1,1.1)),t,p.red?RED:INK,p.name);
  const s=EB(P(t,0.5,1.1));
  o+='<g transform="translate(1180,520) scale('+s+') translate(-1180,-520)"><rect x="1000" y="190" width="360" height="660" rx="44" fill="#fffdf8" stroke="'+INK+'" stroke-width="7"/><rect x="1130" y="215" width="100" height="14" rx="7" fill="'+INK+'"/>';
  const msgs=(p.messages||[p.line||'']).slice(0,3);
  msgs.forEach((m,i)=>{const a=E(P(t,1.1+i*0.6,1.5+i*0.6)); o+='<foreignObject x="1030" y="'+(270+i*170)+'" width="300" height="150"><div xmlns="http://www.w3.org/1999/xhtml" class="msg" style="opacity:'+a+';transform:translateY('+((1-a)*20)+'px)">'+esc(m)+'</div></foreignObject>';});
  if(p.badge) o+='<circle cx="1350" cy="200" r="'+(34*EB(P(t,0.9,1.3)))+'" fill="'+RED+'"/>'+T(1350,214,E(P(t,1,1.3)),p.badge,36,'#fff');
  return o+'</g>';},
money(t,D,p){ // money goes from A to B (or is refused)
  const a=p.figures?.[0]||{}, b=p.figures?.[1]||{}; let o=ground(E(P(t,0,0.8)));
  o+=fig(560,840,1.2,a.pose||'give',E(P(t,0.1,1.1)),t,a.red?RED:INK,a.name);
  o+=fig(1360,840,1.2,b.pose||'crossed',E(P(t,0.3,1.3)),t,b.red?RED:INK,b.name);
  for(let i=0;i<4;i++){const q=P(t,1.2+i*0.25,2.4+i*0.25); if(q<=0) continue; const back=p.refused&&q>0.6;
    const qq=back?1.2-q:q, x=650+qq*600, y=560-Math.sin(qq*Math.PI)*170;
    o+='<g transform="translate('+x+','+y+') rotate('+(qq*40-20)+')" opacity="'+(q>=1&&!back?0:1)+'">'+icon('money',0,0,0.55,1)+'</g>';}
  if(p.amount) o+=T(960,300,E(P(t,0.8,1.3)),p.amount,92,RED,'middle',900);
  return o;},
timeline(t,D,p){ // events on a line
  const ev=(p.events||[]).slice(0,5), n=Math.max(2,ev.length); let o=L('M240,560 L1680,560',E(P(t,0.1,1.2)),6);
  ev.forEach((e,i)=>{const x=280+i*(1360/(n-1)), s=EB(P(t,0.6+i*0.45,1+i*0.45)); const r=e.red;
    o+='<circle cx="'+x+'" cy="560" r="'+(22*s)+'" fill="'+(r?RED:PAPER)+'" stroke="'+(r?RED:INK)+'" stroke-width="6"/>';
    o+=T(x,500,E(P(t,0.8+i*0.45,1.2+i*0.45)),e.when||'',44,r?RED:INK,'middle',900);
    o+='<foreignObject x="'+(x-150)+'" y="600" width="300" height="160"><div xmlns="http://www.w3.org/1999/xhtml" class="lab" style="opacity:'+E(P(t,1+i*0.45,1.4+i*0.45))+'">'+esc(e.what||'')+'</div></foreignObject>';});
  return o;},
crosslist(t,D,p){ // things lost / refused, crossed out one by one
  const it=(p.items||[]).slice(0,4); let o='';
  it.forEach((s,i)=>{const x=330+i*(1260/Math.max(1,it.length-1||1)), y=430; const k=E(P(t,0.3+i*0.35,0.9+i*0.35)), x0=it.length===1?960:x;
    o+='<rect x="'+(x0-110)+'" y="'+(y-110)+'" width="220" height="220" rx="18" fill="none" stroke="'+INK+'" stroke-width="6" opacity="'+k+'"/>';
    o+=icon(s.icon||'question',x0,y,0.9,k);
    const c=E(P(t,1.2+i*0.45,1.5+i*0.45)); o+=L('M'+(x0-90)+','+(y-90)+' L'+(x0+90)+','+(y+90),c,10,RED)+L('M'+(x0+90)+','+(y-90)+' L'+(x0-90)+','+(y+90),c,10,RED);
    o+=T(x0,y+175,k,s.label||'',40);});
  return o;},
house(t,D,p){ // the family home, people inside / outside
  let o=ground(E(P(t,0,0.8)),200,1720);
  o+=icon('house',960,560,3.2,E(P(t,0.2,1.6)));
  const fs=(p.figures||[]).slice(0,4);
  fs.forEach((f,i)=>{const x=[420,1500,620,1300][i]; o+=fig(x,840,1.05,f.pose||'stand',E(P(t,0.8+i*0.25,1.8+i*0.25)),t,f.red?RED:INK,f.name);});
  if(p.line) o+=T(960,250,E(P(t,1.5,2)),p.line,46);
  if(p.crack) o+=L('M960,380 L930,450 L985,500 L940,600 L990,700',E(P(t,1.8,2.6)),7,RED);
  return o;},
};
window.SPEC=null;
window.R=function(t){
  const s=window.SPEC, D=s.duration||8, f=K[s.kind]||K.think;
  const z=1+0.035*(t/D);                                 // slow push-in
  document.getElementById('cam').style.transform='scale('+z+')';
  document.getElementById('svg').innerHTML=f(t,D,s);
  document.getElementById('head').innerHTML=headline(s.headline,s.red,t);
  document.getElementById('note').style.opacity=E(P(t,0.6,1.1));
  return 1;
};`;

function pageHtml(spec) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:M;src:url(${font('Mukta-ExtraBold.ttf')})}
@font-face{font-family:P;src:url(${font('Poppins-Black.ttf')})}
*{margin:0;box-sizing:border-box}html,body{width:${W}px;height:${H}px;overflow:hidden;background:#f2ede3}
body{background:radial-gradient(ellipse at 50% 40%,#f7f3ea 0%,#efe9dd 70%,#e7e0d2 100%)}
#cam{position:absolute;inset:0;transform-origin:50% 55%}
svg{position:absolute;inset:0}
.hl{position:absolute;left:110px;top:80px;max-width:1200px;font:800 66px/1.25 M;color:#1b1b1b}
.hl span{display:inline-block;margin-right:14px}
#note{position:absolute;left:112px;top:62px;width:70px;height:6px;background:#d23a2f;border-radius:3px}
.bt{font:800 40px/1.3 M;color:#1b1b1b;display:flex;align-items:center;justify-content:center;height:100%;text-align:center}
.msg{background:#e9f7e4;border:3px solid #1b1b1b;border-radius:18px;padding:12px 16px;font:800 30px/1.3 M;color:#1b1b1b}
.lab{font:800 32px/1.25 M;color:#1b1b1b;text-align:center}
</style></head><body><div id="cam"><svg id="svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"></svg>
<div id="note"></div><div id="head"></div></div>
<script>${ENGINE}
window.SPEC=${JSON.stringify(spec)};</script></body></html>`;
}

// ---------- minimal DevTools-protocol driver ----------
async function openChrome() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-'));
  const p = spawn(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-sandbox', '--no-first-run',
    '--remote-debugging-port=0', `--user-data-dir=${dir}`, `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 150 && !fs.existsSync(portFile); i++) await new Promise(r => setTimeout(r, 100));
  const [port] = fs.readFileSync(portFile, 'utf8').split('\n');
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const ws = new WebSocket(list.find(x => x.type === 'page').webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const wait = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id; wait.set(i, d => d.error ? rej(new Error(method + ': ' + d.error.message)) : res(d.result));
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  return { send, close: () => { try { ws.close(); } catch {} p.kill(); setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }, 1500); } };
}

let shared = null;
// render one scene: spec = {kind, headline, red, ...}, seconds, out mp4 (1920x1080, 30 fps, silent)
export async function renderAnim(spec, seconds, out) {
  if (!chrome) throw new Error('Chrome not found');
  const html = out.replace(/\.mp4$/, '') + '.html';
  fs.writeFileSync(html, pageHtml({ ...spec, duration: seconds }));
  shared ||= await openChrome();
  const { send } = shared;
  await send('Page.enable');
  await send('Page.navigate', { url: pathToFileURL(html).href });
  for (let i = 0; i < 100; i++) {                       // wait for fonts + script
    const r = await send('Runtime.evaluate', { expression: 'document.fonts.status==="loaded" && typeof R==="function"', returnByValue: true });
    if (r.result.value) break; await new Promise(r => setTimeout(r, 100));
  }
  const n = Math.round(seconds * FPS);
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-vf', 'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv', out + '.tmp.mp4'], { stdio: ['pipe', 'ignore', 'inherit'] });
  for (let i = 0; i < n; i++) {
    await send('Runtime.evaluate', { expression: `R(${(i / FPS).toFixed(4)})` });
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
    if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg ' + c))));
  fs.renameSync(out + '.tmp.mp4', out);
  fs.unlinkSync(html);
  return out;
}
export function closeAnim() { if (shared) { shared.close(); shared = null; } }

if (process.argv[1]?.endsWith('anim.js')) {
  const [specFile, secs, out] = process.argv.slice(2);
  await renderAnim(JSON.parse(fs.readFileSync(specFile, 'utf8')), Number(secs || 8), out);
  closeAnim(); log('anim', out);
}
