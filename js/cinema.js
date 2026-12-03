// Bíósalurinn: allar leirmyndirnar á plakötum, sýning með leirtjaldi og vistun myndbands
// á bak við foreldrahlið.
import * as studio from './studio.js';
import * as sfx from './sound.js';
import { audio } from './sound.js';

const $ = (id) => document.getElementById(id);
let goStudio = () => {};
let active = false;
let exporting = null;

// ---------- Plakötin ----------
function renderGrid() {
  const g = $('bio-grid');
  g.textContent = '';
  for (const f of studio.filmList()) {
    const d = document.createElement('button');
    d.type = 'button';
    d.className = 'poster' + (f.current ? ' current' : '');
    if (f.poster) d.style.backgroundImage = `url(${f.poster})`;
    d.innerHTML = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="22" fill="rgba(0,0,0,0.45)"/><path d="M26 20l18 12-18 12z" fill="#fff"/></svg>';
    d.addEventListener('click', () => {
      if (f.frames < 2) { sfx.buzz(60); return; }
      studio.openFilm(f.id);
      show();
    });
    g.appendChild(d);
  }
  const n = document.createElement('button');
  n.type = 'button';
  n.className = 'poster new';
  n.innerHTML = '<svg viewBox="0 0 64 64"><rect x="8" y="24" width="48" height="30" rx="4" fill="#37474f"/><path d="M8 16l46-8 2 10-46 8z" fill="#37474f"/><path d="M16 15l6 9M28 13l6 9M40 11l6 9" stroke="#fff" stroke-width="4"/><circle cx="46" cy="44" r="12" fill="#66bb6a"/><path d="M46 37v14M39 44h14" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>';
  n.addEventListener('click', () => { studio.startNewFilm(); sfx.ding(); goStudio(); });
  g.appendChild(n);
}

// ---------- Sýning ----------
function show() {
  sfx.unlock();
  document.body.classList.add('bio-show');
  document.body.classList.remove('bio-end');
  const c = $('curtains');
  c.classList.remove('open');
  void c.offsetWidth;
  c.classList.add('open');
  sfx.whoosh();
  setTimeout(() => {
    if (!active) return;
    studio.playFilm(() => {
      if (!active) return;
      document.body.classList.add('bio-end');
      if (exporting) finishExport();
    });
  }, 700);
}
function back() {
  studio.stopFilm();
  document.body.classList.remove('bio-show', 'bio-end');
  renderGrid();
}

// ---------- Myndband ----------
function pickType() {
  const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  return types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
}
function startExport() {
  const canvas = $('c');
  if (!canvas.captureStream || !window.MediaRecorder) { sfx.buzz(200); return; }
  sfx.unlock();
  const stream = canvas.captureStream(30);
  const { dest } = audio();
  if (dest) dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  const type = pickType();
  const mr = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 4e6 } : undefined);
  const chunks = [];
  mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  mr.onstop = () => {
    const blob = new Blob(chunks, { type: mr.mimeType || type || 'video/webm' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `klipa-${new Date().toISOString().slice(0, 10)}.${/mp4/.test(blob.type) ? 'mp4' : 'webm'}`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    document.body.classList.remove('exporting');
    sfx.ding();
  };
  exporting = mr;
  document.body.classList.add('exporting');
  mr.start();
  show();
}
function finishExport() {
  const mr = exporting;
  exporting = null;
  // Smá þögn í lokin svo síðasta myndin sjáist.
  setTimeout(() => { if (mr.state !== 'inactive') mr.stop(); }, 600);
}

// ---------- Foreldrahlið ----------
// Fullorðinn heldur þremur fingrum á skjánum í 3 sekúndur og leysir svo dæmi.
let gateDone = null;
const gateTouches = new Set();
let gateTimer = null;
function openGate(done) {
  gateDone = done;
  const g = $('gate');
  g.hidden = false;
  g.classList.remove('step2');
  gateTouches.clear();
  $('gate-ring').style.setProperty('--p', 0);
}
function closeGate() {
  $('gate').hidden = true;
  clearInterval(gateTimer);
  gateTimer = null;
  gateDone = null;
}
function gateStep2() {
  const g = $('gate');
  g.classList.add('step2');
  const a = 3 + Math.floor(Math.random() * 7), b = 3 + Math.floor(Math.random() * 7);
  const right = a * b;
  $('gate-q').textContent = `${a} × ${b} = ?`;
  const opts = new Set([right]);
  while (opts.size < 4) opts.add(right + (Math.floor(Math.random() * 9) - 4) * (1 + Math.floor(Math.random() * 3)));
  const box = $('gate-a');
  box.textContent = '';
  [...opts].sort(() => Math.random() - 0.5).forEach((v) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = v;
    btn.addEventListener('click', () => {
      const done = gateDone;
      closeGate();
      if (v === right && done) done(); else sfx.buzz(120);
    });
    box.appendChild(btn);
  });
}
function gateCheck() {
  if (gateTouches.size >= 3) {
    if (!gateTimer) {
      const t0 = performance.now();
      gateTimer = setInterval(() => {
        const p = Math.min(1, (performance.now() - t0) / 3000);
        $('gate-ring').style.setProperty('--p', p);
        if (gateTouches.size < 3) { clearInterval(gateTimer); gateTimer = null; $('gate-ring').style.setProperty('--p', 0); }
        else if (p >= 1) { clearInterval(gateTimer); gateTimer = null; gateStep2(); }
      }, 50);
    }
  }
}

// ---------- Inn og út ----------
export function enter() {
  active = true;
  studio.enter();
  renderGrid();
}
export function exit() {
  active = false;
  back();
  closeGate();
  studio.exit();
}
export const pointerDown = () => {};
export const onResize = () => studio.onResize();
export const undo = () => false;
export const canUndo = () => false;

export function initUI({ onStudio }) {
  goStudio = onStudio;
  $('bio-again').addEventListener('click', show);
  $('bio-back').addEventListener('click', back);
  $('bio-save').addEventListener('click', () => openGate(startExport));
  $('gate-x').addEventListener('click', closeGate);
  const pad = $('gate-pad');
  pad.addEventListener('pointerdown', (e) => { gateTouches.add(e.pointerId); gateCheck(); });
  const up = (e) => gateTouches.delete(e.pointerId);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}
