// ============================================================================
// MOTOR NORMATIVO DETERMINISTA — RD 656/2017 (REGLAMENTO APQ E ITCs MIE APQ-0 A 10)
// Fuente verificada página a página:
//  - 05_RD_656_2017_Reglamento_APQ_ITCs_BOE_Consolidado.pdf (BOE-A-2017-8755)
// Cero estimaciones por memoria de IA: tablas literales Tabla I, APQ-1 (Art. 4, 20,
// 22, 24-32, Cuadro III-1..III-6, Cuadro V-1) y APQ-10 (Art. 9, 10, 18-26, Tabla 1, Tabla II).
// ============================================================================

export const RD_656_2017_META = {
  norma: 'Real Decreto 656/2017, de 23 de junio (Reglamento de Almacenamiento de Productos Químicos — RAPQ)',
  boe: 'BOE-A-2017-8755 (Consolidado)',
  entradaEnVigor: '2017-10-25',
  deroga: ['RD 379/2001', 'RD 2016/2004', 'RD 105/2010'],
  inspeccionPeriodicaOcaAnios: 5,
  revisionPeriodicaAnual: 1,
  seguroResponsabilidadCivilMinEur: 400000
};

/**
 * TABLA I DEL ART. 2.1.c RD 656/2017 — Umbrales de exclusión (Col. 5) y Proyecto (Col. 6)
 * Regla de suma de cocientes independiente por Parte 2 (físicos), Parte 3 (salud) y Parte 4 (medio ambiente).
 */
