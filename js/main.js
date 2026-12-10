// Klípa — leirborðið og myndaverið.
// Snerting, grunnhreyfingar og verkfærabakkinn.
import * as THREE from 'three';
import * as w from './world.js';
import { W, V, Q, DISC } from './world.js';
import { paramDir, mixedColor } from './clay.js';
import * as sfx from './sound.js';
import * as studio from './studio.js';
import * as wire from './wire.js';
import * as cinema from './cinema.js';
import * as settings from './settings.js';
import { initGate } from './gate.js';
import { initCards, closeCards } from './cards.js';
import { initPanel } from './panel.js';
// Vinnusvæði önnur en leirborðið.
const SPACES = { studio, wire, bio: cinema };
const space = () => SPACES[ui.mode];
import {
  ui, COLORS, renderTubs, renderTools, renderShelf, addToShelf, tubAt, overShelf, popTub, setHint,
} from './ui.js';

const LIFT = 0.7;
const LIFT_PX = 56;
const MIN_R = 0.12, MAX_R = 0.8, GROW_TIME = 2.4, START_LUMP = 0.2;
const TAKE_H = 0.6;
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const EYE_WHITE = '#f7f3ea', EYE_BLACK = '#1d1b1a';

const canvas = document.getElementById('c');
const fx = document.getElementById('fx');
const fxc = fx.getContext('2d');
const undoBtn = document.getElementById('undo');

// pointerId -> ástand fingurs
const active = new Map();
const now = () => performance.now();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fingersOn = (g) => [...active.values()].filter((s) => s.group === g && s.mode !== 'none');

function rebuildGroup(g) { for (const b of w.members(g)) w.rebuild(b); }
function setQuat(b, q) { b.quat = [q.x, q.y, q.z, q.w]; w.syncMesh(b); }

// ---------- Breytingar á lögun ----------
function fadeMarks(b) {
  for (const m of b.marks) {
    if (m.type === 'pull') m.amt *= 0.55; else m.depth *= 0.55;
  }
  b.marks = b.marks.filter((m) => (m.type === 'pull' ? m.amt : m.depth) > 0.004);
}

// Skorin klípa verður heil aftur þegar hún er rúlluð, og minnkar í samræmi.
function unclip(b) {
  if (!b.clips.length) return;
  let f = 1;
  for (const c of b.clips) {
    const t = clamp(c.t / b.r, -1, 1);
    f *= ((1 + t) ** 2 * (2 - t)) / 4;
  }
  b.r *= Math.cbrt(clamp(f, 0.05, 1));
  b.clips = [];
}

function addCustomColor(c) {
  if (COLORS.includes(c) || W.custom.includes(c)) return;
  W.custom.push(c);
  if (W.custom.length > 10) W.custom.shift();
  renderTubs(W.custom);
  setTimeout(() => popTub(c), 30);
}

// Hnoðun blandar litunum smám saman. Fullblandaður litur fær sína eigin dós.
function mixUp(b, k) {
  if (b.colors.length < 2) return false;
  b.mix += k;
  if (b.mix < 1) return false;
  const c = mixedColor(b.colors);
  b.colors = [{ c, f: 1 }];
  b.mix = 0;
  addCustomColor(c);
  sfx.ding();
  return true;
}

const isRound = (b) => b.lump === 0 && !b.marks.length && b.s.every((v) => Math.abs(v - 1) < 0.04);

function ballStep(b, s) {
  const was = isRound(b);
  delete b.form;
  b.s = b.s.map((v) => v + (1 - v) * 0.4);
  const k = Math.cbrt(1 / (b.s[0] * b.s[1] * b.s[2]));
  b.s = b.s.map((v) => (Math.abs(v * k - 1) < 0.03 ? 1 : v * k));
  b.lump = b.lump * 0.7 < 0.015 ? 0 : b.lump * 0.7;
  fadeMarks(b);
  unclip(b);
  const mixed = mixUp(b, 0.25);
  w.rebuild(b);
  sfx.squish(1);
  sfx.buzz(12);
  if (!was && isRound(b) && !mixed && s && !s.dinged) {
    s.dinged = true;
    sfx.ding();
    w.squash(b.id, 0.8);
  }
}

// Pylsa: langi ásinn (x) liggur þvert á hreyfinguna.
function sausageStep(b, motion) {
  delete b.form;
  const perp = new THREE.Vector3(-motion.z, 0, motion.x).normalize();
  setQuat(b, new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-perp.z, perp.x)));
  const L = Math.min(5.5, (b.s[0] > 1.05 && b.s[0] >= b.s[2] ? b.s[0] : 1) * 1.14);
  b.s = [L, 1 / Math.sqrt(L), 1 / Math.sqrt(L)];
  b.lump *= 0.75;
  if (b.lump < 0.015) b.lump = 0;
  fadeMarks(b);
  unclip(b);
  mixUp(b, 0.15);
  w.rebuild(b);
  sfx.squish(0.8);
  sfx.buzz(10);
}

// Fletja: lóðrétti ásinn styttist. Klípan leggst fyrst lárétt ef hún hallar.
function flattenStep(b, k = 0.82) {
  const q = Q(b.quat);
  const x = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  const yUp = Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(q).y);
  if (yUp < 0.98) setQuat(b, new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-x.z, x.x)));
  if (b.s[1] <= 0.25) return false;
  const ny = Math.max(0.25, b.s[1] * k);
  const g = Math.sqrt(b.s[1] / ny);
  b.s = [b.s[0] * g, ny, b.s[2] * g];
  b.lump *= 0.85;
  if (b.lump < 0.015) b.lump = 0;
  return true;
}

function restOnFloor(b) {
  if (w.members(b.group).length > 1) return;
  b.pos[1] = w.floorAt(b.pos[0], b.pos[2]) + w.extentWorld(b, DOWN) * 0.9;
}

// ---------- Leirdósir: taka klípu ----------
document.getElementById('tubs').addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.tub');
  if (!el || el.dataset.taking) return;
  sfx.unlock();
  el.dataset.taking = '1';
  const before = w.snapshot();
  const p = w.rayPlane(e.clientX, e.clientY, TAKE_H) || new THREE.Vector3();
  const b = w.newBlob({ color: el.dataset.color, r: MIN_R, lump: START_LUMP, pos: [p.x, TAKE_H + MIN_R * 0.7, p.z] });
  w.rebuild(b);
  active.set(e.pointerId, {
    mode: 'take', el, id: b.id, group: b.group, before, t0: now(), rBuilt: b.r, lastTick: 0,
    x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY,
  });
  sfx.stretch(0);
  sfx.buzz(10);
  setHint(false);
});

function finishGrowth(s) {
  const b = W.blobs.get(s.id);
  W.meshes.get(s.id).scale.set(1, 1, 1);
  w.rebuild(b);
  delete s.el.dataset.taking;
}

w.onFrame((t) => {
  let any = false;
  for (const s of active.values()) {
    if (s.mode !== 'take') continue;
    const b = W.blobs.get(s.id);
    const k = clamp((t - s.t0) / 1000 / GROW_TIME, 0, 1);
    b.r = MIN_R + (MAX_R - MIN_R) * Math.pow(k, 0.85);
    b.pos[1] = TAKE_H + b.r * 0.7;
    W.meshes.get(s.id).scale.setScalar(b.r / s.rBuilt);
    w.syncMesh(b);
    if (k < 1 && t - s.lastTick > 280) {
      s.lastTick = t;
      sfx.stretch(k);
      sfx.buzz(6);
    }
    any = true;
  }
  return any;
});

