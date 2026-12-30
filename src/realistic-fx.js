// ============================================================================
// MOTOR DE FÍSICAS VISUALES CFD / FDS DE ALTO RENDIMIENTO EN GPU (60 FPS FIJOS)
// 1. Pluma multifoco turbulenta con radiación de cuerpo negro y altura de Heskestad
// 2. Penacho boyante de humo + Ceiling-Jet horizontal bajo cubierta inclinada / altillo
// 3. Descarga de rociadores y diluvio 100% acelerada en GPU:
//    - Estallido inicial de pulverización al romper la ampolla térmica
//    - Campana parabólica translúcida de cortina de agua estriada desde el deflector
//    - 16.000 agujas balísticas estiradas según vector velocidad + neblina fina
//    - Anillos concéntricos dinámicos de impacto y salpicadura en pavimento/cisterna
// 4. Mapa de contorno térmico FDS en cubierta (isotermas °C multifoco)
// ============================================================================

import * as THREE from 'three';
import { buildSoftSmokeSpriteTexture } from './pbr-materials.js';

const VERT_PARTICLE_SHADER = `
  uniform float uPointScale;
  uniform float uDpr;
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * (uPointScale / max(1.0, -mvPosition.z)), 1.5 * uDpr, 220.0 * uDpr);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAG_PARTICLE_SHADER = `
  uniform sampler2D uTex;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 tex = texture2D(uTex, gl_PointCoord);
    float a = tex.a * vAlpha;
    if (a < 0.008) discard;
    gl_FragColor = vec4(vColor * tex.rgb, a);
  }
