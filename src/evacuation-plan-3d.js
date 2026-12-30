// ============================================================================
// SISTEMA VISUAL 3D DE VÍAS DE EVACUACIÓN EN SUELO, SEÑALIZACIÓN FOTOLUMINISCENTE
// (UNE 23034 / UNE-EN ISO 7010) Y PLAN DE AUTOPROTECCIÓN (RD 393/2007 · CTE DB-SI 3 · RD 164/2025)
// - Dibuja directamente sobre el suelo 3D de la nave/oficina los pasillos verdes
//   fotoluminiscentes con flechas direccionales animadas hacia cada Salida de Planta.
// - Aplica en tiempo real la Hipótesis de Bloqueo (CTE DB-SI 3): si un foco de incendio
//   invade las inmediaciones de una salida (< 7,2 m), marca ese tramo en ROJO CORTADO
//   y redirige visualmente el flujo hacia las salidas alternativas seguras.
// - Modela pórticos luminosos "SALIDA" (ISO 7010 E001/E002) y zonas exteriores pintadas
//   de "PUNTO DE ENCUENTRO" (ISO 7010 E007) donde se agrupan operarios y carretilleros.
// ============================================================================

import * as THREE from 'three';

function createEvacChevronTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

  // Banda verde esmeralda fotoluminiscente UNE 23034
  ctx.fillStyle = 'rgba(5, 150, 105, 0.88)';
  ctx.fillRect(0, 8, 256, 112);

  // Doble banda lateral fotoluminiscente blanca-lima
  ctx.fillStyle = '#ecfccb';
  ctx.fillRect(0, 6, 256, 10);
  ctx.fillRect(0, 112, 256, 10);

  // Chevrons direccionales nítidos apuntando hacia +X en coordenadas UV
  ctx.fillStyle = '#ffffff';
  for (const xOff of [36, 164]) {
    ctx.beginPath();
    ctx.moveTo(xOff, 28);
    ctx.lineTo(xOff + 34, 28);
    ctx.lineTo(xOff + 64, 64);
    ctx.lineTo(xOff + 34, 100);
    ctx.lineTo(xOff, 100);
    ctx.lineTo(xOff + 30, 64);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createBlockedCorridorTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = 'rgba(185, 28, 28, 0.90)';
  ctx.fillRect(0, 8, 256, 112);

  // Franjas diagonales de peligro ámbar/blanco
  ctx.fillStyle = '#fde047';
  for (let x = -128; x < 384; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x + 22, 8);
    ctx.lineTo(x + 70, 120);
    ctx.lineTo(x + 48, 120);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#fef2f2';
  ctx.fillRect(0, 6, 256, 9);
  ctx.fillRect(0, 113, 256, 9);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createExitSignTexture(label = 'SALIDA') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = '#047857';
  ctx.fillRect(10, 10, 492, 140);

  // Pictograma simplificado ISO 7010 puerta + figura + flecha
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(34, 30, 52, 100);
  ctx.fillStyle = '#047857';
  ctx.beginPath();
  ctx.arc(62, 52, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(52, 64, 20, 36);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 275, 82);

  // Flecha blanca derecha
  ctx.beginPath();
  ctx.moveTo(426, 80);
  ctx.lineTo(468, 80);
  ctx.lineTo(450, 56);
  ctx.moveTo(468, 80);
  ctx.lineTo(450, 104);
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createMusterFloorTexture(code = 'P.E.-1') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = 'rgba(4, 120, 87, 0.92)';
  ctx.fillRect(16, 16, 480, 480);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 22;
  ctx.strokeRect(28, 28, 456, 456);

  // 4 flechas esquineras ISO 7010 E007 apuntando al centro
  ctx.fillStyle = '#ffffff';
  const drawCornerArrow = (cx, cy, rot) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-45, 0);
    ctx.lineTo(25, 0);
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(45, 0);
    ctx.lineTo(10, -28);
    ctx.lineTo(10, 28);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawCornerArrow(110, 110, Math.PI * 0.25);
  drawCornerArrow(402, 110, Math.PI * 0.75);
  drawCornerArrow(110, 402, -Math.PI * 0.25);
  drawCornerArrow(402, 402, -Math.PI * 0.75);

  ctx.font = 'bold 54px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PUNTO DE', 256, 232);
  ctx.fillText('ENCUENTRO', 256, 290);
  ctx.font = 'bold 42px monospace';
  ctx.fillStyle = '#ecfccb';
  ctx.fillText(code, 256, 355);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function computeCustomWarehouseAisleZ(project) {
  const widY = project?.dimensions?.widthY || 18;
  const eaveZ = project?.dimensions?.eaveZ || 8;
  if (project?.hasRacks && eaveZ >= 4.0) {
    const rackZs = [];
    for (let z = 3.0; z < widY - 2.5; z += 5.5) rackZs.push(z);
    if (rackZs.length >= 2) {
      const midIdx = Math.floor((rackZs.length - 1) / 2);
      return 0.5 * (rackZs[midIdx] + rackZs[midIdx + 1]);
    }
    if (rackZs.length === 1) {
      return Math.min(widY - 2.0, rackZs[0] + 3.2);
    }
  }
  return widY * 0.5;
}