// Klípa sem sleppt er í dósinni skoppar upp á borðið.
function launchFromTub(s) {
  const b = W.blobs.get(s.id);
  const r = s.el.getBoundingClientRect();
  const aim = w.rayPlane((r.left + r.right) / 2, r.top - window.innerHeight * 0.22, 0) || V(b.pos);
  let best = [aim.x, aim.z], bestD = -1;
  for (let i = 0; i < 16; i++) {
    const c = [aim.x + ((Math.random() * 2 - 1) * 1.6) / w.view.z, aim.z - (Math.random() * 1.6) / w.view.z];
    let dmin = Infinity;
    for (const o of W.blobs.values()) if (o !== b) dmin = Math.min(dmin, Math.hypot(o.pos[0] - c[0], o.pos[2] - c[1]) - o.r);
    if (dmin > bestD) { bestD = dmin; best = c; }
  }
  const from = [...b.pos];
  const to = [best[0], w.floorAt(best[0], best[1]) + b.r * 0.9, best[1]];
  w.busyGroups.add(b.group);
  w.tween(440, (k) => {
    b.pos[0] = from[0] + (to[0] - from[0]) * k;
    b.pos[2] = from[2] + (to[2] - from[2]) * k;
    b.pos[1] = from[1] + (to[1] - from[1]) * k + 1.3 * Math.sin(Math.PI * k);
    w.syncMesh(b);
  }, () => {
    w.busyGroups.delete(b.group);
    w.rebuild(b);
    w.squash(b.id);
    sfx.plop(0.3);
    sfx.buzz(20);
    w.commit(s.before);
  });
}

// ---------- Snerting á borðinu ----------
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sfx.unlock();
  if (space()) { space().pointerDown(e); return; }
  const x = e.clientX, y = e.clientY, pid = e.pointerId;
  const before = w.snapshot();
  const tool = ui.tool;
  const base = { before, x, y, x0: x, y0: y, t0: now(), touch: e.pointerType === 'touch' };

  if (tool === 'knife') {
    active.set(pid, { ...base, mode: 'knife', path: [[x, y]] });
    return;
  }

  const hit = w.pickBlob(x, y);
  if (hit) {
    const b = hit.blob;
    const others = fingersOn(b.group);
    if (tool === 'hand' && others.length === 1) { startPinch(pid, others[0], b, x, y); return; }
    if (tool === 'hand' && others.length >= 2) { threeFingers(pid, b, others); return; }
    if (others.length) return;
    const st = { ...base, id: b.id, group: b.group, hit };
    if (tool === 'stand') { active.set(pid, { ...st, mode: 'standTap' }); return; }
    if (tool === 'hand' || tool === 'mix') active.set(pid, { ...st, mode: 'press' });
    else if (tool === 'roller') active.set(pid, { ...st, mode: 'roller', acc: 0, changed: false });
    else if (tool === 'pick' || tool === 'fork') active.set(pid, { ...st, mode: 'groove', cur: null, last: null, lastSound: 0, changed: false });
    else active.set(pid, { ...st, mode: 'tap' });
    return;
  }

  // Tveir fingur á auðu borði: þysja inn og færa sjónarhornið.
  const first = [...active.entries()].find(([, v]) => v.mode === 'empty' || (v.mode === 'spin' && Math.abs(v.turned) < 0.05));
  if (first) { startZoom(pid, first, x, y); return; }

  // Snúningsdiskur: allt sem stendur á honum snýst með.
  const p = w.rayPlane(x, y, DISC.H);
  if (!(p && w.onDisc(p.x, p.z))) { active.set(pid, { ...base, mode: 'empty' }); return; }
  {
    const groups = new Set();
    for (const b of W.blobs.values()) {
      if (w.busyGroups.has(b.group) || b.group === w.heldGroup()) continue;
      const c = w.groupCenter(b.group);
      if (w.onDisc(c.x, c.z)) groups.add(b.group);
    }
    active.set(pid, { ...base, mode: 'spin', ang: Math.atan2(p.z - DISC.z, p.x - DISC.x), groups: [...groups], turned: 0, tickAt: 0 });
  }
});

window.addEventListener('pointermove', (e) => {
  studio.pointerMove(e);
  wire.pointerMove(e);
  const s = active.get(e.pointerId);
  if (!s) return;
  const x = e.clientX, y = e.clientY;
  const sx = x - s.x, sy = y - s.y;
  s.x = x; s.y = y;
  switch (s.mode) {
    case 'take': takeMove(s, x, y); break;
    case 'press':
      if (Math.hypot(x - s.x0, y - s.y0) > 10 && W.blobs.has(s.id)) {
        // Á standinum: kjarninn snýst; aðrir hlutar sveiflast um festinguna (eða losna ef dregnir langt).
        if (W.blobs.get(s.id).group === w.heldGroup()) {
          if (s.id === W.held.id) { s.mode = 'turn'; turnHeld(x - s.x0, y - s.y0); s.changed = true; } else if (startSwing(s)) swingMove(s, x, y); else { pluck(s, x, y); dragMove(s, x, y, 0, 0); }
        } else { beginDrag(s, x, y); dragMove(s, x, y, 0, 0); }
      }
      break;
    case 'turn': turnHeld(sx, sy); break;
    case 'swing': swingMove(s, x, y); break;
    case 'empty': if (w.heldGroup() !== null) { turnHeld(sx, sy); s.changed = true; } break;
    case 'drag': dragMove(s, x, y, sx, sy); break;
    case 'pinch': pinchMove(s); break;
    case 'pinchPartner': pinchMove(active.get(s.partner)); break;
    case 'roller': rollerMove(s, x, y, sx, sy); break;
    case 'groove': grooveMove(s, x, y); break;
    case 'knife': s.path.push([x, y]); drawTrails(); break;
    case 'spin': spinMove(s, x, y); break;
    case 'zoom': zoomMove(s); break;
    case 'zoomPartner': zoomMove(active.get(s.partner)); break;
    default: break;
  }
});

function endPointer(e) {
  studio.pointerUp(e, overShelf);
  wire.pointerUp(e);
  const s = active.get(e.pointerId);
  if (!s) return;
  active.delete(e.pointerId);
  const x = e.clientX, y = e.clientY;
  const tap = Math.hypot(x - s.x0, y - s.y0) < 12 && now() - s.t0 < 500;
  switch (s.mode) {
    case 'take':
      finishGrowth(s);
      if (s.mode === 'take') launchFromTub(s);
      break;
    case 'press':
      if (s.flattened) w.settle(s.group, () => w.commit(s.before));
      else if (tap) poke(s);
      break;
    case 'drag': endDrag(s, x, y); break;
    case 'pinch': { active.delete(s.partner); endPinch(s); break; }
    case 'pinchPartner': { const p = active.get(s.partner); if (p) { active.delete(s.partner); endPinch(p); } break; }
    case 'roller': endShapeEdit(s); break;
    case 'groove': endGroove(s, tap); break;
    case 'tap': if (tap) tapTool(s); break;
    case 'knife': endKnife(s); break;
    case 'spin': if (Math.abs(s.turned) > 0.01) w.commit(s.before); break;
    case 'standTap': if (tap) toggleHold(s); break;
    case 'swing': endSwing(s); break;
    case 'turn': case 'empty': if (s.changed) w.save(); break;
    case 'zoom': case 'zoomPartner': { const o = active.get(s.partner); if (o) o.mode = 'none'; break; }
    default: break;
  }
  setHint(W.blobs.size === 0 && active.size === 0);
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);

