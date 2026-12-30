// ============================================================================
// VEKTO DRIVE NICARAGUA — MOTOR DE RESPALDO CLOUD -> GOOGLE SHEETS
// Convierte el estado vivo de Vercel Blob Cloud en las pestañas exactas de Sheets
// ============================================================================

import type { SandboxDatabaseState } from "./seedData.js";

export const VEKTO_GOOGLE_SHEET_ID =
  "1A0LlHMWMaSnepJ7o4Zbobt5uSA_IfhrQlpYUdyMm9ms";

export const VEKTO_GOOGLE_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1A0LlHMWMaSnepJ7o4Zbobt5uSA_IfhrQlpYUdyMm9ms/edit";

export interface SheetTabTable {
  name: string;
  tabColor: string;
  rows: string[][];
}

export interface SheetsBackupBundle {
  spreadsheet_id: string;
  spreadsheet_url: string;
  generado_en: string;
  total_pestanas: number;
  resumen_filas: Record<string, number>;
  tabs: SheetTabTable[];
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return String(v);
  const str = typeof v === "object" ? JSON.stringify(v) : String(v);
  // Google Sheets tiene límite de 50,000 caracteres por celda; protegemos imágenes base64
  if (str.startsWith("data:image/") && str.length > 250) {
    return `[Imagen almacenada en Vekto Cloud (${Math.round(str.length / 1024)}KB)]`;
  }
  const safe = str.length > 40000 ? str.slice(0, 40000) + "..." : str;
  // Evitar que Google Sheets interprete teléfonos "+505 ..." o textos con +, =, @ como fórmulas (#ERROR!)
  if (/^[+=@]/.test(safe) || (/^-/.test(safe) && isNaN(Number(safe)))) {
    return `'${safe}`;
  }
  return safe;
}

