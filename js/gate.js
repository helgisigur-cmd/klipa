// Foreldrahlið: fullorðinn heldur þremur fingrum á skjánum í 3 sekúndur og leysir svo dæmi.
import * as sfx from './sound.js';

const $ = (id) => document.getElementById(id);
let gateDone = null;
const gateTouches = new Set();
let gateTimer = null;
export function openGate(done) {
  gateDone = done;
  const g = $('gate');
  g.hidden = false;
  g.classList.remove('step2');
  gateTouches.clear();
  $('gate-ring').style.setProperty('--p', 0);
}
export function closeGate() {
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
  while (opts.size < 4) { const v = right + (Math.floor(Math.random() * 9) - 4) * (1 + Math.floor(Math.random() * 3)); if (v > 0) opts.add(v); }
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


export function initGate() {
  $('gate-x').addEventListener('click', closeGate);
  $('gate-pad').addEventListener('pointerdown', (e) => { gateTouches.add(e.pointerId); gateCheck(); });
  const up = (e) => gateTouches.delete(e.pointerId);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}