// ---------- Taka: fingurinn fer upp úr dósinni ----------
function takeMove(s, x, y) {
  const r = s.el.getBoundingClientRect();
  const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
  if (Math.hypot(x - cx, y - cy) > (r.width / 2) * 1.3 + 8) {
    finishGrowth(s);
    const b = W.blobs.get(s.id);
    b.pos[1] = TAKE_H + LIFT + b.r;
    const q = w.rayPlane(x, y, b.pos[1]);
    if (q) { b.pos[0] = q.x; b.pos[2] = q.z; }
    w.syncMesh(b);
    Object.assign(s, dragState(b, b.pos[1], [0, 0]), { changed: true });
    sfx.squish(0.7);
    sfx.buzz(12);
  }
}

// ---------- Draga, rúlla, festa, hrista af ----------
function dragState(b, planeY, offset) {
  return {
    mode: 'drag', id: b.id, group: b.group, planeY, offset,
    single: w.members(b.group).length === 1,
    acc: [0, 0], dir: null, axis: null, run: 0, straightRev: 0, turn: 0,
    shake: [], lastSX: 0, lastSY: 0, lastT: now(), snapTo: null, dinged: false,
  };
}

function beginDrag(s, x, y) {
  const b = W.blobs.get(s.id);
  w.moveGroup(b.group, 0, LIFT, 0);
  const q = w.rayPlane(x, y, b.pos[1]) || V(b.pos);
  Object.assign(s, dragState(b, b.pos[1], [b.pos[0] - q.x, b.pos[2] - q.z]), { changed: false, endGrab: grabEnd(b, s.hit && s.hit.point) });
  sfx.pick();
  sfx.buzz(8);
}

const isLong = (b) => b.s[0] > 1.3 && b.s[0] > b.s[2] * 1.2 && b.s[0] > b.s[1] * 1.2;
/** Hvorn endann á langri klípu var gripið í (-1 eða 1), eða 0 ef um miðjuna. */
function grabEnd(b, pt) {
  if (!pt || !isLong(b)) return 0;
  const u = pt.clone().sub(V(b.pos)).applyQuaternion(Q(b.quat).invert()).x / (b.r * b.s[0]);
  return Math.abs(u) > 0.35 ? Math.sign(u) : 0;
}
/** Snýr langri klípu svo endinn sem haldið er í vísi í stefnu d (hinn endinn festist). */
function pointAlong(b, d, sign) {
  const x = new THREE.Vector3(1, 0, 0).applyQuaternion(Q(b.quat));
  const q = new THREE.Quaternion().setFromUnitVectors(x.multiplyScalar(sign), d.clone().normalize());
  setQuat(b, Q(b.quat).premultiply(q).normalize());
}

// Snýr flatri eða langri klípu svo hún leggist upp að yfirborðinu (t.d. augabrún).
function alignTo(b, n) {
  if (Math.abs(b.s[0] - b.s[1]) < 0.15 && Math.abs(b.s[1] - b.s[2]) < 0.15) return;
  const x = new THREE.Vector3(1, 0, 0).applyQuaternion(Q(b.quat));
  if (Math.abs(n.y) < 0.9) {
    // Á hlið: liggur lárétt, eins og augabrún eða handleggur.
    const h = new THREE.Vector3().crossVectors(UP, n).normalize();
    x.copy(h.multiplyScalar(Math.sign(x.dot(h)) || 1));
  } else {
    x.addScaledVector(n, -x.dot(n));
    if (x.lengthSq() < 1e-4) x.set(1, 0, 0).addScaledVector(n, -n.x);
  }
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, n).normalize();
  setQuat(b, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n, z)));
}

function dragMove(s, x, y, sx, sy) {
  const a = W.blobs.get(s.id);
  if (!a) return;
  const old = [...a.pos];

  // Hrista: þrjár stefnubreytingar (minnst 25 px hver sveifla) innan 0,9 sek.
  // losa klípuna af leirhlutnum.
  if (!s.single && ui.tool === 'hand') {
    const t = now();
    for (const [v, key] of [[sx, 'lastSX'], [sy, 'lastSY']]) {
      if (!v) continue;
      const run = s[key];
      if (Math.sign(v) === Math.sign(run) || !run) s[key] = run + v;
      else {
        if (Math.abs(run) > 25) s.shake.push(t);
        s[key] = v;
      }
    }
    s.shake = s.shake.filter((ts) => t - ts < 900);
    if (s.shake.length >= 3) detach(s);
  }

  // Á snertiskjá lyftist leirinn upp fyrir fingurinn svo barnið sjái hvert hann fer.
  if (s.touch) { s.lift = Math.min(LIFT_PX, (s.lift || 0) + 6); y -= s.lift; }
  const other = w.pickBlob(x, y, s.group, 20);
  if (other) {
    const ob = other.blob;
    const h = w.hitBlob(ob, x, y);
    const p = h ? h.point : other.point;
    const n = h ? h.normal.normalize() : other.point.clone().sub(V(ob.pos)).normalize();
    // Langur hlutur sem haldið er í annan endann festist á endanum og vísar út (hönd, fótur);
    // ef haldið er um miðjuna leggst hann upp að (augabrún).
    const endOn = s.single && s.endGrab && isLong(a);
    if (endOn) pointAlong(a, n, s.endGrab);
    else if (s.single) alignTo(a, n);
    const ext = w.extentWorld(a, n.clone().negate());
    const target = p.clone().addScaledVector(n, ext * (endOn ? 0.75 : 0.55));
    w.moveGroup(s.group, target.x - a.pos[0], target.y - a.pos[1], target.z - a.pos[2]);
    if (s.snapTo !== ob.id) { sfx.pick(); sfx.buzz(6); }
    s.snapTo = ob.id;
  } else {
    const q = w.rayPlane(x, y, s.planeY);
    if (!q) return;
    w.moveGroup(s.group, q.x + s.offset[0] - a.pos[0], s.planeY - a.pos[1], q.z + s.offset[1] - a.pos[2]);
    s.snapTo = null;
  }
  const mv = new THREE.Vector3(a.pos[0] - old[0], 0, a.pos[2] - old[2]);
  if (Math.hypot(mv.x, a.pos[1] - old[1], mv.z) > 0.005) s.changed = true;
  if (s.single && !s.snapTo) roll(s, a, mv, sx, sy);
}

// Rúllun: hringhreyfing gerir kúlu, bein hreyfing fram og til baka gerir pylsu.
function roll(s, a, mv, sx, sy) {
  const d = mv.length();
  if (d > 1e-4 && !a.form) {
    const long = a.s[0] > 1.3 && a.s[0] > a.s[2] * 1.2;
    let axis, ang;
    if (long) {
      axis = new THREE.Vector3(1, 0, 0).applyQuaternion(Q(a.quat));
      const across = mv.clone().addScaledVector(axis, -mv.dot(axis));
      ang = across.length() / (a.r * a.s[1]);
      if (new THREE.Vector3().crossVectors(UP, across).dot(axis) < 0) ang = -ang;
    } else {
      axis = new THREE.Vector3(mv.z, 0, -mv.x).normalize();
      ang = d / a.r;
    }
    setQuat(a, Q(a.quat).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, ang)).normalize());
  }
  s.acc[0] += sx; s.acc[1] += sy;
  const al = Math.hypot(s.acc[0], s.acc[1]);
  if (al < 14) return;
  const nd = [s.acc[0] / al, s.acc[1] / al];
  const world = d > 1e-6 ? mv.clone().normalize() : null;
  s.acc = [0, 0];
  if (!s.dir) { s.dir = nd; s.axis = nd; s.run = 1; return; }
  const dot = nd[0] * s.dir[0] + nd[1] * s.dir[1];
  const turn = Math.atan2(s.dir[0] * nd[1] - s.dir[1] * nd[0], dot);
  const collinear = Math.abs(nd[0] * s.axis[0] + nd[1] * s.axis[1]) > 0.85;
  if (collinear) s.run++; else { s.axis = nd; s.run = 1; s.straightRev = 0; }
  if (dot < -0.4) {
    s.turn = 0;
    if (collinear && s.run >= 3) {
      s.straightRev++;
      if (s.straightRev >= 2 && world) sausageStep(a, world);
    } else {
      ballStep(a, s);
    }
  } else if (Math.abs(turn) < 1.3) {
    s.turn = !s.turn || Math.sign(turn) === Math.sign(s.turn) ? s.turn + turn : turn;
    if (Math.abs(s.turn) >= Math.PI * 2) { s.turn = 0; ballStep(a, s); }
  }
  s.dir = nd;
}

