// ============================================================================
// MOTOR NORMATIVO DETERMINISTA — REGLAMENTOS BOE (RIPCI + RSCIEI 2004 Y 2025)
// Fuentes oficiales leídas íntegramente desde disco:
//  - 01_RD_513_2017_RIPCI_BOE_Consolidado.pdf
//  - 02_Guia_Tecnica_RIPCI_RD_513_2017_Rev4_Ultima.pdf (Versión 4, junio 2025)
//  - 03_RD_164_2025_Nuevo_RSCIEI_BOE_Consolidado.pdf (BOE 10/04/2025, vigor 10/05/2025)
//  - 03b_RD_2267_2004_RSCIEI_Anterior_BOE.pdf
//  - 04_Guia_Tecnica_RSCIEI_RD_164_2025_Oficial.pdf (Versión 2, junio 2026)
// ============================================================================

export const RIPCI_RD_513_2017 = {
  norma: 'Real Decreto 513/2017 (RIPCI) modificado por DF 1.ª del RD 164/2025 + Guía Técnica Rev. 4 (junio 2025)',
  deteccionAlarma: {
    normaDiseno: 'UNE 23007-14:2014',
    normaVoz: 'UNE 23007-32:2020',
    pulsadoresRecorridoMaxM: 25,
    pulsadoresAlturaMinM: 0.80,
    pulsadoresAlturaMaxM: 1.20,
    vadObligatorioRuidoSupDba: 60
  },
  hidrantes: {
    normaColumna: 'UNE-EN 14384:2006',
    normaArqueta: 'UNE-EN 14339:2006 (PFA 1600 kPa)',
    kvMinimo: {
      '1x45': { columna: 33, arqueta: 33 },
      '2x45': { columna: 66, arqueta: 66 },
      '1x70': { columna: 80, arqueta: 80 },
      '2x70': { columna: 150, arqueta: 150 },
      '1x100': { columna: 180, arqueta: 150 }
    },
    distanciaRecorridoUrbanaMaxM: 100,
    distanciaRecorridoIndustrialMaxM: 40,
    separacionFachadaMinM: 5,
    separacionFachadaMaxM: 15,
    caudalMinPorBocaLpm: 500,
    presionMinLlenadoCamionesBar: 1.0,
    presionMinImpulsionDirectaBar: 5.0
  },
  bieVigentes2025: {
    // Reforma literal DF 1.ª Diez RD 164/2025
    bie25mm: { norma: 'UNE-EN 671-1:2013', dnMm: 25, kMin: 42, longMaxMangueraM: 30, qMinLpm: 85, pDinamicaEntradaMinBar: 4.0, pDinamicaEntradaMaxBar: 9.0 },
    bie45mm: { norma: 'UNE-EN 671-2:2013', dnMm: 45, kMin: 85, longMaxMangueraM: 20, qMinLpm: 160, pDinamicaEntradaMinBar: 3.5, pDinamicaEntradaMaxBar: 9.0 },
    alturaMaxMontajeM: 1.50,
    distanciaMaxSalidaSectorM: 5.0,
    separacionMaxEntreBieM: 50.0,
    incrementoChorroRadioAccionM: 5.0,
    simultaneidadGeneral: 2,
    autonomiaMinutos: 60
  },
  rociadoresYAguaPulverizada: {
    rociadoresDiseno: 'UNE-EN 12845:2016+A1:2021',
    aguaPulverizadaDiseno: ['UNE 23501:1988', 'UNE 23502:1986', 'UNE 23503:1989', 'UNE 23504:1986', 'UNE 23505:1986', 'UNE 23506:1989', 'UNE 23507:1989'],
    conformidadProductos: {
      armonizadasDOUE_MarcadoCE_DoP: ['UNE-EN 12259-1', 'UNE-EN 12259-2', 'UNE-EN 12259-3', 'UNE-EN 12259-4', 'UNE-EN 12259-5', 'UNE-EN 12094-1', 'UNE-EN 12094-3', 'UNE-EN 54-2', 'UNE-EN 54-3', 'UNE-EN 54-4', 'UNE-EN 54-5'],
      noArmonizadaDOUE_MarcaConformidadENAC: {
        norma: 'UNE-EN 12259-9:2019 (Válvulas de alarma por inundación / diluvio)',
        requisito: 'Marca de conformidad a norma por organismo acreditado ENAC (Esquema tipo 5 o 3 s/ UNE-EN ISO/IEC 17067, Art. 5.2 RIPCI; plazo transitorio DT 6.ª.a hasta 10/05/2027) o evaluación técnica favorable Art. 5.3.'
      }
    }
  }
};

/**
 * TABLA DE RANGOS DE NIVEL DE RIESGO INTRÍNSECO (NRI) — RD 2267/2004 Tabla 1.3 y RD 164/2025 Tabla 1.3.1
 */
