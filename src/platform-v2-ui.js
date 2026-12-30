// ============================================================================
// CONTROLADOR MODULAR DE INTERFAZ PLATAFORMA OFICIAL PCI Studio PCI v2
// Gestiona:
//  1. Ayuda Técnica por Clic Derecho (contextmenu) en modos de tubería e Isotermas CFD
//  2. Cámara en 1ª Persona Libre (WASD) y Vista desde los Ojos de cada Operario EPI
//  3. Ingesta Efímera Multi-Archivo (.ZIP/.PDF/.DXF/.DOCX/Fotos/Vídeos con 0 bytes guardados)
//  4. Auditoría Normativa OCA (29 normas) + Remediación en 1 Clic + Chat Coloquial
//  5. Generador Oficial NIST FDS v6 (.fds) + Ejecución Cloud Gratuita GitHub Actions (0 €)
//  6. Generador de Proyecto de Conclusión con Vistas/Planos + Enlace Web Cliente / Firebase 0 €
// ============================================================================

import { ingestProjectBundleFiles } from './ephemeral-ingestor.js';
import {
  auditProjectCompliance,
  applyNormativeRemediation,
  processColloquialEngineeringPrompt
} from './normativa/auditor-pci-engine.js';
import {
  generateOfficialNistFdsInput,
  dispatchFdsToGithubActions,
  parseAndPlotFdsCsv
} from './fds-nist-generator.js';
import {
  captureProjectEngineeringViews,
  generateConcludingProjectReport
} from './project-report-builder.js';
import {
  buildClientSimulationUrl,
  detectCurrentGithubRepo,
  saveProjectToGithubZeroCost,
  loadProjectFromGithubZeroCost,
  getSavedFirebaseConfig,
  saveFirebaseConfig,
  saveProjectToFirestoreZeroCost,
  loadProjectFromFirestoreZeroCost
} from './firebase-zero-cost.js';
import {
  registerVersionedProjectInApp,
  hydrateSavedProjectsOnBoot,
  comparePairedProjectVersions,
  rebuildGroupedProjectSelectorDOM,
  syncProjectToGithubLibrary,
  deleteProjectFromLocalIDB,
  saveProjectToLocalIDB,
  ensureProjectVersionMetadata
} from './project-library-versioning.js';
import {
  previewFromScratchNormativeDesign,
  buildProjectFromScratchConfig
} from './from-scratch-wizard.js';
import {
  generateAndDownloadDocxMemoria,
  downloadBoqExcelCsv
} from './memoria-docx-boq-generator.js';
import { downloadProject3DDxf } from './dxf-3d-exporter.js';
import { InteractiveHelpAndDiagnosticsController } from './interactive-help-and-diagnostics.js';
import { getProjectEvacuationPlanSpec } from './evacuation-plan-3d.js';

const TECHNICAL_HELP_CARDS = {
  ral3000: {
    badge: 'CAPA MATERIAL OBRA',
    title: 'Acabado Real de Obra (RAL 3000 / Galvanizado)',
    html: `
      <div>Muestra el material físico real instalado en planta e ilumina dinámicamente los tramos por los que circula agua durante la descarga:</div>
      <div class="rc-swatch-list">
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#991b1b"></span><strong>Rojo oscuro (RAL 3000 en reposo):</strong> Acero pintado en red húmeda presurizada.</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#dc2626"></span><strong>Rojo vivo iluminado:</strong> Tramo húmedo con flujo activo de extinción (<em>Q &gt; 2 L/min</em>).</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#9ca3af"></span><strong>Acero galvanizado gris:</strong> Red seca aguas abajo del puesto de diluvio (obligatorio s/ <code>UNE 23502</code> apdo. 6 y <code>UNE 23503</code>).</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#7dd3fc"></span><strong>Azul celeste galvanizado:</strong> Red de agua pulverizada descargando agua a las boquillas abiertas.</div>
      </div>`
  },
  pressure: {
    badge: 'MAPA HIDRÁULICO (bar)',
    title: 'Presión Manométrica Nodo a Nodo (Hazen-Williams)',
    html: `
      <div>Mapa de calor continuo calculado nodo a nodo mediante conservación de masa y pérdida de carga de Hazen-Williams (<code>ΔP = 6,05·10⁵ · L · Q¹·⁸⁵ / [C¹·⁸⁵ · d⁴·⁸⁷]</code>):</div>
      <div class="rc-swatch-list">
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#2563eb"></span><strong>Azul / Cian:</strong> Máxima presión en colector de impulsión y acometida.</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#22c55e"></span><strong>Verde:</strong> Presión intermedia equilibrada en anillos principales.</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#f97316"></span><strong>Naranja / Rojo:</strong> Caída de presión hacia el rociador o boquilla hidráulicamente más desfavorable (permite localizar estrangulamientos de un vistazo).</div>
      </div>`
  },
  velocity: {
    badge: 'CINEMÁTICA FLUIDO (v = Q/A)',
    title: 'Velocidad del Agua en Tuberías (m/s)',
    html: `
      <div>Colorea cada conducción según la velocidad real del agua (<code>v = Q / A</code>) contrastada con los límites normativos de <code>UNE-EN 12845</code> y <code>UNE 23503</code>:</div>
      <div class="rc-swatch-list">
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#475569"></span><strong>Gris (0 m/s):</strong> Agua estanca sin caudal en ese ramal.</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#10b981"></span><strong>Verde (≤ 3,0 m/s):</strong> Régimen óptimo con mínima pérdida por fricción.</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#f59e0b"></span><strong>Ámbar (3,0 – 6,0 m/s):</strong> Límite máximo <code>UNE-EN 12845</code> (apdo. 13.2.2) en válvulas, filtros y caudalímetros.</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#f97316"></span><strong>Naranja (6,0 – 10,0 m/s):</strong> Admisible en ramales de rociadores (<code>≤ 10 m/s</code>); atención en agua pulverizada <code>UNE 23503</code> apdo. 11.1 (<strong>tope obligatorio 8,0 m/s</strong>) y <code>NFPA 15</code> (<em>Pv &gt; 5% Pt</em> desde 6,1 m/s).</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#ef4444"></span><strong>Rojo (&gt; 10,0 m/s):</strong> Fuera de norma; exige aumentar diámetro nominal DN.</div>
      </div>`
  },
  dn: {
    badge: 'AUDITORÍA CAD DE SECCIONES',
    title: 'Diámetro Nominal Comercial (DN 20 a DN 200)',
    html: `
      <div>Pinta cada diámetro nominal con una paleta tipo plano CAD para auditar visualmente telescópicos, anillos y cambios de sección:</div>
      <div class="rc-swatch-list">
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#38bdf8"></span><strong>DN 20 / DN 25 / DN 32:</strong> Cian / Turquesa (bajantes y puntas de ramal).</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#22c55e"></span><strong>DN 40 / DN 50:</strong> Verde / Lima (ramales secundarios).</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#eab308"></span><strong>DN 65 / DN 80:</strong> Amarillo / Naranja (subcolectores).</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#ef4444"></span><strong>DN 100 / DN 125 / DN 150:</strong> Rojo / Magenta / Violeta (colectores generales y montante).</div>
      </div>`
  },
  isotherms: {
    badge: 'TERMODINÁMICA DE PLUMA ALPERT',
    title: 'Isotermas CFD en Cubierta (°C) e Inercia Térmica RTI',
    html: `
      <div>Activa bajo cubierta un mapa térmico en tiempo real calculado con las correlaciones físicas de <strong>chorro de techo (<em>ceiling-jet</em>) de Alpert</strong>:</div>
      <div class="rc-swatch-list">
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#38bdf8"></span><strong>Anillo 68 °C:</strong> Umbral estático de ampolla roja (Bajo Altillo / In-Rack).</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#facc15"></span><strong>Anillo 79 °C – 88 °C:</strong> Umbral ampolla amarilla (cubierta Nave 12) y sondas ATEX Fenwal (88 °C).</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#ef4444"></span><strong>Núcleo ≥ 140 °C:</strong> Eje vertical de impacto convectivo sobre cubierta.</div>
      </div>
      <div>Permite visualizar hasta dónde llega la bolsa de gases calientes y entender por qué un rociador a 4 m rompe su bulbo mientras el de 8 m aún se está calentando según su <strong>Índice de Tiempo de Respuesta (<code>RTI</code> en (m·s)¹/²)</strong>.</div>`
  },
  cad_floor: {
    badge: 'CALCO CAD 1:1 EN SUELO 3D',
    title: 'Plano CAD (.DXF / Imagen) Proyectado sobre la Planta',
    html: `
      <div>Proyecta a escala métrica exacta <code>1:1</code> el plano arquitectónico o de instalaciones sobre la losa de hormigón para comprobar replanteo de tuberías, muros, sectores <code>R-60</code> y pasillos:</div>
      <div style="margin-top:6px">
        <button type="button" class="btn btn-auto-video" data-rc-action="upload_cad_floor" style="width:100%">
          📐 Cargar o Sustituir Plano .DXF / .PNG / .JPG en Suelo 3D
        </button>
      </div>`
  },
  bie_coverage: {
    badge: 'RIPCI RD 513/2017 · RSCIEI RD 164/2025',
    title: 'Cobertura Geométrica de BIEs (25+5 m) e Hidrantes (40 m)',
    html: `
      <div>Analiza en malla de <code>1 × 1 m</code> que ningún punto del recinto quede sin cubrir:</div>
      <div class="rc-swatch-list">
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#10b981"></span><strong>Disco verde sólido (25 m):</strong> Longitud desplegada de manguera BIE + línea punteada a <code>30 m</code> (<code>+5 m</code> alcance de chorro s/ RIPCI).</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#38bdf8"></span><strong>Anillo azul (40 m):</strong> Radio de cobertura exterior de Hidrantes de columna <code>DN 100</code>.</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#ef4444"></span><strong>Mancha roja en suelo:</strong> Zona ciega descubierta (<code>&gt; 30 m</code> a la BIE más cercana) que exige instalar una BIE adicional.</div>
      </div>
      <div class="btn-row" style="margin-top:6px;gap:5px">
        <button type="button" class="btn btn-auto-video" data-rc-action="place_bie25" style="font-size:10.5px;padding:6px">+ BIE Ø25 en 3D</button>
        <button type="button" class="btn btn-auto-video" data-rc-action="place_bie45" style="font-size:10.5px;padding:6px">+ BIE Ø45 en 3D</button>
        <button type="button" class="btn btn-free-video" data-rc-action="place_hyd100" style="font-size:10.5px;padding:6px">+ Hidrante DN100</button>
      </div>`
  },
  evac_plan: {
    badge: 'CTE DB-SI 3 · RSCIEI RD 164/2025 · RD 393/2007',
    title: 'Vías de Evacuación Fotoluminiscentes en Suelo y Plan de Autoprotección',
    html: `
      <div>Proyecta sobre la losa 3D el <strong>Plan de Evacuación y Autoprotección</strong> con simulación humana y logística en tiempo real:</div>
      <div class="rc-swatch-list">
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#059669"></span><strong>Pasillo verde con chevrons animados (UNE 23034):</strong> Recorridos protegidos hacia cada <em>Salida de Planta</em> y <em>Punto de Encuentro (ISO 7010 E007)</em>.</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#dc2626"></span><strong>Tramo rojo/ámbar cortado:</strong> Hipótesis de bloqueo <code>CTE DB-SI 3</code> cuando un foco invade una salida (&lt; 7,2 m), desviando automáticamente al personal hacia salidas alternativas.</div>
        <div class="rc-swatch-row"><span class="rc-dot" style="background:#f59e0b"></span><strong>Protocolo de Carretillas ("Toros"):</strong> Retirada de horquillas, descenso de carga a cota <code>0,00 m</code>, parada fuera de vía y evacuación a pie del conductor.</div>
      </div>`
  }
};

