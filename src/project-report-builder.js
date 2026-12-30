// ============================================================================
// GENERADOR DE PROYECTO / DOSSIER DE CONCLUSIÓN TÉCNICA PCI Studio + ENLACE WEB CLIENTE
// Captura automáticamente múltiples vistas 3D de la instalación (General BIM, Mapa
// de Presiones, Detalle Puesto/Altillo/Pasarela) + Curva P(Q) + Planos CAD importados,
// inserta el Dictamen Normativo OCA (29 normas) y adjunta el enlace interactivo al simulador.
// ============================================================================

import { auditProjectCompliance } from './normativa/auditor-pci-engine.js';

/**
 * Captura 4 vistas técnicas de alta nitidez desde la escena Three.js y el gráfico P(Q)
 */
export function captureProjectEngineeringViews(app) {
  const scene3d = app.scene3d;
  const project = app.project;
  const savedPos = scene3d.camera?.position?.clone?.();
  const savedTarget = scene3d.controls?.target?.clone?.();
  const savedNativeCam = scene3d.isNative2DFallback && scene3d.cam ? { ...scene3d.cam } : null;
  const savedPipeMode = scene3d.pipeColorMode;
  const savedFpMode = scene3d.fpCamera ? scene3d.fpCamera.mode : 'off';

  if (savedFpMode !== 'off') {
    scene3d.setFirstPersonMode('off');
  }

  const grabView = (preset, pipeMode, label) => {
    scene3d.setCameraPreset(preset);
    scene3d.setPipeColorMode(pipeMode);
    scene3d.updateSimulationVisuals(app.sim, app.lastHydResult, 0.016, app.elapsedSimSec);
    const dataUrl = scene3d.renderer.domElement.toDataURL('image/jpeg', 0.88);
    return { label, dataUrl };
  };

  const views = [];
  views.push(grabView('overview', 'ral3000', 'Vista 1 · Perspectiva General BIM 3D (Acabado Real Obra)'));
  views.push(grabView('overview', 'pressure', 'Vista 2 · Mapa Hidráulico de Presiones Hazen-Williams (bar)'));
  views.push(
    grabView(
      project.sceneTemplate === 'nave12' ? 'altillo' : 'pumps',
      'velocity',
      project.sceneTemplate === 'nave12'
        ? 'Vista 3 · Detalle Bajo Altillo R-60 y Velocidades (m/s)'
        : 'Vista 3 · Detalle Sala de Bombas UNE 23500 y Puesto de Control'
    )
  );

  const pumpCanvas = document.getElementById('pumpCurveCanvas');
  if (pumpCanvas) {
    views.push({
      label: 'Vista 4 · Curva Característica Bomba P(Q) vs Demanda Red (N^1,85)',
      dataUrl: pumpCanvas.toDataURL('image/png')
    });
  }

  // Añadir planos CAD .DXF importados si existen en el proyecto
  if (Array.isArray(project.importedPlanImages)) {
    for (const pl of project.importedPlanImages) {
      views.push({ label: `Plano Importado · ${pl.name}`, dataUrl: pl.dataUrl });
    }
  }

  // Restaurar estado exacto de cámara y modo del usuario
  scene3d.setPipeColorMode(savedPipeMode);
  if (savedNativeCam && scene3d.cam) {
    Object.assign(scene3d.cam, savedNativeCam);
  } else {
    if (savedPos && typeof scene3d.camera?.position?.copy === 'function') {
      scene3d.camera.position.copy(savedPos);
    }
    if (savedTarget && typeof scene3d.controls?.target?.copy === 'function') {
      scene3d.controls.target.copy(savedTarget);
    }
    scene3d.controls?.update?.();
  }
  if (savedFpMode !== 'off') {
    scene3d.setFirstPersonMode(savedFpMode);
  }
  scene3d.updateSimulationVisuals(app.sim, app.lastHydResult, 0.016, app.elapsedSimSec);

  return views;
}

function escRepHtml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Construye y descarga/abre el Proyecto Ejecutivo de Conclusión (HTML imprimible a PDF vectorial con enlaces clicables)
 */
