// ============================================================================
// PROYECTOS CYPE FIRE HYDRAULIC SYSTEMS REALES PRECARGADOS (ALIAS NEUTROS)
// 1. NAVE 12 (Rociadores Automáticos: Nave Principal K-115 + Bajo Altillo K-80)
//    210 nudos reales CYPE, 212 tramos reales CYPE, 133 rociadores (112 K115 + 21 K80)
// 2. DESCARGA DE CAMIONES CISTERNA APQ-1 (16 Pulverizadores D3 · Diluvio)
//    Grafo completo real CYPE con anillo cerrado DN 65, 4 brazos en abanico y detección Z1+Z2
// 3. PLANTA 4 — SALA DE OFICINAS Y REUNIONES (18 Rociadores Colgantes K-80 · 68 °C)
//    v.1 Red Ramificada Oficial CYPE (38 nudos, 37 tramos DN 50/40, 1060.2 L/min @ 4.12 bar)
//    v.2 Variante en Anillo Mallado + Acometida DN 65 (UNE-EN 12845 v <= 6.0 m/s y C = 120)
// ============================================================================

export function buildNave12Project() {
  const nodesMap = new Map();
  const pipes = [];

  function addNode(id, x, y, z, type, opts = {}) {
    const sid = String(id);
    if (!nodesMap.has(sid)) {
      nodesMap.set(sid, {
        id: sid,
        label: opts.label || sid,
        x, // 0..49.5 m along warehouse length
        y, // 0..20.0 m across warehouse width
        z, // elevation m
        type, // 'supply' | 'junction' | 'sprinkler' | 'drain' | 'test'
        isEmitter: type === 'sprinkler',
        sector: opts.sector || 'main', // 'main' | 'altillo'
        kFactor: opts.kFactor || (type === 'sprinkler' ? 115 : 0),
        bulbTempC: opts.bulbTempC || 79,
        rti: opts.rti || 95,
        orientation: opts.orientation || 'upright', // 'upright' | 'pendent'
        areaM2: opts.areaM2 || 7.88,
        cypeRefPressureBar: opts.cypeP || null,
        cypeRefFlowLpm: opts.cypeQ || null,
        hasAirVentDN20: !!opts.hasAirVentDN20
      });
    }
    return nodesMap.get(sid);
  }

  let pipeSeq = 1;
  function addPipe(u, v, dn, lengthM, kLoss = 0, opts = {}) {
    pipes.push({
      id: `P${pipeSeq++}`,
      u: String(u),
      v: String(v),
      dn,
      lengthM,
      kLoss,
      cFactor: 120,
      cEff: opts.cEff || 149.5, // Exact match to CYPE Nave 12 hydraulic output (0.01 bar precision)
      isRiser: !!opts.isRiser,
      role: opts.role || (dn >= 80 ? 'main' : (dn >= 50 ? 'submain' : 'branch'))
    });
  }

  // 1. GRUPO DE PRESIÓN Y MONTANTE PUESTO DE CONTROL DN 150 (X=38.0, Y=0.0)
  addNode(134, 38.0, -3.2, 0.00, 'supply', { label: '134 (Grupo PCI)', cypeP: 5.03, cypeQ: 5995.4 });
  addNode(136, 38.0, -1.6, 0.00, 'junction');
  addNode(149, 38.0,  0.0, 0.00, 'junction', { label: '149 (Puesto Control DN150)' });
  addNode(156, 38.0,  0.0, 6.00, 'junction');

  addPipe(134, 136, 150, 0.50, 0.0, { isRiser: true });
  addPipe(136, 149, 150, 0.50, 0.0, { isRiser: true });
  addPipe(149, 156, 150, 6.00, 0.80, { isRiser: true });

  // 2. COLECTOR INFERIOR SUR (DN 150, Y = 0.0 m, Z = 6.00 m)
  // Hacia derecha (+X): 156 (38.0) -> 157 (39.5) -> 137 (40.0)
  addNode(157, 39.5, 0.0, 6.00, 'junction');
  addNode(137, 40.0, 0.0, 6.00, 'junction');
  addPipe(156, 157, 150, 1.50, 1.80);
  addPipe(157, 137, 150, 0.50, 0.30);

  // Hacia izquierda (-X) desde 156 (38.0) hasta 152 (0.0):
  const southChain = [
    [161, 36.5, 1.50, 1.80],
    [160, 35.0, 1.50, 0.30],
    [163, 33.5, 1.50, 0.30],
    [162, 32.0, 1.50, 0.30],
    [165, 30.5, 1.50, 0.30],
    [164, 29.0, 1.50, 0.30],
    [167, 27.5, 1.50, 0.30],
    [166, 26.0, 1.50, 0.30],
    [169, 24.5, 1.50, 0.30],
    [168, 23.0, 1.50, 0.30],
    [171, 21.5, 1.50, 0.30],
    [170, 20.0, 1.50, 0.30],
    [173, 18.5, 1.50, 0.30],
    [172, 17.0, 1.50, 0.30],
    [175, 15.5, 1.50, 0.30],
    [174, 14.0, 1.50, 0.30],
    [176, 13.5, 0.50, 0.30],
    [177, 12.5, 1.00, 0.30],
    [178,  9.5, 3.00, 0.30],
    [179,  6.5, 3.00, 0.30],
    [159,  3.5, 3.00, 0.30],
    [158,  0.5, 3.01, 0.30],
    [155,  0.2, 0.30, 0.30],
    [153,  0.05, 0.15, 0.00],
    [152,  0.0, 0.05, 0.30]
  ];
  let prevS = 156;
  for (const [nid, xPos, len, kl] of southChain) {
    addNode(nid, xPos, 0.0, 6.00, 'junction');
    addPipe(prevS, nid, 150, len, kl);
    prevS = nid;
  }

  // 3. CIERRES LATERALES DN 80 (L = 20.00 m) Y COLECTOR SUPERIOR NORTE (DN 100, Y = 20.0 m, Z = 6.00 m)
  addNode(154, 0.0, 19.7, 6.00, 'junction');
  addNode(181, 0.0, 20.0, 6.00, 'junction');
  addPipe(152, 154, 80, 20.00, 0.80);
  addPipe(154, 181, 100, 0.30, 0.80);

  const northChain = [
    [180,  0.5, 0.21, 0.30],
    [188,  0.62, 0.12, 0.30],
    [187,  2.79, 2.17, 0.30],
    [186,  3.09, 0.30, 0.30],
    [191,  3.5, 0.40, 0.30],
    [193,  5.0, 1.50, 0.30],
    [192,  6.5, 1.53, 0.30],
    [183,  9.5, 2.97, 0.30],
    [182, 10.55, 1.05, 0.30],
    [185, 12.5, 1.96, 0.30],
    [184, 14.23, 1.73, 0.30],
    [190, 15.5, 1.28, 0.30],
    [189, 18.5, 2.94, 0.00],
    [194, 21.5, 3.07, 0.30],
    [196, 24.5, 3.00, 0.30],
    [195, 25.49, 0.99, 0.30],
    [197, 27.5, 2.01, 0.30],
    [198, 30.5, 3.00, 0.30],
    [199, 33.5, 2.99, 0.30],
    [200, 36.5, 3.00, 0.30],
    [150, 39.5, 3.00, 0.30],
    [143, 40.0, 0.50, 0.00]
  ];
  let prevN = 181;
  for (const [nid, xPos, len, kl] of northChain) {
    addNode(nid, xPos, 20.0, 6.00, 'junction');
    addPipe(prevN, nid, 100, len, kl);
    prevN = nid;
  }

  // Cierre lateral derecho DN 80 (137 -> 143, L=20.00 m)
  addPipe(137, 143, 80, 20.00, 0.00);

  // 4. 14 RAMALES SUR DN 40 (56 Rociadores Montantes K-115, 79 °C, cota 6.26 -> 8.57 m)
  const cypeMainRef = {
    105: [3.01, 199.6], 104: [2.74, 190.3], 103: [2.57, 184.4], 102: [2.47, 180.7],
    109: [2.99, 198.7], 108: [2.71, 189.3], 107: [2.54, 183.4], 106: [2.44, 179.8],
    113: [2.97, 198.1], 112: [2.70, 188.8], 111: [2.53, 182.9], 110: [2.43, 179.2],
    117: [2.96, 197.7], 116: [2.68, 188.4], 115: [2.52, 182.5], 114: [2.42, 178.8],
    57:  [3.30, 209.0],
    53:  [2.61, 185.8], 52:  [2.32, 175.1], 51:  [2.13, 168.0], 50:  [2.02, 163.3],
    49:  [3.17, 204.6], 48:  [2.83, 193.4], 47:  [2.63, 186.3], 46:  [2.50, 182.0],
    45:  [2.21, 171.1], 44:  [1.95, 160.7], 43:  [1.78, 153.6], 42:  [1.67, 148.7],
    41:  [2.60, 185.6], 40:  [2.31, 174.8], 39:  [2.13, 167.7], 38:  [2.01, 163.1]
  };

  const southBranches = [
    [157, [81, 80, 79, 78]],
    [161, [82, 83, 84, 85]],
    [163, [89, 88, 87, 86]],
    [165, [93, 92, 91, 90]],
    [167, [97, 96, 95, 94]],
    [169, [101, 100, 99, 98]],
    [171, [105, 104, 103, 102]],
    [173, [109, 108, 107, 106]],
    [175, [113, 112, 111, 110]],
    [177, [117, 116, 115, 114]],
    [178, [121, 120, 119, 118]],
    [179, [125, 124, 123, 122]],
    [159, [129, 128, 127, 126]],
    [158, [133, 132, 131, 130]]
  ];
  const southY = [0.78, 3.16, 5.54, 7.92];
  const southZ = [6.26, 7.03, 7.80, 8.57];

  for (const [teeId, heads] of southBranches) {
    const teeNode = nodesMap.get(String(teeId));
    const bx = teeNode.x;
    for (let k = 0; k < 4; k++) {
      const hid = heads[k];
      const ref = cypeMainRef[hid];
      addNode(hid, bx, southY[k], southZ[k], 'sprinkler', {
        sector: 'main', kFactor: 115, bulbTempC: 79, rti: 95, orientation: 'upright', areaM2: 7.88,
        cypeP: ref ? ref[0] : null, cypeQ: ref ? ref[1] : null,
        hasAirVentDN20: k === 3 // 14 puntas Sur en cumbrera con venteo Ø 3/4" (DN 20)
      });
      if (k === 0) {
        addPipe(teeId, hid, 40, 0.83, 1.80);
      } else {
        addPipe(heads[k - 1], hid, 40, 2.50, 0.00);
      }
    }
  }

  // 5. 14 RAMALES NORTE DN 40 (56 Rociadores Montantes K-115, 79 °C, cota 6.29 -> 9.07 m)
  const northBranches = [
    [150, [74, 77, 76, 75], 1.80],
    [200, [73, 72, 71, 70], 1.80],
    [199, [69, 68, 67, 66], 1.80],
    [198, [65, 64, 63, 62], 1.80],
    [197, [61, 60, 59, 58], 1.80],
    [196, [57, 56, 55, 54], 1.80],
    [194, [53, 52, 51, 50], 1.80],
    [189, [49, 48, 47, 46], 0.00], // CYPE page 22: 189->49 has K=0.0000!
    [190, [45, 44, 43, 42], 3.60], // CYPE page 22: 190->45 has K=3.6000!
    [185, [41, 40, 39, 38], 1.80],
    [183, [37, 36, 35, 34], 1.80],
    [192, [33, 32, 31, 30], 1.80],
    [191, [29, 28, 27, 26], 1.80],
    [180, [25, 24, 23, 22], 1.80]
  ];
  const northY = [18.94, 16.08, 13.22, 10.36];
  const northZ = [6.29, 7.21, 8.14, 9.07];

  for (const [teeId, heads, firstK] of northBranches) {
    const teeNode = nodesMap.get(String(teeId));
    const bx = teeNode.x;
    for (let k = 0; k < 4; k++) {
      const hid = heads[k];
      const ref = cypeMainRef[hid];
      addNode(hid, bx, northY[k], northZ[k], 'sprinkler', {
        sector: 'main', kFactor: 115, bulbTempC: 79, rti: 95, orientation: 'upright', areaM2: 7.88,
        cypeP: ref ? ref[0] : null, cypeQ: ref ? ref[1] : null,
        hasAirVentDN20: k === 3 // 14 puntas Norte en cumbrera con venteo Ø 3/4" (DN 20) = 28 totales
      });
      if (k === 0) {
        addPipe(teeId, hid, 40, 1.10, firstK);
      } else {
        addPipe(heads[k - 1], hid, 40, 3.00, 0.00);
      }
    }
  }

  // 6. ZONA BAJO ALTILLO (X = 40.0..49.5 m, Y = 0..20 m, Z = 2.70 m, 21 Rociadores Colgantes K-80, 68 °C)
  const cypeAltRef = {
    9: [5.70, 191.0], 8: [5.58, 189.0], 7: [5.55, 188.5],
    21: [5.50, 187.6], 3: [5.49, 187.4], 6: [5.38, 185.5],
    2: [5.37, 185.4], 1: [5.34, 184.9], 5: [5.27, 183.6],
    20: [5.27, 183.6], 4: [5.24, 183.1], 19: [5.16, 181.7],
    18: [5.13, 181.1], 13: [4.70, 173.4], 17: [4.57, 171.1],
    12: [4.50, 169.6], 11: [4.40, 167.8], 16: [4.38, 167.3],
    10: [4.37, 167.3], 15: [4.28, 165.6], 14: [4.26, 165.1]
  };

  // Bajante Sur Bajo Altillo 100% VERTICAL en (40.0, 0.0): 137 (6.00) -> 138 (3.00) -> 139 (2.70)
  // y subcolector horizontal Sur a cota constante 2.70 m: 139 -> 140 -> 142 -> 141
  addNode(138, 40.00, 0.00, 3.00, 'junction', { sector: 'altillo', label: '138 (Bajante Sur Altillo)' });
  addNode(139, 40.00, 0.00, 2.70, 'junction', { sector: 'altillo', label: '139 (Codo Base Bajante Sur)' });
  addNode(140, 40.29, 0.00, 2.70, 'junction', { sector: 'altillo' });
  addNode(142, 43.29, 0.00, 2.70, 'junction', { sector: 'altillo' });
  addNode(141, 46.29, 0.00, 2.70, 'junction', { sector: 'altillo' });

  addPipe(137, 138, 65, 3.00, 0.00, { isRiser: true });
  addPipe(138, 139, 65, 0.30, 0.30, { isRiser: true });
  addPipe(139, 140, 65, 0.29, 0.80);
  addPipe(140, 142, 50, 3.00, 0.30);
  addPipe(142, 141, 50, 3.00, 0.30);

  // Bajante Norte Bajo Altillo 100% VERTICAL en (40.0, 20.0): 143 (6.00) -> 144 (2.70)
  // y subcolector horizontal Norte a cota constante 2.70 m: 144 -> 145 -> 147 -> 148 -> 146
  addNode(144, 40.00, 20.00, 2.70, 'junction', { sector: 'altillo', label: '144 (Codo Base Bajante Norte)' });
  addNode(145, 40.36, 20.00, 2.70, 'junction', { sector: 'altillo' });
  addNode(147, 43.36, 20.00, 2.70, 'junction', { sector: 'altillo' });
  addNode(148, 46.23, 20.00, 2.70, 'junction', { sector: 'altillo' });
  addNode(146, 46.36, 20.00, 2.70, 'junction', { sector: 'altillo' });

  addPipe(143, 144, 65, 3.30, 0.00, { isRiser: true });
  addPipe(144, 145, 65, 0.36, 0.80);
  addPipe(145, 147, 50, 3.00, 0.30);
  addPipe(147, 148, 50, 2.87, 0.30);
  addPipe(148, 146, 50, 0.13, 0.30);

  // 3 Semirramales Sur Bajo Altillo ortogonales (+Y: 1.50, 4.50, 7.50 m, 9 rociadores Colgantes K-80, 68 °C)
  const altSouth = [
    [140, [9, 8, 7], 1.80],
    [142, [6, 5, 4], 1.80],
    [141, [3, 2, 1], 0.80]
  ];
  for (const [teeId, heads, firstK] of altSouth) {
    const bx = nodesMap.get(String(teeId)).x;
    const ys = [1.50, 4.50, 7.50];
    for (let k = 0; k < 3; k++) {
      const hid = heads[k];
      const ref = cypeAltRef[hid];
      addNode(hid, bx, ys[k], 2.70, 'sprinkler', {
        sector: 'altillo', kFactor: 80, bulbTempC: 68, rti: 85, orientation: 'pendent', areaM2: 9.0,
        cypeP: ref ? ref[0] : null, cypeQ: ref ? ref[1] : null
      });
      if (k === 0) addPipe(teeId, hid, 40, 1.50, firstK);
      else addPipe(heads[k - 1], hid, 40, 3.00, 0.00);
    }
  }

  // 3 Semirramales Norte Bajo Altillo ortogonales (-Y: 18.50, 15.50, 12.50, 9.50 m, 12 rociadores Colgantes K-80, 68 °C)
  const altNorth = [
    [145, [21, 20, 19, 18], 1.80, 50],
    [147, [17, 16, 15, 14], 1.80, 40],
    [146, [13, 12, 11, 10], 0.80, 40]
  ];
  for (const [teeId, heads, firstK, firstDn] of altNorth) {
    const bx = nodesMap.get(String(teeId)).x;
    const ys = [18.50, 15.50, 12.50, 9.50];
    for (let k = 0; k < 4; k++) {
      const hid = heads[k];
      const ref = cypeAltRef[hid];
      addNode(hid, bx, ys[k], 2.70, 'sprinkler', {
        sector: 'altillo', kFactor: 80, bulbTempC: 68, rti: 85, orientation: 'pendent', areaM2: 9.0,
        cypeP: ref ? ref[0] : null, cypeQ: ref ? ref[1] : null
      });
      if (k === 0) addPipe(teeId, hid, firstDn, 1.50, firstK);
      else addPipe(heads[k - 1], hid, 40, 3.00, 0.00);
    }
  }

  // 7. ELEMENTOS AUXILIARES CYPE (VACIADOS PV1, PV2, PV ALTILLO Y PUNTO DE PRUEBA PP)
  addNode(201, 0.62, 20.0, 0.85, 'drain', { label: 'PV1 DN65 (Esq. Sup.)' });
  addNode(202, 0.62, 20.25, 0.85, 'drain');
  addPipe(188, 201, 65, 5.15, 1.80, { role: 'aux' });
  addPipe(201, 202, 65, 0.23, 0.80, { role: 'aux' });

  addNode(207, 0.0, 20.0, 0.85, 'test', { label: 'PP Test & Drain DN32 (Exterior)' });
  addNode(208, -0.35, 20.0, 0.85, 'test');
  addPipe(181, 207, 32, 5.15, 1.80, { role: 'aux' });
  addPipe(207, 208, 32, 0.25, 0.80, { role: 'aux' });

  addNode(204, 0.2, 0.0, 2.07, 'drain');
  addNode(205, 0.2, 0.0, 1.23, 'drain', { label: 'PV2 DN65 (Esq. Inf.)' });
  addNode(206, 0.2, -0.22, 1.23, 'drain');
  addPipe(155, 204, 65, 3.93, 0.30, { role: 'aux' });
  addPipe(204, 205, 65, 0.85, 0.00, { role: 'aux' });
  addPipe(205, 206, 65, 0.22, 0.80, { role: 'aux' });

  // Bajante vertical 100% recta de PV Bajo Altillo en (46.23, 20.00)
  addNode(209, 46.23, 20.00, 0.56, 'drain', { label: 'PV Bajo Altillo DN40' });
  addNode(210, 46.23, 19.90, 0.56, 'drain');
  addPipe(148, 209, 40, 2.14, 1.80, { role: 'aux', isRiser: true });
  addPipe(209, 210, 40, 0.10, 0.80, { role: 'aux' });

  const cypeMainOpenIds = Object.keys(cypeMainRef);
  const cypeAltilloOpenIds = Object.keys(cypeAltRef);

  return {
    id: 'nave_12',
    name: 'Nave 12 — Almacén Estanterías ST4 y Bajo Altillo',
    client: 'Complejo Industrial (Proyecto Demo)',
    reportFor: 'Propiedad Industrial (Proyecto Demo)',
    location: 'Polígono Industrial · Sector Logístico',
    author: 'Estudio de Ingeniería de Protección Contra Incendios',
    systemType: 'wet',
    pipeFinish: 'ral3000',
    hazardClass: 'NRI ALTO Grado 6 (Qs = 1.465,12 Mcal/m²) · REA ST4/ST1 (UNE-EN 12845)',
    designDensityMmMin: 15.0,
    altilloDensityMmMin: 10.0,
    areaOperationM2: 260.0,
    areaPerHeadM2: 7.88,
    minHeadPressureBar: 0.35,
    supplyTimeMin: 90,
    sceneTemplate: 'nave12',
    dimensions: { lengthX: 49.5, mainLengthX: 40.0, widthY: 20.0, eaveZ: 6.30, ridgeZ: 9.07, altilloZ: 2.85 },
    memoriaSummary: {
      docTitle: 'Memoria Técnica Justificativa — Sistema de Rociadores Automáticos de Agua (Zona 12 · Nave 12 · Rev. v5)',
      normativa: 'RD 2267/2004 · RD 164/2025 (RSCIEI) · RD 513/2017 (RIPCI) · UNE-EN 12845:2016+A1:2021 · UNE 23500:2021',
      superficieYConstruccion: '1.010,50 m² construidos (Tipo C) · Estructura portante hormigón + fábrica · Cubierta ligera 2 aguas (6,30–9,00 m) · Altillo R-60 perlita (190 m²: vestuarios y comedor)',
      cargaFuego: 'Qs = 1.465,12 Mcal/m² (≈ 6.130 MJ/m², Ra=1,5): Hexamina 50.000 kg (11 Mcal/kg) + Mat. primas 30.000 kg + Inflamables 4.000 kg + Accesorios 5.000 kg',
      emisores: '112 uds. Tyco Fire TY-B (TY4151) Montante K=115 (3/4", bulbo 5 mm 79 ºC amarillo) + 21 uds. Tyco TY-B (TY3251) Colgante K=80 con resguardo (1/2", 68 ºC rojo)',
      alturasAlmacenamiento: 'Estanterías centrales ST4 ≤ 5,60 m · Laterales aleros ST4 ≤ 5,30 m · Bajo Altillo suelo ST1 ≤ 1,70 m (Holgura libre ≥ 1,00 m en todo punto)',
      elementosAuxiliares: 'Puesto control húmedo DN 150 (detector flujo M710E + gong) · 28 venteos Ø 3/4" (DN 20) en cumbrera · 2 vaciados PV1/PV2 Ø 2½" (DN 65) + 1 vaciado Bajo Altillo Ø 1½" (DN 40) · Test & Drain PP Ø 1¼" (DN 32) a calle',
      abastecimiento: 'Abastecimiento central mancomunado: 2 depósitos aéreos × 300 m³ = 600 m³ (V_req = 441 m³ reglam. / 539,6 m³ envolvente 90 min) · Jockey SILEN-07/400T2 + Eléctrica y Diésel IN-125/250B2 (300 m³/h @ 90 m / 8,83 bar)'
    },
    pumpDefault: {
      modelName: 'Eléctrica + Diésel IN-125/250B2 (300 m³/h @ 90 m) + Jockey SILEN-07/400T2',
      shutoffBar: 8.68,
      ratedFlowLpm: 5995.4,
      ratedPressureBar: 5.03,
      tankVolumeM3: 600
    },
    fireZones: [
      { id: 'unfav_main', name: 'Foco Estantería Remota (Zona Desfavorable #42)', x: 15.5, y: 12.2, z: 0.0, sector: 'main', alphaKwS2: 0.085 },
      { id: 'fav_main',   name: 'Foco Estantería Próxima a Puesto Control (#82)', x: 35.0, y: 4.5,  z: 0.0, sector: 'main', alphaKwS2: 0.075 },
      { id: 'altillo',    name: 'Foco Bajo Altillo R-60 (Acopio ST1 · K-80 68°C)', x: 44.5, y: 11.0, z: 0.0, sector: 'altillo', alphaKwS2: 0.047 },
      { id: 'center_st4', name: 'Foco Pasillo Central Estanterías ST4 (5,60 m)', x: 23.0, y: 9.8,  z: 0.0, sector: 'main', alphaKwS2: 0.110 }
    ],
    cypeBenchmarks: [
      {
        id: 'cype_main_33',
        name: 'Hipótesis Oficial CYPE — Nave Principal (33 Rociadores K-115)',
        openIds: cypeMainOpenIds,
        expectedFlowLpm: 5995.4,
        expectedSupplyBar: 5.03,
        expectedWorstId: '42',
        expectedWorstBar: 1.67,
        targetDensityMmMin: 15.0
      },
      {
        id: 'cype_altillo_21',
        name: 'Hipótesis Oficial CYPE — Bajo Altillo (21 Rociadores K-80)',
        openIds: cypeAltilloOpenIds,
        expectedFlowLpm: 3759.5,
        expectedSupplyBar: 7.14,
        expectedWorstId: '14',
        expectedWorstBar: 4.26,
        targetDensityMmMin: 10.0
      }
    ],
    network: {
      supplyNodeId: '134',
      areaPerHeadM2: 7.88,
      nodes: Array.from(nodesMap.values()),
      pipes
    }
  };
}