export const RAPQ_TABLA_I_UMBRALES = [
  { clpPart: 2, seccion: '2.2', clase: 'Gases inflamables Cat. 1/2', hCodes: ['H220', 'H221'], unidad: 'kg_o_Nm3', col5Aplicacion: 0, col6Proyecto: 175, itc: 'APQ-5 / APQ-10' },
  { clpPart: 2, seccion: '2.3', clase: 'Aerosoles inflamables Cat. 1/2', hCodes: ['H222', 'H223'], unidad: 'kg', col5Aplicacion: 50, col6ProyectoInterior: 300, col6ProyectoExterior: 500, itc: 'APQ-10' },
  { clpPart: 2, seccion: '2.3', clase: 'Aerosoles no inflamables Cat. 3', hCodes: ['H229'], unidad: 'kg', col5Aplicacion: 200, col6Proyecto: 1000, itc: 'APQ-10' },
  { clpPart: 2, seccion: '2.4', clase: 'Gases comburentes Cat. 1', hCodes: ['H270'], unidad: 'kg_o_Nm3', col5Aplicacion: 0, col6Proyecto: 700, itc: 'APQ-5 / APQ-10' },
  { clpPart: 2, seccion: '2.6', clase: 'Líquidos inflamables Cat. 1 y 2', hCodes: ['H224', 'H225'], unidad: 'L', col5Aplicacion: 50, col6ProyectoInterior: 300, col6ProyectoExterior: 500, itc: 'APQ-1 / APQ-10' },
  { clpPart: 2, seccion: '2.6', clase: 'Líquidos inflamables Cat. 3', hCodes: ['H226'], unidad: 'L', col5Aplicacion: 250, col6ProyectoInterior: 3000, col6ProyectoExterior: 5000, itc: 'APQ-1 / APQ-10' },
  { clpPart: 2, seccion: '2.7', clase: 'Sólidos inflamables Cat. 1', hCodes: ['H228_CAT1'], unidad: 'kg', col5Aplicacion: 500, col6Proyecto: 2500, itc: 'APQ-10' },
  { clpPart: 2, seccion: '2.7', clase: 'Sólidos inflamables Cat. 2 (ej. Hexamina H228)', hCodes: ['H228', 'H228_CAT2'], unidad: 'kg', col5Aplicacion: 1000, col6Proyecto: 5000, itc: 'APQ-10' },
  { clpPart: 2, seccion: '2.8', clase: 'Autorreactivas Tipo B–F', hCodes: ['H241', 'H242'], unidad: 'kg', col5Aplicacion: 5, col6Proyecto: 150, itc: 'APQ-9' },
  { clpPart: 2, seccion: '2.9-2.10', clase: 'Pirofóricos líquidos/sólidos Cat. 1', hCodes: ['H250'], unidad: 'kg_o_L', col5Aplicacion: 0, col6Proyecto: 50, itc: 'APQ-10' },
  { clpPart: 2, seccion: '2.11', clase: 'Calentamiento espontáneo Cat. 1 y 2', hCodes: ['H251', 'H252'], unidad: 'kg_o_L', col5Aplicacion: 50, col6Proyecto: 300, itc: 'APQ-10' },
  { clpPart: 2, seccion: '2.12', clase: 'Contacto con agua -> gases inflamables Cat. 1-3', hCodes: ['H260', 'H261'], unidad: 'kg_o_L', col5Aplicacion: 50, col6Proyecto: 300, itc: 'APQ-10' },
  { clpPart: 2, seccion: '2.13', clase: 'Líquidos comburentes Cat. 1 / 2 / 3', hCodes: ['H271', 'H272'], unidad: 'L', col5Aplicacion: 500, col6Proyecto: 2500, itc: 'APQ-10' },
  { clpPart: 2, seccion: '2.14', clase: 'Sólidos comburentes Cat. 1 / 2 / 3', hCodes: ['H271_SOL', 'H272_SOL'], unidad: 'kg', col5Aplicacion: 750, col6Proyecto: 2500, itc: 'APQ-10' },
  { clpPart: 2, seccion: '2.15', clase: 'Peróxidos orgánicos Tipo B–F', hCodes: ['H241_ORG', 'H242_ORG'], unidad: 'kg', col5Aplicacion: 5, col6Proyecto: 150, itc: 'APQ-9' },
  { clpPart: 2, seccion: '2.16', clase: 'Corrosivos para metales Cat. 1', hCodes: ['H290'], unidad: 'kg_o_L', col5Aplicacion: 1000, col6Proyecto: 5000, itc: 'APQ-6 / APQ-10' },
  { clpPart: 3, seccion: '3.1', clase: 'Toxicidad aguda Cat. 1', hCodes: ['H300', 'H310', 'H330'], unidad: 'kg_o_L', col5Aplicacion: 50, col6Proyecto: 250, itc: 'APQ-7 / APQ-10' },
  { clpPart: 3, seccion: '3.1', clase: 'Toxicidad aguda Cat. 2', hCodes: ['H300_CAT2', 'H310_CAT2', 'H330_CAT2'], unidad: 'L', col5Aplicacion: 150, col6Proyecto: 1250, itc: 'APQ-7 / APQ-10' },
  { clpPart: 3, seccion: '3.1', clase: 'Toxicidad aguda Cat. 3 y 4', hCodes: ['H301', 'H311', 'H331', 'H302', 'H312', 'H332'], unidad: 'L', col5Aplicacion: 600, col6Proyecto: 5000, itc: 'APQ-7 / APQ-10' },
  { clpPart: 3, seccion: '3.2', clase: 'Corrosión cutánea Cat. 1A / 1B / 1C', hCodes: ['H314'], unidad: 'L', col5Aplicacion: 200, col6Proyecto: 800, itc: 'APQ-6 / APQ-10' },
  { clpPart: 3, seccion: '3.4-3.10', clase: 'Sensibilizantes / CMR / STOT (ej. H317 Hexamina)', hCodes: ['H317', 'H334', 'H340', 'H350', 'H360', 'H370', 'H372'], unidad: 'kg_o_L', col5Aplicacion: 1000, col6Proyecto: 5000, itc: 'APQ-10' },
  { clpPart: 4, seccion: '4.1', clase: 'Peligros medio ambiente acuático H400/H410-H413', hCodes: ['H400', 'H410', 'H411', 'H412', 'H413'], unidad: 'kg_o_L', col5Aplicacion: 1000, col6Proyecto: 5000, itc: 'APQ-10' }
];

/**
 * ITC MIE APQ-1 — LÍQUIDOS INFLAMABLES Y COMBUSTIBLES EN RECIPIENTES FIJOS (> 3.000 L) Y CARGADEROS
 */
