// ============================================================================
// EXPORTADOR DE VÍDEO PROFESIONAL PARA CLIENTE (1080p FULL HD MP4 / WEBM)
// Compone en tiempo real el frame WebGL 3D + Etiquetas 3D + HUD Técnico CYPE +
// Curva P(Q) en un lienzo broadcast 1920x1080 sin capturar pestañas ni ratón.
// Incluye Grabación Manual Libre y Secuencia Cinemática Automática para Cliente.
// ============================================================================

import { evaluateSupplyPressureBar } from './hydraulic-engine.js';

export function detectBestVideoMime() {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', ext: 'mp4', label: 'No soportado', supported: false };
  }
  const candidates = [
    { mime: 'video/mp4;codecs="avc1.640028"', ext: 'mp4', label: 'MP4 (H.264 High 1080p)' },
    { mime: 'video/mp4;codecs="avc1.42E01E"', ext: 'mp4', label: 'MP4 (H.264 1080p)' },
    { mime: 'video/mp4;codecs=avc1',          ext: 'mp4', label: 'MP4 (H.264)' },
    { mime: 'video/mp4',                      ext: 'mp4', label: 'MP4 Nativo' },
    { mime: 'video/webm;codecs=vp9',          ext: 'webm', label: 'WebM (VP9 HD)' },
    { mime: 'video/webm;codecs=vp8',          ext: 'webm', label: 'WebM (VP8)' },
    { mime: 'video/webm',                     ext: 'webm', label: 'WebM' }
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mime)) {
        return { mimeType: c.mime, ext: c.ext, label: c.label, supported: true };
      }
    } catch (_) {}
  }
  return { mimeType: '', ext: 'webm', label: 'WebM Estándar', supported: true };
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export class ClientVideoExporter {
  constructor(app) {
    this.app = app;
    this.width = 1920;
    this.height = 1080;

    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext('2d', { alpha: false });

    this.formatInfo = detectBestVideoMime();
    this.isRecording = false;
    this.isAutoSequence = false;
    this.autoDurationSec = 24;
    this.recordStartRealMs = 0;
    this.recordedSec = 0;

    // Export customization options
    this.includeHud = true;
    this.includeCallouts3D = true;
    this.cinematicOrbit = true;
    this.fps = 30;
    this.qualityProfile = 'email_14mb'; // 'email_14mb' (<= 14 MB Outlook) | 'master_hq'
    this.clientTitle = '';

    this.mediaRecorder = null;
    this.chunks = [];
    this.stream = null;

    // Auto-sequence milestones
    this._seqStage = 0;
    this._savedColorMode = 'ral3000';
  }

  startRecording({ autoSequence = false, durationSec = 24 } = {}) {
    if (this.isRecording) return false;
    if (!this.formatInfo.supported || typeof this.canvas.captureStream !== 'function') {
      alert('Tu navegador no soporta captura de vídeo MediaRecorder. Usa Google Chrome o Microsoft Edge.');
      return false;
    }

    this.formatInfo = detectBestVideoMime();
    this.isAutoSequence = autoSequence;
    this.autoDurationSec = durationSec;
    this.chunks = [];
    this.recordStartRealMs = performance.now();
    this.recordedSec = 0;
    this._seqStage = 0;
    this._savedColorMode = this.app.scene3d.pipeColorMode || 'ral3000';

    if (autoSequence) {
      // Prepare clean start for client showcase sequence
      this.app.extinguishAndStandby();
      this.app.scene3d.resetCamera();
      this._setPipePillUI('ral3000');
    }

    // Prime first composite frame before starting stream
    this.captureFrame(0.016);

    this.stream = this.canvas.captureStream(this.fps);
    const estSec = Math.max(18, autoSequence ? durationSec : 28);
    const emailBitrate = Math.max(2400000, Math.min(4200000, Math.floor((13.0 * 1024 * 1024 * 8) / estSec)));
    const recOptions = {
      videoBitsPerSecond: this.qualityProfile === 'master_hq'
        ? (this.fps >= 60 ? 18000000 : 14000000)
        : emailBitrate
    };
    if (this.formatInfo.mimeType) {
      recOptions.mimeType = this.formatInfo.mimeType;
    }

    try {
      this.mediaRecorder = new MediaRecorder(this.stream, recOptions);
    } catch (_) {
      this.mediaRecorder = new MediaRecorder(this.stream);
    }

    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };

    this.mediaRecorder.onstop = () => {
      this._finalizeDownload();
    };

    this.mediaRecorder.start(250);
    this.isRecording = true;
    this.app._onVideoStateChanged?.();
    return true;
  }

  stopRecording() {
    if (!this.isRecording) return;
    this.isRecording = false;
    if (this.isAutoSequence) {
      this._setPipePillUI(this._savedColorMode);
      this.isAutoSequence = false;
    }
    try {
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
    } catch (e) {
      console.warn('Error deteniendo MediaRecorder:', e);
    }
    if (this.stream) {
      for (const tr of this.stream.getTracks?.() || []) tr.stop();
      this.stream = null;
    }
    this.app._onVideoStateChanged?.();
  }

  _setPipePillUI(mode) {
    this.app.scene3d.setPipeColorMode(mode);
    document.querySelectorAll('.mode-pill').forEach((b) => {
      b.classList.toggle('active', b.dataset?.mode === mode);
    });
  }

  /**
   * Drives smooth camera orbit and automated showcase milestones during recording
   */
  stepRecordingDirector(dtRealSec) {
    if (!this.isRecording) return;

    this.recordedSec = (performance.now() - this.recordStartRealMs) / 1000;

    // Gentle cinematic azimuth orbit around scene target
    if (this.cinematicOrbit || this.isAutoSequence) {
      const angularVel = this.isAutoSequence ? 0.085 : 0.055; // rad/s smooth pan
      if (this.app.scene3d?.isNative2DFallback && this.app.scene3d.cam) {
        this.app.scene3d.cam.yaw += angularVel * dtRealSec;
      } else {
        const cam = this.app.scene3d.camera;
        const tgt = this.app.scene3d.controls.target;
        const dx = cam.position.x - tgt.x;
        const dz = cam.position.z - tgt.z;
        const radius = Math.hypot(dx, dz);
        if (radius > 1.5) {
          const curAng = Math.atan2(dz, dx);
          const nextAng = curAng + angularVel * dtRealSec;
          cam.position.x = tgt.x + Math.cos(nextAng) * radius;
          cam.position.z = tgt.z + Math.sin(nextAng) * radius;
        }
      }
    }

    // Automated Client Presentation Director Timeline
    if (this.isAutoSequence) {
      const t = this.recordedSec;
      // t = 1.4s -> Ignite primary fire scenario
      if (this._seqStage === 0 && t >= 1.4) {
        this._seqStage = 1;
        const zSel = document.getElementById('fireZoneSelect');
        const idx = parseInt(zSel?.value || '0', 10) || 0;
        const fz = this.app.activeProject.fireZones[idx] || this.app.activeProject.fireZones[0];
        if (fz) {
          this.app.igniteFireAt(fz.x, fz.y, fz.z || 0, fz.sector || 'main', fz.alphaKwS2);
        }
      }
      // t = 62% of video -> Briefly showcase live Hydraulic Pressure Gradient (bar) on 3D pipes
      if (this._seqStage === 1 && t >= this.autoDurationSec * 0.60) {
        this._seqStage = 2;
        this._setPipePillUI('pressure');
      }
      // t = 84% of video -> Return to RAL 3000 steel pipe finish for closing shot
      if (this._seqStage === 2 && t >= this.autoDurationSec * 0.84) {
        this._seqStage = 3;
        this._setPipePillUI('ral3000');
      }
      // Stop & auto-save at target duration
      if (t >= this.autoDurationSec) {
        this.stopRecording();
      }
    }
  }

  /**
   * Called synchronously right after Three.js `composer.render()` so WebGL buffer is 100% fresh!
   */
  captureFrame() {
    if (!this.isRecording) return;

    const srcCanvas = this.app.scene3d.renderer.domElement;
    const swFull = srcCanvas.width || 1920;
    const shFull = srcCanvas.height || 1080;
    const dstW = this.width;
    const dstH = this.height;
    const ctx = this.ctx;

    // 1. Center-crop (`object-fit: cover`) WebGL canvas into 1920x1080 without aspect stretching
    const srcAspect = swFull / shFull;
    const dstAspect = dstW / dstH;
    let sx = 0, sy = 0, sw = swFull, sh = shFull;
    if (srcAspect > dstAspect) {
      sw = Math.round(shFull * dstAspect);
      sx = Math.round((swFull - sw) * 0.5);
    } else if (srcAspect < dstAspect) {
      sh = Math.round(swFull / dstAspect);
      sy = Math.round((shFull - sh) * 0.5);
    }

    ctx.fillStyle = '#141b24';
    ctx.fillRect(0, 0, dstW, dstH);
    ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, dstW, dstH);

    // 2. Render 3D Projected Equipment & Fire Callout Badges into 1080p frame
    if (this.includeCallouts3D && this.app.scene3d.showCallouts) {
      this._draw3DCallouts(ctx, swFull, shFull, sx, sy, sw, sh, dstW, dstH);
    }

    // 3. Render Crisp Engineering Telemetry HUD & Pump Curve Overlay
    if (this.includeHud) {
      this._drawBroadcastHUD(ctx, dstW, dstH);
    }
  }

  _draw3DCallouts(ctx, swFull, shFull, sx, sy, sw, sh, dstW, dstH) {
    const cam = this.app.scene3d.camera;
    const callouts = this.app.scene3d.callouts || [];
    ctx.save();

    for (const c of callouts) {
      if (!c.visible || !c.pos || typeof c.pos.clone !== 'function' || !cam?.isCamera) continue;
      const v = c.pos.clone().project(cam);
      if (v.z > 1.0 || v.x < -1.05 || v.x > 1.05 || v.y < -1.05 || v.y > 1.05) continue;

      // Map NDC -> full WebGL pixel -> cropped 1920x1080 pixel
      const pxSrc = (v.x * 0.5 + 0.5) * swFull;
      const pySrc = (-v.y * 0.5 + 0.5) * shFull;
      const x = ((pxSrc - sx) / sw) * dstW;
      const y = ((pySrc - sy) / sh) * dstH;
      if (x < 40 || x > dstW - 40 || y < 70 || y > dstH - 55) continue;

      const titleEl = c.el.querySelector?.('.cb-title');
      const subEl = c.el.querySelector?.('.cb-sub');
      const titleTxt = titleEl ? titleEl.textContent : '';
      const subTxt = subEl ? subEl.textContent : '';
      if (!titleTxt) continue;

      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      const w1 = ctx.measureText(titleTxt).width;
      ctx.font = '600 11.5px Consolas, monospace';
      const w2 = ctx.measureText(subTxt).width;
      const boxW = Math.ceil(Math.max(w1, w2) + 22);
      const boxH = 38;
      const bx = Math.round(x - boxW * 0.5);
      const by = Math.round(y - boxH - 10);

      let accent = '#64748b';
      let bg = 'rgba(11, 16, 26, 0.86)';
      const cls = c.el.className || '';
      if (cls.includes('teal')) { accent = '#10b981'; bg = 'rgba(6, 78, 59, 0.88)'; }
      else if (cls.includes('blue')) { accent = '#38bdf8'; bg = 'rgba(12, 74, 110, 0.88)'; }
      else if (cls.includes('amber')) { accent = '#f59e0b'; bg = 'rgba(120, 53, 15, 0.90)'; }
      else if (cls.includes('fire')) { accent = '#ef4444'; bg = 'rgba(127, 29, 29, 0.92)'; }

      // Leader pin line
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, by + boxH);
      ctx.stroke();

      roundRectPath(ctx, bx, by, boxW, boxH, 4);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.fillRect(bx, by, 4, boxH);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 12.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(titleTxt, bx + 11, by + 16);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 11px Consolas, monospace';
      ctx.fillText(subTxt, bx + 11, by + 31);
    }
    ctx.restore();
  }

  _drawBroadcastHUD(ctx, W, H) {
    const s = this.app.simState;
    const h = this.app.hydResult;
    const proj = this.app.activeProject;
    if (!h || !proj) return;

    ctx.save();

    // --- 1. TOP ENGINEERING HEADER BAR ---
    ctx.fillStyle = 'rgba(9, 14, 23, 0.88)';
    ctx.fillRect(0, 0, W, 54);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 52, W, 2);

    // Brand badge
    roundRectPath(ctx, 20, 12, 162, 30, 4);
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('SIMULACIÓN 3D PCI', 33, 32);

    // Project & Custom Client Title
    const titleStr = this.clientTitle.trim()
      ? `${proj.name}  —  ${this.clientTitle.trim()}`
      : proj.name;
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 17px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(titleStr, 198, 33);

    // Status Pill & Sim Clock on Top-Right
    let stLabel = 'SISTEMA EN ESPERA — PRESURIZADO';
    let stColor = '#0284c7';
    if (s.dieselStarting) { stLabel = 'CORTE AC — ARRANCANDO GRUPO DIÉSEL'; stColor = '#d97706'; }
    else if (s.status === 'benchmark') { stLabel = 'HIPÓTESIS OFICIAL CYPE VERIFICADA'; stColor = '#059669'; }
    else if (s.status === 'contained') { stLabel = 'INCENDIO CONTROLADO — CUMPLE DISEÑO'; stColor = '#0d9488'; }
    else if (s.status === 'uncontrolled') { stLabel = 'DÉFICIT HIDRÁULICO — NO CONTROLADO'; stColor = '#dc2626'; }
    else if (s.status === 'growing') { stLabel = 'INCENDIO ACTIVO — RESPUESTA TÉRMICA'; stColor = '#d97706'; }

    const simSec = Math.round(s.fireActive ? s.fireElapsedSec : this.recordedSec);
    const mm = String(Math.floor(simSec / 60)).padStart(2, '0');
    const ss = String(simSec % 60).padStart(2, '0');
    const clockStr = `T+${mm}:${ss}`;

    ctx.font = '700 13px Consolas, monospace';
    const stW = Math.ceil(ctx.measureText(stLabel).width + 28);
    const stX = W - stW - 118;
    roundRectPath(ctx, stX, 12, stW, 30, 4);
    ctx.fillStyle = stColor;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(stLabel, stX + 14, 32);

    roundRectPath(ctx, W - 106, 12, 86, 30, 4);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 14px Consolas, monospace';
    ctx.fillText(clockStr, W - 94, 32);

    // --- 2. RIGHT TELEMETRY CARD (CYPE HYDRAULICS & FIRE KPIs) ---
    const cardW = 368;
    const cardH = 266;
    const cardX = W - cardW - 22;
    const cardY = H - cardH - 44;

    roundRectPath(ctx, cardX, cardY, cardW, cardH, 6);
    ctx.fillStyle = 'rgba(11, 16, 26, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('TELEMETRÍA HIDRÁULICA CYPE & INCENDIO', cardX + 16, cardY + 24);
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.7)';
    ctx.beginPath();
    ctx.moveTo(cardX + 14, cardY + 33);
    ctx.lineTo(cardX + cardW - 14, cardY + 33);
    ctx.stroke();

    const emittersTotal = proj.network.nodes.filter((n) => n.isEmitter).length;
    const targetD = (s.fireSector === 'altillo' && proj.altilloDensityMmMin)
      ? proj.altilloDensityMmMin
      : proj.designDensityMmMin;
    const dReal = h.worstHead ? h.worstHead.densityMmMin : 0;
    const minP = proj.minHeadPressureBar || 0.5;

    const rows = [
      ['Caudal total impulsión', `${h.totalFlowLpm.toFixed(1)} L/min (${(h.totalFlowLpm * 0.06).toFixed(1)} m³/h)`, '#f8fafc'],
      ['Presión en colector', `${h.supplyPressureBar.toFixed(2)} bar (${s.pumpCfg.activePumpMode.toUpperCase()})`, '#38bdf8'],
      ['Emisores abiertos', `${h.openCount} / ${emittersTotal} uds.`, '#f8fafc'],
      [
        'Emisor más desfavorable',
        h.worstHead ? `#${h.worstHead.label} · ${h.worstHead.pressureBar.toFixed(2)} bar` : '-- (Cerrados)',
        h.worstHead ? (h.worstHead.pressureBar >= minP ? '#34d399' : '#f87171') : '#94a3b8'
      ],
      [
        'Densidad vs Diseño',
        `${dReal.toFixed(1)} / ${targetD.toFixed(1)} mm/min`,
        h.worstHead ? (dReal >= targetD * 0.92 ? '#34d399' : '#fbbf24') : '#94a3b8'
      ],
      ['Potencia fuego (HRR)', `${Math.round(s.hrrKw)} kW  (Techo ${Math.round(s.maxCeilingGasTempC)} °C)`, s.hrrKw > 5 ? '#fb923c' : '#94a3b8'],
      ['Velocidad máx. Col / Ram', `${h.maxMainVelocityMs.toFixed(2)} / ${h.maxBranchVelocityMs.toFixed(2)} m/s`, '#e2e8f0'],
      ['Reserva Aljibe / NPSHa', `${s.tankRemainingM3.toFixed(0)} m³  ·  NPSHa ${s.npshaM.toFixed(1)} m`, s.npshaM >= 4.5 ? '#34d399' : '#f87171']
    ];

    let ry = cardY + 54;
    for (const [label, val, col] of rows) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 12.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(label, cardX + 16, ry);

      ctx.fillStyle = col;
      ctx.font = '700 12.5px Consolas, monospace';
      const vw = ctx.measureText(val).width;
      ctx.fillText(val, cardX + cardW - 16 - vw, ry);
      ry += 26;
    }

    // --- 3. BOTTOM-LEFT MINI PUMP CURVE P(Q) vs SYSTEM DEMAND ---
    const chartW = 310;
    const chartH = 175;
    const chartX = 22;
    const chartY = H - chartH - 44;

    roundRectPath(ctx, chartX, chartY, chartW, chartH, 6);
    ctx.fillStyle = 'rgba(11, 16, 26, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.9)';
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('CURVA BOMBA P(Q) vs DEMANDA RED (bar - L/min)', chartX + 12, chartY + 20);

    const padL = 36, padR = 14, padT = 32, padB = 24;
    const pw = chartW - padL - padR;
    const ph = chartH - padT - padB;
    const qRated = s.pumpCfg.ratedFlowLpm || 3000;
    const qMax = Math.max(qRated * 1.65, (h.totalFlowLpm || 0) * 1.2, 1500);
    const pMax = Math.max((s.pumpCfg.shutoffBar || 8.5) * 1.18, 10);
    const xOf = (q) => chartX + padL + (q / qMax) * pw;
    const yOf = (p) => chartY + padT + ph - (p / pMax) * ph;

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#64748b';
    ctx.font = '10px Consolas, monospace';
    for (let i = 0; i <= 4; i++) {
      const pVal = (pMax * i) / 4;
      const yy = yOf(pVal);
      ctx.beginPath(); ctx.moveTo(chartX + padL, yy); ctx.lineTo(chartX + padL + pw, yy); ctx.stroke();
      ctx.fillText(pVal.toFixed(0), chartX + 12, yy + 3);
    }
    for (let i = 0; i <= 4; i++) {
      const qVal = (qMax * i) / 4;
      const xx = xOf(qVal);
      ctx.beginPath(); ctx.moveTo(xx, chartY + padT); ctx.lineTo(xx, chartY + padT + ph); ctx.stroke();
      ctx.fillText(String(Math.round(qVal)), xx - 12, chartY + chartH - 7);
    }

    // Pump P(Q) curve
    const curveCfg = { ...s.pumpCfg, activePumpMode: s.blackout && s.dieselAuto ? 'diesel' : 'electric' };
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const q = (qMax * i) / 60;
      const p = evaluateSupplyPressureBar(q, curveCfg);
      if (i === 0) ctx.moveTo(xOf(q), yOf(p));
      else ctx.lineTo(xOf(q), yOf(p));
    }
    ctx.stroke();

    // System resistance curve
    if (h.totalFlowLpm > 5) {
      const qOp = h.totalFlowLpm;
      const pOp = h.supplyPressureBar;
      const pSt = h.pressureBudget.staticBar;
      const kSys = Math.max(0, (pOp - pSt) / Math.pow(qOp, 1.85));
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      for (let i = 0; i <= 50; i++) {
        const q = (qMax * i) / 50;
        const p = pSt + kSys * Math.pow(q, 1.85);
        if (p > pMax * 1.05) break;
        if (i === 0) ctx.moveTo(xOf(q), yOf(p));
        else ctx.lineTo(xOf(q), yOf(p));
      }
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(xOf(qOp), yOf(pOp), 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const bm0 = proj.cypeBenchmarks?.[0];
    if (bm0) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(xOf(bm0.expectedFlowLpm), yOf(bm0.expectedSupplyBar), 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // --- 4. BOTTOM TECHNICAL STAMP ---
    ctx.fillStyle = 'rgba(9, 14, 23, 0.86)';
    ctx.fillRect(0, H - 28, W, 28);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 11.5px "Segoe UI", system-ui, sans-serif';
    const stamp = `Cálculo Hidráulico Nodal Hazen-Williams sobre Red CYPE Fire Hydraulic Systems  ·  UNE-EN 12845 / UNE 23500  ·  Modo tubería: ${(this.app.scene3d.pipeColorMode || 'ral3000').toUpperCase()}`;
    ctx.fillText(stamp, 22, H - 10);

    ctx.restore();
  }

  _finalizeDownload() {
    if (!this.chunks || this.chunks.length === 0) return;
    const mime = this.formatInfo.mimeType || 'video/webm';
    const ext = this.formatInfo.ext || 'webm';
    const blob = new Blob(this.chunks, { type: mime });
    this.chunks = [];

    const projSlug = (this.app.activeProject?.name || 'Proyecto_PCI')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_|_$/g, '');
    const clientSlug = this.clientTitle.trim()
      ? '_' + this.clientTitle.trim().replace(/[^a-zA-Z0-9_-]+/g, '_')
      : '';
    const fileName = `Simulacion_PCI_${projSlug}${clientSlug}_1080p.${ext}`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    const banner = document.getElementById('statusBanner');
    if (banner) {
      banner.className = 'status-banner contained';
      banner.textContent = `Vídeo exportado correctamente: ${fileName} (${(blob.size / (1024 * 1024)).toFixed(1)} MB · 1920×1080 Full HD)`;
    }
  }
}
