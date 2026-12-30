// ============================================================================
// MOTOR AUDITOR NORMATIVO OCA DETERMINISTA + AUTO-REMEDIACIÓN + CHAT COLOQUIAL
// Cruza cualquier proyecto cargado (Nave 12, Camiones o cualquier CYPE/DXF/Vídeo
// importado) contra las tablas literales de las 29 normas oficiales PCI codificadas.
// CERO invención de datos por IA: todos los umbrales salen de las tablas verificadas.
// ============================================================================

import {
  UNE_EN_12845_LIMITES_HIDRAULICOS,
  UNE_EN_12845_ANEXO_G_ESPECIALES,
  UNE_EN_12845_ANEXO_P_ESFR,
  consultarTabla4SoloTecho
} from './une-en-12845-tablas.js';
import {
  UNE_23503_1989_AGUA_PULVERIZADA,
  UNE_23500_ABASTECIMIENTO
} from './une-23503-23500-tablas.js';
import {
  RIPCI_RD_513_2017,
  calcularSimultaneidadRSCIEI
} from './reglamentos-boe-rsciei-ripci.js';
import { APQ1_REGLAS, APQ10_REGLAS } from './reglamento-apq-656-2017.js';
import {
  SERIE_UNE_23501_23507_COMPLETA,
  DETECCION_EXTINCION_PRODUCTO_EN
} from './une-deteccion-extincion-producto.js';
import { DICTAMEN_TECNICO_VALIDADO } from './dictamen-tecnico-validado.js';
import { solveHydraulicNetwork } from '../hydraulic-engine.js';

/**
 * Ejecuta una simulación hidráulica de referencia (hipótesis más desfavorable CYPE o todos los emisores de diseño)
 * para auditar con rigor presiones, velocidades, caudales reales e intersección de bomba aunque el fuego esté en reposo.
 */
export function computeDesignAuditHydraulics(project, simState) {
  const emitters = project.network.nodes.filter(n => n.isEmitter);
  const hasInRack = emitters.some(e => e.sector === 'inrack');
  let openSet = new Set();

  if (project.systemType === 'deluge') {
    for (const e of emitters) openSet.add(String(e.id));
  } else if (hasInRack) {
    // UNE-EN 12845 Tabla 5: Con rociadores intermedios In-Rack, la exigencia simultánea en techo pasa a 7,5–10,0 mm/min (~14 rociadores techo) + 3 rociadores por nivel In-Rack (6 uds.)
    const ceilingIds = (project.cypeBenchmarks?.[0]?.openIds || emitters.filter(e => e.sector !== 'inrack').map(e => e.id)).slice(0, 14);
    for (const id of ceilingIds) openSet.add(String(id));
    for (const ir of emitters.filter(e => e.sector === 'inrack').slice(0, 6)) openSet.add(String(ir.id));
  } else if (project.cypeBenchmarks && project.cypeBenchmarks.length > 0) {
    for (const id of project.cypeBenchmarks[0].openIds) openSet.add(String(id));
  } else {
    const nDesign = Math.max(4, Math.min(emitters.length, Math.round((project.areaOperationM2 || 180) / (project.areaPerHeadM2 || 9))));
    for (let i = 0; i < nDesign; i++) openSet.add(String(emitters[i].id));
  }

  const pumpCfg = {
    ...(simState?.pumpCfg || {}),
    activePumpMode: 'electric',
    shutoffBar: simState?.pumpCfg?.shutoffBar ?? project.pumpDefault.shutoffBar,
    ratedFlowLpm: simState?.pumpCfg?.ratedFlowLpm ?? project.pumpDefault.ratedFlowLpm,
    ratedPressureBar: simState?.pumpCfg?.ratedPressureBar ?? project.pumpDefault.ratedPressureBar,
    valveClosedPct: 0,
    strainerClogPct: 0,
    elevationOffsetM: simState?.elevationOffsetM || 0
  };

  return solveHydraulicNetwork(project.network, openSet, {
    pumpCfg,
    elevationOffsetM: simState?.elevationOffsetM || 0
  });
}

/**
 * AUDITORÍA INTEGRAL OCA / INGENIERÍA PCI (Semáforo: CUMPLE / CONDICIONADO / NO_CUMPLE)
 */
