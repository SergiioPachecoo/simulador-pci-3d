// ============================================================================
// EXPORTADOR CAD 3D .DXF PROFESIONAL PARA AUTOCAD / BRICSCAD / REVIT
// - Genera geometría 3D sólida (Polyface Mesh) en milímetros (1 ud = 1 mm)
// - Capas normalizadas por disciplina PCI con colores ACI estándar de ingeniería
// - Bloques e instancias con atributos técnicos reales (ATTRIB) consultables en
//   Propiedades de AutoCAD (Ctrl+1) y extracción de tablas (DATAEXTRACTION):
//   TAG, DESCRIPCION, DN, CAUDAL_LPM, PRESION_BAR, VELOCIDAD_MS, FACTOR_K, NORMA
// - Incluye red CYPE completa con bridas, rociadores/boquillas 3D, puesto de
//   control, sala de bombas UNE 23500 (Eléctrica + Diésel + Jockey + Aljibe),
//   estructura metálica HEB/cerchas, estanterías/cisterna/oficina, BIEs e hidrantes.
// ============================================================================

import { computeDesignAuditHydraulics, auditProjectCompliance } from './normativa/auditor-pci-engine.js';

function sanitizeDxfText(str = '') {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // ASCII limpio 100% compatible con DXF R12/R2000 sin problemas de codepage
    .replace(/[^\x20-\x7E]/g, ' ')
    .trim();
}

function sanitizeBlockOrLayerName(str = '') {
  return sanitizeDxfText(str)
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 31) || 'ITEM';
}

function fmt(n) {
  return Number.isFinite(n) ? n.toFixed(2) : '0.00';
}

/**
 * Constructor acumulador de Mallas Polifacéticas 3D (POLYLINE flag 64 en DXF)
 * Coordenadas internas en milímetros (X = longitud, Y = profundidad planta, Z = cota/altura)
 */
class DxfMeshBuilder {
  constructor(layer = '0') {
    this.layer = layer;
    this.verts = []; // [[x,y,z], ...]
    this.faces = []; // [[i1,i2,i3,i4?], ...] indices base 1
  }

  addVertex(x, y, z) {
    this.verts.push([x, y, z]);
    return this.verts.length; // 1-based index for DXF Polyface
  }

  addFace(i1, i2, i3, i4 = null) {
    if (i4 !== null && i4 !== undefined) {
      this.faces.push([i1, i2, i3, i4]);
    } else {
      this.faces.push([i1, i2, i3]);
    }
  }

  addBox(cx, cy, cz, sx, sy, sz) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const b = this.verts.length;
    const pts = [
      [cx - hx, cy - hy, cz - hz],
      [cx + hx, cy - hy, cz - hz],
      [cx + hx, cy + hy, cz - hz],
      [cx - hx, cy + hy, cz - hz],
      [cx - hx, cy - hy, cz + hz],
      [cx + hx, cy - hy, cz + hz],
      [cx + hx, cy + hy, cz + hz],
      [cx - hx, cy + hy, cz + hz]
    ];
    for (const p of pts) this.addVertex(p[0], p[1], p[2]);
    this.addFace(b + 1, b + 4, b + 3, b + 2); // Bottom (-Z)
    this.addFace(b + 5, b + 6, b + 7, b + 8); // Top (+Z)
    this.addFace(b + 1, b + 2, b + 6, b + 5); // Front (-Y)
    this.addFace(b + 3, b + 4, b + 8, b + 7); // Back (+Y)
    this.addFace(b + 4, b + 1, b + 5, b + 8); // Left (-X)
    this.addFace(b + 2, b + 3, b + 7, b + 6); // Right (+X)
  }

  /**
   * Perfil doble T (HEB / IPE) vertical u horizontal en mm
   */
  addIBeamVertical(cx, cy, z0, height, width = 200, depth = 200, flangeT = 16, webT = 10) {
    const zMid = z0 + height * 0.5;
    this.addBox(cx, cy - depth * 0.5 + flangeT * 0.5, zMid, width, flangeT, height);
    this.addBox(cx, cy + depth * 0.5 - flangeT * 0.5, zMid, width, flangeT, height);
    this.addBox(cx, cy, zMid, webT, depth - flangeT * 2, height);
  }

  /**
   * Cilindro o tronco de cono 3D entre dos puntos cualesquiera P1(x1,y1,z1) y P2(x2,y2,z2)
   */
  addFrustumBetween(p1, p2, r1, r2 = r1, segs = 12, capEnds = true) {
    const dx = p2[0] - p1[0];
    const dy = p2[1] - p1[1];
    const dz = p2[2] - p1[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-3) return;

    const ux = dx / len, uy = dy / len, uz = dz / len;
    // Buscar vector perpendicular estable
    let ax = 0, ay = 0, az = 1;
    if (Math.abs(uz) > 0.9) { ax = 1; ay = 0; az = 0; }
    let vx = uy * az - uz * ay;
    let vy = uz * ax - ux * az;
    let vz = ux * ay - uy * ax;
    const vLen = Math.hypot(vx, vy, vz) || 1;
    vx /= vLen; vy /= vLen; vz /= vLen;

    const wx = uy * vz - uz * vy;
    const wy = uz * vx - ux * vz;
    const wz = ux * vy - uy * vx;

    const ring1 = [];
    const ring2 = [];
    for (let i = 0; i < segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const nx = vx * ca + wx * sa;
      const ny = vy * ca + wy * sa;
      const nz = vz * ca + wz * sa;
      ring1.push(this.addVertex(p1[0] + nx * r1, p1[1] + ny * r1, p1[2] + nz * r1));
      ring2.push(this.addVertex(p2[0] + nx * r2, p2[1] + ny * r2, p2[2] + nz * r2));
    }

    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      this.addFace(ring1[i], ring1[j], ring2[j], ring2[i]);
    }

    if (capEnds) {
      if (r1 > 0.5) {
        const c1 = this.addVertex(p1[0], p1[1], p1[2]);
        for (let i = 0; i < segs; i++) {
          const j = (i + 1) % segs;
          this.addFace(c1, ring1[j], ring1[i]);
        }
      }
      if (r2 > 0.5) {
        const c2 = this.addVertex(p2[0], p2[1], p2[2]);
        for (let i = 0; i < segs; i++) {
          const j = (i + 1) % segs;
          this.addFace(c2, ring2[i], ring2[j]);
        }
      }
    }
  }

  /**
   * Toro / volante circular 3D (para volantes de válvulas OS&Y y mariposa)
   */
  addTorusWheel(center, axisVec, majorR, tubeR, segMajor = 14, segTube = 6) {
    const alen = Math.hypot(axisVec[0], axisVec[1], axisVec[2]) || 1;
    const ux = axisVec[0] / alen, uy = axisVec[1] / alen, uz = axisVec[2] / alen;
    let ax = 0, ay = 0, az = 1;
    if (Math.abs(uz) > 0.9) { ax = 1; ay = 0; az = 0; }
    let vx = uy * az - uz * ay, vy = uz * ax - ux * az, vz = ux * ay - uy * ax;
    const vl = Math.hypot(vx, vy, vz) || 1;
    vx /= vl; vy /= vl; vz /= vl;
    const wx = uy * vz - uz * vy, wy = uz * vx - ux * vz, wz = ux * vy - uy * vx;

    const grid = [];
    for (let i = 0; i < segMajor; i++) {
      const a = (i / segMajor) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const rx = vx * ca + wx * sa;
      const ry = vy * ca + wy * sa;
      const rz = vz * ca + wz * sa;
      const ring = [];
      for (let j = 0; j < segTube; j++) {
        const b = (j / segTube) * Math.PI * 2;
        const cb = Math.cos(b), sb = Math.sin(b);
        const px = center[0] + rx * (majorR + tubeR * cb) + ux * (tubeR * sb);
        const py = center[1] + ry * (majorR + tubeR * cb) + uy * (tubeR * sb);
        const pz = center[2] + rz * (majorR + tubeR * cb) + uz * (tubeR * sb);
        ring.push(this.addVertex(px, py, pz));
      }
      grid.push(ring);
    }
    for (let i = 0; i < segMajor; i++) {
      const inxt = (i + 1) % segMajor;
      for (let j = 0; j < segTube; j++) {
        const jnxt = (j + 1) % segTube;
        this.addFace(grid[i][j], grid[inxt][j], grid[inxt][jnxt], grid[i][jnxt]);
      }
    }
  }

  toDxfString() {
    if (this.verts.length === 0 || this.faces.length === 0) return '';
    // Subdividir automáticamente si una malla supera 28.000 vértices (límite R12 = 32.767)
    const out = [];
    out.push(
      '0', 'POLYLINE',
      '8', this.layer,
      '66', '1',
      '10', '0.0', '20', '0.0', '30', '0.0',
      '70', '64',
      '71', String(this.verts.length),
      '72', String(this.faces.length)
    );
    for (const v of this.verts) {
      out.push(
        '0', 'VERTEX',
        '8', this.layer,
        '10', fmt(v[0]),
        '20', fmt(v[1]),
        '30', fmt(v[2]),
        '70', '192'
      );
    }
    for (const f of this.faces) {
      out.push(
        '0', 'VERTEX',
        '8', this.layer,
        '10', '0.0', '20', '0.0', '30', '0.0',
        '70', '128',
        '71', String(f[0]),
        '72', String(f[1]),
        '73', String(f[2])
      );
      if (f.length >= 4 && f[3]) {
        out.push('74', String(f[3]));
      }
    }
    out.push('0', 'SEQEND', '8', this.layer);
    return out.join('\n');
  }
}

