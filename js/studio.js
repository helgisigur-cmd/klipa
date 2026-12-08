// Leirmyndaverið: sviðsmyndir, leikarar af hillunni, rammar, laukhúð, spilun og töfrahreyfing.
import * as THREE from 'three';
import * as w from './world.js';
import * as sfx from './sound.js';
import * as R from './rig.js';
import * as F from './faces.js';
import * as voice from './voice.js';
import * as settings from './settings.js';

const KEY = 'klipa.myndaver';
const FILMS_KEY = 'klipa.myndir';
const BOUNDS = { x: 6, zMin: -3, zMax: 3.5, yMax: 3 };
const FPS = [6, 8, 12];

// ---------- Ástand ----------
// actor: {id, blobs (miðað við fót), rig, x, y, z, ry, rz, sq, pose, expr}
// frame: {a: {[actorId]: [x, y, z, ry, rz, sq, pose, expr]}, s: hljóðbrella}
// Mynd: {id, set, cam, fps, actors, frames, nextActor, music, voice}
const newFilm = (set = 'bord') => ({ id: 'f' + Date.now().toString(36), set, cam: { az: 0, el: 0.17 }, fps: 8, actors: [], frames: [], nextActor: 1, music: null, voice: null });
let S = newFilm();
let films = []; // aðrar myndir, geymdar
let cursor = null; // null = bein útsending (næsta mynd bætist aftast), annars rammi í breytingu
let selected = null;
let active = false;
const undoStack = [];
const thumbs = new WeakMap();

const root = new THREE.Group();
root.visible = false;
w.scene.add(root);
const setGroup = new THREE.Group();
const actorsGroup = new THREE.Group();
const ghostsGroup = new THREE.Group();
root.add(setGroup, actorsGroup, ghostsGroup);
const actorObjs = new Map(); // id -> {pivot, ghost}

const ghostMat = w.clayMaterial.clone();
Object.assign(ghostMat, { transparent: true, opacity: 0.32, depthWrite: false });
const magicMat = ghostMat.clone();
magicMat.opacity = 0.45;

const ring = new THREE.Mesh(
  new THREE.TorusGeometry(1, 0.05, 8, 48).rotateX(Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: '#ffb300', transparent: true, opacity: 0.85 })
);
ring.visible = false;
root.add(ring);

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const now = () => performance.now();

const clean = (k, v) => (k.startsWith('_') || k === 'hidden' ? undefined : v);
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S, clean)); } catch { /* fullt */ }
}
function saveFilms() {
  try { localStorage.setItem(FILMS_KEY, JSON.stringify(films, clean)); } catch { /* fullt */ }
}
function snapshot() { return JSON.stringify({ S, cursor }); }
function pushUndo() {
  undoStack.push(snapshot());
  if (undoStack.length > 60) undoStack.shift();
  updateUndo();
}
let updateUndo = () => {};
export const canUndo = () => undoStack.length > 0;

// ---------- Sviðsmyndir ----------
function blob(c, r, pos, s = [1, 1, 1], quat = [0, 0, 0, 1], seed = 1) {
  return { id: 0, colors: [{ c, f: 1 }], mix: 0, r, s, lump: 0.04, seed, axis: [0, 1, 0], marks: [], clips: [], pos, quat, links: [] };
}
const UPRIGHT = [0, 0, Math.SQRT1_2, Math.SQRT1_2]; // langi ásinn upp
const tilt = (x, y = 0) => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, 0)); return [q.x, q.y, q.z, q.w]; };
const yaw = (a) => tilt(0, a);

function tree(x, z, h = 1, crown = '#388e3c') {
  return [
    blob('#795548', 0.3, [x, 0.9 * h, z], [3 * h, 0.6, 0.6], UPRIGHT, 11),
    blob(crown, 0.9, [x, 2.3 * h, z], [1, 0.9, 1], undefined, 12),
    blob(crown, 0.65, [x - 0.6, 2.0 * h, z + 0.2], undefined, undefined, 13),
    blob(crown, 0.6, [x + 0.6, 2.1 * h, z + 0.1], undefined, undefined, 14),
  ];
}

const SETS = {
  bord: { bg: '#f3e6cf', floor: 'wood', props: () => [] },
  fjara: {
    bg: '#bfe3ff', floor: '#efd39b',
    props: () => [
      blob('#4fa3e0', 3, [0, 0.05, -6.5], [3.5, 0.05, 0.7]),
      blob('#ffd54f', 0.9, [4.5, 2.6, -13]),
      blob('#a1887f', 0.32, [-4.6, 1.2, -2.5], [3.6, 0.55, 0.55], UPRIGHT, 21),
      ...[0, 2.1, 4.2].map((a, i) => blob('#43a047', 0.75, [-4.6 + Math.sin(a) * 0.7, 2.45, -2.5 + Math.cos(a) * 0.7], [1.8, 0.25, 0.7], yaw(a + Math.PI / 2), 30 + i)),
      blob('#f8bbd0', 0.25, [-2.8, 0.08, 1.6], [1, 0.4, 1], undefined, 41),
      blob('#ffcc80', 0.2, [2.6, 0.07, 2.3], [1, 0.4, 1.2], undefined, 42),
    ],
  },
  skogur: {
    bg: '#d4ecd0', floor: '#7cb342',
    props: () => [
      ...tree(-4.2, -2.4), ...tree(4.3, -2.8, 1.15, '#2e7d32'), ...tree(-1.2, -4.5, 1.25),
      blob('#f5f5f5', 0.2, [2.6, 0.25, 1.6], [1.5, 0.8, 0.8], UPRIGHT, 51),
      blob('#e53935', 0.45, [2.6, 0.58, 1.6], [1, 0.5, 1], undefined, 52),
      blob('#ffffff', 0.07, [2.45, 0.78, 1.75]), blob('#ffffff', 0.06, [2.8, 0.76, 1.5]),
      blob('#fdd835', 0.12, [-2.5, 0.08, 2.2], [1, 0.4, 1]), blob('#f06292', 0.12, [-2.1, 0.08, 2.6], [1, 0.4, 1]),
    ],
  },
  geimur: {
    bg: '#10152e', floor: '#8d8d99',
    props: () => {
      const list = [
        blob('#ff8a65', 1.3, [-5, 2.8, -13]),
        blob('#ffe082', 1.3, [-5, 2.8, -13], [2.2, 0.05, 2.2], tilt(0.35)),
        blob('#7a7a85', 0.7, [3, 0.02, -1.5], [1, 0.1, 1]), blob('#7a7a85', 0.5, [-2.5, 0.02, 1.8], [1, 0.1, 1]),
        blob('#4fc3f7', 0.5, [5, 3.4, -13]),
      ];
      for (let i = 0; i < 26; i++) {
        const a = Math.sin(i * 12.9898) * 43758.5453;
        const f = a - Math.floor(a), g = (a * 7.3) - Math.floor(a * 7.3);
        list.push(blob('#fff59d', 0.08 + g * 0.06, [-12 + f * 24, 0.8 + g * 5, -14 + (i % 3)]));
      }
      return list;
    },
  },
  eldhus: {
    bg: '#ffe0b2', floor: '#f5e6c8', wall: '#ffcc80',
    props: () => [
      blob('#a1887f', 1.2, [3.6, 1.4, -2.2], [2, 0.16, 1.1]),
      ...[[-1.8, -0.9], [1.8, -0.9], [-1.8, 0.9], [1.8, 0.9]].map(([dx, dz]) => blob('#8d6e63', 0.12, [3.6 + dx * 0.95, 0.66, -2.2 + dz * 0.95], [5.5, 0.45, 0.45], UPRIGHT)),
      blob('#90a4ae', 0.45, [3.2, 1.78, -2.2], [1, 0.8, 1]),
      blob('#e53935', 0.2, [4.2, 1.63, -1.9]), blob('#fdd835', 0.16, [4.5, 1.6, -2.4], [1.6, 0.8, 0.8]),
      blob('#ef9a9a', 0.5, [-4, 0.9, -5.4], [1.4, 1.6, 0.25]),
    ],
  },
  skip: {
    bg: '#bfe3ff', floor: '#3f8fd2',
    props: () => [
      blob('#8d6e63', 3, [0, -0.12, -0.5], [2.3, 0.08, 1.2]),
      blob('#6d4c41', 0.15, [-4, 1.8, -2], [12, 0.3, 0.3], UPRIGHT),
      blob('#fafafa', 0.8, [-3.2, 2.1, -2], [1, 1.35, 0.08]),
      blob('#212121', 0.22, [-3.68, 3.55, -2], [1.3, 0.8, 0.12]),
      blob('#ffffff', 0.06, [-3.68, 3.57, -1.95]),
      blob('#ffffff', 0.5, [4, 0.1, -6], [1.6, 0.25, 1]), blob('#ffffff', 0.35, [-1, 0.08, -9], [1.6, 0.25, 1]),
    ],
  },
};
export const SET_NAMES = Object.keys(SETS);

