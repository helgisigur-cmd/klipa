// Vírgrindar-vinnusvæðið: velja grind, draga liði á sinn stað, þrýsta vírnum inn og prófa.
import * as THREE from 'three';
import * as w from './world.js';
import * as sfx from './sound.js';
import { saveShelf, renderShelf, shelf } from './ui.js';
import * as R from './rig.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let item = null; // hlutur á hillunni sem verið er að vinna með
let fig = null, view = null, H = 1;
let active = false;
let selBlob = null;
const cam = { az: 0.35, el: 0.28 };
const undoStack = [];
let updateUndo = () => {};
export const canUndo = () => undoStack.length > 0;

const root = new THREE.Group();
root.visible = false;
w.scene.add(root);
const stage = new THREE.Group();
root.add(stage);
{
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), w.table.material);
  floor.receiveShadow = true;
  floor.position.y = -0.07;
  stage.add(floor);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.06, 64), new THREE.MeshStandardMaterial({ color: '#dfe9ef', roughness: 0.5 }));
  ped.position.y = -0.03;
  ped.receiveShadow = true;
  stage.add(ped);
}
const figGroup = new THREE.Group();
root.add(figGroup);
const hiMat = w.clayMaterial.clone();
hiMat.emissive = new THREE.Color('#ffb300');
hiMat.emissiveIntensity = 0.45;

function pushUndo() {
  undoStack.push(JSON.stringify(item.rig || null));
  if (undoStack.length > 60) undoStack.shift();
  updateUndo();
}

function save() {
  saveShelf();
  renderShelf();
}

// ---------- Teikning ----------
function placeCamera() {
  const k = w.camera.aspect >= 1.3 ? 1 : 1.3 / w.camera.aspect;
  const d = (Math.max(H, 1) * 2.0 + 1.2) * k;
  const t = new THREE.Vector3(0, Math.max(H, 0.6) * 0.5, 0);
  w.camera.position.set(Math.sin(cam.az) * Math.cos(cam.el) * d, t.y + Math.sin(cam.el) * d, Math.cos(cam.az) * Math.cos(cam.el) * d);
  w.camera.lookAt(t);
  w.camera.updateMatrixWorld();
  refreshWire();
}

function jointPos(i) {
  const rig = item.rig;
  if (fig && fig.bones) return fig.bones[i].getWorldPosition(new THREE.Vector3());
  return new THREE.Vector3(...rig.joints[i].p);
}

function refreshWire() {
  if (view) {
    figGroup.updateMatrixWorld(true);
    view.update(jointPos, w.camera, window.innerHeight);
  }
  w.requestRender();
}

function rebuild() {
  figGroup.clear();
  if (view) { root.remove(view.group); view.dispose(); view = null; }
  fig = null;
  selBlob = null;
  if (!item) { refreshButtons(); w.requestRender(); return; }
  const rig = item.rig;
  const skinned = rig && rig.pushed ? rig : null;
  const geos = R.buildGeometries(item.blobs, skinned);
  fig = R.buildFigure(item.blobs, skinned, w.clayMaterial, geos);
  figGroup.add(fig.group);
  H = Math.max(0.3, R.figureBox(item.blobs).max[1]);
  if (rig) {
    view = new R.WireView(rig);
    view.ballPx = window.innerHeight < 500 ? 11 : 14;
    if (rig.pushed) view.hide.add(R.rootOf(rig));
    root.add(view.group);
  }
  refreshButtons();
  placeCamera();
}

function refreshButtons() {
  const rig = item && item.rig;
  document.querySelectorAll('#wr-tpl [data-tpl]').forEach((b) => b.classList.toggle('on', !!rig && rig.tpl === b.dataset.tpl));
  $('wr-mirror').classList.toggle('on', !!rig && rig.mirror);
  $('wr-mirror').hidden = !rig || rig.pushed;
  $('wr-push').classList.toggle('on', !!rig && rig.pushed);
  $('wr-push').disabled = !rig;
  $('wr-reset').hidden = !rig || !rig.pushed;
  $('wr-empty').hidden = !!item;
  document.body.classList.toggle('wire-on', !!item);
}

// ---------- Aðgerðir ----------
export function load(e, it) {
  if (it === item) return;
  item = it;
  if (!item.rig) item.rig = R.fitRig('karl', item.blobs);
  undoStack.length = 0;
  updateUndo();
  rebuild();
  save();
  sfx.plop(0.4);
  sfx.buzz(15);
}

function chooseTemplate(tpl) {
  if (!item) { sfx.tick(); return; }
  pushUndo();
  const mirror = item.rig ? item.rig.mirror : true;
  item.rig = R.fitRig(tpl, item.blobs);
  item.rig.mirror = mirror;
  rebuild();
  save();
  sfx.pick();
}

function togglePush() {
  if (!item || !item.rig) return;
  pushUndo();
  item.rig.pushed = !item.rig.pushed;
  rebuild();
  save();
  if (item.rig.pushed) { sfx.stamp(); sfx.buzz(30); } else { sfx.unstick(); }
}