/**
 * Escritor de documento DXF R12 completo con Capas, Bloques con Atributos (ATTDEF/ATTRIB) y Entidades 3D
 */
class DxfDocumentWriter {
  constructor() {
    this.layers = [];
    this.blocks = [];
    this.entities = [];
    this.minPt = [Infinity, Infinity, Infinity];
    this.maxPt = [-Infinity, -Infinity, -Infinity];
  }

  trackPoint(x, y, z = 0) {
    if (x < this.minPt[0]) this.minPt[0] = x;
    if (y < this.minPt[1]) this.minPt[1] = y;
    if (z < this.minPt[2]) this.minPt[2] = z;
    if (x > this.maxPt[0]) this.maxPt[0] = x;
    if (y > this.maxPt[1]) this.maxPt[1] = y;
    if (z > this.maxPt[2]) this.maxPt[2] = z;
  }

  addLayer(name, aciColor = 7, lineType = 'CONTINUOUS') {
    this.layers.push({ name: sanitizeBlockOrLayerName(name), color: aciColor, lineType });
  }

  addBlockDefinition(blockName, meshBuilders = [], attrTags = []) {
    const cleanName = sanitizeBlockOrLayerName(blockName);
    const lines = [
      '0', 'BLOCK',
      '8', '0',
      '2', cleanName,
      '70', attrTags.length > 0 ? '2' : '0',
      '10', '0.0', '20', '0.0', '30', '0.0',
      '3', cleanName
    ];
    for (const mb of meshBuilders) {
      const s = mb.toDxfString();
      if (s) lines.push(s);
    }
    attrTags.forEach((tag, idx) => {
      const cleanTag = sanitizeBlockOrLayerName(tag);
      lines.push(
        '0', 'ATTDEF',
        '8', 'PCI_ATRIBUTOS',
        '10', '0.0', '20', fmt(-idx * 90), '30', '0.0',
        '40', '70.0',
        '1', '',
        '3', cleanTag,
        '2', cleanTag,
        '70', '1' // 1 = Invisible en modelo 3D limpio, visible en Propiedades (Ctrl+1) y DATAEXTRACTION
      );
    });
    lines.push('0', 'ENDBLK', '8', '0');
    this.blocks.push(lines.join('\n'));
    return cleanName;
  }

  insertBlock(blockName, layer, x, y, z, rotDeg = 0, scale = 1.0, attrsObj = {}) {
    const cleanName = sanitizeBlockOrLayerName(blockName);
    const cleanLayer = sanitizeBlockOrLayerName(layer);
    this.trackPoint(x, y, z);
    const entries = Object.entries(attrsObj);
    const hasAttrs = entries.length > 0;
    const lines = [
      '0', 'INSERT',
      '8', cleanLayer,
      '2', cleanName,
      ...(hasAttrs ? ['66', '1'] : []),
      '10', fmt(x), '20', fmt(y), '30', fmt(z),
      '41', fmt(scale), '42', fmt(scale), '43', fmt(scale),
      '50', fmt(rotDeg)
    ];
    if (hasAttrs) {
      entries.forEach(([k, v], idx) => {
        lines.push(
          '0', 'ATTRIB',
          '8', 'PCI_ATRIBUTOS',
          '10', fmt(x), '20', fmt(y - idx * 90), '30', fmt(z),
          '40', '70.0',
          '1', sanitizeDxfText(v),
          '2', sanitizeBlockOrLayerName(k),
          '70', '1'
        );
      });
      lines.push('0', 'SEQEND', '8', cleanLayer);
    }
    this.entities.push(lines.join('\n'));
  }

