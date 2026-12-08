// Vírgrindin: sniðmát, aðlögun að leirhlut, húðun klípanna á beinin, beyging (IK) og göngulag.
import * as THREE from 'three';
import { buildBlobGeometry } from './clay.js';
import { contactsFor } from './world.js';

export const TEMPLATES = ['karl', 'dyr', 'fugl', 'ormur', 'fiskur'];

// [nafn, foreldri, x, y, z] í hnitum þar sem x og z eru -1..1 (hálf breidd/dýpt) og y er 0..1 (hæð).
// Í löngu sniðmátunum er x langásinn og höfuðið í +x.
const T = {
  karl: [
    ['pelvis', null, 0, 0.42, 0],
    ['chest', 'pelvis', 0, 0.66, 0],
    ['neck', 'chest', 0, 0.78, 0],
    ['head', 'neck', 0, 1, 0],
    ['shoulderL', 'chest', 0.4, 0.72, 0], ['elbowL', 'shoulderL', 0.68, 0.58, 0], ['handL', 'elbowL', 0.9, 0.45, 0],
    ['hipL', 'pelvis', 0.24, 0.38, 0], ['kneeL', 'hipL', 0.26, 0.2, 0], ['footL', 'kneeL', 0.26, 0.02, 0],
  ],
  dyr: [
    ['hips', null, -0.55, 0.62, 0],
    ['chest', 'hips', 0.45, 0.62, 0],
    ['neck', 'chest', 0.68, 0.8, 0],
    ['head', 'neck', 1, 0.86, 0],
    ['tail', 'hips', -1, 0.78, 0],
    ['fLegL', 'chest', 0.45, 0.48, 0.6], ['fKneeL', 'fLegL', 0.45, 0.24, 0.6], ['fFootL', 'fKneeL', 0.45, 0.02, 0.6],
    ['bLegL', 'hips', -0.55, 0.48, 0.6], ['bKneeL', 'bLegL', -0.55, 0.24, 0.6], ['bFootL', 'bKneeL', -0.55, 0.02, 0.6],
  ],
  fugl: [
    ['body', null, -0.1, 0.42, 0],
    ['neck', 'body', 0.35, 0.66, 0],
    ['head', 'neck', 0.8, 0.95, 0],
    ['tail', 'body', -1, 0.48, 0],
    ['wingL', 'body', 0, 0.6, 0.45], ['wingTipL', 'wingL', -0.35, 0.68, 1],
    ['legL', 'body', 0, 0.24, 0.25], ['footL', 'legL', 0.08, 0.02, 0.25],
  ],
  ormur: [
    ['c2', null, -0.1, 0.45, 0],
    ['c1', 'c2', -0.5, 0.45, 0], ['c0', 'c1', -1, 0.45, 0],
    ['c3', 'c2', 0.3, 0.45, 0], ['c4', 'c3', 0.65, 0.45, 0], ['head', 'c4', 1, 0.45, 0],
  ],
  fiskur: [
    ['body', null, 0, 0.5, 0],
    ['head', 'body', 1, 0.5, 0],
    ['tailBase', 'body', -0.5, 0.5, 0],
    ['tail', 'tailBase', -1, 0.5, 0],
    ['finL', 'body', 0.1, 0.35, 1],
    ['finTop', 'body', 0, 1, 0],
  ],
};
const CHAIN = { ormur: 3, fiskur: 2 };

/** Litur hnapps eftir hlið: vinstri blár, hægri rauður, miðja grænn, höfuð gult. */
export function jointColor(j) {
  if (j.n === 'head') return '#ffca28';
  if (j.n.endsWith('L')) return '#42a5f5';
  if (j.n.endsWith('R')) return '#ef5350';
  return '#66bb6a';
}

export function figureBox(blobs) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const b of blobs) {
    const e = b.r * Math.max(...b.s);
    for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], b.pos[k] - e); max[k] = Math.max(max[k], b.pos[k] + e); }
  }
  min[1] = Math.max(0, min[1]);
  return { min, max };
}