export const RSCIEI_NRI_RANGOS = [
  { nivel: 'BAJO', subnivel: 1, qsMinMjM2: 0,     qsMaxMjM2: 425,      qsMaxMcalM2_2004: 100 },
  { nivel: 'BAJO', subnivel: 2, qsMinMjM2: 425,   qsMaxMjM2: 850,      qsMaxMcalM2_2004: 200 },
  { nivel: 'MEDIO', subnivel: 3, qsMinMjM2: 850,  qsMaxMjM2: 1275,     qsMaxMcalM2_2004: 300 },
  { nivel: 'MEDIO', subnivel: 4, qsMinMjM2: 1275, qsMaxMjM2: 1700,     qsMaxMcalM2_2004: 400 },
  { nivel: 'MEDIO', subnivel: 5, qsMinMjM2: 1700, qsMaxMjM2: 3400,     qsMaxMcalM2_2004: 800 },
  { nivel: 'ALTO', subnivel: 6, qsMinMjM2: 3400,  qsMaxMjM2: 6800,     qsMaxMcalM2_2004: 1600 },
  { nivel: 'ALTO', subnivel: 7, qsMinMjM2: 6800,  qsMaxMjM2: 13600,    qsMaxMcalM2_2004: 3200 },
  { nivel: 'ALTO', subnivel: 8, qsMinMjM2: 13600, qsMaxMjM2: Infinity, qsMaxMcalM2_2004: Infinity }
];

export function clasificarNRI(qsMjM2) {
  for (const r of RSCIEI_NRI_RANGOS) {
    if (qsMjM2 <= r.qsMaxMjM2) return r;
  }
  return RSCIEI_NRI_RANGOS[RSCIEI_NRI_RANGOS.length - 1];
}

/**
 * UMBRALES DE EXIGENCIA DE ROCIADORES AUTOMÁTICOS — RD 164/2025 Anexo III apdo. 7.1.1 (y RD 2267/2004 apdo. 11)
 */
export const RSCIEI_2025_UMBRALES_ROCIADORES_M2 = {
  fabricacion: {
    A_V: { MEDIO: 500, ALTO: null },
    A_H: { MEDIO: 1500, ALTO: 750 },
    B:   { MEDIO: 2500, ALTO: 1000 },
    C:   { MEDIO: 3500, ALTO: 2000 }
  },
  almacenamiento: {
    A_V: { MEDIO: 300, ALTO: null },
    A_H: { MEDIO: 1000, ALTO: 600 },
    B:   { MEDIO: 1500, ALTO: 800 },
    C:   { MEDIO: 2000, ALTO: 1000 }
  }
};

/**
 * TABLA 2.1.1 RD 164/2025 — SUPERFICIE MÁXIMA CONSTRUIDA ADMISIBLE DE CADA SECTOR (m²)
 */
export const RSCIEI_2025_SUPERFICIE_MAX_SECTOR_M2 = {
  1: { A_V: 2000, A_H: 6000, B: 12000, C: Infinity },
  2: { A_V: 1000, A_H: 4000, B: 8000,  C: 12000 },
  3: { A_V: 500,  A_H: 3500, B: 7000,  C: 10000 },
  4: { A_V: 400,  A_H: 3000, B: 6000,  C: 8000 },
  5: { A_V: 300,  A_H: 2500, B: 5000,  C: 7000 },
  6: { A_V: null, A_H: 2000, B: 4000,  C: 6000 },
  7: { A_V: null, A_H: 1500, B: 3000,  C: 5000 },
  8: { A_V: null, A_H: null, B: null,  C: 4000 }
};

/**
 * HIDRANTES EXTERIORES — Caudales y Autonomías (RD 2267/2004 apdo. 7.3 y RD 164/2025 Tabla 3.3.3)
 */
export const RSCIEI_HIDRANTES_DEMANDA = {
  RD_2267_2004: {
    A: { BAJO: { qLpm: 500, tMin: 30 }, MEDIO: { qLpm: 1000, tMin: 60 }, ALTO: null },
    B: { BAJO: { qLpm: 500, tMin: 30 }, MEDIO: { qLpm: 1000, tMin: 60 }, ALTO: { qLpm: 1000, tMin: 90 } },
    C: { BAJO: { qLpm: 500, tMin: 30 }, MEDIO: { qLpm: 1500, tMin: 60 }, ALTO: { qLpm: 2000, tMin: 90 } },
    D: { BAJO: { qLpm: 1000, tMin: 30 }, MEDIO: { qLpm: 2000, tMin: 60 }, ALTO: { qLpm: 3000, tMin: 90 } }
  },
  RD_164_2025_impulsionDirecta: {
    A_H: { MEDIO: { qLpm: 1500, tMin: 60 }, ALTO: { qLpm: 2000, tMin: 90 } },
    B:   { MEDIO: { qLpm: 1500, tMin: 60 }, ALTO: { qLpm: 2000, tMin: 90 } },
    C:   { MEDIO: { qLpm: 1500, tMin: 60 }, ALTO: { qLpm: 2000, tMin: 90 } },
    D:   { MEDIO: { qLpm: 2000, tMin: 60 }, ALTO: { qLpm: 3000, tMin: 90 } }
  }
};

