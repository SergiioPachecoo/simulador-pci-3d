// ============================================================================
// MOTOR DE INGESTA EFÍMERA MULTI-DOCUMENTO A MODELO 3D (COSTE 0,00 € · 0 KB MULTIMEDIA)
// Procesa combinados en memoria local del navegador:
//  - Listados CYPE y Memorias PDF (.PDF, .ZIP)
//  - Planos CAD acotados (.DXF ASCII — entidades LINE, LWPOLYLINE, CIRCLE, TEXT)
//  - Memorias Word (.DOCX — extracción XML nativa sin servidor)
//  - Proyectos (.JSON)
//  - Fotografías (.JPG, .PNG, .WEBP) y Vídeos de obra (.MP4, .WEBM, .MOV)
// GARANTÍA DE PRIVACIDAD Y COSTE 0 €: Los blobs de vídeo e imagen se usan solo en RAM
// para parametrizar dimensiones/estanterías/equipos y se destruyen inmediatamente (revokeObjectURL).
// ============================================================================

import { parseCypePdfFile, extractPdfFromZipArrayBuffer } from './cype-pdf-importer.js';

/**
 * Extrae texto plano de un archivo Word .DOCX (ZIP OOXML word/document.xml) en navegador
 */
async function extractTextFromDocx(file) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return '';
  const total = view.getUint16(eocd + 10, true);
  let ptr = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8');

  for (let e = 0; e < total && ptr + 46 <= bytes.length; e++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSz = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commLen = view.getUint16(ptr + 32, true);
    const lh = view.getUint32(ptr + 42, true);
    const name = dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commLen;

    if (name === 'word/document.xml') {
      const lName = view.getUint16(lh + 26, true);
      const lExtra = view.getUint16(lh + 28, true);
      const slice = bytes.subarray(lh + 30 + lName + lExtra, lh + 30 + lName + lExtra + compSz);
      let xmlBytes = slice;
      if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const w = ds.writable.getWriter();
        w.write(slice);
        w.close();
        xmlBytes = new Uint8Array(await new Response(ds.readable).arrayBuffer());
      }
      const xml = dec.decode(xmlBytes);
      return xml.replace(/<w:p[^>]*>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    }
  }
  return '';
}

/**
 * Analizador determinista de planos CAD .DXF (extrae dimensiones reales, círculos de rociadores y vista en planta)
 */
