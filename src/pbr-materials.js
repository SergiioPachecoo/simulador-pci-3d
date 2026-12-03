// ============================================================================
// GENERADOR DE TEXTURAS PROCEDURALES PBR DE ALTA DEFINICIÓN E ILUMINACIÓN INDUSTRIAL
// Hormigón fratasado con juntas, chapa grecada industrial, asfalto granulado,
// rejilla Tramex perforada, madera de europalet, sacos Big-Bag y sprites FBM de humo/fuego
// ============================================================================

import * as THREE from 'three';

function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Industrial troweled concrete floor with expansion joints, subtle aggregate noise & tire wear
 */
export function buildConcreteFloorMaps() {
  const size = 512;
  const diffC = createCanvas(size, size);
  const roughC = createCanvas(size, size);
  const ctx = diffC.getContext('2d');
  const rctx = roughC.getContext('2d');

  ctx.fillStyle = '#8b939c';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#b8b8b8';
  rctx.fillRect(0, 0, size, size);

  // Subtle troweled concrete mottling
  const img = ctx.getImageData(0, 0, size, size);
  const rimg = rctx.getImageData(0, 0, size, size);
  const d = img.data, rd = rimg.data;
  let seed = 1337;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 18;
    const blotch = Math.sin((i / 4) * 0.0017) * 5;
    d[i]     = Math.min(255, Math.max(0, 134 + n + blotch));
    d[i + 1] = Math.min(255, Math.max(0, 140 + n + blotch));
    d[i + 2] = Math.min(255, Math.max(0, 146 + n + blotch));
    const rv = Math.min(255, Math.max(90, 175 - n * 1.6));
    rd[i] = rd[i + 1] = rd[i + 2] = rv;
  }
  ctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);

  // Saw-cut expansion joints grid (every 256px)
  ctx.strokeStyle = 'rgba(42, 47, 54, 0.65)';
  ctx.lineWidth = 2.5;
  for (const p of [0, 256]) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
  }

  const map = new THREE.CanvasTexture(diffC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, roughnessMap };
}

/**
 * Industrial trapezoidal corrugated steel cladding (chapa grecada prelacada)
 */
export function buildCorrugatedCladdingMaps() {
  const w = 256, h = 256;
  const c = createCanvas(w, h);
  const bc = createCanvas(w, h);
  const ctx = c.getContext('2d');
  const bctx = bc.getContext('2d');

  const ribs = 8;
  const ribW = w / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * ribW;
    const g = ctx.createLinearGradient(x, 0, x + ribW, 0);
    g.addColorStop(0.0, '#aeb6bf');
    g.addColorStop(0.22, '#cbd2d9');
    g.addColorStop(0.50, '#cbd2d9');
    g.addColorStop(0.72, '#8b949e');
    g.addColorStop(1.0, '#aeb6bf');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, ribW, h);

    const bg = bctx.createLinearGradient(x, 0, x + ribW, 0);
    bg.addColorStop(0.0, '#606060');
    bg.addColorStop(0.25, '#ffffff');
    bg.addColorStop(0.55, '#ffffff');
    bg.addColorStop(0.80, '#202020');
    bg.addColorStop(1.0, '#606060');
    bctx.fillStyle = bg;
    bctx.fillRect(x, 0, ribW, h);
  }

  // Horizontal panel seam
  ctx.fillStyle = 'rgba(30,41,59,0.28)';
  ctx.fillRect(0, 127, w, 2);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

/**
 * Weathered coarse asphalt texture
 */
export function buildAsphaltTexture() {
  const s = 256;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(s, s);
  const d = img.data;
  let seed = 4242;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  for (let i = 0; i < d.length; i += 4) {
    const v = 42 + (rand() - 0.5) * 22 + (rand() > 0.94 ? 24 : 0);
    d[i] = v; d[i + 1] = v + 1; d[i + 2] = v + 4; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Perforated Industrial Tramex Grating Texture (with real alpha holes!)
 */
export function buildTramexTexture() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);

  // Bearing bars & cross bars in safety yellow / galvanized steel
  ctx.fillStyle = 'rgba(217, 155, 22, 0.96)';
  for (let x = 0; x < s; x += 16) ctx.fillRect(x, 0, 5, s);
  ctx.fillStyle = 'rgba(180, 125, 16, 0.92)';
  for (let y = 0; y < s; y += 32) ctx.fillRect(0, y, s, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft Volumetric Cloud / Smoke / Flame Radial FBM Sprite Texture (eliminates hard sphere/cone look!)
 */
export function buildSoftSmokeSpriteTexture() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(s, s);
  const d = img.data;
  const half = s * 0.5;

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      // Perturb radial distance with organic multi-frequency lobes so puffs look like real turbulent smoke/flame
      const ang = Math.atan2(dy, dx);
      const r = Math.hypot(dx, dy) + 0.10 * Math.sin(ang * 5.0 + dx * 3.0) + 0.06 * Math.cos(ang * 8.0 - dy * 4.0);
      const falloff = Math.max(0, 1.0 - r);
      const alpha = Math.pow(falloff, 1.85);
      const idx = (y * s + x) * 4;
      d[idx] = 255;
      d[idx + 1] = 255;
      d[idx + 2] = 255;
      d[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

/**
 * Water Droplet Streak / Mist Sprite Texture
 */
export function buildWaterDropTexture() {
  const s = 64;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s * 0.5, s * 0.5, 1, s * 0.5, s * 0.5, s * 0.48);
  g.addColorStop(0.0, 'rgba(240, 249, 255, 0.95)');
  g.addColorStop(0.35, 'rgba(125, 211, 252, 0.65)');
  g.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(c);
}