function detach(s) {
  const a = W.blobs.get(s.id);
  const partners = a.links.map((id) => W.blobs.get(id)).filter(Boolean);
  for (const o of partners) o.links = o.links.filter((id) => id !== a.id);
  a.links = [];
  w.regroup();
  for (const g of new Set(partners.map((o) => o.group))) w.settle(g);
  s.group = a.group;
  s.single = true;
  s.shake = [];
  s.snapTo = null;
  s.changed = true;
  w.rebuild(a);
  sfx.unstick();
  sfx.buzz(25);
}

function endDrag(s, x, y) {
  const a = W.blobs.get(s.id);
  if (!a) return;
  const target = s.snapTo && W.blobs.get(s.snapTo);
  if (target) {
    if (ui.tool === 'mix' && s.single && w.members(target.group).length === 1) merge(s, a, target);
    else stick(s, a, target);
    return;
  }
  const tub = tubAt(x, y, 1.1);
  if (tub) { backToTub(s, tub); return; }
  if (overShelf(x, y)) { toShelf(s); return; }
  w.settle(s.group, (low) => {
    sfx.thud();
    if (low) w.squash(low.id, 0.6);
    if (s.changed) w.commit(s.before);
    else w.save();
  });
}

function stick(s, a, b) {
  a.links.push(b.id);
  b.links.push(a.id);
  for (const m of w.members(a.group)) m.group = b.group;
  rebuildGroup(b.group);
  w.squash(a.id, 1.1);
  w.squash(b.id, 0.5);
  sfx.plop(Math.min(1, a.r / MAX_R));
  sfx.buzz(30);
  w.settle(b.group, () => w.commit(s.before));
}

// Blanda: tvær klípur hnoðaðar í eina, marmaralitaða.
function merge(s, a, b) {
  const va = a.r ** 3, vb = b.r ** 3, tot = va + vb;
  const cols = new Map();
  for (const { c, f } of a.colors) cols.set(c, (cols.get(c) || 0) + (f * va) / tot);
  for (const { c, f } of b.colors) cols.set(c, (cols.get(c) || 0) + (f * vb) / tot);
  let list = [...cols.entries()].map(([c, f]) => ({ c, f })).sort((p, q) => q.f - p.f).slice(0, 4);
  const sum = list.reduce((t, v) => t + v.f, 0);
  list = list.map((v) => ({ c: v.c, f: v.f / sum }));
  b.colors = list;
  b.mix = list.length > 1 ? Math.min(a.mix, b.mix) * 0.5 : 0;
  b.r = Math.cbrt(tot);
  b.s = [1, 1, 1];
  delete b.form;
  b.lump = Math.max(b.lump, 0.12);
  b.marks = [];
  b.clips = [];
  w.removeBlob(a.id);
  restOnFloor(b);
  w.rebuild(b);
  w.squash(b.id, 1.2);
  sfx.squish(1);
  sfx.plop(0.6);
  sfx.buzz(30);
  w.settle(b.group, () => w.commit(s.before));
}

function animateAway(s, pt, done) {
  const ms = w.members(s.group);
  const target = w.rayPlane(pt[0], pt[1], TAKE_H) || V(ms[0].pos);
  const start = ms.map((b) => [...b.pos]);
  w.busyGroups.add(s.group);
  w.tween(300, (k) => {
    const e = k * k;
    ms.forEach((b, i) => {
      b.pos[0] = start[i][0] + (target.x - start[i][0]) * e;
      b.pos[1] = start[i][1] + (target.y - start[i][1]) * e;
      b.pos[2] = start[i][2] + (target.z - start[i][2]) * e;
      w.syncMesh(b);
      W.meshes.get(b.id).scale.setScalar(1 - 0.85 * e);
    });
  }, () => {
    w.busyGroups.delete(s.group);
    for (const b of ms) w.removeBlob(b.id);
    for (const o of W.blobs.values()) w.markDirty(o);
    done();
  });
}

function backToTub(s, el) {
  const r = el.getBoundingClientRect();
  animateAway(s, [(r.left + r.right) / 2, (r.top + r.bottom) / 2], () => {
    sfx.popIn();
    sfx.buzz(15);
    w.commit(s.before);
  });
}

// ---------- Hillan ----------
function toShelf(s) {
  const ms = w.members(s.group);
  const c = w.groupCenter(s.group);
  let bottom = Infinity;
  for (const b of ms) bottom = Math.min(bottom, b.pos[1] - w.extentWorld(b, DOWN));
  const rel = ms.map((b) => ({ ...JSON.parse(JSON.stringify(b)), pos: [b.pos[0] - c.x, b.pos[1] - bottom, b.pos[2] - c.z] }));
  addToShelf({ thumb: w.thumbnail(s.group), blobs: rel });
  animateAway(s, [s.x, 20], () => {
    sfx.popIn();
    sfx.buzz(15);
    w.commit(s.before);
  });
}

function fromShelf(e, item) {
  sfx.unlock();
  if (ui.mode === 'studio') { studio.addActor(e, item); return; }
  if (ui.mode === 'wire') { wire.load(e, item); return; }
  const before = w.snapshot();
  const p = w.rayPlane(e.clientX, e.clientY + 60, LIFT) || new THREE.Vector3();
  const idMap = new Map();
  for (const o of item.blobs) idMap.set(o.id, W.nextId++);
  const g = Math.min(...idMap.values());
  let grab = null, best = Infinity;
  for (const o of item.blobs) {
    const b = JSON.parse(JSON.stringify(o));
    b.id = idMap.get(o.id);
    b.links = o.links.filter((id) => idMap.has(id)).map((id) => idMap.get(id));
    b.group = g;
    b.pos = [p.x + o.pos[0], LIFT + o.pos[1], p.z + o.pos[2]];
    W.blobs.set(b.id, b);
    const d = Math.hypot(o.pos[0], o.pos[2]);
    if (d < best) { best = d; grab = b; }
  }
  rebuildGroup(g);
  const st = dragState(grab, grab.pos[1], [grab.pos[0] - p.x, grab.pos[2] - p.z]);
  active.set(e.pointerId, { ...st, before, changed: true, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: now() });
  sfx.pick();
  sfx.buzz(10);
}

// ---------- Standurinn: lyfta leirhlut upp á pinna og snúa honum í allar áttir ----------
const putBtn = document.getElementById('putdown');
function showPut() { putBtn.hidden = w.heldGroup() === null; }
w.onChange(showPut);