/**
 * Devuelve la ficha normativa determinista del Plan de Evacuación del proyecto activo
 */
export function getProjectEvacuationPlanSpec(project) {
  const tpl = project?.sceneTemplate;
  if (tpl === 'nave12') {
    return {
      normativa: 'RD 164/2025 (RSCIEI Anexo II) · CTE DB-SI 3 · RD 393/2007 (Norma Básica Autoprotección) · UNE 23034',
      tipologia: 'Establecimiento Tipo C · Riesgo Intrínseco Alto · 3 Salidas de Planta Independientes',
      maxRecorrido: '28,4 m reales ≤ 35,0 m admisibles (ampliable +25 % hasta 43,75 m por rociadores automáticos)',
      protocoloToros: 'Parada inmediata fuera de vía de evacuación, descenso de horquillas a cota 0,00 m, freno estacionamiento y evacuación a pie del carretillero.',
      salidas: [
        { id: 'EXIT_SUR',   name: 'Salida Principal Sur (Puerta X=38,95 m)', xz: [38.95, 0.0],  pe: 'P.E.-1 Vial Sur (-5,2 m)' },
        { id: 'EXIT_OESTE', name: 'Salida Emergencia Oeste (Puerta X=0,0 m)', xz: [0.0, 9.95],  pe: 'P.E.-2 Fachada Oeste (-4,6 m)' },
        { id: 'EXIT_ESTE',  name: 'Salida Doble Expediciones Este (X=49,5 m)', xz: [49.5, 9.95], pe: 'P.E.-3 Patio Este (+53,4 m)' }
      ]
    };
  }
  if (tpl === 'camiones') {
    return {
      normativa: 'RD 656/2017 (ITC MIE APQ-1) · RD 393/2007 (NBA) · UNE-EN ISO 7010',
      tipologia: 'Isla Exterior de Trasiego ADR/APQ · Evacuación Vertical + Alejamiento a Barlovento',
      maxRecorrido: '16,5 m reales desde pasarela superior (+2,44 m) por escalera en U de 3 tramos ≤ 25,0 m (zona exterior riesgo especial)',
      protocoloToros: 'Detención inmediata en vial exterior despejando el acceso de camiones autobomba y traslado a pie a Punto de Encuentro.',
      salidas: [
        { id: 'EXIT_BARLOVENTO', name: 'Bajada Escalera U -> Ruta Barlovento', xz: [0.70, 3.40], pe: 'P.E.-1 Zona Segura Central Extinción' }
      ]
    };
  }
  if (tpl === 'oficinas_pl4') {
    return {
      normativa: 'CTE DB-SI 3 (Evacuación de Ocupantes · Uso Administrativo) · RD 513/2017 (RIPCI) · UNE 23034',
      tipologia: 'Sector Administrativo en Planta 4ª (172,98 m²) · Paso diáfano a Escalera Protegida EI-120',
      maxRecorrido: '19,2 m reales desde Sala de Reuniones ≤ 31,25 m admisibles (25 m origen único × 1,25 por cobertura total de rociadores K-80)',
      protocoloToros: 'Uso administrativo sin vehículos industriales; evacuación ordenada guiada por Equipo de Alarma y Evacuación (EAE).',
      salidas: [
        { id: 'EXIT_ESTE_PL4',  name: 'Puerta Principal Este -> Escalera Protegida', xz: [18.60, 1.60], pe: 'P.E. Vestíbulo Protegido EI-120' },
        { id: 'EXIT_OESTE_PL4', name: 'Salida Alternativa Emergencia Oeste',         xz: [0.00, 1.60],  pe: 'P.E. Escalera Secundaria Oeste' }
      ]
    };
  }

  const lx = project?.dimensions?.lengthX || 36;
  const az = computeCustomWarehouseAisleZ(project);
  return {
    normativa: 'RD 164/2025 (RSCIEI) · CTE DB-SI 3 · RD 393/2007 (NBA)',
    tipologia: 'Nave Industrial con 2 Salidas Opuestas Independientes (Hipótesis de Bloqueo cubierta)',
    maxRecorrido: `${(lx * 0.55).toFixed(1)} m reales ≤ 50,0 m reglamentarios con rociadores automáticos`,
    protocoloToros: 'Bajada de horquillas a suelo, inmovilización fuera del pasillo central y salida a pie al Punto de Encuentro.',
    salidas: [
      { id: 'EXIT_E', name: `Salida Principal Este (X=${lx} m)`, xz: [lx, az], pe: 'P.E.-1 Exterior Este' },
      { id: 'EXIT_W', name: 'Salida Emergencia Oeste (X=0 m)',   xz: [0, az],  pe: 'P.E.-2 Exterior Oeste' }
    ]
  };
}