/** Setur sniðmát í leirhlut eftir stærð hans. */
export function fitRig(tpl, blobs) {
  const { min, max } = figureBox(blobs);
  const cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2;
  const hx = Math.max(0.15, (max[0] - min[0]) / 2), hz = Math.max(0.15, (max[2] - min[2]) / 2);
  const H = Math.max(0.3, max[1]);
  const long = tpl !== 'karl';
  const swap = long && hz > hx; // langásinn liggur eftir z
  const rows = [];
  for (const [n, par, x, y, z] of T[tpl]) {
    rows.push([n, par, x, y, z]);
    if (n.endsWith('L')) rows.push([n.slice(0, -1) + 'R', par && par.endsWith('L') ? par.slice(0, -1) + 'R' : par, long ? x : -x, y, long ? -z : z]);
  }
  const idx = new Map(rows.map((r, i) => [r[0], i]));
  const joints = rows.map(([n, par, x, y, z]) => {
    let px, pz;
    if (!long) { px = cx + x * hx; pz = cz + z * hz; } else if (!swap) { px = cx + x * hx; pz = cz + z * hz * 0.8; } else { px = cx + z * hx * 0.8; pz = cz + x * hz; }
    let py = y * H;
    if (tpl === 'fiskur' && n === 'finTop') py = Math.min(H, 0.5 * H + Math.max(hx, hz) * 0.5);
    return { n, p: [px, py, pz].map((v) => +v.toFixed(4)), par: par ? idx.get(par) : -1, m: -1 };
  });
  for (const j of joints) {
    const other = j.n.endsWith('L') ? j.n.slice(0, -1) + 'R' : j.n.endsWith('R') ? j.n.slice(0, -1) + 'L' : null;
    if (other && idx.has(other)) j.m = idx.get(other);
  }
  return { tpl, joints, assign: {}, pushed: false, mirror: true, axis: swap ? 'z' : 'x', c: [cx, cz] };
}

export const isEnd = (rig, i) => !rig.joints.some((j) => j.par === i);
export const rootOf = (rig) => rig.joints.findIndex((j) => j.par === -1);

/** Áttin sem leirhluturinn snýr fram (höfuðið), sem horn um y-ás. 0 = +z. */
export function forwardAngle(rig) {
  if (rig.tpl === 'karl') return 0;
  const h = rig.joints.find((j) => j.n === 'head'), r = rig.joints[rootOf(rig)];
  return Math.atan2(h.p[0] - r.p[0], h.p[2] - r.p[2]);
}

/** Speglar lið yfir á hina hliðina. */
export function mirrorJoint(rig, i) {
  const j = rig.joints[i];
  if (j.m < 0) return;
  const o = rig.joints[j.m];
  const [cx, cz] = rig.c;
  // Karl speglast um x = cx. Löng sniðmát speglast um langásinn.
  const acrossZ = rig.tpl !== 'karl' && rig.axis === 'x';
  o.p = acrossZ ? [j.p[0], j.p[1], 2 * cz - j.p[2]] : [2 * cx - j.p[0], j.p[1], j.p[2]];
}

function segments(rig) {
  const out = [];
  rig.joints.forEach((j, i) => { if (j.par >= 0) out.push({ bone: j.par, a: rig.joints[j.par].p, b: j.p, child: i }); });
  return out;
}

const _ab = new THREE.Vector3(), _av = new THREE.Vector3();
function segDist(v, a, b) {
  _ab.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  _av.set(v.x - a[0], v.y - a[1], v.z - a[2]);
  const t = Math.max(0, Math.min(1, _av.dot(_ab) / Math.max(1e-6, _ab.lengthSq())));
  return _av.addScaledVector(_ab, -t).length();
}

