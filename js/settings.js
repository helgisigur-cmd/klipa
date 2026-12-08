// Stillingar foreldra: aldursstig, örvhent og skjátímaáminning. Varðar með foreldrahliði.
const KEY = 'klipa.stillingar';

// Hvað er í boði á hverju aldursstigi.
export const LEVELS = {
  litla: { tools: ['hand', 'stand', 'cutter', 'eyes'], wire: false, faces: false, sound: false, music: false, maxFrames: 60, autoRig: true },
  stora: { tools: ['hand', 'stand', 'roller', 'knife', 'pick', 'fork', 'stamp', 'cutter', 'mix', 'eyes'], wire: true, faces: false, sound: true, music: false, maxFrames: 150, autoRig: false },
  smidjan: { tools: ['hand', 'stand', 'roller', 'knife', 'pick', 'fork', 'stamp', 'cutter', 'mix', 'eyes'], wire: true, faces: true, sound: true, music: true, maxFrames: 400, autoRig: false },
};

let S = { level: 'smidjan', lefty: false, rest: 0 };
try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* sjálfgefið */ }
if (!LEVELS[S.level]) S.level = 'smidjan';

const listeners = [];
export const get = () => S;
export const level = () => LEVELS[S.level];
export const onChange = (fn) => listeners.push(fn);
export function set(patch) {
  S = { ...S, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* */ }
  apply();
  for (const fn of listeners) fn(S);
}

/** Setur klasa á body svo útlitið fylgi stillingunum. */
export function apply() {
  const b = document.body;
  for (const k of Object.keys(LEVELS)) b.classList.toggle(`age-${k}`, S.level === k);
  b.classList.toggle('lefty', !!S.lefty);
  restartRest();
}

// ---------- Skjátímaáminning ----------
let restTimer = null, used = 0, last = performance.now();
function restartRest() {
  clearInterval(restTimer);
  used = 0;
  last = performance.now();
  if (!S.rest) return;
  restTimer = setInterval(() => {
    const t = performance.now();
    if (!document.hidden) used += t - last;
    last = t;
    if (used > S.rest * 60000) {
      used = 0;
      const el = document.getElementById('rest');
      if (el) el.hidden = false;
    }
  }, 5000);
}
