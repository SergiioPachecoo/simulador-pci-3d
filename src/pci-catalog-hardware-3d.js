// ============================================================================
// CATÁLOGO 3D DE EQUIPAMIENTO PCI REAL HOMOLOGADO (GEOMETRÍA FÍSICA DE FABRICANTE)
// Basado en hojas técnicas reales de catálogo:
//  1. INBAL Modelo 799D03 (DN 100, PN 16) — Válvula de diluvio axial wafer sin bisagra
//     en epoxi rojo RAL 3000, bridas ANSI/DIN con 8 espárragos, trim inox AISI 316,
//     filtro en Y de bronce, solenoide ATEX Ex d 24VDC, disparo manual Mod. 347 y gong EN 12259-4.
//  2. Fenwal Detect-A-Fire® Serie 27121 + Cabezal Antideflagrante M-SDAF EExd (ATEX II 2GD, 88 °C)
//     — Caja EExd aluminio fundido, 2 prensaestopas latón ATEX, racor hexagonal y vaina sensora vertical inox.
//  3. Puesto de Control Húmedo DN 150 (UNE-EN 12259-2) + Tamper eléctrico + Cámara de retardo +
//     Motor hidráulico con Gong (UNE-EN 12259-4) + Presostato + Detector de flujo + Módulo Notifier M710E.
//  4. Central de Extinción Automática (UNE-EN 12094-1), Pulsador Manual Amarillo [PD] y Azul [PP]
//     de doble acción con tapa abatible (UNE-EN 12094-3) y Sirena Estroboscópica IP65.
//  5. Rociadores Tyco Serie TY-B (TY4151 montante K=115 79°C amarillo / TY3251 colgante K=80 68°C rojo
//     con jaula guardagolpes cromada) y Boquillas Abiertas Tyco Protectospray Modelo D3 (cono 160°).
// ============================================================================

import * as THREE from 'three';

let _sharedHwMats = null;
function getCatalogMaterials() {
  if (_sharedHwMats) return _sharedHwMats;
  _sharedHwMats = {
    ral3000Epoxy:   new THREE.MeshStandardMaterial({ color: 0xc81e1e, metalness: 0.45, roughness: 0.28 }),
    flangeSteel:    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.34 }),
    aisi316Tube:    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.18 }),
    forgedBrass:    new THREE.MeshStandardMaterial({ color: 0xd4a017, metalness: 0.82, roughness: 0.24 }),
    agedBronze:     new THREE.MeshStandardMaterial({ color: 0xb47b28, metalness: 0.78, roughness: 0.30 }),
    atexCastAlu:    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.62, roughness: 0.42 }),
    atexSolenoidBk: new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.36 }),
    gaugeDialWhite: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.05 }),
    panelCabinet:   new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.35, roughness: 0.48 }),
    panelDoorLight: new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.30, roughness: 0.45 }),
    lcdBacklight:   new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }),
    mcpYellowPD:    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.30, metalness: 0.08 }),
    mcpBluePP:      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.30, metalness: 0.08 }),
    mcpFaceWhite:   new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22, metalness: 0.02 }),
    clearFlipCover: new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0.1 }),
    tamperOrange:   new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.35, metalness: 0.18 }),
    notifierWhite:  new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.38, metalness: 0.05 }),
    wireGuardChrom: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.90, roughness: 0.16 }),
    bulbRed68:      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    bulbYellow79:   new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    bulbGreen93:    new THREE.MeshBasicMaterial({ color: 0x22c55e }),
    bulbOrange57:   new THREE.MeshBasicMaterial({ color: 0xf97316 })
  };
  return _sharedHwMats;
}

