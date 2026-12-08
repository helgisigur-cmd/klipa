// Lögun og litur einnar leirklípu.
//
// Klípa er kúla sem er aflöguð í þessari röð:
//  1. ójöfnur ("lump") og oddur eftir að hún var klipin úr dós;
//  2. sporbaugur ("s"): [1,1,1] er kúla, langur x-ás er pylsa, stuttur y-ás er plata;
//  3. för ("marks"): holur, oddar og rásir (tannstöngull, gaffall, hnífur, stimplar).
//     Þau eru geymd í "stikarúmi" (stefna á einingarkúlu) svo þau fylgja leirnum;
//  4. skurðir ("clips"): flötur þar sem leirhnífur skar klípuna í tvennt;
//  2b. kökuform ("form"): flöt kaka með beinum köntum í lögun formsins (hjarta, stjarna...);
//  5. snertifletir: flatt út og bólgin brún þar sem klípan snertir aðra klípu eða borðið.
// Litur er geymdur sem listi af litum ("colors") með hlutföllum; tveir eða fleiri
// litir sjást sem marmari sem rennur saman eftir því sem "mix" hækkar.
import * as THREE from 'three';
import { rng } from './texture.js';
import { rho } from './shapes.js';

// ---------- Grunnkúlur í tveimur upplausnum ----------
const bases = new Map();
function baseFor(w, h) {
  const key = `${w}x${h}`;
  let b = bases.get(key);
  if (b) return b;
  const g = new THREE.SphereGeometry(1, w, h);
  const dirs = g.attributes.position.array;
  const count = dirs.length / 3;
  const map = new Map();
  for (let i = 0; i < count; i++) {
    const k = `${Math.round(dirs[i * 3] * 1e4)},${Math.round(dirs[i * 3 + 1] * 1e4)},${Math.round(dirs[i * 3 + 2] * 1e4)}`;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(i);
  }
  b = { dirs, count, index: g.index, uv: g.attributes.uv, seams: [...map.values()].filter((x) => x.length > 1) };
  bases.set(key, b);
  return b;
}

const hasGroove = (b) => b.marks && b.marks.some((m) => m.type === 'groove');
function resFor(b) {
  if (b.form) return [176, 48];
  if (hasGroove(b) || b.r > 0.55) return [128, 96];
  if (b.r > 0.3 || (b.marks && b.marks.length)) return [80, 60];
  return [56, 42];
}

// ---------- Fyrirsjáanlegt suð út frá fræi ----------
const waveCache = new Map();
function wavesFor(seed) {
  let w = waveCache.get(seed);
  if (w) return w;
  const r = rng(seed * 9973 + 17);
  const unit = () => {
    const x = r() * 2 - 1, y = r() * 2 - 1, z = r() * 2 - 1;
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };
  const lump = [];
  let sum = 0;
  for (let i = 0; i < 6; i++) {
    const u = unit(), k = 1.5 + r() * 2.5, a = 1 / Math.sqrt(i + 1);
    sum += a;
    lump.push({ kx: u[0] * k, ky: u[1] * k, kz: u[2] * k, ph: r() * 6.283, a });
  }
  for (const v of lump) v.a /= sum;
  w = { lump, m1: unit(), m2: unit(), ph: r() * 6.283 };
  waveCache.set(seed, w);
  return w;
}

// ---------- Litir ----------
const tmpC = new THREE.Color();
function linear(hex) {
  tmpC.set(hex);
  return [tmpC.r, tmpC.g, tmpC.b];
}

/** Blandaður litur eins og leir (margfeldis-meðaltal, svo gulur + blár verður grænn). */
export function mixedColor(colors) {
  const out = [0, 0, 0];
  for (const { c, f } of colors) {
    const l = linear(c);
    for (let i = 0; i < 3; i++) out[i] += f * Math.log(Math.max(l[i], 0.004));
  }
  tmpC.setRGB(Math.exp(out[0]), Math.exp(out[1]), Math.exp(out[2]));
  return `#${tmpC.getHexString()}`;
}

// ---------- Mál ----------
/** Fjarlægð frá miðju að yfirborði í stefnu u (staðbundið hnitakerfi). */
export function extentLocal(b, u) {
  let s = b.s;
  if (b.form) {
    const k = rho(b.form, Math.atan2(-u[2], u[0]));
    s = [s[0] * k, s[1], s[2] * k];
  }
  const q = (u[0] / s[0]) ** 2 + (u[1] / s[1]) ** 2 + (u[2] / s[2]) ** 2;
  let e = b.r / Math.sqrt(q || 1);
  if (b.clips) {
    for (const c of b.clips) {
      const d = u[0] * c.u[0] + u[1] * c.u[1] + u[2] * c.u[2];
      if (d > 1e-3) e = Math.min(e, Math.max(c.t, 0.05 * b.r) / d);
    }
  }
  return e;
}

