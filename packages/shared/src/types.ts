// ============================================================================
// VEKTO DRIVE NICARAGUA — TIPOS COMPARTIDOS (@vekto/shared)
// Alineados 1:1 con las 16+ pestañas de Google Sheets (SetupDatabase.gs)
// ============================================================================

export type OperationMode = "SUBASTA_INDRIVE" | "TARIFA_FIJA";
export type ServiceType = "MOTO" | "CARRO" | "CARRO_AC" | "ENVIO_MOTO";
export type DriverModality = "MOTO" | "CARRO" | "AMBOS";
export type NavAppPreference = "GOOGLE_MAPS" | "WAZE";
export type VehicleType = "MOTO" | "SEDAN" | "HATCHBACK" | "SUV";
export type PaymentMethod = "EFECTIVO_NIO" | "EFECTIVO_USD" | "TRANSFERENCIA";

export type DriverVerificationStatus =
  | "BORRADOR"
  | "EN_REVISION"
  | "CORRECCION_REQUERIDA"
  | "APROBADO"
  | "RECHAZADO"
  | "SUSPENDIDO";

export type RideStatus =
  | "BUSCANDO"
  | "ASIGNADO"
  | "CONDUCTOR_LLEGO"
  | "EN_CURSO"
  | "COMPLETADO"
  | "CANCELADO";

export type OfferStatus = "PENDIENTE" | "ACEPTADA" | "RECHAZADA" | "CANCELADA" | "EXPIRADA";

export type TemplateType =
  | "WHATSAPP_RECIBIDO_48H"
  | "WHATSAPP_APROBADO"
  | "WHATSAPP_CORRECCION"
  | "WHATSAPP_RECHAZADO"
  | "WHATSAPP_SOS"
  | "RESPUESTA_RAPIDA_CHAT_VIAJE"
  | "RESPUESTA_RAPIDA_SOPORTE"
  | "MOTIVO_CANCELACION"
  | "ETIQUETA_CALIFICACION";

export type DocScope = "TODOS" | "MOTO" | "CARRO";

export type SupportCategory =
  | "SOS"
  | "PROBLEMA_VIAJE"
  | "VERIFICACION_48H"
  | "OBJETO_PERDIDO"
  | "BILLETERA"
  | "OTRO";

export type SupportPriority = "CRITICA" | "ALTA" | "NORMAL";
export type SupportTicketStatus = "ABIERTO" | "EN_ATENCION" | "RESUELTO";
export type AdminRole = "SUPERADMIN" | "VALIDADOR" | "FINANZAS" | "SOPORTE";

export type WalletMovementType =
  | "RECARGA"
  | "DESCUENTO_COMISION"
  | "BONO_LANZAMIENTO"
  | "BONO_REFERIDO"
  | "AJUSTE_ADMIN";

export type WalletMovementStatus = "PENDIENTE" | "APROBADO" | "RECHAZADO";
export type SlaSemaphore = "VERDE" | "AMARILLO" | "ROJO";

export interface GlobalConfig {
  app_nombre: string;
  app_eslogan: string;
  logo_url: string;
  favicon_url: string;
  splash_url: string;
  color_primario: string;
  color_secundario: string;
  color_acento: string;
  color_ruta: string;
  color_fondo: string;
  tema_default: "DARK" | "LIGHT";
  banner_pasajero_texto: string;
  banner_conductor_texto: string;
  tasa_cambio_usd_nio: number;
  modo_mantenimiento: boolean;
  modo_lanzamiento_global: boolean;
  whatsapp_soporte: string;
  telefono_policia: string;
  telefono_cruz_roja: string;
  segundos_subasta: number;
  minutos_espera_gratis: number;
  radio_default_km: number;
  antiguedad_max_vehiculo_anios: number;
  regla_redondeo_nio: number;
  rango_oferta_min_pct: number;
  rango_oferta_max_pct: number;
  sla_verificacion_horas: number;
  google_maps_api_key: string;
  feature_moto: boolean;
  feature_carro: boolean;
  feature_carro_ac: boolean;
  feature_envios: boolean;
  feature_pin_seguridad: boolean;
  feature_tarifa_fija: boolean;
  feature_chat_soporte: boolean;
  feature_verificacion_cedula_pasajero: boolean;
  feature_referidos: boolean;
  terminos_condiciones: string;
  politica_privacidad: string;
  [key: string]: string | number | boolean;
}

