// ============================================================================
// GENERADOR GRATUITO DE MODELOS OFICIALES NIST FDS v6 + SMOKEVIEW (SUSTITUTO PYROSIM 0 €)
// Y PUENTE DE EJECUCIÓN CLOUD 100% GRATUITA EN GITHUB ACTIONS + GRAFICADOR CSV
// Cumple metodología de Diseño Basado en Prestaciones:
//  - RD 164/2025 (Nuevo RSCIEI) Art. 5.1.b, Art. 10.3 y Anexo V
//  - UNE-ISO 23932:2017 · UNE-ISO 16733-1:2017 · UNE-ISO 16730-1:2017 (V&V NIST FDS)
// ============================================================================

/**
 * Redondea el número de celdas IJK al entero Poisson-óptimo más próximo (2^a * 3^b * 5^c) exigido por el solver FFT de NIST FDS
 */
function snapPoissonGridCount(targetN) {
  const nMin = Math.max(12, Math.round(targetN));
  for (let n = nMin; n <= nMin + 60; n++) {
    let rem = n;
    while (rem % 2 === 0) rem /= 2;
    while (rem % 3 === 0) rem /= 3;
    while (rem % 5 === 0) rem /= 5;
    if (rem === 1) return n;
  }
  return nMin;
}

const FUEL_PRESETS = {
  HEXAMINE_PLASTIC: {
    formula: 'C=6., H=12., N=4., O=0.2',
    sootYield: 0.065,
    coYield: 0.024,
    heatOfCombustion: 30000,
    hrrpuaKwM2: 1250,
    desc: 'Hexamina (H228) + Big-Bag Polipropileno'
  },
  HEPTANE_ADR: {
    formula: 'C=7., H=16.',
    sootYield: 0.037,
    coYield: 0.010,
    heatOfCombustion: 44600,
    hrrpuaKwM2: 1850,
    desc: 'N-Heptano / Disolvente Inflamable Cisterna ADR'
  },
  WOOD_PALLETS: {
    formula: 'C=3.4, H=6.2, O=2.5',
    sootYield: 0.015,
    coYield: 0.004,
    heatOfCombustion: 17500,
    hrrpuaKwM2: 750,
    desc: 'Palets Madera + Embalaje Celulósico (Cat. II)'
  },
  POLYURETHANE_CAT4: {
    formula: 'C=6.3, H=7.1, N=1.0, O=2.1',
    sootYield: 0.130,
    coYield: 0.042,
    heatOfCombustion: 26200,
    hrrpuaKwM2: 1450,
    desc: 'Espuma Poliuretano / Plástico Expandido (Cat. IV)'
  }
};

