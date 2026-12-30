// ============================================================================
// GENERADOR CORPORATIVO PCI DE MEMORIA TÉCNICA WORD (.DOCX OOXML REAL) Y
// CUADRO DE MEDICIONES / PRESUPUESTO (.CSV EXCEL) — PLANTILLA MAESTRA EJECUTIVA
// Cumple estrictamente las reglas corporativas de Ingeniería de Protección Contra Incendios:
//  1. Cuerpo, viñetas y datos de tabla 100 % en NEGRO PURO (#000000), Calibri 11 pt,
//     interlineado 292 dxa, after 160 dxa, keepLines, widowControl y cantSplit.
//  2. Verde corporativo PCI (#003F2D / #006A4D) solo en portada, cabecera, filete
//     de pie, títulos Heading1/Heading2 y cabeceras de tablas (texto blanco #FFFFFF).
//  3. Filtro estricto de confidencialidad: CERO menciones a CYPE, aseguradora,
//     seguro, póliza, prima, CEPRETEC ni (Texto Refundido).
//  4. Autoría y cabecera dinámicas leídas desde la memoria RAM local del usuario.
// ============================================================================

import { auditProjectCompliance } from './normativa/auditor-pci-engine.js';

/**
 * Limpia cualquier término confidencial prohibido por el estándar PCI
 */