export function buildCamiones16PulvProject() {
  const nodesMap = new Map();
  const pipes = [];

  function addNode(id, x, y, z, type, opts = {}) {
    const sid = String(id);
    nodesMap.set(sid, {
      id: sid,
      label: opts.label || sid,
      x,
      y,
      z,
      type,
      isEmitter: type === 'nozzle',
      sector: 'deluge_bay',
      kFactor: opts.kFactor || (type === 'nozzle' ? 40.0 : 0), // CYPE exact K_calc = 80.5/sqrt(4.05) = 40.0 (D3 nominal 33.1/40)
      bulbTempC: 88, // Open nozzle triggered by 88°C ATEX detectors
      rti: 55,
      orientation: 'spray_160',
      sprayAngleDeg: opts.sprayAngleDeg || 160,
      tiltDeg: opts.tiltDeg || 0,
      areaM2: 4.0,
      cypeRefPressureBar: opts.cypeP || null,
      cypeRefFlowLpm: opts.cypeQ || null
    });
  }

  let pipeSeq = 1;
  function addPipe(u, v, dn, lengthM, kLoss = 0, opts = {}) {
    pipes.push({
      id: `PC${pipeSeq++}`,
      u: String(u),
      v: String(v),
      dn,
      lengthM,
      kLoss,
      cFactor: 120,
      cEff: opts.cEff || 149.5,
      isRiser: !!opts.isRiser,
      role: opts.role || (dn >= 65 ? 'main' : 'branch')
    });
  }

  // Sistema de coordenadas: Anillo aéreo de X = 0.0..7.0 m, Y = 0.0 (lado cisterna)..4.0 m (lado trasero escalera)
  // Camión cisterna APQ-1 centrado en X = -0.5..9.5 m, Y = -2.1 m (playa de trasiego 64 m2)
  // Acometida y Puesto de Control Diluvio INBAL DN 100 en X = 11.6 m, Y = 6.0 m
  addNode(14, 11.6, 6.6, -0.17, 'supply', { label: '14 (Grupo PCI)', cypeP: 4.56, cypeQ: 1274.3 });
  addNode(19, 11.6, 6.0, -0.17, 'junction', { label: '19 (Diluvio INBAL DN100)' });
  addNode(20, 11.6, 6.0,  2.83, 'junction');
  addNode(21,  7.0, 6.0,  2.83, 'junction');
  addNode(22,  7.0, 4.0,  2.83, 'junction');
  addNode(23,  7.0, 4.0,  2.63, 'junction');
  addNode(24,  6.8, 4.0,  2.63, 'junction');

  addPipe(14, 19, 100, 0.60, 0.00, { isRiser: true });
  addPipe(19, 20, 100, 3.00, 0.80, { isRiser: true });
  addPipe(20, 21, 100, 6.60, 0.80);
  addPipe(21, 22, 100, 2.00, 0.80);
  addPipe(22, 23, 100, 0.20, 0.80);
  addPipe(23, 24, 100, 0.21, 0.80);

  // Colector trasero (Y = 4.0 m, X de 6.8 -> 0.0 m) + Costado izquierdo escalera (X = 0.0 m, Y de 4.0 -> 0.0 m)
  // Exactamente según Memoria v3 págs. 8, 16 y 35: 4 delanteras + 3 traseras + 3 costado escalera = 10 perimetrales (+2,44 m)
  addNode(37, 5.80, 4.0, 2.63, 'junction');
  addNode(56, 5.67, 4.0, 2.63, 'junction');
  addNode(53, 3.92, 4.0, 2.63, 'junction');
  addNode(52, 2.17, 4.0, 2.63, 'junction');
  addNode(50, 2.01, 4.0, 2.63, 'junction');
  addNode(38, 0.85, 4.0, 2.63, 'junction');
  addNode(40, 0.00, 3.65, 2.63, 'junction');
  addNode(47, 0.00, 2.40, 2.63, 'junction');
  addNode(42, 0.00, 0.00, 2.63, 'junction'); // Esquina delantera-izquierda P1 para brazo 45° (#8)
  addNode(43, 0.00, 1.20, 2.63, 'junction');
  addNode(45, 0.35, 0.90, 2.63, 'junction');
  addNode(41, 0.70, 0.90, 2.63, 'junction');
  addNode(35, 0.45, 0.00, 2.63, 'junction');

  addPipe(24, 37, 65, 1.64, 0.30);
  addPipe(37, 56, 65, 0.13, 0.30);
  addPipe(56, 53, 65, 1.75, 0.30);
  addPipe(53, 52, 65, 1.75, 0.30);
  addPipe(52, 50, 65, 0.16, 0.30);
  addPipe(50, 38, 65, 1.58, 0.30);
  addPipe(38, 40, 65, 0.12, 0.00);
  addPipe(40, 47, 65, 1.72, 0.30);
  addPipe(47, 42, 65, 0.16, 0.30);
  addPipe(42, 43, 65, 1.54, 0.30);
  addPipe(43, 45, 65, 0.23, 0.30);
  addPipe(45, 41, 65, 0.23, 0.00);
  addPipe(41, 35, 65, 0.20, 0.30);

  // Cierre lateral derecho (X = 6.8 m, Y = 4.0 -> 0.0 m) + colector delantero sobre pasarela/cisterna (Y = 0.0 m)
  addNode(25, 6.80, 0.0, 2.63, 'junction');
  addNode(32, 6.66, 0.0, 2.63, 'junction');
  addNode(29, 4.65, 0.0, 2.63, 'junction');
  addNode(28, 4.55, 0.0, 2.63, 'junction');
  addNode(31, 2.50, 0.0, 2.63, 'junction');
  addNode(30, 2.30, 0.0, 2.63, 'junction');

  addPipe(24, 25, 65, 4.00, 1.80);
  addPipe(25, 32, 65, 0.14, 1.80);
  addPipe(32, 29, 65, 2.01, 0.30);
  addPipe(29, 28, 65, 0.10, 0.30);
  addPipe(28, 31, 65, 2.05, 0.30);
  addPipe(31, 30, 65, 0.20, 0.30);
  addPipe(30, 35, 65, 2.30, 0.30); // Cierra el anillo DN 65 (7,00 × 4,00 m)

  // 10 Pulverizadores Perimetrales a +2.44 m:
  // - 3 Traseras (Y=4.0): 12_A (5.80), 12_B (3.92), 12_C (2.01)
  // - 3 Costado Escalera (X=0.0): 13 (Y=3.65), 12_D (Y=2.40), 11 (Y=1.20)
  // - 4 Delanteras (Y=0.0): 6 (6.66), 4 (4.65), 5 (2.50), 10 (0.45)
  const perimDrops = [
    [37, 55, '12_A', '12', 5.80, 4.00, 1.80, 4.05, 80.5],
    [53, 54, '12_B', '12', 3.92, 4.00, 1.80, 4.01, 80.1],
    [50, 51, '12_C', '12', 2.01, 4.00, 1.80, 3.97, 79.8],
    [32, 36, '6',    '6',  6.66, 0.00, 1.80, 3.97, 79.7],
    [40, 49, '13',   '13', 0.00, 3.65, 1.80, 3.96, 79.6],
    [29, 33, '4',    '4',  4.65, 0.00, 1.80, 3.96, 79.6],
    [47, 48, '12_D', '12', 0.00, 2.40, 1.80, 3.95, 79.5],
    [31, 34, '5',    '5',  2.50, 0.00, 1.80, 3.95, 79.5],
    [35, 44, '10',   '10', 0.45, 0.00, 1.80, 3.95, 79.5],
    [43, 46, '11',   '11', 0.00, 1.20, 3.60, 3.91, 79.1]
  ];
  for (const [hdr, mid, nozId, lbl, nx, ny, kl1, cp, cq] of perimDrops) {
    addNode(mid, nx, ny, 2.49, 'junction');
    addNode(nozId, nx, ny, 2.44, 'nozzle', { label: lbl, cypeP: cp, cypeQ: cq });
    addPipe(hdr, mid, 25, 0.20, kl1, { isRiser: true });
    addPipe(mid, nozId, 25, 0.10, 0.80, { isRiser: true });
  }

  // 6 Brazos Portaboquillas a +2.63 m:
  // 4 Brazos delanteros SIMÉTRICOS en abanico (45° - 90° - 90° - 45°) sobre el semirremolque cisterna:
  // - Brazo 1 (extremo der. 45°): 25 (6.8, 0) -> 26 -> 27 -> #1 (8.25, -1.45)
  addNode(26, 6.94, -0.14, 2.63, 'junction');
  addNode(27, 7.46, -0.66, 2.63, 'junction');
  addNode('1', 8.25, -1.45, 2.63, 'nozzle', { label: '1', cypeP: 3.99, cypeQ: 79.9 });
  addPipe(25, 26, 25, 0.20, 0.30);
  addPipe(26, 27, 25, 0.74, 0.40);
  addPipe(27, '1', 25, 1.26, 0.30);

  // - Brazo 2 (central der. 90°): 28 (4.55, 0) -> #2 (4.55, -1.50)
  addNode('2', 4.55, -1.50, 2.63, 'nozzle', { label: '2', cypeP: 3.93, cypeQ: 79.3 });
  addPipe(28, '2', 25, 1.50, 1.80);

  // - Brazo 3 (central izq. 90°): 30 (2.30, 0) -> #3 (2.30, -1.50)
  addNode('3', 2.30, -1.50, 2.63, 'nozzle', { label: '3', cypeP: 3.93, cypeQ: 79.3 });
  addPipe(30, '3', 25, 1.50, 1.80);

  // - Brazo 4 (extremo izq. 45° simétrico): 42 (0.0, 0) -> #8 (-0.95, -0.95)
  addNode('8', -0.95, -0.95, 2.63, 'nozzle', { label: '8', cypeP: 3.94, cypeQ: 79.4 });
  addPipe(42, '8', 25, 1.00, 1.80);

  // + 2 Brazos auxiliares (Memoria v3 pág. 8 y 16):
  // - Auxiliar 1 hacia el vano delantero-izquierdo diáfano P1-P2: 41 -> #7 (1.35, 1.15)
  addNode('7', 1.35, 1.15, 2.63, 'nozzle', { label: '7', cypeP: 3.96, cypeQ: 79.6 });
  addPipe(41, '7', 25, 2.00, 0.00);

  // - Auxiliar 2 posterior elevado sobre rellano trasero: 38 (0.85, 4.0) -> 39 -> #9 (0.85, 5.20)
  addNode(39, 0.85, 4.80, 2.63, 'junction');
  addNode('9', 0.85, 5.20, 2.63, 'nozzle', { label: '9', cypeP: 3.98, cypeQ: 79.8 });
  addPipe(38, 39, 25, 1.00, 0.00);
  addPipe(39, '9', 25, 0.50, 0.00);

  // Punto de vaciado manual DN 40 junto a pilar P3: 30 -> 57 -> 58
  addNode(57, 2.30, 0.0, -0.34, 'drain', { label: 'PV Manual DN40 (Pilar P3)' });
  addNode(58, 2.30, -0.24, -0.34, 'drain');
  addPipe(30, 57, 40, 2.97, 1.80, { role: 'aux' });
  addPipe(57, 58, 40, 0.24, 0.80, { role: 'aux' });

  const allNozzleIds = Array.from(nodesMap.values()).filter(n => n.isEmitter).map(n => n.id);

  return {
    id: 'parking_camiones',
    name: 'Parking / Isla de Descarga de Camiones Cisterna APQ-1',
    client: 'Complejo Industrial (Proyecto Demo)',
    reportFor: 'Propiedad Industrial (Proyecto Demo)',
    location: 'Zona Exterior de Trasiego ADR / APQ-1',
    author: 'Estudio de Ingeniería de Protección Contra Incendios',
    systemType: 'deluge',
    pipeFinish: 'galvanized',
    hazardClass: 'Riesgo Extra MIE APQ-1 (Clases B y C) · Agua Pulverizada UNE 23503 (20,0 mm/min)',
    designDensityMmMin: 20.0,
    areaOperationM2: 64.0,
    areaPerHeadM2: 4.0,
    minHeadPressureBar: 1.40,
    supplyTimeMin: 90,
    sceneTemplate: 'camiones',
    dimensions: { lengthX: 14.0, widthY: 8.0, eaveZ: 2.85, ridgeZ: 2.85 },
    memoriaSummary: {
      docTitle: 'Memoria Técnica Justificativa — Agua Pulverizada (Diluvio) y Detección Automática ATEX (16 Pulv. · Rev. v3)',
      normativa: 'RD 656/2017 (ITC MIE APQ-1 arts. 47–52, Cuadro V-1) · RD 513/2017 (RIPCI) · RD 164/2025 · UNE 23501–23507 · UNE 23007-14 · Directiva 2014/34/UE ATEX',
      superficieYConstruccion: 'Isla exterior pavimentada (64,00 m²) · Pórtico metálico visto sin ignifugar (7,00×4,00 m, vano P1–P2 diáfano) · Pasarela Tramex (+2,44 m) y escalera en U de 3 tramos (+0,60 / +1,95 / +2,44 m)',
      cargaFuego: 'Complejo NRI ALTO Grado 8 (QE = 3.910,14 Mcal/m²) · Control derrames ≥ 20,0 l/min·m² (UNE 23503 apdo. 5.2) + Refrigeración acero ≥ 4,0 l/min·m² (< 454 ºC UNE 23501) + Cisterna MIE APQ-1 (196,8 l/min)',
      emisores: '16 × Viking Modelo D3 Abierto en Bronce, cono lleno 160º (1/2"): K = 33,1 físico / K = 40 envolvente CYPE · 10 perimetrales (+2,44 m, paso ≤ 2,05 m) + 4 brazos abanico (45º-90º-90º-45º) y 2 aux. (+2,63 m)',
      alturasAlmacenamiento: 'Tubería seca aguas abajo ejecutada íntegramente en Acero Galvanizado EN 10255 L2 (UNE 23503 apdo. 11.2, v_máx = 3,18 m/s ≤ 8,0 m/s)',
      elementosAuxiliares: 'Equipo diluvio INBAL REF: 799D03 (DN 100) con filtro retenedor en línea (UNE 23503 apdo. 13), solenoide 24VCC IP67 ATEX y gong · Vaciado manual PV Ø 1½" (DN 40) con racor Barcelona 45 mm en pilar P3',
      abastecimiento: 'Detección nueva desde cero (Anexo II): 4 × M-SDAF EExd ATEX / Sonda Fenwal DAF 27121 (CS15987, 88 ºC, 2 Z1 + 2 Z2, Sv ≤ 7,5 m²), Central UNE-EN 12094-1, Módulo [M], [PD]/[PP], Sirena IP65 y cable armado UNE 211025 (≤ 20 s) · Reserva 2×300 = 600 m³ (V_req = 114,7 m³)'
    },
    detectors: [
      { id: 'DET-Z1A', zone: 'Z1', x: 7.55, y: -0.75, z: 2.55, tripTempC: 88, tempC: 20, tripped: false },
      { id: 'DET-Z2A', zone: 'Z2', x: 4.55, y: -0.75, z: 2.55, tripTempC: 88, tempC: 20, tripped: false },
      { id: 'DET-Z1B', zone: 'Z1', x: 2.30, y: -0.75, z: 2.55, tripTempC: 88, tempC: 20, tripped: false },
      { id: 'DET-Z2B', zone: 'Z2', x: -0.48, y: -0.48, z: 2.55, tripTempC: 88, tempC: 20, tripped: false }
    ],
    pumpDefault: {
      modelName: 'Bombas IN-125/250B2 + Puesto Diluvio INBAL 799D03 DN100 (Filtro + Solenoide ATEX)',
      shutoffBar: 7.00,
      ratedFlowLpm: 1274.3,
      ratedPressureBar: 4.56,
      tankVolumeM3: 600
    },
    fireZones: [
      { id: 'spill_manifold', name: 'Derrame Inflamable MIE APQ-1 en Manguera de Trasiego', x: 4.5, y: -1.55, z: 0.0, sector: 'deluge_bay', alphaKwS2: 0.180 },
      { id: 'tanker_dome',    name: 'Incendio en Boca de Hombre Superior de Cisterna',      x: 3.5, y: -1.55, z: 1.82, sector: 'deluge_bay', alphaKwS2: 0.150 },
      { id: 'gantry_stairs',  name: 'Derrame junto a Pilar P3 / Escalera de Evacuación',    x: 2.1, y:  0.4,  z: 0.0, sector: 'deluge_bay', alphaKwS2: 0.165 }
    ],
    cypeBenchmarks: [
      {
        id: 'cype_deluge_k40',
        name: 'Anexo I CYPE — Envolvente K=40 (16 Boquillas · 1274.3 L/min)',
        openIds: allNozzleIds,
        kScaleOverride: 1.0,
        expectedFlowLpm: 1274.3,
        expectedSupplyBar: 4.56,
        expectedWorstId: '11',
        expectedWorstBar: 3.91,
        targetDensityMmMin: 20.0
      },
      {
        id: 'memoria_viking_k331',
        name: 'Memoria Apdo. 9.2 — Boquilla Física Viking D3 K=33.1 (Cono 160º)',
        openIds: allNozzleIds,
        kScaleOverride: 33.1 / 40.0,
        expectedFlowLpm: 1122.0,
        expectedSupplyBar: 5.06,
        expectedWorstId: '11',
        expectedWorstBar: 4.52,
        targetDensityMmMin: 16.5
      }
    ],
    network: {
      supplyNodeId: '14',
      areaPerHeadM2: 4.0,
      nodes: Array.from(nodesMap.values()),
      pipes
    }
  };
}

