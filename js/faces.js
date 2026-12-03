// Svipbrigði: leirmunnar og leiraugu sem skipt er á milli ramma, eins og í alvöru leirmyndum.
import * as THREE from 'three';
import { clayNormal } from './world.js';
import { figureBox, forwardAngle } from './rig.js';

export const MOUTHS = ['gladur', 'hissa', 'reidur', 'sofandi', 'opinn', 'lokadur'];
export const EYES = ['opin', 'lokud', 'kat', 'reid'];

const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, normalMap: clayNormal, normalScale: new THREE.Vector2(0.4, 0.4) });
const DARK = mat('#3a1a1a'), RED = mat('#7a1f1f'), PINK = mat('#e57373'), WHITE = mat('#f7f3ea'), BLACK = mat('#1d1b1a'), BROW = mat('#4e342e');

// Hlutar eru smíðaðir í hnitum þar sem +z er út úr andlitinu og stærðin 1 er breidd munnsins.
function tube(pts, r, m) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z = 0]) => new THREE.Vector3(x, y, z)));
  const g = new THREE.TubeGeometry(curve, 24, r, 8, false);
  const mesh = new THREE.Mesh(g, m);
  // Ávalir endar.
  for (const p of [pts[0], pts[pts.length - 1]]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), m);
    cap.position.set(p[0], p[1], p[2] || 0);
    mesh.add(cap);
  }
  return mesh;
}
const arc = (w, h, n = 7) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1) * 2 - 1; return [t * w, h * (1 - t * t), 0]; });
function disc(rx, ry, m, z = 0) {
  const d = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), m);
  d.scale.set(rx, ry, 0.08);
  d.position.z = z;
  return d;
}

function mouth(kind) {
  const g = new THREE.Group();
  switch (kind) {
    case 'gladur': g.add(tube(arc(0.5, -0.32), 0.07, DARK)); break;
    case 'hissa': {
      g.add(disc(0.22, 0.28, DARK));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 24), RED);
      ring.scale.y = 1.2;
      g.add(ring);
      break;
    }
    case 'reidur': g.add(tube(arc(0.42, 0.18).map(([x, y]) => [x, y - 0.1]), 0.07, DARK)); break;
    case 'sofandi': g.add(tube([[-0.18, 0], [0, -0.04], [0.18, 0]], 0.05, DARK)); break;
    case 'opinn': {
      const d = disc(0.42, 0.3, DARK);
      d.position.y = -0.08;
      g.add(d);
      const t = disc(0.22, 0.12, PINK, 0.03);
      t.position.y = -0.24;
      g.add(t);
      g.add(tube([[-0.42, -0.02], [0, 0.06], [0.42, -0.02]], 0.05, RED));
      break;
    }
    default: g.add(tube([[-0.35, 0], [0.35, 0]], 0.06, DARK));
  }
  return g;
}

function eye(kind, side) {
  const g = new THREE.Group();
  if (kind === 'opin' || kind === 'reid') {
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), WHITE);
    w.scale.z = 0.6;
    g.add(w);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), BLACK);
    p.position.set(0, -0.02, 0.1);
    p.scale.z = 0.5;
    g.add(p);
    if (kind === 'reid') {
      const b = tube([[-0.22, 0.2], [0.22, 0.32]].map(([x, y]) => [x * side, y]), 0.045, BROW);
      b.position.y = 0.06;
      g.add(b);
    }
  } else if (kind === 'lokud') g.add(tube(arc(0.18, -0.1, 5), 0.04, BLACK));
  else g.add(tube(arc(0.18, 0.12, 5), 0.04, BLACK));
  return g;
}

/**
 * Finnur andlitið á leirhlut: miðja höfuðs og hvert það snýr. Með vírgrind fylgir andlitið
 * höfuðbeininu. meshes: net í hnitum leirhlutarins (hvíldarstaða).
 */
export function findFace(blobs, rig, meshes) {
  const H = Math.max(0.3, figureBox(blobs).max[1]);
  const fwd = rig ? forwardAngle(rig) : 0;
  const f = new THREE.Vector3(Math.sin(fwd), 0, Math.cos(fwd));
  let center, bone = -1;
  if (rig) {
    const hi = rig.joints.findIndex((j) => j.n === 'head');
    const h = rig.joints[hi];
    if (h && h.par >= 0) {
      const a = rig.joints[h.par].p;
      center = new THREE.Vector3((a[0] + h.p[0]) / 2, (a[1] + h.p[1]) / 2, (a[2] + h.p[2]) / 2);
      if (rig.tpl !== 'karl') center.set(...h.p).lerp(new THREE.Vector3(...a), 0.3);
      bone = h.par;
    }
  }
  if (!center) {
    // Án grindar: efsti hluti leirhlutarins.
    const top = blobs.filter((b) => b.pos[1] > H * 0.55);
    const list = top.length ? top : blobs;
    const big = list.reduce((m, b) => (b.r * Math.max(...b.s) > m.r * Math.max(...m.s) ? b : m), list[0]);
    center = new THREE.Vector3(...big.pos);
  }
  const ray = new THREE.Raycaster();
  const g = new THREE.Group();
  meshes.forEach((m) => g.add(new THREE.Mesh(m.geometry)));
  g.updateMatrixWorld(true);
  const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), f).normalize();
  const hitAt = (dy, dx) => {
    const o = center.clone().addScaledVector(new THREE.Vector3(0, 1, 0), dy).addScaledVector(side, dx).addScaledVector(f, 6);
    ray.set(o, f.clone().negate());
    const h = ray.intersectObjects(g.children, false)[0];
    if (!h) return null;
    return { p: h.point, n: h.face.normal.clone().normalize() };
  };
  const front = hitAt(0, 0);
  const R = front ? Math.max(0.08, front.p.distanceTo(center)) : 0.2 * H;
  return { center, R, f, side, bone, hitAt };
}

