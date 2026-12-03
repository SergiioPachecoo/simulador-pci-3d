// ============================================================================
// ASISTENTE DE DISEÑO PCI DESDE CERO (ESTUDIOS PREVIOS Y OFERTAS EN 30 SEGUNDOS)
// Diseña automáticamente la red 3D completa (anillo/colector + ramales + rociadores/boquillas,
// In-Rack si la Tabla 4 UNE-EN 12845 lo exige, BIEs, Hidrantes, Grupo UNE 23500 y Aljibe)
// sin necesitar archivos CYPE ni planos DXF previos.
// ============================================================================

import { consultarTabla4SoloTecho } from './normativa/une-en-12845-tablas.js';

/**
 * Precalcula en tiempo real los parámetros normativos y de diseño mientras el usuario
 * rellena el formulario «Crear Proyecto desde Cero»
 */
export function previewFromScratchNormativeDesign(cfg) {
  const lengthX = Math.max(8, Number(cfg.lengthX) || 40);
  const widthY = Math.max(6, Number(cfg.widthY) || 22);
  const eaveZ = Math.max(3.2, Number(cfg.eaveZ) || 8.5);
  const ridgeZ = Math.max(eaveZ, Number(cfg.ridgeZ) || (eaveZ + 1.4));
  const areaFloorM2 = Math.round(lengthX * widthY);
  const slopePct = widthY > 0 ? (((ridgeZ - eaveZ) / (widthY * 0.5)) * 100) : 0;

  const sys = cfg.systemType || 'wet'; // 'wet' | 'dry' | 'esfr' | 'deluge' | 'foam'
  const stType = cfg.storageType || 'ST4'; // 'RO2' | 'RO3' | 'ST1' | 'ST4'
  const cat = cfg.category || 'II'; // 'I' | 'II' | 'III' | 'IV' | 'APQ'
  const storH = Math.max(1.2, Math.min(eaveZ - 0.6, Number(cfg.storageHeightM) || 5.2));

  let densityMmMin = 10.0;
  let areaOpM2 = 260;
  let requiresInRack = false;
  let kFactor = 80;
  let bulbTempC = 68;
  let rti = 95;
  let supplyTimeMin = 90;
  let minHeadBar = 0.35;
  let normaNote = '';

  if (sys === 'deluge' || sys === 'foam') {
    densityMmMin = sys === 'foam' ? 6.5 : (cat === 'APQ' ? 20.0 : 12.2);
    areaOpM2 = Math.min(areaFloorM2, sys === 'foam' ? 240 : Math.min(180, areaFloorM2));
    kFactor = densityMmMin >= 15 ? 40 : 33.1;
    minHeadBar = 1.40;
    supplyTimeMin = cat === 'APQ' ? 90 : 60;
    normaNote = sys === 'foam'
      ? `Agua-Espuma baja expansión (${densityMmMin} mm/min) s/ RIPCI / ITC MIE APQ-10.`
      : `Agua pulverizada diluvio (${densityMmMin} mm/min, v ≤ 8 m/s) s/ UNE 23503 apdo. 5.2 y APQ-1.`;
  } else if (sys === 'esfr') {
    densityMmMin = 32.0; // equivalente 12 rociadores ESFR K=200 a 3.5 bar
    areaOpM2 = 90;
    kFactor = 202;
    bulbTempC = 74;
    rti = 28;
    minHeadBar = 3.50;
    supplyTimeMin = 60;
    if (slopePct > 17.0) {
      normaNote = `⚠ Cubierta con pendiente ${slopePct.toFixed(1)}% > 17% (Anexo P.8.1 UNE-EN 12845): ESFR exigiría falso techo horizontal o pasar a rociadores estándar + In-Rack.`;
    } else {
      normaNote = `Supresión temprana ESFR K=202 (12 rociadores a ≥ 3,5 bar, 60 min) s/ Anexo P UNE-EN 12845.`;
    }
  } else if (stType === 'RO2' || stType === 'RO3') {
    densityMmMin = 5.0;
    areaOpM2 = stType === 'RO2' ? 144 : 216;
    if (sys === 'dry') areaOpM2 = Math.round(areaOpM2 * 1.25);
    kFactor = 80;
    bulbTempC = 68;
    supplyTimeMin = 60;
    minHeadBar = 0.35;
    normaNote = `Riesgo Ordinario ${stType}: 5,0 mm/min sobre ${areaOpM2} m² (${sys === 'dry' ? '+25% tubería seca' : 'red húmeda'}), 60 min s/ UNE-EN 12845 Tabla 3.`;
  } else {
    // Consulta determinista a la Tabla 4 real de UNE-EN 12845!
    const effCat = cat === 'APQ' ? 'IV' : cat;
    const candidateDensities = [7.5, 10.0, 12.5, 15.0, 17.5, 20.0, 22.5, 25.0, 27.5, 30.0];
    let found = null;
    for (const d of candidateDensities) {
      const check = consultarTabla4SoloTecho ? consultarTabla4SoloTecho(stType, effCat, storH, d) : null;
      if (check && check.cumpleSoloTecho) {
        found = { density: d, areaOp: check.areaOperacion_m2 || (d >= 17.5 ? 300 : 260) };
        break;
      }
    }
    if (found && cat !== 'APQ') {
      densityMmMin = found.density;
      areaOpM2 = sys === 'dry' ? Math.round(found.areaOp * 1.25) : found.areaOp;
      requiresInRack = false;
      normaNote = `Cumple solo techo s/ Tabla 4 UNE-EN 12845 (${stType} Cat. ${effCat} hasta ${storH.toFixed(1)} m -> ${densityMmMin.toFixed(1)} mm/min en ${areaOpM2} m²).`;
    } else {
      // Supera límite de Tabla 4 solo en techo -> Activa automáticamente niveles In-Rack!
      densityMmMin = effCat === 'IV' ? 15.0 : 12.5;
      areaOpM2 = 260;
      requiresInRack = true;
      normaNote = `Altura ${storH.toFixed(1)} m en ${stType} Cat. ${cat} supera el tope solo-techo de Tabla 4: se añaden automáticamente rociadores intermedios In-Rack (K=80 QR, 68 °C) s/ apdo. 14.3 UNE-EN 12845.`;
    }
    kFactor = densityMmMin >= 12.5 ? 115 : 80;
    bulbTempC = 79;
    supplyTimeMin = 90;
    minHeadBar = stType.startsWith('ST') ? 0.50 : 0.35;
  }

  // Caudal teórico + margen hidráulico malla (18%) + In-Rack si aplica
  const baseFlowLpm = densityMmMin * areaOpM2;
  const inRackFlowLpm = requiresInRack ? 360 : 0;
  const ratedFlowLpm = Math.ceil(((baseFlowLpm * 1.18) + inRackFlowLpm) / 50) * 50;
  const ratedPressureBar = sys === 'esfr' ? 5.8 : (densityMmMin >= 17.5 ? 6.8 : 5.4);
  const shutoffBar = Number((ratedPressureBar * 1.32).toFixed(2));
  const hydSimultLpm = areaFloorM2 >= 1000 ? 500 : 0; // 50% hidrantes apoyo
  const tankVolumeM3 = Math.ceil(((ratedFlowLpm + hydSimultLpm) * supplyTimeMin) / 1000 / 25) * 25;

  // Colectores recomendados según caudal para mantener velocidad <= 5 m/s
  const mainDn = ratedFlowLpm > 4200 ? 150 : (ratedFlowLpm > 2200 ? 125 : (ratedFlowLpm > 1100 ? 100 : 80));
  const branchDn = kFactor >= 160 ? 65 : (kFactor >= 115 ? 50 : 40);

  return {
    lengthX, widthY, eaveZ, ridgeZ, areaFloorM2, slopePct,
    sys, stType, cat, storH,
    densityMmMin, areaOpM2, requiresInRack,
    kFactor, bulbTempC, rti, supplyTimeMin, minHeadBar,
    ratedFlowLpm, ratedPressureBar, shutoffBar, tankVolumeM3,
    mainDn, branchDn, normaNote
  };
}

