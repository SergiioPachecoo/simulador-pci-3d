// ============================================================================
// SISTEMA INTERACTIVO DE EXPLICACIONES AL PASAR EL RATÓN (HOVER TOOLTIPS)
// + ANALIZADOR FORENSE DE CAUSA RAÍZ DE FALLOS / DÉFICIT Y SOLUCIÓN EN 1 CLIC
// ============================================================================

import { solveHydraulicNetwork } from './hydraulic-engine.js';

// Catálogo exhaustivo de ayuda didáctica en español para todas las opciones y KPIs
const HOVER_HELP_CATALOG = [
  // --- CABECERA SUPERIOR ---
  {
    selector: '#projectSelect',
    badge: 'PROYECTO Y VERSIONES PAREJAS',
    title: 'Selector Agrupado de Instalaciones y Versiones (v.1, v.2...)',
    body: 'Muestra todas tus obras guardadas agrupadas por familia. Si actualizas un proyecto en CYPE (ej. Nave 12) y lo vuelves a subir, no borra la v.1: crea automáticamente Nave 12 [v.2] justo debajo para compararlos siempre.',
    norma: 'Persistencia automática en navegador + copia privada local .JSON en tu PC'
  },
  {
    selector: '#btnPairedVersions',
    badge: 'BIBLIOTECA Y COMPARADOR',
    title: 'Mis Proyectos Guardados y Comparador v.1 vs v.2',
    body: 'Abre tu catálogo permanente de proyectos PCI. Permite comparar lado a lado qué cambió entre la v.1 y la v.2 (caudal, presión, diámetros, nota OCA), clonar revisiones o exportar tu cartera privada en archivo .JSON local.',
    norma: 'Control documental de revisiones de ingeniería sin sobrescritura'
  },
  {
    selector: '#btnCadFloorPlan',
    badge: 'CALCO CAD ESCALA 1:1',
    title: 'Plano CAD (.DXF / Imagen) Proyectado en Suelo 3D',
    body: 'Clic izquierdo: enciende o apaga el plano técnico acotado a escala 1:1 sobre el pavimento 3D. Clic derecho: te permite cargar o sustituir un archivo .DXF de AutoCAD o imagen .PNG/.JPG de planta.',
    norma: 'Verificación visual de tabiques, sectores R-60, ejes y replanteo de tuberías'
  },
  {
    selector: '#btnBieCoverage',
    badge: 'COBERTURA RIPCI / RSCIEI',
    title: 'BIEs (Ø25/Ø45) e Hidrantes 3D + Mapa de Zonas Ciegas',
    body: 'Clic izquierdo: pinta en el suelo los radios reales de BIEs (25 m manguera + 5 m chorro) e Hidrantes (40 m), marcando en ROJO cualquier rincón descubierto. Clic derecho: añade nuevas BIEs o Hidrantes pinchando en el 3D.',
    norma: 'RD 513/2017 (RIPCI Anexo I) y RD 164/2025 (RSCIEI)'
  },
  {
    selector: '#ocaHeaderBadge',
    badge: 'AUDITORÍA LEGAL OCA',
    title: 'Verificador Previo Sistemático (29 Normas en Código)',
    body: 'Filtro previo sistemático que contrasta caudales, densidades y alturas contra las tablas del BOE y UNE para no olvidar ningún artículo, complementando tu criterio final de ingeniería. Haz clic para ver qué puntos fallan y aplicar las mejoras de ingeniería.',
    norma: 'RD 164/2025 · RD 513/2017 · RD 656/2017 · UNE-EN 12845 · UNE 23500–23507'
  },
  {
    selector: '#btnOpenIngestModal',
    badge: 'INGESTA EFÍMERA · 0,00 €',
    title: 'Subir Proyecto, Planos CYPE/DXF, Fotos o Vídeo',
    body: 'Permite arrastrar memorias (.PDF/.DOCX), listados hidráulicos CYPE, planos CAD (.DXF) e imágenes/vídeos in situ (.MP4/.JPG) para levantar un nuevo escenario 3D sin pasar por ningún chat externo.',
    norma: 'Privacidad total: fotos y vídeos se leen en RAM y se destruyen al instante (0 bytes guardados)'
  },
  {
    selector: '#btnOpenAuditChat',
    badge: 'IA + MOTOR DETERMINISTA',
    title: 'Auditoría OCA y Chat Técnico Coloquial',
    body: 'Abre el dictamen legal completo y un chat en directo donde puedes hablar de forma natural (ej. «cambia el material almacenado a cajas de plástico a 4,8 m» o «pon boquilla K=40») para recalcular el proyecto al instante.',
    norma: 'Verificador previo sistemático sobre tablas oficiales (sujeto siempre a revisión geométrica y criterio final de ingeniería)'
  },
  {
    selector: '#btnOpenFdsModal',
    badge: 'CFD PRESTACIONAL · 0,00 €',
    title: 'Generador Oficial NIST FDS v6 + Smokeview',
    body: 'Genera gratis el archivo oficial .fds (sustituto libre de programas de pago como PyroSim) con malla CFD, reacción química, rociadores y sondas de visibilidad/temperatura, listo para correr en la nube.',
    norma: 'Diseño Prestacional aceptado por Industria y OCAs · RD 164/2025 Art. 10.3'
  },
  {
    selector: '#btnMemoriaSheet',
    badge: 'DOCUMENTO Nº 1',
    title: 'Ficha Técnica de la Memoria Justificativa',
    body: 'Muestra de un vistazo los parámetros justificativos del proyecto activo: superficie, carga de fuego ponderada (Qs), modelo real de rociadores/boquillas, puesto de control y reserva de agua.',
    norma: 'Resumen ejecutivo de Memoria Técnica + Anexos de Cálculo'
  },
  {
    selector: '#btnOpenReportModal',
    badge: 'ENTREGABLE CLIENTE',
    title: 'Proyecto de Conclusión, Planos y Enlace Web',
    body: 'Captura automáticamente 4 vistas técnicas 3D de la instalación junto con la curva de bombas y el dictamen normativo, generando un dossier completo con enlace web interactivo para que el cliente vea la simulación.',
    norma: 'Incluye exportación de Visor Cliente Auto-Play y enlace Firebase Spark 0 €'
  },
  {
    selector: '#btnOpenVideoModal',
    badge: 'EXPORTACIÓN FULL HD',
    title: 'Grabar Vídeo 1080p Comprimido para Correo',
    body: 'Graba automáticamente una secuencia cinemática completa del incendio y la extinción (o graba libremente lo que hagas en pantalla) en 1920×1080 H.264 optimizado para adjuntar por email sin perder nitidez.',
    norma: 'Perfil Outlook / Correo garantizado ≤ 14 MB en alta definición'
  },
  {
    selector: '#btnStopRecordingTop',
    badge: 'GRABACIÓN EN CURSO',
    title: 'Detener y Guardar Archivo de Vídeo (.MP4)',
    body: 'Finaliza inmediatamente la captura de vídeo actual, empaqueta el flujo comprimido y descarga el archivo listo para enviar al cliente.',
    norma: 'Descarga directa local en navegador (0 € servidor)'
  },
  {
    selector: '#btnExportDxf3D, #btnDownloadDxfModal',
    badge: 'CAD / BIM · AUTOCAD 3D',
    title: 'Exportar Modelo 3D en .DXF con Capas y Atributos de Bloque',
    body: 'Genera al instante el archivo .DXF 3D a escala real en milímetros (1 ud = 1 mm) con capas separadas por disciplina (colectores, ramales, bridas, rociadores, válvulas OS&Y, sala de bombas UNE 23500, aljibe, estructura y BIEs) y atributos hidráulicos reales consultables en AutoCAD (Ctrl+1 / EXTRACDAT).',
    norma: 'Compatible con AutoCAD, BricsCAD, ZWCAD, DWG TrueView y Revit'
  },
  {
    selector: '#btnExportHtml',
    badge: 'ARCHIVO PORTÁTIL',
    title: 'Descargar Simulador Autocontenido (.HTML)',
    body: 'Empaqueta todo el motor 3D, las normas y tu proyecto actual dentro de un único archivo .html independiente que puedes guardar en pendrive o abrir en cualquier ordenador sin instalar nada.',
    norma: '100 % autónomo con ajustes actuales de bomba incrustados'
  },
  {
    selector: '#btnPresentation',
    badge: 'MODO REUNIÓN',
    title: 'Vista Limpia de Presentación a Cliente',
    body: 'Oculta los controles de averías, obstrucciones y pruebas extremas del panel izquierdo para mostrar al cliente una interfaz ejecutiva centrada en el funcionamiento nominal del proyecto.',
    norma: 'Ideal para defensas ante Propiedad, Dirección Facultativa u OCA'
  },
  {
    selector: '#btnThemeToggleV2',
    badge: 'INTERFAZ VISUAL',
    title: 'Cambiar Tema Claro / Oscuro',
    body: 'Alterna al instante entre el diseño luminoso de estudio de ingeniería (Claro) y el acabado nocturno de alto contraste (Oscuro) según prefieras trabajar o proyectar en sala.',
    norma: 'Mantiene intactas todas las capas y cálculos en curso'
  },
  {
    selector: '.v1-link-btn',
    badge: 'RESPALDO INTACTO',
    title: 'Abrir Versión v1 Clásica',
    body: 'Abre en una pestaña nueva la versión anterior (v1) conservada íntegramente sin cambios por si quieres comparar o volver puntualmente al diseño clásico.',
    norma: 'Respaldo congelado en Simulador_3D_PCI_CYPE_V1.html'
  },

  // --- PLEGADO DE PANELES ---
  {
    selector: '#btnToggleLeftDrawer',
    badge: 'ESPACIO 3D',
    title: 'Plegar / Desplegar Panel de Control Izquierdo',
    body: 'Oculta o vuelve a mostrar el panel de sala de bombas y simulación para despejar el visor 3D a pantalla completa.',
    norma: 'Clic para alternar vista panorámica'
  },
  {
    selector: '#btnToggleRightDrawer',
    badge: 'ESPACIO 3D',
    title: 'Plegar / Desplegar Panel de Telemetría Derecho',
    body: 'Oculta o vuelve a mostrar la tabla de resultados hidráulicos y curva P(Q) para ganar aún más amplitud visual sobre el modelo 3D.',
    norma: 'Clic para alternar vista panorámica'
  },

  // --- PANEL IZQUIERDO: FUEGO Y SIMULACIÓN ---
  {
    selector: '#btnIgnite',
    badge: 'SIMULACIÓN TÉRMICA + HIDRÁULICA',
    title: 'Iniciar Incendio / Sumar Nuevo Foco',
    body: 'Prende un incendio en la zona seleccionada (y si vuelves a pulsar, añade focos adicionales hasta 6 simultáneos). El simulador calcula la pluma caliente en cubierta, rompe los bulbos térmicos según su RTI y resuelve caudales y presiones reales.',
    norma: 'Modelo de chorro de techo de Alpert + Hazen-Williams en vivo'
  },
  {
    selector: '#btnResetAll',
    badge: 'RESTAURACIÓN COMPLETA',
    title: 'Reiniciar Todo a Valores Nominales CYPE',
    body: 'Apaga cualquier incendio, cierra todos los rociadores, rellena el aljibe al 100 % y restaura bombas, diámetros, rugosidad y válvulas exactamente a los datos originales del proyecto.',
    norma: 'Devuelve la instalación a estado inicial de diseño'
  },
  {
    selector: '#btnPickFire',
    badge: 'INTERACCIÓN 3D DIRECTA',
    title: 'Colocar Fuegos Haciendo Clic en el Modelo 3D',
    body: 'Activa el modo puntero para hacer clic sobre cualquier estantería, pasillo, bajo altillo o camión cisterna y provocar allí el foco exacto de incendio. También puedes usar Shift + Clic directamente.',
    norma: 'Permite ensayar el punto más desfavorable o fuegos múltiples'
  },
  {
    selector: '#btnExtinguishAll',
    badge: 'REARME DE PLANTA',
    title: 'Apagar Fuegos y Cerrar Emisores',
    body: 'Extingue todos los focos activos, enfría las ampollas a 20 °C y devuelve el sistema a reposo presurizado, pero conservando los cambios que hayas hecho en bombas, diámetros o válvulas.',
    norma: 'Útil para repetir ensayos manteniendo la misma configuración de red'
  },
  {
    selector: '#btnManualDeluge',
    badge: 'PULSADOR AMARILLO · UNE-EN 12094-3',
    title: 'Disparo Manual de Emergencia [PD]',
    body: 'Simula pulsar el disparador manual amarillo de campo: excita de inmediato el solenoide ATEX 24 VCC, abre la válvula de diluvio INBAL 799D03 e inunda las 16 boquillas sin esperar a las sondas térmicas.',
    norma: 'Obligatorio en sistemas fijos de agua pulverizada / diluvio'
  },
  {
    selector: '#btnAbortDeluge',
    badge: 'PULSADOR AZUL · UNE-EN 12094-3',
    title: 'Paro / Bloqueo Manual de Extinción [PP]',
    body: 'Enclava el bloqueo eléctrico de la descarga de diluvio. En mantenimiento evita descargas accidentales, pero si queda activado durante un incendio impedirá que salga agua y causará fallo crítico.',
    norma: 'Prioridad eléctrica sobre el disparo automático Z1 ∧ Z2'
  },
  {
    selector: '[data-speed]',
    badge: ' ESCALA DE TIEMPO FÍSICO',
    title: 'Velocidad de Simulación (1×, 2×, 5×)',
    body: 'Acelera el reloj físico del incendio, el calentamiento de bulbos y el consumo del depósito de agua sin alterar las ecuaciones matemáticas. Usa 5× para ver evoluciones largas en pocos segundos.',
    norma: '1× = tiempo real exacto segundo a segundo'
  },
  {
    selector: '.btn-cype',
    badge: 'CONTRASTE OFICIAL CYPE',
    title: 'Activar Hipótesis Exacta del Listado CYPE',
    body: 'Abre de golpe exactamente los mismos rociadores o boquillas del cálculo justificativo oficial de CYPE Ingenieros para comprobar en directo que caudal total y presión coinciden al milímetro.',
    norma: 'Verificación determinista malla + pérdidas localizadas'
  },
  {
    selector: '[data-fault-preset="design_ok"]',
    badge: 'ESCENARIO 1 · NOMINAL',
    title: 'Prueba de Diseño Correcto (Todo OK)',
    body: 'Restaura los parámetros de proyecto e inicia un incendio en la zona crítica para demostrar cómo la instalación detecta, descarga la densidad requerida y controla las llamas.',
    norma: 'Cumplimiento nominal UNE-EN 12845 / UNE 23503'
  },
  {
    selector: '[data-fault-preset="blackout_diesel"]',
    badge: 'ESCENARIO 2 · FALLO ELÉCTRICO',
    title: 'Apagón Eléctrico y Entrada de Motobomba Diésel',
    body: 'Corta la corriente eléctrica de la nave en pleno incendio. Verás cómo cae brevemente la presión y arranca de forma autónoma el grupo diésel de reserva (~6 s) recuperando el caudal nominal.',
    norma: 'UNE 23500:2021 exige arranque automático diésel en < 15 s'
  },
  {
    selector: '[data-fault-preset="undersized_pipe"]',
    badge: 'ESCENARIO 3 · AVERÍA DE DISEÑO',
    title: 'Simulación de Tubería Subdimensionada (Estrangulada)',
    body: 'Reduce un ~30 % el diámetro de colectores y ramales. Al crecer la fricción con d⁻⁴·⁸⁷, la caída de presión en red se multiplica, dejando sin presión suficiente al rociador remoto y descontrolando el fuego.',
    norma: 'Pulsa luego en el cartel rojo de FALLO para repararlo en 1 clic'
  },
  {
    selector: '[data-fault-preset="clogged_strainer"]',
    badge: 'ESCENARIO 4 · FALLO MANTENIMIENTO',
    title: 'Obstrucción Severa del Filtro de Aspiración (82 %)',
    body: 'Simula un filtro sucio entre el aljibe y la bomba. Provoca caída brusca del NPSHa por debajo de 4,2 m (cavitación en el rodete) y pérdida crítica de presión en toda la red.',
    norma: 'Revisión obligatoria de filtros según RIPCI RD 513/2017 Anexo II'
  },
  {
    selector: '.fire-chip',
    badge: 'FOCO ACTIVO EN ESCENA',
    title: 'Control Individual de Foco de Incendio',
    body: 'Muestra la ubicación y potencia térmica actual (kW) de cada foco encendido. Pulsa la «✕» de la derecha si quieres extinguir únicamente ese foco manteniendo el resto.',
    norma: 'Verde = foco controlado por agua · Rojo = foco activo en crecimiento'
  },

  // --- PANEL IZQUIERDO: PARÁMETROS DE FOCO, BOMBAS Y RED ---
  {
    selector: '#rowFireZone, #fireZoneSelect',
    badge: 'ORIGEN DEL FUEGO',
    title: 'Zona Predefinida de Inicio del Incendio',
    body: 'Selecciona en qué punto característico de la instalación se origina el incendio al pulsar «Iniciar Incendio» (área hidráulicamente más desfavorable, centro de nave, bajo altillo o zona de trasiego).',
    norma: 'UNE-EN 12845 exige verificar tanto el área más desfavorable como la más favorable'
  },
  {
    selector: '#rowKScale, #kScaleSelect',
    badge: 'HIDRÁULICA DE BOQUILLA',
    title: 'Factor de Descarga K de los Emisores (Q = K·√P)',
    body: 'Modifica el tamaño efectivo del orificio de salida de los rociadores o pulverizadores. Un K menor descarga menos agua a igual presión; un K mayor exige más caudal a la bomba y aumenta pérdidas en tubería.',
    norma: 'Valores estándar UNE-EN 12259-1: K=80 (1/2"), K=115 (3/4"), K=160'
  },
  {
    selector: '#rowRti, #rtiSelect',
    badge: 'SENSIBILIDAD TÉRMICA',
    title: 'Índice de Tiempo de Respuesta del Bulbo (RTI)',
    body: 'Mide la inercia térmica de la ampolla de vidrio en (m·s)¹/². Con Respuesta Rápida (RTI ~35, ampolla de 3 mm) el rociador rompe antes cuando el fuego aún es pequeño; con RTI ~140 tarda más en abrir.',
    norma: 'UNE-EN 12845 apdo. 12.4 · Ampollas de 3 mm (QR) vs 5 mm (Estándar)'
  },
  {
    selector: '#rowFireGrowth, #fireGrowthSelect',
    badge: 'CINÉTICA DE COMBUSTIÓN',
    title: 'Velocidad de Crecimiento del Fuego (Q = α·t²)',
    body: 'Define qué tan rápido gana potencia el incendio según el material almacenado: Rápido (palets/madera), Muy Rápido (estanterías altas/plásticos) o Ultraprápido (líquidos inflamables APQ-1).',
    norma: 'Curvas t-cuadráticas Eurocódigo EN 1991-1-2 / UNE-ISO/TR 13387'
  },
  {
    selector: '#rowQRated, #qRatedSlider',
    badge: 'CURVA DE BOMBA · UNE 23500',
    title: 'Caudal Nominal del Grupo de Bombeo (Q_nom)',
    body: 'Desplaza horizontalmente la capacidad de caudal de la bomba contra incendios. Si el caudal demandado por los rociadores supera ampliamente Q_nom, la presión entregada caerá por la rama derecha de la curva.',
    norma: 'UNE 23500: al 140 % de Q_nom la bomba debe dar ≥ 70 % de P_nom'
  },
  {
    selector: '#rowPRated, #pRatedSlider',
    badge: 'CURVA DE BOMBA · UNE 23500',
    title: 'Presión Nominal de Impulsión (P_nom, bar)',
    body: 'Sube o baja la presión manométrica que entrega la bomba en su punto de diseño (1 bar ≈ 10,2 m.c.a.). Bajarla demasiado hará que el agua no llegue con presión mínima al rociador más alejado.',
    norma: 'Debe cubrir altura geométrica + pérdidas en válvulas/tuberías + presión residual'
  },
  {
    selector: '#rowPumpSpeed, #pumpSpeedSlider',
    badge: 'LEYES DE SEMEJANZA',
    title: 'Régimen de Revoluciones de la Bomba (%)',
    body: 'Simula caída de frecuencia/revoluciones o desgaste mecánico del impulsor. En bombas centrífugas el caudal varía con N y la presión con el cuadrado de la velocidad (N²), por lo que un 80 % de giro hunde la presión al 64 %.',
    norma: '100 % = velocidad síncrona nominal (2.900 rpm) de placa'
  },
  {
    selector: '#lblBlackout, #chkBlackout',
    badge: 'FALLO SUMINISTRO ELÉCTRICO',
    title: 'Simular Corte Eléctrico General (Test Blackout)',
    body: 'Deja sin tensión la electrobomba principal. Permite comprobar si la motobomba diésel autónoma está en automático y es capaz de asumir toda la carga del incendio sin perder el control.',
    norma: 'Prueba reglamentaria de conmutación en abastecimientos dobles UNE 23500'
  },
  {
    selector: '#lblJockeyAuto, #chkJockeyAuto',
    badge: 'PRESURIZACIÓN EN REPOSO',
    title: 'Bomba Jockey Auxiliar Automática',
    body: 'Pequeña bomba multicelular que mantiene la red presurizada en espera (7–8,7 bar) compensando pequeñas dilataciones o microfugas, evitando que arranquen las bombas principales sin haber incendio.',
    norma: 'No se computa nunca como caudal de extinción s/ UNE 23500'
  },
  {
    selector: '#lblElectricAuto, #chkElectricAuto',
    badge: 'GRUPO PRINCIPAL',
    title: 'Electrobomba Principal en Modo Automático',
    body: 'Cuando está marcada, el presostato del colector arranca automáticamente la bomba eléctrica principal en cuanto cae la presión al abrirse el primer rociador. Si la desmarcas, simulas selector en «Manual/Fuera de servicio».',
    norma: 'Arranque automático por caída de presión y parada exclusivamente manual'
  },
  {
    selector: '#lblDieselAuto, #chkDieselAuto',
    badge: 'GRUPO DE RESERVA AUTÓNOMO',
    title: 'Motobomba Diésel de Reserva en Automático',
    body: 'Permite que el motor diésel arranque por baterías duplicadas si falla la red eléctrica o la electrobomba principal. Si desmarcas tanto Eléctrica como Diésel, el sistema fallará por falta total de impulsión.',
    norma: 'Autonomía mínima depósito gasóleo: 6 h (UNE 23500)'
  },
  {
    selector: '#rowMainDia, #mainDiaSlider',
    badge: 'DIMENSIONADO RED PRINCIPAL',
    title: 'Escala de Diámetro en Colectores (DN ≥ 65)',
    body: 'Aumenta o reduce proporcionalmente el diámetro de montantes, anillos y colectores generales. Pequeñas reducciones de sección disparan la pérdida de carga y la velocidad del agua; ampliarlos relaja toda la red.',
    norma: 'Hazen-Williams: ΔP es inversamente proporcional a d⁴·⁸⁷'
  },
  {
    selector: '#rowBranchDia, #branchDiaSlider',
    badge: 'DIMENSIONADO RAMALES',
    title: 'Escala de Diámetro en Ramales (DN ≤ 50)',
    body: 'Modifica el diámetro interior de los ramales secundarios que alimentan directamente las líneas de rociadores o boquillas pulverizadoras.',
    norma: 'Diámetro mínimo en rociadores: DN 25 (salvo tramos finales s/ UNE-EN 12845)'
  },
  {
    selector: '#rowCFactor, #cFactorSelect',
    badge: 'RUGOSIDAD INTERNA TUBERÍA',
    title: 'Coeficiente C de Fricción Hazen-Williams',
    body: 'Indica cuán lisa o corroída está la tubería por dentro: cuanto menor es C, más frena el tubo al agua. C=120 es el estándar normativo para acero negro/galvanizado; C=100 o C=80 simula envejecimiento y óxido interior.',
    norma: 'Tabla 22 UNE-EN 12845: Acero C=120 · Fundición C=110 · PE/Inox C=140'
  },
  {
    selector: '#rowElevOffset, #elevOffsetSlider',
    badge: 'CARGA HIDROSTÁTICA',
    title: 'Sobrecota Geométrica de la Red (+ΔZ)',
    body: 'Simula elevar o bajar la altura del techo de la nave respecto al eje de las bombas. Cada metro adicional de altura resta casi 0,10 bar de presión por gravedad antes incluso de contar el rozamiento.',
    norma: 'ΔP_estática = ρ · g · ΔZ ≈ 0,0981 bar por cada metro vertical'
  },
  {
    selector: '#rowBie, #bieSelect',
    badge: 'DEMANDA COMPARTIDA',
    title: 'Simultaneidad con Red de BIEs',
    body: 'Añade en el colector general el consumo simultáneo de 1 o 2 Bocas de Incendio Equipadas (Ø25 o Ø45 mm) para verificar si el grupo de bombeo y el aljibe mantienen presión suficiente para ambos sistemas a la vez.',
    norma: 'RD 164/2025 Anexo III y UNE 23500 (abastecimiento combinado)'
  },
  {
    selector: '#rowStrainer, #strainerSlider',
    badge: 'ASPIRACIÓN Y CAVITACIÓN',
    title: 'Obstrucción del Filtro de Aspiración (%)',
    body: 'Simula acumulación de residuos en la cesta filtrante de aspiración de la bomba. Por encima del 65–70 % de suciedad, el NPSHa cae por debajo del requerido, la bomba cavita y la presión se desploma.',
    norma: 'Controlable desde el indicador «NPSHa disponible» del panel derecho'
  },
  {
    selector: '#rowValve, #valveSlider',
    badge: 'ESTRANGULAMIENTO EN PUESTO',
    title: 'Cierre Parcial de Válvula en Puesto de Control (%)',
    body: 'Reproduce el fallo operativo nº 1 en siniestros industriales reales: una válvula de corte principal parcialmente cerrada tras una reparación. Al superar el 60 % de cierre genera una pérdida brutal de presión.',
    norma: 'UNE-EN 12845 apdo. 15 recomienda supervisión eléctrica (tamper) en válvulas'
  },

  // --- DOCK INFERIOR FLOTANTE ---
  {
    selector: '#btnCollapseBottomDock, #btnExpandBottomDock',
    badge: 'ESPACIO 3D LIMPIO',
    title: 'Plegar / Desplegar Barra Inferior de Capas y Cámara',
    body: 'Minimiza la barra inferior en una pequeña píldora flotante para dejar toda la parte baja del modelo 3D completamente despejada, o vuelve a desplegarla en un clic.',
    norma: 'Clic para alternar barra compacta'
  },
  {
    selector: '#btnControlActor',
    badge: 'CONTROL INTERACTIVO · FLECHAS',
    title: 'Controlar Personajes con las Flechas (Con o Sin Fuego)',
    body: 'Toma el mando directo de cualquier operario, carretillero u ocupante y muévelo libremente por toda la instalación con las flechas del teclado (↑ ↓ ← →) o haciendo clic sobre él en el 3D. Mantén Shift para correr, Tab para cambiar de personaje, 👁 Ojos 1ªP para caminar desde su punto de vista y Esc para devolverlo a la IA.',
    norma: 'Compatible en reposo y durante incendio real (reconoce llegada a Puntos de Encuentro)'
  },
  {
    selector: '[data-mode="ral3000"]',
    badge: 'CAPA 3D · CLIC DCHO. AMPLÍA',
    title: 'Acabado Real de Obra (RAL 3000 / Galvanizado)',
    body: 'Muestra la tubería con su material real (rojo RAL 3000 en red húmeda y gris galvanizado en diluvio), iluminando dinámicamente los tramos por donde fluye agua.',
    norma: 'Clic izquierdo: activar capa · Clic derecho: abrir leyenda de colores'
  },
  {
    selector: '[data-mode="pressure"]',
    badge: 'CAPA 3D · CLIC DCHO. AMPLÍA',
    title: 'Mapa de Calor de Presiones (bar)',
    body: 'Colorea toda la red según la presión interna en cada nudo (azul/verde = máxima presión en impulsión; naranja/rojo = caída hacia el emisor más desfavorable). Localiza pérdidas de carga de un vistazo.',
    norma: 'Clic izquierdo: activar capa · Clic derecho: ver fórmula y escala'
  },
  {
    selector: '[data-mode="velocity"]',
    badge: 'CAPA 3D · CLIC DCHO. AMPLÍA',
    title: 'Mapa de Velocidad del Agua (v = Q/A, m/s)',
    body: 'Pinta cada tramo según la velocidad del fluido: gris (0 m/s), verde (≤ 3 m/s), ámbar (3–6 m/s límite en válvulas), naranja (6–10 m/s) y rojo (> 10 m/s fuera de norma).',
    norma: 'UNE-EN 12845 (≤6 / ≤10 m/s) · UNE 23503 agua pulverizada (≤8 m/s)'
  },
  {
    selector: '[data-mode="dn"]',
    badge: 'CAPA 3D · CLIC DCHO. AMPLÍA',
    title: 'Auditoría CAD por Diámetro Nominal (DN)',
    body: 'Asigna un color distinto a cada sección comercial desde DN 20 hasta DN 150 para auditar visualmente anillos, ramales y reducciones igual que en un plano CAD.',
    norma: 'Clic izquierdo: activar capa · Clic derecho: ver código de colores DN'
  },
  {
    selector: '#btnThermalMap',
    badge: 'PLUMA TÉRMICA · CLIC DCHO. AMPLÍA',
    title: 'Isotermas Térmicas CFD en Cubierta (°C)',
    body: 'Proyecta en el techo los anillos de temperatura de gases calientes (68 °C, 79–88 °C y ≥ 140 °C) del chorro de techo de Alpert, explicando qué bulbos rompen primero.',
    norma: 'Clic izquierdo: activar/ocultar · Clic derecho: explicación física RTI'
  },
  {
    selector: '#btnModeLegendInfo',
    badge: 'LEYENDA COMPLETA',
    title: 'Guía Resumen de Todas las Capas e Isotermas',
    body: 'Abre una ventana flotante con la explicación conjunta de Acabado Real, Presión, Velocidad, Diámetro DN e Isotermas CFD.',
    norma: 'También accesible haciendo clic derecho sobre cada botón'
  },
  {
    selector: '#fpModeSelect',
    badge: 'INMERSIÓN HUMANA 3D',
    title: 'Selector de Cámara Orbital y 1ª Persona (Ojos Operario)',
    body: 'Elige entre rotar libremente en 3D, caminar por dentro de la nave a altura humana (1,70 m) con las teclas WASD + ratón, o ponerte literalmente en los ojos de cualquiera de los operarios durante la evacuación.',
    norma: 'Pulsa ESC en cualquier momento para regresar a la cámara orbital'
  },
  {
    selector: '#btnToggleCampus',
    badge: 'CONTEXTO PARCELA',
    title: 'Entorno Industrial 3D Alrededor (ON / OFF)',
    body: 'Muestra u oculta el conjunto industrial exterior (naves vecinas, viales, camiones, sala de bombas y tanques de 600 m³) para ver la implantación completa o aislar únicamente el edificio estudiado.',
    norma: 'Entorno vectorial 3D limpio libre de ortofotos pesadas'
  },
  {
    selector: '#btnToggleLabels',
    badge: 'SEÑALIZACIÓN TÉCNICA',
    title: 'Etiquetas Técnicas 3D Flotantes',
    body: 'Activa o esconde los rótulos flotantes sobre la escena que señalan equipos principales (válvula INBAL, puesto húmedo DN 150, sondas ATEX, punto de prueba y emisor crítico).',
    norma: 'Se ocultan automáticamente detrás de muros o al alejar cámara'
  },
  {
    selector: '#btnCamCampus',
    badge: 'VISTA RÁPIDA',
    title: 'Encuadre Aéreo del Complejo Industrial',
    body: 'Sitúa la cámara en una perspectiva panorámica elevada para visualizar las naves, la central de bombeo PCI y el trazado general de acometida.',
    norma: 'Transición suave de cámara orbital'
  },
  {
    selector: '#btnCamAltillo',
    badge: 'DETALLE SECTOR R-60',
    title: 'Encuadrar Interior Bajo Altillo (Vestuarios)',
    body: 'Introduce la cámara bajo el forjado resistente al fuego R-60 de la Nave 12 para inspeccionar de cerca la subred de 21 rociadores colgantes K=80 con ampolla roja de 68 °C.',
    norma: 'Sector independiente bajo obstrucción cerrada > 0,80 m'
  },
  {
    selector: '#btnResetCam',
    badge: 'ENCUADRE INICIAL',
    title: 'Centrar Vista 3D Principal',
    body: 'Devuelve la cámara al ángulo isométrico óptimo sobre la instalación activa si te has alejado o desplazado explorando la escena.',
    norma: 'Doble clic o clic directo para reencuadrar'
  },

  // --- PANEL DERECHO: PÍLDORA DE FALLO CLICABLE Y TELEMETRÍA ---
  {
    selector: '#rightStatePill',
    badge: 'DIAGNÓSTICO INTERACTIVO (HAZ CLIC)',
    title: 'Estado del Sistema — Clic para Ver Causa y Solución',
    body: 'Resume en vivo el estado de la simulación. Si aparece en ROJO (FALLO / DÉFICIT), haz clic encima y te explicará exactamente POR QUÉ está fallando ahora mismo y QUÉ hacer para solucionarlo en 1 clic.',
    norma: 'Clic izquierdo abre el Analizador de Causas Raíz y Reparación Guiada'
  },
  {
    selector: '#diagBox',
    badge: 'VEREDICTO HIDRÁULICO (HAZ CLIC)',
    title: 'Resumen de Cumplimiento en Nudo Desfavorable',
    body: 'Compara en directo la presión y densidad del peor emisor abierto con el mínimo reglamentario. Haz clic aquí también si quieres abrir la ventana detallada de causas de fallo y soluciones.',
    norma: 'Evaluación continua sobre el emisor más desfavorable abierto'
  },
  {
    selector: '#rowKpiFlow',
    badge: 'TELEMETRÍA HIDRÁULICA',
    title: 'Caudal Total Impulsado por el Sistema',
    body: 'Suma exacta de los litros por minuto que salen por todos los rociadores/boquillas abiertos más el caudal simultáneo de BIEs. Define en qué punto trabaja la bomba y a qué ritmo baja el aljibe.',
    norma: '1 m³/h equivale exactamente a 16,67 L/min (Q_m3h = Q_lpm × 0,06)'
  },
  {
    selector: '#rowKpiHeaderP',
    badge: 'TELEMETRÍA SALA DE BOMBAS',
    title: 'Presión Manométrica en Colector de Impulsión',
    body: 'Presión real a la salida del grupo de bombeo para el caudal actual según su curva P(Q). Desde este valor se irán restando la altura geométrica y el rozamiento hasta llegar a los rociadores.',
    norma: 'En reposo marca la presión de cierre (shut-off) mantenida por la Jockey'
  },
  {
    selector: '#rowKpiOpenHeads',
    badge: 'RESPUESTA DE EMISORES',
    title: 'Número de Rociadores o Boquillas Abiertos',
    body: 'En rociadores automáticos cerrados (Nave 12) solo abren los bulbos calentados por la pluma del fuego; en sistemas de diluvio (Camiones) al disparar la válvula INBAL abren las 16 boquillas a la vez.',
    norma: 'Determina el área real de operación demandada a la red'
  },
  {
    selector: '#rowKpiWorstHead',
    badge: 'PUNTO CRÍTICO CYPE',
    title: 'Emisor Hidráulicamente Más Desfavorable',
    body: 'Muestra el identificador, presión (bar) y caudal (L/min) del rociador o boquilla abierto que sufre mayor caída de presión. Si este punto cumple el mínimo normativo, todos los demás también cumplen.',
    norma: 'Mínimo exigido: ≥ 0,35–0,50 bar (UNE-EN 12845) · ≥ 1,40 bar (UNE 23503)'
  },
  {
    selector: '#rowKpiDensity',
    badge: 'EFICACIA DE EXTINCIÓN',
    title: 'Densidad de Descarga Real vs Diseño (mm/min)',
    body: 'Indica cuántos litros de agua por minuto caen sobre cada m² de suelo en la zona más desfavorable (1 mm/min = 1 L/min·m²). Si cae por debajo del valor de diseño, el agua no logra enfriar el incendio.',
    norma: 'Tabla 4 UNE-EN 12845 (15,0 mm/min Nave 12) · UNE 23503 (20,0 mm/min APQ-1)'
  },
  {
    selector: '#rowKpiHrr',
    badge: 'POTENCIA DEL FUEGO',
    title: 'Tasa de Liberación de Calor (HRR, kW)',
    body: 'Potencia térmica total generada por las llamas en este instante y pico máximo alcanzado durante el siniestro. Cuando los rociadores aportan la densidad adecuada, verás cómo el HRR cae hasta controlarse.',
    norma: 'Calculada para cada foco con crecimiento α·t² y abatimiento por agua'
  },
  {
    selector: '#rowKpiShaftPower',
    badge: 'MECÁNICA DE BOMBA',
    title: 'Potencia Absorbida en el Eje y Bomba Activa',
    body: 'Potencia mecánica consumida por el grupo activo (P = Q·Δp / η con rendimiento ~72 %) e indicación de qué bomba impulsa ahora mismo: JOCKEY, ELECTRIC (principal) o DIESEL (reserva).',
    norma: 'Dimensiona la potencia nominal del motor eléctrico o diésel (UNE 23500)'
  },
  {
    selector: '#rowKpiNpsh',
    badge: 'PROTECCIÓN ANTICAVITACIÓN',
    title: 'NPSHa Disponible vs Requerido (m.c.a.)',
    body: 'Altura neta positiva en la aspiración de la bomba. Si por suciedad en el filtro o vaciado del depósito baja de ~4,2 m, se forman burbujas de vapor que destruyen la presión y dañan el rodete.',
    norma: 'UNE 23500 exige margen NPSHa ≥ NPSHr + 1 m en el caudal máximo'
  },
  {
    selector: '#rowKpiVelocity',
    badge: 'LÍMITES CINEMÁTICOS',
    title: 'Velocidad Máxima en Colectores / Ramales (m/s)',
    body: 'Velocidad máxima alcanzada por el agua dentro de los colectores principales y los ramales secundarios. Velocidades excesivas generan golpes de ariete, vibraciones y pérdidas de presión disparadas.',
    norma: 'UNE-EN 12845: ≤ 6 m/s en válvulas/puesto y ≤ 10 m/s en ramales (≤ 8 m/s en UNE 23503)'
  },
  {
    selector: '#rowKpiEndurance',
    badge: 'AUTONOMÍA DE AGUA',
    title: 'Reserva Útil del Aljibe PCI (Minutos / m³)',
    body: 'Calcula cuántos minutos durará el agua que queda en los depósitos manteniendo el caudal actual de descarga, comparándolo con el tiempo mínimo obligatorio según el nivel de riesgo.',
    norma: 'Riesgo Extra (REA) y MIE APQ-1 exigen ≥ 90 minutos de autonomía mínima'
  },
  {
    selector: '#rowPbStatic',
    badge: 'BALANCE DE PRESIONES (1/4)',
    title: 'Pérdida por Altura Geométrica (ΔZ)',
    body: 'Fracción de la presión de la bomba que se invierte simplemente en vencer la gravedad para subir el agua desde la cota de bombas hasta la altura del rociador más desfavorable.',
    norma: 'Independiente del caudal: depende solo del desnivel vertical en metros'
  },
  {
    selector: '#rowPbRiser',
    badge: 'BALANCE DE PRESIONES (2/4)',
    title: 'Pérdida en Puesto de Control, Válvulas y Montante',
    body: 'Caída de presión acumulada al atravesar la válvula de alarma o diluvio INBAL, retenciones y columna montante principal. Si cierras parcialmente la válvula del puesto, este valor se disparará.',
    norma: 'Incluye coeficientes singulares K de válvulas y accesorios'
  },
  {
    selector: '#rowPbNetwork',
    badge: 'BALANCE DE PRESIONES (3/4)',
    title: 'Pérdida por Fricción en Red Aérea (Malla + Ramales)',
    body: 'Rozamiento continuo Hazen-Williams del agua a lo largo de colectores, anillos y ramales hasta el emisor remoto. En redes malladas como CYPE se reparte el caudal por dos caminos reduciendo mucho esta pérdida.',
    norma: 'Aumenta con Q¹·⁸⁵ y se reduce drásticamente al ampliar diámetro DN'
  },
  {
    selector: '#rowPbResidual',
    badge: 'BALANCE DE PRESIONES (4/4)',
    title: 'Presión Residual Neta en el Emisor Desfavorable',
    body: 'Presión útil final que queda justo en la boquilla tras restar altura geométrica, puesto de control y fricción de red a la presión de la bomba. Define cuánta agua sale realmente por el emisor (Q = K·√P).',
    norma: 'P_residual = P_bomba − ΔP_altura − ΔP_puesto − ΔP_fricción'
  },
  {
    selector: '.chart-wrap',
    badge: 'GRÁFICA TIEMPO REAL',
    title: 'Curva Característica de Bomba P(Q) vs Demanda',
    body: 'Muestra la curva presión-caudal del grupo contra incendios, el punto teórico del anexo CYPE (círculo amarillo) y el punto real donde está operando la instalación en este instante.',
    norma: 'Permite ver cuánto margen de caudal y presión queda disponible'
  },
  {
    selector: '.head-cell',
    badge: 'MATRIZ DE NUDOS INTERACTIVA',
    title: 'Celda de Rociador / Boquilla (Clic para Inspeccionar)',
    body: 'Cuando está cerrado muestra la temperatura actual de su bulbo (°C); al abrirse se ilumina en azul (presión correcta) o rojo (déficit de presión) mostrando los bares reales. Haz clic para seleccionarlo en 3D.',
    norma: 'Desde el inspector puedes también forzar su apertura o cierre manual'
  }
];

