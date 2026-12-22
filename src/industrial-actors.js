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

    // Control manual interactivo de personajes con Flechas / Teclado / HUD táctil (con o sin fuego)
    this.controlledIndex = -1;
    this.followCameraEnabled = true;
    this._manualKeys = new Set();
    this._virtualMove = { up: false, down: false, left: false, right: false, sprint: false };
    this._lastManualDelta = new THREE.Vector3();
    this._selectionMarker = null;
    this.onControlledChange = null;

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
    for (const fk of this.forklifts) {
      if (fk.rig?.group?.parent) fk.rig.group.parent.remove(fk.rig.group);
    }
    for (const op of this.operators) {
      if (op.rig?.group?.parent) op.rig.group.parent.remove(op.rig.group);
    }
    for (const s of this.movableSlots) {
      if (s.palletMesh?.parent) s.palletMesh.parent.remove(s.palletMesh);
    }
    if (this._selectionMarker?.group?.parent) {
      this._selectionMarker.group.parent.remove(this._selectionMarker.group);
    }
    this._selectionMarker = null;
    this.controlledIndex = -1;
    this._manualKeys.clear();
    this._virtualMove = { up: false, down: false, left: false, right: false, sprint: false };
    this._lastManualDelta.set(0, 0, 0);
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
        pullOverZ: 11.45,
        altPullOverZ: 8.45,
        speed: 2.35,
        phase: 0.12,
        startLoaded: false, // Empieza sacando un palet real de la estantería central!
        cargoType: 'bigbag',
        parkX: 35.8,
        parkZ: 11.45,
        homeAisleZ: 9.95,
        driverEvacPrimary: [
          [38.95, 0, 9.95],
          [38.95, 0, -0.9],
          [38.50, 0, -4.9]
        ],
        driverEvacAlt: [
          [1.2, 0, 9.95],
          [-0.9, 0, 9.95],
          [-4.5, 0, 9.95]
        ],
        primaryExitPos: [38.95, 0.0],
        altExitPos: [0.0, 9.95]
      });

      const fk2 = this._spawnForklift({
        id: 'TORO_2',
        name: 'Toro #2 · Pasillo Sur Materias Primas',
        xMin: 5.5,
        xMax: 34.2,
        zAisle: 3.45,
        pullOverZ: 4.60,
        speed: 2.10,
        phase: 0.55,
        startLoaded: true, // Empieza con un palet de bidones listo para meterlo en un hueco vacío!
        cargoType: 'drums',
        parkX: 35.4,
        parkZ: 4.60,
        homeAisleZ: 3.45,
        driverEvacPrimary: [
          [38.95, 0, 3.45],
          [38.95, 0, -0.9],
          [39.40, 0, -5.4]
        ],
        driverEvacAlt: [
          [1.2, 0, 3.45],
          [1.2, 0, 9.95],
          [-0.9, 0, 9.95],
          [-4.5, 0, 9.45]
        ],
        primaryExitPos: [38.95, 0.0],
        altExitPos: [0.0, 9.95]
      });

      this.forklifts.push(fk1, fk2);

      // 3 Operarios Industriales de Planta + 2 Conductores de Toro (que evacúan a pie por las 3 puertas reales en caso de fuego!)
      this.operators.push(
        this._spawnOperator({
          name: 'Operario #1 · Pasillo Central ST4',
          role: 'Jefe Equipo Intervención (EPI)',
          helmet: 'white',
          vestOrange: false,
          speed: 1.15,
          homeAisleZ: 9.95,
          patrolWaypoints: [
            [8.2, 0, 8.55],
            [32.5, 0, 8.55],
            [32.5, 0, 11.35],
            [8.2, 0, 11.35]
          ],
          evacWaypoints: [
            [38.95, 0, 9.95],
            [38.95, 0, -0.9],
            [38.95, 0, -4.5]
          ],
          altEvacWaypoints: [
            [1.2, 0, 9.95],
            [-0.9, 0, 9.95],
            [-4.3, 0, 10.4]
          ],
          primaryExitPos: [38.95, 0.0],
          altExitPos: [0.0, 9.95],
          exitLabel: 'Puerta Salida Sur Principal',
          altExitLabel: 'Puerta Emergencia Oeste'
        }),
        this._spawnOperator({
          name: 'Operario #2 · Almacén Norte',
          role: 'Equipo Primera Intervención',
          helmet: 'amber',
          vestOrange: true,
          speed: 1.10,
          homeAisleZ: 16.45,
          patrolWaypoints: [
            [30.5, 0, 16.45],
            [8.0, 0, 16.45]
          ],
          evacWaypoints: [
            [1.2, 0, 16.45],
            [1.2, 0, 9.95],
            [-0.9, 0, 9.95],
            [-4.6, 0, 9.55]
          ],
          altEvacWaypoints: [
            [38.95, 0, 16.45],
            [38.95, 0, -0.9],
            [39.20, 0, -4.8]
          ],
          primaryExitPos: [0.0, 9.95],
          altExitPos: [38.95, 0.0],
          exitLabel: 'Puerta Emergencia Oeste',
          altExitLabel: 'Puerta Salida Sur Principal'
        }),
        this._spawnOperator({
          name: 'Operario #3 · Expediciones Bajo Altillo R-60',
          role: 'Equipo Alarma y Evacuación (EAE)',
          helmet: 'amber',
          vestOrange: false,
          speed: 1.02,
          homeAisleZ: 9.95,
          patrolWaypoints: [
            [42.2, 0, 8.35],
            [47.2, 0, 8.35],
            [47.2, 0, 11.55],
            [42.2, 0, 11.55]
          ],
          evacWaypoints: [
            [48.6, 0, 9.95],
            [50.6, 0, 9.95],
            [53.2, 0, 9.95]
          ],
          altEvacWaypoints: [
            [41.5, 0, 9.95],
            [38.95, 0, 9.95],
            [38.95, 0, -0.9],
            [38.60, 0, -5.5]
          ],
          primaryExitPos: [49.5, 9.95],
          altExitPos: [38.95, 0.0],
          exitLabel: 'Puerta Doble Este Expediciones',
          altExitLabel: 'Puerta Salida Sur Principal'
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
        pullOverZ: -8.35,
        speed: 2.25,
        phase: 0.25,
        startLoaded: true,
        cargoType: 'drums',
        parkX: 14.2,
        parkZ: -8.35,
        homeAisleZ: -7.4,
        driverEvacPrimary: [
          [13.8, 0, -6.2],
          [14.2, 0, 2.5],
          [10.8, 0, 6.6]
        ],
        driverEvacAlt: [
          [-5.2, 0, -6.2],
          [-5.2, 0, 4.8],
          [9.8, 0, 6.6]
        ],
        primaryExitPos: [10.8, 6.6],
        altExitPos: [9.8, 6.6]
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
            [4.00, 1.98, 3.15],
            [3.45, 1.98, 3.40],
            [1.25, 0.63, 3.40],
            [0.70, 0.63, 2.85],
            [0.70, 0.00, 1.55],
            [-0.55, 0.00, 1.55],
            [-0.55, 0.00, 4.85],
            [9.80, 0.00, 6.60]
          ],
          altEvacWaypoints: [
            [4.00, 2.49, 1.46],
            [4.00, 1.98, 3.15],
            [3.45, 1.98, 3.40],
            [1.25, 0.63, 3.40],
            [0.70, 0.63, 2.85],
            [0.70, 0.00, 1.55],
            [-0.55, 0.00, 1.55],
            [-0.55, 0.00, 4.85],
            [9.80, 0.00, 6.60]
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
            [17.60, 0, 1.60],
            [19.50, 0, 1.60],
            [21.80, 0, 1.45]
          ],
          altEvacWaypoints: [
            [6.80, 0, 1.60],
            [5.60, 0, 1.55],
            [-0.85, 0, 1.55],
            [-2.45, 0, 1.55]
          ],
          primaryExitPos: [18.60, 1.60],
          altExitPos: [0.00, 1.55],
          exitLabel: 'Puerta Principal Este (Escalera EI-120)',
          altExitLabel: 'Puerta Emergencia Oeste'
        }),
        this._spawnOperator({
          name: 'Ocupante #2 · Sala de Reuniones',
          role: 'Personal Administrativo',
          helmet: 'amber',
          vestOrange: true,
          speed: 0.96,
          patrolWaypoints: [
            [1.15, 0, 1.55],
            [5.15, 0, 1.55],
            [5.15, 0, 7.80],
            [1.15, 0, 7.80]
          ],
          evacWaypoints: [
            [5.50, 0, 1.60],
            [6.80, 0, 1.60],
            [19.50, 0, 1.60],
            [22.25, 0, 1.95]
          ],
          altEvacWaypoints: [
            [0.90, 0, 1.55],
            [-0.85, 0, 1.55],
            [-2.65, 0, 1.55]
          ],
          primaryExitPos: [18.60, 1.60],
          altExitPos: [0.00, 1.55],
          exitLabel: 'Puerta Reuniones -> Puerta Principal Este',
          altExitLabel: 'Puerta Emergencia Oeste'
        })
      );
    } else {
      const lenX = project.dimensions?.lengthX || 30;
      const widY = project.dimensions?.widthY || 18;
      const eaveZ = project.dimensions?.eaveZ || 8;
      const rackZs = [];
      if (project.hasRacks && eaveZ >= 4.0) {
        for (let z = 3.0; z < widY - 2.5; z += 5.5) rackZs.push(z);
      }
      let mainAisleZ = widY * 0.5;
      let southWalkZ = widY * 0.25;
      let northWalkZ = widY * 0.72;
      let pullOverOffset = 1.15;
      if (rackZs.length >= 2) {
        const midIdx = Math.floor((rackZs.length - 1) / 2);
        mainAisleZ = 0.5 * (rackZs[midIdx] + rackZs[midIdx + 1]);
        southWalkZ = 0.5 * (rackZs[0] + rackZs[1]);
        northWalkZ = Math.min(widY - 1.1, rackZs[rackZs.length - 1] + 2.0);
        pullOverOffset = 1.15;
      } else if (rackZs.length === 1) {
        mainAisleZ = Math.min(widY - 2.0, rackZs[0] + 3.2);
        southWalkZ = Math.max(1.1, rackZs[0] - 1.5);
        northWalkZ = Math.min(widY - 1.1, mainAisleZ + 2.2);
      }

      const fkCustom = this._spawnForklift({
        id: 'TORO_1',
        name: 'Toro #1 · Pasillo Central',
        xMin: 3.2,
        xMax: Math.max(8.0, lenX - 3.2),
        zAisle: mainAisleZ,
        pullOverZ: Math.min(widY - 0.9, mainAisleZ + pullOverOffset),
        altPullOverZ: Math.max(0.9, mainAisleZ - pullOverOffset),
        speed: 2.1,
        phase: 0.1,
        startLoaded: false,
        cargoType: 'bigbag',
        parkX: Math.max(8.0, lenX - 2.4),
        parkZ: Math.min(widY - 0.9, mainAisleZ + pullOverOffset),
        homeAisleZ: mainAisleZ,
        driverEvacPrimary: [[lenX - 0.8, 0, mainAisleZ], [lenX + 3.6, 0, mainAisleZ]],
        driverEvacAlt: [[0.8, 0, mainAisleZ], [-3.6, 0, mainAisleZ]],
        primaryExitPos: [lenX, mainAisleZ],
        altExitPos: [0, mainAisleZ]
      });
      this.forklifts.push(fkCustom);

      this.operators.push(
        this._spawnOperator({
          name: 'Operario #1 · Inspector Técnico Planta',
          role: 'Jefe Intervención',
          helmet: 'white',
          vestOrange: false,
          speed: 1.1,
          homeAisleZ: southWalkZ,
          patrolWaypoints: [
            [3.5, 0, southWalkZ],
            [Math.max(7.5, lenX - 3.5), 0, southWalkZ]
          ],
          evacWaypoints: [
            [lenX - 0.9, 0, southWalkZ],
            [lenX - 0.9, 0, mainAisleZ],
            [lenX + 3.6, 0, mainAisleZ - 0.7]
          ],
          altEvacWaypoints: [
            [0.9, 0, southWalkZ],
            [0.9, 0, mainAisleZ],
            [-3.6, 0, mainAisleZ - 0.7]
          ],
          primaryExitPos: [lenX, mainAisleZ],
          altExitPos: [0, mainAisleZ],
          exitLabel: 'Salida Principal Este',
          altExitLabel: 'Salida Oeste'
        }),
        this._spawnOperator({
          name: 'Operario #2 · Operador Logístico',
          role: 'Equipo Evacuación',
          helmet: 'amber',
          vestOrange: true,
          speed: 1.04,
          homeAisleZ: northWalkZ,
          patrolWaypoints: [
            [Math.max(7.5, lenX - 4.0), 0, northWalkZ],
            [4.0, 0, northWalkZ]
          ],
          evacWaypoints: [
            [0.9, 0, northWalkZ],
            [0.9, 0, mainAisleZ],
            [-3.6, 0, mainAisleZ + 0.7]
          ],
          altEvacWaypoints: [
            [lenX - 0.9, 0, northWalkZ],
            [lenX - 0.9, 0, mainAisleZ],
            [lenX + 3.6, 0, mainAisleZ + 0.7]
          ],
          primaryExitPos: [0, mainAisleZ],
          altExitPos: [lenX, mainAisleZ],
          exitLabel: 'Salida Emergencia Oeste',
          altExitLabel: 'Salida Este'
        })
      );
      this._attachDismountOperatorsToForklifts();
    }

    // Etiquetar cada malla 3D de personaje y carretilla para selección directa con clic en escena
    this.operators.forEach((op, idx) => {
      op.actorIndex = idx;
      if (op.rig?.group) {
        op.rig.group.userData.inspectInfo = { kind: 'actor', id: `ACTOR_${idx}`, actorIndex: idx };
      }
    });
    this.forklifts.forEach((fk, fIdx) => {
      fk.forkliftIndex = fIdx;
      if (fk.rig?.group) {
        fk.rig.group.userData.inspectInfo = {
          kind: 'forklift_actor',
          id: fk.id || `TORO_${fIdx + 1}`,
          forkliftIndex: fIdx,
          driverActorIndex: fk.dismountOperator?.actorIndex ?? -1
        };
      }
    });
    this._ensureSelectionMarker();
    if (typeof this.onControlledChange === 'function') {
      this.onControlledChange(this.controlledIndex, this.getControlledOperator());
    }
  }

  _ensureSelectionMarker() {
    if (this._selectionMarker) return this._selectionMarker;
    const grp = new THREE.Group();
    grp.visible = false;

    const innerGeo = new THREE.RingGeometry(0.34, 0.46, 36);
    innerGeo.rotateX(-Math.PI * 0.5);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false
    });
    const innerRing = new THREE.Mesh(innerGeo, innerMat);
    innerRing.position.y = 0.036;
    grp.add(innerRing);

    const haloGeo = new THREE.RingGeometry(0.50, 0.57, 36);
    haloGeo.rotateX(-Math.PI * 0.5);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    });
    const haloRing = new THREE.Mesh(haloGeo, haloMat);
    haloRing.position.y = 0.034;
    grp.add(haloRing);

    // Puntero frontal sobre el suelo que indica hacia dónde mira el personaje controlado
    const dirShape = new THREE.BufferGeometry();
    dirShape.setAttribute('position', new THREE.Float32BufferAttribute([
      0.0, 0.038, 0.68,
      -0.14, 0.038, 0.47,
      0.14, 0.038, 0.47
    ], 3));
    dirShape.computeVertexNormals();
    const dirArrow = new THREE.Mesh(
      dirShape,
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false })
    );
    grp.add(dirArrow);

    // Diamante / baliza flotante sobre el casco para localizar al personaje desde vista general
    const overheadCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.115, 0.24, 4),
      new THREE.MeshBasicMaterial({ color: 0x10b981 })
    );
    overheadCone.rotation.x = Math.PI;
    overheadCone.position.y = 2.02;
    grp.add(overheadCone);

    this.rootGroup.add(grp);
    this._selectionMarker = { group: grp, innerRing, haloRing, dirArrow, overheadCone };
    return this._selectionMarker;
  }

  setManualKey(code, pressed) {
    if (pressed) this._manualKeys.add(code);
    else this._manualKeys.delete(code);
  }

  setVirtualDirection(dir, pressed) {
    if (dir in this._virtualMove) {
      this._virtualMove[dir] = !!pressed;
    }
  }

  clearManualInputs() {
    this._manualKeys.clear();
    this._virtualMove = { up: false, down: false, left: false, right: false, sprint: false };
  }

  hasActiveManualMoveInput() {
    const k = this._manualKeys;
    const v = this._virtualMove;
    return !!(
      v.up || v.down || v.left || v.right ||
      k.has('ArrowUp') || k.has('ArrowDown') || k.has('ArrowLeft') || k.has('ArrowRight') ||
      k.has('KeyW') || k.has('KeyS') || k.has('KeyA') || k.has('KeyD')
    );
  }

  getControlledOperator() {
    if (this.controlledIndex < 0 || this.controlledIndex >= this.operators.length) return null;
    return this.operators[this.controlledIndex] || null;
  }

  setControlledOperator(index, isEmergency = false, activeFires = []) {
    const nextIdx = (typeof index === 'number' && index >= 0 && index < this.operators.length) ? index : -1;
    const prevIdx = this.controlledIndex;
    if (nextIdx === prevIdx) return this.getControlledOperator();

    // 1. Si soltamos al personaje anterior, reintegrarlo limpiamente en su IA (patrulla o evacuación)
    if (prevIdx >= 0 && prevIdx < this.operators.length) {
      const prevOp = this.operators[prevIdx];
      prevOp.isManuallyControlled = false;
      this._releaseOperatorBackToAI(prevOp, isEmergency, activeFires);
    }

    this.controlledIndex = nextIdx;
    this._lastManualDelta.set(0, 0, 0);

    // 2. Si tomamos control de un nuevo personaje (incluidos carretilleros con o sin fuego!), activarlo a pie
    if (nextIdx >= 0) {
      const op = this.operators[nextIdx];
      op.isManuallyControlled = true;
      if (op.cfg?.isForkliftDriver && op.cfg.linkedForklift) {
        const fk = op.cfg.linkedForklift;
        fk.manualHoldByDriver = true;
        if (fk.targetSlot && fk.targetSlot.reservedBy === fk.id) {
          fk.targetSlot.reservedBy = null;
        }
        fk.targetSlot = null;
        if (!fk.driverDismounted) {
          fk.driverDismounted = true;
          fk.rig.driverGroup.visible = false;
          const fPos = fk.rig.group.position;
          const fry = fk.rig.group.rotation.y;
          const sidePref = fPos.z >= fk.cfg.zAisle ? -1 : 1;
          const perpX = Math.sin(fry);
          const perpZ = Math.cos(fry);
          const sideSign = (perpZ * sidePref >= 0) ? 1 : -1;
          const spawnX = fPos.x + perpX * 0.92 * sideSign;
          const spawnZ = fPos.z + perpZ * 0.92 * sideSign;
          op.rig.group.position.set(spawnX, 0, spawnZ);
          op.rig.group.rotation.y = Math.atan2(perpX * sideSign, perpZ * sideSign);
        }
        op.rig.group.visible = true;
      } else {
        op.rig.group.visible = true;
      }
      op.arrivedSafe = isEmergency ? this._isInsideSafeMusterZone(op.rig.group.position.x, op.rig.group.position.z) : false;
      this._ensureSelectionMarker();
      if (this._selectionMarker) {
        this._selectionMarker.group.visible = true;
        this._selectionMarker.group.position.copy(op.rig.group.position);
      }
    } else if (this._selectionMarker) {
      this._selectionMarker.group.visible = false;
    }

    if (typeof this.onControlledChange === 'function') {
      this.onControlledChange(this.controlledIndex, this.getControlledOperator());
    }
    return this.getControlledOperator();
  }

  cycleControlledOperator(step = 1, isEmergency = false, activeFires = []) {
    if (!this.operators || this.operators.length === 0) return null;
    if (this.controlledIndex < 0) {
      return this.setControlledOperator(0, isEmergency, activeFires);
    }
    const next = (this.controlledIndex + step + this.operators.length) % this.operators.length;
    return this.setControlledOperator(next, isEmergency, activeFires);
  }

  _releaseOperatorBackToAI(op, isEmergency = false, activeFires = []) {
    if (!op) return;
    const { cfg, rig } = op;
    const pos = rig.group.position;

    if (cfg.isForkliftDriver && cfg.linkedForklift) {
      const fk = cfg.linkedForklift;
      fk.manualHoldByDriver = false;
      if (!isEmergency) {
        this._recoverForkliftFromEmergency(fk);
        return;
      }
      // En incendio activo: el toro queda inmovilizado seguro y el carretillero evacúa a pie desde donde esté
      op.wasEmergency = true;
      op.arrivedSafe = this._isInsideSafeMusterZone(pos.x, pos.z);
      if (!op.arrivedSafe) {
        this._evaluateOperatorEvacRoute(op, activeFires);
      }
      return;
    }

    if (isEmergency) {
      op.wasEmergency = true;
      op.arrivedSafe = this._isInsideSafeMusterZone(pos.x, pos.z);
      if (!op.arrivedSafe) {
        this._evaluateOperatorEvacRoute(op, activeFires);
        // Si está subido en la pasarela de camiones (+2,49 m), guiarlo primero por los tramos reales de la escalera en U
        if (this.project?.sceneTemplate === 'camiones' && pos.y > 0.35 && cfg.evacWaypoints?.length >= 4) {
          op.activeEvacWaypoints = cfg.evacWaypoints.slice();
          op.evacIndex = pos.y > 2.15 ? 0 : (pos.y > 1.2 ? 1 : 2);
        }
      }
    } else {
      op.wasEmergency = false;
      op.arrivedSafe = false;
      op.usingAltRoute = false;
      op.activeEvacWaypoints = null;
      // Enlazar suavemente con el punto de patrulla más cercano
      const wps = cfg.patrolWaypoints || [];
      if (wps.length > 0) {
        let bestIdx = 0;
        let bestDist = Infinity;
        wps.forEach((wp, i) => {
          const d = Math.hypot(wp[0] - pos.x, wp[1] - pos.y, wp[2] - pos.z);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        });
        op.wpIndex = bestIdx;
      }
    }
  }

  _getProjectMusterZones() {
    const tpl = this.project?.sceneTemplate;
    if (tpl === 'nave12') {
      return [
        { x: 38.95, z: -5.2, r: 3.5 },
        { x: -4.6, z: 9.95, r: 3.5 },
        { x: 53.4, z: 9.95, r: 3.5 }
      ];
    }
    if (tpl === 'camiones') {
      return [{ x: 10.5, z: 6.65, r: 3.8 }];
    }
    if (tpl === 'oficinas_pl4') {
      return [
        { x: 22.1, z: 1.65, r: 2.9 },
        { x: -2.6, z: 1.55, r: 2.6 }
      ];
    }
    const lx = this.project?.dimensions?.lengthX || 36;
    const widY = this.project?.dimensions?.widthY || 18;
    const eaveZ = this.project?.dimensions?.eaveZ || 8;
    let az = widY * 0.5;
    if (this.project?.hasRacks && eaveZ >= 4.0) {
      const rzs = [];
      for (let z = 3.0; z < widY - 2.5; z += 5.5) rzs.push(z);
      if (rzs.length >= 2) {
        const mid = Math.floor((rzs.length - 1) / 2);
        az = 0.5 * (rzs[mid] + rzs[mid + 1]);
      } else if (rzs.length === 1) {
        az = Math.min(widY - 2.0, rzs[0] + 3.2);
      }
    }
    return [
      { x: lx + 4.0, z: az, r: 3.6 },
      { x: -4.0, z: az, r: 3.6 }
    ];
  }

  _isInsideSafeMusterZone(x, z) {
    const zones = this._getProjectMusterZones();
    for (const mz of zones) {
      if (Math.hypot(x - mz.x, z - mz.z) <= mz.r) return true;
    }
    return false;
  }

  _resolveWalkableElevationY(x, z, currentY = 0) {
    if (this.project?.sceneTemplate === 'camiones') {
      // Geometría exacta de la pasarela Tramex (+2,49 m) y Escalera en U de 3 tramos (0,00 -> +0,63 -> +1,98 -> +2,49 m)
      let structY = null;
      if (x >= 2.22 && x <= 7.06 && z >= 0.00 && z <= 1.48) {
        structY = 2.49; // Pasarela superior sobre cisterna
      } else if (x >= 3.40 && x <= 4.60 && z > 1.48 && z <= 2.85) {
        const u = (z - 1.48) / (2.85 - 1.48);
        structY = 2.49 + (1.98 - 2.49) * Math.max(0, Math.min(1, u)); // Tramo 3 en U
      } else if (x >= 3.40 && x <= 4.60 && z > 2.85 && z <= 4.02) {
        structY = 1.98; // Rellano 2 (+1,95 m)
      } else if (x >= 1.25 && x < 3.40 && z >= 2.82 && z <= 4.02) {
        const u = (x - 1.25) / (3.40 - 1.25);
        structY = 0.63 + (1.98 - 0.63) * Math.max(0, Math.min(1, u)); // Tramo 2
      } else if (x >= 0.12 && x < 1.25 && z >= 2.85 && z <= 4.02) {
        structY = 0.63; // Rellano 1 (+0,60 m)
      } else if (x >= 0.12 && x <= 1.28 && z >= 1.55 && z < 2.85) {
        const u = (z - 1.65) / (2.85 - 1.65);
        structY = 0.63 * Math.max(0, Math.min(1, u)); // Tramo 1 desde cota 0,00 m
      }

      if (structY !== null && Math.abs(structY - currentY) <= 1.05) {
        return structY;
      }
    }
    return 0.0;
  }

  _stepManualOperatorControl(op, dtReal, camera, fpMode = 'off', isEmergency = false) {
    const { rig } = op;
    const pos = rig.group.position;
    const prevX = pos.x;
    const prevY = pos.y;
    const prevZ = pos.z;

    const k = this._manualKeys;
    const v = this._virtualMove;
    let inFwd = 0;
    let inRight = 0;
    if (k.has('ArrowUp') || k.has('KeyW') || v.up) inFwd += 1;
    if (k.has('ArrowDown') || k.has('KeyS') || v.down) inFwd -= 1;
    if (k.has('ArrowRight') || k.has('KeyD') || v.right) inRight += 1;
    if (k.has('ArrowLeft') || k.has('KeyA') || v.left) inRight -= 1;

    const isSprinting = v.sprint || k.has('ShiftLeft') || k.has('ShiftRight');
    const baseWalkSpeed = 2.85;
    const moveSpeed = isSprinting ? baseWalkSpeed * 1.85 : baseWalkSpeed;
    const isPovThisOp = fpMode === `op_${op.actorIndex}`;

    let movedDist = 0;
    if (isPovThisOp) {
      // En vista desde los ojos del personaje: Flechas Izq/Der giran el cuerpo (A/D desplazan lateral) y Arriba/Abajo caminan hacia donde mira!
      const arrowTurn = (k.has('ArrowLeft') || v.left ? 1 : 0) - (k.has('ArrowRight') || v.right ? 1 : 0);
      if (arrowTurn !== 0) {
        rig.group.rotation.y += arrowTurn * 2.25 * dtReal;
      }
      const strafe = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
      if (inFwd !== 0 || strafe !== 0) {
        const len = Math.hypot(inFwd, strafe);
        const nf = inFwd / len;
        const nr = strafe / len;
        const yaw = rig.group.rotation.y;
        const fx = Math.sin(yaw);
        const fz = Math.cos(yaw);
        const rx = -Math.cos(yaw);
        const rz = Math.sin(yaw);
        const step = moveSpeed * dtReal;
        pos.x += (fx * nf + rx * nr) * step;
        pos.z += (fz * nf + rz * nr) * step;
        movedDist = step;
      }
    } else if (inFwd !== 0 || inRight !== 0) {
      // En vista 3ª persona (Orbital o Seguimiento): movimiento intuitivo relativo a la orientación horizontal de la cámara en pantalla
      const len = Math.hypot(inFwd, inRight);
      const nf = inFwd / len;
      const nr = inRight / len;

      let fx = 0;
      let fz = 1;
      if (camera && typeof camera.getWorldDirection === 'function') {
        const camDir = this._tmpCamDir || (this._tmpCamDir = new THREE.Vector3());
        camera.getWorldDirection(camDir);
        const hLen = Math.hypot(camDir.x, camDir.z);
        if (hLen > 1e-4) {
          fx = camDir.x / hLen;
          fz = camDir.z / hLen;
        } else if (camera.up) {
          const uLen = Math.hypot(camera.up.x, camera.up.z) || 1;
          fx = camera.up.x / uLen;
          fz = camera.up.z / uLen;
        }
      }
      const rx = -fz;
      const rz = fx;

      const moveX = fx * nf + rx * nr;
      const moveZ = fz * nf + rz * nr;
      const step = moveSpeed * dtReal;
      pos.x += moveX * step;
      pos.z += moveZ * step;
      movedDist = step;

      if (Math.hypot(moveX, moveZ) > 0.01) {
        const desiredYaw = Math.atan2(moveX, moveZ);
        const diffYaw = shortestAngleDiff(rig.group.rotation.y, desiredYaw);
        rig.group.rotation.y += diffYaw * Math.min(1, dtReal * 13.0);
      }
    }

    // Límites amplios del recinto + complejo industrial exterior (220 × 220 m) para explorar libremente
    const lx = this.project?.dimensions?.lengthX || 40;
    const wy = this.project?.dimensions?.widthY || 20;
    pos.x = Math.max(-95, Math.min(lx + 95, pos.x));
    pos.z = Math.max(-95, Math.min(wy + 95, pos.z));

    // Ajuste suave de cota vertical (escaleras en U de pasarela cisterna o caída suave a cota 0,00 m)
    const targetY = this._resolveWalkableElevationY(pos.x, pos.z, pos.y);
    if (targetY >= pos.y) {
      pos.y += (targetY - pos.y) * Math.min(1, dtReal * 16.0);
    } else {
      pos.y = Math.max(targetY, pos.y - 6.8 * dtReal);
    }

    // Animación biomecánica realista de zancada y braceo en función de la velocidad real
    if (movedDist > 0.0005) {
      op.gaitPhase += movedDist * (isSprinting ? 3.9 : 3.4);
      const swing = Math.sin(op.gaitPhase) * (isSprinting ? 0.72 : 0.48);
      rig.legL.hip.rotation.x = swing;
      rig.legR.hip.rotation.x = -swing;
      rig.legL.knee.rotation.x = Math.max(0, -Math.cos(op.gaitPhase) * (isSprinting ? 0.58 : 0.46));
      rig.legR.knee.rotation.x = Math.max(0, Math.cos(op.gaitPhase) * (isSprinting ? 0.58 : 0.46));
      rig.armL.rotation.x = -swing * 0.78;
      rig.armR.rotation.x = swing * 0.78;
    } else {
      const relax = Math.max(0, 1 - dtReal * 10.0);
      rig.armL.rotation.x *= relax;
      rig.armR.rotation.x *= relax;
      rig.legL.hip.rotation.x *= relax;
      rig.legR.hip.rotation.x *= relax;
      rig.legL.knee.rotation.x *= relax;
      rig.legR.knee.rotation.x *= relax;
    }

    // Actualizar estado de llegada a Punto de Encuentro en tiempo real cuando hay fuego activo
    op.arrivedSafe = isEmergency ? this._isInsideSafeMusterZone(pos.x, pos.z) : false;

    this._lastManualDelta.set(pos.x - prevX, pos.y - prevY, pos.z - prevZ);
  }

  _attachDismountOperatorsToForklifts() {
    this.forklifts.forEach((fk, idx) => {
      const drvOp = this._spawnOperator({
        name: `Carretillero #${idx + 1} (${fk.cfg.name.split('·')[0].trim()})`,
        role: 'Conductor Carretilla (Apea en Alarma)',
        helmet: 'amber',
        vestOrange: true,
        speed: 1.16,
        isForkliftDriver: true,
        linkedForklift: fk,
        homeAisleZ: fk.cfg.homeAisleZ ?? fk.cfg.zAisle,
        patrolWaypoints: [[fk.cfg.parkX, 0, fk.cfg.zAisle]],
        evacWaypoints: fk.cfg.driverEvacPrimary || [[fk.cfg.parkX + 4, 0, fk.cfg.zAisle]],
        altEvacWaypoints: fk.cfg.driverEvacAlt || fk.cfg.driverEvacPrimary || [[fk.cfg.parkX + 4, 0, fk.cfg.zAisle]],
        primaryExitPos: fk.cfg.primaryExitPos || [fk.cfg.parkX, fk.cfg.zAisle],
        altExitPos: fk.cfg.altExitPos || null,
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
      activeEvacWaypoints: null,
      _lastFireSig: '',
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
      wasEmergency: false,
      emergPhase: null,
      emergHoldLift: null,
      emergDirX: 1,
      emergTargetX: cfg.parkX,
      emergTargetZ: cfg.pullOverZ ?? cfg.parkZ ?? cfg.zAisle,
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

    if (fk.state === 'recover_to_aisle') {
      fk.statusText = 'Reincorporando carretilla al pasillo';
      const dz = cfg.zAisle - pos.z;
      if (Math.abs(dz) > 0.03) {
        const step = Math.sign(dz) * Math.min(Math.abs(dz), 1.15 * dt);
        pos.z += step;
        for (const w of fk.rig.wheels) w.rotation.z += Math.abs(step) / 0.25;
        return;
      }
      pos.z = cfg.zAisle;
      const travelLift = fk.carriedPallet ? 0.24 : 0.15;
      const dy = travelLift - fk.liftHeight;
      if (Math.abs(dy) > 0.025) {
        fk.liftHeight += Math.sign(dy) * Math.min(Math.abs(dy), 1.55 * dt);
        this._syncForkliftMast(fk);
        return;
      }
      fk.liftHeight = travelLift;
      this._syncForkliftMast(fk);
      fk.state = 'select_job';
    }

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

      const mergingFromCurb = Math.abs(pos.z - cfg.zAisle) > 0.30;
      let chosen = pool[0];
      if (fk.carriedPallet || mergingFromCurb) {
        const minDx = fk.carriedPallet ? 4.5 : 3.2;
        const farOnes = pool.filter(s => Math.abs(s.x - pos.x) > minDx);
        const list = farOnes.length > 0 ? farOnes : pool;
        const seedIdx = Math.abs(Math.floor(pos.x * 7 + fk.liftHeight * 13)) % list.length;
        chosen = list[seedIdx] || list[0];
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
      const dist = Math.hypot(dx, dz);
      const desiredYaw = (dist > 0.08 && Math.abs(dz) > 0.08)
        ? Math.atan2(dz, -dx)
        : (dx >= 0 ? Math.PI : 0);
      const dYaw = shortestAngleDiff(fk.rig.group.rotation.y, desiredYaw);

      if (dist > 0.06 && Math.abs(dYaw) > 0.30) {
        // Alinear dirección de ruedas con la trayectoria antes de avanzar (cero deslizamiento lateral)
        fk.rig.group.rotation.y += Math.sign(dYaw) * Math.min(Math.abs(dYaw), 3.0 * dt);
        for (const w of fk.rig.wheels) w.rotation.z -= 0.8 * dt;
        return;
      }

      fk.rig.group.rotation.y += dYaw * Math.min(1, dt * 6.5);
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

  _computePathMinFireClearance(startX, startZ, waypoints, activeFires = []) {
    if (!Array.isArray(activeFires) || activeFires.length === 0 || !Array.isArray(waypoints) || waypoints.length === 0) {
      return Infinity;
    }
    const hotFires = activeFires.filter(f => (f.hrrKw || 0) > 15);
    if (hotFires.length === 0) return Infinity;

    let minD = Infinity;
    let ax = startX;
    let az = startZ;
    for (const wp of waypoints) {
      const bx = wp[0];
      const bz = wp[2];
      const vx = bx - ax;
      const vz = bz - az;
      const len2 = vx * vx + vz * vz;
      for (const f of hotFires) {
        const fx = f.x || 0;
        const fz = f.y || 0;
        const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((fx - ax) * vx + (fz - az) * vz) / len2)) : 0;
        const d = Math.hypot(fx - (ax + t * vx), fz - (az + t * vz));
        if (d < minD) minD = d;
      }
      ax = bx;
      az = bz;
    }
    return minD;
  }

  _buildSafeEvacWaypointsForActor(op, useAlt) {
    const { cfg, rig } = op;
    const base = (useAlt && cfg.altEvacWaypoints && cfg.altEvacWaypoints.length > 0)
      ? cfg.altEvacWaypoints
      : cfg.evacWaypoints;
    const pos = rig.group.position;

    // En Planta 4 Oficinas: evitar cruzar en diagonal la mesa de juntas (Sala Reuniones) o las islas de escritorios (Sala Diáfana)
    if (this.project?.sceneTemplate === 'oficinas_pl4' && pos.z > 2.25 && base.length > 0) {
      if (pos.x < 6.15) {
        const safeSideX = pos.x < 3.05 ? 1.15 : 5.20;
        return [[safeSideX, 0, pos.z], [safeSideX, 0, 1.58], ...base];
      }
      const crossX = useAlt ? 6.95 : 15.85;
      const aisleZ = pos.z > 6.2 ? 8.15 : 4.55;
      return [[pos.x, 0, aisleZ], [crossX, 0, aisleZ], [crossX, 0, 1.60], ...base];
    }

    const homeZ = cfg.homeAisleZ;
    // Si el operario ya había doblado por el pasillo transversal (ej. X > 37 o X < 2) y cambia la ruta por un 2º foco,
    // volver primero a la boca de su pasillo longitudinal para no cruzar nunca en diagonal a través de estanterías!
    if (homeZ != null && base.length > 0) {
      const wp0 = base[0];
      const crossingLongitudinalSpan = Math.abs(wp0[0] - pos.x) > 6.0;
      const offHomeAisle = Math.abs(pos.z - homeZ) > 1.75;
      if (crossingLongitudinalSpan && offHomeAisle) {
        return [[pos.x, pos.y, homeZ], ...base];
      }
    }
    return base;
  }

  _evaluateOperatorEvacRoute(op, activeFires = []) {
    const { cfg, rig } = op;
    if (!cfg.altEvacWaypoints || cfg.altEvacWaypoints.length === 0) {
      op.usingAltRoute = false;
      op.activeEvacWaypoints = cfg.evacWaypoints;
      op.evacIndex = 0;
      return;
    }
    const pos = rig.group.position;
    const primExitBlocked = this._isExitBlockedByFire(cfg.primaryExitPos, activeFires);
    const altExitBlocked = cfg.altExitPos ? this._isExitBlockedByFire(cfg.altExitPos, activeFires) : false;

    const primPath = this._buildSafeEvacWaypointsForActor(op, false);
    const altPath = this._buildSafeEvacWaypointsForActor(op, true);
    const primClear = this._computePathMinFireClearance(pos.x, pos.z, primPath, activeFires);
    const altClear = this._computePathMinFireClearance(pos.x, pos.z, altPath, activeFires);

    let useAlt = false;
    if (primExitBlocked && !altExitBlocked) {
      useAlt = true;
    } else if (!primExitBlocked && altExitBlocked) {
      useAlt = false;
    } else if (primClear < 3.8 && altClear > primClear + 1.0) {
      useAlt = true;
    }

    op.usingAltRoute = useAlt;
    op.activeEvacWaypoints = useAlt ? altPath : primPath;
    op.evacIndex = 0;
  }

  _initForkliftEmergency(fk, activeFires = []) {
    const { rig, cfg } = fk;
    const pos = rig.group.position;
    fk.wasEmergency = true;

    // Liberar inmediatamente cualquier reserva de alvéolo activa
    const prevSlot = fk.targetSlot;
    if (prevSlot && prevSlot.reservedBy === fk.id) {
      prevSlot.reservedBy = null;
    }

    // Comprobar si el toro está encarado a la estantería o con las horquillas introducidas en un alvéolo
    const inRackState = fk.hasRackOps && (
      fk.state === 'creep_into_rack' ||
      fk.state === 'transfer_load' ||
      fk.state === 'reverse_from_rack'
    );
    const facingPerp = Math.abs(Math.sin(rig.group.rotation.y)) > 0.65;
    const offAisleCenter = Math.abs(pos.z - cfg.zAisle) > 0.10;

    if (inRackState || (fk.hasRackOps && facingPerp && offAisleCenter)) {
      if (prevSlot) {
        fk.emergHoldLift = fk.carriedPallet
          ? Math.max(fk.liftHeight, prevSlot.beamY + 0.09)
          : Math.min(fk.liftHeight, prevSlot.beamY - 0.035);
      } else {
        fk.emergHoldLift = fk.liftHeight;
      }
      fk.emergPhase = 'retract_from_rack';
    } else {
      fk.emergHoldLift = null;
      this._planForkliftPullOverTarget(fk, activeFires);
      fk.emergPhase = 'align_aisle';
    }
  }

  _planForkliftPullOverTarget(fk, activeFires = []) {
    const { rig, cfg } = fk;
    const pos = rig.group.position;

    // 1. Elegir sentido longitudinal seguro en el pasillo (alejándose de cualquier foco cercano!)
    let preferredDirX = Math.cos(rig.group.rotation.y) <= 0 ? 1 : -1;
    let nearestFire = null;
    let nearestDist = Infinity;
    for (const f of activeFires) {
      if ((f.hrrKw || 0) <= 15) continue;
      const d = Math.hypot((f.x || 0) - pos.x, (f.y || 0) - pos.z);
      if (d < nearestDist) {
        nearestDist = d;
        nearestFire = f;
      }
    }
    if (nearestFire && nearestDist < 14.0) {
      preferredDirX = pos.x >= (nearestFire.x || 0) ? 1 : -1;
    }

    const minSafeX = cfg.xMin + 0.6;
    const maxSafeX = cfg.xMax - 0.6;
    if (preferredDirX > 0 && pos.x + 1.8 > maxSafeX) preferredDirX = -1;
    if (preferredDirX < 0 && pos.x - 1.8 < minSafeX) preferredDirX = 1;
    fk.emergDirX = preferredDirX;

    const advanceDist = (nearestFire && nearestDist < 5.0) ? 3.8 : 2.3;
    fk.emergTargetX = Math.max(minSafeX, Math.min(maxSafeX, pos.x + preferredDirX * advanceDist));

    // 2. Elegir margen lateral del pasillo fuera de la banda verde de evacuación y lejos de las estanterías
    let targetZ = cfg.pullOverZ ?? cfg.parkZ ?? cfg.zAisle;
    if (cfg.altPullOverZ != null && nearestFire && nearestDist < 10.0) {
      const fz = nearestFire.y || 0;
      if (Math.abs(cfg.altPullOverZ - fz) > Math.abs(targetZ - fz) + 0.4) {
        targetZ = cfg.altPullOverZ;
      }
    }
    fk.emergTargetZ = targetZ;
  }

  _stepForkliftEmergency(fk, dt, activeFires = []) {
    const { rig, cfg } = fk;
    const pos = rig.group.position;

    if (!fk.wasEmergency || !fk.emergPhase) {
      this._initForkliftEmergency(fk, activeFires);
    }

    // Fase 1: Retirada recta marcha atrás hasta el eje libre del pasillo sin girar dentro del bastidor
    if (fk.emergPhase === 'retract_from_rack') {
      fk.statusText = 'Emergencia: retirando horquillas de estantería';
      if (fk.emergHoldLift != null) {
        const dy = fk.emergHoldLift - fk.liftHeight;
        fk.liftHeight += Math.sign(dy) * Math.min(Math.abs(dy), 1.6 * dt);
        this._syncForkliftMast(fk);
      }
      const dz = cfg.zAisle - pos.z;
      if (Math.abs(dz) <= 0.03) {
        pos.z = cfg.zAisle;
        this._planForkliftPullOverTarget(fk, activeFires);
        fk.emergPhase = 'align_aisle';
      } else {
        const stepZ = Math.sign(dz) * Math.min(Math.abs(dz), 1.45 * dt);
        pos.z += stepZ;
        for (const w of rig.wheels) w.rotation.z += Math.abs(stepZ) / 0.25;
      }
      return;
    }

    // Fase 2: Giro en el eje del pasillo (bajando el mástil una vez las horquillas apuntan al pasillo libre)
    if (fk.emergPhase === 'align_aisle') {
      fk.statusText = 'Emergencia: alineando en pasillo y bajando mástil';
      if (Math.abs(Math.sin(rig.group.rotation.y)) <= 0.72) {
        const travelLift = fk.carriedPallet ? 0.24 : 0.16;
        const dy = travelLift - fk.liftHeight;
        fk.liftHeight += Math.sign(dy) * Math.min(Math.abs(dy), 1.85 * dt);
        this._syncForkliftMast(fk);
      }

      const dx = fk.emergTargetX - pos.x;
      const dz = fk.emergTargetZ - pos.z;
      const dist = Math.hypot(dx, dz);
      const desiredYaw = dist > 0.10 ? Math.atan2(dz, -dx) : (fk.emergDirX > 0 ? Math.PI : 0);
      const dYaw = shortestAngleDiff(rig.group.rotation.y, desiredYaw);

      if (Math.abs(dYaw) <= 0.20 || dist <= 0.08) {
        fk.emergPhase = 'pull_over';
      } else {
        const turnStep = Math.sign(dYaw) * Math.min(Math.abs(dYaw), 3.1 * dt);
        rig.group.rotation.y += turnStep;
        for (const w of rig.wheels) w.rotation.z -= Math.abs(turnStep) * 0.42;
      }
      return;
    }

    // Fase 3: Apartado diagonal suave hacia el margen del pasillo despejando la vía verde de evacuación
    if (fk.emergPhase === 'pull_over') {
      fk.statusText = 'Emergencia: apartando carretilla fuera de vía de evacuación';
      const travelLift = fk.carriedPallet ? 0.20 : 0.14;
      const dy = travelLift - fk.liftHeight;
      fk.liftHeight += Math.sign(dy) * Math.min(Math.abs(dy), 1.85 * dt);
      this._syncForkliftMast(fk);

      const dx = fk.emergTargetX - pos.x;
      const dz = fk.emergTargetZ - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 0.05) {
        pos.x = fk.emergTargetX;
        pos.z = fk.emergTargetZ;
        fk.emergPhase = 'lower_and_brake';
      } else {
        const desiredYaw = Math.atan2(dz, -dx);
        const dYaw = shortestAngleDiff(rig.group.rotation.y, desiredYaw);
        rig.group.rotation.y += dYaw * Math.min(1, dt * 7.5);
        const step = Math.min(dist, cfg.speed * 1.12 * dt);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        for (const w of rig.wheels) w.rotation.z -= step / 0.25;
      }
      return;
    }

    // Fase 4: Enderezado paralelo al pasillo + descenso total de horquillas a cota 0,00 m + freno y apeo del conductor
    if (fk.emergPhase === 'lower_and_brake') {
      fk.statusText = 'Emergencia: bajando horquillas a suelo e inmovilizando';
      const parallelYaw = fk.emergDirX > 0 ? Math.PI : 0;
      const dYaw = shortestAngleDiff(rig.group.rotation.y, parallelYaw);
      if (Math.abs(dYaw) > 0.02) {
        rig.group.rotation.y += Math.sign(dYaw) * Math.min(Math.abs(dYaw), 3.6 * dt);
      } else {
        rig.group.rotation.y = parallelYaw;
      }

      const targetFloorLift = 0.04;
      const dy = targetFloorLift - fk.liftHeight;
      if (Math.abs(dy) > 0.015) {
        fk.liftHeight += Math.sign(dy) * Math.min(Math.abs(dy), 1.75 * dt);
        this._syncForkliftMast(fk);
      } else {
        fk.liftHeight = targetFloorLift;
        this._syncForkliftMast(fk);
      }

      if (Math.abs(shortestAngleDiff(rig.group.rotation.y, parallelYaw)) <= 0.04 && Math.abs(fk.liftHeight - targetFloorLift) <= 0.02) {
        rig.group.rotation.y = parallelYaw;
        fk.liftHeight = targetFloorLift;
        this._syncForkliftMast(fk);
        const alreadyDismounted = fk.driverDismounted;
        fk.driverDismounted = true;
        rig.driverGroup.visible = false;
        fk.emergPhase = 'parked_safe';
        fk.statusText = 'Inmovilizado fuera de vía (horquillas en suelo · conductor evacuando)';

        if (fk.dismountOperator && !alreadyDismounted && !fk.dismountOperator.isManuallyControlled) {
          const dop = fk.dismountOperator;
          const sideToAisle = pos.z >= cfg.zAisle ? -1 : 1;
          const spawnZ = pos.z + sideToAisle * 0.88;
          dop.rig.group.position.set(pos.x, 0, spawnZ);
          dop.wasEmergency = true;
          dop.arrivedSafe = false;
          this._evaluateOperatorEvacRoute(dop, activeFires);
          const firstWp = (dop.activeEvacWaypoints && dop.activeEvacWaypoints[0]) || dop.cfg.evacWaypoints[0];
          if (firstWp) {
            dop.rig.group.rotation.y = Math.atan2(firstWp[0] - pos.x, firstWp[2] - spawnZ);
          }
          dop.rig.group.visible = true;
        }
      }
      return;
    }

    // Fase 5: Inmovilizado seguro y estable (cero vibración) mientras dura la emergencia
    if (fk.dismountOperator?.isManuallyControlled) {
      fk.statusText = fk.dismountOperator.arrivedSafe
        ? 'Inmovilizado seguro · Carretillero en P.E. (Control manual)'
        : 'Inmovilizado seguro · Carretillero en control manual (Flechas)';
    } else if (fk.dismountOperator?.arrivedSafe) {
      fk.statusText = 'Inmovilizado seguro · Carretillero A SALVO en P.E.';
    } else {
      fk.statusText = 'Inmovilizado fuera de vía (horquillas en suelo · conductor evacuando)';
    }
  }

  _recoverForkliftFromEmergency(fk) {
    const { rig, cfg } = fk;
    const pos = rig.group.position;
    fk.wasEmergency = false;
    fk.emergPhase = null;
    fk.emergHoldLift = null;

    // Si el usuario está controlando manualmente al carretillero con las flechas, mantenerlo a pie aunque se apague el fuego!
    if (fk.dismountOperator?.isManuallyControlled) {
      fk.manualHoldByDriver = true;
      fk.driverDismounted = true;
      rig.driverGroup.visible = false;
      fk.dismountOperator.rig.group.visible = true;
      fk.dismountOperator.arrivedSafe = false;
      fk.dismountOperator.wasEmergency = false;
      return;
    }

    fk.manualHoldByDriver = false;
    fk.driverDismounted = false;
    rig.driverGroup.visible = true;

    if (fk.dismountOperator) {
      fk.dismountOperator.rig.group.visible = false;
      fk.dismountOperator.arrivedSafe = false;
      fk.dismountOperator.wasEmergency = false;
      fk.dismountOperator.usingAltRoute = false;
      fk.dismountOperator.activeEvacWaypoints = null;
      fk.dismountOperator._lastFireSig = '';
    }

    if (fk.targetSlot && fk.targetSlot.reservedBy === fk.id) {
      fk.targetSlot.reservedBy = null;
    }
    fk.targetSlot = null;
    fk.transferred = false;
    fk.timer = 0;

    if (fk.hasRackOps) {
      const facingPerp = Math.abs(Math.sin(rig.group.rotation.y)) > 0.65;
      const offAisle = Math.abs(pos.z - cfg.zAisle) > 0.08;
      fk.state = (facingPerp && offAisle) ? 'recover_to_aisle' : 'select_job';
    } else {
      fk.state = 'road_drive';
    }
  }

  update(dtSimSec, elapsedSec, isEmergency = false, activeFires = [], dtRealSec = null, camera = null, fpMode = 'off') {
    const clampedTotalDt = Math.max(0, Math.min(0.35, dtSimSec || 0));
    const subSteps = Math.max(1, Math.ceil(clampedTotalDt / 0.04));
    const dt = clampedTotalDt / subSteps;
    const realDt = Math.max(0, Math.min(0.10, dtRealSec != null ? dtRealSec : clampedTotalDt));

    if (!isEmergency) {
      this.evacElapsedSec = 0;
      this.evacCompletedSec = null;
    }

    // Mover en tiempo real (60 FPS independiente de timeScale 2x/5x) al personaje controlado por el usuario con las flechas
    const controlledOp = this.getControlledOperator();
    if (controlledOp) {
      this._stepManualOperatorControl(controlledOp, realDt, camera, fpMode, isEmergency);
    } else {
      this._lastManualDelta.set(0, 0, 0);
    }

    const fireSig = isEmergency && Array.isArray(activeFires)
      ? activeFires
          .filter(f => (f.hrrKw || 0) > 15)
          .map(f => `${Math.round((f.x || 0) * 2)}_${Math.round((f.y || 0) * 2)}`)
          .join('|')
      : '';

    for (let sIdx = 0; sIdx < subSteps; sIdx++) {
      if (isEmergency) {
        this.evacElapsedSec += dt;
      }

      // 1. Actualizar Carretillas Contrapesadas ("Toros"): Maniobra real en estantería vs Protocolo de Parada y Evacuación
      for (const fk of this.forklifts) {
        const { rig, cfg } = fk;
        const pos = rig.group.position;
        const flashRate = isEmergency ? 18.0 : 7.5;
        rig.beaconMat.color.setHex(Math.sin(elapsedSec * flashRate + (cfg.phase || 0) * 6) > 0 ? 0xfbbf24 : 0x78350f);

        if (isEmergency) {
          this._stepForkliftEmergency(fk, dt, activeFires);
          continue;
        }

        if (fk.wasEmergency) {
          this._recoverForkliftFromEmergency(fk);
        }

        // Si el carretillero bajó porque el usuario lo está moviendo con las flechas sin fuego, mantener el toro frenado y seguro
        if (fk.manualHoldByDriver || fk.dismountOperator?.isManuallyControlled) {
          rig.driverGroup.visible = false;
          const facingPerp = fk.hasRackOps && Math.abs(Math.sin(rig.group.rotation.y)) > 0.65;
          const inRack = facingPerp && Math.abs(pos.z - cfg.zAisle) > 0.08;
          if (inRack) {
            const dz = cfg.zAisle - pos.z;
            const stepZ = Math.sign(dz) * Math.min(Math.abs(dz), 1.25 * dt);
            pos.z += stepZ;
            for (const w of rig.wheels) w.rotation.z += Math.abs(stepZ) / 0.25;
            fk.statusText = 'Retirando horquillas a pasillo (Carretillero a pie)';
          } else {
            const restLift = 0.04;
            if (Math.abs(fk.liftHeight - restLift) > 0.015) {
              fk.liftHeight += Math.sign(restLift - fk.liftHeight) * Math.min(Math.abs(restLift - fk.liftHeight), 1.6 * dt);
              this._syncForkliftMast(fk);
            }
            fk.statusText = 'Estacionado seguro · Carretillero controlado con flechas';
          }
          continue;
        }

        if (fk.driverDismounted) {
          this._recoverForkliftFromEmergency(fk);
        }

        if (fk.hasRackOps) {
          this._stepForkliftRackCycle(fk, dt);
        } else {
          // Recorrido vial exterior (ej. Isla Camiones Cisterna APQ-1), reincorporándose suavemente al eje zAisle
          const travelLift = fk.carriedPallet ? 0.24 : 0.15;
          fk.liftHeight += (travelLift - fk.liftHeight) * Math.min(1, dt * 4.0);
          this._syncForkliftMast(fk);

          const targetX = fk.dir > 0 ? cfg.xMax : cfg.xMin;
          const dx = targetX - pos.x;
          const dz = cfg.zAisle - pos.z;
          const dist = Math.hypot(dx, dz);
          if (Math.abs(dx) < 0.18) {
            fk.dir *= -1;
          } else {
            const desiredYaw = Math.abs(dz) > 0.08 ? Math.atan2(dz, -dx) : (fk.dir > 0 ? Math.PI : 0);
            rig.group.rotation.y += shortestAngleDiff(rig.group.rotation.y, desiredYaw) * Math.min(1, dt * 5.5);
            const step = Math.min(dist, cfg.speed * dt);
            pos.x += (dx / dist) * step;
            pos.z += (dz / dist) * step;
            for (const w of rig.wheels) w.rotation.z -= step / 0.25;
          }
        }
      }

      // 2. Actualizar Operarios y Ocupantes (Ronda habitual vs Evacuación de Emergencia vs Control Manual por Flechas)
      let totalEvacuees = 0;
      let safeCount = 0;

      for (const op of this.operators) {
        const { rig, cfg } = op;

        if (op.isManuallyControlled) {
          rig.group.visible = true;
          totalEvacuees++;
          if (isEmergency && op.arrivedSafe) {
            safeCount++;
          }
          continue;
        }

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
          op.arrivedSafe = false;
          op._lastFireSig = fireSig;
          this._evaluateOperatorEvacRoute(op, activeFires);
        } else if (!isEmergency && op.wasEmergency) {
          op.wasEmergency = false;
          op.arrivedSafe = false;
          op.usingAltRoute = false;
          op.activeEvacWaypoints = null;
          op._lastFireSig = '';
        } else if (isEmergency && !op.arrivedSafe && fireSig !== op._lastFireSig) {
          op._lastFireSig = fireSig;
          this._evaluateOperatorEvacRoute(op, activeFires);
        }

        const waypoints = isEmergency
          ? (op.activeEvacWaypoints || (op.usingAltRoute && cfg.altEvacWaypoints ? cfg.altEvacWaypoints : cfg.evacWaypoints))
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

    // 3. Actualizar posición y animación del anillo + baliza 3D sobre el personaje controlado por el usuario
    if (this._selectionMarker) {
      const cOp = this.getControlledOperator();
      if (cOp && cOp.rig?.group) {
        const p = cOp.rig.group.position;
        const mk = this._selectionMarker;
        mk.group.visible = true;
        mk.group.position.set(p.x, p.y, p.z);
        mk.dirArrow.rotation.y = cOp.rig.group.rotation.y;
        const pulse = 1.0 + 0.07 * Math.sin(elapsedSec * 5.5);
        mk.haloRing.scale.set(pulse, 1, pulse);
        mk.overheadCone.visible = fpMode !== `op_${cOp.actorIndex}`;
        mk.overheadCone.position.y = 1.98 + 0.06 * Math.sin(elapsedSec * 4.6);
        mk.overheadCone.rotation.y = elapsedSec * 2.2;
      } else {
        this._selectionMarker.group.visible = false;
      }
    }
  }

  getEvacuationTelemetry(isEmergency = false) {
    const people = this.operators.map((op, idx) => {
      const { cfg } = op;
      if (op.isManuallyControlled) {
        if (isEmergency && op.arrivedSafe) {
          return {
            actorIndex: idx,
            isControlled: true,
            name: op.name,
            role: op.role,
            state: 'a_salvo',
            label: '🎮 Control manual · A SALVO en P.E.'
          };
        }
        return {
          actorIndex: idx,
          isControlled: true,
          name: op.name,
          role: op.role,
          state: 'control_manual',
          label: isEmergency ? '🎮 Control manual (Flechas) -> Hacia P.E.' : '🎮 Control manual libre (Flechas)'
        };
      }
      if (cfg.isForkliftDriver && !isEmergency) {
        return {
          actorIndex: idx,
          isControlled: false,
          name: op.name,
          role: op.role,
          state: 'operando_toro',
          label: `En cabina (${cfg.linkedForklift?.statusText || 'operando'})`
        };
      }
      if (cfg.isForkliftDriver && isEmergency && !cfg.linkedForklift?.driverDismounted) {
        return {
          actorIndex: idx,
          isControlled: false,
          name: op.name,
          role: op.role,
          state: 'asegurando_toro',
          label: 'Bajando horquillas e inmovilizando toro antes de apearse'
        };
      }
      if (!isEmergency) {
        return {
          actorIndex: idx,
          isControlled: false,
          name: op.name,
          role: op.role,
          state: 'normal',
          label: `En puesto · Vía asignada: ${cfg.exitLabel || 'Salida de Planta'}`
        };
      }
      if (op.arrivedSafe) {
        return {
          actorIndex: idx,
          isControlled: false,
          name: op.name,
          role: op.role,
          state: 'a_salvo',
          label: 'A SALVO en Punto de Encuentro Exterior'
        };
      }
      const routeName = op.usingAltRoute ? (cfg.altExitLabel || 'Salida Alternativa (Desvío por fuego)') : (cfg.exitLabel || 'Salida Principal');
      return {
        actorIndex: idx,
        isControlled: false,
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