let floorMesh = null, wallMesh = null;
function buildSet() {
  setGroup.clear();
  const def = SETS[S.set] || SETS.bord;
  let mat;
  if (def.floor === 'wood') mat = w.table.material;
  else {
    const n = w.clayNormal.clone();
    n.repeat.set(14, 14);
    n.needsUpdate = true;
    mat = new THREE.MeshStandardMaterial({ color: def.floor, roughness: 0.85, normalMap: n, normalScale: new THREE.Vector2(0.35, 0.35) });
  }
  floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), mat);
  floorMesh.receiveShadow = true;
  setGroup.add(floorMesh);
  if (def.wall) {
    wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(40, 16), new THREE.MeshStandardMaterial({ color: def.wall, roughness: 0.9 }));
    wallMesh.position.set(0, 8, -6);
    wallMesh.receiveShadow = true;
    setGroup.add(wallMesh);
  }
  const props = def.props();
  if (props.length) setGroup.add(w.buildGroupMeshes(props));
  w.scene.background = new THREE.Color(def.bg);
  w.requestRender();
}

// ---------- Myndavél ----------
function placeCamera() {
  const { az, el } = S.cam;
  const k = w.camera.aspect >= 1.3 ? 1 : 1.3 / w.camera.aspect;
  // Fjarlægð: 10 sjálfgefið (sést vel í stóra leikara); tveir fingur þysja (S.cam.z).
  const d = (10 * k) / (S.cam.z || 1);
  const t = new THREE.Vector3(0, 1.1, 0.3);
  w.camera.position.set(t.x + Math.sin(az) * Math.cos(el) * d, t.y + Math.sin(el) * d, t.z + Math.cos(az) * Math.cos(el) * d);
  w.camera.lookAt(t);
  w.camera.updateMatrixWorld();
  w.requestRender();
}

// ---------- Leikarar ----------
function buildActor(a) {
  const old = actorObjs.get(a.id);
  if (old) { actorsGroup.remove(old.pivot); ghostsGroup.remove(old.ghost); }
  const rig = a.rig && a.rig.pushed ? a.rig : null;
  const geos = R.buildGeometries(a.blobs, rig);
  const main = R.buildFigure(a.blobs, rig, w.clayMaterial, geos);
  const gh = R.buildFigure(a.blobs, rig, ghostMat, geos);
  const pivot = new THREE.Group();
  pivot.add(main.group);
  pivot.userData.actorId = a.id;
  const ghost = new THREE.Group();
  ghost.add(gh.group);
  ghost.visible = false;
  actorsGroup.add(pivot);
  ghostsGroup.add(ghost);
  // Stærð til að teikna hring og tína.
  const { min, max } = R.figureBox(a.blobs);
  a._r = Math.max(0.4, Math.hypot(max[0] - min[0], max[2] - min[2]) / 2);
  a._fwd = rig ? R.forwardAngle(rig) : 0;
  // Svipbrigði: munnar og augu sem fylgja höfðinu.
  let face = null;
  try {
    const fc = F.findFace(a.blobs, rig, main.meshes);
    face = F.buildFace(fc);
    if (rig && fc.bone >= 0) {
      const holder = new THREE.Group();
      holder.position.set(...rig.joints[fc.bone].p.map((v) => -v));
      holder.add(face.root);
      main.bones[fc.bone].add(holder);
    } else main.group.add(face.root);
  } catch { face = null; }
  actorObjs.set(a.id, { pivot, ghost, meshes: main.meshes, gmeshes: gh.meshes, bones: main.bones, gbones: gh.bones, face });
}

function applyTo(obj, p, bones, face) {
  if (bones) R.applyPose(bones, p[6]);
  if (face) F.showFace(face, p[7] ? p[7][0] : -1, p[7] ? p[7][1] : -1);
  obj.position.set(p[0], p[1], p[2]);
  obj.rotation.set(0, p[3], p[4], 'YXZ');
  const sq = p[5] ?? 1;
  obj.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
}
const poseOf = (a) => [a.x, a.y, a.z, a.ry, a.rz || 0, a.sq || 1, a.pose || null, a.expr || null];
function setPose(a, p) { [a.x, a.y, a.z, a.ry, a.rz, a.sq, a.pose, a.expr] = [p[0], p[1], p[2], p[3], p[4] || 0, p[5] || 1, p[6] || null, p[7] || null]; }

function syncActors() {
  for (const a of S.actors) {
    const o = actorObjs.get(a.id);
    if (!o) continue;
    o.pivot.visible = !a.hidden;
    applyTo(o.pivot, poseOf(a), o.bones, o.face);
  }
  updateRing();
  updateWire();
  w.requestRender();
}