function createPressureGauge3D(radius = 0.046) {
  const hm = getCatalogMaterials();
  const g = new THREE.Group();
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.024, 18), hm.forgedBrass);
  bezel.rotation.x = Math.PI / 2;
  g.add(bezel);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.84, radius * 0.84, 0.026, 18), hm.gaugeDialWhite);
  dial.rotation.x = Math.PI / 2;
  g.add(dial);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.005, radius * 0.65, 0.004), hm.atexSolenoidBk);
  needle.position.set(0.006, radius * 0.14, 0.015);
  needle.rotation.z = -0.55;
  g.add(needle);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.04, 8), hm.forgedBrass);
  stem.position.y = -radius - 0.016;
  g.add(stem);
  return g;
}

/**
 * 1. ESTACIÓN DE DILUVIO INBAL 799D03 (DN 100) + TRIM AISI 316 + SOLENOIDE ATEX + MOD. 347 + GONG EN 12259-4
 */
export function buildInbal799D03DelugeStation3D() {
  const hm = getCatalogMaterials();
  const root = new THREE.Group();
  root.name = 'INBAL_799D03_DN100_Assembly';

  // Montante vertical DN 100 de entrada (rojo RAL 3000 húmeda) y salida (galvanizada seca)
  const lowerRiser = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.057, 0.92, 18), hm.ral3000Epoxy);
  lowerRiser.position.y = 0.46;
  lowerRiser.castShadow = true;
  root.add(lowerRiser);

  // Válvula de corte de mariposa aguas arriba con volante e indicador amarillo + Tamper
  const isoBody = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.07, 18), hm.ral3000Epoxy);
  isoBody.position.y = 0.72;
  root.add(isoBody);
  const gearBox = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.10), hm.tamperOrange);
  gearBox.position.set(0.11, 0.72, 0.02);
  root.add(gearBox);
  const isoWheel = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.012, 8, 18), hm.mcpYellowPD);
  isoWheel.position.set(0.11, 0.72, 0.10);
  root.add(isoWheel);

  // Brida inferior y superior DIN DN 100 PN 16 que abrazan el cuerpo wafer axial INBAL
  for (const fy of [0.95, 1.21]) {
    const flg = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.026, 20), hm.flangeSteel);
    flg.position.y = fy;
    root.add(flg);
  }
  // 8 espárragos pasantes de acero entre bridas (diseño wafer auténtico INBAL!)
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.31, 6), hm.aisi316Tube);
    stud.position.set(Math.cos(ang) * 0.096, 1.08, Math.sin(ang) * 0.096);
    root.add(stud);
  }

  // Cuerpo axial cilíndrico INBAL 799D03 (camisa elastomérica interna, sin clapeta abisagrada)
  const inbalSleeveBody = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.23, 22), hm.ral3000Epoxy);
  inbalSleeveBody.position.y = 1.08;
  inbalSleeveBody.castShadow = true;
  root.add(inbalSleeveBody);
  const inbalCenterRib = new THREE.Mesh(new THREE.CylinderGeometry(0.093, 0.093, 0.065, 22), hm.ral3000Epoxy);
  inbalCenterRib.position.y = 1.08;
  root.add(inbalCenterRib);

  // Salida aguas abajo DN 100 en acero galvanizado (red seca de pulverizadores)
  const upperRiser = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.057, 0.56, 18), hm.aisi316Tube);
  upperRiser.position.y = 1.49;
  root.add(upperRiser);

  // Trim de control lateral en tubería inoxidable AISI 316 Ø 1/2"
  const trimLoopVert = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.52, 8), hm.aisi316Tube);
  trimLoopVert.position.set(0.18, 1.08, 0.05);
  root.add(trimLoopVert);
  for (const ty of [0.85, 1.08, 1.31]) {
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.16, 8), hm.aisi316Tube);
    branch.rotation.z = Math.PI / 2;
    branch.position.set(0.11, ty, 0.05);
    root.add(branch);
  }

  // Filtro en Y de bronce (Y-Strainer) en línea piloto de cámara
  const yStrainer = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.09, 10), hm.forgedBrass);
  yStrainer.position.set(0.20, 0.92, 0.09);
  yStrainer.rotation.x = 0.65;
  root.add(yStrainer);

  // Electroválvula Solenoide 3/2 vías 24 Vcc Antideflagrante ATEX Ex d IIC T6
  const solBrassValve = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.055, 0.052), hm.forgedBrass);
  solBrassValve.position.set(0.22, 1.16, 0.06);
  root.add(solBrassValve);
  const solExdHousing = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.105, 0.082), hm.atexSolenoidBk);
  solExdHousing.position.set(0.26, 1.22, 0.06);
  root.add(solExdHousing);
  const solStatusLed = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  solStatusLed.position.set(0.306, 1.24, 0.06);
  root.add(solStatusLed);

  // Estación de disparo manual de emergencia INBAL Mod. 347 (palanca roja)
  const mod347Plate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.012), hm.ral3000Epoxy);
  mod347Plate.position.set(-0.17, 1.04, 0.08);
  root.add(mod347Plate);
  const mod347Valve = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.06, 10), hm.forgedBrass);
  mod347Valve.rotation.x = Math.PI / 2;
  mod347Valve.position.set(-0.17, 1.04, 0.10);
  root.add(mod347Valve);
  const mod347Lever = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.014), hm.ral3000Epoxy);
  mod347Lever.position.set(-0.15, 0.99, 0.13);
  mod347Lever.rotation.z = -0.35;
  root.add(mod347Lever);

  // 2 Manómetros (presión acometida + presión cámara INBAL)
  const gUp = createPressureGauge3D(0.044);
  gUp.position.set(0.18, 0.98, 0.12);
  root.add(gUp);
  const gCh = createPressureGauge3D(0.044);
  gCh.position.set(-0.15, 1.24, 0.12);
  root.add(gCh);

  // Línea hidráulica de alarma + Presostato + Motor hidráulico y Gong rojo Ø 250 mm (UNE-EN 12259-4)
  const gongPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.42, 8), hm.aisi316Tube);
  gongPipe.rotation.z = Math.PI / 2;
  gongPipe.position.set(-0.22, 1.38, -0.02);
  root.add(gongPipe);
  const pressostat = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.095, 0.070), hm.tamperOrange);
  pressostat.position.set(-0.24, 1.45, -0.02);
  root.add(pressostat);
  const gongBell = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.145, 0.055, 22), hm.ral3000Epoxy);
  gongBell.rotation.x = Math.PI / 2;
  gongBell.position.set(-0.42, 1.38, 0.02);
  gongBell.castShadow = true;
  root.add(gongBell);
  const gongCap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.068, 12), hm.aisi316Tube);
  gongCap.rotation.x = Math.PI / 2;
  gongCap.position.set(-0.42, 1.38, 0.028);
  root.add(gongCap);

  root.userData.solenoidLed = solStatusLed;
  return root;
}

