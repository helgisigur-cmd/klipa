// Leiðbeiningaspjöld: skref fyrir skref með myndum og upplestri. Barnið leirar sjálft;
// spjaldið sýnir bara næsta skref.
import * as sfx from './sound.js';
import * as voice from './voice.js';
import { shapePath } from './shapes.js';

const $ = (id) => document.getElementById(id);

// ---------- Myndir ----------
const C = { pink: '#f48fb1', green: '#43a047', skin: '#f6d5b8', blue: '#1e88e5', yellow: '#fdd835', orange: '#fb8c00', brown: '#a1887f', black: '#2b2b2b', white: '#f4efe4' };
function part(p, hot) {
  const glow = hot ? ' class="hot"' : '';
  const shade = 'stroke="rgba(0,0,0,0.25)" stroke-width="2"';
  switch (p.t) {
    case 'b': return `<g${glow}><circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${p.c}" ${shade}/><ellipse cx="${p.x - p.r * 0.35}" cy="${p.y - p.r * 0.4}" rx="${p.r * 0.3}" ry="${p.r * 0.18}" fill="#fff" opacity="0.35"/></g>`;
    case 'e': return `<g${glow}><ellipse cx="${p.x}" cy="${p.y}" rx="${p.rx}" ry="${p.ry}" fill="${p.c}" ${shade}/><ellipse cx="${p.x - p.rx * 0.3}" cy="${p.y - p.ry * 0.45}" rx="${p.rx * 0.3}" ry="${p.ry * 0.15}" fill="#fff" opacity="0.3"/></g>`;
    case 's': return `<g${glow}><line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="rgba(0,0,0,0.25)" stroke-width="${p.w + 4}" stroke-linecap="round"/><line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="${p.c}" stroke-width="${p.w}" stroke-linecap="round"/></g>`;
    case 'tri': return `<g${glow}><path d="M${p.pts.map((q) => q.join(' ')).join('L')}Z" fill="${p.c}" ${shade} stroke-linejoin="round"/></g>`;
    case 'eyes': return `<g${glow}>${[-1, 1].map((d) => `<circle cx="${p.x + d * p.s}" cy="${p.y}" r="${p.s * 0.75}" fill="#fff" stroke="#999" stroke-width="1.5"/><circle cx="${p.x + d * p.s}" cy="${p.y + 1}" r="${p.s * 0.38}" fill="#1d1b1a"/>`).join('')}</g>`;
    case 'shape': return `<g${glow}><path d="${shapePath(p.form, p.x, p.y, p.R)}" fill="${p.c}" ${shade} stroke-linejoin="round"/></g>`;
    case 'sp': return `<g${glow}><path d="M${p.x} ${p.y}m-2 0a2 2 0 1 1 4 0a6 6 0 1 1-12 0a10 10 0 1 1 20 0a14 14 0 1 1-28 0" fill="none" stroke="rgba(60,30,10,0.6)" stroke-width="3" stroke-linecap="round"/></g>`;
    default: return '';
  }
}
const center = (p) => (p.t === 's' ? [(p.x1 + p.x2) / 2, (p.y1 + p.y2) / 2] : [p.x, p.y]);
function gesture(g, parts) {
  const [x, y] = parts.length ? center(parts[0]) : [100, 70];
  const ink = 'fill="none" stroke="#ff6f00" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"';
  switch (g.k) {
    case 'roll': return `<path d="M${x + 34} ${y - 10}a35 26 0 1 1-12-18" ${ink}/><path d="M${x + 18} ${y - 34}l6 6-8 3" ${ink}/>`;
    case 'line': return `<path d="M${x - 40} ${y - 26}h80M${x - 32} ${y - 33}l-8 7 8 7M${x + 32} ${y - 33}l8 7-8 7" ${ink}/>`;
    case 'press': return `<circle cx="${x}" cy="${y - 4}" r="11" fill="none" stroke="#ff6f00" stroke-width="2" stroke-dasharray="3 3"/><circle cx="${x}" cy="${y - 4}" r="7" fill="#ffd9b8" stroke="#8a5a3c" stroke-width="2"/><path d="M${x} ${y - 44}v22M${x - 6} ${y - 30}l6 6 6-6" ${ink}/>`;
    case 'pinch': return `<circle cx="${x - 10}" cy="${y}" r="6" fill="#ffd9b8" stroke="#8a5a3c" stroke-width="2"/><circle cx="${x + 10}" cy="${y}" r="6" fill="#ffd9b8" stroke="#8a5a3c" stroke-width="2"/><path d="M${x + 18} ${y - 4}l16-10M${x + 28} ${y - 16}l6 2-2 6" ${ink}/>`;
    case 'drop': return `<path d="M${x} ${y - 52}v24M${x - 7} ${y - 35}l7 8 7-8" ${ink}/>`;
    case 'pick': return `<path d="M${x + 30} ${y - 40}L${x + 6} ${y - 6}" stroke="#d7b26b" stroke-width="5" stroke-linecap="round"/><path d="M${x + 6} ${y - 6}l-3 4" stroke="#8d6e63" stroke-width="3"/>`;
    case 'stamp': return `<g transform="translate(${x + 26} ${y - 46})"><rect x="0" y="0" width="22" height="14" rx="4" fill="#8d6e63"/><rect x="7" y="14" width="8" height="8" fill="#6d4c41"/><circle cx="6" cy="27" r="4" fill="#fff" stroke="#999"/><circle cx="16" cy="27" r="4" fill="#fff" stroke="#999"/></g>`;
    case 'stand': return `<g transform="translate(${x - 70} ${y - 50})"><ellipse cx="14" cy="44" rx="12" ry="4" fill="#a1887f"/><path d="M14 42V22" stroke="#8d6e63" stroke-width="4"/><circle cx="14" cy="16" r="8" fill="#ef6c57"/></g><path d="M${x - 46} ${y - 40}a26 26 0 1 1 0 30" ${ink}/><path d="M${x - 52} ${y - 14}l6 4 2-8" ${ink}/>`;
    case 'cutter': return `<path d="${shapePath(g.form || 'blom', x + 44, y - 36, 16)}" fill="none" stroke="#78909c" stroke-width="4" stroke-linejoin="round"/><path d="M${x + 30} ${y - 18}l-10 10M${x + 20} ${y - 18}v10h10" ${ink}/>`;
    case 'shelf': return `<rect x="20" y="10" width="160" height="8" rx="3" fill="#a06d3e"/><path d="M100 70V28M90 38l10-10 10 10" ${ink}/>`;
    default: return '';
  }
}
function tub(c) {
  return `<g transform="translate(10 98)"><circle cx="18" cy="18" r="18" fill="#fffdf8" stroke="#d9c7a8" stroke-width="2"/><circle cx="18" cy="18" r="12" fill="${c}"/></g>`;
}
export function stepSvg(card, i, withHint = true) {
  const done = card.steps.slice(0, i).flatMap((s) => s.parts);
  const now = card.steps[i].parts;
  const st = card.steps[i];
  return `<svg viewBox="0 0 200 140">${done.map((p) => part(p)).join('')}${now.map((p) => part(p, withHint)).join('')}${withHint ? (st.tub ? tub(st.tub) : '') + gesture(st, now) : ''}</svg>`;
}
export const finalSvg = (card) => `<svg viewBox="0 0 200 140">${card.steps.flatMap((s) => s.parts).map((p) => part(p)).join('')}</svg>`;

