// ============================================================================
// BIEs (Ø25 / Ø45 mm) E HIDRANTES EXTERIORES (DN 100) EN 3D + MAPA DE COBERTURA RIPCI
// - Modela armarios BIE murales (UNE-EN 671-1 / 671-2, h <= 1,50 m) e hidrantes de
//   columna exterior (UNE-EN 14384) con caseta de mangueras.
// - Dibuja sobre el suelo 3D los anillos reales de cobertura (25 m manguera + 5 m chorro
//   en BIEs s/ RD 513/2017 RIPCI; 40 m en Hidrantes s/ RSCIEI) y marca en ROJO cualquier
//   rincón o zona muerta sin cubrir dentro de la planta.
// - Permite colocar nuevas BIEs o Hidrantes haciendo clic directamente en el 3D.
// ============================================================================

import * as THREE from 'three';

/**
 * Garantiza que cualquier proyecto (Nave 12, Camiones o importado de CYPE) tenga una
 * dotación inicial coherente de BIEs e Hidrantes editable en 3D.
 */
export function ensureProjectBiesAndHydrants(project) {
  if (!project) return;
  const dim = project.dimensions || { lengthX: 40, widthY: 20 };

  if (!Array.isArray(project.bies)) {
    if (project.sceneTemplate === 'nave12') {
      project.bies = [
        { id: 'BIE_1', label: 'BIE-01 (Ø45 mm · Fachada Sur O)', type: 'BIE_45', x: 8.5,  y: 0.35,  hoseM: 25, jetM: 5 },
        { id: 'BIE_2', label: 'BIE-02 (Ø45 mm · Fachada Sur E)', type: 'BIE_45', x: 35.0, y: 0.35,  hoseM: 25, jetM: 5 },
        { id: 'BIE_3', label: 'BIE-03 (Ø25 mm · Bajo Altillo)',  type: 'BIE_25', x: 46.5, y: 1.20,  hoseM: 25, jetM: 5 },
        { id: 'BIE_4', label: 'BIE-04 (Ø45 mm · Fachada Norte)', type: 'BIE_45', x: 22.0, y: 19.65, hoseM: 25, jetM: 5 }
      ];
    } else if (project.sceneTemplate === 'camiones') {
      project.bies = [
        { id: 'BIE_1', label: 'BIE-01 (Ø45 mm · Apoyo Trasiego APQ)', type: 'BIE_45', x: 8.6, y: 5.8, hoseM: 25, jetM: 5 }
      ];
    } else {
      const bType = project.systemType === 'deluge' ? 'BIE_45' : 'BIE_25';
      project.bies = [];
      let n = 1;
      for (let x = 6.0; x < dim.lengthX - 2.0; x += 28.0) {
        project.bies.push({ id: `BIE_${n}`, label: `BIE-0${n} (${bType === 'BIE_45' ? 'Ø45' : 'Ø25'})`, type: bType, x: Number(x.toFixed(1)), y: 0.35, hoseM: 25, jetM: 5 });
        n++;
        project.bies.push({ id: `BIE_${n}`, label: `BIE-0${n} (${bType === 'BIE_45' ? 'Ø45' : 'Ø25'})`, type: bType, x: Number(Math.min(dim.lengthX - 3, x + 10).toFixed(1)), y: Number((dim.widthY - 0.35).toFixed(1)), hoseM: 25, jetM: 5 });
        n++;
      }
      if (project.bies.length === 0) {
        project.bies.push({ id: 'BIE_1', label: 'BIE-01 (Ø25)', type: 'BIE_25', x: 2.5, y: 0.35, hoseM: 25, jetM: 5 });
      }
    }
  }

  if (!Array.isArray(project.hydrants)) {
    if (project.sceneTemplate === 'nave12') {
      project.hydrants = [
        { id: 'HID_1', label: 'Hidrante Exterior Columna DN100 #1', dn: 100, x: 6.5,  y: -7.5, radiusM: 40 },
        { id: 'HID_2', label: 'Hidrante Exterior Columna DN100 #2', dn: 100, x: 43.0, y: -7.5, radiusM: 40 }
      ];
    } else if (project.sceneTemplate === 'camiones') {
      project.hydrants = [
        { id: 'HID_1', label: 'Hidrante / Monitor APQ DN100 #1', dn: 100, x: -3.5, y: -5.2, radiusM: 40 },
        { id: 'HID_2', label: 'Hidrante / Monitor APQ DN100 #2', dn: 100, x: 13.5, y: -5.2, radiusM: 40 }
      ];
    } else {
      project.hydrants = [
        { id: 'HID_1', label: 'Hidrante Exterior DN100 #1', dn: 100, x: 3.0, y: -5.8, radiusM: 40 },
        { id: 'HID_2', label: 'Hidrante Exterior DN100 #2', dn: 100, x: Math.max(8, Number((dim.lengthX - 3.0).toFixed(1))), y: -5.8, radiusM: 40 }
      ];
    }
  }
}