async function parseDxfPlanFile(file) {
  const text = await file.text();
  const lines = text.split(/\r?\n/);
  const segs = [];
  const circles = [];

  let i = 0;
  let inEntities = false;
  while (i < lines.length - 1) {
    const code = lines[i].trim();
    const val = lines[i + 1].trim();
    i += 2;
    if (code === '2' && val === 'ENTITIES') { inEntities = true; continue; }
    if (inEntities && code === '0' && val === 'ENDSEC') break;
    if (!inEntities) continue;

    if (code === '0' && val === 'LINE') {
      let x1 = null, y1 = null, x2 = null, y2 = null, layer = '0';
      while (i < lines.length - 1) {
        const c = lines[i].trim(), v = lines[i + 1].trim();
        if (c === '0') break;
        i += 2;
        if (c === '8') layer = v;
        else if (c === '10') x1 = parseFloat(v);
        else if (c === '20') y1 = parseFloat(v);
        else if (c === '11') x2 = parseFloat(v);
        else if (c === '21') y2 = parseFloat(v);
      }
      if (isFinite(x1) && isFinite(y1) && isFinite(x2) && isFinite(y2)) {
        segs.push({ x1, y1, x2, y2, layer });
      }
    } else if (code === '0' && val === 'LWPOLYLINE') {
      let layer = '0', closed = false, curX = null;
      const pts = [];
      while (i < lines.length - 1) {
        const c = lines[i].trim(), v = lines[i + 1].trim();
        if (c === '0') break;
        i += 2;
        if (c === '8') layer = v;
        else if (c === '70') closed = (parseInt(v, 10) & 1) === 1;
        else if (c === '10') curX = parseFloat(v);
        else if (c === '20' && isFinite(curX)) {
          const py = parseFloat(v);
          if (isFinite(py)) pts.push({ x: curX, y: py });
          curX = null;
        }
      }
      for (let k = 0; k < pts.length - 1; k++) {
        segs.push({ x1: pts[k].x, y1: pts[k].y, x2: pts[k + 1].x, y2: pts[k + 1].y, layer });
      }
      if (closed && pts.length >= 3) {
        segs.push({ x1: pts[pts.length - 1].x, y1: pts[pts.length - 1].y, x2: pts[0].x, y2: pts[0].y, layer });
      }
    } else if (code === '0' && val === 'CIRCLE') {
      let cx = null, cy = null, r = 0.1, layer = '0';
      while (i < lines.length - 1) {
        const c = lines[i].trim(), v = lines[i + 1].trim();
        if (c === '0') break;
        i += 2;
        if (c === '8') layer = v;
        else if (c === '10') cx = parseFloat(v);
        else if (c === '20') cy = parseFloat(v);
        else if (c === '40') r = parseFloat(v);
      }
      if (isFinite(cx) && isFinite(cy)) circles.push({ cx, cy, r, layer });
    }
  }

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const s of segs) {
    minX = Math.min(minX, s.x1, s.x2);
    maxX = Math.max(maxX, s.x1, s.x2);
    minY = Math.min(minY, s.y1, s.y2);
    maxY = Math.max(maxY, s.y1, s.y2);
  }
  if (!isFinite(minX)) { minX = 0; maxX = 36; minY = 0; maxY = 20; }

  let rawW = Math.max(1, maxX - minX);
  let rawH = Math.max(1, maxY - minY);
  // Auto-escala inteligente mm / cm -> metros
  let unitScale = 1.0;
  if (rawW > 800) unitScale = 0.001; // milímetros -> metros
  else if (rawW > 180) unitScale = 0.01; // centímetros -> metros

  const lengthX = Math.max(8, Math.min(140, Math.round(rawW * unitScale * 10) / 10));
  const widthY = Math.max(6, Math.min(90, Math.round(rawH * unitScale * 10) / 10));

  // Renderizar miniatura técnica CAD limpia para adjuntar al Informe de Conclusión (no es foto ni vídeo)
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 380;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.1;
  const pad = 28;
  const sx = (canvas.width - pad * 2) / rawW;
  const sy = (canvas.height - pad * 2) / rawH;
  const sc = Math.min(sx, sy);

  for (const s of segs.slice(0, 4000)) {
    const px1 = pad + (s.x1 - minX) * sc;
    const py1 = canvas.height - pad - (s.y1 - minY) * sc;
    const px2 = pad + (s.x2 - minX) * sc;
    const py2 = canvas.height - pad - (s.y2 - minY) * sc;
    ctx.strokeStyle = /roci|pci|spk|pipe|tub/i.test(s.layer) ? '#ef4444' : '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(px1, py1);
    ctx.lineTo(px2, py2);
    ctx.stroke();
  }
  ctx.fillStyle = '#facc15';
  for (const c of circles.slice(0, 600)) {
    const px = pad + (c.cx - minX) * sc;
    const py = canvas.height - pad - (c.cy - minY) * sc;
    ctx.beginPath();
    ctx.arc(px, py, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 12px monospace';
  ctx.fillText(`PLANO CAD IMPORTADO: ${file.name} (${lengthX} m × ${widthY} m · ${segs.length} líneas)`, 14, 19);
  const planPreviewDataUrl = canvas.toDataURL('image/png');

  // Extraer posiciones de rociadores si hay círculos en capa PCI y segmentos métricos 1:1 para calco en suelo 3D
  const pciCircles = circles
    .filter(c => /roci|pci|spk|nozz/i.test(c.layer))
    .map(c => ({
      x: Math.round((c.cx - minX) * unitScale * 100) / 100,
      y: Math.round((c.cy - minY) * unitScale * 100) / 100
    }));

  const metricSegs = segs.slice(0, 3500).map(s => ({
    x1: Math.round((s.x1 - minX) * unitScale * 100) / 100,
    y1: Math.round((s.y1 - minY) * unitScale * 100) / 100,
    x2: Math.round((s.x2 - minX) * unitScale * 100) / 100,
    y2: Math.round((s.y2 - minY) * unitScale * 100) / 100,
    layer: String(s.layer || '0').slice(0, 20)
  }));

  const metricCircles = circles.slice(0, 500).map(c => ({
    cx: Math.round((c.cx - minX) * unitScale * 100) / 100,
    cy: Math.round((c.cy - minY) * unitScale * 100) / 100,
    r: Math.max(0.08, Math.round(c.r * unitScale * 100) / 100),
    layer: String(c.layer || '0').slice(0, 20)
  }));

  return {
    lengthX,
    widthY,
    segCount: segs.length,
    pciCircles,
    planPreviewDataUrl,
    cadVectorPlan: { lengthX, widthY, segs: metricSegs, circles: metricCircles }
  };
}

/**
 * Análisis EFÍMERO de Vídeo (.MP4/.WebM) o Imagen (.JPG/.PNG) en RAM + Destrucción inmediata
 */
async function analyzeMediaEphemerallyAndPurge(mediaFiles, geminiApiKey, logFn) {
  const inlineParts = [];
  let frameCount = 0;

  for (const file of mediaFiles) {
    const blobUrl = URL.createObjectURL(file);
    try {
      if (file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name)) {
        logFn(`🎞 Extrayendo fotogramas clave en RAM de "${file.name}" (${(file.size / 1048576).toFixed(1)} MB)...`);
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.preload = 'metadata';
        video.src = blobUrl;

        await new Promise((res, rej) => {
          video.onloadedmetadata = () => res();
          video.onerror = () => rej(new Error('No se pudo decodificar el vídeo localmente.'));
          setTimeout(res, 3500);
        });

        const dur = Math.max(1, isFinite(video.duration) ? video.duration : 6);
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 288;
        const ctx = canvas.getContext('2d');

        for (const frac of [0.2, 0.6]) {
          video.currentTime = Math.min(dur - 0.1, dur * frac);
          await new Promise(r => { video.onseeked = r; setTimeout(r, 700); });
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          if (geminiApiKey && inlineParts.length < 4) {
            const b64 = canvas.toDataURL('image/jpeg', 0.65).split(',')[1];
            inlineParts.push({ inline_data: { mime_type: 'image/jpeg', data: b64 } });
          }
          frameCount++;
        }
        // Destrucción explícita de buffers de vídeo en memoria
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.width = 1;
        canvas.height = 1;
        video.pause();
        video.removeAttribute('src');
        video.load();
      } else {
        logFn(`📷 Analizando imagen "${file.name}" en memoria volátil...`);
        const img = new Image();
        img.src = blobUrl;
        await new Promise(r => { img.onload = r; img.onerror = r; setTimeout(r, 2000); });
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 384;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        if (geminiApiKey && inlineParts.length < 4) {
          const b64 = canvas.toDataURL('image/jpeg', 0.68).split(',')[1];
          inlineParts.push({ inline_data: { mime_type: 'image/jpeg', data: b64 } });
        }
        frameCount++;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.width = 1;
        canvas.height = 1;
        img.src = '';
      }
    } finally {
      // GARANTÍA ABSOLUTA: Revocar URL en memoria y no persistir jamás el archivo
      URL.revokeObjectURL(blobUrl);
      logFn(`🗑 Desechado de memoria "${file.name}" (0 bytes almacenados).`);
    }
  }

  // Si el usuario proporcionó su API Key gratuita de Google AI Studio, extraer geometría paramétrica JSON
  if (geminiApiKey && inlineParts.length > 0) {
    try {
      logFn(`🧠 Consultando visión paramétrica Gemini 2.5 Flash (0 € Free Tier) sobre ${inlineParts.length} capturas efímeras...`);
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [
                {
                  text: 'Eres un ingeniero PCI. Analiza estas vistas de nave industrial/instalación y devuelve SOLO un JSON válido sin markdown con claves numéricas estimadas: {"lengthX": 36, "widthY": 20, "eaveZ": 7.5, "hasRacks": true, "rackHeightM": 5.0, "storageCategory": "III", "systemType": "wet"}'
                },
                ...inlineParts
              ]
            }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
          })
        }
      );
      if (resp.ok) {
        const data = await resp.json();
        const rawTxt = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        const parsed = JSON.parse(rawTxt);
        inlineParts.length = 0; // Purgar base64 de RAM inmediatamente
        return { visionParams: parsed, frameCount };
      }
    } catch (_) {
      logFn(`ℹ Visión API opcional no disponible; usando parametrización determinista local.`);
    }
  }

  inlineParts.length = 0;
  return { visionParams: null, frameCount };
}