export class EvacuationPlanManager3D {
  constructor(scene3d) {
    this.scene3d = scene3d;
    this.group = new THREE.Group();
    this.manualEnabled = false;
    this.autoShownOnFire = false;
    this.corridorItems = [];
    this.exitBeacons = [];
    this.baseChevronTex = null;
    this.baseBlockedTex = null;
  }

  clear() {
    if (this.group.parent) this.group.parent.remove(this.group);
    while (this.group.children.length > 0) {
      const ch = this.group.children.pop();
      this.group.remove(ch);
    }
    this.corridorItems = [];
    this.exitBeacons = [];
    this.autoShownOnFire = false;
  }

  toggleManual() {
    this.manualEnabled = !this.manualEnabled;
    this.group.visible = this.manualEnabled || this.autoShownOnFire;
    return this.group.visible;
  }

  isVisible() {
    return !!this.group.visible;
  }

  buildForProject(project) {
    this.clear();
    this.project = project;
    this.scene3d.rootGroup.add(this.group);

    if (!this.baseChevronTex) this.baseChevronTex = createEvacChevronTexture();
    if (!this.baseBlockedTex) this.baseBlockedTex = createBlockedCorridorTexture();

    const tpl = project?.sceneTemplate;

    if (tpl === 'nave12') {
      // Pasillos fotoluminiscentes pintados sobre la losa de Nave 12 alineados con las 3 puertas reales 3D!
      this._addCorridorStrip(19.5, 9.95, 0.0, 9.95, 0.030, 1.15, [0.0, 9.95]);
      this._addCorridorStrip(0.0, 9.95, -3.4, 9.95, 0.030, 1.15, [0.0, 9.95]);

      this._addCorridorStrip(19.5, 9.95, 38.95, 9.95, 0.030, 1.15, [38.95, 0.0]);
      this._addCorridorStrip(33.5, 16.45, 1.2, 16.45, 0.030, 1.05, [0.0, 9.95]);
      this._addCorridorStrip(1.2, 16.45, 1.2, 9.95, 0.030, 1.05, [0.0, 9.95]);

      this._addCorridorStrip(6.0, 3.45, 38.95, 3.45, 0.030, 1.05, [38.95, 0.0]);
      this._addCorridorStrip(38.95, 16.45, 38.95, -3.9, 0.031, 1.18, [38.95, 0.0]);

      // Vía despejada Bajo Altillo R-60 hacia Puerta Doble de Salida Este (X = 49,50 m)
      this._addCorridorStrip(38.95, 9.95, 52.0, 9.95, 0.030, 1.15, [49.5, 9.95]);

      // Señales luminosas SALIDA sobre el dintel de cada puerta + Puntos de Encuentro Exteriores P.E.-1, P.E.-2, P.E.-3
      this._addExitSign3D(38.95, 2.66, -0.02, 0, 'SALIDA SUR');
      this._addExitSign3D(-0.02, 2.66, 9.95, Math.PI * 0.5, 'SALIDA OESTE');
      this._addExitSign3D(49.52, 2.66, 9.95, -Math.PI * 0.5, 'SALIDA ESTE');

      this._addMusterPoint3D(38.95, -5.2, 'P.E.-1 SUR');
      this._addMusterPoint3D(-4.6, 9.95, 'P.E.-2 OESTE');
      this._addMusterPoint3D(53.4, 9.95, 'P.E.-3 ESTE');
    } else if (tpl === 'camiones') {
      // Tramo elevado sobre Pasarela Tramex (+2,50 m) hacia portilla abatible de Escalera en U
      this._addCorridorStrip(6.65, 0.72, 4.00, 0.72, 2.502, 0.86, [0.70, 3.40]);
      this._addCorridorStrip(4.00, 0.72, 4.00, 1.44, 2.502, 0.86, [0.70, 3.40]);
      // Ruta en planta baja rodeando limpiamente el pie de la escalera hacia Zona Segura a Barlovento (P.E.-1)
      this._addCorridorStrip(0.70, 1.55, -0.55, 1.55, 0.030, 0.95, [0.70, 3.40]);
      this._addCorridorStrip(-0.55, 1.55, -0.55, 4.85, 0.030, 1.02, [0.70, 3.40]);
      this._addCorridorStrip(-0.55, 4.85, 9.40, 6.60, 0.030, 1.12, [9.60, 6.60]);

      this._addExitSign3D(4.00, 3.55, 1.48, 0, 'BAJADA EMERGENCIA');
      this._addMusterPoint3D(10.5, 6.65, 'P.E.-1 BARLOVENTO');
    } else if (tpl === 'oficinas_pl4') {
      // Sala de Reuniones -> Puerta acristalada X=6,20 -> Pasillo Sur Oficinas -> Puerta Principal Este (Escalera Protegida)
      this._addCorridorStrip(1.35, 1.60, 6.20, 1.60, 0.030, 0.92, [18.60, 1.60]);
      this._addCorridorStrip(6.20, 1.60, 21.00, 1.60, 0.030, 1.00, [18.60, 1.60]);
      // Ramal transversal libre entre islas (X=15,85 m) hacia pasillo sur
      this._addCorridorStrip(15.85, 6.60, 15.85, 1.60, 0.030, 0.85, [18.60, 1.60]);
      // Salida alternativa por Puerta EI-60 Oeste desde Sala Reuniones
      this._addCorridorStrip(1.35, 1.55, -1.65, 1.55, 0.030, 0.88, [0.00, 1.55]);

      this._addExitSign3D(18.56, 3.28, 1.60, -Math.PI * 0.5, 'SALIDA ESCALERA');
      this._addExitSign3D(0.02, 2.66, 1.55, Math.PI * 0.5, 'SALIDA ALT.');
      this._addMusterPoint3D(22.10, 1.65, 'P.E.-1 ESC. EI-120', 2.2);
      this._addMusterPoint3D(-2.60, 1.55, 'P.E.-2 ESC. OESTE', 2.1);
    } else {
      const lx = project?.dimensions?.lengthX || 36;
      const az = computeCustomWarehouseAisleZ(project);
      this._addCorridorStrip(lx * 0.5, az, lx + 3.0, az, 0.030, 1.15, [lx, az]);
      this._addCorridorStrip(lx * 0.5, az, -3.0, az, 0.030, 1.15, [0, az]);
      this._addExitSign3D(lx - 0.1, 2.8, az, -Math.PI * 0.5, 'SALIDA ESTE');
      this._addExitSign3D(0.1, 2.8, az, Math.PI * 0.5, 'SALIDA OESTE');
      this._addMusterPoint3D(lx + 4.2, az, 'P.E.-1 ESTE');
      this._addMusterPoint3D(-4.2, az, 'P.E.-2 OESTE');
    }

    this.group.visible = this.manualEnabled;
  }