/**
 * 2. PUESTO DE CONTROL HÚMEDO DN 150 (UNE-EN 12259-2) + TAMPER + CÁMARA DE RETARDO + GONG + NOTIFIER M710E
 */
export function buildWetAlarmStationDN150_3D() {
  const hm = getCatalogMaterials();
  const root = new THREE.Group();
  root.name = 'Wet_Alarm_Station_EN12259_2_DN150';

  // Colector vertical DN 150 (Ø 168 mm)
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.084, 2.25, 20), hm.ral3000Epoxy);
  riser.position.y = 1.125;
  riser.castShadow = true;
  root.add(riser);

  // 1) Válvula de corte principal DN 150 supervisada eléctricamente (Tamper Switch)
  const bfFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.08, 20), hm.flangeSteel);
  bfFlange.position.y = 0.68;
  root.add(bfFlange);
  const tamperHousing = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, 0.11), hm.tamperOrange);
  tamperHousing.position.set(0.15, 0.68, 0.03);
  root.add(tamperHousing);
  const handWheel = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.014, 8, 20), hm.mcpYellowPD);
  handWheel.position.set(0.15, 0.68, 0.12);
  root.add(handWheel);

  // 2) Válvula de Alarma de Retención para Tubería Mojada (UNE-EN 12259-2)
  for (const fy of [0.98, 1.38]) {
    const flg = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.142, 0.028, 20), hm.flangeSteel);
    flg.position.y = fy;
    root.add(flg);
  }
  const alarmCheckBody = new THREE.Mesh(new THREE.SphereGeometry(0.138, 20, 16), hm.ral3000Epoxy);
  alarmCheckBody.scale.set(1.0, 1.35, 1.08);
  alarmCheckBody.position.y = 1.18;
  alarmCheckBody.castShadow = true;
  root.add(alarmCheckBody);
  const accessCover = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.03, 14), hm.ral3000Epoxy);
  accessCover.rotation.x = Math.PI / 2;
  accessCover.position.set(0, 1.18, 0.142);
  root.add(accessCover);

  // Manómetros B (aguas arriba/red) y C (aguas abajo/sistema)
  const gB = createPressureGauge3D(0.048);
  gB.position.set(-0.18, 1.02, 0.11);
  root.add(gB);
  const gC = createPressureGauge3D(0.048);
  gC.position.set(-0.18, 1.34, 0.11);
  root.add(gC);

  // 3) Cámara de Retardo (Retard Chamber) + Presostato de Alarma + Motor Hidráulico con Gong (EN 12259-4)
  const retardPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), hm.aisi316Tube);
  retardPipe.rotation.z = Math.PI / 2;
  retardPipe.position.set(0.18, 1.18, 0);
  root.add(retardPipe);

  const retardChamber = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.42, 16), hm.ral3000Epoxy);
  retardChamber.position.set(0.30, 1.38, 0);
  retardChamber.castShadow = true;
  root.add(retardChamber);

  const alarmPressostat = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.10, 0.075), hm.tamperOrange);
  alarmPressostat.position.set(0.30, 1.66, 0);
  root.add(alarmPressostat);

  const gongArm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 8), hm.aisi316Tube);
  gongArm.rotation.z = Math.PI / 2;
  gongArm.position.set(0.43, 1.48, 0);
  root.add(gongArm);

  const waterMotorGong = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.15, 0.06, 22), hm.ral3000Epoxy);
  waterMotorGong.rotation.x = Math.PI / 2;
  waterMotorGong.position.set(0.56, 1.48, 0.02);
  waterMotorGong.castShadow = true;
  root.add(waterMotorGong);

  // 4) Válvula de prueba y drenaje principal DN 50 (2")
  const drainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.85, 10), hm.aisi316Tube);
  drainPipe.position.set(-0.22, 0.62, -0.04);
  root.add(drainPipe);
  const drainLever = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.015), hm.mcpYellowPD);
  drainLever.position.set(-0.22, 0.88, 0.02);
  drainLever.rotation.z = 0.4;
  root.add(drainLever);

  // 5) Detector de flujo de paleta (WFD) + Módulo Monitor Direccionable Notifier M710E
  const flowSaddle = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 8, 18), hm.tamperOrange);
  flowSaddle.rotation.x = Math.PI / 2;
  flowSaddle.position.y = 1.82;
  root.add(flowSaddle);
  const wfdBox = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.12, 0.085), hm.tamperOrange);
  wfdBox.position.set(-0.13, 1.82, 0.03);
  root.add(wfdBox);

  // Caja cuadrada crema/blanca Notifier M710E con LED de comunicación direccionable
  const m710eBox = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.125, 0.048), hm.notifierWhite);
  m710eBox.position.set(-0.30, 1.82, 0.04);
  root.add(m710eBox);
  const m710eLed = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  m710eLed.position.set(-0.26, 1.85, 0.068);
  root.add(m710eLed);

  root.userData.notifierLed = m710eLed;
  return root;
}