/** Hvaða bein klípa fylgir þegar hún er lítil (augu, nef, eyru) eða barnið hefur valið. */
export function rigidBone(rig, b, H) {
  if (rig.assign[b.id] !== undefined) return rig.assign[b.id];
  const size = b.r * Math.max(...b.s);
  if (size > 0.16 * H) return -1;
  const v = new THREE.Vector3(...b.pos);
  let best = rootOf(rig), bd = Infinity;
  for (const s of segments(rig)) { const d = segDist(v, s.a, s.b); if (d < bd) { bd = d; best = s.bone; } }
  return best;
}

/** Rúmfræði klípa í hnitum leirhlutarins, með húðun á beinin. */
export function buildGeometries(blobs, rig) {
  const map = new Map(blobs.map((b) => [b.id, b]));
  const H = Math.max(0.3, figureBox(blobs).max[1]);
  const segs = rig ? segments(rig) : [];
  const out = new Map();
  for (const b of blobs) {
    const g = buildBlobGeometry(b, contactsFor(b, map, () => 0));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...b.pos), new THREE.Quaternion(...b.quat), new THREE.Vector3(1, 1, 1)));
    if (rig) {
      const n = g.attributes.position.count;
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      const rigid = rigidBone(rig, b, H);
      const v = new THREE.Vector3();
      const ws = new Map();
      for (let i = 0; i < n; i++) {
        if (rigid >= 0) { si[i * 4] = rigid; sw[i * 4] = 1; continue; }
        v.fromBufferAttribute(g.attributes.position, i);
        ws.clear();
        for (const s of segs) {
          const d = segDist(v, s.a, s.b) / H + 0.02;
          const wgt = 1 / d ** 4;
          ws.set(s.bone, Math.max(ws.get(s.bone) || 0, wgt));
        }
        const top = [...ws].sort((p, q) => q[1] - p[1]).slice(0, 3);
        const sum = top.reduce((a, t) => a + t[1], 0);
        top.forEach(([bone, wgt], k) => { si[i * 4 + k] = bone; sw[i * 4 + k] = wgt / sum; });
      }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    }
    out.set(b.id, g);
  }
  return out;
}

/** Bein (three.js) í hvíldarstöðu. */
export function makeBones(rig) {
  const bones = rig.joints.map((j) => { const b = new THREE.Bone(); b.userData.joint = j.n; return b; });
  rig.joints.forEach((j, i) => {
    const p = j.par >= 0 ? rig.joints[j.par].p : [0, 0, 0];
    bones[i].position.set(j.p[0] - p[0], j.p[1] - p[1], j.p[2] - p[2]);
    if (j.par >= 0) bones[j.par].add(bones[i]);
  });
  return bones;
}

/**
 * Býr til þrívíddarhóp. Án grindar eru klípurnar venjuleg net; með grind eru þær
 * húðaðar á beinin og hópurinn fær .bones.
 */
export function buildFigure(blobs, rig, material, geos) {
  const group = new THREE.Group();
  const meshes = [];
  if (!rig) {
    for (const b of blobs) {
      const m = new THREE.Mesh(geos.get(b.id), material);
      m.castShadow = true; m.receiveShadow = true; m.userData.blobId = b.id;
      group.add(m); meshes.push(m);
    }
    return { group, meshes, bones: null };
  }
  const bones = makeBones(rig);
  const root = bones[rootOf(rig)];
  root.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(bones);
  for (const b of blobs) {
    const m = new THREE.SkinnedMesh(geos.get(b.id), material);
    m.castShadow = true; m.receiveShadow = true; m.userData.blobId = b.id;
    m.frustumCulled = false;
    m.bind(skel, new THREE.Matrix4());
    group.add(m); meshes.push(m);
  }
  group.add(root);
  return { group, meshes, bones };
}