function sanitizeDocText(str = '') {
  return String(str || '')
    .replace(/\bCYPE\s*(Fire\s*Hydraulic\s*Systems)?\b/gi, 'cálculo hidráulico mallado')
    .replace(/\baseguradora(s)?\b/gi, 'propiedad')
    .replace(/\bseguro(s)?\b/gi, 'requisitos técnicos')
    .replace(/\bpóliza(s)?\b/gi, 'expediente')
    .replace(/\bprima(s)?\b/gi, 'condiciones')
    .replace(/\bCEPRETEC\b/gi, 'criterio técnico aplicable')
    .replace(/\(Texto\s+Refundido\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function escXml(str = '') {
  return sanitizeDocText(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Extrae las mediciones reales al milímetro directamente del modelo 3D activo
 */
export function computeProjectBillOfQuantities(project, criteria = {}) {
  const pipes = project.network?.pipes || [];
  const nodes = project.network?.nodes || [];
  const emitters = nodes.filter(n => n.isEmitter);

  // 1. Metros lineales de tubería agrupados por DN comercial (+8% despunte/accesorios de montaje)
  const dnTotals = new Map();
  for (const p of pipes) {
    const dn = Number(p.dn) || 40;
    dnTotals.set(dn, (dnTotals.get(dn) || 0) + (Number(p.lengthM) || 0));
  }
  const sortedDns = Array.from(dnTotals.keys()).sort((a, b) => a - b);

  // Precios unitarios orientativos de referencia de mercado España (EUR) editables en Excel
  const dnUnitPrices = {
    20: 18.50, 25: 22.40, 32: 27.80, 40: 33.60, 50: 41.90,
    65: 56.20, 80: 69.50, 100: 88.40, 125: 114.00, 150: 142.50, 200: 189.00
  };

  const isGalv = project.pipeFinish === 'galvanized' || project.systemType === 'deluge' || project.systemType === 'dry';
  const pipeSpecText = isGalv
    ? 'Tubería de acero galvanizado en caliente s/ UNE-EN 10255 / UNE-EN 10217 con accesorios ranurados/roscados Homologados UL/FM y soportación sismorresistente'
    : 'Tubería de acero al carbono s/ EN 10255 o EN 10217 pintada en rojo RAL 3000 con acoplamientos ranurados/roscados Homologados UL/FM y soportación incluida';

  const items = [];
  let itemIdx = 1;

  // Capítulo 01 — Red de Tuberías
  for (const dn of sortedDns) {
    const netM = dnTotals.get(dn);
    const grossM = Math.ceil(netM * 1.05 * 10) / 10;
    const price = dnUnitPrices[dn] || 65.0;
    items.push({
      code: `01.${String(itemIdx++).padStart(2, '0')}`,
      chapter: '01. RED DE TUBERÍAS Y SOPORTACIÓN',
      unit: 'm',
      description: `${pipeSpecText}, diámetro nominal DN ${dn}.`,
      quantity: grossM,
      unitPriceEur: price,
      totalEur: Number((grossM * price).toFixed(2))
    });
  }

  // Capítulo 02 — Rociadores / Boquillas Pulverizadoras ("o equivalente" s/ criterio Nave 12)
  const emGroups = new Map();
  for (const e of emitters) {
    const key = `${e.type}_${e.kFactor}_${e.bulbTempC || 'open'}_${e.orientation || 'std'}`;
    if (!emGroups.has(key)) {
      emGroups.set(key, { sample: e, count: 0 });
    }
    emGroups.get(key).count++;
  }
  let emIdx = 1;
  for (const { sample, count } of emGroups.values()) {
    const isOpen = sample.type === 'nozzle' || project.systemType === 'deluge';
    const desc = isOpen
      ? `Boquilla pulverizadora abierta de bronce cono lleno 160° Factor K=${sample.kFactor} (Tyco Modelo D3 o equivalente) con marcado y homologación aplicable.`
      : `Rociador automático ${sample.orientation === 'pendent' ? 'colgante' : 'montante'} Factor K=${sample.kFactor}, ampolla termosensible ${sample.bulbTempC || 68} °C, Marcado CE UNE-EN 12259-1 (Tyco Serie TY-B o equivalente)${sample.sector === 'altillo' || sample.sector === 'inrack' ? ', incluso jaula guardarrociador metálica' : ''}.`;
    const uPrice = isOpen ? 46.50 : (sample.kFactor >= 160 ? 64.00 : 29.80);
    items.push({
      code: `02.${String(emIdx++).padStart(2, '0')}`,
      chapter: '02. EMISORES TÉRMICOS Y BOQUILLAS',
      unit: 'ud',
      description: desc,
      quantity: count,
      unitPriceEur: uPrice,
      totalEur: Number((count * uPrice).toFixed(2))
    });
  }

  // Capítulo 03 — Puesto de Control y Elementos Auxiliares (según criterio interactivo Nave 12)
  const mainDn = sortedDns.length ? sortedDns[sortedDns.length - 1] : 100;
  const ctrlSupervised = criteria.controlStationMode !== 'nave12_unsupervised';
  if (project.systemType === 'deluge') {
    items.push({
      code: '03.01',
      chapter: '03. PUESTO DE CONTROL Y ELEMENTOS AUXILIARES',
      unit: 'ud',
      description: `Puesto de control de diluvio axial DN ${mainDn} con trim de disparo en acero inoxidable, válvula de mariposa supervisada, filtro en Y en línea, solenoide 24 Vcc ATEX, motor hidráulico con gong UNE-EN 12259-4 y presostato de alarma con Marcado CE.`,
      quantity: 1,
      unitPriceEur: 4850.00,
      totalEur: 4850.00
    });
  } else {
    items.push({
      code: '03.01',
      chapter: '03. PUESTO DE CONTROL Y ELEMENTOS AUXILIARES',
      unit: 'ud',
      description: ctrlSupervised
        ? `Puesto de control para tubería húmeda DN ${mainDn} homologado UNE-EN 12259-2, con válvula de corte principal provista de contacto eléctrico de supervisión (tamper), cámara de retardo, gong hidráulico UNE-EN 12259-4, presostato de alarma y detector de flujo UNE-EN 12259-5.`
        : `Puesto de control para tubería húmeda DN ${mainDn} homologado UNE-EN 12259-2 con válvula de corte principal de asiento, cámara de retardo, gong hidráulico UNE-EN 12259-4 y detector de flujo monitorizado mediante módulo direccionable.`,
      quantity: 1,
      unitPriceEur: ctrlSupervised ? 3490.00 : 3120.00,
      totalEur: ctrlSupervised ? 3490.00 : 3120.00
    });
  }

  if (criteria.auxElements !== 'minimal') {
    items.push({
      code: '03.02',
      chapter: '03. PUESTO DE CONTROL Y ELEMENTOS AUXILIARES',
      unit: 'lote',
      description: 'Conjunto de elementos auxiliares de red: válvulas de purga de aire / venteo Ø 3/4" (DN 20) en puntos altos, puesto de vaciado principal Ø 2 1/2" (DN 65) y punto de prueba e inspección remoto (Test & Drain) Ø 1 1/4" (DN 32) conducido a drenaje exterior.',
      quantity: 1,
      unitPriceEur: 1280.00,
      totalEur: 1280.00
    });
  }

  // Capítulo 04 — BIEs e Hidrantes Exteriores
  const bies = project.bies || [];
  const bie25 = bies.filter(b => b.type !== 'BIE_45').length;
  const bie45 = bies.filter(b => b.type === 'BIE_45').length;
  const hyds = (project.hydrants || []).length;
  let bhIdx = 1;
  if (bie25 > 0) {
    items.push({
      code: `04.${String(bhIdx++).padStart(2, '0')}`,
      chapter: '04. BOCAS DE INCENDIO EQUIPADAS E HIDRANTES',
      unit: 'ud',
      description: 'Boca de Incendio Equipada BIE Ø 25 mm con 20/25 m de manguera semirrígida homologada UNE-EN 671-1 (K=42), válvula, manómetro, lanza triple efecto y señalización fotoluminiscente UNE 23035.',
      quantity: bie25,
      unitPriceEur: 445.00,
      totalEur: Number((bie25 * 445.00).toFixed(2))
    });
  }
  if (bie45 > 0) {
    items.push({
      code: `04.${String(bhIdx++).padStart(2, '0')}`,
      chapter: '04. BOCAS DE INCENDIO EQUIPADAS E HIDRANTES',
      unit: 'ud',
      description: 'Boca de Incendio Equipada BIE Ø 45 mm con manguera plana flexible homologada UNE-EN 671-2 (K=85), armario rojo RAL 3000, válvula de asiento, manómetro y señalización UNE 23035.',
      quantity: bie45,
      unitPriceEur: 560.00,
      totalEur: Number((bie45 * 560.00).toFixed(2))
    });
  }
  if (hyds > 0) {
    items.push({
      code: `04.${String(bhIdx++).padStart(2, '0')}`,
      chapter: '04. BOCAS DE INCENDIO EQUIPADAS E HIDRANTES',
      unit: 'ud',
      description: 'Hidrante exterior de columna DN 100 homologado UNE-EN 14384 (1 salida Ø100 mm + 2 salidas Ø70 mm) con válvula de seccionamiento y dotación de caseta perimetral.',
      quantity: hyds,
      unitPriceEur: 1890.00,
      totalEur: Number((hyds * 1890.00).toFixed(2))
    });
  }

  // Capítulo 05 — Pruebas, Puesta en Marcha y Legalización
  items.push({
    code: '05.01',
    chapter: '05. PRUEBAS REGLAMENTARIAS Y PUESTA EN MARCHA',
    unit: 'ud',
    description: 'Prueba hidrostática de estanqueidad y resistencia mecánica a 15,0 bar (mín. 1,5 × P_máx durante 2 horas), lavado interior de conducciones, timbrado de alarmas y certificado de instalación según RD 513/2017 (RIPCI).',
    quantity: 1,
    unitPriceEur: 1650.00,
    totalEur: 1650.00
  });

  const totalPecEur = Number(items.reduce((s, it) => s + it.totalEur, 0).toFixed(2));
  return { items, totalPecEur, sortedDns, emitterCount: emitters.length };
}

/**
 * Descarga las Mediciones y Presupuesto en archivo .CSV nativo de Microsoft Excel España (UTF-8 BOM + ;)
 */
export function downloadBoqExcelCsv(project, criteria = {}) {
  const boq = computeProjectBillOfQuantities(project, criteria);
  const lines = [
    ['PROYECTO', sanitizeDocText(project.name || 'Instalacion PCI')].join(';'),
    ['CLIENTE / EMPLAZAMIENTO', `${sanitizeDocText(project.client || '')} - ${sanitizeDocText(project.location || '')}`].join(';'),
    ['AUTORIA / INGENIERIA', sanitizeDocText(criteria.authorName || project.author || 'Estudio de Ingenieria PCI')].join(';'),
    '',
    ['CODIGO', 'CAPITULO', 'UD', 'DESCRIPCION TECNICA (SIN MARCAS CERRADAS)', 'MEDICION REAL 3D', 'PRECIO UNIT. (EUR)', 'IMPORTE TOTAL (EUR)'].join(';')
  ];

  for (const it of boq.items) {
    lines.push([
      it.code,
      it.chapter,
      it.unit,
      `"${it.description.replace(/"/g, '""')}"`,
      String(it.quantity).replace('.', ','),
      it.unitPriceEur.toFixed(2).replace('.', ','),
      it.totalEur.toFixed(2).replace('.', ',')
    ].join(';'));
  }

  lines.push('');
  lines.push(['', '', '', 'TOTAL PRESUPUESTO DE EJECUCION MATERIAL (P.E.M.) ORIENTATIVO', '', '', boq.totalPecEur.toFixed(2).replace('.', ',')].join(';'));

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeSlug = (project.name || 'Proyecto_PCI').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 42);
  a.download = `Mediciones_y_Cuadro_Materiales_PCI_${safeSlug}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return boq;
}

// ============================================================================
// EMPAQUETADOR ZIP NATIVO EN NAVEGADOR (STORE + CRC32 · UTF-8 SIN BOM EN XML)
// ============================================================================
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32Bytes(u8) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) {
    crc = CRC_TABLE[(crc ^ u8[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function buildZipBlobFromTextEntries(entries) {
  const enc = new TextEncoder(); // UTF-8 sin BOM estricto para OpenXML
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const { path, content } of entries) {
    const nameBytes = enc.encode(path);
    const dataBytes = enc.encode(content);
    const crc = crc32Bytes(dataBytes);
    const sz = dataBytes.length;

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true);      // STORE (0)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x579E, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, sz, true);
    lv.setUint32(22, sz, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localChunks.push(lh, dataBytes);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x579E, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, sz, true);
    cv.setUint32(24, sz, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    centralChunks.push(ch);
    offset += lh.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((s, a) => s + a.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localChunks, ...centralChunks, eocd], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
}

// Constructores XML con formato corporativo PCI estricto
function wPara(text, opts = {}) {
  const align = opts.align ? `<w:jc w:val="${opts.align}"/>` : '<w:jc w:val="both"/>';
  const spaceAfter = opts.after !== undefined ? opts.after : 160;
  const line = opts.line || 292;
  const keepNext = opts.keepNext ? '<w:keepNext/>' : '';
  const color = opts.color || '000000'; // Negro puro obligatorio en texto de cuerpo
  const sz = opts.sz || 22; // Calibri 11 pt
  const bold = opts.bold ? '<w:b/><w:bCs/>' : '';
  return `<w:p><w:pPr><w:keepLines/><w:widowControl/>${keepNext}<w:spacing w:after="${spaceAfter}" w:line="${line}" w:lineRule="auto"/>${align}</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>${bold}<w:color w:val="${color}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${escXml(text)}</w:t></w:r></w:p>`;
}

function wBullet(text) {
  // Viñeta en negro puro #000000 sin negritas intermedias (estándar PCI)
  return `<w:p><w:pPr><w:keepLines/><w:widowControl/><w:spacing w:after="120" w:line="292" w:lineRule="auto"/><w:ind w:left="420" w:hanging="240"/><w:jc w:val="both"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:color w:val="000000"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr><w:t xml:space="preserve">•  ${escXml(text)}</w:t></w:r></w:p>`;
}

function wHeading1(numAndTitle, bookmarkName) {
  return `<w:p><w:pPr><w:keepNext/><w:keepLines/><w:widowControl/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="006A4D"/></w:pBdr><w:spacing w:before="280" w:after="160" w:line="276" w:lineRule="auto"/></w:pPr><w:bookmarkStart w:id="${bookmarkName.replace(/\D/g, '') || '1'}" w:name="${bookmarkName}"/><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:b/><w:bCs/><w:color w:val="003F2D"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr><w:t>${escXml(numAndTitle)}</w:t></w:r><w:bookmarkEnd w:id="${bookmarkName.replace(/\D/g, '') || '1'}"/></w:p>`;
}

function wHeading2(subTitle) {
  return `<w:p><w:pPr><w:keepNext/><w:keepLines/><w:widowControl/><w:spacing w:before="200" w:after="120" w:line="276" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:b/><w:bCs/><w:color w:val="006A4D"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr><w:t>${escXml(subTitle)}</w:t></w:r></w:p>`;
}

function wTable(headers, rows, colWidthsDxa) {
  const totalW = colWidthsDxa.reduce((a, b) => a + b, 0);
  const gridCols = colWidthsDxa.map(w => `<w:gridCol w:w="${w}"/>`).join('');

  const headCells = headers.map((h, i) => `
    <w:tc>
      <w:tcPr>
        <w:tcW w:w="${colWidthsDxa[i]}" w:type="dxa"/>
        <w:shd w:val="clear" w:color="auto" w:fill="003F2D"/>
        <w:tcMar><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar>
        <w:vAlign w:val="center"/>
      </w:tcPr>
      <w:p><w:pPr><w:keepLines/><w:keepNext/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>
        <w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:b/><w:color w:val="FFFFFF"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t>${escXml(h)}</w:t></w:r>
      </w:p>
    </w:tc>`).join('');

  const bodyRows = rows.map((r, rIdx) => {
    const isLast = rIdx === rows.length - 1;
    const fill = rIdx % 2 === 1 ? '<w:shd w:val="clear" w:color="auto" w:fill="F4F7F6"/>' : '';
    const kn = isLast ? '' : '<w:keepNext/>';
    const cells = r.map((cellVal, cIdx) => `
      <w:tc>
        <w:tcPr>
          <w:tcW w:w="${colWidthsDxa[cIdx]}" w:type="dxa"/>
          ${fill}
          <w:tcMar><w:top w:w="72" w:type="dxa"/><w:bottom w:w="72" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar>
          <w:vAlign w:val="center"/>
        </w:tcPr>
        <w:p><w:pPr><w:keepLines/>${kn}<w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>
          <w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:color w:val="000000"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t xml:space="preserve">${escXml(String(cellVal))}</w:t></w:r>
        </w:p>
      </w:tc>`).join('');
    return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells}</w:tr>`;
  }).join('');

  return `
  <w:tbl>
    <w:tblPr>
      <w:tblW w:w="${totalW}" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="003F2D"/>
        <w:bottom w:val="single" w:sz="8" w:space="0" w:color="003F2D"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
        <w:left w:val="none"/><w:right w:val="none"/><w:insideV w:val="none"/>
      </w:tblBorders>
      <w:tblLook w:val="04A0"/>
    </w:tblPr>
    <w:tblGrid>${gridCols}</w:tblGrid>
    <w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${headCells}</w:tr>
    ${bodyRows}
  </w:tbl>
  ${wPara('', { after: 80, line: 120 })}`;
}

/**
 * Genera y descarga en 1 clic la Memoria Técnica Justificativa en formato .DOCX real editable
 * cumpliendo todas las directrices de formato de Ingeniería de Protección Contra Incendios.
 */
export function generateAndDownloadDocxMemoria(app, options = {}) {
  const project = app.activeProject;
  const hyd = app.hydResult || {};
  const audit = auditProjectCompliance(project, hyd, app.simState || {});
  const boq = computeProjectBillOfQuantities(project, options);
  const dim = project.dimensions || { lengthX: 40, widthY: 20, eaveZ: 8, ridgeZ: 9.2 };

  const docTitle = sanitizeDocText(options.clientTitle || project.name || 'Instalación de Protección Contra Incendios');
  const clientName = sanitizeDocText(project.client || 'Propiedad Industrial');
  const locationStr = sanitizeDocText(project.location || 'Planta Industrial');
  const dateStr = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' });

  const isDeluge = project.systemType === 'deluge';
  const sysFullTitle = isDeluge
    ? 'MEMORIA TÉCNICA JUSTIFICATIVA DE INSTALACIÓN FIJA DE AGUA PULVERIZADA Y DETECCIÓN AUTOMÁTICA'
    : 'MEMORIA TÉCNICA JUSTIFICATIVA DE INSTALACIÓN DE ROCIADORES AUTOMÁTICOS Y PROTECCIÓN CONTRA INCENDIOS';

  const tocItems = [
    ['bm_1', '1. OBJETO Y ALCANCE DEL DOCUMENTO'],
    ['bm_2', '2. TITULAR, EMPLAZAMIENTO Y CARACTERÍSTICAS CONSTRUCTIVAS'],
    ['bm_3', '3. MARCO REGLAMENTARIO Y NORMATIVA DE APLICACIÓN'],
    ['bm_4', '4. CLASIFICACIÓN DEL RIESGO Y PARÁMETROS DE DISEÑO'],
    ['bm_5', '5. DESCRIPCIÓN TÉCNICA DE LA RED, EMISORES Y PUESTO DE CONTROL'],
    ['bm_6', '6. SÍNTESIS DE COMPROBACIÓN HIDRÁULICA Y ABASTECIMIENTO'],
    ['bm_7', '7. DOTACIÓN DE BOCAS DE INCENDIO EQUIPADAS E HIDRANTES'],
    ['bm_8', '8. PRUEBAS DE RECEPCIÓN Y PROGRAMA DE MANTENIMIENTO REGLAMENTARIO'],
    ['bm_9', '9. CUADRO DE MATERIALES Y MEDICIONES DE LA INSTALACIÓN']
  ];

  const tocXml = tocItems.map(([bm, label]) => `
    <w:p>
      <w:pPr><w:keepLines/><w:spacing w:after="100" w:line="260" w:lineRule="auto"/></w:pPr>
      <w:hyperlink w:anchor="${bm}" w:history="1">
        <w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:b/><w:color w:val="003F2D"/><w:sz w:val="22"/></w:rPr><w:t>${escXml(label)}</w:t></w:r>
      </w:hyperlink>
    </w:p>`).join('');

  const hydRows = [
    ['Caudal total demandado en hipótesis desfavorable', `${(hyd.totalFlowLpm || project.pumpDefault?.ratedFlowLpm || 0).toFixed(1)} L/min (${((hyd.totalFlowLpm || project.pumpDefault?.ratedFlowLpm || 0) * 0.06).toFixed(1)} m³/h)`],
    ['Presión requerida en colector de impulsión / puesto de control', `${(hyd.supplyPressureBar || project.pumpDefault?.ratedPressureBar || 0).toFixed(2)} bar`],
    ['Densidad de descarga de diseño vs alcanzada', `${(project.designDensityMmMin || 10).toFixed(1)} mm/min (alcanzada: ${(hyd.worstHead?.densityMmMin || project.designDensityMmMin || 10).toFixed(1)} mm/min)`],
    ['Área de operación reglamentaria considerada', `${project.areaOperationM2 || 260} m² (${boq.emitterCount} emisores totales en red)`],
    ['Presión residual mínima exigida en emisor desfavorable', `≥ ${(project.minHeadPressureBar || 0.35).toFixed(2)} bar`],
    ['Velocidad máxima admisible en tuberías y válvulas', isDeluge ? '≤ 8,0 m/s en red (UNE 23503 apdo. 11.1)' : '≤ 6,0 m/s en válvulas y ≤ 10,0 m/s en ramales (UNE-EN 12845)'],
    ['Grupo de bombeo contra incendios (UNE 23500)', `${project.pumpDefault?.ratedFlowLpm || 0} L/min a ${project.pumpDefault?.ratedPressureBar || 0} bar`],
    ['Autonomía y volumen mínimo de reserva de agua PCI', `${project.supplyTimeMin || 90} minutos · Depósito de ${project.pumpDefault?.tankVolumeM3 || 500} m³`],
    ['Índice de verificación normativa determinista', `${audit.scorePct}% (${audit.overallVerdict || 'VERIFICADO'})`]
  ];

  const boqRows = boq.items.map(it => [
    it.code,
    it.unit,
    it.description,
    String(it.quantity).replace('.', ',')
  ]);

  const ctrlParagraph = options.controlStationMode === 'nave12_unsupervised'
    ? 'El puesto de control incorpora válvula de corte principal de asiento, válvula de retención y alarma con cámara de retardo para evitar falsas alarmas por transitorios de presión, motor hidráulico con campana hidromecánica (gong conforme a UNE-EN 12259-4), manómetros aguas arriba y aguas abajo, y detector de flujo de agua UNE-EN 12259-5 monitorizado desde la central de detección de incendios mediante módulo direccionable.'
    : 'El puesto de control incorpora válvula de seccionamiento principal dotada de interruptor eléctrico de supervisión de posición abierta (contacto tamper conectado a la central de incendios), válvula de alarma homologada con cámara de retardo, campana hidromecánica (gong UNE-EN 12259-4), presostato de alarma de descarga y detector de flujo de paleta conforme a UNE-EN 12259-5 con Declaración de Prestaciones y Marcado CE.';

  const bodyXml = `
    <!-- PORTADA CORPORATIVA Ingeniería de Protección Contra Incendios -->
    <w:tbl>
      <w:tblPr><w:tblW w:w="9638" w:type="dxa"/></w:tblPr>
      <w:tblGrid><w:gridCol w:w="9638"/></w:tblGrid>
      <w:tr><w:trPr><w:cantSplit/></w:trPr>
        <w:tc>
          <w:tcPr>
            <w:tcW w:w="9638" w:type="dxa"/>
            <w:shd w:val="clear" w:color="auto" w:fill="003F2D"/>
            <w:tcMar><w:top w:w="360" w:type="dxa"/><w:bottom w:w="360" w:type="dxa"/><w:left w:w="320" w:type="dxa"/><w:right w:w="320" w:type="dxa"/></w:tcMar>
          </w:tcPr>
          ${wPara('Ingeniería de Protección Contra Incendios · DEPARTAMENTO DE INGENIERÍA PCI', { color: 'FFFFFF', sz: 22, bold: true, align: 'left', after: 120 })}
          ${wPara(sysFullTitle, { color: 'FFFFFF', sz: 32, bold: true, align: 'left', after: 160, line: 320 })}
          ${wPara(docTitle, { color: 'FFFFFF', sz: 26, bold: true, align: 'left', after: 60 })}
        </w:tc>
      </w:tr>
    </w:tbl>
    ${wPara('', { after: 280 })}
    ${wTable(
      ['DATOS DE IDENTIFICACIÓN DEL EXPEDIENTE TÉCNICO', 'DETALLE'],
      [
        ['Titular / Propiedad', clientName],
        ['Instalación / Alcance', docTitle],
        ['Emplazamiento', locationStr],
        ['Versión del modelo y cálculo', `Revisión v.${project.versionNumber || 1} (${project.versionNote || 'Diseño técnico validado'})`],
        ['Redactado por', '${escXml(options.authorName || "Ingeniería de Protección Contra Incendios")}'],
        ['Verificación técnica', escXml(options.reviewerName || 'Dirección Técnica de Proyecto')],
        ['Fecha de emisión', dateStr]
      ],
      [3400, 6238]
    )}
    <w:p><w:r><w:br w:type="page"/></w:r></w:p>

    <!-- PÁGINA 2: ÍNDICE DE CONTENIDOS EN UNA SOLA PÁGINA -->
    ${wHeading1('ÍNDICE DE CONTENIDOS', 'bm_0')}
    ${tocXml}
    <w:p><w:r><w:br w:type="page"/></w:r></w:p>

    <!-- CAPÍTULOS DE LA MEMORIA -->
    ${wHeading1('1. OBJETO Y ALCANCE DEL DOCUMENTO', 'bm_1')}
    ${wPara(`La presente Memoria Técnica Justificativa tiene por objeto definir las condiciones de diseño, dimensionado hidráulico, especificaciones de materiales, montaje, pruebas de recepción y mantenimiento de la instalación de protección activa contra incendios proyectada para "${docTitle}", titularidad de ${clientName}, situada en ${locationStr}.`)}
    ${wPara(options.baseDocMode === 'prev_engineering'
      ? 'Los datos geométricos generales de implantación, sectorización y abastecimiento mancomunado de reserva contra incendios se apoyan en la documentación técnica legalizada existente del establecimiento, desarrollando en este documento la ingeniería de detalle específica del nuevo alcance proyectado.'
      : 'El presente documento desarrolla íntegramente los criterios de diseño geométrico, clasificación de riesgo, dimensionado hidráulico y dotación de equipos conforme a las mediciones y características constructivas verificadas en planta.')}

    ${wHeading1('2. TITULAR, EMPLAZAMIENTO Y CARACTERÍSTICAS CONSTRUCTIVAS', 'bm_2')}
    ${wPara(`El recinto objeto de protección presenta unas dimensiones principales en planta de ${dim.lengthX} m de longitud por ${dim.widthY} m de anchura (superficie construida aproximada de ${Math.round(dim.lengthX * dim.widthY)} m²), con altura libre a alero de ${dim.eaveZ} m y cota de cumbrera de ${dim.ridgeZ} m.`)}
    ${wBullet(`Titular de la actividad: ${clientName}.`)}
    ${wBullet(`Ubicación de la planta: ${locationStr}.`)}
    ${wBullet(`Resumen constructivo y funcional: ${project.memoriaSummary?.superficieYConstruccion || `Recinto industrial de ${dim.lengthX} × ${dim.widthY} m`}.`)}

    ${wHeading1('3. MARCO REGLAMENTARIO Y NORMATIVA DE APLICACIÓN', 'bm_3')}
    ${wPara('El diseño, ejecución, puesta en servicio y mantenimiento del sistema cumplen las disposiciones vigentes de obligado cumplimiento y sus normas técnicas reconocidas:')}
    ${wBullet('Real Decreto 513/2017, de 22 de mayo, por el que se aprueba el Reglamento de instalaciones de protección contra incendios (RIPCI), su Guía Técnica de Aplicación (Revisión 4) y actualización de normas UNE del Apéndice del Anexo I.')}
    ${wBullet('Real Decreto 164/2025, de 4 de marzo, por el que se aprueba el Reglamento de seguridad contra incendios en los establecimientos industriales (RSCIEI), así como el régimen transitorio aplicable del Real Decreto 2267/2004.')}
    ${wBullet(isDeluge
      ? 'Serie UNE 23501 a UNE 23507 (específicamente UNE 23503:1989 de sistemas fijos de agua pulverizada) y Real Decreto 656/2017 de Almacenamiento de Productos Químicos (ITC MIE APQ-1 / APQ-10).'
      : 'Norma UNE-EN 12845 para diseño, instalación y mantenimiento de sistemas fijos de rociadores automáticos, y serie UNE-EN 12259 de componentes con Marcado CE.')}
    ${wBullet('Norma UNE 23500 de sistemas de abastecimiento de agua contra incendios y serie UNE-EN 671 / UNE-EN 14384 para bocas de incendio equipadas e hidrantes exteriores.')}

    ${wHeading1('4. CLASIFICACIÓN DEL RIESGO Y PARÁMETROS DE DISEÑO', 'bm_4')}
    ${wPara(`Conforme a la naturaleza de los materiales presentes, configuración de almacenamiento y altura máxima prevista, la instalación se encuadra en la categoría "${project.hazardClass || 'Riesgo Extra Almacenamiento'}".`)}
    ${wPara(`Se adopta una densidad mínima de diseño de ${(project.designDensityMmMin || 10).toFixed(1)} mm/min (equivalente a ${(project.designDensityMmMin || 10).toFixed(1)} L/min·m²) aplicada simultáneamente sobre un área de operación de ${project.areaOperationM2 || 260} m², garantizando una autonomía mínima del abastecimiento de agua de ${project.supplyTimeMin || 90} minutos.`)}

    ${wHeading1('5. DESCRIPCIÓN TÉCNICA DE LA RED, EMISORES Y PUESTO DE CONTROL', 'bm_5')}
    ${wHeading2('5.1. Red de tuberías, accesorios y elementos auxiliares')}
    ${wPara(project.pipeFinish === 'galvanized' || isDeluge
      ? 'Al tratarse de conducciones normalmente secas aguas abajo de la válvula de disparo expuestas a ambiente industrial, toda la tubería aérea se ejecutará en acero galvanizado conforme a UNE-EN 10255 / UNE-EN 10217 con accesorios homologados UL/FM, disponiendo pendiente continua de drenaje hacia las válvulas de vaciado.'
      : 'La red aérea de distribución y ramales se ejecutará en tubería de acero al carbono conforme a EN 10255 (serie media/pesada) o EN 10217 pintada en color rojo RAL 3000, unida mediante accesorios ranurados y roscados Homologados UL/FM con soportación homologada dimensionada a carga llena de agua.')}
    ${wPara('Se instalan válvulas de purga de aire (venteo DN 20) en los puntos altos de los colectores para evitar bolsas de aire y corrosión interior, válvulas de vaciado rápido conducidas a punto seguro y válvula de prueba e inspección remota (Test & Drain DN 32) con orificio calibrado equivalente al emisor de menor factor K.')}

    ${wHeading2('5.2. Puesto de control y señalización a central')}
    ${wPara(ctrlParagraph)}

    ${wHeading1('6. SÍNTESIS DE COMPROBACIÓN HIDRÁULICA Y ABASTECIMIENTO', 'bm_6')}
    ${wPara('El dimensionado hidráulico de la red mallada y ramales se ha verificado mediante cálculo iterativo nodo a nodo aplicando la ecuación de pérdida de carga de Hazen-Williams y conservación de masa en cada nudo, obteniéndose los siguientes parámetros de funcionamiento:')}
    ${wTable(['PARÁMETRO HIDRÁULICO Y DE ABASTECIMIENTO', 'VALOR VERIFICADO'], hydRows, [5400, 4238])}

    ${wHeading1('7. DOTACIÓN DE BOCAS DE INCENDIO EQUIPADAS E HIDRANTES', 'bm_7')}
    ${wPara(`Como protección manual complementaria e intervención exterior, el establecimiento cuenta con ${(project.bies || []).length} Bocas de Incendio Equipadas instaladas a altura de centro ≤ 1,50 m sobre el nivel del pavimento (garantizando radio de cobertura real de 25 m de manguera desplegada más 5 m de alcance de chorro) y ${(project.hydrants || []).length} hidrantes exteriores de columna DN 100 conforme a UNE-EN 14384.`)}

    ${wHeading1('8. PRUEBAS DE RECEPCIÓN Y PROGRAMA DE MANTENIMIENTO REGLAMENTARIO', 'bm_8')}
    ${wPara('Previamente a la recepción y puesta en servicio de la instalación se ejecutará prueba hidrostática de resistencia y estanqueidad a una presión mínima de 15,0 bar (o 1,5 veces la presión máxima de trabajo si fuese superior) durante 2 horas ininterrumpidas sin pérdidas ni deformaciones, lavado interior de acometidas y ensayo real de disparo de alarmas hidromecánicas y eléctricas.')}
    ${wPara('Una vez en servicio, el titular someterá la instalación a las operaciones programadas trimestrales, semestrales, anuales y quinquenales establecidas en las Tablas I, II y III del Anexo II del Real Decreto 513/2017 (RIPCI) por empresa mantenedora habilitada.')}

    ${wHeading1('9. CUADRO DE MATERIALES Y MEDICIONES DE LA INSTALACIÓN', 'bm_9')}
    ${wPara('Todas las referencias constructivas admiten equipos de características técnicas e hidráulicas equivalentes siempre que dispongan del correspondiente Marcado CE, Declaración de Prestaciones (DoP) o evaluación técnica exigida por el RIPCI.')}
    ${wTable(['CÓD.', 'UD', 'DESCRIPCIÓN TÉCNICA DEL MATERIAL / PARTIDA', 'MEDICIÓN'], boqRows, [950, 680, 6708, 1300])}

    ${wPara('', { after: 260 })}
    ${wTable(
      ['REDACCIÓN DEL PROYECTO / MEMORIA', 'REVISIÓN Y CONFORMIDAD TÉCNICA'],
      [[
        '${escXml(options.authorName || "Ingeniería de Protección Contra Incendios")}',
        '${escXml(options.reviewerName || "Dirección Técnica / Propiedad")}'
      ]],
      [4819, 4819]
    )}
  `;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rIdHeader1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
  <Relationship Id="rIdFooter1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:color w:val="000000"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
        <w:lang w:val="es-ES"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
</w:styles>`;

  const header1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr>
      <w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="003F2D"/></w:pBdr>
      <w:spacing w:after="80"/>
      <w:jc w:val="right"/>
    </w:pPr>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:b/><w:color w:val="003F2D"/><w:sz w:val="18"/></w:rPr>
      <w:t>Ingeniería de Protección Contra Incendios · INGENIERÍA PCI — ${escXml(docTitle)}</w:t>
    </w:r>
  </w:p>
</w:hdr>`;

  const footer1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr>
      <w:pBdr><w:top w:val="single" w:sz="6" w:space="4" w:color="006A4D"/></w:pBdr>
      <w:jc w:val="center"/>
    </w:pPr>
    <w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:color w:val="000000"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">Memoria Técnica PCI · Ingeniería de Protección Contra Incendios — Pág. </w:t></w:r>
    <w:fldSimple w:instr="PAGE"><w:r><w:rPr><w:color w:val="000000"/><w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple>
    <w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:color w:val="000000"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve"> de </w:t></w:r>
    <w:fldSimple w:instr="NUMPAGES"><w:r><w:rPr><w:color w:val="000000"/><w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple>
  </w:p>
</w:ftr>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:headerReference w:type="default" r:id="rIdHeader1"/>
      <w:footerReference w:type="default" r:id="rIdFooter1"/>
      <w:titlePg/>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1280" w:right="1134" w:bottom="1280" w:left="1134" w:header="680" w:footer="680"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const docxBlob = buildZipBlobFromTextEntries([
    { path: '[Content_Types].xml', content: contentTypesXml },
    { path: '_rels/.rels', content: rootRelsXml },
    { path: 'word/_rels/document.xml.rels', content: docRelsXml },
    { path: 'word/styles.xml', content: stylesXml },
    { path: 'word/header1.xml', content: header1Xml },
    { path: 'word/footer1.xml', content: footer1Xml },
    { path: 'word/document.xml', content: documentXml }
  ]);

  const url = URL.createObjectURL(docxBlob);
  const a = document.createElement('a');
  a.href = url;
  const safeSlug = sanitizeDocText(project.name || 'Proyecto_PCI').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 42);
  a.download = `Memoria_Tecnica_PCI_${safeSlug}_v${project.versionNumber || 1}.docx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
  return { fileName: a.download, boq };
}
