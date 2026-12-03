// Klípa — Áfangi 0: Leirtilfinningin.
// Ein leirdós. Klípa leir úr dósinni, rúlla kúlu, festa á aðra kúlu.
import * as THREE from 'three';
import { makeClayNormalMap, makeTableTexture } from './texture.js';
import { buildBlobGeometry } from './clay.js';
import * as sfx from './sound.js';

// Áfangi 0: rauð og hvít dós. Fleiri litir koma í Áfanga 1.
// band = liturinn á rendinni utan á dósinni.
const TUBS = [
  { color: '#e8473b', band: '#e8473b' },
  { color: '#f4efe4', band: '#cfc6b6' },
];
const TUB_GAP = 2.6;
const TUB_R = 1.05;
const TUB_TOP = 0.62;
const LIFT = 0.7;
const MIN_R = 0.22, MAX_R = 0.8, GROW_TIME = 2.4;
const START_LUMP = 0.2;
const SAVE_KEY = 'klipa.afangi0';

// ---------- Senan ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#f3e6cf');
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);

scene.add(new THREE.HemisphereLight('#fff7ea', '#c9a982', 1.3));
const sun = new THREE.DirectionalLight('#fff3e0', 2.4);
sun.position.set(-4, 11, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 30 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun);

const table = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ map: makeTableTexture(), roughness: 0.9 })
);
table.receiveShadow = true;
scene.add(table);

const clayNormal = makeClayNormalMap();
clayNormal.anisotropy = renderer.capabilities.getMaxAnisotropy();
const materials = new Map();
function clayMaterial(color) {
  let m = materials.get(color);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({
      color, roughness: 0.72, metalness: 0,
      normalMap: clayNormal, normalScale: new THREE.Vector2(0.55, 0.55),
      sheen: 0.35, sheenRoughness: 0.8, sheenColor: new THREE.Color('#ffffff'),
    });
    materials.set(color, m);
  }
  return m;
}

// Leirdósirnar.
function makeTub(def) {
  const tub = new THREE.Group();
  const plastic = new THREE.MeshStandardMaterial({ color: '#fbf7ef', roughness: 0.35, side: THREE.DoubleSide });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(TUB_R, TUB_R * 0.92, TUB_TOP + 0.08, 56, 1, true), plastic);
  wall.position.y = (TUB_TOP + 0.08) / 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(TUB_R, 0.07, 12, 56).rotateX(Math.PI / 2), plastic);
  rim.position.y = TUB_TOP + 0.08;
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(TUB_R * 0.975, TUB_R * 0.955, 0.22, 56, 1, true),
    new THREE.MeshStandardMaterial({ color: def.band, roughness: 0.5 })
  );
  band.position.y = 0.3;
  band.scale.setScalar(1.012);
  const capAngle = 0.35;
  const capScale = (TUB_R * 0.97) / Math.sin(capAngle);
  const clayTop = new THREE.Mesh(new THREE.SphereGeometry(1, 56, 12, 0, Math.PI * 2, 0, capAngle), clayMaterial(def.color));
  clayTop.scale.setScalar(capScale);
  clayTop.position.y = TUB_TOP - capScale * Math.cos(capAngle) - 0.02;
  for (const m of [wall, rim, band, clayTop]) { m.castShadow = true; m.receiveShadow = true; tub.add(m); }
  tub.userData = { color: def.color, taking: false };
  scene.add(tub);
  return tub;
}
const tubs = TUBS.map(makeTub);

// ---------- Gögn ----------
// Klípa: {id, color, r, lump, seed, axis, pos, quat, links:[id], group}
let blobs = new Map();
const meshes = new Map();
let nextId = 1;
const undoStack = [];

const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