function updateRing() {
  const a = S.actors.find((x) => x.id === selected);
  ring.visible = !!a && !a.hidden && !playing;
  if (ring.visible) {
    ring.position.set(a.x, 0.02, a.z);
    ring.scale.setScalar(a._r * 1.1);
  }
}

// Vírgrind valins leikara: liðahnappar sem hægt er að draga til að beygja hann.
let wireView = null, wireFor = null;
function updateWire() {
  const a = S.actors.find((x) => x.id === selected);
  const o = a && actorObjs.get(a.id);
  const want = a && !a.hidden && !playing && !magic && o && o.bones ? a : null;
  if (wireFor !== want || (want && wireView && wireView.bones !== o.bones)) {
    if (wireView) { root.remove(wireView.group); wireView.dispose(); }
    wireView = null;
    wireFor = want;
    if (want) {
      wireView = new R.WireView(want.rig);
      wireView.bones = o.bones;
      wireView.ballPx = window.innerHeight < 500 ? 8 : 10;
      wireView.hide.add(R.rootOf(want.rig));
      root.add(wireView.group);
    }
  }
  if (wireView) {
    o.pivot.updateMatrixWorld(true);
    wireView.update((i) => o.bones[i].getWorldPosition(new THREE.Vector3()), w.camera, window.innerHeight);
  }
}

// Laukhúð: fyrri rammi sést gegnsær.
function updateGhosts() {
  const prev = cursor === null ? S.frames[S.frames.length - 1] : S.frames[cursor - 1];
  for (const a of S.actors) {
    const o = actorObjs.get(a.id);
    if (!o) continue;
    const p = prev && prev.a[a.id];
    const isMagic = magic && magic.id === a.id;
    o.ghost.visible = !playing && (isMagic || !!p);
    o.gmeshes.forEach((m) => { m.material = isMagic ? magicMat : ghostMat; });
    if (isMagic) applyTo(o.ghost, magic.start, o.gbones);
    else if (p) applyTo(o.ghost, p, o.gbones);
  }
  w.requestRender();
}

// Ástand allra leikara í ramma. Leikari sem ekki er til í rammanum er falinn.
function showFrame(f) {
  for (const a of S.actors) {
    const p = f && f.a[a.id];
    a.hidden = !!f && !p;
    if (p) setPose(a, p);
  }
  syncActors();
}

function currentFrame() {
  const f = { a: {} };
  for (const a of S.actors) if (!a.hidden) f.a[a.id] = poseOf(a);
  return f;
}

// ---------- Rammar ----------
function thumbFor(f) {
  let t = thumbs.get(f);
  if (t) return t;
  const keep = S.actors.map((a) => [a, poseOf(a), a.hidden]);
  const vis = ghostsGroup.visible, rv = ring.visible;
  ghostsGroup.visible = false;
  ring.visible = false;
  showFrame(f);
  ring.visible = false;
  const cam = w.camera.clone();
  cam.aspect = 16 / 10;
  cam.updateProjectionMatrix();
  t = w.renderToDataURL(cam, 192, 120);
  for (const [a, p, h] of keep) { setPose(a, p); a.hidden = h; }
  ghostsGroup.visible = vis;
  ring.visible = rv;
  syncActors();
  thumbs.set(f, t);
  return t;
}

const filmEl = $('film');
function renderFilm() {
  filmEl.textContent = '';
  S.frames.forEach((f, i) => {
    const d = document.createElement('div');
    d.className = 'frame' + (cursor === i ? ' on' : '') + (f.s ? ' snd' : '');
    if (f.s) d.dataset.snd = f.s;
    d.style.backgroundImage = `url(${thumbFor(f)})`;
    d.addEventListener('click', () => selectFrame(i));
    if (cursor === i) {
      for (const [cls, fn] of [['copy', () => copyFrame(i)], ['del', () => deleteFrame(i)]]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `mini ${cls}`;
        b.innerHTML = cls === 'copy'
          ? '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="11" height="11" rx="2" fill="#fff" stroke="#555" stroke-width="2"/><rect x="9" y="3" width="11" height="11" rx="2" fill="#fff" stroke="#555" stroke-width="2"/></svg>'
          : '<svg viewBox="0 0 24 24"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" fill="#fff" stroke="#c62828" stroke-width="2" stroke-linejoin="round"/></svg>';
        b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
        d.appendChild(b);
      }
    }
    filmEl.appendChild(d);
  });
  const live = document.createElement('div');
  live.className = 'frame live' + (cursor === null ? ' on' : '');
  live.addEventListener('click', () => selectFrame(null));
  filmEl.appendChild(live);
  const target = cursor === null ? live : filmEl.children[cursor];
  if (target) target.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  updateGhosts();
}

function selectFrame(i) {
  if (playing) return;
  cursor = i;
  if (i === null) showFrame(S.frames[S.frames.length - 1] || null);
  else showFrame(S.frames[i]);
  for (const a of S.actors) if (i === null && a.hidden && !S.frames.length) a.hidden = false;
  syncActors();
  renderFilm();
  sfx.tick();
}

function copyFrame(i) {
  pushUndo();
  S.frames.splice(i + 1, 0, JSON.parse(JSON.stringify(S.frames[i])));
  cursor = i + 1;
  save();
  renderFilm();
  sfx.pick();
}

function deleteFrame(i) {
  pushUndo();
  S.frames.splice(i, 1);
  cursor = S.frames.length ? Math.min(i, S.frames.length - 1) : null;
  if (cursor !== null) showFrame(S.frames[cursor]);
  save();
  renderFilm();
  sfx.popIn();
}

function shoot() {
  if (playing || !S.actors.length) return;
  if (S.frames.length >= settings.level().maxFrames) { sfx.buzz(120); return; }
  pushUndo();
  const f = currentFrame();
  if (cursor === null) S.frames.push(f);
  else { S.frames.splice(cursor + 1, 0, f); cursor += 1; }
  save();
  const fl = $('flash');
  fl.classList.remove('go');
  void fl.offsetWidth;
  fl.classList.add('go');
  sfx.shutter();
  sfx.buzz(20);
  renderFilm();
}

// Breytingar á leikara í ramma sem verið er að breyta vistast í rammann.
function storeEdit() {
  if (cursor !== null && S.frames[cursor]) {
    const s0 = S.frames[cursor].s;
    S.frames[cursor] = currentFrame();
    if (s0) S.frames[cursor].s = s0;
  }
  save();
  renderFilm();
}

