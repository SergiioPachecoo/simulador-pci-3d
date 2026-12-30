// ============================================================================
// CONTROLADOR PRINCIPAL — SIMULADOR 3D HIDRÁULICO & INCENDIOS CYPE PCI
// Conecta Motor Hidráulico Real + Escena Three.js + Importador PDF CYPE + Exportador HTML
// ============================================================================

import {
  solveHydraulicNetwork,
  evaluateSupplyPressureBar,
  computeAlpertCeilingJet,
  stepThermalBulbRTI
} from './hydraulic-engine.js';
import {
  buildNave12Project,
  buildCamiones16PulvProject,
  buildOficinasPlanta4Project,
  buildOficinasPlanta4MallaProject
} from './cype-projects.js';
import { parseCypePdfFile } from './cype-pdf-importer.js';
import { PciScene3D } from './scene-3d.js';
import { PciScene3DNative } from './scene-3d-native.js';
import { ClientVideoExporter } from './video-exporter.js';
import { diagnoseSimulationState } from './interactive-help-and-diagnostics.js';
import { rebuildGroupedProjectSelectorDOM, deleteProjectFromLocalIDB, saveProjectToLocalIDB } from './project-library-versioning.js';
import { PlatformV2UIController } from './platform-v2-ui.js';

// Clear any slow-load watchdog before capturing the clean export HTML snapshot
window.__pciModuleBooted = true;
window.__pciClearBootWatchdog?.();

// Capture pristine HTML before mutating the DOM so 1-click single-file HTML export is 100% clean!
const PRISTINE_TEMPLATE_HTML = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;

class CypeSimulatorApp {
  constructor() {
    this.projects = [
      buildNave12Project(),
      buildCamiones16PulvProject(),
      buildOficinasPlanta4Project(),
      buildOficinasPlanta4MallaProject()
    ];

    // Check if this HTML was exported for a specific custom CYPE project
    const embEl = document.getElementById('embedded-cype-project');
    if (embEl && embEl.textContent && embEl.textContent.trim() !== 'null') {
      try {
        const customProj = JSON.parse(embEl.textContent);
        if (customProj && customProj.network) {
          this.projects.unshift(customProj);
        }
      } catch (e) {
        console.warn('No se pudo leer proyecto embebido:', e);
      }
    }

    this.activeProject = this.projects[0];
    this.timeScale = 1;
    this.selectedElement = null;

    // Simulation dynamic state (supports up to 6 simultaneous fires in `fires`!)
    this._fireSeq = 1;
    this.simState = {
      status: 'standby', // 'standby' | 'growing' | 'contained' | 'uncontrolled' | 'benchmark'
      timeScale: 1,
      fireActive: false,
      fires: [],
      benchmarkMode: null,
      fireElapsedSec: 0,
      hrrKw: 0,
      peakHrrKw: 0,
      alphaKwS2: 0.085,
      maxCeilingGasTempC: 20,
      firePos: { x: 15.5, y: 12.2, z: 0 },
      fireSector: 'main',
      openIds: new Set(),
      manualForcedIds: new Set(),
      bulbTemps: new Map(),
      delugeTripped: false,
      delugeAborted: false,
      dryPipeTimerSec: 0,
      blackout: false,
      jockeyAuto: true,
      electricAuto: true,
      dieselAuto: true,
      dieselStarting: false,
      dieselStartTimerSec: 0,
      tankRemainingM3: 600,
      tankPct: 100,
      npshaM: 9.8,
      rtiOverride: null,
      kScale: 1.0,
      cFactorOverride: null,
      mainDiaScale: 1.0,
      branchDiaScale: 1.0,
      elevationOffsetM: 0,
      bieFlowLpm: 0,
      pumpCfg: {
        ratedFlowLpm: 5995.4,
        ratedPressureBar: 5.03,
        shutoffBar: 8.50,
        electricSpeedPct: 100,
        dieselSpeedPct: 100,
        strainerClogPct: 0,
        valveClosedPct: 0,
        activePumpMode: 'jockey',
        tankEmpty: false
      }
    };

    this.hydResult = null;
    this.needsHydraulicSolve = true;
    this.elapsedAnimSec = 0;

    this._initScene();
    this.videoExporter = new ClientVideoExporter(this);
    this._bindUI();
    this.v2UI = new PlatformV2UIController(this);
    let initialIdx = 0;
    try {
      const urlProjId = new URLSearchParams(window.location.search).get('proyecto');
      if (urlProjId) {
        const matchIdx = this.projects.findIndex(p => p.id === urlProjId);
        if (matchIdx >= 0) initialIdx = matchIdx;
      }
    } catch (_) {}
    this.selectProject(initialIdx);

    this.lastFrameTime = performance.now();
    this._loopErrorCount = 0;
    requestAnimationFrame((t) => this._loop(t));
  }

  get project() { return this.activeProject; }
  get sim() { return this.simState; }
  get lastHydResult() { return this.hydResult; }
  get elapsedSimSec() { return this.elapsedAnimSec; }

  _initScene() {
    const vp = document.getElementById('viewport3d');
    const callbacks = {
      onPickFirePoint: (pt) => {
        if (this.activeProject.systemType === 'deluge') {
          const defSec = this.activeProject.fireZones?.[0]?.sector || 'deluge_bay';
          this.addFireAt(pt.x, pt.y, Math.min(pt.z, 2.2), defSec);
          return;
        }
        if (this.activeProject.sceneTemplate === 'oficinas_pl4') {
          const sec = pt.x < 6.20 ? 'reuniones' : 'main';
          this.addFireAt(pt.x, pt.y, Math.min(pt.z, 1.1), sec);
          return;
        }
        const isAlt = this.activeProject.sceneTemplate === 'nave12' && pt.x >= 40.0 && pt.z < 2.85;
        this.addFireAt(pt.x, pt.y, Math.min(pt.z, isAlt ? 1.5 : 4.5), isAlt ? 'altillo' : 'main');
      },
      onSelectElement: (info) => {
        if (info?.kind === 'actor') {
          this.selectedElement = null;
          document.getElementById('inspectorCard')?.classList.remove('visible');
          this.v2UI?.activateCharacterControl(info.actorIndex, { from3DClick: true });
          return;
        }
        this.selectedElement = info;
        this._renderInspector();
      },
      onPlaceEquipment: (mode, pt) => {
        if (this.v2UI?.handlePlacedEquipment) {
          this.v2UI.handlePlacedEquipment(mode, pt);
        }
      },
      onWebglContextUnrecoverable: () => {
        if (this.scene3d?.isNative2DFallback) return;
        console.warn('Contexto WebGL no recuperado tras 3.8 s — cambiando automáticamente a Motor 3D Compatible Canvas 2D.');
        try { this.scene3d?.resizeObserver?.disconnect?.(); } catch (_) {}
        vp.innerHTML = '';
        this.scene3d = new PciScene3DNative(vp, callbacks);
        if (this.activeProject) {
          this.scene3d.loadProject(this.activeProject);
          this.v2UI?.refreshOperatorCameraOptions?.();
        }
        if (!document.getElementById('webglFallbackNotice')) {
          document.body.classList.add('has-fallback-notice');
          const pill = document.createElement('div');
          pill.id = 'webglFallbackNotice';
          pill.style.cssText = 'position:fixed;top:calc(var(--topbar-h, 46px) + 46px);left:50%;transform:translateX(-50%);z-index:48;background:rgba(15,23,42,0.90);color:#fde68a;border:1px solid #f59e0b;border-radius:999px;padding:4px 12px;font-size:11px;font-weight:700;display:flex;align-items:center;gap:8px;box-shadow:0 6px 18px rgba(0,0,0,0.28);max-width:680px';
          pill.innerHTML = '<span>⚡ WebGL suspendido por el equipo · Cambiado automáticamente a Modo 3D Compatible</span><button type="button" style="background:#006a4d;color:#fff;border:none;border-radius:6px;padding:2px 8px;cursor:pointer;font-weight:700;font-size:10.5px" onclick="location.reload()">Reintentar WebGL</button><button type="button" style="background:none;border:none;color:#f8fafc;cursor:pointer;font-weight:800;font-size:12px" onclick="document.body.classList.remove(\'has-fallback-notice\');this.parentElement.remove()">✕</button>';
          document.body.appendChild(pill);
        }
      }
    };

    try {
      this.scene3d = new PciScene3D(vp, callbacks);
    } catch (webglErr) {
      console.warn('WebGL no disponible en este navegador, activando Motor 3D Compatible Canvas 2D:', webglErr);
      vp.innerHTML = '';
      this.scene3d = new PciScene3DNative(vp, callbacks);
      document.body.classList.add('has-fallback-notice');
      const pill = document.createElement('div');
      pill.id = 'webglFallbackNotice';
      pill.style.cssText = 'position:fixed;top:calc(var(--topbar-h, 46px) + 46px);left:50%;transform:translateX(-50%);z-index:48;background:rgba(15,23,42,0.88);color:#fde68a;border:1px solid #f59e0b;border-radius:999px;padding:4px 12px;font-size:11px;font-weight:700;display:flex;align-items:center;gap:8px;box-shadow:0 6px 18px rgba(0,0,0,0.28);max-width:680px';
      pill.innerHTML = '<span>⚡ Modo 3D Compatible (sin WebGL) · Para activar WebGL 3D avanzado, reinicia Chrome o activa aceleración gráfica</span><button type="button" style="background:none;border:none;color:#f8fafc;cursor:pointer;font-weight:800;font-size:12px" onclick="document.body.classList.remove(\'has-fallback-notice\');this.parentElement.remove()">✕</button>';
      document.body.appendChild(pill);
    }
  }

  _bindUI() {
    // Top bar project selector
    const projSel = document.getElementById('projectSelect');
    projSel.addEventListener('change', (e) => {
      this.selectProject(parseInt(e.target.value, 10));
    });

    // Import Multi-File Bundle / CYPE PDF + Drag & Drop
    const fileInput = document.getElementById('cypePdfInput');
    document.getElementById('btnImportPdf')?.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async (e) => {
      if (e.target.files && e.target.files.length > 0) {
        if (this.v2UI?.handleBundleFiles) {
          await this.v2UI.handleBundleFiles(e.target.files);
        } else {
          await this._handleImportFile(e.target.files[0]);
        }
        fileInput.value = '';
      }
    });