export interface TemplateItem {
  plantilla_id: string;
  tipo: TemplateType;
  titulo: string;
  contenido_con_variables: string;
  activo: boolean;
}

export interface DocRequirement {
  doc_id: string;
  aplica_a: DocScope;
  nombre_visible: string;
  instruccion_foto: string;
  obligatorio: boolean;
  requiere_vencimiento: boolean;
  orden: number;
  activo: boolean;
}

export interface BankAccount {
  cuenta_id: string;
  banco: string;
  titular: string;
  numero_cuenta: string;
  moneda: "NIO" | "USD";
  instrucciones: string;
  activa: boolean;
}

export interface CityConfig {
  ciudad_id: string;
  nombre_ciudad: string;
  activa: boolean;
  modo_operacion: OperationMode;
  tarifa_base_moto_nio: number;
  precio_km_moto_nio: number;
  tarifa_min_moto_nio: number;
  tarifa_base_carro_nio: number;
  precio_km_carro_nio: number;
  tarifa_min_carro_nio: number;
  precio_km_envio_moto_nio: number;
  recargo_carro_ac_nio: number;
  radio_busqueda_km: number;
  modo_lanzamiento_gratis: boolean;
  comision_pct_moto: number;
  comision_pct_carro: number;
  comision_pct_envio: number;
  saldo_minimo_billetera_nio: number;
  lat_centro: number;
  lng_centro: number;
}

export interface AppConfigBundle {
  global: GlobalConfig;
  ciudades: CityConfig[];
  plantillas: TemplateItem[];
  requisitos_documentales: DocRequirement[];
  cuentas_bancarias: BankAccount[];
}

export interface EmergencyContact {
  nombre: string;
  telefono: string;
}

export interface FavoriteAddress {
  etiqueta: string;
  direccion: string;
  referencia: string;
  lat: number;
  lng: number;
}

export interface Passenger {
  pasajero_id: string;
  telefono_ni: string;
  nombre: string;
  apellido: string;
  correo: string;
  foto_url: string;
  cedula_numero: string;
  cedula_verificada: boolean;
  contactos_emergencia: EmergencyContact[];
  direcciones_favoritas: FavoriteAddress[];
  calificacion_promedio: number;
  total_viajes: number;
  estado: "ACTIVO" | "SUSPENDIDO" | "BLOQUEADO";
  fecha_registro: string;
}

export interface Vehicle {
  vehiculo_id: string;
  conductor_id: string;
  tipo: VehicleType;
  marca: string;
  modelo: string;
  anio: number;
  color: string;
  placa: string;
  capacidad: number;
  aire_acondicionado: boolean;
  casco_extra: boolean;
  circulacion_url: string;
  soa_url: string;
  soa_vencimiento: string;
  inspeccion_mecanica_url: string;
  foto_frontal_url: string;
  foto_trasera_url: string;
  foto_lateral_url: string;
  foto_interior_o_casco_url: string;
  activo: boolean;
}