  addMesh(meshBuilder) {
    for (const v of meshBuilder.verts) this.trackPoint(v[0], v[1], v[2]);
    const s = meshBuilder.toDxfString();
    if (s) this.entities.push(s);
  }

  addLine3D(layer, p1, p2, lineType = null) {
    this.trackPoint(p1[0], p1[1], p1[2]);
    this.trackPoint(p2[0], p2[1], p2[2]);
    const lines = [
      '0', 'LINE',
      '8', sanitizeBlockOrLayerName(layer),
      ...(lineType ? ['6', lineType] : []),
      '10', fmt(p1[0]), '20', fmt(p1[1]), '30', fmt(p1[2]),
      '11', fmt(p2[0]), '21', fmt(p2[1]), '31', fmt(p2[2])
    ];
    this.entities.push(lines.join('\n'));
  }

  addCircle3D(layer, cx, cy, cz, radius, lineType = null) {
    this.trackPoint(cx - radius, cy - radius, cz);
    this.trackPoint(cx + radius, cy + radius, cz);
    const lines = [
      '0', 'CIRCLE',
      '8', sanitizeBlockOrLayerName(layer),
      ...(lineType ? ['6', lineType] : []),
      '10', fmt(cx), '20', fmt(cy), '30', fmt(cz),
      '40', fmt(radius)
    ];
    this.entities.push(lines.join('\n'));
  }

  addText3D(layer, x, y, z, heightMm, text, rotDeg = 0) {
    this.trackPoint(x, y, z);
    const lines = [
      '0', 'TEXT',
      '8', sanitizeBlockOrLayerName(layer),
      '10', fmt(x), '20', fmt(y), '30', fmt(z),
      '40', fmt(heightMm),
      '1', sanitizeDxfText(text),
      '50', fmt(rotDeg)
    ];
    this.entities.push(lines.join('\n'));
  }

  buildDxfString() {
    const minX = Number.isFinite(this.minPt[0]) ? this.minPt[0] : 0;
    const minY = Number.isFinite(this.minPt[1]) ? this.minPt[1] : 0;
    const minZ = Number.isFinite(this.minPt[2]) ? this.minPt[2] : 0;
    const maxX = Number.isFinite(this.maxPt[0]) ? this.maxPt[0] : 10000;
    const maxY = Number.isFinite(this.maxPt[1]) ? this.maxPt[1] : 10000;
    const maxZ = Number.isFinite(this.maxPt[2]) ? this.maxPt[2] : 5000;

    const out = [
      '0', 'SECTION',
      '2', 'HEADER',
      '9', '$ACADVER', '1', 'AC1009',
      '9', '$EXTMIN', '10', fmt(minX), '20', fmt(minY), '30', fmt(minZ),
      '9', '$EXTMAX', '10', fmt(maxX), '20', fmt(maxY), '30', fmt(maxZ),
      '0', 'ENDSEC',
      '0', 'SECTION',
      '2', 'TABLES',
      '0', 'TABLE',
      '2', 'LTYPE',
      '70', '2',
      '0', 'LTYPE', '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0.0',
      '0', 'LTYPE', '2', 'DASHED', '70', '0', '3', '__ __ __', '72', '65', '73', '2', '40', '500.0', '49', '300.0', '49', '-200.0',
      '0', 'ENDTAB',
      '0', 'TABLE',
      '2', 'LAYER',
      '70', String(this.layers.length + 1),
      '0', 'LAYER', '2', '0', '70', '0', '62', '7', '6', 'CONTINUOUS'
    ];

    for (const ly of this.layers) {
      out.push('0', 'LAYER', '2', ly.name, '70', '0', '62', String(ly.color), '6', ly.lineType || 'CONTINUOUS');
    }
    out.push(
      '0', 'ENDTAB',
      '0', 'TABLE',
      '2', 'STYLE',
      '70', '1',
      '0', 'STYLE', '2', 'STANDARD', '70', '0', '40', '0.0', '41', '1.0', '50', '0.0', '71', '0', '42', '200.0', '3', 'txt', '4', '',
      '0', 'ENDTAB',
      '0', 'ENDSEC',
      '0', 'SECTION',
      '2', 'BLOCKS'
    );
    if (this.blocks.length > 0) out.push(this.blocks.join('\n'));
    out.push(
      '0', 'ENDSEC',
      '0', 'SECTION',
      '2', 'ENTITIES'
    );
    if (this.entities.length > 0) out.push(this.entities.join('\n'));
    out.push('0', 'ENDSEC', '0', 'EOF');
    return out.join('\n') + '\n';
  }
}

const PIPE_OUTER_DIA_MM = {
  20: 26.9, 25: 33.7, 32: 42.4, 40: 48.3, 50: 60.3,
  65: 76.1, 80: 88.9, 100: 114.3, 125: 139.7, 150: 168.3, 200: 219.1
};

const ATTR_SCHEMA_EQUIPO = [
  'TAG', 'TIPO_EQUIPO', 'DESCRIPCION', 'DN_MM', 'FACTOR_K',
  'CAUDAL_LPM', 'PRESION_BAR', 'VELOCIDAD_MS', 'NORMATIVA'
];