function contactsFor(b) {
  const inv = tmpQ.set(b.quat[0], b.quat[1], b.quat[2], b.quat[3]).invert();
  const list = [];
  const rA = b.r;
  for (const id of b.links) {
    const o = blobs.get(id);
    if (!o) continue;
    const d = V(o.pos).sub(V(b.pos));
    const D = d.length();
    if (D < 1e-4) continue;
    let t = (D * D + rA * rA - o.r * o.r) / (2 * D);
    t = Math.min(Math.max(t, -0.3 * rA), 0.97 * rA);
    const discR = Math.sqrt(Math.max(rA * rA - t * t, (0.2 * rA) ** 2));
    d.divideScalar(D).applyQuaternion(inv);
    list.push({ u: [d.x, d.y, d.z], t, discR, band: Math.min(0.45 * discR, 0.5 * rA), bulge: 0.14 * discR });
  }
  // Borðið.
  if (b.pos[1] < b.r) {
    const t = Math.max(b.pos[1], 0.3 * rA);
    const discR = Math.sqrt(Math.max(rA * rA - t * t, 1e-4));
    const u = new THREE.Vector3(0, -1, 0).applyQuaternion(inv);
    list.push({ u: [u.x, u.y, u.z], t, discR, band: 0.35 * discR, bulge: 0.08 * discR });
  }
  return list;
}

function syncMesh(b) {
  const m = meshes.get(b.id);
  m.position.set(b.pos[0], b.pos[1], b.pos[2]);
  m.quaternion.set(b.quat[0], b.quat[1], b.quat[2], b.quat[3]);
}

function rebuild(b) {
  let m = meshes.get(b.id);
  const geo = buildBlobGeometry(b, contactsFor(b));
  if (!m) {
    m = new THREE.Mesh(geo, clayMaterial(b.color));
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.id = b.id;
    meshes.set(b.id, m);
    scene.add(m);
  } else {
    m.geometry.dispose();
    m.geometry = geo;
  }
  syncMesh(b);
  requestRender();
}

function removeBlob(id) {
  const m = meshes.get(id);
  if (m) { scene.remove(m); m.geometry.dispose(); meshes.delete(id); }
  blobs.delete(id);
}

const members = (g) => [...blobs.values()].filter((b) => b.group === g);

function moveGroup(g, dx, dy, dz) {
  for (const b of members(g)) {
    b.pos[0] += dx; b.pos[1] += dy; b.pos[2] += dz;
    syncMesh(b);
  }
  requestRender();
}

// ---------- Vistun og afturkall ----------
const snapshot = () => JSON.stringify({ v: 1, nextId, blobs: [...blobs.values()] });

function restore(json) {
  for (const id of [...meshes.keys()]) removeBlob(id);
  const s = JSON.parse(json);
  blobs = new Map(s.blobs.map((b) => [b.id, b]));
  nextId = s.nextId;
  for (const b of blobs.values()) rebuild(b);
  updateHint();
}

function save() {
  try { localStorage.setItem(SAVE_KEY, snapshot()); } catch { /* t.d. huliðsgluggi */ }
}

function commit(before) {
  undoStack.push(before);
  if (undoStack.length > 60) undoStack.shift();
  undoBtn.disabled = false;
  save();
  updateHint();
}

const undoBtn = document.getElementById('undo');
undoBtn.addEventListener('click', () => {
  sfx.unlock();
  if (!undoStack.length || active.size || tweens.length) return;
  restore(undoStack.pop());
  undoBtn.disabled = undoStack.length === 0;
  save();
  sfx.whoosh();
  sfx.buzz(15);
});

// ---------- Hreyfimyndir ----------
const tweens = [];
const busyGroups = new Set();
function tween(dur, fn, done) {
  tweens.push({ t0: performance.now(), dur, fn, done });
}
function squash(id, amount = 1) {
  const m = meshes.get(id);
  if (!m) return;
  tween(420, (k) => {
    const a = 0.16 * amount * Math.exp(-5 * k) * Math.cos(12 * k);
    m.scale.set(1 + a * 0.5, 1 - a, 1 + a * 0.5);
  }, () => m.scale.set(1, 1, 1));
}