// ---------- Spilun ----------
let playing = null;
/** Spilar myndina með tónlist, rödd og hljóðbrellum. opts: {record, onEnd} */
async function play(opts = {}) {
  if (playing) { stop(); return; }
  if (S.frames.length < 2) { sfx.buzz(60); return; }
  sfx.unlock();
  if (opts.record) {
    try { await voice.startRecording(); } catch { sfx.buzz(200); sfx.popIn(); return; }
    document.body.classList.add('recording');
  }
  playing = { t0: now(), last: -1, back: cursor, opts };
  document.body.classList.add('playing');
  ghostsGroup.visible = false;
  updateRing();
  updateWire();
  if (S.music) sfx.music(S.music);
  if (S.voice && !opts.record) voice.playVoice(S.voice);
  if (!S.music && !S.voice && !opts.record && !opts.quiet) sfx.ding();
}
function stop() {
  if (!playing) return;
  const { back, opts } = playing;
  playing = null;
  sfx.stopMusic();
  voice.stopVoice();
  document.body.classList.remove('playing');
  ghostsGroup.visible = true;
  if (opts.record) finishRecording();
  selectFrame(back);
  if (opts.onEnd) opts.onEnd();
}
async function finishRecording() {
  document.body.classList.remove('recording');
  const blob = await voice.stopRecording();
  if (!blob || !blob.size) return;
  await voice.putVoice(S.id, blob).catch(() => {});
  voice.forget(S.id);
  S.voice = S.id;
  save();
  drawSoundBtns();
  sfx.ding();
}
// Niðurtalning áður en upptaka hefst: 3, 2, 1.
function countdown(done) {
  const el = $('count');
  let n = 3;
  el.hidden = false;
  const step = () => {
    if (n === 0) { el.hidden = true; done(); return; }
    el.textContent = '';
    for (let i = 0; i < n; i++) el.appendChild(document.createElement('i'));
    sfx.tick();
    n--;
    setTimeout(step, 800);
  };
  step();
}
w.onFrame((t) => {
  if (!playing || !active) return false;
  const i = Math.floor(((t - playing.t0) / 1000) * S.fps);
  if (i >= S.frames.length) { stop(); return true; }
  if (i !== playing.last) {
    for (let k = playing.last + 1; k <= i; k++) { const s2 = S.frames[k].s; if (s2 && sfx.SFX[s2]) sfx.SFX[s2](); }
    playing.last = i;
    showFrame(S.frames[i]);
    [...filmEl.children].forEach((c, k) => c.classList.toggle('playhead', k === i));
  }
  return true;
});

// ---------- Töfrahreyfing ----------
let magic = null;
function startMagic() {
  const a = S.actors.find((x) => x.id === selected && !x.hidden);
  if (!a || playing) { sfx.tick(); return; }
  magic = { id: a.id, start: poseOf(a) };
  $('st-magic').hidden = false;
  $('st-wand').classList.add('on');
  updateGhosts();
  sfx.ding();
}
function endMagic() {
  magic = null;
  $('st-magic').hidden = true;
  $('st-wand').classList.remove('on');
  updateGhosts();
}

// Hreyfingar á staðnum: [fjöldi ramma, fjöldi sveiflna].
const IN_PLACE = { wave: [18, 3], dance: [28, 4], yes: [12, 2.5], no: [12, 2.5] };

function makeMagic(style) {
  const a = S.actors.find((x) => x.id === magic.id);
  if (!a) { endMagic(); return; }
  if (IN_PLACE[style]) { makeMove(a, style); return; }
  pushUndo();
  const p0 = magic.start, p1 = poseOf(a);
  // Labb án þess að leikarinn hafi verið færður: hann labbar áfram þangað sem hann snýr.
  if (style === 'walk' && Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) < 0.2) {
    const ang = p0[3] + (a._fwd || 0);
    p1[0] = clamp(p0[0] + Math.sin(ang) * 2.4, -BOUNDS.x, BOUNDS.x);
    p1[2] = clamp(p0[2] + Math.cos(ang) * 2.4, BOUNDS.zMin, BOUNDS.zMax);
  }
  const dx = p1[0] - p0[0], dz = p1[2] - p0[2];
  const dist = Math.hypot(dx, dz);
  const face = dist > 0.2 ? Math.atan2(dx, dz) - (a._fwd || 0) : p0[3];
  const rig = a.rig && a.rig.pushed ? a.rig : null;
  const nb = rig ? rig.joints.length : 0;
  const N = clamp(Math.round(dist * 4) + 6, 8, 30);
  const base = currentFrame();
  const startF = JSON.parse(JSON.stringify(base));
  startF.a[a.id] = [...p0];
  const list = [];
  const prev = cursor === null ? S.frames[S.frames.length - 1] : S.frames[cursor];
  if (!prev || JSON.stringify(prev.a[a.id]) !== JSON.stringify(p0)) list.push(startF);
  const hops = Math.max(1, Math.round(dist / 1.3)) + (dist < 0.2 ? 2 : 0);
  const steps = Math.max(2, Math.round(dist / 0.35));
  const turn = (t) => p0[3] + angleDiff(p0[3], face) * Math.min(1, t * 4);
  for (let k = 1; k <= N; k++) {
    const t = k / N;
    let e = t, y = p0[1] + (p1[1] - p0[1]) * t, rz = 0, sq = 1, ry = turn(t);
    if (style === 'hop') {
      const ph = (t * hops) % 1;
      y += Math.sin(Math.PI * ph) * (0.9 + dist * 0.08);
      sq = ph < 0.12 || ph > 0.9 ? 0.82 : 1.06;
      if (k === N) sq = 1;
    } else if (style === 'walk') {
      const ph = Math.sin(Math.PI * steps * t);
      y += Math.abs(ph) * 0.12;
      rz = ph * (rig ? 0.05 : 0.14);
      if (k === N) rz = 0;
    } else {
      e = t * t * (3 - 2 * t);
      y += Math.sin(Math.PI * t) * 0.8;
      ry = p0[3] + angleDiff(p0[3], p1[3]) * e;
    }
    let pose = null;
    if (rig) {
      // Grindin hreyfist líka: fætur labba, hendur sveiflast, vængir blaka.
      const env = Math.min(1, t * 5, (1 - t) * 5);
      const ph = style === 'walk' ? (steps * t) / 2 : style === 'hop' ? (t * hops) % 1 : t * 3;
      pose = R.gait(rig, style, ph, k === N ? 0 : env, R.lerpPose(p0[6], p1[6], e, nb));
    }
    const f = JSON.parse(JSON.stringify(base));
    f.a[a.id] = [p0[0] + dx * e, y, p0[2] + dz * e, ry, rz, sq, pose];
    list.push(f);
  }
  if (cursor === null) S.frames.push(...list);
  else { S.frames.splice(cursor + 1, 0, ...list); cursor += list.length; }
  const last = list[list.length - 1].a[a.id];
  setPose(a, last);
  save();
  endMagic();
  syncActors();
  renderFilm();
  sfx.plop(0.4);
  sfx.buzz(25);
}
// Veifa, dansa, kinka kolli, hrista haus: leikarinn stendur kyrr en grindin hreyfist.
// Leikarar án grindar dilla sér í staðinn.
function makeMove(a, style) {
  pushUndo();
  const p = poseOf(a);
  const rig = a.rig && a.rig.pushed ? a.rig : null;
  const [N, cycles] = IN_PLACE[style];
  const base = currentFrame();
  const list = [];
  const prev = cursor === null ? S.frames[S.frames.length - 1] : S.frames[cursor];
  if (!prev || JSON.stringify(prev.a[a.id]) !== JSON.stringify(p)) {
    const f0 = JSON.parse(JSON.stringify(base));
    f0.a[a.id] = [...p];
    list.push(f0);
  }
  for (let k = 1; k <= N; k++) {
    const t = k / N;
    const env = k === N ? 0 : Math.min(1, t * 5, (1 - t) * 5);
    const ph = t * cycles;
    const sn = Math.sin(ph * Math.PI * 2);
    let y = p[1], ry = p[3], rz = p[4] || 0, sq = p[5] || 1;
    if (style === 'dance') { y += Math.abs(sn) * 0.25 * env; ry += 0.3 * sn * env; rz += (rig ? 0.05 : 0.15) * sn * env; }
    else if (!rig) {
      if (style === 'wave') rz += 0.16 * sn * env;
      else if (style === 'yes') sq = 1 - 0.1 * Math.max(0, sn) * env;
      else if (style === 'no') ry += 0.35 * sn * env;
    }
    const pose = rig ? R.gait(rig, style, ph, env, p[6] ? p[6].map((q) => (q ? [...q] : null)) : null) : p[6];
    const f = JSON.parse(JSON.stringify(base));
    f.a[a.id] = [p[0], y, p[2], ry, rz, sq, pose, p[7]];
    list.push(f);
  }
  if (cursor === null) S.frames.push(...list);
  else { S.frames.splice(cursor + 1, 0, ...list); cursor += list.length; }
  setPose(a, list[list.length - 1].a[a.id]);
  save();
  endMagic();
  syncActors();
  renderFilm();
  sfx.plop(0.4);
  sfx.buzz(25);
}

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// ---------- Snerting ----------
const touches = new Map();
function pickActor(x, y) {
  w.setRay(x, y);
  const objs = S.actors.filter((a) => !a.hidden).map((a) => actorObjs.get(a.id)?.pivot).filter(Boolean);
  const hit = w.raycaster.intersectObjects(objs, true)[0];
  if (hit) {
    let o = hit.object;
    while (o && o.userData.actorId === undefined) o = o.parent;
    if (o) return S.actors.find((a) => a.id === o.userData.actorId);
  }
  // Segulmagnað: næsti leikari nálægt fingrinum.
  let best = null, bd = Infinity;
  for (const a of S.actors) {
    if (a.hidden) continue;
    const s = w.toScreen(new THREE.Vector3(a.x, a.y + 0.5, a.z));
    const d = Math.hypot(s.x - x, s.y - y);
    const lim = w.screenRadius(new THREE.Vector3(a.x, a.y, a.z), a._r) + 30;
    if (d < lim && d < bd) { bd = d; best = a; }
  }
  return best;
}

