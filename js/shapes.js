// Kökuform: lögun sem skorin er úr leir (hjarta, stjarna, blóm, hönd, hringur).
// Hvert form er geymt sem fjarlægð frá miðju í hverja stefnu ("rho"), mest 1. Hornið 0 er
// til hægri og hornið π/2 er "upp" í forminu (frá barninu séð: inn á borðið).
export const SHAPES = ['hjarta', 'stjarna', 'blom', 'hond', 'hringur'];
const N = 256;

function fromPolar(f) {
  const t = new Float32Array(N);
  for (let i = 0; i < N; i++) t[i] = f((i / N) * Math.PI * 2);
  return normalize(t);
}
function normalize(t) {
  let m = 0;
  for (const v of t) m = Math.max(m, v);
  for (let i = 0; i < N; i++) t[i] /= m;
  return t;
}
/** Fjarlægð frá punktinum c að jaðri marghyrnings í hverja stefnu. */
function fromPolygon(pts, c) {
  const t = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
    let best = 0;
    for (let k = 0; k < pts.length; k++) {
      const [x1, y1] = pts[k], [x2, y2] = pts[(k + 1) % pts.length];
      const ex = x2 - x1, ey = y2 - y1, fx = x1 - c[0], fy = y1 - c[1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const s = (fx * ey - fy * ex) / den, u = (fx * dy - fy * dx) / den;
      if (s > 0 && u >= 0 && u <= 1) best = Math.max(best, s);
    }
    t[i] = best;
  }
  return normalize(t);
}

const heart = () => {
  const pts = [];
  for (let i = 0; i < 120; i++) {
    const s = (i / 120) * Math.PI * 2;
    pts.push([16 * Math.sin(s) ** 3, 13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s)]);
  }
  return fromPolygon(pts, [0, -1]);
};
const wrap = (d) => Math.atan2(Math.sin(d), Math.cos(d));
const deg = Math.PI / 180;
// Höndin: lófi, fjórir fingur, þumall og úlnliður. Mælt frá punkti neðarlega í lófanum
// svo fingurnir verði næstum samsíða.
function handTable() {
  const c = [0, -0.55];
  const capsule = (ax, ay, bx, by, r) => (x, y) => {
    const ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
    return Math.hypot(x - ax - ex * t, y - ay - ey * t) < r;
  };
  const parts = [
    (x, y) => (x / 0.5) ** 2 + ((y + 0.3) / 0.45) ** 2 < 1,
    (x, y) => Math.abs(x) < 0.28 && y > -1.05 && y < -0.5,
    capsule(0.36, -0.35, 0.78, 0.02, 0.11),
  ];
  for (const [ang, len] of [[66, 1.22], [80, 1.36], [94, 1.32], [108, 1.12]]) {
    const d = [Math.cos(ang * deg), Math.sin(ang * deg)];
    parts.push(capsule(c[0] + d[0] * 0.4, c[1] + d[1] * 0.4, c[0] + d[0] * len, c[1] + d[1] * len, 0.1));
  }
  const inside = (x, y) => parts.some((f) => f(x, y));
  const t = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    let last = 0;
    for (let r = 0; r < 2; r += 0.004) if (inside(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r)) last = r;
    t[i] = last;
  }
  return normalize(t);
}

const TABLES = {
  hjarta: heart(),
  stjarna: fromPolar((a) => {
    const k = ((a - Math.PI / 2) / ((Math.PI * 2) / 5)) % 1;
    const x = Math.abs(((k + 1) % 1) - 0.5) * 2; // 1 við odd, 0 milli odda
    return 0.42 + 0.58 * x ** 1.6;
  }),
  blom: fromPolar((a) => 0.62 + 0.38 * Math.abs(Math.cos(2.5 * (a - Math.PI / 2))) ** 0.7),
  hond: handTable(),
  hringur: fromPolar(() => 1),
};

/** Fjarlægð að jaðri formsins í horninu a (0..1). */
export function rho(form, a) {
  const t = TABLES[form];
  if (!t) return 1;
  let x = (a / (Math.PI * 2)) * N;
  x = ((x % N) + N) % N;
  const i = Math.floor(x), f = x - i;
  return t[i] * (1 - f) + t[(i + 1) % N] * f;
}

/** SVG-slóð fyrir formið, miðjað í (cx, cy) með radíus R. */
export function shapePath(form, cx, cy, R) {
  const t = TABLES[form];
  const pts = [];
  for (let i = 0; i < N; i += 2) {
    const a = (i / N) * Math.PI * 2;
    pts.push(`${(cx + Math.cos(a) * t[i] * R).toFixed(1)} ${(cy - Math.sin(a) * t[i] * R).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}
