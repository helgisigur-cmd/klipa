// Stillingaspjald foreldra (bak við foreldrahlið). Hér má texti vera, því fullorðnir lesa hann.
import * as settings from './settings.js';
import * as voice from './voice.js';
import * as sfx from './sound.js';
import { CARDS, finalSvg, voiceId } from './cards.js';
import { openGate } from './gate.js';

const $ = (id) => document.getElementById(id);
const LEVEL_TEXT = {
  litla: ['Litla borðið', '4–6 ára: leirdósir, klípa, rúlla, festa, pota, standur, kökuform og augnastimpill. Myndaver með töfrahreyfingu; leirkarlar fá grind sjálfkrafa.'],
  stora: ['Stóra borðið', '7–9 ára: öll verkfæri, litablöndun, vírgrind, ramma fyrir ramma og rödd.'],
  smidjan: ['Smiðjan', '10–12 ára: allt, líka svipbrigði, tónlist, hljóðbrellur og lengri myndir.'],
};

let recKey = null;
async function toggleRec(key, btn) {
  if (recKey === key) {
    recKey = null;
    const blob = await voice.stopRecording();
    if (blob && blob.size) { await voice.putVoice(key, blob); voice.forget(key); }
    render();
    return;
  }
  if (recKey) return;
  try {
    await voice.startRecording();
    recKey = key;
    btn.classList.add('rec');
    btn.textContent = '■ Stöðva';
  } catch { sfx.buzz(200); }
}

async function render() {
  const s = settings.get();
  const el = $('panel-body');
  const has = new Set();
  await Promise.all(CARDS.flatMap((c) => c.steps.map(async (_, i) => { if (await voice.getVoice(voiceId(c.id, i)).catch(() => null)) has.add(voiceId(c.id, i)); })));
  el.innerHTML = `
    <h2>Aldursstig</h2>
    <div class="opts">${Object.entries(LEVEL_TEXT).map(([k, [n, d]]) => `<button type="button" data-level="${k}" class="${s.level === k ? 'on' : ''}"><b>${n}</b><small>${d}</small></button>`).join('')}</div>
    <h2>Verkfærabakkinn</h2>
    <div class="opts row"><button type="button" data-lefty="0" class="${!s.lefty ? 'on' : ''}">Hægra megin</button><button type="button" data-lefty="1" class="${s.lefty ? 'on' : ''}">Vinstra megin (örvhent)</button></div>
    <h2>Áminning um hvíld</h2>
    <div class="opts row">${[0, 20, 30, 45].map((m) => `<button type="button" data-rest="${m}" class="${s.rest === m ? 'on' : ''}">${m ? m + ' mín.' : 'Engin'}</button>`).join('')}</div>
    <h2>Upplestur á leiðbeiningaspjöldum</h2>
    <p class="note">Lestu sjálf(ur) inn hvert skref. Upptakan er geymd á tækinu. Ef ekkert er lesið inn er notaður íslenskur talgervill tækisins, ef hann er til.</p>
    ${CARDS.map((c) => `<div class="cardrec"><div class="thumb">${finalSvg(c)}</div><ol>${c.steps.map((st, i) => {
      const key = voiceId(c.id, i);
      return `<li><span>${st.say}</span><span class="btns"><button type="button" data-rec="${key}" class="${recKey === key ? 'rec' : ''}">${recKey === key ? '■ Stöðva' : '● Taka upp'}</button>${has.has(key) ? `<button type="button" data-play="${key}">▶</button><button type="button" data-del="${key}">✕</button>` : ''}</span></li>`;
    }).join('')}</ol></div>`).join('')}
  `;
}

export function openPanel() {
  openGate(() => {
    $('panel').hidden = false;
    render();
  });
}

export function initPanel() {
  $('gear').addEventListener('click', () => { sfx.unlock(); openPanel(); });
  $('panel-x').addEventListener('click', async () => {
    if (recKey) { recKey = null; await voice.stopRecording(); }
    $('panel').hidden = true;
  });
  $('panel-body').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.level) settings.set({ level: d.level });
    else if (d.lefty) settings.set({ lefty: d.lefty === '1' });
    else if (d.rest) settings.set({ rest: +d.rest });
    else if (d.rec) { await toggleRec(d.rec, b); return; }
    else if (d.play) { sfx.unlock(); voice.playVoice(d.play); return; }
    else if (d.del) { await voice.delVoice(d.del); voice.forget(d.del); }
    render();
  });
  $('rest').addEventListener('click', () => { $('rest').hidden = true; });
}
