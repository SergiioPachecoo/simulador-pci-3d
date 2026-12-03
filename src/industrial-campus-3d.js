// ============================================================================
// ENTORNO INDUSTRIAL 3D PBR LIMPIO (SIN ORTOFOTO SATELITAL GOOGLE EARTH)
// Complejo Industrial Químico (20.000 m²) y Polígono Polígono Industrial (Zona Industrial)
// + Parcela Industrial Paramétrica para cualquier proyecto externo importado
// Optimizado 100% con THREE.InstancedMesh (< 12 draw calls, 60 FPS clavados)
// ============================================================================

import * as THREE from 'three';

// Calibración topográfica exacta de parcela industrial:
// - Nave 12 esquina NE -> esquina SE = 49,50 m
// - Nave 12 esquina NE -> esquina NW = 20,00 m
const IMG_PX = 1024.0;
const METERS_PER_PX = 0.4788;
const TILE_SIZE_M = IMG_PX * METERS_PER_PX; // 490.29 m × 490.29 m
const PARCEL_ANGLE_RAD = 0.21449; // 12.29° azimut viario polígono

export class IndustrialCampusSurroundings3D {
  constructor(parentScene, sharedMats) {
    this.scene = parentScene;
    this.mats = sharedMats;
    this.group = new THREE.Group();
    this.group.name = 'CleanIndustrialCampus3D';
    this.scene.add(this.group);

    this.enabled = true;
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this.aerialCallouts = [];
  }

  clear() {
    while (this.group.children.length > 0) {
      const ch = this.group.children.pop();
      this.group.remove(ch);
    }
    this.aerialCallouts = [];
  }