/**
 * Construye malla 3D de un Armario BIE homologado UNE-EN 671-1 (Ø25) / 671-2 (Ø45)
 */
function createBieCabinetMesh3D(bie, mats) {
  const grp = new THREE.Group();
  const is45 = bie.type === 'BIE_45';

  const redCabinetMat = new THREE.MeshStandardMaterial({ color: 0xc81e1e, metalness: 0.42, roughness: 0.32 });
  const whiteBackMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0.1 });
  const hoseMat = new THREE.MeshStandardMaterial({ color: is45 ? 0xf8fafc : 0x991b1b, roughness: 0.65 });

  // Poste soporte autoportante (por si no está pegado a un muro cerrado)
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.45, 0.10), mats?.structuralSteel || redCabinetMat);
  post.position.set(0, 0.725, -0.14);
  grp.add(post);

  // Caja metálica RAL 3000 (centro a h = 1.35 m <= 1.50 m s/ RIPCI)
  const w = is45 ? 0.72 : 0.64;
  const h = is45 ? 0.72 : 0.64;
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.24), redCabinetMat);
  box.position.set(0, 1.35, 0);
  box.castShadow = true;
  grp.add(box);

  const inner = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, h - 0.08), whiteBackMat);
  inner.position.set(0, 1.35, 0.121);
  grp.add(inner);

  // Devanadera / Carrete circular con manguera enrollada y lanza de triple efecto
  const reel = new THREE.Mesh(new THREE.TorusGeometry(is45 ? 0.21 : 0.18, 0.055, 12, 26), hoseMat);
  reel.position.set(-0.03, 1.35, 0.125);
  grp.add(reel);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 16), redCabinetMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(-0.03, 1.35, 0.13);
  grp.add(hub);

  // Manómetro + Válvula de asiento
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 12), mats?.brassFitting || redCabinetMat);
  valve.rotation.z = Math.PI / 2;
  valve.position.set(w * 0.30, 1.54, 0.13);
  grp.add(valve);

  // Visor frontal metacrilato + Cartel fotoluminiscente UNE 23035 encima (h = 2.05 m)
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, h - 0.06), glassMat);
  glass.position.set(0, 1.35, 0.128);
  grp.add(glass);

  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.30, 0.02), redCabinetMat);
  sign.position.set(0, 1.96, 0);
  grp.add(sign);
  const signBorder = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.25), whiteBackMat);
  signBorder.position.set(0, 1.96, 0.012);
  grp.add(signBorder);
  const signInner = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.20), redCabinetMat);
  signInner.position.set(0, 1.96, 0.014);
  grp.add(signInner);

  // Tubería vertical de alimentación DN 40/50
  const feedPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.75, 10), redCabinetMat);
  feedPipe.position.set(w * 0.42, 0.875, -0.02);
  grp.add(feedPipe);

  grp.userData.inspectInfo = {
    kind: 'bie',
    id: bie.id,
    label: bie.label || bie.id,
    spec: is45
      ? 'BIE Ø45 mm (UNE-EN 671-2 · K=85 · Q mín 160 L/min · Alcance 25 m + 5 m chorro)'
      : 'BIE Ø25 mm (UNE-EN 671-1 · K=42 · Q mín 100 L/min · Alcance 25 m + 5 m chorro)',
    x: bie.x,
    y: bie.y,
    z: 1.35
  };
  return grp;
}

/**
 * Construye malla 3D de un Hidrante Exterior de Columna UNE-EN 14384 (DN 100) + Caseta
 */