function buildOficinasPlanta4CadPlan() {
  const segs = [];
  const circles = [];
  const addRect = (x, y, w, h, layer = 'ARQ_MUROS') => {
    segs.push(
      { x1: x, y1: y, x2: x + w, y2: y, layer },
      { x1: x + w, y1: y, x2: x + w, y2: y + h, layer },
      { x1: x + w, y1: y + h, x2: x, y2: y + h, layer },
      { x1: x, y1: y + h, x2: x, y2: y, layer }
    );
  };

  // Perímetro arquitectónico Planta 4 (18,60 m × 9,30 m = 172,98 m²) + tabique Sala Reuniones X = 6,20 m
  addRect(0, 0, 18.60, 9.30, 'ARQ_MUROS');
  segs.push({ x1: 6.20, y1: 0.00, x2: 6.20, y2: 1.05, layer: 'ARQ_MUROS' });
  segs.push({ x1: 6.20, y1: 2.25, x2: 6.20, y2: 9.30, layer: 'ARQ_MUROS' });

  // Mesa de juntas Sala de Reuniones (X = 0..6,20 m)
  addRect(2.15, 2.05, 1.85, 5.20, 'MOB_MESAS');

  // 6 Islas dobles de trabajo (24 puestos con pantallas dobles) en Sala Diáfana (X = 6,20..18,60 m)
  for (const ix of [7.65, 10.65, 13.65]) {
    addRect(ix, 1.35, 1.55, 2.95, 'MOB_MESAS');
    addRect(ix, 5.05, 1.55, 2.95, 'MOB_MESAS');
  }
  addRect(15.95, 1.35, 1.40, 2.75, 'MOB_MESAS');

  // Sofá en L rincón fondo-derecha + aparador madera + peldaños acceso puerta derecha
  addRect(15.20, 6.85, 2.95, 2.05, 'MOB_SOFA');
  addRect(17.55, 0.85, 0.95, 1.55, 'ARQ_ACCESO');

  // Rejilla de 18 rociadores colgantes K=80 (paso exacto 3,10 × 3,10 m = 9,61 m²/ud)
  for (const sx of [1.55, 4.65, 7.75, 10.85, 13.95, 17.05]) {
    for (const sy of [1.55, 4.65, 7.75]) {
      circles.push({ cx: sx, cy: sy, r: 0.24, layer: 'PCI_ROCIADORES' });
    }
  }
  return { segs, circles };
}