/** Býr til öll svipbrigðin fyrir eitt andlit; aðeins eitt af hverri gerð sést í einu. */
export function buildFace(face) {
  const root = new THREE.Group();
  const s = face.R * 0.95;
  const place = (obj, dy, dx) => {
    const h = face.hitAt(dy * face.R, dx * face.R);
    if (!h) { obj.visible = false; return obj; }
    const n = h.n.lengthSq() > 0.5 ? h.n.clone().lerp(face.f, 0.5).normalize() : face.f.clone();
    const up = new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(up, n).normalize();
    const y = new THREE.Vector3().crossVectors(n, x);
    obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n));
    obj.position.copy(h.p).addScaledVector(n, 0.012 * face.R);
    obj.scale.setScalar(s);
    return obj;
  };
  const mouths = MOUTHS.map((k) => { const m = place(mouth(k), -0.42, 0); m.visible = false; root.add(m); return m; });
  const eyes = EYES.map((k) => {
    const pair = new THREE.Group();
    for (const sd of [-1, 1]) pair.add(place(eye(k, sd), 0.18, sd * 0.36));
    pair.visible = false;
    root.add(pair);
    return pair;
  });
  root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  return { root, mouths, eyes };
}

/** Sýnir munn m og augu e (-1 = ekkert). */
export function showFace(f, m, e) {
  if (!f) return;
  f.mouths.forEach((o, i) => { o.visible = i === m; });
  f.eyes.forEach((o, i) => { o.visible = i === e; });
}

// Myndir fyrir valmyndina.
export const MOUTH_ICONS = {
  gladur: '<path d="M14 26q18 22 36 0" fill="none" stroke="#3a1a1a" stroke-width="6" stroke-linecap="round"/>',
  hissa: '<ellipse cx="32" cy="34" rx="9" ry="12" fill="#3a1a1a" stroke="#7a1f1f" stroke-width="4"/>',
  reidur: '<path d="M16 40q16-14 32 0" fill="none" stroke="#3a1a1a" stroke-width="6" stroke-linecap="round"/>',
  sofandi: '<path d="M24 34q8 3 16 0" fill="none" stroke="#3a1a1a" stroke-width="5" stroke-linecap="round"/>',
  opinn: '<path d="M14 26h36q-4 22-18 22T14 26z" fill="#3a1a1a" stroke="#7a1f1f" stroke-width="3" stroke-linejoin="round"/><ellipse cx="32" cy="41" rx="9" ry="5" fill="#e57373"/>',
  lokadur: '<path d="M18 32h28" stroke="#3a1a1a" stroke-width="6" stroke-linecap="round"/>',
};
export const EYE_ICONS = {
  opin: '<circle cx="20" cy="32" r="10" fill="#fff" stroke="#bbb" stroke-width="2"/><circle cx="20" cy="33" r="5" fill="#1d1b1a"/><circle cx="44" cy="32" r="10" fill="#fff" stroke="#bbb" stroke-width="2"/><circle cx="44" cy="33" r="5" fill="#1d1b1a"/>',
  lokud: '<path d="M11 30q9 9 18 0M35 30q9 9 18 0" fill="none" stroke="#1d1b1a" stroke-width="4" stroke-linecap="round"/>',
  kat: '<path d="M11 36q9-11 18 0M35 36q9-11 18 0" fill="none" stroke="#1d1b1a" stroke-width="4" stroke-linecap="round"/>',
  reid: '<circle cx="20" cy="36" r="9" fill="#fff" stroke="#bbb" stroke-width="2"/><circle cx="20" cy="37" r="4.5" fill="#1d1b1a"/><circle cx="44" cy="36" r="9" fill="#fff" stroke="#bbb" stroke-width="2"/><circle cx="44" cy="37" r="4.5" fill="#1d1b1a"/><path d="M10 20l18 7M54 20l-18 7" stroke="#4e342e" stroke-width="4" stroke-linecap="round"/>',
};