function createOutdoorHydrantMesh3D(hyd, mats) {
  const grp = new THREE.Group();
  const redCastMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.48, roughness: 0.38 });
  const brassMat = mats?.brassFitting || new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8, roughness: 0.25 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });

  // Peana de hormigón armado
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.62), concreteMat);
  base.position.set(0, 0.06, 0);
  base.receiveShadow = true;
  grp.add(base);

  // Brida inferior + Cuerpo cilíndrico fundición dúctil DN 100
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 18), redCastMat);
  flange.position.set(0, 0.145, 0);
  grp.add(flange);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.82, 20), redCastMat);
  barrel.position.set(0, 0.56, 0);
  barrel.castShadow = true;
  grp.add(barrel);

  // Sombrerete abombado + Tuerca pentagonal de accionamiento superior
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), redCastMat);
  dome.position.set(0, 0.97, 0);
  grp.add(dome);

  const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.07, 5), brassMat);
  nut.position.set(0, 1.09, 0);
  grp.add(nut);

  // 1 Boca frontal Storz/Barcelona Ø100 mm + 2 Bocas laterales Ø70 mm
  const frontNoz = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.15, 16), brassMat);
  frontNoz.rotation.x = Math.PI / 2;
  frontNoz.position.set(0, 0.74, 0.13);
  grp.add(frontNoz);

  for (const sx of [-1, 1]) {
    const sideNoz = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.050, 0.14, 14), brassMat);
    sideNoz.rotation.z = Math.PI / 2;
    sideNoz.position.set(sx * 0.13, 0.70, 0);
    grp.add(sideNoz);
  }

  // Arco guardagolpes amarillo de protección vial
  const guardMat = mats?.dieselYellow || new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.4, roughness: 0.4 });
  for (const gx of [-0.36, 0.36]) {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 10), guardMat);
    bollard.position.set(gx, 0.475, 0.25);
    grp.add(bollard);
  }

  grp.userData.inspectInfo = {
    kind: 'hydrant',
    id: hyd.id,
    label: hyd.label || hyd.id,
    spec: `Hidrante Columna DN ${hyd.dn || 100} (UNE-EN 14384 · 1×Ø100 + 2×Ø70 mm · Radio cobertura ${hyd.radiusM || 40} m s/ RSCIEI)`,
    x: hyd.x,
    y: hyd.y,
    z: 0.85
  };
  return grp;
}

export class BiesAndHydrantsManager3D {
  constructor(scene3d) {
    this.scene3d = scene3d;
    this.group = new THREE.Group();
    this.coverageMesh = null;
    this.coverageEnabled = false;
    this.placeMode = null; // null | 'BIE_25' | 'BIE_45' | 'HYDRANT_100'
    this.lastStats = {
      bieCount: 0,
      hydrantCount: 0,
      coveragePct25: 100,
      coveragePct30: 100,
      uncoveredM2: 0,
      worstDistM: 0
    };
  }

  buildForProject(project) {
    ensureProjectBiesAndHydrants(project);
    this.clear();
    this.scene3d.rootGroup.add(this.group);

    const dim = project.dimensions || { lengthX: 40, widthY: 20 };

    // 1. Instanciar BIEs 3D
    for (const bie of (project.bies || [])) {
      const mesh = createBieCabinetMesh3D(bie, this.scene3d.mats);
      mesh.position.set(bie.x, 0, bie.y);
      // Orientar hacia el interior de la nave
      if (bie.y > dim.widthY * 0.5) mesh.rotation.y = Math.PI;
      this.group.add(mesh);
      this.scene3d.inspectTargets.push(mesh);
      this.scene3d.addCallout(
        `bie_${bie.id}`,
        bie.label || bie.id,
        `${bie.type === 'BIE_45' ? 'Ø45 mm · K=85' : 'Ø25 mm · K=42'} · R=25+5 m`,
        new THREE.Vector3(bie.x, 2.28, bie.y),
        'dark'
      );
    }

    // 2. Instanciar Hidrantes Exteriores 3D
    for (const hyd of (project.hydrants || [])) {
      const mesh = createOutdoorHydrantMesh3D(hyd, this.scene3d.mats);
      mesh.position.set(hyd.x, 0, hyd.y);
      this.group.add(mesh);
      this.scene3d.inspectTargets.push(mesh);
      this.scene3d.addCallout(
        `hyd_${hyd.id}`,
        hyd.label || hyd.id,
        `UNE-EN 14384 · R=${hyd.radiusM || 40} m`,
        new THREE.Vector3(hyd.x, 1.45, hyd.y),
        'amber'
      );
    }

    // 3. Calcular y construir plano de cobertura RIPCI / RSCIEI
    this.rebuildCoverageOverlay(project);
  }

  rebuildCoverageOverlay(project) {
    if (this.coverageMesh) {
      this.group.remove(this.coverageMesh);
      this.coverageMesh.geometry?.dispose();
      this.coverageMesh.material?.map?.dispose();
      this.coverageMesh.material?.dispose();
      this.coverageMesh = null;
    }
    if (!project) return this.lastStats;

    const dim = project.dimensions || { lengthX: 40, widthY: 20 };
    const pad = 16;
    const worldW = dim.lengthX + pad * 2;
    const worldH = dim.widthY + pad * 2;

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 1024, 1024);

    const toPxX = (wx) => ((wx + pad) / worldW) * 1024;
    const toPxY = (wy) => ((wy + pad) / worldH) * 1024;
    const scaleRx = (r) => (r / worldW) * 1024;
    const scaleRy = (r) => (r / worldH) * 1024;

    const bies = project.bies || [];
    const hyds = project.hydrants || [];