export const APQ1_REGLAS = {
  clasificacionClases: {
    A1: { desc: 'Licuados Pv(15 °C) > 1 bar abs almacenados a T < 0 °C' },
    A2: { desc: 'Licuados Pv(15 °C) > 1 bar abs almacenados a T >= 0 °C' },
    B1: { flashPointMaxC: 38, desc: 'Punto de inflamación Pi < 38 °C (incluye H224, H225 y H226 con Pi < 38 °C)' },
    B2: { flashPointMinC: 38, flashPointMaxExclC: 55, desc: '38 °C <= Pi < 55 °C (o Pi > 55 °C calentados por encima de su Pi)' },
    C:  { flashPointMinC: 55, flashPointMaxC: 100, desc: '55 °C <= Pi <= 100 °C' }
  },
  aplicacionCargaderosArt2_2: {
    aplicaAunqueVayaDirectoAProceso: true,
    cita: 'ITC MIE APQ-1 Art. 2.2 párr. 3: Se aplicará también esta ITC a las estaciones de carga y descarga de contenedores, vehículos o vagones cisterna de líquidos inflamables y combustibles, aunque la carga o descarga sea hacia o desde instalaciones de proceso.'
  },
  categoriasProteccionAguaArt25: {
    umbralesM3: {
      cat1: { A: 20, B1: 50, B2: 100, C: 500 },
      cat2: { A: 60, B1: 100, B2: 200, C: 1000 },
      cat3: { A: 200, B1: 500, B2: 500, C: 2000 }
    },
    autonomiaHoras: { cat1: 1.0, cat2: 1.5, cat3: 3.0 },
    presionRedMinBar: { cat1_lanza: 3.5, cat1_boquilla: 1.0, cat2_redAnillo: 7.0, cat3_redAnillo: 7.0 },
    caudalMinAbsolutoCat3M3h: 100,
    distanciaMaxHidranteM: 40
  },
  cuadroV1EnfriamientoTanques: {
    claseA_incendiadoYVecinos_LpmM2: 3.0,   // 0,18 m³/h·m² (< 10 m si <= 200 m³; < 30 m si > 200 m³)
    claseA_mismoCubetoResto_LpmM2: 1.0,     // 0,06 m³/h·m²
    claseBC_incendiadoPerimetro_LpmPorMetro: 15.0, // 0,90 m³/h por metro de perímetro
    claseBC_vecinosRadio15mO1_5R_sobreCuartoSuperficie: {
      techoFijoB1_LpmM2: 5.0,               // 0,30 m³/h·m² sobre 1/4 superficie
      techoFijoB2C_LpmM2: 2.0,              // 0,12 m³/h·m² sobre 1/4 superficie
      techoFlotanteMenor7500_LpmM2: 3.0,    // 0,18 m³/h·m²
      techoFlotanteMayor7500_LpmM2: 2.0     // 0,12 m³/h·m²
    },
    reduccionAislamientoTermicoFactor: 0.5,
    notaCargaderosCisternas: 'APQ-1 Cuadro V-1 tabula tanques fijos; en cargaderos exige hidrantes <40 m (Art. 25.4), extintores <=15 m (Art. 29), pulsador alarma <25 m (Art. 30), ducha/lavaojos <=10 m (Art. 49), plataforma pendiente >=1% con sumidero sifónico fuera de proyección capaz de evacuar derrame + caudal agua pulverizada (Art. 22 y 35.1.a), remitiendo el diseño hidráulico del sistema fijo de agua pulverizada a normas UNE del RIPCI (UNE 23501-23507 / NFPA 15).'
  },
  cubetosArt20: {
    unRecipientePct: 100,
    variosRecipientesMayorPct: 100,
    variosRecipientesGlobalPct: 10,
    pendienteMinPct: 1.0,
    alturaParedMaxNormalM: 1.8,
    distanciaTanqueBordeMinM: 1.0
  },
  plataformaCargaderoArt22_35: {
    pendienteMinPct: 1.0,
    sumideroFueraProyeccionVehiculo: true,
    cierreSifonicoCortafuegos: true,
    puestaATierraEnclavadaOAlarma: true,
    distanciaMaxPulsadorAlarmaM: 25,
    distanciaMaxDuchaLavaojosM: 10,
    resistenciaFuegoEstructuraSoporteMin: 'R 180'
  }
};

/**
 * ITC MIE APQ-10 — ALMACENAMIENTO EN RECIPIENTES MÓVILES (<= 3.000 L)
 */
