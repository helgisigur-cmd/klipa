// Senan, klípurnar, leirhlutir, snúningsdiskur, hreyfimyndir, afturkall og vistun.
import * as THREE from 'three';
import { makeClayNormalMap, makeTableTexture } from './texture.js';
import { buildBlobGeometry, extentLocal, closestLocal } from './clay.js';

export const SAVE_KEY = 'klipa.v1';
const OLD_KEY = 'klipa.afangi0';

// ---------- Senan ----------
const canvas = document.getElementById('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

export const scene = new THREE.Scene();
scene.background = new THREE.Color('#f3e6cf');
export const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);

scene.add(new THREE.HemisphereLight('#fff7ea', '#c9a982', 1.3));
const sun = new THREE.DirectionalLight('#fff3e0', 2.4);
sun.position.set(-4, 11, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 30 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun);

export const table = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ map: makeTableTexture(), roughness: 0.9 })
);
table.receiveShadow = true;
scene.add(table);

export const clayNormal = makeClayNormalMap();
clayNormal.anisotropy = renderer.capabilities.getMaxAnisotropy();
export const clayMaterial = new THREE.MeshPhysicalMaterial({
  color: '#ffffff', vertexColors: true, roughness: 0.72, metalness: 0,
  normalMap: clayNormal, normalScale: new THREE.Vector2(0.55, 0.55),
  sheen: 0.35, sheenRoughness: 0.8, sheenColor: new THREE.Color('#ffffff'),
});

// ---------- Snúningsdiskur ----------
export const DISC = { x: -3.9, z: -0.2, R: 1.7, H: 0.14 };
export const disc = new THREE.Group();
{
  const top = new THREE.MeshStandardMaterial({ color: '#dfe9ef', roughness: 0.45 });
  const side = new THREE.MeshStandardMaterial({ color: '#9fb6c4', roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(DISC.R, DISC.R * 1.02, DISC.H, 64), [side, top, side]);
  body.position.y = DISC.H / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  disc.add(body);
  const dotMat = new THREE.MeshStandardMaterial({ color: '#f2a65a', roughness: 0.5 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 20), dotMat);
    dot.position.set(Math.cos(a) * DISC.R * 0.86, DISC.H + 0.005, Math.sin(a) * DISC.R * 0.86);
    disc.add(dot);
  }
  disc.position.set(DISC.x, 0, DISC.z);
  scene.add(disc);
}
export const onDisc = (x, z) => Math.hypot(x - DISC.x, z - DISC.z) < DISC.R;
export const floorAt = (x, z) => (onDisc(x, z) ? DISC.H : 0);

// Standurinn: viðarfótur og pinni sem heldur leirhlut uppi svo hægt sé að snúa honum.
export const stand = new THREE.Group();
const standRod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1, 12).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#8d6e63', roughness: 0.6 }));
{
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.1, 28), new THREE.MeshStandardMaterial({ color: '#a1887f', roughness: 0.8 }));
  base.position.y = 0.05;
  for (const m of [base, standRod]) { m.castShadow = true; m.receiveShadow = true; stand.add(m); }
  stand.visible = false;
  scene.add(stand);
}
export function updateStand() {
  const h = W.held;
  stand.visible = !!h && table.visible;
  if (!h) return;
  stand.position.set(h.p[0], 0, h.p[2]);
  standRod.scale.y = Math.max(0.01, h.p[1]);
  requestRender();
}
/** Hópnúmer leirhlutarins á standinum, eða null. */
export function heldGroup() {
  if (!W.held) return null;
  const b = W.blobs.get(W.held.id);
  if (!b) { W.held = null; updateStand(); return null; }
  return b.group;
}