export function generateConcludingProjectReport({ app, clientTitle, authorName, shareUrl, views }) {
  const project = app.project;
  const audit = auditProjectCompliance(project, app.lastHydResult, app.sim);
  const hyd = audit.designHydraulics;
  const dateStr = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' });
  const effTitle = escRepHtml((clientTitle || project.name || 'Proyecto Técnico PCI').trim());
  const effAuthor = escRepHtml((authorName || project.author || 'Estudio de Ingeniería PCI').trim());
  const safeShareUrl = escRepHtml(shareUrl || '');
  const safeClient = escRepHtml(project.client || '--');
  const safeLocation = escRepHtml(project.location || '--');

  const verdictColor = audit.overallVerdict === 'CUMPLE'
    ? '#047857'
    : (audit.overallVerdict === 'CONDICIONADO' ? '#b45309' : '#b91c1c');

  const checksRowsHtml = audit.checks.map((c) => {
    const badgeBg = c.status === 'CUMPLE' ? '#d1fae5' : (c.status === 'CONDICIONADO' ? '#fef3c7' : '#fee2e2');
    const badgeFg = c.status === 'CUMPLE' ? '#065f46' : (c.status === 'CONDICIONADO' ? '#92400e' : '#991b1b');
    return `
      <tr>
        <td style="font-weight:700;color:#0f172a">${c.title}<div style="font-size:10.5px;color:#0369a1;font-family:monospace;margin-top:2px">${c.normaCita}</div></td>
        <td style="text-align:center"><span style="display:inline-block;padding:3px 8px;border-radius:99px;font-size:10.5px;font-weight:800;background:${badgeBg};color:${badgeFg}">${c.status}</span></td>
        <td style="font-size:11.5px;color:#1e293b"><strong>${c.measured}</strong><div style="margin-top:3px;color:#475569">${c.detail}</div></td>
      </tr>`;
  }).join('');

  const viewsGridHtml = views.map((v) => `
    <div class="view-card">
      <img src="${v.dataUrl}" alt="${v.label}" />
      <div class="view-cap">${v.label}</div>
    </div>
  `).join('');

  const reportHtml = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Proyecto de Conclusión y Simulación PCI — ${effTitle}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Arial, sans-serif;
      color: #0f172a;
      background: #f1f5f9;
      margin: 0;
      padding: 24px;
      line-height: 1.45;
    }
    .sheet {
      max-width: 980px;
      margin: 0 auto;
      background: #ffffff;
      padding: 32px 38px;
      border-radius: 10px;
      box-shadow: 0 12px 36px rgba(15, 23, 42, 0.12);
    }
    .top-toolbar {
      max-width: 980px;
      margin: 0 auto 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #0f172a;
      color: #f8fafc;
      padding: 10px 16px;
      border-radius: 8px;
    }
    .top-toolbar button, .top-toolbar a {
      background: #00a657;
      color: #fff;
      border: none;
      padding: 7px 14px;
      border-radius: 5px;
      font-weight: 700;
      font-size: 12px;
      cursor: pointer;
      text-decoration: none;
    }
    .hdr {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 3px solid #006a4d;
      padding-bottom: 14px;
      margin-bottom: 18px;
    }
    .studio-logo {
      font-size: 24px;
      font-weight: 900;
      letter-spacing: 1.5px;
      color: #006a4d;
    }
    h1 { font-size: 19px; margin: 4px 0; color: #0f172a; }
    h2 { font-size: 14.5px; color: #006a4d; border-bottom: 1px solid #cbd5e1; padding-bottom: 5px; margin-top: 22px; text-transform: uppercase; letter-spacing: 0.4px; }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px 18px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 12px 15px;
      font-size: 12px;
    }
    .verdict-box {
      margin-top: 16px;
      padding: 12px 16px;
      border-radius: 7px;
      border-left: 6px solid ${verdictColor};
      background: #f8fafc;
      font-size: 13px;
      font-weight: 700;
    }
    .sim-link-callout {
      margin-top: 16px;
      padding: 14px 18px;
      background: linear-gradient(135deg, #091326, #0f2942);
      color: #f8fafc;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
    }
    .sim-link-btn {
      background: #00a657;
      color: #ffffff !important;
      font-weight: 800;
      padding: 9px 16px;
      border-radius: 6px;
      text-decoration: none;
      white-space: nowrap;
      font-size: 12.5px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 10px;
      font-size: 12px;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 8px 10px;
      vertical-align: top;
      text-align: left;
    }
    th {
      background: #0f172a;
      color: #f8fafc;
      font-size: 11px;
      text-transform: uppercase;
    }
    .views-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
      margin-top: 10px;
    }
    .view-card {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      overflow: hidden;
      break-inside: avoid;
    }
    .view-card img {
      width: 100%;
      height: 215px;
      object-fit: cover;
      display: block;
      background: #090e17;
    }
    .view-cap {
      padding: 6px 9px;
      font-size: 11px;
      font-weight: 700;
      background: #f8fafc;
      color: #334155;
      border-top: 1px solid #cbd5e1;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .top-toolbar { display: none; }
      .sheet { box-shadow: none; padding: 0; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="top-toolbar">
    <span><strong>Dossier Ejecutivo de Conclusión e Ingeniería PCI</strong> — Listo para imprimir o guardar como PDF Vectorial</span>
    <div style="display:flex;gap:8px">
      <a href="${safeShareUrl}" target="_blank">▶ Abrir Simulación Cliente</a>
      <button onclick="window.print()">🖨 Imprimir / Guardar como PDF Vectorial</button>
    </div>
  </div>

  <div class="sheet">
    <div class="hdr">
      <div>
        <div class="studio-logo">PCI 3D STUDIO · Ingeniería Contra Incendios</div>
        <h1>PROYECTO DE CONCLUSIÓN: SIMULACIÓN HIDRÁULICA 3D, TÉRMICA Y AUDITORÍA NORMATIVA</h1>
        <div style="font-size:12.5px;color:#475569">${effTitle}</div>
      </div>
      <div style="text-align:right;font-size:11.5px;color:#475569">
        <div><strong>Fecha:</strong> ${dateStr}</div>
        <div><strong>Ref.:</strong> ${escRepHtml(project.id.toUpperCase())}</div>
      </div>
    </div>

    <div class="meta-grid">
      <div><strong>Titular / Cliente:</strong> ${safeClient}</div>
      <div><strong>Emplazamiento:</strong> ${safeLocation}</div>
      <div><strong>Autoría Técnica:</strong> ${effAuthor}</div>
      <div><strong>Tipología Sistema:</strong> ${project.systemType === 'deluge' ? 'Agua Pulverizada / Diluvio Abierto (INBAL + Fenwal ATEX)' : 'Rociadores Automáticos en Red Húmeda (UNE-EN 12845)'}</div>
      <div><strong>Caudal Intersección Real Bomba:</strong> ${hyd.totalFlowLpm.toFixed(1)} L/min (${(hyd.totalFlowLpm * 0.06).toFixed(1)} m³/h) @ ${hyd.supplyPressureBar.toFixed(2)} bar</div>
      <div><strong>Emisor Más Desfavorable:</strong> #${hyd.worstHead?.label || '--'} (${(hyd.worstHead?.pressureBar || 0).toFixed(2)} bar · ${(hyd.worstHead?.flowLpm || 0).toFixed(1)} L/min)</div>
    </div>

    <div class="verdict-box">
      DICTAMEN GLOBAL DE INGENIERÍA Y CUMPLIMIENTO REGLAMENTARIO: <span style="color:${verdictColor}">${audit.overallVerdict} (${audit.scorePct}%)</span><br/>
      <span style="font-weight:500;font-size:12px;color:#334155">${audit.summaryText}</span>
    </div>

    <div class="sim-link-callout">
      <div>
        <div style="font-weight:800;font-size:13.5px;color:#6ee7b7">ENLACE INTERACTIVO PARA VISUALIZACIÓN DEL CLIENTE (3D + VÍDEO EN TIEMPO REAL)</div>
        <div style="font-size:11.5px;color:#cbd5e1;margin-top:2px;word-break:break-all">${safeShareUrl}</div>
      </div>
      <a class="sim-link-btn" href="${safeShareUrl}" target="_blank">Ver Simulación 3D Online →</a>
    </div>

    <h2>1. Planos Importados, Vistas 3D de la Instalación y Curva Hidráulica</h2>
    <div class="views-grid">
      ${viewsGridHtml}
    </div>

    <h2>2. Matriz de Verificación Normativa Determinista (29 Normas Oficiales BOE / UNE / EN / NFPA)</h2>
    <table>
      <thead>
        <tr>
          <th style="width:28%">Criterio y Base Legal Exacta</th>
          <th style="width:13%;text-align:center">Estado OCA</th>
          <th style="width:59%">Valores Calculados y Justificación Técnica</th>
        </tr>
      </thead>
      <tbody>
        ${checksRowsHtml}
      </tbody>
    </table>

    <div style="margin-top:22px;padding-top:10px;border-top:1px solid #cbd5e1;font-size:10.5px;color:#64748b;display:flex;justify-content:space-between">
      <span>Generado por PCI 3D Studio v2 · Motor Determinista Hazen-Williams + Alpert + Tablas Oficiales BOE/UNE</span>
      <span>Coste Operativo Cloud: 0,00 €</span>
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([reportHtml], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const win = window.open(blobUrl, '_blank');
  if (!win) {
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `Proyecto_Conclusion_PCI_${project.id}.html`;
    a.click();
  }
}