// ---------- Stellingar ----------
const ID = [0, 0, 0, 1];
export function applyPose(bones, pose) {
  if (!bones) return;
  bones.forEach((b, i) => { const q = (pose && pose[i]) || ID; b.quaternion.set(q[0], q[1], q[2], q[3]); });
}
export function readPose(bones) {
  if (!bones) return null;
  let any = false;
  const out = bones.map((b) => {
    const q = b.quaternion;
    if (Math.abs(q.w) > 0.99999) return null;
    any = true;
    return [q.x, q.y, q.z, q.w].map((v) => +v.toFixed(4));
  });
  return any ? out : null;
}
export function lerpPose(a, b, t, n) {
  if (!a && !b) return null;
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const out = [];
  for (let i = 0; i < n; i++) {
    qa.fromArray((a && a[i]) || ID);
    qb.fromArray((b && b[i]) || ID);
    qa.slerp(qb, t);
    out.push(Math.abs(qa.w) > 0.99999 ? null : [qa.x, qa.y, qa.z, qa.w].map((v) => +v.toFixed(4)));
  }
  return out;
}

/** Beygir grindina svo liður i fari að target (heimshnit), með CCD. */
export function ik(rig, bones, i, target) {
  const chain = [];
  const len = isEnd(rig, i) ? (CHAIN[rig.tpl] || 2) : 1;
  let k = rig.joints[i].par;
  while (k >= 0 && chain.length < len) {
    if (rig.joints[k].par < 0 && chain.length > 0) break;
    if (rig.joints[k].par < 0 && rig.tpl !== 'ormur' && rig.tpl !== 'fiskur') break;
    chain.push(k);
    k = rig.joints[k].par;
  }
  if (!chain.length) return false;
  const top = bones[rootOf(rig)].parent || bones[rootOf(rig)];
  const e = new THREE.Vector3(), kp = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  const dq = new THREE.Quaternion(), wq = new THREE.Quaternion(), pq = new THREE.Quaternion();
  for (let it = 0; it < 10; it++) {
    for (const c of chain) {
      top.updateMatrixWorld(true);
      bones[i].getWorldPosition(e);
      bones[c].getWorldPosition(kp);
      v1.subVectors(e, kp); v2.subVectors(target, kp);
      if (v1.lengthSq() < 1e-8 || v2.lengthSq() < 1e-8) continue;
      dq.setFromUnitVectors(v1.normalize(), v2.normalize());
      const ang = 2 * Math.acos(Math.min(1, Math.abs(dq.w)));
      if (ang > 0.4) dq.slerp(new THREE.Quaternion(), 1 - 0.4 / ang);
      bones[c].getWorldQuaternion(wq);
      bones[c].parent.getWorldQuaternion(pq);
      bones[c].quaternion.copy(pq.invert().multiply(dq).multiply(wq)).normalize();
    }
  }
  top.updateMatrixWorld(true);
  return true;
}

/**
 * Hreyfing grindarinnar fyrir töfrahreyfingu: skilar stellingu (snúningum) í ramma með fasa ph.
 * style: 'walk' | 'hop' | 'glide'. k: 0..1 hversu mikið (0 í upphafi og lok).
 */