function resetPose() {
  if (!fig || !fig.bones) return;
  R.applyPose(fig.bones, null);
  refreshWire();
  sfx.whoosh();
}

function assign(blobId, joint) {
  const rig = item.rig;
  pushUndo();
  // Liður sem pikkað er á: klípan fylgir hlutanum sem endar í þeim lið.
  rig.assign[blobId] = rig.joints[joint].par >= 0 ? rig.joints[joint].par : joint;
  const pose = R.readPose(fig.bones);
  rebuild();
  R.applyPose(fig.bones, pose);
  refreshWire();
  save();
  sfx.plop(0.3);
  sfx.buzz(20);
}

function highlight(id) {
  if (!fig) return;
  for (const m of fig.meshes) m.material = m.userData.blobId === id ? hiMat : w.clayMaterial;
  w.requestRender();
}

// ---------- Snerting ----------
const touches = new Map();
function planeAt(p) {
  const n = new THREE.Vector3();
  w.camera.getWorldDirection(n);
  return new THREE.Plane().setFromNormalAndCoplanarPoint(n, p);
}

export function pointerDown(e) {
  const x = e.clientX, y = e.clientY;
  if (item && view) {
    const j = view.pick(x, y, w.toScreen, window.innerHeight < 500 ? 26 : 34);
    if (j >= 0) {
      if (!item.rig.pushed) pushUndo();
      touches.set(e.pointerId, { mode: 'joint', j, plane: planeAt(jointPos(j)), x0: x, y0: y, moved: 0 });
      sfx.pick();
      return;
    }
    if (item.rig.pushed && fig) {
      w.setRay(x, y);
      const hit = w.raycaster.intersectObjects(fig.meshes, false)[0];
      if (hit) {
        const id = hit.object.userData.blobId;
        selBlob = selBlob === id ? null : id;
        highlight(selBlob);
        sfx.tick();
        touches.set(e.pointerId, { mode: 'none' });
        return;
      }
    }
  }
  touches.set(e.pointerId, { mode: 'cam', x, y });
}

export function pointerMove(e) {
  const t = touches.get(e.pointerId);
  if (!t) return;
  const x = e.clientX, y = e.clientY;
  if (t.mode === 'cam') {
    cam.az -= (x - t.x) * 0.006;
    cam.el = clamp(cam.el + (y - t.y) * 0.004, 0.02, 1.1);
    t.x = x; t.y = y;
    placeCamera();
  } else if (t.mode === 'joint') {
    t.moved = Math.max(t.moved, Math.hypot(x - t.x0, y - t.y0));
    if (t.moved < 6) return;
    if (selBlob !== null) return; // verið að velja lið fyrir klípu
    const p = w.setRay(x, y).intersectPlane(t.plane, new THREE.Vector3());
    if (!p) return;
    const rig = item.rig;
    if (!rig.pushed) {
      p.y = Math.max(0, p.y);
      rig.joints[t.j].p = [p.x, p.y, p.z].map((v) => +v.toFixed(4));
      if (rig.mirror) R.mirrorJoint(rig, t.j);
    } else {
      R.ik(rig, fig.bones, t.j, p);
    }
    refreshWire();
  }
}

export function pointerUp(e) {
  const t = touches.get(e.pointerId);
  if (!t) return;
  touches.delete(e.pointerId);
  if (t.mode !== 'joint') return;
  if (selBlob !== null && t.moved < 12) { assign(selBlob, t.j); return; }
  if (!item.rig.pushed) {
    if (t.moved < 6) { undoStack.pop(); updateUndo(); return; }
    save();
    sfx.thud();
  }
}

// ---------- Inn og út ----------
export function enter() {
  active = true;
  root.visible = true;
  w.scene.background = new THREE.Color('#f3e6cf');
  // Hluturinn gæti hafa dottið af hillunni (hillan er takmörkuð).
  if (item && !shelf.includes(item)) item = null;
  rebuild();
  placeCamera();
}
export function exit() {
  active = false;
  root.visible = false;
  touches.clear();
}
export const onResize = () => { if (active) placeCamera(); };

export function undo() {
  if (!undoStack.length || !item) return false;
  item.rig = JSON.parse(undoStack.pop());
  rebuild();
  save();
  updateUndo();
  return true;
}

export function initUI({ onUndoChange }) {
  updateUndo = onUndoChange;
  document.querySelectorAll('#wr-tpl [data-tpl]').forEach((b) => b.addEventListener('click', () => chooseTemplate(b.dataset.tpl)));
  $('wr-mirror').addEventListener('click', () => {
    if (!item || !item.rig) return;
    item.rig.mirror = !item.rig.mirror;
    refreshButtons();
    save();
    sfx.tick();
  });
  $('wr-push').addEventListener('click', togglePush);
  $('wr-reset').addEventListener('click', resetPose);
}

// Fyrir prófanir.
export const debug = {
  get item() { return item; }, get fig() { return fig; }, get selBlob() { return selBlob; },
  jointScreen: (i) => w.toScreen(jointPos(i)),
};