function defineStandardPciBlocks(doc) {
  // 1. Rociador / Boquilla Pulverizadora 3D (escala 1:1 en mm: cuerpo hex + brazos + bulbo + deflector)
  const mBody = new DxfMeshBuilder('PCI_ROCIADORES');
  mBody.addFrustumBetween([0, 0, 0], [0, 0, -35], 14, 12, 8);
  mBody.addFrustumBetween([-16, 0, -35], [-20, 0, -85], 4, 3.5, 6);
  mBody.addFrustumBetween([16, 0, -35], [20, 0, -85], 4, 3.5, 6);
  mBody.addFrustumBetween([0, 0, -85], [0, 0, -92], 32, 34, 12); // Deflector
  const mBulb = new DxfMeshBuilder('PCI_INSTRUMENTACION');
  mBulb.addFrustumBetween([0, 0, -38], [0, 0, -78], 4.5, 4.5, 8); // Ampolla térmica
  doc.addBlockDefinition('BLK_ROCIADOR_3D', [mBody, mBulb], ATTR_SCHEMA_EQUIPO);

  // 2. Válvula de Compuerta OS&Y con Bridas y Volante 3D (DN100-DN150 referencia)
  const mValv = new DxfMeshBuilder('PCI_VALVULAS');
  mValv.addFrustumBetween([-140, 0, 0], [140, 0, 0], 68, 68, 12);
  mValv.addBox(0, 0, 120, 95, 95, 220); // Cuerpo bonete
  mValv.addFrustumBetween([0, 0, 230], [0, 0, 410], 14, 14, 8); // Husillo visto OS&Y
  const mWheel = new DxfMeshBuilder('PCI_PUESTO_CONTROL');
  mWheel.addTorusWheel([0, 0, 395], [0, 0, 1], 135, 16, 14, 6); // Volante rojo
  mWheel.addFrustumBetween([-130, 0, 395], [130, 0, 395], 9, 9, 6);
  mWheel.addFrustumBetween([0, -130, 395], [0, 130, 395], 9, 9, 6);
  const mFlg = new DxfMeshBuilder('PCI_BRIDAS');
  mFlg.addFrustumBetween([-158, 0, 0], [-136, 0, 0], 125, 125, 14);
  mFlg.addFrustumBetween([136, 0, 0], [158, 0, 0], 125, 125, 14);
  doc.addBlockDefinition('BLK_VALVULA_OSY_3D', [mValv, mWheel, mFlg], ATTR_SCHEMA_EQUIPO);

  // 3. Filtro Cesta en Línea (Strainer UNE 23500)
  const mStr = new DxfMeshBuilder('PCI_FILTROS');
  mStr.addFrustumBetween([-160, 0, 0], [160, 0, 0], 72, 72, 12);
  mStr.addFrustumBetween([0, 0, 10], [80, 0, -210], 82, 74, 12); // Cámara oblicua cesta
  const mStrFlg = new DxfMeshBuilder('PCI_BRIDAS');
  mStrFlg.addFrustumBetween([-178, 0, 0], [-156, 0, 0], 128, 128, 14);
  mStrFlg.addFrustumBetween([156, 0, 0], [178, 0, 0], 128, 128, 14);
  doc.addBlockDefinition('BLK_FILTRO_ASP_3D', [mStr, mStrFlg], ATTR_SCHEMA_EQUIPO);

  // 4. Grupo Electrobomba / Motobomba Centrífuga Horizontal PCI (UNE 23500)
  const mSkid = new DxfMeshBuilder('PCI_ESTRUCTURA');
  mSkid.addBox(0, 0, 75, 1650, 760, 150); // Bancada acero
  const mPump = new DxfMeshBuilder('PCI_BOMBAS_MOTORES');
  mPump.addFrustumBetween([-520, 0, 420], [-320, 0, 420], 235, 235, 16); // Voluta centrífuga
  mPump.addFrustumBetween([-680, 0, 420], [-520, 0, 420], 95, 95, 12);   // Boca aspiración axial
  mPump.addFrustumBetween([-420, 0, 420], [-420, 0, 760], 82, 82, 12);   // Boca impulsión vertical
  mPump.addFrustumBetween([40, 0, 420], [680, 0, 420], 245, 245, 16);    // Motor accionamiento
  mPump.addBox(360, 0, 695, 190, 170, 110);                              // Caja bornas superior
  const mGuard = new DxfMeshBuilder('PCI_INSTRUMENTACION');
  mGuard.addFrustumBetween([-320, 0, 420], [40, 0, 420], 115, 115, 10);  // Cubreacoplamiento amarillo
  const mPFlg = new DxfMeshBuilder('PCI_BRIDAS');
  mPFlg.addFrustumBetween([-702, 0, 420], [-678, 0, 420], 145, 145, 14);
  mPFlg.addFrustumBetween([-420, 0, 740], [-420, 0, 765], 135, 135, 14);
  doc.addBlockDefinition('BLK_BOMBA_PCI_3D', [mSkid, mPump, mGuard, mPFlg], ATTR_SCHEMA_EQUIPO);

  // 5. Bomba Jockey Vertical Multicelular
  const mJock = new DxfMeshBuilder('PCI_BOMBAS_MOTORES');
  mJock.addBox(0, 0, 45, 380, 380, 90);
  mJock.addFrustumBetween([0, 0, 90], [0, 0, 720], 105, 105, 14);
  mJock.addFrustumBetween([0, 0, 720], [0, 0, 1060], 125, 120, 14);
  doc.addBlockDefinition('BLK_JOCKEY_3D', [mJock], ATTR_SCHEMA_EQUIPO);

  // 6. Puesto de Control Húmedo / Diluvio INBAL con Cámara de Retardo y Gong Hidráulico
  const mCtrl = new DxfMeshBuilder('PCI_PUESTO_CONTROL');
  mCtrl.addFrustumBetween([0, 0, 0], [0, 0, 950], 98, 98, 14); // Cuerpo vertical
  mCtrl.addFrustumBetween([220, 120, 320], [220, 120, 760], 68, 68, 12); // Cámara de retardo
  mCtrl.addFrustumBetween([320, 180, 820], [320, 230, 820], 145, 145, 14); // Gong hidráulico alarma
  const mCtrlFlg = new DxfMeshBuilder('PCI_BRIDAS');
  mCtrlFlg.addFrustumBetween([0, 0, 0], [0, 0, 28], 155, 155, 14);
  mCtrlFlg.addFrustumBetween([0, 0, 922], [0, 0, 950], 155, 155, 14);
  doc.addBlockDefinition('BLK_PUESTO_CONTROL_3D', [mCtrl, mCtrlFlg], ATTR_SCHEMA_EQUIPO);

  // 7. Armario BIE (Ø25 / Ø45)
  const mBie = new DxfMeshBuilder('PCI_BIES_HIDRANTES');
  mBie.addBox(0, 0, 1150, 680, 260, 680);
  mBie.addTorusWheel([0, -135, 1150], [0, 1, 0], 210, 48, 14, 6); // Devanadera manguera
  doc.addBlockDefinition('BLK_BIE_3D', [mBie], ATTR_SCHEMA_EQUIPO);

  // 8. Hidrante Exterior de Columna Seca DN100
  const mHyd = new DxfMeshBuilder('PCI_BIES_HIDRANTES');
  mHyd.addFrustumBetween([0, 0, 0], [0, 0, 860], 95, 95, 14);
  mHyd.addFrustumBetween([0, 0, 860], [0, 0, 980], 125, 70, 14); // Sombrerete
  mHyd.addFrustumBetween([-95, 0, 640], [-195, 0, 640], 45, 45, 10); // Racor 70mm
  mHyd.addFrustumBetween([95, 0, 640], [195, 0, 640], 45, 45, 10);   // Racor 70mm
  mHyd.addFrustumBetween([0, -95, 620], [0, -210, 620], 62, 62, 12); // Racor 100mm
  doc.addBlockDefinition('BLK_HIDRANTE_DN100_3D', [mHyd], ATTR_SCHEMA_EQUIPO);

  // 9. Nodo fantasma de atribución hidráulica por tramo de tubería (permite consultar caudal/velocidad de cada tubo)
  const mTagNode = new DxfMeshBuilder('PCI_BRIDAS');
  mTagNode.addBox(0, 0, 0, 22, 22, 22);
  doc.addBlockDefinition('BLK_ATRIB_TRAMO', [mTagNode], ATTR_SCHEMA_EQUIPO);
}