export function gait(rig, style, ph, k, base) {
  const n = rig.joints.length;
  const out = base ? base.map((q) => (q ? [...q] : null)) : new Array(n).fill(null);
  const fwd = forwardAngle(rig);
  const f = new THREE.Vector3(Math.sin(fwd), 0, Math.cos(fwd));
  const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), f).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const idx = (name) => rig.joints.findIndex((j) => j.n === name);
  const turn = (name, axis, a) => {
    const i = idx(name);
    if (i < 0 || !a) return;
    const q = new THREE.Quaternion().setFromAxisAngle(axis, a * k);
    const b = new THREE.Quaternion().fromArray(out[i] || ID);
    q.multiply(b);
    out[i] = [q.x, q.y, q.z, q.w].map((v) => +v.toFixed(4));
  };
  const s = Math.sin(ph * Math.PI * 2);
  const t = rig.tpl;
  if (style === 'walk') {
    if (t === 'karl') {
      turn('hipL', side, 0.55 * s); turn('hipR', side, -0.55 * s);
      turn('kneeL', side, -0.5 * Math.max(0, -s)); turn('kneeR', side, -0.5 * Math.max(0, s));
      turn('shoulderL', side, -0.45 * s); turn('shoulderR', side, 0.45 * s);
    } else if (t === 'dyr') {
      for (const [n, sg] of [['fLegL', 1], ['bLegR', 1], ['fLegR', -1], ['bLegL', -1]]) turn(n, side, -0.45 * s * sg);
      turn('tail', up, 0.4 * s);
    } else if (t === 'fugl') {
      turn('legL', side, -0.5 * s); turn('legR', side, 0.5 * s); turn('neck', side, -0.12 * Math.abs(s));
    } else {
      for (const [n, o] of [['c1', 0], ['c3', 1.2], ['c4', 2.4], ['c0', -1.2], ['tailBase', 0], ['body', 0]]) {
        turn(n, up, (n === 'body' ? 0.12 : 0.4) * Math.sin(ph * Math.PI * 2 + o));
      }
    }
  } else if (style === 'hop') {
    const air = Math.sin(Math.PI * ph);
    if (t === 'karl') {
      turn('shoulderL', f, 1.6 * air); turn('shoulderR', f, -1.6 * air);
      turn('hipL', side, 0.35 * air); turn('hipR', side, 0.35 * air);
      turn('kneeL', side, -0.7 * air); turn('kneeR', side, -0.7 * air);
    } else if (t === 'dyr') {
      turn('fLegL', side, -0.5 * air); turn('fLegR', side, -0.5 * air); turn('bLegL', side, 0.5 * air); turn('bLegR', side, 0.5 * air);
      turn('tail', side, 0.5 * air);
    } else if (t === 'fugl') {
      turn('wingL', f, -0.9 * s); turn('wingR', f, 0.9 * s);
    } else {
      turn('c1', side, -0.4 * air); turn('c3', side, -0.3 * air); turn('tailBase', up, 0.5 * s);
    }
  } else if (style === 'wave') {
    // Veifa: önnur höndin upp og sveiflast (dýr dilla skottinu, fuglar blaka).
    if (t === 'karl') { turn('shoulderR', f, -2.4); turn('elbowR', f, 0.55 * s); }
    else if (t === 'dyr') { turn('tail', up, 0.7 * s); turn('tail', side, -0.4); turn('neck', up, 0.15 * s); }
    else if (t === 'fugl') { turn('wingL', f, -1.1 * Math.abs(s)); turn('wingR', f, 1.1 * Math.abs(s)); }
    else if (t === 'fiskur') { turn('finL', side, 0.6 * s); turn('finR', side, -0.6 * s); turn('tail', up, 0.3 * s); }
    else { turn('c4', side, -0.5); turn('head', up, 0.5 * s); }
  } else if (style === 'dance') {
    const b = Math.abs(s);
    if (t === 'karl') {
      turn('shoulderL', f, 1.3 + 0.8 * s); turn('shoulderR', f, -1.3 + 0.8 * s);
      turn('elbowL', f, 0.6); turn('elbowR', f, -0.6);
      turn('pelvis', up, 0.25 * s);
      turn('kneeL', side, -0.5 * Math.max(0, s)); turn('kneeR', side, -0.5 * Math.max(0, -s));
      turn('neck', f, 0.2 * s);
    } else if (t === 'dyr') {
      turn('fLegL', side, -0.7 * b); turn('fLegR', side, -0.7 * b); turn('tail', up, 0.6 * s); turn('neck', f, 0.25 * s);
    } else if (t === 'fugl') {
      turn('wingL', f, -0.9 * b); turn('wingR', f, 0.9 * b); turn('neck', f, 0.3 * s); turn('tail', up, 0.4 * s);
    } else {
      for (const [n, o] of [['c0', -1.2], ['c1', 0], ['c3', 1.2], ['c4', 2.4], ['head', 3], ['tailBase', 0], ['tail', 1], ['body', 0]]) {
        turn(n, up, (n === 'body' ? 0.2 : 0.55) * Math.sin(ph * Math.PI * 2 + o));
      }
    }
  } else if (style === 'yes') {
    const n = t === 'ormur' ? 'c4' : t === 'fiskur' ? 'body' : 'neck';
    turn(n, side, 0.35 * s);
  } else if (style === 'no') {
    const n = t === 'ormur' ? 'c4' : t === 'fiskur' ? 'body' : 'neck';
    turn(n, up, 0.55 * s);
  } else {
    if (t === 'karl') { turn('shoulderL', f, 1.2); turn('shoulderR', f, -1.2); turn('hipL', side, 0.2); turn('hipR', side, -0.2); }
    else if (t === 'fugl') { turn('wingL', f, -0.8 * s); turn('wingR', f, 0.8 * s); }
    else if (t === 'dyr') { turn('fLegL', side, -0.6); turn('fLegR', side, -0.6); turn('bLegL', side, 0.6); turn('bLegR', side, 0.6); }
    else for (const [n, o] of [['c1', 0], ['c3', 1.2], ['c4', 2.4], ['tailBase', 0]]) turn(n, up, 0.3 * Math.sin(ph * Math.PI * 2 + o));
  }
  return out.some(Boolean) ? out : null;
}