// Lætur hlut falla niður á borðið svo neðsta klípan hvíli á því.
function settle(g, done) {
  const ms = members(g);
  if (!ms.length) { done && done(); return; }
  let low = ms[0];
  for (const b of ms) if (b.pos[1] - b.r < low.pos[1] - low.r) low = b;
  const dy = low.r * 0.9 - low.pos[1];
  const start = ms.map((b) => b.pos[1]);
  busyGroups.add(g);
  tween(Math.min(260, 120 + Math.abs(dy) * 160), (k) => {
    const e = k * k;
    ms.forEach((b, i) => { b.pos[1] = start[i] + dy * e; syncMesh(b); });
  }, () => {
    busyGroups.delete(g);
    for (const b of ms) rebuild(b);
    done && done(low);
  });
}

// ---------- Myndavél og staðsetning dósar ----------
function layout() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const a = camera.aspect;
  const k = a >= 1.3 ? 1 : 1.3 / a;
  camera.position.set(0, 9.5 * k, 10 * k);
  camera.lookAt(0, 0, 0.2);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  // Dósin neðst fyrir miðju.
  const r = new THREE.Raycaster();
  r.setFromCamera(new THREE.Vector2(0, -0.6), camera);
  const p = new THREE.Vector3();
  r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -TUB_TOP), p);
  tubs.forEach((tub, i) => {
    tub.position.set(p.x + (i - (tubs.length - 1) / 2) * TUB_GAP, 0, p.z - TUB_R * 0.3);
  });
  updateHint();
  requestRender();
}
window.addEventListener('resize', layout);

// ---------- Tínsla ----------
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function setRay(x, y) {
  ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
}
function toScreen(v) {
  const p = v.clone().project(camera);
  return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
}
function screenRadius(center, r) {
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const a = toScreen(center), b = toScreen(center.clone().addScaledVector(right, r));
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Finnur klípu undir fingri. Ef fingurinn hittir ekki nákvæmlega er næsta klípa
// tekin ef hún er nálægt ("segulmögnuð" fyrir litla fingur).
function pickBlob(x, y, excludeGroup = null) {
  setRay(x, y);
  const cand = [...meshes.values()].filter((m) => {
    const b = blobs.get(m.userData.id);
    return b && b.group !== excludeGroup && !busyGroups.has(b.group);
  });
  const hits = raycaster.intersectObjects(cand, false);
  if (hits.length) {
    const b = blobs.get(hits[0].object.userData.id);
    return { blob: b, point: hits[0].point.clone() };
  }
  let best = null, bestD = Infinity;
  for (const m of cand) {
    const b = blobs.get(m.userData.id);
    const c = V(b.pos);
    const s = toScreen(c);
    const d = Math.hypot(s.x - x, s.y - y);
    const lim = screenRadius(c, b.r) + 28;
    if (d < lim && d < bestD) { best = b; bestD = d; }
  }
  if (!best) return null;
  const c = V(best.pos);
  const onRay = raycaster.ray.closestPointToPoint(c, new THREE.Vector3());
  const n = onRay.sub(c);
  if (n.lengthSq() < 1e-8) n.copy(raycaster.ray.direction).negate();
  n.normalize();
  return { blob: best, point: c.addScaledVector(n, best.r) };
}

function tubScreen(tub) {
  const c = new THREE.Vector3(tub.position.x, TUB_TOP, tub.position.z);
  return { ...toScreen(c), r: screenRadius(c, TUB_R) };
}
// Skilar dósinni undir fingrinum, eða null.
function tubAt(x, y, scale = 1) {
  let best = null, bestD = Infinity;
  for (const tub of tubs) {
    const t = tubScreen(tub);
    const d = Math.hypot(x - t.x, y - t.y);
    if (d < t.r * scale + 12 && d < bestD) { best = tub; bestD = d; }
  }
  return best;
}
const nearTub = (tub, x, y, scale = 1) => {
  const t = tubScreen(tub);
  return Math.hypot(x - t.x, y - t.y) < t.r * scale + 12;
};

// ---------- Vísbending ----------
const hint = document.getElementById('hint');
function updateHint() {
  const show = blobs.size === 0 && active.size === 0;
  hint.hidden = !show;
  if (show) {
    const t = tubScreen(tubs[0]);
    hint.style.left = `${t.x}px`;
    hint.style.top = `${t.y}px`;
  }
}

// ---------- Snerting ----------
const active = new Map(); // pointerId -> ástand

function newBlob(r, tub) {
  const b = {
    id: nextId++, color: tub.userData.color, r, lump: START_LUMP,
    seed: Math.floor(Math.random() * 1e9), axis: [0, 1, 0],
    pos: [tub.position.x, TUB_TOP + r * 0.7, tub.position.z],
    quat: [0, 0, 0, 1], links: [], group: 0,
  };
  b.group = b.id;
  blobs.set(b.id, b);
  return b;
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sfx.unlock();
  const x = e.clientX, y = e.clientY;
  const before = snapshot();
  const hit = pickBlob(x, y);
  if (hit && ![...active.values()].some((s) => s.group === hit.blob.group)) {
    startDrag(e.pointerId, hit.blob, hit.point, before, x, y);
  } else {
    const tub = tubAt(x, y);
    if (!tub || tub.userData.taking) return;
    startTake(e.pointerId, tub, before, x, y);
  }
  updateHint();
});