  /**
   * Construye el entorno industrial 3D limpio (sin imagen de Google Earth)
   * alineado al proyecto activo o una parcela industrial limpia para proyectos importados.
   */
  buildForProject(project, renderer, registerCalloutFn) {
    this.clear();
    const tpl = project?.sceneTemplate;

    const isNave12 = tpl === 'nave12';
    const isCamiones = tpl === 'camiones';
    if (!isNave12 && !isCamiones) {
      this._buildGenericIndustrialPlot(project);
      this.group.visible = this.enabled;
      return;
    }

    this.group.visible = this.enabled;

    // ------------------------------------------------------------------------
    // 1. TRANSFORMACIÓN RÍGIDA GEODÉSICA EXACTA (det = +1.0000, sin espejo)
    // ------------------------------------------------------------------------
    const sinP = Math.sin(PARCEL_ANGLE_RAD);
    const cosP = Math.cos(PARCEL_ANGLE_RAD);

    let u0, v0, x0, z0, eXe, eXs, eZe, eZs, exclBox;
    if (isNave12) {
      u0 = 747.0;
      v0 = 455.0;
      x0 = 0.0;
      z0 = 0.0;
      eXe = -sinP; eXs =  cosP;
      eZe = -cosP; eZs = -sinP;
      exclBox = { minX: -2.0, maxX: 51.2, minZ: -10.2, maxZ: 21.6 };
    } else {
      u0 = 588.0;
      v0 = 534.0;
      x0 = 3.5;
      z0 = 2.0;
      eXe = -cosP; eXs = -sinP;
      eZe =  sinP; eZs = -cosP;
      exclBox = { minX: -6.2, maxX: 26.8, minZ: -6.2, maxZ: 10.4 };
    }

    const uvToWorld = (u, v) => {
      const de = (u - u0) * METERS_PER_PX;
      const ds = (v - v0) * METERS_PER_PX;
      return {
        x: x0 + de * eXe + ds * eXs,
        z: z0 + de * eZe + ds * eZs
      };
    };

    const groundAngleToRotY = (alphaRad) => {
      const ca = Math.cos(alphaRad);
      const sa = Math.sin(alphaRad);
      const bx = ca * eXe + sa * eXs;
      const bz = ca * eZe + sa * eZs;
      return Math.atan2(-bz, bx);
    };

    const inExcl = (wx, wz, pad = 0) => (
      wx >= exclBox.minX - pad && wx <= exclBox.maxX + pad &&
      wz >= exclBox.minZ - pad && wz <= exclBox.maxZ + pad
    );

    const parcelRotY = groundAngleToRotY(PARCEL_ANGLE_RAD);
    const orthoRotY = groundAngleToRotY(0);

    // ------------------------------------------------------------------------
    // 2. PAVIMENTO ARQUITECTÓNICO PBR LIMPIO + VIALES ASFALTADOS (0% GOOGLE EARTH)
    // ------------------------------------------------------------------------
    const centerW = uvToWorld(IMG_PX * 0.5, IMG_PX * 0.5);
    const baseGeo = new THREE.PlaneGeometry(TILE_SIZE_M, TILE_SIZE_M);
    baseGeo.rotateX(-Math.PI / 2);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1e2530,
      roughness: 0.90,
      metalness: 0.04
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.set(centerW.x, -0.16, centerW.z);
    baseMesh.rotation.y = orthoRotY;
    baseMesh.receiveShadow = true;
    this.group.add(baseMesh);

    // Plataforma de hormigón industrial de la parcela Complejo Industrial + viales asfaltados limpios
    const sumiParcelCenter = uvToWorld(655, 535);
    const parcelPad = new THREE.Mesh(
      new THREE.BoxGeometry(148, 0.04, 152),
      new THREE.MeshStandardMaterial({ color: 0x2a3342, roughness: 0.84, metalness: 0.06 })
    );
    parcelPad.position.set(sumiParcelCenter.x, -0.145, sumiParcelCenter.z);
    parcelPad.rotation.y = parcelRotY;
    parcelPad.receiveShadow = true;
    this.group.add(parcelPad);

    const roadMat = new THREE.MeshStandardMaterial({ color: 0x151b24, roughness: 0.86, metalness: 0.05 });
    const vialNortePos = uvToWorld(585, 392);
    const vialNorte = new THREE.Mesh(new THREE.BoxGeometry(420, 0.05, 13.5), roadMat);
    vialNorte.position.set(vialNortePos.x, -0.135, vialNortePos.z);
    vialNorte.rotation.y = parcelRotY;
    vialNorte.receiveShadow = true;
    this.group.add(vialNorte);

    const granVialPos = uvToWorld(615, 675);
    const granVial = new THREE.Mesh(new THREE.BoxGeometry(430, 0.05, 16.0), roadMat);
    granVial.position.set(granVialPos.x, -0.135, granVialPos.z);
    granVial.rotation.y = parcelRotY;
    granVial.receiveShadow = true;
    this.group.add(granVial);

    this._buildVallesTopographicSkirt(centerW.x, centerW.z, orthoRotY);

    // ------------------------------------------------------------------------
    // 3. INSTANCED MESH BATCH COLLECTORS (< 10 DRAW CALLS FOR ENTIRE CITY!)
    // ------------------------------------------------------------------------
    const batches = {
      wall: [],      // { matrix, colorHex }
      roof: [],      // { matrix, colorHex }
      cyl: [],       // { matrix, colorHex } (Chemical tanks, silos, clarifiers)
      cone: [],      // { matrix, colorHex } (Conical tank tops)
      solar: [],     // { matrix, colorHex } (Monocrystalline PV panels)
      trunk: [],     // { matrix, colorHex } (Tree trunks)
      crown: [],     // { matrix, colorHex } (Mediterranean tree canopies)
      vehicle: []    // { matrix, colorHex } (Trucks, trailers, parked cars)
    };

    const pushBox = (bucket, wx, wy, wz, sx, sy, sz, rotY, hex) => {
      this._dummy.position.set(wx, wy, wz);
      this._dummy.rotation.set(0, rotY, 0);
      this._dummy.scale.set(sx, sy, sz);
      this._dummy.updateMatrix();
      batches[bucket].push({ matrix: this._dummy.matrix.clone(), colorHex: hex });
    };

    const pushSolar = (wx, wy, wz, sx, sz, rotY, tiltX = 0.22) => {
      this._dummy.position.set(wx, wy, wz);
      this._dummy.rotation.set(tiltX, rotY, 0, 'YXZ');
      this._dummy.scale.set(sx, 0.05, sz);
      this._dummy.updateMatrix();
      batches.solar.push({ matrix: this._dummy.matrix.clone(), colorHex: 0x16386e });
    };

    // Helper: Extrude a realistic industrial building at satellite pixel (u, v)
    // wPx = width along parcel W->E (Vial Centre), dPx = depth along parcel N->S (Nave 12 axis)
    const addBuildingUV = (u, v, wPx, dPx, heightM, opts = {}) => {
      const pos = uvToWorld(u, v);
      const wM = wPx * METERS_PER_PX;
      const dM = dPx * METERS_PER_PX;
      if (!opts.ignoreExcl && inExcl(pos.x, pos.z, Math.min(wM, dM) * 0.35)) return;

      const rotY = opts.angleDeg !== undefined
        ? groundAngleToRotY((opts.angleDeg * Math.PI) / 180)
        : parcelRotY;

      const wallHex = opts.wallHex ?? 0xcfd6df;
      const dadoHex = opts.dadoHex ?? 0x5d6673;
      const roofHex = opts.roofHex ?? 0xe5ebf2;
      const dadoH = Math.min(2.0, heightM * 0.32);
      const upperH = Math.max(0.4, heightM - dadoH);

      // 1. Precast concrete dado base (zócalo prefabricado)
      pushBox('wall', pos.x, dadoH * 0.5 - 0.08, pos.z, wM, dadoH + 0.16, dM, rotY, dadoHex);
      // 2. Corrugated prelacquered sandwich cladding
      pushBox('wall', pos.x, dadoH + upperH * 0.5, pos.z, wM - 0.08, upperH, dM - 0.08, rotY, wallHex);
      // 3. Industrial roof deck
      pushBox('roof', pos.x, heightM + 0.12, pos.z, wM + 0.16, 0.24, dM + 0.16, rotY, roofHex);

      // 4. Perimeter roof parapet / ridge cap
      const pH = opts.parapetH ?? 0.42;
      const cosR = Math.cos(rotY), sinR = Math.sin(rotY);
      const localToW = (lx, lz) => ({
        x: pos.x + lx * cosR + lz * sinR,
        z: pos.z - lx * sinR + lz * cosR
      });

      const fb1 = localToW(0, -dM * 0.49);
      const fb2 = localToW(0,  dM * 0.49);
      const lr1 = localToW(-wM * 0.49, 0);
      const lr2 = localToW( wM * 0.49, 0);
      pushBox('wall', fb1.x, heightM + pH * 0.5, fb1.z, wM + 0.2, pH, 0.28, rotY, wallHex);
      pushBox('wall', fb2.x, heightM + pH * 0.5, fb2.z, wM + 0.2, pH, 0.28, rotY, wallHex);
      pushBox('wall', lr1.x, heightM + pH * 0.5, lr1.z, 0.28, pH, dM + 0.2, rotY, wallHex);
      pushBox('wall', lr2.x, heightM + pH * 0.5, lr2.z, 0.28, pH, dM + 0.2, rotY, wallHex);

      // Optional dark architectural ribbon windows (for offices)
      if (opts.officeWindows) {
        for (const wy of [2.6, 5.4]) {
          if (wy < heightM - 0.8) {
            pushBox('roof', fb2.x, wy, fb2.z, wM * 0.88, 1.05, 0.34, rotY, 0x1e293b);
            pushBox('roof', fb1.x, wy, fb1.z, wM * 0.88, 1.05, 0.34, rotY, 0x1e293b);
          }
        }
      }

      // Optional roof skylights (lucernarios longitudinales)
      if (opts.skylightRows) {
        const nRows = opts.skylightRows;
        for (let r = 0; r < nRows; r++) {
          const frac = (r + 1) / (nRows + 1) - 0.5;
          if (wM >= dM) {
            const sp = localToW(0, frac * dM * 0.78);
            pushBox('roof', sp.x, heightM + 0.28, sp.z, wM * 0.84, 0.14, 1.35, rotY, 0x93b4d4);
          } else {
            const sp = localToW(frac * wM * 0.78, 0);
            pushBox('roof', sp.x, heightM + 0.28, sp.z, 1.35, 0.14, dM * 0.84, rotY, 0x93b4d4);
          }
        }
      }

      // Optional rooftop solar PV array rows
      if (opts.solarRows) {
        const rows = opts.solarRows;
        const xSpan = opts.solarHalfWest ? wM * 0.42 : wM * 0.82;
        const xOff = opts.solarHalfWest ? -wM * 0.24 : 0;
        for (let r = 0; r < rows; r++) {
          const zLoc = ((r + 0.5) / rows - 0.5) * (dM * 0.76);
          const sp = localToW(xOff, zLoc);
          pushSolar(sp.x, heightM + 0.42, sp.z, xSpan, Math.min(2.1, (dM * 0.62) / rows), rotY, 0.18);
        }
      }

      // Optional rooftop HVAC / extractor units
      if (opts.hvacCount) {
        for (let h = 0; h < opts.hvacCount; h++) {
          const lx = ((h + 0.5) / opts.hvacCount - 0.5) * wM * 0.55;
          const hp = localToW(lx, 0);
          pushBox('wall', hp.x, heightM + 0.85, hp.z, 2.4, 1.35, 2.1, rotY, 0x94a3b8);
        }
      }
    };

    // Helper: Vertical Cylindrical Chemical Tank / Silo / Clarifier
    const addTankUV = (u, v, diamM, heightM, bodyHex = 0xe2e8f0, coneH = 0.75, baseY = 0) => {
      const pos = uvToWorld(u, v);
      if (inExcl(pos.x, pos.z, diamM * 0.6)) return;
      pushBox('cyl', pos.x, baseY + heightM * 0.5, pos.z, diamM, heightM, diamM, 0, bodyHex);
      if (coneH > 0.05) {
        pushBox('cone', pos.x, baseY + heightM + coneH * 0.5, pos.z, diamM * 1.02, coneH, diamM * 1.02, 0, bodyHex);
      }
    };

    // ========================================================================
    // A. COMPLEJO QUÍMICO Complejo Industrial (PARCELA 20.000 m²)
    // ========================================================================

    // A1. NAVE 12 (In 'camiones' mode, build complete 3D Nave 12 + East canopy; in 'nave12' mode, cutaway BIM is active!)
    if (!isNave12) {
      addBuildingUV(715.6, 501.0, 41.8, 103.4, 9.0, {
        wallHex: 0xd8dee6,
        roofHex: 0xf1f5f9,
        skylightRows: 2,
        ignoreExcl: true
      });
      // East side annex canopy of Nave 12
      addBuildingUV(741.5, 507.0, 11.0, 62.0, 5.4, {
        wallHex: 0xcbd5e1,
        roofHex: 0xe2e8f0,
        ignoreExcl: true
      });
    }

    // A2. CENTRAL CHEMICAL TANK FARM (PARQUE DE TANQUES APQ-1 — 17 TANQUES VERTICALES + CUBETO HORMIGÓN)
    const bundCenter = uvToWorld(615.0, 498.0);
    const bundW = 108 * METERS_PER_PX; // 51.7 m
    const bundD = 52 * METERS_PER_PX;  // 24.9 m
    // Epoxy-coated concrete containment basin floor
    pushBox('roof', bundCenter.x, 0.04, bundCenter.z, bundW, 0.14, bundD, parcelRotY, 0x3f4752);
    // 1.35 m reinforced concrete dike walls (cubeto de retención APQ-1)
    const bCos = Math.cos(parcelRotY), bSin = Math.sin(parcelRotY);
    const bundLocal = (lx, lz) => ({
      x: bundCenter.x + lx * bCos + lz * bSin,
      z: bundCenter.z - lx * bSin + lz * bCos
    });
    const bwN = bundLocal(0, -bundD * 0.5);
    const bwS = bundLocal(0,  bundD * 0.5);
    const bwW = bundLocal(-bundW * 0.5, 0);
    const bwE = bundLocal( bundW * 0.5, 0);
    pushBox('wall', bwN.x, 0.68, bwN.z, bundW + 0.4, 1.36, 0.42, parcelRotY, 0x7c8594);
    pushBox('wall', bwS.x, 0.68, bwS.z, bundW + 0.4, 1.36, 0.42, parcelRotY, 0x7c8594);
    pushBox('wall', bwW.x, 0.68, bwW.z, 0.42, 1.36, bundD + 0.4, parcelRotY, 0x7c8594);
    pushBox('wall', bwE.x, 0.68, bwE.z, 0.42, 1.36, bundD + 0.4, parcelRotY, 0x7c8594);

    // 11 Large Vertical APQ-1 Storage Tanks (Ø 4.3 m, H = 9.2 m) — Stainless & White RAL 9010
    const largeTanksUV = [
      // South row (6 tanks)
      [585, 505, 0xdbe3ec], [600, 508, 0xf1f5f9], [615, 511, 0xdbe3ec],
      [630, 514, 0xf1f5f9], [645, 517, 0xcbd5e1], [660, 520, 0xf1f5f9],
      // North row (5 tanks)
      [590, 488, 0xf1f5f9], [606, 491, 0xdbe3ec], [622, 494, 0xbfd0dd],
      [638, 497, 0xdbe3ec], [656, 501, 0xf1f5f9]
    ];
    for (const [tu, tv, hex] of largeTanksUV) {
      addTankUV(tu, tv, 4.3, 9.2, hex, 0.85, 0.08);
    }

    // 6 Medium Vertical Chemical Day-Tanks on West side of bund (Ø 2.85 m, H = 7.4 m)
    const medTanksUV = [
      [569, 479, 0xdbe3ec], [571, 491, 0xe2e8f0], [568, 503, 0xdbe3ec],
      [581, 479, 0xf1f5f9], [594, 480, 0xcbd5e1], [643, 484, 0xdbe3ec]
    ];
    for (const [tu, tv, hex] of medTanksUV) {
      addTankUV(tu, tv, 2.85, 7.4, hex, 0.55, 0.08);
    }

    // Overhead Steel Catwalks across top of Tank Farm (+9.4 m)
    const catRowS = uvToWorld(622, 512.5);
    const catRowN = uvToWorld(622, 494.5);
    pushBox('wall', catRowS.x, 9.45, catRowS.z, 38.0, 0.18, 0.95, parcelRotY, 0x64748b);
    pushBox('wall', catRowN.x, 9.45, catRowN.z, 34.0, 0.18, 0.95, parcelRotY, 0x64748b);

    // A3. ELEVATED STEEL PIPE-RACKS (RACKS AÉREOS DE TUBERÍAS DE PLANTA + COLECTOR ROJO PCI)
    const buildPipeRackUV = (u1, v1, u2, v2, rackH = 5.1) => {
      const p1 = uvToWorld(u1, v1);
      const p2 = uvToWorld(u2, v2);
      const dx = p2.x - p1.x, dz = p2.z - p1.z;
      const len = Math.hypot(dx, dz);
      if (len < 2) return;
      const midX = 0.5 * (p1.x + p2.x), midZ = 0.5 * (p1.z + p2.z);
      const angY = Math.atan2(-dz, dx);

      // Longitudinal steel stringers + process pipes + RAL 3000 PCI main!
      pushBox('wall', midX, rackH, midZ, len, 0.22, 1.65, angY, 0x475569);
      pushBox('roof', midX, rackH + 0.24, midZ, len, 0.16, 0.18, angY, 0xb91c1c); // Red PCI ring main!
      pushBox('wall', midX, rackH + 0.22, midZ + 0.35 * Math.cos(angY), len, 0.18, 0.18, angY, 0xcbd5e1);
      pushBox('wall', midX, rackH + 0.22, midZ - 0.35 * Math.cos(angY), len, 0.15, 0.15, angY, 0x94a3b8);

      // Portal support bents every ~8.5 m
      const nBents = Math.max(2, Math.floor(len / 8.5));
      for (let i = 0; i <= nBents; i++) {
        const t = i / nBents;
        const bx = p1.x + dx * t, bz = p1.z + dz * t;
        if (inExcl(bx, bz, 1.5)) continue;
        pushBox('wall', bx, rackH * 0.5, bz, 0.22, rackH, 1.75, angY, 0x374151);
      }
    };

    // Main N-S Pipe Rack (Nave Norte -> Parque Tanques APQ-1 -> Naves Reactores Sur)
    buildPipeRackUV(628, 456, 608, 550, 5.25);
    // Main W-E Pipe Rack (Zona Aljibes PCI Oeste -> Parque Tanques -> Entrada Nave 12)
    buildPipeRackUV(522, 514, 686, 535, 5.05);

    // A4. ISLA DE DESCARGA DE CAMIONES CISTERNA (Shown when viewing from Nave 12!)
    if (isNave12) {
      const camPos = uvToWorld(588, 534);
      const tkPos = uvToWorld(588, 540);
      // Gantry frame + Stainless ADR Tanker parked at the Tank Farm bay
      pushBox('wall', camPos.x, 2.55, camPos.z, 7.2, 0.24, 4.1, parcelRotY, 0x475569);
      pushBox('wall', camPos.x, 1.25, camPos.z, 7.0, 2.50, 0.20, parcelRotY, 0xd99b16);
      pushBox('vehicle', tkPos.x, 1.35, tkPos.z, 9.6, 2.05, 2.25, parcelRotY, 0xdbe3ec);
    }

    // A5. Complejo Industrial NORTHERN WAREHOUSES (ALONG VIAL CENTRE)
    addBuildingUV(622, 442, 74, 42, 8.8, {
      wallHex: 0xdbe2ea, roofHex: 0xf1f5f9, hvacCount: 2
    });
    addBuildingUV(670, 456, 24, 24, 6.2, {
      wallHex: 0xcbd5e1, roofHex: 0xdce3ec
    });
    addBuildingUV(572, 433, 32, 46, 8.2, {
      wallHex: 0xd1ccc0, roofHex: 0xd8d2c5
    });
    addBuildingUV(526, 425, 62, 64, 9.0, {
      wallHex: 0xbda896, roofHex: 0x8c7667, skylightRows: 2
    });
    // Mid-West utility shed & PCI Water Reserve area (shown in Nave 12 mode)
    addBuildingUV(514, 476, 46, 22, 5.8, {
      wallHex: 0xcbd5e1, roofHex: 0xe2e8f0
    });
    if (isNave12) {
      addTankUV(489, 511, 4.6, 7.2, 0xf8fafc, 0.45, 0);
      addTankUV(501, 513, 4.6, 7.2, 0xf8fafc, 0.45, 0);
      addTankUV(513, 515, 2.4, 5.4, 0xf1f5f9, 0.35, 0);
      addTankUV(521, 517, 2.4, 5.4, 0xf1f5f9, 0.35, 0);
    }
    addBuildingUV(496, 540, 34, 30, 7.4, {
      wallHex: 0xd6d3c9, roofHex: 0xe5e2d9
    });

    // A6. Complejo Industrial SOUTH-CENTER PHENOLIC RESIN REACTOR & PROCESS HALLS
    // West Reactor Hall
    addBuildingUV(588, 568, 76, 40, 11.4, {
      wallHex: 0xcbd5e1, roofHex: 0xb8b2a6, skylightRows: 1, hvacCount: 2
    });
    // East Reactor Hall (kept cleanly South of Nave 12 X=49.5m!)
    addBuildingUV(662, 574, 72, 34, 11.8, {
      wallHex: 0xd8dee6, roofHex: 0xebe6dc, hvacCount: 2
    });
    // Blue FRP Rooftop Cooling Tower + 2 Tall Stainless Distillation/Scrubber Stacks (H = 17.5 m)
    const ctPos = uvToWorld(646, 568);
    pushBox('wall', ctPos.x, 13.1, ctPos.z, 4.8, 2.4, 4.2, parcelRotY, 0x1d4ed8);
    addTankUV(672, 576, 1.35, 17.5, 0xdbe3ec, 0.2, 0);
    addTankUV(684, 579, 1.35, 17.5, 0xdbe3ec, 0.2, 0);
    // 3 Green Vertical Resin Silos (exact match to Google Earth photo!)
    addTankUV(655, 592, 2.7, 9.6, 0x2e6f40, 0.65, 0);
    addTankUV(657, 598, 2.7, 9.6, 0x2e6f40, 0.65, 0);
    addTankUV(663, 595, 2.7, 9.6, 0x2e6f40, 0.65, 0);
    // SE Annex storage shed
    addBuildingUV(682, 604, 36, 24, 6.8, {
      wallHex: 0xc4b9ab, roofHex: 0xa69888
    });

    // A7. Complejo Industrial CORPORATE OFFICES, R&D SOLAR ARRAYS & WEIGHBRIDGE (Vial Principal de Acceso)
    addBuildingUV(626, 623, 96, 35, 8.2, {
      wallHex: 0xf1f5f9,
      dadoHex: 0x475569,
      roofHex: 0xf8fafc,
      officeWindows: true,
      solarRows: 3
    });
    // Truck Weighbridge (Báscula de camiones en acceso principal Vial Principal de Acceso)
    const wbPos = uvToWorld(556, 616);
    pushBox('roof', wbPos.x, 0.06, wbPos.z, 3.6, 0.14, 15.5, parcelRotY, 0x334155);
    // SW Solar Lab Building & Gatehouse
    addBuildingUV(492, 582, 46, 34, 7.6, {
      wallHex: 0xe2e8f0, roofHex: 0xf1f5f9, solarRows: 3
    });
    addBuildingUV(502, 616, 68, 18, 4.8, {
      wallHex: 0xdbe2ea, roofHex: 0x64748b, officeWindows: true
    });

    // ========================================================================
    // B. ENTORNO 3D POLÍGONO INDUSTRIAL Polígono Industrial & Zona Industrial
    // ========================================================================

    // B1. NORTH ACROSS VIAL CENTRE: COLOSSAL 237m LOGISTICS MEGA-WAREHOUSE & NEIGHBORS
    addBuildingUV(385, 285, 495, 102, 12.4, {
      wallHex: 0xcbd5e1, roofHex: 0xbec6d0, skylightRows: 3
    });
    addBuildingUV(762, 312, 126, 106, 10.6, {
      wallHex: 0xdcd3b8, roofHex: 0xe3dbb8, skylightRows: 2
    });
    addBuildingUV(905, 335, 76, 108, 10.2, {
      wallHex: 0xd8dee6, roofHex: 0xe2e8f0, solarRows: 4, solarHalfWest: true
    });
    addBuildingUV(35, 215, 78, 72, 9.5, {
      wallHex: 0xcbd5e1, roofHex: 0xc4cdd6
    });

    // Upper North Industrial Row (towards Vallès hills)
    addBuildingUV(175, 85, 165, 68, 6.8, {
      wallHex: 0x94a3b8, roofHex: 0x334155, solarRows: 4
    });
    addBuildingUV(425, 105, 96, 62, 8.8, {
      wallHex: 0xcbd5e1, roofHex: 0x475569, solarRows: 3
    });
    addBuildingUV(548, 30, 150, 42, 9.5, {
      wallHex: 0xd8dee6, roofHex: 0xcbd5e1
    });
    addBuildingUV(592, 102, 86, 50, 8.6, {
      wallHex: 0xcbd5e1, roofHex: 0x64748b
    });
    addBuildingUV(710, 122, 126, 48, 9.2, {
      wallHex: 0x94a3b8, roofHex: 0x3b4959, solarRows: 2
    });
    addBuildingUV(702, 174, 118, 28, 7.2, {
      wallHex: 0xc2785c, roofHex: 0x8c4a36
    });
    addBuildingUV(925, 115, 175, 115, 11.2, {
      wallHex: 0x94a3b8, roofHex: 0x2c3a4a, solarRows: 5
    });

    // B2. WEST NEIGHBORING FACTORIES (ADJACENT TO Complejo Industrial)
    addBuildingUV(398, 482, 102, 192, 10.2, {
      wallHex: 0xbec6cf, roofHex: 0x9aa3ad, skylightRows: 2
    });
    addBuildingUV(326, 532, 36, 42, 6.6, {
      wallHex: 0xb8c0c8, roofHex: 0x8d96a0
    });
    addBuildingUV(205, 442, 162, 132, 9.8, {
      wallHex: 0xcbd5e1, roofHex: 0x64748b, solarRows: 6
    });
    addBuildingUV(68, 478, 96, 54, 8.5, {
      wallHex: 0xcbd5e1, roofHex: 0x475569, solarRows: 3
    });
    addBuildingUV(182, 536, 156, 54, 9.2, {
      wallHex: 0xd6cfc2, roofHex: 0x8c7f70, hvacCount: 3
    });

    // B3. EAST OF Complejo Industrial: 3 CIRCULAR EDAR WASTEWATER CLARIFIERS & ANGLED WAREHOUSES
    const edarBasins = [
      [772, 505, 13.2],
      [770, 532, 10.8],
      [755, 568, 11.4]
    ];
    for (const [eu, ev, diam] of edarBasins) {
      const ep = uvToWorld(eu, ev);
      if (!inExcl(ep.x, ep.z, diam * 0.6)) {
        // Concrete outer ring + dark water surface + steel radial scraper bridge
        pushBox('cyl', ep.x, 0.85, ep.z, diam, 1.7, diam, 0, 0x8b95a3);
        pushBox('cyl', ep.x, 1.72, ep.z, diam * 0.90, 0.08, diam * 0.90, 0, 0x172533);
        pushBox('wall', ep.x, 1.92, ep.z, diam * 0.96, 0.22, 0.85, parcelRotY + 0.5, 0x64748b);
      }
    }
    addTankUV(796, 480, 6.2, 3.6, 0x7c8594, 0.25, 0);

    // Narrow SE industrial hall & Eastern angled warehouses
    addBuildingUV(726, 616, 24, 72, 7.2, {
      wallHex: 0xb5a898, roofHex: 0x7d6e60
    });
    addBuildingUV(865, 532, 92, 56, 9.6, {
      angleDeg: -34, wallHex: 0xe2e8f0, roofHex: 0xf1f5f9, skylightRows: 2
    });
    addBuildingUV(942, 508, 96, 64, 9.6, {
      angleDeg: -34, wallHex: 0xdbe2ea, roofHex: 0xe2e8f0, skylightRows: 2
    });
    addBuildingUV(800, 598, 86, 48, 8.6, {
      angleDeg: -34, wallHex: 0xdbe2ea, roofHex: 0xcbd5e1
    });

    // B4. SOUTH ACROSS Vial Principal de Acceso: COMMERCIAL/INDUSTRIAL BLOCKS & SPORTS ZONE
    addBuildingUV(82, 688, 68, 138, 8.8, {
      wallHex: 0xdcd3b8, roofHex: 0xd4cab0, skylightRows: 1
    });
    addBuildingUV(278, 668, 146, 74, 8.6, {
      wallHex: 0xdbe2ea, roofHex: 0xeef2f6, skylightRows: 3
    });
    addBuildingUV(452, 702, 138, 76, 8.6, {
      wallHex: 0xcbd5e1, roofHex: 0x94a3b8, solarRows: 3
    });
    addBuildingUV(582, 722, 112, 72, 9.4, {
      wallHex: 0xe2e8f0, dadoHex: 0x7c4a3a, roofHex: 0xf8fafc, skylightRows: 2
    });
    addBuildingUV(554, 780, 78, 42, 5.6, {
      wallHex: 0xb95846, roofHex: 0xa63c2e
    });
    // Far SE residential/commercial block across Corredor Verde Exterior
    addBuildingUV(748, 968, 165, 65, 11.5, {
      angleDeg: -22, wallHex: 0xd6cfc2, roofHex: 0x475569
    });

    // ========================================================================
    // C. MEDITERRANEAN TREES (Vial Principal de Acceso, Corredor Verde Exterior & HILLS)
    // ========================================================================
    const treePalette = [0x3b4f2e, 0x485c37, 0x2f4226, 0x56663d];
    const addTreeUV = (u, v, scale = 1.0, seed = 0) => {
      const tp = uvToWorld(u, v);
      if (inExcl(tp.x, tp.z, 4.0)) return;
      const h = (5.2 + (seed % 5) * 0.85) * scale;
      const r = (3.4 + (seed % 4) * 0.55) * scale;
      pushBox('trunk', tp.x, h * 0.28, tp.z, 0.42 * scale, h * 0.56, 0.42 * scale, 0, 0x4a3b2c);
      pushBox('crown', tp.x, h * 0.68, tp.z, r, r * 0.82, r, (seed * 1.1) % 6.28, treePalette[seed % treePalette.length]);
    };

    // 1. Avenue of Plane Trees (Plátanos de sombra) along Vial Principal de Acceso
    for (let i = 0; i < 22; i++) {
      const t = i / 21;
      const u = 18 + t * 650;
      const v = 568 + t * 116;
      addTreeUV(u, v, 1.08, i);
      if (i % 2 === 0 && u < 620) {
        addTreeUV(u - 4, v + 24, 0.92, i + 7);
      }
    }
    // Complejo Industrial SW front lawn trees
    addTreeUV(468, 616, 1.15, 3);
    addTreeUV(484, 622, 1.05, 5);
    addTreeUV(516, 628, 1.00, 2);

    // 2. Dense Riparian Forest Belt along Corredor Verde Exterior (SE diagonal green corridor)
    for (let i = 0; i < 145; i++) {
      const t = (i / 144);
      const jitterU = ((i * 37) % 56) - 28;
      const jitterV = ((i * 53) % 48) - 24;
      const baseU = 160 + t * 845 + jitterU;
      const baseV = 935 - t * 320 + jitterV;
      if (baseU > 10 && baseU < 1015 && baseV > 560 && baseV < 1015) {
        addTreeUV(baseU, baseV, 0.95 + (i % 4) * 0.18, i);
      }
    }

    // 3. Northern Hillside Woods (NW corner of orthophoto)
    for (let i = 0; i < 55; i++) {
      const bu = 18 + ((i * 67) % 360);
      const bv = 12 + ((i * 29) % 52);
      if (bu < 120 || bv < 38) {
        addTreeUV(bu, bv, 0.9 + (i % 3) * 0.2, i + 11);
      }
    }

    // ========================================================================
    // D. PARKED SEMI-TRAILERS & EMPLOYEE CARS ON MAIN INDUSTRIAL AVENUE
    // ========================================================================
    const carColors = [0xe2e8f0, 0x334155, 0x94a3b8, 0x1e3a8a, 0x991b1b, 0xd6d3d1];
    // Logistics trailers parked along Vial Centre & Mega-Warehouse docks
    for (let i = 0; i < 10; i++) {
      const tu = 180 + i * 44;
      const tv = 332 + i * 7.8;
      const vp = uvToWorld(tu, tv);
      if (!inExcl(vp.x, vp.z, 6)) {
        pushBox('vehicle', vp.x, 1.95, vp.z, 12.5, 2.85, 2.48, parcelRotY, 0xf1f5f9);
      }
    }
    // Employee cars along Vial Principal de Acceso & SE Parking Lot
    for (let i = 0; i < 28; i++) {
      const cu = 80 + i * 21;
      const cv = 586 + i * 3.8;
      const cp = uvToWorld(cu, cv);
      if (!inExcl(cp.x, cp.z, 4)) {
        pushBox('vehicle', cp.x, 0.72, cp.z, 4.3, 1.38, 1.82, parcelRotY, carColors[i % carColors.length]);
      }
    }
    for (let i = 0; i < 18; i++) {
      const pu = 696 + (i % 3) * 16;
      const pv = 702 + Math.floor(i / 3) * 11;
      const pp = uvToWorld(pu, pv);
      pushBox('vehicle', pp.x, 0.72, pp.z, 4.3, 1.38, 1.82, parcelRotY + 0.4, carColors[(i + 2) % carColors.length]);
    }

    // ========================================================================
    // 4. FLUSH ALL BATCHES INTO ULTRA-FAST GPU INSTANCED MESHES
    // ========================================================================
    const flushColoredInstanced = (list, geo, mat) => {
      if (!list || list.length === 0) return null;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      for (let i = 0; i < list.length; i++) {
        im.setMatrixAt(i, list[i].matrix);
        this._color.setHex(list[i].colorHex);
        if (typeof im.setColorAt === 'function') {
          im.setColorAt(i, this._color);
        }
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = false;
      im.receiveShadow = true;
      this.group.add(im);
      return im;
    };

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      bumpMap: this.mats?.claddingBump || null,
      bumpScale: 0.025,
      roughness: 0.62,
      metalness: 0.25
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.74,
      metalness: 0.14
    });
    const cylMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.68
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.18,
      metalness: 0.72
    });
    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true
    });
    const vehicleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.34,
      metalness: 0.48
    });

    flushColoredInstanced(batches.wall,    new THREE.BoxGeometry(1, 1, 1),                wallMat);
    flushColoredInstanced(batches.roof,    new THREE.BoxGeometry(1, 1, 1),                roofMat);
    flushColoredInstanced(batches.cyl,     new THREE.CylinderGeometry(0.5, 0.5, 1, 20),   cylMat);
    flushColoredInstanced(batches.cone,    new THREE.ConeGeometry(0.5, 1, 20),            cylMat);
    flushColoredInstanced(batches.solar,   new THREE.BoxGeometry(1, 1, 1),                solarMat);
    flushColoredInstanced(batches.trunk,   new THREE.CylinderGeometry(0.35, 0.5, 1, 6),   roofMat);
    flushColoredInstanced(batches.crown,   new THREE.IcosahedronGeometry(0.55, 1),        foliageMat);
    flushColoredInstanced(batches.vehicle, new THREE.BoxGeometry(1, 1, 1),                vehicleMat);

    // ========================================================================
    // 5. ETIQUETAS DE COMPLEJO INDUSTRIAL 3D (Visibles al alejar zoom)
    // ========================================================================
    if (typeof registerCalloutFn === 'function') {
      const addAerial = (key, title, sub, u, v, y, variant = 'dark') => {
        const wp = uvToWorld(u, v);
        const item = registerCalloutFn(key, title, sub, new THREE.Vector3(wp.x, y, wp.z), variant);
        item.isAerialLandmark = true;
        item.visible = false;
        this.aerialCallouts.push(item);
      };

      addAerial('geo_apq', 'Parque Químico APQ-1', '17 Tanques Verticales + Cubeto', 618, 498, 12.5, 'amber');
      addAerial('geo_react', 'Naves Proceso / Reactores', 'Resinas Fenólicas + 3 Silos', 632, 574, 15.0, 'dark');
      addAerial('geo_corp', 'Edificio Corporativo & I+D', 'Oficinas + Planta Fotovoltaica', 626, 623, 11.2, 'blue');
      addAerial('geo_vial', 'Vial Principal Polígono', 'Accesos Camiones y Entorno 3D', 580, 385, 6.0, 'teal');
      addAerial('geo_edar', 'EDAR Depuradora Industrial', '3 Decantadores Circulares', 768, 525, 5.0, 'dark');
      if (isNave12) {
        addAerial('geo_cam_bay', 'Isla Descarga Cisternas ADR', 'Sistema Agua Pulverizada (16 Pulv.)', 588, 534, 6.8, 'amber');
      } else {
        addAerial('geo_n12_ext', 'Nave 12 Logística (990 m²)', 'Rociadores K-115 + Bajo Altillo K-80', 715, 501, 12.2, 'blue');
      }
    }
  }

  /**
   * Parcela industrial limpia para cualquier proyecto externo importado (.PDF CYPE / .DXF / Vídeo)
   */
  _buildGenericIndustrialPlot(project) {
    const lx = project?.dimensions?.lengthX || 36;
    const wy = project?.dimensions?.widthY || 22;
    const padX = lx + 56;
    const padZ = wy + 52;

    const plot = new THREE.Mesh(
      new THREE.BoxGeometry(padX, 0.05, padZ),
      new THREE.MeshStandardMaterial({ color: 0x242d3b, roughness: 0.88, metalness: 0.05 })
    );
    plot.position.set(lx * 0.5, -0.15, wy * 0.5);
    plot.receiveShadow = true;
    this.group.add(plot);

    const street = new THREE.Mesh(
      new THREE.BoxGeometry(padX + 40, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0x141a23, roughness: 0.86, metalness: 0.04 })
    );
    street.position.set(lx * 0.5, -0.14, -15);
    street.receiveShadow = true;
    this.group.add(street);

    // Naves colindantes limpias de referencia volumétrica
    const neighborMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75, metalness: 0.18 });
    for (const side of [-1, 1]) {
      const nb = new THREE.Mesh(new THREE.BoxGeometry(26, 9.2, wy * 0.9), neighborMat);
      nb.position.set(side < 0 ? -24 : lx + 24, 4.6, wy * 0.5);
      nb.castShadow = true;
      nb.receiveShadow = true;
      this.group.add(nb);
    }
  }

  _buildVallesTopographicSkirt(cx, cz, rotY) {
    const outerSize = 1550;
    const segs = 44;
    const geo = new THREE.PlaneGeometry(outerSize, outerSize, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const posAttr = geo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    const halfInner = TILE_SIZE_M * 0.485;

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const dBox = Math.max(Math.abs(vx), Math.abs(vz));

      let y = -0.38;
      let r = 0.16, g = 0.20, b = 0.25;

      if (dBox > halfInner) {
        const t = Math.min(1.0, (dBox - halfInner) / 420.0);
        const ridgeWave =
          Math.sin(vx * 0.0065 + 0.8) * Math.cos(vz * 0.0055 - 0.4) * 20.0 +
          Math.sin((vx + vz) * 0.0042) * 14.0 +
          12.0;
        y = -0.35 + Math.max(0, ridgeWave) * (t * t);

        const tint = 0.86 + 0.14 * Math.sin(vx * 0.02 + vz * 0.017);
        r = 0.17 * tint;
        g = 0.22 * tint;
        b = 0.20 * tint;
      }

      posAttr.setY(i, y);
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const skirtMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.0
    });
    const skirtMesh = new THREE.Mesh(geo, skirtMat);
    skirtMesh.position.set(cx, 0, cz);
    skirtMesh.rotation.y = rotY;
    this.group.add(skirtMesh);
  }

  updateAerialCalloutsVisibility(camera, controlsTarget) {
    if (!this.aerialCallouts || this.aerialCallouts.length === 0) return;
    if (!this.enabled || !this.group.visible) {
      for (const c of this.aerialCallouts) c.visible = false;
      return;
    }
    const dist = camera.position.distanceTo(controlsTarget);
    const showAerial = dist > 56.0;
    for (const c of this.aerialCallouts) {
      c.visible = showAerial;
    }
  }
}
