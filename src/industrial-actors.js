// ============================================================================
// ACTORES INDUSTRIALES 3D EN TIEMPO REAL Y LOGÍSTICA DE ALMACÉN (CERO CARTOON)
// 1. Carretillas elevadoras contrapesadas ("toros") con mástil telescópico de 2 etapas
//    que QUITAN Y PONEN PALETS REALES en los alvéolos de las estanterías ST4 (giro 90°,
//    elevación a cota de larguero, entrada de horquillas, izado/depósito real dejando
//    el hueco libre u ocupado, marcha atrás y transporte seguro a cota baja).
// 2. Protocolo real de emergencia ante incendio: el toro sale del alvéolo, baja las
//    horquillas al suelo, estaciona fuera de vía y el CONDUCTOR BAJA DE LA CABINA
//    para evacuar a pie junto al resto de operarios hacia el Punto de Encuentro exterior,
//    desviándose automáticamente a la salida alternativa si el fuego bloquea una puerta.
// ============================================================================

import * as THREE from 'three';

function shortestAngleDiff(fromRad, toRad) {
  let d = toRad - fromRad;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class IndustrialActorsManager {
  constructor(rootGroup, mats) {
    this.rootGroup = rootGroup;
    this.mats = mats;
    this.forklifts = [];
    this.operators = [];
    this.movableSlots = [];
    this.evacElapsedSec = 0;
    this.evacCompletedSec = null;

    this._actorMats = {
      navySuit:    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.74, metalness: 0.06 }),
      pantsDark:   new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.80, metalness: 0.04 }),
      hiVisVest:   new THREE.MeshStandardMaterial({ color: 0xd9f99d, emissive: 0x65a30d, emissiveIntensity: 0.18, roughness: 0.42 }),
      hiVisOrange: new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xea580c, emissiveIntensity: 0.15, roughness: 0.44 }),
      silverTape:  new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.16 }),
      helmetWhite: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22, metalness: 0.10 }),
      helmetAmber: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.10 }),
      visorGlass:  new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.25 }),
      skinTone:    new THREE.MeshStandardMaterial({ color: 0xd8a484, roughness: 0.62, metalness: 0.02 }),
      eyeDark:     new THREE.MeshBasicMaterial({ color: 0x0f172a }),
      glovesGrip:  new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.68, metalness: 0.08 }),
      bootsDark:   new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.82, metalness: 0.16 }),
      bootToeCap:  new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.50, metalness: 0.45 }),
      forkliftOrg: new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.42, roughness: 0.34 })
    };
  }

  clear() {
    this.forklifts = [];
    this.operators = [];
    this.movableSlots = [];
    this.evacElapsedSec = 0;
    this.evacCompletedSec = null;
  }

  _createMovablePalletLoad(loadType = 0) {
    const grp = new THREE.Group();
    const wX = 1.14, dZ = 0.92;

    // Base de Europalet de madera con entradas reales para las horquillas del toro
    const topDeck = new THREE.Mesh(new THREE.BoxGeometry(wX, 0.032, dZ), this.mats.woodPallet);
    topDeck.position.y = 0.124;
    topDeck.castShadow = true;
    grp.add(topDeck);

    for (const rz of [-dZ * 0.41, 0, dZ * 0.41]) {
      const runner = new THREE.Mesh(new THREE.BoxGeometry(wX, 0.105, 0.095), this.mats.woodPallet);
      runner.position.set(0, 0.0525, rz);
      grp.add(runner);
    }

    if (loadType === 1) {
      // 4 Bidones azules HDPE de 200 L sobre europalet
      for (const ox of [-0.26, 0.26]) {
        for (const oz of [-0.22, 0.22]) {
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.82, 16), this.mats.hdpeBlueDrum);
          drum.position.set(ox, 0.55, oz);
          drum.castShadow = true;
          grp.add(drum);
        }
      }
    } else if (loadType === 2) {
      // Cajas retractiladas sobre europalet
      const box = new THREE.Mesh(new THREE.BoxGeometry(wX * 0.88, 0.84, dZ * 0.86), this.mats.shrinkCardboard);
      box.position.set(0, 0.56, 0);
      box.castShadow = true;
      grp.add(box);
    } else {
      // Big-Bag FIBC blanco con eslingas superiores
      const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.49, 0.90, 12), this.mats.bigBagWhite);
      bag.rotation.y = Math.PI / 4;
      bag.position.set(0, 0.59, 0);
      bag.castShadow = true;
      grp.add(bag);
    }

    return grp;
  }

  populateForProject(project, interactiveRackSlots = []) {
    this.clear();
    this.project = project;

    // Inicializar alvéolos dinámicos reales en estanterías (60% con palet real extraíble, 40% huecos libres para depositar!)
    if (Array.isArray(interactiveRackSlots) && interactiveRackSlots.length > 0) {
      interactiveRackSlots.forEach((s, idx) => {
        const occupied = (idx % 5 !== 1) && (idx % 5 !== 3); // Alterna alvéolos llenos y vacíos de forma natural
        let palletMesh = null;
        if (occupied) {
          palletMesh = this._createMovablePalletLoad(s.loadType ?? (idx % 3));
          palletMesh.position.set(s.x, s.beamY, s.z);
          this.rootGroup.add(palletMesh);
        }
        this.movableSlots.push({
          ...s,
          occupied,
          palletMesh,
          reservedBy: null
        });
      });
    }

    if (project.sceneTemplate === 'nave12') {
      // 2 Carretillas contrapesadas ("Toros") operando activamente contra las estanterías ST4!
      const fk1 = this._spawnForklift({
        id: 'TORO_1',
        name: 'Toro #1 · Pasillo Central ST4',
        xMin: 5.2,
        xMax: 34.8,
        zAisle: 9.95,
        speed: 2.35,
        phase: 0.12,
        startLoaded: false, // Empieza sacando un palet real de la estantería central!
        cargoType: 'bigbag',
        parkX: 35.8,
        parkZ: 11.15,
        driverEvacPrimary: [
          [38.4, 0, 9.95],
          [38.4, 0, -4.6]
        ],
        driverEvacAlt: [
          [1.2, 0, 9.95],
          [-3.8, 0, 9.95]
        ],
        primaryExitPos: [38.4, 0.0]
      });

      const fk2 = this._spawnForklift({
        id: 'TORO_2',
        name: 'Toro #2 · Pasillo Sur Materias Primas',
        xMin: 5.5,
        xMax: 34.2,
        zAisle: 3.45,
        speed: 2.10,
        phase: 0.55,
        startLoaded: true, // Empieza con un palet de bidones listo para meterlo en un hueco vacío!
        cargoType: 'drums',
        parkX: 35.4,
        parkZ: 2.85,
        driverEvacPrimary: [
          [38.4, 0, 3.45],
          [38.4, 0, -5.2]
        ],
        driverEvacAlt: [
          [1.2, 0, 3.45],
          [-3.8, 0, 8.6]
        ],
        primaryExitPos: [38.4, 0.0]
      });

      this.forklifts.push(fk1, fk2);

      // 3 Operarios Industriales de Planta + 2 Conductores de Toro (que evacúan a pie en caso de fuego!)
      this.operators.push(
        this._spawnOperator({
          name: 'Operario #1 · Pasillo Central ST4',
          role: 'Jefe Equipo Intervención (EPI)',
          helmet: 'white',
          vestOrange: false,
          speed: 1.15,
          patrolWaypoints: [
            [8.2, 0, 8.55],
            [32.5, 0, 8.55],
            [32.5, 0, 11.35],
            [8.2, 0, 11.35]
          ],
          evacWaypoints: [
            [38.4, 0, 8.8],
            [38.4, 0, -3.8]
          ],
          altEvacWaypoints: [
            [1.2, 0, 9.95],
            [-3.8, 0, 10.8]
          ],
          primaryExitPos: [38.4, 0.0],
          exitLabel: 'Salida Sur Principal',
          altExitLabel: 'Salida Emergencia Oeste'
        }),
        this._spawnOperator({
          name: 'Operario #2 · Almacén Norte',
          role: 'Equipo Primera Intervención',
          helmet: 'amber',
          vestOrange: true,
          speed: 1.10,
          patrolWaypoints: [
            [30.5, 0, 16.45],
            [8.0, 0, 16.45]
          ],
          evacWaypoints: [
            [1.2, 0, 16.45],
            [0.0, 0, 10.2],
            [-3.8, 0, 9.2]
          ],
          altEvacWaypoints: [
            [38.4, 0, 16.45],
            [38.4, 0, -4.4]
          ],
          primaryExitPos: [0.0, 10.2],
          exitLabel: 'Salida Emergencia Oeste',
          altExitLabel: 'Salida Sur Principal'
        }),
        this._spawnOperator({
          name: 'Operario #3 · Expediciones Bajo Altillo R-60',
          role: 'Equipo Alarma y Evacuación (EAE)',
          helmet: 'amber',
          vestOrange: false,
          speed: 1.02,
          patrolWaypoints: [
            [42.2, 0, 6.2],
            [47.2, 0, 6.2],
            [47.2, 0, 13.4],
            [42.2, 0, 13.4]
          ],
          evacWaypoints: [
            [48.8, 0, 9.95],
            [52.6, 0, 9.95]
          ],
          altEvacWaypoints: [
            [38.4, 0, 6.2],
            [38.4, 0, -5.0]
          ],
          primaryExitPos: [49.5, 9.95],
          exitLabel: 'Salida Este Expediciones',
          altExitLabel: 'Salida Sur Principal'
        })
      );

      this._attachDismountOperatorsToForklifts();
    } else if (project.sceneTemplate === 'camiones') {
      const fkRoad = this._spawnForklift({
        id: 'TORO_EXT',
        name: 'Toro #1 · Vial Logístico Exterior',
        xMin: -6.5,
        xMax: 15.5,
        zAisle: -7.4,
        speed: 2.25,
        phase: 0.25,
        startLoaded: true,
        cargoType: 'drums',
        parkX: 16.2,
        parkZ: -7.4,
        driverEvacPrimary: [
          [14.5, 0, 2.5],
          [10.8, 0, 6.6]
        ],
        primaryExitPos: [10.8, 6.6]
      });
      this.forklifts.push(fkRoad);

      this.operators.push(
        this._spawnOperator({
          name: 'Operario #1 · Pasarela Cisterna (+2,44 m)',
          role: 'Operador Trasiego ADR',
          helmet: 'amber',
          vestOrange: true,
          speed: 0.98,
          patrolWaypoints: [
            [2.6, 2.49, 0.72],
            [6.3, 2.49, 0.72]
          ],
          evacWaypoints: [
            [4.00, 2.49, 1.46],
            [4.00, 1.98, 3.40],
            [0.70, 0.63, 3.40],
            [0.70, 0.00, 1.65],
            [0.70, 0.00, 4.80],
            [9.60, 0.00, 6.60]
          ],
          altEvacWaypoints: [
            [4.00, 2.49, 1.46],
            [4.00, 1.98, 3.40],
            [0.70, 0.63, 3.40],
            [0.70, 0.00, 4.80],
            [9.60, 0.00, 6.60]
          ],
          primaryExitPos: [0.70, 3.40],
          exitLabel: 'Escalera U 3 Tramos -> Barlovento',
          altExitLabel: 'Escalera U -> Punto Encuentro'
        }),
        this._spawnOperator({
          name: 'Operario #2 · Supervisor Trasiego / Central',
          role: 'Jefe Intervención APQ',
          helmet: 'white',
          vestOrange: false,
          speed: 1.08,
          patrolWaypoints: [
            [5.6, 0, 0.95],
            [7.8, 0, 1.65],
            [5.6, 0, 2.35]
          ],
          evacWaypoints: [
            [8.2, 0, 4.8],
            [10.2, 0, 6.6]
          ],
          primaryExitPos: [8.2, 4.8],
          exitLabel: 'Ruta Barlovento Central Extinción'
        })
      );
      this._attachDismountOperatorsToForklifts();
    } else if (project.sceneTemplate === 'oficinas_pl4') {
      // Planta 4 Oficinas: CERO carretillas; ocupantes administrativos evacuando hacia vestíbulo protegido Este (o escalera Oeste)
      this.operators.push(
        this._spawnOperator({
          name: 'Ocupante #1 · Sala Diáfana Puestos Trabajo',
          role: 'Responsable Planta (EAE)',
          helmet: 'white',
          vestOrange: false,
          speed: 1.02,
          patrolWaypoints: [
            [7.10, 0, 0.72],
            [16.80, 0, 0.72],
            [16.80, 0, 4.45],
            [7.10, 0, 4.45]
          ],
          evacWaypoints: [
            [17.35, 0, 1.60],
            [21.40, 0, 1.60]
          ],
          altEvacWaypoints: [
            [6.20, 0, 1.60],
            [-2.20, 0, 1.60]
          ],
          primaryExitPos: [18.60, 1.60],
          exitLabel: 'Salida Principal Este (Escalera EI-120)',
          altExitLabel: 'Salida Alternativa Oeste'
        }),
        this._spawnOperator({
          name: 'Ocupante #2 · Sala de Reuniones',
          role: 'Personal Administrativo',
          helmet: 'amber',
          vestOrange: true,
          speed: 0.96,
          patrolWaypoints: [
            [1.35, 0, 1.55],
            [5.20, 0, 1.55],
            [5.20, 0, 7.80],
            [1.35, 0, 7.80]
          ],
          evacWaypoints: [
            [6.20, 0, 1.60],
            [17.35, 0, 1.60],
            [22.10, 0, 2.20]
          ],
          altEvacWaypoints: [
            [1.00, 0, 1.60],
            [-2.20, 0, 1.60]
          ],
          primaryExitPos: [18.60, 1.60],
          exitLabel: 'Paso Reuniones -> Salida Principal Este',
          altExitLabel: 'Salida Emergencia Oeste'
        })
      );
    } else {
      const lenX = project.dimensions?.lengthX || 30;
      const widY = project.dimensions?.widthY || 18;
      const fkCustom = this._spawnForklift({
        id: 'TORO_1',
        name: 'Toro #1 · Pasillo Central',
        xMin: 3.2,
        xMax: Math.max(8.0, lenX - 3.2),
        zAisle: widY * 0.5,
        speed: 2.1,
        phase: 0.1,
        startLoaded: false,
        cargoType: 'bigbag',
        parkX: Math.max(8.0, lenX - 2.4),
        parkZ: widY * 0.5 + 0.8,
        driverEvacPrimary: [[lenX + 3.2, 0, widY * 0.5]],
        driverEvacAlt: [[-3.2, 0, widY * 0.5]],
        primaryExitPos: [lenX, widY * 0.5]
      });
      this.forklifts.push(fkCustom);

      this.operators.push(
        this._spawnOperator({
          name: 'Operario #1 · Inspector Técnico Planta',
          role: 'Jefe Intervención',
          helmet: 'white',
          vestOrange: false,
          speed: 1.1,
          patrolWaypoints: [
            [3.5, 0, widY * 0.25],
            [Math.max(7.5, lenX - 3.5), 0, widY * 0.25]
          ],
          evacWaypoints: [
            [lenX - 0.5, 0, widY * 0.5],
            [lenX + 3.4, 0, widY * 0.5 - 0.8]
          ],
          altEvacWaypoints: [[-3.4, 0, widY * 0.5]],
          primaryExitPos: [lenX, widY * 0.5],
          exitLabel: 'Salida Principal Este',
          altExitLabel: 'Salida Oeste'
        }),
        this._spawnOperator({
          name: 'Operario #2 · Operador Logístico',
          role: 'Equipo Evacuación',
          helmet: 'amber',
          vestOrange: true,
          speed: 1.04,
          patrolWaypoints: [
            [Math.max(7.5, lenX - 4.0), 0, widY * 0.72],
            [4.0, 0, widY * 0.72]
          ],
          evacWaypoints: [
            [0.5, 0, widY * 0.5],
            [-3.4, 0, widY * 0.5 + 0.8]
          ],
          altEvacWaypoints: [[lenX + 3.4, 0, widY * 0.5 + 0.8]],
          primaryExitPos: [0, widY * 0.5],
          exitLabel: 'Salida Emergencia Oeste',
          altExitLabel: 'Salida Este'
        })
      );
      this._attachDismountOperatorsToForklifts();
    }
  }

  _attachDismountOperatorsToForklifts() {
    this.forklifts.forEach((fk, idx) => {
      const drvOp = this._spawnOperator({
        name: `Carretillero #${idx + 1} (${fk.cfg.name.split('·')[0].trim()})`,
        role: 'Conductor Carretilla (Apea en Alarma)',
        helmet: 'amber',
        vestOrange: true,
        speed: 1.12,
        isForkliftDriver: true,
        linkedForklift: fk,
        patrolWaypoints: [[fk.cfg.parkX, 0, fk.cfg.zAisle]],
        evacWaypoints: fk.cfg.driverEvacPrimary || [[fk.cfg.parkX + 4, 0, fk.cfg.zAisle]],
        altEvacWaypoints: fk.cfg.driverEvacAlt || fk.cfg.driverEvacPrimary || [[fk.cfg.parkX + 4, 0, fk.cfg.zAisle]],
        primaryExitPos: fk.cfg.primaryExitPos || [fk.cfg.parkX, fk.cfg.zAisle],
        exitLabel: 'Parada Segura Toro -> Salida Exterior',
        altExitLabel: 'Parada Segura Toro -> Salida Alternativa'
      });
      drvOp.rig.group.visible = false;
      fk.dismountOperator = drvOp;
      this.operators.push(drvOp);
    });
  }

  _spawnOperator(cfg) {
    const rig = this._createOperatorMesh(cfg.helmet === 'white', !!cfg.vestOrange);
    const wp0 = cfg.patrolWaypoints[0];
    rig.group.position.set(wp0[0], wp0[1], wp0[2]);
    this.rootGroup.add(rig.group);
    return {
      name: cfg.name || 'Operario EPI',
      role: cfg.role || 'Personal de Planta',
      rig,
      cfg,
      wpIndex: 1 % cfg.patrolWaypoints.length,
      evacIndex: 0,
      usingAltRoute: false,
      arrivedSafe: false,
      wasEmergency: false,
      gaitPhase: Math.random() * Math.PI * 2
    };
  }

  _createOperatorMesh(isWhiteHelmet = false, isOrangeVest = false) {
    const group = new THREE.Group();
    const am = this._actorMats;

    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.145, 0.17, 14), am.pantsDark);
    pelvis.scale.set(1.06, 1.0, 0.74);
    pelvis.position.y = 0.93;
    pelvis.castShadow = true;
    group.add(pelvis);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.162, 0.042, 14), am.bootsDark);
    belt.scale.set(1.06, 1.0, 0.75);
    belt.position.y = 1.01;
    group.add(belt);

    const underShirt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.158, 0.46, 14), am.navySuit);
    underShirt.scale.set(1.08, 1.0, 0.72);
    underShirt.position.y = 1.25;
    underShirt.castShadow = true;
    group.add(underShirt);

    const vestMat = isOrangeVest ? am.hiVisOrange : am.hiVisVest;
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.166, 0.41, 14), vestMat);
    vest.scale.set(1.08, 1.0, 0.73);
    vest.position.y = 1.24;
    vest.castShadow = true;
    group.add(vest);

    for (const ty of [1.11, 1.25]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.197, 0.174, 0.032, 14), am.silverTape);
      band.scale.set(1.08, 1.0, 0.74);
      band.position.y = ty;
      group.add(band);
    }
    for (const sx of [-0.085, 0.085]) {
      const vStrap = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.265), am.silverTape);
      vStrap.position.set(sx, 1.34, 0);
      group.add(vStrap);
    }

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.48, 0);
    group.add(headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.09, 12), am.skinTone);
    neck.position.y = 0.035;
    headGroup.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.102, 16, 14), am.skinTone);
    head.scale.set(0.92, 1.08, 0.98);
    head.position.set(0, 0.125, 0.008);
    head.castShadow = true;
    headGroup.add(head);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.032, 6), am.skinTone);
    nose.rotation.x = Math.PI * 0.5;
    nose.position.set(0, 0.122, 0.108);
    headGroup.add(nose);
    for (const ex of [-0.034, 0.034]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.010, 8, 8), am.eyeDark);
      eye.position.set(ex, 0.138, 0.096);
      headGroup.add(eye);
    }

    const hMat = isWhiteHelmet ? am.helmetWhite : am.helmetAmber;
    const helmetDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.114, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hMat
    );
    helmetDome.scale.set(0.95, 1.02, 1.05);
    helmetDome.position.set(0, 0.150, 0.005);
    helmetDome.castShadow = true;
    headGroup.add(helmetDome);

    const helmetPeak = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.122, 0.014, 16), hMat);
    helmetPeak.scale.set(0.94, 1.0, 1.16);
    helmetPeak.position.set(0, 0.152, 0.028);
    headGroup.add(helmetPeak);

    const safetyVisor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.106, 0.104, 0.044, 14, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
      am.visorGlass
    );
    safetyVisor.position.set(0, 0.138, 0.014);
    headGroup.add(safetyVisor);

    const makeArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.225, 1.43, 0);
      pivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 10), am.navySuit));
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.043, 0.28, 10), am.navySuit);
      upper.position.y = -0.14;
      upper.castShadow = true;
      pivot.add(upper);

      const elbowGrp = new THREE.Group();
      elbowGrp.position.set(0, -0.28, 0);
      elbowGrp.rotation.x = -0.26;
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.035, 0.25, 10), am.navySuit);
      fore.position.y = -0.125;
      fore.castShadow = true;
      elbowGrp.add(fore);

      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.040, 10, 10), am.glovesGrip);
      glove.scale.set(0.85, 1.25, 0.95);
      glove.position.set(0, -0.265, 0.01);
      elbowGrp.add(glove);

      pivot.add(elbowGrp);
      group.add(pivot);
      return pivot;
    };
    const armL = makeArm(-1);
    const armR = makeArm(1);

    const makeLeg = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.098, 0.88, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.42, 12), am.pantsDark);
      thigh.position.y = -0.21;
      thigh.castShadow = true;
      pivot.add(thigh);

      const kneePivot = new THREE.Group();
      kneePivot.position.y = -0.42;
      kneePivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 10), am.glovesGrip));

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.044, 0.38, 12), am.pantsDark);
      shin.position.y = -0.19;
      shin.castShadow = true;
      kneePivot.add(shin);

      const bootAnkle = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.085, 0.22), am.bootsDark);
      bootAnkle.position.set(0, -0.415, 0.035);
      kneePivot.add(bootAnkle);
      const steelToe = new THREE.Mesh(new THREE.SphereGeometry(0.050, 10, 8), am.bootToeCap);
      steelToe.scale.set(0.95, 0.72, 1.15);
      steelToe.position.set(0, -0.425, 0.115);
      kneePivot.add(steelToe);

      pivot.add(kneePivot);
      group.add(pivot);
      return { hip: pivot, knee: kneePivot };
    };
    const legL = makeLeg(-1);
    const legR = makeLeg(1);

    return { group, headGroup, armL, armR, legL, legR };
  }

  _spawnForklift(cfg) {
    // Filtrar los alvéolos reales de estantería accesibles desde el pasillo de este toro
    const aisleSlots = this.movableSlots.filter(s => {
      const standZ = s.z - s.approachDirZ * 2.50;
      return Math.abs(standZ - cfg.zAisle) < 2.25;
    });

    const rig = this._createForkliftMesh();
    let carriedPallet = null;
    if (cfg.startLoaded) {
      carriedPallet = this._createMovablePalletLoad(cfg.cargoType === 'drums' ? 1 : 0);
      carriedPallet.position.set(-0.56, 0.035, 0);
      rig.carriage.add(carriedPallet);
    }

    // Colocar el toro cerca de su primer alvéolo objetivo para que la maniobra de carga/descarga se vea desde el primer segundo!
    let startX = cfg.xMin + (cfg.xMax - cfg.xMin) * (cfg.phase || 0.2);
    if (aisleSlots.length > 0) {
      const firstCand = aisleSlots.find(s => cfg.startLoaded ? !s.occupied : s.occupied) || aisleSlots[0];
      startX = Math.max(cfg.xMin, firstCand.x - 2.6);
    }

    rig.group.position.set(startX, 0, cfg.zAisle);
    rig.group.rotation.y = Math.PI;
    this.rootGroup.add(rig.group);

    return {
      id: cfg.id || 'TORO',
      name: cfg.name || 'Carretilla Contrapesada',
      rig,
      cfg,
      aisleSlots,
      hasRackOps: aisleSlots.length >= 2,
      carriedPallet,
      targetSlot: null,
      lastSlotId: null,
      jobMode: cfg.startLoaded ? 'place' : 'pick',
      state: aisleSlots.length >= 2 ? 'select_job' : 'road_drive',
      dir: 1,
      timer: 0,
      transferred: false,
      liftHeight: cfg.startLoaded ? 0.24 : 0.15,
      driverDismounted: false,
      dismountOperator: null,
      statusText: 'En servicio logístico'
    };
  }

  _createForkliftMesh() {
    const fl = new THREE.Group();
    const am = this._actorMats;

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.68, 1.06), am.forkliftOrg);
    chassis.position.set(0, 0.50, 0);
    chassis.castShadow = true;
    fl.add(chassis);

    const counterWeight = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.74, 16), this.mats.castIronDark);
    counterWeight.position.set(0.72, 0.53, 0);
    counterWeight.castShadow = true;
    fl.add(counterWeight);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.42), this.mats.castIronDark);
    seat.position.set(0.08, 0.98, 0);
    fl.add(seat);

    // Grupo del conductor sentado en cabina (se oculta cuando baja a pie para evacuar ante incendio!)
    const driverGroup = new THREE.Group();
    const driverTorso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.22), am.hiVisVest);
    driverTorso.position.set(0.05, 1.24, 0);
    driverGroup.add(driverTorso);
    const driverHead = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), am.skinTone);
    driverHead.position.set(0.03, 1.54, 0);
    driverGroup.add(driverHead);
    const driverHelmet = new THREE.Mesh(new THREE.SphereGeometry(0.108, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), am.helmetAmber);
    driverHelmet.position.set(0.03, 1.56, 0);
    driverGroup.add(driverHelmet);
    fl.add(driverGroup);

    const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.016, 8, 14), this.mats.castIronDark);
    steerWheel.rotation.y = Math.PI / 2;
    steerWheel.rotation.z = 0.55;
    steerWheel.position.set(-0.32, 1.18, 0);
    fl.add(steerWheel);

    for (const [cx, cz] of [[-0.52, -0.45], [-0.52, 0.45], [0.44, -0.45], [0.44, 0.45]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.048, 1.22, 0.048), this.mats.castIronDark);
      post.position.set(cx, 1.44, cz);
      fl.add(post);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.045, 0.98), this.mats.castIronDark);
    roof.position.set(-0.04, 2.05, 0);
    fl.add(roof);

    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.11, 12), beaconMat);
    beacon.position.set(0.28, 2.13, 0);
    fl.add(beacon);

    // Mástil fijo exterior + Mástil interior telescópico de 2 etapas (alcanza alvéolos a > 2,60 m!)
    for (const mz of [-0.33, 0.33]) {
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.085, 2.45, 0.085), this.mats.structuralSteel);
      mast.position.set(-1.02, 1.30, mz);
      mast.castShadow = true;
      fl.add(mast);
    }
    const innerMast = new THREE.Group();
    for (const mz of [-0.26, 0.26]) {
      const ch = new THREE.Mesh(new THREE.BoxGeometry(0.068, 2.35, 0.068), this.mats.galvanizedSteel);
      ch.position.set(-1.03, 1.32, mz);
      innerMast.add(ch);
    }
    const liftRod = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 2.30, 10), this.mats.stainlessInox);
    liftRod.position.set(-0.98, 1.30, 0);
    innerMast.add(liftRod);
    fl.add(innerMast);

    // Portahorquillas móvil (vacío cuando deja el palet en estantería!)
    const carriage = new THREE.Group();
    carriage.position.set(-1.08, 0.16, 0);
    fl.add(carriage);

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.62, 0.88), this.mats.castIronDark);
    backrest.position.set(0, 0.32, 0);
    carriage.add(backrest);

    for (const fz of [-0.27, 0.27]) {
      const fork = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.042, 0.105), this.mats.structuralSteel);
      fork.position.set(-0.56, 0.02, fz);
      carriage.add(fork);
    }

    const wheels = [];
    const wGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.21, 18);
    wGeo.rotateX(Math.PI / 2);
    const hGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.22, 12);
    hGeo.rotateX(Math.PI / 2);
    for (const [wx, wz] of [[-0.65, -0.47], [-0.65, 0.47], [0.65, -0.43], [0.65, 0.43]]) {
      const wGrp = new THREE.Group();
      wGrp.position.set(wx, 0.25, wz);
      wGrp.add(new THREE.Mesh(wGeo, this.mats.rubberTire));
      wGrp.add(new THREE.Mesh(hGeo, this.mats.galvanizedSteel));
      fl.add(wGrp);
      wheels.push(wGrp);
    }

    return { group: fl, driverGroup, innerMast, carriage, wheels, beaconMat };
  }

  _syncForkliftMast(fk) {
    fk.rig.carriage.position.y = fk.liftHeight;
    fk.rig.innerMast.position.y = Math.max(0, (fk.liftHeight - 1.05) * 0.82);
  }

  _stepForkliftRackCycle(fk, dt) {
    const pos = fk.rig.group.position;
    const { cfg } = fk;

    if (fk.state === 'select_job') {
      const needOccupied = !fk.carriedPallet;
      const candidates = fk.aisleSlots.filter(
        s => s.occupied === needOccupied && (!s.reservedBy || s.reservedBy === fk.id) && s.id !== fk.lastSlotId
      );
      const pool = candidates.length > 0
        ? candidates
        : fk.aisleSlots.filter(s => s.occupied === needOccupied && (!s.reservedBy || s.reservedBy === fk.id));

      if (pool.length === 0) {
        fk.statusText = 'En espera de alvéolo libre';
        return;
      }

      // Si lleva palet, elegir un alvéolo vacío al menos a > 4 m de distancia para que se vea el traslado por el pasillo!
      let chosen = pool[0];
      if (fk.carriedPallet) {
        const farOnes = pool.filter(s => Math.abs(s.x - pos.x) > 4.5);
        const list = farOnes.length > 0 ? farOnes : pool;
        chosen = list[Math.floor((pos.x * 7 + fk.liftHeight * 13) % list.length)] || list[0];
      } else {
        // Elegir el alvéolo ocupado más cercano para recoger rápido
        chosen = pool.reduce((best, s) => (Math.abs(s.x - pos.x) < Math.abs(best.x - pos.x) ? s : best), pool[0]);
      }

      if (fk.targetSlot && fk.targetSlot.reservedBy === fk.id) fk.targetSlot.reservedBy = null;
      chosen.reservedBy = fk.id;
      fk.targetSlot = chosen;
      fk.jobMode = needOccupied ? 'pick' : 'place';
      fk.transferred = false;
      fk.state = 'drive_aisle';
    }

    const slot = fk.targetSlot;
    if (!slot) {
      fk.state = 'select_job';
      return;
    }

    const dirZ = slot.approachDirZ; // +1 mirando hacia +Z (yaw = +pi/2), -1 mirando hacia -Z (yaw = -pi/2)
    const rackYaw = dirZ > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    const standoffZ = cfg.zAisle;
    const insertZ = slot.z - dirZ * 1.62; // Horquillas centradas exactamente bajo el europalet!

    if (fk.state === 'drive_aisle') {
      fk.statusText = fk.jobMode === 'pick'
        ? `Yendo a recoger palet (${slot.id})`
        : `Transportando palet hacia hueco libre (${slot.id})`;
      const travelLift = fk.carriedPallet ? 0.24 : 0.15;
      fk.liftHeight += (travelLift - fk.liftHeight) * Math.min(1, dt * 4.0);
      this._syncForkliftMast(fk);

      const dx = slot.x - pos.x;
      const dz = standoffZ - pos.z;
      const desiredYaw = dx >= 0 ? Math.PI : 0;
      const dYaw = shortestAngleDiff(fk.rig.group.rotation.y, desiredYaw);

      if (Math.abs(dx) > 0.45 && Math.abs(dYaw) > 0.25) {
        // Alinear primero con el pasillo antes de acelerar
        fk.rig.group.rotation.y += Math.sign(dYaw) * Math.min(Math.abs(dYaw), 2.8 * dt);
        for (const w of fk.rig.wheels) w.rotation.z -= 0.8 * dt;
        return;
      }

      fk.rig.group.rotation.y += dYaw * Math.min(1, dt * 6.0);
      const dist = Math.hypot(dx, dz);
      if (dist < 0.05) {
        pos.x = slot.x;
        pos.z = standoffZ;
        fk.state = 'turn_to_rack';
      } else {
        const slow = Math.min(1.0, dist / 2.0 + 0.25);
        const step = Math.min(dist, cfg.speed * slow * dt);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        for (const w of fk.rig.wheels) w.rotation.z -= step / 0.25;
      }
      return;
    }

    if (fk.state === 'turn_to_rack') {
      fk.statusText = `Encarando 90° estantería (${slot.id})`;
      const dYaw = shortestAngleDiff(fk.rig.group.rotation.y, rackYaw);
      if (Math.abs(dYaw) < 0.025) {
        fk.rig.group.rotation.y = rackYaw;
        fk.state = 'elevate_mast';
      } else {
        const turnStep = Math.sign(dYaw) * Math.min(Math.abs(dYaw), 2.35 * dt);
        fk.rig.group.rotation.y += turnStep;
        for (const w of fk.rig.wheels) w.rotation.z -= Math.abs(turnStep) * 0.45;
      }
      return;
    }

    if (fk.state === 'elevate_mast') {
      const targetY = fk.jobMode === 'pick' ? (slot.beamY - 0.03) : (slot.beamY + 0.12);
      fk.statusText = `Elevando mástil a ${targetY.toFixed(2)} m`;
      const dy = targetY - fk.liftHeight;
      if (Math.abs(dy) < 0.018) {
        fk.liftHeight = targetY;
        this._syncForkliftMast(fk);
        fk.state = 'creep_into_rack';
      } else {
        fk.liftHeight += Math.sign(dy) * Math.min(Math.abs(dy), 1.35 * dt);
        this._syncForkliftMast(fk);
      }
      return;
    }

    if (fk.state === 'creep_into_rack') {
      fk.statusText = fk.jobMode === 'pick' ? 'Introduciendo horquillas bajo palet' : 'Introduciendo palet en alvéolo libre';
      const dz = insertZ - pos.z;
      if (Math.abs(dz) < 0.02) {
        pos.z = insertZ;
        fk.timer = 0;
        fk.transferred = false;
        fk.state = 'transfer_load';
      } else {
        const step = Math.sign(dz) * Math.min(Math.abs(dz), 0.92 * dt);
        pos.z += step;
        for (const w of fk.rig.wheels) w.rotation.z -= Math.abs(step) / 0.25;
      }
      return;
    }

    if (fk.state === 'transfer_load') {
      fk.timer += dt;
      if (fk.jobMode === 'pick') {
        fk.statusText = 'Izando palet de la estantería';
        if (!fk.transferred && slot.palletMesh) {
          const pm = slot.palletMesh;
          this.rootGroup.remove(pm);
          fk.rig.carriage.add(pm);
          pm.position.set(-0.56, 0.035, 0);
          pm.rotation.set(0, 0, 0);
          fk.carriedPallet = pm;
          slot.palletMesh = null;
          slot.occupied = false;
          fk.transferred = true;
        }
        const targetLift = slot.beamY + 0.11;
        fk.liftHeight += (targetLift - fk.liftHeight) * Math.min(1, dt * 5.0);
        this._syncForkliftMast(fk);
      } else {
        fk.statusText = 'Depositando palet sobre largueros';
        const targetLift = slot.beamY - 0.035;
        fk.liftHeight += (targetLift - fk.liftHeight) * Math.min(1, dt * 5.0);
        this._syncForkliftMast(fk);
        if (!fk.transferred && fk.timer >= 0.42 && fk.carriedPallet) {
          const pm = fk.carriedPallet;
          fk.rig.carriage.remove(pm);
          this.rootGroup.add(pm);
          pm.position.set(slot.x, slot.beamY, slot.z);
          pm.rotation.set(0, 0, 0);
          slot.palletMesh = pm;
          slot.occupied = true;
          fk.carriedPallet = null;
          fk.transferred = true;
        }
      }

      if (fk.timer >= 0.85) {
        fk.lastSlotId = slot.id;
        slot.reservedBy = null;
        fk.state = 'reverse_from_rack';
      }
      return;
    }

    if (fk.state === 'reverse_from_rack') {
      fk.statusText = 'Saliendo marcha atrás al pasillo';
      const dz = standoffZ - pos.z;
      if (Math.abs(dz) < 0.03) {
        pos.z = standoffZ;
        fk.state = 'lower_mast_after_rack';
      } else {
        const step = Math.sign(dz) * Math.min(Math.abs(dz), 0.98 * dt);
        pos.z += step;
        for (const w of fk.rig.wheels) w.rotation.z += Math.abs(step) / 0.25;
      }
      return;
    }

    if (fk.state === 'lower_mast_after_rack') {
      const travelLift = fk.carriedPallet ? 0.24 : 0.15;
      fk.statusText = 'Bajando mástil a cota segura de marcha';
      const dy = travelLift - fk.liftHeight;
      if (Math.abs(dy) < 0.025) {
        fk.liftHeight = travelLift;
        this._syncForkliftMast(fk);
        fk.state = 'select_job';
      } else {
        fk.liftHeight += Math.sign(dy) * Math.min(Math.abs(dy), 1.45 * dt);
        this._syncForkliftMast(fk);
      }
    }
  }

  _isExitBlockedByFire(exitXZ, activeFires = []) {
    if (!exitXZ || !Array.isArray(activeFires) || activeFires.length === 0) return false;
    for (const f of activeFires) {
      if ((f.hrrKw || 0) > 15) {
        // Nota: en simState.fires, f.x es X y f.y es coordenada Y de planta (= Z en Three.js)!
        const d = Math.hypot((f.x || 0) - exitXZ[0], (f.y || 0) - exitXZ[1]);
        if (d < 7.2) return true;
      }
    }
    return false;
  }

  update(dtSimSec, elapsedSec, isEmergency = false, activeFires = []) {
    const dt = Math.min(0.12, dtSimSec);

    if (isEmergency) {
      this.evacElapsedSec += dt;
    } else {
      this.evacElapsedSec = 0;
      this.evacCompletedSec = null;
    }

    // 1. Actualizar Carretillas Contrapesadas ("Toros"): Maniobra real en estantería vs Protocolo de Parada y Evacuación
    for (const fk of this.forklifts) {
      const { rig, cfg } = fk;
      const pos = rig.group.position;
      const flashRate = isEmergency ? 18.0 : 7.5;
      rig.beaconMat.color.setHex(Math.sin(elapsedSec * flashRate + (cfg.phase || 0) * 6) > 0 ? 0xfbbf24 : 0x78350f);

      if (isEmergency) {
        // Paso A: si tenía las horquillas metidas en la estantería, salir primero marcha atrás al pasillo!
        if (Math.abs(pos.z - cfg.zAisle) > 0.25 && !fk.driverDismounted) {
          const dz = cfg.zAisle - pos.z;
          const stepZ = Math.sign(dz) * Math.min(Math.abs(dz), 1.25 * dt);
          pos.z += stepZ;
          fk.statusText = 'Emergencia: retirando horquillas de estantería';
          continue;
        }

        // Paso B: bajar horquillas/carga a ras de suelo (0,14 m) y apartar el toro fuera de la vía de evacuación
        fk.liftHeight += (0.14 - fk.liftHeight) * Math.min(1, dt * 3.5);
        this._syncForkliftMast(fk);

        if (!fk.driverDismounted) {
          const dx = cfg.parkX - pos.x;
          const targetParkZ = cfg.parkZ ?? cfg.zAisle;
          const dz = targetParkZ - pos.z;
          const distP = Math.hypot(dx, dz);
          if (distP > 0.35 && Math.abs(dx) < 12.0) {
            const desiredYaw = dx >= 0 ? Math.PI : 0;
            const dYaw = shortestAngleDiff(rig.group.rotation.y, desiredYaw);
            rig.group.rotation.y += dYaw * Math.min(1, dt * 6.0);
            const step = Math.min(distP, cfg.speed * 1.15 * dt);
            pos.x += (dx / distP) * step;
            pos.z += (dz / distP) * step;
            for (const w of rig.wheels) w.rotation.z -= step / 0.25;
            fk.statusText = 'Emergencia: estacionando fuera de vía';
          } else {
            // ¡Parada segura completada! El carretillero apaga tracción, baja de la cabina y evacúa a pie!
            fk.driverDismounted = true;
            rig.driverGroup.visible = false;
            fk.statusText = 'Inmovilizado seguro (horquillas en suelo · conductor evacuando)';
            if (fk.dismountOperator) {
              const dop = fk.dismountOperator;
              dop.rig.group.position.set(pos.x, 0, pos.z + (pos.z > 6 ? -0.82 : 0.82));
              dop.rig.group.visible = true;
              dop.evacIndex = 0;
              dop.arrivedSafe = false;
            }
          }
        }
        continue;
      }

      // Restaurar conductor a la cabina al reiniciar la simulación tras un incendio
      if (fk.driverDismounted) {
        fk.driverDismounted = false;
        rig.driverGroup.visible = true;
        if (fk.dismountOperator) {
          fk.dismountOperator.rig.group.visible = false;
          fk.dismountOperator.arrivedSafe = false;
        }
        fk.state = fk.hasRackOps ? 'select_job' : 'road_drive';
      }

      if (fk.hasRackOps) {
        this._stepForkliftRackCycle(fk, dt);
      } else {
        // Recorrido vial exterior (ej. Isla Camiones Cisterna APQ-1)
        const targetX = fk.dir > 0 ? cfg.xMax : cfg.xMin;
        const dist = targetX - pos.x;
        if (Math.abs(dist) < 0.15) {
          fk.dir *= -1;
        } else {
          const desiredYaw = fk.dir > 0 ? Math.PI : 0;
          rig.group.rotation.y += shortestAngleDiff(rig.group.rotation.y, desiredYaw) * Math.min(1, dt * 5.0);
          const step = Math.sign(dist) * Math.min(Math.abs(dist), cfg.speed * dt);
          pos.x += step;
          for (const w of rig.wheels) w.rotation.z -= Math.abs(step) / 0.25;
        }
      }
    }

    // 2. Actualizar Operarios y Ocupantes (Ronda habitual vs Evacuación de Emergencia hacia Punto de Encuentro)
    let totalEvacuees = 0;
    let safeCount = 0;

    for (const op of this.operators) {
      const { rig, cfg } = op;

      if (cfg.isForkliftDriver && !isEmergency) {
        rig.group.visible = false;
        continue;
      }
      if (cfg.isForkliftDriver && isEmergency && !cfg.linkedForklift?.driverDismounted) {
        totalEvacuees++;
        continue;
      }

      totalEvacuees++;

      if (isEmergency && !op.wasEmergency) {
        op.wasEmergency = true;
        op.evacIndex = 0;
        op.arrivedSafe = false;
      } else if (!isEmergency && op.wasEmergency) {
        op.wasEmergency = false;
        op.arrivedSafe = false;
        op.usingAltRoute = false;
      }

      // Hipótesis de bloqueo CTE DB-SI 3: si hay fuego junto a su salida primaria, redirigir a salida alternativa!
      if (isEmergency && cfg.altEvacWaypoints && !op.arrivedSafe) {
        op.usingAltRoute = this._isExitBlockedByFire(cfg.primaryExitPos, activeFires);
      }

      const waypoints = isEmergency
        ? (op.usingAltRoute && cfg.altEvacWaypoints ? cfg.altEvacWaypoints : cfg.evacWaypoints)
        : cfg.patrolWaypoints;
      const idx = isEmergency ? op.evacIndex : op.wpIndex;
      const target = waypoints[Math.min(idx, waypoints.length - 1)];

      const pos = rig.group.position;
      const dx = target[0] - pos.x;
      const dy = target[1] - pos.y;
      const dz = target[2] - pos.z;
      const dist3d = Math.hypot(dx, dy, dz);

      if (dist3d < 0.10) {
        if (isEmergency) {
          if (op.evacIndex < waypoints.length - 1) {
            op.evacIndex++;
          } else {
            op.arrivedSafe = true;
            safeCount++;
            rig.armL.rotation.x *= 0.82;
            rig.armR.rotation.x *= 0.82;
            rig.legL.hip.rotation.x *= 0.82;
            rig.legR.hip.rotation.x *= 0.82;
            rig.legL.knee.rotation.x = 0;
            rig.legR.knee.rotation.x = 0;
            continue;
          }
        } else {
          op.wpIndex = (op.wpIndex + 1) % waypoints.length;
        }
      } else {
        const moveSpeed = isEmergency ? cfg.speed * 1.92 : cfg.speed;
        const step = Math.min(dist3d, moveSpeed * dt);
        pos.x += (dx / dist3d) * step;
        pos.y += (dy / dist3d) * step;
        pos.z += (dz / dist3d) * step;

        if (Math.hypot(dx, dz) > 0.02) {
          const desiredYaw = Math.atan2(dx, dz);
          const diffYaw = shortestAngleDiff(rig.group.rotation.y, desiredYaw);
          rig.group.rotation.y += diffYaw * Math.min(1, dt * 8.5);
        }

        op.gaitPhase += step * 3.5;
        const swing = Math.sin(op.gaitPhase) * (isEmergency ? 0.65 : 0.42);
        rig.legL.hip.rotation.x = swing;
        rig.legR.hip.rotation.x = -swing;
        rig.legL.knee.rotation.x = Math.max(0, -Math.cos(op.gaitPhase) * 0.48);
        rig.legR.knee.rotation.x = Math.max(0, Math.cos(op.gaitPhase) * 0.48);
        rig.armL.rotation.x = -swing * 0.75;
        rig.armR.rotation.x = swing * 0.75;
      }
    }

    if (isEmergency && totalEvacuees > 0 && safeCount === totalEvacuees && this.evacCompletedSec === null) {
      this.evacCompletedSec = this.evacElapsedSec;
    }
  }

  getEvacuationTelemetry(isEmergency = false) {
    const people = this.operators.map(op => {
      const { cfg } = op;
      if (cfg.isForkliftDriver && !isEmergency) {
        return {
          name: op.name,
          role: op.role,
          state: 'operando_toro',
          label: `En cabina (${cfg.linkedForklift?.statusText || 'operando'})`
        };
      }
      if (cfg.isForkliftDriver && isEmergency && !cfg.linkedForklift?.driverDismounted) {
        return {
          name: op.name,
          role: op.role,
          state: 'asegurando_toro',
          label: 'Bajando horquillas e inmovilizando toro antes de apearse'
        };
      }
      if (!isEmergency) {
        return {
          name: op.name,
          role: op.role,
          state: 'normal',
          label: `En puesto · Vía asignada: ${cfg.exitLabel || 'Salida de Planta'}`
        };
      }
      if (op.arrivedSafe) {
        return {
          name: op.name,
          role: op.role,
          state: 'a_salvo',
          label: 'A SALVO en Punto de Encuentro Exterior'
        };
      }
      const routeName = op.usingAltRoute ? (cfg.altExitLabel || 'Salida Alternativa (Desvío por fuego)') : (cfg.exitLabel || 'Salida Principal');
      return {
        name: op.name,
        role: op.role,
        state: op.usingAltRoute ? 'desviado' : 'evacuando',
        label: `Evacuando -> ${routeName}`
      };
    });

    const safeCount = people.filter(p => p.state === 'a_salvo').length;
    const anyDiverted = people.some(p => p.state === 'desviado');
    const forkliftSummaries = this.forklifts.map(fk => ({
      name: fk.name,
      status: fk.statusText,
      carrying: !!fk.carriedPallet,
      dismounted: fk.driverDismounted
    }));

    return {
      isEmergency,
      totalPeople: people.length,
      safeCount,
      allSafe: isEmergency && people.length > 0 && safeCount === people.length,
      elapsedSec: this.evacCompletedSec !== null ? this.evacCompletedSec : this.evacElapsedSec,
      anyDiverted,
      people,
      forklifts: forkliftSummaries
    };
  }
}