    // 1. Anillos exteriores azules de Hidrantes (R = 40 m)
    for (const h of hyds) {
      const cx = toPxX(h.x), cy = toPxY(h.y);
      const rx = scaleRx(h.radiusM || 40), ry = scaleRy(h.radiusM || 40);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.10)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 7]);
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.85)';
      ctx.stroke();
      ctx.restore();
    }

    // 2. Discos verdes de BIEs (R = 25 m manguera sólida + anillo 30 m con 5 m chorro)
    for (const b of bies) {
      const cx = toPxX(b.x), cy = toPxY(b.y);
      const r25x = scaleRx(b.hoseM || 25), r25y = scaleRy(b.hoseM || 25);
      const r30x = scaleRx((b.hoseM || 25) + (b.jetM || 5)), r30y = scaleRy((b.hoseM || 25) + (b.jetM || 5));

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, r25x, r25y, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.fill();
      ctx.lineWidth = 3.0;
      ctx.strokeStyle = 'rgba(5, 150, 105, 0.95)';
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(cx, cy, r30x, r30y, 0, 0, Math.PI * 2);
      ctx.setLineDash([7, 6]);
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
      ctx.stroke();
      ctx.restore();
    }

    // 3. Evaluar malla interior 1x1 m para detectar zonas ciegas sin cubrir (> 25 m de manguera / > 30 m total)
    let totalCells = 0;
    let covered25 = 0;
    let covered30 = 0;
    let worstDist = 0;

    for (let x = 0.5; x < dim.lengthX; x += 1.0) {
      for (let y = 0.5; y < dim.widthY; y += 1.0) {
        totalCells++;
        let minD = Infinity;
        for (const b of bies) {
          const d = Math.hypot(x - b.x, y - b.y);
          if (d < minD) minD = d;
        }
        if (minD > worstDist && isFinite(minD)) worstDist = minD;
        if (minD <= 25.0) covered25++;
        if (minD <= 30.0) {
          covered30++;
        } else {
          // Pintar celda descubierta en ROJO VIVO sobre el suelo de la nave!
          const px = toPxX(x - 0.5), py = toPxY(y - 0.5);
          const cw = scaleRx(1.02), ch = scaleRy(1.02);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.52)';
          ctx.fillRect(px, py, cw, ch);
        }
      }
    }

    // Contorno nítido de la planta evaluada
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(toPxX(0), toPxY(0), scaleRx(dim.lengthX), scaleRy(dim.lengthY));

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.needsUpdate = true;

    const geo = new THREE.PlaneGeometry(worldW, worldH);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false
    });

    this.coverageMesh = new THREE.Mesh(geo, mat);
    this.coverageMesh.position.set(dim.lengthX * 0.5, 0.036, dim.widthY * 0.5);
    this.coverageMesh.visible = this.coverageEnabled;
    this.group.add(this.coverageMesh);

    const pct25 = totalCells > 0 ? Math.round((covered25 / totalCells) * 1000) / 10 : 100;
    const pct30 = totalCells > 0 ? Math.round((covered30 / totalCells) * 1000) / 10 : 100;

    this.lastStats = {
      bieCount: bies.length,
      hydrantCount: hyds.length,
      coveragePct25: pct25,
      coveragePct30: pct30,
      uncoveredM2: Math.max(0, totalCells - covered30),
      worstDistM: isFinite(worstDist) ? Number(worstDist.toFixed(1)) : 0
    };
    return this.lastStats;
  }

  toggleCoverageOverlay() {
    this.coverageEnabled = !this.coverageEnabled;
    if (this.coverageMesh) {
      this.coverageMesh.visible = this.coverageEnabled;
    }
    return this.coverageEnabled;
  }

  addEquipmentAtPoint(project, kind, x, y) {
    ensureProjectBiesAndHydrants(project);
    const rx = Number(x.toFixed(2));
    const ry = Number(y.toFixed(2));
    if (kind === 'HYDRANT_100') {
      const n = project.hydrants.length + 1;
      project.hydrants.push({
        id: `HID_${Date.now().toString(36).slice(-4)}`,
        label: `Hidrante Columna DN100 #${n}`,
        dn: 100,
        x: rx,
        y: ry,
        radiusM: 40
      });
    } else {
      const is45 = kind === 'BIE_45';
      const n = project.bies.length + 1;
      project.bies.push({
        id: `BIE_${Date.now().toString(36).slice(-4)}`,
        label: `BIE-0${n} (${is45 ? 'Ø45 mm' : 'Ø25 mm'})`,
        type: is45 ? 'BIE_45' : 'BIE_25',
        x: rx,
        y: ry,
        hoseM: 25,
        jetM: 5
      });
    }
    this.coverageEnabled = true;
    this.buildForProject(project);
    return this.lastStats;
  }

  clear() {
    while (this.group.children.length > 0) {
      const ch = this.group.children.pop();
      this.group.remove(ch);
    }
    this.coverageMesh = null;
  }
}