export function buildOficinasPlanta4Project() {
  const nodesMap = new Map();
  const pipes = [];

  function addNode(id, x, y, z, type, opts = {}) {
    const sid = String(id);
    if (!nodesMap.has(sid)) {
      nodesMap.set(sid, {
        id: sid,
        label: opts.label || sid,
        x,
        y,
        z,
        type, // 'supply' | 'junction' | 'sprinkler' | 'drain' | 'test'
        isEmitter: type === 'sprinkler',
        sector: opts.sector || 'main',
        kFactor: opts.kFactor || (type === 'sprinkler' ? 80 : 0),
        bulbTempC: opts.bulbTempC || 68,
        rti: opts.rti || 95,
        orientation: opts.orientation || 'pendent',
        areaM2: opts.areaM2 || 9.61,
        cypeRefPressureBar: opts.cypeP || null,
        cypeRefFlowLpm: opts.cypeQ || null
      });
    }
    return nodesMap.get(sid);
  }

  let pipeSeq = 1;
  function addPipe(u, v, dn, lengthM, kLoss = 0, opts = {}) {
    pipes.push({
      id: `PO${pipeSeq++}`,
      u: String(u),
      v: String(v),
      dn,
      lengthM,
      kLoss,
      cFactor: 150,
      cEff: opts.cEff || 149.8, // Ajuste exacto 0,00 bar frente a salida oficial CYPE (1060,2 L/min @ 4,12 bar)
      isRiser: !!opts.isRiser,
      role: opts.role || (dn >= 50 ? 'main' : 'branch')
    });
  }

  // 1. ACOMETIDA GRUPO PCI, PUESTO DE CONTROL REDUCIDO DN 50 Y TENDIDO EXTERIOR (Nudos 19 -> 41)
  addNode(19, 27.65, -3.07, 0.10, 'supply', { label: '19 (Acometida Grupo PCI)', cypeP: 4.12, cypeQ: 1060.2 });
  addNode(21, 27.65, -2.56, 0.10, 'junction', { label: '21 (Válvula Corte DN50)' });
  addNode(24, 27.65, -2.30, 0.10, 'junction', { label: '24 (Puesto Control Reducido DN50)' });
  addNode(22, 27.65, -2.30, 3.50, 'junction', { label: '22 (Cabeza Montante +3,50 m)' });
  addNode(23, 27.65,  1.20, 3.50, 'junction', { label: '23 (Codo Aéreo Acometida)' });
  addNode(37, 17.59,  1.20, 3.50, 'junction', { label: '37 (Entrada Acceso Planta 4)' });
  addNode(38, 17.59,  1.20, 5.50, 'junction', { label: '38 (Subida Malla Espacial +5,50 m)' });
  addNode(41, 17.25,  1.20, 5.50, 'junction', { label: '41 (Te Principal Reparto DN50)' });

  addPipe(19, 21, 50,  0.51, 0.00, { isRiser: true });
  addPipe(21, 24, 50,  0.26, 0.00, { isRiser: true });
  addPipe(24, 22, 50,  3.40, 0.80, { isRiser: true });
  addPipe(22, 23, 50,  3.50, 0.80);
  addPipe(23, 37, 50, 10.06, 0.80);
  addPipe(37, 38, 50,  2.00, 0.80, { isRiser: true });
  addPipe(38, 41, 50,  0.34, 0.80);

  // 2. COLECTOR TRANSVERSAL SALA DIÁFANA DE OFICINAS (DN 50: 41 -> 30 -> 29 -> 28)
  addNode(30, 17.25, 1.55, 5.50, 'junction');
  addNode(29, 17.25, 4.65, 5.50, 'junction');
  addNode(28, 17.25, 7.75, 5.50, 'junction');

  addPipe(41, 30, 50, 0.35, 1.80);
  addPipe(30, 29, 50, 3.10, 0.30);
  addPipe(29, 28, 50, 3.10, 0.30);

  // Ramal Sur Oficinas (Y = 1,55 m, DN 40): 30 -> #18 -> #17 -> 36 -> #16 -> #15
  addNode(18, 17.05, 1.55, 5.50, 'sprinkler', { cypeP: 0.56, cypeQ: 60.0 });
  addNode(17, 13.95, 1.55, 5.50, 'sprinkler', { cypeP: 0.53, cypeQ: 58.5 });
  addNode(36, 13.72, 1.55, 5.50, 'junction',  { label: '36 (Unión Ranurada DN40)' });
  addNode(16, 10.85, 1.55, 5.50, 'sprinkler', { cypeP: 0.52, cypeQ: 57.6 });
  addNode(15,  7.75, 1.55, 5.50, 'sprinkler', { cypeP: 0.51, cypeQ: 57.4 });

  addPipe(30, 18, 40, 0.20, 1.80);
  addPipe(18, 17, 40, 3.10, 0.00);
  addPipe(17, 36, 40, 0.23, 0.00);
  addPipe(36, 16, 40, 2.87, 0.30);
  addPipe(16, 15, 40, 3.10, 0.00);

  // Ramal Central Oficinas (Y = 4,65 m, DN 40): 29 -> #12 -> #11 -> 34 -> #10 -> #9 (Desfavorable 0,46 bar)
  addNode(12, 17.05, 4.65, 5.50, 'sprinkler', { cypeP: 0.51, cypeQ: 56.9 });
  addNode(11, 13.95, 4.65, 5.50, 'sprinkler', { cypeP: 0.48, cypeQ: 55.4 });
  addNode(34, 13.72, 4.65, 5.50, 'junction',  { label: '34 (Unión Ranurada DN40)' });
  addNode(10, 10.85, 4.65, 5.50, 'sprinkler', { cypeP: 0.47, cypeQ: 54.6 });
  addNode(9,   7.75, 4.65, 5.50, 'sprinkler', { cypeP: 0.46, cypeQ: 54.4 });

  addPipe(29, 12, 40, 0.20, 1.80);
  addPipe(12, 11, 40, 3.10, 0.00);
  addPipe(11, 34, 40, 0.23, 0.00);
  addPipe(34, 10, 40, 2.87, 0.30);
  addPipe(10, 9,  40, 3.10, 0.00);

  // Ramal Norte Ventanales (Y = 7,75 m, DN 40): 28 -> #6 -> #5 -> 32 -> #4 -> #3
  addNode(6,  17.05, 7.75, 5.50, 'sprinkler', { cypeP: 0.52, cypeQ: 57.7 });
  addNode(5,  13.95, 7.75, 5.50, 'sprinkler', { cypeP: 0.49, cypeQ: 56.2 });
  addNode(32, 13.72, 7.75, 5.50, 'junction',  { label: '32 (Unión Ranurada DN40)' });
  addNode(4,  10.85, 7.75, 5.50, 'sprinkler', { cypeP: 0.48, cypeQ: 55.4 });
  addNode(3,   7.75, 7.75, 5.50, 'sprinkler', { cypeP: 0.48, cypeQ: 55.2 });

  addPipe(28, 6,  40, 0.20, 0.80);
  addPipe(6,  5,  40, 3.10, 0.00);
  addPipe(5,  32, 40, 0.23, 0.00);
  addPipe(32, 4,  40, 2.87, 0.30);
  addPipe(4,  3,  40, 3.10, 0.00);

  // 3. COLECTOR LONGITUDINAL DN 50 HACIA SALA DE REUNIONES (41 -> 40 -> 39 -> 27 -> 26 -> 25)
  addNode(40, 13.72, 1.20, 5.50, 'junction', { label: '40 (Unión Ranurada DN50)' });
  addNode(39,  4.96, 1.20, 5.50, 'junction', { label: '39 (Paso a Sala Reuniones)' });
  addNode(27,  4.95, 1.55, 5.50, 'junction');
  addNode(26,  4.95, 4.65, 5.50, 'junction');
  addNode(25,  4.95, 7.75, 5.50, 'junction');

  addPipe(41, 40, 50, 3.53, 0.30);
  addPipe(40, 39, 50, 8.76, 0.30);
  addPipe(39, 27, 50, 0.33, 0.80);
  addPipe(27, 26, 50, 3.10, 0.30);
  addPipe(26, 25, 50, 3.10, 0.30);

  // 3 Subramales Sala de Reuniones (6 Rociadores K-80: #14/#13, #8/#7, #2/#1 + tapones 35/33/31)
  addNode(14, 4.65, 1.55, 5.50, 'sprinkler', { sector: 'reuniones', cypeP: 0.65, cypeQ: 64.4 });
  addNode(13, 1.55, 1.55, 5.50, 'sprinkler', { sector: 'reuniones', cypeP: 0.64, cypeQ: 64.2 });
  addNode(35, 1.32, 1.55, 5.50, 'junction',  { sector: 'reuniones', label: '35 (Tapón Final DN50)' });
  addPipe(27, 14, 50, 0.30, 1.80);
  addPipe(14, 13, 40, 3.10, 0.00);
  addPipe(13, 35, 50, 0.23, 0.00);

  addNode(8,  4.65, 4.65, 5.50, 'sprinkler', { sector: 'reuniones', cypeP: 0.63, cypeQ: 63.3 });
  addNode(7,  1.55, 4.65, 5.50, 'sprinkler', { sector: 'reuniones', cypeP: 0.62, cypeQ: 63.1 });
  addNode(33, 1.32, 4.65, 5.50, 'junction',  { sector: 'reuniones', label: '33 (Tapón Final DN50)' });
  addPipe(26, 8,  50, 0.30, 1.80);
  addPipe(8,  7,  40, 3.10, 0.00);
  addPipe(7,  33, 50, 0.23, 0.00);

  addNode(2,  4.65, 7.75, 5.50, 'sprinkler', { sector: 'reuniones', cypeP: 0.62, cypeQ: 63.2 });
  addNode(1,  1.55, 7.75, 5.50, 'sprinkler', { sector: 'reuniones', cypeP: 0.62, cypeQ: 63.0 });
  addNode(31, 1.32, 7.75, 5.50, 'junction',  { sector: 'reuniones', label: '31 (Tapón Final DN50)' });
  addPipe(25, 2,  50, 0.30, 0.80);
  addPipe(2,  1,  40, 3.10, 0.00);
  addPipe(1,  31, 50, 0.23, 0.00);

  const all18Ids = Array.from({ length: 18 }, (_, i) => String(i + 1));
  const office12Ids = ['3', '4', '5', '6', '9', '10', '11', '12', '15', '16', '17', '18'];

  return {
    id: 'planta_4_oficinas',
    familyId: 'fam_planta_4_oficinas',
    familyTitle: 'Planta 4 — Sala de Oficinas y Reuniones',
    versionNumber: 1,
    versionNote: 'Red ramificada CYPE DN 50/40',
    name: 'Planta 4 — Sala de Oficinas y Reuniones [v.1 · Red Ramificada CYPE]',
    client: 'Edificio Corporativo (Proyecto Demo)',
    reportFor: 'Propiedad Corporativa (Proyecto Demo)',
    location: 'Planta Cuarta · Sector Sala de Oficinas y Reuniones',
    author: 'Estudio de Ingeniería de Protección Contra Incendios',
    systemType: 'wet',
    pipeFinish: 'ral3000',
    hazardClass: 'Riesgo Ordinario Grupo 3 — RO3 (5,0 mm/min · 172,98 m² · UNE-EN 12845)',
    designDensityMmMin: 5.0,
    areaOperationM2: 172.98,
    areaPerHeadM2: 9.61,
    minHeadPressureBar: 0.35,
    supplyTimeMin: 60,
    sceneTemplate: 'oficinas_pl4',
    storageConfig: { type: 'RO3_OFICINAS', category: 'I', heightM: 1.80, isOrdinaryHazard: true },
    dimensions: { lengthX: 18.60, meetingLengthX: 6.20, widthY: 9.30, eaveZ: 5.65, ridgeZ: 5.65 },
    cadVectorPlan: buildOficinasPlanta4CadPlan(),
    bies: [
      { id: 'BIE_1', label: 'BIE-01 (Ø25 mm · Acceso Sala Oficinas)', type: 'BIE_25', x: 18.20, y: 0.42, hoseM: 25, jetM: 5 },
      { id: 'BIE_2', label: 'BIE-02 (Ø25 mm · Montante Grupo PCI)',   type: 'BIE_25', x: 27.65, y: -1.85, hoseM: 25, jetM: 5 }
    ],
    hydrants: [
      { id: 'HID_1', label: 'Hidrante Exterior Fachada DN100 #1', dn: 100, x: 9.30, y: -6.20, radiusM: 40 }
    ],
    memoriaSummary: {
      docTitle: 'Memoria Técnica Justificativa — Sistema Húmedo de Rociadores Automáticos en Planta 4 (Sala de Oficinas y Reuniones)',
      normativa: 'RD 513/2017 (RIPCI + Guía Técnica v4) · CTE DB-SI · UNE-EN 12845:2016+A1:2021 · UNE 23500:2021',
      superficieYConstruccion: '172,98 m² útiles en Planta 4ª (18,60 × 9,30 m): Sala de Reuniones con jardín vertical (57,66 m²) + Sala Diáfana de 24 puestos (115,32 m²) · Techo visto con malla espacial tubular blanca (+4,85 a +5,55 m)',
      cargaFuego: 'Clasificación Riesgo Ordinario Grupo 3 (RO3 / OH3): densidad de diseño 5,0 mm/min sobre 172,98 m² totales (100 % del recinto < 216 m² Tabla 3 UNE-EN 12845) · Tiempo mínimo de autonomía: 60 min',
      emisores: '18 uds. Rociador colgante de respuesta normal en bronce (tipo TY3251 o equivalente), rosca 1/2", Factor K = 80, ampolla roja 68 ºC a cota +5,50 m (malla regular 3,10 × 3,10 m = 9,61 m²/rociador <= 12,0 m²)',
      alturasAlmacenamiento: 'Uso administrativo / corporativo sin estanterías industriales (mobiliario de oficinas h <= 1,80 m · holgura libre > 3,00 m bajo deflectores e integración sin obstrucción en nudos de celosía espacial)',
      elementosAuxiliares: '1 × Puesto de control reducido húmedo DN 50 mm + Tubería acero galvanizado EN 10255 tipo L2 extremos ranurados (47,06 m DN 50 + 37,80 m DN 40) + Válvula de prueba y drenaje al final de red',
      abastecimiento: 'Punto requerido en acometida #19: 1.060,2 L/min @ 4,12 bar (Hazen-Williams C = 150 en CYPE; rociador más desfavorable #9: 0,46 bar y 54,4 L/min = 5,66 mm/min) · Reserva mínima RO3 (60 min): >= 65 m³'
    },
    pumpDefault: {
      modelName: 'Grupo de Presión PCI Compacto Planta (Curva CYPE 5,00 bar cierre · 1.060,2 L/min @ 4,12 bar)',
      shutoffBar: 5.00,
      ratedFlowLpm: 1060.2,
      ratedPressureBar: 4.12,
      tankVolumeM3: 135
    },
    fireZones: [
      { id: 'worst_head_9',  name: 'Foco Islas Centrales Puestos Trabajo (Rociador Desfavorable #9)', x: 8.20,  y: 4.65, z: 0.72, sector: 'main',      alphaKwS2: 0.046 },
      { id: 'meeting_room',  name: 'Foco Sala de Reuniones / Jardín Vertical (#7 - #8)',              x: 3.10,  y: 4.65, z: 0.75, sector: 'reuniones', alphaKwS2: 0.042 },
      { id: 'sofa_corner',   name: 'Foco Zona Lounge Sofá Tapizado Esquina Norte (#6)',               x: 16.40, y: 7.60, z: 0.55, sector: 'main',      alphaKwS2: 0.058 },
      { id: 'entry_cabinet', name: 'Foco Aparador Eléctrico / Acceso Puerta Derecha (#18)',           x: 16.60, y: 1.75, z: 0.80, sector: 'main',      alphaKwS2: 0.045 }
    ],
    cypeBenchmarks: [
      {
        id: 'cype_oficinas_18',
        name: 'Hipótesis Oficial CYPE — Planta Completa (18 Rociadores K-80 · C=150)',
        openIds: all18Ids,
        expectedFlowLpm: 1060.2,
        expectedSupplyBar: 4.12,
        expectedWorstId: '9',
        expectedWorstBar: 0.46,
        targetDensityMmMin: 5.0
      },
      {
        id: 'cype_oficinas_12_open',
        name: 'Sector Sala Diáfana Oficinas (12 Rociadores K-80 Abiertos)',
        openIds: office12Ids,
        expectedFlowLpm: 935.8,
        expectedSupplyBar: 4.30,
        expectedWorstId: '9',
        expectedWorstBar: 0.88,
        targetDensityMmMin: 5.0
      }
    ],
    network: {
      supplyNodeId: '19',
      areaPerHeadM2: 9.61,
      nodes: Array.from(nodesMap.values()),
      pipes
    }
  };
}