/** Breytir staðbundnum punkti í stefnu í stikarúmi. */
export function paramDir(b, p) {
  const x = p[0] / b.s[0], y = p[1] / b.s[1], z = p[2] / b.s[2];
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

// ---------- Uppbygging ----------
function prepMarks(marks) {
  return (marks || []).map((m) => {
    if (m.type !== 'groove') return { ...m, cosMax: Math.cos(Math.min(Math.PI, m.rad * 1.3)) };
    // Afmörkun rásar: miðja og hámarkshorn.
    let cx = 0, cy = 0, cz = 0;
    for (const p of m.pts) { cx += p[0]; cy += p[1]; cz += p[2]; }
    const l = Math.hypot(cx, cy, cz) || 1;
    const c = [cx / l, cy / l, cz / l];
    let minCos = 1;
    for (const p of m.pts) minCos = Math.min(minCos, p[0] * c[0] + p[1] * c[1] + p[2] * c[2]);
    const ang = Math.acos(Math.max(-1, Math.min(1, minCos))) + m.rad * 1.7;
    return { ...m, c, cosMax: ang >= Math.PI ? -2 : Math.cos(ang) };
  });
}

function smooth(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function segDist(px, py, pz, a, b) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const apx = px - a[0], apy = py - a[1], apz = pz - a[2];
  const ll = abx * abx + aby * aby + abz * abz;
  let t = ll > 0 ? (apx * abx + apy * aby + apz * abz) / ll : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = apx - abx * t, dy = apy - aby * t, dz = apz - abz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Býr til rúmfræði fyrir klípu.
 * @param b klípugögn
 * @param contacts snertifletir í staðbundnu hnitakerfi: [{u, t, discR, band, bulge}]
 */
export function buildBlobGeometry(b, contacts) {
  const [W, H] = resFor(b);
  const base = baseFor(W, H);
  const { dirs, count } = base;
  const waves = wavesFor(b.seed);
  const marks = prepMarks(b.marks);
  const s = b.s, r = b.r;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);

  // Litir.
  const colors = b.colors;
  const lin = colors.map((c) => linear(c.c));
  const final = linear(mixedColor(colors));
  const mix = Math.min(1, b.mix || 0);
  const mixK = Math.pow(mix, 1.5);
  const freq = 2.5 + mix * 7;
  const edges = [];
  { let acc = 0; for (const c of colors) { acc += c.f; edges.push(acc); } }

  for (let i = 0; i < count; i++) {
    const dx = dirs[i * 3], dy = dirs[i * 3 + 1], dz = dirs[i * 3 + 2];

    // 1. Ójöfnur og oddur.
    let rr = 1;
    if (b.lump > 0) {
      let n = 0;
      for (const w of waves.lump) n += w.a * Math.sin(w.kx * dx + w.ky * dy + w.kz * dz + w.ph);
      let p = dx * b.axis[0] + dy * b.axis[1] + dz * b.axis[2];
      p = p > 0 ? p * p * p : 0;
      rr = 1 + b.lump * (0.9 * n + 1.6 * p);
    }
    // 2. Sporbaugur, eða kaka í lögun kökuformsins (flatur toppur, beinir kantar, mjúk brún).
    let vx, vy, vz;
    if (b.form) {
      const h = Math.hypot(dx, dz);
      const hp = Math.pow(h, 0.22), vp = Math.sign(dy) * Math.pow(Math.abs(dy), 0.3);
      const k = h > 1e-6 ? (hp * rho(b.form, Math.atan2(-dz, dx))) / h : 0;
      vx = dx * k * s[0] * r * rr; vy = vp * s[1] * r * rr; vz = dz * k * s[2] * r * rr;
    } else {
      vx = dx * s[0] * r * rr; vy = dy * s[1] * r * rr; vz = dz * s[2] * r * rr;
    }

    // 3. För, færð eftir normal sporbaugsins.
    if (marks.length) {
      let nx = dx / s[0], ny = dy / s[1], nz = dz / s[2];
      const nl = Math.hypot(nx, ny, nz);
      nx /= nl; ny /= nl; nz /= nl;
      let disp = 0;
      for (const m of marks) {
        if (m.type === 'groove') {
          if (dx * m.c[0] + dy * m.c[1] + dz * m.c[2] < m.cosMax) continue;
          let dmin = Infinity;
          const pts = m.pts;
          if (pts.length === 1) dmin = Math.hypot(dx - pts[0][0], dy - pts[0][1], dz - pts[0][2]);
          for (let k = 1; k < pts.length; k++) {
            const d = segDist(dx, dy, dz, pts[k - 1], pts[k]);
            if (d < dmin) dmin = d;
          }
          const x = dmin / m.rad;
          if (x < 1) { const w = 1 - x * x; disp -= m.depth * w * w; }
          else if (x < 1.7) disp += m.depth * 0.22 * Math.sin(((x - 1) / 0.7) * Math.PI);
          continue;
        }
        const cd = dx * m.d[0] + dy * m.d[1] + dz * m.d[2];
        if (cd < m.cosMax) continue;
        const x = Math.sqrt(Math.max(0, 2 * (1 - cd))) / m.rad;
        if (m.type === 'dent') {
          if (x < 1) { const w = 1 - x * x; disp -= m.depth * w * w; }
          else if (x < 1.3) disp += m.depth * 0.18 * Math.sin(((x - 1) / 0.3) * Math.PI);
        } else if (m.type === 'pull') {
          if (x < 1) disp += m.amt * Math.pow(1 - x, 2.2);
        }
      }
      vx += nx * disp; vy += ny * disp; vz += nz * disp;
    }

    // 4. Skurðir.
    if (b.clips) {
      for (const c of b.clips) {
        const d = vx * c.u[0] + vy * c.u[1] + vz * c.u[2] - c.t;
        if (d > 0) { vx -= c.u[0] * d; vy -= c.u[1] * d; vz -= c.u[2] * d; }
      }
    }

    // 5. Snertifletir.
    for (const c of contacts) {
      const ux = c.u[0], uy = c.u[1], uz = c.u[2];
      let sd = vx * ux + vy * uy + vz * uz;
      if (sd > c.t) {
        const d = sd - c.t;
        vx -= ux * d; vy -= uy * d; vz -= uz * d;
        sd = c.t;
      }
      if (sd > c.t - c.band) {
        let w = 1 - (c.t - sd) / c.band;
        w = w * w * (3 - 2 * w);
        const px = vx - ux * sd, py = vy - uy * sd, pz = vz - uz * sd;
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

    // Litur: einn litur, eða marmari sem rennur saman.
    let c = lin[0];
    if (colors.length > 1) {
      const m1 = waves.m1, m2 = waves.m2;
      const a = dx * m2[0] + dy * m2[1] + dz * m2[2];
      const t = 0.5 + 0.5 * Math.sin((dx * m1[0] + dy * m1[1] + dz * m1[2]) * freq + 2.4 * Math.sin(a * freq * 0.7 + waves.ph));
      // Mjúk skil milli lita.
      const sw = 0.045;
      let sr = 0, sg = 0, sb = 0, sum = 0, lo = 0;
      for (let k = 0; k < edges.length; k++) {
        const hi = k === edges.length - 1 ? 2 : edges[k];
        const a0 = k === 0 ? 1 : smooth(lo - sw, lo + sw, t);
        const wk = a0 * (1 - smooth(hi - sw, hi + sw, t));
        sr += lin[k][0] * wk; sg += lin[k][1] * wk; sb += lin[k][2] * wk; sum += wk;
        lo = hi;
      }
      c = sum > 0 ? [sr / sum, sg / sum, sb / sum] : lin[0];
    }
    col[i * 3] = c[0] + (final[0] - c[0]) * mixK;
    col[i * 3 + 1] = c[1] + (final[1] - c[1]) * mixK;
    col[i * 3 + 2] = c[2] + (final[2] - c[2]) * mixK;
  }

  const geo = new THREE.BufferGeometry();
  geo.setIndex(base.index.clone());
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', base.uv.clone());
  geo.computeVertexNormals();
  const n = geo.attributes.normal.array;
  for (const g of base.seams) {
    let x = 0, y = 0, z = 0;
    for (const i of g) { x += n[i * 3]; y += n[i * 3 + 1]; z += n[i * 3 + 2]; }
    const l = Math.hypot(x, y, z) || 1;
    for (const i of g) { n[i * 3] = x / l; n[i * 3 + 1] = y / l; n[i * 3 + 2] = z / l; }
  }
  geo.computeBoundingSphere();
  return geo;
}
