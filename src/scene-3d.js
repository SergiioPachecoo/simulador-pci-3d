// ============================================================================
// ESCENA 3D INDUSTRIAL CAD / BIM FOTORREALISTA EN THREE.JS (PBR + HDRI + BLOOM)
// Cero elementos cartoon: Perfiles HEB/IPE reales, correas, europalets con Big-Bags
// y bidones, semirremolque cisterna inoxidable ADR, pórtico Tramex y Sala de Bombas UNE 23500
// ============================================================================

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import {
  buildConcreteFloorMaps,
  buildCorrugatedCladdingMaps,
  buildAsphaltTexture,
  buildTramexTexture
} from './pbr-materials.js';
import {
  RealisticFireAndSmokeFX,
  BallisticWaterSprayFX,
  CeilingThermalContourOverlay
} from './realistic-fx.js';
import { IndustrialActorsManager } from './industrial-actors.js';
import { IndustrialCampusSurroundings3D } from './industrial-campus-3d.js';
import {
  buildInbal799D03DelugeStation3D,
  buildWetAlarmStationDN150_3D,
  buildFenwal27121AtexDetector3D,
  buildExtinguishingControlStation3D,
  buildEmitterHardware3D
} from './pci-catalog-hardware-3d.js';
import { FirstPersonCameraController } from './first-person-camera.js';
import { BiesAndHydrantsManager3D } from './bies-hydrants-3d.js';
import { EvacuationPlanManager3D, computeCustomWarehouseAisleZ } from './evacuation-plan-3d.js';

export function cypeToThree(x, y, z) {
  return new THREE.Vector3(x, z, y);
}

function pressureToColor(pBar, maxBar = 8.5) {
  const t = Math.max(0, Math.min(1, pBar / maxBar));
  const c = new THREE.Color();
  c.setHSL(0.02 + 0.58 * t, 0.85, 0.45);
  return c;
}

function velocityToColor(vMs) {
  const c = new THREE.Color();
  if (vMs < 0.02) return c.setHex(0x475569);
  if (vMs <= 3.0) return c.setHex(0x10b981);
  if (vMs <= 6.0) return c.setHex(0xf59e0b);
  if (vMs <= 10.0) return c.setHex(0xf97316);
  return c.setHex(0xef4444);
}

const DN_COLORS = {
  20: 0x38bdf8, 25: 0x06b6d4, 32: 0x14b8a6, 40: 0x22c55e, 50: 0x84cc16,
  65: 0xeab308, 80: 0xf97316, 100: 0xef4444, 125: 0xd946ef, 150: 0x8b5cf6, 200: 0x6366f1
};