// ============================================================================
// DIAGNÓSTICO DETERMINISTA DE CAUSAS RAÍZ DE FALLO Y SOLUCIONES GUIADAS
// ============================================================================

export function diagnoseSimulationState(app) {
  const p = app.activeProject;
  const s = app.simState;
  const h = app.hydResult;

  if (!p || !h) {
    return {
      hasFailure: false,
      severity: 'ok',
      pillText: 'INICIALIZANDO RED...',
      summaryTitle: 'Inicializando motor hidráulico',
      summaryText: 'Calculando equilibrio nodal Hazen-Williams...',
      causes: [],
      vitals: []
    };
  }

  const minP = p.minHeadPressureBar || 0.35;
  const targetD = (s.fireSector === 'altillo' && p.altilloDensityMmMin)
    ? p.altilloDensityMmMin
    : p.designDensityMmMin;

  const worstP = h.worstHead ? h.worstHead.pressureBar : h.supplyPressureBar;
  const realD = h.worstHead ? h.worstHead.densityMmMin : 0;
  const enduranceMin = h.totalFlowLpm > 5 ? (s.tankRemainingM3 * 1000) / h.totalFlowLpm : 999;
  const maxAllowedMainVel = p.systemType === 'deluge' ? 8.0 : 6.2;
  const maxAllowedBranchVel = p.systemType === 'deluge' ? 8.0 : 10.0;

  const hasOpenHeads = h.openCount > 0;
  const hasHydDeficit = hasOpenHeads && (worstP < minP || realD < targetD * 0.92);
  const hasNpshFault = (hasOpenHeads || s.pumpCfg.strainerClogPct >= 55) && s.npshaM < 4.5;
  const hasEnduranceFault = hasOpenHeads && enduranceMin < p.supplyTimeMin;

  const causes = [];

  // 1. Bloqueo manual [PP] activo en sistema de diluvio
  if (p.systemType === 'deluge' && s.delugeAborted) {
    causes.push({
      id: 'deluge_pp_aborted',
      severity: 'critical',
      shortPill: 'FALLO: BLOQUEO [PP] ACTIVO',
      title: 'Pulsador Manual de Paro / Bloqueo [PP] enclavado',
      why: `El pulsador azul de bloqueo [PP] está activado, cortando eléctricamente la orden de apertura hacia la válvula de diluvio INBAL 799D03 (0 de ${p.network.nodes.filter(n => n.isEmitter).length} boquillas abiertas). Mientras esté activo no saldrá agua aunque haya fuego real.`,
      howToFixReal: 'En planta: desenclavar/rearmar el pulsador azul [PP] del puesto exterior y verificar en la central de extinción UNE-EN 12094-1 que desaparece la señal luminosa de «Extinción Bloqueada», accionando el pulsador amarillo [PD] si hay fuego activo.',
      norma: 'UNE-EN 12094-1 / UNE-EN 12094-3 (Dispositivos manuales de disparo y paro)',
      fixBtnLabel: '⚡ Desbloquear [PP] y permitir descarga de agua',
      fixAction: 'unlock_deluge_pp'
    });
  }

  // 2. Válvula principal de puesto de control parcial o totalmente cerrada
  if (s.pumpCfg.valveClosedPct >= 12 && (hasHydDeficit || s.pumpCfg.valveClosedPct >= 45 || s.status === 'uncontrolled')) {
    causes.push({
      id: 'valve_partially_closed',
      severity: s.pumpCfg.valveClosedPct >= 50 || hasHydDeficit ? 'critical' : 'warning',
      shortPill: `FALLO: VÁLVULA CERRADA (${Math.round(s.pumpCfg.valveClosedPct)}%)`,
      title: `Válvula del Puesto de Control cerrada al ${Math.round(s.pumpCfg.valveClosedPct)} %`,
      why: `La válvula principal de seccionamiento está estrangulando el paso de agua y provocando una pérdida localizada de ${h.pressureBudget.riserValveBar.toFixed(2)} bar en el puesto de control. Por ello la presión en el emisor más desfavorable cae a ${worstP.toFixed(2)} bar (mínimo exigido ${minP.toFixed(2)} bar).`,
      howToFixReal: 'En planta: abrir al 100 % el volante de la válvula de compuerta/mariposa del puesto de control, asegurarla con precinto/candado abierto e instalar interruptor eléctrico de supervisión (tamper switch) conectado a la central PCI para detectar cierres accidentales.',
      norma: 'UNE-EN 12845 apdo. 15.3 y RD 513/2017 (RIPCI) — Supervisión de válvulas de corte',
      fixBtnLabel: '⚡ Abrir válvula del puesto de control al 100 % (0 % cierre)',
      fixAction: 'open_control_valve'
    });
  }

  // 3. Fallo de impulsión en Sala de Bombas (Blackout sin Diésel, o bombas desconectadas)
  const noMainPumpAvailable = (s.blackout && !s.dieselAuto) || (!s.electricAuto && !s.dieselAuto);
  if (noMainPumpAvailable && (s.fireActive || hasOpenHeads)) {
    causes.push({
      id: 'no_main_pump_active',
      severity: 'critical',
      shortPill: 'FALLO: SIN BOMBA PRINCIPAL',
      title: s.blackout
        ? 'Corte eléctrico activo con Motobomba Diésel desactivada'
        : 'Electrobomba Principal y Motobomba Diésel fuera de automático',
      why: `Hay demanda de extinción pero ningún grupo principal está arrancando (modo actual: ${s.pumpCfg.activePumpMode.toUpperCase()}). La bomba Jockey solo sirve para mantener presión en reposo y se hunde inmediatamente a ${h.supplyPressureBar.toFixed(2)} bar en cuanto abren rociadores.`,
      howToFixReal: 'En sala de bombas: colocar los selectores de los cuadros de control de la Electrobomba y de la Motobomba Diésel siempre en posición «AUTOMÁTICO», verificar carga de los dos juegos de baterías diésel y nivel del depósito de gasóleo.',
      norma: 'UNE 23500:2021 apdo. 9 y Tabla 2 — Abastecimiento de agua y grupos de bombeo',
      fixBtnLabel: '⚡ Poner Bombas Principal y Diésel en Automático y restablecer red',
      fixAction: 'restore_pumps_auto'
    });
  }

  // 4. Filtro de aspiración obstruido / Cavitación por bajo NPSHa
  if (s.pumpCfg.strainerClogPct >= 30 || hasNpshFault) {
    causes.push({
      id: 'clogged_suction_strainer',
      severity: s.npshaM < 4.5 || hasHydDeficit ? 'critical' : 'warning',
      shortPill: `FALLO: FILTRO SUCIO / CAVITACIÓN`,
      title: `Obstrucción en filtro de aspiración (${Math.round(s.pumpCfg.strainerClogPct)} %) · NPSHa = ${s.npshaM.toFixed(1)} m`,
      why: `La suciedad acumulada en la tubería de aspiración hunde la altura neta positiva disponible a ${s.npshaM.toFixed(1)} m (requerido ≥ 4,2 m con margen 4,5 m). El agua entra en cavitación dentro del impulsor de la bomba y desploma la presión de salida a ${h.supplyPressureBar.toFixed(2)} bar.`,
      howToFixReal: 'En sala de bombas / aljibe: aislar temporalmente la línea afectada, desmontar y limpiar la cesta del filtro de aspiración y la placa antivórtice del depósito, verificando que la pérdida en aspiración no supere los límites de UNE 23500.',
      norma: 'UNE 23500:2021 apdo. 6.4 (Condiciones de aspiración y NPSH) · RIPCI Anexo II',
      fixBtnLabel: '⚡ Limpiar filtro de aspiración al 0 % y recuperar NPSHa',
      fixAction: 'clean_strainer'
    });
  }

  // 5. Aljibe agotado o autonomía inferior a la reglamentaria
  if (s.pumpCfg.tankEmpty || hasEnduranceFault) {
    causes.push({
      id: 'tank_endurance_deficit',
      severity: s.pumpCfg.tankEmpty ? 'critical' : 'warning',
      shortPill: s.pumpCfg.tankEmpty ? 'FALLO: ALJIBE PCI AGOTADO' : 'DÉFICIT RESERVA ALJIBE',
      title: s.pumpCfg.tankEmpty
        ? 'Reserva de agua del Aljibe PCI agotada (0 m³)'
        : `Autonomía actual de ${Math.round(enduranceMin)} min inferior a los ${p.supplyTimeMin} min reglamentarios`,
      why: s.pumpCfg.tankEmpty
        ? 'El volumen de los depósitos se ha consumido por completo durante la descarga, dejando la bomba en vacío sin agua que impulsar.'
        : `Con un caudal demandado de ${h.totalFlowLpm.toFixed(0)} L/min (${(h.totalFlowLpm * 0.06).toFixed(1)} m³/h) y ${s.tankRemainingM3.toFixed(0)} m³ disponibles, la reserva se agota en ${Math.round(enduranceMin)} min, incumpliendo los ${p.supplyTimeMin} min mínimos exigidos.`,
      howToFixReal: 'En ingeniería / planta: rellenar al 100 % los depósitos mediante acometida de reposición o, si el caudal de simultaneidad supera la capacidad instalada, ampliar volumen útil de reserva (ej. depósito adicional) o sectorizar áreas de operación.',
      norma: `UNE-EN 12845 Tabla 19 / UNE 23500 / MIE APQ-1 (${p.supplyTimeMin} min de autonomía obligatoria)`,
      fixBtnLabel: '⚡ Rellenar Aljibe PCI al 100 % de su capacidad nominal',
      fixAction: 'refill_tank'
    });
  }

  // 6. Tubería subdimensionada o rugosidad interna excesiva (pérdida de carga Hazen-Williams)
  const pipesReduced = s.mainDiaScale < 0.96 || s.branchDiaScale < 0.96;
  const highRoughness = s.cFactorOverride !== null && s.cFactorOverride < 115;
  const excessiveVel = hasOpenHeads && (h.maxMainVelocityMs > maxAllowedMainVel || h.maxBranchVelocityMs > maxAllowedBranchVel);
  if ((pipesReduced || highRoughness) && (hasHydDeficit || excessiveVel || s.status === 'uncontrolled')) {
    causes.push({
      id: 'undersized_or_rough_pipes',
      severity: hasHydDeficit ? 'critical' : 'warning',
      shortPill: 'DÉFICIT: PÉRDIDA EN TUBERÍAS',
      title: `Exceso de fricción en tuberías (${h.pressureBudget.networkFrictionBar.toFixed(2)} bar perdidos en red)`,
      why: `Se han reducido los diámetros (Colectores al ${Math.round(s.mainDiaScale * 100)} %, Ramales al ${Math.round(s.branchDiaScale * 100)} %) o empeorado la rugosidad interior (C = ${s.cFactorOverride || 120}). Como la pérdida Hazen-Williams crece con d⁻⁴·⁸⁷, la velocidad sube a ${h.maxMainVelocityMs.toFixed(2)} / ${h.maxBranchVelocityMs.toFixed(2)} m/s y al emisor #${h.worstHead?.label || '--'} solo le llegan ${worstP.toFixed(2)} bar (${realD.toFixed(1)} mm/min < ${targetD.toFixed(1)} mm/min).`,
      howToFixReal: 'En proyecto / obra: subir un escalón comercial el diámetro nominal DN de los colectores y ramales estrangulados (ej. pasar de DN 50 a DN 65 o de DN 80 a DN 100 reduce la pérdida de carga en un ~70 %), cerrar la red en anillo mallado y sustituir tramos corroídos por tubería limpia (C ≥ 120).',
      norma: 'UNE-EN 12845 apdo. 13.2 (Cálculo Hazen-Williams y límites de velocidad) · UNE 23503 apdo. 11',
      fixBtnLabel: '⚡ Restaurar diámetros DN CYPE (100 %) y coeficiente C nominal',
      fixAction: 'restore_pipe_dn_and_c'
    });
  }

  // 7. Presión / caudal / régimen de bomba reducidos, sobrecota +ΔZ, simultaneidad BIE o Factor K bajo
  const pd = p.pumpDefault;
  const lowPumpOrExtraLoad =
    s.pumpCfg.ratedPressureBar < pd.ratedPressureBar * 0.95 ||
    s.pumpCfg.ratedFlowLpm < pd.ratedFlowLpm * 0.92 ||
    s.pumpCfg.electricSpeedPct < 96 ||
    s.elevationOffsetM > 0.5 ||
    s.bieFlowLpm > 0 ||
    s.kScale < 0.95;

  if (hasHydDeficit && lowPumpOrExtraLoad) {
    const details = [];
    if (s.kScale < 0.95) details.push(`Factor K reducido al ${Math.round(s.kScale * 100)} %`);
    if (s.pumpCfg.ratedPressureBar < pd.ratedPressureBar * 0.95) details.push(`P_nom bajada a ${s.pumpCfg.ratedPressureBar.toFixed(2)} bar (diseño ${pd.ratedPressureBar.toFixed(2)} bar)`);
    if (s.pumpCfg.ratedFlowLpm < pd.ratedFlowLpm * 0.92) details.push(`Q_nom bajado a ${Math.round(s.pumpCfg.ratedFlowLpm)} L/min`);
    if (s.pumpCfg.electricSpeedPct < 96) details.push(`régimen de giro al ${Math.round(s.pumpCfg.electricSpeedPct)} %`);
    if (s.elevationOffsetM > 0.5) details.push(`sobrecota geométrica +${s.elevationOffsetM.toFixed(1)} m (-${(s.elevationOffsetM * 0.0981).toFixed(2)} bar)`);
    if (s.bieFlowLpm > 0) details.push(`demanda simultánea de BIEs (${s.bieFlowLpm} L/min)`);

    causes.push({
      id: 'pump_k_or_elevation_deficit',
      severity: 'critical',
      shortPill: 'DÉFICIT PRESIÓN / DENSIDAD',
      title: `Aporte insuficiente en emisor #${h.worstHead?.label || '--'} (${realD.toFixed(1)} de ${targetD.toFixed(1)} mm/min)`,
      why: `El emisor más desfavorable descarga ${realD.toFixed(1)} mm/min a ${worstP.toFixed(2)} bar, sin alcanzar el objetivo reglamentario (${targetD.toFixed(1)} mm/min y ≥ ${minP.toFixed(2)} bar). Motivo activo: ${details.join(' · ')}.`,
      howToFixReal: s.kScale < 0.95
        ? 'En ingeniería / obra: instalar boquillas/rociadores con el Factor K nominal del cálculo hidráulico (p. ej. K=40 en lugar de K=33,1 en isla de camiones, o K=115 en cubierta Nave 12) o recalcular e incrementar la presión de tarado del grupo de bombeo.'
        : 'En sala de bombas / ingeniería: seleccionar un grupo de bombeo con mayor altura manométrica nominal (P_nom), verificar las 2.900 rpm nominales del motor y dimensionar el colector para absorber la simultaneidad de BIEs y la altura geométrica real.',
      norma: 'UNE-EN 12845 apdo. 7 y 13 · UNE 23503 apdo. 5.2 (Densidad de diseño Q = K·√P)',
      fixBtnLabel: '⚡ Restaurar curva de bomba, Factor K (100 %), cota y BIE a diseño',
      fixAction: 'restore_pump_k_elev'
    });
  }

  // 8. Focos colocados fuera de la huella física protegida por rociadores/boquillas
  const outOfZoneFires = (s.fires || []).filter(f => (f.nearestEmitterDistM || 0) > 8.8 && !f.contained);
  if (s.fireActive && outOfZoneFires.length > 0) {
    causes.push({
      id: 'fire_outside_protected_footprint',
      severity: 'critical',
      shortPill: 'FOCO FUERA DE ZONA PROTEGIDA',
      title: `${outOfZoneFires.length} foco(s) encendido(s) fuera del alcance físico de los rociadores`,
      why: `Has colocado un foco a ${outOfZoneFires[0].nearestEmitterDistM.toFixed(1)} m del emisor más cercano (fuera del radio de cobertura de la nave o pórtico de descarga). Aunque la hidráulica de la red esté en verde, los conos de agua no alcanzan ese punto exterior y el fuego crece libremente hasta ${Math.round(outOfZoneFires[0].hrrKw)} kW.`,
      howToFixReal: 'En obra real: si existe almacenamiento o trasiego exterior en esa zona, debe ampliarse la red de rociadores/pulverizadores sobre dicha área o protegerse mediante red perimetral de hidrantes exteriores / monitores según RD 164/2025 Anexo III y UNE 23500.',
      norma: 'UNE-EN 12845 apdo. 5 (Extensión de la protección por rociadores) · RD 164/2025',
      fixBtnLabel: '⚡ Retirar focos exteriores y ensayar dentro de la zona protegida',
      fixAction: 'relocate_fires_inside'
    });
  }

  // 9. Sobrecarga por múltiples focos independientes simultáneos (> base reglamentaria)
  if (s.fireActive && (s.fires?.length || 0) >= 3 && (hasHydDeficit || s.status === 'uncontrolled')) {
    causes.push({
      id: 'multi_fire_overload',
      severity: 'critical',
      shortPill: `SOBRECARGA MULTI-FOCO (${s.fires.length} FUEGOS)`,
      title: `Simultaneidad extrema de ${s.fires.length} incendios independientes (${h.openCount} emisores abiertos)`,
      why: `Las normas PCI dimensionan la red y las bombas para controlar 1 foco de incendio sobre el Área de Operación (${p.areaOperationM2} m²), no ${s.fires.length} incendios simultáneos provocados en puntos distintos (${Math.round(s.hrrKw)} kW totales). Al abrirse demasiados rociadores a la vez, el caudal sube a ${h.totalFlowLpm.toFixed(0)} L/min y agota la curva de presión.`,
      howToFixReal: 'En ingeniería: ensayar conforme a la hipótesis reglamentaria de foco único en el punto más desfavorable; si existe riesgo real de ignición múltiple simultánea (sabotaje o explosión), se requiere sectorización EI o red de diluvio dimensionada a inundación total.',
      norma: 'UNE-EN 12845 apdo. 3.3 (Área de operación de diseño para foco único)',
      fixBtnLabel: '⚡ Dejar 1 único foco reglamentario de diseño y estabilizar red',
      fixAction: 'keep_single_design_fire'
    });
  }

  // 10. En diluvio: fuego creciendo antes de que disparen ambas zonas ATEX Z1 ∧ Z2
  if (p.systemType === 'deluge' && s.fireActive && !s.delugeTripped && !s.delugeAborted && s.hrrKw >= 2500) {
    causes.push({
      id: 'deluge_waiting_coincidence',
      severity: 'warning',
      shortPill: 'ESPERANDO DISPARO ATEX Z1∧Z2',
      title: 'La válvula de diluvio aún espera coincidencia de las 2 zonas ATEX (88 °C)',
      why: `El incendio ya alcanza ${Math.round(s.hrrKw)} kW pero aún no han alcanzado 88 °C al menos una sonda de Zona 1 y otra de Zona 2 simultáneamente (lógica de doble detección cruzada anti-falsa alarma).`,
      howToFixReal: 'En emergencia real: el operario de planta o sala de control debe pulsar de inmediato el Pulsador Manual Amarillo [PD] sin esperar al calentamiento térmico de la segunda sonda. En diseño: revisar espaciamiento de detectores térmicos (Sv ≤ 7,5 m²).',
      norma: 'UNE 23007-14 / UNE-EN 54-5 y UNE-EN 12094-1 (Coincidencia de zonas y disparo manual)',
      fixBtnLabel: '⚡ Pulsar Disparo Manual [PD] e inundar las 16 boquillas ya',
      fixAction: 'trip_deluge_pd_now'
    });
  }

  // 11. Respaldo general si un proyecto importado tiene déficit en su diseño base sin sliders alterados
  if ((hasHydDeficit || s.status === 'uncontrolled') && causes.length === 0) {
    causes.push({
      id: 'base_design_hydraulic_deficit',
      severity: 'critical',
      shortPill: 'DÉFICIT HIDRÁULICO DE RED',
      title: `El diseño base no alcanza presión/densidad en el emisor #${h.worstHead?.label || '--'}`,
      why: `Con ${h.openCount} emisores abiertos, el nudo crítico #${h.worstHead?.label || '--'} recibe ${worstP.toFixed(2)} bar (mínimo ${minP.toFixed(2)} bar) y ${realD.toFixed(1)} mm/min (objetivo ${targetD.toFixed(1)} mm/min). La combinación actual de bomba y diámetros de red resulta insuficiente para esta demanda.`,
      howToFixReal: 'En proyecto de ingeniería: incrementar la presión nominal del grupo de bombeo (+20–30 %) y/o ampliar un diámetro nominal comercial los colectores principales para reducir la caída por fricción.',
      norma: 'UNE-EN 12845 apdo. 13 / UNE 23503 — Equilibrio hidráulico de red',
      fixBtnLabel: '⚡ Potenciar Bomba (+25 % P_nom) y Colectores (+15 % DN)',
      fixAction: 'boost_base_pump_and_pipes'
    });
  }

  // Signos vitales resumidos para el cuadro comparativo del modal
  const vitals = [
    {
      label: 'Presión emisor crítico',
      actual: hasOpenHeads ? `${worstP.toFixed(2)} bar` : `${h.supplyPressureBar.toFixed(2)} bar (reposo)`,
      target: `≥ ${minP.toFixed(2)} bar`,
      ok: !hasOpenHeads || worstP >= minP
    },
    {
      label: 'Densidad de descarga',
      actual: hasOpenHeads ? `${realD.toFixed(1)} mm/min` : 'En espera',
      target: `≥ ${targetD.toFixed(1)} mm/min`,
      ok: !hasOpenHeads || realD >= targetD * 0.92
    },
    {
      label: 'Aspiración NPSHa',
      actual: `${s.npshaM.toFixed(1)} m`,
      target: '≥ 4.5 m (req. 4.2 m)',
      ok: s.npshaM >= 4.5
    },
    {
      label: 'Velocidad Colector / Ramal',
      actual: `${h.maxMainVelocityMs.toFixed(2)} / ${h.maxBranchVelocityMs.toFixed(2)} m/s`,
      target: `≤ ${maxAllowedMainVel.toFixed(0)} / ${maxAllowedBranchVel.toFixed(0)} m/s`,
      ok: !hasOpenHeads || (h.maxMainVelocityMs <= maxAllowedMainVel && h.maxBranchVelocityMs <= maxAllowedBranchVel)
    },
    {
      label: 'Autonomía Aljibe PCI',
      actual: hasOpenHeads && h.totalFlowLpm > 5 ? `${Math.round(enduranceMin)} min` : `${s.tankRemainingM3.toFixed(0)} m³ (100%)`,
      target: `≥ ${p.supplyTimeMin} min`,
      ok: !s.pumpCfg.tankEmpty && (!hasOpenHeads || enduranceMin >= p.supplyTimeMin)
    }
  ];

  const hasCritical = causes.some(c => c.severity === 'critical') || s.status === 'uncontrolled' || hasHydDeficit;
  const hasWarning = !hasCritical && causes.length > 0;

  let pillText = 'SISTEMA EN ESPERA — PRESURIZADO';
  let summaryTitle = 'La instalación opera dentro de todos los parámetros de diseño';
  let summaryText = `Todos los indicadores hidráulicos (presión, densidad, aspiración NPSHa, velocidades y reserva de agua) cumplen los umbrales reglamentarios de ${p.systemType === 'deluge' ? 'UNE 23503 / MIE APQ-1' : 'UNE-EN 12845 / UNE 23500'}.`;

  if (hasCritical) {
    const mainCause = causes[0];
    pillText = `⚠ ${mainCause ? mainCause.shortPill : 'FALLO / DÉFICIT CRÍTICO'} · Clic solución ↗`;
    summaryTitle = `Se ha detectado ${causes.length === 1 ? '1 causa raíz de fallo' : `${causes.length} causas activas de fallo`} en la simulación`;
    summaryText = 'Revisa debajo el motivo físico exacto por el que falla la instalación en este momento, qué exige la normativa en obra real y pulsa el botón verde para repararlo al instante.';
  } else if (hasWarning) {
    pillText = `⚠ ${causes[0].shortPill} · Ver detalle ↗`;
    summaryTitle = 'Aviso operativo activo durante la simulación';
    summaryText = 'El sistema aún no ha entrado en colapso hidráulico total, pero existe una condición anómala que conviene corregir.';
  }

  return {
    hasFailure: hasCritical || hasWarning,
    severity: hasCritical ? 'critical' : (hasWarning ? 'warning' : 'ok'),
    pillText,
    summaryTitle,
    summaryText,
    causes,
    vitals
  };
}