// ---------- Spjöldin ----------
export const CARDS = [
  {
    id: 'leirkarl',
    steps: [
      { k: 'roll', tub: C.green, parts: [{ t: 'b', x: 100, y: 84, r: 28, c: C.green }], say: 'Taktu stóra klípu úr grænu dósinni og rúllaðu henni í hringi svo hún verði að kúlu.' },
      { k: 'drop', tub: C.skin, parts: [{ t: 'b', x: 100, y: 42, r: 18, c: C.skin }], say: 'Taktu minni klípu úr húðlitu dósinni, rúllaðu kúlu og festu hana ofan á búkinn. Þetta er höfuðið.' },
      { k: 'stand', tub: C.blue, parts: [{ t: 's', x1: 89, y1: 108, x2: 89, y2: 132, w: 12, c: C.blue }, { t: 's', x1: 111, y1: 108, x2: 111, y2: 132, w: 12, c: C.blue }], say: 'Rúllaðu tvær bláar pylsur. Veldu standinn og pikkaðu á karlinn, snúðu honum á hvolf með fingrinum og festu pylsurnar undir. Haltu í endann svo þær vísi út. Snúðu honum svo aftur við og leggðu hann á borðið. Þetta eru fæturnir.' },
      { k: 'line', tub: C.green, parts: [{ t: 's', x1: 74, y1: 78, x2: 52, y2: 94, w: 10, c: C.green }, { t: 's', x1: 126, y1: 78, x2: 148, y2: 94, w: 10, c: C.green }], say: 'Rúllaðu tvær grænar pylsur. Haltu í annan endann og festu hinn endann á hliðina, þá vísar höndin út. Þetta eru hendurnar.' },
      { k: 'stamp', parts: [{ t: 'eyes', x: 100, y: 40, s: 7 }], say: 'Veldu augnastimpilinn og pikkaðu á höfuðið. Nú sér karlinn þig!' },
      { k: 'shelf', parts: [], say: 'Dragðu karlinn upp á hilluna. Þá getur hann leikið í myndaverinu.' },
    ],
  },
  {
    id: 'snigill',
    steps: [
      { k: 'line', tub: C.yellow, parts: [{ t: 's', x1: 40, y1: 116, x2: 160, y2: 116, w: 22, c: C.yellow }], say: 'Taktu gula klípu og rúllaðu henni fram og til baka í langa pylsu.' },
      { k: 'roll', tub: C.orange, parts: [{ t: 'b', x: 96, y: 80, r: 30, c: C.orange }], say: 'Rúllaðu stóra appelsínugula kúlu og festu hana ofan á pylsuna. Þetta er kuðungurinn.' },
      { k: 'pick', parts: [{ t: 'sp', x: 96, y: 80 }], say: 'Veldu tannstöngulinn og teiknaðu snúð á kuðunginn.' },
      { k: 'pinch', parts: [{ t: 's', x1: 152, y1: 108, x2: 148, y2: 86, w: 6, c: C.yellow }, { t: 's', x1: 160, y1: 108, x2: 166, y2: 88, w: 6, c: C.yellow }], say: 'Klíptu með tveimur fingrum á hausinn og dragðu út tvö horn.' },
      { k: 'stamp', parts: [{ t: 'eyes', x: 157, y: 86, s: 5 }], say: 'Settu augu á hornin með augnastimplinum.' },
    ],
  },
  {
    id: 'lundi',
    steps: [
      { k: 'roll', tub: C.black, parts: [{ t: 'e', x: 100, y: 88, rx: 30, ry: 36, c: C.black }], say: 'Taktu stóra svarta klípu og rúllaðu henni í kúlu. Þetta er búkurinn.' },
      { k: 'press', tub: C.white, parts: [{ t: 'e', x: 100, y: 96, rx: 18, ry: 24, c: C.white }], say: 'Taktu hvíta klípu og haltu fingrinum á henni þar til hún verður flöt. Festu hana svo framan á.' },
      { k: 'drop', tub: C.black, parts: [{ t: 'b', x: 100, y: 42, r: 20, c: C.black }, { t: 'e', x: 100, y: 46, rx: 13, ry: 11, c: C.white }], say: 'Festu svarta kúlu ofan á fyrir höfuðið og litla hvíta plötu framan á.' },
      { k: 'pinch', tub: C.orange, parts: [{ t: 'tri', pts: [[106, 42], [128, 50], [106, 56]], c: C.orange }], say: 'Taktu appelsínugula klípu, festu hana á andlitið og klíptu út odd. Þetta er goggurinn.' },
      { k: 'stand', tub: C.orange, parts: [{ t: 's', x1: 90, y1: 122, x2: 80, y2: 132, w: 9, c: C.orange }, { t: 's', x1: 110, y1: 122, x2: 120, y2: 132, w: 9, c: C.orange }], say: 'Rúllaðu tvær litlar appelsínugular pylsur. Settu lundann á standinn, snúðu honum á hvolf og festu fæturna undir. Snúðu honum svo aftur við og leggðu hann á borðið.' },
      { k: 'stamp', parts: [{ t: 'eyes', x: 100, y: 38, s: 6 }], say: 'Settu augu á lundann. Hann er tilbúinn að fljúga!' },
    ],
  },
  {
    id: 'blom',
    steps: [
      { k: 'line', tub: C.green, parts: [{ t: 's', x1: 100, y1: 74, x2: 100, y2: 132, w: 9, c: C.green }], say: 'Taktu græna klípu og rúllaðu henni fram og til baka í langa pylsu. Þetta er stilkurinn.' },
      { k: 'cutter', form: 'blom', tub: C.pink, parts: [{ t: 'shape', form: 'blom', x: 100, y: 48, R: 32, c: C.pink }], say: 'Taktu bleika klípu. Veldu kökuformið og ýttu á það þar til þú sérð blómið. Pikkaðu svo á leirinn og festu blómið efst á stilkinn.' },
      { k: 'drop', tub: C.yellow, parts: [{ t: 'b', x: 100, y: 48, r: 10, c: C.yellow }], say: 'Rúllaðu litla gula kúlu og festu hana í miðjuna á blóminu.' },
      { k: 'press', tub: C.green, parts: [{ t: 'e', x: 118, y: 104, rx: 14, ry: 6, c: C.green }, { t: 'e', x: 82, y: 112, rx: 14, ry: 6, c: C.green }], say: 'Búðu til tvær litlar grænar klípur og haltu fingrinum á þeim þar til þær verða flatar. Festu þær á stilkinn. Þetta eru laufblöðin.' },
      { k: 'cutter', form: 'hjarta', tub: '#e53935', parts: [{ t: 'shape', form: 'hjarta', x: 150, y: 116, R: 14, c: '#e53935' }], say: 'Viltu meira? Skerðu út rautt hjarta með kökuforminu og leggðu það hjá blóminu.' },
    ],
  },
];