/**
 * 3. DETECTOR TERMOCOMPENSADO FENWAL DETECT-A-FIRE® 27121 + CABEZAL ANTIDEFLAGRANTE M-SDAF EExd (88 °C)
 */
export function buildFenwal27121AtexDetector3D() {
  const hm = getCatalogMaterials();
  const grp = new THREE.Group();
  grp.name = 'Fenwal_27121_MSDAF_EExd';

  // Soporte superior de anclaje a estructura/bandeja
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.06), hm.flangeSteel);
  bracket.position.y = 0.075;
  grp.add(bracket);

  // Caja de conexiones antideflagrante EExd (aluminio fundido con tapa roscada nervada)
  const exdBox = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.105, 18), hm.atexCastAlu);
  exdBox.position.y = 0.015;
  exdBox.castShadow = true;
  grp.add(exdBox);
  const exdCover = new THREE.Mesh(new THREE.CylinderGeometry(0.073, 0.073, 0.024, 12), hm.flangeSteel);
  exdCover.position.y = 0.062;
  grp.add(exdCover);

  // 2 Prensaestopas ATEX Ex d de latón niquelado/bronce para entrada/salida del lazo
  for (const dir of [-1, 1]) {
    const gland = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.048, 8), hm.forgedBrass);
    gland.rotation.z = Math.PI / 2;
    gland.position.set(dir * 0.084, 0.015, 0);
    grp.add(gland);
  }

  // Tuerca hexagonal de acero inoxidable 7/8" del sensor Fenwal 27121
  const hexBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.032, 6), hm.aisi316Tube);
  hexBoss.position.y = -0.052;
  grp.add(hexBoss);

  // Vaina sensora cilíndrica vertical alargada AISI 304/316 (compensación de velocidad, tarada a 88 °C)
  const sensingShell = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.185, 14), hm.aisi316Tube);
  sensingShell.position.y = -0.158;
  sensingShell.castShadow = true;
  grp.add(sensingShell);
  const shellTip = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), hm.aisi316Tube);
  shellTip.position.y = -0.250;
  grp.add(shellTip);

  // Banda de identificación roja de temperatura (88 °C) + piloto LED visible en el cabezal
  const tempRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.018, 12), hm.ral3000Epoxy);
  tempRing.position.y = -0.082;
  grp.add(tempRing);

  const led = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 10), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  led.position.set(0, 0.015, 0.072);
  grp.add(led);

  return { group: grp, led };
}