export function pointerDown(e) {
  if (playing) { stop(); return; }
  const x = e.clientX, y = e.clientY;
  if (wireView && wireFor && !touches.size) {
    const j = wireView.pick(x, y, w.toScreen, window.innerHeight < 500 ? 26 : 32);
    if (j >= 0) {
      pushUndo();
      const o = actorObjs.get(wireFor.id);
      const n = new THREE.Vector3();
      w.camera.getWorldDirection(n);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, o.bones[j].getWorldPosition(new THREE.Vector3()));
      touches.set(e.pointerId, { mode: 'bend', actor: wireFor, j, plane, x, y });
      sfx.pick();
      return;
    }
  }
  const a = pickActor(x, y);
  if (a) {
    const other = [...touches.values()].find((t) => t.actor === a);
    if (other) {
      // Tveir fingur: snúa leikaranum.
      touches.set(e.pointerId, { mode: 'twist', actor: a, partner: other, ang: Math.atan2(y - other.y, x - other.x), x, y });
      other.mode = 'twistPartner';
      return;
    }
    selected = a.id;
    pushUndo();
    const q = w.rayPlane(x, y, a.y) || new THREE.Vector3(a.x, a.y, a.z);
    touches.set(e.pointerId, { mode: 'move', actor: a, off: [a.x - q.x, a.z - q.z], x, y, moved: 0, x0: x, y0: y });
    updateRing();
    sfx.pick();
    w.requestRender();
    return;
  }
  // Tveir fingur á auðu sviði: þysja myndavélina.
  const other = [...touches.values()].find((o) => o.mode === 'cam');
  if (other) {
    other.mode = 'zoomPartner';
    touches.set(e.pointerId, { mode: 'zoom', partner: other, x, y, d0: Math.max(20, Math.hypot(x - other.x, y - other.y)), z0: S.cam.z || 1 });
    return;
  }
  touches.set(e.pointerId, { mode: 'cam', x, y });
}

export function zoomBy(f) {
  S.cam.z = clamp((S.cam.z || 1) * f, 0.6, 1.8);
  placeCamera();
}
function pinchZoom(t) {
  const p = t.partner;
  S.cam.z = clamp(t.z0 * Math.max(20, Math.hypot(t.x - p.x, t.y - p.y)) / t.d0, 0.6, 1.8);
  placeCamera();
}

export function pointerMove(e) {
  const t = touches.get(e.pointerId);
  if (!t) return;
  const x = e.clientX, y = e.clientY;
  const dx = x - t.x, dy = y - t.y;
  t.x = x; t.y = y;
  if (t.mode === 'move') {
    const a = t.actor;
    const q = w.rayPlane(x, y, a.y);
    if (!q) return;
    const nx = clamp(q.x + t.off[0], -BOUNDS.x, BOUNDS.x), nz = clamp(q.z + t.off[1], BOUNDS.zMin, BOUNDS.zMax);
    const mx = nx - a.x, mz = nz - a.z;
    t.moved += Math.hypot(mx, mz);
    // Leikarinn snýr sér í hreyfingarátt, eins og leikfang.
    if (t.moved > 0.4 && Math.hypot(mx, mz) > 0.015) a.ry += angleDiff(a.ry, Math.atan2(mx, mz) - (a._fwd || 0)) * 0.25;
    a.x = nx; a.z = nz;
    syncActors();
  } else if (t.mode === 'bend') {
    const a = t.actor, o = actorObjs.get(a.id);
    const p = w.setRay(x, y).intersectPlane(t.plane, new THREE.Vector3());
    if (!p || !o) return;
    R.ik(a.rig, o.bones, t.j, p);
    a.pose = R.readPose(o.bones);
    updateWire();
    w.requestRender();
  } else if (t.mode === 'twist') {
    const p = t.partner;
    const ang = Math.atan2(y - p.y, x - p.x);
    t.actor.ry -= angleDiff(t.ang, ang);
    t.ang = ang;
    syncActors();
  } else if (t.mode === 'twistPartner') {
    const p = [...touches.values()].find((o) => o.partner === t && o.mode === 'twist');
    if (p) {
      const ang = Math.atan2(p.y - y, p.x - x);
      t.actor.ry -= angleDiff(p.ang, ang);
      p.ang = ang;
      syncActors();
    }
  } else if (t.mode === 'zoom') {
    pinchZoom(t);
  } else if (t.mode === 'zoomPartner') {
    const z = [...touches.values()].find((o) => o.partner === t && o.mode === 'zoom');
    if (z) pinchZoom(z);
  } else if (t.mode === 'cam') {
    S.cam.az = clamp(S.cam.az - dx * 0.0028, -0.7, 0.7);
    S.cam.el = clamp(S.cam.el + dy * 0.003, 0.04, 0.75);
    placeCamera();
  }
}