export function generateOfficialNistFdsInput(project, simState = {}, opts = {}) {
  const dx = parseFloat(opts.cellSizeM || 0.20);
  const tEnd = parseFloat(opts.durationSec || 300);
  const fuelKey = opts.fuelKey || (project.sceneTemplate === 'camiones' ? 'HEPTANE_ADR' : 'HEXAMINE_PLASTIC');
  const fuel = FUEL_PRESETS[fuelKey] || FUEL_PRESETS.HEXAMINE_PLASTIC;

  const dim = project.dimensions || { lengthX: 40, widthY: 20, eaveZ: 7.5, ridgeZ: 9.0 };
  const xMin = -1.0;
  const xMax = Math.ceil(dim.lengthX + 1.0);
  const yMin = -1.0;
  const yMax = Math.ceil(dim.widthY + 1.0);
  const zMin = 0.0;
  const zMax = Math.ceil((dim.ridgeZ || dim.eaveZ + 1.2) + 0.8);

  const iCells = snapPoissonGridCount((xMax - xMin) / dx);
  const jCells = snapPoissonGridCount((yMax - yMin) / dx);
  const kCells = snapPoissonGridCount((zMax - zMin) / dx);

  const safeChid = (project.id || 'pci3d_fds').replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 34);
  const cleanTitle = (project.name || 'Modelo Prestacional PCI 3D').replace(/'/g, '');

  // Foco de incendio activo o primera zona predefinida
  const firstFire = (simState?.fires && simState.fires.length > 0)
    ? simState.fires[0]
    : (project.fireZones && project.fireZones[0]) || { x: dim.lengthX * 0.4, y: dim.widthY * 0.5, z: 0, alphaKwS2: 0.085 };
  const fx = Number(firstFire.x || 10).toFixed(2);
  const fy = Number(firstFire.y || 8).toFixed(2);
  const fz = Number(firstFire.z || 0).toFixed(2);
  const burnerHalf = 1.0; // Quemador 2,0 m × 2,0 m = 4,0 m²
  const qPeakKw = 4.0 * fuel.hrrpuaKwM2;
  const alpha = parseFloat(simState?.alphaKwS2 ?? simState?.fireGrowth ?? firstFire.alphaKwS2 ?? 0.085);
  // En FDS TAU_Q < 0 indica crecimiento parabólico t^2 hasta alcanzar HRRPUA en |TAU_Q| segundos: Q(t) = Q_max * (t / |TAU_Q|)^2 => |TAU_Q| = sqrt(Q_max / alpha)
  const tauQ = -Math.round(Math.sqrt(qPeakKw / Math.max(0.01, alpha)));

  const lines = [];
  lines.push(`&HEAD CHID='${safeChid}', TITLE='${cleanTitle} - RD 164/2025 Art. 10.3 (UNE-ISO 16730-1)' /`);
  lines.push(``);
  lines.push(`! ==========================================================================`);
  lines.push(`! GENERADO AUTOMÁTICAMENTE POR PLATAFORMA PCI 3D STUDIO v2 (0,00 EUR)`);
  lines.push(`! Motor destino: NIST Fire Dynamics Simulator (FDS v6.9+) + Smokeview`);
  lines.push(`! Malla Poisson FFT exacta: ${iCells} x ${jCells} x ${kCells} = ${(iCells * jCells * kCells).toLocaleString('es-ES')} celdas (dx ~ ${dx.toFixed(2)} m)`);
  lines.push(`! ==========================================================================`);
  lines.push(`&TIME T_END=${tEnd.toFixed(1)} /`);
  lines.push(`&DUMP DT_HRR=2.0, DT_DEVC=2.0, DT_SLCF=5.0, NFRAMES=300 /`);
  lines.push(`&MESH ID='MESH_MAIN', IJK=${iCells},${jCells},${kCells}, XB=${xMin.toFixed(1)},${xMax.toFixed(1)},${yMin.toFixed(1)},${yMax.toFixed(1)},${zMin.toFixed(1)},${zMax.toFixed(1)} /`);
  lines.push(``);

  if (project.sceneTemplate === 'camiones') {
    lines.push(`! Isla exterior abierta: contornos abiertos a atmósfera`);
    lines.push(`&VENT MB='XMIN', SURF_ID='OPEN' /`);
    lines.push(`&VENT MB='XMAX', SURF_ID='OPEN' /`);
    lines.push(`&VENT MB='YMIN', SURF_ID='OPEN' /`);
    lines.push(`&VENT MB='YMAX', SURF_ID='OPEN' /`);
    lines.push(`&VENT MB='ZMAX', SURF_ID='OPEN' /`);
  } else {
    lines.push(`! Cerramientos de nave industrial + cubierta y huecos de fachada`);
    lines.push(`&OBST ID='MURO_NORTE', XB=0.0,${dim.lengthX.toFixed(2)},${dim.widthY.toFixed(2)},${(dim.widthY + 0.25).toFixed(2)},0.0,${dim.eaveZ.toFixed(2)}, COLOR='GRAY 60' /`);
    lines.push(`&OBST ID='MURO_SUR',   XB=0.0,${dim.lengthX.toFixed(2)},-0.25,0.0,0.0,${dim.eaveZ.toFixed(2)}, COLOR='GRAY 60' /`);
    lines.push(`&OBST ID='MURO_OESTE', XB=-0.25,0.0,0.0,${dim.widthY.toFixed(2)},0.0,${dim.eaveZ.toFixed(2)}, COLOR='GRAY 60' /`);
    lines.push(`&OBST ID='CUBIERTA',   XB=0.0,${dim.lengthX.toFixed(2)},0.0,${dim.widthY.toFixed(2)},${(dim.ridgeZ - 0.25).toFixed(2)},${dim.ridgeZ.toFixed(2)}, COLOR='SILVER' /`);
    lines.push(`&VENT MB='XMAX', SURF_ID='OPEN' /`);
  }

  lines.push(``);
  lines.push(`! Reacción química de combustión (${fuel.desc})`);
  lines.push(`&REAC ID='FUEL_REAC', ${fuel.formula}, SOOT_YIELD=${fuel.sootYield}, CO_YIELD=${fuel.coYield}, HEAT_OF_COMBUSTION=${fuel.heatOfCombustion}. /`);
  lines.push(`&SURF ID='FIRE_BURNER', COLOR='RED', HRRPUA=${fuel.hrrpuaKwM2}., TAU_Q=${tauQ}. /`);
  lines.push(``);

  // Geometría específica del escenario
  if (project.sceneTemplate === 'nave12') {
    lines.push(`! Forjado Altillo R-60 (X = 39,50..49,50 m, cota +3,10 m) y Estanterías ST4 (h = 5,60 m)`);
    lines.push(`&OBST ID='FORJADO_ALTILLO_R60', XB=39.50,49.50,0.00,20.00,2.95,3.25, COLOR='SLATE GRAY' /`);
    for (const ry of [1.1, 6.2, 13.4, 18.5]) {
      lines.push(`&OBST ID='RACK_ST4_Y${Math.round(ry * 10)}', XB=5.00,35.50,${(ry - 0.6).toFixed(2)},${(ry + 0.6).toFixed(2)},0.20,5.60, COLOR='ORANGE' /`);
    }
  } else if (project.sceneTemplate === 'camiones') {
    lines.push(`! Cisterna Química ADR Inoxidable y Pasarela Superior +2,44 m`);
    lines.push(`&OBST ID='CISTERNA_ADR', XB=1.20,10.60,-2.75,-0.35,1.05,3.25, COLOR='SILVER' /`);
    lines.push(`&OBST ID='PASARELA_244', XB=2.30,7.00,0.00,1.46,2.40,2.50, COLOR='STEEL BLUE' /`);
  }

  lines.push(``);
  lines.push(`! Foco de diseño seleccionado (UNE-ISO 16733-1 curva alfa*t^2 con alfa = ${alpha} kW/s^2)`);
  lines.push(`&OBST ID='FOCO_INCENDIO', XB=${(firstFire.x - burnerHalf).toFixed(2)},${(firstFire.x + burnerHalf).toFixed(2)},${(firstFire.y - burnerHalf).toFixed(2)},${(firstFire.y + burnerHalf).toFixed(2)},${fz},${(parseFloat(fz) + 0.40).toFixed(2)}, SURF_IDS='FIRE_BURNER','INERT','INERT' /`);
  lines.push(``);

  // Partículas Lagrangianas de agua y propiedades de rociadores/pulverizadores CYPE
  const emitters = (project.network?.nodes || []).filter(n => n.isEmitter);
  const isDeluge = project.systemType === 'deluge';
  const defK = emitters[0]?.kFactor || 80;
  const defRti = emitters[0]?.rti || 95;
  const defTemp = emitters[0]?.bulbTempC || 68;
  const opBar = Math.max(1.4, project.minHeadPressureBar || 1.5);

  lines.push(`! Gotas Lagrangianas de extinción y propiedades de emisores reales CYPE`);
  lines.push(`&PART ID='GOTAS_PCI', WATER=.TRUE., DIAMETER=750., MONODISPERSE=.FALSE. /`);
  lines.push(`&PROP ID='PROP_CYPE_MAIN', QUANTITY='SPRINKLER LINK TEMPERATURE', K_FACTOR=${defK.toFixed(1)}, RTI=${defRti.toFixed(0)}., ACTIVATION_TEMPERATURE=${isDeluge ? '350.0' : defTemp.toFixed(1)}, OPERATING_PRESSURE=${opBar.toFixed(2)}, PART_ID='GOTAS_PCI', SPRAY_ANGLE=30.,80. /`);

  if (isDeluge && project.detectors && project.detectors.length > 0) {
    lines.push(`&PROP ID='PROP_FENWAL_88C', QUANTITY='LINK TEMPERATURE', RTI=32., ACTIVATION_TEMPERATURE=88.0 /`);
    project.detectors.forEach((d, idx) => {
      lines.push(`&DEVC ID='DET_${idx + 1}', XYZ=${d.x.toFixed(2)},${d.y.toFixed(2)},${d.z.toFixed(2)}, PROP_ID='PROP_FENWAL_88C' /`);
    });
    const detIds = project.detectors.map((_, i) => `'DET_${i + 1}'`).join(',');
    lines.push(`&CTRL ID='DELUGE_Z1_Z2', FUNCTION_TYPE='AT_LEAST', N=2, INPUT_ID=${detIds} /`);
  }

  lines.push(``);
  lines.push(`! Red completa de ${emitters.length} emisores exportada desde coordenadas 3D CYPE`);
  emitters.slice(0, 160).forEach((em) => {
    const ctrlAttr = (isDeluge && project.detectors?.length > 0) ? `, CTRL_ID='DELUGE_Z1_Z2'` : '';
    lines.push(`&DEVC ID='EM_${em.id}', XYZ=${em.x.toFixed(2)},${em.y.toFixed(2)},${em.z.toFixed(2)}, PROP_ID='PROP_CYPE_MAIN'${ctrlAttr} /`);
  });

  lines.push(``);
  lines.push(`! Sondas de Tenabilidad Humana ASET vs RSET a Z = 1,80 m (UNE-ISO 23932 / RD 164/2025 Art. 10.3)`);
  lines.push(`&DEVC ID='ASET_TEMP_PASILLO', XYZ=${(dim.lengthX * 0.5).toFixed(2)},${(dim.widthY * 0.5).toFixed(2)},1.80, QUANTITY='TEMPERATURE' /`);
  lines.push(`&DEVC ID='ASET_VIS_PASILLO',  XYZ=${(dim.lengthX * 0.5).toFixed(2)},${(dim.widthY * 0.5).toFixed(2)},1.80, QUANTITY='VISIBILITY' /`);
  lines.push(`&DEVC ID='TEMP_BAJO_CUBIERTA', XYZ=${fx},${fy},${(dim.ridgeZ - 0.45).toFixed(2)}, QUANTITY='TEMPERATURE' /`);
  lines.push(``);
  lines.push(`! Planos de corte 2D para Smokeview (&SLCF)`);
  lines.push(`&SLCF PBY=${fy}, QUANTITY='TEMPERATURE', VECTOR=.TRUE. /`);
  lines.push(`&SLCF PBY=${fy}, QUANTITY='VISIBILITY' /`);
  lines.push(`&SLCF PBZ=1.80, QUANTITY='TEMPERATURE' /`);
  lines.push(``);
  lines.push(`&TAIL /`);

  return {
    chid: safeChid,
    fileName: `${safeChid}.fds`,
    fdsText: lines.join('\n')
  };
}