function toggleHold(s) {
  const b = W.blobs.get(s.id);
  if (!b || w.busyGroups.has(b.group)) return;
  if (b.group === w.heldGroup()) { release(); return; }
  if (w.heldGroup() !== null) { release(() => hold(b, w.snapshot())); return; }
  hold(b, s.before);
}

function hold(b, before) {
  const g = b.group;
  const ms = w.members(g);
  // Pinninn fer í stærstu klípuna.
  const core = ms.reduce((m, o) => (o.r ** 3 * o.s[0] * o.s[1] * o.s[2] > m.r ** 3 * m.s[0] * m.s[1] * m.s[2] ? o : m), ms[0]);
  const P = V(core.pos);
  let R = 0;
  for (const o of ms) R = Math.max(R, V(o.pos).distanceTo(P) + o.r * Math.max(...o.s));
  const y0 = P.y, y1 = Math.max(1.5, R + 0.35);
  W.held = { id: core.id, p: [P.x, y0, P.z], q: [0, 0, 0, 1] };
  w.updateStand();
  const start = ms.map((o) => o.pos[1]);
  w.busyGroups.add(g);
  sfx.stretch(0.5);
  w.tween(420, (k) => {
    const e = k * k * (3 - 2 * k);
    W.held.p[1] = y0 + (y1 - y0) * e;
    ms.forEach((o, i) => { o.pos[1] = start[i] + (y1 - y0) * e; w.syncMesh(o); });
    w.updateStand();
  }, () => {
    w.busyGroups.delete(g);
    rebuildGroup(g);
    sfx.ding();
    sfx.buzz(15);
    ui.tool = 'hand';
    renderTools(undefined, settings.level().tools);
    w.commit(before);
  });
}

/**
 * Leggur leirhlutinn á borðið eins og hann snýr á standinum (það sem barnið sér). Ef hann er
 * nærri því uppréttur, á hvolfi eða á hliðinni er hann réttur af svo hann standi eða liggi beint.
 */
function release(done) {
  const g = w.heldGroup();
  if (g === null || w.busyGroups.has(g)) return;
  const before = w.snapshot();
  const u = UP.clone().applyQuaternion(Q(W.held.q));
  let to = null;
  if (Math.abs(u.y) > 0.86) to = new THREE.Vector3(0, Math.sign(u.y), 0);
  else if (Math.abs(u.y) < 0.5) to = new THREE.Vector3(u.x, 0, u.z).normalize();
  const delta = to ? new THREE.Quaternion().setFromUnitVectors(u, to) : new THREE.Quaternion();
  const P = V(W.held.p);
  const ms = w.members(g);
  const start = ms.map((o) => ({ pos: V(o.pos), quat: Q(o.quat) }));
  const I = new THREE.Quaternion();
  w.busyGroups.add(g);
  w.tween(380, (k) => {
    const q = I.clone().slerp(delta, k * k * (3 - 2 * k));
    ms.forEach((o, i) => {
      const p = start[i].pos.clone().sub(P).applyQuaternion(q).add(P);
      o.pos = [p.x, p.y, p.z];
      const nq = start[i].quat.clone().premultiply(q);
      o.quat = [nq.x, nq.y, nq.z, nq.w];
      w.syncMesh(o);
    });
  }, () => {
    w.busyGroups.delete(g);
    W.held = null;
    w.updateStand();
    w.settle(g, (low) => {
      sfx.thud();
      if (low) w.squash(low.id, 0.6);
      w.commit(before);
      if (done) done();
    });
  });
}

function turnHeld(dx, dy) {
  const g = w.heldGroup();
  if (g === null || w.busyGroups.has(g)) return;
  const right = new THREE.Vector3().setFromMatrixColumn(w.camera.matrixWorld, 0);
  const q = new THREE.Quaternion().setFromAxisAngle(UP, dx * 0.012)
    .multiply(new THREE.Quaternion().setFromAxisAngle(right, dy * 0.012));
  w.turnGroup(g, q, V(W.held.p));
  const h = Q(W.held.q).premultiply(q).normalize();
  W.held.q = [h.x, h.y, h.z, h.w];
  const t = now();
  if (!turnHeld.t || t - turnHeld.t > 120) { turnHeld.t = t; sfx.tick(); }
}

// Klípa (og það sem á henni hangir) losnar af leirhlutnum á standinum og má festa annars staðar.
function pluck(s, x, y) {
  const b = W.blobs.get(s.id);
  const keep = new Set([W.held.id]);
  const stack = [W.held.id];
  while (stack.length) {
    const o = W.blobs.get(stack.pop());
    for (const id of o.links) if (id !== b.id && !keep.has(id)) { keep.add(id); stack.push(id); }
  }
  for (const id of b.links.filter((i) => keep.has(i))) {
    const o = W.blobs.get(id);
    o.links = o.links.filter((i) => i !== b.id);
    b.links = b.links.filter((i) => i !== id);
  }
  w.regroup();
  rebuildGroup(b.group);
  rebuildGroup(w.heldGroup());
  const q = w.rayPlane(x, y, b.pos[1]) || V(b.pos);
  Object.assign(s, dragState(b, b.pos[1], [b.pos[0] - q.x, b.pos[2] - q.z]), { changed: true, endGrab: grabEnd(b, s.hit && s.hit.point) });
  sfx.unstick();
  sfx.buzz(15);
}

// Sveifla: hluti á leirhlutnum á standinum snýst um festinguna sína og fylgir fingrinum,
// t.d. hönd sem á að vísa út. Dreginn langt frá losnar hann og má festa annars staðar.
function startSwing(s) {
  const b = W.blobs.get(s.id);
  const keep = new Set([W.held.id]);
  const stack = [W.held.id];
  while (stack.length) {
    const o = W.blobs.get(stack.pop());
    for (const id of o.links) if (id !== b.id && !keep.has(id)) { keep.add(id); stack.push(id); }
  }
  const parent = W.blobs.get(b.links.find((i) => keep.has(i)));
  if (!parent) return false;
  const sub = w.members(b.group).filter((o) => !keep.has(o.id));
  const out = V(b.pos).sub(V(parent.pos)).normalize();
  const J = V(parent.pos).addScaledVector(out, w.extentWorld(parent, out) * 0.9);
  const js = w.toScreen(J);
  const long = isLong(b);
  let sx = 1;
  if (long) {
    const x = new THREE.Vector3(1, 0, 0).applyQuaternion(Q(b.quat));
    // Endinn sem gripið var í vísar út; annars sá sem fjær er festingunni.
    sx = grabEnd(b, s.hit && s.hit.point) || (x.dot(out) >= 0 ? 1 : -1);
  }
  s.mode = 'swing';
  s.sw = {
    b, parent, J, out, long, sx, L: Math.max(0.05, V(b.pos).distanceTo(J)),
    start: sub.map((o) => ({ o, pos: V(o.pos), quat: Q(o.quat) })),
    bPos: V(b.pos), bQuat: Q(b.quat), dir0: V(b.pos).sub(J).normalize(),
    g0: Math.hypot(s.x0 - js.x, s.y0 - js.y),
  };
  s.changed = true;
  sfx.pick();
  sfx.buzz(8);
  return true;
}

