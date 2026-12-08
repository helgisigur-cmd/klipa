// Viðmótið utan um þrívíddina: leirdósir, verkfærabakki og hillan.
// Allt er myndir, enginn texti, svo barn sem kann ekki að lesa geti notað það.

// 12 grunnlitir og þrír húðlitir.
export const COLORS = [
  '#e53935', '#fb8c00', '#fdd835', '#8bc34a', '#2e7d32', '#4fc3f7',
  '#1e40af', '#7e57c2', '#f48fb1', '#795548', '#f4efe4', '#2b2b2b',
  '#f6d5b8', '#d9a47a', '#8d5a3b',
];

import { SHAPES, shapePath } from './shapes.js';

const $ = (id) => document.getElementById(id);

// ---------- Leirdósir ----------
const tubsEl = $('tubs');
export function renderTubs(custom) {
  tubsEl.textContent = '';
  for (const c of [...COLORS, ...custom]) {
    const d = document.createElement('div');
    d.className = 'tub';
    d.dataset.color = c;
    d.style.setProperty('--clay', c);
    tubsEl.appendChild(d);
  }
}

/** Dósin undir punkti (x, y), eða null. scale stækkar svæðið. */
export function tubAt(x, y, scale = 1) {
  for (const el of tubsEl.children) {
    const r = el.getBoundingClientRect();
    const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
    if (Math.hypot(x - cx, y - cy) < (r.width / 2) * scale + 6) return el;
  }
  return null;
}
export const overTray = (x, y) => {
  const r = tubsEl.getBoundingClientRect();
  return y > r.top - 10 && x > r.left && x < r.right;
};
export function popTub(color) {
  const el = [...tubsEl.children].find((e) => e.dataset.color === color);
  if (!el) return;
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
  el.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
}
export function setHint(on) {
  const first = tubsEl.children[0];
  if (first) first.classList.toggle('hint', on);
}

// ---------- Verkfæri ----------
const ICONS = {
  hand: `<path d="M22 34V14a4 4 0 0 1 8 0v16M30 28V10a4 4 0 0 1 8 0v18M38 28V13a4 4 0 0 1 8 0v19M46 30v-9a4 4 0 0 1 8 0v17c0 12-8 20-19 20-8 0-12-4-17-10l-8-10a4 4 0 0 1 6-5l4 4" fill="#ffd9b8" stroke="#8a5a3c" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  stand: `<path d="M10 20a24 24 0 0 1 10-12M54 20a24 24 0 0 0-10-12" fill="none" stroke="#6b4b2a" stroke-width="3.5" stroke-linecap="round"/><path d="M17 5l3 3-4 2M47 5l-3 3 4 2" fill="none" stroke="#6b4b2a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 56V30" stroke="#8d6e63" stroke-width="5" stroke-linecap="round"/><ellipse cx="32" cy="56" rx="17" ry="5" fill="#a1887f" stroke="#6d4c41" stroke-width="3"/><circle cx="32" cy="22" r="12" fill="#ef6c57" stroke="#8a3a2c" stroke-width="3"/>`,
  roller: `<rect x="16" y="22" width="32" height="20" rx="10" fill="#e9b97a" stroke="#8a5a3c" stroke-width="3"/><rect x="4" y="28" width="12" height="8" rx="4" fill="#c98a4b" stroke="#8a5a3c" stroke-width="3"/><rect x="48" y="28" width="12" height="8" rx="4" fill="#c98a4b" stroke="#8a5a3c" stroke-width="3"/>`,
  knife: `<path d="M10 46 L44 12 C50 8 56 12 52 18 L24 46 Z" fill="#cfd8dc" stroke="#546e7a" stroke-width="3" stroke-linejoin="round"/><rect x="6" y="44" width="22" height="10" rx="5" transform="rotate(-45 17 49)" fill="#ef6c57" stroke="#8a3a2c" stroke-width="3"/>`,
  pick: `<path d="M12 52 L50 14" stroke="#d9a86a" stroke-width="7" stroke-linecap="round"/><path d="M46 18 L54 10" stroke="#8a5a3c" stroke-width="3" stroke-linecap="round"/><path d="M12 52 L50 14" stroke="#8a5a3c" stroke-width="1.5" stroke-linecap="round" opacity=".4"/>`,
  fork: `<path d="M32 58V30M22 8v16a10 10 0 0 0 20 0V8M32 8v18" fill="none" stroke="#78909c" stroke-width="5" stroke-linecap="round"/>`,
  stamp_star: `<path d="M32 8l7 15 16 2-12 11 3 16-14-8-14 8 3-16L9 25l16-2z" fill="#ffca28" stroke="#b7791f" stroke-width="3" stroke-linejoin="round"/>`,
  stamp_heart: `<path d="M32 54C14 42 8 32 8 23a12 12 0 0 1 24-4 12 12 0 0 1 24 4c0 9-6 19-24 31z" fill="#f06292" stroke="#ad1457" stroke-width="3" stroke-linejoin="round"/>`,
  stamp_circle: `<circle cx="32" cy="32" r="20" fill="none" stroke="#42a5f5" stroke-width="7"/><circle cx="32" cy="32" r="6" fill="#42a5f5"/>`,
  mix: `<circle cx="24" cy="32" r="14" fill="#fdd835" stroke="#b28704" stroke-width="3"/><circle cx="40" cy="32" r="14" fill="#1e88e5" fill-opacity=".85" stroke="#0d47a1" stroke-width="3"/><path d="M28 24c6 4 2 12 8 16" stroke="#43a047" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  eyes: `<circle cx="21" cy="32" r="13" fill="#fff" stroke="#555" stroke-width="3"/><circle cx="43" cy="32" r="13" fill="#fff" stroke="#555" stroke-width="3"/><circle cx="24" cy="34" r="5.5" fill="#222"/><circle cx="46" cy="34" r="5.5" fill="#222"/>`,
};

