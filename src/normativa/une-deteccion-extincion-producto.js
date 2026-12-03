// ============================================================================
// MOTOR NORMATIVO DETERMINISTA — SERIE UNE 23501–23507, NFPA 15, DETECCIÓN Y PRODUCTO EN
// Fuentes oficiales leídas íntegramente desde disco:
//  - 07_UNE_23501_1988, 08_UNE_23502_1986, 10_UNE_23504_1986, 11_UNE_23505_1986,
//    12_UNE_23506_1989, 13_UNE_23507_1989, 25/25b_NFPA_15
//  - 14_UNE_23007_14_2014, 16/16b_UNE_EN_54_5+A1, 17_UNE_EN_12094_1, 18_UNE_EN_12094_3
//  - 19_UNE_EN_12259_1 a 23_UNE_EN_12259_5
// ============================================================================

export const SERIE_UNE_23501_23507_COMPLETA = {
  UNE_23501_1988: {
    norma: 'UNE 23-501-88 (Generalidades)',
    alcanceExclusivoBoquillasFijas: true,
    tempMaxAceroConAislamientoC: { estructura: 454, recipientesCerrados: 180, fijacionAislamiento: 'RF 120 + M0' },
    prohibicionAplicacionDirecta: [
      'Materiales reactivos con el agua (sodio, carburo cálcico, H260/H261)',
      'Gases licuados a temperaturas criogénicas',
      'Líquidos a muy alta temperatura con riesgo de slopover/espumación violenta sin evaluación específica'
    ],
    // Tabla 1 pág. 4: Distancias mínimas a equipos eléctricos en tensión no aislados (altitud <= 1.000 m)
    distanciasElectricasTabla1: [
      { kvLinea: 15,  bilKv: 110, distMinM: 0.15 },
      { kvLinea: 23,  bilKv: 150, distMinM: 0.20 },
      { kvLinea: 34.5, bilKv: 200, distMinM: 0.30 },
      { kvLinea: 46,  bilKv: 250, distMinM: 0.38 },
      { kvLinea: 69,  bilKv: 350, distMinM: 0.58 },
      { kvLinea: 115, bilKv: 550, distMinM: 0.94 },
      { kvLinea: 138, bilKv: 650, distMinM: 1.11 },
      { kvLinea: 161, bilKv: 750, distMinM: 1.32 },
      { kvLinea: 230, bilKv: 1050, distMinM: 1.93 },
      { kvLinea: 380, bilKv: 1550, distMinM: 3.04 }
    ]
  },
  UNE_23502_1986: {
    norma: 'UNE 23-502-86 (Componentes del sistema)',
    operacionAutomaticaConMandoManual: true,
    tuberiaGalvanizadaObligatoria: true,
    presionMinTrabajoBar: 12.0,
    prohibicionJuntasElasticasExpuestasAlFuego: true,
    supervisionAlarmaValvulaBloqueoCerrada: true,
    disparoManualMaxFuerzaN: 180,
    disparoManualMaxRecorridoMm: 350,
    manometroFondoEscalaMinFactor: 2.0,
    tamizFiltroPrincipalMm: 3.0
  },
  UNE_23504_1986: {
    norma: 'UNE 23-504-86 (Ensayos de recepción)',
    velocidadMinLavadoAcometidaMs: 3.0,
    caudalesLavadoTablaLpm: { 100: 1475, 150: 3325, 200: 5895, 250: 9225, 300: 13305 },
    pruebaHidrostatica: { presionClasicaBar: 13.8, presionEN12845Bar: 15.0, factorPmax: 1.5, duracionHoras: 2.0 },
    tiemposMaxRespuestaSeg: {
      deteccionAAperturaValvulaFuegoReal: 20,
      deteccionAAperturaValvulaEnsayo: 40,
      deteccionADescargaEfectivaBoquillaRemota: 30,
      bandejasCablesDensidadReducida: 15
    }
  },
  UNE_23505_1986: {
    norma: 'UNE 23-505-86 (Mantenimiento)',
    inspeccionVisualGeneral: 'Semanal',
    limpiezaFiltrosYBoquillas: 'Tras cada funcionamiento y al menos Anual',
    ensayoValvulaDiluvioYDeteccion: 'Anual',
    ensayoCaudalDescargaRealSalidaLibre: 'Quinquenal (cada <= 5 años)'
  },
  UNE_23506_1989: {
    norma: 'UNE 23-506-89 (Planos y cálculos hidráulicos)',
    constanteHazenWilliamsLiteralUNE: 616252, // p [bar/m] = 616252 * Q^1.85 / (C^1.85 * d^4.87)
    constanteHazenWilliamsSIExacta: 605000,   // NFPA 15 / UNE-EN 12845 / CYPE
    presionDinamicaFormula: 'Pv [bar] = 0.1 * v^2 / (2 * g); Pn = Pt - Pv',
    umbralIncluirPresionDinamicaNFPA15: 'Incluir Pv en uniones laterales cuando Pv > 5% de Pt (v > 3.13 * sqrt(Pt[bar]) m/s)',
    prohibicionPlacasOrificioEquilibradoBoquillas: true, // Apdo. 2.2.7.g
    coeficienteC: { aceroNegroHumedo: 120, aceroGalvanizado: 120, fundicionRevestidaCemento: 140, cobre: 140 },
    // Tabla 2 pág. 10: Longitudes equivalentes (m) para C=120 Acero Sch. 40
    longitudesEquivalentesTabla2M: {
      codo90Normal:    { 20: 0.61, 25: 0.61, 32: 0.91, 40: 1.22, 50: 1.52, 65: 1.83, 80: 2.13, 100: 3.05, 125: 3.66, 150: 4.27, 200: 5.49 },
      teOCruzCambioDir:{ 20: 1.22, 25: 1.52, 32: 1.83, 40: 2.44, 50: 3.05, 65: 3.66, 80: 4.57, 100: 6.10, 125: 7.62, 150: 9.15, 200: 10.67 },
      valvulaCompuerta:{ 50: 0.30, 65: 0.30, 80: 0.30, 100: 0.61, 125: 0.61, 150: 0.91, 200: 1.22 },
      valvulaMariposa: { 50: 1.83, 65: 2.13, 80: 3.05, 100: 3.66, 125: 2.74, 150: 3.05, 200: 3.66 }
    }
  },
  UNE_23507_1989: {
    norma: 'UNE 23-507-89 (Equipos de detección automática en agua pulverizada)',
    alturaMinNivelSuperiorDeteccionSobreEquipoM: 0.30,
    factorEspaciamientoExteriorGratingsNFPA15: 0.50,
    tiempoMaxRespuestaFuegoPrevistoSeg: 20,
    tiempoMaxRespuestaEnsayoSeg: 40
  },
  NFPA_15_CARGADEROS_CISTERNAS: {
    norma: 'NFPA 15 (Caps. 6, 7 y 8 — referencia internacional para islas de cisternas ADR)',
    tasaDerramePlataforma_LpmM2: 12.2,         // 0.30 gpm/ft² (7.3.3)
    tasaBrazosManguerasBombasTrasiego_LpmM2: 20.4, // 0.50 gpm/ft² (7.3.1.3 / UNE 23503: 20.0 L/min·m²)
    tasaEnfriamientoEnvolventeCisterna_LpmM2: 10.2, // 0.25 gpm/ft² (7.4.2)
    reglaEcuadorCisternaHorizontal: 'Las superficies por debajo del ecuador de una cisterna cilíndrica horizontal NO se consideran humectables por escurrimiento (rundown): requieren boquillas inferiores directas además de las superiores (7.4.2.4).',
    tasaPilaresAceroCargadero_LpmM2: 10.2,
    tasaVigasHorizontalesAcero_LpmM2: 4.1,
    presionMinBoquillaExteriorObligatoriaBar: 1.40, // 20 psi (8.1.2)
    presionRecomendadaVientoOrificioPequenoBar: 2.07, // 30 psi (A.8.1.2)
    separacionMaxBoquillasGeneralM: 3.0
  }
};