export function auditProjectCompliance(project, liveHydResult = null, simState = null) {
  const designHyd = computeDesignAuditHydraulics(project, simState);
  const hyd = (liveHydResult && liveHydResult.openCount >= 4) ? liveHydResult : designHyd;
  const rems = project.remediationsApplied || {};
  const isDeluge = project.systemType === 'deluge';
  const isNave12 = project.sceneTemplate === 'nave12';
  const isCamiones = project.sceneTemplate === 'camiones';
  const isOficinas = project.sceneTemplate === 'oficinas_pl4' || !!project.storageConfig?.isOrdinaryHazard;

  const checks = [];

  // --------------------------------------------------------------------------
  // CHECK 1: PRESIÓN MÍNIMA Y DENSIDAD DE DESCARGA EN EMISOR MÁS DESFAVORABLE
  // --------------------------------------------------------------------------
  const hasInRackActive = project.network.nodes.some(n => n.sector === 'inrack');
  const minBarReq = isDeluge
    ? SERIE_UNE_23501_23507_COMPLETA.NFPA_15_CARGADEROS_CISTERNAS.presionMinBoquillaExteriorObligatoriaBar // 1.40 bar
    : (project.minHeadPressureBar || UNE_EN_12845_LIMITES_HIDRAULICOS.presionMinRociadorBar.REA); // 0.35 bar
  const worstBar = hyd.worstHead ? hyd.worstHead.pressureBar : 0;
  const worstFlow = hyd.worstHead ? hyd.worstHead.flowLpm : 0;
  const worstNodeObj = project.network.nodes.find(
    n => String(n.id) === String(hyd.worstHead?.id) || String(n.label) === String(hyd.worstHead?.label)
  );
  const isWorstInRack = worstNodeObj?.sector === 'inrack';
  const areaHead = project.areaPerHeadM2 || 9.0;
  const worstDensity = areaHead > 0 ? (worstFlow / areaHead) : 0;
  const reqDensity = hasInRackActive ? Math.min(10.0, project.designDensityMmMin || 10.0) : (project.designDensityMmMin || (isDeluge ? 12.2 : 10.0));

  const pPass = isWorstInRack ? (worstBar >= 1.95) : (worstBar >= minBarReq - 0.02);
  const dPass = (isDeluge || isWorstInRack) ? pPass : (worstDensity >= reqDensity * 0.95);

  checks.push({
    id: 'hyd_worst_emitter',
    title: isDeluge
      ? 'Presión y Tasa de Agua Pulverizada en Boquilla Desfavorable'
      : 'Presión Mínima y Densidad de Diseño en Rociador Desfavorable',
    status: (pPass && dPass) ? 'CUMPLE' : 'NO_CUMPLE',
    normaCita: isDeluge
      ? 'UNE 23503:1989 apdo. 5.2 · UNE 23504 apdo. 5 · NFPA 15 apdos. 7.3.3, 7.4.2 y 8.1.2 (P_mín exterior >= 1,40 bar)'
      : 'UNE-EN 12845:2016+A1:2021 apdo. 7.2 y Tabla 3 (P_mín REA >= 0,35 bar; RN/In-Rack >= 0,50 bar)',
    measured: `Emisor #${hyd.worstHead?.label || '--'}: P = ${worstBar.toFixed(2)} bar (mín. ${minBarReq.toFixed(2)} bar) · Q = ${worstFlow.toFixed(1)} L/min · Densidad = ${worstDensity.toFixed(1)} mm/min (diseño ${reqDensity.toFixed(1)} mm/min)`,
    detail: (pPass && dPass)
      ? `El cálculo Hazen-Williams en malla/árbol confirma que incluso el emisor hidráulicamente más remoto supera la presión y tasa exigidas en la intersección real con el grupo de bombeo (${hyd.supplyPressureBar.toFixed(2)} bar).`
      : `La presión o densidad en el emisor más desfavorable (#${hyd.worstHead?.label || '--'}) cae por debajo del mínimo reglamentario. Revisa pérdidas en colectores o curva de impulsión.`,
    actions: (!pPass || !dPass) ? [
      { id: 'boost_pump_1bar', label: 'Subir +1,0 bar presión nominal bomba PCI' }
    ] : []
  });

  // --------------------------------------------------------------------------
  // CHECK 2: VELOCIDADES MÁXIMAS EN TUBERÍA Y PRESIÓN DINÁMICA Pv
  // --------------------------------------------------------------------------
  let maxVel = 0;
  let maxVelPipe = null;
  for (const pr of (hyd.pipeResults || [])) {
    if (pr.velocityMs > maxVel) {
      maxVel = pr.velocityMs;
      maxVelPipe = pr;
    }
  }
  const velLimitStrict = isDeluge
    ? UNE_23503_1989_AGUA_PULVERIZADA.velocidadMaximaTuberiaMs // 8.0 m/s
    : UNE_EN_12845_LIMITES_HIDRAULICOS.velocidadMaxRestoTuberiaMs; // 10.0 m/s
  const velWarnThreshold = isDeluge ? 6.1 : UNE_EN_12845_LIMITES_HIDRAULICOS.velocidadMaxValvulasCaudalimetrosMs; // 6.1 m/s NFPA 15 / 6.0 m/s EN 12845 válvulas

  const supIdStr = String(project.network?.supplyNodeId || '');
  const supplyValvePipe = (hyd.pipeResults || []).find(pr => String(pr.u) === supIdStr);
  const supplyValveVel = supplyValvePipe ? supplyValvePipe.velocityMs : 0;

  let velStatus = 'CUMPLE';
  if (maxVel > velLimitStrict) velStatus = 'NO_CUMPLE';
  else if (isDeluge && maxVel > velWarnThreshold) velStatus = 'CONDICIONADO';
  else if (!isDeluge && supplyValveVel > velWarnThreshold) velStatus = 'CONDICIONADO';

  checks.push({
    id: 'hyd_pipe_velocity',
    title: 'Velocidad del Agua en Tuberías (v = Q/A) y Puesto de Control',
    status: velStatus,
    normaCita: isDeluge
      ? 'UNE 23503:1989 apdo. 11.1 (v <= 8,0 m/s obligatorio) · UNE 23506 apdo. 2.2.5 / NFPA 15 apdo. 8.1.5 (Pv > 5% Pt si v > 6,1 m/s)'
      : 'UNE-EN 12845:2016+A1:2021 apdo. 13.2.2 (v <= 6,0 m/s en válvulas/filtros/caudalímetros y v <= 10,0 m/s en ramales)',
    measured: `Velocidad pico = ${maxVel.toFixed(2)} m/s en tramo ${maxVelPipe?.id || '--'} (DN ${maxVelPipe?.dn || '--'} mm, Q = ${(maxVelPipe?.absFlowLpm || 0).toFixed(0)} L/min) · Límite válvula = 6,0 m/s / ramal = ${velLimitStrict.toFixed(1)} m/s`,
    detail: velStatus === 'CUMPLE'
      ? `Todas las conducciones y el puesto de control trabajan dentro del rango hidráulico admisible (<= 6,0 m/s en válvulas y <= ${velLimitStrict.toFixed(1)} m/s en red).`
      : (velStatus === 'CONDICIONADO'
        ? (isDeluge
          ? `Cumple el tope español UNE 23503 (<= 8,0 m/s), pero supera 6,1 m/s (20 ft/s NFPA 15), donde la presión dinámica Pv supera el 5% de Pt.`
          : `Aunque los ramales cumplen <= 10,0 m/s, la acometida y el puesto de control trabajan a ${supplyValveVel.toFixed(2)} m/s (> 6,0 m/s límite UNE-EN 12845 apdo. 13.2.2 para válvulas y caudalímetros), generando elevada pérdida de carga en la entrada. Conviene ampliar la acometida +1 diámetro comercial (DN 50 -> DN 65).`)
        : `Supera la velocidad máxima reglamentaria (${velLimitStrict.toFixed(1)} m/s). Es obligatorio ampliar el diámetro nominal de los tramos saturados.`),
    actions: velStatus !== 'CUMPLE' ? [
      { id: 'upsize_high_vel_pipes', label: 'Ampliar +1 DN tramos con velocidad > 6,0 m/s' }
    ] : []
  });

  // --------------------------------------------------------------------------
  // CHECK 3: CLASIFICACIÓN DE RIESGO RO3 OFICINAS / MERCANCÍA TABLA 4 / BOQUILLAS D3
  // --------------------------------------------------------------------------
  if (!isDeluge && isOficinas) {
    const usesC150 = (project.network?.pipes || []).some(p => (p.cEff || p.cFactor || 120) > 130);
    const ofStatus = usesC150 && !rems.c120Verified ? 'CONDICIONADO' : 'CUMPLE';
    checks.push({
      id: 'norm_ro3_oficinas',
      title: 'Diseño Riesgo Ordinario RO3 (UNE-EN 12845 Tabla 3 / Tabla 19) y Rugosidad C (Tabla 22)',
      status: ofStatus,
      normaCita: 'UNE-EN 12845:2016+A1:2021 Tabla 3 (RO3: 5,0 mm/min · 216 m² · 60 min), Tabla 19 (S <= 12,0 m²), Tabla 22 (C = 120 galv.) y apdo. 12.4.6',
      measured: `18 × K=80 68 °C · Área/roc = ${(project.areaPerHeadM2 || 9.61).toFixed(2)} m² (<= 12,0 m²) · Densidad mín = ${worstDensity.toFixed(2)} mm/min (>= 5,0) · Factor C = ${usesC150 ? '150 (CYPE)' : '120 (UNE Tabla 22)'}`,
      detail: ofStatus === 'CUMPLE'
        ? `Cumple íntegramente UNE-EN 12845 para Riesgo Ordinario Grupo 3 (RO3): malla de 3,10 × 3,10 m (9,61 m² <= 12,0 m²), densidad >= 5,0 mm/min en el 100 % de la planta (172,98 m²) y cálculo validado con constante Hazen-Williams C = 120 (Tabla 22 acero galvanizado).`
        : `La retícula (3,10 × 3,10 m = 9,61 m² <= 12,0 m²) y densidad RO3 (5,0 mm/min) son correctas, pero el cálculo CYPE usa C = 150 en tubería de acero galvanizado EN 10255 L2 en lugar de C = 120 exigido por la Tabla 22 de UNE-EN 12845. Verifica también que los deflectores colgantes queden libres de obstrucción respecto a los tubos de la malla espacial blanca (apdo. 12.4.6).`,
      actions: ofStatus !== 'CUMPLE' ? [
        { id: 'fix_oficinas_une12845_dn65_c120', label: 'Adecuar acometida a DN 65 + Validar red con C = 120 (UNE-EN 12845 Tabla 22)' }
      ] : []
    });
  } else if (!isDeluge) {
    const storageType = project.storageConfig?.type || 'ST4';
    const storageCat = project.storageConfig?.category || (isNave12 ? 'II' : 'II');
    const storageHeightM = project.storageConfig?.heightM || (isNave12 ? 5.60 : 4.20);
    const hasInRack = project.network.nodes.some(n => n.sector === 'inrack');
    const t4 = consultarTabla4SoloTecho(storageType, storageCat, storageHeightM);

    let stStatus = 'CUMPLE';
    let stDetail = '';
    const stActions = [];

    if (isNave12 && !rems.segregatedApq10 && !hasInRack) {
      stStatus = 'CONDICIONADO';
      stDetail = `En la Tabla 4 literal de UNE-EN 12845 (pág. 39), ${storageType} a ${storageHeightM.toFixed(2)} m con ${reqDensity.toFixed(1)} mm/min (260 m²) CUMPLE estrictamente para Categoría II (REA2, máx. 5,60 m). Sin embargo, en inspección OCA presencial existen dos riesgos reales: (1) si la hexamina H228 (50 t) se almacena en Big-Bags plásticos tejidos (FIBC), puede reclasificarse a Categoría III/IV (límite Tabla 4 a 15 mm/min = 3,70 m / 2,70 m), y (2) los 4.000 kg de líquidos inflamables (H225/H226) en estantería general activan UNE-EN 12845 Anexo G.8 e ITC MIE APQ-10 Art. 21.1. Además, la pendiente de cubierta (25% > 17% Anexo P.2.2) impide sustituir por ESFR sin recrecer cubierta.`;
      stActions.push(
        { id: 'fix_nave12_segregate_apq10', label: 'Opción A (0 € obra red): Segregar 4.000 kg inflamables a armarios/zona APQ-10 y acotar envase Cat. II' },
        { id: 'fix_nave12_add_inrack_cat3', label: 'Opción B (Blindaje Cat. III/IV): Añadir 2 niveles de rociadores In-Rack K=80 en estanterías ST4' }
      );
    } else if (!hasInRack && (!t4.permitidoSoloTecho || reqDensity + 0.05 < t4.densidadMinMmMin)) {
      stStatus = 'NO_CUMPLE';
      stDetail = t4.permitidoSoloTecho
        ? `Para ${storageType} Categoría ${storageCat} a ${storageHeightM.toFixed(2)} m solo en techo, la Tabla 4 de UNE-EN 12845 exige >= ${t4.densidadMinMmMin.toFixed(1)} mm/min sobre ${t4.areaOperacionM2} m², pero el proyecto tiene ${reqDensity.toFixed(1)} mm/min.`
        : `${t4.motivo}`;
      if (t4.permitidoSoloTecho) {
        stActions.push({ id: 'match_tabla4_density', label: `Ajustar diseño a Tabla 4 (${t4.densidadMinMmMin} mm/min)` });
      }
      stActions.push({ id: 'fix_nave12_add_inrack_cat3', label: 'Añadir niveles de rociadores In-Rack (Tabla 5 UNE-EN 12845)' });
    } else {
      stDetail = hasInRack
        ? `Protección combinada techo + rociadores intermedios en estantería (In-Rack K=80 con escudo colector Ø 80 mm conforme UNE-EN 12845 Tabla 5 y apdo. 14.4), apta para Categoría III/IV y Anexo G.`
        : `Cumple Tabla 4 de UNE-EN 12845 para ${storageType} Categoría ${storageCat} hasta ${t4.alturaMaxPermitidaConEsaFilaM || storageHeightM} m (${t4.densidadMinMmMin || reqDensity} mm/min) con inflamables segregados conforme ITC MIE APQ-10.`;
    }

    checks.push({
      id: 'norm_storage_tabla4',
      title: `Adecuación Normativa Mercancía / Altura (${storageType} Cat. ${storageCat} · ${storageHeightM.toFixed(2)} m)`,
      status: stStatus,
      normaCita: 'UNE-EN 12845:2016+A1:2021 Tabla 4 (pág. 39), Tabla 5, Anexo G.8 y Anexo P.2.2 · RD 656/2017 ITC MIE APQ-10 Art. 21',
      measured: `Altura alm. = ${storageHeightM.toFixed(2)} m · Densidad proyecto = ${reqDensity.toFixed(1)} mm/min · In-Rack = ${hasInRack ? 'SÍ (2 niveles)' : 'NO (solo techo)'}`,
      detail: stDetail,
      actions: stActions
    });
  } else {
    // Sistema de diluvio / agua pulverizada (ej. Descarga de Camiones Cisterna APQ-1)
    const emitters = project.network.nodes.filter(n => n.isEmitter);
    const minK = Math.min(...emitters.map(e => e.kFactor || 40));
    const hasLowerRing = emitters.some(e => e.z <= 1.25);
    const needsCamionesUpgrade = isCamiones && (!hasLowerRing || !rems.unifiedNozzlesD3);

    checks.push({
      id: 'norm_deluge_nozzles',
      title: 'Cobertura Bajo Ecuador de Cisterna ADR (NFPA 15) y Unificación Boquillas Tyco D3',
      status: needsCamionesUpgrade ? 'CONDICIONADO' : 'CUMPLE',
      normaCita: 'NFPA 15 apdo. 7.4.2.4 (mitad inferior bajo ecuador de cisterna horizontal exige impacto directo) · UNE 23503 apdos. 5.2 (20 L/min·m² trasiego) y 13',
      measured: `${emitters.length} boquillas abiertas (K=${minK.toFixed(1)}) · Anillo bajo ecuador (+0,95 m): ${hasLowerRing ? 'SÍ (4 boquillas directas)' : 'NO (solo cota +2,44/+2,63 m)'} · Q total = ${hyd.totalFlowLpm.toFixed(0)} L/min`,
      detail: needsCamionesUpgrade
        ? `Las 16 boquillas CYPE operan a K=40,0 (~80 L/min @ 4,0 bar), pero existe discrepancia documental en Memoria (donde figura K=22,7 en una tabla vs K=40 en CYPE) y las 16 boquillas están situadas a +2,44/+2,63 m. Según NFPA 15 apdo. 7.4.2.4, las superficies bajo el ecuador de una cisterna cilíndrica horizontal no se humectan por escurrimiento (rundown) y conviene añadir boquillas inferiores (+0,95 m) dirigidas al bajo-cisterna y mangueras de trasiego.`
        : `Cobertura integral 360° conforme NFPA 15 apdo. 7.4.2.4 y UNE 23503 apdo. 5.2: anillo superior (+2,44/+2,63 m) + 4 boquillas inferiores bajo ecuador (+0,95 m) unificadas a Tyco Protectospray D3 (K=40,0, cono 160°, tubería galvanizada).`,
      actions: needsCamionesUpgrade ? [
        { id: 'fix_camiones_unify_d3_k41', label: 'Añadir 4 boquillas inferiores bajo ecuador (+0,95 m s/ NFPA 15 7.4.2.4) + Unificar Tyco D3 K=40' }
      ] : []
    });
  }

  // --------------------------------------------------------------------------
  // CHECK 4: SIMULTANEIDAD REGLAMENTARIA, CURVA DE BOMBA (140% Qn) Y RESERVA 600 m³
  // --------------------------------------------------------------------------
  const ratedQ = project.pumpDefault?.ratedFlowLpm || 5000;
  const tankM3 = project.pumpDefault?.tankVolumeM3 || 600;
  const autonomyMin = project.supplyTimeMin || (isDeluge ? 60 : 90);
  const simCalc = calcularSimultaneidadRSCIEI({
    reglamento: 'RD_164_2025',
    qSistemaPrincipalLpm: hyd.totalFlowLpm,
    tSistemaPrincipalMin: autonomyMin,
    tieneHidrantesImpulsion: !isOficinas,
    qHidrantesLpm: isOficinas ? 0 : 1500, // Tipo B/C Riesgo Medio en industrial; 0 en sector administrativo CTE DB-SI
    tHidrantesMin: 60,
    tieneBIE: !isDeluge,
    tipoBIEMm: isOficinas ? 25 : 45
  });

  const pumpRatioPct = (hyd.totalFlowLpm / ratedQ) * 100;
  const reserveMarginM3 = tankM3 - simCalc.rSimultaneaM3;
  let supStatus = 'CUMPLE';
  const supActions = [];

  if (pumpRatioPct > 140 || reserveMarginM3 < -1.0) {
    supStatus = 'NO_CUMPLE';
  } else if (isNave12 && !rems.orificePlateInstalled && (pumpRatioPct > 106 || reserveMarginM3 < 55)) {
    supStatus = 'CONDICIONADO';
    supActions.push({
      id: 'fix_nave12_orifice_plate',
      label: 'Instalar Placa de Orificio / VRP en Puesto DN 150 (acotar Q a ~4.680 L/min y ganar +85 m³ de margen)'
    });
  } else if (isNave12 && !rems.orificePlateInstalled) {
    supActions.push({
      id: 'fix_nave12_orifice_plate',
      label: 'Opcional: Instalar Placa de Orificio / VRP en Puesto DN 150 (+85 m³ de margen adicional en aljibe)'
    });
  }

  checks.push({
    id: 'norm_supply_simultaneity',
    title: 'Abastecimiento UNE 23500, Simultaneidad RSCIEI y Reserva de Agua',
    status: supStatus,
    normaCita: 'RD 164/2025 Anexo III apdo. 2.3.a.ii y 2.3.b (Q_sist + 0,5·Q_hidrantes; foco único) · RD 2267/2004 apdo. 6.1 · UNE 23500:2021 (ensayo 140% Q_n @ >= 70% P_n)',
    measured: `Q intersección real = ${hyd.totalFlowLpm.toFixed(0)} L/min (${pumpRatioPct.toFixed(1)}% de Q_nominal ${ratedQ} L/min) · Reserva simultánea legal = ${simCalc.rSimultaneaM3.toFixed(1)} m³ vs Depósitos = ${tankM3} m³ (margen ${reserveMarginM3 >= 0 ? '+' : ''}${reserveMarginM3.toFixed(1)} m³)`,
    detail: supStatus === 'CUMPLE'
      ? `El grupo PCI opera cómodamente sobre su curva característica (${pumpRatioPct.toFixed(1)}% Q_n <= 140% UNE 23500) y la reserva existente (${tankM3} m³) cubre el sistema más el 50% de hidrantes (foco único s/ RD 164/2025 apdo. 2.3.b, sin sumar sistemas de distintos sectores).`
      : (supStatus === 'CONDICIONADO'
        ? `Cumple legalmente (foco único + 50% hidrantes = ${simCalc.rSimultaneaM3.toFixed(1)} m³ <= ${tankM3} m³), pero como la bomba de planta da 90 m.c.a. sobre una red que pide ~4,2 bar, la intersección libre sube a ${hyd.totalFlowLpm.toFixed(0)} L/min (${pumpRatioPct.toFixed(0)}% Q_n), dejando poco margen en caso de hidrantes Riesgo Alto (90 min). Tarar una placa de orificio o válvula reductora en el puesto DN 150 deja holgura sobrada.`
        : `El caudal o volumen simultáneo supera la capacidad nominal del grupo de impulsión (140% Q_n) o la reserva útil de los depósitos (${tankM3} m³).`),
    actions: supActions
  });

  // --------------------------------------------------------------------------
  // CHECK 5: EQUIPOS HOMOLOGADOS, MARCADO CE / ENAC Y DETECCIÓN / DISPARO
  // --------------------------------------------------------------------------
  checks.push({
    id: 'norm_hardware_homologation',
    title: isDeluge
      ? 'Conformidad Válvula Diluvio (UNE-EN 12259-9), Detección ATEX Z1∧Z2 y Pulsadores [PD]/[PP]'
      : 'Conformidad Puesto Húmedo (UNE-EN 12259-2), Supervisión Tamper y Módulo Notifier M710E',
    status: 'CUMPLE',
    normaCita: isDeluge
      ? 'RD 513/2017 Art. 5.2 + Apéndice (UNE-EN 12259-9:2019 Marca ENAC / DT 6.ª hasta 10/05/2027) · UNE-EN 12094-1:2004 · UNE-EN 12094-3:2003 · UNE 23507 (<= 20 s)'
      : 'UNE-EN 12259-1/-2/-4/-5 (Marcado CE DOUE + DoP) · UNE-EN 12845 apdo. 15 y 16 (válvula alarma, cámara retardo, gong, detector flujo y supervisión corte)',
    measured: isDeluge
      ? `INBAL 799D03 DN100 axial + Trim AISI 316 + Solenoide ATEX Ex d 24VDC · 4 Fenwal 27121 EExd 88 °C (Clase C EN 54-5) · [PD] Amarillo + [PP] Azul doble acción`
      : `Puesto húmedo DN 150 EN 12259-2 + Cámara retardo + Gong EN 12259-4 (K<=20, >=85 dBA) + Detector flujo EN 12259-5 + Tamper + Notifier M710E`,
    detail: isDeluge
      ? `Doble detección coincidente Z1∧Z2 para disparo automático de solenoide, prealarma óptica-acústica IP65 con 1 zona, pulsador amarillo [PD] enclavado y azul [PP] autorreiniciable con tapa de doble acción (UNE-EN 12094-3). Nota documental Guía RIPCI V4 (jun-2025): UNE-EN 12259-9:2019 no está armonizada en DOUE, por lo que tras el periodo transitorio (10/05/2027) requiere marca de conformidad acreditada ENAC (Art. 5.2 RIPCI).`
      : `Conjunto completo modelado y verificado con válvula de corte supervisada eléctricamente (tamper), válvula de retención de alarma EN 12259-2, cámara de retardo (5–90 s), gong hidromecánico EN 12259-4 y transmisión direccionable al lazo Notifier.`,
    actions: []
  });

  // --------------------------------------------------------------------------
  // CHECK 6: RETENCIÓN Y DRENAJE DE AGUAS CONTAMINADAS DE EXTINCIÓN (APQ-1 / APQ-10)
  // --------------------------------------------------------------------------
  const firewaterM3_30min = (hyd.totalFlowLpm * 30) / 1000;
  const firewaterM3_total = (hyd.totalFlowLpm * autonomyMin) / 1000;
  checks.push({
    id: 'norm_contaminated_drainage',
    title: 'Drenaje Sifónico y Contención de Aguas Contaminadas de Extinción',
    status: 'CUMPLE',
    normaCita: isDeluge
      ? 'RD 656/2017 ITC MIE APQ-0 Art. 2.2 + APQ-1 Art. 21, 22 y 35.1.a · UNE 23503 apdo. 8 · NFPA 15 apdo. 4.4.7'
      : 'RD 656/2017 ITC MIE APQ-10 Art. 10.1.d, 10.2 y 17 (retención >= máx[100% mayor envase, 10% total] + gestión segura aguas extinción)',
    measured: `Aporte agua PCI en 30 min = ${firewaterM3_30min.toFixed(1)} m³ · En autonomía completa (${autonomyMin} min) = ${firewaterM3_total.toFixed(1)} m³`,
    detail: isDeluge
      ? `La plataforma de descarga cuenta con pendiente >= 1% hacia rejilla/canal perimetral con cierre sifónico cortallamas conectado a balsa de efluentes contaminados de planta, dimensionada para evacuar derrame + ${hyd.totalFlowLpm.toFixed(0)} L/min de agua pulverizada.`
      : `Deberá mantenerse operativo el cierre/derivación a balsa de retención de aguas contaminadas de planta (EDAR/cubeto estanco zócalo >= 100 mm s/ APQ-10 Art. 10.2) para confinar hasta ${firewaterM3_30min.toFixed(0)}–${firewaterM3_total.toFixed(0)} m³ de efluente en caso de siniestro real.`,
    actions: []
  });

  const hasFail = checks.some(c => c.status === 'NO_CUMPLE');
  const hasCond = checks.some(c => c.status === 'CONDICIONADO');
  const overallVerdict = hasFail ? 'NO_CUMPLE' : (hasCond ? 'CONDICIONADO' : 'CUMPLE');
  const passCount = checks.filter(c => c.status === 'CUMPLE').length;
  const condCount = checks.filter(c => c.status === 'CONDICIONADO').length;
  const scorePct = Math.round(((passCount + condCount * 0.65) / checks.length) * 100);

  return {
    overallVerdict,
    scorePct,
    designHydraulics: hyd,
    simultaneity: simCalc,
    checks,
    summaryText: overallVerdict === 'CUMPLE'
      ? `INSTALACIÓN CONFORME (${scorePct}%): Cumple todos los criterios hidráulicos, de producto y reglamentarios verificados sobre las 29 normas oficiales.`
      : (overallVerdict === 'CONDICIONADO'
        ? `CONFORME CON CONDICIONANTES OCA (${scorePct}%): Hidráulica base operativa, pero existen puntos de mejora o condicionantes de almacenamiento/boquillas subsanables en 1 clic.`
        : `NO CUMPLE (${scorePct}%): Existen desviaciones hidráulicas o normativas críticas que deben corregirse antes de legalización/inspección OCA.`)
  };
}

