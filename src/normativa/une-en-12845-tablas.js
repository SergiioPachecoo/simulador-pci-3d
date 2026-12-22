/**
 * BASE DE DATOS NORMATIVA LITERAL — UNE-EN 12845:2016 (EN 12845:2015+AC:2016)
 * Extraída directamente del texto oficial AENOR en disco (06_UNE_EN_12845_2016_Rociadores_Automaticos.pdf).
 * PROHIBIDO alterar valores de memoria: motor determinista de auditoría y diseño PCI.
 */
(function (root) {
  'use strict';

  const UNE_EN_12845 = {
    codigo: 'UNE-EN 12845:2016',
    notaRIPCI: 'RIPCI (RD 513/2017 mod. por RD 164/2025) cita UNE-EN 12845:2016+A1:2021',
    titulo: 'Sistemas fijos de lucha contra incendios. Sistemas de rociadores automáticos. Diseño, instalación y mantenimiento',

    // Tabla 1 (pág. 32) — Alturas de almacenamiento máximas (m) para protección RO3
    tabla1_alturasMaxRO3: {
      condiciones: {
        proteccionMinimaSala: 'RO3',
        bloqueMaxArea_m2: 50,
        espacioLibreAlrededorBloque_m: 2.4
      },
      categorias: {
        I:   { ST1: 4.0, ST2_ST6: 3.5 },
        II:  { ST1: 3.0, ST2_ST6: 2.6 },
        III: { ST1: 2.1, ST2_ST6: 1.7 },
        IV:  { ST1: 1.2, ST2_ST6: 1.2 }
      }
    },

    // Tabla 2 (pág. 35) — Requisitos de protección y limitaciones ST1 a ST6
    tabla2_configuracionesST: {
      ST1: {
        descripcion: 'Libre o apilamiento en bloques',
        RO: { areaMaxBloque_m2: 50, pasilloMin_m: null, separacionBloque_m: 2.4 },
        RE: { areaMaxBloque_m2: 150, pasilloMin_m: null, separacionBloque_m: 2.4 }
      },
      ST2: {
        descripcion: 'Palés autoportantes en filas sencillas con pasillos >= 2,4 m',
        RO: { areaMaxBloque_m2: 50, pasilloMin_m: 2.4, separacionBloque_m: 2.4 },
        RE: { areaMaxBloque_m2: Infinity, pasilloMin_m: 2.4, separacionBloque_m: null }
      },
      ST3: {
        descripcion: 'Palés autoportantes en filas múltiples (incluyendo dobles)',
        RO: { areaMaxBloque_m2: 50, pasilloMin_m: null, separacionBloque_m: 2.4 },
        RE: { areaMaxBloque_m2: 150, pasilloMin_m: null, separacionBloque_m: 2.4 }
      },
      ST4: {
        descripcion: 'Estantería paletizada (beam pallet racking)',
        RO: { areaMaxBloque_m2: 50, pasilloMin_m: 1.2, separacionBloque_m: 2.4 },
        RE_sinInRack: {
          areaMaxBloque_m2: Infinity,
          pasilloMin_m: 1.2,
          distanciaMaxTechoSobreCarga_m: 4.0, // Nota c: si > 4 m se deben usar rociadores intermedios (o aplicar 7.2.2.3)
          recomendacion: 'Se recomienda protección en estantería en nivel intermedio (Nota b)'
        },
        RE_conInRack: [
          { pasillo_m: '<1.2', estanteriasImplicadas: 3 },
          { pasillo_m: '1.2..2.4', estanteriasImplicadas: 2 },
          { pasillo_m: '>=2.4', estanteriasImplicadas: 1 }
        ]
      },
      ST5: {
        descripcion: 'Estantes sólidos o abiertos de anchura <= 1 m',
        RO: { areaMaxBloque_m2: 50, pasilloMin_m: 1.2, separacionBloque_m: 2.4 },
        RE_sinInRack: { areaMaxBloque_m2: 150, pasilloMax_m: 1.2, separacionBloque_m: 2.4, distanciaMaxTechoSobreCarga_m: 4.0 },
        RE_conInRack_pasilloEstrecho: { areaMaxBloque_m2: 150, pasilloMax_m: 1.2, separacionBloque_m: 2.4, estanteriasImplicadas: 3 },
        RE_conInRack_pasilloAncho: { areaMaxBloque_m2: Infinity, pasilloMin_m: 1.2, estanteriasImplicadas: '1 o 2' }
      },
      ST6: {
        descripcion: 'Estantes sólidos o abiertos de anchura > 1 m y <= 6 m',
        RO: 'Se usa protección RE (salvo góndola <= 1,2 m con barrera sólida central A1/A2)',
        RE: { areaMaxBloque_m2: 150, pasilloMin_m: 1.2, separacionBloque_m: 2.4, requiereInRackOMamparasA1A2: true }
      }
    },

    // Tabla 3 (pág. 37) — Criterios de diseño para RL, RO y REP
    tabla3_criteriosRL_RO_REP: {
      RL:   { densidad_mm_min: 2.25, areaMojada_m2: 84,  areaSeca_m2: null, notaSeca: 'No permitida; se usa RO1' },
      RO1:  { densidad_mm_min: 5.0,  areaMojada_m2: 72,  areaSeca_m2: 90 },
      RO2:  { densidad_mm_min: 5.0,  areaMojada_m2: 144, areaSeca_m2: 180 },
      RO3:  { densidad_mm_min: 5.0,  areaMojada_m2: 216, areaSeca_m2: 270 },
      RO4:  { densidad_mm_min: 5.0,  areaMojada_m2: 360, areaSeca_m2: null, notaSeca: 'No permitida; se usa REP1' },
      REP1: { densidad_mm_min: 7.5,  areaMojada_m2: 260, areaSeca_m2: 325 },
      REP2: { densidad_mm_min: 10.0, areaMojada_m2: 260, areaSeca_m2: 325 },
      REP3: { densidad_mm_min: 12.5, areaMojada_m2: 260, areaSeca_m2: 325 },
      REP4: { densidad_mm_min: null, areaMojada_m2: null, areaSeca_m2: null, tipo: 'diluvio (fuera de alcance EN 12845; ver UNE 23501-23507)' }
    },

    // Tabla 4 (pág. 39) — Criterios de diseño para REA con protección SÓLO en cubierta o techo (LITERAL)
    // ¡VERIFICADO CONTRA PÁGINA 39 DE UNE-EN 12845:2016!
    tabla4_REA_soloTecho: {
      notaSecoAlterno: 'Evitar sistemas secos/alternos en REA; si se instalan, aumentar área de operación un 25%.',
      consultaAutoridadEdificioMayor_m: 12.0,
      espacioLibreExcesivo_7_2_2_3: {
        umbral_m: 4.0,
        opcion1: { primerMetroExtra_mm_min: 2.5, metrosSiguientes_mm_min: 1.0, factorKMinimo: 115 },
        opcion2: 'Instalar niveles intermedios de rociadores en estantería según 7.2.3'
      },
      ST1: [
        { densidad: 7.5,  area_m2: 260, hMax_m: { I: 5.3,  II: 4.1,  III: 2.9,  IV: 1.6 } },
        { densidad: 10.0, area_m2: 260, hMax_m: { I: 6.5,  II: 5.0,  III: 3.5,  IV: 2.0 } },
        { densidad: 12.5, area_m2: 260, hMax_m: { I: 7.6,  II: 5.9,  III: 4.1,  IV: 2.3 } },
        { densidad: 15.0, area_m2: 260, hMax_m: { I: null, II: 6.7,  III: 4.7,  IV: 2.7 } },
        { densidad: 17.5, area_m2: 260, hMax_m: { I: null, II: 7.5,  III: 5.2,  IV: 3.0 } },
        { densidad: 20.0, area_m2: 300, hMax_m: { I: null, II: null, III: 5.7,  IV: 3.3 } },
        { densidad: 22.5, area_m2: 300, hMax_m: { I: null, II: null, III: 6.3,  IV: 3.6 } },
        { densidad: 25.0, area_m2: 300, hMax_m: { I: null, II: null, III: 6.7,  IV: 3.8 } },
        { densidad: 27.5, area_m2: 300, hMax_m: { I: null, II: null, III: 7.2,  IV: 4.1 } },
        { densidad: 30.0, area_m2: 300, hMax_m: { I: null, II: null, III: null, IV: 4.4 } }
      ],
      ST2_ST4: [
        { densidad: 7.5,  area_m2: 260, hMax_m: { I: 4.7,  II: 3.4,  III: 2.2,  IV: 1.6 } },
        { densidad: 10.0, area_m2: 260, hMax_m: { I: 5.7,  II: 4.2,  III: 2.6,  IV: 2.0 } },
        { densidad: 12.5, area_m2: 260, hMax_m: { I: 6.8,  II: 5.0,  III: 3.2,  IV: 2.3 } },
        { densidad: 15.0, area_m2: 260, hMax_m: { I: null, II: 5.6,  III: 3.7,  IV: 2.7 } },
        { densidad: 17.5, area_m2: 260, hMax_m: { I: null, II: 6.0,  III: 4.1,  IV: 3.0 } },
        { densidad: 20.0, area_m2: 300, hMax_m: { I: null, II: null, III: 4.4,  IV: 3.3 } },
        { densidad: 22.5, area_m2: 300, hMax_m: { I: null, II: null, III: 4.8,  IV: 3.6 } },
        { densidad: 25.0, area_m2: 300, hMax_m: { I: null, II: null, III: 5.3,  IV: 3.8 } },
        { densidad: 27.5, area_m2: 300, hMax_m: { I: null, II: null, III: 5.6,  IV: 4.1 } },
        { densidad: 30.0, area_m2: 300, hMax_m: { I: null, II: null, III: 6.0,  IV: 4.4 } }
      ],
      ST3_ST5_ST6: [
        { densidad: 7.5,  area_m2: 260, hMax_m: { I: 4.7,  II: 3.4,  III: 2.2,  IV: 1.6 } },
        { densidad: 10.0, area_m2: 260, hMax_m: { I: 5.7,  II: 4.2,  III: 2.6,  IV: 2.0 } },
        { densidad: 12.5, area_m2: 260, hMax_m: { I: null, II: 5.0,  III: 3.2,  IV: 2.3 } },
        { densidad: 15.0, area_m2: 260, hMax_m: { I: null, II: null, III: null, IV: 2.7 } },
        { densidad: 17.5, area_m2: 260, hMax_m: { I: null, II: null, III: null, IV: 3.0 } }
      ]
    },

    // Tabla 5 (pág. 40) y Apdo. 7.2.3 / 12.5 — Rociadores intermedios (in-rack) + techo
    tabla5_techoConInRack: {
      maxInRackMismoPuestoControl: 50, // 7.2.3.1: si > 50 in-rack, puesto de control independiente
      densidadMinimaTecho_mm_min: 7.5,
      areaTecho_m2: 260,
      rociadoresSimultaneosPorNivel: 3,
      maxNivelesImplicados: 3,
      presionMinimaInRack_bar: { K80: 2.0, K115: 1.0 }, // 13.4.4 (nota en 7.2.3.4 cita 2,0 bar general K80; 13.4.4 precisa 1,00 bar K115 y 2,00 bar K80)
      distanciaVerticalMaxEntreNiveles_m: 3.5, // o 2 niveles, lo que sea menor (12.5.2)
      separacionHorizontalInRack: {
        Cat_I_II:  { dHorizMax_m: 3.75, productoHxVMax_m2: 9.8, ubicacion: 'cada 2ª chimenea transversal al tresbolillo' },
        Cat_III_IV:{ dHorizMax_m: 1.90, productoHxVMax_m2: 4.9, ubicacion: 'cada intersección de chimenea transversal' }
      },
      ST4: [
        { densidad: 7.5,  area_m2: 260, hMaxSobreNivelSuperior_m: { I: 3.5,  II: 3.4,  III: 2.2, IV: 1.6 } },
        { densidad: 10.0, area_m2: 260, hMaxSobreNivelSuperior_m: { I: null, II: null, III: 2.6, IV: 2.0 } },
        { densidad: 12.5, area_m2: 260, hMaxSobreNivelSuperior_m: { I: null, II: null, III: 3.2, IV: 2.3 } },
        { densidad: 15.0, area_m2: 260, hMaxSobreNivelSuperior_m: { I: null, II: null, III: 3.5, IV: 2.7 } }
      ],
      ST5_ST6: [
        { densidad: 7.5,  area_m2: 260, hMaxSobreNivelSuperior_m: { I: 3.5,  II: 3.4,  III: 2.2,  IV: 1.6 } },
        { densidad: 10.0, area_m2: 260, hMaxSobreNivelSuperior_m: { I: null, II: null, III: 2.6,  IV: 2.0 } },
        { densidad: 12.5, area_m2: 260, hMaxSobreNivelSuperior_m: { I: null, II: null, III: 3.2,  IV: 2.3 } },
        { densidad: 15.0, area_m2: 260, hMaxSobreNivelSuperior_m: { I: null, II: null, III: null, IV: 2.7 } }
      ]
    },

    // Cap. 8, 9 y 10 — Abastecimiento de agua y bombas
    abastecimientoYBombas: {
      duracionMinima_min: { RL: 30, RO: 60, REP: 90, REA: 90, ESFR: 60 },
      presionMaxima_bar: {
        generalEquiposYRociadores: 12.0, // 8.2.1 (salvo pruebas; impulsiones/subidas > 12 bar solo si h > 45 m)
        diferenciaAlturaMaxPorPuestoControl_m: 45.0
      },
      tiempoRellenadoDepositoTotal_h: 36,
      curvaBombaPrecalculada_10_7_2: { sobrecargaCaudalPct: 140, presionMinimaSobreDisenoPct: 70 },
      curvaBombaCalculada_10_7_3: { margenPresionSobreDesfavorable_bar: 0.5, cubreAreaMasFavorableEnNivelBajo: true },
      aspiracion_10_6_2: {
        enCarga:   { DN_min_mm: 65, vMax_m_s: 1.8, ejeMaxSobreNivelBajo_m: 2.0, fraccionCapacidadSobreEje: 2 / 3 },
        noEnCarga: { DN_min_mm: 80, vMax_m_s: 1.5, ejeMaxSobreNivelBajo_m: 3.2 },
        margenNPSH_m: 1.0 // NPSHd >= NPSHr + 1 m a Qmax
      },
      arranquePresostatos_10_7_5: { primeraBombaFracP0: 0.8, segundaBombaFracP0: 0.6, parada: 'solo manual', tiempoNominalMax_s: 15 },
      combustibleDieselHoras_10_9_6: { RL: 3, RO: 4, REP: 6, REA: 6 }
    },

    // Cap. 11 y 12 — Tamaño de instalaciones, cobertura y distancias de rociadores
    instalacionYSeparacion: {
      superficieMaxPorPuestoControl_m2_tabla17: { RL: 10000, RO: 12000, RE: 9000 },
      tiempoMaxEntregaAguaSeca_s_tabla18: { RL: 90, RO: 60, RE: 60 },
      espacioLibreMinBajoDeflector_m_12_1_2: { RL_RO_plano: 0.3, RL_RO_otros: 0.5, REP_REA: 1.0, ESFR: 1.0, CMSA: 1.0 },
      tabla19_coberturaMaxYDistancia: {
        RL:      { areaMax_m2: 21.0, normal_S_D_m: 4.6, tresbolillo_S_m: 4.6, tresbolillo_D_m: 4.6 },
        RO:      { areaMax_m2: 12.0, normal_S_D_m: 4.0, tresbolillo_S_m: 4.6, tresbolillo_D_m: 4.0 },
        REP_REA: { areaMax_m2: 9.0,  normal_S_D_m: 3.7, tresbolillo_S_m: 3.7, tresbolillo_D_m: 3.7 }
      },
      distanciaMinEntreRociadores_m: 2.0, // salvo pantalla 200x150 mm, in-rack o escaleras
      distanciaMaxAParedes_m_12_4_1: {
        normal: 2.0,
        tresbolillo: 2.3,
        vigasAbiertasOFachadaAbierta: 1.5,
        paredExteriorCombustibleOMetalica: 1.5 // ¡Clave en naves industriales de chapa/panel sándwich!
      },
      distanciaDeflectorBajoTecho_m_12_4_2: {
        optimoMin: 0.075,
        optimoMax: 0.15,
        maxTechoCombustible: 0.30,
        maxTechoEuroclaseA1_A2: 0.45
      },
      obstruccionesBajoPlataformasConductos_12_4_10: {
        rectangularPegadoPared_anchoMayor_m: 0.8,
        rectangularAislado_anchoMayor_m: 1.0,
        circularPegadoPared_diamMayor_m: 1.0,
        circularAislado_diamMayor_m: 1.2
      },
      espaciosOcultos_5_4: { alturaObligatoriaMayor_m: 0.8 }
    },

    // Cap. 13 y 14 — Cálculo hidráulico Hazen-Williams, velocidades, presiones mínimas y factores K
    hidraulicaYRociadores: {
      hazenWilliamsExponenteQ: 1.85,
      hazenWilliamsExponenteD: 4.87,
      constanteFriccion_bar: 6.05e5,
      gradienteEstatico_bar_por_m: 0.098,
      tabla22_coeficienteC: {
        hierroFundido: 100,
        hierroDuctil: 110,
        aceroDulce: 120,
        aceroGalvanizado: 120,
        cementoCentrifugado: 130,
        hierroFundidoRevestidoCemento: 130,
        aceroInoxidable: 140,
        cobre: 140,
        fibraVidrioReforzado: 140
      },
      velocidadMaxima_m_s_13_2_3: {
        valvulasCaudalimetrosFiltros: 6.0,
        cualquierOtroPuntoTuberia: 10.0
      },
      tabla23_longitudesEquivalentes_C120_m: {
        DN_mm: [20, 25, 32, 40, 50, 65, 80, 100, 150, 200, 250],
        codoRoscado90:   [0.76, 0.77, 1.0,  1.2,  1.5,  1.9,  2.4,  3.0,  4.3,  5.7,  7.4],
        codoSoldado90:   [0.30, 0.36, 0.49, 0.56, 0.69, 0.88, 1.1,  1.4,  2.0,  2.6,  3.4],
        codoRoscado45:   [0.34, 0.40, 0.55, 0.66, 0.76, 1.0,  1.3,  1.6,  2.3,  3.1,  3.9],
        teOCruzRamal:    [1.3,  1.5,  2.1,  2.4,  2.9,  3.8,  4.8,  6.1,  8.6,  11.0, 14.0],
        compuertaRecta:  [null, null, null, null, 0.38, 0.51, 0.63, 0.81, 1.1,  1.5,  2.0],
        retencionOscil:  [null, null, null, null, 2.4,  3.2,  3.9,  5.1,  7.2,  9.4,  12.0],
        retencionSeta:   [null, null, null, null, 12.0, 19.0, 19.7, 25.0, 35.0, 47.0, 62.0],
        mariposa:        [null, null, null, null, 2.2,  2.9,  3.6,  4.6,  6.4,  8.6,  9.9],
        esfera:          [null, null, null, null, 16.0, 21.0, 26.0, 34.0, 48.0, 64.0, 84.0],
        factorConversionC: { 100: 0.714, 110: 0.85, 120: 1.00, 130: 1.16, 140: 1.33 }
      },
      equilibrioMallas_13_2_5_2: { toleranciaAnillo_mbar: 1.0, toleranciaUnion_l_min: 0.1 },
      presionMinimaDescargaRociador_bar_13_4_4: {
        RL: 0.70,
        RO: 0.35,
        REP_REA_techo: 0.50,
        REA_inRack_K115: 1.00,
        REA_inRack_K80: 2.00
      },
      tabla37a_factoresKPermitidos: {
        RL: { K: [57] },
        RO: { K: [80, 115] },
        REP_REA_techo_densidadHasta10: { K: [80, 115, 160] },
        REP_REA_techo_densidadMayor10: { K: [115, 160] }, // ¡OJO: a > 10 mm/min en techo REA se exige K >= 115!
        REA_inRack: { K: [80, 115] }
      },
      tabla37b_coloresAmpolla: {
        57: 'naranja', 68: 'rojo', 79: 'amarillo', 93: 'verde', 100: 'verde',
        121: 'azul', 141: 'azul', 163: 'malva', 182: 'malva', 204: 'negro'
      },
      tabla38_sensibilidad: {
        enEstanterias: ['Rápida'], // ¡En in-rack solo se admite Respuesta Rápida!
        techoSobreInRack: 'Sensibilidad igual o más lenta que los situados en estanterías',
        accionPreviaTipoA: ['Normalizada A', 'Especial']
      },
      rociadoresRepuestoMin_20_1_4: { RL: 6, RO: 24, REP_REA: 36 }
    },

    // Anexo G (pág. 151–157) — Riesgos especiales (Inflamables, Aerosoles, Contenedores PP/PE, Palés)
    anexoG_riesgosEspeciales: {
      liquidosInflamables_G4: {
        clases: {
          1: 'FP >= 100 °C',
          2: 'FP < 100 °C',
          3: 'FP < 35 °C',
          4: 'FP < 21 °C y BP < 35 °C'
        },
        bidonesMetalicos_20a208L_ST4_tablaG3: {
          areaOperacionTecho_m2: 450,
          clase1_horiz: { inRackCadaNivel: 12, densidadTecho: 10 },
          clase1_vert:  { inRackCadaNivel: 6,  densidadTecho: 10 },
          clase2_horiz: { inRackCadaNivel: 6,  densidadTecho: 25 },
          clase2_vert:  { inRackCadaNivel: 1,  densidadTecho: 10 },
          clase3_horiz: { inRackCadaNivel: 3,  densidadTecho: 25 },
          clase3_vert:  { inRackCadaNivel: 1,  densidadTecho: 10 },
          clase4_ambos: { inRackCadaNivel: 1,  densidadTecho: 25 }
        }
      },
      contenedoresPP_PE_G8: {
        clasificacion: 'REA Categoría IV',
        ST4: { dHorizInRackMax_m: 1.5, dVertInRackMax_m: 2.0, sensibilidadTecho: 'Especial', sensibilidadInRack: ['Especial', 'Rápida'], espumogenoAFFF: true },
        otros: { hMaxTotal_m: 3.0, hMaxPorPale_m: 1.0, paleNoInflamable: true, tapaCerradaSuperior: true, espumogenoAFFF: true }
      }
    },

    // Anexo P (pág. 179–206) — Rociadores ESFR (Supresión temprana)
    anexoP_ESFR: {
      excluidos: ['aerosoles', 'líquidos inflamables y combustibles', 'neumáticos enrejados', 'velas', 'ventilación automática de humos'],
      pendienteMaximaCubiertaGrados_P8_1: 9.5,
      pendienteMaximaCubiertaPct_P8_1: 17.0, // 170 mm/m = 17,0 % (invalida ESFR directo en cubiertas > 17% sin falso techo no combustible)
      velocidadMaxAireEnRociador_m_s_P8_5: 1.52,
      tipoInstalacion_P9_1: 'Solo tubería mojada',
      factoresK_P17: [200, 240, 242, 320, 360],
      rociadoresDiseno_P10_4: { techoMayor4_5m: 12, techoMenorIgual4_5m: 6, disposicion12: '4 rociadores en 3 ramales adyacentes' },
      duracionMinima_min_P12_3: 60,
      chimeneasMin_m_P7_1: { longitudinal: 0.15, transversal: 0.15 }
    },

    /**
     * Consulta determinista de Tabla 4 (REA sólo en techo).
     * Devuelve { permitido, densidadMin_mm_min, area_m2, hMaxTabla_m, motivo } sin inventar jamás valores.
     */
    consultarTabla4SoloTecho: function (configST, categoria, alturaAlmacenamiento_m, densidadPropuesta_mm_min) {
      const grupo = configST === 'ST1' ? this.tabla4_REA_soloTecho.ST1
        : (configST === 'ST2' || configST === 'ST4') ? this.tabla4_REA_soloTecho.ST2_ST4
        : this.tabla4_REA_soloTecho.ST3_ST5_ST6;

      const filasValidas = grupo.filter(f => f.hMax_m[categoria] !== null && f.hMax_m[categoria] !== undefined);
      const maxAbsoluto = filasValidas.length ? Math.max(...filasValidas.map(f => f.hMax_m[categoria])) : 0;

      // Buscar la primera fila que cubra alturaAlmacenamiento_m
      const filaMinimaRequerida = filasValidas.find(f => alturaAlmacenamiento_m <= f.hMax_m[categoria] + 1e-6);

      if (!filaMinimaRequerida) {
        return {
          cumpleSoloTecho: false,
          superaLimiteTabla4: true,
          hMaxAbsolutaSoloTecho_m: maxAbsoluto,
          densidadRequerida_mm_min: null,
          areaRequerida_m2: null,
          motivo: `En ${configST} Categoría ${categoria}, la altura máxima absoluta con rociadores sólo en techo (Tabla 4 UNE-EN 12845:2016) es ${maxAbsoluto.toFixed(1)} m. Para ${alturaAlmacenamiento_m.toFixed(2)} m es OBLIGATORIO instalar rociadores intermedios (in-rack, apdo. 7.2.3 y Tabla 5) o reducir altura.`
        };
      }

      if (densidadPropuesta_mm_min !== undefined && densidadPropuesta_mm_min !== null) {
        const filaConDensidadPropuesta = filasValidas
          .filter(f => f.densidad <= densidadPropuesta_mm_min + 1e-6)
          .pop();
        const hPermitidaConPropuesta = filaConDensidadPropuesta ? filaConDensidadPropuesta.hMax_m[categoria] : 0;
        const cumple = alturaAlmacenamiento_m <= hPermitidaConPropuesta + 1e-6;
        return {
          cumpleSoloTecho: cumple,
          superaLimiteTabla4: false,
          hMaxConDensidadPropuesta_m: hPermitidaConPropuesta,
          hMaxAbsolutaSoloTecho_m: maxAbsoluto,
          densidadRequerida_mm_min: filaMinimaRequerida.densidad,
          areaRequerida_m2: filaMinimaRequerida.area_m2,
          motivo: cumple
            ? `Cumple Tabla 4 UNE-EN 12845:2016 (${configST} Cat. ${categoria}): a ${densidadPropuesta_mm_min.toFixed(1)} mm/min se admite hasta ${hPermitidaConPropuesta.toFixed(1)} m (>= ${alturaAlmacenamiento_m.toFixed(2)} m) sobre ${filaMinimaRequerida.area_m2} m².`
            : `No cumple con ${densidadPropuesta_mm_min.toFixed(1)} mm/min: en Tabla 4 (${configST} Cat. ${categoria}), ${densidadPropuesta_mm_min.toFixed(1)} mm/min limita la altura a ${hPermitidaConPropuesta.toFixed(1)} m (< ${alturaAlmacenamiento_m.toFixed(2)} m). Sin in-rack se requieren ${filaMinimaRequerida.densidad.toFixed(1)} mm/min sobre ${filaMinimaRequerida.area_m2} m² (o instalar rociadores in-rack según Tabla 5).`
        };
      }

      return {
        cumpleSoloTecho: true,
        superaLimiteTabla4: false,
        hMaxAbsolutaSoloTecho_m: maxAbsoluto,
        densidadRequerida_mm_min: filaMinimaRequerida.densidad,
        areaRequerida_m2: filaMinimaRequerida.area_m2,
        motivo: `Tabla 4 UNE-EN 12845:2016 (${configST} Cat. ${categoria}, h=${alturaAlmacenamiento_m.toFixed(2)} m): exige mínimo ${filaMinimaRequerida.densidad.toFixed(1)} mm/min en ${filaMinimaRequerida.area_m2} m².`
      };
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = UNE_EN_12845;
  }
  root.UNE_EN_12845 = UNE_EN_12845;
})(typeof window !== 'undefined' ? window : globalThis);


export const UNE_EN_12845_LIMITES_HIDRAULICOS = {
  presionMinRociadorBar: { RL: 0.70, RO: 0.35, REA: 0.35, RN: 0.50, inRack: 0.50 },
  velocidadMaxValvulasCaudalimetrosMs: 6.0,
  velocidadMaxRestoTuberiaMs: 10.0
};

export const UNE_EN_12845_ANEXO_G_ESPECIALES = globalThis.UNE_EN_12845.anexoG_riesgosEspeciales;
export const UNE_EN_12845_ANEXO_P_ESFR = globalThis.UNE_EN_12845.anexoP_ESFR;

export function consultarTabla4SoloTecho(configST, categoria, alturaAlmacenamientoM) {
  const db = globalThis.UNE_EN_12845;
  const r = db.consultarTabla4SoloTecho(configST, categoria, alturaAlmacenamientoM);
  const grupo = configST === 'ST1' ? db.tabla4_REA_soloTecho.ST1
    : (configST === 'ST2' || configST === 'ST4') ? db.tabla4_REA_soloTecho.ST2_ST4
    : db.tabla4_REA_soloTecho.ST3_ST5_ST6;
  const fila = grupo.find(f => f.hMax_m[categoria] != null && alturaAlmacenamientoM <= f.hMax_m[categoria] + 1e-6);
  return {
    ...r,
    permitidoSoloTecho: !!r.cumpleSoloTecho,
    densidadMinMmMin: r.densidadRequerida_mm_min,
    areaOperacionM2: r.areaRequerida_m2,
    topeTabla4SoloTechoM: r.hMaxAbsolutaSoloTecho_m,
    alturaMaxPermitidaConEsaFilaM: fila ? fila.hMax_m[categoria] : r.hMaxAbsolutaSoloTecho_m
  };
}
