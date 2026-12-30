/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — AUTO-GENERADOR DE BASE DE DATOS (SetupDatabase.gs)
 * ============================================================================
 * Función Maestra de 1 Clic: inicializarPlataformaPiloto()
 * - Crea el Google Sheet con las 16 pestañas operativas + Admins_Logs,
 *   Admins_Usuarios y Resumen_Diario_KPIs.
 * - Aplica estilos, encabezados congelados, validaciones desplegables y ancho.
 * - Crea el árbol de carpetas en Google Drive (/Piloto_Movilidad_NI/...).
 * - Siembra datos reales de Nicaragua (C$20/km Moto, C$40/km Carro, ciudades,
 *   bancos locales, requisitos inDrive NI, plantillas y registros piloto).
 * - Instala automáticamente los 4 Triggers programados (Triggers.gs).
 */

/**
 * Ejecuta la inicialización completa con 1 clic desde el editor de Apps Script.
 */
function inicializarPlataformaPiloto() {
  const props = PropertiesService.getScriptProperties();

  // 1. Crear o reutilizar Spreadsheet
  let ss;
  const existingId = props.getProperty(PROP_KEYS.SPREADSHEET_ID);
  if (existingId) {
    try {
      ss = SpreadsheetApp.openById(existingId);
    } catch (e) {
      ss = null;
    }
  }
  if (!ss) {
    ss = SpreadsheetApp.create("Vekto_Drive_Piloto_Nicaragua_DB");
    props.setProperty(PROP_KEYS.SPREADSHEET_ID, ss.getId());
  }
  ss.setSpreadsheetTimeZone("America/Managua");
  ss.setSpreadsheetLocale("es_NI");

  // 2. Crear estructura de carpetas en Google Drive
  const driveFolders = crearEstructuraCarpetasDrive();

  // 3. Crear todas las pestañas con encabezados, formatos y validaciones
  const definitions = obtenerDefinicionPestanas();
  definitions.forEach(function (def) {
    configurarPestana(ss, def);
  });

  // Eliminar hoja vacía predeterminada ("Hoja 1" o "Sheet1") si ya creamos las nuestras
  ["Sheet1", "Hoja 1"].forEach(function (defaultName) {
    const defSheet = ss.getSheetByName(defaultName);
    if (defSheet && ss.getSheets().length > 1) {
      ss.deleteSheet(defSheet);
    }
  });

  // 4. Sembrar datos semilla de Nicaragua (solo en pestañas vacías)
  sembrarDatosNicaragua(ss);

  // 5. Instalar Triggers automáticos (SLA 48h, vencimientos, limpieza, KPIs)
  instalarTriggersAutomaticos();

  // 6. Registrar log inicial
  logAdminAction(
    "setup@vektodrive.ni",
    "SUPERADMIN",
    "INICIALIZAR_PLATAFORMA_PILOTO",
    "SPREADSHEET",
    ss.getId(),
    {
      spreadsheet_url: ss.getUrl(),
      drive_root_url: driveFolders.rootUrl,
      total_pestanas: definitions.length
    }
  );

  const resumen = {
    mensaje: "Plataforma Piloto Nicaragua inicializada con éxito.",
    spreadsheet_id: ss.getId(),
    spreadsheet_url: ss.getUrl(),
    drive_folders: driveFolders,
    pestanas_creadas: definitions.map(function (d) {
      return d.name;
    })
  };

  Logger.log(JSON.stringify(resumen, null, 2));
  return resumen;
}

/**
 * Crea /Piloto_Movilidad_NI/ y todas sus subcarpetas en Google Drive.
 */
function crearEstructuraCarpetasDrive() {
  const props = PropertiesService.getScriptProperties();
  const rootName = "Piloto_Movilidad_NI";

  let rootFolder;
  const existingRootId = props.getProperty(PROP_KEYS.ROOT_FOLDER_ID);
  if (existingRootId) {
    try {
      rootFolder = DriveApp.getFolderById(existingRootId);
    } catch (e) {
      rootFolder = null;
    }
  }
  if (!rootFolder) {
    const existing = DriveApp.getFoldersByName(rootName);
    rootFolder = existing.hasNext() ? existing.next() : DriveApp.createFolder(rootName);
  }

  const conductoresFolder = getOrCreateSubfolder(rootFolder, "Conductores");
  const soporteFolder = getOrCreateSubfolder(rootFolder, "Soporte");
  const brandingFolder = getOrCreateSubfolder(rootFolder, "Branding");
  const recargasFolder = getOrCreateSubfolder(rootFolder, "Recargas");
  const backupsFolder = getOrCreateSubfolder(rootFolder, "Backups");

  props.setProperties({
    [PROP_KEYS.ROOT_FOLDER_ID]: rootFolder.getId(),
    [PROP_KEYS.CONDUCTORES_FOLDER_ID]: conductoresFolder.getId(),
    [PROP_KEYS.SOPORTE_FOLDER_ID]: soporteFolder.getId(),
    [PROP_KEYS.BRANDING_FOLDER_ID]: brandingFolder.getId(),
    [PROP_KEYS.RECARGAS_FOLDER_ID]: recargasFolder.getId(),
    [PROP_KEYS.BACKUPS_FOLDER_ID]: backupsFolder.getId()
  });

  return {
    rootId: rootFolder.getId(),
    rootUrl: rootFolder.getUrl(),
    conductoresId: conductoresFolder.getId(),
    soporteId: soporteFolder.getId(),
    brandingId: brandingFolder.getId(),
    recargasId: recargasFolder.getId(),
    backupsId: backupsFolder.getId()
  };
}

/**
 * Define el esquema exacto de todas las pestañas de la base de datos piloto.
 */