function startTake(pid, tub, before, x, y) {
  tub.userData.taking = true;
  const b = newBlob(MIN_R, tub);
  rebuild(b);
  active.set(pid, { mode: 'take', tub, id: b.id, group: b.group, before, t0: performance.now(), rBuilt: b.r, lastTick: 0, x, y });
  sfx.stretch(0);
  sfx.buzz(10);
}

function startDrag(pid, b, point, before, x, y) {
  const g = b.group;
  moveGroup(g, 0, LIFT, 0);
  const planeY = b.pos[1];
  setRay(x, y);
  const q = new THREE.Vector3();
  raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY), q);
  active.set(pid, {
    mode: 'drag', id: b.id, group: g, before, planeY,
    offset: [b.pos[0] - q.x, b.pos[2] - q.z],
    single: members(g).length === 1,
    acc: [0, 0], dir: null, rounded: b.lump <= 0, changed: false,
    snapTo: null, x, y,
  });
  sfx.pick();
  sfx.buzz(8);
}

// Breytir "taka"-ástandi í drátt þegar fingurinn fer upp úr dósinni.
function finishGrowth(s) {
  const b = blobs.get(s.id);
  const m = meshes.get(s.id);
  m.scale.set(1, 1, 1);
  rebuild(b);
  s.tub.userData.taking = false;
}

window.addEventListener('pointermove', (e) => {
  const s = active.get(e.pointerId);
  if (!s) return;
  const x = e.clientX, y = e.clientY;
  if (s.mode === 'take') {
    if (!nearTub(s.tub, x, y, 1.25)) {
      finishGrowth(s);
      const b = blobs.get(s.id);
      b.pos[1] = TUB_TOP + LIFT + b.r;
      syncMesh(b);
      setRay(x, y);
      const q = new THREE.Vector3();
      raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -b.pos[1]), q);
      Object.assign(s, {
        mode: 'drag', planeY: b.pos[1], offset: [0, 0], single: true,
        acc: [0, 0], dir: null, rounded: false, changed: true, snapTo: null,
      });
      sfx.squish(0.7);
      sfx.buzz(12);
    }
    s.x = x; s.y = y;
    return;
  }
  dragMove(s, x, y);
});