  _addCorridorStrip(x1, z1, x2, z2, yHeight, width, targetExitXZ) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) return;

    const tex = this.baseChevronTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, len / 1.85), 1);

    const blockedTex = this.baseBlockedTex.clone();
    blockedTex.needsUpdate = true;
    blockedTex.repeat.set(Math.max(1, len / 1.85), 1);

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    const geo = new THREE.PlaneGeometry(len, width);
    geo.rotateX(-Math.PI * 0.5);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0.5 * (x1 + x2), yHeight, 0.5 * (z1 + z2));
    mesh.rotation.y = -Math.atan2(dz, dx);
    this.group.add(mesh);

    this.corridorItems.push({
      mesh,
      mat,
      tex,
      blockedTex,
      targetExitXZ,
      blocked: false
    });
  }

  _addExitSign3D(x, y, z, rotY, text) {
    const signTex = createExitSignTexture(text);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.44, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x065f46, emissive: 0x059669, emissiveIntensity: 0.45 })
    );
    box.position.set(x, y, z);
    box.rotation.y = rotY;

    const faceF = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.40), signMat);
    faceF.position.z = 0.035;
    box.add(faceF);
    const faceB = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.40), signMat);
    faceB.position.z = -0.035;
    faceB.rotation.y = Math.PI;
    box.add(faceB);

    this.group.add(box);
    this.exitBeacons.push(box);
  }

  _addMusterPoint3D(x, z, code = 'P.E.-1', padSize = 2.8) {
    const mGrp = new THREE.Group();
    mGrp.position.set(x, 0, z);

    // Losa verde fotoluminiscente pintada en suelo exterior
    const padGeo = new THREE.PlaneGeometry(padSize, padSize);
    padGeo.rotateX(-Math.PI * 0.5);
    const padTex = createMusterFloorTexture(code);
    const padMesh = new THREE.Mesh(
      padGeo,
      new THREE.MeshBasicMaterial({ map: padTex, transparent: true, opacity: 0.94, depthWrite: false })
    );
    padMesh.position.y = 0.028;
    mGrp.add(padMesh);

    // Poste galvanizado vertical + cartel elevado ISO 7010 E007
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 2.35, 10),
      this.scene3d.mats?.galvanizedSteel || new THREE.MeshStandardMaterial({ color: 0x94a3b8 })
    );
    post.position.set(0, 1.175, -padSize * 0.44);
    mGrp.add(post);

    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.86, 0.04),
      new THREE.MeshBasicMaterial({ map: padTex })
    );
    signBoard.position.set(0, 2.25, -padSize * 0.44);
    mGrp.add(signBoard);

    this.group.add(mGrp);
  }

  update(dtRealSec, elapsedSec, simState) {
    const isEmergency = !!(simState && (simState.fireActive || simState.delugeTripped));

    // Auto-encender el trazado de evacuación en suelo siempre que haya emergencia activa (sin desincronizarse al cambiar proyecto)
    this.autoShownOnFire = isEmergency;
    this.group.visible = !!(this.manualEnabled || isEmergency);

    if (!this.group.visible) return;

    const activeFires = simState?.fires || [];
    const scrollSpeed = isEmergency ? 1.55 : 0.55;

    for (const item of this.corridorItems) {
      let isBlocked = false;
      if (isEmergency && item.targetExitXZ) {
        for (const f of activeFires) {
          if ((f.hrrKw || 0) > 15) {
            const dist = Math.hypot((f.x || 0) - item.targetExitXZ[0], (f.y || 0) - item.targetExitXZ[1]);
            if (dist < 7.2) {
              isBlocked = true;
              break;
            }
          }
        }
      }

      if (isBlocked !== item.blocked) {
        item.blocked = isBlocked;
        item.mat.map = isBlocked ? item.blockedTex : item.tex;
        item.mat.needsUpdate = true;
      }

      if (isBlocked) {
        item.mat.opacity = 0.65 + 0.30 * Math.abs(Math.sin(elapsedSec * 7.0));
      } else {
        item.tex.offset.x -= dtRealSec * scrollSpeed;
        item.mat.opacity = isEmergency ? 0.96 : 0.84;
      }
    }
  }
}