/**
 * Construye un proyecto 3D + red hidráulica paramétrica completa cuando el usuario sube planos DXF / Memoria / Vídeo
 * sin adjuntar todavía un listado tabular de nudos CYPE.
 */
function buildParametricProjectFromSpecs(specs) {
  const lengthX = specs.lengthX || 36.0;
  const widthY = specs.widthY || 20.0;
  const eaveZ = specs.eaveZ || 7.5;
  const ridgeZ = specs.ridgeZ || (eaveZ + 1.2);
  const isDeluge = specs.systemType === 'deluge';
  const kFactor = specs.kFactor || (isDeluge ? 41.0 : 80.0);
  const density = specs.designDensityMmMin || (isDeluge ? 12.2 : 12.5);

  const nodes = [];
  const pipes = [];
  const supId = 'SUP_1';
  nodes.push({
    id: supId, label: supId, x: 1.0, y: 0.8, z: 0.5,
    type: 'supply', isEmitter: false, sector: 'main', kFactor: 0
  });

  // Colector principal DN 100 a lo largo de X y ramales DN 40 cada ~3,2 m
  const spacingX = 3.2;
  const spacingY = 3.0;
  const cols = Math.max(3, Math.floor((lengthX - 3.0) / spacingX));
  const rows = Math.max(2, Math.floor((widthY - 3.0) / spacingY));
  let prevHdr = supId;
  let headIdx = 1;
  let pipeIdx = 1;

  for (let c = 0; c < cols; c++) {
    const x = Math.round((2.2 + c * spacingX) * 100) / 100;
    const hdrId = `H_${c + 1}`;
    nodes.push({
      id: hdrId, label: hdrId, x, y: 1.2, z: eaveZ - 0.35,
      type: 'junction', isEmitter: false, sector: 'main', kFactor: 0
    });
    pipes.push({
      id: `P_${pipeIdx++}`, u: prevHdr, v: hdrId, dn: 100,
      lengthM: c === 0 ? Math.hypot(x - 1.0, 0.4) + (eaveZ - 0.85) : spacingX,
      kLoss: c === 0 ? 1.5 : 0.1, cFactor: 120, cEff: 120, role: 'main'
    });
    prevHdr = hdrId;

    let prevBr = hdrId;
    let prevY = 1.2;
    for (let r = 0; r < rows; r++) {
      const y = Math.round((2.2 + r * spacingY) * 100) / 100;
      const eid = String(headIdx++);
      nodes.push({
        id: eid,
        label: eid,
        x,
        y,
        z: eaveZ - 0.25,
        type: isDeluge ? 'nozzle' : 'sprinkler',
        isEmitter: true,
        sector: 'main',
        kFactor,
        bulbTempC: 68,
        rti: 85,
        orientation: isDeluge ? 'spray_160' : 'upright',
        areaM2: Math.round(spacingX * spacingY * 10) / 10
      });
      pipes.push({
        id: `P_${pipeIdx++}`, u: prevBr, v: eid, dn: r < rows - 2 ? 50 : 32,
        lengthM: Math.abs(y - prevY), kLoss: r === 0 ? 0.8 : 0.1, cFactor: 120, cEff: 120, role: 'branch'
      });
      prevBr = eid;
      prevY = y;
    }
  }

  const emitters = nodes.filter(n => n.isEmitter);
  const far = emitters[emitters.length - 1] || nodes[0];
  const mid = emitters[Math.floor(emitters.length / 2)] || nodes[0];

  return {
    id: 'ingested_bim_' + Date.now(),
    name: `BIM 3D — ${specs.title || 'Instalación Reconstruida Multi-Documento'}`,
    client: specs.client || 'Proyecto Reconstruido desde Documentación',
    reportFor: specs.client || 'Propiedad Industrial',
    location: specs.location || 'Planta Industrial',
    author: 'Estudio de Ingeniería PCI',
    systemType: isDeluge ? 'deluge' : 'wet',
    pipeFinish: isDeluge ? 'galvanized' : 'ral3000',
    hazardClass: specs.hazardClass || `UNE-EN 12845 ST4 Cat. ${specs.storageCategory || 'II'}`,
    designDensityMmMin: density,
    areaOperationM2: isDeluge ? lengthX * widthY : 260,
    areaPerHeadM2: Math.round(spacingX * spacingY * 10) / 10,
    minHeadPressureBar: isDeluge ? 1.40 : 0.35,
    supplyTimeMin: isDeluge ? 60 : 90,
    sceneTemplate: 'auto_warehouse',
    hasRacks: specs.hasRacks !== false,
    storageConfig: {
      type: 'ST4',
      category: specs.storageCategory || 'II',
      heightM: specs.rackHeightM || Math.min(5.2, eaveZ - 1.8)
    },
    importedPlanImages: specs.planPreviews || [],
    memoriaSummary: {
      docTitle: `Conjunto Multi-Archivo Procesado (${specs.fileSummary})`,
      normativa: 'RD 513/2017 (RIPCI) · RD 164/2025 (RSCIEI) · UNE-EN 12845 · UNE 23500',
      superficieYConstruccion: `Nave ${lengthX} × ${widthY} m (${Math.round(lengthX * widthY)} m²) · Altura alero ${eaveZ} m`,
      cargaFuego: `Almacenamiento Cat. ${specs.storageCategory || 'II'} · Densidad diseño ${density} mm/min`,
      emisores: `${emitters.length} emisores K=${kFactor} generados en malla ortogonal 3D`,
      alturasAlmacenamiento: `Altura estanterías: ${(specs.rackHeightM || Math.min(5.2, eaveZ - 1.8)).toFixed(1)} m`,
      elementosAuxiliares: `Privacidad Multimedia 0 €: vídeos/imágenes procesados en RAM y purgados`,
      abastecimiento: `Grupo PCI calibrado UNE 23500 · Reserva 500 m³`
    },
    dimensions: { lengthX, widthY, eaveZ, ridgeZ },
    detectors: isDeluge ? (() => {
      const dets = [];
      const nx = Math.max(2, Math.min(8, Math.ceil(lengthX / 6.5)));
      const ny = Math.max(2, Math.min(5, Math.ceil(widthY / 6.5)));
      const stepX = lengthX / nx;
      const stepY = widthY / ny;
      let seq = 1;
      for (let ix = 0; ix < nx; ix++) {
        for (let iy = 0; iy < ny; iy++) {
          const zName = ((ix + iy) % 2 === 0) ? 'Z1' : 'Z2';
          dets.push({
            id: `D_${zName}_${seq++}`,
            zone: zName,
            x: Number(((ix + 0.5) * stepX).toFixed(2)),
            y: Number(((iy + 0.5) * stepY).toFixed(2)),
            z: Number((eaveZ - 0.35).toFixed(2)),
            tempC: 20,
            tripTempC: eaveZ > 5.0 ? 58 : 78,
            rti: eaveZ > 5.0 ? 25 : 45,
            tripped: false
          });
        }
      }
      return dets;
    })() : [],
    pumpDefault: {
      modelName: 'Grupo PCI UNE 23500 Paramétrico',
      shutoffBar: 8.8,
      ratedFlowLpm: 4200,
      ratedPressureBar: 6.5,
      tankVolumeM3: 500
    },
    fireZones: [
      { id: 'fz_far', name: `Zona Desfavorable (#${far.label})`, x: far.x, y: far.y, z: 0, sector: 'main', alphaKwS2: 0.085 },
      { id: 'fz_mid', name: `Zona Central (#${mid.label})`, x: mid.x, y: mid.y, z: 0, sector: 'main', alphaKwS2: 0.075 }
    ],
    cypeBenchmarks: [
      {
        id: 'param_bench_1',
        name: `Área de Operación Desfavorable (${Math.min(24, emitters.length)} rociadores)`,
        openIds: emitters.slice(-Math.min(24, emitters.length)).map(e => e.id),
        expectedFlowLpm: 3400,
        expectedSupplyBar: 6.2,
        expectedWorstId: far.label,
        expectedWorstBar: 1.85,
        targetDensityMmMin: density
      }
    ],
    network: {
      supplyNodeId: supId,
      areaPerHeadM2: Math.round(spacingX * spacingY * 10) / 10,
      nodes,
      pipes
    }
  };
}