export const DETECCION_EXTINCION_PRODUCTO_EN = {
  UNE_23007_14_2014: {
    superficieMaxZonaM2: 1600,
    maxDetectoresFalloSimple: 32,
    coberturaCalor_SL_gt_30: { Sv_m2: 20, Dmax_m: 3.2, Sv_extincionFija50Pct_m2: 10, Dmax_extincionFija50Pct_m: 2.2 },
    coberturaHumo_SL_gt_80_h_le_6: { Sv_m2: 60, Dmax_m: 5.5, Sv_extincionFija50Pct_m2: 30, Dmax_extincionFija50Pct_m: 3.9 },
    distanciaMinParedM: 0.50,
    espacioLibreObstaculosM: 0.50,
    nivelSonoroSirenaMinDba: 65,
    bateriasFormula: 'C_nueva [Ah] = 1.25 * (I_reposo * 72h + I_alarma * 0.5h) (reducible a 30h con supervisión remota + mant. <24h)'
  },
  UNE_EN_54_5: {
    clasesTermicas: {
      A1: { tipicaC: 25, maxAmbC: 50, dispMinC: 54, dispMaxC: 65 },
      A2: { tipicaC: 25, maxAmbC: 50, dispMinC: 54, dispMaxC: 70 },
      B:  { tipicaC: 40, maxAmbC: 65, dispMinC: 69, dispMaxC: 85 },
      C:  { tipicaC: 55, maxAmbC: 80, dispMinC: 84, dispMaxC: 100 }, // <- Tarado 88 °C Fenwal corresponde a rango Clase C!
      D:  { tipicaC: 70, maxAmbC: 95, dispMinC: 99, dispMaxC: 115 }
    }
  },
  UNE_EN_12094_1_Y_3: {
    retardoPreDescargaAjustableMaxSeg: 60,
    pasoMaxAjusteRetardoSeg: 5,
    disparoManualPD: { color: 'AMARILLO', dobleAccion: true, enclavado: true, omiteCoincidenciaZonas: true },
    paroManualPP: { color: 'AZUL', dobleAccion: true, autorreiniciableHombreMuerto: true, prevaleceEnPreDescarga: true },
    supervisionBobinaSolenoideCortoYAbiertoMaxSeg: 100
  },
  UNE_EN_12259_SERIE: {
    parte1_Rociadores: {
      pasoEsferaMinMm: 8.0,
      coloresAmpolla: { 57: 'Naranja', 68: 'Rojo', 79: 'Amarillo', 93: 'Verde', 100: 'Verde', 121: 'Azul', 141: 'Azul', 163: 'Malva' },
      rtiRespuestaRapidaMax: 50,
      rtiRespuestaEspecialMax: 80,
      rtiRespuestaEstandarA: [80, 200]
    },
    parte2_ValvulaAlarmaMojada: {
      presionNominalMinBar: 12.0,
      caudalNoAlarmaMaxLpm: 10,
      caudalAlarmaContinuaLpm: [80, 300],
      retardoCamaraSeg: [5, 90],
      perdidaCargaMaxA5msBar: 0.4
    },
    parte4_GongHidromecanico: {
      presionMinArranqueBar: 0.35,
      factorKMax: 20,
      nivelSonoroPromedio3m_2a10bar_MinDba: 85
    },
    parte5_DetectorFlujo: {
      caudalNoAlarmaMaxLpm: 10,
      caudalAlarmaMinLpm: 80,
      retardoMaxGolpeArieteSeg: 30,
      perdidaCargaMaxA5msBar: 0.2
    }
  }
};
