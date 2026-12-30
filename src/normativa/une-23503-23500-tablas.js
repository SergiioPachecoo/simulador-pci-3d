/**
 * BASE DE DATOS NORMATIVA LITERAL — UNE 23503:1989 (Agua Pulverizada) + UNE 23500:2012 (Abastecimiento PCI)
 * Extraída directamente de los textos oficiales AENOR en disco:
 * - 09_UNE_23503_1989_Agua_Pulverizada_Diseno_e_Instalaciones.pdf
 * - 15_UNE_23500_Abastecimiento_Agua_Contra_Incendios.pdf
 */
(function (root) {
  'use strict';

  const UNE_23503_1989 = {
    codigo: 'UNE 23503:1989',
    serieCompletaRIPCI: ['UNE 23501:1988', 'UNE 23502:1986', 'UNE 23503:1989', 'UNE 23504:1986', 'UNE 23505:1986', 'UNE 23506:1989', 'UNE 23507:1989'],
    titulo: 'Sistemas fijos de agua pulverizada. Diseño e instalaciones',

    densidadesDiseno_L_min_m2: {
      extincionGeneral_5_1b: { min: 8.0, max: 20.0, nota: 'Enfriamiento superficial no apto para líquidos con punto de inflamación < 60 °C salvo emulsificación/dilución/vapor' },
      controlFuegoYFugas_5_2: {
        areasConPosiblesFugas: 20.0,
        bombasYDispositivosTrasiegoInflamables: 20.0, // sobre proyección en planta (apdo. 5.2, pág. 3: aplicable a islas de descarga/trasiego cisternas)
        nota: 'Proyección de agua pulverizada sola expresamente contemplada para control del fuego y fugas hasta consumo, corte de fuga o reparación'
      },
      proteccionRadiacionCalor_5_3: {
        minimaGeneral_5_3_1: 2.0,
        tiempoMaximoDescargaEfectivaTrasDeteccion_s: 30,
        recipientesNoAisladosParedesYTecho_5_3_2: 10.0, // distancia vertical máx entre anillos <= 3,5 m
        faldonesNoAisladosRecipientes_5_3_2: 4.0,
        estructurasAceroHorizontalesYVerticales_5_3_3: { densidad_L_min_m2: 4.0, distanciaMaxEntreBoquillas_m: 3.0 },
        tuberiasYConductosMetalicos_5_3_3: 4.0,
        bandejasCablesSinBlindaje_5_3_3: { normal: 12.0, conPantallaMetalicaORespuestaRapida: 6.0, tiempoMaxAgua_s: 15 },
        transformadores_5_3_4: { envolventePrismatica: 10.0, sueloNoAbsorbente: 6.0 },
        cintasTransportadoras_5_3_5: 10.0
      }
    },

    limitesHidraulicosYConstructivos: {
      caudalMaximoSistemaAislado_L_min_cap6: 11350,
      velocidadMaximaTuberia_m_s_11_1: 8.0, // ¡Límite estricto UNE 23503 apdo. 11.1: <= 8,0 m/s!
      materialAguasAbajoValvulaControl_11_2: 'Acero galvanizado obligatorio desde válvula de control hasta boquillas',
      uniones_11_3: {
        hasta_2_5_pulgadas_DN65: 'Accesorios roscados',
        mayor_2_5_pulgadas: 'Soldadura según código + galvanizado posterior de partes soldadas'
      },
      drenajeZanjaCapacidad_8_2_1: {
        mangueras_L_min_m2: 13.0,
        aguaPulverizadaMax_L_min_m2: 26.0,
        pendienteMinDesnivelPct_8a: 1.0,
        dimensionMinZanja_m_8_1: { ancho: 0.90, profundidad: 0.45, pendienteMinPct: 1.0 }
      },
      filtros_cap13: {
        filtroTuberiaPrincipalSiToberaMenor_mm: 9.5,
        filtroEspecialSiToberaMenor_mm: 6.5,
        filtroIndividualPorBoquillaSiToberaMenor_mm: 3.0
      },
      manometrosObligatorios_cap14: [
        'Conexión cerca de la boquilla hidráulicamente más desfavorable/remota (11.3)',
        'Debajo del asiento de la válvula automática indicando presión residual con válvula de ensayo abierta (14.a)',
        'En la conexión del suministro de agua con la válvula automática (14.b)'
      ]
    }
  };

  const UNE_23500_ABA = {
    codigoBaseEnDisco: 'UNE 23500:2012',
    notaRIPCI: 'RIPCI (RD 513/2017 mod. RD 164/2025) actualiza referencia a UNE 23500:2021 con notas en Apéndice Anexo I',
    categorizacionTabla2: {
      soloBIE_menorIgual600Lmin: 'III',
      soloRL_menorIgual600Lmin: 'III',
      hidrantesOBIE_mayor600_menorIgual2500Lmin: 'II',
      RO_menorIgual2500Lmin: 'II',
      RE_Espuma_AguaPulverizada_oDemandaMayor2500Lmin: 'I',
      exigeAbastecimientoDobleCatI_si: [
        'Longitud en línea recta desde abastecimiento al punto más alejado > 2.000 m',
        'Superficie total protegida con rociadores automáticos > 250.000 m²',
        'Lo exige la reglamentación específica en vigor (RSCIEI / APQ)'
      ]
    },
    curvaYPrestacionesBombas_6_4_2: {
      sobrecargaCaudalFactor: 1.40, // 140% de Qnb
      presionMinimaEnSobrecargaFactor: 0.70, // >= 70% de Pn a 1,4 x Qnb
      presionMaximaImpulsion_bar: 15.0, // 6.4.2.2 (sin superar límites de sistemas alimentados: 12 bar rociadores EN 12845, 9 bar BIE RIPCI)
      NPSHr_maximoEnQnb_m: 5.0,
      margenNPSHd_en_1_4_Qnb_m: 1.0, // NPSHd >= NPSHr + 1 m para 1,4 x Qnb
      aspiracionEnCarga:   { DN_min_mm: 65, vMax_m_s: 1.8, ejeMaxSobreNivelMin_m: 2.0, dosTerciosSobreEje: true },
      aspiracionNoEnCarga: { DN_min_mm: 80, vMax_m_s: 1.5, ejeMaxSobreNivelMin_m: 3.2 },
      circuitoPruebas_6_4_3_4_1: { rangoCaudalimetroPctQnb: [20, 160], vMaxEnQnb_m_s: 4.0 },
      presostatosArranque_6_4_3_5: {
        jockeyArranqueFracP0: 0.90,
        primeraPrincipalFracP0: 0.80,
        segundaPrincipalFracP0: 0.60,
        paradaBombasPrincipales: 'Únicamente manual'
      },
      autonomiaMotorElectricoHoras_6_4_4_2: 6,
      autonomiaCombustibleDieselHoras_6_4_5_6: 6,
      tiempoPlenoFuncionamientoArranqueMax_s: 15,
      depositoCapacidadReducidaTabla9: {
        autonomiaMenor30min_pctV: 30,
        autonomia30a89min_pctV: 50,
        autonomiaMayorIgual90min_pctV: 70
      }
    }
  };

  const paquete = { UNE_23503_1989, UNE_23500_ABA };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = paquete;
  }
  root.UNE_23503_1989 = UNE_23503_1989;
  root.UNE_23500_ABA = UNE_23500_ABA;
})(typeof window !== 'undefined' ? window : globalThis);


export const UNE_23503_1989_AGUA_PULVERIZADA = {
  ...globalThis.UNE_23503_1989,
  velocidadMaximaTuberiaMs: 8.0
};

export const UNE_23500_ABASTECIMIENTO = globalThis.UNE_23500_ABA;