export const APQ10_REGLAS = {
  separacionPilaIndependienteM: 1.2,
  retencionLiquidosArt10: {
    mayorRecipientePct: 100,
    totalAlmacenadoPct: 10,
    zocaloEstancoSueloRetencionMm: 100,
    obligacionRetencionAguasExtincion: true,
    cita: 'ITC MIE APQ-10 Art. 10.1.d, 10.2 y 17: Retención >= máx(100% mayor recipiente, 10% total) + retención/drenaje seguro justificado en proyecto para las aguas contaminadas de extinción de incendios.'
  },
  tablaII_InflamablesArt21_1: [
    { hCodes: ['H224', 'H220'], alturaMaxPilaSinExtFijaM: 2.7, alturaMaxPilaConExtFijaM: 5.4, volMaxPilaR250M3: 7.5, volMaxPilaR3000M3: 15.0, distPropAjenaM: 10, distViaPublicaM: 5, distEdifPropioM: 5, prohibidoSotano: true },
    { hCodes: ['H225', 'H221'], alturaMaxPilaSinExtFijaM: 3.6, alturaMaxPilaConExtFijaM: 7.2, volMaxPilaR250M3: 25.0, volMaxPilaR3000M3: 30.0, distPropAjenaM: 10, distViaPublicaM: 5, distEdifPropioM: 5, prohibidoSotano: false },
    { hCodes: ['H226', 'H222', 'H223', 'H228'], alturaMaxPilaSinExtFijaM: 4.5, alturaMaxPilaConExtFijaM: 9.0, volMaxPilaR250M3: 75.0, volMaxPilaR3000M3: 75.0, distPropAjenaM: 5, distViaPublicaM: 5, distEdifPropioM: 5, prohibidoSotano: false }
  ],
  reglaCriticaMasDeUnaPilaEnAltura: {
    cita: 'ITC MIE APQ-10 Art. 21.1 Tabla II Nota 2: En el caso en que haya más de una pila en altura de productos inflamables (H220-H226, H228), se deberán instalar sistemas fijos de extinción de incendios automáticos.',
    exigeExtincionFijaAutomatica: true
  },
  armariosSeguridadArt21_2: {
    norma: 'UNE-EN 14470-1 Tipo 90',
    capacidadMaxTotalL: 500,
    sublimiteH220_H221_L: 100,
    sublimiteH222_H225_L: 250,
    sublimiteH226_L: 500,
    extintorMinimo: '34 A 144 B',
    equivalenciaSectorIncendios: true
  },
  // Matriz Tabla 1 Art. 19 APQ-10 ('S' = compatible en sector, 'I' = almacenamiento independiente obligatorio)
  matrizTabla1AlmacenamientoConjunto: {
    grupos: {
      G1: 'Aerosoles inflamables (H222, H223)',
      G2: 'Líquidos y gases inflamables (H220, H221, H224, H225, H226)',
      G3: 'Sólidos inflamables (H228 — ej. Hexamina)',
      G4: 'Pirofóricos y calentamiento espontáneo (H250, H251, H252)',
      G5: 'Contacto con agua desprende gases inflamables (H260, H261)',
      G6: 'Comburentes (H270, H271, H272)',
      G7: 'Corrosivos (H290, H314)',
      G8: 'Tóxicos NO inflamables ni combustibles',
      G9: 'Tóxicos inflamables o combustibles',
      G10: 'Otros peligrosos (H302, H315, H317-H319, H334-H336, CMR, H400-H413)'
    },
    // Nota clave Nave 12: G3 (Hexamina H228) + G2 (Líquidos inflamables H225/H226) = 'S' en APQ-10 Tabla 1,
    // PERO Art. 9.2 obliga a clasificar toda la estantería por la clase más restrictiva y UNE-EN 12845 Anexo G exige protección específica para líquidos inflamables!
    celda(gA, gB) {
      if (gA === gB) return gA === 'G7' ? 'S (Nota A: ácidos/bases en cubetos y estanterías separadas)' : 'S';
      const pair = [gA, gB].sort().join('+');
      const compatibles = new Set([
        'G1+G2', 'G1+G7', 'G1+G10',
        'G2+G3', 'G2+G7', 'G2+G9', 'G2+G10',
        'G3+G7', 'G3+G9', 'G3+G10',
        'G6+G8', 'G6+G10',
        'G7+G8', 'G7+G9', 'G7+G10',
        'G8+G9', 'G8+G10'
      ]);
      if (pair === 'G2+G6' || pair === 'G2+G8') return 'I (Nota B: salvo armarios Tipo 90 UNE-EN 14470-1)';
      if (pair === 'G2+G7') return 'S (Nota C: salvo envases frágiles sin cubetos separados)';
      return compatibles.has(pair) ? 'S' : 'I';
    }
  }
};