function swingMove(s, x, y) {
  const S = s.sw;
  const js = w.toScreen(S.J);
  if (Math.hypot(x - js.x, y - js.y) > S.g0 + Math.max(110, S.g0)) {
    // Dregið langt: losnar og festist þar sem honum er sleppt.
    for (const st of S.start) { st.o.pos = st.pos.toArray(); st.o.quat = st.quat.toArray(); w.syncMesh(st.o); }
    pluck(s, x, y);
    dragMove(s, x, y, 0, 0);
    return;
  }
  const view = w.camera.getWorldDirection(new THREE.Vector3());
  const F = w.setRay(x, y).intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(view, S.J), new THREE.Vector3());
  if (!F) return;
  const d = F.sub(S.J);
  if (d.lengthSq() < 1e-6) return;
  d.normalize();
  // Ekki inn í leirinn.
  const k = d.dot(S.out);
  if (k < -0.15) d.addScaledVector(S.out, -0.15 - k).normalize();
  let nq, np;
  if (S.long) {
    const x0 = new THREE.Vector3(1, 0, 0).applyQuaternion(S.bQuat).multiplyScalar(S.sx);
    nq = S.bQuat.clone().premultiply(new THREE.Quaternion().setFromUnitVectors(x0, d));
    np = S.J.clone().addScaledVector(d, S.b.r * S.b.s[0] * 0.75);
  } else {
    nq = S.bQuat.clone().premultiply(new THREE.Quaternion().setFromUnitVectors(S.dir0, d));
    np = S.J.clone().addScaledVector(d, S.L);
  }
  // Sama hreyfing á allt sem hangir á hlutanum (t.d. lófi á hendi).
  const M = new THREE.Matrix4().compose(np, nq, new THREE.Vector3(1, 1, 1))
    .multiply(new THREE.Matrix4().compose(S.bPos, S.bQuat, new THREE.Vector3(1, 1, 1)).invert());
  const mq = nq.clone().multiply(S.bQuat.clone().invert());
  for (const st of S.start) {
    const p = st.pos.clone().applyMatrix4(M);
    st.o.pos = [p.x, p.y, p.z];
    const q = st.quat.clone().premultiply(mq).normalize();
    st.o.quat = [q.x, q.y, q.z, q.w];
    w.syncMesh(st.o);
  }
  w.markDirty(S.b);
  w.markDirty(S.parent);
}

function endSwing(s) {
  rebuildGroup(w.heldGroup());
  sfx.plop(0.3);
  sfx.buzz(15);
  w.commit(s.before);
}

putBtn.addEventListener('click', () => { sfx.unlock(); release(); });

// ---------- Aðdráttur: tveir fingur á auðu borði, eða músarhjól ----------
function startZoom(pid, [firstId, first], x, y) {
  if (first.mode === 'spin' && Math.abs(first.turned) > 0.01) w.commit(first.before);
  first.mode = 'zoomPartner';
  first.partner = pid;
  active.set(pid, { mode: 'zoom', partner: firstId, x, y, x0: x, y0: y, t0: now(), mx: (x + first.x) / 2, my: (y + first.y) / 2, d: Math.max(20, Math.hypot(x - first.x, y - first.y)) });
}
function zoomMove(z) {
  const f = z && active.get(z.partner);
  if (!f) return;
  const mx = (z.x + f.x) / 2, my = (z.y + f.y) / 2, d = Math.max(20, Math.hypot(z.x - f.x, z.y - f.y));
  w.zoomAt(z.mx, z.my, d / z.d, mx - z.mx, my - z.my);
  z.mx = mx; z.my = my; z.d = d;
}
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (ui.mode === 'studio') { studio.zoomBy(Math.exp(-e.deltaY * 0.0015)); return; }
  if (space() || active.size) return;
  w.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
}, { passive: false });
const zoomBtn = document.getElementById('zoomout');
w.onView((v) => { zoomBtn.hidden = v.z < 1.02; });
zoomBtn.addEventListener('click', () => { sfx.unlock(); sfx.whoosh(); w.resetView(); });

// ---------- Pota, klípa út odd, fletja (halda fingri eða þrír fingur) ----------
function poke(s) {
  const b = W.blobs.get(s.id);
  if (!b) return;
  const h = w.hitBlob(b, s.x0, s.y0);
  const local = h ? h.local : W.meshes.get(b.id).worldToLocal(s.hit.point.clone());
  const size = b.r * Math.min(...b.s);
  b.marks.push({ type: 'dent', d: paramDir(b, local.toArray()), depth: Math.min(0.12, 0.3 * size), rad: 0.32 });
  w.rebuild(b);
  w.squash(b.id, 0.3);
  sfx.poke();
  sfx.buzz(15);
  w.commit(s.before);
}

function startPinch(pid, first, b, x, y) {
  const mx = (x + first.x) / 2, my = (y + first.y) / 2;
  const h = w.hitBlob(b, mx, my) || w.hitBlob(b, x, y) || w.hitBlob(b, first.x, first.y);
  if (!h) return;
  const firstId = [...active.entries()].find(([, v]) => v === first)[0];
  const mark = { type: 'pull', d: paramDir(b, h.local.toArray()), amt: 0, rad: 0.5 };
  b.marks.push(mark);
  active.set(pid, {
    mode: 'pinch', id: b.id, group: b.group, before: first.before, partner: firstId,
    mark, startDist: Math.max(30, Math.hypot(x - first.x, y - first.y)), wasLifted: first.mode === 'drag',
    x, y, x0: x, y0: y, t0: now(),
  });
  first.mode = 'pinchPartner';
  first.partner = pid;
  sfx.stretch(0.2);
}

function pinchMove(p) {
  if (!p) return;
  const f = active.get(p.partner);
  const b = W.blobs.get(p.id);
  if (!f || !b) return;
  const k = clamp((p.startDist - Math.hypot(p.x - f.x, p.y - f.y)) / p.startDist, 0, 1);
  const amt = k * 0.6 * b.r;
  if (Math.abs(amt - p.mark.amt) > 0.01) {
    if (amt > p.mark.amt + 0.04) { sfx.stretch(k); sfx.buzz(5); }
    p.mark.amt = amt;
    w.markDirty(b);
  }
}

function endPinch(p) {
  const b = W.blobs.get(p.id);
  if (!b) return;
  const pulled = p.mark.amt >= 0.01;
  if (!pulled) b.marks = b.marks.filter((m) => m !== p.mark);
  else { sfx.squish(0.6); sfx.buzz(15); }
  w.rebuild(b);
  w.settle(b.group, () => { if (pulled || p.wasLifted) w.commit(p.before); });
}

// Halda fingri kyrrum á klípu: hún fletst smám saman út (eins og að þrýsta á alvöru leir).
const HOLD_MS = 600;
w.onFrame(() => {
  let any = false;
  const t = now();
  for (const s of active.values()) {
    if (s.mode !== 'press' || ui.tool !== 'hand' || s.flatDone) continue;
    const b = W.blobs.get(s.id);
    if (!b || w.members(b.group).length > 1 || b.group === w.heldGroup() || w.busyGroups.has(b.group)) continue;
    if (Math.hypot(s.x - s.x0, s.y - s.y0) > 10) continue;
    any = true;
    if (t - s.t0 < HOLD_MS || t - (s.lastFlat || 0) < 130) continue;
    s.lastFlat = t;
    if (!flattenStep(b, 0.88)) { s.flatDone = true; sfx.thud(); sfx.buzz(20); continue; }
    s.flattened = true;
    restOnFloor(b);
    w.rebuild(b);
    w.squash(b.id, 0.35);
    sfx.squish(0.5);
    sfx.buzz(8);
  }
  return any;
});

function threeFingers(pid, b, others) {
  const before = others[0].before;
  for (const o of others) o.mode = 'none';
  active.set(pid, { mode: 'none', group: b.group, x0: 0, y0: 0, t0: now() });
  flattenStep(b, 0.6);
  restOnFloor(b);
  rebuildGroup(b.group);
  w.squash(b.id, 1.2);
  sfx.thud();
  sfx.buzz(30);
  w.settle(b.group, () => w.commit(before));
}