export function applyDiagnosticFixAction(app, actionId) {
  const p = app.activeProject;
  const s = app.simState;
  const pd = p.pumpDefault;

  const syncSliderDom = (sliderId, valId, value, text) => {
    const sl = document.getElementById(sliderId);
    const vl = document.getElementById(valId);
    if (sl) sl.value = String(value);
    if (vl) vl.textContent = text;
  };

  const runAction = (act) => {
    switch (act) {
      case 'unlock_deluge_pp': {
        s.delugeAborted = false;
        document.getElementById('btnAbortDeluge')?.classList.remove('pp-armed');
        if (s.fireActive) {
          app.tripDelugeManually();
        }
        break;
      }
      case 'open_control_valve': {
        s.pumpCfg.valveClosedPct = 0;
        syncSliderDom('valveSlider', 'valveVal', 0, '0% cerrada');
        break;
      }
      case 'restore_pumps_auto': {
        s.blackout = false;
        s.jockeyAuto = true;
        s.electricAuto = true;
        s.dieselAuto = true;
        s.dieselStarting = false;
        s.pumpCfg.activePumpMode = (s.openIds.size > 0 || s.bieFlowLpm > 0) ? 'electric' : 'jockey';
        const chkB = document.getElementById('chkBlackout');
        const chkJ = document.getElementById('chkJockeyAuto');
        const chkE = document.getElementById('chkElectricAuto');
        const chkD = document.getElementById('chkDieselAuto');
        if (chkB) chkB.checked = false;
        if (chkJ) chkJ.checked = true;
        if (chkE) chkE.checked = true;
        if (chkD) chkD.checked = true;
        break;
      }
      case 'clean_strainer': {
        s.pumpCfg.strainerClogPct = 0;
        syncSliderDom('strainerSlider', 'strainerVal', 0, '0%');
        break;
      }
      case 'refill_tank': {
        s.tankRemainingM3 = pd.tankVolumeM3 || 600;
        s.tankPct = 100;
        s.pumpCfg.tankEmpty = false;
        break;
      }
      case 'restore_pipe_dn_and_c': {
        s.mainDiaScale = 1.0;
        s.branchDiaScale = 1.0;
        s.cFactorOverride = null;
        syncSliderDom('mainDiaSlider', 'mainDiaVal', 1.0, '100% DN CYPE');
        syncSliderDom('branchDiaSlider', 'branchDiaVal', 1.0, '100% DN CYPE');
        const cSel = document.getElementById('cFactorSelect');
        if (cSel) cSel.value = 'cype';
        break;
      }
      case 'restore_pump_k_elev': {
        s.pumpCfg.ratedFlowLpm = pd.ratedFlowLpm;
        s.pumpCfg.ratedPressureBar = pd.ratedPressureBar;
        s.pumpCfg.shutoffBar = pd.shutoffBar;
        s.pumpCfg.electricSpeedPct = 100;
        s.kScale = 1.0;
        s.elevationOffsetM = 0;
        s.bieFlowLpm = 0;
        if (s.status === 'benchmark' && s.benchmarkMode?.kScaleOverride && s.benchmarkMode.kScaleOverride < 0.95) {
          // Cambiar a la envolvente K=40 si estaba en la prueba de boquilla reducida K=33.1
          const mainBm = (p.cypeBenchmarks || [])[0];
          if (mainBm) s.benchmarkMode = mainBm;
        }
        syncSliderDom('qRatedSlider', 'qRatedVal', pd.ratedFlowLpm, `${Math.round(pd.ratedFlowLpm)} L/min (${(pd.ratedFlowLpm * 0.06).toFixed(0)} m³/h)`);
        syncSliderDom('pRatedSlider', 'pRatedVal', pd.ratedPressureBar, `${pd.ratedPressureBar.toFixed(2)} bar`);
        syncSliderDom('pumpSpeedSlider', 'pumpSpeedVal', 100, '100%');
        syncSliderDom('elevOffsetSlider', 'elevOffsetVal', 0, '+0.0 m (0.00 bar)');
        const kSel = document.getElementById('kScaleSelect');
        const bieSel = document.getElementById('bieSelect');
        if (kSel) kSel.value = '1';
        if (bieSel) bieSel.value = '0';
        break;
      }
      case 'relocate_fires_inside': {
        const fz = p.fireZones[0];
        app.igniteFireAt(fz.x, fz.y, fz.z || 0, fz.sector || 'main', fz.alphaKwS2);
        if (p.systemType === 'deluge') {
          app.tripDelugeManually();
        }
        break;
      }
      case 'keep_single_design_fire': {
        const fz = p.fireZones[0];
        app.igniteFireAt(fz.x, fz.y, fz.z || 0, fz.sector || 'main', fz.alphaKwS2);
        if (p.systemType === 'deluge') {
          app.tripDelugeManually();
        } else {
          // Abrir los rociadores cercanos al foco único para estabilizar de inmediato
          for (const nd of p.network.nodes) {
            if (!nd.isEmitter) continue;
            if (Math.hypot(nd.x - fz.x, nd.y - fz.y) <= 4.6 && (!nd.sector || nd.sector === (fz.sector || 'main'))) {
              s.openIds.add(String(nd.id));
            }
          }
        }
        break;
      }
      case 'trip_deluge_pd_now': {
        app.tripDelugeManually();
        break;
      }
      case 'boost_base_pump_and_pipes': {
        const newP = Math.round(s.pumpCfg.ratedPressureBar * 1.25 * 100) / 100;
        s.pumpCfg.ratedPressureBar = newP;
        s.pumpCfg.shutoffBar = Math.max(newP + 1.5, Math.round(newP * 1.32 * 10) / 10);
        s.mainDiaScale = Math.max(1.15, s.mainDiaScale);
        syncSliderDom('pRatedSlider', 'pRatedVal', newP, `${newP.toFixed(2)} bar`);
        syncSliderDom('mainDiaSlider', 'mainDiaVal', s.mainDiaScale, `${Math.round(s.mainDiaScale * 100)}% DN CYPE`);
        break;
      }
    }
  };

  if (actionId === 'fix_all') {
    const diag = diagnoseSimulationState(app);
    for (const c of diag.causes) {
      runAction(c.fixAction);
    }
  } else {
    runAction(actionId);
  }

  // Recalcular inmediatamente NPSHa, red hidráulica y estado térmico de los focos activos
  app._updatePumpSequencing(0.1);
  app._stepTankAndNpsh(0.01);
  app.hydResult = solveHydraulicNetwork(p.network, s.openIds, {
    cFactorOverride: s.cFactorOverride,
    mainDiaScale: s.mainDiaScale,
    branchDiaScale: s.branchDiaScale,
    kFactorScale: s.kScale,
    elevationOffsetM: s.elevationOffsetM,
    bieFlowLpm: s.bieFlowLpm,
    pumpCfg: s.pumpCfg
  });

  // Si ya hay agua suficiente sobre los focos en zona protegida, estabilizar estado a controlado
  const minP = p.minHeadPressureBar || 0.35;
  const worstP = app.hydResult?.worstHead?.pressureBar ?? 0;
  if (s.fireActive && s.openIds.size > 0 && worstP >= minP) {
    let allInsideAndCooled = true;
    for (const f of s.fires) {
      let minDist = Infinity;
      for (const nd of p.network.nodes) {
        if (!nd.isEmitter) continue;
        if (p.systemType !== 'deluge' && nd.sector && f.sector && nd.sector !== f.sector) continue;
        const d = Math.hypot(nd.x - f.x, nd.y - f.y);
        if (d < minDist) minDist = d;
      }
      f.nearestEmitterDistM = minDist;
      if (minDist <= 8.8) {
        f.hrrKw = Math.min(f.hrrKw, 320);
        f.contained = true;
      } else {
        allInsideAndCooled = false;
      }
    }
    s.hrrKw = s.fires.reduce((acc, f) => acc + f.hrrKw, 0);
    if (allInsideAndCooled && s.fires.length > 0) {
      s.status = 'contained';
    }
  }

  app.needsHydraulicSolve = false;
  app._renderRightTelemetry();
  app._renderPumpCurveCanvas();
  app._renderActiveFiresList();
  app.v2UI?.refreshNormativeAuditUI?.();
}