/**
 * CÁLCULO EXACTO DE SIMULTANEIDAD DE ABASTECIMIENTO DE AGUA
 * Implementa literalmente RD 2267/2004 Anexo III apdo. 6.1 y RD 164/2025 Anexo III apdo. 2.3.
 */
export function calcularSimultaneidadRSCIEI({
  reglamento = 'RD_164_2025', // 'RD_2267_2004' | 'RD_164_2025'
  qSistemaPrincipalLpm = 0,   // Caudal rociadores o agua pulverizada (el del foco único considerado)
  tSistemaPrincipalMin = 90,
  tieneHidrantesImpulsion = true,
  qHidrantesLpm = 1000,       // Ej. Tipo B Riesgo Alto (2004) = 1.000 L/min; Tipo B/C Riesgo Alto (2025) = 2.000 L/min
  tHidrantesMin = 90,
  tieneBIE = true,
  tipoBIEMm = 45
}) {
  const rPrincipalM3 = (qSistemaPrincipalLpm * tSistemaPrincipalMin) / 1000;
  const rHidrantesM3 = tieneHidrantesImpulsion ? (qHidrantesLpm * tHidrantesMin) / 1000 : 0;

  if (tieneHidrantesImpulsion && qSistemaPrincipalLpm > 0) {
    // Regla literal idéntica en RD 2267/2004 [1]+[2]+[3] y en RD 164/2025 Anexo III apdo. 2.3.a.ii:
    // Q_total = Q_rociadores/pulverizada + 0,5 * Q_hidrantes (mínimo Q_hidrantes)
    // R_total = R_rociadores/pulverizada + 0,5 * R_hidrantes (mínimo R_hidrantes)
    const qSimultaneoLpm = Math.max(qHidrantesLpm, qSistemaPrincipalLpm + 0.5 * qHidrantesLpm);
    const rSimultaneaM3 = Math.max(rHidrantesM3, rPrincipalM3 + 0.5 * rHidrantesM3);
    return {
      reglaAplicada: reglamento === 'RD_164_2025'
        ? 'RD 164/2025 Anexo III apdo. 2.3.a.ii (Q_sist + 0,5·Q_hidrantes; foco único apdo. 2.3.b)'
        : 'RD 2267/2004 Anexo III apdo. 6.1 [1]+[2]+[3] (Q_RA + 0,5·Q_H; R_RA + 0,5·R_H)',
      qSimultaneoLpm,
      qSimultaneoM3h: (qSimultaneoLpm * 60) / 1000,
      rSimultaneaM3
    };
  }

  if (tieneBIE && qSistemaPrincipalLpm > 0 && reglamento === 'RD_164_2025') {
    // RD 164/2025 apdo. 2.3.a.i (sin hidrantes, solo rociadores + BIE): se suma 1 única BIE más desfavorable
    const q1Bie = tipoBIEMm >= 45 ? 160 : 85;
    const r1BieM3 = (q1Bie * 60) / 1000;
    const qSimultaneoLpm = qSistemaPrincipalLpm + q1Bie;
    const rSimultaneaM3 = rPrincipalM3 + r1BieM3;
    return {
      reglaAplicada: 'RD 164/2025 Anexo III apdo. 2.3.a.i (Q_sist + Q_1_BIE)',
      qSimultaneoLpm,
      qSimultaneoM3h: (qSimultaneoLpm * 60) / 1000,
      rSimultaneaM3
    };
  }

  return {
    reglaAplicada: 'RD 2267/2004 apdo. 6.1 [1]+[3] (Q_RA; R_RA)',
    qSimultaneoLpm: qSistemaPrincipalLpm,
    qSimultaneoM3h: (qSistemaPrincipalLpm * 60) / 1000,
    rSimultaneaM3: rPrincipalM3
  };
}

/**
 * DISEÑO BASADO EN PRESTACIONES — RD 164/2025 Art. 10.3 y Anexo V
 */
export const RSCIEI_2025_DISENO_PRESTACIONAL = {
  articulo: 'RD 164/2025 Art. 5.1.b, Art. 10.3 y Anexo V',
  normasMetodologia: [
    'UNE-ISO 23932:2017 (Ingeniería de seguridad contra incendios. Principios generales)',
    'UNE-ISO 16733-1:2017 (Selección de escenarios de fuego de diseño y fuegos de diseño)',
    'UNE-ISO 16730-1:2017 (Verificación y validación de métodos de cálculo — marco V&V oficial de NIST FDS v6)'
  ],
  requisitosAdministrativos: [
    'Conformidad previa documental del titular del establecimiento',
    'Informe favorable de validación por tercera parte independiente emitido por Organismo de Control habilitado (RII Cat. 4)',
    'Acta de inspección inicial favorable sin defectos antes de la puesta en servicio (Art. 11.1.c, RII Cat. 3)'
  ]
};