function obtenerDefinicionPestanas() {
  return [
    {
      name: SHEETS.CONFIG_GLOBAL,
      tabColor: "#16A34A",
      headers: [
        "clave",
        "categoria",
        "valor",
        "tipo_dato",
        "descripcion",
        "ultima_actualizacion"
      ],
      validations: {
        tipo_dato: ["STRING", "NUMBER", "BOOLEAN", "COLOR", "URL", "JSON"]
      }
    },
    {
      name: SHEETS.PLANTILLAS,
      tabColor: "#0EA5E9",
      headers: [
        "plantilla_id",
        "tipo",
        "titulo",
        "contenido_con_variables",
        "activo"
      ],
      validations: {
        tipo: [
          "WHATSAPP_RECIBIDO_48H",
          "WHATSAPP_APROBADO",
          "WHATSAPP_CORRECCION",
          "WHATSAPP_RECHAZADO",
          "WHATSAPP_SOS",
          "RESPUESTA_RAPIDA_CHAT_VIAJE",
          "RESPUESTA_RAPIDA_SOPORTE",
          "MOTIVO_CANCELACION",
          "ETIQUETA_CALIFICACION"
        ]
      }
    },
    {
      name: SHEETS.REQUISITOS_DOC,
      tabColor: "#6366F1",
      headers: [
        "doc_id",
        "aplica_a",
        "nombre_visible",
        "instruccion_foto",
        "obligatorio",
        "requiere_vencimiento",
        "orden",
        "activo"
      ],
      validations: {
        aplica_a: ["TODOS", "MOTO", "CARRO"]
      }
    },
    {
      name: SHEETS.CUENTAS_BANCARIAS,
      tabColor: "#F59E0B",
      headers: [
        "cuenta_id",
        "banco",
        "titular",
        "numero_cuenta",
        "moneda",
        "instrucciones",
        "activa"
      ],
      validations: {
        moneda: ["NIO", "USD"]
      }
    },
    {
      name: SHEETS.CIUDADES,
      tabColor: "#10B981",
      headers: [
        "ciudad_id",
        "nombre_ciudad",
        "activa",
        "modo_operacion",
        "tarifa_base_moto_nio",
        "precio_km_moto_nio",
        "tarifa_min_moto_nio",
        "tarifa_base_carro_nio",
        "precio_km_carro_nio",
        "tarifa_min_carro_nio",
        "precio_km_envio_moto_nio",
        "recargo_carro_ac_nio",
        "radio_busqueda_km",
        "modo_lanzamiento_gratis",
        "comision_pct_moto",
        "comision_pct_carro",
        "comision_pct_envio",
        "saldo_minimo_billetera_nio",
        "lat_centro",
        "lng_centro"
      ],
      validations: {
        modo_operacion: ["SUBASTA_INDRIVE", "TARIFA_FIJA"]
      }
    },
    {
      name: SHEETS.PASAJEROS,
      tabColor: "#3B82F6",
      headers: [
        "pasajero_id",
        "telefono_ni",
        "pin_hash",
        "nombre",
        "apellido",
        "correo",
        "foto_url",
        "cedula_numero",
        "cedula_verificada",
        "contactos_emergencia_json",
        "direcciones_favoritas_json",
        "calificacion_promedio",
        "total_viajes",
        "estado",
        "fecha_registro"
      ],
      validations: {
        estado: ["ACTIVO", "SUSPENDIDO", "BLOQUEADO"]
      }
    },
    {
      name: SHEETS.CONDUCTORES,
      tabColor: "#84CC16",
      headers: [
        "conductor_id",
        "telefono_ni",
        "password_hash",
        "nombre_completo",
        "fecha_nacimiento",
        "correo",
        "ciudad_id",
        "modalidad",
        "app_navegacion_preferida",
        "foto_perfil_url",
        "cedula_numero",
        "cedula_frente_url",
        "cedula_reverso_url",
        "selfie_cedula_url",
        "record_policia_url",
        "record_vencimiento",
        "licencia_numero",
        "licencia_categoria",
        "licencia_vencimiento",
        "licencia_frente_url",
        "licencia_reverso_url",
        "estado_verificacion",
        "fecha_envio_solicitud",
        "fecha_limite_48h",
        "documentos_rechazados_json",
        "motivo_decision",
        "revisado_por",
        "fecha_decision",
        "online",
        "lat_actual",
        "lng_actual",
        "ultima_actualizacion_gps",
        "es_conductor_fundador",
        "exento_comision_hasta",
        "saldo_billetera_nio",
        "calificacion_promedio",
        "total_viajes"
      ],
      validations: {
        modalidad: ["MOTO", "CARRO", "AMBOS"],
        app_navegacion_preferida: ["GOOGLE_MAPS", "WAZE"],
        estado_verificacion: [
          "BORRADOR",
          "EN_REVISION",
          "CORRECCION_REQUERIDA",
          "APROBADO",
          "RECHAZADO",
          "SUSPENDIDO"
        ]
      }
    },
    {
      name: SHEETS.VEHICULOS,
      tabColor: "#22C55E",
      headers: [
        "vehiculo_id",
        "conductor_id",
        "tipo",
        "marca",
        "modelo",
        "anio",
        "color",
        "placa",
        "capacidad",
        "aire_acondicionado",
        "casco_extra",
        "circulacion_url",
        "soa_url",
        "soa_vencimiento",
        "inspeccion_mecanica_url",
        "foto_frontal_url",
        "foto_trasera_url",
        "foto_lateral_url",
        "foto_interior_o_casco_url",
        "activo"
      ],
      validations: {
        tipo: ["MOTO", "SEDAN", "HATCHBACK", "SUV"]
      }
    },
    {
      name: SHEETS.VIAJES,
      tabColor: "#06B6D4",
      headers: [
        "viaje_id",
        "pasajero_id",
        "conductor_id",
        "vehiculo_id",
        "ciudad_id",
        "tipo_servicio",
        "origen_lat",
        "origen_lng",
        "origen_direccion",
        "origen_referencia",
        "destino_lat",
        "destino_lng",
        "destino_direccion",
        "destino_referencia",
        "paradas_json",
        "distancia_km",
        "duracion_min",
        "precio_km_aplicado_nio",
        "tarifa_sugerida_nio",
        "oferta_pasajero_nio",
        "precio_final_nio",
        "metodo_pago",
        "notas_pasajero",
        "pin_inicio",
        "estado",
        "modo_lanzamiento_aplicado",
        "comision_pct_aplicada",
        "comision_cobrada_nio",
        "ganancia_neta_conductor_nio",
        "motivo_cancelacion",
        "token_rastreo_publico",
        "creado_en",
        "aceptado_en",
        "iniciado_en",
        "completado_en"
      ],
      validations: {
        tipo_servicio: ["MOTO", "CARRO", "CARRO_AC", "ENVIO_MOTO"],
        estado: [
          "BUSCANDO",
          "ASIGNADO",
          "CONDUCTOR_LLEGO",
          "EN_CURSO",
          "COMPLETADO",
          "CANCELADO"
        ]
      }
    },
    {
      name: SHEETS.OFERTAS,
      tabColor: "#8B5CF6",
      headers: [
        "oferta_id",
        "viaje_id",
        "conductor_id",
        "vehiculo_id",
        "precio_ofertado_nio",
        "eta_minutos",
        "estado",
        "creado_en",
        "expira_en"
      ],
      validations: {
        estado: ["PENDIENTE", "ACEPTADA", "RECHAZADA", "EXPIRADA"]
      }
    },
    {
      name: SHEETS.CHAT_VIAJES,
      tabColor: "#14B8A6",
      headers: [
        "mensaje_id",
        "viaje_id",
        "remitente_rol",
        "remitente_id",
        "tipo",
        "mensaje",
        "leido",
        "creado_en"
      ],
      validations: {
        remitente_rol: ["PASAJERO", "CONDUCTOR"],
        tipo: ["TEXTO", "RESPUESTA_RAPIDA", "UBICACION"]
      }
    },
    {
      name: SHEETS.CHAT_SOPORTE,
      tabColor: "#EC4899",
      headers: [
        "mensaje_soporte_id",
        "ticket_id",
        "usuario_id",
        "usuario_rol",
        "remitente",
        "admin_nombre",
        "mensaje",
        "adjunto_url",
        "leido",
        "creado_en"
      ],
      validations: {
        usuario_rol: ["PASAJERO", "CONDUCTOR"],
        remitente: ["USUARIO", "ADMIN"]
      }
    },
    {
      name: SHEETS.ALERTAS_SOPORTE,
      tabColor: "#EF4444",
      headers: [
        "ticket_id",
        "viaje_id",
        "usuario_id",
        "rol",
        "categoria",
        "prioridad",
        "lat",
        "lng",
        "asunto",
        "estado",
        "ultimo_mensaje_en",
        "creado_en"
      ],
      validations: {
        rol: ["PASAJERO", "CONDUCTOR", "SISTEMA"],
        categoria: [
          "SOS",
          "PROBLEMA_VIAJE",
          "VERIFICACION_48H",
          "OBJETO_PERDIDO",
          "BILLETERA",
          "OTRO"
        ],
        prioridad: ["CRITICA", "ALTA", "NORMAL"],
        estado: ["ABIERTO", "EN_ATENCION", "RESUELTO"]
      }
    },
    {
      name: SHEETS.BILLETERA,
      tabColor: "#EAB308",
      headers: [
        "movimiento_id",
        "conductor_id",
        "viaje_id",
        "tipo",
        "monto_nio",
        "banco",
        "referencia_bancaria",
        "comprobante_url",
        "estado",
        "admin_revisor",
        "creado_en"
      ],
      validations: {
        tipo: [
          "RECARGA",
          "DESCUENTO_COMISION",
          "BONO_LANZAMIENTO",
          "BONO_REFERIDO",
          "AJUSTE_ADMIN"
        ],
        estado: ["PENDIENTE", "APROBADO", "RECHAZADO"]
      }
    },
    {
      name: SHEETS.CALIFICACIONES,
      tabColor: "#F97316",
      headers: [
        "calificacion_id",
        "viaje_id",
        "de_rol",
        "de_id",
        "para_rol",
        "para_id",
        "estrellas",
        "etiquetas_json",
        "comentario",
        "bloquear_emparejamiento",
        "creado_en"
      ],
      validations: {
        de_rol: ["PASAJERO", "CONDUCTOR"],
        para_rol: ["PASAJERO", "CONDUCTOR"]
      }
    },
    {
      name: SHEETS.CUPONES,
      tabColor: "#A855F7",
      headers: [
        "cupon_id",
        "codigo",
        "tipo",
        "valor_descuento",
        "monto_minimo_nio",
        "aplica_a_rol",
        "usos_actuales",
        "usos_maximos",
        "ciudad_id",
        "expira_en",
        "activo",
        "creado_en"
      ],
      validations: {
        tipo: ["MONTO_NIO", "PORCENTAJE", "BONO_REFERIDO"],
        aplica_a_rol: ["PASAJERO", "CONDUCTOR", "TODOS"]
      }
    },
    {
      name: SHEETS.ADMINS_LOGS,
      tabColor: "#64748B",
      headers: [
        "log_id",
        "admin_email",
        "admin_rol",
        "accion",
        "entidad",
        "entidad_id",
        "detalle_json",
        "creado_en"
      ]
    },
    {
      name: SHEETS.ADMINS_USUARIOS,
      tabColor: "#0F172A",
      headers: [
        "admin_id",
        "nombre",
        "email",
        "password_hash",
        "rol",
        "activo",
        "ultimo_acceso",
        "creado_en"
      ],
      validations: {
        rol: ["SUPERADMIN", "VALIDADOR", "FINANZAS", "SOPORTE"]
      }
    },
    {
      name: SHEETS.RESUMEN_KPIS,
      tabColor: "#0284C7",
      headers: [
        "fecha",
        "viajes_totales",
        "viajes_completados",
        "viajes_cancelados",
        "km_recorridos_totales",
        "volumen_bruto_nio",
        "comision_recaudada_nio",
        "conductores_nuevos",
        "conductores_aprobados",
        "tickets_soporte_resueltos",
        "alertas_sos_registradas",
        "generado_en"
      ]
    }
  ];
}