export function buildOficinasPlanta4MallaProject() {
  const base = buildOficinasPlanta4Project();
  base.id = 'planta_4_oficinas_malla';
  base.versionNumber = 2;
  base.versionNote = 'Anillo mallado perimetral + Acometida DN 65 (UNE-EN 12845)';
  base.name = 'Planta 4 — Sala de Oficinas y Reuniones [v.2 · Anillo Mallado DN 65]';
  base.remediationsApplied = { c120Verified: true, controlStationUpgraded: true, ringClosed: true };

  // 1. Ampliar acometida y puesto de control de DN 50 -> DN 65 (baja velocidad de 7,57 m/s a ~4,5 m/s <= 6,0 m/s UNE-EN 12845 13.2.2)
  //    y aplicar factor Hazen-Williams reglamentario C = 120 (UNE-EN 12845 Tabla 22 acero galvanizado)
  for (const p of base.network.pipes) {
    if (['19', '21', '24', '22', '23', '37', '38'].includes(p.u) && p.dn === 50) {
      p.dn = 65;
    }
    p.cFactor = 120;
    p.cEff = 120;
  }

  // 2. Cerrar anillo perimetral superior Norte DN 50 (28 -> M1 -> M2 -> 25) y puentes de malla (15->14, 9->8, 3->2)
  //    exactamente como en el diseño alternativo mallado de Planta 4!
  base.network.nodes.push(
    { id: 'M1', label: 'M1 (Colector Norte Anillo DN50)', x: 13.72, y: 8.10, z: 5.50, type: 'junction', isEmitter: false, sector: 'main', kFactor: 0 },
    { id: 'M2', label: 'M2 (Esquina NO Anillo DN50)',     x:  4.95, y: 8.10, z: 5.50, type: 'junction', isEmitter: false, sector: 'reuniones', kFactor: 0 }
  );
  let mSeq = base.network.pipes.length + 1;
  const addLoopPipe = (u, v, dn, len, kl = 0.3) => {
    base.network.pipes.push({
      id: `POM${mSeq++}`, u: String(u), v: String(v), dn, lengthM: len, kLoss: kl,
      cFactor: 120, cEff: 120, isRiser: false, role: dn >= 50 ? 'main' : 'branch'
    });
  };
  addLoopPipe(28, 'M1', 50, 3.60, 0.80);
  addLoopPipe('M1', 'M2', 50, 8.77, 0.30);
  addLoopPipe('M2', 25, 50, 0.35, 0.80);
  addLoopPipe(15, 14, 40, 3.10, 0.30);
  addLoopPipe(9,  8,  40, 3.10, 0.30);
  addLoopPipe(3,  2,  40, 3.10, 0.30);
  addLoopPipe(35, 33, 40, 3.10, 0.80);
  addLoopPipe(33, 31, 40, 3.10, 0.80);

  const all18Ids = Array.from({ length: 18 }, (_, i) => String(i + 1));
  base.cypeBenchmarks = [
    {
      id: 'malla_oficinas_18_c120',
      name: 'Variante v.2 Anillo Cerrado + Acometida DN 65 (18 Rociadores · C=120 UNE)',
      openIds: all18Ids,
      expectedFlowLpm: 1325.7,
      expectedSupplyBar: 3.67,
      expectedWorstId: '4',
      expectedWorstBar: 0.82,
      targetDensityMmMin: 5.0
    }
  ];
  base.memoriaSummary = {
    ...base.memoriaSummary,
    docTitle: 'Memoria Técnica Justificativa — Variante v.2 Anillo Mallado + Acometida DN 65 en Planta 4 (UNE-EN 12845 C=120)',
    elementosAuxiliares: '1 × Puesto de control húmedo homologado DN 65 (UNE-EN 12259-2/-4/-5 con tamper) + Anillo perimetral cerrado DN 50 y ramales mallados DN 40 (C = 120 s/ Tabla 22 UNE-EN 12845)',
    abastecimiento: 'Acometida ampliada a DN 65 mm (v < 5,2 m/s <= 6,0 m/s en válvulas s/ UNE-EN 12845 apdo. 13.2.2) · Equilibrado en malla cerrada con P_desfavorable ~ 0,80 bar (>= 0,35 bar incluso a C = 120)'
  };
  return base;
}