export class PlatformV2UIController {
  constructor(app) {
    this.app = app;
    this.modals = [
      'ingestStudioModal',
      'projectLibraryModal',
      'auditChatDrawer',
      'fdsCloudModal',
      'reportClientModal',
      'videoStudioPanel',
      'memoriaSheetPanel',
      'failureDiagModal'
    ];
    this._capturedViews = [];

    this._bindRightClickHelp();
    this._bindFirstPersonCameraUI();
    this._bindCharacterArrowControlUI();
    this._bindCadAndBieDockControls();
    this._bindIngestModal();
    this._bindProjectLibraryModal();
    this._bindAuditAndChatUI();
    this._bindFdsCloudModal();
    this._bindReportAndClientLinkModal();
    this._bindV2LayoutDrawersAndTheme();
    this._syncTopBarHeightObserver();
    this.helpDiag = new InteractiveHelpAndDiagnosticsController(this.app, this);
    this._bindGlobalModalEscape();
    hydrateSavedProjectsOnBoot(this.app)
      .then(() => this._checkUrlClientModeOnBoot())
      .catch((err) => console.warn('Aviso hidratación inicial proyectos:', err));
  }

  _escHtml(str = '') {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  _bindGlobalModalEscape() {
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape') return;
      const fpMode = this.app.scene3d?.fpCamera?.mode || 'off';
      const actorCtrl = (this.app.scene3d?.actors?.controlledIndex ?? -1) >= 0;
      if (fpMode !== 'off' || actorCtrl) return;
      let closedAny = false;
      for (const id of this.modals) {
        const el = document.getElementById(id);
        if (el?.classList.contains('visible')) {
          el.classList.remove('visible');
          closedAny = true;
        }
      }
      const rcPop = document.getElementById('rightClickHelpPopover');
      if (rcPop?.classList.contains('visible')) {
        rcPop.classList.remove('visible');
        closedAny = true;
      }
      const insp = document.getElementById('inspectorCard');
      if (insp?.classList.contains('visible')) {
        insp.classList.remove('visible');
        this.app.selectedElement = null;
        closedAny = true;
      }
      if (closedAny) {
        document.getElementById('btnMemoriaSheet')?.classList.remove('active');
        document.getElementById('btnOpenVideoModal')?.classList.remove('active');
      }
    });
  }

  _bindV2LayoutDrawersAndTheme() {
    const btnLeft = document.getElementById('btnToggleLeftDrawer');
    const btnRight = document.getElementById('btnToggleRightDrawer');
    const btnTheme = document.getElementById('btnThemeToggleV2');
    const dockEl = document.getElementById('bottomFloatingDock');
    const btnDockCollapse = document.getElementById('btnCollapseBottomDock');
    const btnDockExpand = document.getElementById('btnExpandBottomDock');

    btnDockCollapse?.addEventListener('click', () => {
      if (dockEl) dockEl.style.display = 'none';
      if (btnDockExpand) btnDockExpand.style.display = 'inline-flex';
      document.documentElement.style.setProperty('--dock-h', '28px');
    });

    btnDockExpand?.addEventListener('click', () => {
      if (btnDockExpand) btnDockExpand.style.display = 'none';
      if (dockEl) {
        dockEl.style.display = 'flex';
        const dh = Math.max(36, Math.round(dockEl.getBoundingClientRect().height));
        document.documentElement.style.setProperty('--dock-h', `${dh}px`);
      }
    });

    btnLeft?.addEventListener('click', () => {
      const collapsed = document.body.classList.toggle('left-collapsed');
      btnLeft.textContent = collapsed ? '▶' : '◀';
    });

    btnRight?.addEventListener('click', () => {
      const collapsed = document.body.classList.toggle('right-collapsed');
      btnRight.textContent = collapsed ? '◀' : '▶';
    });

    btnTheme?.addEventListener('click', () => {
      const isDark = document.body.classList.toggle('v2-dark-theme');
      btnTheme.textContent = isDark ? '🌙 Oscuro' : '☀ Claro';
      this.app.scene3d?._syncAtmosphereToCampus?.();
    });
  }

  _syncTopBarHeightObserver() {
    const topBar = document.querySelector('.top-bar');
    const dock = document.querySelector('.bottom-floating-dock');
    if (typeof ResizeObserver === 'undefined') return;
    if (topBar) {
      const syncH = () => {
        const h = Math.max(44, Math.round(topBar.getBoundingClientRect().height));
        document.documentElement.style.setProperty('--topbar-h', `${h}px`);
      };
      syncH();
      new ResizeObserver(syncH).observe(topBar);
    }
    if (dock) {
      const syncDockH = () => {
        const dh = Math.max(42, Math.round(dock.getBoundingClientRect().height));
        document.documentElement.style.setProperty('--dock-h', `${dh}px`);
      };
      syncDockH();
      new ResizeObserver(syncDockH).observe(dock);
    }
  }

  _closeOtherModals(exceptId) {
    for (const id of this.modals) {
      if (id !== exceptId) {
        document.getElementById(id)?.classList.remove('visible');
      }
    }
    document.getElementById('rightClickHelpPopover')?.classList.remove('visible');
    if (exceptId !== 'memoriaSheetPanel') {
      document.getElementById('btnMemoriaSheet')?.classList.remove('active');
    }
    if (exceptId !== 'videoStudioPanel') {
      document.getElementById('btnOpenVideoModal')?.classList.remove('active');
    }
  }

  // ==========================================================================
  // 1. CLIC IZQUIERDO = ACTIVAR · CLIC DERECHO = FICHA TÉCNICA EXPLICATIVA
  // ==========================================================================
  _bindRightClickHelp() {
    const pop = document.getElementById('rightClickHelpPopover');
    const badgeEl = document.getElementById('rcHelpBadge');
    const titleEl = document.getElementById('rcHelpTitle');
    const bodyEl = document.getElementById('rcHelpBody');
    if (!pop) return;

    const showCard = (key, clientX, clientY) => {
      const info = TECHNICAL_HELP_CARDS[key];
      if (!info) return;
      badgeEl.textContent = info.badge;
      titleEl.textContent = info.title;
      bodyEl.innerHTML = info.html;
      pop.classList.add('visible');

      const w = 380;
      const h = pop.offsetHeight || 270;
      const left = Math.max(12, Math.min(window.innerWidth - w - 12, clientX - 40));
      const top = Math.max(54, Math.min(window.innerHeight - h - 14, clientY + 12));
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;
    };

    document.querySelectorAll('[data-help-key]').forEach((btn) => {
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        showCard(btn.dataset.helpKey, e.clientX, e.clientY);
      });
    });

    // Botón resumen accesible también con clic izquierdo para portátiles / pantallas táctiles
    document.getElementById('btnModeLegendInfo')?.addEventListener('click', (e) => {
      e.stopPropagation();
      badgeEl.textContent = 'GUÍA RÁPIDA DE CAPAS 3D E ISOTERMAS';
      titleEl.textContent = 'Modos de Visualización Hidráulica y Térmica';
      bodyEl.innerHTML = Object.values(TECHNICAL_HELP_CARDS)
        .map(c => `<div style="border-left:3px solid #38bdf8;padding-left:8px;margin-bottom:6px"><strong style="color:#f8fafc">${c.title}</strong>${c.html}</div>`)
        .join('');
      pop.classList.add('visible');
      pop.style.maxHeight = '76vh';
      pop.style.overflowY = 'auto';
      pop.style.left = `${Math.max(16, (window.innerWidth - 420) * 0.5)}px`;
      pop.style.top = '88px';
    });

    document.getElementById('rcHelpClose')?.addEventListener('click', () => pop.classList.remove('visible'));
    pop.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rc-action]');
      if (!btn) return;
      const act = btn.dataset.rcAction;
      pop.classList.remove('visible');
      if (act === 'upload_cad_floor') {
        document.getElementById('cadFloorImageInput')?.click();
      } else if (act === 'place_bie25') {
        this._startPlacingEquipment('BIE_25');
      } else if (act === 'place_bie45') {
        this._startPlacingEquipment('BIE_45');
      } else if (act === 'place_hyd100') {
        this._startPlacingEquipment('HYDRANT_100');
      }
    });
    window.addEventListener('pointerdown', (e) => {
      if (pop.classList.contains('visible') && !pop.contains(e.target)) {
        pop.classList.remove('visible');
      }
    });
  }

  // ==========================================================================
  // 2. CÁMARA EN PRIMERA PERSONA LIBRE + OJOS DE CADA OPERARIO EPI
  // ==========================================================================
  _bindFirstPersonCameraUI() {
    const sel = document.getElementById('fpModeSelect');
    const hint = document.getElementById('fpHudHint');
    if (!sel) return;

    const syncFpHint = (m) => {
      const hasActorCtrl = (this.app.scene3d?.actors?.controlledIndex ?? -1) >= 0;
      if (hint) {
        hint.style.display = (m === 'free' || (m !== 'off' && !hasActorCtrl)) ? 'block' : 'none';
      }
      this._syncActorControlHudButtons();
    };

    if (this.app.scene3d?.fpCamera) {
      this.app.scene3d.fpCamera.onModeChange = (m) => {
        sel.value = m;
        syncFpHint(m);
      };
    }

    sel.addEventListener('change', () => {
      const val = sel.value;
      sel.blur();
      if (val === 'free' && (this.app.scene3d?.actors?.controlledIndex ?? -1) >= 0) {
        this.releaseCharacterControl({ keepFpMode: true });
      }
      const m = this.app.scene3d.setFirstPersonMode(val);
      if (m.startsWith('op_') && (this.app.scene3d?.actors?.controlledIndex ?? -1) >= 0) {
        const idx = parseInt(m.slice(3), 10);
        if (!Number.isNaN(idx) && idx !== this.app.scene3d.actors.controlledIndex) {
          this.activateCharacterControl(idx, { keepCamera: true });
        }
      }
      syncFpHint(m);
    });
  }

  refreshOperatorCameraOptions() {
    const sel = document.getElementById('fpModeSelect');
    const hint = document.getElementById('fpHudHint');
    if (!sel) return;

    this.app.scene3d.setFirstPersonMode('off');
    if (hint) hint.style.display = 'none';

    sel.innerHTML = `
      <option value="off">🎥 Orbital 3D</option>
      <option value="free">🚶 1ª Persona Libre (WASD + Ratón)</option>
    `;
    const ops = this.app.scene3d?.actors?.operators || [];
    ops.forEach((op, idx) => {
      const opt = document.createElement('option');
      opt.value = `op_${idx}`;
      opt.textContent = `👷 Ojos: ${op.name}`;
      sel.appendChild(opt);
    });
    sel.value = 'off';

    this._populateActorControlDropdown();
    this._syncActorControlHudVisibility();

    // Actualizar estado del botón Entorno 3D compacto
    const campusBtn = document.getElementById('btnToggleCampus');
    if (campusBtn && this.app.scene3d?.campus3D) {
      const on = !!this.app.scene3d.campus3D.enabled;
      campusBtn.classList.toggle('active', on);
      campusBtn.textContent = 'Entorno';
    }
  }

  // ==========================================================================
  // 2A-BIS. CONTROL MANUAL DE PERSONAJES CON FLECHAS (CON O SIN FUEGO)
  // ==========================================================================
  _populateActorControlDropdown() {
    const aSel = document.getElementById('actorCtrlSelect');
    if (!aSel) return;
    const ops = this.app.scene3d?.actors?.operators || [];
    aSel.innerHTML = '';
    ops.forEach((op, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = `${op.cfg?.isForkliftDriver ? '🚜' : '👷'} ${op.name}`;
      aSel.appendChild(opt);
    });
    const cur = this.app.scene3d?.actors?.controlledIndex ?? -1;
    if (cur >= 0 && cur < ops.length) {
      aSel.value = String(cur);
    }
  }

  activateCharacterControl(actorIndex = 0, opts = {}) {
    const actors = this.app.scene3d?.actors;
    if (!actors || !actors.operators || actors.operators.length === 0) return null;

    const safeIdx = Math.max(0, Math.min(actors.operators.length - 1, actorIndex));
    const fpMode = this.app.scene3d?.fpCamera?.mode || 'off';
    const fpSel = document.getElementById('fpModeSelect');

    if (fpMode === 'free') {
      this.app.scene3d.setFirstPersonMode('off');
      if (fpSel) fpSel.value = 'off';
    } else if (fpMode.startsWith('op_') && fpMode !== `op_${safeIdx}`) {
      this.app.scene3d.setFirstPersonMode(`op_${safeIdx}`);
      if (fpSel) fpSel.value = `op_${safeIdx}`;
    }

    const isEmergency = !!(this.app.simState.fireActive || this.app.simState.delugeTripped);
    const op = actors.setControlledOperator(safeIdx, isEmergency, this.app.simState.fires || []);

    if (op && !opts.from3DClick && !opts.keepCamera && (this.app.scene3d?.fpCamera?.mode || 'off') === 'off') {
      this.app.scene3d.focusOnActor?.(safeIdx, true);
    } else if (op && opts.from3DClick && actors.followCameraEnabled && (this.app.scene3d?.fpCamera?.mode || 'off') === 'off') {
      this.app.scene3d.focusOnActor?.(safeIdx, false);
    }

    this._populateActorControlDropdown();
    this._syncActorControlHudVisibility();
    this.updateLiveEvacuationHud(true);

    const banner = document.getElementById('statusBanner');
    if (banner && op) {
      banner.textContent = `🎮 Controlando a "${op.name}" — Usa las flechas ↑ ↓ ← → (o WASD) para moverlo libremente haya fuego o no · Shift correr · Tab cambiar · Esc soltar.`;
    }
    return op;
  }

  releaseCharacterControl(opts = {}) {
    const actors = this.app.scene3d?.actors;
    if (!actors) return;
    const isEmergency = !!(this.app.simState.fireActive || this.app.simState.delugeTripped);
    actors.clearManualInputs?.();
    actors.setControlledOperator(-1, isEmergency, this.app.simState.fires || []);

    if (!opts.keepFpMode && (this.app.scene3d?.fpCamera?.mode || 'off').startsWith('op_')) {
      this.app.scene3d.setFirstPersonMode('off');
      const fpSel = document.getElementById('fpModeSelect');
      if (fpSel) fpSel.value = 'off';
    }

    this._syncActorControlHudVisibility();
    this.updateLiveEvacuationHud(true);
  }

  _syncActorControlHudButtons() {
    const actors = this.app.scene3d?.actors;
    const idx = actors?.controlledIndex ?? -1;
    const btnFollow = document.getElementById('btnActorFollowCam');
    const btnPov = document.getElementById('btnActorPovToggle');
    const btnSprint = document.getElementById('btnActorSprint');
    const fpMode = this.app.scene3d?.fpCamera?.mode || 'off';

    if (btnFollow && actors) {
      btnFollow.classList.toggle('active', !!actors.followCameraEnabled && fpMode === 'off');
    }
    if (btnPov) {
      const isPov = idx >= 0 && fpMode === `op_${idx}`;
      btnPov.classList.toggle('active', isPov);
      btnPov.textContent = isPov ? '🎥 Vista 3ªP' : '👁 Ojos 1ªP';
    }
    if (btnSprint && actors) {
      const sprinting = !!(actors._virtualMove?.sprint || actors._manualKeys?.has('ShiftLeft') || actors._manualKeys?.has('ShiftRight'));
      btnSprint.classList.toggle('pressed', sprinting);
    }

    document.querySelectorAll('[data-actor-dir]').forEach((el) => {
      const d = el.dataset.actorDir;
      const k = actors?._manualKeys;
      const v = actors?._virtualMove;
      let active = false;
      if (d === 'up') active = !!(v?.up || k?.has('ArrowUp') || k?.has('KeyW'));
      if (d === 'down') active = !!(v?.down || k?.has('ArrowDown') || k?.has('KeyS'));
      if (d === 'left') active = !!(v?.left || k?.has('ArrowLeft') || k?.has('KeyA'));
      if (d === 'right') active = !!(v?.right || k?.has('ArrowRight') || k?.has('KeyD'));
      el.classList.toggle('pressed', active);
    });
  }

  _syncActorControlHudVisibility() {
    const actors = this.app.scene3d?.actors;
    const active = (actors?.controlledIndex ?? -1) >= 0;
    const bar = document.getElementById('actorControlHudBar');
    const btnDock = document.getElementById('btnControlActor');
    const hint = document.getElementById('fpHudHint');
    const aSel = document.getElementById('actorCtrlSelect');

    if (aSel && actors && aSel.options.length !== (actors.operators?.length || 0)) {
      this._populateActorControlDropdown();
    }
    if (bar) bar.style.display = active ? 'flex' : 'none';
    if (btnDock) {
      btnDock.classList.toggle('active', active);
      btnDock.textContent = active ? '🎮 Activo' : '🎮 Mover';
    }
    if (active && hint) {
      hint.style.display = 'none';
    }
    if (active && aSel && actors) {
      aSel.value = String(actors.controlledIndex);
    }
    this._syncActorControlHudButtons();
    this._tickCharacterControlHud();
  }

  _tickCharacterControlHud() {
    const actors = this.app.scene3d?.actors;
    const op = actors?.getControlledOperator?.();
    const pill = document.getElementById('actorCtrlStatusPill');
    if (!op || !pill) return;
    const p = op.rig.group.position;
    const isEmergency = !!(this.app.simState.fireActive || this.app.simState.delugeTripped);
    const elevTxt = p.y > 0.25 ? ` · +${p.y.toFixed(1)}m` : '';
    if (isEmergency) {
      if (op.arrivedSafe) {
        pill.className = 'ach-status-pill safe';
        pill.textContent = `🟢 EN P.E. (${p.x.toFixed(1)}, ${p.z.toFixed(1)} m)`;
      } else {
        pill.className = 'ach-status-pill fire';
        pill.textContent = `🔥 FUEGO (${p.x.toFixed(1)}, ${p.z.toFixed(1)} m${elevTxt})`;
      }
    } else {
      pill.className = 'ach-status-pill';
      pill.textContent = `(${p.x.toFixed(1)}, ${p.z.toFixed(1)} m${elevTxt})`;
    }
  }

  _bindCharacterArrowControlUI() {
    const btnDock = document.getElementById('btnControlActor');
    const aSel = document.getElementById('actorCtrlSelect');
    const btnPrev = document.getElementById('btnActorPrev');
    const btnNext = document.getElementById('btnActorNext');
    const btnFollow = document.getElementById('btnActorFollowCam');
    const btnPov = document.getElementById('btnActorPovToggle');
    const btnRelease = document.getElementById('btnActorRelease');
    const btnSprint = document.getElementById('btnActorSprint');

    if (this.app.scene3d?.actors) {
      this.app.scene3d.actors.onControlledChange = () => {
        this._syncActorControlHudVisibility();
      };
    }

    btnDock?.addEventListener('click', () => {
      btnDock.blur();
      const cur = this.app.scene3d?.actors?.controlledIndex ?? -1;
      if (cur >= 0) {
        this.releaseCharacterControl();
      } else {
        const fpMode = this.app.scene3d?.fpCamera?.mode || 'off';
        const startIdx = fpMode.startsWith('op_') ? (parseInt(fpMode.slice(3), 10) || 0) : 0;
        this.activateCharacterControl(startIdx, { keepCamera: fpMode.startsWith('op_') });
      }
    });

    aSel?.addEventListener('change', () => {
      const idx = parseInt(aSel.value, 10);
      aSel.blur();
      if (!Number.isNaN(idx)) {
        this.activateCharacterControl(idx);
      }
    });

    btnPrev?.addEventListener('click', () => {
      btnPrev.blur();
      const actors = this.app.scene3d?.actors;
      if (!actors?.operators?.length) return;
      const cur = actors.controlledIndex < 0 ? 0 : actors.controlledIndex;
      const prev = (cur - 1 + actors.operators.length) % actors.operators.length;
      this.activateCharacterControl(prev);
    });

    btnNext?.addEventListener('click', () => {
      btnNext.blur();
      const actors = this.app.scene3d?.actors;
      if (!actors?.operators?.length) return;
      const cur = actors.controlledIndex < 0 ? -1 : actors.controlledIndex;
      const next = (cur + 1) % actors.operators.length;
      this.activateCharacterControl(next);
    });

    btnFollow?.addEventListener('click', () => {
      btnFollow.blur();
      const actors = this.app.scene3d?.actors;
      if (!actors) return;
      if ((this.app.scene3d?.fpCamera?.mode || 'off') !== 'off') {
        this.app.scene3d.setFirstPersonMode('off');
        const fpSel = document.getElementById('fpModeSelect');
        if (fpSel) fpSel.value = 'off';
        actors.followCameraEnabled = true;
      } else {
        actors.followCameraEnabled = !actors.followCameraEnabled;
      }
      if (actors.followCameraEnabled && actors.controlledIndex >= 0) {
        this.app.scene3d.focusOnActor?.(actors.controlledIndex, false);
      }
      this._syncActorControlHudButtons();
    });

    btnPov?.addEventListener('click', () => {
      btnPov.blur();
      const actors = this.app.scene3d?.actors;
      const idx = actors?.controlledIndex ?? -1;
      if (idx < 0) return;
      const fpSel = document.getElementById('fpModeSelect');
      const curFp = this.app.scene3d?.fpCamera?.mode || 'off';
      const nextMode = curFp === `op_${idx}` ? 'off' : `op_${idx}`;
      this.app.scene3d.setFirstPersonMode(nextMode);
      if (fpSel) fpSel.value = nextMode;
      if (nextMode === 'off' && actors.followCameraEnabled) {
        this.app.scene3d.focusOnActor?.(idx, false);
      }
      const hint = document.getElementById('fpHudHint');
      if (hint) hint.style.display = 'none';
      this._syncActorControlHudButtons();
    });

    btnRelease?.addEventListener('click', () => {
      btnRelease.blur();
      this.releaseCharacterControl();
    });

    btnSprint?.addEventListener('click', () => {
      btnSprint.blur();
      const actors = this.app.scene3d?.actors;
      if (!actors || !actors._virtualMove) return;
      actors.setVirtualDirection('sprint', !actors._virtualMove.sprint);
      this._syncActorControlHudButtons();
    });

    // Botones direccionales en pantalla (ratón y pantallas táctiles)
    document.querySelectorAll('[data-actor-dir]').forEach((btn) => {
      const dir = btn.dataset.actorDir;
      const press = (ev) => {
        ev.preventDefault();
        const actors = this.app.scene3d?.actors;
        if (!actors) return;
        if (actors.controlledIndex < 0) {
          this.activateCharacterControl(0, { keepCamera: true });
        }
        actors.setVirtualDirection(dir, true);
        this._syncActorControlHudButtons();
      };
      const release = () => {
        const actors = this.app.scene3d?.actors;
        if (!actors) return;
        actors.setVirtualDirection(dir, false);
        this._syncActorControlHudButtons();
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointerleave', release);
      btn.addEventListener('pointercancel', release);
    });

    // Teclado global: pulsar directamente cualquier Flecha toma control inmediato del personaje sin pasos previos!
    window.addEventListener('keydown', (e) => {
      const actors = this.app.scene3d?.actors;
      if (!actors || !actors.operators || actors.operators.length === 0) return;

      const ae = document.activeElement;
      const tag = ae?.tagName;
      const isEditingField = (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        (tag === 'SELECT' && ae.id !== 'actorCtrlSelect' && ae.id !== 'fpModeSelect') ||
        ae?.isContentEditable
      );
      if (isEditingField) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;

      const fpMode = this.app.scene3d?.fpCamera?.mode || 'off';
      if (fpMode === 'free') return;

      const isArrow = (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      );

      // Auto-activar control manual en cuanto el usuario pulsa cualquier tecla de flecha
      if (isArrow && actors.controlledIndex < 0) {
        const anyModalOpen = this.modals.some((id) => document.getElementById(id)?.classList.contains('visible'));
        if (anyModalOpen) return;
        e.preventDefault();
        const startIdx = fpMode.startsWith('op_') ? (parseInt(fpMode.slice(3), 10) || 0) : 0;
        this.activateCharacterControl(startIdx, { keepCamera: true });
        actors.setManualKey(e.code, true);
        this._syncActorControlHudButtons();
        return;
      }

      if (actors.controlledIndex < 0) return;

      if (isArrow || e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (isArrow) e.preventDefault();
        actors.setManualKey(e.code, true);
        this._syncActorControlHudButtons();
        return;
      }

      if (e.code === 'Tab') {
        const anyModalOpen = this.modals.some((id) => document.getElementById(id)?.classList.contains('visible'));
        if (!anyModalOpen) {
          e.preventDefault();
          const step = e.shiftKey ? -1 : 1;
          const next = (actors.controlledIndex + step + actors.operators.length) % actors.operators.length;
          this.activateCharacterControl(next);
        }
        return;
      }

      if (e.code === 'Escape') {
        if (!this.app.scene3d?.fpCamera?._escapedThisEvent) {
          e.preventDefault();
          this.releaseCharacterControl();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      const actors = this.app.scene3d?.actors;
      if (!actors || !actors._manualKeys) return;
      if (actors._manualKeys.has(e.code)) {
        actors.setManualKey(e.code, false);
        this._syncActorControlHudButtons();
      }
    });

    window.addEventListener('blur', () => {
      const actors = this.app.scene3d?.actors;
      if (!actors) return;
      actors.clearManualInputs?.();
      this._syncActorControlHudButtons();
    });
  }

  // ==========================================================================
  // 2B. CONTROLES DOCK DE PLANO CAD 1:1 EN SUELO Y COBERTURA BIE / HIDRANTES 3D
  // ==========================================================================
  _bindCadAndBieDockControls() {
    const btnCad = document.getElementById('btnCadFloorPlan');
    const cadInput = document.getElementById('cadFloorImageInput');
    const btnBie = document.getElementById('btnBieCoverage');
    const banner = document.getElementById('statusBanner');

    btnCad?.addEventListener('click', () => {
      const on = this.app.scene3d.toggleCadFloorPlan();
      btnCad.classList.toggle('active', on);
      if (banner && on) {
        banner.textContent = `📐 Calco CAD 1:1 proyectado sobre pavimento (${this.app.activeProject.dimensions.lengthX} × ${this.app.activeProject.dimensions.widthY} m). Clic derecho en "Plano CAD" para subir .DXF o .PNG propio.`;
      }
    });

    cadInput?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f || !this.app.activeProject) return;
      const low = f.name.toLowerCase();
      try {
        if (low.endsWith('.dxf')) {
          const parsed = await ingestProjectBundleFiles([f], '', () => {});
          if (parsed?.cadVectorPlan) {
            this.app.activeProject.cadVectorPlan = parsed.cadVectorPlan;
            delete this.app.activeProject.cadFloorDataUrl;
          }
        } else {
          const dataUrl = await new Promise((res, rej) => {
            const r = new FileReader();
            r.onload = () => res(r.result);
            r.onerror = () => rej(r.error);
            r.readAsDataURL(f);
          });
          this.app.activeProject.cadFloorDataUrl = dataUrl;
        }
        this.app.scene3d.cadFloorEnabled = true;
        this.app.scene3d.loadProject(this.app.activeProject);
        btnCad?.classList.add('active');
        if (this.app.activeProject.isUserSaved) saveProjectToLocalIDB(this.app.activeProject);
        if (banner) banner.textContent = `✅ Plano "${f.name}" calcado a escala 1:1 sobre el suelo 3D.`;
      } catch (err) {
        alert(`No se pudo cargar el plano: ${err.message}`);
      }
      cadInput.value = '';
    });

    btnBie?.addEventListener('click', () => {
      const mgr = this.app.scene3d?.biesHydrants;
      if (!mgr) return;
      const on = mgr.toggleCoverageOverlay();
      btnBie.classList.toggle('active', on);
      if (on && banner) {
        const st = mgr.lastStats;
        banner.textContent = st.uncoveredM2 === 0
          ? `🎯 Cobertura RIPCI 100% CUMPLE (${st.bieCount} BIEs + ${st.hydrantCount} Hidrantes · dist. máx ${st.worstDistM} m ≤ 30 m). Clic derecho en el botón para añadir más equipos.`
          : `⚠ Cobertura BIE: ${st.coveragePct30}% (${st.uncoveredM2} m² en ROJO sin cubrir > 30 m · máx ${st.worstDistM} m). Haz clic derecho en "🎯 Cobertura BIE" para añadir otra BIE en 3D.`;
      }
    });

    const btnEvac = document.getElementById('btnEvacPlan');
    const closeEvacHud = document.getElementById('evacHudCloseBtn');
    this._evacHudDismissed = false;
    this._lastEvacHudUpdateMs = 0;

    btnEvac?.addEventListener('click', () => {
      const on = this.app.scene3d.toggleEvacuationPlan();
      this._evacHudDismissed = false;
      btnEvac.classList.toggle('active', on);
      this.updateLiveEvacuationHud(true);
      if (on && banner) {
        banner.textContent = '🏃 Plan de Evacuación activo en suelo 3D: pasillos fotoluminiscentes UNE 23034, salidas ISO 7010 y Puntos de Encuentro exteriores.';
      }
    });

    closeEvacHud?.addEventListener('click', () => {
      this._evacHudDismissed = true;
      const card = document.getElementById('evacLiveHudCard');
      if (card) card.style.display = 'none';
    });

    document.getElementById('evacHudBody')?.addEventListener('pointerdown', (e) => {
      const row = e.target.closest('[data-evac-actor]');
      if (!row) return;
      const idx = parseInt(row.dataset.evacActor, 10);
      if (!Number.isNaN(idx)) {
        this.activateCharacterControl(idx);
      }
    });
  }

  updateLiveEvacuationHud(force = false) {
    if ((this.app.scene3d?.actors?.controlledIndex ?? -1) >= 0) {
      this._tickCharacterControlHud();
    }
    const now = performance.now();
    if (!force && now - (this._lastEvacHudUpdateMs || 0) < 220) return;
    this._lastEvacHudUpdateMs = now;

    const evacMgr = this.app.scene3d?.evacPlan;
    const actorsMgr = this.app.scene3d?.actors;
    const btnEvac = document.getElementById('btnEvacPlan');
    const card = document.getElementById('evacLiveHudCard');
    if (!evacMgr || !card) return;

    const vis = evacMgr.isVisible();
    const isEmergency = !!(this.app.simState.fireActive || this.app.simState.delugeTripped);
    if (!isEmergency && this._wasEmergencyHud) {
      this._evacHudDismissed = false;
    }
    if (isEmergency && !this._wasEmergencyHud) {
      this._evacHudDismissed = false;
    }
    this._wasEmergencyHud = isEmergency;

    btnEvac?.classList.toggle('active', vis);

    if (!vis || this._evacHudDismissed) {
      if (card.style.display !== 'none') card.style.display = 'none';
      return;
    }

    if (card.style.display !== 'block') card.style.display = 'block';

    const spec = getProjectEvacuationPlanSpec(this.app.activeProject);
    const tel = actorsMgr ? actorsMgr.getEvacuationTelemetry(isEmergency) : { totalPeople: 0, safeCount: 0, allSafe: false, elapsedSec: 0, people: [], forklifts: [] };

    card.classList.toggle('is-emergency', isEmergency && !tel.allSafe);
    card.classList.toggle('is-all-safe', isEmergency && tel.allSafe);

    const badgeEl = document.getElementById('evacHudBadge');
    const titleEl = document.getElementById('evacHudTitle');
    const bodyEl = document.getElementById('evacHudBody');
    if (!badgeEl || !titleEl || !bodyEl) return;

    if (!isEmergency) {
      badgeEl.className = 'evac-hud-badge';
      badgeEl.textContent = 'PLAN DE EVACUACIÓN · MODO INSPECCIÓN';
      titleEl.textContent = `Vías de Evacuación (${spec.salidas.length} Salidas · ${tel.totalPeople} Ocupantes)`;
    } else if (tel.allSafe) {
      badgeEl.className = 'evac-hud-badge';
      badgeEl.textContent = `✅ EVACUACIÓN COMPLETADA · RSET = ${tel.elapsedSec.toFixed(1)} s`;
      titleEl.textContent = `${tel.safeCount} / ${tel.totalPeople} Personas a Salvo en Punto de Encuentro`;
    } else {
      badgeEl.className = 'evac-hud-badge warn';
      badgeEl.textContent = `🚨 EVACUACIÓN EN CURSO · t = ${tel.elapsedSec.toFixed(1)} s`;
      titleEl.textContent = `Evacuados en P.E.: ${tel.safeCount} / ${tel.totalPeople} ocupantes`;
    }

    const divertAlert = tel.anyDiverted
      ? `<div style="background:rgba(185,28,28,0.35);border:1px solid #f87171;border-radius:6px;padding:4px 7px;color:#fecaca;font-weight:700;font-size:9.8px">⛔ Hipótesis Bloqueo CTE DB-SI 3: Salida próxima al foco cortada en suelo → Desvío automático a Salida Alternativa.</div>`
      : '';

    const peopleRows = tel.people.map(p => {
      const icon = p.state === 'control_manual'
        ? '🎮'
        : (p.state === 'a_salvo' ? '🟢' : (p.state === 'desviado' ? '🟠' : (p.state === 'evacuando' || p.state === 'asegurando_toro' ? '🏃' : '👷')));
      const cls = p.isControlled ? 'evac-person-row is-controlled' : 'evac-person-row';
      return `<div class="${cls}" data-evac-actor="${p.actorIndex ?? ''}" title="Clic para controlar a ${p.name} con las flechas del teclado" style="cursor:pointer"><span>${icon} <b>${p.name.split('·')[0].trim()}</b></span><span style="opacity:0.92;text-align:right">${p.label}</span></div>`;
    }).join('');

    const fkRows = tel.forklifts.length > 0
      ? `<div style="font-size:9.6px;color:#cbd5e1;margin-top:2px">` +
        tel.forklifts.map(f => `🚜 <b>${f.name.split('·')[0].trim()}:</b> ${f.status}`).join('<br>') +
        `</div>`
      : '';

    bodyEl.innerHTML = `
      ${divertAlert}
      <div class="evac-meta-box">
        <div><b>Norma:</b> ${spec.normativa}</div>
        <div><b>Recorrido:</b> ${spec.maxRecorrido}</div>
        <div><b>Salidas:</b> ${spec.salidas.map(s => s.name).join(' · ')}</div>
      </div>
      <div class="evac-person-list">${peopleRows}</div>
      ${fkRows}
    `;
  }

  _startPlacingEquipment(mode) {
    const mgr = this.app.scene3d?.biesHydrants;
    if (!mgr) return;
    mgr.placeMode = mode;
    const banner = document.getElementById('statusBanner');
    const lbl = mode === 'HYDRANT_100' ? 'Hidrante Exterior DN 100' : (mode === 'BIE_45' ? 'BIE Ø45 mm' : 'BIE Ø25 mm');
    if (banner) {
      banner.textContent = `🎯 MODO COLOCAR ${lbl.toUpperCase()}: Haz clic ahora sobre cualquier punto del suelo o vial 3D donde quieras situarlo.`;
    }
  }

  handlePlacedEquipment(mode, pt) {
    const mgr = this.app.scene3d?.biesHydrants;
    if (!mgr || !this.app.activeProject) return;
    const st = mgr.addEquipmentAtPoint(this.app.activeProject, mode, pt.x, pt.y);
    document.getElementById('btnBieCoverage')?.classList.add('active');
    if (this.app.activeProject.isUserSaved) saveProjectToLocalIDB(this.app.activeProject);
    const banner = document.getElementById('statusBanner');
    if (banner) {
      banner.textContent = st.uncoveredM2 === 0
        ? `✅ Equipo colocado en (${pt.x.toFixed(1)} m, ${pt.y.toFixed(1)} m) · Cobertura planta: 100% CUMPLE (${st.bieCount} BIEs, ${st.hydrantCount} Hidrantes).`
        : `✅ Equipo colocado · Cobertura actual: ${st.coveragePct30}% (restan ${st.uncoveredM2} m² en rojo sin cubrir).`;
    }
    this.refreshNormativeAuditUI();
  }

  // ==========================================================================
  // 3. NUEVO PROYECTO (SUBIDA CON VERSIONADO v.2 O DISEÑO DESDE CERO)
  // ==========================================================================
  _refreshFamilyTargetDropdowns() {
    const selUp = document.getElementById('ingestTargetFamilySelect');
    const selScr = document.getElementById('scrTargetFamilySelect');
    const seen = new Map();
    for (const p of this.app.projects) {
      ensureProjectVersionMetadata(p);
      if (!seen.has(p.familyId)) {
        seen.set(p.familyId, p.familyTitle || p.name);
      }
    }
    if (selUp) {
      selUp.innerHTML = `<option value="">🔍 Detectar automáticamente (crea v.2 si coincide o v.1 si es obra nueva)</option>`;
      for (const [fid, ftitle] of seen.entries()) {
        const opt = document.createElement('option');
        opt.value = fid;
        opt.textContent = `📌 Añadir como nueva versión pareja de: ${ftitle}`;
        selUp.appendChild(opt);
      }
    }
    if (selScr) {
      selScr.innerHTML = `<option value="">✨ Guardar como Proyecto Nuevo independiente (v.1)</option>`;
      for (const [fid, ftitle] of seen.entries()) {
        const opt = document.createElement('option');
        opt.value = fid;
        opt.textContent = `📌 Guardar como nueva versión pareja de: ${ftitle}`;
        selScr.appendChild(opt);
      }
    }
  }

  _bindIngestModal() {
    const modal = document.getElementById('ingestStudioModal');
    const btnOpen = document.getElementById('btnOpenIngestModal');
    const fileInput = document.getElementById('cypePdfInput');
    const keyInput = document.getElementById('geminiApiKeyInput');
    const logBox = document.getElementById('ingestLogBox');

    try {
      const savedKey = localStorage.getItem('pci3d_gemini_free_key') || '';
      if (keyInput && savedKey) keyInput.value = savedKey;
    } catch (_) {}

    keyInput?.addEventListener('change', () => {
      try { localStorage.setItem('pci3d_gemini_free_key', keyInput.value.trim()); } catch (_) {}
    });

    // Pestañas Subir Archivos vs Diseñar desde Cero
    document.querySelectorAll('[data-ingest-tab]').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        const t = tabBtn.dataset.ingestTab;
        document.querySelectorAll('[data-ingest-tab]').forEach(b => b.classList.toggle('active', b === tabBtn));
        const pUp = document.getElementById('ingestTabUpload');
        const pSc = document.getElementById('ingestTabScratch');
        if (pUp) pUp.style.display = t === 'upload' ? 'flex' : 'none';
        if (pSc) pSc.style.display = t === 'scratch' ? 'flex' : 'none';
        if (t === 'scratch') updateScratchPreview();
      });
    });

    const readScratchForm = () => {
      const cliLoc = (document.getElementById('scrClientLoc')?.value || '').split('·');
      return {
        projectName: document.getElementById('scrProjectName')?.value || 'Nave Industrial',
        clientName: (cliLoc[0] || 'Cliente Industrial').trim(),
        location: (cliLoc[1] || 'Polígono Industrial').trim(),
        lengthX: parseFloat(document.getElementById('scrLengthX')?.value) || 48,
        widthY: parseFloat(document.getElementById('scrWidthY')?.value) || 24,
        eaveZ: parseFloat(document.getElementById('scrEaveZ')?.value) || 8.5,
        ridgeZ: parseFloat(document.getElementById('scrRidgeZ')?.value) || 9.8,
        storageHeightM: parseFloat(document.getElementById('scrStorHeight')?.value) || 5.4,
        systemType: document.getElementById('scrSystemType')?.value || 'wet',
        storageType: document.getElementById('scrStorageType')?.value || 'ST4',
        category: document.getElementById('scrCategory')?.value || 'II'
      };
    };

    const updateScratchPreview = () => {
      const box = document.getElementById('scrNormativePreview');
      if (!box) return;
      const spec = previewFromScratchNormativeDesign(readScratchForm());
      box.innerHTML = `
        <div><strong>📐 Pre-Dimensionado Automático Normativo (${spec.areaFloorM2} m² · Pendiente cubierta ${spec.slopePct.toFixed(1)}%):</strong></div>
        <div>• <strong>Criterio Tabla 4 UNE-EN 12845 / Norma:</strong> ${spec.normaNote}</div>
        <div>• <strong>Red y Emisores:</strong> Colector anillo <code>DN ${spec.mainDn}</code> + ramales <code>DN ${spec.branchDn}</code> · Emisores <code>K=${spec.kFactor}</code>${spec.requiresInRack ? ' + <strong>In-Rack K=80 QR</strong>' : ''}</div>
        <div>• <strong>Grupo Bombeo UNE 23500 y Aljibe:</strong> <code>${spec.ratedFlowLpm} L/min @ ${spec.ratedPressureBar} bar</code> · Reserva mínima <code>${spec.tankVolumeM3} m³</code> (${spec.supplyTimeMin} min)</div>
      `;
    };

    ['scrLengthX', 'scrWidthY', 'scrEaveZ', 'scrRidgeZ', 'scrStorHeight', 'scrSystemType', 'scrStorageType', 'scrCategory'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', updateScratchPreview);
      document.getElementById(id)?.addEventListener('change', updateScratchPreview);
    });

    document.getElementById('btnBuildFromScratch')?.addEventListener('click', async () => {
      const cfg = readScratchForm();
      const builtProj = buildProjectFromScratchConfig(cfg);
      const forcedFam = document.getElementById('scrTargetFamilySelect')?.value || '';
      const reg = await registerVersionedProjectInApp(this.app, builtProj, {
        forcedFamilyId: forcedFam,
        versionNote: 'Diseño paramétrico desde cero'
      });
      modal.classList.remove('visible');
      const banner = document.getElementById('statusBanner');
      if (banner) {
        banner.textContent = `🚀 Creado y guardado "${reg.project.name}"${reg.cloudSynced ? ' (sincronizado también en tu GitHub Cloud)' : ' (guardado en tu biblioteca web)'}.`;
      }
    });

    btnOpen?.addEventListener('click', () => {
      const show = !modal.classList.contains('visible');
      this._closeOtherModals('ingestStudioModal');
      modal.classList.toggle('visible', show);
      if (show) {
        this._refreshFamilyTargetDropdowns();
        updateScratchPreview();
      }
    });
    document.getElementById('ingestCloseBtn')?.addEventListener('click', () => modal.classList.remove('visible'));
    document.getElementById('btnBrowseIngestFiles')?.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput?.click();
    });
    document.getElementById('ingestDropBox')?.addEventListener('click', () => fileInput?.click());

    this.handleBundleFiles = async (fileList) => {
      if (!fileList || fileList.length === 0) return;
      modal.classList.add('visible');
      this._refreshFamilyTargetDropdowns();
      if (logBox) logBox.innerHTML = '';
      const appendLog = (msg) => {
        if (!logBox) return;
        const div = document.createElement('div');
        div.textContent = msg;
        logBox.appendChild(div);
        logBox.scrollTop = logBox.scrollHeight;
      };

      try {
        const apiKey = keyInput ? keyInput.value.trim() : '';
        const ingested = await ingestProjectBundleFiles(fileList, apiKey, appendLog);
        if (ingested && ingested.__isPortfolioBackup && Array.isArray(ingested.projects)) {
          const builtinIds = new Set(['nave_12', 'parking_camiones', 'planta_4_oficinas', 'planta_4_oficinas_malla']);
          let restored = 0;
          for (const p of ingested.projects) {
            if (!p || !p.network || !Array.isArray(p.network.nodes) || builtinIds.has(p.id)) continue;
            await registerVersionedProjectInApp(this.app, p, {
              forcedFamilyId: p.familyId || '',
              versionNote: p.versionNote || 'Restaurado desde cartera JSON'
            });
            restored++;
          }
          appendLog(restored > 0
            ? `🎉 ¡Restaurados ${restored} proyecto(s) privado(s) desde tu cartera local JSON!`
            : `ℹ La cartera JSON solo contenía los proyectos demo base (ya cargados en la web).`);
          setTimeout(() => modal.classList.remove('visible'), 1600);
          return;
        }
        const newProj = ingested;
        const forcedFam = document.getElementById('ingestTargetFamilySelect')?.value || '';
        const verNote = (document.getElementById('ingestVersionNoteInput')?.value || '').trim() || 'Actualización CYPE / BIM';
        const reg = await registerVersionedProjectInApp(this.app, newProj, {
          forcedFamilyId: forcedFam,
          versionNote: verNote
        });

        if (reg.matchedExistingFamily) {
          appendLog(`🔀 ¡Detectado proyecto existente "${reg.familyTitle}"! Creada nueva versión pareja v.${reg.versionNumber} SIN sobrescribir v.${reg.versionNumber - 1}.`);
        } else {
          appendLog(`🎉 ¡Nuevo proyecto guardado en tu biblioteca web como "${reg.project.name}"!`);
        }
        if (reg.cloudSynced) {
          appendLog(`☁ Sincronizado automáticamente en tu repositorio GitHub (disponible en cualquier ordenador).`);
        }
        setTimeout(() => modal.classList.remove('visible'), 1600);
      } catch (err) {
        appendLog(`❌ Error: ${err.message}`);
      }
    };
  }

  // ==========================================================================
  // 3B. BIBLIOTECA DE PROYECTOS Y COMPARADOR LADO A LADO DE VERSIONES (v.1 / v.2)
  // ==========================================================================
  _bindProjectLibraryModal() {
    const modal = document.getElementById('projectLibraryModal');
    const btnOpen = document.getElementById('btnPairedVersions');
    const listWrap = document.getElementById('projLibraryFamiliesList');
    const cmpSec = document.getElementById('pairedCompareSection');
    const selA = document.getElementById('cmpSelectA');
    const selB = document.getElementById('cmpSelectB');
    const cmpWrap = document.getElementById('pairedCompareTableWrap');

    const renderCompare = () => {
      if (!selA || !selB || !cmpWrap) return;
      const pA = this.app.projects[parseInt(selA.value, 10)];
      const pB = this.app.projects[parseInt(selB.value, 10)];
      if (!pA || !pB) return;
      const cmp = comparePairedProjectVersions(pA, pB);
      const rows = [
        ['Versión / Nombre', cmp.a.name, cmp.b.name],
        ['Nº Emisores y Factor K', `${cmp.a.emittersCount} uds. (K=${cmp.a.kFactors})`, `${cmp.b.emittersCount} uds. (K=${cmp.b.kFactors})`],
        ['Metros de Tubería y Rango DN', `${cmp.a.pipeMeters} (${cmp.a.dnRange})`, `${cmp.b.pipeMeters} (${cmp.b.dnRange})`],
        ['Caudal en Hipótesis Diseño', cmp.a.benchFlow, cmp.b.benchFlow],
        ['Presión Requerida en Grupo', cmp.a.headerBar, cmp.b.headerBar],
        ['Emisor Más Desfavorable', cmp.a.worstBar, cmp.b.worstBar],
        ['Densidad Real vs Diseño', cmp.a.density, cmp.b.density],
        ['Grupo Bombeo Nominal', cmp.a.pumpSpec, cmp.b.pumpSpec],
        ['Dictamen Normativo OCA', cmp.a.ocaScore, cmp.b.ocaScore]
      ];
      cmpWrap.innerHTML = `
        <table class="cmp-table">
          <thead><tr><th>Parámetro de Ingeniería</th><th>${cmp.a.ver}</th><th>${cmp.b.ver}</th></tr></thead>
          <tbody>${rows.map(r => `<tr><td><strong>${r[0]}</strong></td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody>
        </table>`;
    };

    const renderLibrary = () => {
      if (!listWrap) return;
      listWrap.innerHTML = '';
      const famMap = new Map();
      this.app.projects.forEach((p, idx) => {
        ensureProjectVersionMetadata(p, idx);
        if (!famMap.has(p.familyId)) famMap.set(p.familyId, []);
        famMap.get(p.familyId).push({ proj: p, idx });
      });

      for (const [famId, items] of famMap.entries()) {
        const card = document.createElement('div');
        card.className = 'lib-family-card';
        const head = document.createElement('div');
        head.className = 'lib-family-head';
        head.innerHTML = `<span>📁 ${this._escHtml(items[0].proj.familyTitle || items[0].proj.name)}</span><span class="vs-badge">${items.length} versión(es)</span>`;
        card.appendChild(head);

        for (const { proj, idx } of items) {
          const row = document.createElement('div');
          row.className = 'lib-ver-row' + (proj === this.app.activeProject ? ' active-ver' : '');
          const builtinIds = ['nave_12', 'parking_camiones', 'planta_4_oficinas', 'planta_4_oficinas_malla'];
          const canDel = !builtinIds.includes(proj.id) && this.app.projects.length > 1;
          row.innerHTML = `
            <span><strong>v.${proj.versionNumber || 1}</strong> · ${this._escHtml(proj.name)}</span>
            <div style="display:flex;gap:5px">
              <button class="btn btn-free-video" data-lib-open="${idx}" style="width:auto;padding:3px 9px;font-size:10.5px">Abrir 3D</button>
              ${items.length > 1 ? `<button class="btn" data-lib-cmp="${this._escHtml(famId)}" style="width:auto;padding:3px 8px;font-size:10.5px">🔀 Comparar</button>` : ''}
              ${canDel ? `<button class="btn" data-lib-del="${idx}" style="width:auto;padding:3px 7px;font-size:10.5px;color:#ef4444">🗑</button>` : ''}
            </div>`;
          card.appendChild(row);
        }
        listWrap.appendChild(card);
      }

      // Poblar selectores de comparación si la familia activa tiene >= 2 versiones (o si hay >= 2 proyectos)
      const activeSiblings = this.app.projects
        .map((p, idx) => ({ p, idx }))
        .filter(x => x.p.familyId === this.app.activeProject?.familyId);
      const pool = activeSiblings.length >= 2 ? activeSiblings : this.app.projects.map((p, idx) => ({ p, idx }));

      if (pool.length >= 2 && cmpSec && selA && selB) {
        cmpSec.style.display = 'block';
        const optsHtml = pool.map(x => `<option value="${x.idx}">v.${x.p.versionNumber || 1} — ${this._escHtml(x.p.name)}</option>`).join('');
        selA.innerHTML = optsHtml;
        selB.innerHTML = optsHtml;
        selA.value = String(pool[0].idx);
        selB.value = String(pool[pool.length - 1].idx);
        renderCompare();
      } else if (cmpSec) {
        cmpSec.style.display = 'none';
      }
    };

    btnOpen?.addEventListener('click', () => {
      const show = !modal.classList.contains('visible');
      this._closeOtherModals('projectLibraryModal');
      modal.classList.toggle('visible', show);
      if (show) renderLibrary();
    });
    document.getElementById('projLibCloseBtn')?.addEventListener('click', () => modal.classList.remove('visible'));

    selA?.addEventListener('change', renderCompare);
    selB?.addEventListener('change', renderCompare);

    listWrap?.addEventListener('click', async (e) => {
      const bOpen = e.target.closest('[data-lib-open]');
      if (bOpen) {
        this.app.selectProject(parseInt(bOpen.dataset.libOpen, 10));
        renderLibrary();
        return;
      }
      const bCmp = e.target.closest('[data-lib-cmp]');
      if (bCmp) {
        const famId = bCmp.dataset.libCmp;
        const sibs = this.app.projects.map((p, idx) => ({ p, idx })).filter(x => x.p.familyId === famId);
        if (sibs.length >= 2 && cmpSec && selA && selB) {
          cmpSec.style.display = 'block';
          const optsHtml = sibs.map(x => `<option value="${x.idx}">v.${x.p.versionNumber || 1} — ${this._escHtml(x.p.name)}</option>`).join('');
          selA.innerHTML = optsHtml;
          selB.innerHTML = optsHtml;
          selA.value = String(sibs[0].idx);
          selB.value = String(sibs[sibs.length - 1].idx);
          renderCompare();
          cmpSec.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
        }
        return;
      }
      const bDel = e.target.closest('[data-lib-del]');
      if (bDel) {
        const idx = parseInt(bDel.dataset.libDel, 10);
        const proj = this.app.projects[idx];
        if (!proj) return;
        await deleteProjectFromLocalIDB(proj.id);
        this.app.projects.splice(idx, 1);
        rebuildGroupedProjectSelectorDOM(this.app, 0);
        this.app.selectProject(0);
        renderLibrary();
      }
    });

    document.getElementById('btnCloneCurrentAsNewVersion')?.addEventListener('click', async () => {
      if (!this.app.activeProject) return;
      const note = prompt('Etiqueta para la nueva versión pareja (ej. "Ajuste Bomba 6,5 bar / In-Rack"):', 'Variante de diseño');
      if (note === null) return;
      const clone = JSON.parse(JSON.stringify(this.app.activeProject));
      // Volcar los ajustes actuales de bomba de los sliders en la nueva versión clonada!
      clone.pumpDefault.ratedFlowLpm = this.app.simState.pumpCfg.ratedFlowLpm;
      clone.pumpDefault.ratedPressureBar = this.app.simState.pumpCfg.ratedPressureBar;
      clone.pumpDefault.shutoffBar = this.app.simState.pumpCfg.shutoffBar;
      await registerVersionedProjectInApp(this.app, clone, {
        forcedFamilyId: this.app.activeProject.familyId,
        versionNote: note || 'Variante'
      });
      renderLibrary();
    });

    document.getElementById('btnSyncAllGithubCloud')?.addEventListener('click', () => {
      const payload = JSON.stringify({ exportedAt: new Date().toISOString(), projects: this.app.projects }, null, 2);
      const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Cartera_Privada_Proyectos_PCI_Local.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    });
  }

  // ==========================================================================
  // 4. AUDITORÍA NORMATIVA OCA (29 NORMAS) + CHAT COLOQUIAL GUIADO
  // ==========================================================================
  _bindAuditAndChatUI() {
    const drawer = document.getElementById('auditChatDrawer');
    const openAuditDrawer = (tabName = null) => {
      const already = drawer.classList.contains('visible');
      this._closeOtherModals('auditChatDrawer');
      if (tabName) {
        drawer.classList.add('visible');
        this._switchAuditTab(tabName);
      } else {
        drawer.classList.toggle('visible', !already);
      }
      if (drawer.classList.contains('visible')) {
        this.refreshNormativeAuditUI();
      }
    };

    document.getElementById('btnOpenAuditChat')?.addEventListener('click', () => openAuditDrawer());
    document.getElementById('ocaHeaderBadge')?.addEventListener('click', () => openAuditDrawer('audit'));
    document.getElementById('auditChatCloseBtn')?.addEventListener('click', () => drawer.classList.remove('visible'));

    document.querySelectorAll('[data-audit-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => this._switchAuditTab(tabBtn.dataset.auditTab));
    });

    // Chat send bindings
    const chatIn = document.getElementById('chatInput');
    const sendFn = () => {
      const txt = (chatIn?.value || '').trim();
      if (!txt) return;
      chatIn.value = '';
      this._handleUserChatPrompt(txt);
    };
    document.getElementById('btnSendChat')?.addEventListener('click', sendFn);
    chatIn?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendFn();
    });
  }

  _switchAuditTab(tabName) {
    document.querySelectorAll('[data-audit-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.auditTab === tabName);
    });
    document.getElementById('auditPaneContent')?.classList.toggle('active', tabName === 'audit');
    document.getElementById('chatPaneContent')?.classList.toggle('active', tabName === 'chat');
  }

  refreshNormativeAuditUI() {
    if (!this.app.activeProject) return;
    const audit = auditProjectCompliance(this.app.activeProject, this.app.hydResult, this.app.simState);

    // Actualizar píldora semáforo permanente de la cabecera superior
    const hdrPill = document.getElementById('ocaHeaderBadge');
    if (hdrPill) {
      hdrPill.className = 'oca-pill ' + (audit.overallVerdict === 'CUMPLE' ? 'ok' : (audit.overallVerdict === 'CONDICIONADO' ? 'cond' : 'fail'));
      hdrPill.textContent = `● OCA: ${audit.overallVerdict.replace('_', ' ')} (${audit.scorePct}%)`;
    }
    const scoreBadge = document.getElementById('auditScoreBadge');
    if (scoreBadge) scoreBadge.textContent = `${audit.overallVerdict} · ${audit.scorePct}%`;

    const summaryEl = document.getElementById('auditSummaryBanner');
    if (summaryEl) {
      summaryEl.className = `audit-summary-banner ${audit.overallVerdict}`;
      summaryEl.textContent = audit.summaryText;
    }

    const listEl = document.getElementById('auditChecksList');
    if (listEl) {
      listEl.innerHTML = '';
      for (const c of audit.checks) {
        const card = document.createElement('div');
        card.className = `audit-card ${c.status}`;
        card.innerHTML = `
          <div class="ac-top">
            <span class="ac-title">${c.title}</span>
            <span class="ac-badge ${c.status}">${c.status.replace('_', ' ')}</span>
          </div>
          <div class="ac-norma">${c.normaCita}</div>
          <div class="ac-meas">${c.measured}</div>
          <div class="ac-detail">${c.detail}</div>
        `;
        if (c.actions && c.actions.length > 0) {
          const actWrap = document.createElement('div');
          actWrap.className = 'ac-actions';
          for (const act of c.actions) {
            const btn = document.createElement('button');
            btn.className = 'btn-remediate';
            btn.textContent = `⚡ ${act.label}`;
            btn.addEventListener('click', () => this._executeRemediationAction(act.id));
            actWrap.appendChild(btn);
          }
          card.appendChild(actWrap);
        }
        listEl.appendChild(card);
      }
    }

    // Sembrar mensaje de bienvenida del chat si está vacío y refrescar sugerencias al cambiar de instalación
    const chatBox = document.getElementById('chatMessages');
    if (chatBox && chatBox.children.length === 0) {
      this._appendChatBubble(
        'bot',
        `Hola. Tengo cargadas en código determinista las **29 normas oficiales PCI** (UNE-EN 12845 Tabla 4 pág. 39, UNE 23500–23507, NFPA 15, RIPCI + Guía V4, Nuevo RSCIEI RD 164/2025 y Reglamento APQ RD 656/2017).\n\nPuedes pedirme cambios en modo coloquial (ej. *"lo que se almacena no es esto, son cajas de plástico a 4,8 m"*, *"pon boquilla K=41"*, *"¿es legal esta instalación?"*) y recalcularé el modelo 3D al instante.`
      );
    }
    if (this._lastChatProjectId !== this.app.activeProject.id) {
      this._lastChatProjectId = this.app.activeProject.id;
      const initRes = processColloquialEngineeringPrompt('', this.app.activeProject, this.app.hydResult, this.app.simState);
      this._renderChatSuggestions(initRes.suggestions || []);
    }
  }

  _executeRemediationAction(actionId) {
    const res = applyNormativeRemediation(this.app.activeProject, actionId);
    if (!res.updated) return;

    if (res.syncPumpSliders) {
      const pd = this.app.activeProject.pumpDefault;
      this.app.simState.pumpCfg.ratedPressureBar = pd.ratedPressureBar;
      this.app.simState.pumpCfg.shutoffBar = pd.shutoffBar;
      const pSl = document.getElementById('pRatedSlider');
      const pVal = document.getElementById('pRatedVal');
      if (pSl) pSl.value = String(pd.ratedPressureBar);
      if (pVal) pVal.textContent = `${pd.ratedPressureBar.toFixed(2)} bar`;
    }
    if (res.rebuildScene) {
      this.app.scene3d.loadProject(this.app.activeProject);
      this.app._buildHeadsGridDOM();
      this.refreshOperatorCameraOptions();
    }
    this.app.needsHydraulicSolve = true;
    this._appendChatBubble('bot', `✅ **Corrección aplicada en vivo:** ${res.message}`);
    setTimeout(() => this.refreshNormativeAuditUI(), 60);
  }

  _appendChatBubble(role, markdownText) {
    const box = document.getElementById('chatMessages');
    if (!box) return;
    const div = document.createElement('div');
    div.className = `chat-msg ${role}`;
    div.innerHTML = markdownText
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`(.+?)`/g, '<code>$1</code>');
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  _renderChatSuggestions(suggestions) {
    const wrap = document.getElementById('chatSuggestions');
    if (!wrap) return;
    wrap.innerHTML = '';
    for (const sug of (suggestions || [])) {
      const chip = document.createElement('button');
      chip.className = 'chat-chip';
      chip.textContent = sug.label;
      chip.addEventListener('click', () => {
        if (sug.type === 'remediation') {
          this._executeRemediationAction(sug.actionId);
        } else if (sug.type === 'set_storage') {
          this._handleUserChatPrompt(`Cambiar almacenamiento a Categoría ${sug.category} a ${sug.heightM} m`);
        } else if (sug.type === 'apply_storage_and_density') {
          this.app.activeProject.storageConfig = { type: 'ST4', category: sug.category, heightM: sug.heightM };
          this.app.activeProject.designDensityMmMin = sug.density;
          this.app.activeProject.areaOperationM2 = sug.areaOp;
          this.app.needsHydraulicSolve = true;
          this._appendChatBubble('bot', `✅ Actualizado proyecto a **ST4 Categoría ${sug.category} (${sug.heightM.toFixed(1)} m)** con densidad reglamentaria **${sug.density.toFixed(1)} mm/min** sobre **${sug.areaOp} m²** (Tabla 4 UNE-EN 12845).`);
          this.refreshNormativeAuditUI();
        } else if (sug.type === 'prompt') {
          this._handleUserChatPrompt(sug.text);
        }
      });
      wrap.appendChild(chip);
    }
  }

  _handleUserChatPrompt(text) {
    this._appendChatBubble('user', text);
    const out = processColloquialEngineeringPrompt(text, this.app.activeProject, this.app.hydResult, this.app.simState);

    if (out.directApplied) {
      if (out.rebuildScene) {
        this.app.scene3d.loadProject(this.app.activeProject);
        this.app._buildHeadsGridDOM();
        this.refreshOperatorCameraOptions();
      }
      this.app.needsHydraulicSolve = true;
    }
    if (out.triggerPreset === 'blackout') {
      this.app.applyScenarioPreset('blackout_diesel');
    } else if (out.triggerPreset === 'clogged') {
      this.app.applyScenarioPreset('clogged_strainer');
    }
    if (out.triggerStartFire) {
      document.getElementById('btnIgnite')?.click();
    }

    this._appendChatBubble('bot', out.replyMarkdown);
    this._renderChatSuggestions(out.suggestions || []);
    setTimeout(() => this.refreshNormativeAuditUI(), 80);
  }

  // ==========================================================================
  // 5. GENERADOR OFICIAL NIST FDS v6 + EJECUCIÓN CLOUD GRATUITA GITHUB ACTIONS
  // ==========================================================================
  _bindFdsCloudModal() {
    const modal = document.getElementById('fdsCloudModal');
    const preview = document.getElementById('fdsCodePreview');
    const cellSel = document.getElementById('fdsCellSizeSelect');
    const durSel = document.getElementById('fdsDurationSelect');
    const fuelSel = document.getElementById('fdsFuelSelect');
    const repoIn = document.getElementById('ghRepoInput');
    const tokIn = document.getElementById('ghTokenInput');
    const statusEl = document.getElementById('fdsCloudStatus');
    const csvInput = document.getElementById('fdsCsvInput');
    const csvCanvas = document.getElementById('fdsCsvChartCanvas');

    try {
      if (repoIn) repoIn.value = localStorage.getItem('pci3d_gh_fds_repo') || detectCurrentGithubRepo() || '';
      if (tokIn) tokIn.value = localStorage.getItem('pci3d_gh_fds_pat') || '';
    } catch (_) {}

    const refreshFdsCode = () => {
      if (!this.app.activeProject || !preview) return null;
      const res = generateOfficialNistFdsInput(this.app.activeProject, this.app.simState, {
        cellSizeM: cellSel?.value || 0.20,
        durationSec: durSel?.value || 300,
        fuelKey: fuelSel?.value
      });
      preview.value = res.fdsText;
      return res;
    };

    document.getElementById('btnOpenFdsModal')?.addEventListener('click', () => {
      const show = !modal.classList.contains('visible');
      this._closeOtherModals('fdsCloudModal');
      modal.classList.toggle('visible', show);
      if (show) {
        if (fuelSel) {
          fuelSel.value = this.app.activeProject.sceneTemplate === 'camiones' ? 'HEPTANE_ADR' : 'HEXAMINE_PLASTIC';
        }
        refreshFdsCode();
      }
    });
    document.getElementById('fdsCloseBtn')?.addEventListener('click', () => modal.classList.remove('visible'));
    [cellSel, durSel, fuelSel].forEach(el => el?.addEventListener('change', refreshFdsCode));

    document.getElementById('btnDownloadFds')?.addEventListener('click', () => {
      const res = refreshFdsCode();
      if (!res) return;
      const blob = new Blob([res.fdsText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.fileName;
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('btnDispatchFdsCloud')?.addEventListener('click', async () => {
      const res = refreshFdsCode();
      if (!res) return;
      try {
        localStorage.setItem('pci3d_gh_fds_repo', repoIn.value.trim());
        localStorage.setItem('pci3d_gh_fds_pat', tokIn.value.trim());
      } catch (_) {}

      statusEl.textContent = '⏳ Enviando archivo .fds al runner Linux gratuito de GitHub Actions...';
      try {
        const out = await dispatchFdsToGithubActions({
          repo: repoIn.value,
          token: tokIn.value,
          fdsText: res.fdsText,
          chid: res.chid
        });
        statusEl.innerHTML = `✅ <strong>Simulación NIST FDS lanzada a coste 0 €:</strong> <a href="${out.actionsUrl}" target="_blank" style="color:#38bdf8">Ver progreso y descargar CSV/Smokeview en GitHub Actions →</a>`;
      } catch (err) {
        statusEl.textContent = `⚠ ${err.message}`;
      }
    });

    document.getElementById('btnImportFdsCsv')?.addEventListener('click', () => csvInput?.click());
    csvInput?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f || !csvCanvas) return;
      try {
        const txt = await f.text();
        parseAndPlotFdsCsv(txt, csvCanvas);
        statusEl.textContent = `✅ Curva oficial NIST FDS "${f.name}" graficada correctamente.`;
      } catch (err) {
        statusEl.textContent = `❌ Error leyendo CSV: ${err.message}`;
      }
      csvInput.value = '';
    });
  }

  // ==========================================================================
  // 6. PROYECTO DE CONCLUSIÓN + VISTAS/PLANOS + ENLACE WEB CLIENTE / FIREBASE 0 €
  // ==========================================================================
  _bindReportAndClientLinkModal() {
    const modal = document.getElementById('reportClientModal');
    const urlIn = document.getElementById('repShareUrlInput');
    const titleIn = document.getElementById('repClientTitle');
    const authIn = document.getElementById('repAuthorName');
    const strip = document.getElementById('reportPreviewStrip');

    document.getElementById('btnOpenReportModal')?.addEventListener('click', () => {
      const show = !modal.classList.contains('visible');
      this._closeOtherModals('reportClientModal');
      modal.classList.toggle('visible', show);
      if (show && this.app.activeProject) {
        if (titleIn) titleIn.value = this.app.activeProject.name;
        if (urlIn) urlIn.value = buildClientSimulationUrl(this.app.activeProject);
        this._capturedViews = captureProjectEngineeringViews(this.app);
        if (strip) {
          strip.innerHTML = this._capturedViews
            .slice(0, 4)
            .map(v => `<div class="report-thumb"><img src="${v.dataUrl}" alt="${v.label}" /><span>${v.label}</span></div>`)
            .join('');
        }
      }
    });

    document.getElementById('reportCloseBtn')?.addEventListener('click', () => modal.classList.remove('visible'));

    document.getElementById('btnCopyClientLink')?.addEventListener('click', async (e) => {
      if (!urlIn) return;
      try {
        await navigator.clipboard.writeText(urlIn.value);
        const btn = e.currentTarget;
        const orig = btn.textContent;
        btn.textContent = '✓ Copiado';
        setTimeout(() => { btn.textContent = orig; }, 1600);
      } catch (_) {
        urlIn.select();
      }
    });

    document.getElementById('btnSaveFirebaseCloud')?.addEventListener('click', () => {
      if (!this.app.activeProject) return;
      const payload = JSON.stringify(this.app.activeProject, null, 2);
      const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = (this.app.activeProject.id || 'proyecto_pci').replace(/[^a-zA-Z0-9_-]/g, '_');
      a.href = url;
      a.download = slug + '_privado_local.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    });

    document.getElementById('btnDownloadDocx')?.addEventListener('click', () => {
      generateAndDownloadDocxMemoria(this.app, {
        clientTitle: titleIn?.value || this.app.activeProject?.name,
        headerBrand: authIn?.value || 'Estudio de Ingeniería PCI',
        authorName: authIn?.value || 'Ingeniería de Protección Contra Incendios',
        baseDocMode: document.getElementById('pciDocBaseMode')?.value || 'standalone',
        controlStationMode: document.getElementById('pciCtrlStationMode')?.value || 'supervised_ce'
      });
    });

    document.getElementById('btnDownloadBoqCsv')?.addEventListener('click', () => {
      downloadBoqExcelCsv(this.app.activeProject, {
        controlStationMode: document.getElementById('pciCtrlStationMode')?.value || 'supervised_ce'
      });
    });

    document.getElementById('btnExportDxf3D')?.addEventListener('click', () => {
      downloadProject3DDxf(this.app);
    });
    document.getElementById('btnDownloadDxfModal')?.addEventListener('click', () => {
      downloadProject3DDxf(this.app);
    });

    document.getElementById('btnCaptureViewsAndReport')?.addEventListener('click', () => {
      if (!this._capturedViews || this._capturedViews.length === 0) {
        this._capturedViews = captureProjectEngineeringViews(this.app);
      }
      generateConcludingProjectReport({
        app: this.app,
        clientTitle: titleIn?.value,
        authorName: authIn?.value,
        shareUrl: urlIn?.value || buildClientSimulationUrl(this.app.activeProject),
        views: this._capturedViews
      });
    });

    document.getElementById('btnExportClientStandalone')?.addEventListener('click', () => {
      this.app.exportStandaloneHtml(true);
    });
  }

  async _checkUrlClientModeOnBoot() {
    const params = new URLSearchParams(window.location.search);
    const ghDoc = params.get('ghDoc');
    const ghRepo = params.get('ghRepo');
    const cloudId = params.get('cloudId');
    const projId = params.get('proyecto');
    const isClientView = params.get('vista-cliente') === '1';
    const isAutoPlay = params.get('autoplay') === '1';

    if (ghDoc) {
      const loadedGh = await loadProjectFromGithubZeroCost(ghDoc, ghRepo || '');
      if (loadedGh && loadedGh.network) {
        this.app.projects.unshift(loadedGh);
        this.app.selectProject(0);
      }
    } else if (cloudId) {
      const cfg = getSavedFirebaseConfig();
      const pid = params.get('fb') || cfg?.projectId || '';
      if (pid) {
        const loaded = await loadProjectFromFirestoreZeroCost(cloudId, pid);
        if (loaded && loaded.network) {
          this.app.projects.unshift(loaded);
          this.app.selectProject(0);
        }
      }
    } else if (projId) {
      const idx = this.app.projects.findIndex(p => p.id === projId);
      if (idx >= 0 && this.app.activeProject !== this.app.projects[idx]) {
        this.app.selectProject(idx);
      }
    }

    if (isClientView || document.documentElement.dataset.clientMode === '1') {
      document.body.classList.add('client-showcase-mode', 'presentation-mode');
      if (isAutoPlay || document.documentElement.dataset.clientMode === '1') {
        setTimeout(() => {
          if (!this.app.simState.fireActive) {
            document.getElementById('btnIgnite')?.click();
          }
        }, 900);
      }
    }
  }
}