    const dropOverlay = document.getElementById('dropOverlay');
    window.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropOverlay.classList.add('active');
    });
    window.addEventListener('dragleave', (e) => {
      if (e.target === dropOverlay || e.clientX <= 0 || e.clientY <= 0) {
        dropOverlay.classList.remove('active');
      }
    });
    window.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropOverlay.classList.remove('active');
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        if (this.v2UI?.handleBundleFiles) {
          await this.v2UI.handleBundleFiles(e.dataTransfer.files);
        } else {
          await this._handleImportFile(e.dataTransfer.files[0]);
        }
      }
    });

    // Export standalone single-file HTML
    document.getElementById('btnExportHtml').addEventListener('click', () => this.exportStandaloneHtml());

    // Normative Memoria Sheet toggle
    const memPanel = document.getElementById('memoriaSheetPanel');
    const btnMem = document.getElementById('btnMemoriaSheet');
    if (btnMem && memPanel) {
      btnMem.addEventListener('click', () => {
        const show = !memPanel.classList.contains('visible');
        if (show) this.v2UI?._closeOtherModals?.('memoriaSheetPanel');
        memPanel.classList.toggle('visible', show);
        btnMem.classList.toggle('active', show);
        if (show) this._renderMemoriaSheet();
      });
    }
    document.getElementById('memSheetCloseBtn')?.addEventListener('click', () => {
      memPanel?.classList.remove('visible');
      btnMem?.classList.remove('active');
    });

    // Client Video Studio Popover & Recording Controls
    const vidPanel = document.getElementById('videoStudioPanel');
    const btnOpenVid = document.getElementById('btnOpenVideoModal');
    const btnStopRecTop = document.getElementById('btnStopRecordingTop');
    const fmtBadge = document.getElementById('vidFormatBadge');
    if (fmtBadge && this.videoExporter.formatInfo) {
      fmtBadge.textContent = this.videoExporter.formatInfo.label;
    }

    if (btnOpenVid && vidPanel) {
      btnOpenVid.addEventListener('click', () => {
        if (this.videoExporter.isRecording) {
          this.videoExporter.stopRecording();
          return;
        }
        const show = !vidPanel.classList.contains('visible');
        if (show) this.v2UI?._closeOtherModals?.('videoStudioPanel');
        vidPanel.classList.toggle('visible', show);
        btnOpenVid.classList.toggle('active', show);
      });
    }
    const vidTitleIn = document.getElementById('vidClientTitle');
    vidTitleIn?.addEventListener('input', () => {
      vidTitleIn.dataset.autoFilled = '0';
    });
    document.getElementById('activeFiresList')?.addEventListener('click', (e) => {
      const rmBtn = e.target.closest?.('[data-rm-fire]');
      if (rmBtn) this.removeFireById(rmBtn.dataset.rmFire);
    });
    document.getElementById('vidCloseBtn')?.addEventListener('click', () => {
      vidPanel?.classList.remove('visible');
      btnOpenVid?.classList.remove('active');
    });
    btnStopRecTop?.addEventListener('click', () => {
      this.videoExporter.stopRecording();
    });

    const syncVideoPrefs = () => {
      this.videoExporter.clientTitle = document.getElementById('vidClientTitle')?.value || '';
      this.videoExporter.qualityProfile = document.getElementById('vidQualitySelect')?.value || 'email_14mb';
      this.videoExporter.fps = parseInt(document.getElementById('vidFpsSelect')?.value || '30', 10);
      this.videoExporter.includeHud = !!document.getElementById('chkVidHud')?.checked;
      this.videoExporter.includeCallouts3D = !!document.getElementById('chkVidCallouts')?.checked;
      this.videoExporter.cinematicOrbit = !!document.getElementById('chkVidOrbit')?.checked;
    };

    document.getElementById('btnStartAutoVideo')?.addEventListener('click', () => {
      syncVideoPrefs();
      const dur = parseInt(document.getElementById('vidAutoDurSelect')?.value || '25', 10);
      vidPanel?.classList.remove('visible');
      btnOpenVid?.classList.remove('active');
      this.videoExporter.startRecording({ autoSequence: true, durationSec: dur });
    });

    document.getElementById('btnStartFreeVideo')?.addEventListener('click', () => {
      syncVideoPrefs();
      vidPanel?.classList.remove('visible');
      btnOpenVid?.classList.remove('active');
      this.videoExporter.startRecording({ autoSequence: false });
    });

    // Pipe visualization mode pills
    document.querySelectorAll('.mode-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.scene3d.setPipeColorMode(btn.dataset.mode);
      });
    });

    const btnThermal = document.getElementById('btnThermalMap');
    if (btnThermal) {
      btnThermal.addEventListener('click', (e) => {
        const on = this.scene3d.toggleThermalContour();
        e.currentTarget.classList.toggle('active', on);
      });
    }

    document.getElementById('btnToggleLabels').addEventListener('click', (e) => {
      this.scene3d.showCallouts = !this.scene3d.showCallouts;
      e.currentTarget.classList.toggle('active', this.scene3d.showCallouts);
    });

    document.getElementById('btnToggleCampus')?.addEventListener('click', (e) => {
      const on = this.scene3d.toggleCampusSurroundings();
      e.currentTarget.classList.toggle('active', on);
      e.currentTarget.textContent = 'Entorno';
    });

    document.getElementById('btnCamCampus')?.addEventListener('click', () => {
      if (this.scene3d.campus3D && !this.scene3d.campus3D.enabled) {
        const on = this.scene3d.toggleCampusSurroundings();
        const b = document.getElementById('btnToggleCampus');
        if (b) {
          b.classList.toggle('active', on);
          b.textContent = 'Entorno';
        }
      }
      this.scene3d.setCameraPreset('campus');
    });

    document.getElementById('btnCamAltillo')?.addEventListener('click', () => {
      this.scene3d.setCameraPreset('altillo');
    });

    document.getElementById('btnResetCam').addEventListener('click', () => this.scene3d.resetCamera());

    document.getElementById('btnPresentation').addEventListener('click', (e) => {
      document.body.classList.toggle('presentation-mode');
      e.currentTarget.classList.toggle('active', document.body.classList.contains('presentation-mode'));
    });

    // Left Panel: Multi-Fire Ignite / Add Zone / Extinguish / Reset / Pick 3D Fire Points
    document.getElementById('btnIgnite').addEventListener('click', () => {
      if (this.simState.status === 'benchmark') {
        this.extinguishAndStandby();
      }
      const zSel = document.getElementById('fireZoneSelect');
      const fz = this.activeProject.fireZones[parseInt(zSel.value, 10) || 0] || this.activeProject.fireZones[0];
      this.addFireAt(fz.x, fz.y, fz.z || 0, fz.sector || 'main', fz.alphaKwS2, fz.name);
    });

    document.getElementById('btnExtinguishAll')?.addEventListener('click', () => {
      this.extinguishAndStandby();
    });

    document.getElementById('btnResetAll').addEventListener('click', () => {
      this._resetProjectDefaults();
    });

    document.getElementById('btnPickFire').addEventListener('click', (e) => {
      this.scene3d.pickFireMode = !this.scene3d.pickFireMode;
      if (!this.scene3d.pickFireMode && this.scene3d.fireReticle) {
        this.scene3d.fireReticle.visible = false;
      }
      e.currentTarget.classList.toggle('armed', this.scene3d.pickFireMode);
      e.currentTarget.textContent = this.scene3d.pickFireMode ? 'Clic en 3D Activo (Salir)' : '+ Clic Fuegos 3D';
    });

    document.getElementById('btnManualDeluge').addEventListener('click', () => {
      this.tripDelugeManually();
    });

    document.getElementById('btnAbortDeluge')?.addEventListener('click', (e) => {
      this.toggleDelugeAbortPP(e.currentTarget);
    });

    // Speed buttons
    document.querySelectorAll('[data-speed]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-speed]').forEach(b => b.classList.remove('active-speed'));
        btn.classList.add('active-speed');
        this.timeScale = parseFloat(btn.dataset.speed);
        this.simState.timeScale = this.timeScale;
      });
    });

    // Quick Fault / Scenario Presets
    document.querySelectorAll('[data-fault-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.applyScenarioPreset(btn.dataset.faultPreset);
      });
    });

    // Fire zone select
    document.getElementById('fireZoneSelect').addEventListener('change', (e) => {
      const fz = this.activeProject.fireZones[parseInt(e.target.value, 10)];
      if (fz) {
        this.simState.firePos = { x: fz.x, y: fz.y, z: fz.z || 0 };
        this.simState.fireSector = fz.sector || 'main';
        this.simState.alphaKwS2 = fz.alphaKwS2 || 0.08;
      }
    });

    // Sliders & Selects
    const bindSlider = (id, valId, fmtFn, onChangeFn) => {
      const el = document.getElementById(id);
      const vEl = document.getElementById(valId);
      el.addEventListener('input', () => {
        const v = parseFloat(el.value);
        if (vEl) vEl.textContent = fmtFn(v);
        onChangeFn(v);
        this.needsHydraulicSolve = true;
      });
    };

    document.getElementById('kScaleSelect').addEventListener('change', (e) => {
      this.simState.kScale = parseFloat(e.target.value);
      this.needsHydraulicSolve = true;
    });

    document.getElementById('rtiSelect').addEventListener('change', (e) => {
      const v = e.target.value;
      this.simState.rtiOverride = v === 'cype' ? null : parseFloat(v);
    });

    document.getElementById('fireGrowthSelect').addEventListener('change', (e) => {
      this.simState.alphaKwS2 = parseFloat(e.target.value);
    });

    bindSlider('qRatedSlider', 'qRatedVal',
      v => `${Math.round(v)} L/min (${(v * 0.06).toFixed(0)} m³/h)`,
      v => { this.simState.pumpCfg.ratedFlowLpm = v; }
    );

    bindSlider('pRatedSlider', 'pRatedVal',
      v => `${v.toFixed(2)} bar`,
      v => {
        this.simState.pumpCfg.ratedPressureBar = v;
        this.simState.pumpCfg.shutoffBar = Math.max(v + 1.5, Math.round(v * 1.35 * 10) / 10);
      }
    );

    bindSlider('pumpSpeedSlider', 'pumpSpeedVal',
      v => `${Math.round(v)}%`,
      v => { this.simState.pumpCfg.electricSpeedPct = v; }
    );

    document.getElementById('chkBlackout').addEventListener('change', (e) => {
      this.simState.blackout = e.target.checked;
      if (this.simState.blackout && this.simState.dieselAuto && this.simState.openIds.size > 0) {
        this.simState.dieselStarting = true;
        this.simState.dieselStartTimerSec = 6.5;
      } else {
        this.simState.dieselStarting = false;
      }
      this.needsHydraulicSolve = true;
    });

    document.getElementById('chkJockeyAuto').addEventListener('change', e => {
      this.simState.jockeyAuto = e.target.checked;
      this.needsHydraulicSolve = true;
    });
    document.getElementById('chkElectricAuto').addEventListener('change', e => {
      this.simState.electricAuto = e.target.checked;
      this.needsHydraulicSolve = true;
    });
    document.getElementById('chkDieselAuto').addEventListener('change', e => {
      this.simState.dieselAuto = e.target.checked;
      this.needsHydraulicSolve = true;
    });

    bindSlider('mainDiaSlider', 'mainDiaVal',
      v => `${Math.round(v * 100)}% DN CYPE`,
      v => { this.simState.mainDiaScale = v; }
    );

    bindSlider('branchDiaSlider', 'branchDiaVal',
      v => `${Math.round(v * 100)}% DN CYPE`,
      v => { this.simState.branchDiaScale = v; }
    );

    document.getElementById('cFactorSelect').addEventListener('change', (e) => {
      const v = e.target.value;
      this.simState.cFactorOverride = v === 'cype' ? null : parseFloat(v);
      this.needsHydraulicSolve = true;
    });

    bindSlider('elevOffsetSlider', 'elevOffsetVal',
      v => `${v >= 0 ? '+' : ''}${v.toFixed(1)} m (${(v * 0.0981).toFixed(2)} bar)`,
      v => { this.simState.elevationOffsetM = v; }
    );

    document.getElementById('bieSelect').addEventListener('change', (e) => {
      this.simState.bieFlowLpm = parseFloat(e.target.value);
      this.needsHydraulicSolve = true;
    });

    bindSlider('strainerSlider', 'strainerVal',
      v => `${Math.round(v)}%`,
      v => { this.simState.pumpCfg.strainerClogPct = v; }
    );

    bindSlider('valveSlider', 'valveVal',
      v => `${Math.round(v)}% cerrada`,
      v => { this.simState.pumpCfg.valveClosedPct = v; }
    );

    // Inspector close & toggle head button
    document.getElementById('inspClose').addEventListener('click', () => {
      this.selectedElement = null;
      document.getElementById('inspectorCard').classList.remove('visible');
    });

    document.getElementById('inspToggleHeadBtn').addEventListener('click', () => {
      if (this.selectedElement?.kind === 'node' && this.selectedElement.node.isEmitter) {
        const nid = String(this.selectedElement.node.id);
        if (this.simState.openIds.has(nid)) {
          this.simState.openIds.delete(nid);
          this.simState.manualForcedIds.delete(nid);
        } else {
          this.simState.openIds.add(nid);
          this.simState.manualForcedIds.add(nid);
        }
        this.needsHydraulicSolve = true;
      } else if (this.selectedElement?.kind === 'forklift_actor') {
        const drvIdx = this.selectedElement.driverActorIndex;
        this.selectedElement = null;
        document.getElementById('inspectorCard').classList.remove('visible');
        if (typeof drvIdx === 'number' && drvIdx >= 0) {
          this.v2UI?.activateCharacterControl(drvIdx, { from3DClick: true });
        }
      } else if (this.selectedElement?.kind === 'bie' || this.selectedElement?.kind === 'hydrant') {
        const kind = this.selectedElement.kind;
        const targetId = this.selectedElement.id;
        if (kind === 'bie' && Array.isArray(this.activeProject.bies)) {
          this.activeProject.bies = this.activeProject.bies.filter(b => b.id !== targetId);
        } else if (kind === 'hydrant' && Array.isArray(this.activeProject.hydrants)) {
          this.activeProject.hydrants = this.activeProject.hydrants.filter(h => h.id !== targetId);
        }
        this.selectedElement = null;
        document.getElementById('inspectorCard').classList.remove('visible');
        this.scene3d.loadProject(this.activeProject);
        if (this.activeProject.isUserSaved) saveProjectToLocalIDB(this.activeProject);
      }
    });
  }

  _populateProjectDropdown() {
    rebuildGroupedProjectSelectorDOM(this);
  }

  selectProject(idx) {
    if (this.videoExporter?.isRecording) {
      this.videoExporter.stopRecording();
    }
    this.selectedElement = null;
    document.getElementById('inspectorCard')?.classList.remove('visible');
    if (this.scene3d) {
      this.scene3d.pickFireMode = false;
      if (this.scene3d.fireReticle) this.scene3d.fireReticle.visible = false;
      if (this.scene3d.biesHydrants) this.scene3d.biesHydrants.placeMode = null;
    }
    const pickBtn = document.getElementById('btnPickFire');
    if (pickBtn) {
      pickBtn.classList.remove('armed');
      pickBtn.textContent = '+ Clic Fuegos 3D';
    }
    this.v2UI?.releaseCharacterControl?.();

    this.activeProject = this.projects[idx] || this.projects[0];
    this._populateProjectDropdown();

    // Populate fire zones dropdown
    const fzSel = document.getElementById('fireZoneSelect');
    if (fzSel) {
      fzSel.innerHTML = '';
      (this.activeProject.fireZones || []).forEach((fz, i) => {
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = fz.name;
        fzSel.appendChild(opt);
      });
    }

    // Show/hide manual deluge button & Bajo Altillo camera button
    const delRow = document.getElementById('delugeActionRow');
    if (delRow) {
      delRow.style.display = this.activeProject.systemType === 'deluge' ? 'block' : 'none';
    }
    const camAltBtn = document.getElementById('btnCamAltillo');
    if (camAltBtn) {
      const showInteriorPreset = this.activeProject.sceneTemplate === 'nave12' || this.activeProject.sceneTemplate === 'oficinas_pl4';
      camAltBtn.style.display = showInteriorPreset ? '' : 'none';
      camAltBtn.textContent = this.activeProject.sceneTemplate === 'oficinas_pl4' ? 'Interior' : 'Altillo';
    }
    const isDemoCampusSite = this.activeProject.sceneTemplate === 'nave12' || this.activeProject.sceneTemplate === 'camiones';
    const camCampusBtn = document.getElementById('btnCamCampus');
    const togCampusBtn = document.getElementById('btnToggleCampus');
    if (camCampusBtn) camCampusBtn.style.display = isDemoCampusSite ? '' : 'none';
    if (togCampusBtn) togCampusBtn.style.display = '';

    // Populate CYPE Benchmark comparison buttons
    const bmContainer = document.getElementById('cypeBenchmarksList');
    if (bmContainer) {
      bmContainer.innerHTML = '';
      (this.activeProject.cypeBenchmarks || []).forEach((bm) => {
        const b = document.createElement('button');
        b.className = 'btn btn-cype';
        b.innerHTML = `<b>✓ ${bm.name}</b><br><span style="font-weight:500;opacity:0.9">Ref CYPE: ${bm.expectedFlowLpm.toFixed(1)} L/min @ ${bm.expectedSupplyBar.toFixed(2)} bar (Nudo #${bm.expectedWorstId}: ${bm.expectedWorstBar.toFixed(2)} bar)</span>`;
        b.addEventListener('click', () => this.activateCypeBenchmark(bm));
        bmContainer.appendChild(b);
      });
    }

    this.scene3d.loadProject(this.activeProject);
    document.getElementById('btnThermalMap')?.classList.toggle('active', !!(this.scene3d.thermalOverlay?.enabled || this.scene3d.thermalEnabled));
    document.getElementById('btnCadFloorPlan')?.classList.toggle('active', !!this.scene3d.cadFloorEnabled);
    document.getElementById('btnBieCoverage')?.classList.toggle('active', !!this.scene3d.biesHydrants?.coverageEnabled);
    document.getElementById('btnEvacPlan')?.classList.toggle('active', !!this.scene3d.evacPlan?.isVisible());
    this._resetProjectDefaults();
    this._buildHeadsGridDOM();
    if (this.v2UI) {
      this.v2UI.refreshOperatorCameraOptions();
      this.v2UI.refreshNormativeAuditUI();
    }
    if (document.getElementById('memoriaSheetPanel')?.classList.contains('visible')) {
      this._renderMemoriaSheet();
    }
    const vidTitleInput = document.getElementById('vidClientTitle');
    if (vidTitleInput && (!vidTitleInput.value || vidTitleInput.dataset.autoFilled === '1')) {
      vidTitleInput.value = this.activeProject.reportFor || this.activeProject.client || '';
      vidTitleInput.dataset.autoFilled = '1';
    }
  }

  _resetProjectDefaults() {
    const pd = this.activeProject.pumpDefault;
    const s = this.simState;

    s.status = 'standby';
    s.fireActive = false;
    s.fires = [];
    s.benchmarkMode = null;
    s.fireElapsedSec = 0;
    s.hrrKw = 0;
    s.peakHrrKw = 0;
    s.maxCeilingGasTempC = 20;
    s.npshaM = 13.1;
    const fz0 = (this.activeProject.fireZones || [])[0];
    s.firePos = fz0 ? { x: fz0.x, y: fz0.y, z: fz0.z || 0 } : { x: 5, y: 5, z: 0 };
    s.fireSector = fz0?.sector || 'main';
    s.alphaKwS2 = fz0?.alphaKwS2 || 0.085;
    this.scene3d?.fireSmokeFX?.reset?.();

    s.openIds.clear();
    s.manualForcedIds.clear();
    s.bulbTemps.clear();
    for (const n of this.activeProject.network.nodes) {
      if (n.isEmitter) s.bulbTemps.set(String(n.id), 20.0);
    }
    if (this.activeProject.detectors) {
      for (const d of this.activeProject.detectors) {
        d.tempC = 20;
        d.tripped = false;
      }
    }

    s.delugeTripped = false;
    s.delugeAborted = false;
    document.getElementById('btnAbortDeluge')?.classList.remove('pp-armed');
    s.blackout = false;
    s.jockeyAuto = true;
    s.electricAuto = true;
    s.dieselAuto = true;
    s.dieselStarting = false;
    s.dieselStartTimerSec = 0;

    s.tankRemainingM3 = pd.tankVolumeM3 || 600;
    s.tankPct = 100;
    s.kScale = 1.0;
    s.rtiOverride = null;
    s.cFactorOverride = null;
    s.mainDiaScale = 1.0;
    s.branchDiaScale = 1.0;
    s.elevationOffsetM = 0;
    s.bieFlowLpm = 0;

    s.pumpCfg = {
      ratedFlowLpm: pd.ratedFlowLpm,
      ratedPressureBar: pd.ratedPressureBar,
      shutoffBar: pd.shutoffBar,
      electricSpeedPct: 100,
      dieselSpeedPct: 100,
      strainerClogPct: 0,
      valveClosedPct: 0,
      activePumpMode: 'jockey',
      tankEmpty: false
    };

    // Sync UI controls
    document.getElementById('qRatedSlider').max = String(Math.max(8000, Math.ceil(pd.ratedFlowLpm * 1.8)));
    document.getElementById('qRatedSlider').value = String(pd.ratedFlowLpm);
    document.getElementById('qRatedVal').textContent = `${Math.round(pd.ratedFlowLpm)} L/min (${(pd.ratedFlowLpm * 0.06).toFixed(0)} m³/h)`;

    document.getElementById('pRatedSlider').value = String(pd.ratedPressureBar);
    document.getElementById('pRatedVal').textContent = `${pd.ratedPressureBar.toFixed(2)} bar`;

    document.getElementById('pumpSpeedSlider').value = '100';
    document.getElementById('pumpSpeedVal').textContent = '100%';
    document.getElementById('chkBlackout').checked = false;
    document.getElementById('chkJockeyAuto').checked = true;
    document.getElementById('chkElectricAuto').checked = true;
    document.getElementById('chkDieselAuto').checked = true;

    document.getElementById('kScaleSelect').value = '1';
    document.getElementById('rtiSelect').value = 'cype';
    document.getElementById('cFactorSelect').value = 'cype';
    document.getElementById('mainDiaSlider').value = '1';
    document.getElementById('mainDiaVal').textContent = '100% DN CYPE';
    document.getElementById('branchDiaSlider').value = '1';
    document.getElementById('branchDiaVal').textContent = '100% DN CYPE';
    document.getElementById('elevOffsetSlider').value = '0';
    document.getElementById('elevOffsetVal').textContent = '+0.0 m (0.00 bar)';
    document.getElementById('bieSelect').value = '0';
    document.getElementById('strainerSlider').value = '0';
    document.getElementById('strainerVal').textContent = '0%';
    document.getElementById('valveSlider').value = '0';
    document.getElementById('valveVal').textContent = '0% cerrada';

    this._updateIgniteButtonUI();
    this._renderActiveFiresList();
    this.needsHydraulicSolve = true;
  }

  extinguishAndStandby() {
    this.simState.fireActive = false;
    this.simState.fires = [];
    this.simState.benchmarkMode = null;
    this.simState.fireElapsedSec = 0;
    this.simState.hrrKw = 0;
    this.simState.peakHrrKw = 0;
    this.simState.maxCeilingGasTempC = 20;
    this.simState.status = 'standby';
    this.simState.openIds.clear();
    this.simState.manualForcedIds.clear();
    this.simState.delugeTripped = false;
    this.simState.delugeAborted = false;
    this.simState.dieselStarting = false;
    this.simState.dieselStartTimerSec = 0;
    document.getElementById('btnAbortDeluge')?.classList.remove('pp-armed');
    for (const k of this.simState.bulbTemps.keys()) this.simState.bulbTemps.set(k, 20);
    if (this.activeProject.detectors) {
      for (const d of this.activeProject.detectors) { d.tempC = 20; d.tripped = false; }
    }
    this.scene3d?.fireSmokeFX?.reset?.();
    this._updateIgniteButtonUI();
    this._renderActiveFiresList();
    this.needsHydraulicSolve = true;
  }

  igniteFireAt(x, y, z = 0, sector = 'main', alpha = null) {
    this.extinguishAndStandby();
    this.addFireAt(x, y, z, sector, alpha);
  }

  addFireAt(x, y, z = 0, sector = 'main', alpha = null, customLabel = null) {
    if (this.simState.status === 'benchmark') {
      this.extinguishAndStandby();
    }
    if (this.simState.fires.length >= 6) {
      this.simState.fires.shift();
    }
    const useAlpha = alpha || this.simState.alphaKwS2 || 0.085;
    const fObj = {
      id: `F${this._fireSeq++}`,
      label: customLabel || (sector === 'altillo' ? 'Bajo Altillo' : `Punto (${x.toFixed(1)}, ${y.toFixed(1)})`),
      x,
      y,
      z,
      sector,
      alphaKwS2: useAlpha,
      elapsedSec: 0,
      hrrKw: 55,
      peakHrrKw: 55,
      contained: false
    };
    this.simState.fires.push(fObj);
    this.simState.firePos = { x, y, z };
    this.simState.fireSector = sector;
    this.simState.fireActive = true;
    if (this.simState.fires.length === 1) {
      this.simState.fireElapsedSec = 0;
    }
    this.simState.hrrKw = this.simState.fires.reduce((acc, f) => acc + f.hrrKw, 0);
    if (this.simState.hrrKw > this.simState.peakHrrKw) this.simState.peakHrrKw = this.simState.hrrKw;
    this.simState.status = 'growing';
    this._updateIgniteButtonUI();
    this._renderActiveFiresList();
  }

  removeFireById(fid) {
    this.simState.fires = this.simState.fires.filter(f => f.id !== fid);
    if (this.simState.fires.length === 0) {
      this.extinguishAndStandby();
    } else {
      const last = this.simState.fires[this.simState.fires.length - 1];
      this.simState.firePos = { x: last.x, y: last.y, z: last.z };
      this.simState.fireSector = last.sector;
      this.simState.hrrKw = this.simState.fires.reduce((acc, f) => acc + f.hrrKw, 0);
      this._updateIgniteButtonUI();
      this._renderActiveFiresList();
    }
  }

  _renderActiveFiresList() {
    const box = document.getElementById('activeFiresList');
    if (!box) return;
    const fires = this.simState.fires || [];
    if (fires.length === 0) {
      if (box.style.display !== 'none') box.style.display = 'none';
      if (box.childElementCount > 0) {
        box.innerHTML = '';
        box.dataset.fireIdsKey = '';
      }
      return;
    }
    box.style.display = 'flex';
    const idsKey = fires.map(f => f.id).join(',');
    if (box.dataset.fireIdsKey !== idsKey) {
      box.dataset.fireIdsKey = idsKey;
      box.innerHTML = fires
        .map((f, idx) => `<div class="fire-chip ${f.contained ? 'contained' : ''}" data-chip-fire="${f.id}"><span data-chip-txt="${f.id}"><b>Foco #${idx + 1}</b> (${f.sector === 'altillo' ? 'Altillo' : 'Nave/Isla'}) · ${Math.round(f.hrrKw)} kW</span><button type="button" class="fire-chip-rm" data-rm-fire="${f.id}" title="Apagar este foco">✕</button></div>`)
        .join('');
    } else {
      fires.forEach((f, idx) => {
        const chip = box.querySelector(`[data-chip-fire="${f.id}"]`);
        const span = box.querySelector(`[data-chip-txt="${f.id}"]`);
        if (chip) chip.classList.toggle('contained', !!f.contained);
        if (span) span.innerHTML = `<b>Foco #${idx + 1}</b> (${f.sector === 'altillo' ? 'Altillo' : 'Nave/Isla'}) · ${Math.round(f.hrrKw)} kW`;
      });
    }
  }

  tripDelugeManually() {
    if (this.activeProject.systemType !== 'deluge') return;
    this.simState.delugeAborted = false;
    document.getElementById('btnAbortDeluge')?.classList.remove('pp-armed');
    this.simState.delugeTripped = true;
    for (const n of this.activeProject.network.nodes) {
      if (n.isEmitter) this.simState.openIds.add(String(n.id));
    }
    this.needsHydraulicSolve = true;
  }

  toggleDelugeAbortPP(btnEl) {
    if (this.activeProject.systemType !== 'deluge') return;
    this.simState.delugeAborted = !this.simState.delugeAborted;
    btnEl?.classList.toggle('pp-armed', this.simState.delugeAborted);
    if (this.simState.delugeAborted) {
      this.simState.delugeTripped = false;
      this.simState.openIds.clear();
    }
    this.needsHydraulicSolve = true;
  }

  activateCypeBenchmark(bm) {
    this.extinguishAndStandby();
    this.simState.benchmarkMode = bm;
    this.simState.status = 'benchmark';
    if (bm.kScaleOverride != null) {
      this.simState.kScale = bm.kScaleOverride;
    } else {
      this.simState.kScale = 1.0;
    }
    for (const id of bm.openIds) {
      this.simState.openIds.add(String(id));
      this.simState.bulbTemps.set(String(id), 95);
    }
    if (this.activeProject.systemType === 'deluge') {
      this.simState.delugeTripped = true;
    }
    this._updateIgniteButtonUI();
    this.needsHydraulicSolve = true;
  }

  applyScenarioPreset(presetKey) {
    this._resetProjectDefaults();
    const fz = this.activeProject.fireZones[0];
    if (presetKey === 'design_ok') {
      this.igniteFireAt(fz.x, fz.y, fz.z || 0, fz.sector || 'main', fz.alphaKwS2);
    } else if (presetKey === 'blackout_diesel') {
      this.simState.blackout = true;
      document.getElementById('chkBlackout').checked = true;
      this.igniteFireAt(fz.x, fz.y, fz.z || 0, fz.sector || 'main', fz.alphaKwS2);
    } else if (presetKey === 'undersized_pipe') {
      this.simState.mainDiaScale = 0.68;
      this.simState.branchDiaScale = 0.70;
      document.getElementById('mainDiaSlider').value = '0.68';
      document.getElementById('mainDiaVal').textContent = '68% DN CYPE';
      document.getElementById('branchDiaSlider').value = '0.70';
      document.getElementById('branchDiaVal').textContent = '70% DN CYPE';
      this.igniteFireAt(fz.x, fz.y, fz.z || 0, fz.sector || 'main', 0.12);
    } else if (presetKey === 'clogged_strainer') {
      this.simState.pumpCfg.strainerClogPct = 82;
      document.getElementById('strainerSlider').value = '82';
      document.getElementById('strainerVal').textContent = '82%';
      this.igniteFireAt(fz.x, fz.y, fz.z || 0, fz.sector || 'main', 0.11);
    }
    this.needsHydraulicSolve = true;
  }

  _updateIgniteButtonUI() {
    const btn = document.getElementById('btnIgnite');
    if (!btn) return;
    if (this.simState.status === 'benchmark') {
      btn.textContent = 'Salir Hipótesis CYPE';
      btn.classList.add('extinguish');
    } else if (this.simState.fires && this.simState.fires.length > 0) {
      btn.textContent = `+ Sumar Foco (${this.simState.fires.length} act.)`;
      btn.classList.remove('extinguish');
    } else {
      btn.textContent = 'Iniciar Incendio';
      btn.classList.remove('extinguish');
    }
  }

  async _handleImportFile(file) {
    const banner = document.getElementById('statusBanner');
    try {
      banner.className = 'status-banner growing';
      banner.textContent = `Analizando listado CYPE "${file.name}" y reconstruyendo topología 3D...`;

      let newProj;
      if (file.name.toLowerCase().endsWith('.json')) {
        newProj = JSON.parse(await file.text());
      } else {
        newProj = await parseCypePdfFile(file);
      }

      this.projects.push(newProj);
      this.selectProject(this.projects.length - 1);

      banner.className = 'status-banner contained';
      banner.textContent = `¡Proyecto CYPE importado! ${newProj.network.nodes.length} nudos y ${newProj.network.pipes.length} tuberías cargadas en 3D.`;
    } catch (err) {
      banner.className = 'status-banner uncontrolled';
      banner.textContent = `Error al importar CYPE: ${err.message}`;
      alert('No se pudo importar el archivo CYPE:\n\n' + err.message);
    }
  }

  exportStandaloneHtml(clientAutoPlayMode = false) {
    const projClone = JSON.parse(JSON.stringify(this.activeProject));
    projClone.pumpDefault.ratedFlowLpm = this.simState.pumpCfg.ratedFlowLpm;
    projClone.pumpDefault.ratedPressureBar = this.simState.pumpCfg.ratedPressureBar;
    projClone.pumpDefault.shutoffBar = this.simState.pumpCfg.shutoffBar;

    const openTag = '<' + 'script id="embedded-cype-project" type="application/json">';
    const closeTag = '<' + '/script>';
    const safeJson = JSON.stringify(projClone).split(closeTag).join('<\\/' + 'script>');
    const slotRx = new RegExp(openTag + '[\\s\\S]*?' + closeTag, 'i');
    let outHtml = PRISTINE_TEMPLATE_HTML.replace(
      slotRx,
      openTag + safeJson + closeTag
    );
    // Para archivos .HTML portátiles abiertos desde disco local (file://), resolver vendor desde GitHub Pages (sin CDN externo)
    outHtml = outHtml.split('./vendor/').join('https://sergiiopachecoo.github.io/simulador-pci-3d/vendor/');
    if (clientAutoPlayMode) {
      outHtml = outHtml.replace('<html lang="es">', '<html lang="es" data-client-mode="1">');
    }

    const slug = this.activeProject.name.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_|_$/g, '');
    const blob = new Blob([outHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = clientAutoPlayMode
      ? `Visor_Cliente_AutoPlay_PCI_${slug}.html`
      : `Simulador_3D_PCI_${slug}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  _updatePumpSequencing(dtSimSec) {
    const s = this.simState;
    const hasFlowDemand = s.openIds.size > 0 || s.bieFlowLpm > 0;

    if (!hasFlowDemand) {
      s.dieselStarting = false;
      s.pumpCfg.activePumpMode = s.jockeyAuto ? 'jockey' : 'none';
      s.pumpCfg.residualStaticBar = s.jockeyAuto ? s.pumpCfg.shutoffBar : 1.2;
      return;
    }

    // Demand active! Determine Electric vs Diesel vs Jockey fallback
    if (!s.blackout && s.electricAuto) {
      s.dieselStarting = false;
      if (s.pumpCfg.activePumpMode !== 'electric') {
        s.pumpCfg.activePumpMode = 'electric';
        this.needsHydraulicSolve = true;
      }
    } else if (s.dieselAuto) {
      if (s.pumpCfg.activePumpMode !== 'diesel') {
        if (!s.dieselStarting) {
          s.dieselStarting = true;
          s.dieselStartTimerSec = 6.0; // UNE 23500 / EN 12845 diesel start sequence (~6s)
          s.pumpCfg.activePumpMode = s.jockeyAuto ? 'jockey' : 'none';
          s.pumpCfg.residualStaticBar = 0.8;
          this.needsHydraulicSolve = true;
        } else {
          s.dieselStartTimerSec -= dtSimSec;
          if (s.dieselStartTimerSec <= 0) {
            s.dieselStarting = false;
            s.pumpCfg.activePumpMode = 'diesel';
            this.needsHydraulicSolve = true;
          }
        }
      }
    } else {
      const fallback = s.jockeyAuto ? 'jockey' : 'none';
      if (s.pumpCfg.activePumpMode !== fallback) {
        s.pumpCfg.activePumpMode = fallback;
        s.pumpCfg.residualStaticBar = 0.4;
        this.needsHydraulicSolve = true;
      }
    }
  }

  _stepFireAndThermalPhysics(dtSimSec) {
    const s = this.simState;
    if (!s.fireActive || !s.fires || s.fires.length === 0) return;

    s.fireElapsedSec += dtSimSec;
    const worstP = this.hydResult?.worstHead?.pressureBar ?? 0;
    const minReqP = this.activeProject.minHeadPressureBar || 0.35;

    let totalHrr = 0;
    let anyUncontrolled = false;
    let allContained = true;

    // 1. Step growth vs local sprinkler suppression for EACH simultaneous fire independently!
    const isDelugeSys = this.activeProject.systemType === 'deluge';
    for (const f of s.fires) {
      f.elapsedSec += dtSimSec;
      let localDeliveredMmMin = 0;
      let localOpenCount = 0;
      let nearestEmitterDistM = Infinity;

      for (const nd of this.activeProject.network.nodes) {
        if (!nd.isEmitter) continue;
        if (!isDelugeSys && nd.sector && f.sector && nd.sector !== f.sector) continue;
        const dist = Math.hypot(nd.x - f.x, nd.y - f.y);
        if (dist < nearestEmitterDistM) nearestEmitterDistM = dist;
        if (this.hydResult && s.openIds.has(String(nd.id)) && dist <= 9.5) {
          const nr = this.hydResult.nodeResults[nd.id];
          if (nr && nr.flowLpm > 5) {
            localOpenCount++;
            localDeliveredMmMin += nr.flowLpm / (nd.areaM2 || this.activeProject.areaPerHeadM2 || 9.0);
          }
        }
      }
      f.nearestEmitterDistM = nearestEmitterDistM;

      const targetDens = (f.sector === 'altillo' && this.activeProject.altilloDensityMmMin)
        ? this.activeProject.altilloDensityMmMin
        : this.activeProject.designDensityMmMin;
      const avgDelivered = localOpenCount > 0 ? (localDeliveredMmMin / localOpenCount) : 0;
      f.avgDelivered = avgDelivered;
      f.targetDens = targetDens;
      f.localOpenCount = localOpenCount;

      if (localOpenCount > 0 && avgDelivered >= targetDens * 0.82 && worstP >= minReqP * 0.90) {
        const coolingFactor = 0.085 * (avgDelivered / targetDens);
        f.hrrKw = Math.max(75, f.hrrKw * Math.exp(-coolingFactor * dtSimSec));
        if (f.elapsedSec > 8 && f.hrrKw < f.peakHrrKw * 0.80) {
          f.contained = true;
        }
      } else {
        f.contained = false;
        const rawGrowthRate = 2 * f.alphaKwS2 * Math.min(220, f.elapsedSec + 8);
        const partialBrake = localOpenCount > 0 ? Math.max(0.22, 1 - 0.65 * (avgDelivered / Math.max(1, targetDens))) : 1.0;
        f.hrrKw = Math.min(5500, f.hrrKw + rawGrowthRate * partialBrake * dtSimSec);
        if (f.hrrKw > f.peakHrrKw) f.peakHrrKw = f.hrrKw;
        if (f.hrrKw >= 4200 || (s.openIds.size >= 10 && worstP < minReqP)) {
          anyUncontrolled = true;
        }
      }

      if (!f.contained) allContained = false;
      totalHrr += f.hrrKw;
    }

    s.hrrKw = totalHrr;
    if (totalHrr > s.peakHrrKw) s.peakHrrKw = totalHrr;
    s.status = anyUncontrolled ? 'uncontrolled' : (allContained ? 'contained' : 'growing');

    let maxGasT = 20;

    // Helper: Multi-plume Alpert Ceiling-Jet superposition at (px, py, pz, sectorFilter)
    const evalMultiPlumeAt = (px, py, pz, sectorFilter = null) => {
      let sumDeltaT15 = 0;
      let maxVel = 0.12;
      for (const f of s.fires) {
        if (sectorFilter && f.sector && f.sector !== sectorFilter) continue;
        const r = Math.hypot(px - f.x, py - f.y);
        const hClear = Math.max(0.8, pz - (f.z || 0));
        const jet = computeAlpertCeilingJet(0.70 * f.hrrKw, r, hClear, 20);
        const dT = Math.max(0, jet.gasTempC - 20);
        sumDeltaT15 += Math.pow(dT, 1.5);
        if (jet.gasVelMs > maxVel) maxVel = jet.gasVelMs;
      }
      return { gasTempC: 20 + Math.pow(sumDeltaT15, 2 / 3), gasVelMs: maxVel };
    };

    // 2. Deluge Mode: heat ATEX detectors from ALL active fires
    if (this.activeProject.systemType === 'deluge') {
      const dets = this.activeProject.detectors || [];
      let z1Trip = false, z2Trip = false;
      for (const d of dets) {
        if (!Number.isFinite(d.tempC)) d.tempC = 20;
        const tripT = Number.isFinite(d.tripTempC) ? d.tripTempC : (Number.isFinite(d.tempTripC) ? d.tempTripC : 78);
        const detRti = Number.isFinite(d.rti) ? d.rti : 45;
        const jet = evalMultiPlumeAt(d.x, d.y, d.z, null);
        if (jet.gasTempC > maxGasT) maxGasT = jet.gasTempC;
        d.tempC = stepThermalBulbRTI(d.tempC, jet.gasTempC, jet.gasVelMs, detRti, dtSimSec, s.delugeTripped ? 85 : 0);
        if (d.tempC >= tripT) d.tripped = true;
        if (d.tripped && d.zone === 'Z1') z1Trip = true;
        if (d.tripped && d.zone === 'Z2') z2Trip = true;
      }
      if (!s.delugeTripped && !s.delugeAborted && z1Trip && z2Trip) {
        s.delugeTripped = true;
        for (const nd of this.activeProject.network.nodes) {
          if (nd.isEmitter) s.openIds.add(String(nd.id));
        }
        this.needsHydraulicSolve = true;
      }
      for (const nd of this.activeProject.network.nodes) {
        if (!nd.isEmitter) continue;
        const jet = evalMultiPlumeAt(nd.x, nd.y, nd.z, null);
        s.bulbTemps.set(String(nd.id), s.delugeTripped ? 26 : Math.min(95, jet.gasTempC * 0.65));
      }
      s.maxCeilingGasTempC = maxGasT;
      return;
    }

    // 3. Wet / Dry Automatic Sprinklers: heat individual thermal glass bulbs from ALL fires in same R-60 sector!
    let newlyOpened = false;
    for (const nd of this.activeProject.network.nodes) {
      if (!nd.isEmitter) continue;
      const nid = String(nd.id);

      const jet = evalMultiPlumeAt(nd.x, nd.y, nd.z + s.elevationOffsetM, nd.sector || null);
      if (jet.gasTempC <= 20.05) {
        const cur = s.bulbTemps.get(nid) ?? 20;
        s.bulbTemps.set(nid, cur + (20 - cur) * 0.05 * dtSimSec);
        continue;
      }
      if (jet.gasTempC > maxGasT) maxGasT = jet.gasTempC;

      if (!s.openIds.has(nid)) {
        const prevT = s.bulbTemps.get(nid) ?? 20;
        const rti = s.rtiOverride || nd.rti || 95;
        const nearOpen = s.openIds.size > 0 ? 14 : 0;
        const nextT = stepThermalBulbRTI(prevT, jet.gasTempC, jet.gasVelMs, rti, dtSimSec, nearOpen);
        s.bulbTemps.set(nid, nextT);

        if (nextT >= (nd.bulbTempC || 68)) {
          s.openIds.add(nid);
          newlyOpened = true;
        }
      }
    }

    s.maxCeilingGasTempC = maxGasT;
    if (newlyOpened) this.needsHydraulicSolve = true;
  }

  _stepTankAndNpsh(dtSimSec) {
    const s = this.simState;
    const qLpm = this.hydResult ? this.hydResult.totalFlowLpm : 0;
    const totalVol = this.activeProject.pumpDefault.tankVolumeM3 || 600;

    if (qLpm > 1 && s.status !== 'benchmark') {
      const usedM3 = (qLpm / 1000) * (dtSimSec / 60);
      s.tankRemainingM3 = Math.max(0, s.tankRemainingM3 - usedM3);
      s.tankPct = (s.tankRemainingM3 / totalVol) * 100;
      if (s.tankRemainingM3 <= 0.05 && !s.pumpCfg.tankEmpty) {
        s.pumpCfg.tankEmpty = true;
        this.needsHydraulicSolve = true;
      }
    }

    // NPSHa calculation: P_atm (~10.1 m) + static tank head (0..3.2 m) - vapor head (0.24 m) - suction strainer loss
    const staticTankHeadM = 3.2 * (s.tankPct / 100);
    const clog = s.pumpCfg.strainerClogPct / 100;
    const qRatio = qLpm / Math.max(200, s.pumpCfg.ratedFlowLpm);
    const suctionLossM = (0.45 + 6.8 * clog * clog) * qRatio * qRatio;
    s.npshaM = Math.max(0.4, 10.1 + staticTankHeadM - 0.24 - suctionLossM);
  }

  _loop(now) {
    try {
      const dtReal = Math.min(0.08, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.elapsedAnimSec += dtReal;

      const dtSim = dtReal * this.timeScale;

      this._updatePumpSequencing(dtSim);
      this._stepFireAndThermalPhysics(dtSim);
      this._stepTankAndNpsh(dtSim);

      if (this.needsHydraulicSolve) {
        this.hydResult = solveHydraulicNetwork(this.activeProject.network, this.simState.openIds, {
          cFactorOverride: this.simState.cFactorOverride,
          mainDiaScale: this.simState.mainDiaScale,
          branchDiaScale: this.simState.branchDiaScale,
          kFactorScale: this.simState.kScale,
          elevationOffsetM: this.simState.elevationOffsetM,
          bieFlowLpm: this.simState.bieFlowLpm,
          pumpCfg: this.simState.pumpCfg
        });
        this.needsHydraulicSolve = false;
        this._renderRightTelemetry();
        this._renderPumpCurveCanvas();
        this._renderInspector();
      } else if (Math.floor(this.elapsedAnimSec * 5) !== this._lastUiTick) {
        this._lastUiTick = Math.floor(this.elapsedAnimSec * 5);
        this._renderRightTelemetry();
        this._renderHeadsGridValues();
        if (this.simState.fireActive) this._renderActiveFiresList();
      }

      if (this.videoExporter?.isRecording) {
        this.videoExporter.stepRecordingDirector(dtReal);
        this._updateRecTopTimerUI();
      }

      if (this.scene3d && !this.scene3d._webglContextLost) {
        this.scene3d.updateSimulationVisuals(this.simState, this.hydResult, dtReal, this.elapsedAnimSec);
      }
      if (this.v2UI?.updateLiveEvacuationHud) {
        this.v2UI.updateLiveEvacuationHud(false);
      }

      if (this.videoExporter?.isRecording) {
        this.videoExporter.captureFrame();
      }
    } catch (loopErr) {
      this._loopErrorCount = (this._loopErrorCount || 0) + 1;
      if (this._loopErrorCount <= 3 || this._loopErrorCount % 120 === 0) {
        console.error('Error recuperado en bucle de simulación:', loopErr);
      }
    } finally {
      requestAnimationFrame((t) => this._loop(t));
    }
  }

  _onVideoStateChanged() {
    const rec = !!this.videoExporter?.isRecording;
    const btnOpen = document.getElementById('btnOpenVideoModal');
    const btnStop = document.getElementById('btnStopRecordingTop');
    if (btnOpen) btnOpen.style.display = rec ? 'none' : '';
    if (btnStop) btnStop.style.display = rec ? 'inline-block' : 'none';
  }

  _updateRecTopTimerUI() {
    const btnStop = document.getElementById('btnStopRecordingTop');
    if (!btnStop || !this.videoExporter) return;
    const sec = Math.floor(this.videoExporter.recordedSec || 0);
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    if (this.videoExporter.isAutoSequence) {
      const tot = this.videoExporter.autoDurationSec;
      btnStop.textContent = `● AUTO ${mm}:${ss}/${tot}s — Guardar ya`;
    } else {
      btnStop.textContent = `● REC ${mm}:${ss} — Guardar Vídeo`;
    }
  }

  _renderRightTelemetry() {
    const s = this.simState;
    const h = this.hydResult;
    if (!h) return;

    const emittersTotal = this.activeProject.network.nodes.filter(n => n.isEmitter).length;
    const banner = document.getElementById('statusBanner');
    const rightPill = document.getElementById('rightStatePill');
    const diagInfo = diagnoseSimulationState(this);
    rightPill.classList.toggle('is-fault', diagInfo.severity === 'critical');
    rightPill.classList.toggle('is-warn', diagInfo.severity === 'warning');

    // Status Banner & Pill text
    if (s.dieselStarting) {
      banner.className = 'status-banner uncontrolled';
      banner.textContent = `CORTE ELÉCTRICO ACTIVO — Arrancando Bomba Diésel de Reserva en ${s.dieselStartTimerSec.toFixed(1)} s...`;
      rightPill.style.background = '#d97706';
      rightPill.textContent = 'TRANSICIÓN A DIÉSEL · Clic info ↗';
    } else if (diagInfo.severity === 'critical') {
      const nf = s.fires?.length || 1;
      const wBar = h.worstHead ? h.worstHead.pressureBar.toFixed(2) : h.supplyPressureBar.toFixed(2);
      banner.className = 'status-banner uncontrolled';
      banner.textContent = `${diagInfo.causes[0]?.title || 'Fallo / Déficit Crítico'} (${s.fireActive ? `${nf} foco${nf > 1 ? 's' : ''} · ${Math.round(s.hrrKw)} kW · ` : ''}${wBar} bar) — Haz clic aquí o en FALLO para ver cómo solucionarlo`;
      rightPill.style.background = '#dc2626';
      rightPill.textContent = diagInfo.pillText;
    } else if (s.status === 'benchmark' && s.benchmarkMode) {
      const bm = s.benchmarkMode;
      const errQ = Math.abs(h.totalFlowLpm - bm.expectedFlowLpm);
      banner.className = 'status-banner contained';
      banner.textContent = `${bm.name} — Simulador: ${h.totalFlowLpm.toFixed(1)} L/min @ ${h.supplyPressureBar.toFixed(2)} bar | CYPE: ${bm.expectedFlowLpm.toFixed(1)} L/min @ ${bm.expectedSupplyBar.toFixed(2)} bar`;
      rightPill.style.background = '#059669';
      rightPill.textContent = `VERIFICACIÓN EXACTA CYPE (ΔQ = ${errQ.toFixed(1)} L/min)`;
    } else if (s.status === 'standby') {
      banner.className = 'status-banner standby';
      banner.textContent = `EN ESPERA — Red CYPE presurizada a ${h.supplyPressureBar.toFixed(2)} bar (${emittersTotal} emisores listos · Haz clic en Iniciar Incendio o Shift+Clic en 3D)`;
      rightPill.style.background = diagInfo.severity === 'warning' ? '#d97706' : '#0369a1';
      rightPill.textContent = diagInfo.severity === 'warning' ? diagInfo.pillText : 'SISTEMA EN ESPERA — PRESURIZADO';
    } else if (s.status === 'contained') {
      const nf = s.fires?.length || 1;
      banner.className = 'status-banner contained';
      banner.textContent = `${nf > 1 ? nf + ' FOCOS CONTROLADOS' : 'INCENDIO CONTROLADO'} en ${Math.round(s.fireElapsedSec)} s — ${h.openCount}/${emittersTotal} emisores abiertos · Operarios evacuados`;
      rightPill.style.background = '#0d9488';
      rightPill.textContent = 'INCENDIO CONTROLADO — CUMPLE DISEÑO';
    } else {
      const nf = s.fires?.length || 1;
      banner.className = 'status-banner growing';
      banner.textContent = `${nf > 1 ? nf + ' FUEGOS SIMULTÁNEOS' : 'INCENDIO ACTIVO'} (${Math.round(s.hrrKw)} kW) — Techo ${Math.round(s.maxCeilingGasTempC)} °C · ${h.openCount}/${emittersTotal} abiertos`;
      rightPill.style.background = '#d97706';
      rightPill.textContent = diagInfo.severity === 'warning'
        ? diagInfo.pillText
        : (nf > 1 ? `${nf} FOCOS ACTIVOS — CALENTANDO RED` : 'INCENDIO ACTIVO — CALENTANDO BULBOS');
    }

    // KPIs
    const qM3h = h.totalFlowLpm * 0.06;
    document.getElementById('kpiFlow').textContent = `${h.totalFlowLpm.toFixed(1)} L/min (${qM3h.toFixed(1)} m³/h)`;
    document.getElementById('kpiHeaderP').textContent = `${h.supplyPressureBar.toFixed(2)} bar`;
    document.getElementById('kpiOpenHeads').textContent = `${h.openCount} / ${emittersTotal} uds.`;

    const minP = this.activeProject.minHeadPressureBar || 0.50;
    const worstEl = document.getElementById('kpiWorstHead');
    if (h.worstHead) {
      worstEl.textContent = `#${h.worstHead.label} · ${h.worstHead.pressureBar.toFixed(2)} bar (${h.worstHead.flowLpm.toFixed(1)} L/min)`;
      worstEl.className = h.worstHead.pressureBar >= minP ? 'val-ok' : 'val-bad';
    } else {
      worstEl.textContent = '-- (Cerrados)';
      worstEl.className = '';
    }

    const targetD = (s.fireSector === 'altillo' && this.activeProject.altilloDensityMmMin)
      ? this.activeProject.altilloDensityMmMin
      : this.activeProject.designDensityMmMin;
    const delivEl = document.getElementById('kpiDensity');
    if (h.worstHead) {
      const dReal = h.worstHead.densityMmMin;
      delivEl.textContent = `${dReal.toFixed(1)} / ${targetD.toFixed(1)} mm/min`;
      delivEl.className = dReal >= targetD * 0.95 ? 'val-ok' : (dReal >= targetD * 0.75 ? 'val-warn' : 'val-bad');
    } else {
      delivEl.textContent = `0.0 / ${targetD.toFixed(1)} mm/min`;
      delivEl.className = '';
    }

    document.getElementById('kpiHrr').textContent = `${Math.round(s.hrrKw)} kW (pico ${Math.round(s.peakHrrKw)} kW)`;

    // Shaft hydraulic power: P_hyd = Q(m3/s) * P(Pa) / eta (~0.72)
    const shaftKw = h.totalFlowLpm > 1 ? ((h.totalFlowLpm / 60000) * (h.supplyPressureBar * 1e5)) / (1000 * 0.72) : 0;
    document.getElementById('kpiShaftPower').textContent = `${shaftKw.toFixed(1)} kW (${s.pumpCfg.activePumpMode.toUpperCase()})`;

    const npshEl = document.getElementById('kpiNpsh');
    npshEl.textContent = `${s.npshaM.toFixed(1)} m / req. 4.2 m`;
    npshEl.className = s.npshaM >= 4.5 ? 'val-ok' : 'val-bad';

    const velEl = document.getElementById('kpiVelocity');
    velEl.textContent = `${h.maxMainVelocityMs.toFixed(2)} / ${h.maxBranchVelocityMs.toFixed(2)} m/s`;
    velEl.className = (h.maxMainVelocityMs <= 6.2 && h.maxBranchVelocityMs <= 10.0) ? 'val-ok' : 'val-warn';

    const endurEl = document.getElementById('kpiEndurance');
    if (h.totalFlowLpm > 5) {
      const mins = (s.tankRemainingM3 * 1000) / h.totalFlowLpm;
      endurEl.textContent = `${Math.round(mins)} min (req. ${this.activeProject.supplyTimeMin} min)`;
      endurEl.className = mins >= this.activeProject.supplyTimeMin ? 'val-ok' : 'val-bad';
    } else {
      endurEl.textContent = `${s.tankRemainingM3.toFixed(0)} m³ disponibles (100%)`;
      endurEl.className = 'val-ok';
    }

    // Pressure budget breakdown
    document.getElementById('pbStatic').textContent = `${h.pressureBudget.staticBar.toFixed(2)} bar`;
    document.getElementById('pbRiser').textContent = `${h.pressureBudget.riserValveBar.toFixed(2)} bar`;
    document.getElementById('pbNetwork').textContent = `${h.pressureBudget.networkFrictionBar.toFixed(2)} bar`;
    document.getElementById('pbResidual').textContent = `${h.pressureBudget.residualBar.toFixed(2)} bar`;

    // Diagnostic normative message
    const diag = document.getElementById('diagBox');
    if (diagInfo.severity === 'critical') {
      diag.className = 'diag-box bad';
      const topCause = diagInfo.causes[0];
      diag.textContent = `⚠ ${topCause ? topCause.title : 'ALERTA HIDRÁULICA'}. Haz clic aquí o en el botón rojo superior para ver por qué falla y solucionarlo en 1 clic.`;
    } else if (h.openCount === 0) {
      diag.className = 'diag-box';
      diag.textContent = `Red CYPE en reposo a ${h.supplyPressureBar.toFixed(2)} bar. Pasa el ratón por cualquier opción para ver cómo funciona o haz clic aquí para abrir el diagnosticador.`;
    } else {
      diag.className = 'diag-box';
      const stdName = this.activeProject.systemType === 'deluge' ? 'UNE 23503 / CYPE' : 'UNE-EN 12845 / CYPE';
      diag.textContent = `CUMPLE ${stdName}: Nudo más desfavorable #${h.worstHead?.label || '--'} recibe ${h.worstHead?.pressureBar.toFixed(2) || '0.00'} bar (≥ ${minP.toFixed(2)} bar) aportando ${h.worstHead?.densityMmMin.toFixed(1) || '0.0'} mm/min.`;
    }

    this._renderHeadsGridValues();
  }

  _renderPumpCurveCanvas() {
    const canvas = document.getElementById('pumpCurveCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 310;
    const h = canvas.clientHeight || 132;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const padL = 32, padR = 10, padT = 10, padB = 20;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    const qRated = this.simState.pumpCfg.ratedFlowLpm || 3000;
    const qMax = Math.max(qRated * 1.65, (this.hydResult?.totalFlowLpm || 0) * 1.2, 1500);
    const pMax = Math.max((this.simState.pumpCfg.shutoffBar || 8.5) * 1.18, 10);

    const xOf = q => padL + (q / qMax) * pw;
    const yOf = p => padT + ph - (p / pMax) * ph;

    // Grid lines
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '9px Segoe UI, sans-serif';
    for (let i = 0; i <= 4; i++) {
      const pVal = (pMax * i) / 4;
      const y = yOf(pVal);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + pw, y); ctx.stroke();
      ctx.fillText(pVal.toFixed(0), 6, y + 3);
    }
    for (let i = 0; i <= 4; i++) {
      const qVal = (qMax * i) / 4;
      const x = xOf(qVal);
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + ph); ctx.stroke();
      ctx.fillText(Math.round(qVal).toString(), x - 10, h - 4);
    }

    // Pump Supply Curve P(Q) in Red
    const curveCfg = { ...this.simState.pumpCfg, activePumpMode: this.simState.blackout && this.simState.dieselAuto ? 'diesel' : 'electric' };
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let s = 0; s <= 60; s++) {
      const q = (qMax * s) / 60;
      const p = evaluateSupplyPressureBar(q, curveCfg);
      const x = xOf(q), y = yOf(p);
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // System Demand Curve N^1.85 in Green when heads are open
    if (this.hydResult && this.hydResult.totalFlowLpm > 5) {
      const qOp = this.hydResult.totalFlowLpm;
      const pOp = this.hydResult.supplyPressureBar;
      const pStatic = this.hydResult.pressureBudget.staticBar;
      const kSys = Math.max(0, (pOp - pStatic) / Math.pow(qOp, 1.85));

      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let s = 0; s <= 50; s++) {
        const q = (qMax * s) / 50;
        const p = pStatic + kSys * Math.pow(q, 1.85);
        if (p > pMax * 1.05) break;
        const x = xOf(q), y = yOf(p);
        if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Live glowing operating point
      const ox = xOf(qOp), oy = yOf(pOp);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(ox, oy, 4.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // CYPE Official Benchmark Reference Point (Gold diamond)
    const bm0 = this.activeProject.cypeBenchmarks?.[0];
    if (bm0) {
      const bx = xOf(bm0.expectedFlowLpm);
      const by = yOf(bm0.expectedSupplyBar);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _buildHeadsGridDOM() {
    const grid = document.getElementById('headsGrid');
    grid.innerHTML = '';
    this.headCellEls = new Map();

    const emitters = this.activeProject.network.nodes
      .filter(n => n.isEmitter)
      .slice()
      .sort((a, b) => (parseInt(a.label, 10) || 0) - (parseInt(b.label, 10) || 0));

    for (const nd of emitters) {
      const cell = document.createElement('div');
      cell.className = 'head-cell';
      cell.innerHTML = `<div class="hc-id">#${nd.label}</div><div class="hc-val">20°C</div>`;
      cell.title = `Nudo CYPE #${nd.label} (K=${nd.kFactor.toFixed(1)}, Cota ${nd.z.toFixed(2)} m) — Clic para inspeccionar / abrir`;
      cell.addEventListener('click', () => {
        this.selectedElement = { kind: 'node', id: nd.id, node: nd };
        this._renderInspector();
      });
      grid.appendChild(cell);
      this.headCellEls.set(String(nd.id), { el: cell, valEl: cell.querySelector('.hc-val'), node: nd });
    }
  }

  _renderHeadsGridValues() {
    if (!this.headCellEls) return;
    const minP = this.activeProject.minHeadPressureBar || 0.50;
    for (const [nid, item] of this.headCellEls.entries()) {
      const isOpen = this.simState.openIds.has(nid);
      if (isOpen) {
        const p = this.hydResult?.nodeResults?.[nid]?.pressureBar ?? 0;
        item.el.className = p >= minP ? 'head-cell open-ok' : 'head-cell open-starved';
        item.valEl.textContent = `${p.toFixed(2)}b`;
      } else {
        const t = this.simState.bulbTemps.get(nid) ?? 20;
        item.el.className = t > 32 ? 'head-cell heating' : 'head-cell';
        item.valEl.textContent = `${Math.round(t)}°C`;
      }
    }
  }

  _renderInspector() {
    const card = document.getElementById('inspectorCard');
    const info = this.selectedElement;
    if (!info) {
      card.classList.remove('visible');
      return;
    }
    card.classList.add('visible');
    const titleEl = document.getElementById('inspTitle');
    const bodyEl = document.getElementById('inspBody');
    const btn = document.getElementById('inspToggleHeadBtn');

    if (info.kind === 'node') {
      const nd = info.node;
      const nr = this.hydResult?.nodeResults?.[nd.id];
      const bTemp = this.simState.bulbTemps.get(String(nd.id)) ?? 20;
      titleEl.textContent = `Nudo CYPE #${nd.label} (${nd.isEmitter ? (this.activeProject.systemType === 'deluge' ? 'Pulverizador' : 'Rociador') : nd.type})`;
      const refHtml = nd.cypeRefPressureBar != null
        ? `<span>Ref. CYPE Oficial:</span><b>${nd.cypeRefPressureBar.toFixed(2)} bar · ${nd.cypeRefFlowLpm.toFixed(1)} L/min</b>`
        : '';
      bodyEl.innerHTML = `
        <span>Cota geométrica (Z):</span><b>${(nd.z + this.simState.elevationOffsetM).toFixed(2)} m</b>
        <span>Presión actual:</span><b>${nr ? nr.pressureBar.toFixed(2) : '--'} bar</b>
        <span>Caudal descarga:</span><b>${nr ? nr.flowLpm.toFixed(1) : '0.0'} L/min</b>
        ${nd.isEmitter ? `<span>Factor K / Bulbo:</span><b>K-${nd.kFactor.toFixed(1)} · ${Math.round(bTemp)}°C / ${nd.bulbTempC}°C</b>` : ''}
        ${refHtml}
      `;
      if (nd.isEmitter) {
        btn.style.display = 'block';
        btn.textContent = this.simState.openIds.has(String(nd.id)) ? 'Cerrar este emisor manualmente' : 'Forzar apertura de este emisor';
      } else {
        btn.style.display = 'none';
      }
    } else if (info.kind === 'pipe') {
      const p = info.pipe;
      const pr = this.hydResult?.pipeResults?.find(r => r.id === p.id);
      const absFlow = pr ? (pr.absFlowLpm ?? Math.abs(pr.flowLpm || 0)) : 0;
      const velMs = pr ? (pr.velocityMs ?? 0) : 0;
      const fLoss = pr ? (pr.frictionLossBar ?? 0) : 0;
      titleEl.textContent = `Tubería CYPE ${p.u} → ${p.v} (DN ${p.dn} mm)`;
      bodyEl.innerHTML = `
        <span>Longitud / Coef. K:</span><b>${Number(p.lengthM || 0).toFixed(2)} m · K=${Number(p.kLoss || 0).toFixed(2)}</b>
        <span>Caudal en tramo:</span><b>${absFlow.toFixed(1)} L/min</b>
        <span>Velocidad del agua:</span><b>${velMs.toFixed(2)} m/s</b>
        <span>Pérdida de carga ΔP:</span><b>${fLoss.toFixed(3)} bar</b>
      `;
      btn.style.display = 'none';
    } else if (info.kind === 'bie' || info.kind === 'hydrant') {
      titleEl.textContent = info.label || (info.kind === 'bie' ? 'Boca de Incendio Equipada' : 'Hidrante Exterior');
      bodyEl.innerHTML = `
        <span>Especificación:</span><b>${info.spec || '--'}</b>
        <span>Coordenadas (X, Y):</span><b>(${Number(info.x).toFixed(1)} m, ${Number(info.y).toFixed(1)} m)</b>
      `;
      btn.style.display = 'block';
      btn.textContent = '🗑 Retirar este equipo de la planta 3D';
    } else if (info.kind === 'forklift_actor') {
      const fk = this.scene3d?.actors?.forklifts?.[info.forkliftIndex];
      titleEl.textContent = fk?.name || 'Carretilla Elevadora Contrapesada';
      bodyEl.innerHTML = `
        <span>Estado operativo:</span><b>${fk?.statusText || 'En servicio'}</b>
        <span>Altura horquillas:</span><b>${fk ? fk.liftHeight.toFixed(2) : '0.15'} m (${fk?.carriedPallet ? 'Con carga' : 'Sin carga'})</b>
        <span>Posición (X, Y):</span><b>(${fk ? fk.rig.group.position.x.toFixed(1) : '--'} m, ${fk ? fk.rig.group.position.z.toFixed(1) : '--'} m)</b>
      `;
      if (typeof info.driverActorIndex === 'number' && info.driverActorIndex >= 0) {
        btn.style.display = 'block';
        btn.textContent = '🎮 Bajar y controlar Carretillero con Flechas';
      } else {
        btn.style.display = 'none';
      }
    }
  }

  _renderMemoriaSheet() {
    const body = document.getElementById('memSheetBody');
    const title = document.getElementById('memSheetTitle');
    if (!body || !this.activeProject) return;
    const p = this.activeProject;
    const ms = p.memoriaSummary || {};
    if (title) title.textContent = ms.docTitle || `Ficha Técnica — ${p.name}`;

    const items = [
      ['Titular / Destinatario y Autoría', `${p.reportFor || p.client}  ·  Emplazamiento: ${p.location}<br><b>Autoría:</b> ${p.author}`],
      ['Marco Reglamentario y Normativo', ms.normativa || p.hazardClass],
      ['Descripción Constructiva y Geometría', ms.superficieYConstruccion || `${p.dimensions.lengthX} × ${p.dimensions.widthY} m`],
      ['Caracterización del Riesgo y Tasas de Diseño', ms.cargaFuego || `${p.hazardClass} (${p.designDensityMmMin} mm/min)`],
      ['Rociadores / Boquillas Pulverizadoras', ms.emisores || `Área op.: ${p.areaOperationM2} m²`],
      ['Tuberías, Alturas y Límites Hidráulicos', ms.alturasAlmacenamiento || `Autonomía ${p.supplyTimeMin} min`],
      ['Puesto de Control y Equipos Auxiliares', ms.elementosAuxiliares || p.pumpDefault.modelName],
      ['Abastecimiento PCI y Detección / Disparo', ms.abastecimiento || `${p.pumpDefault.modelName} · Reserva ${p.pumpDefault.tankVolumeM3} m³`]
    ];

    body.innerHTML = items
      .map(([lbl, val]) => `<div class="mem-row"><div class="mem-row-lbl">${lbl}</div><div class="mem-row-val">${val}</div></div>`)
      .join('');
  }
}

function bootCypeSimulator() {
  window.__pciModuleBooted = true;
  window.__pciClearBootWatchdog?.();
  if (!window.__cypeSimApp) {
    try {
      window.__cypeSimApp = new CypeSimulatorApp();
      window.__pciClearBootWatchdog?.();
    } catch (err) {
      console.error('Error al inicializar PCI 3D Studio:', err);
      const msg = err && err.message ? err.message : String(err);
      const b = document.getElementById('statusBanner');
      if (b) {
        b.className = 'status-banner danger';
        b.textContent = '⚠ Error iniciando visor 3D: ' + msg;
      }
      const vp = document.getElementById('viewport3d');
      if (vp && !vp.querySelector('canvas') && !document.getElementById('bootWatchdogBanner')) {
        const host = document.querySelector('.workspace') || document.body;
        const card = document.createElement('div');
        card.id = 'bootWatchdogBanner';
        card.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:42;width:min(560px,calc(100vw - 32px));background:rgba(15,23,42,0.94);color:#f8fafc;border:1px solid #ef4444;border-radius:14px;padding:20px 24px;font-family:Inter,system-ui,sans-serif;line-height:1.5;box-shadow:0 18px 40px rgba(0,0,0,0.38)';
        card.innerHTML =
          '<div style="font-weight:800;font-size:15px;color:#fca5a5;margin-bottom:8px">⚠ No se pudo inicializar el motor 3D WebGL</div>' +
          '<div style="font-size:12.5px;margin-bottom:10px"><b>Error exacto:</b> <code>' + msg.replace(/</g, '&lt;') + '</code></div>' +
          '<div style="font-size:12.5px;opacity:0.92">En Chrome/Edge: abre <code>chrome://settings/system</code>, activa <b>«Usar aceleración de gráficos cuando esté disponible»</b> y reinicia el navegador.</div>';
        host.appendChild(card);
      }
    }
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootCypeSimulator);
} else {
  bootCypeSimulator();
}