// ---------- Vírinn sem sést ----------
const wireMat = new THREE.MeshBasicMaterial({ color: '#b0bec5', transparent: true, opacity: 0.9, depthTest: false });
const ballGeo = new THREE.SphereGeometry(1, 20, 14);
const rodGeo = new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0);

/** Teiknar grindina ofan á leirinn: stangir og litríkir liðahnappar. */
export class WireView {
  constructor(rig) {
    this.rig = rig;
    this.group = new THREE.Group();
    this.group.renderOrder = 10;
    this.balls = rig.joints.map((j, i) => {
      const m = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color: jointColor(j), depthTest: false, transparent: true }));
      m.renderOrder = 12;
      m.userData.joint = i;
      this.group.add(m);
      return m;
    });
    this.rods = rig.joints.map((j) => {
      if (j.par < 0) return null;
      const m = new THREE.Mesh(rodGeo, wireMat);
      m.renderOrder = 11;
      this.group.add(m);
      return m;
    });
    this.ballPx = 22;
    this.hide = new Set();
  }
  /** pos(i) skilar heimsstöðu liðar i. */
  update(pos, camera, viewH) {
    const P = this.rig.joints.map((_, i) => pos(i));
    const scaleAt = (p) => {
      const d = camera.position.distanceTo(p);
      return (d * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / viewH;
    };
    this.rig.joints.forEach((j, i) => {
      const b = this.balls[i];
      b.visible = !this.hide.has(i);
      b.position.copy(P[i]);
      const px = isEnd(this.rig, i) ? this.ballPx : this.ballPx * 0.8;
      b.scale.setScalar(px * scaleAt(P[i]));
      const r = this.rods[i];
      if (r) {
        const a = P[j.par];
        const d = new THREE.Vector3().subVectors(P[i], a);
        const L = d.length();
        r.position.copy(a);
        r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
        r.scale.set(5 * scaleAt(a), L, 5 * scaleAt(a));
      }
    });
  }
  /** Næsti liður við skjápunkt, eða -1. */
  pick(x, y, toScreen, limit = 40) {
    let best = -1, bd = limit;
    this.balls.forEach((b, i) => {
      if (!b.visible) return;
      const s = toScreen(b.position);
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  dispose() { this.balls.forEach((b) => b.material.dispose()); }
}