export const TOOLS = ['hand', 'stand', 'roller', 'knife', 'pick', 'fork', 'stamp', 'cutter', 'mix', 'eyes'];
const STAMPS = ['star', 'heart', 'circle'];
export const ui = { tool: 'hand', stamp: 'star', cutter: 'hjarta', mode: 'table' };
// Kökuform: málmrammi í lögun formsins með bleikum leir innan í.
for (const f of SHAPES) {
  ICONS[`cutter_${f}`] = `<path d="${shapePath(f, 32, 33, 24)}" fill="#f8bbd0" stroke="#78909c" stroke-width="5" stroke-linejoin="round"/><path d="${shapePath(f, 32, 33, 24)}" fill="none" stroke="#cfd8dc" stroke-width="1.5" stroke-linejoin="round"/>`;
}

const toolsEl = $('tools');
function toolSvg(t) {
  const key = t === 'stamp' ? `stamp_${ui.stamp}` : t === 'cutter' ? `cutter_${ui.cutter}` : t;
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${ICONS[key]}</svg>`;
}
let lastPick = () => {};
export function renderTools(onPick = lastPick, allowed = TOOLS) {
  lastPick = onPick;
  if (!allowed.includes(ui.tool)) ui.tool = 'hand';
  toolsEl.textContent = '';
  for (const t of TOOLS.filter((x) => allowed.includes(x))) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tool';
    b.dataset.tool = t;
    b.innerHTML = toolSvg(t);
    b.addEventListener('click', () => {
      // Stimpillinn skiptir um lögun ef ýtt er aftur á hann.
      if (t === 'stamp' && ui.tool === 'stamp') {
        ui.stamp = STAMPS[(STAMPS.indexOf(ui.stamp) + 1) % STAMPS.length];
        b.innerHTML = toolSvg(t);
      }
      // Kökuformið líka: hjarta, stjarna, blóm, hönd, hringur.
      if (t === 'cutter' && ui.tool === 'cutter') {
        ui.cutter = SHAPES[(SHAPES.indexOf(ui.cutter) + 1) % SHAPES.length];
        b.innerHTML = toolSvg(t);
      }
      ui.tool = t;
      for (const o of toolsEl.children) o.classList.toggle('on', o.dataset.tool === t);
      onPick(t);
    });
    toolsEl.appendChild(b);
  }
  for (const o of toolsEl.children) o.classList.toggle('on', o.dataset.tool === ui.tool);
}

// ---------- Hillan ----------
const SHELF_KEY = 'klipa.hilla';
const MAX_SHELF = 12;
const shelfEl = $('shelf');
export let shelf = [];
try { shelf = JSON.parse(localStorage.getItem(SHELF_KEY) || '[]'); } catch { shelf = []; }
export const saveShelf = () => { try { localStorage.setItem(SHELF_KEY, JSON.stringify(shelf)); } catch { /* fullt */ } };

let onShelfDown = null;
export function renderShelf(handler) {
  if (handler) onShelfDown = handler;
  shelfEl.textContent = '';
  shelf.forEach((item, i) => {
    const d = document.createElement('div');
    d.className = 'shelf-item' + (item.rig && item.rig.pushed ? ' rigged' : '');
    d.style.backgroundImage = `url(${item.thumb})`;
    d.addEventListener('pointerdown', (e) => { e.preventDefault(); if (onShelfDown) onShelfDown(e, item, i); });
    shelfEl.appendChild(d);
  });
}
export function addToShelf(item) {
  shelf.unshift(item);
  if (shelf.length > MAX_SHELF) shelf.length = MAX_SHELF;
  saveShelf();
  renderShelf();
  const first = shelfEl.children[0];
  if (first) first.classList.add('pop');
}
export const overShelf = (x, y) => {
  const r = shelfEl.getBoundingClientRect();
  return y < r.bottom + 10 && x > r.left - 10;
};
