// Lögun einnar leirklípu.
//
// Hver klípa er kúla sem er aflöguð:
//  1. "lump": ójöfnur og oddur eftir að hún var klipin úr dósinni. Þegar barnið
//     rúllar klípunni minnkar lump og hún verður að sléttri kúlu.
//  2. snertifletir: þar sem klípan snertir aðra klípu eða borðið er hún flött út
//     og brúnin bólgnar aðeins, svo það lítur út eins og leir sem þrýst var saman.
import * as THREE from 'three';
import { rng } from './texture.js';

const SEG_W = 56, SEG_H = 40;
const base = new THREE.SphereGeometry(1, SEG_W, SEG_H);
const baseDirs = base.attributes.position.array;
const VCOUNT = baseDirs.length / 3;

// Hnútar sem liggja á sama stað (saumur og pólar) fá sameiginlega normal,
// annars sést saumur í skugganum.
const seamGroups = (() => {
  const map = new Map();
  for (let i = 0; i < VCOUNT; i++) {
    const k = baseDirs.slice(i * 3, i * 3 + 3).map((v) => Math.round(v * 1e4)).join(',');
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(i);
  }
  return [...map.values()].filter((g) => g.length > 1);
})();

const waveCache = new Map();
function wavesFor(seed) {
  let w = waveCache.get(seed);
  if (w) return w;
  const r = rng(seed * 9973 + 17);
  w = [];
  let sum = 0;
  for (let i = 0; i < 6; i++) {
    let x = r() * 2 - 1, y = r() * 2 - 1, z = r() * 2 - 1;
    const l = Math.hypot(x, y, z) || 1;
    const k = 1.5 + r() * 2.5;
    const a = 1 / Math.sqrt(i + 1);
    sum += a;
    w.push({ kx: (x / l) * k, ky: (y / l) * k, kz: (z / l) * k, ph: r() * 6.283, a });
  }
  for (const v of w) v.a /= sum;
  waveCache.set(seed, w);
  return w;
}

function shapeRadius(b, waves, x, y, z) {
  if (b.lump <= 0) return b.r;
  let n = 0;
  for (const w of waves) n += w.a * Math.sin(w.kx * x + w.ky * y + w.kz * z + w.ph);
  let p = x * b.axis[0] + y * b.axis[1] + z * b.axis[2];
  p = p > 0 ? p * p * p : 0;
  return b.r * (1 + b.lump * (0.9 * n + 1.6 * p));
}

/**
 * Býr til rúmfræði fyrir klípu.
 * @param b klípugögn ({r, lump, seed, axis})
 * @param contacts snertifletir í hnitakerfi klípunnar:
 *        [{u:[x,y,z] einingarvigur að snertingu, t: fjarlægð flatar frá miðju,
 *          discR: radíus snertiflatar, band, bulge}]
 */
export function buildBlobGeometry(b, contacts) {
  const waves = wavesFor(b.seed);
  const pos = new Float32Array(VCOUNT * 3);
  for (let i = 0; i < VCOUNT; i++) {
    const x = baseDirs[i * 3], y = baseDirs[i * 3 + 1], z = baseDirs[i * 3 + 2];
    const rr = shapeRadius(b, waves, x, y, z);
    let vx = x * rr, vy = y * rr, vz = z * rr;
    for (const c of contacts) {
      const ux = c.u[0], uy = c.u[1], uz = c.u[2];
      let s = vx * ux + vy * uy + vz * uz;
      if (s > c.t) {
        const d = s - c.t;
        vx -= ux * d; vy -= uy * d; vz -= uz * d;
        s = c.t;
      }
      if (s > c.t - c.band) {
        let w = 1 - (c.t - s) / c.band;
        w = w * w * (3 - 2 * w);
        const px = vx - ux * s, py = vy - uy * s, pz = vz - uz * s;
        const pl = Math.hypot(px, py, pz);
        if (pl > 1e-5) {
          let rad = (pl - 0.4 * c.discR) / (0.6 * c.discR);
          rad = rad < 0 ? 0 : rad > 1 ? 1 : rad;
          rad = rad * rad * (3 - 2 * rad);
          const off = (c.bulge * w * rad) / pl;
          vx += px * off; vy += py * off; vz += pz * off;
        }
      }
    }
    pos[i * 3] = vx; pos[i * 3 + 1] = vy; pos[i * 3 + 2] = vz;
  }

  const geo = new THREE.BufferGeometry();
  geo.setIndex(base.index.clone());
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', base.attributes.uv.clone());
  geo.computeVertexNormals();

  const n = geo.attributes.normal.array;
  for (const g of seamGroups) {
    let x = 0, y = 0, z = 0;
    for (const i of g) { x += n[i * 3]; y += n[i * 3 + 1]; z += n[i * 3 + 2]; }
    const l = Math.hypot(x, y, z) || 1;
    for (const i of g) { n[i * 3] = x / l; n[i * 3 + 1] = y / l; n[i * 3 + 2] = z / l; }
  }
  geo.computeBoundingSphere();
  return geo;
}