// ---------- Upplestur ----------
export const voiceId = (card, i) => `kort:${card}:${i}`;
let isVoice = null;
function icelandicVoice() {
  if (!('speechSynthesis' in window)) return null;
  const v = speechSynthesis.getVoices().find((x) => /^is/i.test(x.lang));
  return v || null;
}
/** Les skrefið upp: fyrst upptaka foreldris, annars íslenskur talgervill ef hann er til. */
export async function speak(card, i) {
  sfx.unlock();
  voice.stopVoice();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  const buf = await voice.loadBuffer(voiceId(card.id, i));
  if (buf) { voice.playVoice(voiceId(card.id, i)); return true; }
  isVoice = isVoice || icelandicVoice();
  if (isVoice) {
    const u = new SpeechSynthesisUtterance(card.steps[i].say);
    u.voice = isVoice;
    u.lang = isVoice.lang;
    u.rate = 0.9;
    speechSynthesis.speak(u);
    return true;
  }
  return false;
}

// ---------- Spjaldið á skjánum ----------
let open = null; // {card, i}
function render() {
  const el = $('card');
  if (!open) { el.hidden = true; return; }
  el.hidden = false;
  const { card, i } = open;
  $('card-img').innerHTML = stepSvg(card, i);
  $('card-dots').innerHTML = card.steps.map((_, k) => `<i class="${k === i ? 'on' : k < i ? 'done' : ''}"></i>`).join('');
  $('card-prev').disabled = i === 0;
  $('card-next').classList.toggle('last', i === card.steps.length - 1);
}
function go(i) {
  if (!open) return;
  if (i >= open.card.steps.length) { close(); sfx.ding(); return; }
  open.i = Math.max(0, i);
  render();
  sfx.tick();
  speak(open.card, open.i);
}
function close() {
  open = null;
  voice.stopVoice();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  render();
}
export function initCards() {
  const pick = $('card-pick');
  pick.innerHTML = CARDS.map((c) => `<button type="button" data-card="${c.id}">${finalSvg(c)}</button>`).join('');
  pick.addEventListener('click', (e) => {
    const b = e.target.closest('[data-card]');
    if (!b) return;
    pick.hidden = true;
    open = { card: CARDS.find((c) => c.id === b.dataset.card), i: 0 };
    render();
    sfx.pick();
    speak(open.card, 0);
  });
  $('cards-btn').addEventListener('click', () => {
    sfx.unlock();
    if (open) { close(); return; }
    pick.hidden = !pick.hidden;
  });
  $('card-prev').addEventListener('click', () => go(open.i - 1));
  $('card-next').addEventListener('click', () => go(open.i + 1));
  $('card-say').addEventListener('click', async () => { if (open && !(await speak(open.card, open.i))) sfx.buzz(60); });
  $('card-x').addEventListener('click', close);
  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { isVoice = icelandicVoice(); };
}
export const closeCards = () => { close(); $('card-pick').hidden = true; };