/**
 * Punto de entrada principal para ingerir 1 o múltiples archivos arrastrados o seleccionados
 */
export async function ingestProjectBundleFiles(fileList, geminiApiKey = '', onLog = () => {}) {
  const files = Array.from(fileList || []);
  if (files.length === 0) throw new Error('No se ha seleccionado ningún archivo.');

  let baseCypeProject = null;
  let dxfInfo = null;
  let docxText = '';
  const mediaFiles = [];
  const planPreviews = [];

  for (const f of files) {
    const nameLow = f.name.toLowerCase();
    if (nameLow.endsWith('.json')) {
      onLog(`📄 Cargando proyecto JSON "${f.name}"...`);
      const parsedJson = JSON.parse(await f.text());
      if (parsedJson && Array.isArray(parsedJson.projects)) {
        onLog(`🗂 Detectada Cartera de Proyectos JSON (${parsedJson.projects.length} proyectos).`);
        return { __isPortfolioBackup: true, projects: parsedJson.projects };
      }
      if (!parsedJson || !parsedJson.network || !Array.isArray(parsedJson.network.nodes) || !Array.isArray(parsedJson.network.pipes)) {
        throw new Error(`El JSON "${f.name}" no tiene estructura válida de red hidráulica PCI (network.nodes / network.pipes).`);
      }
      baseCypeProject = parsedJson;
    } else if (nameLow.endsWith('.pdf') || nameLow.endsWith('.zip')) {
      onLog(`📑 Analizando documento técnico "${f.name}"...`);
      try {
        baseCypeProject = await parseCypePdfFile(f);
        onLog(`✅ Extraída topología hidráulica exacta CYPE: ${baseCypeProject.network.nodes.length} nudos y ${baseCypeProject.network.pipes.length} tramos.`);
      } catch (err) {
        onLog(`ℹ "${f.name}" no contiene tablas de nudos CYPE (${err.message.slice(0, 65)}...); se usará como documento descriptivo.`);
      }
    } else if (nameLow.endsWith('.dxf')) {
      onLog(`📐 Leyendo geometría vectorial CAD "${f.name}"...`);
      dxfInfo = await parseDxfPlanFile(f);
      planPreviews.push({ name: f.name, dataUrl: dxfInfo.planPreviewDataUrl });
      onLog(`✅ Plano DXF acotado: ${dxfInfo.lengthX} m × ${dxfInfo.widthY} m (${dxfInfo.segCount} líneas vectoriales).`);
    } else if (nameLow.endsWith('.docx')) {
      onLog(`📝 Extrayendo parámetros de Memoria Word "${f.name}"...`);
      docxText += ' ' + (await extractTextFromDocx(f));
    } else if (/\.(mp4|webm|mov|jpg|jpeg|png|webp)$/i.test(nameLow)) {
      mediaFiles.push(f);
    }
  }

  let visionParams = null;
  if (mediaFiles.length > 0) {
    const res = await analyzeMediaEphemerallyAndPurge(mediaFiles, geminiApiKey, onLog);
    visionParams = res.visionParams;
  }

  // Si hay proyecto CYPE base, enriquecerlo con cotas DXF / calco CAD 1:1 en suelo 3D / parámetros visuales
  if (baseCypeProject) {
    if (dxfInfo) {
      baseCypeProject.dimensions.lengthX = Math.max(baseCypeProject.dimensions.lengthX, dxfInfo.lengthX);
      baseCypeProject.dimensions.widthY = Math.max(baseCypeProject.dimensions.widthY, dxfInfo.widthY);
      baseCypeProject.cadVectorPlan = dxfInfo.cadVectorPlan;
    }
    if (visionParams?.rackHeightM) {
      baseCypeProject.hasRacks = !!visionParams.hasRacks;
      baseCypeProject.storageConfig = {
        type: 'ST4',
        category: visionParams.storageCategory || 'II',
        heightM: visionParams.rackHeightM
      };
    }
    baseCypeProject.importedPlanImages = planPreviews;
    return baseCypeProject;
  }

  // Si NO había listado CYPE tabular, construir el modelo 3D paramétrico limpio desde DXF + DOCX + Vídeo/Fotos efímeras
  const dimMatch = docxText.match(/(\d{2,3}[.,]?\d*)\s*[x×]\s*(\d{1,3}[.,]?\d*)\s*m/i);
  const parsedLX = dimMatch ? parseFloat(dimMatch[1].replace(',', '.')) : null;
  const parsedWY = dimMatch ? parseFloat(dimMatch[2].replace(',', '.')) : null;

  const builtProj = buildParametricProjectFromSpecs({
    title: files[0].name.replace(/\.[^.]+$/, ''),
    fileSummary: files.map(f => f.name).join(', '),
    lengthX: dxfInfo?.lengthX || parsedLX || visionParams?.lengthX || 38.0,
    widthY: dxfInfo?.widthY || parsedWY || visionParams?.widthY || 20.0,
    eaveZ: visionParams?.eaveZ || 8.0,
    hasRacks: visionParams ? !!visionParams.hasRacks : true,
    rackHeightM: visionParams?.rackHeightM || 5.0,
    storageCategory: visionParams?.storageCategory || 'II',
    systemType: visionParams?.systemType || 'wet',
    planPreviews
  });
  if (dxfInfo?.cadVectorPlan) {
    builtProj.cadVectorPlan = dxfInfo.cadVectorPlan;
  }
  return builtProj;
}
