/**
 * REGLAS Y DICTÁMENES VALIDADOS DE VERIFICACIÓN PREVIA PCI — INSTALACIONES DEMO (NAVE 12 Y PARKING CAMIONES)
 * Contraste técnico verificado contra UNE-EN 12845:2016 (Tabla 4 real pág. 39), RD 2267/2004,
 * RD 164/2025, RD 513/2017 (Guía Técnica v4 jun-2025), UNE 23500, UNE 23503:1989 e ITC MIE APQ-1 (RD 656/2017).
 */
(function (root) {
  'use strict';

  const DICTAMEN_TECNICO_VALIDADO = {
    planta: {
      titular: 'Complejo Industrial (Proyecto Demo)',
      emplazamiento: 'Polígono Industrial · Sector Químico-Logístico',
      proyectoBaseLegalizado: 'Proyecto General de Abastecimiento Legalizado de Planta',
      abastecimientoComun: {
        reserva_m3: 600,
        grupoBombeo_m3_h: 300,
        grupoBombeo_L_min: 5000,
        alturaManometrica_bar: 9.5,
        limiteSobrecarga140Pct_m3_h: 420.0,
        limiteSobrecarga140Pct_L_min: 7000.0
      }
    },

    nave12_rociadores: {
      id: 'nave_12',
      titulo: 'Nave 12 — Rociadores Automáticos (Cubierta + Bajo Altillo)',
      hallazgos: [
        {
          id: 'N12-01',
          estado: 'CONDICIONADO',
          severidad: 'alta',
          apartadoNorma: 'UNE-EN 12845:2016 Tabla 4 (pág. 39), Anexo B/C, Anexo G.4/G.8 y Anexo P.8.1',
          titulo: 'Estanterías ST4 a 5,60 m (15,0 mm/min en 260 m²) frente a Hexamina en FIBC + 4.000 kg Inflamables',
          explicacionTecnica:
            'En la Tabla 4 real de UNE-EN 12845:2016, 15,0 mm/min (260 m²) en estantería paletizada ST4 cubre hasta 5,60 m únicamente para Categoría II (REA2, parámetro heredado del proyecto general de planta). ' +
            'En Categoría III (ST4), 15,0 mm/min limita la altura sin in-rack a 3,70 m, y alcanzar 5,60 m sin in-rack exigiría 27,5 mm/min sobre 300 m²; en Categoría IV el máximo absoluto sin in-rack es 4,40 m a 30,0 mm/min. ' +
            'Si en inspección OCA se constatan 50.000 kg de hexamina en Big-Bags plásticos (FIBC PP) o 4.000 kg de líquidos inflamables subidos a estanterías de 5,60 m, se reclasificará a Cat. III/IV o Anexo G.4/G.8. ' +
            'Además, la pendiente de cubierta del 27,7 % (> 9,5° = 17,0 % de Anexo P.8.1) impide instalar rociadores ESFR sólo en techo sin falso techo resistente.',
          opcionesRemediacion: [
            {
              codigo: 'N12-01-A',
              etiqueta: 'Opción A (Operativa/APQ): Segregar los 4.000 kg de inflamables a sala/cubeto APQ específico y limitar en ST4 a mercancía REA2 (<= 5,60 m) o altura Cat. III <= 3,70 m'
            },
            {
              codigo: 'N12-01-B',
              etiqueta: 'Opción B (Ingeniería PCI): Añadir niveles intermedios de rociadores in-rack respuesta rápida K80/K115 (UNE-EN 12845 apdo. 7.2.3 y Tabla 5, o Tabla G.3 si hay bidones metálicos inflamables)'
            }
          ]
        },
        {
          id: 'N12-02',
          estado: 'CONDICIONADO',
          severidad: 'media',
          apartadoNorma: 'RD 2267/2004 Anexo III apdo. 6.2 + UNE 23500:2012 apdo. 6.4.2.2 + UNE-EN 12845 apdo. 8.1.1',
          titulo: 'Simultaneidad de abastecimiento (Q_CYPE = 5.995,4 L/min + 50 % Hidrantes = 6.995,4 L/min; Reserva 629,6 m³ > 600 m³)',
          explicacionTecnica:
            'El RD 2267/2004 (Anexo III, apdo. 6.2) exige sumar rociadores + 50 % de hidrantes (1.000 L/min), sin sumar BIEs adicionales. ' +
            'No obstante, al arrojar el cálculo hidráulico completo CYPE un caudal real de 5.995,4 L/min (frente al teórico 15 × 260 = 3.900 L/min), la suma simultánea asciende a 6.995,4 L/min (419,7 m³/h = 139,9 % de la bomba de 300 m³/h, rozando el límite del 140 % de UNE 23500) y demanda para 90 min un volumen de 539,6 + 90 = 629,6 m³ (> 600 m³ disponibles).',
          opcionesRemediacion: [
            {
              codigo: 'N12-02-A',
              etiqueta: 'Instalar placa de orificio calibrada o válvula reguladora de presión en la acometida DN 150 de Nave 12 para ajustar la presión de entrada al punto de diseño y contener Q_rociadores <= 5.000 L/min (Reserva total <= 540 m³ < 600 m³)'
            }
          ]
        },
        {
          id: 'N12-03',
          estado: 'CUMPLE_CON_MEJORA',
          severidad: 'baja',
          apartadoNorma: 'UNE-EN 12845:2016 apdo. 15.1, 16.1–16.2, Anexo H y UNE-EN 12259-2/-4/-5',
          titulo: 'Alineación documental del Puesto de Control Húmedo DN 150 en Cuadro de Materiales y supervisión eléctrica (tamper)',
          explicacionTecnica:
            'El apartado 9.1 de la Memoria sí describe el puesto de control húmedo completo conforme a EN 12259-2 (válvula de corte principal, válvula de alarma de retención, cámara de retardo, motor hidráulico con gong EN 12259-4, detector de flujo EN 12259-5 y manómetros B y C). ' +
            'Conviene reflejar el conjunto íntegro en el Cuadro de Materiales del Anexo I e incluir expresamente contacto supervisor (tamper) en la válvula de corte DN 150 y presostato de alarma.',
          opcionesRemediacion: [
            {
              codigo: 'N12-03-A',
              etiqueta: 'Unificar redacción del Cuadro de Materiales con el apdo. 9.1 añadiendo supervisión eléctrica (tamper EN 12845 Anexo H.2.2) y presostato de alarma'
            }
          ]
        }
      ]
    },

    camiones_aguaPulverizada: {
      id: 'parking_camiones',
      titulo: 'Parking / Isla de Descarga de Camiones Cisterna APQ-1 — Agua Pulverizada (16 Boquillas Abiertas)',
      hallazgos: [
        {
          id: 'CAM-01',
          estado: 'NO_CUMPLE_DOCUMENTAL',
          severidad: 'alta',
          apartadoNorma: 'UNE 23503:1989 apdo. 5.2 (20,0 L/min·m²) + UNE 23506:1989 (Coherencia Memoria / CYPE)',
          titulo: 'Discrepancia de Factor K en Isla de Camiones: CYPE calculado con K = 40 vs Memoria/Materiales K = 33,1',
          explicacionTecnica:
            'Para control de fugas/fuego en trasiego de inflamables (64 m²), UNE 23503:1989 apdo. 5.2 exige >= 20,0 mm/min (1.280 L/min). ' +
            'El listado CYPE se calculó con boquilla K = 40 (1.274,3 L/min a P_min = 4,56 bar => 19,91 ~ 20,0 mm/min). Si en obra/OCA se contrasta la boquilla K = 33,1 del Cuadro de Materiales a los 4,56 bar impresos en CYPE, resulta q = 33,1 × √4,56 = 70,7 L/min/boquilla (1.131 L/min => 17,67 mm/min < 20,0 mm/min), generando reparo inmediato (en Inflamables 48 pulv. no afecta porque exigen 10 mm/min y K = 33,1 da 16,99 mm/min).',
          opcionesRemediacion: [
            {
              codigo: 'CAM-01-A',
              etiqueta: 'Especificar en Memoria y Cuadro de Materiales de Camiones boquilla abierta K = 40 / K = 40,3 (o Tyco Model D3 nº 24 de K = 43,2, 160°, 1/2") para coherencia 1:1 con CYPE (>= 20,0 mm/min a 4,56 bar)'
            }
          ]
        },
        {
          id: 'CAM-02',
          estado: 'NO_CUMPLE_DOCUMENTAL',
          severidad: 'media',
          apartadoNorma: 'RD 513/2017 (RIPCI) Anexo I — Trazabilidad de certificados de producto en obra',
          titulo: 'Atribución errónea de marca en Cuadro de Materiales («Viking Modelo D3» en lugar de «Tyco Modelo D3 o equivalente»)',
          explicacionTecnica:
            'El pulverizador abierto Protectospray Model D3 es fabricado por Tyco Fire Protection Products, no por Viking. Mantener «Viking Modelo D3» en el Cuadro de Materiales del Anexo I provoca contradicción documental al entregar fichas técnicas y certificados en recepción OCA.',
          opcionesRemediacion: [
            {
              codigo: 'CAM-02-A',
              etiqueta: 'Corregir en el Cuadro de Materiales del Anexo I (Camiones e Inflamables) a «Pulverizador abierto tipo Tyco Protectospray Modelo D3 o equivalente»'
            }
          ]
        },
        {
          id: 'CAM-03',
          estado: 'CONDICIONADO',
          severidad: 'media',
          apartadoNorma: 'RD 513/2017 Anexo I + Guía Técnica RIPCI v4 (jun-2025) + UNE-EN 54-5:2017+A1:2019 + UNE-EN 12259-9:2019',
          titulo: 'Exigencia de Marcado CE (DoP UNE-EN 54-5) además de certificado ATEX en detectores térmicos y norma UNE-EN 12259-9 en válvula de diluvio',
          explicacionTecnica:
            'En España/UE no basta certificado americano UL/FM ni solo certificado ATEX para el detector térmico de disparo: el conjunto detector puntual de calor ATEX debe aportar Declaración de Prestaciones (DoP) y Marcado CE conforme a UNE-EN 54-5:2017+A1:2019 además de certificación ATEX (Directiva 2014/34/UE). Asimismo, la actualización del RIPCI incorpora UNE-EN 12259-9:2019 para válvulas de alarma de diluvio.',
          opcionesRemediacion: [
            {
              codigo: 'CAM-03-A',
              etiqueta: 'Exigir en pliego de compra y Cuadro de Materiales conjunto detector térmico ATEX con doble conformidad (Marcado CE DoP UNE-EN 54-5 + ATEX Ex d/Ex ia) y válvula de diluvio conforme a RIPCI vigente'
            }
          ]
        },
        {
          id: 'CAM-04',
          estado: 'CUMPLE',
          severidad: 'info',
          apartadoNorma: 'UNE 23503:1989 apdos. 5.2, 5.3 y 8 + RD 656/2017 ITC MIE APQ-1 Cuadro V-1',
          titulo: 'Idoneidad legal del sistema de Agua Pulverizada sola en trasiego de fenol/formaldehído y alcance del drenaje a cubeto remoto',
          explicacionTecnica:
            'La proyección de agua pulverizada sola a >= 20 L/min·m² es plenamente reglamentaria según UNE 23503:1989 (apdo. 5.2 control del fuego/fugas en trasiego y apdo. 5.3 refrigeración contra radiación) y el Cuadro V-1 de la ITC MIE APQ-1, especialmente tratándose de fenol de alto punto de inflamación y disoluciones acuosas de formaldehído. La evacuación de caudal (> 1.300 L/min) hacia cubeto remoto corresponde al proyecto de obra civil / expediente APQ, por lo que no procede inventar cotas de sumideros en la Memoria PCI.',
          opcionesRemediacion: []
        }
      ]
    },

    oficinas_pl4_rociadores: {
      id: 'planta_4_oficinas',
      titulo: 'Planta 4 — Sala de Oficinas y Reuniones (18 Rociadores Colgantes K-80 · RO3)',
      hallazgos: [
        {
          id: 'OFI-01',
          estado: 'CONDICIONADO',
          severidad: 'alta',
          apartadoNorma: 'UNE-EN 12845:2016+A1:2021 apdo. 13.2.2 (v <= 6,0 m/s en válvulas/puesto de control)',
          titulo: 'Velocidad elevada en acometida y Puesto de Control Reducido DN 50 (v = 7,57 m/s > 6,0 m/s)',
          explicacionTecnica:
            'El colector de entrada y el puesto de control reducido DN 50 transportan los 1.060,2 L/min completos a 7,57 m/s, perdiendo 3,26 bar entre la acometida #19 (4,12 bar) y la te interior #41 (0,86 bar). ' +
            'Según UNE-EN 12845 apdo. 13.2.2, la velocidad del agua a través de válvulas, retenedores y caudalímetros no debe superar 6,0 m/s (admitiéndose 10,0 m/s únicamente en tuberías aguas abajo). Ampliar el tramo de acometida y puesto de control a DN 65 reduce la velocidad por debajo de 4,8 m/s y ahorra más de 1,8 bar de pérdida de carga.',
          opcionesRemediacion: [
            {
              codigo: 'OFI-01-A',
              etiqueta: 'Ampliar tramo de acometida y puesto de control de DN 50 -> DN 65 mm (o activar Variante v.2 Anillo Mallado DN 65)'
            }
          ]
        },
        {
          id: 'OFI-02',
          estado: 'CONDICIONADO',
          severidad: 'media',
          apartadoNorma: 'UNE-EN 12845:2016+A1:2021 Tabla 22 (Constante Hazen-Williams C = 120 para acero galvanizado)',
          titulo: 'Cálculo CYPE ejecutado con factor C = 150 en tubería de acero galvanizado EN 10255 L2',
          explicacionTecnica:
            'El listado hidráulico CYPE emplea C = 150 (propio de cobre, acero inoxidable o plástico), mientras que la Tabla 22 de UNE-EN 12845 fija obligatoriamente C = 120 para acero galvanizado en instalaciones húmedas. ' +
            'Al recalcular la red ramificada v.1 con C = 120 manteniendo DN 50, el rociador #9 baja de 0,46 bar a 0,38 bar (49,4 L/min = 5,14 mm/min, al límite de 5,0 mm/min); en cambio, con acometida DN 65 y anillo cerrado (v.2), supera holgadamente 0,80 bar incluso a C = 120.',
          opcionesRemediacion: [
            {
              codigo: 'OFI-02-A',
              etiqueta: 'Recalcular y validar red bajo C = 120 reglamentario combinando acometida DN 65 / malla cerrada'
            }
          ]
        },
        {
          id: 'OFI-03',
          estado: 'CUMPLE_CON_MEJORA',
          severidad: 'baja',
          apartadoNorma: 'UNE-EN 12845 apdo. 12.4.6, apdo. 15 y Anexo H + RD 513/2017 (RIPCI)',
          titulo: 'Posición de deflectores en malla espacial tubular, supervisión eléctrica (tamper) y marca comercial en mediciones',
          explicacionTecnica:
            'Los 18 rociadores colgantes K = 80 (68 °C) en retícula de 3,10 × 3,10 m (9,61 m² <= 12,0 m² Tabla 19) deben situar su deflector libre de interferencia con los nudos y diagonales de la malla espacial blanca (UNE-EN 12845 apdo. 12.4.6). ' +
            'Asimismo, el puesto de control reducido debe incorporar válvula de corte supervisada (tamper), detector de flujo UNE-EN 12259-5 y válvula de prueba al final de red (orificio K = 80), añadiendo «o equivalente» a las referencias comerciales del cuadro de materiales.',
          opcionesRemediacion: []
        }
      ]
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = DICTAMEN_TECNICO_VALIDADO;
  }
  root.DICTAMEN_TECNICO_VALIDADO = DICTAMEN_TECNICO_VALIDADO;
})(typeof window !== 'undefined' ? window : globalThis);


export const DICTAMEN_TECNICO_VALIDADO = globalThis.DICTAMEN_TECNICO_VALIDADO;