/**
 * 4. CENTRAL DE EXTINCIÓN (UNE-EN 12094-1), PULSADORES [PD]/[PP] (UNE-EN 12094-3) Y SIRENA IP65
 */
export function buildExtinguishingControlStation3D() {
  const hm = getCatalogMaterials();
  const stGrp = new THREE.Group();
  stGrp.name = 'Extinguishing_Control_UNE_EN_12094';

  // Pedestal metálico anclado a solera
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.85, 10), hm.flangeSteel);
  postL.position.set(-0.24, 0.925, 0);
  stGrp.add(postL);
  const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.85, 10), hm.flangeSteel);
  postR.position.set(0.24, 0.925, 0);
  stGrp.add(postR);

  // Cofre Central de Extinción Automática UNE-EN 12094-1
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.66, 0.20), hm.panelCabinet);
  cabinet.position.set(0, 1.46, 0.08);
  cabinet.castShadow = true;
  stGrp.add(cabinet);

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.018), hm.panelDoorLight);
  door.position.set(0, 1.46, 0.185);
  stGrp.add(door);

  // Franja superior roja normativa de Extinción + Display LCD retroiluminado
  const headerBar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.065, 0.008), hm.ral3000Epoxy);
  headerBar.position.set(0, 1.71, 0.196);
  stGrp.add(headerBar);

  const lcd = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.085, 0.008), hm.lcdBacklight);
  lcd.position.set(-0.08, 1.58, 0.196);
  stGrp.add(lcd);

  // Matriz de LEDs de estado UNE-EN 12094-1 (Red OK, Z1, Z2, Descarga Activa, Bloqueo [PP])
  const leds = {
    power:   new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e })),
    zone1:   new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), new THREE.MeshBasicMaterial({ color: 0x334155 })),
    zone2:   new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), new THREE.MeshBasicMaterial({ color: 0x334155 })),
    release: new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), new THREE.MeshBasicMaterial({ color: 0x334155 })),
    hold:    new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), new THREE.MeshBasicMaterial({ color: 0x334155 }))
  };
  leds.power.position.set(0.12, 1.62, 0.198);
  leds.zone1.position.set(0.12, 1.57, 0.198);
  leds.zone2.position.set(0.17, 1.57, 0.198);
  leds.release.position.set(0.12, 1.50, 0.198);
  leds.hold.position.set(0.17, 1.50, 0.198);
  Object.values(leds).forEach(l => stGrp.add(l));

  // Cerradura de llave Nivel 2 (UNE-EN 12094-1)
  const keySwitch = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.018, 12), hm.aisi316Tube);
  keySwitch.rotation.x = Math.PI / 2;
  keySwitch.position.set(0.19, 1.36, 0.198);
  stGrp.add(keySwitch);

  // Pulsador Manual de Disparo [PD] AMARILLO (UNE-EN 12094-3, doble acción con tapa transparente)
  const buildMcpBox = (isReleasePD, posX) => {
    const mcp = new THREE.Group();
    mcp.position.set(posX, 1.02, 0.14);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.135, 0.135, 0.068),
      isReleasePD ? hm.mcpYellowPD : hm.mcpBluePP
    );
    body.castShadow = true;
    mcp.add(body);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.078, 0.008), hm.mcpFaceWhite);
    face.position.set(0, -0.005, 0.036);
    mcp.add(face);
    const centerDot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.010, 12),
      hm.atexSolenoidBk
    );
    centerDot.rotation.x = Math.PI / 2;
    centerDot.position.set(0, -0.005, 0.038);
    mcp.add(centerDot);
    // Tapa protectora transparente abatible obligatoria (doble acción EN 12094-3)
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.122, 0.014), hm.clearFlipCover);
    cover.position.set(0, 0, 0.044);
    mcp.add(cover);
    stGrp.add(mcp);
  };
  buildMcpBox(true, -0.15);  // [PD] Amarillo Disparo Manual
  buildMcpBox(false, 0.15);  // [PP] Azul Paro/Bloqueo Manual

  // Sirena Óptico-Acústica Exterior Estanca IP65 con Flash Estroboscópico
  const hornBase = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.21, 0.11), hm.ral3000Epoxy);
  hornBase.position.set(0, 2.02, 0.08);
  stGrp.add(hornBase);
  const acousticFlare = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.08, 16, 1, true), hm.ral3000Epoxy);
  acousticFlare.rotation.x = Math.PI / 2;
  acousticFlare.position.set(0, 1.97, 0.16);
  stGrp.add(acousticFlare);
  const strobeLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.056, 0.085, 16),
    new THREE.MeshBasicMaterial({ color: 0x7f1d1d })
  );
  strobeLens.position.set(0, 2.16, 0.08);
  stGrp.add(strobeLens);

  return { group: stGrp, strobeLens, leds };
}

