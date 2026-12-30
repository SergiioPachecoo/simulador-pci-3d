// ============================================================================
// IMPORTADOR UNIVERSAL DE LISTADOS PDF DE CYPE FIRE HYDRAULIC SYSTEMS
// Extrae automáticamente metadatos, hipótesis, Nudos, Tuberías, calibración K/C
// y reconstruye la topología 3D ortogonal (X, Y, Z) + nave industrial 3D
// ============================================================================

import { getInternalDiameterMm, BAR_PER_METER } from './hydraulic-engine.js';

export async function extractPdfFromZipArrayBuffer(zipBuffer) {
  const bytes = new Uint8Array(zipBuffer);
  const view = new DataView(zipBuffer);

  // Locate End of Central Directory (EOCD: 0x06054b50) from end of file
  let eocdPos = -1;
  const minSearch = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minSearch; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) {
    throw new Error('El archivo .ZIP no contiene un directorio central válido.');
  }

  const totalEntries = view.getUint16(eocdPos + 10, true);
  const cdOffset = view.getUint32(eocdPos + 16, true);
  const decoder = new TextDecoder('utf-8');

  let ptr = cdOffset;
  let bestPdfEntry = null;

  for (let e = 0; e < totalEntries && ptr + 46 <= bytes.length; e++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const compMethod = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const uncompSize = view.getUint32(ptr + 24, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHdrOffset = view.getUint32(ptr + 42, true);

    const entryName = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (entryName.toLowerCase().endsWith('.pdf') && !entryName.includes('__MACOSX')) {
      if (!bestPdfEntry || uncompSize > bestPdfEntry.uncompSize) {
        bestPdfEntry = { entryName, compMethod, compSize, uncompSize, localHdrOffset };
      }
    }
  }

  if (!bestPdfEntry) {
    throw new Error('No se encontró ningún documento .PDF dentro del archivo .ZIP.');
  }

  const lh = bestPdfEntry.localHdrOffset;
  if (view.getUint32(lh, true) !== 0x04034b50) {
    throw new Error('Cabecera local ZIP corrupta al extraer ' + bestPdfEntry.entryName);
  }
  const lNameLen = view.getUint16(lh + 26, true);
  const lExtraLen = view.getUint16(lh + 28, true);
  const dataStart = lh + 30 + lNameLen + lExtraLen;
  const compSlice = bytes.subarray(dataStart, dataStart + bestPdfEntry.compSize);

  if (bestPdfEntry.compMethod === 0) {
    return { pdfBuffer: compSlice.slice().buffer, pdfName: bestPdfEntry.entryName };
  }
  if (bestPdfEntry.compMethod === 8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Tu navegador no soporta descompresión nativa ZIP (DecompressionStream). Extrae el PDF primero.');
    }
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compSlice);
    writer.close();
    const outBuf = await new Response(ds.readable).arrayBuffer();
    return { pdfBuffer: outBuf, pdfName: bestPdfEntry.entryName };
  }
  throw new Error(`Método de compresión ZIP (${bestPdfEntry.compMethod}) no soportado; usa ZIP estándar Deflate.`);
}

let _pdfJsLoadPromise = null;

function _loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => {
      s.remove();
      reject(new Error(`No se pudo cargar ${src}`));
    };
    document.head.appendChild(s);
  });
}

async function ensurePdfJsLoaded() {
  if (window.pdfjsLib) return window.pdfjsLib;
  if (!_pdfJsLoadPromise) {
    _pdfJsLoadPromise = (async () => {
      try {
        await _loadClassicScript('./vendor/pdf.min.js');
        if (window.pdfjsLib?.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.js';
        }
      } catch (_localErr) {
        await _loadClassicScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
        if (window.pdfjsLib?.GlobalWorkerOptions) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }
      }
      if (!window.pdfjsLib) {
        throw new Error('No se pudo inicializar PDF.js en este navegador.');
      }
      return window.pdfjsLib;
    })().catch((err) => {
      _pdfJsLoadPromise = null;
      throw err;
    });
  }
  return _pdfJsLoadPromise;
}