// ---------- Gögn ----------
// Klípa: {id, colors:[{c,f}], mix, r, s:[x,y,z], lump, seed, axis, marks:[], clips:[],
//         pos:[x,y,z], quat:[x,y,z,w], links:[id], group}
// held: leirhlutur á standinum {id: klípan sem pinninn fer í, p: pinnapunktur, q: snúningur síðan honum var lyft}.
export const W = { blobs: new Map(), meshes: new Map(), nextId: 1, custom: [], held: null };
export const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
export const Q = (a) => new THREE.Quaternion(a[0], a[1], a[2], a[3]);

export function newBlob(o) {
  const b = {
    id: W.nextId++, colors: [{ c: o.color, f: 1 }], mix: 0, r: o.r, s: [1, 1, 1],
    lump: o.lump ?? 0, seed: o.seed ?? Math.floor(Math.random() * 1e9), axis: [0, 1, 0],
    marks: [], clips: [], pos: [...o.pos], quat: o.quat ? [...o.quat] : [0, 0, 0, 1],
    links: [], group: 0,
  };
  b.group = b.id;
  W.blobs.set(b.id, b);
  return b;
}

/** Fjarlægð frá miðju klípu að yfirborði í stefnu dw (heimshnit). */
export function extentWorld(b, dw) {
  const u = dw.clone().normalize().applyQuaternion(Q(b.quat).invert());
  return extentLocal(b, [u.x, u.y, u.z]);
}

/** Næsti punktur á yfirborði klípu við heimspunkt x: {p, n} í heimshnitum. */
function closestWorld(b, x) {
  const q = Q(b.quat);
  const l = x.clone().sub(V(b.pos)).applyQuaternion(q.clone().invert());
  const r = closestLocal(b, [l.x, l.y, l.z]);
  return { p: V(r.p).applyQuaternion(q).add(V(b.pos)), n: V(r.n).applyQuaternion(q) };
}

/**
 * Snertifletir klípu b við klípurnar sem hún er föst við og við borðið, í staðbundnum hnitum b.
 * Snertistaðurinn er fundinn sem næstu punktar yfirborðanna tveggja (ekki miðjanna), svo löng
 * og mjó klípa (stilkur, fótur) fletjist aðeins þar sem eitthvað er fest á hana.
 */