export function pointerUp(e, overShelf) {
  const t = touches.get(e.pointerId);
  if (!t) return;
  touches.delete(e.pointerId);
  if (t.mode === 'bend') { sfx.thud(); storeEdit(); return; }
  if (t.mode === 'move' || t.mode === 'twist') {
    if (t.mode === 'move' && overShelf(e.clientX, e.clientY)) { removeActor(t.actor); return; }
    if (t.mode === 'move' && t.moved < 0.02) { undoStack.pop(); updateUndo(); return; }
    sfx.thud();
    storeEdit();
  } else if (t.mode === 'cam') save();
  else if (t.mode === 'zoom' || t.mode === 'zoomPartner') {
    // Fingurinn sem eftir er gerir ekkert meira.
    for (const o of touches.values()) if (o.partner === t || t.partner === o) o.mode = 'none';
    save();
  }
}

// ---------- Leikarar af hillunni ----------
export function addActor(e, item) {
  if (playing) return;
  pushUndo();
  const p = w.rayPlane(e.clientX, e.clientY + 140, 0) || new THREE.Vector3();
  const a = {
    id: S.nextActor++, blobs: JSON.parse(JSON.stringify(item.blobs)),
    rig: item.rig && item.rig.pushed ? JSON.parse(JSON.stringify(item.rig)) : autoRig(item.blobs),
    x: clamp(p.x, -BOUNDS.x, BOUNDS.x), y: 0, z: clamp(p.z, BOUNDS.zMin, BOUNDS.zMax), ry: 0, rz: 0, sq: 1,
  };
  S.actors.push(a);
  buildActor(a);
  selected = a.id;
  if (cursor !== null) S.frames[cursor].a[a.id] = poseOf(a);
  touches.set(e.pointerId, { mode: 'move', actor: a, off: [0, 0], x: e.clientX, y: e.clientY, moved: 1 });
  syncActors();
  save();
  sfx.plop(0.4);
  sfx.buzz(15);
}

// Litla borðið: leirkarlar fá einfalda grind sjálfkrafa svo töfrahreyfingin hreyfi fæturna.
function autoRig(blobs) {
  if (!settings.level().autoRig || blobs.length < 3) return null;
  const { min, max } = R.figureBox(blobs);
  if (max[1] < 1.0 * Math.max(max[0] - min[0], max[2] - min[2])) return null;
  const rig = R.fitRig('karl', blobs);
  rig.pushed = true;
  return rig;
}

function removeActor(a) {
  S.actors = S.actors.filter((x) => x !== a);
  for (const f of S.frames) delete f.a[a.id];
  const o = actorObjs.get(a.id);
  if (o) { actorsGroup.remove(o.pivot); ghostsGroup.remove(o.ghost); actorObjs.delete(a.id); }
  if (selected === a.id) selected = null;
  if (magic && magic.id === a.id) endMagic();
  save();
  syncActors();
  renderFilm();
  sfx.popIn();
}

function lift(dy) {
  const a = S.actors.find((x) => x.id === selected && !x.hidden);
  if (!a || playing) return;
  pushUndo();
  a.y = clamp(a.y + dy, 0, BOUNDS.yMax);
  syncActors();
  storeEdit();
  sfx.pick();
}

// ---------- Inn og út ----------
export function enter() {
  active = true;
  root.visible = true;
  buildSet();
  placeCamera();
  if (cursor === null && S.frames.length) showFrame(S.frames[S.frames.length - 1]);
  else syncActors();
  renderFilm();
}
export function exit() {
  if (playing) stop();
  if (magic) endMagic();
  active = false;
  root.visible = false;
}
export const onResize = () => { if (active) placeCamera(); };

export function undo() {
  if (!undoStack.length || playing) return false;
  const st = JSON.parse(undoStack.pop());
  const ids = new Set(st.S.actors.map((a) => a.id));
  for (const [id, o] of actorObjs) if (!ids.has(id)) { actorsGroup.remove(o.pivot); ghostsGroup.remove(o.ghost); actorObjs.delete(id); }
  const had = new Set(S.actors.map((a) => a.id));
  const setChanged = st.S.set !== S.set;
  S = st.S;
  cursor = st.cursor;
  for (const a of S.actors) if (!had.has(a.id) || !actorObjs.has(a.id)) buildActor(a);
  for (const a of S.actors) if (!a._r) { const o = actorObjs.get(a.id); if (o) a._r = 0.6; }
  if (setChanged) buildSet();
  placeCamera();
  if (cursor !== null) showFrame(S.frames[cursor]); else syncActors();
  save();
  renderFilm();
  updateUndo();
  return true;
}

// ---------- Svipbrigði ----------
function setExpr(kind, idx) {
  const a = S.actors.find((x) => x.id === selected && !x.hidden);
  if (!a || playing) { sfx.buzz(60); return; }
  pushUndo();
  const e = a.expr ? [...a.expr] : [-1, -1];
  const k = kind === 'm' ? 0 : 1;
  e[k] = e[k] === idx ? -1 : idx;
  a.expr = e[0] < 0 && e[1] < 0 ? null : e;
  syncActors();
  storeEdit();
  drawFaceBtns();
  sfx.plop(0.2);
}
function drawFaceBtns() {
  const a = S.actors.find((x) => x.id === selected);
  const e = (a && a.expr) || [-1, -1];
  document.querySelectorAll('#st-faces [data-m]').forEach((b) => b.classList.toggle('on', +b.dataset.m === e[0]));
  document.querySelectorAll('#st-faces [data-e]').forEach((b) => b.classList.toggle('on', +b.dataset.e === e[1]));
}