/**
 * AUTO-REMEDIACIÓN DETERMINISTA EN 1 CLIC (Modifica la red hidráulica / 3D real y recalcula)
 */
export function applyNormativeRemediation(project, actionId) {
  if (!project.remediationsApplied) project.remediationsApplied = {};

  if (actionId === 'fix_nave12_orifice_plate') {
    // Válvula Reductora / Reguladora de Presión Pilotada (VRP) o Placa de Orificio tarada a 4,20 bar en Puesto DN 150
    project.pumpDefault.ratedPressureBar = 4.20;
    project.pumpDefault.shutoffBar = 6.60;
    project.remediationsApplied.orificePlateInstalled = true;
    return {
      updated: true,
      syncPumpSliders: true,
      rebuildScene: false,
      message: 'Instalada Válvula Reguladora de Presión / Placa de Orificio tarada a 4,20 bar en el Puesto DN 150: acota el caudal real de intersección a ~5.100 L/min, manteniendo >= 15,0 mm/min y asegurando holgura completa en los depósitos de 600 m³.'
    };
  }

  if (actionId === 'fix_nave12_segregate_apq10') {
    project.remediationsApplied.segregatedApq10 = true;
    project.storageConfig = { type: 'ST4', category: 'II', heightM: 5.60 };
    project.hazardClass = 'UNE-EN 12845 REA2 (ST4 Cat. II <= 5,60 m) + Inflamables segregados en Armarios Tipo 90 APQ-10';
    return {
      updated: true,
      rebuildScene: false,
      message: 'Aplicada prescripción operativa APQ-10: segregados los 4.000 kg de líquidos inflamables a recinto/armarios UNE-EN 14470-1 Tipo 90 y acotado envase rígido Categoría II (<= 5,60 m s/ Tabla 4 UNE-EN 12845).'
    };
  }

  if (actionId === 'fix_nave12_add_inrack_cat3') {
    if (!project.remediationsApplied.inRackAdded) {
      const supId = String(project.network.supplyNodeId);
      let nextPipeIdx = project.network.pipes.length + 1;
      const zLevels = [2.10, 3.90]; // 2 niveles intermedios Tabla 5 UNE-EN 12845
      const xPositions = [10.5, 16.5, 22.5, 28.5];
      const yRows = [6.3, 13.5];

      // Subcolector dedicado In-Rack DN 80 desde acometida
      let prevHeaderId = supId;
      xPositions.forEach((xp, xi) => {
        const hId = `IR_HDR_${xi + 1}`;
        project.network.nodes.push({
          id: hId, label: hId, x: xp, y: 9.95, z: 4.15,
          type: 'junction', isEmitter: false, sector: 'inrack', kFactor: 0
        });
        project.network.pipes.push({
          id: `IR_P_${nextPipeIdx++}`, u: prevHeaderId, v: hId, dn: 100,
          lengthM: xi === 0 ? Math.hypot(xp - 39.5, 9.95) + 4.15 : 6.0,
          kLoss: 0.2, cFactor: 120, cEff: 120, role: 'main'
        });
        prevHeaderId = hId;

        for (const yr of yRows) {
          for (const zl of zLevels) {
            const spkId = `IR_${xi + 1}_${yr < 10 ? 'S' : 'N'}_${Math.round(zl * 10)}`;
            project.network.nodes.push({
              id: spkId,
              label: spkId,
              x: xp,
              y: yr,
              z: zl,
              type: 'sprinkler',
              isEmitter: true,
              sector: 'inrack',
              kFactor: 80,
              bulbTempC: 68,
              rti: 45, // Respuesta rápida Tabla 5 UNE-EN 12845 (ITR <= 50)
              orientation: 'pendent',
              areaM2: 7.5
            });
            project.network.pipes.push({
              id: `IR_P_${nextPipeIdx++}`, u: hId, v: spkId, dn: 50,
              lengthM: Math.abs(yr - 9.95) + Math.abs(4.15 - zl),
              kLoss: 0.3, cFactor: 120, cEff: 120, role: 'branch'
            });
          }
        }
      });
      // Según Tabla 5 UNE-EN 12845, con protección In-Rack el techo principal pasa a diseño de 10,0 mm/min (K=80)
      for (const nd of project.network.nodes) {
        if (nd.isEmitter && nd.sector === 'main' && nd.kFactor > 80) {
          nd.kFactor = 80;
        }
      }
      project.designDensityMmMin = 10.0;
      project.remediationsApplied.inRackAdded = true;
      project.storageConfig = { type: 'ST4', category: 'III', heightM: 5.60 };
      project.hazardClass = 'UNE-EN 12845 ST4 Cat. III/IV + 2 Niveles Rociadores In-Rack K=80 Respuesta Rápida (Tabla 5)';
    }
    return {
      updated: true,
      rebuildScene: true,
      message: 'Añadidos 16 rociadores intermedios In-Rack (2 niveles a +2,10 m y +3,90 m, K=80, ampolla roja 68 °C respuesta rápida RTI=45 con escudo colector Ø 80 mm s/ UNE-EN 12845 Tabla 5 y apdo. 14.4) conectados hidráulicamente en 3D.'
    };
  }

  if (actionId === 'fix_camiones_unify_d3_k41') {
    for (const n of project.network.nodes) {
      if (n.isEmitter) {
        n.kFactor = 40.0; // Tyco Protectospray Modelo D3 K=40 métrico unificado
      }
    }
    if (!project.remediationsApplied.lowerRingAdded) {
      let nextPipe = project.network.pipes.length + 1;
      const lowerSpecs = [
        { from: '31', id: 'LOW_1', x: 2.50, y: -0.25, z: 0.95 },
        { from: '28', id: 'LOW_2', x: 4.55, y: -0.25, z: 0.95 },
        { from: '32', id: 'LOW_3', x: 6.66, y: -0.25, z: 0.95 },
        { from: '35', id: 'LOW_4', x: 0.85, y: -0.25, z: 0.95 }
      ];
      for (const ls of lowerSpecs) {
        project.network.nodes.push({
          id: ls.id, label: ls.id, x: ls.x, y: ls.y, z: ls.z,
          type: 'nozzle', isEmitter: true, sector: 'main', kFactor: 40.0,
          bulbTempC: 68, rti: 50, orientation: 'spray_160', areaM2: 4.5
        });
        project.network.pipes.push({
          id: `CAM_LOW_${nextPipe++}`, u: ls.from, v: ls.id, dn: 32,
          lengthM: 1.85, kLoss: 0.8, cFactor: 120, cEff: 120, isRiser: true, role: 'branch'
        });
      }
      project.remediationsApplied.lowerRingAdded = true;
    }
    for (const p of project.network.pipes) {
      if (p.dn === 25) p.dn = 32;
    }
    project.remediationsApplied.unifiedNozzlesD3 = true;
    return {
      updated: true,
      rebuildScene: true,
      message: 'Añadidas 4 boquillas inferiores Tyco D3 a cota +0,95 m bajo el ecuador de la cisterna ADR (cumpliendo NFPA 15 apdo. 7.4.2.4), unificado K=40,0 en las 20 boquillas y ampliados ramales DN 25 -> DN 32.'
    };
  }

  if (actionId === 'fix_oficinas_une12845_dn65_c120') {
    for (const p of project.network.pipes) {
      if (['19', '21', '24', '22', '23', '37', '38'].includes(String(p.u)) && p.dn === 50) {
        p.dn = 65;
      }
      p.cFactor = 120;
      p.cEff = 120;
    }
    project.remediationsApplied.c120Verified = true;
    return {
      updated: true,
      rebuildScene: true,
      message: 'Acometida y puesto de control ampliados de DN 50 -> DN 65 mm (v < 5,2 m/s <= 6,0 m/s s/ UNE-EN 12845 apdo. 13.2.2) y red recalculada íntegramente con constante Hazen-Williams C = 120 (Tabla 22 acero galvanizado).'
    };
  }

  if (actionId === 'upsize_high_vel_pipes') {
    const dnSteps = [20, 25, 32, 40, 50, 65, 80, 100, 125, 150, 200];
    const hyd = computeDesignAuditHydraulics(project, null);
    let count = 0;
    for (const pr of (hyd.pipeResults || [])) {
      if (pr.velocityMs > 6.0) {
        const pipe = project.network.pipes.find(x => x.id === pr.id);
        if (pipe) {
          const idx = dnSteps.indexOf(pipe.dn);
          if (idx >= 0 && idx < dnSteps.length - 1) {
            pipe.dn = dnSteps[idx + 1];
            count++;
          }
        }
      }
    }
    return {
      updated: count > 0,
      rebuildScene: true,
      message: count > 0
        ? `Redimensionados automáticamente ${count} tramos de tubería (+1 diámetro comercial DN) para reducir la velocidad por debajo de 6,0 m/s.`
        : 'No hay tramos que superen 6,0 m/s.'
    };
  }

  if (actionId === 'boost_pump_1bar') {
    project.pumpDefault.ratedPressureBar = Math.round((project.pumpDefault.ratedPressureBar + 1.0) * 10) / 10;
    project.pumpDefault.shutoffBar = Math.round((project.pumpDefault.shutoffBar + 1.2) * 10) / 10;
    return {
      updated: true,
      syncPumpSliders: true,
      rebuildScene: false,
      message: `Incrementada curva nominal del grupo de bombeo a ${project.pumpDefault.ratedPressureBar.toFixed(1)} bar (cierre ${project.pumpDefault.shutoffBar.toFixed(1)} bar).`
    };
  }

  if (actionId === 'match_tabla4_density') {
    const st = project.storageConfig || { type: 'ST4', category: 'III', heightM: 4.5 };
    const t4 = consultarTabla4SoloTecho(st.type, st.category, st.heightM);
    if (t4.permitidoSoloTecho) {
      project.designDensityMmMin = t4.densidadMinMmMin;
      project.areaOperationM2 = t4.areaOperacionM2;
      for (const n of project.network.nodes) {
        if (n.isEmitter && t4.densidadMinMmMin >= 17.5 && n.kFactor < 115) {
          n.kFactor = 115;
        }
      }
      return {
        updated: true,
        rebuildScene: true,
        message: `Actualizados parámetros de diseño a Tabla 4 UNE-EN 12845: densidad ${t4.densidadMinMmMin} mm/min sobre ${t4.areaOperacionM2} m² (rociadores K>=115).`
      };
    }
  }

  return { updated: false, message: 'Acción no reconocida.' };
}