// ============================================================================
// CONTROLADOR UI DE HOVER TOOLTIPS + MODAL DE DIAGNÓSTICO DE FALLO
// ============================================================================

export class InteractiveHelpAndDiagnosticsController {
  constructor(app, v2UI) {
    this.app = app;
    this.v2UI = v2UI;
    this._hoverTimer = null;
    this._activeHoverEl = null;

    this._suppressNativeTitles();
    this._bindHoverTooltips();
    this._bindFailureDiagnosticModal();
  }

  _suppressNativeTitles() {
    document.querySelectorAll('[title]').forEach((el) => {
      if (el.id === 'rcHelpClose' || el.classList.contains('insp-close')) return;
      const t = el.getAttribute('title');
      if (t) {
        el.setAttribute('data-orig-title', t);
        el.removeAttribute('title');
      }
    });
  }

  _findHoverHelpForTarget(target) {
    if (!target || typeof target.closest !== 'function') return null;
    for (const item of HOVER_HELP_CATALOG) {
      const matched = target.closest(item.selector);
      if (matched) {
        return { matchedEl: matched, info: item };
      }
    }
    return null;
  }

  _bindHoverTooltips() {
    const tip = document.getElementById('smartHoverTooltip');
    const badgeEl = document.getElementById('shtBadge');
    const titleEl = document.getElementById('shtTitle');
    const bodyEl = document.getElementById('shtBody');
    const normaEl = document.getElementById('shtNorma');
    if (!tip) return;

    const hideTip = () => {
      if (this._hoverTimer) {
        clearTimeout(this._hoverTimer);
        this._hoverTimer = null;
      }
      this._activeHoverEl = null;
      tip.classList.remove('visible');
    };

    const positionTip = (anchorEl) => {
      const rect = anchorEl.getBoundingClientRect();
      const tipW = tip.offsetWidth || 336;
      const tipH = tip.offsetHeight || 155;
      const margin = 12;

      let left = rect.left;
      let top = rect.bottom + 10;

      const inLeftDrawer = anchorEl.closest('#leftControlDrawer');
      const inRightDrawer = anchorEl.closest('#rightTelemetryDrawer');
      const inBottomDock = anchorEl.closest('.bottom-floating-dock');
      const inTopBar = anchorEl.closest('.top-bar');

      if (inLeftDrawer) {
        const dRect = inLeftDrawer.getBoundingClientRect();
        left = dRect.right + 12;
        top = rect.top - 6;
      } else if (inRightDrawer) {
        const dRect = inRightDrawer.getBoundingClientRect();
        left = dRect.left - tipW - 12;
        top = rect.top - 6;
      } else if (inBottomDock) {
        const dRect = inBottomDock.getBoundingClientRect();
        left = rect.left + rect.width * 0.5 - tipW * 0.5;
        top = dRect.top - tipH - 12;
      } else if (inTopBar) {
        left = rect.left + rect.width * 0.5 - tipW * 0.5;
        top = rect.bottom + 10;
      }

      left = Math.max(margin, Math.min(window.innerWidth - tipW - margin, left));
      top = Math.max(58, Math.min(window.innerHeight - tipH - margin, top));

      tip.style.left = `${Math.round(left)}px`;
      tip.style.top = `${Math.round(top)}px`;
    };

    document.addEventListener('pointerover', (e) => {
      // No mostrar si el popover de clic derecho está abierto
      if (document.getElementById('rightClickHelpPopover')?.classList.contains('visible')) {
        hideTip();
        return;
      }
      // Limpiar title nativo en nodos generados dinámicamente
      const withTitle = e.target?.closest?.('[title]');
      if (withTitle && !withTitle.classList.contains('insp-close')) {
        withTitle.setAttribute('data-orig-title', withTitle.getAttribute('title'));
        withTitle.removeAttribute('title');
      }

      const hit = this._findHoverHelpForTarget(e.target);
      if (!hit) {
        hideTip();
        return;
      }
      if (this._activeHoverEl === hit.matchedEl && tip.classList.contains('visible')) {
        return;
      }

      if (this._hoverTimer) clearTimeout(this._hoverTimer);
      this._activeHoverEl = hit.matchedEl;

      this._hoverTimer = setTimeout(() => {
        if (!this._activeHoverEl) return;
        badgeEl.textContent = hit.info.badge;
        titleEl.textContent = hit.info.title;
        bodyEl.textContent = hit.info.body;
        normaEl.textContent = hit.info.norma;
        tip.classList.add('visible');
        positionTip(hit.matchedEl);
      }, 85);
    });

    document.addEventListener('pointerout', (e) => {
      if (!this._activeHoverEl) return;
      const next = e.relatedTarget;
      if (next && this._activeHoverEl.contains(next)) return;
      hideTip();
    });

    window.addEventListener('pointerdown', () => hideTip(), { passive: true });
    window.addEventListener('wheel', () => hideTip(), { passive: true });
  }

