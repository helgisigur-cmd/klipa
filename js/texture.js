// Áferðir sem búnar eru til í kóða: fingraför í leirnum og viðarborðið.
import * as THREE from 'three';

// Lítill, fyrirsjáanlegur slembitalnagjafi (xorshift32).
export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// Hæðarkort með fingraförum, ójöfnum og fínu korni, breytt í normal map.
// Kortið endurtekur sig óaðfinnanlega (allt er reiknað með "wrap").
export function makeClayNormalMap(size = 512, seed = 7) {
  const rand = rng(seed);
  const h = new Float32Array(size * size);
  const add = (x, y, v) => {
    x = ((x % size) + size) % size;
    y = ((y % size) + size) % size;
    h[y * size + x] += v;
  };

  // Mjúkar dældir og bungur, eins og leir sem hefur verið handfjatlaður.
  for (let i = 0; i < 160; i++) {
    const cx = Math.floor(rand() * size), cy = Math.floor(rand() * size);
    const rad = 8 + rand() * 36, amp = (rand() - 0.5) * 3.0;
    const ir = Math.ceil(rad), r2 = rad * rad;
    for (let dy = -ir; dy <= ir; dy++) {
      for (let dx = -ir; dx <= ir; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const f = 1 - d2 / r2;
        add(cx + dx, cy + dy, amp * f * f);
      }
    }
  }

  // Fingraför: sporöskjulaga hringir með smá sveiflu, dofna út til jaðranna.
  for (let i = 0; i < 6; i++) {
    const cx = rand() * size, cy = rand() * size;
    const R = 40 + rand() * 40, rot = rand() * Math.PI, ecc = 0.62 + rand() * 0.2;
    const period = 3.6 + rand() * 0.8, phase = rand() * 6.283;
    const c = Math.cos(rot), s = Math.sin(rot), ir = Math.ceil(R);
    for (let dy = -ir; dy <= ir; dy++) {
      for (let dx = -ir; dx <= ir; dx++) {
        const lx = dx * c + dy * s;
        const ly = (-dx * s + dy * c) / ecc;
        const rho = Math.hypot(lx, ly);
        if (rho > R) continue;
        const ang = Math.atan2(ly, lx);
        const wob = rho + 1.4 * Math.sin(ang * 3 + phase) + 0.7 * Math.sin(ang * 7 + phase * 2);
        const f = 1 - rho / R;
        const w = f * f * (3 - 2 * f);
        add(Math.round(cx + dx), Math.round(cy + dy), 0.16 * w * Math.cos((2 * Math.PI * wob) / period));
      }
    }
  }

  // Fínt korn.
  for (let i = 0; i < h.length; i++) h[i] += (rand() - 0.5) * 0.05;

  const data = new Uint8Array(size * size * 4);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let nx = (at(x - 1, y) - at(x + 1, y));
      let ny = (at(x, y - 1) - at(x, y + 1));
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const o = (y * size + x) * 4;
      data[o] = (nx * 0.5 + 0.5) * 255;
      data[o + 1] = (ny * 0.5 + 0.5) * 255;
      data[o + 2] = (nz * 0.5 + 0.5) * 255;
      data[o + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.repeat.set(2, 1);
  tex.needsUpdate = true;
  return tex;
}

// Ljóst viðarborð.
export function makeTableTexture(size = 1024, seed = 3) {
  const rand = rng(seed);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  g.fillStyle = '#ead6b3';
  g.fillRect(0, 0, size, size);
  // Langar viðaræðar sem bylgjast aðeins.
  for (let i = 0; i < 260; i++) {
    const y0 = rand() * size;
    const amp = 2 + rand() * 10, freq = (1 + Math.floor(rand() * 3)) * 2 * Math.PI / size;
    const ph = rand() * 6.28;
    g.strokeStyle = rand() < 0.5 ? 'rgba(150,105,60,0.10)' : 'rgba(255,245,225,0.18)';
    g.lineWidth = 0.6 + rand() * 2.2;
    g.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const y = y0 + amp * Math.sin(x * freq + ph);
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  }
  // Borðaskil.
  g.strokeStyle = 'rgba(120,80,40,0.22)';
  g.lineWidth = 3;
  for (let i = 1; i < 4; i++) {
    g.beginPath();
    g.moveTo(0, (i * size) / 4);
    g.lineTo(size, (i * size) / 4);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}