export async function parseCypePdfFile(file) {
  await ensurePdfJsLoaded();
  if (!window.pdfjsLib) {
    throw new Error('La librería PDF.js no está disponible. Comprueba la conexión o inténtalo de nuevo.');
  }
  let arrayBuffer = await file.arrayBuffer();
  let effectiveName = file.name;

  if (file.name.toLowerCase().endsWith('.zip')) {
    const extracted = await extractPdfFromZipArrayBuffer(arrayBuffer);
    arrayBuffer = extracted.pdfBuffer;
    effectiveName = extracted.pdfName.split('/').pop() || file.name;
  }

  let pdf;
  try {
    pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  } catch (e) {
    pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer, disableWorker: true }).promise;
  }

  let fullText = '';
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    // Sort items roughly top-to-bottom, left-to-right for clean table row order
    const items = content.items.slice().sort((a, b) => {
      const dy = b.transform[5] - a.transform[5];
      if (Math.abs(dy) > 3.5) return dy;
      return a.transform[4] - b.transform[4];
    });
    const pageStr = items.map(it => it.str).join(' ');
    fullText += `\n=== PAGE ${p} ===\n` + pageStr;
  }

  return parseCypeExtractedText(fullText, effectiveName);
}

export function parseCypeExtractedText(rawText, fallbackName = 'Proyecto CYPE Importado') {
  // Normalize whitespace
  const text = rawText.replace(/\s+/g, ' ');

  // Extract global project header metadata
  const nameMatch = text.match(/Nombre del proyecto:\s*(.+?)(?=\s+Localizaci[oó]n:|\s+Referencia|\s+Fecha:)/i);
  const locMatch = text.match(/Localizaci[oó]n:\s*(.+?)(?=\s+Referencia|\s+Fecha:|\s+Clasificaci)/i);
  const hazardMatch = text.match(/Clasificaci[oó]n de la zona:\s*(.+?)(?=\s+Densidad de descarga:)/i);
  const densityMatch = text.match(/Densidad de descarga:\s*([\d.,]+)\s*mm\/min/i);
  const areaOpMatch = text.match(/[ÁA]rea de operaci[oó]n:\s*([\d.,]+)\s*m/i);
  const areaHeadMatch = text.match(/[ÁA]rea protegida media:\s*([\d.,]+)\s*m/i);
  const headTypeMatch = text.match(/Tipo de (?:rociador|pulverizador) calculado:\s*(.+?)(?=\s+Modelo Puesto|\s+N[º°] de )/i);
  const sysTypeMatch = text.match(/Tipo de sistema:\s*(.+?)(?=\s+Volumen|\s+Ecuaci[oó]n|\s+Datos del suministro)/i);
  const timeMatch = text.match(/Tiempo m[ií]nimo de suministro de agua:\s*([\d.,]+)\s*min/i);

  const projectName = nameMatch ? nameMatch[1].trim() : fallbackName.replace(/\.pdf$/i, '');
  const location = locMatch ? locMatch[1].trim() : 'Planta Industrial';
  const hazardClass = hazardMatch ? hazardMatch[1].trim() : 'Riesgo Industrial UNE-EN 12845';
  const designDensity = densityMatch ? parseFloat(densityMatch[1].replace(',', '.')) : 10.0;
  const areaOp = areaOpMatch ? parseFloat(areaOpMatch[1].replace(',', '.')) : 180.0;
  const areaPerHead = areaHeadMatch ? parseFloat(areaHeadMatch[1].replace(',', '.')) : 9.0;
  const supplyTimeMin = timeMatch ? parseFloat(timeMatch[1].replace(',', '.')) : 90;

  // Detect K-factor, bulb temp & deluge/sprinkler mode
  const headDesc = headTypeMatch ? headTypeMatch[1].trim() : '';
  const kMatch = headDesc.match(/k\s*[-=:]?\s*([\d.,]+)/i);
  let defaultK = kMatch ? parseFloat(kMatch[1].replace(',', '.')) : 80;
  const tempMatch = headDesc.match(/(?:Temp|T)\s*[:=]?\s*(\d{2,3})\s*[º°]/i);
  const defaultBulbTemp = tempMatch ? parseInt(tempMatch[1], 10) : 68;

  const isDeluge = /abierto|diluvio|pulverizador/i.test(headDesc) || /diluvio/i.test(text);
  const isDry = !isDeluge && /seco/i.test(sysTypeMatch ? sysTypeMatch[1] : '');
  const systemType = isDeluge ? 'deluge' : (isDry ? 'dry' : 'wet');
  const isGalvanized = /acero\s+galvanizado/i.test(text);
  const orientation = /montante/i.test(headDesc) ? 'upright' : (isDeluge ? 'spray_160' : 'pendent');

  // Extract Memoria Técnica Justificativa metadata when present alongside CYPE annex
  const titularMatch = text.match(/TITULAR\s+([A-ZÁÉÍÓÚÑ0-9 .,()/-]{4,95}?)(?=\s+CIF|\s+EMPLAZAMIENTO)/);
  const reportForMatch = text.match(/REPORT FOR\s+([^\n]{4,70}?)(?=\s+PROJECT)/i);
  const autorMatch = text.match(/AUTOR\s+([A-Za-zÁÉÍÓÚáéíóúñÑ .]{4,45}?)(?=\s+FECHA)/);
  const tankVolMatch = text.match(/(\d{2,4})\s*m³\s*totales/i);
  const clientName = titularMatch ? titularMatch[1].trim() : 'Proyecto Importado Memoria + CYPE';
  const reportForName = reportForMatch ? `${reportForMatch[1].trim()} · ${clientName}` : clientName;
  const authorName = autorMatch ? `${autorMatch[1].trim()} · ` : 'Estudio de Ingeniería PCI';
  const parsedTankVol = tankVolMatch ? parseInt(tankVolMatch[1], 10) : null;

  // Split into calculation sections if multiple hypotheses exist in the PDF
  const sectionSplits = text.split(/(?=\b\d+\.\s*PROYECTO\b|\b\d+\.\d*\.?\s*C[ÁA]LCULO HIDR[ÁA]ULICO\b)/i);
  const sections = sectionSplits.filter(s => /Tuber[ií]as/i.test(s) && /DN\s*\d+\s*mm/i.test(s));
  const workSections = sections.length > 0 ? sections : [text];

  const allNodeRecords = []; // { secIdx, id, z, kind, p, q }
  const allPipeRecords = []; // { secIdx, u, v, z1, z2, dn, len, q, vel, p1, p2, kLoss, cFactor }
  const sectionBenchmarks = [];

  // Regex for Node rows: "134 0.00 Grupo de Presión 5.03 5995.4" or "12 2.44 Pulverizador 4.05 80.5"
  const nodeRx = /\b(\d+)\s+(-?\d+\.\d+)\s+(Grupo de Presi[oó]n|Grupo Contraincendios|Abastecimiento|Rociador|Pulverizador|Boquilla|BIE)\s+(\d+\.\d+)\s+(\d+\.\d+)/gi;
  // Regex for Pipe rows: "14 19 -0.17 -0.17 DN 100 mm 0.60 1274.3 2.36 4.56 4.56 0.0000 120"
  const pipeRx = /\b(\d+)\s+(\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+DN\s*(\d+)\s*mm\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d{2,3})\b/gi;

  workSections.forEach((secText, idx) => {
    const secTitleMatch = secText.match(/PROYECTO\s*\(([^)]+)\)/i);
    const secName = secTitleMatch ? secTitleMatch[1].trim() : `Hipótesis CYPE ${idx + 1}`;

    const secNodes = [];
    let nm;
    nodeRx.lastIndex = 0;
    while ((nm = nodeRx.exec(secText)) !== null) {
      secNodes.push({
        secIdx: idx,
        id: nm[1],
        z: parseFloat(nm[2]),
        kind: nm[3],
        p: parseFloat(nm[4]),
        q: parseFloat(nm[5])
      });
    }

    const secPipes = [];
    let pm;
    pipeRx.lastIndex = 0;
    while ((pm = pipeRx.exec(secText)) !== null) {
      secPipes.push({
        secIdx: idx,
        u: pm[1],
        v: pm[2],
        z1: parseFloat(pm[3]),
        z2: parseFloat(pm[4]),
        dn: parseInt(pm[5], 10),
        len: parseFloat(pm[6]),
        q: parseFloat(pm[7]),
        vel: parseFloat(pm[8]),
        p1: parseFloat(pm[9]),
        p2: parseFloat(pm[10]),
        kLoss: parseFloat(pm[11]),
        cFactor: parseInt(pm[12], 10)
      });
    }

    if (secPipes.length > 0) {
      allNodeRecords.push(...secNodes);
      allPipeRecords.push(...secPipes);
      sectionBenchmarks.push({ secIdx: idx, secName, secNodes, secPipes });
    }
  });

  if (allPipeRecords.length === 0) {
    throw new Error(
      'No se encontraron tablas vectoriales de Tuberías ("DN XX mm") en este PDF. ' +
      'Asegúrate de subir un PDF generado directamente por CYPE Fire Hydraulic Systems con texto seleccionable (no escaneado como imagen).'
    );
  }

  // Use section 0 pipes as canonical physical pipe list (handling duplicate leaf emitter IDs like '12')
  const basePipes = sectionBenchmarks[0].secPipes;
  const emitterRawIds = new Set();
  let supplyId = null;

  for (const nr of allNodeRecords) {
    if (/Grupo|Abastecimiento/i.test(nr.kind)) {
      supplyId = nr.id;
    } else {
      emitterRawIds.add(nr.id);
    }
  }

  // Check out-degree & in-degree of every node in basePipes
  const outDeg = new Map();
  const inPipes = new Map();
  for (const pr of basePipes) {
    outDeg.set(pr.u, (outDeg.get(pr.u) || 0) + 1);
    if (!inPipes.has(pr.v)) inPipes.set(pr.v, []);
    inPipes.get(pr.v).push(pr);
  }

  if (!supplyId) {
    // Supply node is the source with in-degree 0 and highest flow
    let bestQ = -1;
    for (const pr of basePipes) {
      if (!inPipes.has(pr.u) && pr.q > bestQ) {
        bestQ = pr.q;
        supplyId = pr.u;
      }
    }
    if (!supplyId) supplyId = basePipes[0].u;
  }

  // Detect any leaf emitter ID shared by multiple small terminal drops (e.g. Camiones node '12')
  const splitLeafCounters = new Map();
  const nodesMap = new Map();
  const pipes = [];

  // Calibrate effective Hazen-Williams C from active zero-kLoss pipes in CYPE report
  const cSamples = [];
  for (const pr of allPipeRecords) {
    if (pr.q > 50 && pr.kLoss === 0 && pr.len >= 1.5) {
      const dzBar = BAR_PER_METER * (pr.z2 - pr.z1);
      const dpFric = (pr.p1 - pr.p2) - dzBar;
      if (dpFric > 0.015) {
        const dMm = getInternalDiameterMm(pr.dn);
        const c185 = (6.05e5 * pr.len * Math.pow(pr.q, 1.85)) / (dpFric * Math.pow(dMm, 4.87));
        if (c185 > 1000) {
          const cEst = Math.pow(c185, 1 / 1.85);
          if (cEst >= 80 && cEst <= 165) cSamples.push(cEst);
        }
      }
    }
  }
  const calibratedCEff = cSamples.length > 0
    ? cSamples.sort((a, b) => a - b)[Math.floor(cSamples.length / 2)]
    : 120;

  // Calibrate exact K-factor per active emitter from Q / sqrt(P)
  const nodeCalibratedK = new Map();
  const nodeRefPQ = new Map();
  for (const nr of allNodeRecords) {
    if (!/Grupo|Abastecimiento/i.test(nr.kind) && nr.p > 0.1 && nr.q > 1) {
      const kCalc = nr.q / Math.sqrt(nr.p);
      nodeCalibratedK.set(nr.id, kCalc);
      nodeRefPQ.set(nr.id, { p: nr.p, q: nr.q });
    }
  }
  if (nodeCalibratedK.size > 0 && !kMatch) {
    defaultK = Array.from(nodeCalibratedK.values())[0];
  }

  function ensureNode(id, z, labelOverride = null) {
    const sid = String(id);
    if (!nodesMap.has(sid)) {
      const rawId = labelOverride || sid;
      const isSup = sid === String(supplyId);
      const isLeaf = (outDeg.get(rawId) || 0) === 0 && !isSup;
      const isEmit = emitterRawIds.has(rawId) || (isLeaf && z > 1.2);
      const kVal = nodeCalibratedK.get(rawId) || defaultK;
      const pq = nodeRefPQ.get(rawId);
      nodesMap.set(sid, {
        id: sid,
        label: rawId,
        x: 0,
        y: 0,
        z,
        type: isSup ? 'supply' : (isEmit ? (isDeluge ? 'nozzle' : 'sprinkler') : 'junction'),
        isEmitter: isEmit,
        sector: 'main',
        kFactor: isEmit ? kVal : 0,
        bulbTempC: defaultBulbTemp,
        rti: isDeluge ? 55 : 95,
        orientation,
        areaM2: areaPerHead,
        cypeRefPressureBar: pq ? pq.p : null,
        cypeRefFlowLpm: pq ? pq.q : null
      });
    }
    return nodesMap.get(sid);
  }

  basePipes.forEach((pr, idx) => {
    const uId = String(pr.u);
    let vId = String(pr.v);
    const incomingToV = inPipes.get(vId) || [];
    const isTerminalDuplicate =
      emitterRawIds.has(vId) &&
      (outDeg.get(vId) || 0) === 0 &&
      incomingToV.length > 1 &&
      pr.dn <= 40;

    let vLabel = vId;
    if (isTerminalDuplicate) {
      const cnt = (splitLeafCounters.get(vId) || 0) + 1;
      splitLeafCounters.set(vId, cnt);
      vId = `${vId}_${String.fromCharCode(64 + cnt)}`;
    }

    ensureNode(uId, pr.z1);
    const vNode = ensureNode(vId, pr.z2, vLabel);
    if (isTerminalDuplicate && pr.q > 1 && pr.p2 > 0.1) {
      vNode.kFactor = pr.q / Math.sqrt(pr.p2);
      vNode.cypeRefPressureBar = pr.p2;
      vNode.cypeRefFlowLpm = pr.q;
    }

    pipes.push({
      id: `IMP_${idx + 1}`,
      u: uId,
      v: vId,
      dn: pr.dn,
      lengthM: pr.len,
      kLoss: pr.kLoss,
      cFactor: pr.cFactor || 120,
      cEff: calibratedCEff,
      isRiser: Math.abs(pr.z2 - pr.z1) > 0.6 * pr.len,
      role: pr.dn >= 65 ? 'main' : 'branch'
    });
  });

  // Reconstruct 3D topological coordinates (X, Y, Z) automatically!
  reconstruct3DCoordinates(nodesMap, pipes, String(supplyId));

  // Build CYPE benchmarks from each section
  const cypeBenchmarks = [];
  let maxSupplyFlow = 1500;
  let refSupplyBar = 5.5;

  sectionBenchmarks.forEach((sb, idx) => {
    const supRec = sb.secNodes.find(n => /Grupo|Abastecimiento/i.test(n.kind));
    const openSet = new Set();
    let worst = null;

    // Find all emitters with flow > 0.5 L/min in this section's pipes or nodes
    for (const n of nodesMap.values()) {
      if (!n.isEmitter) continue;
      const matchNode = sb.secNodes.find(sn => sn.id === n.label && sn.q > 0.5);
      if (matchNode) {
        openSet.add(n.id);
        if (!worst || matchNode.p < worst.p) {
          worst = { id: n.id, label: n.label, p: matchNode.p };
        }
      }
    }
    if (supRec && supRec.q > 10) {
      if (supRec.q > maxSupplyFlow) {
        maxSupplyFlow = supRec.q;
        refSupplyBar = supRec.p;
      }
      cypeBenchmarks.push({
        id: `cype_sec_${idx + 1}`,
        name: `Hipótesis CYPE — ${sb.secName} (${openSet.size} uds.)`,
        openIds: Array.from(openSet),
        expectedFlowLpm: supRec.q,
        expectedSupplyBar: supRec.p,
        expectedWorstId: worst ? worst.label : '--',
        expectedWorstBar: worst ? worst.p : 0,
        targetDensityMmMin: designDensity
      });
    }
  });

  // Compute bounding box for automatic 3D building & fire zones
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxZ = 3.5;
  for (const n of nodesMap.values()) {
    if (n.x < minX) minX = n.x;
    if (n.x > maxX) maxX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.y > maxY) maxY = n.y;
    if (n.z > maxZ) maxZ = n.z;
  }
  const lengthX = Math.max(8, maxX - minX + 2.0);
  const widthY = Math.max(6, maxY - minY + 2.0);

  // Pick 3 representative fire zones (unfavorable, favorable, center)
  const emitters = Array.from(nodesMap.values()).filter(n => n.isEmitter);
  const supNode = nodesMap.get(String(supplyId));
  emitters.sort((a, b) => {
    const da = Math.hypot(a.x - supNode.x, a.y - supNode.y);
    const db = Math.hypot(b.x - supNode.x, b.y - supNode.y);
    return db - da;
  });
  const farHead = emitters[0] || supNode;
  const nearHead = emitters[emitters.length - 1] || supNode;
  const midHead = emitters[Math.floor(emitters.length / 2)] || supNode;

  return {
    id: 'cype_imported_' + Date.now(),
    name: `CYPE — ${projectName}`,
    client: clientName,
    reportFor: reportForName,
    location,
    author: authorName,
    systemType,
    pipeFinish: isGalvanized ? 'galvanized' : 'ral3000',
    hazardClass,
    designDensityMmMin: designDensity,
    areaOperationM2: areaOp,
    areaPerHeadM2: areaPerHead,
    minHeadPressureBar: isDeluge ? 1.40 : 0.35,
    supplyTimeMin,
    sceneTemplate: 'auto_warehouse',
    hasRacks: /almac|extra|estanter|inflamab/i.test(hazardClass + ' ' + projectName),
    memoriaSummary: {
      docTitle: `Documento Importado: ${fallbackName}`,
      normativa: isDeluge ? 'RIPCI (RD 513/2017) · RSCIEI (RD 164/2025) · UNE 23501–23507' : 'RIPCI (RD 513/2017) · RSCIEI (RD 164/2025) · UNE-EN 12845',
      superficieYConstruccion: `Área de operación: ${areaOp.toFixed(1)} m² · Emplazamiento: ${location}`,
      cargaFuego: `${hazardClass} · Densidad diseño: ${designDensity.toFixed(1)} mm/min`,
      emisores: headDesc || `${emitters.length} emisores K=${defaultK.toFixed(1)} (${defaultBulbTemp} ºC)`,
      alturasAlmacenamiento: `Cota máxima red: ${maxZ.toFixed(2)} m · Tubería ${isGalvanized ? 'Acero Galvanizado' : 'Acero RAL 3000'}`,
      elementosAuxiliares: `Topología reconstruida en 3D: ${nodesMap.size} nudos y ${pipes.length} conducciones CYPE`,
      abastecimiento: `Demanda máx. CYPE: ${maxSupplyFlow.toFixed(1)} L/min @ ${refSupplyBar.toFixed(2)} bar · Autonomía ${supplyTimeMin} min`
    },
    dimensions: {
      lengthX,
      widthY,
      eaveZ: Math.max(3.2, maxZ + 0.35),
      ridgeZ: Math.max(3.6, maxZ + 0.65)
    },
    detectors: isDeluge ? [
      { id: 'DET-Z1A', zone: 'Z1', x: farHead.x,  y: farHead.y,  z: Math.max(2.2, maxZ - 0.15), tripTempC: 88, tempC: 20, tripped: false },
      { id: 'DET-Z2A', zone: 'Z2', x: midHead.x,  y: midHead.y,  z: Math.max(2.2, maxZ - 0.15), tripTempC: 88, tempC: 20, tripped: false },
      { id: 'DET-Z1B', zone: 'Z1', x: nearHead.x, y: nearHead.y, z: Math.max(2.2, maxZ - 0.15), tripTempC: 88, tempC: 20, tripped: false },
      { id: 'DET-Z2B', zone: 'Z2', x: 0.5 * (farHead.x + midHead.x), y: 0.5 * (farHead.y + midHead.y), z: Math.max(2.2, maxZ - 0.15), tripTempC: 88, tempC: 20, tripped: false }
    ] : [],
    pumpDefault: {
      modelName: 'Grupo PCI Calibrado s/ Curva CYPE',
      shutoffBar: Math.max(refSupplyBar + 1.8, Math.round((refSupplyBar * 1.32) * 10) / 10),
      ratedFlowLpm: maxSupplyFlow,
      ratedPressureBar: refSupplyBar,
      tankVolumeM3: parsedTankVol || Math.ceil((maxSupplyFlow * supplyTimeMin) / 1000 / 50) * 50 || 300
    },
    fireZones: [
      { id: 'imp_unfav', name: `Zona Desfavorable (Bajo #${farHead.label})`, x: farHead.x, y: farHead.y, z: 0, sector: 'main', alphaKwS2: 0.085 },
      { id: 'imp_mid',   name: `Zona Central de Nave (Bajo #${midHead.label})`, x: midHead.x, y: midHead.y, z: 0, sector: 'main', alphaKwS2: 0.075 },
      { id: 'imp_fav',   name: `Zona Favorable Próxima a Acometida (#${nearHead.label})`, x: nearHead.x, y: nearHead.y, z: 0, sector: 'main', alphaKwS2: 0.065 }
    ],
    cypeBenchmarks,
    network: {
      supplyNodeId: String(supplyId),
      areaPerHeadM2: areaPerHead,
      nodes: Array.from(nodesMap.values()),
      pipes
    }
  };
}