// ---------- Hljóð: rödd, tónlist og hljóðbrellur ----------
const SFX_ICONS = {
  plopp: '<circle cx="32" cy="36" r="14" fill="#e53935"/><path d="M14 18l6 6M50 18l-6 6M32 8v8" stroke="#ffb300" stroke-width="4" stroke-linecap="round"/>',
  fotatak: '<g fill="#6d4c41"><ellipse cx="22" cy="40" rx="7" ry="11"/><ellipse cx="42" cy="24" rx="7" ry="11"/><circle cx="17" cy="25" r="3"/><circle cx="37" cy="9" r="3"/></g>',
  oldur: '<path d="M4 30q7-8 14 0t14 0t14 0t14 0M4 44q7-8 14 0t14 0t14 0t14 0" fill="none" stroke="#1e88e5" stroke-width="5" stroke-linecap="round"/>',
  hlatur: '<circle cx="32" cy="32" r="24" fill="#ffca28"/><path d="M18 26q4-5 8 0M38 26q4-5 8 0" fill="none" stroke="#5d4037" stroke-width="3.5" stroke-linecap="round"/><path d="M18 36h28q-2 14-14 14T18 36z" fill="#5d4037"/>',
  boing: '<path d="M32 58V46M32 46q-14-3 0-7t0-7-0 0q-14-3 0-7t0-7" fill="none" stroke="#7e57c2" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="12" r="8" fill="#ec407a"/>',
};
const MUSIC_ICONS = {
  none: '<path d="M24 46V16l22-5v30" fill="none" stroke="#9e9e9e" stroke-width="4"/><circle cx="19" cy="46" r="7" fill="#9e9e9e"/><circle cx="41" cy="41" r="7" fill="#9e9e9e"/><path d="M10 10l44 44" stroke="#e53935" stroke-width="5" stroke-linecap="round"/>',
  glatt: '<circle cx="32" cy="32" r="24" fill="#fff59d"/><path d="M26 44V18l16-4v26" fill="none" stroke="#f57f17" stroke-width="4"/><circle cx="22" cy="44" r="5" fill="#f57f17"/><circle cx="38" cy="40" r="5" fill="#f57f17"/>',
  spenna: '<circle cx="32" cy="32" r="24" fill="#d1c4e9"/><path d="M26 44V18l16-4v26" fill="none" stroke="#4527a0" stroke-width="4"/><circle cx="22" cy="44" r="5" fill="#4527a0"/><circle cx="38" cy="40" r="5" fill="#4527a0"/><path d="M46 8l-4 8h6l-4 8" fill="none" stroke="#4527a0" stroke-width="2.5"/>',
  rolegt: '<circle cx="32" cy="32" r="24" fill="#b3e5fc"/><path d="M26 44V18l16-4v26" fill="none" stroke="#0277bd" stroke-width="4"/><circle cx="22" cy="44" r="5" fill="#0277bd"/><circle cx="38" cy="40" r="5" fill="#0277bd"/><path d="M44 12q4 2 8 0" stroke="#0277bd" stroke-width="2.5" fill="none"/>',
};
function setSfx(name) {
  const i = cursor !== null ? cursor : S.frames.length - 1;
  sfx.unlock();
  if (sfx.SFX[name]) sfx.SFX[name]();
  if (i < 0 || playing) return;
  pushUndo();
  const f = S.frames[i];
  if (f.s === name) delete f.s; else f.s = name;
  save();
  renderFilm();
}
function setMusic(name) {
  sfx.unlock();
  S.music = name === 'none' ? null : name;
  save();
  drawSoundBtns();
  if (S.music) { sfx.music(S.music); clearTimeout(setMusic.t); setMusic.t = setTimeout(() => { if (!playing) sfx.stopMusic(); }, 2500); } else sfx.stopMusic();
}
function drawSoundBtns() {
  document.querySelectorAll('#st-sounds [data-music]').forEach((b) => b.classList.toggle('on', (S.music || 'none') === b.dataset.music));
  $('st-novoice').hidden = !S.voice;
  $('st-mic').classList.toggle('has', !!S.voice);
}
function recordVoice() {
  if (S.frames.length < 2 || playing || !voice.canRecord()) { sfx.buzz(80); return; }
  $('st-sounds').hidden = true;
  sfx.unlock();
  countdown(() => play({ record: true }));
}
async function removeVoice() {
  if (!S.voice) return;
  pushUndo();
  await voice.delVoice(S.voice).catch(() => {});
  voice.forget(S.voice);
  S.voice = null;
  save();
  drawSoundBtns();
  sfx.popIn();
}

// ---------- Myndirnar (fyrir bíósalinn) ----------
function loadInto(film) {
  if (playing) stop();
  for (const [, o] of actorObjs) { actorsGroup.remove(o.pivot); ghostsGroup.remove(o.ghost); }
  actorObjs.clear();
  S = film;
  cursor = null;
  selected = null;
  undoStack.length = 0;
  updateUndo();
  for (const a of S.actors) buildActor(a);
  if (active) { buildSet(); placeCamera(); }
  if (S.frames.length) showFrame(S.frames[S.frames.length - 1]); else syncActors();
  save();
  if (active) { renderFilm(); drawSoundBtns(); drawSetBtn(); }
}
function poster(film) {
  if (film === S) return S.frames.length ? thumbFor(S.frames[0]) : '';
  return film.poster || '';
}
function archive() {
  if (S.frames.length || S.actors.length) {
    S.poster = S.frames.length ? thumbFor(S.frames[0]) : '';
    films.unshift(S);
    saveFilms();
  } else if (S.voice) voice.delVoice(S.voice).catch(() => {});
}
/** Allar myndir: núverandi fyrst. */
export const filmList = () => [S, ...films].filter((f) => f === S || f.frames.length).map((f) => ({ id: f.id, poster: poster(f), frames: f.frames.length, current: f === S }));
export function openFilm(id) {
  if (id === S.id) return;
  const i = films.findIndex((f) => f.id === id);
  if (i < 0) return;
  const f = films.splice(i, 1)[0];
  archive();
  saveFilms();
  loadInto(f);
}
export function startNewFilm() {
  archive();
  loadInto(newFilm(S.set));
}
export const playFilm = (onEnd) => { selectFrame(null); play({ onEnd, quiet: true }); };
export const stopFilm = () => stop();
export const isPlaying = () => !!playing;
export const frameCount = () => S.frames.length;
export const filmSeconds = () => S.frames.length / S.fps;