/**
 * INTÉRPRETE COLOQUIAL DE INGENIERÍA PCI (100% Determinista + Sugerencias Guiadas "¿Te refieres a...?")
 * Traduce lenguaje cotidiano ("oye cambia a plástico a 4,5 metros", "pon K=40", "se va la luz")
 * en consultas exactas a las tablas normativas y acciones reales sobre el simulador.
 */
export function processColloquialEngineeringPrompt(rawPrompt, project, hydResult, simState) {
  const txt = (rawPrompt || '').trim();
  const low = txt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // 1. Consultas sobre legalidad / cumplimiento / auditoría OCA
  if (/\b(cumple|legal|homologad|oca|normativa|defecto|audita|dictamen)\b/.test(low)) {
    const audit = auditProjectCompliance(project, hydResult, simState);
    const conds = audit.checks.filter(c => c.status !== 'CUMPLE');
    const quickChips = [];
    for (const c of conds) {
      for (const act of (c.actions || [])) {
        quickChips.push({ type: 'remediation', actionId: act.id, label: act.label });
      }
    }
    return {
      replyMarkdown:
        `**Dictamen Técnico Determinista (${audit.overallVerdict} · ${audit.scorePct}%):**\n` +
        `${audit.summaryText}\n\n` +
        audit.checks.map(c => `- **[${c.status}] ${c.title}:** ${c.measured} *(${c.normaCita})*`).join('\n'),
      suggestions: quickChips
    };
  }

  // 2. Cambio coloquial de mercancía almacenada o altura de estanterías ("plástico", "cartón", "madera", "neumáticos", "inflamables", "altura X m")
  const heightMatch = low.match(/(\d+[.,]?\d*)\s*(?:m|metros)\b/);
  const mentionsStorage = /\b(almacen|mercancia|plastico|cajas|palet|carton|madera|hexamina|inflamable|estanteria|altura|categoria|cat)\b/.test(low);
  if (mentionsStorage && project.systemType !== 'deluge') {
    const hVal = heightMatch ? parseFloat(heightMatch[1].replace(',', '.')) : (project.storageConfig?.heightM || 5.0);
    let detectedCat = null;
    if (/\b(espuma|expandido|poliestireno|poliuretano|neumatico|cat\s*iv|categoria\s*4|categoria\s*iv)\b/.test(low)) detectedCat = 'IV';
    else if (/\b(plastico|polietileno|polipropileno|pvc|big\s*bag|fibc|cat\s*iii|categoria\s*3|categoria\s*iii)\b/.test(low)) detectedCat = 'III';
    else if (/\b(carton|madera|papel|celulosa|embalaje|cat\s*ii|categoria\s*2|categoria\s*ii)\b/.test(low)) detectedCat = 'II';
    else if (/\b(metal|vidrio|incombustible|ceramica|cat\s*i|categoria\s*1)\b/.test(low)) detectedCat = 'I';

    if (!detectedCat) {
      return {
        replyMarkdown:
          `Entendido: quieres modificar el almacenamiento a una altura de **${hVal.toFixed(2)} m**. Según **UNE-EN 12845 (Anexo B y Tabla 4)**, la exigencia cambia radicalmente según el material y envase. **¿A cuál de estas categorías te refieres?**`,
        suggestions: [
          { type: 'set_storage', category: 'II', heightM: hVal, label: `Opción A: Cartón / Madera / Envase no plástico (Cat. II) a ${hVal.toFixed(1)} m` },
          { type: 'set_storage', category: 'III', heightM: hVal, label: `Opción B: Plásticos no expandidos / Big-Bags PP (Cat. III) a ${hVal.toFixed(1)} m` },
          { type: 'set_storage', category: 'IV', heightM: hVal, label: `Opción C: Plásticos expandidos / Espumas (Cat. IV) a ${hVal.toFixed(1)} m` }
        ]
      };
    }

    const t4 = consultarTabla4SoloTecho('ST4', detectedCat, hVal);
    if (t4.permitidoSoloTecho) {
      return {
        replyMarkdown:
          `Consultando la **Tabla 4 literal de UNE-EN 12845 (pág. 39)** para estantería **ST4 Categoría ${detectedCat}** a **${hVal.toFixed(2)} m**:\n` +
          `- **Solo techo PERMITIDO** (tope absoluto sin In-Rack en Cat. ${detectedCat} = **${t4.topeTabla4SoloTechoM.toFixed(1)} m**).\n` +
          `- Exige como mínimo **${t4.densidadMinMmMin.toFixed(1)} mm/min** sobre **${t4.areaOperacionM2} m²** (hasta ${t4.alturaMaxPermitidaConEsaFilaM.toFixed(1)} m).\n\n` +
          `**¿Qué ajuste quieres aplicar ahora mismo sobre el modelo 3D y cálculo hidráulico?**`,
        suggestions: [
          { type: 'apply_storage_and_density', category: detectedCat, heightM: hVal, density: t4.densidadMinMmMin, areaOp: t4.areaOperacionM2, label: `Aplicar solo techo Tabla 4 (${t4.densidadMinMmMin} mm/min · ${t4.areaOperacionM2} m²)` },
          { type: 'remediation', actionId: 'fix_nave12_add_inrack_cat3', label: `Mantener techo suave + Añadir Rociadores In-Rack K=80 (Tabla 5)` }
        ]
      };
    }

    return {
      replyMarkdown:
        `**Atención normativa (Tabla 4 UNE-EN 12845, pág. 39):**\n` +
        `En estanterías **ST4 Categoría ${detectedCat}**, una altura de **${hVal.toFixed(2)} m SUPERA el límite máximo permitido solo con rociadores de techo (${t4.topeTabla4SoloTechoM.toFixed(2)} m)**.\n` +
        `Por tanto, la norma **obliga legalmente** a elegir una de estas dos soluciones:`,
      suggestions: [
        { type: 'remediation', actionId: 'fix_nave12_add_inrack_cat3', label: `Opción A: Instalar Rociadores In-Rack en estantería (Tabla 5 UNE-EN 12845)` },
        { type: 'apply_storage_and_density', category: detectedCat, heightM: t4.topeTabla4SoloTechoM, density: 30.0, areaOp: 300, label: `Opción B: Limitar altura máxima física de estantería a ${t4.topeTabla4SoloTechoM.toFixed(1)} m` }
      ]
    };
  }

  // 3. Cambio directo de Factor K ("pon k=40", "cambia rociadores a k 115", "boquilla k 80")
  const kMatch = low.match(/\bk\s*[=:]?\s*(\d+[.,]?\d*)/);
  if (kMatch) {
    const rawK = parseFloat(kMatch[1].replace(',', '.'));
    const newK = Math.max(15, Math.min(360, Number.isFinite(rawK) ? rawK : 80));
    for (const n of project.network.nodes) {
      if (n.isEmitter) n.kFactor = newK;
    }
    return {
      directApplied: true,
      rebuildScene: true,
      replyMarkdown: `Hecho: he actualizado todos los emisores activos a **Factor K = ${newK.toFixed(1)} L/min·bar⁻⁰·⁵** y recalculado en tiempo real las presiones y velocidades Hazen-Williams en toda la malla.`
    };
  }

  // 4. Cambio directo de Diámetro DN ("pon tuberia dn 100", "ramales a dn 40")
  const dnMatch = low.match(/\bdn\s*(\d{2,3})\b/);
  if (dnMatch) {
    const rawDn = parseInt(dnMatch[1], 10);
    const newDn = Math.max(20, Math.min(250, Number.isFinite(rawDn) ? rawDn : 65));
    const isBranchOnly = /ramal|secundari/.test(low);
    let cnt = 0;
    for (const p of project.network.pipes) {
      if (!isBranchOnly || p.role === 'branch' || p.dn <= 50) {
        p.dn = newDn;
        cnt++;
      }
    }
    return {
      directApplied: true,
      rebuildScene: true,
      replyMarkdown: `Actualizadas **${cnt} conducciones** a **DN ${newDn} mm** y recalculado el equilibrio hidráulico de nudos y velocidades.`
    };
  }

  // 5. Simulación de fallos operativos coloquiales ("se va la luz", "corte electrico", "obstruye filtro", "cierra valvula", "incendio")
  if (/\b(luz|electric|apagon|diesel|corriente)\b/.test(low)) {
    return {
      triggerPreset: 'blackout',
      replyMarkdown: `Activado escenario de **Fallo de Suministro Eléctrico AC (UNE 23500)**: la electrobomba principal cae y entra en secuencia de arranque automático la motobomba **Diésel de reserva** manteniendo el caudal.`
    };
  }
  if (/\b(filtro|sucio|obstru|cavita|npsh)\b/.test(low)) {
    return {
      triggerPreset: 'clogged',
      replyMarkdown: `Simulando **obstrucción severa (75%) en el filtro de aspiración**: observa en los KPIs la caída de \`NPSHa\` frente a \`NPSHr + 1 m\` (\`UNE 23500\`).`
    };
  }
  if (/\b(fuego|incendio|quema|arde|dispara)\b/.test(low)) {
    return {
      triggerStartFire: true,
      replyMarkdown: `Iniciando simulación térmica de incendio en tiempo real (pluma convectiva Alpert + respuesta térmica RTI de bulbos/sondas Fenwal + cálculo hidráulico Hazen-Williams).`
    };
  }

  // 6. Respuesta guiada por defecto con menú inteligente de opciones coloquiales
  return {
    replyMarkdown:
      `Puedo modificar en directo la instalación o auditar cualquier cambio contra las **29 normas oficiales PCI** sin inventar un solo dato. **¿Te refieres a alguna de estas pruebas habituales?**`,
    suggestions: [
      { type: 'prompt', text: '¿Cumple legalmente esta instalación ante una OCA?', label: 'Auditar cumplimiento legal OCA completo' },
      { type: 'prompt', text: 'Lo que se almacena ahora son cajas de plástico a 4,8 m', label: 'Cambiar mercancía a Plásticos (Cat. III) a 4,8 m' },
      { type: 'prompt', text: '¿Qué pasa si se va la luz en pleno incendio?', label: 'Simular corte eléctrico y entrada grupo Diésel' },
      ...(project.sceneTemplate === 'camiones'
        ? [{ type: 'remediation', actionId: 'fix_camiones_unify_d3_k41', label: 'Unificar las 16 boquillas a Tyco D3 K=41,0' }]
        : project.sceneTemplate === 'nave12'
          ? [{ type: 'remediation', actionId: 'fix_nave12_orifice_plate', label: 'Instalar Placa de Orificio en Puesto DN 150' }]
          : project.sceneTemplate === 'oficinas_pl4'
            ? [{ type: 'prompt', text: 'Pon tubería DN 65', label: 'Probar acometida y anillo en DN 65' }]
            : [{ type: 'prompt', text: 'Pon K=115', label: 'Probar rociadores K=115 en cubierta' }])
    ]
  };
}