/**
 * Reconstruct clean orthogonal 3D coordinates (x, y, z) from pipe lengths, diameters,
 * elevations z, and fitting loss coefficients (elbows/tees).
 */
function reconstruct3DCoordinates(nodesMap, pipes, supplyId) {
  const adj = new Map();
  for (const id of nodesMap.keys()) adj.set(id, []);
  for (const p of pipes) {
    const nU = nodesMap.get(p.u);
    const nV = nodesMap.get(p.v);
    const dz = nV.z - nU.z;
    const horiz = Math.sqrt(Math.max(0, p.lengthM * p.lengthM - dz * dz));
    adj.get(p.u).push({ to: p.v, pipe: p, horiz, forward: true });
    adj.get(p.v).push({ to: p.u, pipe: p, horiz, forward: false });
  }

  // Sort neighbors by largest DN first so main headers lay out cleanly before branches
  for (const list of adj.values()) {
    list.sort((a, b) => b.pipe.dn - a.pipe.dn || b.horiz - a.horiz);
  }

  const placed = new Set([supplyId]);
  const sup = nodesMap.get(supplyId);
  sup.x = 0;
  sup.y = 0;

  // Direction state at each node: [dx, dy] unit vector
  const nodeDir = new Map([[supplyId, [1, 0]]]);
  const queue = [supplyId];

  while (queue.length > 0) {
    const currId = queue.shift();
    const curr = nodesMap.get(currId);
    const [cdx, cdy] = nodeDir.get(currId) || [1, 0];
    const neighbors = adj.get(currId) || [];

    let straightUsed = false;
    let branchToggle = 1;

    for (const edge of neighbors) {
      if (placed.has(edge.to)) continue;
      const next = nodesMap.get(edge.to);
      const h = edge.horiz;

      if (h < 0.04) {
        // Pure vertical riser or drop
        next.x = curr.x;
        next.y = curr.y;
        nodeDir.set(edge.to, [cdx, cdy]);
      } else {
        let ndx = cdx, ndy = cdy;
        const isBranchDrop = edge.pipe.dn <= 50 && neighbors.some(nb => nb.pipe.dn > edge.pipe.dn);
        const isTurn = edge.pipe.kLoss >= 0.75 && edge.horiz > 1.2;

        if (isBranchDrop) {
          // Branch line tees orthogonally inward (+Y if near Y=0, -Y if at far collector)
          if (Math.abs(cdx) > 0.5) {
            ndx = 0;
            ndy = curr.y > 6.0 ? -1 : 1;
          } else {
            ndx = curr.x > 6.0 ? -1 : 1;
            ndy = 0;
          }
        } else if (!straightUsed && !isTurn) {
          straightUsed = true;
        } else {
          // Turn 90 deg (prefer +Y first to form clean rectangular rings)
          if (Math.abs(cdx) > 0.5) {
            ndx = 0;
            ndy = curr.y > 8.0 ? -1 : 1;
          } else {
            ndx = curr.x > 8.0 ? -1 : (branchToggle > 0 ? 1 : -1);
            ndy = 0;
            branchToggle *= -1;
          }
        }

        next.x = curr.x + ndx * h;
        next.y = curr.y + ndy * h;
        nodeDir.set(edge.to, [ndx, ndy]);
      }

      placed.add(edge.to);
      queue.push(edge.to);
    }
  }

  // Gentle distance relaxation on horizontal pipes to close hydraulic loops cleanly
  const freeIds = Array.from(nodesMap.keys()).filter(id => id !== supplyId);
  for (let iter = 0; iter < 35; iter++) {
    for (const p of pipes) {
      const a = nodesMap.get(p.u);
      const b = nodesMap.get(p.v);
      const dz = b.z - a.z;
      const targetH = Math.sqrt(Math.max(0, p.lengthM * p.lengthM - dz * dz));
      if (targetH < 0.05) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1e-4;
      const err = (dist - targetH) / dist;
      const w = 0.18;
      if (p.u !== supplyId) { a.x += w * err * dx; a.y += w * err * dy; }
      if (p.v !== supplyId) { b.x -= w * err * dx; b.y -= w * err * dy; }
    }
    // Keep risers vertical!
    for (const p of pipes) {
      const a = nodesMap.get(p.u);
      const b = nodesMap.get(p.v);
      const dz = Math.abs(b.z - a.z);
      const targetH = Math.sqrt(Math.max(0, p.lengthM * p.lengthM - dz * dz));
      if (targetH < 0.05 && dz > 0.15) {
        if (p.u === supplyId) { b.x = a.x; b.y = a.y; }
        else { const mx = 0.5 * (a.x + b.x), my = 0.5 * (a.y + b.y); a.x = mx; b.x = mx; a.y = my; b.y = my; }
      }
    }
  }

  // Shift bounding box so network starts cleanly at (1.0, 1.0)
  let minX = Infinity, minY = Infinity;
  for (const id of freeIds) {
    const n = nodesMap.get(id);
    if (n.x < minX) minX = n.x;
    if (n.y < minY) minY = n.y;
  }
  if (isFinite(minX) && isFinite(minY)) {
    const sx = 1.0 - minX;
    const sy = 1.0 - minY;
    for (const n of nodesMap.values()) {
      n.x = Math.round((n.x + sx) * 100) / 100;
      n.y = Math.round((n.y + sy) * 100) / 100;
    }
  }
}