/**
 * Dispara la ejecución gratuita de NIST FDS v6 en la nube mediante GitHub Actions (workflow_dispatch)
 */
export async function dispatchFdsToGithubActions({ repo, token, fdsText, chid }) {
  const cleanRepo = (repo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, '');
  if (!cleanRepo.includes('/')) {
    throw new Error('Introduce tu repositorio en formato "usuario/repositorio".');
  }
  if (!token || token.trim().length < 10) {
    throw new Error('Introduce un Personal Access Token (PAT) de GitHub con permiso "workflow".');
  }

  const resp = await fetch(`https://api.github.com/repos/${cleanRepo}/actions/workflows/nist-fds-cloud.yml/dispatches`, {
    method: 'POST',
    headers: {
      'Accept': 'application/vnd.github+json',
      'Authorization': `Bearer ${token.trim()}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      ref: 'main',
      inputs: {
        chid: chid || 'pci3d_case',
        fds_base64: btoa(unescape(encodeURIComponent(fdsText)))
      }
    })
  });

  if (!resp.ok) {
    const errTxt = await resp.text();
    throw new Error(`GitHub API (${resp.status}): ${errTxt.slice(0, 160)}`);
  }
  return {
    ok: true,
    actionsUrl: `https://github.com/${cleanRepo}/actions`
  };
}

/**
 * Parsea un archivo CSV oficial de NIST FDS (_hrr.csv o _devc.csv) y dibuja las curvas en canvas
 */
export function parseAndPlotFdsCsv(csvText, canvas) {
  const rawLines = csvText.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (rawLines.length < 3) throw new Error('El archivo CSV de FDS no contiene suficientes filas de datos.');

  // En FDS la fila 1 son unidades (s, kW, C...) y la fila 2 son cabeceras (Time, HRR, ...)
  let headerIdx = 0;
  for (let i = 0; i < Math.min(5, rawLines.length); i++) {
    if (/Time/i.test(rawLines[i])) { headerIdx = i; break; }
  }
  const headers = rawLines[headerIdx].split(',').map(s => s.replace(/"/g, '').trim());
  const rows = [];
  for (let r = headerIdx + 1; r < rawLines.length; r++) {
    const vals = rawLines[r].split(',').map(Number);
    if (vals.length >= 2 && isFinite(vals[0]) && isFinite(vals[1])) rows.push(vals);
  }
  if (rows.length === 0) throw new Error('No se encontraron series numéricas válidas en el CSV.');

  canvas.style.display = 'block';
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, w, h);

  const tMax = Math.max(1, rows[rows.length - 1][0]);
  let yMax = 10;
  for (const r of rows) yMax = Math.max(yMax, r[1]);
  yMax *= 1.12;

  const padL = 46, padR = 14, padT = 22, padB = 22;
  const pw = w - padL - padR;
  const ph = h - padT - padB;

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  for (let g = 0; g <= 4; g++) {
    const py = padT + (g / 4) * ph;
    ctx.beginPath(); ctx.moveTo(padL, py); ctx.lineTo(w - padR, py); ctx.stroke();
  }

  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  rows.forEach((r, idx) => {
    const px = padL + (r[0] / tMax) * pw;
    const py = padT + ph - (r[1] / yMax) * ph;
    if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 10.5px monospace';
  ctx.fillText(`RESULTADO OFICIAL NIST FDS: ${headers[1] || 'HRR / Temp'} (pico ${ (yMax / 1.12).toFixed(1) }) vs Tiempo (${tMax.toFixed(0)} s)`, padL, 14);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '9.5px monospace';
  ctx.fillText('0 s', padL, h - 6);
  ctx.fillText(`${tMax.toFixed(0)} s`, w - padR - 28, h - 6);
}