export interface Driver {
  conductor_id: string;
  telefono_ni: string;
  nombre_completo: string;
  fecha_nacimiento: string;
  correo: string;
  ciudad_id: string;
  modalidad: DriverModality;
  app_navegacion_preferida: NavAppPreference;
  foto_perfil_url: string;
  cedula_numero: string;
  cedula_frente_url: string;
  cedula_reverso_url: string;
  selfie_cedula_url: string;
  record_policia_url: string;
  record_vencimiento: string;
  licencia_numero: string;
  licencia_categoria: string;
  licencia_vencimiento: string;
  licencia_frente_url: string;
  licencia_reverso_url: string;
  estado_verificacion: DriverVerificationStatus;
  fecha_envio_solicitud: string;
  fecha_limite_48h: string;
  documentos_rechazados: string[];
  motivo_decision: string;
  revisado_por: string;
  fecha_decision: string;
  online: boolean;
  lat_actual: number;
  lng_actual: number;
  ultima_actualizacion_gps: string;
  es_conductor_fundador: boolean;
  exento_comision_hasta: string;
  saldo_billetera_nio: number;
  calificacion_promedio: number;
  total_viajes: number;
  record_policia_pendiente?: boolean;
  record_policia_limite?: string;
  record_policia_estado?: "PENDIENTE" | "EN_REVISION" | "APROBADO" | "RECHAZADO";
  record_policia_emision?: string;
}

export interface DriverQueueItem extends Driver {
  vehiculos: Vehicle[];
  sla_horas_transcurridas: number;
  sla_horas_restantes: number;
  sla_vencido: boolean;
  sla_semaforo: SlaSemaphore;
}

export interface RideStop {
  direccion: string;
  referencia: string;
  lat: number;
  lng: number;
}

export interface Ride {
  viaje_id: string;
  pasajero_id: string;
  conductor_id: string;
  vehiculo_id: string;
  ciudad_id: string;
  tipo_servicio: ServiceType;
  origen_lat: number;
  origen_lng: number;
  origen_direccion: string;
  origen_referencia: string;
  destino_lat: number;
  destino_lng: number;
  destino_direccion: string;
  destino_referencia: string;
  paradas: RideStop[];
  distancia_km: number;
  duracion_min: number;
  precio_km_aplicado_nio: number;
  tarifa_sugerida_nio: number;
  oferta_pasajero_nio: number;
  precio_final_nio: number;
  metodo_pago: PaymentMethod;
  notas_pasajero: string;
  pin_inicio: string;
  estado: RideStatus;
  modo_lanzamiento_aplicado: boolean;
  comision_pct_aplicada: number;
  comision_cobrada_nio: number;
  ganancia_neta_conductor_nio: number;
  motivo_cancelacion: string;
  token_rastreo_publico: string;
  creado_en: string;
  aceptado_en: string;
  iniciado_en: string;
  completado_en: string;
}

export interface RideOffer {
  oferta_id: string;
  viaje_id: string;
  conductor_id: string;
  vehiculo_id: string;
  precio_ofertado_nio: number;
  eta_minutos: number;
  estado: OfferStatus;
  creado_en: string;
  expira_en: string;
  conductor?: Driver | null;
  vehiculo?: Vehicle | null;
}

export interface TripChatMessage {
  mensaje_id: string;
  viaje_id: string;
  remitente_rol: "PASAJERO" | "CONDUCTOR";
  remitente_id: string;
  tipo: "TEXTO" | "RESPUESTA_RAPIDA" | "UBICACION";
  mensaje: string;
  leido: boolean;
  creado_en: string;
}

export interface SupportTicket {
  ticket_id: string;
  viaje_id: string;
  usuario_id: string;
  rol: "PASAJERO" | "CONDUCTOR" | "SISTEMA";
  categoria: SupportCategory;
  prioridad: SupportPriority;
  lat: number;
  lng: number;
  asunto: string;
  estado: SupportTicketStatus;
  ultimo_mensaje_en: string;
  creado_en: string;
  sin_leer?: number;
  ultimo_mensaje?: string;
  perfil_usuario?: {
    nombre: string;
    telefono_ni: string;
    ciudad_id?: string;
    estado_verificacion?: DriverVerificationStatus;
    calificacion_promedio?: number;
  } | null;
}

export interface SupportChatMessage {
  mensaje_soporte_id: string;
  ticket_id: string;
  usuario_id: string;
  usuario_rol: "PASAJERO" | "CONDUCTOR";
  remitente: "USUARIO" | "ADMIN";
  admin_nombre: string;
  mensaje: string;
  adjunto_url: string;
  leido: boolean;
  creado_en: string;
}