export function contactsFor(b, map = W.blobs, floor = floorAt) {
  const inv = Q(b.quat).invert();
  const list = [];
  for (const id of b.links) {
    const o = map.get(id);
    if (!o) continue;
    // Næstu punktar: víxlvarpanir á milli yfirborðanna.
    let x = V(o.pos), A = null, Bp = null;
    for (let k = 0; k < 5; k++) {
      A = closestWorld(b, x);
      Bp = closestWorld(o, A.p);
      x = Bp.p;
    }
    const n = A.n.clone().normalize();
    const rA = extentWorld(b, n);
    // Mætingarslétta mitt á milli yfirborðanna (neikvætt = skarast). Aldrei dýpra en 40% inn.
    let c = Bp.p.clone().sub(A.p).dot(n) / 2;
    if (c > 0.03 * rA) continue;
    c = Math.max(Math.min(c, 0), -0.4 * rA);
    // Breidd flatarins: þversnið hinnar klípunnar þar sem hún mætir sléttunni.
    const t1 = new THREE.Vector3().crossVectors(n, Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
    const t2 = new THREE.Vector3().crossVectors(n, t1);
    const eLat = (extentWorld(o, t1) + extentWorld(o, t2)) / 2;
    const eB = Math.max(1e-3, extentWorld(o, n.clone().negate()));
    const hB = V(o.pos).sub(A.p).dot(n) - c;
    const ratio = Math.min(0.95, Math.max(0, hB / eB));
    const discR = Math.max(0.3 * eLat, eLat * Math.sqrt(1 - ratio * ratio));
    const p = A.p.clone().sub(V(b.pos)).applyQuaternion(inv);
    const nl = n.clone().applyQuaternion(inv);
    list.push({ p: [p.x, p.y, p.z], n: [nl.x, nl.y, nl.z], c, lim: discR, discR, band: Math.min(0.45 * discR, 0.5 * rA), bulge: Math.min(0.14 * discR, 0.25 * rA) });
  }
  // Borðið eða diskurinn: slétta yfir allan botninn.
  const down = new THREE.Vector3(0, -1, 0);
  const ext = extentWorld(b, down);
  const h = b.pos[1] - floor(b.pos[0], b.pos[2]);
  if (h < ext) {
    const t = Math.max(h, 0.3 * ext);
    const discR = Math.sqrt(Math.max(ext * ext - t * t, 1e-4));
    const u = down.applyQuaternion(inv);
    list.push({ p: [u.x * t, u.y * t, u.z * t], n: [u.x, u.y, u.z], c: 0, lim: 0, discR, band: 0.35 * discR, bulge: 0.08 * discR });
  }
  return list;
}

/**
 * Býr til þrívíddarhóp úr lista af klípum (t.d. leikara eða leikmuni). Staða klípanna
 * er miðað við hópinn og gólfið er í y = 0.
 */
export function buildGroupMeshes(list) {
  const map = new Map(list.map((b) => [b.id, b]));
  const group = new THREE.Group();
  for (const b of list) {
    const m = new THREE.Mesh(buildBlobGeometry(b, contactsFor(b, map, () => 0)), clayMaterial);
    m.position.set(b.pos[0], b.pos[1], b.pos[2]);
    m.quaternion.set(b.quat[0], b.quat[1], b.quat[2], b.quat[3]);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}

/** Felur eða sýnir leirborðið (borð, snúningsdisk og klípur). */
export function setTableVisible(v) {
  table.visible = v;
  disc.visible = v;
  stand.visible = v && !!W.held;
  for (const m of W.meshes.values()) m.visible = v;
  scene.background = new THREE.Color('#f3e6cf');
  requestRender();
}

/** Teiknar senuna frá myndavél í lítinn myndflöt og skilar sem dataURL. */
export function renderToDataURL(cam, w, h, type = 'image/jpeg') {
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  renderer.setRenderTarget(rt);
  renderer.render(scene, cam);
  const px = new Uint8Array(w * h * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
  renderer.setRenderTarget(null);
  rt.dispose();
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  ctx.putImageData(img, 0, 0);
  requestRender();
  return cv.toDataURL(type, 0.8);
}

export function syncMesh(b) {
  const m = W.meshes.get(b.id);
  if (!m) return;
  m.position.set(b.pos[0], b.pos[1], b.pos[2]);
  m.quaternion.set(b.quat[0], b.quat[1], b.quat[2], b.quat[3]);
  requestRender();
}

export function rebuild(b) {
  let m = W.meshes.get(b.id);
  const geo = buildBlobGeometry(b, contactsFor(b));
  if (!m) {
    m = new THREE.Mesh(geo, clayMaterial);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.id = b.id;
    W.meshes.set(b.id, m);
    scene.add(m);
  } else {
    m.geometry.dispose();
    m.geometry = geo;
  }
  dirty.delete(b.id);
  syncMesh(b);
}

// Endurbygging sem bíður næsta ramma (t.d. meðan dregin er rás).
const dirty = new Set();
export const markDirty = (b) => dirty.add(b.id);

export function removeBlob(id) {
  const m = W.meshes.get(id);
  if (m) { scene.remove(m); m.geometry.dispose(); W.meshes.delete(id); }
  W.blobs.delete(id);
  dirty.delete(id);
  for (const o of W.blobs.values()) {
    const i = o.links.indexOf(id);
    if (i >= 0) o.links.splice(i, 1);
  }
}

export const members = (g) => [...W.blobs.values()].filter((b) => b.group === g);

export function moveGroup(g, dx, dy, dz) {
  for (const b of members(g)) {
    b.pos[0] += dx; b.pos[1] += dy; b.pos[2] += dz;
    syncMesh(b);
  }
}

/** Snýr leirhlut um lóðréttan ás gegnum (cx, cz). */
export function rotateGroup(g, angle, cx, cz) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
  const c = Math.cos(angle), s = Math.sin(angle);
  for (const b of members(g)) {
    const x = b.pos[0] - cx, z = b.pos[2] - cz;
    b.pos[0] = cx + x * c + z * s;
    b.pos[2] = cz - x * s + z * c;
    const nq = Q(b.quat).premultiply(q).normalize();
    b.quat = [nq.x, nq.y, nq.z, nq.w];
    syncMesh(b);
  }
}

/** Snýr leirhlut með snúningi q um punktinn P (í allar áttir). */
export function turnGroup(g, q, P) {
  for (const b of members(g)) {
    const v = V(b.pos).sub(P).applyQuaternion(q).add(P);
    b.pos = [v.x, v.y, v.z];
    const nq = Q(b.quat).premultiply(q).normalize();
    b.quat = [nq.x, nq.y, nq.z, nq.w];
    syncMesh(b);
  }
}

/** Reiknar leirhluti upp á nýtt út frá tengingum (eftir að klípa losnar). */
export function regroup() {
  const seen = new Set();
  for (const b of W.blobs.values()) {
    if (seen.has(b.id)) continue;
    const stack = [b], comp = [];
    seen.add(b.id);
    while (stack.length) {
      const x = stack.pop();
      comp.push(x);
      for (const id of x.links) {
        const o = W.blobs.get(id);
        if (o && !seen.has(id)) { seen.add(id); stack.push(o); }
      }
    }
    const g = Math.min(...comp.map((x) => x.id));
    for (const x of comp) x.group = g;
  }
}

export function groupCenter(g) {
  const ms = members(g);
  const c = new THREE.Vector3();
  for (const b of ms) c.add(V(b.pos));
  return c.divideScalar(Math.max(1, ms.length));
}

// ---------- Hreyfimyndir ----------
const tweens = [];
export const busyGroups = new Set();
export const tweening = () => tweens.length > 0;
export function tween(dur, fn, done) {
  tweens.push({ t0: performance.now(), dur, fn, done });
  requestRender();
}
export function squash(id, amount = 1) {
  const m = W.meshes.get(id);
  if (!m) return;
  tween(420, (k) => {
    const a = 0.16 * amount * Math.exp(-5 * k) * Math.cos(12 * k);
    m.scale.set(1 + a * 0.5, 1 - a, 1 + a * 0.5);
  }, () => m.scale.set(1, 1, 1));
}

/** Lætur leirhlut falla svo neðsta klípan hvíli á borðinu (eða diskinum). */
export function settle(g, done) {
  const ms = members(g);
  if (!ms.length) { if (done) done(null); return; }
  if (g === heldGroup()) {
    // Á standinum dettur ekkert.
    for (const b of ms) rebuild(b);
    if (done) done(null);
    return;
  }
  const down = new THREE.Vector3(0, -1, 0);
  let low = null, lowGap = Infinity, lowExt = 0;
  for (const b of ms) {
    const ext = extentWorld(b, down);
    const gap = b.pos[1] - ext - floorAt(b.pos[0], b.pos[2]);
    if (gap < lowGap) { lowGap = gap; low = b; lowExt = ext; }
  }
  const dy = -lowGap - 0.1 * lowExt;
  const start = ms.map((b) => b.pos[1]);
  busyGroups.add(g);
  tween(Math.min(260, 120 + Math.abs(dy) * 160), (k) => {
    const e = k * k;
    ms.forEach((b, i) => { b.pos[1] = start[i] + dy * e; syncMesh(b); });
  }, () => {
    busyGroups.delete(g);
    for (const b of ms) if (W.blobs.has(b.id)) rebuild(b);
    if (done) done(low);
  });
}

// ---------- Myndavél ----------
// Aðdráttur á leirborðinu: z er stækkun (1 = allt borðið), t er punkturinn sem horft er á.
export const view = { z: 1, tx: 0, tz: 0.2, k: 1 };
export const ZOOM_MAX = 3.5;
const viewListeners = [];
export const onView = (fn) => viewListeners.push(fn);
function applyView() {
  const k = view.k;
  camera.position.set(view.tx, (9.5 * k) / view.z, view.tz + (9.8 * k) / view.z);
  camera.lookAt(view.tx, 0, view.tz);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  requestRender();
  for (const fn of viewListeners) fn(view);
}
export function layoutCamera() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  view.k = camera.aspect >= 1.3 ? 1 : 1.3 / camera.aspect;
  applyView();
}
/**
 * Þysjar um skjápunkt (x,y) með stuðlinum f og færir svo sjónarhornið um (dx,dy) skjápunkta.
 * Punkturinn á borðinu undir fingrunum helst undir þeim.
 */
export function zoomAt(x, y, f, dx = 0, dy = 0) {
  const a = rayPlane(x, y, 0);
  view.z = Math.min(ZOOM_MAX, Math.max(1, view.z * f));
  if (view.z < 1.02) { view.tx = 0; view.tz = 0.2; }
  applyView();
  const b = rayPlane(x + dx, y + dy, 0);
  if (a && b && view.z >= 1.02) {
    view.tx = Math.min(6, Math.max(-6, view.tx + a.x - b.x));
    view.tz = Math.min(4.5, Math.max(-4, view.tz + a.z - b.z));
    applyView();
  }
}
export function resetView(ms = 350) {
  const z0 = view.z, x0 = view.tx, z0t = view.tz;
  tween(ms, (k) => {
    const e = k * k * (3 - 2 * k);
    view.z = z0 + (1 - z0) * e;
    view.tx = x0 * (1 - e);
    view.tz = z0t + (0.2 - z0t) * e;
    applyView();
  });
}

// ---------- Tínsla ----------
export const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
export function setRay(x, y) {
  ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  return raycaster.ray;
}
export function rayPlane(x, y, h) {
  const p = new THREE.Vector3();
  return setRay(x, y).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), p) ? p : null;
}
export function toScreen(v) {
  const p = v.clone().project(camera);
  return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
}
export function screenRadius(center, r) {
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const a = toScreen(center), b = toScreen(center.clone().addScaledVector(right, r));
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Geisli á eina klípu: {point, normal, local} eða null. */
export function hitBlob(b, x, y) {
  const m = W.meshes.get(b.id);
  if (!m) return null;
  setRay(x, y);
  const h = raycaster.intersectObject(m, false)[0];
  if (!h) return null;
  const local = m.worldToLocal(h.point.clone());
  const n = h.face.normal.clone();
  return { point: h.point.clone(), normal: n.clone().transformDirection(m.matrixWorld), local, localNormal: n };
}

/**
 * Finnur klípu undir fingri. Ef fingurinn hittir ekki nákvæmlega er næsta klípa
 * tekin ef hún er nálægt ("segulmögnuð" fyrir litla fingur).
 */
export function pickBlob(x, y, excludeGroup = null, magnet = 28) {
  setRay(x, y);
  const cand = [...W.meshes.values()].filter((m) => {
    const b = W.blobs.get(m.userData.id);
    return b && b.group !== excludeGroup && !busyGroups.has(b.group);
  });
  const hits = raycaster.intersectObjects(cand, false);
  if (hits.length) {
    const b = W.blobs.get(hits[0].object.userData.id);
    return { blob: b, point: hits[0].point.clone(), exact: true };
  }
  if (!magnet) return null;
  let best = null, bestD = Infinity;
  for (const m of cand) {
    const b = W.blobs.get(m.userData.id);
    const c = V(b.pos);
    const s = toScreen(c);
    const d = Math.hypot(s.x - x, s.y - y);
    const lim = screenRadius(c, b.r * Math.max(...b.s)) + magnet;
    if (d < lim && d < bestD) { best = b; bestD = d; }
  }
  if (!best) return null;
  const c = V(best.pos);
  const onRay = raycaster.ray.closestPointToPoint(c, new THREE.Vector3());
  const n = onRay.sub(c);
  if (n.lengthSq() < 1e-8) n.copy(raycaster.ray.direction).negate();
  n.normalize();
  return { blob: best, point: c.addScaledVector(n, extentWorld(best, n)), exact: false };
}

// ---------- Vistun og afturkall ----------
const listeners = [];
export const onChange = (fn) => listeners.push(fn);
const changed = () => listeners.forEach((f) => f());

export const snapshot = () => JSON.stringify({ v: 2, nextId: W.nextId, custom: W.custom, held: W.held, blobs: [...W.blobs.values()] });

function migrate(b) {
  if (!b.colors) b.colors = [{ c: b.color || '#e8473b', f: 1 }];
  delete b.color;
  b.mix = b.mix || 0;
  b.s = b.s || [1, 1, 1];
  b.marks = b.marks || [];
  b.clips = b.clips || [];
  return b;
}

export function restore(json) {
  for (const id of [...W.meshes.keys()]) removeBlob(id);
  W.blobs.clear();
  const s = JSON.parse(json);
  for (const b of s.blobs) W.blobs.set(b.id, migrate(b));
  W.nextId = s.nextId;
  W.custom = s.custom || [];
  W.held = s.held || null;
  for (const b of W.blobs.values()) rebuild(b);
  updateStand();
  changed();
}

export function save() {
  try { localStorage.setItem(SAVE_KEY, snapshot()); } catch { /* t.d. huliðsgluggi */ }
}

export function load() {
  try {
    const s = localStorage.getItem(SAVE_KEY) || localStorage.getItem(OLD_KEY);
    if (s) restore(s);
  } catch { /* byrjum á auðu borði */ }
  changed();
}

const undoStack = [];
export const canUndo = () => undoStack.length > 0;
export function commit(before) {
  undoStack.push(before);
  if (undoStack.length > 60) undoStack.shift();
  save();
  changed();
}
export function undo() {
  if (!undoStack.length) return false;
  restore(undoStack.pop());
  save();
  changed();
  return true;
}
export const notify = changed;

// ---------- Teikning ----------
let needsRender = true;
export function requestRender() { needsRender = true; }
const frameHooks = [];
export const onFrame = (fn) => frameHooks.push(fn);

function frame(now) {
  requestAnimationFrame(frame);
  for (const f of frameHooks) if (f(now)) needsRender = true;
  if (dirty.size) {
    for (const id of [...dirty]) { const b = W.blobs.get(id); if (b) rebuild(b); }
    dirty.clear();
  }
  if (tweens.length) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      const k = Math.min(1, Math.max(0, (now - tw.t0) / tw.dur));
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
export const start = () => requestAnimationFrame(frame);

// ---------- Smámynd fyrir hilluna ----------
export function thumbnail(g, size = 128) {
  const ms = members(g);
  const box = new THREE.Box3();
  for (const b of ms) box.expandByObject(W.meshes.get(b.id));
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const dir = new THREE.Vector3(0, 0.75, 1).normalize();
  cam.position.copy(sphere.center).addScaledVector(dir, (sphere.radius / Math.sin((15 * Math.PI) / 180)) * 1.05);
  cam.lookAt(sphere.center);
  const hidden = [];
  scene.traverse((o) => {
    if (o.isMesh && o.visible && !ms.some((b) => W.meshes.get(b.id) === o)) { o.visible = false; hidden.push(o); }
  });
  const bg = scene.background;
  scene.background = null;
  const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, cam);
  const px = new Uint8Array(size * size * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
  renderer.setRenderTarget(null);
  rt.dispose();
  scene.background = bg;
  for (const o of hidden) o.visible = true;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
  ctx.putImageData(img, 0, 0);
  requestRender();
  return cv.toDataURL('image/png');
}