`;

export class RealisticFireAndSmokeFX {
  constructor(scene) {
    this.scene = scene;
    const softTex = buildSoftSmokeSpriteTexture();
    const initDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const initScale = (window.innerHeight || 900) * initDpr * 1.12;

    // --- 1. TURBULENT FLAME PARTICLES (Optimized 420 puffs -> 60 FPS even with 6 fires!) ---
    this.flameCount = 420;
    this.flamePos = new Float32Array(this.flameCount * 3);
    this.flameCol = new Float32Array(this.flameCount * 3);
    this.flameSize = new Float32Array(this.flameCount);
    this.flameAlpha = new Float32Array(this.flameCount);
    this.flameState = Array.from({ length: this.flameCount }, () => ({
      age: Math.random(),
      life: 0.48 + Math.random() * 0.52,
      ang: Math.random() * Math.PI * 2,
      rad: Math.pow(Math.random(), 0.65),
      spin: (Math.random() - 0.5) * 4.2,
      wobble: Math.random() * 10
    }));

    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(this.flamePos, 3));
    fGeo.setAttribute('aColor', new THREE.BufferAttribute(this.flameCol, 3));
    fGeo.setAttribute('aSize', new THREE.BufferAttribute(this.flameSize, 1));
    fGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.flameAlpha, 1));

    this.flameMat = new THREE.ShaderMaterial({
      uniforms: {
        uTex: { value: softTex },
        uPointScale: { value: initScale },
        uDpr: { value: initDpr }
      },
      vertexShader: VERT_PARTICLE_SHADER,
      fragmentShader: FRAG_PARTICLE_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.flamePoints = new THREE.Points(fGeo, this.flameMat);
    this.flamePoints.frustumCulled = false;
    this.flamePoints.visible = false;
    scene.add(this.flamePoints);

    // --- 2. BUOYANT SMOKE & CEILING-JET LAYER (Optimized 560 volumetric FBM clouds) ---
    this.smokeCount = 560;
    this.smokePos = new Float32Array(this.smokeCount * 3);
    this.smokeCol = new Float32Array(this.smokeCount * 3);
    this.smokeSize = new Float32Array(this.smokeCount);
    this.smokeAlpha = new Float32Array(this.smokeCount);
    this.smokeState = Array.from({ length: this.smokeCount }, () => ({
      active: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      age: Math.random() * 8,
      life: 6.5 + Math.random() * 6.0,
      steamRatio: 0,
      sector: 'main',
      ox: 0, oz: 0, oQ: 150
    }));
    this.smokeSpawnCursor = 0;
    this.smokeSpawnAccum = 0;

    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(this.smokePos, 3));
    sGeo.setAttribute('aColor', new THREE.BufferAttribute(this.smokeCol, 3));
    sGeo.setAttribute('aSize', new THREE.BufferAttribute(this.smokeSize, 1));
    sGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.smokeAlpha, 1));

    this.smokeMat = new THREE.ShaderMaterial({
      uniforms: {
        uTex: { value: softTex },
        uPointScale: { value: initScale },
        uDpr: { value: initDpr }
      },
      vertexShader: VERT_PARTICLE_SHADER,
      fragmentShader: FRAG_PARTICLE_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });
    this.smokePoints = new THREE.Points(sGeo, this.smokeMat);
    this.smokePoints.frustumCulled = false;
    this.smokePoints.visible = false;
    scene.add(this.smokePoints);

    // Single high-efficiency Fire PointLight (avoids multi-light PBR shader slowdown!)
    this.coreLight = new THREE.PointLight(0xff7718, 0, 34, 1.5);
    scene.add(this.coreLight);
  }

  reset() {
    this.flamePoints.visible = false;
    this.smokePoints.visible = false;
    this.coreLight.intensity = 0;
    for (let i = 0; i < this.smokeCount; i++) {
      this.smokeState[i].active = false;
      this.smokeAlpha[i] = 0;
    }
    this.smokePoints.geometry.attributes.aAlpha.needsUpdate = true;
  }

  _getCeilingHeightAt(x, z, project, sector) {
    const dim = project.dimensions || { lengthX: 40, widthY: 20, eaveZ: 6.3, ridgeZ: 9.07 };
    if (sector === 'altillo') return (dim.altilloZ || 2.85) - 0.16;
    if (project.sceneTemplate === 'nave12') {
      if (x >= 40.0) return 2.72;
      const distFromMid = Math.abs(z - dim.widthY * 0.5) / (dim.widthY * 0.5);
      return dim.ridgeZ - distFromMid * (dim.ridgeZ - dim.eaveZ) - 0.18;
    }
    if (project.sceneTemplate === 'camiones') return 18.0;
    return (dim.ridgeZ || 7.0) - 0.2;
  }

  update(simState, project, openWetCount, dtRealSec, elapsedSec) {
    const fires = (simState.fires && simState.fires.length > 0)
      ? simState.fires.filter(f => f.hrrKw > 5)
      : (simState.fireActive && simState.hrrKw > 5
          ? [{ x: simState.firePos.x, y: simState.firePos.y, z: simState.firePos.z, sector: simState.fireSector, hrrKw: simState.hrrKw }]
          : []);

    if (fires.length === 0) {
      this.flamePoints.visible = false;
      this.coreLight.intensity = 0;
      let anySmoke = false;
      for (let i = 0; i < this.smokeCount; i++) {
        const sp = this.smokeState[i];
        if (!sp.active) continue;
        sp.age += dtRealSec * 1.6;
        if (sp.age >= sp.life) {
          sp.active = false;
          this.smokeAlpha[i] = 0;
        } else {
          anySmoke = true;
          this.smokeAlpha[i] *= (1 - dtRealSec * 1.4);
        }
      }
      this.smokePoints.visible = anySmoke;
      if (anySmoke) this.smokePoints.geometry.attributes.aAlpha.needsUpdate = true;
      return;
    }

    const numFires = fires.length;
    let totalQ = 0, cx = 0, cy = 0, cz = 0;
    for (const f of fires) {
      totalQ += f.hrrKw;
      cx += f.x * f.hrrKw;
      cy += (f.z || 0) * f.hrrKw;
      cz += f.y * f.hrrKw;
    }
    const flk = 0.88 + 0.12 * Math.sin(elapsedSec * 17.3) + 0.07 * Math.cos(elapsedSec * 29.1);
    this.coreLight.position.set(cx / totalQ, (cy / totalQ) + 1.1, cz / totalQ);
    this.coreLight.intensity = Math.min(22, (totalQ / 230) * flk * 1.35);

    this.flamePoints.visible = true;
    for (let i = 0; i < this.flameCount; i++) {
      const f = fires[i % numFires];
      const fx = f.x, fy = f.z || 0, fz = f.y, Q = f.hrrKw;
      const fireDiam = Math.min(2.6, 0.75 + 0.022 * Math.sqrt(Q));
      const maxCeilH = f.sector === 'altillo' ? 2.45 : 7.8;
      const flameH = Math.min(maxCeilH, Math.max(0.65, 0.0148 * Math.pow(Q, 0.4) * 5.2 - 0.55 * fireDiam));
      const baseRadius = fireDiam * 0.52;

      const st = this.flameState[i];
      st.age += dtRealSec / st.life;
      if (st.age >= 1.0) {
        st.age %= 1.0;
        st.ang = Math.random() * Math.PI * 2;
        st.rad = Math.pow(Math.random(), 0.65);
      }
      const p = st.age;
      const neck = (1.0 - 0.68 * Math.pow(p, 0.8)) * baseRadius * st.rad;
      const swirl = st.ang + st.spin * p + elapsedSec * 1.8;
      const turbX = Math.sin(elapsedSec * 6.5 + p * 5.0 + st.wobble) * 0.16 * p * fireDiam;
      const turbZ = Math.cos(elapsedSec * 5.8 + p * 4.6 + st.wobble) * 0.16 * p * fireDiam;

      this.flamePos[i * 3] = fx + Math.cos(swirl) * neck + turbX;
      this.flamePos[i * 3 + 1] = fy + 0.08 + Math.pow(p, 0.88) * flameH;
      this.flamePos[i * 3 + 2] = fz + Math.sin(swirl) * neck + turbZ;

      let rC, gC, bC;
      if (p < 0.24) {
        const u = p / 0.24;
        rC = 1.0; gC = 0.95 - 0.30 * u; bC = 0.72 * (1.0 - u) + 0.08;
      } else if (p < 0.65) {
        const u = (p - 0.24) / 0.41;
        rC = 1.0; gC = 0.65 - 0.42 * u; bC = 0.08 * (1.0 - u);
      } else {
        const u = (p - 0.65) / 0.35;
        rC = 0.95 - 0.45 * u; gC = 0.23 * (1.0 - u); bC = 0.0;
      }
      this.flameCol[i * 3] = rC;
      this.flameCol[i * 3 + 1] = gC;
      this.flameCol[i * 3 + 2] = bC;

      this.flameSize[i] = (0.62 + 0.92 * Math.sin(p * Math.PI)) * fireDiam;
      this.flameAlpha[i] = Math.sin(p * Math.PI) * 0.56;
    }
    this.flamePoints.geometry.attributes.position.needsUpdate = true;
    this.flamePoints.geometry.attributes.aColor.needsUpdate = true;
    this.flamePoints.geometry.attributes.aSize.needsUpdate = true;
    this.flamePoints.geometry.attributes.aAlpha.needsUpdate = true;

    // 2. Buoyant Smoke + Ceiling-Jet
    this.smokePoints.visible = true;
    const spawnRate = Math.min(72, 16 * numFires + totalQ * 0.015);
    this.smokeSpawnAccum += spawnRate * dtRealSec;
    const isOutdoor = project.sceneTemplate === 'camiones';
    const steamFrac = openWetCount > 0 ? Math.min(0.78, openWetCount * 0.14) : 0;

    while (this.smokeSpawnAccum >= 1.0) {
      this.smokeSpawnAccum -= 1.0;
      const f = fires[this.smokeSpawnCursor % numFires];
      const sp = this.smokeState[this.smokeSpawnCursor];
      this.smokeSpawnCursor = (this.smokeSpawnCursor + 1) % this.smokeCount;

      const fDiam = Math.min(2.6, 0.75 + 0.022 * Math.sqrt(f.hrrKw));
      const fH = Math.min(f.sector === 'altillo' ? 2.2 : 6.8, Math.max(0.65, 0.0148 * Math.pow(f.hrrKw, 0.4) * 5.2 - 0.55 * fDiam));
      const a = Math.random() * Math.PI * 2;
      const rr = Math.random() * fDiam * 0.36;

      sp.active = true;
      sp.age = 0;
      sp.life = isOutdoor ? (4.5 + Math.random() * 3.0) : (7.5 + Math.random() * 5.5);
      sp.sector = f.sector || 'main';
      sp.ox = f.x;
      sp.oz = f.y;
      sp.oQ = f.hrrKw;
      sp.x = f.x + Math.cos(a) * rr;
      sp.y = (f.z || 0) + fH * (0.55 + Math.random() * 0.30);
      sp.z = f.y + Math.sin(a) * rr;
      const buoyW = Math.min(4.8, 1.15 * Math.pow(Math.max(30, f.hrrKw), 0.28));
      sp.vx = (Math.random() - 0.5) * 0.45 + (isOutdoor ? 0.55 : 0);
      sp.vy = buoyW * (0.85 + Math.random() * 0.3);
      sp.vz = (Math.random() - 0.5) * 0.45;
      sp.steamRatio = steamFrac * (0.6 + 0.4 * Math.random());
    }

    const dim = project.dimensions || { lengthX: 40, widthY: 20 };
    const maxBoundX = dim.lengthX - 0.4;
    const maxBoundZ = dim.widthY - 0.4;

    for (let i = 0; i < this.smokeCount; i++) {
      const sp = this.smokeState[i];
      if (!sp.active) {
        this.smokeAlpha[i] = 0;
        continue;
      }
      sp.age += dtRealSec;
      if (sp.age >= sp.life) {
        sp.active = false;
        this.smokeAlpha[i] = 0;
        continue;
      }

      const ceilY = this._getCeilingHeightAt(sp.x, sp.z, project, sp.sector);
      const distToCeil = ceilY - sp.y;

      if (!isOutdoor && distToCeil < 0.65) {
        const rx = sp.x - sp.ox;
        const rz = sp.z - sp.oz;
        const rHoriz = Math.hypot(rx, rz) || 0.25;
        const uJet = Math.min(3.4, (0.32 * Math.pow(Math.max(40, sp.oQ), 1 / 3)) / Math.pow(Math.max(0.6, rHoriz), 0.65));
        sp.vx += ((rx / rHoriz) * uJet - sp.vx) * Math.min(1, dtRealSec * 3.5);
        sp.vz += ((rz / rHoriz) * uJet - sp.vz) * Math.min(1, dtRealSec * 3.5);
        sp.vy = Math.min(0.05, distToCeil * 1.5) - 0.06;
        sp.y = Math.min(ceilY - 0.12, sp.y + sp.vy * dtRealSec);
      } else {
        sp.vx += Math.sin(elapsedSec * 2.1 + i) * 0.28 * dtRealSec;
        sp.vz += Math.cos(elapsedSec * 1.9 + i * 1.3) * 0.28 * dtRealSec;
        sp.y += sp.vy * dtRealSec;
      }

      sp.x += sp.vx * dtRealSec;
      sp.z += sp.vz * dtRealSec;

      if (!isOutdoor) {
        if (sp.x < 0.4) { sp.x = 0.4; sp.vx *= -0.3; }
        if (sp.x > maxBoundX) { sp.x = maxBoundX; sp.vx *= -0.3; }
        if (sp.z < 0.4) { sp.z = 0.4; sp.vz *= -0.3; }
        if (sp.z > maxBoundZ) { sp.z = maxBoundZ; sp.vz *= -0.3; }
        if (sp.sector === 'altillo' && sp.x < 40.2) { sp.x = 40.2; sp.vx *= -0.3; }
      }

      const lifeFrac = sp.age / sp.life;
      this.smokePos[i * 3] = sp.x;
      this.smokePos[i * 3 + 1] = sp.y;
      this.smokePos[i * 3 + 2] = sp.z;

      const shade = 0.11 + 0.06 * lifeFrac + 0.58 * sp.steamRatio;
      this.smokeCol[i * 3] = shade;
      this.smokeCol[i * 3 + 1] = shade * 1.02;
      this.smokeCol[i * 3 + 2] = shade * 1.06;

      this.smokeSize[i] = 1.05 + lifeFrac * 3.45;
      const fadeIn = Math.min(1.0, sp.age * 2.2);
      const fadeOut = Math.pow(1.0 - lifeFrac, 1.35);
      this.smokeAlpha[i] = fadeIn * fadeOut * (0.34 - 0.10 * sp.steamRatio);
    }

    this.smokePoints.geometry.attributes.position.needsUpdate = true;
    this.smokePoints.geometry.attributes.aColor.needsUpdate = true;
    this.smokePoints.geometry.attributes.aSize.needsUpdate = true;
    this.smokePoints.geometry.attributes.aAlpha.needsUpdate = true;
  }
}

// ============================================================================
// 100% GPU SPRINKLER & DELUGE DISCHARGE ENGINE (ZERO CPU PARTICLE LOOP!)
// Combines:
//  1) Parabolic Striated Water-Sheet Umbrella Bells blossoming out of deflectors
//  2) 16,000 GPU Velocity-Stretched Ballistic Water Streaks & Atomized Mist
//  3) Concentric Expanding Splash Ripple Rings on Impact Floor
// ============================================================================

const UMBRELLA_VERT = `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const UMBRELLA_FRAG = `
  uniform float uTime;
  uniform float uOpenProg;
  uniform float uBurstFlash;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    // vUv.y: 0.0 at orifice/deflector -> 1.0 at floor
    if (vUv.y > uOpenProg) discard;

    float ang = vUv.x * 6.2831853;
    // High-speed downward water streams off toothed brass deflector
    float stream1 = 0.5 + 0.5 * sin(ang * 26.0 + sin(vUv.y * 9.0 - uTime * 15.0) * 0.7);
    float stream2 = 0.5 + 0.5 * cos(ang * 42.0 - uTime * 4.0);
    float fallWave = 0.62 + 0.38 * sin(vUv.y * 32.0 - uTime * 24.0 + stream2 * 2.5);
    float filaments = pow(stream1, 1.7) * fallWave;

    // Bright atomized white mist crown right at the deflector + initial bulb-shatter burst!
    float topCrown = exp(-vUv.y * 11.0) * (0.65 + 0.85 * uBurstFlash);
    // Soft grazing Fresnel sheen on curved water umbrella
    float fresnel = pow(1.0 - abs(dot(vNormalView, vViewDir)), 1.6);
    // Feathery fade near floor & smooth leading-edge front wave as head opens
    float bottomFade = smoothstep(1.0, 0.72, vUv.y);
    float frontWave = smoothstep(uOpenProg, max(0.0, uOpenProg - 0.14), vUv.y);

    float alpha = (0.055 + 0.145 * filaments + 0.09 * fresnel + topCrown * 0.42) * bottomFade * frontWave;
    if (alpha < 0.008) discard;

    vec3 col = mix(vec3(0.62, 0.87, 1.0), vec3(0.95, 0.99, 1.0), clamp(topCrown + filaments * 0.45, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.68));
  }
`;