// ---------- Viðmót ----------
const SPEED_ICONS = {
  6: '<path d="M14 40c0-10 8-16 18-16s16 6 16 14H14z" fill="#a5d6a7" stroke="#2e7d32" stroke-width="3"/><circle cx="32" cy="34" r="8" fill="none" stroke="#2e7d32" stroke-width="3"/><path d="M48 38c4 0 6-4 6-8M50 30l2-6M54 30l4-4" stroke="#2e7d32" stroke-width="3" fill="none" stroke-linecap="round"/>',
  8: '<path d="M18 22l14 10-14 10M32 22l14 10-14 10" fill="none" stroke="#6d4c41" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  12: '<path d="M10 22l12 10-12 10M24 22l12 10-12 10M38 22l12 10-12 10" fill="none" stroke="#e65100" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
};
const SET_ICONS = {
  bord: '<rect x="6" y="30" width="52" height="10" rx="3" fill="#e9c48f" stroke="#8a5a3c" stroke-width="3"/><circle cx="32" cy="22" r="8" fill="#e53935"/>',
  fjara: '<rect x="4" y="4" width="56" height="56" rx="10" fill="#bfe3ff"/><rect x="4" y="34" width="56" height="10" fill="#4fa3e0"/><rect x="4" y="44" width="56" height="16" rx="0" fill="#efd39b"/><circle cx="46" cy="16" r="7" fill="#ffd54f"/>',
  skogur: '<rect x="4" y="4" width="56" height="56" rx="10" fill="#d4ecd0"/><rect x="4" y="46" width="56" height="14" fill="#7cb342"/><rect x="18" y="30" width="5" height="18" fill="#795548"/><circle cx="20" cy="26" r="10" fill="#388e3c"/><rect x="42" y="32" width="5" height="16" fill="#795548"/><circle cx="44" cy="28" r="9" fill="#2e7d32"/>',
  geimur: '<rect x="4" y="4" width="56" height="56" rx="10" fill="#10152e"/><circle cx="22" cy="24" r="9" fill="#ff8a65"/><ellipse cx="22" cy="24" rx="15" ry="4" fill="none" stroke="#ffe082" stroke-width="2.5"/><circle cx="46" cy="14" r="2" fill="#fff59d"/><circle cx="50" cy="34" r="2" fill="#fff59d"/><rect x="4" y="46" width="56" height="14" fill="#8d8d99"/>',
  eldhus: '<rect x="4" y="4" width="56" height="56" rx="10" fill="#ffcc80"/><rect x="4" y="44" width="56" height="16" fill="#f5e6c8"/><rect x="30" y="30" width="24" height="5" fill="#a1887f"/><rect x="32" y="35" width="3" height="11" fill="#8d6e63"/><rect x="49" y="35" width="3" height="11" fill="#8d6e63"/><circle cx="38" cy="25" r="5" fill="#90a4ae"/>',
  skip: '<rect x="4" y="4" width="56" height="56" rx="10" fill="#bfe3ff"/><rect x="4" y="44" width="56" height="16" fill="#3f8fd2"/><path d="M12 40h40l-6 8H18z" fill="#8d6e63"/><rect x="31" y="12" width="3" height="28" fill="#6d4c41"/><path d="M34 14l14 12H34z" fill="#fafafa"/><rect x="29" y="8" width="8" height="5" fill="#212121"/>',
};

let drawSetBtn = () => {};
export function initUI({ onUndoChange }) {
  updateUndo = onUndoChange;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) S = { ...S, ...JSON.parse(raw) };
    if (!S.id) S.id = newFilm().id;
    films = JSON.parse(localStorage.getItem(FILMS_KEY) || '[]');
  } catch { /* nýtt myndaver */ }
  for (const a of S.actors) buildActor(a);

  // Svipbrigði
  const facesEl = $('st-faces');
  facesEl.innerHTML = '<div class="row">' + F.MOUTHS.map((m, i) => `<button type="button" data-m="${i}"><svg viewBox="0 0 64 64">${F.MOUTH_ICONS[m]}</svg></button>`).join('') + '</div>'
    + '<div class="row">' + F.EYES.map((m, i) => `<button type="button" data-e="${i}"><svg viewBox="0 0 64 64">${F.EYE_ICONS[m]}</svg></button>`).join('') + '</div>';
  facesEl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.m !== undefined) setExpr('m', +b.dataset.m); else setExpr('e', +b.dataset.e);
  });
  $('st-face').addEventListener('click', () => {
    if (!S.actors.some((x) => x.id === selected && !x.hidden)) { sfx.buzz(60); sfx.tick(); return; }
    facesEl.hidden = !facesEl.hidden;
    $('st-sounds').hidden = true;
    drawFaceBtns();
  });
  // Hljóð
  const soundsEl = $('st-sounds');
  soundsEl.querySelector('.music').innerHTML = ['none', ...sfx.TUNE_NAMES].map((n) => `<button type="button" data-music="${n}"><svg viewBox="0 0 64 64">${MUSIC_ICONS[n]}</svg></button>`).join('');
  soundsEl.querySelector('.fx').innerHTML = Object.keys(sfx.SFX).map((n) => `<button type="button" data-sfx="${n}"><svg viewBox="0 0 64 64">${SFX_ICONS[n]}</svg></button>`).join('');
  soundsEl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.music) setMusic(b.dataset.music);
    else if (b.dataset.sfx) setSfx(b.dataset.sfx);
  });
  $('st-mic').addEventListener('click', recordVoice);
  $('st-novoice').addEventListener('click', removeVoice);
  $('st-sound').addEventListener('click', () => { soundsEl.hidden = !soundsEl.hidden; facesEl.hidden = true; drawSoundBtns(); });
  drawSoundBtns();

  $('st-shoot').addEventListener('click', () => { sfx.unlock(); shoot(); });
  $('st-play').addEventListener('click', () => { sfx.unlock(); play(); });
  const speed = $('st-speed');
  const drawSpeed = () => { speed.innerHTML = `<svg viewBox="0 0 64 64">${SPEED_ICONS[S.fps]}</svg>`; };
  drawSpeed();
  speed.addEventListener('click', () => { S.fps = FPS[(FPS.indexOf(S.fps) + 1) % FPS.length]; drawSpeed(); save(); sfx.tick(); });
  $('st-up').addEventListener('click', () => lift(0.25));
  $('st-down').addEventListener('click', () => lift(-0.25));
  $('st-wand').addEventListener('click', () => (magic ? endMagic() : startMagic()));
  for (const b of document.querySelectorAll('#st-magic [data-style]')) {
    b.addEventListener('click', () => (b.dataset.style === 'cancel' ? endMagic() : makeMagic(b.dataset.style)));
  }
  const setsEl = $('sets');
  const setBtn = $('st-set');
  drawSetBtn = () => { setBtn.innerHTML = `<svg viewBox="0 0 64 64">${SET_ICONS[S.set]}</svg>`; };
  drawSetBtn();
  setsEl.innerHTML = SET_NAMES.map((n) => `<button type="button" data-set="${n}"><svg viewBox="0 0 64 64">${SET_ICONS[n]}</svg></button>`).join('');
  setBtn.addEventListener('click', () => { setsEl.hidden = !setsEl.hidden; });
  setsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-set]');
    if (!b) return;
    if (b.dataset.set !== S.set) {
      pushUndo();
      S.set = b.dataset.set;
      save();
      buildSet();
      drawSetBtn();
      for (const f of S.frames) thumbs.delete(f);
      renderFilm();
      sfx.whoosh();
    }
    setsEl.hidden = true;
  });
}

// Fyrir prófanir.
export const debug = { get S() { return S; }, get cursor() { return cursor; }, get selected() { return selected; } };