/**
 * Crea o actualiza una pestaña con estilo profesional, encabezados congelados y validaciones.
 */
function configurarPestana(ss, def) {
  let sheet = ss.getSheetByName(def.name);
  if (!sheet) {
    sheet = ss.insertSheet(def.name);
  }
  sheet.setTabColor(def.tabColor);

  const headerRange = sheet.getRange(1, 1, 1, def.headers.length);
  headerRange.setValues([def.headers]);
  headerRange
    .setBackground("#0F172A")
    .setFontColor("#F8FAFC")
    .setFontWeight("bold")
    .setFontSize(10)
    .setVerticalAlignment("middle")
    .setHorizontalAlignment("left");
  sheet.setRowHeight(1, 32);
  sheet.setFrozenRows(1);

  if (def.validations) {
    Object.keys(def.validations).forEach(function (colName) {
      const colIdx = def.headers.indexOf(colName);
      if (colIdx !== -1) {
        const rule = SpreadsheetApp.newDataValidation()
          .requireValueInList(def.validations[colName], true)
          .setAllowInvalid(true)
          .build();
        sheet.getRange(2, colIdx + 1, 500, 1).setDataValidation(rule);
      }
    });
  }

  for (let c = 1; c <= def.headers.length; c++) {
    sheet.setColumnWidth(c, 165);
  }
}

/**
 * Siembra datos iniciales completos y realistas para Nicaragua (idempotente por pestaña).
 */