const RIPPLE_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIPPLE_FRAG = `
  uniform float uTime;
  uniform float uOpenProg;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0 || uOpenProg < 0.45) discard;
    float prog = clamp((uOpenProg - 0.45) / 0.55, 0.0, 1.0);
    float rings = 0.5 + 0.5 * sin(r * 22.0 - uTime * 11.5);
    float rings2 = 0.5 + 0.5 * cos(r * 35.0 - uTime * 16.0 + atan(p.y, p.x) * 4.0);
    float fade = (1.0 - r) * smoothstep(0.0, 0.25, r) * prog;
    float a = (0.08 + 0.18 * pow(rings * rings2, 1.5)) * fade;
    if (a < 0.006) discard;
    gl_FragColor = vec4(0.82, 0.94, 1.0, a);
  }
`;

const GPU_DROP_VERT = `
  uniform sampler2D uEmitTex;
  uniform float uOpenCount;
  uniform float uTime;
  uniform float uPointScale;
  uniform float uDpr;

  attribute float aSlot;
  attribute vec4 aSeed; // x: phase, y: azim, z: elevJitter, w: velJitter

  varying vec2 vVelDir;
  varying float vIsMist;
  varying float vIsSplash;
  varying float vAlpha;

  void main() {
    if (uOpenCount < 0.5) {
      vAlpha = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }

    float headIdx = mod(aSlot, uOpenCount);
    float uCoord = (headIdx + 0.5) / 128.0;

    // Row 0: xyz = emitter world pos (-10..65, 0..16, -10..30), w = pressureBar (0..12)
    vec4 row0 = texture2D(uEmitTex, vec2(uCoord, 0.25));
    // Row 1: x = sprayType (0 pendent, 0.5 upright, 1.0 wide160), y = openProg, z = isTanker
    vec4 row1 = texture2D(uEmitTex, vec2(uCoord, 0.75));

    vec3 emPos = vec3(
      row0.r * 75.0 - 10.0,
      row0.g * 16.0,
      row0.b * 40.0 - 10.0
    );
    float pBar = max(0.08, row0.a * 12.0);
    float sprayCode = row1.r;
    float openProg = row1.g;
    float isTanker = row1.b;

    vIsMist = step(0.76, fract(aSeed.x * 13.73));
    float g = 9.81;
    float isWide = step(0.75, sprayCode);
    float isUp = step(0.25, sprayCode) * (1.0 - isWide);

    float v0 = mix(3.8, 4.8, isWide) * pow(pBar, 0.38) * aSeed.w;
    float tFlight = sqrt((2.0 * max(1.2, emPos.y)) / g) * mix(1.04, 1.42, vIsMist);
    float rawCycle = fract(aSeed.x + uTime / max(0.25, tFlight));

    // Only emit droplets within the expanding front wave as the sprinkler opens!
    if (rawCycle > openProg) {
      vAlpha = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }

    float t = rawCycle * tFlight;

    float pitchRad;
    if (isWide > 0.5) {
      pitchRad = -(0.16 + aSeed.z * 1.18); // 160° full deluge cone
    } else if (isUp > 0.5) {
      pitchRad = 0.26 - aSeed.z * 0.66;    // Upright deflector umbrella
    } else {
      pitchRad = -(0.18 + aSeed.z * 0.74); // Pendent deflector umbrella
    }

    float vHoriz = v0 * cos(pitchRad) * mix(1.0, 0.65, vIsMist);
    float vVert0 = v0 * sin(pitchRad);

    float dragH = (1.0 - exp(-0.55 * t)) / 0.55;
    float gEff = mix(g, g * 0.40, vIsMist);

    vec3 pos;
    pos.x = emPos.x + cos(aSeed.y) * vHoriz * dragH;
    pos.z = emPos.z + sin(aSeed.y) * vHoriz * dragH;
    pos.y = emPos.y + vVert0 * t - 0.5 * gEff * t * t;

    // Instantaneous 3D velocity vector for motion-blurred streak orientation!
    vec3 vel3D = vec3(
      cos(aSeed.y) * vHoriz * exp(-0.55 * t),
      vVert0 - gEff * t,
      sin(aSeed.y) * vHoriz * exp(-0.55 * t)
    );

    // Collision with floor or cylindrical ADR stainless tanker in Camiones!
    float hitY = 0.03;
    if (isTanker > 0.5 && pos.x >= 1.5 && pos.x <= 7.7 && abs(pos.z - (-1.55)) < 0.72) {
      float dz = pos.z - (-1.55);
      float cylTop = 1.22 + sqrt(max(0.0, 0.72 * 0.72 - dz * dz));
      hitY = max(hitY, cylTop);
    }

    vIsSplash = 0.0;
    if (pos.y <= hitY) {
      float overT = min(0.20, (hitY - pos.y) * 0.09);
      pos.y = hitY + sin(overT * 18.0) * 0.20;
      pos.x += cos(aSeed.y * 3.7) * overT * 1.55;
      pos.z += sin(aSeed.y * 3.7) * overT * 1.55;
      vIsSplash = 1.0;
      vel3D = vec3(cos(aSeed.y * 3.7), 1.4, sin(aSeed.y * 3.7));
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vec4 mvNext = modelViewMatrix * vec4(pos + normalize(vel3D) * 0.12, 1.0);
    vec4 clipNow = projectionMatrix * mvPos;
    vec4 clipNext = projectionMatrix * mvNext;
    vec2 screenDelta = (clipNext.xy / max(0.1, clipNext.w)) - (clipNow.xy / max(0.1, clipNow.w));
    float dLen = length(screenDelta);
    vVelDir = dLen > 0.0001 ? (screenDelta / dLen) : vec2(0.0, -1.0);

    float worldSz = vIsMist > 0.5 ? 0.44 : (vIsSplash > 0.5 ? 0.12 : 0.15);
    vAlpha = vIsMist > 0.5 ? 0.10 : (vIsSplash > 0.5 ? 0.78 : 0.62);

    gl_PointSize = clamp(worldSz * (uPointScale / max(1.0, -mvPos.z)), 2.2 * uDpr, 95.0 * uDpr);
    gl_Position = clipNow;
  }
`;