// ---------- Kökukefli ----------
function rollerMove(s, x, y, sx, sy) {
  const b = W.blobs.get(s.id);
  if (!b || !w.hitBlob(b, x, y)) return;
  s.acc += Math.hypot(sx, sy);
  if (s.acc < 36) return;
  s.acc = 0;
  if (!flattenStep(b)) return;
  s.changed = true;
  restOnFloor(b);
  rebuildGroup(b.group);
  sfx.squish(0.6);
  sfx.buzz(8);
}

function endShapeEdit(s) {
  if (s.changed) w.settle(s.group, () => w.commit(s.before));
}

// ---------- Tannstöngull og gaffall ----------
function grooveMove(s, x, y) {
  const b = W.blobs.get(s.id);
  if (!b) return;
  const h = w.hitBlob(b, x, y);
  if (!h) { s.last = null; s.cur = null; return; }
  const P = h.local;
  if (!s.last) { s.last = P.clone(); return; }
  const D = P.clone().sub(s.last);
  if (D.length() < 0.03) return;
  const fork = ui.tool === 'fork';
  const offs = fork ? [-0.08, 0, 0.08] : [0];
  const side = new THREE.Vector3().crossVectors(h.localNormal, D).normalize();
  if (!s.cur || s.cur[0].pts.length > 160) {
    s.cur = offs.map((o) => ({
      type: 'groove', depth: fork ? 0.028 : 0.04, rad: (fork ? 0.042 : 0.055) / b.r,
      pts: [paramDir(b, s.last.clone().addScaledVector(side, o).toArray())],
    }));
    b.marks.push(...s.cur);
  }
  offs.forEach((o, i) => s.cur[i].pts.push(paramDir(b, P.clone().addScaledVector(side, o).toArray())));
  s.last = P.clone();
  s.changed = true;
  w.markDirty(b);
  const t = now();
  if (t - s.lastSound > 90) { s.lastSound = t; sfx.scratch(); sfx.buzz(4); }
}

function endGroove(s, tap) {
  const b = W.blobs.get(s.id);
  if (!b) return;
  if (tap && !s.changed) {
    // Tannstöngull potar lítið gat; gaffall þrjú.
    const h = w.hitBlob(b, s.x0, s.y0);
    if (!h) return;
    let side = new THREE.Vector3().crossVectors(h.localNormal, new THREE.Vector3(0, 0, 1));
    if (side.lengthSq() < 0.05) side = new THREE.Vector3(1, 0, 0);
    side.normalize();
    for (const o of ui.tool === 'fork' ? [-0.08, 0, 0.08] : [0]) {
      b.marks.push({ type: 'dent', d: paramDir(b, h.local.clone().addScaledVector(side, o).toArray()), depth: 0.04, rad: 0.06 / b.r });
    }
    w.rebuild(b);
    sfx.poke();
    sfx.buzz(10);
    w.commit(s.before);
    return;
  }
  if (s.changed) { w.rebuild(b); w.commit(s.before); }
}

// ---------- Stimplar og augnastimpill ----------
function shapePoints(kind) {
  const pts = [];
  if (kind === 'star') {
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.45 : 1;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  } else if (kind === 'heart') {
    for (let i = 0; i <= 32; i++) {
      const t = (i / 32) * Math.PI * 2;
      pts.push([(16 * Math.sin(t) ** 3) / 17, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 + 0.1]);
    }
  } else {
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      pts.push([Math.cos(a) * 0.9, Math.sin(a) * 0.9]);
    }
  }
  return pts;
}

function tapTool(s) {
  const b = W.blobs.get(s.id);
  if (!b) return;
  const h = w.hitBlob(b, s.x0, s.y0);
  if (!h) return;
  if (ui.tool === 'stamp') {
    const N = h.localNormal.clone().normalize();
    const T = new THREE.Vector3().crossVectors(N, Math.abs(N.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0)).normalize();
    const B = new THREE.Vector3().crossVectors(N, T);
    const R = clamp(0.4 * b.r * Math.min(...b.s), 0.07, 0.24);
    const pts = shapePoints(ui.stamp).map(([u, v]) => paramDir(b, h.local.clone().addScaledVector(T, u * R).addScaledVector(B, v * R).toArray()));
    b.marks.push({ type: 'groove', pts, depth: 0.03, rad: 0.04 / b.r });
    w.rebuild(b);
    w.squash(b.id, 0.4);
    sfx.stamp();
    sfx.buzz(20);
    w.commit(s.before);
  } else if (ui.tool === 'cutter') {
    cookie(b, ui.cutter);
    w.commit(s.before);
  } else if (ui.tool === 'eyes') {
    const n = h.normal.normalize();
    const eyeR = clamp(0.3 * b.r * Math.min(...b.s), 0.07, 0.2);
    const wp = h.point.clone().addScaledVector(n, eyeR * 0.5);
    const white = w.newBlob({ color: EYE_WHITE, r: eyeR, pos: wp.toArray() });
    const pupil = w.newBlob({ color: EYE_BLACK, r: eyeR * 0.48, pos: wp.clone().addScaledVector(n, eyeR * 0.78).toArray() });
    white.links.push(b.id, pupil.id);
    b.links.push(white.id);
    pupil.links.push(white.id);
    white.group = pupil.group = b.group;
    rebuildGroup(b.group);
    w.squash(white.id, 1);
    sfx.plop(0.2);
    setTimeout(() => sfx.plop(0.05), 90);
    sfx.buzz(20);
    w.commit(s.before);
  }
}

// ---------- Kökuform ----------
// Klípan verður að flatri köku í lögun formsins. Rúmmálið helst svipað.
function cookie(b, form) {
  const single = w.members(b.group).length === 1;
  const vol = b.s[0] * b.s[1] * b.s[2];
  const ny = Math.min(b.s[1], 0.4);
  const side = Math.min(2.6, Math.sqrt((vol / ny) * 1.25));
  b.s = [side, ny, side];
  b.form = form;
  b.lump = 0;
  b.marks = b.marks.filter((m) => m.type !== 'pull');
  unclip(b);
  if (single) {
    // Leggst flöt á borðið og snýr upp að barninu.
    setQuat(b, new THREE.Quaternion());
    restOnFloor(b);
  }
  w.rebuild(b);
  w.squash(b.id, 0.7);
  sfx.stamp();
  setTimeout(() => sfx.plop(0.2), 80);
  sfx.buzz(25);
}

// ---------- Leirhnífur ----------
const trails = [];
function drawTrails() {
  const t = now();
  fxc.clearRect(0, 0, fx.width, fx.height);
  const dpr = fx.width / window.innerWidth;
  const live = [...active.values()].filter((s) => s.mode === 'knife').map((s) => ({ path: s.path, a: 1 }));
  const fading = trails.map((tr) => ({ path: tr.path, a: 1 - (t - tr.t) / 400 }));
  for (const { path, a } of [...live, ...fading]) {
    if (a <= 0 || path.length < 2) continue;
    fxc.strokeStyle = `rgba(255,255,255,${0.85 * a})`;
    fxc.lineWidth = 7 * dpr;
    fxc.lineCap = fxc.lineJoin = 'round';
    fxc.beginPath();
    path.forEach(([x, y], i) => (i ? fxc.lineTo(x * dpr, y * dpr) : fxc.moveTo(x * dpr, y * dpr)));
    fxc.stroke();
  }
  for (let i = trails.length - 1; i >= 0; i--) if (t - trails[i].t > 400) trails.splice(i, 1);
}
w.onFrame(() => { if (trails.length) drawTrails(); return false; });

