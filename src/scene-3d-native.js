// ============================================================================
// MOTOR GRÁFICO 3D PROPIO DE ALTA PRECISIÓN (100% CERO CDN / CERO DEPENDENCIAS)
// Proyección en perspectiva real 3D + Iluminación direccional Lambert + Ordenación Z
// Funciona instantáneamente en vista previa integrada (CSP estricto) y offline (file://)
// ============================================================================

function nativeHexToRgb(hex) {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function nativeShadeRgbCss(rgb, factor, alpha = 1.0) {
  const r = Math.min(255, Math.max(0, Math.round(rgb[0] * factor)));
  const g = Math.min(255, Math.max(0, Math.round(rgb[1] * factor)));
  const b = Math.min(255, Math.max(0, Math.round(rgb[2] * factor)));
  return alpha >= 0.999 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
}

function nativePressureToHex(pBar, maxBar = 8.5) {
  const t = Math.max(0, Math.min(1, pBar / maxBar));
  // Red (0 bar) -> Yellow -> Green -> Cyan -> Royal Blue (maxBar)
  const h = (0.02 + 0.58 * t) * 360;
  const s = 0.86, l = 0.46;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else { r = x; b = c; }
  return ((Math.round((r + m) * 255) << 16) | (Math.round((g + m) * 255) << 8) | Math.round((b + m) * 255));
}

function nativeVelocityToHex(vMs) {
  if (vMs < 0.02) return 0x64748b;
  if (vMs <= 3.0) return 0x10b981;
  if (vMs <= 6.0) return 0xf59e0b;
  if (vMs <= 10.0) return 0xf97316;
  return 0xef4444;
}

const NATIVE_DN_COLORS = {
  20: 0x38bdf8, 25: 0x06b6d4, 32: 0x14b8a6, 40: 0x22c55e, 50: 0x84cc16,
  65: 0xeab308, 80: 0xf97316, 100: 0xef4444, 125: 0xd946ef, 150: 0x8b5cf6, 200: 0x6366f1
};

// Light direction normalized: sun from front-top-right
const NATIVE_SUN_DIR = [0.51, 0.76, -0.40];

// Cube 8 vertices offsets & 6 faces (CCW outward)
const NATIVE_BOX_VERTS = [
  [-0.5, -0.5, -0.5], [ 0.5, -0.5, -0.5], [ 0.5,  0.5, -0.5], [-0.5,  0.5, -0.5],
  [-0.5, -0.5,  0.5], [ 0.5, -0.5,  0.5], [ 0.5,  0.5,  0.5], [-0.5,  0.5,  0.5]
];
const NATIVE_BOX_FACES = [
  { idx: [0, 3, 2, 1], n: [ 0,  0, -1] }, // Front (-Z)
  { idx: [4, 5, 6, 7], n: [ 0,  0,  1] }, // Back (+Z)
  { idx: [0, 4, 7, 3], n: [-1,  0,  0] }, // Left (-X)
  { idx: [1, 2, 6, 5], n: [ 1,  0,  0] }, // Right (+X)
  { idx: [3, 7, 6, 2], n: [ 0,  1,  0] }, // Top (+Y)
  { idx: [0, 1, 5, 4], n: [ 0, -1,  0] }  // Bottom (-Y)
];

export class PciScene3DNative {
  constructor(containerEl, callbacks = {}) {
    this.container = containerEl;
    this.callbacks = callbacks;
    this.isNative2DFallback = true;

    this.canvas = document.createElement('canvas');
    this.canvas.style.position = 'absolute';
    this.canvas.style.inset = '0';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    this.canvas.style.cursor = 'grab';
    window.__pciClearBootWatchdog?.();
    containerEl.innerHTML = '';
    containerEl.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    this.labelLayer = document.createElement('div');
    this.labelLayer.className = 'scene-label-layer';
    containerEl.appendChild(this.labelLayer);

    this.callouts = [];
    this.showCallouts = true;
    this.pipeColorMode = 'ral3000';
    this.pickFireMode = false;

    // Orbit Camera State (World: X = length, Y = elevation, Z = depth)
    this.cam = {
      tx: 24, ty: 3.2, tz: 9.5,
      yaw: 0.52,
      pitch: 0.46,
      dist: 48,
      fovRad: (42 * Math.PI) / 180,
      pos: [0, 20, -30],
      fwd: [0, 0, 1],
      right: [1, 0, 0],
      up: [0, 1, 0],
      focal: 600,
      w: 800,
      h: 600
    };

    this.staticBoxes = [];
    this.staticCylinders = [];
    this.staticPolys = [];
    this.screenPickNodes = [];
    this.screenPickPipes = [];
    this.hoverWorldPt = null;

    // Smoke & flow pulse pools
    this.smokePool = Array.from({ length: 30 }, () => ({
      age: Math.random() * 3.2,
      life: 2.4 + Math.random() * 1.4,
      vx: (Math.random() - 0.5) * 0.65,
      vz: (Math.random() - 0.5) * 0.65
    }));
    this.flowPulses = Array.from({ length: 65 }, (_, i) => ({ t: Math.random(), idx: i }));

    this.fireTruckX = -15;
    this.fireTruckTargetX = 8;

    // Compatibilidad completa con PlatformV2UIController, VideoExporter y ReportBuilder
    const makeVecStub = (x, y, z) => {
      const v = {
        x, y, z,
        set(nx, ny, nz) { v.x = nx; v.y = ny; v.z = nz; return v; },
        copy(o) { if (o) { v.x = o.x; v.y = o.y; v.z = o.z; } return v; },
        clone() { return makeVecStub(v.x, v.y, v.z); }
      };
      return v;
    };
    this.renderer = { domElement: this.canvas, render: () => {} };
    this.camera = { position: makeVecStub(0, 20, -30) };
    this.controls = { target: makeVecStub(24, 3.2, 9.5), update: () => {} };
    this.fireReticle = { visible: false };
    this.fpCamera = { mode: 'off', onModeChange: null };
    this.campus3D = { enabled: true };
    this.actors = {
      operators: [],
      forklifts: [],
      controlledIndex: -1,
      followCameraEnabled: true,
      _manualKeys: new Set(),
      _virtualMove: { up: false, down: false, left: false, right: false, sprint: false },
      onControlledChange: null,
      getControlledOperator: () => null,
      setControlledOperator: () => null,
      cycleControlledOperator: () => null,
      setManualKey: () => {},
      setVirtualDirection: () => {},
      clearManualInputs: () => {},
      getEvacuationTelemetry: () => ({ totalPeople: 0, safeCount: 0, allSafe: false, elapsedSec: 0, people: [], forklifts: [] })
    };
    this.cadFloorEnabled = false;
    this.thermalEnabled = false;
    this.evacPlanEnabled = false;
    this.evacPlan = {
      isVisible: () => this.evacPlanEnabled,
      setVisible: (v) => { this.evacPlanEnabled = !!v; }
    };
    this.biesHydrants = {
      coverageEnabled: false,
      placeMode: null,
      lastStats: { bieCount: 0, hydrantCount: 0, coveragePct30: 100, uncoveredM2: 0, worstDistM: 18 },
      toggleCoverageOverlay: () => {
        this.biesHydrants.coverageEnabled = !this.biesHydrants.coverageEnabled;
        this._recalcNativeBieStats();
        return this.biesHydrants.coverageEnabled;
      },
      addEquipmentAtPoint: (proj, mode, x, y) => {
        if (mode === 'HYDRANT_100') {
          proj.hydrants = proj.hydrants || [];
          proj.hydrants.push({ id: `HID_${proj.hydrants.length + 1}`, label: `Hidrante DN100 #${proj.hydrants.length + 1}`, dn: 100, x, y, radiusM: 40 });
        } else {
          proj.bies = proj.bies || [];
          proj.bies.push({ id: `BIE_${proj.bies.length + 1}`, label: `BIE-${proj.bies.length + 1} (${mode === 'BIE_45' ? 'Ø45' : 'Ø25'})`, type: mode, x, y, hoseM: 25, jetM: 5 });
        }
        this.biesHydrants.placeMode = null;
        this.biesHydrants.coverageEnabled = true;
        return this._recalcNativeBieStats();
      }
    };

    this._bindEvents();
    this.resize();
  }

  _recalcNativeBieStats() {
    const p = this.projectData;
    const bies = p?.bies || [];
    const hyds = p?.hydrants || [];
    const st = { bieCount: bies.length, hydrantCount: hyds.length, coveragePct30: bies.length > 0 ? 100 : 0, uncoveredM2: 0, worstDistM: bies.length > 0 ? 22 : 40 };
    this.biesHydrants.lastStats = st;
    return st;
  }

  _syncAtmosphereToCampus() {}

  setFirstPersonMode() {
    const b = document.getElementById('statusBanner');
    if (b) b.textContent = 'ℹ Modo Compatible 3D (Canvas 2D sin WebGL): usa ratón para orbitar/zoom. Para 1ª persona, activa aceleración gráfica en Chrome y reinicia.';
    return 'off';
  }

  toggleCadFloorPlan() {
    this.cadFloorEnabled = !this.cadFloorEnabled;
    return this.cadFloorEnabled;
  }

  toggleCampusSurroundings() {
    this.campus3D.enabled = !this.campus3D.enabled;
    return this.campus3D.enabled;
  }

  toggleThermalContour() {
    this.thermalEnabled = !this.thermalEnabled;
    return this.thermalEnabled;
  }

  toggleEvacuationPlan() {
    this.evacPlanEnabled = !this.evacPlanEnabled;
    return this.evacPlanEnabled;
  }

  focusOnActor() {}

  setCameraPreset(preset = 'overview') {
    if (!this.projectData) return;
    if (preset === 'altillo' && this.projectData.sceneTemplate === 'nave12') {
      this.cam.tx = 44.0; this.cam.ty = 2.0; this.cam.tz = 9.8;
      this.cam.yaw = 0.08; this.cam.pitch = 0.14; this.cam.dist = 18.0;
    } else if (preset === 'altillo' && this.projectData.sceneTemplate === 'oficinas_pl4') {
      this.cam.tx = 11.5; this.cam.ty = 2.4; this.cam.tz = 4.6;
      this.cam.yaw = 0.55; this.cam.pitch = 0.22; this.cam.dist = 14.5;
    } else if (preset === 'campus') {
      this.cam.yaw = 0.65; this.cam.pitch = 0.62; this.cam.dist = 82.0;
    } else {
      this.resetCamera();
    }
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());
    if (window.ResizeObserver) {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(this.container);
    }

    let dragging = false;
    let dragBtn = 0;
    let lastX = 0, lastY = 0;
    let downX = 0, downY = 0;

    this.canvas.addEventListener('contextmenu', e => e.preventDefault());

    this.canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      dragBtn = e.button;
      lastX = downX = e.clientX;
      lastY = downY = e.clientY;
      this.canvas.setPointerCapture(e.pointerId);
      if (!this.pickFireMode && !e.shiftKey) this.canvas.style.cursor = 'grabbing';
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;

        if (dragBtn === 0 && !this.pickFireMode && !e.shiftKey) {
          this.cam.yaw -= dx * 0.0065;
          this.cam.pitch = Math.max(0.08, Math.min(1.46, this.cam.pitch + dy * 0.0065));
        } else if (dragBtn === 2 || dragBtn === 1) {
          const panScale = this.cam.dist * 0.0014;
          this.cam.tx -= (this.cam.right[0] * dx - this.cam.up[0] * dy) * panScale;
          this.cam.ty -= (this.cam.right[1] * dx - this.cam.up[1] * dy) * panScale;
          this.cam.tz -= (this.cam.right[2] * dx - this.cam.up[2] * dy) * panScale;
        }
        return;
      }

      if (this.pickFireMode || e.shiftKey) {
        this.canvas.style.cursor = 'crosshair';
        this.hoverWorldPt = this._screenToFloorPoint(mx, my, 0);
      } else {
        this.hoverWorldPt = null;
        const hit = this._findNearestInteractive(mx, my);
        this.canvas.style.cursor = hit ? 'pointer' : 'grab';
      }
    });

    this.canvas.addEventListener('pointerup', (e) => {
      dragging = false;
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      if (Math.hypot(e.clientX - downX, e.clientY - downY) <= 5 && e.button === 0) {
        if (this.biesHydrants?.placeMode) {
          const pt = this._screenToFloorPoint(mx, my, 0);
          if (pt && this.callbacks.onPlaceEquipment) {
            const m = this.biesHydrants.placeMode;
            this.biesHydrants.placeMode = null;
            this.callbacks.onPlaceEquipment(m, { x: pt[0], y: pt[2], z: 0 });
          }
          return;
        }
        if (this.pickFireMode || e.shiftKey) {
          const pt = this._screenToFloorPoint(mx, my, 0);
          if (pt && this.callbacks.onPickFirePoint) {
            if (!this.pickFireMode) this.hoverWorldPt = null;
            this.callbacks.onPickFirePoint({ x: pt[0], y: pt[2], z: 0 });
          }
          return;
        }
        const hit = this._findNearestInteractive(mx, my);
        if (hit && this.callbacks.onSelectElement) {
          this.callbacks.onSelectElement(hit);
        }
      }
      this.canvas.style.cursor = this.pickFireMode ? 'crosshair' : 'grab';
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.10 : 0.91;
      this.cam.dist = Math.max(5.5, Math.min(165, this.cam.dist * factor));
    }, { passive: false });
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || (window.innerHeight - 44));
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dpr = dpr;
    this.cam.w = w;
    this.cam.h = h;
    this.cam.focal = (h * 0.5) / Math.tan(this.cam.fovRad * 0.5);
  }

  _updateCameraBasis() {
    const c = this.cam;
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);

    c.pos[0] = c.tx + c.dist * cp * sy;
    c.pos[1] = c.ty + c.dist * sp;
    c.pos[2] = c.tz - c.dist * cp * cy;

    let fx = c.tx - c.pos[0], fy = c.ty - c.pos[1], fz = c.tz - c.pos[2];
    const fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl; fy /= fl; fz /= fl;
    c.fwd = [fx, fy, fz];

    // right = normalize(cross(fwd, worldUp[0,1,0])) = normalize([-fz, 0, fx])
    let rx = -fz, ry = 0, rz = fx;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl; rz /= rl;
    c.right = [rx, ry, rz];

    // up = cross(right, fwd)
    c.up = [
      ry * fz - rz * fy,
      rz * fx - rx * fz,
      rx * fy - ry * fx
    ];
  }

  project(wx, wy, wz) {
    const c = this.cam;
    const dx = wx - c.pos[0];
    const dy = wy - c.pos[1];
    const dz = wz - c.pos[2];

    const zc = dx * c.fwd[0] + dy * c.fwd[1] + dz * c.fwd[2];
    if (zc <= 0.35) return null;
    const xc = dx * c.right[0] + dy * c.right[1] + dz * c.right[2];
    const yc = dx * c.up[0] + dy * c.up[1] + dz * c.up[2];

    const inv = c.focal / zc;
    return {
      x: c.w * 0.5 + xc * inv,
      y: c.h * 0.5 - yc * inv,
      zc,
      scale: inv
    };
  }

  _screenToFloorPoint(mx, my, planeY = 0) {
    this._updateCameraBasis();
    const c = this.cam;
    const nx = (mx - c.w * 0.5) / c.focal;
    const ny = (c.h * 0.5 - my) / c.focal;

    const rdx = c.fwd[0] + nx * c.right[0] + ny * c.up[0];
    const rdy = c.fwd[1] + nx * c.right[1] + ny * c.up[1];
    const rdz = c.fwd[2] + nx * c.right[2] + ny * c.up[2];

    if (Math.abs(rdy) < 1e-4) return null;
    const t = (planeY - c.pos[1]) / rdy;
    if (t <= 0 || t > 350) return null;

    const wx = c.pos[0] + t * rdx;
    const wz = c.pos[2] + t * rdz;
    const dim = this.projectData?.dimensions || { lengthX: 40, widthY: 20 };
    if (wx < -4 || wx > dim.lengthX + 4 || wz < -5 || wz > dim.widthY + 4) return null;
    return [wx, planeY, wz];
  }

  _findNearestInteractive(mx, my) {
    let best = null;
    let bestDist = 14;
    for (const sn of this.screenPickNodes) {
      const d = Math.hypot(mx - sn.sx, my - sn.sy);
      if (d < bestDist) {
        bestDist = d;
        best = sn.info;
      }
    }
    if (best) return best;

    // Check distance to projected pipe segments
    let bestPipeDist = 7;
    for (const sp of this.screenPickPipes) {
      const vx = sp.x2 - sp.x1, vy = sp.y2 - sp.y1;
      const len2 = vx * vx + vy * vy;
      const u = len2 > 1 ? Math.max(0, Math.min(1, ((mx - sp.x1) * vx + (my - sp.y1) * vy) / len2)) : 0;
      const px = sp.x1 + u * vx, py = sp.y1 + u * vy;
      const d = Math.hypot(mx - px, my - py);
      if (d < bestPipeDist) {
        bestPipeDist = d;
        best = sp.info;
      }
    }
    return best;
  }

  addCallout(key, title, subtitle, posArr, variant = 'dark') {
    const el = document.createElement('div');
    el.className = `callout-badge callout-${variant}`;
    el.innerHTML = `<div class="cb-title">${title}</div><div class="cb-sub">${subtitle}</div>`;
    this.labelLayer.appendChild(el);
    const item = { key, el, pos: posArr.slice(), visible: true };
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

  loadProject(project) {
    this.projectData = project;
    this.staticBoxes = [];
    this.staticCylinders = [];
    this.staticPolys = [];
    this.labelLayer.innerHTML = '';
    this.callouts = [];

    const dim = project.dimensions || { lengthX: 30, widthY: 18, eaveZ: 6, ridgeZ: 7.5 };
    this._buildStreetGeometry(project, dim);

    if (project.sceneTemplate === 'nave12') {
      this._buildNave12Geometry(dim);
    } else if (project.sceneTemplate === 'camiones') {
      this._buildCamionesGeometry(dim);
    } else if (project.sceneTemplate === 'oficinas_pl4') {
      this._buildOficinasPlanta4Geometry(dim);
    } else {
      this._buildAutoWarehouseGeometry(project, dim);
    }
    this._recalcNativeBieStats();

    const supNode = project.network.nodes.find(n => String(n.id) === String(project.network.supplyNodeId)) || project.network.nodes[0];
    this._buildPumpRoomGeometry(project, supNode);

    this.fireCallout = this.addCallout('fire', 'Pluma de Fuego', 'En espera', [0, 3, 0], 'fire');
    this.fireCallout.visible = false;

    this.resetCamera();
  }

  resetCamera() {
    if (!this.projectData) return;
    const dim = this.projectData.dimensions;
    if (this.projectData.sceneTemplate === 'camiones') {
      this.cam.tx = 4.8; this.cam.ty = 1.3; this.cam.tz = 0.6;
      this.cam.yaw = 0.54; this.cam.pitch = 0.43; this.cam.dist = 17.5;
    } else if (this.projectData.sceneTemplate === 'nave12') {
      this.cam.tx = 25.0; this.cam.ty = 3.0; this.cam.tz = 8.5;
      this.cam.yaw = 0.44; this.cam.pitch = 0.45; this.cam.dist = 43.0;
    } else {
      this.cam.tx = dim.lengthX * 0.5;
      this.cam.ty = dim.eaveZ * 0.42;
      this.cam.tz = dim.widthY * 0.5;
      this.cam.yaw = 0.48;
      this.cam.pitch = 0.46;
      this.cam.dist = Math.max(19, Math.hypot(dim.lengthX, dim.widthY) * 1.02);
    }
  }

  _addBox(cx, cy, cz, sx, sy, sz, hex, alpha = 1.0, edgeAlpha = 0.16) {
    this.staticBoxes.push({ cx, cy, cz, sx, sy, sz, rgb: nativeHexToRgb(hex), alpha, edgeAlpha });
  }

  _addPoly(verts, normal, hex, alpha = 1.0, stroke = null) {
    this.staticPolys.push({ verts, normal, rgb: nativeHexToRgb(hex), alpha, stroke });
  }

  _buildOficinasPlanta4Geometry(dim) {
    const L = dim.lengthX || 18.6;
    const W = dim.widthY || 9.3;
    const H = dim.eaveZ || 5.65;
    this._addBox(L * 0.5, -0.06, W * 0.5, L + 0.6, 0.12, W + 0.6, 0xd6d3d1, 1.0, 0.15);
    this._addBox(L * 0.5, H * 0.5, W, L, H, 0.22, 0xe2e8f0, 0.90, 0.12);
    this._addBox(0, H * 0.5, W * 0.5, 0.22, H, W, 0xcbd5e1, 0.88, 0.12);
    this._addBox(L, H * 0.5, W * 0.5, 0.22, H, W, 0xe2e8f0, 0.50, 0.12);
    this._addBox(6.2, H * 0.48, W * 0.5, 0.12, H * 0.92, W * 0.88, 0x93c5fd, 0.25, 0.18);
    this._addBox(3.1, 0.75, 4.65, 3.8, 0.10, 1.4, 0x92400e, 1.0, 0.2);
    this._addBox(0.18, 2.1, 4.65, 0.18, 2.8, 5.2, 0x15803d, 0.95, 0.15);
    for (let ix = 0; ix < 3; ix++) {
      for (let iz = 0; iz < 2; iz++) {
        this._addBox(8.6 + ix * 3.1, 0.74, 2.6 + iz * 3.8, 2.2, 0.08, 1.35, 0xf8fafc, 1.0, 0.2);
      }
    }
    this._addBox(16.2, 0.45, 7.8, 2.8, 0.75, 1.0, 0x10b981, 0.95, 0.2);
    this._addBox(17.7, 0.35, 0.9, 1.1, 0.65, 1.2, 0xb91c1c, 0.95, 0.2);
    this.addCallout('oficinas_roof', 'Planta 4 · Malla Espacial', '18 Rociadores K-80 (RO3)', [L * 0.5, H + 0.4, W * 0.5], 'dark');
  }

  _buildStreetGeometry(project, dim) {
    const streetZ = project.sceneTemplate === 'camiones' ? -7.0 : -8.5;
    const streetLen = Math.max(46, dim.lengthX + 24);
    this.streetZ = streetZ;
    this.fireTruckTargetX = dim.lengthX * 0.22;
    this.fireTruckX = this.fireTruckTargetX - 22;

    // Asphalt road
    this._addBox(dim.lengthX * 0.5, -0.05, streetZ, streetLen, 0.10, 6.2, 0x334155, 1.0, 0.1);
    // Sidewalk curb
    this._addBox(dim.lengthX * 0.5, 0.04, streetZ + 3.4, streetLen, 0.12, 0.7, 0x94a3b8, 1.0, 0.15);
    // Yellow road center dashes
    for (let x = -8; x < dim.lengthX + 10; x += 3.6) {
      this._addBox(x, 0.01, streetZ, 1.6, 0.02, 0.16, 0xfacc15, 1.0, 0);
    }
    // Yellow safety bollards
    for (let x = 0; x <= dim.lengthX + 4; x += 6.0) {
      this._addBox(x, 0.42, streetZ + 3.45, 0.16, 0.84, 0.16, 0xf59e0b, 1.0, 0.25);
    }
  }

  _buildPumpRoomGeometry(project, supNode) {
    const sx = supNode.x;
    const sz = Math.min(-3.2, supNode.y - 2.6);
    const sy = Math.min(0, supNode.z);
    this.pumpRoomOrigin = [sx, sy, sz];

    // Pump house concrete slab
    this._addBox(sx - 1.5, sy - 0.10, sz, 8.6, 0.20, 4.2, 0x94a3b8, 1.0, 0.22);
    // Cutaway back glass/concrete wall
    this._addBox(sx - 1.5, sy + 1.45, sz + 2.0, 8.6, 2.9, 0.14, 0xe2e8f0, 0.45, 0.2);

    // Suction header pipe
    this.staticCylinders.push({ p1: [sx - 2.8, sy + 0.42, sz + 0.75], p2: [sx + 2.1, sy + 0.42, sz + 0.75], r: 0.11, hex: 0xb91c1c });

    // Jockey pump (vertical teal unit)
    this._addBox(sx - 1.15, sy + 0.58, sz - 0.35, 0.36, 1.15, 0.36, 0x0d9488, 1.0, 0.25);

    // Main Electric Pump (skid + red volute + blue motor)
    this._addBox(sx + 0.30, sy + 0.08, sz - 0.35, 1.35, 0.15, 0.68, 0x334155, 1.0, 0.2);
    this._addBox(sx - 0.08, sy + 0.48, sz - 0.35, 0.38, 0.66, 0.62, 0xdc2626, 1.0, 0.25);
    this._addBox(sx + 0.52, sy + 0.45, sz - 0.35, 0.68, 0.52, 0.52, 0x1d4ed8, 1.0, 0.25);

    // Standby Diesel Pump (skid + red volute + yellow diesel engine + exhaust)
    this._addBox(sx + 1.95, sy + 0.08, sz - 0.35, 1.50, 0.15, 0.72, 0x334155, 1.0, 0.2);
    this._addBox(sx + 1.45, sy + 0.48, sz - 0.35, 0.38, 0.66, 0.62, 0xdc2626, 1.0, 0.25);
    this._addBox(sx + 2.12, sy + 0.52, sz - 0.35, 0.84, 0.72, 0.58, 0xeab308, 1.0, 0.25);
    this.staticCylinders.push({ p1: [sx + 2.35, sy + 0.88, sz - 0.35], p2: [sx + 2.35, sy + 2.05, sz - 0.35], r: 0.05, hex: 0x475569 });

    // PPE Engineer beside pump room
    this._addBox(sx - 2.35, sy + 0.42, sz - 1.45, 0.26, 0.84, 0.22, 0x1e3a8a, 1.0, 0.2); // trousers
    this._addBox(sx - 2.35, sy + 1.12, sz - 1.45, 0.34, 0.62, 0.24, 0xeab308, 1.0, 0.2); // hi-vis vest
    this._addBox(sx - 2.35, sy + 1.58, sz - 1.45, 0.26, 0.28, 0.26, 0xfacc15, 1.0, 0.2); // safety helmet

    // Callout Badges
    this.addCallout('tank', 'Aljibe PCI', `100% · ${project.pumpDefault.tankVolumeM3} m³`, [sx - 4.1, sy + 3.55, sz], 'dark');
    this.addCallout('strainer', 'Aspiración y Filtro', 'Limpio · NPSHa OK', [sx - 2.0, sy + 1.05, sz + 0.75], 'dark');
    this.addCallout('jockey', 'Bomba Jockey', 'Mantenimiento Presión', [sx - 1.15, sy + 1.45, sz - 0.35], 'teal');
    this.addCallout('electric', 'Bomba Eléctrica Principal', 'Auto En Espera', [sx + 0.35, sy + 1.25, sz - 0.35], 'blue');
    this.addCallout('diesel', 'Bomba Diésel Reserva', 'Auto Reserva', [sx + 2.05, sy + 1.85, sz - 0.35], 'amber');
    this.addCallout(
      'valve',
      project.systemType === 'deluge' ? 'Puesto Diluvio INBAL DN100' : 'Puesto de Control DN150',
      'Válvula Abierta 100%',
      [supNode.x, supNode.z + 1.9, supNode.y + 0.5],
      'dark'
    );
  }

  _buildNave12Geometry(dim) {
    // Concrete floor slab (49.5 x 20.0 m)
    this._addBox(dim.lengthX * 0.5, -0.12, dim.widthY * 0.5, dim.lengthX, 0.24, dim.widthY, 0xe2e8f0, 1.0, 0.22);

    // Cutaway North Wall (Z = 20 m) & West Wall (X = 0 m)
    this._addBox(dim.lengthX * 0.5, dim.eaveZ * 0.5, dim.widthY + 0.12, dim.lengthX, dim.eaveZ, 0.24, 0xf8fafc, 1.0, 0.2);
    this._addBox(-0.12, dim.eaveZ * 0.5, dim.widthY * 0.5, 0.24, dim.eaveZ, dim.widthY, 0xf1f5f9, 1.0, 0.2);

    // West gable triangle polygon
    this._addPoly(
      [[0, dim.eaveZ, 0], [0, dim.ridgeZ, dim.widthY * 0.5], [0, dim.eaveZ, dim.widthY]],
      [1, 0, 0], 0xf1f5f9, 0.92, 'rgba(100,116,139,0.3)'
    );

    // Structural steel columns along South & North façades
    for (let x = 0; x <= 40; x += 6.66) {
      this._addBox(x, dim.eaveZ * 0.5, 0, 0.26, dim.eaveZ, 0.26, 0x64748b, 1.0, 0.25);
      this._addBox(x, dim.eaveZ * 0.5, dim.widthY, 0.26, dim.eaveZ, 0.26, 0x64748b, 1.0, 0.25);
    }

    // Translucent Gable Roof Planes
    this._addPoly(
      [[0, dim.eaveZ + 0.12, 0], [40, dim.eaveZ + 0.12, 0], [40, dim.ridgeZ + 0.12, 10], [0, dim.ridgeZ + 0.12, 10]],
      [0, 0.95, -0.3], 0xcbd5e1, 0.16, 'rgba(100,116,139,0.28)'
    );
    this._addPoly(
      [[0, dim.ridgeZ + 0.12, 10], [40, dim.ridgeZ + 0.12, 10], [40, dim.eaveZ + 0.12, 20], [0, dim.eaveZ + 0.12, 20]],
      [0, 0.95, 0.3], 0xcbd5e1, 0.16, 'rgba(100,116,139,0.28)'
    );

    // 4 Rows of Industrial Pallet Racks ST4 (Blue frames + Orange beams + Yellow pallet cargo)
    this._buildRackRow3D(2.4, 36.6, 1.55, 1.05, 4.8, 3);
    this._buildRackRow3D(2.4, 36.6, 6.45, 2.00, 5.2, 3);
    this._buildRackRow3D(2.4, 36.6, 13.55, 2.00, 5.2, 3);
    this._buildRackRow3D(2.4, 36.6, 18.45, 1.05, 4.8, 3);

    // Compartmented R-60 Mezzanine (Altillo: X = 40..49.5 m, slab at Y = 2.85 m)
    this._addBox(44.75, 2.85, 10.0, 9.5, 0.22, 20.0, 0x94a3b8, 0.95, 0.28);
    this._addBox(44.75, 4.45, 10.0, 9.4, 3.0, 19.8, 0xe2e8f0, 0.26, 0.22);

    // Floor pallets ST1 under Mezzanine (<= 1.70 m)
    for (let x = 41.8; x <= 47.8; x += 3.0) {
      for (const z of [3.5, 10.0, 16.2]) {
        this._addBox(x, 0.68, z, 1.7, 1.35, 1.5, 0xd97706, 1.0, 0.22);
      }
    }
  }

  _buildRackRow3D(xStart, xEnd, zCenter, depthZ, heightY, levels) {
    const bay = 3.42;
    for (let x = xStart; x <= xEnd; x += bay) {
      // Blue vertical uprights
      this._addBox(x, heightY * 0.5, zCenter - depthZ * 0.46, 0.12, heightY, 0.12, 0x1d4ed8, 1.0, 0.15);
      this._addBox(x, heightY * 0.5, zCenter + depthZ * 0.46, 0.12, heightY, 0.12, 0x1d4ed8, 1.0, 0.15);

      if (x + bay <= xEnd + 0.3) {
        const cx = x + bay * 0.5;
        for (let lv = 1; lv <= levels; lv++) {
          const ly = (lv / levels) * (heightY - 0.65);
          // Orange longitudinal beam
          this._addBox(cx, ly, zCenter - depthZ * 0.46, bay, 0.11, 0.08, 0xf97316, 1.0, 0.1);
          this._addBox(cx, ly, zCenter + depthZ * 0.46, bay, 0.11, 0.08, 0xf97316, 1.0, 0.1);
          // Palletized cargo box
          this._addBox(cx, ly + 0.50, zCenter, bay * 0.80, 0.88, depthZ * 0.80, 0xeab308, 1.0, 0.18);
        }
      }
    }
  }

  _buildCamionesGeometry() {
    // Concrete pad + spill drainage trench grate
    this._addBox(4.5, -0.12, 1.5, 16.2, 0.24, 12.2, 0xe2e8f0, 1.0, 0.22);
    this._addBox(3.8, 0.02, -1.55, 11.4, 0.04, 3.5, 0x475569, 1.0, 0.25);

    // Structural Steel Gantry (+2.44 m, X = 0..7 m, Z = 0..4 m)
    for (const [px, pz] of [[0, 0], [3.5, 0], [7.0, 0], [0, 4.0], [3.5, 4.0], [7.0, 4.0]]) {
      this._addBox(px, 1.25, pz, 0.22, 2.50, 0.22, 0x334155, 1.0, 0.25);
    }
    this._addBox(3.5, 2.42, 0.0, 7.24, 0.20, 0.20, 0x334155, 1.0, 0.22);
    this._addBox(3.5, 2.42, 4.0, 7.24, 0.20, 0.20, 0x334155, 1.0, 0.22);
    for (const px of [0, 3.5, 7.0]) {
      this._addBox(px, 2.42, 2.0, 0.20, 0.20, 4.2, 0x334155, 1.0, 0.22);
    }

    // Yellow Tramex Walkway (+2.46 m) + Safety Handrail + U-Staircase
    this._addBox(4.4, 2.46, 0.72, 5.2, 0.08, 1.35, 0xfacc15, 0.88, 0.25);
    this._addBox(4.4, 3.00, 0.06, 5.2, 0.06, 0.06, 0xf59e0b, 1.0, 0.2);
    for (let s = 0; s < 9; s++) {
      this._addBox(1.8 + s * 0.26, 0.24 + s * 0.24, 2.8, 0.28, 0.07, 0.92, 0xfacc15, 0.9, 0.2);
    }

    // Articulated Solvent Tanker Truck APQ-1 (White Tractor Cab + Chassis + Wheels + Horizontal Tank)
    // Tractor cab at X = -0.55, Z = -1.55
    this._addBox(-0.55, 1.55, -1.55, 2.1, 2.25, 2.15, 0xf8fafc, 1.0, 0.25);
    this._addBox(-1.58, 1.95, -1.55, 0.12, 0.82, 1.88, 0x0f172a, 1.0, 0.1); // windshield
    this._addBox(3.8, 0.68, -1.55, 9.6, 0.22, 1.85, 0x334155, 1.0, 0.2);     // trailer chassis
    this._addBox(8.62, 1.65, -1.55, 0.08, 0.36, 0.48, 0xf97316, 1.0, 0.3);    // ADR 33/1203 orange plate

    // Wheels
    for (const wx of [-0.8, 0.6, 5.9, 7.0, 8.1]) {
      this._addBox(wx, 0.44, -2.52, 0.82, 0.82, 0.28, 0x1e293b, 1.0, 0.2);
      this._addBox(wx, 0.44, -0.58, 0.82, 0.82, 0.28, 0x1e293b, 1.0, 0.2);
    }
    this.hasTankerCylinder = true;
  }

  _buildAutoWarehouseGeometry(project, dim) {
    this._addBox(dim.lengthX * 0.5, -0.12, dim.widthY * 0.5, dim.lengthX + 2, 0.24, dim.widthY + 2, 0xe2e8f0, 1.0, 0.22);
    this._addBox(dim.lengthX * 0.5, dim.eaveZ * 0.5, dim.widthY + 1.0, dim.lengthX + 2, dim.eaveZ, 0.22, 0xf8fafc, 1.0, 0.2);
    this._addBox(-1.0, dim.eaveZ * 0.5, dim.widthY * 0.5, 0.22, dim.eaveZ, dim.widthY + 2, 0xf1f5f9, 1.0, 0.2);
    this._addPoly(
      [[-1, dim.ridgeZ + 0.15, -1], [dim.lengthX + 1, dim.ridgeZ + 0.15, -1], [dim.lengthX + 1, dim.ridgeZ + 0.15, dim.widthY + 1], [-1, dim.ridgeZ + 0.15, dim.widthY + 1]],
      [0, 1, 0], 0xcbd5e1, 0.15, 'rgba(100,116,139,0.28)'
    );
    if (project.hasRacks && dim.eaveZ >= 4.0) {
      const rh = Math.min(5.0, dim.eaveZ - 1.2);
      for (let z = 3.0; z < dim.widthY - 2.5; z += 5.6) {
        this._buildRackRow3D(1.8, Math.max(5.0, dim.lengthX - 2.0), z, 1.5, rh, 3);
      }
    }
  }

  _enqueueBox(queue, box) {
    const { cx, cy, cz, sx, sy, sz, rgb, alpha, edgeAlpha } = box;
    const worldVerts = new Array(8);
    const projVerts = new Array(8);

    for (let i = 0; i < 8; i++) {
      const bv = NATIVE_BOX_VERTS[i];
      const wx = cx + bv[0] * sx;
      const wy = cy + bv[1] * sy;
      const wz = cz + bv[2] * sz;
      worldVerts[i] = [wx, wy, wz];
      projVerts[i] = this.project(wx, wy, wz);
      if (!projVerts[i]) return; // clipped near camera
    }

    for (let f = 0; f < 6; f++) {
      const face = NATIVE_BOX_FACES[f];
      const n = face.n;
      const fcx = cx + n[0] * sx * 0.5;
      const fcy = cy + n[1] * sy * 0.5;
      const fcz = cz + n[2] * sz * 0.5;

      // Back-face culling for opaque boxes
      const vdx = this.cam.pos[0] - fcx;
      const vdy = this.cam.pos[1] - fcy;
      const vdz = this.cam.pos[2] - fcz;
      const facing = vdx * n[0] + vdy * n[1] + vdz * n[2];
      if (alpha >= 0.98 && facing <= 0) continue;

      const p0 = projVerts[face.idx[0]];
      const p1 = projVerts[face.idx[1]];
      const p2 = projVerts[face.idx[2]];
      const p3 = projVerts[face.idx[3]];

      const depth = (p0.zc + p1.zc + p2.zc + p3.zc) * 0.25 + (alpha < 0.98 ? -0.05 : 0);
      const dotSun = Math.max(0, n[0] * NATIVE_SUN_DIR[0] + n[1] * NATIVE_SUN_DIR[1] + n[2] * NATIVE_SUN_DIR[2]);
      const shade = 0.60 + 0.40 * dotSun;
      const fillStyle = nativeShadeRgbCss(rgb, shade, alpha);
      const strokeStyle = edgeAlpha > 0 ? `rgba(15,23,42,${edgeAlpha})` : null;

      queue.push({
        depth,
        draw: (ctx) => {
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.lineTo(p3.x, p3.y);
          ctx.closePath();
          ctx.fillStyle = fillStyle;
          ctx.fill();
          if (strokeStyle) {
            ctx.strokeStyle = strokeStyle;
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        }
      });
    }
  }

  _enqueuePoly3D(queue, poly) {
    const pts = [];
    let zSum = 0;
    for (const v of poly.verts) {
      const p = this.project(v[0], v[1], v[2]);
      if (!p) return;
      pts.push(p);
      zSum += p.zc;
    }
    const n = poly.normal;
    const dotSun = Math.abs(n[0] * NATIVE_SUN_DIR[0] + n[1] * NATIVE_SUN_DIR[1] + n[2] * NATIVE_SUN_DIR[2]);
    const fill = nativeShadeRgbCss(poly.rgb, 0.68 + 0.32 * dotSun, poly.alpha);
    queue.push({
      depth: zSum / pts.length,
      draw: (ctx) => {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        if (poly.stroke) {
          ctx.strokeStyle = poly.stroke;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    });
  }

  _enqueueCylinderPrism(queue, cx, cy, cz, radius, height, axis, hex, alpha = 1.0, segs = 14) {
    const rgb = nativeHexToRgb(hex);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const am = 0.5 * (a0 + a1);

      let v0, v1, v2, v3, n;
      if (axis === 'y') {
        const x0 = cx + Math.cos(a0) * radius, z0 = cz + Math.sin(a0) * radius;
        const x1 = cx + Math.cos(a1) * radius, z1 = cz + Math.sin(a1) * radius;
        v0 = [x0, cy, z0]; v1 = [x1, cy, z1];
        v2 = [x1, cy + height, z1]; v3 = [x0, cy + height, z0];
        n = [Math.cos(am), 0, Math.sin(am)];
      } else {
        // Horizontal cylinder along X (for Tanker Cisterna APQ-1!)
        const y0 = cy + Math.cos(a0) * radius, z0 = cz + Math.sin(a0) * radius;
        const y1 = cy + Math.cos(a1) * radius, z1 = cz + Math.sin(a1) * radius;
        const xA = cx - height * 0.5, xB = cx + height * 0.5;
        v0 = [xA, y0, z0]; v1 = [xB, y0, z0];
        v2 = [xB, y1, z1]; v3 = [xA, y1, z1];
        n = [0, Math.cos(am), Math.sin(am)];
      }

      const fcx = (v0[0] + v2[0]) * 0.5, fcy = (v0[1] + v2[1]) * 0.5, fcz = (v0[2] + v2[2]) * 0.5;
      const facing = (this.cam.pos[0] - fcx) * n[0] + (this.cam.pos[1] - fcy) * n[1] + (this.cam.pos[2] - fcz) * n[2];
      if (alpha >= 0.98 && facing <= 0) continue;

      const p0 = this.project(v0[0], v0[1], v0[2]);
      const p1 = this.project(v1[0], v1[1], v1[2]);
      const p2 = this.project(v2[0], v2[1], v2[2]);
      const p3 = this.project(v3[0], v3[1], v3[2]);
      if (!p0 || !p1 || !p2 || !p3) continue;

      const dotSun = Math.max(0, n[0] * NATIVE_SUN_DIR[0] + n[1] * NATIVE_SUN_DIR[1] + n[2] * NATIVE_SUN_DIR[2]);
      const fill = nativeShadeRgbCss(rgb, 0.58 + 0.48 * dotSun, alpha);
      queue.push({
        depth: (p0.zc + p1.zc + p2.zc + p3.zc) * 0.25,
        draw: (ctx) => {
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y);
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
        }
      });
    }

    // Top cap for vertical tank / water level
    if (axis === 'y') {
      const capPts = [];
      let zSum = 0;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const p = this.project(cx + Math.cos(a) * radius, cy + height, cz + Math.sin(a) * radius);
        if (!p) return;
        capPts.push(p);
        zSum += p.zc;
      }
      const capFill = nativeShadeRgbCss(rgb, 1.04, Math.min(1, alpha + 0.08));
      queue.push({
        depth: zSum / segs - 0.02,
        draw: (ctx) => {
          ctx.beginPath();
          ctx.moveTo(capPts[0].x, capPts[0].y);
          for (let i = 1; i < capPts.length; i++) ctx.lineTo(capPts[i].x, capPts[i].y);
          ctx.closePath();
          ctx.fillStyle = capFill;
          ctx.fill();
        }
      });
    }
  }

  _enqueueTubeSegment(queue, w1, w2, radiusM, hex) {
    const p1 = this.project(w1[0], w1[1], w1[2]);
    const p2 = this.project(w2[0], w2[1], w2[2]);
    if (!p1 || !p2) return null;

    const zMid = 0.5 * (p1.zc + p2.zc);
    const pxWidth = Math.max(1.8, Math.min(22, radiusM * 2 * (this.cam.focal / zMid)));
    const rgb = nativeHexToRgb(hex);
    const darkStroke = nativeShadeRgbCss(rgb, 0.58, 1);
    const mainStroke = nativeShadeRgbCss(rgb, 1.0, 1);
    const specStroke = nativeShadeRgbCss([255, 255, 255], 1.0, 0.32);

    queue.push({
      depth: zMid,
      draw: (ctx) => {
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = darkStroke;
        ctx.lineWidth = pxWidth + 1.2;
        ctx.stroke();

        ctx.strokeStyle = mainStroke;
        ctx.lineWidth = pxWidth;
        ctx.stroke();

        if (pxWidth >= 3.2) {
          ctx.strokeStyle = specStroke;
          ctx.lineWidth = pxWidth * 0.28;
          ctx.stroke();
        }
      }
    });
    return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
  }

  _enqueueWaterSprayCone(queue, wx, wy, wz, coneH, coneR, pBar, timeSec) {
    // 1. Wet cooling puddle on floor
    const poolPts = [];
    let poolZ = 0;
    const poolY = 0.03;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const p = this.project(wx + Math.cos(a) * coneR * 0.92, poolY, wz + Math.sin(a) * coneR * 0.92);
      if (!p) break;
      poolPts.push(p);
      poolZ += p.zc;
    }
    if (poolPts.length === 16) {
      queue.push({
        depth: poolZ / 16 + 0.1,
        draw: (ctx) => {
          ctx.beginPath();
          ctx.moveTo(poolPts[0].x, poolPts[0].y);
          for (let i = 1; i < 16; i++) ctx.lineTo(poolPts[i].x, poolPts[i].y);
          ctx.closePath();
          ctx.fillStyle = 'rgba(14, 165, 233, 0.34)';
          ctx.fill();
        }
      });
    }

    // 2. 3D Translucent Water Spray Cone Slices + Falling Droplet Streaks
    const pApex = this.project(wx, wy, wz);
    if (!pApex) return;
    const slices = 10;
    const alpha = Math.min(0.32, 0.14 + 0.05 * Math.sqrt(Math.max(0.2, pBar)));

    for (let i = 0; i < slices; i++) {
      const a0 = (i / slices) * Math.PI * 2 + timeSec * 0.6;
      const a1 = ((i + 1) / slices) * Math.PI * 2 + timeSec * 0.6;
      const b0 = this.project(wx + Math.cos(a0) * coneR, wy - coneH, wz + Math.sin(a0) * coneR);
      const b1 = this.project(wx + Math.cos(a1) * coneR, wy - coneH, wz + Math.sin(a1) * coneR);
      if (!b0 || !b1) continue;

      queue.push({
        depth: (pApex.zc + b0.zc + b1.zc) / 3,
        draw: (ctx) => {
          ctx.beginPath();
          ctx.moveTo(pApex.x, pApex.y);
          ctx.lineTo(b0.x, b0.y);
          ctx.lineTo(b1.x, b1.y);
          ctx.closePath();
          ctx.fillStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      });
    }
  }

  _enqueueFirePlume(queue, fx, fy, fz, hrrKw, dtReal, timeSec, ceilY) {
    const scale = Math.min(2.6, Math.max(0.35, Math.pow(hrrKw / 850, 0.44)));
    const pBase = this.project(fx, fy + 0.05, fz);
    if (!pBase) return;

    // 3D Flame tongues
    const layers = [
      { r: 0.95 * scale, h: 2.6 * scale, col: 'rgba(239, 68, 68, 0.68)' },
      { r: 0.68 * scale, h: 2.0 * scale, col: 'rgba(249, 115, 22, 0.80)' },
      { r: 0.38 * scale, h: 1.35 * scale, col: 'rgba(254, 240, 138, 0.92)' }
    ];

    layers.forEach((ly, li) => {
      const wobbleX = Math.sin(timeSec * 11 + li * 2) * 0.14 * scale;
      const wobbleZ = Math.cos(timeSec * 9 + li) * 0.14 * scale;
      const pTip = this.project(fx + wobbleX, fy + ly.h * (0.94 + 0.08 * Math.sin(timeSec * 16 + li)), fz + wobbleZ);
      const pL = this.project(fx - this.cam.right[0] * ly.r, fy + 0.08, fz - this.cam.right[2] * ly.r);
      const pR = this.project(fx + this.cam.right[0] * ly.r, fy + 0.08, fz + this.cam.right[2] * ly.r);
      if (!pTip || !pL || !pR) return;

      queue.push({
        depth: pBase.zc - li * 0.04,
        draw: (ctx) => {
          ctx.beginPath();
          ctx.moveTo(pL.x, pL.y);
          ctx.quadraticCurveTo(pL.x, 0.5 * (pL.y + pTip.y), pTip.x, pTip.y);
          ctx.quadraticCurveTo(pR.x, 0.5 * (pR.y + pTip.y), pR.x, pR.y);
          ctx.closePath();
          ctx.fillStyle = ly.col;
          ctx.fill();
        }
      });
    });

    // Rising 3D Smoke spheres
    for (const sp of this.smokePool) {
      sp.age += dtReal * (1.0 + 0.35 * scale);
      if (sp.age > sp.life) sp.age = 0;
      const frac = sp.age / sp.life;
      const sy = Math.min(ceilY - 0.25, fy + 0.9 + frac * (2.6 + 2.4 * scale));
      const sx = fx + sp.vx * frac * 3.4;
      const sz = fz + sp.vz * frac * 3.4;
      const pr = this.project(sx, sy, sz);
      if (!pr) continue;
      const radPx = Math.max(3, (0.42 + frac * 1.35 * scale) * pr.scale);
      const op = Math.max(0, 0.32 * (1 - frac) * Math.min(1, hrrKw / 300));

      queue.push({
        depth: pr.zc,
        draw: (ctx) => {
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, radPx, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(30, 41, 59, ${op.toFixed(3)})`;
          ctx.fill();
        }
      });
    }
  }

  updateSimulationVisuals(simState, hydResult, dtRealSec, elapsedSec) {
    if (!this.projectData) return;
    this._updateCameraBasis();

    const ctx = this.ctx;
    const w = this.cam.w;
    const h = this.cam.h;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Studio Sky & Horizon Gradient Background (Light & Dark Theme)
    const isDark = document.body.classList.contains('v2-dark-theme');
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    if (isDark) {
      skyGrad.addColorStop(0, '#0f172a');
      skyGrad.addColorStop(0.55, '#1e293b');
      skyGrad.addColorStop(1, '#0b1120');
    } else {
      skyGrad.addColorStop(0, '#bfdbfe');
      skyGrad.addColorStop(0.52, '#e2e8f0');
      skyGrad.addColorStop(1, '#cbd5e1');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    const queue = [];
    this.screenPickNodes = [];
    this.screenPickPipes = [];

    // 2. Enqueue static architectural boxes & polygons
    for (const b of this.staticBoxes) this._enqueueBox(queue, b);
    for (const pl of this.staticPolys) this._enqueuePoly3D(queue, pl);
    for (const sc of this.staticCylinders) this._enqueueTubeSegment(queue, sc.p1, sc.p2, sc.r, sc.hex);

    // Tanker Stainless Cylinder if Camiones project
    if (this.projectData.sceneTemplate === 'camiones') {
      this._enqueueCylinderPrism(queue, 4.7, 1.88, -1.55, 1.02, 7.6, 'x', 0xe2e8f0, 1.0, 14);
    }

    // 3. Break Tank (Aljibe PCI) + Animated Blue Water Cylinder + Suction Strainer
    if (this.pumpRoomOrigin) {
      const [px, py, pz] = this.pumpRoomOrigin;
      const waterH = Math.max(0.08, 3.1 * (simState.tankPct / 100));
      this._enqueueCylinderPrism(queue, px - 4.1, py + 0.05, pz, 1.55, waterH, 'y', 0x0284c7, 0.86, 14);
      this._enqueueCylinderPrism(queue, px - 4.1, py + 0.02, pz, 1.65, 3.3, 'y', 0xf1f5f9, 0.24, 14);

      const clog = simState.pumpCfg.strainerClogPct || 0;
      const strHex = clog > 45 ? 0xef4444 : (clog > 15 ? 0xf59e0b : 0x10b981);
      this._enqueueBox(queue, { cx: px - 2.0, cy: py + 0.42, cz: pz + 0.75, sx: 0.38, sy: 0.38, sz: 0.38, rgb: nativeHexToRgb(strHex), alpha: 1, edgeAlpha: 0.25 });
    }

    // 4. Fire Engine on Exterior Street (rolls in smoothly when fire > 5s!)
    const targetTruckX = (simState.fireActive && simState.fireElapsedSec > 5) ? this.fireTruckTargetX : (this.fireTruckTargetX - 24);
    this.fireTruckX += (targetTruckX - this.fireTruckX) * Math.min(1, dtRealSec * 2.0);
    const tx = this.fireTruckX, tz = this.streetZ - 1.0;
    this._enqueueBox(queue, { cx: tx - 1.1, cy: 1.40, cz: tz, sx: 4.8, sy: 2.0, sz: 2.1, rgb: nativeHexToRgb(0xdc2626), alpha: 1, edgeAlpha: 0.2 });
    this._enqueueBox(queue, { cx: tx - 1.2, cy: 1.42, cz: tz, sx: 3.5, sy: 1.2, sz: 2.14, rgb: nativeHexToRgb(0xf8fafc), alpha: 1, edgeAlpha: 0.15 });
    this._enqueueBox(queue, { cx: tx + 2.4, cy: 1.48, cz: tz, sx: 2.0, sy: 2.15, sz: 2.1, rgb: nativeHexToRgb(0xdc2626), alpha: 1, edgeAlpha: 0.2 });
    const blink = Math.floor(elapsedSec * 7) % 2 === 0;
    this._enqueueBox(queue, { cx: tx + 2.8, cy: 2.66, cz: tz - 0.5, sx: 0.28, sy: 0.20, sz: 0.4, rgb: nativeHexToRgb(blink ? 0x3b82f6 : 0xef4444), alpha: 1, edgeAlpha: 0 });

    // 5. Enqueue All CYPE Network Pipes + Flow Pulses
    const nodeMap = new Map();
    for (const nd of this.projectData.network.nodes) nodeMap.set(String(nd.id), nd);

    const pResMap = new Map();
    if (hydResult?.pipeResults) {
      for (const pr of hydResult.pipeResults) pResMap.set(pr.id, pr);
    }

    const elevOff = simState.elevationOffsetM || 0;
    const supplyId = String(this.projectData.network.supplyNodeId);
    const activePipeWorld = [];

    for (const pipe of this.projectData.network.pipes) {
      const nU = nodeMap.get(String(pipe.u));
      const nV = nodeMap.get(String(pipe.v));
      if (!nU || !nV) continue;

      const zU = (String(nU.id) === supplyId) ? nU.z : (nU.z + elevOff);
      const zV = (String(nV.id) === supplyId) ? nV.z : (nV.z + elevOff);
      const w1 = [nU.x, zU, nU.y];
      const w2 = [nV.x, zV, nV.y];

      const pr = pResMap.get(pipe.id);
      const qAbs = pr ? pr.absFlowLpm : 0;

      let hex = 0xb91c1c;
      if (this.pipeColorMode === 'ral3000') {
        hex = pipe.role === 'aux' ? 0xd97706 : (qAbs > 2.0 ? 0xef4444 : 0xb91c1c);
      } else if (this.pipeColorMode === 'pressure') {
        const pBar = hydResult?.nodeResults?.[pipe.u]?.pressureBar ?? 0;
        hex = nativePressureToHex(pBar, this.projectData.pumpDefault.shutoffBar || 8.5);
      } else if (this.pipeColorMode === 'velocity') {
        hex = nativeVelocityToHex(pr ? pr.velocityMs : 0);
      } else if (this.pipeColorMode === 'dn') {
        hex = NATIVE_DN_COLORS[pipe.dn] || 0xef4444;
      }

      const radius = Math.max(0.032, Math.min(0.14, (pipe.dn / 1000) * 0.72 + 0.018));
      const seg2D = this._enqueueTubeSegment(queue, w1, w2, radius, hex);
      if (seg2D) {
        this.screenPickPipes.push({
          x1: seg2D.x1, y1: seg2D.y1, x2: seg2D.x2, y2: seg2D.y2,
          info: { kind: 'pipe', id: pipe.id, pipe }
        });
      }
      if (qAbs > 2.0) {
        activePipeWorld.push({ w1, w2, forward: (pr.flowLpm >= 0), vel: pr.velocityMs });
      }
    }

    // Animated cyan flow droplets inside active pipes
    if (activePipeWorld.length > 0) {
      for (let i = 0; i < this.flowPulses.length; i++) {
        const fp = this.flowPulses[i];
        const ap = activePipeWorld[i % activePipeWorld.length];
        fp.t = (fp.t + dtRealSec * Math.min(2.6, Math.max(0.35, ap.vel * 0.25))) % 1.0;
        const s = ap.forward ? fp.t : (1.0 - fp.t);
        const wx = ap.w1[0] + (ap.w2[0] - ap.w1[0]) * s;
        const wy = ap.w1[1] + (ap.w2[1] - ap.w1[1]) * s;
        const wz = ap.w1[2] + (ap.w2[2] - ap.w1[2]) * s;
        const pp = this.project(wx, wy, wz);
        if (pp) {
          const rPx = Math.max(2.0, 0.09 * pp.scale);
          queue.push({
            depth: pp.zc - 0.04,
            draw: (c2d) => {
              c2d.beginPath();
              c2d.arc(pp.x, pp.y, rPx, 0, Math.PI * 2);
              c2d.fillStyle = '#38bdf8';
              c2d.fill();
            }
          });
        }
      }
    }

    // 6. Enqueue CYPE Sprinklers, Spray Nozzles, Detectors & Water Cones
    for (const nd of this.projectData.network.nodes) {
      if (!nd.isEmitter && nd.type !== 'drain' && nd.type !== 'test') continue;
      const wy = nd.z + elevOff;
      const pr = this.project(nd.x, wy, nd.y);
      if (!pr) continue;

      this.screenPickNodes.push({
        sx: pr.x, sy: pr.y,
        info: { kind: 'node', id: nd.id, node: nd }
      });

      if (nd.isEmitter) {
        const nRes = hydResult?.nodeResults?.[nd.id];
        const isOpen = !!(nRes && nRes.isOpen && nRes.pressureBar > 0.05);
        const bTemp = simState.bulbTemps?.get(String(nd.id)) ?? 20;

        let dotColor = '#ef4444';
        if (isOpen) dotColor = '#38bdf8';
        else if (this.projectData.systemType === 'deluge') dotColor = '#fbbf24';
        else if (bTemp > 38) dotColor = '#f97316';
        else if (nd.bulbTempC >= 75) dotColor = '#facc15';

        const rPx = Math.max(3.0, Math.min(8.5, 0.11 * pr.scale));
        queue.push({
          depth: pr.zc - 0.06,
          draw: (c2d) => {
            c2d.beginPath();
            c2d.arc(pr.x, pr.y, rPx, 0, Math.PI * 2);
            c2d.fillStyle = dotColor;
            c2d.fill();
            c2d.strokeStyle = '#0f172a';
            c2d.lineWidth = 1.1;
            c2d.stroke();
          }
        });

        if (isOpen) {
          const isWide = nd.orientation === 'spray_160';
          const coneH = Math.max(1.8, wy - 0.05);
          const pScale = Math.min(1.25, Math.max(0.45, Math.sqrt(nRes.pressureBar / 2.5)));
          const coneR = (isWide ? Math.min(2.7, coneH * 0.92) : Math.min(2.4, coneH * 0.50)) * pScale;
          this._enqueueWaterSprayCone(queue, nd.x, wy, nd.y, coneH, coneR, nRes.pressureBar, elapsedSec);
        }
      } else {
        // Drain / Test & Drain point
        const rPx = Math.max(2.8, 0.11 * pr.scale);
        queue.push({
          depth: pr.zc - 0.05,
          draw: (c2d) => {
            c2d.beginPath();
            c2d.arc(pr.x, pr.y, rPx, 0, Math.PI * 2);
            c2d.fillStyle = nd.type === 'test' ? '#ef4444' : '#f59e0b';
            c2d.fill();
          }
        });
      }
    }

    // ATEX Thermal Detectors
    if (this.projectData.detectors) {
      for (const det of this.projectData.detectors) {
        const dp = this.project(det.x, det.z, det.y);
        if (!dp) continue;
        const rPx = Math.max(3.2, 0.12 * dp.scale);
        queue.push({
          depth: dp.zc - 0.06,
          draw: (c2d) => {
            c2d.beginPath();
            c2d.rect(dp.x - rPx, dp.y - rPx, rPx * 2, rPx * 2);
            c2d.fillStyle = det.tripped ? '#ef4444' : '#22c55e';
            c2d.fill();
            c2d.strokeStyle = '#fff';
            c2d.lineWidth = 1;
            c2d.stroke();
          }
        });
      }
    }

    // 7. Fire Plumes & Smoke (soporta multi-foco)
    const firesList = (simState.fires && simState.fires.length > 0)
      ? simState.fires
      : (simState.fireActive && simState.hrrKw > 5 ? [{ x: simState.firePos.x, y: simState.firePos.y, z: simState.firePos.z, hrrKw: simState.hrrKw, sector: simState.fireSector }] : []);
    if (simState.fireActive && firesList.length > 0) {
      for (const f of firesList) {
        if ((f.hrrKw || 0) <= 5) continue;
        const ceilY = f.sector === 'altillo' ? 2.75 : (this.projectData.dimensions.ridgeZ || 7.5);
        this._enqueueFirePlume(queue, f.x, f.z || 0, f.y, f.hrrKw, dtRealSec, elapsedSec, ceilY);
      }
      const f0 = firesList[0];
      this.fireCallout.visible = true;
      this.fireCallout.pos = [f0.x, (f0.z || 0) + 2.8, f0.y];
      this.updateCallout(
        'fire',
        `Pluma de Fuego (${Math.round(simState.hrrKw)} kW)`,
        `Gases techo: ${Math.round(simState.maxCeilingGasTempC)} °C`,
        simState.status === 'contained' ? 'teal' : 'fire'
      );
    } else if (this.fireCallout) {
      this.fireCallout.visible = false;
    }

    // Capas opcionales en suelo (Cobertura BIE / Plan Evacuación)
    if (this.biesHydrants?.coverageEnabled && this.projectData?.bies) {
      for (const bie of this.projectData.bies) {
        const ringPts = [];
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const pt = this.project(bie.x + Math.cos(a) * 25, 0.08, bie.y + Math.sin(a) * 25);
          if (pt) ringPts.push(pt);
        }
        if (ringPts.length >= 12) {
          queue.push({
            depth: 999,
            draw: (c2d) => {
              c2d.beginPath();
              c2d.moveTo(ringPts[0].x, ringPts[0].y);
              for (let k = 1; k < ringPts.length; k++) c2d.lineTo(ringPts[k].x, ringPts[k].y);
              c2d.closePath();
              c2d.fillStyle = 'rgba(16,185,129,0.12)';
              c2d.fill();
              c2d.strokeStyle = '#10b981';
              c2d.lineWidth = 2;
              c2d.stroke();
            }
          });
        }
      }
    }
    if (this.evacPlanEnabled || simState.fireActive) {
      const dim = this.projectData.dimensions || { lengthX: 40, widthY: 20 };
      const pA = this.project(2, 0.12, dim.widthY * 0.5);
      const pB = this.project(dim.lengthX - 2, 0.12, dim.widthY * 0.5);
      if (pA && pB) {
        queue.push({
          depth: 998,
          draw: (c2d) => {
            c2d.beginPath();
            c2d.moveTo(pA.x, pA.y);
            c2d.lineTo(pB.x, pB.y);
            c2d.strokeStyle = 'rgba(16,185,129,0.75)';
            c2d.lineWidth = 6;
            c2d.stroke();
          }
        });
      }
    }

    // 8. Depth-Sort Back-to-Front & Execute All Draw Commands!
    queue.sort((a, b) => b.depth - a.depth);
    for (let i = 0; i < queue.length; i++) {
      queue[i].draw(ctx);
    }

    // 9. Draw Interactive Target Reticle if Choosing 3D Fire Origin
    if (this.hoverWorldPt) {
      const [hx, hy, hz] = this.hoverWorldPt;
      const pts = [];
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const p = this.project(hx + Math.cos(a) * 0.85, hy + 0.05, hz + Math.sin(a) * 0.85);
        if (p) pts.push(p);
      }
      if (pts.length === 20) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < 20; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.strokeStyle = '#ea580c';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.fillStyle = 'rgba(249, 115, 22, 0.25)';
        ctx.fill();
      }
    }

    ctx.restore();

    // 10. Update Equipment Callout Texts & Screen Positions
    this.updateCallout('tank', 'Aljibe PCI', `${simState.tankPct.toFixed(1)}% · ${simState.tankRemainingM3.toFixed(0)} m³`);
    const clog = simState.pumpCfg.strainerClogPct || 0;
    this.updateCallout(
      'strainer',
      'Aspiración y Filtro',
      clog > 5 ? `Obstrucción ${clog}% · NPSHa ${simState.npshaM.toFixed(1)}m` : `Limpio · NPSHa ${simState.npshaM.toFixed(1)}m`,
      clog > 45 ? 'fire' : 'dark'
    );
    const pMode = simState.pumpCfg.activePumpMode;
    this.updateCallout('jockey', 'Bomba Jockey', pMode === 'jockey' ? 'EN MARCHA' : 'Auto · Parada', pMode === 'jockey' ? 'teal' : 'dark');
    this.updateCallout(
      'electric',
      'Bomba Eléctrica Principal',
      simState.blackout ? 'SIN RED ELÉCTRICA' : (pMode === 'electric' ? `EN MARCHA (${simState.pumpCfg.electricSpeedPct}%)` : 'Auto En Espera'),
      simState.blackout ? 'fire' : (pMode === 'electric' ? 'teal' : 'blue')
    );
    this.updateCallout(
      'diesel',
      'Bomba Diésel Reserva',
      pMode === 'diesel' ? 'EN MARCHA (2950 RPM)' : (simState.dieselStarting ? 'ARRANCANDO...' : 'Auto En Reserva'),
      pMode === 'diesel' ? 'amber' : 'dark'
    );
    const vClosed = simState.pumpCfg.valveClosedPct || 0;
    this.updateCallout(
      'valve',
      this.projectData.systemType === 'deluge' ? 'Puesto Diluvio INBAL DN100' : 'Puesto Control DN150',
      this.projectData.systemType === 'deluge'
        ? (simState.delugeTripped ? 'ABIERTA · DISPARO Z1+Z2' : 'Supervisión ATEX Z1+Z2')
        : (vClosed > 0 ? `Estrangulada (${100 - vClosed}% abierta)` : (hydResult?.openCount > 0 ? 'ALARMA FLUJO ACTIVA' : 'Válvula Abierta 100%')),
      vClosed > 35 ? 'fire' : (hydResult?.openCount > 0 ? 'teal' : 'dark')
    );

    this._renderLabels();
  }

  _renderLabels() {
    for (const c of this.callouts) {
      if (!this.showCallouts || !c.visible) {
        c.el.style.display = 'none';
        continue;
      }
      const p = this.project(c.pos[0], c.pos[1], c.pos[2]);
      if (!p || p.x < -30 || p.x > this.cam.w + 30 || p.y < -30 || p.y > this.cam.h + 30) {
        c.el.style.display = 'none';
        continue;
      }
      c.el.style.display = 'block';
      c.el.style.transform = `translate(-50%, -100%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    }
  }
}