export interface WalletMovement {
  movimiento_id: string;
  conductor_id: string;
  viaje_id: string;
  tipo: WalletMovementType;
  monto_nio: number;
  banco: string;
  referencia_bancaria: string;
  comprobante_url: string;
  estado: WalletMovementStatus;
  admin_revisor: string;
  creado_en: string;
}

export interface Rating {
  calificacion_id: string;
  viaje_id: string;
  de_rol: "PASAJERO" | "CONDUCTOR";
  de_id: string;
  para_rol: "PASAJERO" | "CONDUCTOR";
  para_id: string;
  estrellas: number;
  etiquetas: string[];
  comentario: string;
  bloquear_emparejamiento: boolean;
  creado_en: string;
}

export interface Coupon {
  cupon_id: string;
  codigo: string;
  tipo: "MONTO_NIO" | "PORCENTAJE" | "BONO_REFERIDO";
  valor_descuento: number;
  monto_minimo_nio: number;
  aplica_a_rol: "PASAJERO" | "CONDUCTOR" | "TODOS";
  usos_actuales: number;
  usos_maximos: number;
  ciudad_id: string;
  expira_en: string;
  activo: boolean;
  creado_en: string;
}

export interface AdminSession {
  token: string;
  admin: {
    admin_id: string;
    nombre: string;
    email: string;
    rol: AdminRole;
  };
}

export interface AdminLog {
  log_id: string;
  admin_email: string;
  admin_rol: string;
  accion: string;
  entidad: string;
  entidad_id: string;
  detalle_json: string;
  creado_en: string;
}

export interface AppNotification {
  notificacion_id: string;
  destinatario_rol: "TODOS" | "CONDUCTORES" | "PASAJEROS" | "USUARIO";
  destinatario_id: string;
  titulo: string;
  mensaje: string;
  tipo: "INFO" | "PROMO" | "ALERTA" | "DOCUMENTO";
  leido_por: string[];
  creado_por: string;
  creado_en: string;
}

export interface DriverExpense {
  gasto_id: string;
  conductor_id: string;
  categoria: "COMBUSTIBLE" | "MANTENIMIENTO" | "LAVADO" | "OTRO";
  descripcion: string;
  monto_nio: number;
  creado_en: string;
}

export interface DashboardSnapshot {
  kpis: {
    conductores_online_moto: number;
    conductores_online_carro: number;
    conductores_totales: number;
    viajes_en_curso: number;
    viajes_completados: number;
    distancia_promedio_km: number;
    volumen_total_nio: number;
    pendientes_sla_48h: number;
    chats_soporte_sin_leer: number;
    alertas_sos_activas: number;
    recargas_pendientes: number;
  };
  viajes_activos: Ride[];
  alertas_sos: SupportTicket[];
  recargas_pendientes: WalletMovement[];
  conductores_en_mapa: Driver[];
  ciudades_activas: number;
}

export interface FareEstimateBreakdown {
  tipo_servicio: ServiceType;
  distancia_km: number;
  duracion_min: number;
  tarifa_base_nio: number;
  precio_km_aplicado_nio: number;
  tarifa_min_nio: number;
  recargo_ac_nio: number;
  tarifa_sin_redondeo_nio: number;
  tarifa_sugerida_nio: number;
  tarifa_usd_ref: number;
  oferta_min_permitida_nio: number;
  oferta_max_permitida_nio: number;
  desglose_texto: string;
}

export interface RouteCalculationResult {
  distancia_km: number;
  duracion_min: number;
  geometry: Array<[number, number]>;
  fuente: "OSRM" | "HAVERSINE_FALLBACK";
}

export interface NavDeepLinks {
  wazeUrl: string;
  googleMapsUrl: string;
}

export interface ThemePreset {
  id: string;
  nombre: string;
  descripcion: string;
  color_primario: string;
  color_secundario: string;
  color_acento: string;
  color_ruta: string;
  color_fondo: string;
  tema_default: "DARK" | "LIGHT";
}

export interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}