export function stateToSheetsBackupBundle(
  state: SandboxDatabaseState,
  overrideSheetId?: string
): SheetsBackupBundle {
  const now = new Date().toISOString();
  const g = state.config.global;
  const sheetId = overrideSheetId || VEKTO_GOOGLE_SHEET_ID;
  const sheetUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/edit`;

  // 1. Config_Global_Personalizacion
  const configRows: string[][] = [
    ["clave", "categoria", "valor", "tipo_dato", "descripcion", "ultima_actualizacion"],
    ...Object.entries(g).map(([k, v]) => [
      k,
      k.startsWith("color_") || k.startsWith("tema_") || k.includes("logo") || k.includes("app_")
        ? "MARCA"
        : k.startsWith("feature_")
        ? "FEATURE_FLAG"
        : "OPERACION",
      cell(v),
      typeof v === "boolean"
        ? "BOOLEAN"
        : typeof v === "number"
        ? "NUMBER"
        : String(v).startsWith("#")
        ? "COLOR"
        : "STRING",
      `Configuración viva sincronizada desde Vekto Cloud`,
      now,
    ]),
    [
      "google_sheet_backup_id",
      "RESPALDO",
      sheetId,
      "STRING",
      "ID del Google Sheet de respaldo de Vercel Blob Cloud",
      now,
    ],
    [
      "ultimo_respaldo_cloud",
      "RESPALDO",
      now,
      "STRING",
      "Última sincronización completa desde Vercel Blob Cloud",
      now,
    ],
  ];

  // 2. Plantillas_y_Textos
  const plantillasRows: string[][] = [
    ["plantilla_id", "tipo", "titulo", "contenido_con_variables", "activo"],
    ...state.config.plantillas.map((p) => [
      cell(p.plantilla_id),
      cell(p.tipo),
      cell(p.titulo),
      cell(p.contenido_con_variables),
      cell(p.activo),
    ]),
  ];

  // 3. Requisitos_Documentales_Config
  const requisitosRows: string[][] = [
    [
      "doc_id",
      "aplica_a",
      "nombre_visible",
      "instruccion_foto",
      "obligatorio",
      "requiere_vencimiento",
      "orden",
      "activo",
    ],
    ...state.config.requisitos_documentales.map((r) => [
      cell(r.doc_id),
      cell(r.aplica_a),
      cell(r.nombre_visible),
      cell(r.instruccion_foto),
      cell(r.obligatorio),
      cell(r.requiere_vencimiento),
      cell(r.orden),
      cell(r.activo),
    ]),
  ];

  // 4. Cuentas_Bancarias_Recarga
  const bancosRows: string[][] = [
    ["cuenta_id", "banco", "titular", "numero_cuenta", "moneda", "instrucciones", "activa"],
    ...state.config.cuentas_bancarias.map((b) => [
      cell(b.cuenta_id),
      cell(b.banco),
      cell(b.titular),
      cell(b.numero_cuenta),
      cell(b.moneda),
      cell(b.instrucciones),
      cell(b.activa),
    ]),
  ];

  // 5. Config_Ciudades
  const ciudadesRows: string[][] = [
    [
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
      "lng_centro",
    ],
    ...state.config.ciudades.map((c) => [
      cell(c.ciudad_id),
      cell(c.nombre_ciudad),
      cell(c.activa),
      cell(c.modo_operacion),
      cell(c.tarifa_base_moto_nio),
      cell(c.precio_km_moto_nio),
      cell(c.tarifa_min_moto_nio),
      cell(c.tarifa_base_carro_nio),
      cell(c.precio_km_carro_nio),
      cell(c.tarifa_min_carro_nio),
      cell(c.precio_km_envio_moto_nio),
      cell(c.recargo_carro_ac_nio),
      cell(c.radio_busqueda_km),
      cell(c.modo_lanzamiento_gratis),
      cell(c.comision_pct_moto),
      cell(c.comision_pct_carro),
      cell(c.comision_pct_envio),
      cell(c.saldo_minimo_billetera_nio),
      cell(c.lat_centro),
      cell(c.lng_centro),
    ]),
  ];

  // 6. Pasajeros
  const pasajerosRows: string[][] = [
    [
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
      "fecha_registro",
    ],
    ...state.pasajeros.map((p) => [
      cell(p.pasajero_id),
      cell(p.telefono_ni),
      "***PROTEGIDO***",
      cell(p.nombre),
      cell(p.apellido),
      cell(p.correo),
      cell(p.foto_url),
      cell(p.cedula_numero),
      cell(p.cedula_verificada),
      cell(p.contactos_emergencia),
      cell(p.direcciones_favoritas),
      cell(p.calificacion_promedio),
      cell(p.total_viajes),
      cell(p.estado),
      cell(p.fecha_registro),
    ]),
  ];

  // 7. Conductores
  const conductoresRows: string[][] = [
    [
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
      "total_viajes",
    ],
    ...state.conductores.map((d) => [
      cell(d.conductor_id),
      cell(d.telefono_ni),
      "***PROTEGIDO***",
      cell(d.nombre_completo),
      cell(d.fecha_nacimiento),
      cell(d.correo),
      cell(d.ciudad_id),
      cell(d.modalidad),
      cell(d.app_navegacion_preferida),
      cell(d.foto_perfil_url),
      cell(d.cedula_numero),
      cell(d.cedula_frente_url),
      cell(d.cedula_reverso_url),
      cell(d.selfie_cedula_url),
      cell(d.record_policia_url),
      cell(d.record_vencimiento),
      cell(d.licencia_numero),
      cell(d.licencia_categoria),
      cell(d.licencia_vencimiento),
      cell(d.licencia_frente_url),
      cell(d.licencia_reverso_url),
      cell(d.estado_verificacion),
      cell(d.fecha_envio_solicitud),
      cell(d.fecha_limite_48h),
      cell(d.documentos_rechazados),
      cell(d.motivo_decision),
      cell(d.revisado_por),
      cell(d.fecha_decision),
      cell(d.online),
      cell(d.lat_actual),
      cell(d.lng_actual),
      cell(d.ultima_actualizacion_gps),
      cell(d.es_conductor_fundador),
      cell(d.exento_comision_hasta),
      cell(d.saldo_billetera_nio),
      cell(d.calificacion_promedio),
      cell(d.total_viajes),
    ]),
  ];

  // 8. Vehiculos
  const vehiculosRows: string[][] = [
    [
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
      "activo",
    ],
    ...state.vehiculos.map((v) => [
      cell(v.vehiculo_id),
      cell(v.conductor_id),
      cell(v.tipo),
      cell(v.marca),
      cell(v.modelo),
      cell(v.anio),
      cell(v.color),
      cell(v.placa),
      cell(v.capacidad),
      cell(v.aire_acondicionado),
      cell(v.casco_extra),
      cell(v.circulacion_url),
      cell(v.soa_url),
      cell(v.soa_vencimiento),
      cell(v.inspeccion_mecanica_url),
      cell(v.foto_frontal_url),
      cell(v.foto_trasera_url),
      cell(v.foto_lateral_url),
      cell(v.foto_interior_o_casco_url),
      cell(v.activo),
    ]),
  ];

  // 9. Viajes
  const viajesRows: string[][] = [
    [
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
      "completado_en",
    ],
    ...state.viajes.map((r) => [
      cell(r.viaje_id),
      cell(r.pasajero_id),
      cell(r.conductor_id),
      cell(r.vehiculo_id),
      cell(r.ciudad_id),
      cell(r.tipo_servicio),
      cell(r.origen_lat),
      cell(r.origen_lng),
      cell(r.origen_direccion),
      cell(r.origen_referencia),
      cell(r.destino_lat),
      cell(r.destino_lng),
      cell(r.destino_direccion),
      cell(r.destino_referencia),
      cell(r.paradas),
      cell(r.distancia_km),
      cell(r.duracion_min),
      cell(r.precio_km_aplicado_nio),
      cell(r.tarifa_sugerida_nio),
      cell(r.oferta_pasajero_nio),
      cell(r.precio_final_nio),
      cell(r.metodo_pago),
      cell(r.notas_pasajero),
      cell(r.pin_inicio),
      cell(r.estado),
      cell(r.modo_lanzamiento_aplicado),
      cell(r.comision_pct_aplicada),
      cell(r.comision_cobrada_nio),
      cell(r.ganancia_neta_conductor_nio),
      cell(r.motivo_cancelacion),
      cell(r.token_rastreo_publico),
      cell(r.creado_en),
      cell(r.aceptado_en),
      cell(r.iniciado_en),
      cell(r.completado_en),
    ]),
  ];

  // 10. Ofertas_Subasta
  const ofertasRows: string[][] = [
    [
      "oferta_id",
      "viaje_id",
      "conductor_id",
      "vehiculo_id",
      "precio_ofertado_nio",
      "eta_minutos",
      "estado",
      "creado_en",
      "expira_en",
    ],
    ...state.ofertas.map((o) => [
      cell(o.oferta_id),
      cell(o.viaje_id),
      cell(o.conductor_id),
      cell(o.vehiculo_id),
      cell(o.precio_ofertado_nio),
      cell(o.eta_minutos),
      cell(o.estado),
      cell(o.creado_en),
      cell(o.expira_en),
    ]),
  ];

  // 11. Chat_Viajes
  const chatViajesRows: string[][] = [
    ["mensaje_id", "viaje_id", "remitente_rol", "remitente_id", "tipo", "mensaje", "leido", "creado_en"],
    ...state.chat_viajes.map((m) => [
      cell(m.mensaje_id),
      cell(m.viaje_id),
      cell(m.remitente_rol),
      cell(m.remitente_id),
      cell(m.tipo),
      cell(m.mensaje),
      cell(m.leido),
      cell(m.creado_en),
    ]),
  ];

  // 12. Chat_Soporte
  const chatSoporteRows: string[][] = [
    [
      "mensaje_soporte_id",
      "ticket_id",
      "usuario_id",
      "usuario_rol",
      "remitente",
      "admin_nombre",
      "mensaje",
      "adjunto_url",
      "leido",
      "creado_en",
    ],
    ...state.chat_soporte.map((m) => [
      cell(m.mensaje_soporte_id),
      cell(m.ticket_id),
      cell(m.usuario_id),
      cell(m.usuario_rol),
      cell(m.remitente),
      cell(m.admin_nombre),
      cell(m.mensaje),
      cell(m.adjunto_url),
      cell(m.leido),
      cell(m.creado_en),
    ]),
  ];

  // 13. Alertas_SOS_Soporte
  const alertasRows: string[][] = [
    [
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
      "creado_en",
    ],
    ...state.alertas_soporte.map((t) => [
      cell(t.ticket_id),
      cell(t.viaje_id),
      cell(t.usuario_id),
      cell(t.rol),
      cell(t.categoria),
      cell(t.prioridad),
      cell(t.lat),
      cell(t.lng),
      cell(t.asunto),
      cell(t.estado),
      cell(t.ultimo_mensaje_en),
      cell(t.creado_en),
    ]),
  ];

  // 14. Billetera_Movimientos
  const billeteraRows: string[][] = [
    [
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
      "creado_en",
    ],
    ...state.billetera.map((b) => [
      cell(b.movimiento_id),
      cell(b.conductor_id),
      cell(b.viaje_id),
      cell(b.tipo),
      cell(b.monto_nio),
      cell(b.banco),
      cell(b.referencia_bancaria),
      cell(b.comprobante_url),
      cell(b.estado),
      cell(b.admin_revisor),
      cell(b.creado_en),
    ]),
  ];

  // 15. Calificaciones
  const califRows: string[][] = [
    [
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
      "creado_en",
    ],
    ...state.calificaciones.map((c) => [
      cell(c.calificacion_id),
      cell(c.viaje_id),
      cell(c.de_rol),
      cell(c.de_id),
      cell(c.para_rol),
      cell(c.para_id),
      cell(c.estrellas),
      cell(c.etiquetas),
      cell(c.comentario),
      cell(c.bloquear_emparejamiento),
      cell(c.creado_en),
    ]),
  ];

  // 16. Cupones_Referidos (y Admins_Logs como pestaña de auditoría)
  const cuponesRows: string[][] = [
    [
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
      "creado_en",
    ],
    ...state.cupones.map((c) => [
      cell(c.cupon_id),
      cell(c.codigo),
      cell(c.tipo),
      cell(c.valor_descuento),
      cell(c.monto_minimo_nio),
      cell(c.aplica_a_rol),
      cell(c.usos_actuales),
      cell(c.usos_maximos),
      cell(c.ciudad_id),
      cell(c.expira_en),
      cell(c.activo),
      cell(c.creado_en),
    ]),
  ];

  // 17. Admins_Logs (Auditoría completa del respaldo Cloud)
  const logsRows: string[][] = [
    ["log_id", "admin_email", "admin_rol", "accion", "entidad", "entidad_id", "detalle_json", "creado_en"],
    ...state.admins_logs.map((l) => [
      cell(l.log_id),
      cell(l.admin_email),
      cell(l.admin_rol),
      cell(l.accion),
      cell(l.entidad),
      cell(l.entidad_id),
      cell(l.detalle_json),
      cell(l.creado_en),
    ]),
  ];

  const tabs: SheetTabTable[] = [
    { name: "Config_Global_Personalizacion", tabColor: "#059669", rows: configRows },
    { name: "Plantillas_y_Textos", tabColor: "#0EA5E9", rows: plantillasRows },
    { name: "Requisitos_Documentales_Config", tabColor: "#6366F1", rows: requisitosRows },
    { name: "Cuentas_Bancarias_Recarga", tabColor: "#F59E0B", rows: bancosRows },
    { name: "Config_Ciudades", tabColor: "#10B981", rows: ciudadesRows },
    { name: "Pasajeros", tabColor: "#3B82F6", rows: pasajerosRows },
    { name: "Conductores", tabColor: "#B4F000", rows: conductoresRows },
    { name: "Vehiculos", tabColor: "#22C55E", rows: vehiculosRows },
    { name: "Viajes", tabColor: "#06B6D4", rows: viajesRows },
    { name: "Ofertas_Subasta", tabColor: "#8B5CF6", rows: ofertasRows },
    { name: "Chat_Viajes", tabColor: "#14B8A6", rows: chatViajesRows },
    { name: "Chat_Soporte", tabColor: "#EC4899", rows: chatSoporteRows },
    { name: "Alertas_SOS_Soporte", tabColor: "#EF4444", rows: alertasRows },
    { name: "Billetera_Movimientos", tabColor: "#EAB308", rows: billeteraRows },
    { name: "Calificaciones", tabColor: "#F97316", rows: califRows },
    { name: "Cupones_Referidos", tabColor: "#A855F7", rows: cuponesRows },
    { name: "Admins_Logs", tabColor: "#64748B", rows: logsRows },
  ];

  const resumen_filas: Record<string, number> = {};
  for (const t of tabs) {
    resumen_filas[t.name] = Math.max(0, t.rows.length - 1);
  }

  return {
    spreadsheet_id: sheetId,
    spreadsheet_url: sheetUrl,
    generado_en: now,
    total_pestanas: tabs.length,
    resumen_filas,
    tabs,
  };
}
