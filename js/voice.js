// Raddupptaka: hljóðnemi → MediaRecorder → IndexedDB á tækinu. Ekkert fer af tækinu.
import { audio, unlock } from './sound.js';

const DB = 'klipa', STORE = 'raddir';
let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => res(req && req.result);
    t.onerror = () => rej(t.error);
  });
}
export const putVoice = (id, blob) => tx('readwrite', (s) => s.put(blob, id));
export const getVoice = (id) => tx('readonly', (s) => s.get(id));
export const delVoice = (id) => tx('readwrite', (s) => s.delete(id));

const buffers = new Map(); // id -> AudioBuffer
export async function loadBuffer(id) {
  if (buffers.has(id)) return buffers.get(id);
  const blob = await getVoice(id).catch(() => null);
  if (!blob) return null;
  const { ctx } = audio();
  if (!ctx) return null;
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    buffers.set(id, buf);
    return buf;
  } catch { return null; }
}
export const forget = (id) => buffers.delete(id);

let playing = null;
/** Spilar röddina frá byrjun. */
export async function playVoice(id) {
  stopVoice();
  const buf = await loadBuffer(id);
  const { ctx, master } = audio();
  if (!buf || !ctx) return;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = 1.4;
  s.connect(g).connect(master);
  s.start();
  playing = s;
}
export function stopVoice() {
  if (playing) { try { playing.stop(); } catch { /* */ } playing = null; }
}

// ---------- Upptaka ----------
let rec = null;
export const canRecord = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
export const recording = () => !!rec;

/** Byrjar upptöku. Hljóðneminn er aðeins opinn á meðan. */
export async function startRecording() {
  unlock();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const chunks = [];
  const mr = new MediaRecorder(stream);
  mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const done = new Promise((res) => {
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      res(new Blob(chunks, { type: mr.mimeType || 'audio/webm' }));
    };
  });
  mr.start();
  rec = { mr, done };
}
/** Stöðvar upptöku og skilar hljóðinu (Blob), eða null. */
export async function stopRecording() {
  if (!rec) return null;
  const r = rec;
  rec = null;
  if (r.mr.state !== 'inactive') r.mr.stop();
  return r.done;
}