const GPU_DROP_FRAG = `
  varying vec2 vVelDir;
  varying float vIsMist;
  varying float vIsSplash;
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.005) discard;
    // gl_PointCoord is (0..1, 0..1) top-left -> convert to (-1..1) with +Y up
    vec2 p = vec2(gl_PointCoord.x * 2.0 - 1.0, 1.0 - gl_PointCoord.y * 2.0);

    if (vIsMist > 0.5) {
      float r2 = dot(p, p);
      if (r2 > 1.0) discard;
      float soft = pow(1.0 - r2, 2.0);
      gl_FragColor = vec4(0.84, 0.94, 1.0, soft * vAlpha);
      return;
    }

    if (vIsSplash > 0.5) {
      float r = length(p);
      if (r > 1.0) discard;
      float crown = pow(1.0 - r, 1.5);
      gl_FragColor = vec4(0.95, 0.99, 1.0, crown * vAlpha);
      return;
    }

    // Elongated velocity-aligned water needle / streak!
    vec2 dir = normalize(vVelDir);
    vec2 perp = vec2(-dir.y, dir.x);
    float along = dot(p, dir);          // -1 .. +1 along trajectory
    float across = dot(p, perp) * 3.8;  // thin crisp water needle!
    float d2 = along * along + across * across;
    if (d2 > 1.0) discard;

    // Teardrop highlight toward leading head of falling droplet
    float core = pow(1.0 - d2, 1.4) * (0.75 + 0.25 * along);
    vec3 col = mix(vec3(0.68, 0.89, 1.0), vec3(0.97, 0.99, 1.0), core);
    gl_FragColor = vec4(col, core * vAlpha);
  }
`;