function distToPath(path, px, py) {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i];
    const abx = bx - ax, aby = by - ay, l = abx * abx + aby * aby;
    const t = l ? clamp(((px - ax) * abx + (py - ay) * aby) / l, 0, 1) : 0;
    best = Math.min(best, Math.hypot(px - ax - abx * t, py - ay - aby * t));
  }
  return best;
}

function endKnife(s) {
  trails.push({ path: s.path, t: now() });
  const path = s.path;
  if (path.length < 2) return;
  let changed = false;
  for (const b of [...W.blobs.values()]) {
    if (w.busyGroups.has(b.group)) continue;
    const c = V(b.pos);
    const sc = w.toScreen(c);
    const rs = w.screenRadius(c, b.r * Math.max(...b.s));
    const dmin = distToPath(path, sc.x, sc.y);
    if (dmin > rs) continue;
    const [ax, ay] = path[0], [bx, by] = path[path.length - 1];
    const outside = Math.hypot(ax - sc.x, ay - sc.y) > rs && Math.hypot(bx - sc.x, by - sc.y) > rs;
    if (outside && dmin < rs * 0.75 && w.members(b.group).length === 1) {
      cutBlob(b, path);
      changed = true;
      continue;
    }
    // Annars: djúp, mjó rás (t.d. munnur).
    const pts = [];
    for (const [px, py] of path) {
      const h = w.hitBlob(b, px, py);
      if (h) pts.push(paramDir(b, h.local.toArray()));
    }
    if (pts.length >= 2) {
      b.marks.push({ type: 'groove', pts, depth: Math.min(0.07, 0.2 * b.r), rad: 0.035 / b.r });
      w.rebuild(b);
      changed = true;
    }
  }
  if (changed) {
    sfx.cut();
    sfx.buzz(25);
    w.commit(s.before);
  }
}

function cutBlob(b, path) {
  const p0 = w.rayPlane(path[0][0], path[0][1], b.pos[1]);
  const p1 = w.rayPlane(path[path.length - 1][0], path[path.length - 1][1], b.pos[1]);
  if (!p0 || !p1) return;
  const D = p1.clone().sub(p0).setY(0).normalize();
  const Nw = new THREE.Vector3(-D.z, 0, D.x);
  const C = V(b.pos);
  const ext = w.extentWorld(b, Nw);
  const o = clamp(p0.clone().sub(C).dot(Nw), -0.5 * ext, 0.5 * ext);
  const nl = Nw.clone().applyQuaternion(Q(b.quat).invert());
  const half = w.newBlob({ color: '#ffffff', r: b.r, pos: b.pos, quat: b.quat });
  const copy = JSON.parse(JSON.stringify(b));
  Object.assign(half, {
    colors: copy.colors, mix: copy.mix, s: copy.s, lump: copy.lump, seed: copy.seed, axis: copy.axis, marks: copy.marks, clips: copy.clips,
  });
  b.clips.push({ u: nl.toArray(), t: o });
  half.clips.push({ u: nl.clone().negate().toArray(), t: -o });
  const from = [...b.pos];
  w.rebuild(b);
  w.rebuild(half);
  w.busyGroups.add(b.group);
  w.busyGroups.add(half.group);
  w.tween(220, (k) => {
    const e = 1 - (1 - k) ** 2;
    for (const [x, sg] of [[b, -1], [half, 1]]) {
      x.pos[0] = from[0] + Nw.x * 0.14 * e * sg;
      x.pos[2] = from[2] + Nw.z * 0.14 * e * sg;
      w.syncMesh(x);
    }
  }, () => {
    w.busyGroups.delete(b.group);
    w.busyGroups.delete(half.group);
    w.settle(b.group);
    w.settle(half.group);
  });
}

// ---------- Snúningsdiskur ----------
function spinMove(s, x, y) {
  const p = w.rayPlane(x, y, DISC.H);
  if (!p) return;
  const a = Math.atan2(p.z - DISC.z, p.x - DISC.x);
  let d = a - s.ang;
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  s.ang = a;
  const theta = -d;
  w.disc.rotation.y += theta;
  for (const g of s.groups) w.rotateGroup(g, theta, DISC.x, DISC.z);
  s.turned += theta;
  if (Math.abs(s.turned - s.tickAt) > 0.4) { s.tickAt = s.turned; sfx.tick(); }
  w.requestRender();
}

// ---------- Afturkall og ræsing ----------
undoBtn.addEventListener('click', () => {
  sfx.unlock();
  if (space()) {
    if (space().undo()) { sfx.whoosh(); sfx.buzz(15); }
    return;
  }
  if (active.size || w.tweening()) return;
  if (w.undo()) {
    renderTubs(W.custom);
    sfx.whoosh();
    sfx.buzz(15);
  }
});

const updateUndo = () => { undoBtn.disabled = !(space() ? space().canUndo() : w.canUndo()); };
w.onChange(() => {
  updateUndo();
  setHint(W.blobs.size === 0 && active.size === 0);
});

function layout() {
  w.layoutCamera();
  studio.onResize();
  wire.onResize();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  fx.width = window.innerWidth * dpr;
  fx.height = window.innerHeight * dpr;
}
window.addEventListener('resize', layout);
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());

// ---------- Hamir: leirborð, vírgrind og myndaver ----------
const modeBtns = [...document.querySelectorAll('#modes [data-mode]')];
function setMode(m) {
  if (m === ui.mode) return;
  if (active.size || w.tweening()) return;
  if (space()) space().exit();
  closeCards();
  ui.mode = m;
  for (const k of Object.keys(SPACES)) document.body.classList.toggle(k, m === k);
  for (const b of modeBtns) b.classList.toggle('on', b.dataset.mode === m);
  if (space()) {
    w.setTableVisible(false);
    space().enter();
    setHint(false);
  } else {
    w.setTableVisible(true);
    w.layoutCamera();
    setHint(W.blobs.size === 0);
  }
  try { localStorage.setItem('klipa.hamur', m); } catch { /* */ }
  updateUndo();
  sfx.whoosh();
}
for (const b of modeBtns) b.addEventListener('click', () => { sfx.unlock(); setMode(b.dataset.mode); });
studio.initUI({ onUndoChange: updateUndo });
wire.initUI({ onUndoChange: updateUndo });
cinema.initUI({ onStudio: () => setMode('studio') });
initGate();
initCards();
initPanel();
// Aldursstig: verkfæri og vinnusvæði eftir aldri.
function applyLevel() {
  renderTools(undefined, settings.level().tools);
  if (!settings.level().wire && ui.mode === 'wire') setMode('table');
}
settings.onChange(applyLevel);
settings.apply();
window.__studio = studio.debug;
window.__wire = wire.debug;

layout();
w.load();
renderTubs(W.custom);
renderTools(() => sfx.unlock(), settings.level().tools);
renderShelf(fromShelf);
setHint(W.blobs.size === 0);
try { const m = localStorage.getItem('klipa.hamur'); if (SPACES[m] && (m !== 'wire' || settings.level().wire)) setMode(m); } catch { /* */ }
w.start();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Fyrir prófanir.
window.__klipa = {
  W, ui, active,
  blobs: () => [...W.blobs.values()],
  screenOf: (id) => w.toScreen(V(W.blobs.get(id).pos)),
  discScreen: () => w.toScreen(new THREE.Vector3(DISC.x, DISC.H, DISC.z)),
  toScreen: (a) => w.toScreen(V(a)),
};