function sembrarDatosNicaragua(ss) {
  const now = nowIsoNI();
  const limit48h1 = addHoursIsoNI(new Date(), 41); // Semáforo verde (7h transcurridas)
  const limit48h2 = addHoursIsoNI(new Date(), 10); // Semáforo rojo (38h transcurridas -> urgente)
  const limit48h3 = addHoursIsoNI(new Date(), 18); // Semáforo amarillo (30h transcurridas)

  // 1. Config_Global_Personalizacion (Identidad Oficial Vekto Drive Nicaragua)
  seedIfEmpty(ss, SHEETS.CONFIG_GLOBAL, [
    ["app_nombre", "MARCA", "Vekto Drive", "STRING", "Nombre público de la aplicación de movilidad", now],
    ["app_eslogan", "MARCA", "Tu ruta exacta, al precio justo.", "STRING", "Eslogan oficial en inicio y splash", now],
    ["logo_url", "MARCA", "/icon-192.png", "URL", "Isotipo oficial V de Vekto Drive (editable desde Admin)", now],
    ["favicon_url", "MARCA", "/vekto-icon.svg", "URL", "URL del favicon oficial Vekto Drive", now],
    ["splash_url", "MARCA", "/vekto-logo-full.jpg", "URL", "Imagen de bienvenida / splash screen", now],
    ["color_primario", "DISENO", "#B4F000", "COLOR", "Volt Lima — Isotipo V, CTA modo oscuro, 0% Comisión, pines activos", now],
    ["color_secundario", "DISENO", "#0B1120", "COLOR", "Obsidiana Vekto — Encabezados, ícono PWA, barra Admin y fondo oscuro", now],
    ["color_acento", "DISENO", "#059669", "COLOR", "Esmeralda Ruta — Palabra DRIVE, precios modo claro y confirmaciones", now],
    ["color_ruta", "DISENO", "#0EA5E9", "COLOR", "Cian Vector — Polilínea Leaflet/OSRM, botones Waze/GMaps y envíos", now],
    ["color_fondo", "DISENO", "#F8FAFC", "COLOR", "Blanco Nube — Fondo claro solar (o #0B1120 en modo oscuro)", now],
    ["tema_default", "DISENO", "LIGHT", "STRING", "Tema por defecto: LIGHT (sol intenso) o DARK (nocturno)", now],
    ["banner_pasajero_texto", "MARKETING", "⚡ VEKTO MOTO C$20/km · VEKTO AUTO C$40/km · Tu ruta exacta, al precio justo.", "STRING", "Banner promocional visible en Modo Pasajero", now],
    ["banner_conductor_texto", "MARKETING", "🚀 Arrancá con Vekto Drive: 0% comisión, 100% para vos.", "STRING", "Banner promocional visible en Modo Conductor", now],
    ["tasa_cambio_usd_nio", "OPERACION", 36.62, "NUMBER", "Tipo de cambio oficial referencial USD a NIO", now],
    ["modo_mantenimiento", "OPERACION", false, "BOOLEAN", "Activa pantalla de mantenimiento en la app móvil", now],
    ["modo_lanzamiento_global", "COMERCIAL", true, "BOOLEAN", "Switch maestro 0% comisión en todas las ciudades", now],
    ["whatsapp_soporte", "CONTACTO", "+505 8888-2026", "STRING", "WhatsApp oficial del equipo de soporte", now],
    ["telefono_policia", "EMERGENCIA", "118", "STRING", "Línea Policía Nacional de Nicaragua", now],
    ["telefono_cruz_roja", "EMERGENCIA", "128", "STRING", "Línea Cruz Roja Nicaragüense", now],
    ["segundos_subasta", "OPERACION", 120, "NUMBER", "Duración máxima de ofertas de subasta en segundos", now],
    ["minutos_espera_gratis", "OPERACION", 5, "NUMBER", "Minutos de espera sin costo cuando el conductor llega", now],
    ["radio_default_km", "OPERACION", 5, "NUMBER", "Radio predeterminado de búsqueda en km", now],
    ["antiguedad_max_vehiculo_anios", "REQUISITOS", 15, "NUMBER", "Antigüedad máxima permitida para vehículos", now],
    ["regla_redondeo_nio", "TARIFAS", 5, "NUMBER", "Redondeo de tarifa en Córdobas (ej. múltiplo de C$5)", now],
    ["rango_oferta_min_pct", "TARIFAS", 80, "NUMBER", "Porcentaje mínimo permitido sobre tarifa sugerida en subasta", now],
    ["rango_oferta_max_pct", "TARIFAS", 200, "NUMBER", "Porcentaje máximo permitido sobre tarifa sugerida en subasta", now],
    ["sla_verificacion_horas", "REQUISITOS", 48, "NUMBER", "Plazo máximo SLA de verificación de conductores", now],
    ["google_maps_api_key", "MAPAS", "", "STRING", "API Key opcional de Google Maps (vacío usa OSRM/OSM gratis)", now],
    ["feature_moto", "FEATURES", true, "BOOLEAN", "Habilitar servicio de Moto", now],
    ["feature_carro", "FEATURES", true, "BOOLEAN", "Habilitar servicio de Carro", now],
    ["feature_carro_ac", "FEATURES", true, "BOOLEAN", "Habilitar servicio de Carro con Aire Acondicionado", now],
    ["feature_envios", "FEATURES", true, "BOOLEAN", "Habilitar Envíos y Mandados en Moto", now],
    ["feature_pin_seguridad", "FEATURES", true, "BOOLEAN", "PIN de 4 dígitos para iniciar el viaje", now],
    ["feature_tarifa_fija", "FEATURES", true, "BOOLEAN", "Permitir modo Tarifa Fija en ciudades configuradas", now],
    ["feature_chat_soporte", "FEATURES", true, "BOOLEAN", "Habilitar Chat de Soporte en vivo dentro de la app", now],
    ["feature_verificacion_cedula_pasajero", "FEATURES", true, "BOOLEAN", "Permitir insignia de Pasajero Verificado con Cédula", now],
    ["feature_referidos", "FEATURES", true, "BOOLEAN", "Habilitar cupones y bonos por referidos", now],
    ["terminos_condiciones", "LEGALES", "Vekto Drive conecta de forma independiente a pasajeros y conductores verificados en Nicaragua. Los conductores deben portar documentos vigentes conforme Ley 431. Los acuerdos de tarifa en modo subasta son pactados libremente entre las partes.", "STRING", "Términos y condiciones mostrados en el registro", now],
    ["politica_privacidad", "LEGALES", "Tus datos personales, cédula y ubicación GPS se utilizan exclusivamente para verificación de seguridad, coordinación de viajes y atención de emergencias en Nicaragua.", "STRING", "Política de privacidad visible en la app", now]
  ]);

  // 2. Plantillas_y_Textos
  seedIfEmpty(ss, SHEETS.PLANTILLAS, [
    ["TPL-WA-48H", "WHATSAPP_RECIBIDO_48H", "Solicitud recibida (SLA 48h)", "Hola {{nombre}} 👋 Recibimos tus documentos en {{app_nombre}} para {{ciudad}}. Nuestro equipo validará tu perfil en un plazo máximo de 48 horas. Te avisaremos por aquí y en el Chat de Soporte.", true],
    ["TPL-WA-APR", "WHATSAPP_APROBADO", "Conductor aprobado + Fundador", "¡Felicidades {{nombre}}! 🎉 Tu cuenta de conductor {{modalidad}} en {{app_nombre}} fue APROBADA. Tienes insignia de Conductor Fundador con 0% comisión en lanzamiento. ¡Ya puedes conectarte y generar ganancias!", true],
    ["TPL-WA-COR", "WHATSAPP_CORRECCION", "Solicitud de corrección documental", "Hola {{nombre}}, revisamos tu expediente en {{app_nombre}}. Necesitamos que vuelvas a subir los siguientes documentos observados: {{documentos}}. Motivo: {{motivo}}. Puedes subirlos directo en la app.", true],
    ["TPL-WA-REC", "WHATSAPP_RECHAZADO", "Solicitud rechazada", "Hola {{nombre}}, lamentamos informarte que tu solicitud en {{app_nombre}} no pudo ser aprobada por el siguiente motivo: {{motivo}}. Si consideras que es un error, escríbenos al Chat de Soporte.", true],
    ["TPL-WA-SOS", "WHATSAPP_SOS", "Alerta SOS Emergencia", "🚨 ALERTA SOS {{app_nombre}}: {{nombre}} necesita ayuda en {{ciudad}}. Viaje {{viaje_id}} (Placa: {{placa}}). Ubicación GPS: https://maps.google.com/?q={{lat}},{{lng}}", true],
    ["TPL-CV-01", "RESPUESTA_RAPIDA_CHAT_VIAJE", "Ya voy saliendo", "Ya voy saliendo, dame 1 minuto por favor.", true],
    ["TPL-CV-02", "RESPUESTA_RAPIDA_CHAT_VIAJE", "Estoy en la esquina", "Estoy esperando justo en la esquina del punto de referencia.", true],
    ["TPL-CV-03", "RESPUESTA_RAPIDA_CHAT_VIAJE", "Color de ropa", "Traigo camisa/blusa clara para que me ubiques fácil.", true],
    ["TPL-CV-04", "RESPUESTA_RAPIDA_CHAT_VIAJE", "Cambio de C$200", "¿Andas cambio de un billete de C$200?", true],
    ["TPL-CV-05", "RESPUESTA_RAPIDA_CHAT_VIAJE", "Llegué afuera", "Ya llegué al punto de recogida, estoy afuera esperando.", true],
    ["TPL-CV-06", "RESPUESTA_RAPIDA_CHAT_VIAJE", "Llevo casco extra", "Voy en camino, llevo tu casco extra limpio.", true],
    ["TPL-CS-01", "RESPUESTA_RAPIDA_SOPORTE", "Bienvenida soporte", "¡Hola! Soy {{admin_nombre}} del equipo de soporte de {{app_nombre}}. Ya estoy revisando tu caso.", true],
    ["TPL-CS-02", "RESPUESTA_RAPIDA_SOPORTE", "Estado verificación 48h", "Tu expediente está en nuestra cola prioritaria de verificación. Recuerda que garantizamos respuesta en menos de 48 horas.", true],
    ["TPL-CS-03", "RESPUESTA_RAPIDA_SOPORTE", "Objeto perdido", "Estamos contactando de inmediato al conductor de tu último viaje para ubicar tu objeto perdido. Te confirmamos en breve.", true],
    ["TPL-CS-04", "RESPUESTA_RAPIDA_SOPORTE", "Recarga acreditada", "¡Listo! Tu comprobante bancario fue verificado y tu saldo ya está acreditado en tu billetera.", true],
    ["TPL-CAN-01", "MOTIVO_CANCELACION", "Tiempo de espera alto", "El conductor tardaba demasiado en llegar", true],
    ["TPL-CAN-02", "MOTIVO_CANCELACION", "Cambio de planes", "Cambié de planes o ya no necesito el viaje", true],
    ["TPL-CAN-03", "MOTIVO_CANCELACION", "Error de ubicación", "Marqué mal el punto de recogida o destino", true],
    ["TPL-CAN-04", "MOTIVO_CANCELACION", "No respondió en el chat", "El pasajero/conductor no respondió llamadas ni chat", true],
    ["TPL-CAL-01", "ETIQUETA_CALIFICACION", "Conducción segura", "Conducción segura", true],
    ["TPL-CAL-02", "ETIQUETA_CALIFICACION", "Muy puntual", "Muy puntual", true],
    ["TPL-CAL-03", "ETIQUETA_CALIFICACION", "Amable y respetuoso", "Amable y respetuoso", true],
    ["TPL-CAL-04", "ETIQUETA_CALIFICACION", "Vehículo limpio / casco", "Vehículo limpio / casco en buen estado", true]
  ]);

  // 3. Requisitos_Documentales_Config (Requisitos exactos inDrive Nicaragua)
  seedIfEmpty(ss, SHEETS.REQUISITOS_DOC, [
    ["DOC_FOTO_PERFIL", "TODOS", "Selfie de perfil (rostro claro)", "Toma una selfie de frente con buena luz, sin gorra ni lentes oscuros.", true, false, 1, true],
    ["DOC_CEDULA_FRENTE", "TODOS", "Cédula de Identidad (Frente)", "Foto nítida del frente de tu Cédula nicaragüense (XXX-XXXXXX-XXXXL).", true, false, 2, true],
    ["DOC_CEDULA_REVERSO", "TODOS", "Cédula de Identidad (Reverso)", "Foto completa del reverso de tu Cédula sin reflejos.", true, false, 3, true],
    ["DOC_SELFIE_CEDULA", "TODOS", "Selfie sosteniendo la Cédula", "Sostén tu Cédula junto a tu rostro para verificar tu identidad.", true, false, 4, true],
    ["DOC_RECORD_POLICIA", "TODOS", "Récord de Policía (Certificado de Conducta)", "Foto legible del Certificado de Conducta vigente emitido por la Policía Nacional.", true, true, 5, true],
    ["DOC_LICENCIA_FRENTE", "TODOS", "Licencia de Conducir Vigente (Frente)", "Cat. 1 o 2 para Moto / Cat. 3, 4 o profesional para Carro.", true, true, 6, true],
    ["DOC_LICENCIA_REVERSO", "TODOS", "Licencia de Conducir (Reverso)", "Foto del reverso donde se muestran las categorías autorizadas.", true, false, 7, true],
    ["DOC_CIRCULACION", "TODOS", "Tarjeta de Circulación del Vehículo", "Foto clara de la Circulación vigente que coincida con la placa.", true, false, 8, true],
    ["DOC_SOA", "TODOS", "Seguro Obligatorio SOA (Ley 431)", "Póliza SOA vigente (INISER, ASSA, LAFISE, América, etc.) con fecha visible.", true, true, 9, true],
    ["DOC_INSPECCION", "CARRO", "Inspección Mecánica y Emisión de Gases", "Certificado de inspección mecánica y gases vigente si aplica al año del vehículo.", false, false, 10, true],
    ["DOC_VEH_FRONTAL", "TODOS", "Foto Frontal del Vehículo (con placa)", "Toma de frente donde se lea claramente la placa nicaragüense.", true, false, 11, true],
    ["DOC_VEH_TRASERA", "TODOS", "Foto Trasera del Vehículo (con placa)", "Toma trasera completa con placa visible.", true, false, 12, true],
    ["DOC_VEH_LATERAL", "TODOS", "Foto Lateral del Vehículo", "Vista de costado completo en luz de día.", true, false, 13, true],
    ["DOC_VEH_INTERIOR_CASCO", "TODOS", "Foto Interior (Carro) o Casco Extra (Moto)", "En Carro: asientos limpios. En Moto: casco adicional para pasajero.", true, false, 14, true]
  ]);

  // 4. Cuentas_Bancarias_Recarga (Bancos de Nicaragua)
  seedIfEmpty(ss, SHEETS.CUENTAS_BANCARIAS, [
    ["CTA-BAC-NIO", "BAC Credomatic", "Vekto Drive Nicaragua Piloto", "362-849102-4", "NIO", "Transfiere en Córdobas y coloca tu número de teléfono en el concepto. Sube captura del comprobante.", true],
    ["CTA-BANPRO-NIO", "Banpro Grupo Promerica", "Vekto Drive Nicaragua Piloto", "1002-0485-192841", "NIO", "Depósito o transferencia Billetera Móvil / Banpro en Línea en Córdobas.", true],
    ["CTA-LAFISE-NIO", "Banco LAFISE Bancentro", "Vekto Drive Nicaragua Piloto", "114-059283-1", "NIO", "Transferencia ACH o Bancentro en Córdobas. Acreditación rápida desde el panel.", true],
    ["CTA-FICOHSA-USD", "Banco Ficohsa Nicaragua", "Vekto Drive Nicaragua Piloto", "2000-1492-8831", "USD", "Cuenta en Dólares (se acredita en Córdobas al tipo de cambio oficial del día).", true]
  ]);

  // 5. Config_Ciudades (Todo el país — 17 departamentos; Piloto inicial activo SOLO en Granada)
  seedIfEmpty(ss, SHEETS.CIUDADES, [
    ["GRANADA", "Granada", true, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 6, true, 10, 10, 10, 50, 11.9344, -85.9560],
    ["MANAGUA", "Managua", false, "SUBASTA_INDRIVE", 0, 20, 25, 0, 40, 45, 20, 10, 8, true, 10, 10, 10, 50, 12.1150, -86.2362],
    ["MASAYA", "Masaya", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 5, true, 10, 10, 10, 50, 11.9744, -86.0942],
    ["LEON", "León", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 6, true, 10, 10, 10, 50, 12.4347, -86.8780],
    ["CHINANDEGA", "Chinandega", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 6, true, 10, 10, 10, 50, 12.6294, -87.1310],
    ["ESTELI", "Estelí", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 5, true, 10, 10, 10, 50, 13.0918, -86.3538],
    ["MATAGALPA", "Matagalpa", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 5, true, 10, 10, 10, 50, 12.9256, -85.9175],
    ["JINOTEGA", "Jinotega", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 5, true, 10, 10, 10, 50, 13.0910, -86.0023],
    ["RIVAS", "Rivas", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 6, true, 10, 10, 10, 50, 11.4372, -85.8263],
    ["CARAZO", "Jinotepe (Carazo)", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 5, true, 10, 10, 10, 50, 11.8496, -86.1990],
    ["BOACO", "Boaco", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 5, true, 10, 10, 10, 50, 12.4722, -85.6586],
    ["JUIGALPA", "Juigalpa (Chontales)", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 5, true, 10, 10, 10, 50, 12.1063, -85.3645],
    ["OCOTAL", "Ocotal (Nueva Segovia)", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 5, true, 10, 10, 10, 50, 13.6321, -86.4752],
    ["SOMOTO", "Somoto (Madriz)", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 5, true, 10, 10, 10, 50, 13.4808, -86.5821],
    ["SAN_CARLOS", "San Carlos (Río San Juan)", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 5, true, 10, 10, 10, 50, 11.1236, -84.7780],
    ["BLUEFIELDS", "Bluefields (RACCS)", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 4, true, 10, 10, 10, 50, 12.0137, -83.7635],
    ["BILWI", "Bilwi / Puerto Cabezas (RACCN)", false, "SUBASTA_INDRIVE", 0, 20, 20, 0, 40, 40, 20, 10, 5, true, 10, 10, 10, 50, 14.0351, -83.3888]
  ]);

  // 6. Admins_Usuarios (Cuenta SuperAdmin piloto por defecto: admin@vektodrive.ni / VektoAdmin2026!)
  seedIfEmpty(ss, SHEETS.ADMINS_USUARIOS, [
    ["ADM-001", "Director Operaciones NI", "admin@vektodrive.ni", sha256Hex("VektoAdmin2026!"), "SUPERADMIN", true, "", now],
    ["ADM-002", "Validador Documental 48h", "validador@vektodrive.ni", sha256Hex("VektoValida2026!"), "VALIDADOR", true, "", now],
    ["ADM-003", "Soporte en Vivo NI", "soporte@vektodrive.ni", sha256Hex("VektoSoporte2026!"), "SOPORTE", true, "", now],
    ["ADM-004", "Finanzas y Recargas", "finanzas@vektodrive.ni", sha256Hex("VektoFinanzas2026!"), "FINANZAS", true, "", now]
  ]);

  // 7. Pasajeros semilla
  seedIfEmpty(ss, SHEETS.PASAJEROS, [
    [
      "PAS-260101-DEMO01",
      "+505 8821-4410",
      sha256Hex("1234"),
      "María José",
      "Castillo",
      "maria.castillo@correo.ni",
      "",
      "161-140596-0002K",
      true,
      JSON.stringify([{ nombre: "Mamá (Doña Rosa)", telefono: "+505 8810-9921" }]),
      JSON.stringify([
        {
          etiqueta: "Casa",
          direccion: "Barrio El Rosario, Estelí",
          referencia: "De la gasolinera Puma 2 cuadras al sur, media cuadra arriba, portón verde",
          lat: 13.0892,
          lng: -86.3515
        }
      ]),
      4.9,
      6,
      "ACTIVO",
      now
    ],
    [
      "PAS-260101-DEMO02",
      "+505 7742-1180",
      sha256Hex("1234"),
      "Carlos Alberto",
      "Mendoza",
      "carlos.mendoza@correo.ni",
      "",
      "",
      false,
      JSON.stringify([{ nombre: "Ana Mendoza", telefono: "+505 8765-1200" }]),
      JSON.stringify([
        {
          etiqueta: "Trabajo",
          direccion: "Parque Central de Matagalpa",
          referencia: "Frente al costado oeste de la Catedral, edificio esquina azul",
          lat: 12.9261,
          lng: -85.9182
        }
      ]),
      4.8,
      3,
      "ACTIVO",
      now
    ]
  ]);

  // 8. Conductores semilla (1 Aprobado Moto, 1 Aprobado Carro, 2 En Revisión SLA 48h con semáforos verde/rojo)
  seedIfEmpty(ss, SHEETS.CONDUCTORES, [
    [
      "CON-260101-MOTO01",
      "+505 8412-3301",
      sha256Hex("123456"),
      "Bayardo José Herrera",
      "1994-06-18",
      "bayardo.herrera@correo.ni",
      "ESTELI",
      "MOTO",
      "WAZE",
      "",
      "161-180694-0005M",
      "https://placehold.co/600x400/0f172a/a3e635?text=Cedula+Frente",
      "https://placehold.co/600x400/0f172a/a3e635?text=Cedula+Reverso",
      "https://placehold.co/600x400/0f172a/a3e635?text=Selfie+con+Cedula",
      "https://placehold.co/600x400/0f172a/a3e635?text=Record+Policia+Vigente",
      "2027-06-30",
      "LIC-ES-90214",
      "Cat. 1 y 2 (Moto)",
      "2028-05-15",
      "https://placehold.co/600x400/0f172a/a3e635?text=Licencia+Frente",
      "https://placehold.co/600x400/0f172a/a3e635?text=Licencia+Reverso",
      "APROBADO",
      now,
      limit48h1,
      "[]",
      "Documentación verificada correctamente",
      "admin@vektodrive.ni",
      now,
      true,
      13.0928,
      -86.3549,
      now,
      true,
      "",
      150,
      4.95,
      18
    ],
    [
      "CON-260101-CARR01",
      "+505 8650-7712",
      sha256Hex("123456"),
      "Erick Antonio Blandón",
      "1989-11-04",
      "erick.blandon@correo.ni",
      "ESTELI",
      "CARRO",
      "GOOGLE_MAPS",
      "",
      "161-041189-0011R",
      "https://placehold.co/600x400/0f172a/38bdf8?text=Cedula+Frente",
      "https://placehold.co/600x400/0f172a/38bdf8?text=Cedula+Reverso",
      "https://placehold.co/600x400/0f172a/38bdf8?text=Selfie+con+Cedula",
      "https://placehold.co/600x400/0f172a/38bdf8?text=Record+Policia+Vigente",
      "2027-08-15",
      "LIC-ES-44820",
      "Cat. 3 y 4 (Carro)",
      "2028-11-01",
      "https://placehold.co/600x400/0f172a/38bdf8?text=Licencia+Frente",
      "https://placehold.co/600x400/0f172a/38bdf8?text=Licencia+Reverso",
      "APROBADO",
      now,
      limit48h1,
      "[]",
      "Expediente completo y SOA vigente",
      "admin@vektodrive.ni",
      now,
      true,
      13.0885,
      -86.3510,
      now,
      true,
      "",
      200,
      4.9,
      12
    ],
    [
      "CON-260101-REV01",
      "+505 8920-5514",
      sha256Hex("123456"),
      "Jairo Manuel Centeno",
      "1996-02-22",
      "jairo.centeno@correo.ni",
      "MATAGALPA",
      "MOTO",
      "WAZE",
      "",
      "441-220296-0008T",
      "https://placehold.co/600x400/1e293b/facc15?text=Cedula+Frente+Jairo",
      "https://placehold.co/600x400/1e293b/facc15?text=Cedula+Reverso+Jairo",
      "https://placehold.co/600x400/1e293b/facc15?text=Selfie+Cedula+Jairo",
      "https://placehold.co/600x400/1e293b/facc15?text=Record+Policia+Jairo",
      "2027-04-20",
      "LIC-MT-71209",
      "Cat. 2 (Moto)",
      "2028-02-22",
      "https://placehold.co/600x400/1e293b/facc15?text=Licencia+Frente+Jairo",
      "https://placehold.co/600x400/1e293b/facc15?text=Licencia+Reverso+Jairo",
      "EN_REVISION",
      addHoursIsoNI(new Date(), -38),
      limit48h2,
      "[]",
      "",
      "",
      "",
      false,
      12.9256,
      -85.9175,
      "",
      false,
      "",
      0,
      5.0,
      0
    ],
    [
      "CON-260101-REV02",
      "+505 8234-6690",
      sha256Hex("123456"),
      "Keyling Vanessa Zeledón",
      "1993-09-12",
      "keyling.zeledon@correo.ni",
      "JINOTEGA",
      "CARRO",
      "GOOGLE_MAPS",
      "",
      "241-120993-0004S",
      "https://placehold.co/600x400/1e293b/34d399?text=Cedula+Frente+Keyling",
      "https://placehold.co/600x400/1e293b/34d399?text=Cedula+Reverso+Keyling",
      "https://placehold.co/600x400/1e293b/34d399?text=Selfie+Cedula+Keyling",
      "https://placehold.co/600x400/1e293b/34d399?text=Record+Policia+Keyling",
      "2027-09-10",
      "LIC-JI-33198",
      "Cat. 3 (Carro)",
      "2028-09-12",
      "https://placehold.co/600x400/1e293b/34d399?text=Licencia+Frente+Keyling",
      "https://placehold.co/600x400/1e293b/34d399?text=Licencia+Reverso+Keyling",
      "EN_REVISION",
      addHoursIsoNI(new Date(), -30),
      limit48h3,
      "[]",
      "",
      "",
      "",
      false,
      13.0910,
      -86.0023,
      "",
      false,
      "",
      0,
      5.0,
      0
    ]
  ]);

  // 9. Vehiculos semilla
  seedIfEmpty(ss, SHEETS.VEHICULOS, [
    [
      "VEH-260101-M01",
      "CON-260101-MOTO01",
      "MOTO",
      "Bajaj",
      "Pulsar NS 160",
      2023,
      "Negro / Lima",
      "ES 48219",
      1,
      false,
      true,
      "https://placehold.co/600x400/0f172a/a3e635?text=Circulacion+Moto",
      "https://placehold.co/600x400/0f172a/a3e635?text=SOA+Ley+431+Vigente",
      "2027-07-01",
      "",
      "https://placehold.co/600x400/0f172a/a3e635?text=Moto+Frontal+ES48219",
      "https://placehold.co/600x400/0f172a/a3e635?text=Moto+Trasera+ES48219",
      "https://placehold.co/600x400/0f172a/a3e635?text=Moto+Lateral",
      "https://placehold.co/600x400/0f172a/a3e635?text=Casco+Extra+Pasajero",
      true
    ],
    [
      "VEH-260101-C01",
      "CON-260101-CARR01",
      "SEDAN",
      "Hyundai",
      "Grand i10 Sedán",
      2022,
      "Gris Plata",
      "ES 21904",
      4,
      true,
      false,
      "https://placehold.co/600x400/0f172a/38bdf8?text=Circulacion+Carro",
      "https://placehold.co/600x400/0f172a/38bdf8?text=SOA+Ley+431+Vigente",
      "2027-10-15",
      "https://placehold.co/600x400/0f172a/38bdf8?text=Inspeccion+Mecanica",
      "https://placehold.co/600x400/0f172a/38bdf8?text=Carro+Frontal+ES21904",
      "https://placehold.co/600x400/0f172a/38bdf8?text=Carro+Trasera+ES21904",
      "https://placehold.co/600x400/0f172a/38bdf8?text=Carro+Lateral",
      "https://placehold.co/600x400/0f172a/38bdf8?text=Interior+Asientos+AC",
      true
    ],
    [
      "VEH-260101-M02",
      "CON-260101-REV01",
      "MOTO",
      "Honda",
      "CB125F Twister",
      2024,
      "Rojo",
      "MT 39104",
      1,
      false,
      true,
      "https://placehold.co/600x400/1e293b/facc15?text=Circulacion+MT39104",
      "https://placehold.co/600x400/1e293b/facc15?text=SOA+MT39104",
      "2027-05-12",
      "",
      "https://placehold.co/600x400/1e293b/facc15?text=Frontal+MT39104",
      "https://placehold.co/600x400/1e293b/facc15?text=Trasera+MT39104",
      "https://placehold.co/600x400/1e293b/facc15?text=Lateral+MT39104",
      "https://placehold.co/600x400/1e293b/facc15?text=Casco+Extra+Jairo",
      true
    ],
    [
      "VEH-260101-C02",
      "CON-260101-REV02",
      "HATCHBACK",
      "Kia",
      "Picanto",
      2021,
      "Blanco",
      "JI 14822",
      4,
      true,
      false,
      "https://placehold.co/600x400/1e293b/34d399?text=Circulacion+JI14822",
      "https://placehold.co/600x400/1e293b/34d399?text=SOA+JI14822",
      "2027-09-20",
      "https://placehold.co/600x400/1e293b/34d399?text=Inspeccion+JI14822",
      "https://placehold.co/600x400/1e293b/34d399?text=Frontal+JI14822",
      "https://placehold.co/600x400/1e293b/34d399?text=Trasera+JI14822",
      "https://placehold.co/600x400/1e293b/34d399?text=Lateral+JI14822",
      "https://placehold.co/600x400/1e293b/34d399?text=Interior+JI14822",
      true
    ]
  ]);

  // 10. Viaje piloto completado de demostración (Estelí, 3.4 km en Moto -> C$70 a C$20/km, 0% comisión)
  seedIfEmpty(ss, SHEETS.VIAJES, [
    [
      "VIA-260101-DEMO01",
      "PAS-260101-DEMO01",
      "CON-260101-MOTO01",
      "VEH-260101-M01",
      "ESTELI",
      "MOTO",
      13.0892,
      -86.3515,
      "Barrio El Rosario, Estelí",
      "De la gasolinera Puma 2 cuadras al sur, media cuadra arriba, portón verde",
      13.1068,
      -86.3602,
      "Multicentro Estelí",
      "Entrada principal frente a la parada de taxis",
      "[]",
      3.4,
      9,
      20,
      70,
      70,
      70,
      "EFECTIVO_NIO",
      "Pago con billete de C$100",
      "4829",
      "COMPLETADO",
      true,
      0,
      0,
      70,
      "",
      "demo-esteli-track-001",
      addHoursIsoNI(new Date(), -4),
      addHoursIsoNI(new Date(), -3.95),
      addHoursIsoNI(new Date(), -3.85),
      addHoursIsoNI(new Date(), -3.7)
    ]
  ]);

  // 11. Ticket de Soporte semilla (consulta de verificación 48h)
  seedIfEmpty(ss, SHEETS.ALERTAS_SOPORTE, [
    [
      "TKT-260101-SOP01",
      "",
      "CON-260101-REV01",
      "CONDUCTOR",
      "VERIFICACION_48H",
      "ALTA",
      12.9256,
      -85.9175,
      "Consulta sobre aprobación de mi moto en Matagalpa",
      "ABIERTO",
      now,
      addHoursIsoNI(new Date(), -2)
    ]
  ]);

  seedIfEmpty(ss, SHEETS.CHAT_SOPORTE, [
    [
      "MSGS-260101-01",
      "TKT-260101-SOP01",
      "CON-260101-REV01",
      "CONDUCTOR",
      "USUARIO",
      "",
      "Buenas tardes, subí mi cédula, récord de policía y SOA de mi moto en Matagalpa. ¿Me confirman si todo salió claro?",
      "",
      false,
      addHoursIsoNI(new Date(), -2)
    ]
  ]);

  // 12. Cupones_Referidos semilla
  seedIfEmpty(ss, SHEETS.CUPONES, [
    [
      "CUP-LANZAMIENTO",
      "NICARAGUA20",
      "MONTO_NIO",
      20,
      40,
      "PASAJERO",
      0,
      500,
      "TODAS",
      "2027-12-31",
      true,
      now
    ],
    [
      "CUP-REF-FUNDADOR",
      "FUNDADOR0",
      "BONO_REFERIDO",
      50,
      0,
      "CONDUCTOR",
      0,
      200,
      "TODAS",
      "2027-12-31",
      true,
      now
    ]
  ]);

  // 13. Movimiento de billetera semilla (Bono Lanzamiento)
  seedIfEmpty(ss, SHEETS.BILLETERA, [
    [
      "MOV-260101-BONO1",
      "CON-260101-MOTO01",
      "",
      "BONO_LANZAMIENTO",
      150,
      "INTERNO",
      "FUNDADOR-ESTELI",
      "",
      "APROBADO",
      "admin@vektodrive.ni",
      now
    ]
  ]);
}

/**
 * Inserta filas semilla únicamente si la pestaña solo tiene encabezados (row === 1).
 */
function seedIfEmpty(ss, sheetName, rows) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || !rows || rows.length === 0) return;
  if (sheet.getLastRow() > 1) return;
  sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
}