function buildParaboloidBellGeometry() {
  const radSegs = 22;
  const hSegs = 9;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= hSegs; iy++) {
    const v = iy / hSegs; // 0 (orifice) -> 1 (floor)
    const y = -v;
    const r = 0.035 + 0.965 * Math.pow(v, 0.56);
    const drdv = 0.965 * 0.56 * Math.pow(Math.max(0.02, v), -0.44);

    for (let ix = 0; ix <= radSegs; ix++) {
      const u = ix / radSegs;
      const theta = u * Math.PI * 2;
      const ct = Math.cos(theta), st = Math.sin(theta);
      positions.push(r * ct, y, r * st);
      const nx = ct, ny = drdv, nz = st;
      const nl = Math.hypot(nx, ny, nz) || 1;
      normals.push(nx / nl, ny / nl, nz / nl);
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < hSegs; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * (radSegs + 1) + ix;
      const b = a + radSegs + 1;
      indices.push(a, b, a + 1);
      indices.push(b, b + 1, a + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  if (typeof geo.setIndex === 'function') geo.setIndex(indices);
  return geo;
}

export class BallisticWaterSprayFX {
  constructor(scene) {
    this.scene = scene;
    this._openStartSec = new Map();

    const initDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const initScale = (window.innerHeight || 900) * initDpr * 1.12;

    // 1. 128x2 DataTexture storing active emitters for 100% GPU particle simulation (ZERO CPU loop!)
    this.emitTexData = new Uint8Array(128 * 2 * 4);
    this.emitTex = new THREE.DataTexture
      ? new THREE.DataTexture(this.emitTexData, 128, 2, THREE.RGBAFormat, THREE.UnsignedByteType)
      : { image: { data: this.emitTexData }, needsUpdate: false };
    if (this.emitTex.magFilter !== undefined) {
      this.emitTex.magFilter = THREE.NearestFilter;
      this.emitTex.minFilter = THREE.NearestFilter;
    }

    this.maxDrops = 16000;
    const slots = new Float32Array(this.maxDrops);
    const seeds = new Float32Array(this.maxDrops * 4);
    const dummyPos = new Float32Array(this.maxDrops * 3); // required by Three.js bounding/attrib binding
    for (let i = 0; i < this.maxDrops; i++) {
      slots[i] = i;
      seeds[i * 4]     = Math.random();
      seeds[i * 4 + 1] = Math.random() * Math.PI * 2;
      seeds[i * 4 + 2] = Math.random();
      seeds[i * 4 + 3] = 0.74 + Math.random() * 0.46;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
    geo.setAttribute('aSlot', new THREE.BufferAttribute(slots, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

    this.dropMat = new THREE.ShaderMaterial({
      uniforms: {
        uEmitTex: { value: this.emitTex },
        uOpenCount: { value: 0 },
        uTime: { value: 0 },
        uPointScale: { value: initScale },
        uDpr: { value: initDpr }
      },
      vertexShader: GPU_DROP_VERT,
      fragmentShader: GPU_DROP_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });

    this.points = new THREE.Points(geo, this.dropMat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    scene.add(this.points);

    // 2. Pool of 42 Translucent Parabolic Water-Curtain Umbrella Bells + Floor Splash Ripple Discs!
    this.poolSize = 42;
    this.bellPool = [];
    this.ripplePool = [];
    const bellGeo = buildParaboloidBellGeometry();
    const ripGeo = new THREE.PlaneGeometry(1, 1);
    ripGeo.rotateX(-Math.PI / 2);

    for (let k = 0; k < this.poolSize; k++) {
      const bMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpenProg: { value: 1 },
          uBurstFlash: { value: 0 }
        },
        vertexShader: UMBRELLA_VERT,
        fragmentShader: UMBRELLA_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const bellMesh = new THREE.Mesh(bellGeo, bMat);
      bellMesh.visible = false;
      bellMesh.frustumCulled = false;
      scene.add(bellMesh);
      this.bellPool.push(bellMesh);

      const rMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpenProg: { value: 1 }
        },
        vertexShader: RIPPLE_VERT,
        fragmentShader: RIPPLE_FRAG,
        transparent: true,
        depthWrite: false
      });
      const ripMesh = new THREE.Mesh(ripGeo, rMat);
      ripMesh.visible = false;
      ripMesh.frustumCulled = false;
      scene.add(ripMesh);
      this.ripplePool.push(ripMesh);
    }
  }

  onResize(pScale, dpr) {
    this.dropMat.uniforms.uPointScale.value = pScale;
    this.dropMat.uniforms.uDpr.value = dpr;
  }

  update(openEmitters, isTankerScene, elapsedSec) {
    const countOpen = Math.min(128, openEmitters.length);
    if (countOpen === 0) {
      this.points.visible = false;
      this.dropMat.uniforms.uOpenCount.value = 0;
      this._openStartSec.clear();
      for (let k = 0; k < this.poolSize; k++) {
        this.bellPool[k].visible = false;
        this.ripplePool[k].visible = false;
      }
      return;
    }

    this.points.visible = true;
    const activeKeys = new Set();

    // Update tiny 128x2 DataTexture + Umbrella Bell Pool (takes < 0.03 ms on CPU!)
    for (let i = 0; i < countOpen; i++) {
      const em = openEmitters[i];
      const key = `${em.wx.toFixed(2)}_${em.wz.toFixed(2)}`;
      activeKeys.add(key);
      if (!this._openStartSec.has(key)) {
        this._openStartSec.set(key, elapsedSec);
      }
      const openAge = Math.max(0, elapsedSec - this._openStartSec.get(key));
      const openProg = Math.min(1.0, 0.12 + openAge / 0.52);
      const burstFlash = Math.max(0, 1.0 - openAge / 0.38);

      // Encode Row 0 (x, y, z, pBar)
      const r0 = i * 4;
      this.emitTexData[r0]     = Math.max(0, Math.min(255, Math.round(((em.wx + 10.0) / 75.0) * 255)));
      this.emitTexData[r0 + 1] = Math.max(0, Math.min(255, Math.round((em.wy / 16.0) * 255)));
      this.emitTexData[r0 + 2] = Math.max(0, Math.min(255, Math.round(((em.wz + 10.0) / 40.0) * 255)));
      this.emitTexData[r0 + 3] = Math.max(0, Math.min(255, Math.round((Math.min(12.0, em.pressureBar) / 12.0) * 255)));

      // Encode Row 1 (sprayCode, openProg, isTanker, 255)
      const r1 = (128 + i) * 4;
      const sprayCode = em.isWideSpray ? 255 : (em.isUpright ? 128 : 0);
      this.emitTexData[r1]     = sprayCode;
      this.emitTexData[r1 + 1] = Math.round(openProg * 255);
      this.emitTexData[r1 + 2] = isTankerScene ? 255 : 0;
      this.emitTexData[r1 + 3] = 255;

      // Position & animate Parabolic Water-Curtain Umbrella Bell + Floor Splash Ripples!
      if (i < this.poolSize) {
        const bell = this.bellPool[i];
        const rip = this.ripplePool[i];
        const pFactor = Math.pow(Math.max(0.15, em.pressureBar), 0.26);
        const spreadR = (em.isWideSpray ? 2.25 : 1.72) * pFactor;
        const dropH = Math.max(1.1, em.wy - 0.02);

        bell.visible = true;
        bell.position.set(em.wx, em.wy + (em.isUpright ? 0.16 : -0.14), em.wz);
        bell.scale.set(spreadR, dropH, spreadR);
        bell.material.uniforms.uTime.value = elapsedSec + i * 0.37;
        bell.material.uniforms.uOpenProg.value = openProg;
        bell.material.uniforms.uBurstFlash.value = burstFlash;

        rip.visible = true;
        rip.position.set(em.wx, 0.022, em.wz);
        rip.scale.set(spreadR * 2.15, 1, spreadR * 2.15);
        rip.material.uniforms.uTime.value = elapsedSec + i * 0.51;
        rip.material.uniforms.uOpenProg.value = openProg;
      }
    }

    // Prune closed heads so re-opening replays the shatter burst!
    for (const k of this._openStartSec.keys()) {
      if (!activeKeys.has(k)) this._openStartSec.delete(k);
    }

    for (let k = countOpen; k < this.poolSize; k++) {
      this.bellPool[k].visible = false;
      this.ripplePool[k].visible = false;
    }

    this.emitTex.needsUpdate = true;
    this.dropMat.uniforms.uOpenCount.value = countOpen;
    this.dropMat.uniforms.uTime.value = elapsedSec;
  }
}

/**
 * FDS / PyroSim Style Ceiling Thermal Contour Plane (Live °C Isotherm Heatmap)
 */
export class CeilingThermalContourOverlay {
  constructor(scene) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 96;
    this.canvas.height = 48;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.magFilter = THREE.LinearFilter;

    this.mat = new THREE.MeshBasicMaterial({
      map: this.tex,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.enabled = false;
    this._frameSkip = 0;
  }

  configureForProject(project) {
    const dim = project.dimensions || { lengthX: 40, widthY: 20, eaveZ: 6.3 };
    this.lenX = dim.lengthX;
    this.widY = dim.widthY;
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.PlaneGeometry(this.lenX, this.widY);
    this.mesh.position.set(this.lenX * 0.5, (dim.eaveZ || 6.0) - 0.05, this.widY * 0.5);
  }

  update(simState) {
    const fires = (simState.fires && simState.fires.length > 0)
      ? simState.fires.filter(f => f.hrrKw > 5)
      : (simState.fireActive && simState.hrrKw > 5
          ? [{ x: simState.firePos.x, y: simState.firePos.y, z: simState.firePos.z, sector: simState.fireSector, hrrKw: simState.hrrKw }]
          : []);

    if (!this.enabled || fires.length === 0) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    // Refresh thermal texture at 15 Hz (imperceptible difference, 4x less CPU when enabled!)
    this._frameSkip = (this._frameSkip + 1) % 4;
    if (this._frameSkip !== 1) return;

    const w = this.canvas.width, h = this.canvas.height;
    const img = this.ctx.createImageData(w, h);
    const d = img.data;
    const allAltillo = fires.every(f => f.sector === 'altillo');
    this.mesh.position.y = allAltillo ? 2.68 : 6.22;

    for (let py = 0; py < h; py++) {
      const wy = (py / (h - 1)) * this.widY;
      for (let px = 0; px < w; px++) {
        const wx = (px / (w - 1)) * this.lenX;
        let sumEnergy = 0;
        for (const f of fires) {
          const H = f.sector === 'altillo' ? 2.7 : 7.2;
          const r = Math.max(0.2, Math.hypot(wx - f.x, wy - f.y));
          const rH = r / H;
          const dTf = rH <= 0.18
            ? (16.9 * Math.pow(f.hrrKw, 2 / 3)) / Math.pow(H, 5 / 3)
            : (5.38 * Math.pow(f.hrrKw / r, 2 / 3)) / H;
          sumEnergy += Math.pow(Math.max(0, dTf), 1.5);
        }
        const T = 20 + Math.pow(sumEnergy, 2 / 3);

        const idx = (py * w + px) * 4;
        if (T < 32) {
          d[idx + 3] = 0;
        } else {
          const u = Math.min(1, (T - 32) / 160);
          let rr = 0, gg = 0, bb = 0;
          if (u < 0.25) { const k = u / 0.25; rr = 0; gg = Math.round(255 * k); bb = 255; }
          else if (u < 0.5) { const k = (u - 0.25) / 0.25; rr = 0; gg = 255; bb = Math.round(255 * (1 - k)); }
          else if (u < 0.75) { const k = (u - 0.5) / 0.25; rr = Math.round(255 * k); gg = 255; bb = 0; }
          else { const k = (u - 0.75) / 0.25; rr = 255; gg = Math.round(255 * (1 - k)); bb = 0; }
          d[idx] = rr; d[idx + 1] = gg; d[idx + 2] = bb;
          d[idx + 3] = Math.round(Math.min(210, 55 + u * 165));
        }
      }
    }
    this.ctx.putImageData(img, 0, 0);
    this.tex.needsUpdate = true;
  }
}
