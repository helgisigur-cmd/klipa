// Hljóð búin til í rauntíma með Web Audio (engar hljóðskrár), og titringur.
let ctx = null, master = null, noise = null;

export function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(comp);
      comp.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* hljóð er aukaatriði */ }
}

function env(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}

function noiseBurst({ f0, f1, q = 1, peak = 0.3, a = 0.005, d = 0.15, type = 'bandpass', delay = 0 }) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + a + d);
  const g = ctx.createGain();
  env(g, t, a, peak, d);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random() * 0.5);
  s.stop(t + a + d + 0.05);
}

function tone({ f0, f1, peak = 0.3, a = 0.004, d = 0.15, type = 'sine', delay = 0 }) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
  const g = ctx.createGain();
  env(g, t, a, peak, d);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + a + d + 0.05);
}

/** Klípa festist. size 0..1 */
export function plop(size = 0.5) {
  const b = 340 - size * 180;
  tone({ f0: b * 1.6, f1: b * 0.55, peak: 0.45, d: 0.13 });
  noiseBurst({ f0: 900, f1: 300, q: 0.8, peak: 0.15, d: 0.06, type: 'lowpass' });
}

/** Kreisting þegar leir er rúllaður. */
export function squish(amt = 1) {
  const f = 500 + Math.random() * 500;
  noiseBurst({ f0: f, f1: f * 1.8, q: 2.5, peak: 0.2 * amt, a: 0.02, d: 0.16 });
}

/** Leirinn teygist upp úr dósinni. k 0..1 */
export function stretch(k) {
  const f = 300 + k * 600;
  noiseBurst({ f0: f, f1: f * 0.7, q: 4, peak: 0.14, a: 0.03, d: 0.12 });
}

/** Klípa lendir á borðinu. */
export function thud() {
  tone({ f0: 150, f1: 60, peak: 0.3, d: 0.1 });
  noiseBurst({ f0: 400, f1: 150, type: 'lowpass', peak: 0.18, d: 0.07 });
}

/** Klípan er orðin að sléttri kúlu. */
export function ding() {
  tone({ f0: 1046, f1: 1046, peak: 0.1, d: 0.7 });
  tone({ f0: 1568, f1: 1568, peak: 0.07, d: 0.5, delay: 0.09 });
}

/** Leir settur aftur í dósina. */
export function popIn() {
  tone({ f0: 220, f1: 560, peak: 0.3, d: 0.12 });
}

/** Afturkall. */
export function whoosh() {
  noiseBurst({ f0: 2400, f1: 400, q: 0.7, peak: 0.14, a: 0.04, d: 0.22 });
}

/** Klípa tekin upp. */
export function pick() {
  tone({ f0: 380, f1: 540, peak: 0.12, d: 0.06 });
}

export function buzz(ms) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch { /* ekki öll tæki */ }
}

/** Tannstöngull eða gaffall dregur rás. */
export function scratch() {
  const f = 1800 + Math.random() * 1200;
  noiseBurst({ f0: f, f1: f * 0.8, q: 3, peak: 0.07, a: 0.01, d: 0.07 });
}

/** Leirhnífur sker. */
export function cut() {
  noiseBurst({ f0: 3000, f1: 900, q: 1.5, peak: 0.18, a: 0.01, d: 0.16 });
  tone({ f0: 260, f1: 130, peak: 0.15, d: 0.08, delay: 0.05 });
}

/** Pota hola. */
export function poke() {
  tone({ f0: 300, f1: 140, peak: 0.25, d: 0.08 });
  noiseBurst({ f0: 700, f1: 300, type: 'lowpass', peak: 0.12, d: 0.05 });
}

/** Stimpill. */
export function stamp() {
  tone({ f0: 200, f1: 90, peak: 0.3, d: 0.09 });
  noiseBurst({ f0: 1200, f1: 500, q: 1, peak: 0.12, d: 0.06, delay: 0.02 });
}

/** Klípa losnar af leirhlut. */
export function unstick() {
  tone({ f0: 180, f1: 420, peak: 0.3, d: 0.1 });
  noiseBurst({ f0: 800, f1: 1600, q: 2, peak: 0.12, d: 0.08 });
}

/** Myndavél smellir. */
export function shutter() {
  noiseBurst({ f0: 4000, f1: 2000, q: 1.2, peak: 0.22, a: 0.002, d: 0.04 });
  noiseBurst({ f0: 2500, f1: 1200, q: 1.2, peak: 0.18, a: 0.002, d: 0.05, delay: 0.07 });
  tone({ f0: 900, f1: 500, peak: 0.06, d: 0.04, delay: 0.07 });
}

/** Snúningsdiskur. */
export function tick() {
  tone({ f0: 1400, f1: 1300, peak: 0.05, d: 0.03 });
}