  _bindFailureDiagnosticModal() {
    const modal = document.getElementById('failureDiagModal');
    const closeBtn = document.getElementById('failureDiagCloseBtn');
    const rightPill = document.getElementById('rightStatePill');
    const diagBox = document.getElementById('diagBox');
    const statusBanner = document.getElementById('statusBanner');

    if (!modal) return;

    const openModal = () => {
      this.v2UI?._closeOtherModals?.('failureDiagModal');
      modal.classList.add('visible');
      this.renderFailureDiagnosticModal();
    };

    rightPill?.addEventListener('click', openModal);
    diagBox?.addEventListener('click', openModal);
    statusBanner?.addEventListener('click', openModal);
    closeBtn?.addEventListener('click', () => modal.classList.remove('visible'));
  }

  renderFailureDiagnosticModal() {
    const modal = document.getElementById('failureDiagModal');
    if (!modal || !modal.classList.contains('visible')) return;

    const badge = document.getElementById('fdmStateBadge');
    const body = document.getElementById('fdmBodyContent');
    if (!body) return;

    const diag = diagnoseSimulationState(this.app);

    if (badge) {
      badge.className = 'vs-badge ' + (diag.severity === 'critical' ? 'fdm-badge-bad' : (diag.severity === 'warning' ? 'fdm-badge-warn' : 'fdm-badge-ok'));
      badge.textContent = diag.severity === 'critical'
        ? `FALLO CRÍTICO (${diag.causes.length})`
        : (diag.severity === 'warning' ? 'AVISO OPERATIVO' : 'SISTEMA EN PARÁMETROS');
    }

    const vitalsHtml = `
      <div class="fdm-vitals-grid">
        ${diag.vitals.map(v => `
          <div class="fdm-vital-card ${v.ok ? 'ok' : 'bad'}">
            <div class="fdm-v-lbl">${v.label}</div>
            <div class="fdm-v-val">${v.actual}</div>
            <div class="fdm-v-req">Exigido: ${v.target}</div>
          </div>
        `).join('')}
      </div>
    `;

    let causesHtml = '';
    if (diag.causes.length > 0) {
      causesHtml = `
        <div class="fdm-causes-list">
          ${diag.causes.map((c, idx) => `
            <div class="fdm-cause-card ${c.severity}">
              <div class="fdm-c-head">
                <span class="fdm-c-num">CAUSA #${idx + 1}</span>
                <span class="fdm-c-title">${c.title}</span>
              </div>
              <div class="fdm-c-block">
                <strong>🔴 ¿Por qué está fallando?</strong>
                <p>${c.why}</p>
              </div>
              <div class="fdm-c-block fix-guide">
                <strong>🛠️ ¿Qué habría que hacer para solucionarlo?</strong>
                <p>${c.howToFixReal}</p>
                <div class="fdm-c-norma">Normativa aplicable: ${c.norma}</div>
              </div>
              <div class="fdm-c-actions">
                <button class="btn-remediate fdm-fix-btn" data-diag-fix="${c.fixAction}">
                  ${c.fixBtnLabel}
                </button>
              </div>
            </div>
          `).join('')}
        </div>
        ${diag.causes.length > 1 ? `
          <button class="btn btn-auto-video" data-diag-fix="fix_all" style="width:100%;padding:10px;font-size:12px">
            ⚡ Solucionar TODAS las causas detectadas (${diag.causes.length}) en 1 clic
          </button>
        ` : ''}
      `;
    } else {
      causesHtml = `
        <div class="fdm-all-ok-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px">
            <div class="fdm-ok-title" style="margin:0">✅ Sin fallos ni déficits hidráulicos activos</div>
            <button type="button" id="btnCloseDiagWatch3D" class="btn btn-auto-video" style="width:auto;padding:6px 13px;font-size:11.5px">
              ✓ Cerrar y ver instalación / extinción en 3D
            </button>
          </div>
          <p>La bomba, las tuberías, el filtro de aspiración y las válvulas están trabajando dentro del rango normativo. Si quieres ver cómo actúa este diagnosticador ante una avería real, prueba cualquiera de estos ensayos rápidos:</p>
          <div class="fdm-demo-row">
            <button class="btn" data-demo-fault="undersized_pipe">Probar Tubería Pequeña</button>
            <button class="btn" data-demo-fault="clogged_strainer">Probar Filtro Obstruido</button>
            <button class="btn" data-demo-fault="closed_valve">Probar Válvula Cerrada 78%</button>
            <button class="btn" data-demo-fault="blackout_no_diesel">Probar Apagón sin Diésel</button>
          </div>
        </div>
      `;
    }

    body.innerHTML = `
      <div class="fdm-summary-banner ${diag.severity}">
        <div class="fdm-sum-title">${diag.summaryTitle}</div>
        <div class="fdm-sum-sub">${diag.summaryText}</div>
      </div>
      ${vitalsHtml}
      ${causesHtml}
      <div class="fdm-footer-links">
        <span>¿Quieres auditar el proyecto base frente a las 29 normas legales (Tabla 4 estanterías, APQ, in-rack)?</span>
        <button id="btnJumpToOcaAudit" class="chat-chip">Abrir Dictamen Legal OCA y Chat →</button>
      </div>
    `;

    body.querySelectorAll('[data-diag-fix]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyDiagnosticFixAction(this.app, btn.dataset.diagFix);
        this.renderFailureDiagnosticModal();
      });
    });

    body.querySelectorAll('[data-demo-fault]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.demoFault;
        if (key === 'undersized_pipe' || key === 'clogged_strainer') {
          this.app.applyScenarioPreset(key);
        } else if (key === 'closed_valve') {
          this.app._resetProjectDefaults();
          this.app.simState.pumpCfg.valveClosedPct = 78;
          const sl = document.getElementById('valveSlider');
          const vl = document.getElementById('valveVal');
          if (sl) sl.value = '78';
          if (vl) vl.textContent = '78% cerrada';
          const fz = this.app.activeProject.fireZones[0];
          this.app.igniteFireAt(fz.x, fz.y, fz.z || 0, fz.sector || 'main', fz.alphaKwS2);
          if (this.app.activeProject.systemType === 'deluge') this.app.tripDelugeManually();
        } else if (key === 'blackout_no_diesel') {
          this.app._resetProjectDefaults();
          this.app.simState.blackout = true;
          this.app.simState.dieselAuto = false;
          const cb = document.getElementById('chkBlackout');
          const cd = document.getElementById('chkDieselAuto');
          if (cb) cb.checked = true;
          if (cd) cd.checked = false;
          const fz = this.app.activeProject.fireZones[0];
          this.app.igniteFireAt(fz.x, fz.y, fz.z || 0, fz.sector || 'main', fz.alphaKwS2);
          if (this.app.activeProject.systemType === 'deluge') this.app.tripDelugeManually();
        }
        // Abrir al menos los rociadores del foco si es red húmeda para ver al instante el déficit en el modal
        if (this.app.activeProject.systemType !== 'deluge') {
          const fz = this.app.activeProject.fireZones[0];
          for (const nd of this.app.activeProject.network.nodes) {
            if (nd.isEmitter && Math.hypot(nd.x - fz.x, nd.y - fz.y) <= 6.2 && (!nd.sector || nd.sector === (fz.sector || 'main'))) {
              this.app.simState.openIds.add(String(nd.id));
            }
          }
        }
        this.app._updatePumpSequencing(0.1);
        this.app._stepTankAndNpsh(0.1);
        this.app.hydResult = solveHydraulicNetwork(this.app.activeProject.network, this.app.simState.openIds, {
          cFactorOverride: this.app.simState.cFactorOverride,
          mainDiaScale: this.app.simState.mainDiaScale,
          branchDiaScale: this.app.simState.branchDiaScale,
          kFactorScale: this.app.simState.kScale,
          elevationOffsetM: this.app.simState.elevationOffsetM,
          bieFlowLpm: this.app.simState.bieFlowLpm,
          pumpCfg: this.app.simState.pumpCfg
        });
        this.app._renderRightTelemetry();
        this.app._renderPumpCurveCanvas();
        this.renderFailureDiagnosticModal();
      });
    });

    document.getElementById('btnCloseDiagWatch3D')?.addEventListener('click', () => {
      modal.classList.remove('visible');
    });

    document.getElementById('btnJumpToOcaAudit')?.addEventListener('click', () => {
      modal.classList.remove('visible');
      document.getElementById('ocaHeaderBadge')?.click();
    });
  }
}