export class PciScene3D {
  constructor(containerEl, callbacks = {}) {
    this.container = containerEl;
    this.callbacks = callbacks;

    const w = containerEl.clientWidth || window.innerWidth;
    const h = containerEl.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2d4259);
    this.scene.fog = new THREE.FogExp2(0x364d66, 0.00085);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.35, 1400);
    // Silent pre-probe so browsers with WebGL disabled fall back cleanly without THREE console.error spam
    let webglSupported = false;
    try {
      const probe = document.createElement('canvas');
      const glProbe = probe.getContext('webgl2') || probe.getContext('webgl') || probe.getContext('experimental-webgl');
      if (glProbe) {
        webglSupported = true;
        glProbe.getExtension?.('WEBGL_lose_context')?.loseContext?.();
      }
    } catch (_) {
      webglSupported = false;
    }
    if (!webglSupported) {
      throw new Error('Contexto WebGL no disponible en este navegador (activando Motor 3D Compatible).');
    }
    let renderer = null;
    const rendererTries = [
      { antialias: true, powerPreference: 'high-performance' },
      { antialias: true, powerPreference: 'default' },
      { antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false }
    ];
    let lastWebglErr = null;
    for (const opts of rendererTries) {
      try {
        renderer = new THREE.WebGLRenderer(opts);
        break;
      } catch (e) {
        lastWebglErr = e;
      }
    }
    if (!renderer) {
      throw new Error('Contexto WebGL no disponible en este navegador (' + (lastWebglErr?.message || 'activa aceleración gráfica en Chrome') + ')');
    }
    this.renderer = renderer;
    this.renderer.setSize(w, h);
    // Cap DPR at 1.5 with native hardware MSAA for locked 60 FPS and razor-sharp CAD edges!
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    window.__pciClearBootWatchdog?.();
    containerEl.innerHTML = '';
    this.renderer.domElement.style.position = 'absolute';
    this.renderer.domElement.style.inset = '0';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    containerEl.appendChild(this.renderer.domElement);

    this._webglContextLost = false;
    this._webglLostTimer = null;
    this.renderer.domElement.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault();
      this._webglContextLost = true;
      const b = document.getElementById('statusBanner');
      if (b) {
        b.className = 'status-banner danger';
        b.textContent = '⚠ El sistema gráfico suspendió WebGL (ej. reposo/GPU). Esperando recuperación automática...';
      }
      if (this._webglLostTimer) clearTimeout(this._webglLostTimer);
      this._webglLostTimer = setTimeout(() => {
        if (!this._webglContextLost) return;
        if (typeof this.callbacks?.onWebglContextUnrecoverable === 'function') {
          this.callbacks.onWebglContextUnrecoverable();
        }
      }, 3800);
    }, false);

    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this._webglContextLost = false;
      if (this._webglLostTimer) { clearTimeout(this._webglLostTimer); this._webglLostTimer = null; }
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        this.scene.environment = this.envTex;
        pmrem.dispose();
      } catch (_) {}
      this.resize();
      if (this.project) {
        this.loadProject(this.project);
      }
      const b = document.getElementById('statusBanner');
      if (b) {
        b.className = 'status-banner standby';
        b.textContent = '✅ Contexto gráfico WebGL restaurado automáticamente.';
      }
    }, false);

    // Physically Based IBL Environment Map (safe fallback if GPU/driver lacks float RT support)
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      pmrem.dispose();
    } catch (e) {
      console.warn('PMREM / RoomEnvironment fallback:', e);
    }

    this._tmpProjVec = new THREE.Vector3();
    this._dummyObj = new THREE.Object3D();

    // Floating technical callouts layer
    this.labelLayer = document.createElement('div');
    this.labelLayer.className = 'scene-label-layer';
    containerEl.appendChild(this.labelLayer);
    this.callouts = [];
    this.showCallouts = true;

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.maxPolarAngle = Math.PI * 0.492;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 440;

    this._initSharedMaterials();
    this._setupLights();

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this.pipeMeshes = new Map();
    this.nodeMeshes = new Map();
    this.detectorMeshes = new Map();
    this.pickTargets = [];
    this.inspectTargets = [];
    this.pipeColorMode = 'ral3000';
    this.pickFireMode = false;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    // Realistic CFD / Ballistic FX Systems, Google Earth 3D Campus & Animated Industrial Actors
    this.fireSmokeFX = new RealisticFireAndSmokeFX(this.scene);
    this.waterSprayFX = new BallisticWaterSprayFX(this.scene);
    this.thermalOverlay = new CeilingThermalContourOverlay(this.scene);
    this.campus3D = new IndustrialCampusSurroundings3D(this.scene, this.mats);
    this.actors = new IndustrialActorsManager(this.rootGroup, this.mats);
    this.fpCamera = new FirstPersonCameraController(this.camera, this.renderer.domElement, this.controls);
    this.biesHydrants = new BiesAndHydrantsManager3D(this);
    this.evacPlan = new EvacuationPlanManager3D(this);
    this.cadFloorMesh = null;
    this.cadFloorEnabled = false;
    this.inbalStation = null;
    this.extControlStation = null;
    this.wetAlarmStation = null;
    this.emergencyDoors = [];

    // Precision engineering reticle for choosing fire origin
    const retGeo = new THREE.RingGeometry(0.42, 0.56, 40);
    retGeo.rotateX(-Math.PI / 2);
    this.fireReticle = new THREE.Mesh(
      retGeo,
      new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    this.fireReticle.visible = false;
    this.scene.add(this.fireReticle);

    this._bindEvents();
  }

  _initSharedMaterials() {
    this.concreteMaps = buildConcreteFloorMaps();
    this.claddingMaps = buildCorrugatedCladdingMaps();
    this.asphaltTex = buildAsphaltTexture();
    this.tramexTex = buildTramexTexture();

    this.mats = {
      structuralSteel: new THREE.MeshStandardMaterial({ color: 0x374151, metalness: 0.72, roughness: 0.36 }),
      galvanizedSteel: new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.78, roughness: 0.28 }),
      stainlessInox:   new THREE.MeshStandardMaterial({ color: 0xdbe2ea, metalness: 0.90, roughness: 0.15 }),
      castIronDark:    new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.65, roughness: 0.48 }),
      ral3000Pipe:     new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.52, roughness: 0.28 }),
      victaulicGroove: new THREE.MeshStandardMaterial({ color: 0x991b1b, metalness: 0.62, roughness: 0.34 }),
      brassFitting:    new THREE.MeshStandardMaterial({ color: 0xc8963e, metalness: 0.82, roughness: 0.22 }),
      rackBlue:        new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.55, roughness: 0.38 }),
      rackOrange:      new THREE.MeshStandardMaterial({ color: 0xd9531e, metalness: 0.42, roughness: 0.38 }),
      woodPallet:      new THREE.MeshStandardMaterial({ color: 0x8c6239, metalness: 0.04, roughness: 0.88 }),
      bigBagWhite:     new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.05, roughness: 0.72 }),
      hdpeBlueDrum:    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.18, roughness: 0.34 }),
      shrinkCardboard: new THREE.MeshStandardMaterial({ color: 0xb08968, metalness: 0.10, roughness: 0.52 }),
      dieselYellow:    new THREE.MeshStandardMaterial({ color: 0xd99b16, metalness: 0.48, roughness: 0.34 }),
      motorBlue:       new THREE.MeshStandardMaterial({ color: 0x1e40af, metalness: 0.58, roughness: 0.32 }),
      jockeyTeal:      new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.55, roughness: 0.32 }),
      rubberTire:      new THREE.MeshStandardMaterial({ color: 0x17191c, metalness: 0.08, roughness: 0.86 }),
      claddingBump:    this.claddingMaps.bumpMap
    };
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.52);
    hemi.position.set(0, 55, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7ed, 1.65);
    sun.position.set(38, 52, -34);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 155;
    const d = 46;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.42);
    rim.position.set(-32, 26, 38);
    this.scene.add(rim);
  }

  _bindEvents() {
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);

    let downPos = { x: 0, y: 0 };
    this.renderer.domElement.addEventListener('pointerdown', (e) => {
      downPos = { x: e.clientX, y: e.clientY };
    });

    this.renderer.domElement.addEventListener('pointermove', (e) => {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (this.biesHydrants?.placeMode || this.pickFireMode || e.shiftKey) {
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hits = this.raycaster.intersectObjects(this.pickTargets, false);
        if (hits.length > 0) {
          this.fireReticle.material.color.setHex(this.biesHydrants?.placeMode ? 0x10b981 : 0xf97316);
          this.fireReticle.position.copy(hits[0].point);
          this.fireReticle.position.y += 0.03;
          this.fireReticle.visible = true;
          this.renderer.domElement.style.cursor = 'crosshair';
          return;
        }
      }
      this.fireReticle.visible = false;
      this.renderer.domElement.style.cursor = 'grab';
    });

    this.renderer.domElement.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);

      if (this.biesHydrants?.placeMode) {
        const hits = this.raycaster.intersectObjects(this.pickTargets, false);
        if (hits.length > 0) {
          const pt = hits[0].point;
          const mode = this.biesHydrants.placeMode;
          this.biesHydrants.placeMode = null;
          this.fireReticle.visible = false;
          if (this.callbacks.onPlaceEquipment) {
            this.callbacks.onPlaceEquipment(mode, { x: pt.x, y: pt.z });
          }
          return;
        }
      }

      if (this.pickFireMode || e.shiftKey) {
        const hits = this.raycaster.intersectObjects(this.pickTargets, false);
        if (hits.length > 0) {
          const pt = hits[0].point;
          if (!this.pickFireMode) {
            this.fireReticle.visible = false;
          }
          if (this.callbacks.onPickFirePoint) {
            this.callbacks.onPickFirePoint({ x: pt.x, y: pt.z, z: Math.max(0, pt.y) });
          }
          return;
        }
      }

      const inspectHits = this.raycaster.intersectObjects(this.inspectTargets, true);
      if (inspectHits.length > 0) {
        const visibleHit = inspectHits.find((h) => {
          let p = h.object;
          while (p) {
            if (p.visible === false) return false;
            p = p.parent;
          }
          return true;
        });
        let obj = visibleHit ? visibleHit.object : null;
        while (obj && !obj.userData?.inspectInfo) obj = obj.parent;
        if (obj?.userData?.inspectInfo && this.callbacks.onSelectElement) {
          this.callbacks.onSelectElement(obj.userData.inspectInfo);
        }
      }
    });
  }

  resize() {
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    const pScale = h * dpr * 1.12;
    if (this.fireSmokeFX) {
      this.fireSmokeFX.flameMat.uniforms.uPointScale.value = pScale;
      this.fireSmokeFX.flameMat.uniforms.uDpr.value = dpr;
      this.fireSmokeFX.smokeMat.uniforms.uPointScale.value = pScale;
      this.fireSmokeFX.smokeMat.uniforms.uDpr.value = dpr;
    }
    if (this.waterSprayFX?.onResize) {
      this.waterSprayFX.onResize(pScale, dpr);
    }
  }

  _disposeObject3DTree(rootObj) {
    if (!rootObj) return;
    const sharedMats = new Set(Object.values(this.mats || {}));
    const sharedTexs = new Set();
    if (this.envTex) sharedTexs.add(this.envTex);
    const texProps = ['map', 'bumpMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'emissiveMap', 'alphaMap'];
    for (const sm of sharedMats) {
      if (!sm) continue;
      for (const tp of texProps) {
        if (sm[tp]) sharedTexs.add(sm[tp]);
      }
    }
    const disposedGeos = new Set();
    const disposedMats = new Set();
    const disposedTexs = new Set();

    rootObj.traverse((node) => {
      if (node.geometry && typeof node.geometry.dispose === 'function' && !disposedGeos.has(node.geometry)) {
        disposedGeos.add(node.geometry);
        node.geometry.dispose();
      }
      if (node.material) {
        const matsArr = Array.isArray(node.material) ? node.material : [node.material];
        for (const m of matsArr) {
          if (!m || sharedMats.has(m) || disposedMats.has(m)) continue;
          disposedMats.add(m);
          for (const tp of texProps) {
            const tx = m[tp];
            if (tx && !sharedTexs.has(tx) && !disposedTexs.has(tx) && typeof tx.dispose === 'function') {
              disposedTexs.add(tx);
              tx.dispose();
            }
          }
          if (typeof m.dispose === 'function') m.dispose();
        }
      }
    });
  }

  clearScene() {
    while (this.rootGroup.children.length > 0) {
      const ch = this.rootGroup.children.pop();
      this._disposeObject3DTree(ch);
      this.rootGroup.remove(ch);
    }
    this.pipeMeshes.clear();
    this.nodeMeshes.clear();
    this.detectorMeshes.clear();
    this.pickTargets = [];
    this.inspectTargets = [];
    this.labelLayer.innerHTML = '';
    this.callouts = [];
    this.tankWaterMeshes = [];
    this.fireCallouts = [];
    this.sirenBeaconMesh = null;
    this.inbalStation = null;
    this.extControlStation = null;
    this.wetAlarmStation = null;
    this.emergencyDoors = [];
    this.cadYardGroup = null;
    this.cadFloorMesh = null;
    this.interactiveRackSlots = [];
    if (this.biesHydrants) this.biesHydrants.clear();
    if (this.evacPlan) this.evacPlan.clear();
    if (this.campus3D) this.campus3D.clear();
    if (this.actors) this.actors.clear();
    this.fireSmokeFX.reset();
  }

  addCallout(key, title, subtitle, pos3D, variant = 'dark') {
    const el = document.createElement('div');
    el.className = `callout-badge callout-${variant}`;
    el.innerHTML = `<div class="cb-title">${title}</div><div class="cb-sub">${subtitle}</div>`;
    this.labelLayer.appendChild(el);
    const item = { key, el, pos: pos3D.clone(), visible: true };
    this.callouts.push(item);
    return item;
  }

  updateCallout(key, title, subtitle, variant = null) {
    const c = this.callouts.find(it => it.key === key);
    if (!c) return;
    if (variant) c.el.className = `callout-badge callout-${variant}`;
    c.el.innerHTML = `<div class="cb-title">${title}</div><div class="cb-sub">${subtitle}</div>`;
  }

  setPipeColorMode(mode) {
    this.pipeColorMode = mode;
  }

  toggleThermalContour() {
    this.thermalOverlay.enabled = !this.thermalOverlay.enabled;
    return this.thermalOverlay.enabled;
  }

  toggleCadFloorPlan() {
    this.cadFloorEnabled = !this.cadFloorEnabled;
    if (this.cadFloorMesh) {
      this.cadFloorMesh.visible = this.cadFloorEnabled;
    }
    return this.cadFloorEnabled;
  }

  toggleEvacuationPlan() {
    if (!this.evacPlan) return false;
    return this.evacPlan.toggleManual();
  }

  _buildCadFloorBlueprintOverlay(project, dim) {
    if (this.cadFloorMesh) {
      this.rootGroup.remove(this.cadFloorMesh);
      this.cadFloorMesh.geometry?.dispose();
      this.cadFloorMesh.material?.map?.dispose();
      this.cadFloorMesh.material?.dispose();
      this.cadFloorMesh = null;
    }

    const lx = Math.max(4, dim.lengthX || 40);
    const wy = Math.max(4, dim.widthY || 20);
    const cw = 2048;
    const ch = Math.max(768, Math.min(2048, Math.round((wy / lx) * 2048)));

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');

    // Fondo pergamino técnico CAD translúcido de alto contraste sobre hormigón
    ctx.fillStyle = 'rgba(248, 250, 252, 0.90)';
    ctx.fillRect(0, 0, cw, ch);

    const pad = 64;
    const drawW = cw - pad * 2;
    const drawH = ch - pad * 2;
    const toX = (mx) => pad + (mx / lx) * drawW;
    const toY = (my) => pad + (my / wy) * drawH;

    // Rejilla métrica CAD cada 1 m y ejes cada 5 m
    ctx.lineWidth = 1;
    for (let x = 0; x <= lx + 0.01; x += 1) {
      const px = toX(x);
      ctx.strokeStyle = (Math.round(x) % 5 === 0) ? 'rgba(100, 116, 139, 0.42)' : 'rgba(148, 163, 184, 0.22)';
      ctx.beginPath(); ctx.moveTo(px, pad); ctx.lineTo(px, pad + drawH); ctx.stroke();
      if (Math.round(x) % 5 === 0) {
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 20px monospace';
        ctx.fillText(`${Math.round(x)}m`, px - 14, pad - 16);
      }
    }
    for (let y = 0; y <= wy + 0.01; y += 1) {
      const py = toY(y);
      ctx.strokeStyle = (Math.round(y) % 5 === 0) ? 'rgba(100, 116, 139, 0.42)' : 'rgba(148, 163, 184, 0.22)';
      ctx.beginPath(); ctx.moveTo(pad, py); ctx.lineTo(pad + drawW, py); ctx.stroke();
      if (Math.round(y) % 5 === 0) {
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 20px monospace';
        ctx.fillText(`${Math.round(y)}m`, 8, py + 7);
      }
    }

    if (project.cadVectorPlan?.segs?.length > 0) {
      // Dibujar entidades vectoriales reales del plano .DXF importado a escala 1:1!
      for (const s of project.cadVectorPlan.segs) {
        const isPci = /roci|pci|spk|pipe|tub|bie/i.test(s.layer || '');
        const isRack = /rack|estan/i.test(s.layer || '');
        ctx.strokeStyle = isPci ? '#dc2626' : (isRack ? '#d97706' : '#0f172a');
        ctx.lineWidth = isPci ? 3.2 : (isRack ? 2.4 : 2.8);
        ctx.beginPath();
        ctx.moveTo(toX(s.x1), toY(s.y1));
        ctx.lineTo(toX(s.x2), toY(s.y2));
        ctx.stroke();
      }
      for (const c of (project.cadVectorPlan.circles || [])) {
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(toX(c.cx), toY(c.cy), Math.max(5, (c.r / lx) * drawW), 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      // Plano arquitectónico CAD generado a escala 1:1 de la nave activa (muros, altillo, estanterías y proyección red)
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 5;
      ctx.strokeRect(toX(0), toY(0), drawW, drawH);

      // Marcar en el calco CAD 1:1 los huecos reales de puertas de evacuación con símbolo verde UNE 23034
      const markCadDoor = (mx, my, spanM, horizontal) => {
        ctx.save();
        ctx.fillStyle = 'rgba(248, 250, 252, 1.0)';
        if (horizontal) {
          const px1 = toX(mx - spanM * 0.5), px2 = toX(mx + spanM * 0.5), py = toY(my);
          ctx.fillRect(px1, py - 8, px2 - px1, 16);
          ctx.strokeStyle = '#059669';
          ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(px1, py - 7); ctx.lineTo(px1, py + 7); ctx.moveTo(px2, py - 7); ctx.lineTo(px2, py + 7); ctx.stroke();
        } else {
          const py1 = toY(my - spanM * 0.5), py2 = toY(my + spanM * 0.5), px = toX(mx);
          ctx.fillRect(px - 8, py1, 16, py2 - py1);
          ctx.strokeStyle = '#059669';
          ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(px - 7, py1); ctx.lineTo(px + 7, py1); ctx.moveTo(px - 7, py2); ctx.lineTo(px + 7, py2); ctx.stroke();
        }
        ctx.restore();
      };
      if (project.sceneTemplate === 'nave12') {
        markCadDoor(38.95, 0.0, 1.40, true);
        markCadDoor(0.0, 9.95, 1.50, false);
        markCadDoor(49.5, 9.95, 2.15, false);
      } else if (project.sceneTemplate === 'oficinas_pl4') {
        markCadDoor(18.60, 1.60, 1.32, false);
        markCadDoor(0.0, 1.55, 1.22, false);
      } else if (project.sceneTemplate !== 'camiones') {
        const azCad = computeCustomWarehouseAisleZ(project);
        markCadDoor(0.0, azCad, 1.50, false);
        markCadDoor(lx, azCad, 1.50, false);
      }

      if (project.sceneTemplate === 'nave12') {
        // Huella Bajo Altillo R-60 (X = 39.5 .. 49.5 m)
        ctx.fillStyle = 'rgba(14, 116, 144, 0.12)';
        ctx.fillRect(toX(39.5), toY(0), toX(49.5) - toX(39.5), drawH);
        ctx.strokeStyle = '#0369a1';
        ctx.lineWidth = 3.5;
        ctx.strokeRect(toX(39.5), toY(0), toX(49.5) - toX(39.5), drawH);
        ctx.fillStyle = '#0369a1';
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText('SECTOR BAJO ALTILLO R-60 (VESTUARIOS · 21 ROCIADORES K=80)', toX(40.1), toY(10.0));
      }

      // Proyección en planta de tuberías y posición de emisores acotados
      const nodeMap = new Map((project.network?.nodes || []).map(n => [String(n.id), n]));
      for (const p of (project.network?.pipes || [])) {
        const u = nodeMap.get(String(p.u)), v = nodeMap.get(String(p.v));
        if (!u || !v) continue;
        ctx.strokeStyle = p.dn >= 80 ? 'rgba(185, 28, 28, 0.78)' : 'rgba(37, 99, 235, 0.65)';
        ctx.lineWidth = p.dn >= 80 ? 3.5 : 2.0;
        ctx.beginPath();
        ctx.moveTo(toX(u.x), toY(u.y));
        ctx.lineTo(toX(v.x), toY(v.y));
        ctx.stroke();
      }
      for (const n of (project.network?.nodes || [])) {
        if (!n.isEmitter) continue;
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(toX(n.x), toY(n.y), 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#003f2d';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(`CALCO CAD PLANTA 1:1 — ${project.name || 'INSTALACIÓN PCI'} (${lx} m × ${wy} m)`, pad, ch - 18);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.needsUpdate = true;

    // Si el usuario subió una imagen PNG/JPG de plano en sesión local, superponerla 1:1
    if (project.cadFloorDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, cw, ch);
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, pad, pad, drawW, drawH);
        ctx.strokeStyle = '#003f2d';
        ctx.lineWidth = 4;
        ctx.strokeRect(pad, pad, drawW, drawH);
        tex.needsUpdate = true;
      };
      img.src = project.cadFloorDataUrl;
    }

    const planeGeo = new THREE.PlaneGeometry(lx * (cw / drawW), wy * (ch / drawH));
    planeGeo.rotateX(-Math.PI / 2);
    const planeMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.90,
      depthWrite: false
    });

    // Activar automáticamente cuando viene un plano .DXF o imagen de calco recién importado
    if (project.cadFloorDataUrl || (project.isUserSaved && project.cadVectorPlan?.segs?.length > 12)) {
      this.cadFloorEnabled = true;
    }

    this.cadFloorMesh = new THREE.Mesh(planeGeo, planeMat);
    this.cadFloorMesh.position.set(lx * 0.5, 0.022, wy * 0.5);
    this.cadFloorMesh.visible = this.cadFloorEnabled;
    this.rootGroup.add(this.cadFloorMesh);
  }

  toggleCampusSurroundings() {
    if (!this.campus3D) return false;
    this.campus3D.enabled = !this.campus3D.enabled;
    this._syncAtmosphereToCampus();
    return this.campus3D.enabled;
  }

  setFirstPersonMode(mode = 'off') {
    if (!this.fpCamera) return 'off';
    this.fpCamera.setMode(mode, this.project, this.actors);
    return this.fpCamera.mode;
  }

  _syncAtmosphereToCampus() {
    const showCampus = !!(this.campus3D && this.campus3D.enabled);
    const isLightTheme = typeof document !== 'undefined' && !document.body.classList.contains('v2-dark-theme') && document.body.classList.contains('v2-light-theme');
    if (this.campus3D) {
      this.campus3D.group.visible = showCampus;
    }
    if (this.cadYardGroup) {
      this.cadYardGroup.visible = !showCampus;
    }
    if (isLightTheme) {
      if (showCampus) {
        this.scene.background.setHex(0xd6e4f2);
        this.scene.fog.color.setHex(0xdce8f5);
        this.scene.fog.density = 0.00075;
      } else {
        this.scene.background.setHex(0xe2e8f0);
        this.scene.fog.color.setHex(0xe2e8f0);
        this.scene.fog.density = 0.0028;
      }
    } else if (showCampus) {
      this.scene.background.setHex(0x243447);
      this.scene.fog.color.setHex(0x2b3e54);
      this.scene.fog.density = 0.00085;
    } else {
      this.scene.background.setHex(0x0f172a);
      this.scene.fog.color.setHex(0x0f172a);
      this.scene.fog.density = 0.0042;
    }
  }

  loadProject(project) {
    this.clearScene();
    this.project = project;
    const dim = project.dimensions || { lengthX: 30, widthY: 18, eaveZ: 6, ridgeZ: 7.5 };

    this._buildIndustrialYardAndRoad(project, dim);
    if (this.campus3D) {
      this.campus3D.buildForProject(project, this.renderer, (key, title, sub, pos, variant) =>
        this.addCallout(key, title, sub, pos, variant)
      );
    }
    this._syncAtmosphereToCampus();

    if (project.sceneTemplate === 'nave12') {
      this._buildNave12BIM(project, dim);
    } else if (project.sceneTemplate === 'camiones') {
      this._buildCamionesBIM(project, dim);
    } else if (project.sceneTemplate === 'oficinas_pl4') {
      this._buildOficinasPlanta4BIM(project, dim);
    } else {
      this._buildAutoWarehouseBIM(project, dim);
    }

    const supNode = project.network.nodes.find(n => String(n.id) === String(project.network.supplyNodeId)) || project.network.nodes[0];
    this._buildPumpRoomBIM(project, supNode);
    this._buildPipeNetworkBIM(project);

    if (this.biesHydrants) {
      this.biesHydrants.buildForProject(project);
    }
    if (this.evacPlan) {
      this.evacPlan.buildForProject(project);
    }
    this._buildCadFloorBlueprintOverlay(project, dim);

    this.thermalOverlay.configureForProject(project);
    this.actors.populateForProject(project, this.interactiveRackSlots || []);
    for (const op of this.actors.operators) {
      if (op.rig?.group) this.inspectTargets.push(op.rig.group);
    }
    for (const fk of this.actors.forklifts) {
      if (fk.rig?.group) this.inspectTargets.push(fk.rig.group);
    }

    this.fireCallouts = [];
    for (let k = 0; k < 6; k++) {
      const fc = this.addCallout(`fire_${k}`, `Foco #${k + 1}`, 'En espera', new THREE.Vector3(0, 3, 0), 'fire');
      fc.visible = false;
      this.fireCallouts.push(fc);
    }

    this.resetCamera();
  }

  resetCamera() {
    this.setCameraPreset('overview');
  }

  focusOnActor(actorIndex, adjustZoom = true) {
    const op = this.actors?.operators?.[actorIndex];
    if (!op?.rig?.group) return;
    if (this.fpCamera && this.fpCamera.mode !== 'off') return;
    const p = op.rig.group.position;
    const newTarget = new THREE.Vector3(p.x, p.y + 1.15, p.z);
    const offset = this.camera.position.clone().sub(this.controls.target);
    if (adjustZoom) {
      const horizDist = Math.hypot(offset.x, offset.z);
      if (horizDist > 24 || horizDist < 4.5) {
        const scale = (horizDist > 24 ? 16.5 : 8.5) / Math.max(0.5, horizDist);
        offset.x *= scale;
        offset.z *= scale;
        offset.y = Math.max(4.8, Math.min(13.5, offset.y * scale));
      }
    }
    this.controls.target.copy(newTarget);
    this.camera.position.copy(newTarget).add(offset);
    this.controls.update();
  }

  setCameraPreset(preset = 'overview') {
    if (!this.project) return;
    const dim = this.project.dimensions;
    if (this.project.sceneTemplate === 'camiones') {
      if (preset === 'campus') {
        // Google Earth 3D bird's-eye panorama over Complejo Industrial 3D
        this.controls.target.set(-8.0, 4.0, 14.0);
        this.camera.position.set(28.0, 108.0, -132.0);
      } else if (preset === 'pumps') {
        this.controls.target.set(17.5, 1.6, 6.8);
        this.camera.position.set(15.5, 6.2, -3.5);
      } else {
        this.controls.target.set(4.5, 1.55, 1.0);
        this.camera.position.set(13.2, 6.8, -10.4);
      }
    } else if (this.project.sceneTemplate === 'nave12') {
      if (preset === 'campus') {
        // Google Earth 3D bird's-eye panorama over Complejo Industrial 3D
        this.controls.target.set(36.0, 4.0, 46.0);
        this.camera.position.set(130.0, 108.0, -76.0);
      } else if (preset === 'altillo') {
        // Eye-level cutaway view directly into Bajo Altillo (21 rociadores colgantes K-80 a 2,70 m)
        this.controls.target.set(43.8, 2.25, 9.8);
        this.camera.position.set(44.2, 2.35, -6.8);
      } else if (preset === 'pumps') {
        this.controls.target.set(46.8, 1.6, -6.2);
        this.camera.position.set(43.2, 5.8, -16.0);
      } else {
        this.controls.target.set(25.5, 3.2, 9.5);
        this.camera.position.set(37.5, 17.8, -24.0);
      }
    } else if (this.project.sceneTemplate === 'oficinas_pl4') {
      if (preset === 'altillo') {
        // Vista interior a cota de ojos humanos mostrando malla espacial blanca, luminarias lineales, puestos y rociadores K-80
        this.controls.target.set(14.2, 3.35, 6.2);
        this.camera.position.set(6.85, 2.05, 0.85);
      } else if (preset === 'pumps') {
        this.controls.target.set(28.5, 1.6, -4.5);
        this.camera.position.set(24.5, 5.4, -13.2);
      } else {
        this.controls.target.set(12.2, 2.75, 4.4);
        this.camera.position.set(26.2, 12.8, -13.6);
      }
    } else {
      const cx = dim.lengthX * 0.5, cz = dim.widthY * 0.5;
      const span = Math.max(dim.lengthX, dim.widthY);
      this.controls.target.set(cx, dim.eaveZ * 0.45, cz);
      this.camera.position.set(cx + span * 0.52, span * 0.55, -span * 0.65);
    }
    this.controls.update();
  }

  /**
   * Helper: Build a real HEB / IPE wide-flange steel column or beam
   */
  _createIBeamVertical(height, width = 0.24, depth = 0.24) {
    const grp = new THREE.Group();
    const flThick = 0.022, webThick = 0.015;
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(width, height, flThick), this.mats.structuralSteel);
    f1.position.z = -depth * 0.5 + flThick * 0.5;
    f1.castShadow = true;
    grp.add(f1);

    const f2 = f1.clone();
    f2.position.z = depth * 0.5 - flThick * 0.5;
    grp.add(f2);

    const web = new THREE.Mesh(new THREE.BoxGeometry(webThick, height, depth - flThick * 2), this.mats.structuralSteel);
    web.castShadow = true;
    grp.add(web);

    // Concrete plinth & bolted baseplate
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.03, depth + 0.12), this.mats.galvanizedSteel);
    basePlate.position.y = -height * 0.5 + 0.015;
    grp.add(basePlate);
    return grp;
  }

  _buildIndustrialYardAndRoad(project, dim) {
    this.cadYardGroup = new THREE.Group();
    this.rootGroup.add(this.cadYardGroup);

    // Dark asphalt industrial site ground with subtle grid reference
    this.asphaltTex.repeat.set(36, 36);
    const siteGround = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ map: this.asphaltTex, roughness: 0.90, metalness: 0.05 })
    );
    siteGround.rotation.x = -Math.PI / 2;
    siteGround.position.set(dim.lengthX * 0.5, -0.14, dim.widthY * 0.5);
    siteGround.receiveShadow = true;
    this.cadYardGroup.add(siteGround);
    this.pickTargets.push(siteGround);

    // Subtle CAD world reference grid outside the building
    const grid = new THREE.GridHelper(180, 90, 0x334155, 0x1e293b);
    grid.position.set(dim.lengthX * 0.5, -0.13, dim.widthY * 0.5);
    this.cadYardGroup.add(grid);

    // Concrete curb along access road (kept well clear of pump room & tanker bay)
    const roadZ = project.sceneTemplate === 'camiones' ? -7.4 : -12.2;
    const roadLen = Math.max(56, dim.lengthX + 32);
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(roadLen, 0.18, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.82 })
    );
    curb.position.set(dim.lengthX * 0.5, -0.04, roadZ + 3.1);
    curb.receiveShadow = true;
    this.cadYardGroup.add(curb);

    // Thermoplastic road lane markings
    const markMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 });
    for (let x = -10; x < dim.lengthX + 12; x += 4.2) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.01, 0.14), markMat);
      m.position.set(x, -0.13, roadZ);
      this.cadYardGroup.add(m);
    }
  }

  /**
   * Detailed UNE 23500 Fire Pump Room & Bolted Sectional Break Tank (Zero cartoon elements!)
   */
  _buildPumpRoomBIM(project, supNode) {
    // Place Central Pump Station & Twin 300 m³ Tanks cleanly outside active bays (ZERO overlap with ADR tanker!)
    let sx, sy, sz;
    if (project.sceneTemplate === 'camiones') {
      sx = 21.4;
      sy = 0;
      sz = 6.8;
    } else if (project.sceneTemplate === 'nave12') {
      // Situada al Este de la puerta Sur (X=38,95 m) para dejar 100% despejada la vía exterior hacia P.E.-1 SUR
      sx = 50.0;
      sy = 0;
      sz = -6.4;
    } else if (project.sceneTemplate === 'oficinas_pl4') {
      sx = 31.2;
      sy = 0;
      sz = -7.6;
    } else {
      sx = supNode.x + 3.0;
      sy = Math.min(0, supNode.z);
      sz = Math.min(-5.8, supNode.y - 4.5);
    }

    const pr = new THREE.Group();
    pr.position.set(sx, sy, sz);
    this.rootGroup.add(pr);

    // Conducción enterrada de impulsión general (con collarines verticales emergentes) para no obstaculizar viales ni salidas peatonales
    const pDropTop = new THREE.Vector3(sx + 0.45, 0.36, sz + 0.35);
    const pDropBot = new THREE.Vector3(sx + 0.45, -0.06, sz + 0.35);
    const pEnd = cypeToThree(supNode.x, supNode.y, Math.max(0.05, supNode.z));
    const pEndBot = new THREE.Vector3(pEnd.x, -0.06, pEnd.z);
    for (const [a, b] of [[pDropTop, pDropBot], [pEndBot, pEnd]]) {
      const df = new THREE.Vector3().subVectors(b, a);
      if (df.length() > 0.05) {
        const feedMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, df.length(), 12), this.mats.ral3000Pipe);
        feedMesh.position.copy(a).addScaledVector(df, 0.5);
        feedMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), df.clone().normalize());
        this.rootGroup.add(feedMesh);
      }
    }

    // Troweled concrete machine-room slab sized for 2 × 300 m³ tanks + UNE 23500 pump house
    const slabMat = new THREE.MeshStandardMaterial({
      map: this.concreteMaps.map,
      roughnessMap: this.concreteMaps.roughnessMap,
      roughness: 0.75
    });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.24, 4.8), slabMat);
    slab.position.set(-3.1, -0.12, 0);
    slab.receiveShadow = true;
    pr.add(slab);

    // Structural steel frame of cutaway pump house
    for (const [cx, cz] of [[-2.4, -2.2], [-2.4, 2.2], [3.1, -2.2], [3.1, 2.2]]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.3, 0.14), this.mats.structuralSteel);
      col.position.set(cx, 1.65, cz);
      col.castShadow = true;
      pr.add(col);
    }

    // 1. TWO TWIN 300 m³ Bolted Galvanized Aerial Tanks = 600 m³ Total (Reserva Central 600 m³)
    this.tankWaterMeshes = [];
    for (const tx of [-7.4, -4.1]) {
      const tankGroup = new THREE.Group();
      tankGroup.position.set(tx, 0, 0.1);
      pr.add(tankGroup);

      const shellBack = new THREE.Mesh(
        new THREE.CylinderGeometry(1.48, 1.48, 3.45, 30, 1, false, 0.42, Math.PI * 1.35),
        this.mats.galvanizedSteel
      );
      shellBack.position.y = 1.725;
      shellBack.castShadow = true;
      tankGroup.add(shellBack);

      const shellGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(1.47, 1.47, 3.45, 22, 1, true, -Math.PI * 0.23, Math.PI * 0.65),
        new THREE.MeshPhysicalMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.18, roughness: 0.08, metalness: 0.1, depthWrite: false })
      );
      shellGlass.position.y = 1.725;
      tankGroup.add(shellGlass);

      for (const ry of [0.15, 1.15, 2.25, 3.38]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.50, 0.025, 8, 32), this.mats.structuralSteel);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = ry;
        tankGroup.add(ring);
      }

      // Vertical inspection ladder
      const railL = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 3.55, 8), this.mats.galvanizedSteel);
      railL.position.set(-1.56, 1.78, -0.20);
      tankGroup.add(railL);
      const railR = railL.clone();
      railR.position.z = 0.20;
      tankGroup.add(railR);
      for (let rungY = 0.35; rungY <= 3.35; rungY += 0.34) {
        const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.40, 8), this.mats.galvanizedSteel);
        rung.rotation.x = Math.PI / 2;
        rung.position.set(-1.56, rungY, 0);
        tankGroup.add(rung);
      }

      const waterGeo = new THREE.CylinderGeometry(1.43, 1.43, 3.25, 28);
      waterGeo.translate(0, 1.625, 0);
      const wMesh = new THREE.Mesh(
        waterGeo,
        new THREE.MeshPhysicalMaterial({
          color: 0x0369a1,
          roughness: 0.08,
          metalness: 0.12,
          transparent: true,
          opacity: 0.86
        })
      );
      wMesh.position.y = 0.04;
      tankGroup.add(wMesh);
      this.tankWaterMeshes.push(wMesh);
    }

    // Interconnecting DN 150 balance pipe between the 2 × 300 m³ tanks
    const eqPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 3.6, 14), this.mats.ral3000Pipe);
    eqPipe.rotation.z = Math.PI / 2;
    eqPipe.position.set(-5.75, 0.42, 0.92);
    pr.add(eqPipe);

    // 2. Flanged Suction Header + OS&Y Gate Valve + Y-Strainer (Filtro en Y)
    const sucHeader = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 4.6, 16), this.mats.ral3000Pipe);
    sucHeader.rotation.z = Math.PI / 2;
    sucHeader.position.set(-0.35, 0.42, 0.92);
    sucHeader.castShadow = true;
    pr.add(sucHeader);

    // Bolted flanges & OS&Y handwheel on suction
    for (const fx of [-2.4, -1.5, 0.2, 1.6]) {
      const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.035, 16), this.mats.castIronDark);
      fl.rotation.z = Math.PI / 2;
      fl.position.set(fx, 0.42, 0.92);
      pr.add(fl);
    }
    const osyWheel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 8, 18), this.mats.ral3000Pipe);
    osyWheel.position.set(-2.2, 0.78, 0.92);
    pr.add(osyWheel);

    this.strainerMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.48, 14), this.mats.castIronDark);
    this.strainerMesh.rotation.z = -Math.PI / 4;
    this.strainerMesh.position.set(-1.85, 0.28, 0.92);
    pr.add(this.strainerMesh);

    // 3. Vertical Multistage Jockey Pump + Hydropneumatic Vessel
    const jPump = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 1.05, 16), this.mats.jockeyTeal);
    jPump.position.set(-1.25, 0.56, -0.25);
    jPump.castShadow = true;
    pr.add(jPump);
    const hydroVessel = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.85, 18), this.mats.ral3000Pipe);
    hydroVessel.position.set(-1.72, 0.52, -0.45);
    hydroVessel.castShadow = true;
    pr.add(hydroVessel);

    // 4. Horizontal End-Suction Main Electric Pump + Finned Motor + UNE 23500 Control Cabinet
    const eBase = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 0.74), this.mats.castIronDark);
    eBase.position.set(0.18, 0.07, -0.25);
    pr.add(eBase);
    const eVolute = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 22), this.mats.ral3000Pipe);
    eVolute.rotation.z = Math.PI / 2;
    eVolute.position.set(-0.22, 0.48, -0.25);
    eVolute.castShadow = true;
    pr.add(eVolute);
    const eCoupling = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 14), this.mats.dieselYellow);
    eCoupling.rotation.z = Math.PI / 2;
    eCoupling.position.set(0.05, 0.46, -0.25);
    pr.add(eCoupling);
    const eMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.66, 20), this.mats.motorBlue);
    eMotor.rotation.z = Math.PI / 2;
    eMotor.position.set(0.48, 0.46, -0.25);
    eMotor.castShadow = true;
    pr.add(eMotor);

    // Electrical Control Panel Cabinet (Cuadro UNE 23500)
    const eCabinet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.55, 0.32), this.mats.ral3000Pipe);
    eCabinet.position.set(0.18, 0.92, 1.65);
    eCabinet.castShadow = true;
    pr.add(eCabinet);

    // 5. Turbocharged Standby Diesel Engine Pump + Radiator + Fuel Day-Tank + Muffler Stack
    const dBase = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.16, 0.82), this.mats.castIronDark);
    dBase.position.set(1.98, 0.08, -0.25);
    pr.add(dBase);
    const dVolute = eVolute.clone();
    dVolute.position.set(1.38, 0.50, -0.25);
    pr.add(dVolute);
    const dBlock = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.66, 0.52), this.mats.dieselYellow);
    dBlock.position.set(2.05, 0.52, -0.25);
    dBlock.castShadow = true;
    pr.add(dBlock);
    const dRad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.76, 0.62), this.mats.castIronDark);
    dRad.position.set(2.58, 0.56, -0.25);
    pr.add(dRad);
    // Horizontal muffler + vertical stainless exhaust pipe
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.68, 14), this.mats.galvanizedSteel);
    muffler.rotation.z = Math.PI / 2;
    muffler.position.set(2.08, 1.02, -0.25);
    pr.add(muffler);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.85, 12), this.mats.stainlessInox);
    stack.position.set(2.36, 1.92, -0.25);
    pr.add(stack);
    // Diesel Fuel Day-Tank on stand
    const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.05, 18), this.mats.ral3000Pipe);
    fuelTank.rotation.z = Math.PI / 2;
    fuelTank.position.set(2.05, 1.35, 1.55);
    fuelTank.castShadow = true;
    pr.add(fuelTank);

    // Discharge Collector Header with vertical risers from all 3 pumps
    const disHeader = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 3.8, 16), this.mats.ral3000Pipe);
    disHeader.rotation.z = Math.PI / 2;
    disHeader.position.set(0.45, 1.35, 0.35);
    disHeader.castShadow = true;
    pr.add(disHeader);
    for (const rx of [-1.25, -0.22, 1.38]) {
      const rPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.90, 12), this.mats.ral3000Pipe);
      rPipe.position.set(rx, 0.92, 0.05);
      pr.add(rPipe);
    }

    // Estación de Alarma para Tubería Mojada DN 150 (UNE-EN 12259-2 + Tamper + Cámara Retardo + Gong EN 12259-4 + Notifier M710E)
    if (project.systemType !== 'deluge') {
      this.wetAlarmStation = buildWetAlarmStationDN150_3D();
      if (project.sceneTemplate === 'nave12') {
        this.wetAlarmStation.position.set(37.45, 0, -0.55);
      } else {
        this.wetAlarmStation.position.set(supNode.x, 0, supNode.y);
      }
      this.rootGroup.add(this.wetAlarmStation);
    }

    // Equipment Callout Badges (Reserva Central 600 m³)
    const bw = new THREE.Vector3(sx, sy, sz);
    this.addCallout('tank', 'Reserva PCI (2×300 m³)', `100% · ${project.pumpDefault.tankVolumeM3} m³`, bw.clone().add(new THREE.Vector3(-5.7, 3.72, 0.1)), 'dark');
    this.addCallout('strainer', 'Filtro Aspiración', 'NPSHa OK', bw.clone().add(new THREE.Vector3(-1.85, 1.05, 0.92)), 'dark');
    this.addCallout('jockey', 'Jockey SILEN-07/400T2', 'Presurizando ≥6 bar', bw.clone().add(new THREE.Vector3(-1.25, 1.58, -0.25)), 'teal');
    this.addCallout('electric', 'Eléctrica IN-125/250B2', '300 m³/h @ 90 m', bw.clone().add(new THREE.Vector3(0.18, 1.55, -0.25)), 'blue');
    this.addCallout('diesel', 'Diésel IN-125/250B2', 'Reserva Auto 90 m', bw.clone().add(new THREE.Vector3(2.05, 1.85, -0.25)), 'amber');
    this.addCallout(
      'valve',
      project.systemType === 'deluge' ? 'Diluvio INBAL 799D03 DN100' : 'Puesto Húmedo EN 12259-2 + M710E',
      project.systemType === 'deluge' ? 'Wafer Axial + Trim AISI 316 + Solenoide ATEX' : 'Tamper + Cámara Retardo + Gong EN 12259-4',
      cypeToThree(supNode.x, supNode.y + 0.6, supNode.z + 2.05),
      'dark'
    );
  }

  _buildEmergencyExitDoor3D(opts = {}) {
    const {
      x = 0,
      y = 0,
      z = 0,
      rotY = 0,
      width = 1.40,
      height = 2.30,
      doubleLeaf = false,
      glassDoor = false,
      doorHex = 0x065f46,
      frameHex = 0x1e293b,
      showApron = true
    } = opts;

    const dGrp = new THREE.Group();
    dGrp.position.set(x, y, z);
    dGrp.rotation.y = rotY;
    this.rootGroup.add(dGrp);

    const frameMat = new THREE.MeshStandardMaterial({ color: frameHex, metalness: 0.52, roughness: 0.36 });
    const doorMat = glassDoor
      ? new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.16, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ color: doorHex, metalness: 0.34, roughness: 0.38 });
    const liteGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.52,
      roughness: 0.08,
      metalness: 0.15
    });
    const panicBarMat = this.mats.stainlessInox;
    const panicRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.25 });

    if (showApron) {
      const apron = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.56, 0.036, 1.25),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.80, metalness: 0.05 })
      );
      apron.position.set(0, 0.004, 0.64);
      apron.receiveShadow = true;
      dGrp.add(apron);

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.46, 0.040, 0.10),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 })
      );
      strip.position.set(0, 0.006, 1.20);
      dGrp.add(strip);
    }

    const jambW = 0.075;
    const jambD = 0.26;
    for (const side of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, height + jambW, jambD), frameMat);
      jamb.position.set(side * (width * 0.5 - jambW * 0.5), (height + jambW) * 0.5, 0);
      jamb.castShadow = true;
      dGrp.add(jamb);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, jambW * 1.2, jambD + 0.02), frameMat);
    lintel.position.set(0, height + jambW * 0.6, 0);
    lintel.castShadow = true;
    dGrp.add(lintel);

    const clearW = width - jambW * 2;
    const leafH = height - 0.02;
    const leafThick = 0.052;

    const buildLeaf = (leafW, hingeSide) => {
      const pivot = new THREE.Group();
      pivot.position.set(hingeSide * (clearW * 0.5), 0, 0.035);
      const cx = -hingeSide * (leafW * 0.5);

      const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.012, leafH, leafThick), doorMat);
      panel.position.set(cx, leafH * 0.5 + 0.015, 0);
      panel.castShadow = true;
      pivot.add(panel);

      if (glassDoor) {
        for (const sx of [-1, 1]) {
          const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, leafH, leafThick + 0.008), frameMat);
          st.position.set(cx + sx * (leafW * 0.5 - 0.03), leafH * 0.5 + 0.015, 0);
          pivot.add(st);
        }
      } else {
        const liteW = Math.min(0.22, leafW * 0.26);
        const lite = new THREE.Mesh(new THREE.BoxGeometry(liteW, 0.72, leafThick + 0.010), liteGlassMat);
        lite.position.set(cx - hingeSide * (leafW * 0.14), 1.52, 0);
        pivot.add(lite);
      }

      const barLen = Math.max(0.32, leafW * 0.78);
      const pushBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, barLen, 10), panicBarMat);
      pushBar.rotation.z = Math.PI * 0.5;
      pushBar.position.set(cx, 1.02, -leafThick * 0.5 - 0.035);
      pivot.add(pushBar);

      for (const bx of [-barLen * 0.46, barLen * 0.46]) {
        const endCap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.045), panicRedMat);
        endCap.position.set(cx + bx, 1.02, -leafThick * 0.5 - 0.018);
        pivot.add(endCap);
      }

      const extHandle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.025, 0.045), panicBarMat);
      extHandle.position.set(cx - hingeSide * (leafW * 0.34), 1.03, leafThick * 0.5 + 0.024);
      pivot.add(extHandle);

      dGrp.add(pivot);
      return pivot;
    };

    const leaves = [];
    if (doubleLeaf) {
      const lw = clearW * 0.5;
      leaves.push({ pivot: buildLeaf(lw, -1), sign: -1 });
      leaves.push({ pivot: buildLeaf(lw, +1), sign: +1 });
    } else {
      leaves.push({ pivot: buildLeaf(clearW, -1), sign: -1 });
    }

    const doorEntry = { x, y, z, width, leaves, openAngle: 0, maxAngle: Math.PI * 0.47 };
    this.emergencyDoors.push(doorEntry);
    return doorEntry;
  }

  /**
   * High-Detail Structural & Logistics BIM for Industrial Nave 12
   */
  _buildNave12BIM(project, dim) {
    // 1. Troweled Concrete Slab with Expansion Joints
    const floorTex = this.concreteMaps.map.clone();
    floorTex.needsUpdate = true;
    floorTex.repeat.set(10, 4);
    const rTex = this.concreteMaps.roughnessMap.clone();
    rTex.needsUpdate = true;
    rTex.repeat.set(10, 4);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(dim.lengthX, 0.26, dim.widthY),
      new THREE.MeshStandardMaterial({ map: floorTex, roughnessMap: rTex, roughness: 0.72, metalness: 0.08 })
    );
    floor.position.set(dim.lengthX * 0.5, -0.13, dim.widthY * 0.5);
    floor.receiveShadow = true;
    this.rootGroup.add(floor);
    this.pickTargets.push(floor);

    // Industrial forklift aisle safety lines
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xd99b16, roughness: 0.5 });
    for (const yA of [3.25, 9.95, 16.65]) {
      const ln = new THREE.Mesh(new THREE.BoxGeometry(38.5, 0.008, 0.10), lineMat);
      ln.position.set(19.6, 0.005, yA);
      this.rootGroup.add(ln);
    }

    // 2. Corrugated Cladding Rear & Left Cutaway Walls
    const cladTex = this.claddingMaps.map.clone();
    cladTex.needsUpdate = true;
    cladTex.repeat.set(16, 2);
    const cladBump = this.claddingMaps.bumpMap.clone();
    cladBump.needsUpdate = true;
    cladBump.repeat.set(16, 2);

    const wallMat = new THREE.MeshStandardMaterial({
      map: cladTex,
      bumpMap: cladBump,
      bumpScale: 0.04,
      metalness: 0.45,
      roughness: 0.48
    });

    // Concrete dado wall (zocalo prefabricado H=1.8m) + upper corrugated metal cladding
    const dadoMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.82 });
    const northDado = new THREE.Mesh(new THREE.BoxGeometry(dim.lengthX, 1.8, 0.24), dadoMat);
    northDado.position.set(dim.lengthX * 0.5, 0.9, dim.widthY + 0.12);
    northDado.receiveShadow = true;
    this.rootGroup.add(northDado);

    const northClad = new THREE.Mesh(new THREE.BoxGeometry(dim.lengthX, dim.eaveZ - 1.8, 0.16), wallMat);
    northClad.position.set(dim.lengthX * 0.5, 1.8 + (dim.eaveZ - 1.8) * 0.5, dim.widthY + 0.10);
    northClad.receiveShadow = true;
    this.rootGroup.add(northClad);

    // Muro Oeste (X = 0,0 m) con hueco real Z = 9,20..10,70 m para Puerta de Emergencia Oeste (Z = 9,95 m)
    const wDoorZ1 = 9.20;
    const wDoorZ2 = 10.70;
    const wDoorH = 2.34;
    for (const [zA, zB] of [[0.0, wDoorZ1], [wDoorZ2, dim.widthY]]) {
      const segLen = zB - zA;
      const segMid = 0.5 * (zA + zB);
      const wDadoSeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.8, segLen), dadoMat);
      wDadoSeg.position.set(-0.12, 0.9, segMid);
      wDadoSeg.receiveShadow = true;
      this.rootGroup.add(wDadoSeg);

      const wCladSeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, dim.eaveZ - 1.8, segLen), wallMat);
      wCladSeg.position.set(-0.10, 1.8 + (dim.eaveZ - 1.8) * 0.5, segMid);
      wCladSeg.receiveShadow = true;
      this.rootGroup.add(wCladSeg);
    }
    const westDoorHeader = new THREE.Mesh(new THREE.BoxGeometry(0.16, dim.eaveZ - wDoorH, wDoorZ2 - wDoorZ1), wallMat);
    westDoorHeader.position.set(-0.10, wDoorH + (dim.eaveZ - wDoorH) * 0.5, 0.5 * (wDoorZ1 + wDoorZ2));
    this.rootGroup.add(westDoorHeader);

    this._buildEmergencyExitDoor3D({
      x: -0.06,
      z: 9.95,
      rotY: -Math.PI * 0.5,
      width: 1.50,
      height: 2.30,
      doubleLeaf: false
    });

    // Zócalo perimetral Fachada Sur (Z = 0,0 m) interrumpido en Puerta Principal Sur (X = 38,25..39,65 m)
    const sDoorX1 = 38.25;
    const sDoorX2 = 39.65;
    for (const [xA, xB] of [[0.25, sDoorX1], [sDoorX2, dim.lengthX]]) {
      const sCurb = new THREE.Mesh(new THREE.BoxGeometry(xB - xA, 0.26, 0.22), dadoMat);
      sCurb.position.set(0.5 * (xA + xB), 0.13, -0.08);
      sCurb.receiveShadow = true;
      this.rootGroup.add(sCurb);
    }
    this._buildEmergencyExitDoor3D({
      x: 38.95,
      z: -0.06,
      rotY: Math.PI,
      width: 1.40,
      height: 2.30,
      doubleLeaf: false
    });

    // 3. Precast Concrete Columns (Elementos portantes de hormigón, apdo. 8.1 Memoria v5) + Light Pitched Roof
    const concreteColMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78, metalness: 0.06 });
    const slopeLen = Math.hypot(dim.widthY * 0.5, dim.ridgeZ - dim.eaveZ);
    const pitch = Math.atan2(dim.ridgeZ - dim.eaveZ, dim.widthY * 0.5);

    for (let x = 0; x <= 40.01; x += 6.666) {
      for (const z of [0, dim.widthY]) {
        const pCol = new THREE.Mesh(new THREE.BoxGeometry(0.42, dim.eaveZ, 0.42), concreteColMat);
        pCol.position.set(x, dim.eaveZ * 0.5, z);
        pCol.castShadow = true;
        pCol.receiveShadow = true;
        this.rootGroup.add(pCol);
        // Precast corbel (ménsula superior de apoyo)
        const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.64), concreteColMat);
        corbel.position.set(x, dim.eaveZ - 0.22, z === 0 ? 0.12 : dim.widthY - 0.12);
        this.rootGroup.add(corbel);
      }
      // South & North Light Steel Roof Rafters
      const rafS = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, slopeLen), this.mats.structuralSteel);
      rafS.rotation.x = -pitch;
      rafS.position.set(x, 0.5 * (dim.eaveZ + dim.ridgeZ) + 0.14, dim.widthY * 0.25);
      rafS.castShadow = true;
      this.rootGroup.add(rafS);

      const rafN = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, slopeLen), this.mats.structuralSteel);
      rafN.rotation.x = pitch;
      rafN.position.set(x, 0.5 * (dim.eaveZ + dim.ridgeZ) + 0.14, dim.widthY * 0.75);
      rafN.castShadow = true;
      this.rootGroup.add(rafN);
    }

    // Roof Z-Purlins (correas longitudinales cada 2,5 m)
    for (const zFrac of [0.12, 0.25, 0.38, 0.50, 0.62, 0.75, 0.88]) {
      const zPos = zFrac * dim.widthY;
      const distMid = Math.abs(zPos - dim.widthY * 0.5) / (dim.widthY * 0.5);
      const yPos = dim.ridgeZ - distMid * (dim.ridgeZ - dim.eaveZ) + 0.28;
      const purlin = new THREE.Mesh(new THREE.BoxGeometry(40.2, 0.10, 0.08), this.mats.galvanizedSteel);
      purlin.position.set(20.0, yPos, zPos);
      this.rootGroup.add(purlin);
    }

    // Subtle Cutaway Translucent Roof Skylight Veil
    const roofGlass = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.11,
      roughness: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const rDeckS = new THREE.Mesh(new THREE.PlaneGeometry(40.0, slopeLen), roofGlass);
    rDeckS.rotation.x = Math.PI / 2 - pitch;
    rDeckS.position.set(20.0, 0.5 * (dim.eaveZ + dim.ridgeZ) + 0.34, dim.widthY * 0.25);
    this.rootGroup.add(rDeckS);
    const rDeckN = new THREE.Mesh(new THREE.PlaneGeometry(40.0, slopeLen), roofGlass);
    rDeckN.rotation.x = Math.PI / 2 + pitch;
    rDeckN.position.set(20.0, 0.5 * (dim.eaveZ + dim.ridgeZ) + 0.34, dim.widthY * 0.75);
    this.rootGroup.add(rDeckN);

    // 4. Detailed Industrial Pallet Racks ST4 (Memoria v5 pág. 12, 15 y 50: 2 simples laterales + 2 dobles centrales con pasillos amplios para los toros!)
    this._resetInstancedRackBatcher();
    this._buildDetailedRackRow(2.2, 36.8, 1.25, 1.05, 5.15, 3, 0);  // Estantería simple Sur (≤5,30 m)
    this._buildDetailedRackRow(2.2, 36.8, 6.45, 2.15, 5.50, 4, 1);  // Estantería doble central 1 (≤5,60 m)
    this._buildDetailedRackRow(2.2, 36.8, 13.55, 2.15, 5.50, 4, 2); // Estantería doble central 2 (≤5,60 m)
    this._buildDetailedRackRow(2.2, 36.8, 18.75, 1.05, 5.15, 3, 3); // Estantería simple Norte (≤5,30 m)

    // Auxiliary Callout Badges for Nave 12 (Capítulo 15 UNE-EN 12845: PV1, PV2, PP Test & Drain, 28 Venteos)
    this.addCallout('aux_pp', 'PP Test & Drain (DN32)', 'Conducido a calle + PV1 DN65', new THREE.Vector3(0.1, 1.65, 20.1), 'blue');
    this.addCallout('aux_pv2', 'Puesto Vaciado PV2', 'Ø 2½" (DN 65) Esq. Inf.', new THREE.Vector3(0.2, 1.85, -0.2), 'dark');
    this.addCallout('aux_pvalt', 'Vaciado Bajo Altillo', 'Ø 1½" (DN 40) Interior', new THREE.Vector3(47.4, 1.25, 19.8), 'dark');
    this.addCallout('aux_vents', '28 Venteos Ø 3/4" (DN20)', 'Purga aire en puntas cumbrera', new THREE.Vector3(20.0, 9.55, 9.8), 'teal');

    // 5. Compartmented R-60 Mezzanine (Altillo X = 40..49.5 m) — Translucent X-Ray Cutaway so all 21 K-80 Sprinklers below are 100% visible!
    const altSlabMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.19,
      roughness: 0.35,
      metalness: 0.05,
      depthWrite: false
    });
    const altSlab = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.22, dim.widthY), altSlabMat);
    altSlab.position.set(44.75, 2.92, dim.widthY * 0.5);
    this.rootGroup.add(altSlab);

    // Structural perimeter steel edge beams around the R-60 mezzanine slab so its 2.85 m geometry reads clearly
    const edgeBeamLong = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, dim.widthY), this.mats.structuralSteel);
    edgeBeamLong.position.set(40.0, 2.92, dim.widthY * 0.5);
    this.rootGroup.add(edgeBeamLong);
    const edgeBeamFront = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.24, 0.18), this.mats.structuralSteel);
    edgeBeamFront.position.set(44.75, 2.92, 0.09);
    this.rootGroup.add(edgeBeamFront);

    // Dedicated warm LED lighting inside Bajo Altillo so the 21 pendent K-80 heads & red bulbs shine clearly!
    const altLight1 = new THREE.PointLight(0xf8fafc, 1.35, 18, 1.2);
    altLight1.position.set(43.5, 2.55, 6.0);
    this.rootGroup.add(altLight1);
    const altLight2 = new THREE.PointLight(0xf8fafc, 1.35, 18, 1.2);
    altLight2.position.set(43.5, 2.55, 14.5);
    this.rootGroup.add(altLight2);

    // Support steel columns under mezzanine edge
    for (const z of [0.3, 6.6, 13.3, 19.7]) {
      const mCol = this._createIBeamVertical(2.74, 0.20, 0.20);
      mCol.position.set(40.15, 1.37, z);
      this.rootGroup.add(mCol);
    }

    // Upstairs R-60 fire-rated partition wall (semi-cutaway)
    const r60Wall = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 3.3, dim.widthY),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.32, roughness: 0.5, depthWrite: false })
    );
    r60Wall.position.set(40.1, 4.65, dim.widthY * 0.5);
    this.rootGroup.add(r60Wall);

    // Ground-level ST1 raw material Big-Bags & drums on wooden Euro-pallets under Altillo (altura ≤ 1,70 m)
    for (let x = 41.8; x <= 47.6; x += 2.9) {
      for (const z of [2.7, 5.7, 14.2, 17.2]) {
        this._queueIndustrialUnitLoad(x, 0, z, 1.35, 1.15, Math.round(x + z) % 3);
      }
    }

    const eDoorZ1 = 8.85;
    const eDoorZ2 = 11.05;
    for (const [zA, zB] of [[0.0, eDoorZ1], [eDoorZ2, dim.widthY]]) {
      const eCurb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.92, zB - zA), dadoMat);
      eCurb.position.set(dim.lengthX + 0.08, 0.46, 0.5 * (zA + zB));
      eCurb.receiveShadow = true;
      this.rootGroup.add(eCurb);
    }
    for (const zCol of [0.22, dim.widthY - 0.22]) {
      const eCol = this._createIBeamVertical(2.80, 0.20, 0.20);
      eCol.position.set(dim.lengthX, 1.40, zCol);
      this.rootGroup.add(eCol);
    }
    this._buildEmergencyExitDoor3D({
      x: dim.lengthX + 0.06,
      z: 9.95,
      rotY: Math.PI * 0.5,
      width: 2.15,
      height: 2.30,
      doubleLeaf: true
    });

    this._flushInstancedRackBatches();
    this.addCallout('altillo_r60', 'Altillo Sectorizado R-60 (Perlita)', '190 m² Vestuarios + Bajo Altillo 21×K80', new THREE.Vector3(44.8, 3.65, 10.0), 'dark');
  }

  _buildIndustrialForklift(fx, fz) {
    const fl = new THREE.Group();
    fl.position.set(fx, 0, fz);
    this.rootGroup.add(fl);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.72, 1.08), this.mats.dieselYellow);
    chassis.position.set(0, 0.52, 0);
    chassis.castShadow = true;
    fl.add(chassis);

    const counterWeight = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.78, 16), this.mats.castIronDark);
    counterWeight.position.set(0.75, 0.55, 0);
    fl.add(counterWeight);

    // Overhead ROPS safety cage
    for (const [cx, cz] of [[-0.55, -0.46], [-0.55, 0.46], [0.45, -0.46], [0.45, 0.46]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.25, 0.05), this.mats.castIronDark);
      post.position.set(cx, 1.48, cz);
      fl.add(post);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.05, 1.00), this.mats.castIronDark);
    roof.position.set(-0.05, 2.10, 0);
    fl.add(roof);

    // Dual hydraulic mast channels + forks
    for (const mz of [-0.34, 0.34]) {
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.85, 0.09), this.mats.structuralSteel);
      mast.position.set(-1.05, 1.45, mz);
      mast.castShadow = true;
      fl.add(mast);
      const fork = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.045, 0.11), this.mats.structuralSteel);
      fork.position.set(-1.62, 0.12, mz * 0.82);
      fl.add(fork);
    }

    const wGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.22, 18);
    wGeo.rotateX(Math.PI / 2);
    for (const [wx, wz] of [[-0.68, -0.48], [-0.68, 0.48], [0.68, -0.44], [0.68, 0.44]]) {
      const w = new THREE.Mesh(wGeo, this.mats.rubberTire);
      w.position.set(wx, 0.26, wz);
      fl.add(w);
    }
  }

  _placeIndustrialUnitLoad(cx, baseY, cz, wX, dZ, loadType) {
    // 1. Wooden Euro-Pallet base (deck + 3 stringer blocks)
    const palDeck = new THREE.Mesh(new THREE.BoxGeometry(wX, 0.035, dZ), this.mats.woodPallet);
    palDeck.position.set(cx, baseY + 0.125, cz);
    this.rootGroup.add(palDeck);
    for (const dx of [-wX * 0.42, 0, wX * 0.42]) {
      const runner = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.11, dZ), this.mats.woodPallet);
      runner.position.set(cx + dx, baseY + 0.055, cz);
      this.rootGroup.add(runner);
    }

    // 2. Cargo Type: 0 = FIBC White Big-Bag, 1 = 4x Blue 200L Chemical Drums, 2 = Shrink-wrapped Sacks
    if (loadType === 0) {
      const bag = new THREE.Mesh(new THREE.CylinderGeometry(wX * 0.44, wX * 0.48, 0.98, 12), this.mats.bigBagWhite);
      bag.rotation.y = Math.PI / 4;
      bag.position.set(cx, baseY + 0.63, cz);
      bag.castShadow = true;
      bag.receiveShadow = true;
      this.rootGroup.add(bag);
      this.pickTargets.push(bag);
    } else if (loadType === 1) {
      for (const ox of [-wX * 0.23, wX * 0.23]) {
        for (const oz of [-dZ * 0.23, dZ * 0.23]) {
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.88, 16), this.mats.hdpeBlueDrum);
          drum.position.set(cx + ox, baseY + 0.58, cz + oz);
          drum.castShadow = true;
          this.rootGroup.add(drum);
          this.pickTargets.push(drum);
        }
      }
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(wX * 0.90, 0.90, dZ * 0.88), this.mats.shrinkCardboard);
      box.position.set(cx, baseY + 0.59, cz);
      box.castShadow = true;
      box.receiveShadow = true;
      this.rootGroup.add(box);
      this.pickTargets.push(box);
    }
  }

  _resetInstancedRackBatcher() {
    this._instBatches = { post: [], brace: [], beam: [], pallet: [], bigBag: [], drum: [], box: [] };
  }

  _pushInst(list, px, py, pz, sx = 1, sy = 1, sz = 1, rotY = 0) {
    const d = this._dummyObj;
    d.position.set(px, py, pz);
    d.rotation.set(0, rotY, 0);
    d.scale.set(sx, sy, sz);
    d.updateMatrix();
    list.push(d.matrix.clone());
  }

  _queueIndustrialUnitLoad(cx, baseY, cz, wX, dZ, loadType) {
    this._pushInst(this._instBatches.pallet, cx, baseY + 0.07, cz, wX, 0.14, dZ, 0);
    if (loadType === 0) {
      this._pushInst(this._instBatches.bigBag, cx, baseY + 0.62, cz, wX * 0.45, 0.96, dZ * 0.45, Math.PI / 4);
    } else if (loadType === 1) {
      for (const ox of [-wX * 0.23, wX * 0.23]) {
        for (const oz of [-dZ * 0.23, dZ * 0.23]) {
          this._pushInst(this._instBatches.drum, cx + ox, baseY + 0.56, cz + oz, 1, 1, 1, 0);
        }
      }
    } else {
      this._pushInst(this._instBatches.box, cx, baseY + 0.58, cz, wX * 0.88, 0.88, dZ * 0.86, 0);
    }
  }

  _flushInstancedRackBatches() {
    if (!this._instBatches) return;
    const specs = [
      ['post',   new THREE.BoxGeometry(1, 1, 1),                   this.mats.rackBlue,        true],
      ['brace',  new THREE.BoxGeometry(1, 1, 1),                   this.mats.galvanizedSteel, false],
      ['beam',   new THREE.BoxGeometry(1, 1, 1),                   this.mats.rackOrange,      false],
      ['pallet', new THREE.BoxGeometry(1, 1, 1),                   this.mats.woodPallet,      false],
      ['bigBag', new THREE.CylinderGeometry(0.95, 1.05, 1, 8),     this.mats.bigBagWhite,     false],
      ['drum',   new THREE.CylinderGeometry(0.23, 0.23, 0.86, 10), this.mats.hdpeBlueDrum,    false],
      ['box',    new THREE.BoxGeometry(1, 1, 1),                   this.mats.shrinkCardboard, false]
    ];
    for (const [key, geo, mat, shadow] of specs) {
      const mats = this._instBatches[key];
      if (!mats || mats.length === 0) continue;
      const im = new THREE.InstancedMesh(geo, mat, mats.length);
      for (let i = 0; i < mats.length; i++) im.setMatrixAt(i, mats[i]);
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = shadow;
      im.receiveShadow = true;
      this.rootGroup.add(im);
    }
    this._instBatches = null;
  }

  _buildDetailedRackRow(xStart, xEnd, zCenter, depthZ, heightY, levels, seedOffset) {
    if (!this._instBatches) this._resetInstancedRackBatcher();
    if (!this.interactiveRackSlots) this.interactiveRackSlots = [];
    const bayLen = 2.88;
    let idx = seedOffset;
    let bayIdx = 0;
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(xEnd - xStart, heightY * 0.85, depthZ),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitBox.position.set(0.5 * (xStart + xEnd), heightY * 0.425, zCenter);
    this.rootGroup.add(hitBox);
    this.pickTargets.push(hitBox);

    for (let x = xStart; x <= xEnd; x += bayLen, bayIdx++) {
      for (const dz of [-depthZ * 0.47, depthZ * 0.47]) {
        this._pushInst(this._instBatches.post, x, heightY * 0.5, zCenter + dz, 0.09, heightY, 0.09, 0);
      }
      for (let by = 0.9; by < heightY - 0.3; by += 1.45) {
        this._pushInst(this._instBatches.brace, x, by, zCenter, 0.04, 0.04, depthZ * 0.92, 0);
      }
      if (x + bayLen <= xEnd + 0.2) {
        const cx = x + bayLen * 0.5;
        for (let lv = 0; lv < levels; lv++) {
          const beamY = lv === 0 ? 0.02 : (lv / levels) * (heightY - 0.45);
          if (lv > 0) {
            for (const dz of [-depthZ * 0.47, depthZ * 0.47]) {
              this._pushInst(this._instBatches.beam, cx, beamY, zCenter + dz, bayLen, 0.11, 0.06, 0);
            }
          }
          for (const pxOff of [-bayLen * 0.24, bayLen * 0.24]) {
            const slotX = cx + pxOff;
            const isWorkSlot = (lv === 1 || lv === 2) && (bayIdx >= 1 && bayIdx <= 10 && bayIdx % 2 === 1) && pxOff > 0;
            if (depthZ >= 1.55) {
              const lTypeS = (idx++) % 3;
              const lTypeN = (idx++) % 3;
              if (isWorkSlot) {
                this.interactiveRackSlots.push({
                  id: `RSLOT_${this.interactiveRackSlots.length + 1}`,
                  x: slotX,
                  beamY: beamY + 0.04,
                  z: zCenter - depthZ * 0.24,
                  approachDirZ: 1, // Desde pasillo inferior (-Z) entrando hacia +Z
                  loadType: lTypeS
                });
                this.interactiveRackSlots.push({
                  id: `RSLOT_${this.interactiveRackSlots.length + 1}`,
                  x: slotX,
                  beamY: beamY + 0.04,
                  z: zCenter + depthZ * 0.24,
                  approachDirZ: -1, // Desde pasillo superior (+Z) entrando hacia -Z
                  loadType: lTypeN
                });
              } else {
                this._queueIndustrialUnitLoad(slotX, beamY + 0.04, zCenter - depthZ * 0.24, 1.18, 0.92, lTypeS);
                this._queueIndustrialUnitLoad(slotX, beamY + 0.04, zCenter + depthZ * 0.24, 1.18, 0.92, lTypeN);
              }
            } else {
              const lType = (idx++) % 3;
              this._queueIndustrialUnitLoad(slotX, beamY + 0.04, zCenter, 1.18, 0.92, lType);
            }
          }
        }
      }
    }
  }

  /**
   * High-Detail Industrial ADR Tanker Unloading Island & Gantry (Camiones 16 Pulv.)
   */
  _buildCamionesBIM(project, dim) {
    const floorTex = this.concreteMaps.map.clone();
    floorTex.needsUpdate = true;
    floorTex.repeat.set(4, 3);
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(16.8, 0.26, 12.6),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.08 })
    );
    pad.position.set(4.5, -0.13, 1.5);
    pad.receiveShadow = true;
    this.rootGroup.add(pad);
    this.pickTargets.push(pad);

    // Galvanized Spill Containment Trench Perimeter Grating
    const trench = new THREE.Mesh(
      new THREE.BoxGeometry(11.6, 0.03, 3.65),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.35 })
    );
    trench.position.set(3.8, 0.015, -1.55);
    trench.receiveShadow = true;
    this.rootGroup.add(trench);
    this.pickTargets.push(trench);

    // 1. Structural Steel Gantry (7,00 × 4,00 m, Memoria v3 págs. 7, 8, 16 y 35):
    // Vano delantero-izquierdo diáfano P1(0,0)–P3(2.3,0); Pasarela Tramex a +2,44 m en X=2.30..7.00, Z=0.00..1.46
    for (const [px, pz] of [[0, 0], [2.3, 0], [4.65, 0], [7.0, 0], [0, 4.0], [2.3, 4.0], [4.65, 4.0], [7.0, 4.0]]) {
      const col = this._createIBeamVertical(2.44, 0.18, 0.18);
      col.position.set(px, 1.22, pz);
      this.rootGroup.add(col);
    }

    const beamF = new THREE.Mesh(new THREE.BoxGeometry(7.18, 0.18, 0.15), this.mats.structuralSteel);
    beamF.position.set(3.5, 2.38, 0);
    beamF.castShadow = true;
    this.rootGroup.add(beamF);
    const beamR = beamF.clone();
    beamR.position.z = 4.0;
    this.rootGroup.add(beamR);
    for (const px of [0, 2.3, 4.65, 7.0]) {
      const cb = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 4.15), this.mats.structuralSteel);
      cb.position.set(px, 2.38, 2.0);
      this.rootGroup.add(cb);
    }

    // Perforated Tramex Walkway Deck at +2.44 m (X = 2.30 .. 7.00 m, leaving vano P1-P3 X=0..2.30 diáfano!)
    this.tramexTex.repeat.set(12, 4);
    const tramexMat = new THREE.MeshStandardMaterial({
      map: this.tramexTex,
      transparent: true,
      alphaTest: 0.15,
      side: THREE.DoubleSide,
      metalness: 0.45,
      roughness: 0.42
    });
    const walkway = new THREE.Mesh(new THREE.BoxGeometry(4.70, 0.05, 1.44), tramexMat);
    walkway.position.set(4.65, 2.465, 0.73);
    walkway.castShadow = true;
    this.rootGroup.add(walkway);
    // Supporting longitudinal UPN beam under rear edge of walkway
    const walkBeam = new THREE.Mesh(new THREE.BoxGeometry(4.74, 0.14, 0.10), this.mats.structuralSteel);
    walkBeam.position.set(4.65, 2.39, 1.44);
    this.rootGroup.add(walkBeam);

    // Walkway Tubular Safety Handrails (with clean 1.10 m stair access opening at X = 3.45..4.55 on rear Z = 1.44!)
    const railMat = this.mats.dieselYellow;
    const addHorizRail = (x1, z1, x2, z2, baseY) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.05) return;
      const angY = -Math.atan2(z2 - z1, x2 - x1);
      for (const dy of [0.52, 1.02]) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, len, 8), railMat);
        bar.rotation.z = Math.PI / 2;
        bar.rotation.y = angY;
        bar.position.set(0.5 * (x1 + x2), baseY + dy, 0.5 * (z1 + z2));
        this.rootGroup.add(bar);
      }
      const toe = new THREE.Mesh(new THREE.BoxGeometry(len, 0.11, 0.02), railMat);
      toe.rotation.y = angY;
      toe.position.set(0.5 * (x1 + x2), baseY + 0.075, 0.5 * (z1 + z2));
      this.rootGroup.add(toe);
      const nPosts = Math.max(2, Math.round(len / 1.15) + 1);
      for (let i = 0; i < nPosts; i++) {
        const u = i / (nPosts - 1);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.04, 8), railMat);
        post.position.set(x1 + (x2 - x1) * u, baseY + 0.52, z1 + (z2 - z1) * u);
        this.rootGroup.add(post);
      }
    };

    // Front rail (full 2.30..7.00), Left & Right end rails, and Rear rail split around stair landing X=3.45..4.55!
    addHorizRail(2.30, 0.04, 7.00, 0.04, 2.46);
    addHorizRail(2.30, 0.04, 2.30, 1.44, 2.46);
    addHorizRail(7.00, 0.04, 7.00, 1.44, 2.46);
    addHorizRail(2.30, 1.44, 3.45, 1.44, 2.46);
    addHorizRail(4.55, 1.44, 7.00, 1.44, 2.46);

    // =========================================================================
    // TRUE ENGINEERED 3-FLIGHT U-STAIRCASE (+0,60 m -> +1,95 m -> +2,44 m)
    // Exact layout per Memoria v3 Sec. 8.1, Planta pág. 16 & Plano 3D pág. 35:
    // - Tramo 1: Ground (0.70, 0.00, 1.65) -> Rellano 1 (+0.60 m at X=0.15..1.25, Z=2.85..3.95)
    // - Tramo 2: Rellano 1 (1.25, 0.60, 3.40) -> Rellano 2 (+1.95 m at X=3.45..4.55, Z=2.85..3.95)
    // - Tramo 3 (U-turn): Rellano 2 (4.00, 1.95, 2.85) -> Pasarela (+2.44 m at X=4.00, Z=1.44)
    // =========================================================================
    const buildLandingPlatform = (cx, topY, cz, wX, dZ, openSides = {}) => {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(wX, 0.05, dZ), tramexMat);
      deck.position.set(cx, topY - 0.025, cz);
      deck.castShadow = true;
      this.rootGroup.add(deck);

      // UPN steel perimeter frame
      const frame = new THREE.Mesh(new THREE.BoxGeometry(wX + 0.04, 0.12, dZ + 0.04), this.mats.structuralSteel);
      frame.position.set(cx, topY - 0.07, cz);
      this.rootGroup.add(frame);

      // 4 vertical steel support columns down to ground slab
      for (const ox of [-wX * 0.46, wX * 0.46]) {
        for (const oz of [-dZ * 0.46, dZ * 0.46]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, topY, 0.09), this.mats.structuralSteel);
          leg.position.set(cx + ox, topY * 0.5, cz + oz);
          leg.castShadow = true;
          this.rootGroup.add(leg);
        }
      }

      // Guardrails on closed sides of the landing
      const xL = cx - wX * 0.5, xR = cx + wX * 0.5;
      const zF = cz - dZ * 0.5, zB = cz + dZ * 0.5;
      if (!openSides.front) addHorizRail(xL, zF, xR, zF, topY);
      if (!openSides.back)  addHorizRail(xL, zB, xR, zB, topY);
      if (!openSides.left)  addHorizRail(xL, zF, xL, zB, topY);
      if (!openSides.right) addHorizRail(xR, zF, xR, zB, topY);
    };

    const buildInclinedFlight = (x1, y1, z1, x2, y2, z2, width, numTreads) => {
      const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
      const horizLen = Math.hypot(dx, dz);
      const slopeLen = Math.hypot(horizLen, dy);
      const yaw = Math.atan2(dx, dz); // local +Z points horizontally along flight!
      const pitch = Math.atan2(dy, horizLen);

      const flightGrp = new THREE.Group();
      flightGrp.position.set(x1, y1, z1);
      flightGrp.rotation.y = yaw;
      this.rootGroup.add(flightGrp);

      // 2 Continuous Inclined Steel UPN Stringers (Zancas laterales) + Sloped Double Handrails!
      for (const side of [-width * 0.5, width * 0.5]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, slopeLen + 0.10), this.mats.structuralSteel);
        stringer.rotation.x = -pitch;
        stringer.position.set(side, dy * 0.5 - 0.04, horizLen * 0.5);
        stringer.castShadow = true;
        flightGrp.add(stringer);

        // Sloped top handrail (+0.98 m) & knee rail (+0.50 m) parallel to stringer
        for (const hOff of [0.50, 0.98]) {
          const sRail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, slopeLen + 0.08, 8), railMat);
          sRail.rotation.x = Math.PI / 2 - pitch;
          sRail.position.set(side, dy * 0.5 + hOff, horizLen * 0.5);
          flightGrp.add(sRail);
        }

        // Vertical handrail stanchions at ends & mid-flight
        for (const u of [0.05, 0.5, 0.95]) {
          const stPost = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.00, 8), railMat);
          stPost.position.set(side, dy * u + 0.48, horizLen * u);
          flightGrp.add(stPost);
        }
      }

      // Level Horizontal Perforated Tramex Treads
      for (let s = 1; s <= numTreads; s++) {
        const u = (s - 0.5) / numTreads;
        const tread = new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, 0.038, 0.27), tramexMat);
        tread.position.set(0, dy * u, horizLen * u);
        tread.castShadow = true;
        flightGrp.add(tread);
      }
    };

    // Rellano 1 (+0,60 m): open on front (for Tramo 1 arrival) and right (for Tramo 2 departure)
    buildLandingPlatform(0.70, 0.60, 3.40, 1.10, 1.10, { front: true, right: true });
    // Rellano 2 (+1,95 m): open on left (for Tramo 2 arrival) and front (for Tramo 3 departure)
    buildLandingPlatform(4.00, 1.95, 3.40, 1.10, 1.10, { left: true, front: true });

    // Tramo 1 (3 peldaños: cota ±0,00 m -> +0,60 m)
    buildInclinedFlight(0.70, 0.00, 1.75, 0.70, 0.60, 2.85, 1.02, 3);
    // Tramo 2 (7 peldaños: Rellano +0,60 m -> Rellano trasero +1,95 m)
    buildInclinedFlight(1.25, 0.60, 3.40, 3.45, 1.95, 3.40, 1.02, 7);
    // Tramo 3 en U (3 peldaños: Rellano +1,95 m -> Pasarela Tramex +2,44 m)
    buildInclinedFlight(4.00, 1.95, 2.85, 4.00, 2.46, 1.44, 1.02, 3);

    const gatePivot = new THREE.Group();
    gatePivot.position.set(3.48, 2.46, 1.44);
    for (const gy of [0.48, 0.96]) {
      const gBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.98, 8), railMat);
      gBar.rotation.z = Math.PI * 0.5;
      gBar.position.set(0.50, gy, 0);
      gatePivot.add(gBar);
    }
    const gVert = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.54, 8), railMat);
    gVert.position.set(0.98, 0.72, 0);
    gatePivot.add(gVert);
    this.rootGroup.add(gatePivot);
    this.emergencyDoors.push({
      x: 4.00,
      y: 2.46,
      z: 1.44,
      width: 1.05,
      leaves: [{ pivot: gatePivot, sign: -1 }],
      openAngle: 0,
      maxAngle: Math.PI * 0.48
    });

    // Puesto de Control Diluvio Real de Catálogo: INBAL 799D03 DN100 (Wafer axial RAL 3000 + Trim AISI 316 + Filtro Y + Solenoide ATEX Ex d + Mod. 347 + Gong EN 12259-4)
    this.inbalStation = buildInbal799D03DelugeStation3D();
    this.inbalStation.position.set(11.6, 0, 6.0);
    this.rootGroup.add(this.inbalStation);

    // ANEXO II Real de Catálogo: Central de Extinción UNE-EN 12094-1 + Pulsador Amarillo [PD] y Azul [PP] doble acción UNE-EN 12094-3 + Sirena Estroboscópica IP65
    this.extControlStation = buildExtinguishingControlStation3D();
    this.extControlStation.group.position.set(9.2, 0, 6.8);
    this.extControlStation.group.rotation.y = Math.PI; // Orientada hacia vial de acceso / operario
    this.rootGroup.add(this.extControlStation.group);
    this.sirenBeaconMesh = this.extControlStation.strobeLens;

    // Fire-resistant Armored Cable (Cable armado UNE 211025) from Central -> Solenoide INBAL -> Gantry Z1/Z2
    const cableMat = new THREE.MeshStandardMaterial({ color: 0xea580c, metalness: 0.35, roughness: 0.45 });
    const cableSegs = [
      [[9.2, 1.85, 6.8], [11.6, 1.25, 6.0]],
      [[9.2, 1.85, 6.8], [7.0, 2.72, 4.0]],
      [[7.0, 2.72, 4.0], [7.0, 2.72, 0.0]],
      [[7.0, 2.72, 0.0], [0.0, 2.72, 0.0]]
    ];
    for (const [a, b] of cableSegs) {
      const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
      const df = new THREE.Vector3().subVectors(vb, va);
      const cMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, df.length(), 8), cableMat);
      cMesh.position.copy(va).addScaledVector(df, 0.5);
      cMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), df.clone().normalize());
      this.rootGroup.add(cMesh);
    }

    this.addCallout('atex_panel', 'Central Extinción (Anexo II)', 'Z1∧Z2 + [M] + [PD/PP] + Sirena', new THREE.Vector3(9.2, 2.55, 6.8), 'amber');
    this.addCallout('cam_pv', 'Vaciado PV Ø 1½" (P3)', 'Racor Barcelona 45 mm', new THREE.Vector3(2.3, 0.85, -0.3), 'dark');

    // 2. Proportional Low-Profile European ADR Stainless-Steel Chemical Road Tanker (Top at 1.94 m -> 0.50 m clear below +2.44 m Gantry!)
    const tk = new THREE.Group();
    tk.position.set(3.9, 0, -1.55);
    this.rootGroup.add(tk);

    // Mirror-brushed 316L Stainless Barrel (R = 0.68 m, L = 5.8 m, axis Y = 1.22 m -> top at 1.90 m)
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 5.8, 36), this.mats.stainlessInox);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(0.75, 1.22, 0);
    barrel.castShadow = true;
    barrel.receiveShadow = true;
    tk.add(barrel);
    this.pickTargets.push(barrel);

    const headGeo = new THREE.SphereGeometry(0.68, 26, 16);
    headGeo.scale(0.32, 1, 1);
    const headF = new THREE.Mesh(headGeo, this.mats.stainlessInox);
    headF.position.set(-2.15, 1.22, 0);
    tk.add(headF);
    const headR = headF.clone();
    headR.position.set(3.65, 1.22, 0);
    tk.add(headR);

    for (const rx of [-1.5, -0.4, 0.75, 1.9, 3.0]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.70, 0.022, 10, 32), this.mats.galvanizedSteel);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(rx, 1.22, 0);
      tk.add(ring);
    }

    // Top Manways & Stainless Catwalk at Y = 1.93 m (well below +2.31 m ATEX probes & +2.63 m arms!)
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.03, 0.38), this.mats.galvanizedSteel);
    catwalk.position.set(0.75, 1.92, 0.24);
    tk.add(catwalk);
    for (const mx of [-0.9, 0.75, 2.4]) {
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.12, 16), this.mats.stainlessInox);
      dome.position.set(mx, 1.95, 0);
      tk.add(dome);
    }

    // Chassis I-Beams, Side Hose Tube & ADR 33/1203 Hazard Plate
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.16, 0.92), this.mats.castIronDark);
    chassis.position.set(0.05, 0.56, 0);
    chassis.castShadow = true;
    tk.add(chassis);

    const hoseTube = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.8, 12), this.mats.galvanizedSteel);
    hoseTube.rotation.z = Math.PI / 2;
    hoseTube.position.set(0.9, 0.84, -0.72);
    tk.add(hoseTube);

    const adrPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.26, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.4 })
    );
    adrPlate.position.set(3.90, 1.15, 0);
    tk.add(adrPlate);

    // Low-Roof ADR Tractor Unit (Top at Y = 1.96 m)
    const cabBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.58, 1.52, 1.82),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.35, roughness: 0.28 })
    );
    cabBody.position.set(-3.35, 1.18, 0);
    cabBody.castShadow = true;
    tk.add(cabBody);
    this.pickTargets.push(cabBody);

    const cabGrille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.68, 1.48), this.mats.castIronDark);
    cabGrille.position.set(-4.15, 0.80, 0);
    tk.add(cabGrille);

    const cabWind = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.56, 1.66),
      new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.85 })
    );
    cabWind.position.set(-4.15, 1.52, 0);
    tk.add(cabWind);

    // Proportional Tires (R = 0.36 m) with Alloy Hubs
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 22);
    wheelGeo.rotateX(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.28, 14);
    hubGeo.rotateX(Math.PI / 2);
    for (const wx of [-3.50, -2.15, 1.65, 2.50, 3.35]) {
      for (const wz of [-0.76, 0.76]) {
        const tire = new THREE.Mesh(wheelGeo, this.mats.rubberTire);
        tire.position.set(wx, 0.36, wz);
        tire.castShadow = true;
        tk.add(tire);
        const hub = new THREE.Mesh(hubGeo, this.mats.galvanizedSteel);
        hub.position.set(wx, 0.36, wz);
        tk.add(hub);
      }
    }

    // Flexible Braided Unloading Hose & Centrifugal Transfer Skid
    const pumpSkid = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.65), this.mats.motorBlue);
    pumpSkid.position.set(5.2, 0.28, 0.55);
    pumpSkid.castShadow = true;
    this.rootGroup.add(pumpSkid);
  }

  /**
   * Escena BIM Arquitectónica de Alta Fidelidad — Planta 4: Sala de Oficinas y Reuniones (18,60 × 9,30 × 5,65 m)
   * Incluye: Malla espacial tubular blanca 3D (módulo 1,55 m), luminarias lineales suspendidas, conducto circular clima,
   * Sala de Reuniones con jardín vertical biofílico + pizarra LED + mesa juntas 12 plazas, y Sala Diáfana de 24 puestos
   * con monitores dobles, alistonado acústico de roble, ventanales norte, sofá verde en L, aparador + TV, peldaños rojos
   * de entrada y acometida exterior con puesto de control reducido DN 50.
   */
  _buildOficinasPlanta4BIM(project, dim) {
    const lx = dim.lengthX || 18.60;
    const wz = dim.widthY || 9.30;
    const hCeil = dim.eaveZ || 5.65;
    const xPart = dim.meetingLengthX || 6.20;

    // 1. Forjado de Planta 4 (microcemento cálido / parquet técnico claro)
    const floorTex = this.concreteMaps.map.clone();
    floorTex.needsUpdate = true;
    floorTex.repeat.set(6, 3);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      color: 0xd6d3cd,
      roughness: 0.62,
      metalness: 0.05
    });
    const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(lx + 0.36, 0.28, wz + 0.36), floorMat);
    floorSlab.position.set(lx * 0.5, -0.14, wz * 0.5);
    floorSlab.receiveShadow = true;
    this.rootGroup.add(floorSlab);
    this.pickTargets.push(floorSlab);

    // Materiales arquitectónicos interiores
    const microcementWallMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.78, metalness: 0.04 });
    const cutawayWallMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.14,
      roughness: 0.18,
      metalness: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const whiteSpaceMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.30, metalness: 0.22 });
    const oakWoodMat = new THREE.MeshStandardMaterial({ color: 0xc89d6c, roughness: 0.52, metalness: 0.04 });
    const walnutMat = new THREE.MeshStandardMaterial({ color: 0x6b442a, roughness: 0.42, metalness: 0.06 });
    const matteBlackMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.38, metalness: 0.35 });
    const screenGlowMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.22,
      roughness: 0.16,
      metalness: 0.40
    });
    const redChairMat = new THREE.MeshStandardMaterial({ color: 0x9f1239, roughness: 0.68, metalness: 0.05 });
    const grayChairMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.08 });
    const greenSofaMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.76, metalness: 0.02 });
    const terracottaMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45, metalness: 0.32 });
    const glassPartMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.22,
      roughness: 0.06,
      metalness: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    // 2. Cerramientos Perimetrales (Muro Norte con alistonado acústico y ventanales + Muros Sur/Oeste/Este en corte BIM)
    // Muro Norte (Z = wz = 9.30 m): zócalo con listones verticales de madera acústica (Y = 0..3.25 m) + ventanales superiores (Y = 3.25..5.10 m)
    const northLowerWall = new THREE.Mesh(new THREE.BoxGeometry(lx, 3.25, 0.18), microcementWallMat);
    northLowerWall.position.set(lx * 0.5, 1.625, wz + 0.09);
    northLowerWall.receiveShadow = true;
    this.rootGroup.add(northLowerWall);

    const northHeaderWall = new THREE.Mesh(new THREE.BoxGeometry(lx, hCeil - 5.05, 0.18), microcementWallMat);
    northHeaderWall.position.set(lx * 0.5, 5.05 + (hCeil - 5.05) * 0.5, wz + 0.09);
    this.rootGroup.add(northHeaderWall);

    // Alistonado acústico vertical de roble en Sala Diáfana Norte (X = 6.35..18.45 m, Y = 0..3.20 m)
    const nSlats = 86;
    const slatInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 3.16, 0.045), oakWoodMat, nSlats);
    for (let i = 0; i < nSlats; i++) {
      const sx = 6.40 + (i / (nSlats - 1)) * 11.95;
      this._dummyObj.position.set(sx, 1.58, wz - 0.02);
      this._dummyObj.rotation.set(0, 0, 0);
      this._dummyObj.scale.set(1, 1, 1);
      this._dummyObj.updateMatrix();
      slatInst.setMatrixAt(i, this._dummyObj.matrix);
    }
    slatInst.instanceMatrix.needsUpdate = true;
    this.rootGroup.add(slatInst);

    // Ventanales corridos luminosos en fachada Norte (Y = 3.28..5.04 m) + montantes aluminio negro
    const daylightGlassMat = new THREE.MeshStandardMaterial({
      color: 0xf0f9ff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.72,
      roughness: 0.10
    });
    const northWindowPane = new THREE.Mesh(new THREE.BoxGeometry(lx - 0.4, 1.74, 0.06), daylightGlassMat);
    northWindowPane.position.set(lx * 0.5, 4.16, wz + 0.04);
    this.rootGroup.add(northWindowPane);
    for (let wx = 0.2; wx <= lx - 0.1; wx += 1.55) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.80, 0.10), matteBlackMat);
      mullion.position.set(wx, 4.16, wz + 0.04);
      this.rootGroup.add(mullion);
    }

    // Muro Oeste (X = 0.0 m, Sala de Reuniones): translúcido exteriormente pero con pizarra blanca y tira LED interior
    for (const [zA, zB] of [[0.0, 0.94], [2.16, wz]]) {
      const wSeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, hCeil, zB - zA), cutawayWallMat);
      wSeg.position.set(-0.08, hCeil * 0.5, 0.5 * (zA + zB));
      this.rootGroup.add(wSeg);
    }
    const westTopSeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, hCeil - 2.34, 2.16 - 0.94), cutawayWallMat);
    westTopSeg.position.set(-0.08, 2.34 + (hCeil - 2.34) * 0.5, 1.55);
    this.rootGroup.add(westTopSeg);

    const westVestSlab = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.28, 3.20), floorMat);
    westVestSlab.position.set(-2.05, -0.14, 1.55);
    westVestSlab.receiveShadow = true;
    this.rootGroup.add(westVestSlab);
    this._buildEmergencyExitDoor3D({
      x: -0.04,
      z: 1.55,
      rotY: -Math.PI * 0.5,
      width: 1.22,
      height: 2.28,
      doubleLeaf: false,
      showApron: false
    });

    // Muro Sur (Z = 0.0 m, primer plano cámara): corte arquitectónico translúcido CYPEBIM + cuadros enmarcados interiores
    const southWall = new THREE.Mesh(new THREE.BoxGeometry(lx, hCeil, 0.14), cutawayWallMat);
    southWall.position.set(lx * 0.5, hCeil * 0.5, -0.07);
    this.rootGroup.add(southWall);

    // Galería de cuadros enmarcados negros sobre muro Sur (visibles desde vista interior / 1ª persona)
    const artColors = [0x3b82f6, 0xd97706, 0x0f766e, 0x6366f1, 0xb45309, 0x0284c7];
    for (let i = 0; i < 6; i++) {
      const fx = 8.0 + i * 1.55;
      for (const [fy, fh] of [[2.35, 0.72], [1.45, 0.58]]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.56, fh, 0.03), matteBlackMat);
        frame.position.set(fx, fy, 0.03);
        this.rootGroup.add(frame);
        const canvasMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(0.46, fh - 0.10),
          new THREE.MeshStandardMaterial({ color: artColors[(i + (fy > 2 ? 0 : 2)) % artColors.length], roughness: 0.55 })
        );
        canvasMesh.position.set(fx, fy, 0.048);
        this.rootGroup.add(canvasMesh);
      }
    }

    // Muro Este (X = lx = 18.60 m, acceso derecho + paso acometida DN 50 a +3.50 m)
    for (const [zA, zB] of [[0.0, 0.92], [2.28, wz]]) {
      const eSeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, hCeil, zB - zA), cutawayWallMat);
      eSeg.position.set(lx + 0.08, hCeil * 0.5, 0.5 * (zA + zB));
      this.rootGroup.add(eSeg);
    }
    const eastTopSeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, hCeil - 3.05, 2.28 - 0.92), cutawayWallMat);
    eastTopSeg.position.set(lx + 0.08, 3.05 + (hCeil - 3.05) * 0.5, 1.60);
    this.rootGroup.add(eastTopSeg);

    for (const pz of [0.89, 2.31]) {
      const pJamb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.05, 0.12), terracottaMat);
      pJamb.position.set(lx + 0.04, 1.525, pz);
      this.rootGroup.add(pJamb);
    }
    const pHeader = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.65, 1.54), terracottaMat);
    pHeader.position.set(lx + 0.04, 2.725, 1.60);
    this.rootGroup.add(pHeader);

    const eastVestSlab = new THREE.Mesh(new THREE.BoxGeometry(4.90, 0.28, 3.60), floorMat);
    eastVestSlab.position.set(lx + 2.55, -0.14, 1.65);
    eastVestSlab.receiveShadow = true;
    this.rootGroup.add(eastVestSlab);

    this._buildEmergencyExitDoor3D({
      x: lx + 0.05,
      z: 1.60,
      rotY: Math.PI * 0.5,
      width: 1.32,
      height: 2.34,
      doubleLeaf: false,
      glassDoor: true,
      frameHex: 0x7f1d1d,
      showApron: false
    });

    const partGlassSouth = new THREE.Mesh(new THREE.BoxGeometry(0.06, 4.82, 1.00), glassPartMat);
    partGlassSouth.position.set(xPart, 2.41, 0.525);
    this.rootGroup.add(partGlassSouth);
    const partGlassTransom = new THREE.Mesh(new THREE.BoxGeometry(0.06, 4.82 - 2.32, 1.20), glassPartMat);
    partGlassTransom.position.set(xPart, 2.32 + (4.82 - 2.32) * 0.5, 1.65);
    this.rootGroup.add(partGlassTransom);
    const partGlassMain = new THREE.Mesh(new THREE.BoxGeometry(0.06, 4.82, wz - 2.25), glassPartMat);
    partGlassMain.position.set(xPart, 2.41, 2.25 + (wz - 2.25) * 0.5);
    this.rootGroup.add(partGlassMain);
    const partDoorHeader = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 1.24), matteBlackMat);
    partDoorHeader.position.set(xPart, 2.32, 1.65);
    this.rootGroup.add(partDoorHeader);
    const innerDoorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.28, 0.04), glassPartMat);
    innerDoorLeaf.position.set(xPart + 0.54, 1.15, 2.22);
    this.rootGroup.add(innerDoorLeaf);
    for (const pz of [0.05, 1.05, 2.25, 4.65, 7.05, wz - 0.05]) {
      const mul = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.86, 0.08), matteBlackMat);
      mul.position.set(xPart, 2.43, pz);
      this.rootGroup.add(mul);
    }

    // Cubierta blanca grecada vista SOLO mirando hacia arriba desde el interior (FrontSide hacia -Y),
    // permitiendo visión cenital CYPE 100% limpia desde arriba + zonificación cromática translúcida muy sutil!
    const innerCeilingDeck = new THREE.Mesh(
      new THREE.PlaneGeometry(lx, wz),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.48, metalness: 0.12, side: THREE.FrontSide })
    );
    innerCeilingDeck.rotation.x = Math.PI / 2;
    innerCeilingDeck.position.set(lx * 0.5, hCeil, wz * 0.5);
    this.rootGroup.add(innerCeilingDeck);

    // Sutiles bandas de sectorización CYPE vistas desde arriba (Amarillo Reuniones, Naranja Sur, Verde Norte)
    const addSectorTint = (cx, cz, sx, sz, hexCol) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(sx, sz),
        new THREE.MeshBasicMaterial({ color: hexCol, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.BackSide })
      );
      m.rotation.x = Math.PI / 2;
      m.position.set(cx, hCeil + 0.02, cz);
      this.rootGroup.add(m);
    };
    addSectorTint(xPart * 0.5, wz * 0.5, xPart, wz, 0xeab308);
    addSectorTint(xPart + (lx - xPart) * 0.5, wz * 0.25, lx - xPart, wz * 0.5, 0xf97316);
    addSectorTint(xPart + (lx - xPart) * 0.5, wz * 0.75, lx - xPart, wz * 0.5, 0x22c55e);

    // Perímetro de aristas finas tipo CAD alrededor de la envolvente de Planta 4
    const boxEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(lx, hCeil, wz)),
      new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.55 })
    );
    boxEdges.position.set(lx * 0.5, hCeil * 0.5, wz * 0.5);
    this.rootGroup.add(boxEdges);

    // 3. MALLA ESPACIAL TUBULAR BLANCA 3D (Módulo real 1,55 × 1,55 m: 12 × 6 vanos, cota +4,88 m a +5,56 m)
    //    Agrupada en 2 únicos InstancedMesh para mantener 60 FPS clavados!
    const nx = 12, nz = 6, mod = 1.55;
    const yLow = 4.88, yHigh = 5.56;
    const strutSegments = [];
    const sphereNodes = [];

    for (let ix = 0; ix <= nx; ix++) {
      for (let iz = 0; iz <= nz; iz++) {
        const x0 = ix * mod, z0 = iz * mod;
        sphereNodes.push([x0, yLow, z0]);
        if (ix < nx) strutSegments.push([x0, yLow, z0, (ix + 1) * mod, yLow, z0]);
        if (iz < nz) strutSegments.push([x0, yLow, z0, x0, yLow, (iz + 1) * mod]);
      }
    }
    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz; iz++) {
        const ux = (ix + 0.5) * mod, uz = (iz + 0.5) * mod;
        sphereNodes.push([ux, yHigh, uz]);
        if (ix < nx - 1) strutSegments.push([ux, yHigh, uz, (ix + 1.5) * mod, yHigh, uz]);
        if (iz < nz - 1) strutSegments.push([ux, yHigh, uz, ux, yHigh, (iz + 1.5) * mod]);
        // 4 diagonales piramidales desde los 4 nudos inferiores hacia el nudo esférico superior
        strutSegments.push(
          [ix * mod, yLow, iz * mod, ux, yHigh, uz],
          [(ix + 1) * mod, yLow, iz * mod, ux, yHigh, uz],
          [ix * mod, yLow, (iz + 1) * mod, ux, yHigh, uz],
          [(ix + 1) * mod, yLow, (iz + 1) * mod, ux, yHigh, uz]
        );
      }
    }

    const nodeInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.044, 10, 8), whiteSpaceMat, sphereNodes.length);
    for (let i = 0; i < sphereNodes.length; i++) {
      const [sx, sy, sz] = sphereNodes[i];
      this._dummyObj.position.set(sx, sy, sz);
      this._dummyObj.rotation.set(0, 0, 0);
      this._dummyObj.scale.set(1, 1, 1);
      this._dummyObj.updateMatrix();
      nodeInst.setMatrixAt(i, this._dummyObj.matrix);
    }
    nodeInst.instanceMatrix.needsUpdate = true;
    this.rootGroup.add(nodeInst);

    const upVec = new THREE.Vector3(0, 1, 0);
    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vDiff = new THREE.Vector3();
    const strutInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.019, 0.019, 1.0, 7), whiteSpaceMat, strutSegments.length);
    for (let i = 0; i < strutSegments.length; i++) {
      const [x1, y1, z1, x2, y2, z2] = strutSegments[i];
      vA.set(x1, y1, z1);
      vB.set(x2, y2, z2);
      vDiff.subVectors(vB, vA);
      const len = vDiff.length();
      this._dummyObj.position.copy(vA).addScaledVector(vDiff, 0.5);
      this._dummyObj.quaternion.setFromUnitVectors(upVec, vDiff.normalize());
      this._dummyObj.scale.set(1, len, 1);
      this._dummyObj.updateMatrix();
      strutInst.setMatrixAt(i, this._dummyObj.matrix);
    }
    strutInst.instanceMatrix.needsUpdate = true;
    this.rootGroup.add(strutInst);

    // Conducto circular blanco de climatización (Spiro Ø 320 mm) + Punto acceso Wi-Fi techo + 8 Luminarias lineales negras LED
    const hvacDuct = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 11.6, 18), whiteSpaceMat);
    hvacDuct.rotation.z = Math.PI / 2;
    hvacDuct.position.set(12.3, 5.18, 6.25);
    this.rootGroup.add(hvacDuct);

    const wifiAp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 18), whiteSpaceMat);
    wifiAp.position.set(3.10, 4.78, 4.65);
    this.rootGroup.add(wifiAp);

    const ledDiffuserMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.85,
      roughness: 0.2
    });
    for (const lxPos of [8.2, 11.2, 14.2, 16.8]) {
      for (const lzPos of [2.85, 6.45]) {
        const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.085, 0.075), matteBlackMat);
        lampHousing.position.set(lxPos, 3.88, lzPos);
        this.rootGroup.add(lampHousing);
        const lampGlow = new THREE.Mesh(new THREE.BoxGeometry(2.30, 0.018, 0.065), ledDiffuserMat);
        lampGlow.position.set(lxPos, 3.832, lzPos);
        this.rootGroup.add(lampGlow);
        for (const dxWire of [-0.95, 0.95]) {
          const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1.02, 5), this.mats.galvanizedSteel);
          wire.position.set(lxPos + dxWire, 4.39, lzPos);
          this.rootGroup.add(wire);
        }
      }
    }

    // 4. SALA DE REUNIONES (X = 0..6,20 m): Mesa juntas nogal + 12 sillas + Pizarra magnética con LED + Jardín Vertical Biofílico
    const confTop = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.055, 4.95), walnutMat);
    confTop.position.set(3.05, 0.75, 4.65);
    confTop.castShadow = true;
    confTop.receiveShadow = true;
    this.rootGroup.add(confTop);
    this.pickTargets.push(confTop);
    for (const tz of [2.75, 4.65, 6.55]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.72, 0.08), matteBlackMat);
      leg.position.set(3.05, 0.36, tz);
      this.rootGroup.add(leg);
    }

    const addOfficeChair = (cx, cz, yawRad, seatMaterial) => {
      const cg = new THREE.Group();
      cg.position.set(cx, 0, cz);
      cg.rotation.y = yawRad;
      const baseStar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.04, 5), matteBlackMat);
      baseStar.position.y = 0.06;
      cg.add(baseStar);
      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 8), matteBlackMat);
      piston.position.y = 0.25;
      cg.add(piston);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.065, 0.46), seatMaterial);
      seat.position.y = 0.46;
      seat.castShadow = true;
      cg.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.50, 0.055), seatMaterial);
      back.position.set(0, 0.74, -0.21);
      back.rotation.x = -0.10;
      back.castShadow = true;
      cg.add(back);
      this.rootGroup.add(cg);
    };

    for (const cz of [2.55, 3.60, 4.65, 5.70, 6.75]) {
      addOfficeChair(1.88, cz, Math.PI * 0.5, grayChairMat);
      addOfficeChair(4.22, cz, -Math.PI * 0.5, grayChairMat);
    }
    addOfficeChair(3.05, 1.88, 0, grayChairMat);
    addOfficeChair(3.05, 7.42, Math.PI, grayChairMat);

    // Pizarra magnética blanca + perfil LED lineal mural (muro Oeste X = 0.06 m)
    const wbBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 1.25, 2.20),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.16, metalness: 0.08 })
    );
    wbBoard.position.set(0.05, 1.62, 3.55);
    this.rootGroup.add(wbBoard);
    const wbLed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 3.40), ledDiffuserMat);
    wbLed.position.set(0.05, 2.52, 4.05);
    this.rootGroup.add(wbLed);

    // Jardín Vertical Biofílico 3D (muro Norte de Sala de Reuniones: X = 0.85..5.65 m, Y = 0.90..3.18 m, Z = 9.16 m)
    const plantBacking = new THREE.Mesh(
      new THREE.BoxGeometry(4.85, 2.32, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.92 })
    );
    plantBacking.position.set(3.25, 2.06, wz - 0.06);
    this.rootGroup.add(plantBacking);

    const leafPalette = [0x166534, 0x15803d, 0x22c55e, 0x3f6212, 0x14532d];
    const leafGeo = new THREE.DodecahedronGeometry(0.22, 1);
    for (let p = 0; p < leafPalette.length; p++) {
      const lMat = new THREE.MeshStandardMaterial({ color: leafPalette[p], roughness: 0.82 });
      const lInst = new THREE.InstancedMesh(leafGeo, lMat, 28);
      for (let k = 0; k < 28; k++) {
        const idx = p * 28 + k;
        const fx = 0.98 + ((idx * 37) % 100) * 0.0455;
        const fy = 1.02 + ((idx * 53) % 100) * 0.0208;
        this._dummyObj.position.set(fx, fy, wz - 0.14 - (idx % 3) * 0.035);
        this._dummyObj.rotation.set((idx * 0.7) % 3, (idx * 1.1) % 3, (idx * 0.5) % 3);
        this._dummyObj.scale.set(1.15, 0.95, 0.65);
        this._dummyObj.updateMatrix();
        lInst.setMatrixAt(k, this._dummyObj.matrix);
      }
      lInst.instanceMatrix.needsUpdate = true;
      this.rootGroup.add(lInst);
    }

    // 5. SALA DIÁFANA DE OFICINAS (X = 6,20..18,60 m): 6 Islas dobles (24 puestos con pantallas dobles) + Sofá verde en L + Aparador y TV
    const buildWorkstationIsland = (cx, cz, pairsCount = 2) => {
      const lenZ = pairsCount * 1.48;
      const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.045, lenZ), oakWoodMat);
      deskTop.position.set(cx, 0.74, cz);
      deskTop.castShadow = true;
      deskTop.receiveShadow = true;
      this.rootGroup.add(deskTop);
      this.pickTargets.push(deskTop);

      // Divisor acústico central + patas metálicas negras
      const divider = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.36, lenZ - 0.12),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 })
      );
      divider.position.set(cx, 0.94, cz);
      this.rootGroup.add(divider);

      for (const dzLeg of [-lenZ * 0.46, 0, lenZ * 0.46]) {
        const legFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.72, 0.05), matteBlackMat);
        legFrame.position.set(cx, 0.36, cz + dzLeg);
        this.rootGroup.add(legFrame);
      }

      for (let p = 0; p < pairsCount; p++) {
        const pz = cz - lenZ * 0.5 + (p + 0.5) * 1.48;
        for (const side of [-1, 1]) {
          // Doble monitor negro 27" por puesto de trabajo + brazo soporte
          for (const mOff of [-0.26, 0.26]) {
            const mon = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.33, 0.50), matteBlackMat);
            mon.position.set(cx + side * 0.14, 1.04, pz + mOff);
            mon.rotation.y = side * (mOff > 0 ? -0.10 : 0.10);
            this.rootGroup.add(mon);
            const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.29), screenGlowMat);
            scr.position.set(cx + side * 0.162, 1.04, pz + mOff);
            scr.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
            this.rootGroup.add(scr);
          }
          addOfficeChair(cx + side * 0.96, pz, side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, redChairMat);
        }
      }
    };

    for (const ix of [8.35, 11.35, 14.35]) {
      buildWorkstationIsland(ix, 2.75, 2);
      buildWorkstationIsland(ix, 6.45, 2);
    }
    buildWorkstationIsland(16.95, 2.75, 1);

    // Sofá Lounge Verde Esmeralda en L (Rincón Noreste X = 15.35..18.15, Z = 7.05..8.95)
    const sofaRunX = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.44, 0.88), greenSofaMat);
    sofaRunX.position.set(16.70, 0.22, 8.45);
    sofaRunX.castShadow = true;
    this.rootGroup.add(sofaRunX);
    this.pickTargets.push(sofaRunX);
    const sofaBackX = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.46, 0.22), greenSofaMat);
    sofaBackX.position.set(16.70, 0.62, 8.80);
    this.rootGroup.add(sofaBackX);

    const sofaRunZ = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.44, 1.65), greenSofaMat);
    sofaRunZ.position.set(15.76, 0.22, 7.65);
    sofaRunZ.castShadow = true;
    this.rootGroup.add(sofaRunZ);
    const sofaBackZ = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.46, 1.65), greenSofaMat);
    sofaBackZ.position.set(15.38, 0.62, 7.65);
    this.rootGroup.add(sofaBackZ);

    // Aparador modular de roble + Pantalla TV mural 75" en pared Este (X = 18.25, Z = 4.55..6.85)
    const credenza = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.18, 2.35), oakWoodMat);
    credenza.position.set(lx - 0.28, 0.59, 5.65);
    credenza.castShadow = true;
    this.rootGroup.add(credenza);
    const wallTv = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.96, 1.68), matteBlackMat);
    wallTv.position.set(lx - 0.05, 2.35, 7.55);
    this.rootGroup.add(wallTv);

    // 6. EQUIPO COMPACTO EN ACOMETIDA EXTERIOR (Nudo #19 y Puesto de Control Reducido DN 50 en Nudo #24)
    const skidBase = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.34, 0.92), this.mats.structuralSteel);
    skidBase.position.set(27.65, 0.04, -3.07);
    skidBase.castShadow = true;
    this.rootGroup.add(skidBase);
    const boosterMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.68, 16), this.mats.motorBlue);
    boosterMotor.rotation.z = Math.PI / 2;
    boosterMotor.position.set(27.65, 0.36, -3.07);
    this.rootGroup.add(boosterMotor);

    // Conjunto Puesto de Control Reducido DN 50 (válvula mariposa supervisada + detector flujo + manómetro + prueba) en montante #24->#22
    const ctrlAssembly = new THREE.Group();
    ctrlAssembly.position.set(27.65, 1.15, -2.30);
    const ctrlBody = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.38, 16), this.mats.brassFitting);
    ctrlAssembly.add(ctrlBody);
    const handWheel = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.015, 8, 18), this.mats.dieselYellow);
    handWheel.rotation.y = Math.PI / 2;
    handWheel.position.set(0.11, -0.10, 0);
    ctrlAssembly.add(handWheel);
    const flowSwitchBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.12), terracottaMat);
    flowSwitchBox.position.set(-0.11, 0.10, 0);
    ctrlAssembly.add(flowSwitchBox);
    this.rootGroup.add(ctrlAssembly);

    // Etiquetas flotantes técnicas de referencia en Planta 4
    this.addCallout('of_spaceframe', 'Malla Espacial + Rociadores K-80', '18 × TY3251 68 °C (3,10 × 3,10 m · cota +5,50 m)', new THREE.Vector3(10.85, 5.75, 4.65), 'blue');
    this.addCallout('of_meeting', 'Sala de Reuniones (57,7 m²)', '6 Rociadores K-80 · Jardín Vertical', new THREE.Vector3(3.10, 2.95, 7.60), 'teal');
    this.addCallout('of_ctrl50', 'Puesto Control Reducido DN50', 'Q_CYPE = 1.060,2 L/min @ 4,12 bar', new THREE.Vector3(27.65, 2.35, -2.30), 'amber');
  }

  _buildAutoWarehouseBIM(project, dim) {
    const floorTex = this.concreteMaps.map.clone();
    floorTex.needsUpdate = true;
    floorTex.repeat.set(Math.max(2, Math.round(dim.lengthX / 5)), Math.max(2, Math.round(dim.widthY / 5)));
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(dim.lengthX + 2, 0.26, dim.widthY + 2),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.74, metalness: 0.08 })
    );
    floor.position.set(dim.lengthX * 0.5, -0.13, dim.widthY * 0.5);
    floor.receiveShadow = true;
    this.rootGroup.add(floor);
    this.pickTargets.push(floor);

    for (let x = 0; x <= dim.lengthX; x += Math.max(5, dim.lengthX / 5)) {
      for (const z of [-0.8, dim.widthY + 0.8]) {
        const col = this._createIBeamVertical(dim.eaveZ, 0.24, 0.24);
        col.position.set(x, dim.eaveZ * 0.5, z);
        this.rootGroup.add(col);
      }
    }

    const dadoMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.82 });
    const northDado = new THREE.Mesh(new THREE.BoxGeometry(dim.lengthX, 1.6, 0.22), dadoMat);
    northDado.position.set(dim.lengthX * 0.5, 0.8, dim.widthY + 0.11);
    this.rootGroup.add(northDado);

    const az = computeCustomWarehouseAisleZ(project);
    const dz1 = Math.max(0.2, az - 0.80);
    const dz2 = Math.min(dim.widthY - 0.2, az + 0.80);
    for (const [zA, zB] of [[0.0, dz1], [dz2, dim.widthY]]) {
      if (zB - zA > 0.25) {
        const wSeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.25, zB - zA), dadoMat);
        wSeg.position.set(-0.08, 0.625, 0.5 * (zA + zB));
        this.rootGroup.add(wSeg);
        const eSeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.25, zB - zA), dadoMat);
        eSeg.position.set(dim.lengthX + 0.08, 0.625, 0.5 * (zA + zB));
        this.rootGroup.add(eSeg);
      }
    }
    this._buildEmergencyExitDoor3D({
      x: -0.06,
      z: az,
      rotY: -Math.PI * 0.5,
      width: 1.50,
      height: 2.30,
      doubleLeaf: false
    });
    this._buildEmergencyExitDoor3D({
      x: dim.lengthX + 0.06,
      z: az,
      rotY: Math.PI * 0.5,
      width: 1.50,
      height: 2.30,
      doubleLeaf: false
    });

    if (project.hasRacks && dim.eaveZ >= 4.0) {
      this._resetInstancedRackBatcher();
      const rh = Math.min(5.0, dim.eaveZ - 1.2);
      let s = 0;
      for (let z = 3.0; z < dim.widthY - 2.5; z += 5.5) {
        this._buildDetailedRackRow(1.8, Math.max(5.0, dim.lengthX - 2.2), z, 1.6, rh, 3, s++);
      }
      this._flushInstancedRackBatches();
    }
  }

  /**
   * Build 3D Grooved Steel Pipe Network + Brass Sprinklers / Bronze D3 Nozzles + Wet Specular Patches
   */
  _buildPipeNetworkBIM(project) {
    const nodeMap = new Map();
    for (const n of project.network.nodes) nodeMap.set(String(n.id), n);

    const jointSphereGeo = new THREE.SphereGeometry(1, 12, 10);

    for (const pipe of project.network.pipes) {
      const nU = nodeMap.get(String(pipe.u));
      const nV = nodeMap.get(String(pipe.v));
      if (!nU || !nV) continue;

      const p1 = cypeToThree(nU.x, nU.y, nU.z);
      const p2 = cypeToThree(nV.x, nV.y, nV.z);
      const diff = new THREE.Vector3().subVectors(p2, p1);
      const len = diff.length();
      if (len < 0.01) continue;

      // Realistic engineering pipe finish: Galvanized Steel for dry deluge (UNE 23503 apdo. 11.2), RAL 3000 for wet/upstream
      const isGalvPipe = project.pipeFinish === 'galvanized' && String(pipe.u) !== String(project.network.supplyNodeId);
      const radius = Math.max(0.024, Math.min(0.105, (pipe.dn / 1000) * 0.58 + 0.012));
      const cylGeo = new THREE.CylinderGeometry(radius, radius, len, 14);
      const mat = new THREE.MeshStandardMaterial({
        color: isGalvPipe ? 0x9ca3af : (pipe.role === 'aux' ? 0xb45309 : 0xb91c1c),
        metalness: isGalvPipe ? 0.78 : 0.52,
        roughness: isGalvPipe ? 0.26 : 0.28
      });

      const mesh = new THREE.Mesh(cylGeo, mat);
      mesh.position.copy(p1).addScaledVector(diff, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.clone().normalize());
      mesh.castShadow = pipe.dn >= 65;
      mesh.userData.inspectInfo = { kind: 'pipe', id: pipe.id, pipe };

      this.rootGroup.add(mesh);
      this.pipeMeshes.set(pipe.id, { mesh, pipe, p1, p2, isGalvPipe });
      this.inspectTargets.push(mesh);

      // Grooved / Galvanized fitting collar at junctions
      const fit = new THREE.Mesh(jointSphereGeo, isGalvPipe ? this.mats.galvanizedSteel : this.mats.victaulicGroove);
      fit.scale.setScalar(radius * 1.24);
      fit.position.copy(p1);
      this.rootGroup.add(fit);
    }

    // Detailed Brass Sprinklers, Open Bronze D3 Nozzles, Wet Floor Films & Auxiliary Valves
    for (const node of project.network.nodes) {
      const pos = cypeToThree(node.x, node.y, node.z);
      const grp = new THREE.Group();
      grp.position.copy(pos);

      if (node.isEmitter) {
        const isAltPendent = node.sector === 'altillo' || project.sceneTemplate === 'oficinas_pl4';
        const sc = isAltPendent ? 1.55 : 1.32;

        // Roseta embellecedora cromada en rociadores colgantes bajo forjado de altillo
        if (isAltPendent) {
          const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.015, 16), this.mats.stainlessInox);
          rosette.position.y = 0.04;
          grp.add(rosette);
        }

        // Geometría real de catálogo: Tyco TY-B (TY4151 K115 / TY3251 K80 con guarda) o Boquilla Abierta Tyco Protectospray D3 (160°)
        const { headGrp, bulbMesh } = buildEmitterHardware3D(node, project.systemType === 'deluge');
        headGrp.scale.setScalar(sc);
        grp.add(headGrp);

        // Purgador automático de aire Ø 3/4" (DN 20) en puntas de ramal (Memoria Nave 12 apdo. 9.4)
        if (node.hasAirVentDN20) {
          const ventStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 8), this.mats.galvanizedSteel);
          ventStem.position.set(0.12, 0.08, 0);
          grp.add(ventStem);
          const ventBell = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.11, 12), this.mats.brassFitting);
          ventBell.position.set(0.12, 0.19, 0);
          grp.add(ventBell);
        }

        // Escudo colector térmico Ø 80 mm en rociadores in-rack intermedios (UNE-EN 12845 apdo. 14.4)
        if (node.sector === 'inrack') {
          const waterShield = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 16), this.mats.galvanizedSteel);
          waterShield.position.y = 0.055;
          grp.add(waterShield);
        }

        const hitSphere = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 8, 8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        grp.add(hitSphere);

        const wetPatch = new THREE.Mesh(
          new THREE.CircleGeometry(2.35, 28),
          new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            roughness: 0.05,
            metalness: 0.55,
            transparent: true,
            opacity: 0.0,
            depthWrite: false
          })
        );
        wetPatch.rotation.x = -Math.PI / 2;
        wetPatch.position.set(0, -node.z + 0.012, 0);
        wetPatch.visible = false;
        grp.add(wetPatch);

        grp.userData.inspectInfo = { kind: 'node', id: node.id, node };
        this.nodeMeshes.set(String(node.id), { group: grp, bulbMesh, wetPatch, node });
        this.inspectTargets.push(grp);
      } else if (node.type === 'drain' || node.type === 'test') {
        const valveBody = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 12), this.mats.brassFitting);
        grp.add(valveBody);
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 16), this.mats.ral3000Pipe);
        wheel.position.y = 0.08;
        grp.add(wheel);
        grp.userData.inspectInfo = { kind: 'node', id: node.id, node };
        this.inspectTargets.push(grp);
      }

      this.rootGroup.add(grp);
    }

    // Detectores termocompensados reales Fenwal Detect-A-Fire® 27121 + Cabezal Antideflagrante M-SDAF EExd (88 °C)
    if (project.detectors && project.detectors.length > 0) {
      for (const det of project.detectors) {
        const fenwal = buildFenwal27121AtexDetector3D();
        fenwal.group.position.copy(cypeToThree(det.x, det.y, det.z));
        this.rootGroup.add(fenwal.group);
        this.detectorMeshes.set(det.id, { group: fenwal.group, led: fenwal.led });
      }
    }
  }

  updateSimulationVisuals(simState, hydResult, dtRealSec, elapsedSimSec) {
    if (!this.project) return;

    const pResMap = new Map();
    if (hydResult?.pipeResults) {
      for (const pr of hydResult.pipeResults) pResMap.set(pr.id, pr);
    }

    // 1. Update Pipe Metallic Colors
    for (const [pid, entry] of this.pipeMeshes.entries()) {
      const pr = pResMap.get(pid);
      const mat = entry.mesh.material;
      const qAbs = pr ? pr.absFlowLpm : 0;

      if (this.pipeColorMode === 'ral3000') {
        if (entry.isGalvPipe) {
          mat.color.setHex(qAbs > 2.0 ? 0x7dd3fc : 0x9ca3af);
        } else if (entry.pipe.role === 'aux') {
          mat.color.setHex(0xb45309);
        } else if (qAbs > 2.0) {
          mat.color.setHex(0xdc2626);
        } else {
          mat.color.setHex(0x991b1b);
        }
      } else if (this.pipeColorMode === 'pressure') {
        const uRes = hydResult?.nodeResults?.[entry.pipe.u];
        mat.color.copy(pressureToColor(uRes ? uRes.pressureBar : 0, this.project.pumpDefault.shutoffBar || 8.5));
      } else if (this.pipeColorMode === 'velocity') {
        mat.color.copy(velocityToColor(pr ? pr.velocityMs : 0));
      } else if (this.pipeColorMode === 'dn') {
        mat.color.setHex(DN_COLORS[entry.pipe.dn] || 0xef4444);
      }
    }

    // 2. Collect Active Open Sprinklers / Nozzles for Ballistic Parabolic Water System
    const elevOff = simState.elevationOffsetM || 0;
    const openEmitters = [];

    for (const [nid, nm] of this.nodeMeshes.entries()) {
      const nRes = hydResult?.nodeResults?.[nid];
      const isOpen = !!(nRes && nRes.isOpen && nRes.pressureBar > 0.05);

      if (isOpen) {
        nm.bulbMesh.visible = false; // Glass bulb shattered!
        nm.wetPatch.visible = true;
        nm.wetPatch.material.opacity = Math.min(0.52, nm.wetPatch.material.opacity + dtRealSec * 0.22);

        openEmitters.push({
          wx: nm.node.x,
          wy: nm.node.z + elevOff,
          wz: nm.node.y,
          pressureBar: nRes.pressureBar,
          isWideSpray: nm.node.orientation === 'spray_160',
          isUpright: nm.node.orientation === 'upright'
        });
      } else {
        nm.bulbMesh.visible = this.project.systemType !== 'deluge';
        if (!simState.fireActive && simState.status !== 'benchmark') {
          nm.wetPatch.visible = false;
          nm.wetPatch.material.opacity = 0;
        }
      }
    }

    // 3. Step Ballistic Water Droplets, Multi-Plume Fire/Smoke, CFD Ceiling Map & Moving Forklifts/Operators!
    this.waterSprayFX.update(openEmitters, this.project.sceneTemplate === 'camiones', elapsedSimSec);
    this.fireSmokeFX.update(simState, this.project, openEmitters.length, dtRealSec, elapsedSimSec);
    this.thermalOverlay.update(simState);
    if (this.actors) {
      const fpMode = this.fpCamera?.mode || 'off';
      this.actors.update(
        dtRealSec * (simState.timeScale || 1),
        elapsedSimSec,
        simState.fireActive || simState.delugeTripped,
        simState.fires || [],
        dtRealSec,
        this.camera,
        fpMode
      );
      const cOp = this.actors.getControlledOperator();
      if (cOp && fpMode === 'off' && this.actors.followCameraEnabled) {
        const d = this.actors._lastManualDelta;
        if (d && (Math.abs(d.x) > 1e-5 || Math.abs(d.y) > 1e-5 || Math.abs(d.z) > 1e-5)) {
          this.controls.target.add(d);
          this.camera.position.add(d);
        }
      }
    }
    if (this.evacPlan) {
      this.evacPlan.update(dtRealSec, elapsedSimSec, simState);
    }

    // 3B. Animar apertura real hacia el exterior de las puertas antipánico en emergencia o cuando cualquier personaje se acerca (< 2,4 m)
    if (this.emergencyDoors && this.emergencyDoors.length > 0) {
      const isEmerg = !!(simState.fireActive || simState.delugeTripped);
      const ops = this.actors?.operators || [];
      for (const door of this.emergencyDoors) {
        let nearPerson = false;
        for (const op of ops) {
          if (!op.rig?.group?.visible) continue;
          const p = op.rig.group.position;
          if (Math.hypot(p.x - door.x, p.z - door.z) < 2.45 && Math.abs(p.y - (door.y || 0)) < 1.6) {
            nearPerson = true;
            break;
          }
        }
        const targetAng = (isEmerg || nearPerson) ? door.maxAngle : 0.0;
        door.openAngle += (targetAng - door.openAngle) * Math.min(1, dtRealSec * 6.5);
        for (const lf of door.leaves) {
          lf.pivot.rotation.y = lf.sign * door.openAngle;
        }
      }
    }

    // 4. Update ATEX Detectors, Central Extinción LEDs, INBAL Solenoid, M710E & Exterior Siren Strobe
    let anyDetTripped = false;
    let z1Tripped = false;
    let z2Tripped = false;
    if (this.project.detectors) {
      for (const det of this.project.detectors) {
        if (det.tripped) {
          anyDetTripped = true;
          if (det.zone === 'Z1') z1Tripped = true;
          if (det.zone === 'Z2') z2Tripped = true;
        }
        const dm = this.detectorMeshes.get(det.id);
        if (dm) dm.led.material.color.setHex(det.tripped ? 0xef4444 : 0x22c55e);
      }
    }
    if (this.sirenBeaconMesh) {
      const flash = (anyDetTripped || simState.delugeTripped) && (Math.sin(elapsedSimSec * 14.0) > 0);
      this.sirenBeaconMesh.material.color.setHex(flash ? 0xff2222 : 0x7f1d1d);
    }
    if (this.extControlStation?.leds) {
      const l = this.extControlStation.leds;
      l.zone1.material.color.setHex(z1Tripped ? 0xf59e0b : 0x334155);
      l.zone2.material.color.setHex(z2Tripped ? 0xf59e0b : 0x334155);
      l.release.material.color.setHex(simState.delugeTripped ? 0xef4444 : 0x334155);
      l.hold.material.color.setHex(simState.delugeAborted ? 0x38bdf8 : 0x334155);
    }
    if (this.inbalStation?.userData?.solenoidLed) {
      this.inbalStation.userData.solenoidLed.material.color.setHex(simState.delugeTripped ? 0xef4444 : 0x22c55e);
    }
    if (this.wetAlarmStation?.userData?.notifierLed) {
      const flowAlarm = (hydResult?.openCount || 0) > 0;
      const blink = Math.sin(elapsedSimSec * 8.0) > 0;
      this.wetAlarmStation.userData.notifierLed.material.color.setHex(flowAlarm ? (blink ? 0xef4444 : 0x7f1d1d) : 0x22c55e);
    }
    if (this.project.sceneTemplate === 'camiones') {
      const stTxt = simState.delugeAborted
        ? 'BLOQUEO MANUAL [PP]'
        : (simState.delugeTripped ? 'ALARMA Z1∧Z2 → SOLENOIDE' : (anyDetTripped ? 'PREALARMA 1 ZONA (SIRENA)' : 'Supervisión Z1+Z2 OK'));
      this.updateCallout('atex_panel', 'Central Extinción (Anexo II)', stTxt, simState.delugeTripped ? 'fire' : (anyDetTripped ? 'amber' : 'dark'));
    }

    // 5. Update Twin Tank Water Levels (2 × 300 m³) & Callout Badges
    if (this.tankWaterMeshes && this.tankWaterMeshes.length > 0) {
      const sy = Math.max(0.02, simState.tankPct / 100);
      for (const wm of this.tankWaterMeshes) wm.scale.y = sy;
    }

    const activeFires = (simState.fires && simState.fires.length > 0) ? simState.fires : [];
    for (let k = 0; k < this.fireCallouts.length; k++) {
      const fc = this.fireCallouts[k];
      if (k < activeFires.length && activeFires[k].hrrKw > 5) {
        const fk = activeFires[k];
        const fPos = cypeToThree(fk.x, fk.y, fk.z || 0);
        fc.visible = true;
        fc.pos.copy(fPos).add(new THREE.Vector3(0, fk.sector === 'altillo' ? 1.8 : 2.8, 0));
        this.updateCallout(
          `fire_${k}`,
          `Foco #${k + 1} · ${Math.round(fk.hrrKw)} kW`,
          fk.sector === 'altillo' ? 'Bajo Altillo R-60' : `Techo máx: ${Math.round(simState.maxCeilingGasTempC)} °C`,
          fk.contained ? 'teal' : 'fire'
        );
      } else {
        fc.visible = false;
      }
    }

    const tankCap = this.project.pumpDefault?.tankVolumeM3 || 600;
    this.updateCallout('tank', tankCap >= 500 ? 'Reserva PCI (2×300 m³)' : `Reserva PCI (${tankCap} m³)`, `${simState.tankPct.toFixed(1)}% · ${simState.tankRemainingM3.toFixed(0)} m³`);
    const clog = simState.pumpCfg.strainerClogPct || 0;
    this.updateCallout(
      'strainer',
      'Filtro Aspiración',
      clog > 5 ? `Obstruido ${clog}% · NPSHa ${simState.npshaM.toFixed(1)}m` : `NPSHa ${simState.npshaM.toFixed(1)}m`,
      clog > 45 ? 'fire' : 'dark'
    );
    const pMode = simState.pumpCfg.activePumpMode;
    this.updateCallout('jockey', 'Jockey SILEN-07/400T2', pMode === 'jockey' ? 'EN MARCHA (≥6 bar)' : 'Auto Standby', pMode === 'jockey' ? 'teal' : 'dark');
    this.updateCallout(
      'electric',
      'Eléctrica IN-125/250B2',
      simState.blackout ? 'FALLO RED AC' : (pMode === 'electric' ? `ACTIVA (${simState.pumpCfg.electricSpeedPct}%)` : 'Auto Standby'),
      simState.blackout ? 'fire' : (pMode === 'electric' ? 'teal' : 'blue')
    );
    this.updateCallout(
      'diesel',
      'Diésel IN-125/250B2',
      pMode === 'diesel' ? 'ACTIVA 2950 RPM' : (simState.dieselStarting ? 'ARRANCANDO...' : 'Reserva Auto'),
      pMode === 'diesel' ? 'amber' : 'dark'
    );
    const vClosed = simState.pumpCfg.valveClosedPct || 0;
    this.updateCallout(
      'valve',
      this.project.systemType === 'deluge'
        ? 'Diluvio INBAL 799D03 DN100'
        : (this.project.sceneTemplate === 'oficinas_pl4' ? 'Puesto Control Reducido DN50/65' : 'Puesto Control DN150 (M710E)'),
      this.project.systemType === 'deluge'
        ? (simState.delugeTripped ? 'SOLENOIDE ACTIVO' : (simState.delugeAborted ? 'INHIBIDO [PP]' : 'Red Seca · Z1+Z2'))
        : (vClosed > 0 ? `Abierta ${100 - vClosed}%` : (hydResult?.openCount > 0 ? 'ALARMA FLUJO + GONG' : 'Abierta 100%')),
      vClosed > 35 ? 'fire' : (hydResult?.openCount > 0 ? 'teal' : 'dark')
    );

    const fpActive = this.fpCamera && this.fpCamera.update(dtRealSec, this.actors, this.project);
    if (!fpActive) {
      this.controls.update();
    }
    if (this.campus3D) {
      this.campus3D.updateAerialCalloutsVisibility(this.camera, this.controls.target);
    }
    this._renderLabels();
    this.renderer.render(this.scene, this.camera);
  }

  _renderLabels() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const v = this._tmpProjVec;
    for (const c of this.callouts) {
      if (!this.showCallouts || !c.visible) {
        if (c._lastVis !== false) {
          c.el.style.display = 'none';
          c._lastVis = false;
        }
        continue;
      }
      v.copy(c.pos).project(this.camera);
      if (v.z > 1.0 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) {
        if (c._lastVis !== false) {
          c.el.style.display = 'none';
          c._lastVis = false;
        }
        continue;
      }
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      if (c._lastVis !== true) {
        c.el.style.display = 'block';
        c._lastVis = true;
      }
      if (c._lx === undefined || Math.abs(sx - c._lx) > 0.35 || Math.abs(sy - c._ly) > 0.35) {
        c._lx = sx;
        c._ly = sy;
        c.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    }
  }
}