function dragMove(s, x, y) {
  const a = blobs.get(s.id);
  if (!a) return;
  const sx = x - s.x, sy = y - s.y;
  s.x = x; s.y = y;
  const old = [a.pos[0], a.pos[1], a.pos[2]];

  const other = pickBlob(x, y, s.group);
  if (other) {
    // Klípan sest á yfirborð hinnar klípunnar þar sem fingurinn er.
    const c = V(other.blob.pos);
    const n = other.point.clone().sub(c).normalize();
    const target = other.point.clone().addScaledVector(n, a.r * 0.55);
    moveGroup(s.group, target.x - a.pos[0], target.y - a.pos[1], target.z - a.pos[2]);
    if (s.snapTo !== other.blob.id) { sfx.pick(); sfx.buzz(6); }
    s.snapTo = other.blob.id;
  } else {
    setRay(x, y);
    const q = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -s.planeY), q)) return;
    moveGroup(s.group, q.x + s.offset[0] - a.pos[0], s.planeY - a.pos[1], q.z + s.offset[1] - a.pos[2]);
    s.snapTo = null;
  }
  const dx = a.pos[0] - old[0], dz = a.pos[2] - old[2];
  if (Math.hypot(dx, a.pos[1] - old[1], dz) > 0.005) s.changed = true;

  // Rúlla: einstök klípa snýst undir fingrinum og fram og til baka hreyfing
  // sléttir hana í kúlu.
  if (s.single && !s.snapTo) {
    const d = Math.hypot(dx, dz);
    if (d > 1e-4) {
      const axis = new THREE.Vector3(dz, 0, -dx).normalize();
      const q = new THREE.Quaternion().setFromAxisAngle(axis, d / a.r);
      const cur = new THREE.Quaternion(a.quat[0], a.quat[1], a.quat[2], a.quat[3]);
      cur.premultiply(q).normalize();
      a.quat = [cur.x, cur.y, cur.z, cur.w];
      syncMesh(a);
    }
    s.acc[0] += sx; s.acc[1] += sy;
    const al = Math.hypot(s.acc[0], s.acc[1]);
    if (al > 14) {
      const nd = [s.acc[0] / al, s.acc[1] / al];
      if (s.dir && nd[0] * s.dir[0] + nd[1] * s.dir[1] < -0.4) rubbed(s, a);
      s.dir = nd;
      s.acc = [0, 0];
    }
  }
}

function rubbed(s, a) {
  s.changed = true;
  if (a.lump > 0) {
    a.lump *= 0.7;
    if (a.lump < 0.015) a.lump = 0;
    rebuild(a);
    sfx.squish(1);
    sfx.buzz(12);
    if (a.lump === 0 && !s.rounded) {
      s.rounded = true;
      sfx.ding();
      squash(a.id, 0.8);
    }
  } else {
    sfx.squish(0.5);
  }
}

function endPointer(e) {
  const s = active.get(e.pointerId);
  if (!s) return;
  active.delete(e.pointerId);
  const x = e.clientX, y = e.clientY;
  if (s.mode === 'take') {
    finishGrowth(s);
    launchFromTub(s);
  } else if (s.snapTo && blobs.has(s.snapTo)) {
    stick(s);
  } else if (tubAt(x, y)) {
    backToTub(s, tubAt(x, y));
  } else {
    const g = s.group;
    settle(g, (low) => {
      sfx.thud();
      if (low) squash(low.id, 0.6);
      if (s.changed) commit(s.before);
      else save();
    });
  }
  updateHint();
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);

// Klípa sem sleppt er í dósinni skoppar út á borðið.
function launchFromTub(s) {
  const b = blobs.get(s.id);
  let best = null, bestD = -1;
  for (let i = 0; i < 16; i++) {
    const cand = [s.tub.position.x + (Math.random() * 2 - 1) * 2.6, s.tub.position.z - 2.2 - Math.random() * 1.6];
    let dmin = Infinity;
    for (const o of blobs.values()) if (o !== b) dmin = Math.min(dmin, Math.hypot(o.pos[0] - cand[0], o.pos[2] - cand[1]) - o.r);
    if (dmin > bestD) { bestD = dmin; best = cand; }
  }
  const from = [...b.pos];
  const to = [best[0], b.r * 0.9, best[1]];
  busyGroups.add(b.group);
  tween(440, (k) => {
    b.pos[0] = from[0] + (to[0] - from[0]) * k;
    b.pos[2] = from[2] + (to[2] - from[2]) * k;
    b.pos[1] = from[1] + (to[1] - from[1]) * k + 1.3 * Math.sin(Math.PI * k);
    syncMesh(b);
  }, () => {
    busyGroups.delete(b.group);
    rebuild(b);
    squash(b.id);
    sfx.plop(0.3);
    sfx.buzz(20);
    commit(s.before);
  });
}