/**
 * Construye el objeto completo de Proyecto 3D + Malla Hidráulica en Anillo + Estanterías + BIEs + Hidrantes
 */
export function buildProjectFromScratchConfig(cfg) {
  const spec = previewFromScratchNormativeDesign(cfg);
  const {
    lengthX, widthY, eaveZ, ridgeZ, areaFloorM2,
    sys, stType, cat, storH,
    densityMmMin, areaOpM2, requiresInRack,
    kFactor, bulbTempC, rti, supplyTimeMin, minHeadBar,
    ratedFlowLpm, ratedPressureBar, shutoffBar, tankVolumeM3,
    mainDn, branchDn, normaNote
  } = spec;

  const isDeluge = sys === 'deluge' || sys === 'foam';
  const spacingX = stType.startsWith('ST') || sys === 'esfr' ? 3.0 : 3.4;
  const spacingY = stType.startsWith('ST') || sys === 'esfr' ? 2.9 : 3.2;
  const marginX = 1.8;
  const marginY = 1.8;

  const cols = Math.max(2, Math.floor((lengthX - marginX * 2) / spacingX) + 1);
  const rows = Math.max(2, Math.floor((widthY - marginY * 2) / spacingY) + 1);
  const stepX = cols > 1 ? (lengthX - marginX * 2) / (cols - 1) : 3.0;
  const stepY = rows > 1 ? (widthY - marginY * 2) / (rows - 1) : 3.0;
  const areaPerHead = Number((stepX * stepY).toFixed(2));

  const roofAtY = (y) => {
    const halfW = Math.max(0.5, widthY * 0.5);
    const distCenter = Math.abs(y - halfW);
    return Number((ridgeZ - (distCenter / halfW) * (ridgeZ - eaveZ) - 0.28).toFixed(2));
  };

  const nodes = [];
  const pipes = [];
  let pipeSeq = 1;
  const addPipe = (u, v, dn, len, kLoss = 0.2, role = 'branch', isRiser = false) => {
    pipes.push({
      id: `P_${pipeSeq++}`,
      u: String(u),
      v: String(v),
      dn,
      lengthM: Math.max(0.2, Number(len.toFixed(2))),
      kLoss,
      cFactor: sys === 'dry' || isDeluge ? 100 : 120,
      cEff: sys === 'dry' || isDeluge ? 105 : 120,
      role,
      isRiser
    });
  };

  // 1. Nudo de acometida / Sala de Bombas y montante al colector sur
  const supId = 'SUP_1';
  const supX = Number((lengthX * 0.75).toFixed(2));
  nodes.push({
    id: supId, label: `${supId} (Grupo PCI)`, x: supX, y: -3.2, z: 0.0,
    type: 'supply', isEmitter: false, sector: 'main', kFactor: 0
  });
  nodes.push({
    id: 'PC_1', label: `Puesto Control DN${mainDn}`, x: supX, y: 0.3, z: eaveZ - 0.5,
    type: 'junction', isEmitter: false, sector: 'main', kFactor: 0
  });
  addPipe(supId, 'PC_1', mainDn, 3.5 + (eaveZ - 0.5), 1.4, 'main', true);

  // 2. Anillo perimetral superior cerrado (Sur + Norte + 2 cierres laterales) para máxima eficiencia hidráulica
  const southHdrIds = [];
  const northHdrIds = [];
  for (let c = 0; c < cols; c++) {
    const x = Number((marginX + c * stepX).toFixed(2));
    const sId = `HS_${c + 1}`;
    const nId = `HN_${c + 1}`;
    southHdrIds.push(sId);
    northHdrIds.push(nId);
    nodes.push({ id: sId, label: sId, x, y: 0.6, z: eaveZ - 0.5, type: 'junction', isEmitter: false, sector: 'main', kFactor: 0 });
    nodes.push({ id: nId, label: nId, x, y: Number((widthY - 0.6).toFixed(2)), z: eaveZ - 0.5, type: 'junction', isEmitter: false, sector: 'main', kFactor: 0 });
    if (c > 0) {
      addPipe(southHdrIds[c - 1], sId, mainDn, stepX, 0.15, 'main');
      addPipe(northHdrIds[c - 1], nId, Math.max(80, mainDn - 25), stepX, 0.15, 'main');
    }
  }
  // Conectar montante al colector sur más cercano
  let closestCol = 0;
  let bestDx = Infinity;
  for (let c = 0; c < cols; c++) {
    const x = marginX + c * stepX;
    if (Math.abs(x - supX) < bestDx) { bestDx = Math.abs(x - supX); closestCol = c; }
  }
  addPipe('PC_1', southHdrIds[closestCol], mainDn, Math.max(0.5, bestDx), 0.6, 'main');
  // Cierres de anillo este y oeste
  addPipe(southHdrIds[0], northHdrIds[0], Math.max(80, mainDn - 25), widthY - 1.2, 0.8, 'submain');
  addPipe(southHdrIds[cols - 1], northHdrIds[cols - 1], Math.max(80, mainDn - 25), widthY - 1.2, 0.8, 'submain');

  // 3. Ramales transversales mallados entre Sur y Norte + Emisores en cubierta
  let headNum = 1;
  for (let c = 0; c < cols; c++) {
    let prevNode = southHdrIds[c];
    let prevY = 0.6;
    const x = Number((marginX + c * stepX).toFixed(2));
    for (let r = 0; r < rows; r++) {
      const y = Number((marginY + r * stepY).toFixed(2));
      const z = roofAtY(y);
      const hid = String(headNum++);
      nodes.push({
        id: hid,
        label: hid,
        x, y, z,
        type: isDeluge ? 'nozzle' : 'sprinkler',
        isEmitter: true,
        sector: 'main',
        kFactor,
        bulbTempC,
        rti,
        orientation: isDeluge ? 'spray_160' : (sys === 'esfr' ? 'pendent' : 'upright'),
        areaM2: areaPerHead
      });
      const dnBr = (r === 0 || r === rows - 1) ? branchDn : Math.max(32, branchDn - 10);
      addPipe(prevNode, hid, dnBr, Math.hypot(y - prevY, 0.25), r === 0 ? 0.6 : 0.12, 'branch');
      prevNode = hid;
      prevY = y;
    }
    addPipe(prevNode, northHdrIds[c], branchDn, Math.max(0.4, (widthY - 0.6) - prevY), 0.6, 'branch');
  }

  // 4. Si requiere In-Rack por Tabla 4 UNE-EN 12845, añadir nivel intermedio K=80 QR a mitad de estantería
  const hasRacks = stType.startsWith('ST') && cfg.hasRacks !== false;
  if (hasRacks && requiresInRack) {
    const zIr = Number((storH * 0.55).toFixed(2));
    let irSeq = 1;
    for (let zRow = 3.0; zRow < widthY - 2.5; zRow += 5.5) {
      let prevIr = southHdrIds[0];
      for (let xIr = 3.5; xIr < lengthX - 2.5; xIr += 3.0) {
        const irId = `IR_${irSeq++}`;
        nodes.push({
          id: irId,
          label: irId,
          x: Number(xIr.toFixed(2)),
          y: Number(zRow.toFixed(2)),
          z: zIr,
          type: 'sprinkler',
          isEmitter: true,
          sector: 'inrack',
          kFactor: 80,
          bulbTempC: 68,
          rti: 35,
          orientation: 'pendent',
          areaM2: 4.5
        });
        addPipe(prevIr, irId, 50, 3.2, 0.25, 'branch');
        prevIr = irId;
      }
    }
  }

  // 5. Dotación automática de BIEs perimetrales (radio 25 m) e Hidrantes exteriores (radio 40 m)
  const bies = [];
  const bieType = stType.startsWith('ST') || cat === 'APQ' ? 'BIE_45' : 'BIE_25';
  const stepBie = 28.0;
  let bIdx = 1;
  for (let xb = 6.0; xb < lengthX - 2.0; xb += stepBie) {
    bies.push({ id: `BIE_${bIdx++}`, label: `BIE-${bIdx - 1} (${bieType === 'BIE_45' ? 'Ø45' : 'Ø25'})`, type: bieType, x: Number(xb.toFixed(1)), y: 0.35, wall: 'south', hoseM: 25, jetM: 5 });
    bies.push({ id: `BIE_${bIdx++}`, label: `BIE-${bIdx - 1} (${bieType === 'BIE_45' ? 'Ø45' : 'Ø25'})`, type: bieType, x: Number(Math.min(lengthX - 3, xb + 8).toFixed(1)), y: Number((widthY - 0.35).toFixed(1)), wall: 'north', hoseM: 25, jetM: 5 });
  }
  if (bies.length === 0) {
    bies.push({ id: 'BIE_1', label: 'BIE-1 (Ø25)', type: 'BIE_25', x: 2.0, y: 0.35, wall: 'south', hoseM: 25, jetM: 5 });
  }

  const hydrants = [
    { id: 'HID_1', label: 'Hidrante Columna DN100 #1', dn: 100, x: 2.5, y: -5.5, radiusM: 40 },
    { id: 'HID_2', label: 'Hidrante Columna DN100 #2', dn: 100, x: Number((lengthX - 2.5).toFixed(1)), y: -5.5, radiusM: 40 }
  ];

  // 6. Plano vectorial técnico base automático (para que el botón Plano CAD Suelo funcione también desde cero)
  const cadSegs = [
    { x1: 0, y1: 0, x2: lengthX, y2: 0, layer: 'MUROS' },
    { x1: lengthX, y1: 0, x2: lengthX, y2: widthY, layer: 'MUROS' },
    { x1: lengthX, y1: widthY, x2: 0, y2: widthY, layer: 'MUROS' },
    { x1: 0, y1: widthY, x2: 0, y2: 0, layer: 'MUROS' }
  ];
  if (hasRacks) {
    for (let zr = 3.0; zr < widthY - 2.5; zr += 5.5) {
      cadSegs.push({ x1: 1.8, y1: zr - 0.8, x2: lengthX - 2.2, y2: zr - 0.8, layer: 'ESTANTERIAS' });
      cadSegs.push({ x1: 1.8, y1: zr + 0.8, x2: lengthX - 2.2, y2: zr + 0.8, layer: 'ESTANTERIAS' });
    }
  }

  const roofEmitters = nodes.filter(n => n.isEmitter && n.sector === 'main');
  const farHead = roofEmitters[0] || nodes[0];
  const midHead = roofEmitters[Math.floor(roofEmitters.length * 0.5)] || farHead;
  const numBenchHeads = isDeluge ? roofEmitters.length : Math.max(4, Math.min(roofEmitters.length, Math.ceil(areaOpM2 / areaPerHead)));
  const benchIds = isDeluge
    ? roofEmitters.map(e => e.id)
    : roofEmitters
        .slice()
        .sort((a, b) => Math.hypot(a.x - farHead.x, a.y - farHead.y) - Math.hypot(b.x - farHead.x, b.y - farHead.y))
        .slice(0, numBenchHeads)
        .map(e => e.id);

  const sysNames = {
    wet: 'Rociadores Automáticos (Red Húmeda)',
    dry: 'Rociadores Automáticos (Tubería Seca)',
    esfr: 'Rociadores Supresión Temprana ESFR',
    deluge: 'Sistema Fijo de Agua Pulverizada (Diluvio)',
    foam: 'Sistema Fijo de Agua-Espuma Baja Expansión'
  };

  const titleClean = (cfg.projectName || `Nave Industrial ${lengthX}×${widthY} m`).trim();

  return {
    id: 'scratch_' + Date.now().toString(36),
    name: titleClean,
    client: (cfg.clientName || 'Propiedad Industrial').trim(),
    reportFor: (cfg.clientName || 'Propiedad Industrial').trim(),
    location: (cfg.location || 'Polígono Industrial').trim(),
    author: 'Estudio de Ingeniería de Protección Contra Incendios',
    systemType: isDeluge ? 'deluge' : (sys === 'dry' ? 'dry' : 'wet'),
    pipeFinish: isDeluge || sys === 'dry' ? 'galvanized' : 'ral3000',
    hazardClass: stType.startsWith('RO') ? `UNE-EN 12845 ${stType}` : `UNE-EN 12845 ${stType} Cat. ${cat}`,
    designDensityMmMin: densityMmMin,
    areaOperationM2: areaOpM2,
    areaPerHeadM2: areaPerHead,
    minHeadPressureBar: minHeadBar,
    supplyTimeMin,
    sceneTemplate: 'auto_warehouse',
    hasRacks,
    inRackInstalled: requiresInRack,
    valveSupervised: true,
    apqSegregated: cat !== 'APQ',
    bies,
    hydrants,
    cadVectorPlan: { lengthX, widthY, segs: cadSegs },
    storageConfig: {
      type: stType.startsWith('ST') ? stType : 'ST1',
      category: cat === 'APQ' ? 'IV' : cat,
      heightM: storH
    },
    memoriaSummary: {
      docTitle: `Estudio y Diseño PCI — ${titleClean} (${sysNames[sys] || sysNames.wet})`,
      normativa: 'RD 513/2017 (RIPCI) · RD 164/2025 (RSCIEI) · UNE-EN 12845 · UNE 23500',
      superficieYConstruccion: `Planta de ${lengthX} × ${widthY} m (${areaFloorM2} m²) · Alero ${eaveZ} m / Cumbrera ${ridgeZ} m (pendiente ${spec.slopePct.toFixed(1)}%)`,
      cargaFuego: `${stType} Categoría ${cat} (h_alm = ${storH.toFixed(1)} m) · Densidad diseño ${densityMmMin.toFixed(1)} mm/min en ${areaOpM2} m²`,
      emisores: `${roofEmitters.length} emisores en cubierta K=${kFactor} (${bulbTempC} °C)${requiresInRack ? ' + red intermedia In-Rack K=80 QR' : ''}`,
      alturasAlmacenamiento: normaNote,
      elementosAuxiliares: `Puesto de control DN ${mainDn} supervisado, ${bies.length} BIEs (${bieType === 'BIE_45' ? 'Ø45 mm' : 'Ø25 mm'}) y ${hydrants.length} Hidrantes DN 100`,
      abastecimiento: `Grupo de bombeo UNE 23500 (${ratedFlowLpm} L/min @ ${ratedPressureBar} bar) + Reserva PCI ${tankVolumeM3} m³ (${supplyTimeMin} min)`
    },
    dimensions: { lengthX, widthY, eaveZ, ridgeZ },
    detectors: isDeluge ? [
      { id: 'D_Z1_1', zone: 'Z1', x: lengthX * 0.35, y: widthY * 0.4, z: eaveZ - 0.4, tempTripC: 78 },
      { id: 'D_Z2_1', zone: 'Z2', x: lengthX * 0.65, y: widthY * 0.6, z: eaveZ - 0.4, tempTripC: 78 }
    ] : [],
    pumpDefault: {
      modelName: `Grupo PCI UNE 23500 (${ratedFlowLpm} L/min @ ${ratedPressureBar} bar)`,
      shutoffBar,
      ratedFlowLpm,
      ratedPressureBar,
      tankVolumeM3
    },
    fireZones: [
      { id: 'fz_remote', name: `Zona Desfavorable Remota (#${farHead.label})`, x: farHead.x, y: farHead.y, z: 0, sector: 'main', alphaKwS2: cat === 'IV' || cat === 'APQ' ? 0.14 : 0.085 },
      { id: 'fz_center', name: `Zona Central (#${midHead.label})`, x: midHead.x, y: midHead.y, z: 0, sector: 'main', alphaKwS2: 0.075 }
    ],
    cypeBenchmarks: [
      {
        id: 'bench_design_1',
        name: `Área de Operación Reglamentaria (${benchIds.length} emisores · ${areaOpM2} m²)`,
        openIds: benchIds,
        expectedFlowLpm: ratedFlowLpm,
        expectedSupplyBar: ratedPressureBar,
        expectedWorstId: farHead.label,
        expectedWorstBar: minHeadBar,
        targetDensityMmMin: densityMmMin
      }
    ],
    network: {
      supplyNodeId: supId,
      areaPerHeadM2: areaPerHead,
      nodes,
      pipes
    }
  };
}