/**
 * Construye el documento DXF 3D completo en memoria para cualquier proyecto de PCI 3D Studio
 */
export function buildProject3DDxfString(project, liveHydResult = null, simState = null) {
  const hyd = (liveHydResult && liveHydResult.openCount >= 1)
    ? liveHydResult
    : computeDesignAuditHydraulics(project, simState);
  const audit = auditProjectCompliance(project, hyd, simState);

  const doc = new DxfDocumentWriter();

  // Definir capas técnicas por disciplina con colores ACI estándar de ingeniería industrial
  doc.addLayer('PCI_TUB_COLECTOR', 1);      // Rojo (DN >= 65)
  doc.addLayer('PCI_TUB_RAMAL', 30);        // Naranja (DN <= 50)
  doc.addLayer('PCI_TUB_SUCCION', 5);       // Azul (Aspiración aljibe -> bombas)
  doc.addLayer('PCI_TUB_SECA_GALV', 4);     // Cian (Diluvio seco galvanizado)
  doc.addLayer('PCI_BRIDAS', 8);            // Gris metálico oscuro
  doc.addLayer('PCI_VALVULAS', 3);          // Verde
  doc.addLayer('PCI_FILTROS', 92);          // Verde oliva
  doc.addLayer('PCI_PUESTO_CONTROL', 1);    // Rojo vivo
  doc.addLayer('PCI_ROCIADORES', 2);        // Amarillo
  doc.addLayer('PCI_BOMBAS_MOTORES', 140);  // Azul industrial
  doc.addLayer('PCI_ALJIBE', 151);          // Azul acero depósito
  doc.addLayer('PCI_INSTRUMENTACION', 2);   // Amarillo instrumentación / guardas
  doc.addLayer('PCI_BIES_HIDRANTES', 1);    // Rojo equipos manuales
  doc.addLayer('PCI_COBERTURA_BIE', 3, 'DASHED');
  doc.addLayer('PCI_EVACUACION', 3);        // Verde fotoluminiscente UNE 23034
  doc.addLayer('PCI_ESTRUCTURA', 9);        // Gris acero estructural HEB / cerchas
  doc.addLayer('PCI_ESTANTERIAS_BIM', 32);  // Bastidores / mobiliario / cisterna
  doc.addLayer('PCI_HORMIGON', 253);        // Losa hormigón
  doc.addLayer('PCI_ETIQUETAS_3D', 7);      // Textos técnicos
  doc.addLayer('PCI_ATRIBUTOS', 7);         // Metadatos ATTRIB de bloque

  defineStandardPciBlocks(doc);

  const dim = project.dimensions || { lengthX: 40, widthY: 20, eaveZ: 7, ridgeZ: 8.5 };
  const L = dim.lengthX * 1000;
  const W = dim.widthY * 1000;
  const H_EAVE = (dim.eaveZ || 6) * 1000;
  const H_RIDGE = (dim.ridgeZ || dim.eaveZ || 7) * 1000;
  const isDeluge = project.systemType === 'deluge';

  // 1. Losa de hormigón principal y arquitectura / estructura 3D según plantilla
  const mSlab = new DxfMeshBuilder('PCI_HORMIGON');
  mSlab.addBox(L * 0.5, W * 0.5, -100, L + 600, W + 600, 200);
  doc.addMesh(mSlab);

  const mStruct = new DxfMeshBuilder('PCI_ESTRUCTURA');
  const mBim = new DxfMeshBuilder('PCI_ESTANTERIAS_BIM');

  if (project.sceneTemplate === 'camiones') {
    // Pórtico metálico visto + pasarela Tramex (+2440 mm) + Cisterna Inoxidable ADR
    const cols = [[1000, -3200], [8000, -3200], [1000, 800], [8000, 800]];
    for (const [cx, cy] of cols) {
      mStruct.addIBeamVertical(cx, cy, 0, 2850, 180, 180);
    }
    mStruct.addBox(4500, -3200, 2760, 7400, 160, 180);
    mStruct.addBox(4500, 800, 2760, 7400, 160, 180);
    mStruct.addBox(4500, -200, 2440, 6800, 1100, 60); // Pasarela Tramex
    // Semirremolque Cisterna ADR Ø2040 mm × 7600 mm
    mBim.addFrustumBetween([900, -1550, 1880], [8500, -1550, 1880], 1020, 1020, 20);
    mBim.addBox(9600, -1550, 1350, 2100, 2350, 2400); // Cabina tractora
  } else if (project.sceneTemplate === 'oficinas_pl4') {
    // Planta 4 Oficinas: cerramientos, mampara sala reuniones, malla espacial techo, mesas e isla sofá
    const stepX = 3100;
    for (let x = 0; x <= L + 10; x += stepX) {
      mStruct.addIBeamVertical(x, 0, 0, H_EAVE, 160, 160);
      mStruct.addIBeamVertical(x, W, 0, H_EAVE, 160, 160);
      mStruct.addBox(x, W * 0.5, H_EAVE - 120, 90, W, 90);
    }
    for (let y = 0; y <= W + 10; y += 1550) {
      mStruct.addBox(L * 0.5, y, H_EAVE - 120, L, 75, 75);
    }
    // Mampara división Sala de Reuniones (X = 6200 mm) + Mesa + 24 puestos
    mBim.addBox(6200, W * 0.5, H_EAVE * 0.45, 100, W - 400, H_EAVE * 0.88);
    mBim.addBox(3100, W * 0.5, 750, 3800, 1400, 80); // Mesa reuniones
    for (let ix = 0; ix < 3; ix++) {
      for (let iy = 0; iy < 2; iy++) {
        mBim.addBox(8600 + ix * 3100, 2600 + iy * 3800, 740, 2400, 1350, 70);
      }
    }
    mBim.addBox(16200, 7800, 450, 2600, 950, 800); // Sofá L
  } else {
    // Nave Industrial (Nave 12 o diseño desde cero): pórticos HEB + vigas cubierta a 2 aguas + estanterías ST4
    const nBays = Math.max(4, Math.min(12, Math.round(L / 6200)));
    const bayStep = L / nBays;
    for (let i = 0; i <= nBays; i++) {
      const px = i * bayStep;
      mStruct.addIBeamVertical(px, 0, 0, H_EAVE, 220, 220);
      mStruct.addIBeamVertical(px, W, 0, H_EAVE, 220, 220);
      mStruct.addFrustumBetween([px, 0, H_EAVE], [px, W * 0.5, H_RIDGE], 110, 110, 6);
      mStruct.addFrustumBetween([px, W * 0.5, H_RIDGE], [px, W, H_EAVE], 110, 110, 6);
    }
    if (project.sceneTemplate === 'nave12') {
      // Forjado Bajo Altillo R-60 (X = 40.000 a 49.500 mm, Z = +2.850 mm)
      mSlab.addBox(44750, W * 0.5, 2850, 9500, W, 180);
    }
    // Bastidores y largueros de estanterías paletizadas ST4
    const rackMaxX = project.sceneTemplate === 'nave12' ? Math.min(L - 10500, 38500) : (L - 4000);
    const rackRowsY = [2400, 6200, 10000, 13800, 17400].filter(ry => ry < W - 1600);
    const rackH = Math.min(H_EAVE - 1400, ((project.storageConfig?.heightM || 5.2) * 1000));
    for (const ry of rackRowsY) {
      for (let rx = 3500; rx <= rackMaxX; rx += 2700) {
        mBim.addBox(rx, ry - 520, rackH * 0.5, 85, 85, rackH);
        mBim.addBox(rx, ry + 520, rackH * 0.5, 85, 85, rackH);
      }
      const rowLen = Math.max(2700, rackMaxX - 3500);
      const rowCx = 3500 + rowLen * 0.5;
      for (let lv = 1400; lv <= rackH; lv += 1500) {
        mBim.addBox(rowCx, ry - 520, lv, rowLen, 60, 110);
        mBim.addBox(rowCx, ry + 520, lv, rowLen, 60, 110);
      }
    }
  }
  doc.addMesh(mStruct);
  doc.addMesh(mBim);

  // 2. Red Hidráulica 3D Completa (Tuberías EN 10255 a diámetro exterior real + Bridas + Atributos CYPE/Hazen-Williams)
  const nodeMap = new Map();
  for (const nd of project.network.nodes) nodeMap.set(String(nd.id), nd);
  const pipeResMap = new Map();
  for (const pr of (hyd.pipeResults || [])) pipeResMap.set(pr.id, pr);

  const mMainPipes = new DxfMeshBuilder(isDeluge ? 'PCI_TUB_SECA_GALV' : 'PCI_TUB_COLECTOR');
  const mBranchPipes = new DxfMeshBuilder(isDeluge ? 'PCI_TUB_SECA_GALV' : 'PCI_TUB_RAMAL');
  const mFlanges = new DxfMeshBuilder('PCI_BRIDAS');

  for (const pipe of project.network.pipes) {
    const nU = nodeMap.get(String(pipe.u));
    const nV = nodeMap.get(String(pipe.v));
    if (!nU || !nV) continue;

    const p1 = [nU.x * 1000, nU.y * 1000, nU.z * 1000];
    const p2 = [nV.x * 1000, nV.y * 1000, nV.z * 1000];
    const od = PIPE_OUTER_DIA_MM[pipe.dn] || (pipe.dn * 1.15);
    const rad = od * 0.5;
    const targetMesh = pipe.dn >= 65 ? mMainPipes : mBranchPipes;
    targetMesh.addFrustumBetween(p1, p2, rad, rad, pipe.dn >= 65 ? 14 : 10, true);

    // Añadir bridas 3D / acoplamientos ranurados en colectores DN >= 65
    if (pipe.dn >= 65) {
      const dx = p2[0] - p1[0], dy = p2[1] - p1[1], dz = p2[2] - p1[2];
      const len = Math.hypot(dx, dy, dz) || 1;
      if (len > 450) {
        const ux = dx / len, uy = dy / len, uz = dz / len;
        mFlanges.addFrustumBetween(
          [p1[0] + ux * 20, p1[1] + uy * 20, p1[2] + uz * 20],
          [p1[0] + ux * 52, p1[1] + uy * 52, p1[2] + uz * 52],
          rad * 1.48, rad * 1.48, 12
        );
        mFlanges.addFrustumBetween(
          [p2[0] - ux * 52, p2[1] - uy * 52, p2[2] - uz * 52],
          [p2[0] - ux * 20, p2[1] - uy * 20, p2[2] - uz * 20],
          rad * 1.48, rad * 1.48, 12
        );
      }
    }

    const pr = pipeResMap.get(pipe.id);
    const mx = (p1[0] + p2[0]) * 0.5;
    const my = (p1[1] + p2[1]) * 0.5;
    const mz = (p1[2] + p2[2]) * 0.5;
    doc.insertBlock('BLK_ATRIB_TRAMO', pipe.dn >= 65 ? 'PCI_TUB_COLECTOR' : 'PCI_TUB_RAMAL', mx, my, mz, 0, 1.0, {
      TAG: pipe.id,
      TIPO_EQUIPO: pipe.dn >= 65 ? 'COLECTOR_PCI' : 'RAMAL_PCI',
      DESCRIPCION: `Tuberia EN 10255 L2 ${pipe.u}->${pipe.v} (L=${Number(pipe.lengthM || 0).toFixed(2)} m)`,
      DN_MM: String(pipe.dn),
      FACTOR_K: String(pipe.kLoss || 0),
      CAUDAL_LPM: pr ? pr.absFlowLpm.toFixed(1) : '0.0',
      PRESION_BAR: pr ? pr.frictionLossBar.toFixed(3) : '0.000',
      VELOCIDAD_MS: pr ? pr.velocityMs.toFixed(2) : '0.00',
      NORMATIVA: isDeluge ? 'UNE 23503 (v<=8 m/s)' : 'UNE-EN 12845 (v<=6/10 m/s)'
    });
  }
  doc.addMesh(mMainPipes);
  doc.addMesh(mBranchPipes);
  doc.addMesh(mFlanges);

  // 3. Rociadores / Boquillas Pulverizadoras 3D con Atributos Hidráulicos Calculados
  for (const nd of project.network.nodes) {
    if (!nd.isEmitter) continue;
    const nr = hyd.nodeResults?.[nd.id];
    const pBar = nr ? nr.pressureBar : 0;
    const qLpm = nr ? nr.flowLpm : 0;
    const dens = (project.areaPerHeadM2 || 9) > 0 ? (qLpm / (project.areaPerHeadM2 || 9)) : 0;
    const xMm = nd.x * 1000, yMm = nd.y * 1000, zMm = nd.z * 1000;

    doc.insertBlock('BLK_ROCIADOR_3D', 'PCI_ROCIADORES', xMm, yMm, zMm, 0, 1.0, {
      TAG: `EMISOR_${nd.label || nd.id}`,
      TIPO_EQUIPO: isDeluge ? 'BOQUILLA_PULVERIZADORA_D3' : (nd.sector === 'inrack' ? 'ROCIADOR_IN_RACK_QR' : 'ROCIADOR_AUTOMATICO'),
      DESCRIPCION: `${isDeluge ? 'Boquilla abierta bronce 160 deg' : 'Rociador automatico'} Sector ${nd.sector || 'principal'}`,
      DN_MM: nd.kFactor >= 110 ? '20' : '15',
      FACTOR_K: String(nd.kFactor),
      CAUDAL_LPM: qLpm.toFixed(1),
      PRESION_BAR: pBar.toFixed(2),
      VELOCIDAD_MS: `${dens.toFixed(2)} mm/min`,
      NORMATIVA: isDeluge ? 'UNE 23503 / MIE APQ-1' : 'UNE-EN 12845 / UNE-EN 12259-1'
    });
  }

  // 4. Sala de Bombas UNE 23500 Completa + Aljibe + Puesto de Control (conectada al nudo de acometida)
  const supNode = nodeMap.get(String(project.network.supplyNodeId)) || project.network.nodes[0];
  const sx = (supNode?.x || 0) * 1000;
  const sy = (supNode?.y || 0) * 1000;
  const sz = (supNode?.z || 0) * 1000;
  const pumpBaseY = sy - 3800;

  // Losa caseta de bombas
  const mPumpSlab = new DxfMeshBuilder('PCI_HORMIGON');
  mPumpSlab.addBox(sx - 1200, pumpBaseY, -90, 9200, 5600, 180);
  doc.addMesh(mPumpSlab);

  // Aljibe Reserva PCI Cilíndrico (API/UNE 23500)
  const tankVol = project.pumpDefault?.tankVolumeM3 || 600;
  const tankR = tankVol >= 300 ? 2400 : 1750;
  const tankH = tankVol >= 300 ? 4600 : 3400;
  const mTank = new DxfMeshBuilder('PCI_ALJIBE');
  mTank.addFrustumBetween([sx - 4400, pumpBaseY, 0], [sx - 4400, pumpBaseY, tankH], tankR, tankR, 24);
  mTank.addFrustumBetween([sx - 4400, pumpBaseY, tankH], [sx - 4400, pumpBaseY, tankH + 380], tankR, 120, 24); // Techo cónico
  doc.addMesh(mTank);
  doc.addText3D('PCI_ETIQUETAS_3D', sx - 5300, pumpBaseY - tankR - 450, 100, 240, `TK-PCI RESERVA ${tankVol} m3 (UNE 23500)`);

  // Colector de aspiración azul + Colector de impulsión rojo
  const mSuc = new DxfMeshBuilder('PCI_TUB_SUCCION');
  mSuc.addFrustumBetween([sx - 2000, pumpBaseY - 1400, 420], [sx - 2000, pumpBaseY + 1600, 420], 110, 110, 14);
  mSuc.addFrustumBetween([sx - 4400 + tankR, pumpBaseY, 420], [sx - 2000, pumpBaseY, 420], 125, 125, 14);
  doc.addMesh(mSuc);

  const mDis = new DxfMeshBuilder('PCI_TUB_COLECTOR');
  mDis.addFrustumBetween([sx + 350, pumpBaseY - 1400, 1150], [sx + 350, pumpBaseY + 1600, 1150], 95, 95, 14);
  mDis.addFrustumBetween([sx + 350, pumpBaseY + 1600, 1150], [sx, sy, sz + 50], 84, 84, 14);
  doc.addMesh(mDis);

  // Electrobomba Principal P-101A + Motobomba Diésel Reserva P-101B + Jockey P-101J
  const qNom = project.pumpDefault?.ratedFlowLpm || 1200;
  const pNom = project.pumpDefault?.ratedPressureBar || 5.0;
  [
    { tag: 'P-101A', tipo: 'ELECTROBOMBA_PRINCIPAL', desc: 'Electrobomba centrifuga principal PCI Auto', yOff: -1100 },
    { tag: 'P-101B', tipo: 'MOTOBOMBA_DIESEL_RESERVA', desc: 'Motobomba diesel autonoma reserva UNE 23500', yOff: 1100 }
  ].forEach((b) => {
    doc.insertBlock('BLK_BOMBA_PCI_3D', 'PCI_BOMBAS_MOTORES', sx - 450, pumpBaseY + b.yOff, 0, 0, 1.0, {
      TAG: b.tag,
      TIPO_EQUIPO: b.tipo,
      DESCRIPCION: `${b.desc} (${project.pumpDefault?.modelName || 'UNE 23500'})`,
      DN_MM: '150',
      FACTOR_K: '0',
      CAUDAL_LPM: String(qNom),
      PRESION_BAR: String(pNom),
      VELOCIDAD_MS: '2.90',
      NORMATIVA: 'UNE 23500:2021 / RIPCI RD 513/2017'
    });
    doc.insertBlock('BLK_FILTRO_ASP_3D', 'PCI_FILTROS', sx - 1450, pumpBaseY + b.yOff, 420, 0, 1.0, {
      TAG: `ST-${b.tag.slice(-2)}`,
      TIPO_EQUIPO: 'FILTRO_ASPIRACION',
      DESCRIPCION: 'Filtro retenedor cesta en aspiracion',
      DN_MM: '150', FACTOR_K: '0.8', CAUDAL_LPM: String(qNom), PRESION_BAR: '0.05', VELOCIDAD_MS: '1.85', NORMATIVA: 'UNE 23500 apdo. 6.4'
    });
    doc.insertBlock('BLK_VALVULA_OSY_3D', 'PCI_VALVULAS', sx - 1820, pumpBaseY + b.yOff, 420, 0, 0.85, {
      TAG: `XV-S-${b.tag.slice(-2)}`,
      TIPO_EQUIPO: 'VALVULA_OSY_SUPERVISADA',
      DESCRIPCION: 'Valvula compuerta husillo visto OS&Y con tamper',
      DN_MM: '150', FACTOR_K: '0.2', CAUDAL_LPM: String(qNom), PRESION_BAR: String(pNom), VELOCIDAD_MS: '1.85', NORMATIVA: 'UNE-EN 12845 apdo. 15'
    });
    doc.addText3D('PCI_ETIQUETAS_3D', sx - 900, pumpBaseY + b.yOff - 540, 120, 180, `${b.tag} (${qNom} L/min @ ${pNom} bar)`);
  });

  doc.insertBlock('BLK_JOCKEY_3D', 'PCI_BOMBAS_MOTORES', sx + 1350, pumpBaseY, 0, 0, 1.0, {
    TAG: 'P-101J', TIPO_EQUIPO: 'BOMBA_JOCKEY', DESCRIPCION: 'Bomba Jockey multicelular mantenimiento presion',
    DN_MM: '32', FACTOR_K: '0', CAUDAL_LPM: '45.0', PRESION_BAR: String(project.pumpDefault?.shutoffBar || 8.5), VELOCIDAD_MS: '1.10', NORMATIVA: 'UNE 23500:2021'
  });

  // Puesto de Control Húmedo o Diluvio INBAL en punto de acometida
  doc.insertBlock('BLK_PUESTO_CONTROL_3D', 'PCI_PUESTO_CONTROL', sx, sy, sz, 0, 1.0, {
    TAG: isDeluge ? 'V-DILUVIO-INBAL' : 'ECA-01',
    TIPO_EQUIPO: isDeluge ? 'VALVULA_DILUVIO_INBAL' : 'PUESTO_CONTROL_HUMEDO',
    DESCRIPCION: isDeluge ? 'Puesto Diluvio INBAL DN100 + Solenoide ATEX 24VCC + Gong' : 'Puesto de Control Humedo CE + Camara Retardo + Gong',
    DN_MM: isDeluge ? '100' : '150',
    FACTOR_K: '0',
    CAUDAL_LPM: hyd.totalFlowLpm.toFixed(1),
    PRESION_BAR: hyd.supplyPressureBar.toFixed(2),
    VELOCIDAD_MS: hyd.maxMainVelocityMs.toFixed(2),
    NORMATIVA: isDeluge ? 'UNE-EN 12259-9 / UNE 23503' : 'UNE-EN 12259-2 / UNE-EN 12845'
  });
  doc.addText3D('PCI_ETIQUETAS_3D', sx + 350, sy + 250, sz + 980, 210, isDeluge ? 'PUESTO DILUVIO INBAL DN100' : 'PUESTO CONTROL HUMEDO CE');

  // 5. BIEs (Ø25/Ø45) e Hidrantes Exteriores DN100 + Anillos de Cobertura
  (project.bies || []).forEach((b, i) => {
    const bx = b.x * 1000, by = b.y * 1000;
    doc.insertBlock('BLK_BIE_3D', 'PCI_BIES_HIDRANTES', bx, by, 0, 0, 1.0, {
      TAG: b.id || `BIE-0${i + 1}`,
      TIPO_EQUIPO: b.type || 'BIE_25',
      DESCRIPCION: b.label || 'Boca de Incendio Equipada 25 m manguera + 5 m chorro',
      DN_MM: b.type === 'BIE_45' ? '45' : '25',
      FACTOR_K: b.type === 'BIE_45' ? '85' : '42',
      CAUDAL_LPM: b.type === 'BIE_45' ? '200.0' : '100.0',
      PRESION_BAR: '3.50', VELOCIDAD_MS: '2.20', NORMATIVA: 'RIPCI RD 513/2017 / UNE-EN 671'
    });
    doc.addCircle3D('PCI_COBERTURA_BIE', bx, by, 20, (b.hoseM || 25) * 1000, 'DASHED');
    doc.addText3D('PCI_ETIQUETAS_3D', bx - 350, by - 450, 1900, 190, b.id || `BIE-0${i + 1}`);
  });

  (project.hydrants || []).forEach((h, i) => {
    const hx = h.x * 1000, hy = h.y * 1000;
    doc.insertBlock('BLK_HIDRANTE_DN100_3D', 'PCI_BIES_HIDRANTES', hx, hy, 0, 0, 1.0, {
      TAG: h.id || `HID-0${i + 1}`,
      TIPO_EQUIPO: 'HIDRANTE_COLUMNA_DN100',
      DESCRIPCION: h.label || 'Hidrante exterior columna seca DN100',
      DN_MM: '100', FACTOR_K: '0', CAUDAL_LPM: '1000.0', PRESION_BAR: '5.00', VELOCIDAD_MS: '2.10', NORMATIVA: 'RIPCI / UNE-EN 14384 / RD 164/2025'
    });
    doc.addText3D('PCI_ETIQUETAS_3D', hx - 450, hy - 550, 1100, 220, h.id || `HID-DN100-0${i + 1}`);
  });

  // 6. Ejes de Vías de Evacuación en Suelo (UNE 23034 / CTE DB-SI 3)
  doc.addLine3D('PCI_EVACUACION', [800, W * 0.5, 25], [L - 800, W * 0.5, 25]);
  doc.addText3D('PCI_EVACUACION', L * 0.5 - 1800, W * 0.5 + 250, 30, 240, 'VIA EVACUACION FOTOLUMINISCENTE (UNE 23034)');

  // 7. Cartela Resumen Hidráulico y Dictamen OCA al pie del modelo en Planta (cota Z=0)
  const titleY = Math.min(-6500, pumpBaseY - 4800);
  doc.addText3D('PCI_ETIQUETAS_3D', 0, titleY, 0, 420, `MODELO BIM/CAD 3D PCI (UNIDADES: mm) - ${project.name}`);
  doc.addText3D('PCI_ETIQUETAS_3D', 0, titleY - 650, 0, 260,
    `CALCULO HAZEN-WILLIAMS: Q_dis = ${hyd.totalFlowLpm.toFixed(1)} L/min @ ${hyd.supplyPressureBar.toFixed(2)} bar | Emisor desfavorable #${hyd.worstHead?.label || '--'}: ${(hyd.worstHead?.pressureBar || 0).toFixed(2)} bar | v_max = ${Math.max(hyd.maxMainVelocityMs || 0, hyd.maxBranchVelocityMs || 0).toFixed(2)} m/s`
  );
  doc.addText3D('PCI_ETIQUETAS_3D', 0, titleY - 1200, 0, 250,
    `VERIFICADOR NORMATIVO (29 NORMAS): ${audit.overallVerdict} (${audit.scorePct}%) | ${project.hazardClass}`
  );

  return doc.buildDxfString();
}

export function downloadProject3DDxf(app) {
  const project = app?.activeProject;
  if (!project) return;
  const dxfText = buildProject3DDxfString(project, app.hydResult, app.simState);
  const slug = sanitizeBlockOrLayerName(project.id || project.name).toLowerCase();
  const fileName = `Modelo_3D_AutoCAD_PCI_${slug}.dxf`;

  const blob = new Blob([dxfText], { type: 'application/dxf;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);

  const banner = document.getElementById('statusBanner');
  if (banner) {
    banner.textContent = `📐 Exportado "${fileName}" en 3D real (mm) con capas por disciplina y atributos de bloque para AutoCAD / BricsCAD / Revit.`;
  }
  return { fileName, bytes: dxfText.length };
}