function stick(s) {
  const a = blobs.get(s.id);
  const b = blobs.get(s.snapTo);
  a.links.push(b.id);
  b.links.push(a.id);
  const from = a.group;
  for (const m of members(from)) m.group = b.group;
  for (const m of members(b.group)) rebuild(m);
  squash(a.id, 1.1);
  squash(b.id, 0.5);
  sfx.plop(Math.min(1, a.r / MAX_R));
  sfx.buzz(30);
  settle(b.group, () => commit(s.before));
}

function backToTub(s, tub) {
  const ms = members(s.group);
  const target = new THREE.Vector3(tub.position.x, TUB_TOP, tub.position.z);
  const start = ms.map((b) => [...b.pos]);
  busyGroups.add(s.group);
  tween(300, (k) => {
    const e = k * k;
    ms.forEach((b, i) => {
      b.pos[0] = start[i][0] + (target.x - start[i][0]) * e;
      b.pos[1] = start[i][1] + (target.y - start[i][1]) * e;
      b.pos[2] = start[i][2] + (target.z - start[i][2]) * e;
      syncMesh(b);
      meshes.get(b.id).scale.setScalar(1 - 0.85 * e);
    });
  }, () => {
    busyGroups.delete(s.group);
    for (const b of ms) removeBlob(b.id);
    for (const o of blobs.values()) {
      const before = o.links.length;
      o.links = o.links.filter((id) => blobs.has(id));
      if (o.links.length !== before) rebuild(o);
    }
    sfx.popIn();
    sfx.buzz(15);
    commit(s.before);
    requestRender();
  });
}

// ---------- Teikning ----------
let needsRender = true;
function requestRender() { needsRender = true; }

function frame(now) {
  requestAnimationFrame(frame);
  // Klípan stækkar meðan haldið er í dósinni.
  for (const s of active.values()) {
    if (s.mode !== 'take') continue;
    const b = blobs.get(s.id);
    const k = Math.min(1, Math.max(0, (now - s.t0) / 1000 / GROW_TIME));
    b.r = MIN_R + (MAX_R - MIN_R) * Math.pow(k, 0.85);
    b.pos[1] = TUB_TOP + b.r * 0.7;
    const m = meshes.get(s.id);
    m.scale.setScalar(b.r / s.rBuilt);
    syncMesh(b);
    if (k < 1 && now - s.lastTick > 280) {
      s.lastTick = now;
      sfx.stretch(k);
      sfx.buzz(6);
    }
    needsRender = true;
  }
  if (tweens.length) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      const k = Math.min(1, (now - tw.t0) / tw.dur);
      tw.fn(k);
      if (k >= 1) {
        tweens.splice(i, 1);
        if (tw.done) tw.done();
      }
    }
    needsRender = true;
  }
  if (needsRender) {
    needsRender = false;
    renderer.render(scene, camera);
  }
}

// ---------- Ræsing ----------
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());

layout();
try {
  const saved = localStorage.getItem(SAVE_KEY);
  if (saved) restore(saved);
} catch { /* byrjum á auðu borði */ }
updateHint();
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Fyrir prófanir.
window.__klipa = { blobs: () => [...blobs.values()], snapshot, tubScreen: (i = 0) => tubScreen(tubs[i]), screenOf: (id) => toScreen(V(blobs.get(id).pos)) };