/**
 * 5. ROCIADOR TYCO SERIE TY-B (UNE-EN 12259-1) Y BOQUILLA ABIERTA TYCO PROTECTOSPRAY MODELO D3 (160°)
 */
export function buildEmitterHardware3D(node, isDelugeSystem) {
  const hm = getCatalogMaterials();
  const headGrp = new THREE.Group();

  const isSprayNozzle = isDelugeSystem || node.orientation === 'spray_160' || node.type === 'nozzle';
  const isUpright = node.orientation === 'upright';
  const dirY = isUpright ? 1 : -1;

  // Cuerpo hexagonal roscado NPT de bronce forjado (1/2" o 3/4")
  const hexThread = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.045, 6), hm.forgedBrass);
  hexThread.position.y = dirY * 0.022;
  headGrp.add(hexThread);

  if (isSprayNozzle) {
    // BOQUILLA PULVERIZADORA ABIERTA TYCO PROTECTOSPRAY MODELO D3 (Cono 160°, sin ampolla)
    const orificeNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.018, 0.028, 12), hm.agedBronze);
    orificeNozzle.position.y = dirY * 0.055;
    headGrp.add(orificeNozzle);

    // 2 brazos esbeltos en V que sostienen el deflector externo escalonado D3
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0038, 0.095, 6), hm.forgedBrass);
      arm.position.set(sx * 0.017, dirY * 0.088, 0);
      arm.rotation.z = sx * dirY * 0.14;
      headGrp.add(arm);
    }
    // Deflector cónico abierto de bronce a 160°
    const d3Cone = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.022, 16), hm.agedBronze);
    d3Cone.position.y = dirY * 0.136;
    if (!isUpright) d3Cone.rotation.x = Math.PI;
    headGrp.add(d3Cone);
    const d3SlotPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.005, 16), hm.forgedBrass);
    d3SlotPlate.position.y = dirY * 0.142;
    headGrp.add(d3SlotPlate);

    // Marcador oculto para interfaz compatible con bulbMesh
    const dummyBulb = new THREE.Mesh(new THREE.BoxGeometry(0.001, 0.001, 0.001), hm.bulbRed68);
    dummyBulb.visible = false;
    headGrp.add(dummyBulb);
    return { headGrp, bulbMesh: dummyBulb };
  }

  // ROCIADOR AUTOMÁTICO TYCO SERIE TY-B (TY4151 Montante K=115 / TY3251 Colgante K=80)
  for (const sx of [-1, 1]) {
    const frameArm = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0048, 0.088, 7), hm.forgedBrass);
    frameArm.position.set(sx * 0.021, dirY * 0.082, 0);
    frameArm.rotation.z = -sx * dirY * 0.16;
    headGrp.add(frameArm);
  }
  const bossPin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.018, 8), hm.forgedBrass);
  bossPin.position.y = dirY * 0.122;
  headGrp.add(bossPin);

  // Deflector ranurado Tyco TY-B (plano superior en montante, corona dentada en colgante)
  const deflRadius = (node.kFactor || 80) >= 100 ? 0.058 : 0.050;
  const deflector = new THREE.Mesh(new THREE.CylinderGeometry(deflRadius, deflRadius * 0.92, 0.007, 16), hm.forgedBrass);
  deflector.position.y = dirY * 0.136;
  headGrp.add(deflector);

  // Ampolla termosensible de vidrio de 5 mm según código de color UNE-EN 12259-1
  const tC = node.bulbTempC || 68;
  const bulbMat = tC <= 60 ? hm.bulbOrange57 : (tC <= 72 ? hm.bulbRed68 : (tC <= 85 ? hm.bulbYellow79 : hm.bulbGreen93));
  const bulbMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.056, 10), bulbMat);
  bulbMesh.position.y = dirY * 0.076;
  headGrp.add(bulbMesh);

  // Jaula protectora metálica cromada (Wire Guard) en rociadores colgantes bajo altillo (Memoria Nave 12)
  if (node.sector === 'altillo' && !isUpright) {
    const guardRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0032, 6, 16), hm.wireGuardChrom);
    guardRing.rotation.x = Math.PI / 2;
    guardRing.position.y = -0.125;
    headGrp.add(guardRing);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0026, 0.125, 5), hm.wireGuardChrom);
      wire.position.set(Math.cos(a) * 0.054, -0.072, Math.sin(a) * 0.054);
      wire.rotation.z = Math.cos(a) * 0.22;
      wire.rotation.x = -Math.sin(a) * 0.22;
      headGrp.add(wire);
    }
  }

  return { headGrp, bulbMesh };
}
