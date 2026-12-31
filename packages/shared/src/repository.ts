// ============================================================================
// VEKTO DRIVE NICARAGUA — CAPA REPOSITORY DESACOPLADA (packages/shared)
// Soporta Modo Producción (Google Apps Script REST) y Modo Demo/Sandbox Local
// sincronizado en tiempo real entre pestañas (BroadcastChannel + localStorage).
// Listo para migrar a Supabase/PostgreSQL implementando la misma interfaz.
// ============================================================================

import { calculateFareEstimate, haversineKm } from "./fareEngine.js";
import { buildWhatsAppUrl, interpolateTemplate } from "./navigation.js";
import { executeVektoAction } from "./engine.js";
import { createInitialSandboxState, type SandboxDatabaseState } from "./seedData.js";
import type {
  AdminLog,
  AdminRole,
  AdminSession,
  ApiResponse,
  AppConfigBundle,
  AppNotification,
  BankAccount,
  CityConfig,
  Coupon,
  DashboardSnapshot,
  DocRequirement,
  Driver,
  DriverExpense,
  DriverQueueItem,
  GlobalConfig,
  NavAppPreference,
  Passenger,
  Rating,
  Ride,
  RideOffer,
  RideStatus,
  SlaSemaphore,
  SupportCategory,
  SupportChatMessage,
  SupportTicket,
  TemplateItem,
  TripChatMessage,
  Vehicle,
  WalletMovement,
} from "./types.js";
import {
  isAdult18Plus,
  normalizeNicaraguaPhone,
  validateNicaraguaCedula,
  validateNicaraguaPlate,
} from "./validators.js";

const STORAGE_KEY = "VEKTO_DRIVE_SANDBOX_DB_V3";
const SYNC_CHANNEL_NAME = "VEKTO_DRIVE_LIVE_SYNC";

export interface VektoRepository {
  readonly mode: "CLOUD" | "GAS" | "SANDBOX";

  // Config & Personalización
  getAppConfig(): Promise<AppConfigBundle>;
  updateGlobalConfig(updates: Partial<GlobalConfig>, adminToken: string): Promise<AppConfigBundle>;
  upsertCityConfig(city: CityConfig, adminToken: string): Promise<CityConfig>;
  toggleLaunchMode(
    modoLanzamientoGratis: boolean,
    ciudadId: string | "TODAS",
    adminToken: string
  ): Promise<{ ciudad_id: string; modo_lanzamiento_gratis: boolean; mensaje: string }>;
  upsertTemplate(tpl: TemplateItem, adminToken: string): Promise<TemplateItem>;
  upsertDocRequirement(doc: DocRequirement, adminToken: string): Promise<DocRequirement>;
  upsertBankAccount(acc: BankAccount, adminToken: string): Promise<BankAccount>;
  uploadBrandingAsset(
    clave: "logo_url" | "favicon_url" | "splash_url",
    base64: string,
    adminToken: string
  ): Promise<{ clave: string; url: string }>;

  // Auth
  loginAdmin(email: string, password: string): Promise<AdminSession>;
  requestPassengerOtp(telefonoNi: string): Promise<{ telefono_ni: string; otp_sandbox: string }>;
  authPassenger(payload: {
    telefono_ni: string;
    pin?: string;
    otp?: string;
    nombre?: string;
    apellido?: string;
    correo?: string;
  }): Promise<{ token: string; pasajero: Passenger; es_nuevo: boolean }>;
  updatePassengerProfile(
    pasajeroId: string,
    patch: Partial<Passenger> & { foto_base64?: string }
  ): Promise<Passenger>;
  loginDriver(
    telefonoNi: string,
    password: string
  ): Promise<{ token: string; conductor: Driver; vehiculos: Vehicle[] }>;

  // Conductores & SLA 48h
  submitDriverApplication(payload: {
    telefono_ni: string;
    password?: string;
    nombre_completo: string;
    fecha_nacimiento: string;
    correo?: string;
    ciudad_id: string;
    modalidad: "MOTO" | "CARRO" | "AMBOS";
    app_navegacion_preferida?: NavAppPreference;
    foto_perfil_url?: string;
    cedula_numero: string;
    cedula_frente_url?: string;
    cedula_reverso_url?: string;
    selfie_cedula_url?: string;
    record_policia_url?: string;
    record_vencimiento?: string;
    licencia_numero?: string;
    licencia_categoria?: string;
    licencia_vencimiento?: string;
    licencia_frente_url?: string;
    licencia_reverso_url?: string;
    vehiculo: Partial<Vehicle>;
  }): Promise<{ token: string; conductor: Driver; vehiculo: Vehicle; sla_limite_48h: string }>;
  resubmitObservedDocuments(
    conductorId: string,
    documentos: Record<string, string>
  ): Promise<{ conductor: Driver; mensaje: string }>;
  getDriverStatus(
    conductorId: string
  ): Promise<{ conductor: Driver; vehiculos: Vehicle[]; horas_restantes_sla: number }>;
  toggleDriverOnline(
    conductorId: string,
    online: boolean,
    lat?: number,
    lng?: number
  ): Promise<Driver>;
  updateDriverNavPreference(
    conductorId: string,
    pref: NavAppPreference
  ): Promise<Driver>;

  // Viajes & Subasta
  createRide(payload: Partial<Ride> & { pasajero_id: string; origen_referencia: string }): Promise<Ride>;
  updatePassengerOffer(viajeId: string, nuevaOferta: number): Promise<Ride>;
  getAvailableRidesForDriver(conductorId: string): Promise<Array<Ride & { distancia_al_pasajero_km: number; pasajero: { nombre: string; calificacion_promedio: number; total_viajes: number; cedula_verificada: boolean } | null }>>;
  submitOffer(payload: {
    viaje_id: string;
    conductor_id: string;
    precio_ofertado_nio: number;
    eta_minutos: number;
  }): Promise<RideOffer>;
  acceptOffer(ofertaId: string): Promise<Ride>;
  cancelOffer(ofertaId: string, conductorId: string): Promise<RideOffer>;
  rejectOffer(ofertaId: string): Promise<RideOffer>;
  getDriverPendingOffers(conductorId: string): Promise<RideOffer[]>;
  cancelRide(payload: {
    viaje_id: string;
    actor_rol: "PASAJERO" | "CONDUCTOR";
    actor_id: string;
    motivo: string;
    reabrir_para_otros?: boolean;
  }): Promise<Ride>;
  updateRideStatus(payload: {
    viaje_id: string;
    estado: RideStatus;
    pin_inicio?: string;
    motivo_cancelacion?: string;
  }): Promise<Ride>;
  getRideDetail(viajeId: string): Promise<{
    viaje: Ride;
    ofertas: RideOffer[];
    conductor: Driver | null;
    vehiculo: Vehicle | null;
    pasajero: Passenger | null;
  }>;
  getPublicTracking(token: string): Promise<{
    viaje: Ride;
    conductor: Partial<Driver> | null;
    vehiculo: Partial<Vehicle> | null;
  }>;
  rateRide(payload: Omit<Rating, "calificacion_id" | "creado_en">): Promise<{ calificacion: Rating; nuevo_promedio: number }>;
  getRideHistory(rol: "PASAJERO" | "CONDUCTOR", usuarioId: string): Promise<Ride[]>;

  // Chat Viaje
  sendTripMessage(payload: {
    viaje_id: string;
    remitente_rol: "PASAJERO" | "CONDUCTOR";
    remitente_id: string;
    tipo?: "TEXTO" | "RESPUESTA_RAPIDA" | "UBICACION";
    mensaje: string;
  }): Promise<TripChatMessage>;
  getTripMessages(viajeId: string): Promise<TripChatMessage[]>;
  markTripMessagesRead(viajeId: string, lectorRol: "PASAJERO" | "CONDUCTOR"): Promise<void>;

  // Chat Soporte & SOS
  createSupportTicket(payload: {
    usuario_id: string;
    rol: "PASAJERO" | "CONDUCTOR";
    categoria: SupportCategory;
    asunto: string;
    mensaje?: string;
    viaje_id?: string;
    lat?: number;
    lng?: number;
    adjunto_base64?: string;
  }): Promise<{ ticket: SupportTicket; primer_mensaje: SupportChatMessage | null }>;
  sendSupportMessage(
    payload: {
      ticket_id: string;
      mensaje: string;
      adjunto_base64?: string;
    },
    adminToken?: string
  ): Promise<SupportChatMessage>;
  getSupportTickets(
    filters?: { usuario_id?: string; estado?: string; categoria?: string },
    adminToken?: string
  ): Promise<SupportTicket[]>;
  getSupportMessages(
    ticketId: string,
    marcarLeidos?: boolean,
    adminToken?: string
  ): Promise<SupportChatMessage[]>;
  resolveSupportTicket(ticketId: string, adminToken: string): Promise<SupportTicket>;
  triggerSOSAlert(payload: {
    usuario_id: string;
    rol: "PASAJERO" | "CONDUCTOR";
    viaje_id?: string;
    lat: number;
    lng: number;
    mensaje?: string;
  }): Promise<{
    ticket: SupportTicket;
    emergencia_policia: string;
    emergencia_cruz_roja: string;
    whatsapp_soporte: string;
  }>;

  // Billetera & Finanzas
  getWalletSummary(conductorId: string): Promise<{
    conductor_id: string;
    saldo_billetera_nio: number;
    modo_lanzamiento_gratis: boolean;
    es_conductor_fundador: boolean;
    exento_comision_hasta: string;
    saldo_minimo_requerido_nio: number;
    ganancias_totales_nio: number;
    ahorro_comision_0_pct_nio: number;
    cuentas_bancarias: BankAccount[];
    movimientos: WalletMovement[];
  }>;
  submitRechargeRequest(payload: {
    conductor_id: string;
    monto_nio: number;
    banco: string;
    referencia_bancaria: string;
    comprobante_base64?: string;
  }): Promise<WalletMovement>;
  approveRechargeOneClick(
    movimientoId: string,
    adminToken: string
  ): Promise<{ movimiento: WalletMovement; nuevo_saldo_nio: number }>;
  rejectRechargeOneClick(
    movimientoId: string,
    motivo: string,
    adminToken: string
  ): Promise<WalletMovement>;
  creditBonusOneClick(
    conductorId: string,
    montoNio: number,
    referencia: string,
    adminToken: string
  ): Promise<{ movimiento: WalletMovement; nuevo_saldo_nio: number }>;

  // Admin Automation 1-Clic
  getDashboardSnapshot(adminToken: string): Promise<DashboardSnapshot>;
  getDriverApprovalQueue(estado: string, adminToken: string): Promise<DriverQueueItem[]>;
  approveDriverOneClick(
    conductorId: string,
    adminToken: string
  ): Promise<{ conductor: Driver; mensaje_notificacion: string; whatsapp_url: string }>;
  requestDriverCorrectionOneClick(
    conductorId: string,
    documentosRechazados: string[],
    motivo: string,
    adminToken: string
  ): Promise<{ conductor: Driver; mensaje_notificacion: string; whatsapp_url: string }>;
  rejectDriverOneClick(
    conductorId: string,
    motivo: string,
    adminToken: string
  ): Promise<{ conductor: Driver; mensaje_notificacion: string; whatsapp_url: string }>;
  manageDriverStatusOneClick(
    conductorId: string,
    accion: "SUSPENDER" | "REACTIVAR" | "EXONERAR_COMISION",
    adminToken: string,
    extra?: { motivo?: string; dias_exoneracion?: number }
  ): Promise<Driver>;
  exportSheetCsv(
    sheetName: string,
    adminToken: string
  ): Promise<{ sheet_name: string; filename: string; csv: string }>;
  backupSpreadsheetToDrive(
    adminToken: string
  ): Promise<{ backup_id: string; backup_name: string; backup_url: string; creado_en: string }>;
  getCouponsAndLogs(
    adminToken: string
  ): Promise<{ cupones: Coupon[]; recargas: WalletMovement[]; logs: AdminLog[] }>;
  upsertCoupon(cupon: Coupon, adminToken: string): Promise<Coupon>;
  getUsersDirectory(
    adminToken: string
  ): Promise<{ pasajeros: Passenger[]; conductores: Array<Driver & { vehiculos: Vehicle[] }> }>;
  adminCreatePassenger(
    payload: {
      telefono_ni: string;
      nombre: string;
      apellido: string;
      password: string;
      correo?: string;
      cedula_numero?: string;
    },
    adminToken: string
  ): Promise<{ pasajero: Passenger; whatsapp_url: string }>;
  adminCreateDriver(
    payload: {
      telefono_ni: string;
      nombre_completo: string;
      password: string;
      ciudad_id: string;
      modalidad: Driver["modalidad"];
      cedula_numero?: string;
      licencia_numero?: string;
      aprobar_inmediato?: boolean;
      vehiculo?: Partial<Vehicle>;
    },
    adminToken: string
  ): Promise<{ conductor: Driver; vehiculo: Vehicle; whatsapp_url: string }>;
  adminResetUserPassword(
    payload: {
      rol: "PASAJERO" | "CONDUCTOR";
      usuario_id: string;
      nueva_password: string;
    },
    adminToken: string
  ): Promise<{ ok: boolean; rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string; whatsapp_url: string }>;
  adminUpdatePassenger(
    payload: Partial<Passenger> & { pasajero_id: string },
    adminToken: string
  ): Promise<Passenger>;
  adminUpdateDriverAndVehicle(
    payload: Partial<Driver> & { conductor_id: string; vehiculo?: Partial<Vehicle> },
    adminToken: string
  ): Promise<{ conductor: Driver; vehiculo: Vehicle | null }>;
  adminToggleBlockUser(
    payload: { rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string; bloquear: boolean },
    adminToken: string
  ): Promise<Passenger | Driver>;
  adminDeleteUser(
    payload: { rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string },
    adminToken: string
  ): Promise<{ ok: boolean; rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string }>;
  adminUpdateWalletMovement(
    payload: Partial<WalletMovement> & { movimiento_id: string },
    adminToken: string
  ): Promise<WalletMovement>;
  adminDeleteWalletMovement(
    movimientoId: string,
    adminToken: string
  ): Promise<{ ok: boolean; movimiento_id: string }>;
  adminDeleteCoupon(
    cuponId: string,
    adminToken: string
  ): Promise<{ ok: boolean; cupon_id: string }>;

  // Sesión única + Bundles BFF ultrarrápidos (1 sola petición por ciclo)
  logoutUserSession(payload: {
    rol: "PASAJERO" | "CONDUCTOR";
    usuario_id: string;
    session_id?: string;
  }): Promise<{ ok: boolean }>;
  getPassengerLiveBundle(payload: {
    pasajero_id: string;
    session_id?: string;
    active_ride_id?: string;
  }): Promise<{
    session_valid: boolean;
    reason?: string;
    state_version: number;
    pasajero?: Passenger;
    ride?: Ride | null;
    ofertas?: RideOffer[];
    conductor?: Driver | null;
    vehiculo?: Vehicle | null;
    unread_trip_chat?: number;
    ride_history?: Ride[];
    notifications?: AppNotification[];
  }>;
  getDriverLiveBundle(payload: {
    conductor_id: string;
    session_id?: string;
  }): Promise<{
    session_valid: boolean;
    reason?: string;
    state_version: number;
    conductor?: Driver;
    vehiculos?: Vehicle[];
    wallet?: {
      conductor_id: string;
      saldo_billetera_nio: number;
      modo_lanzamiento_gratis: boolean;
      es_conductor_fundador: boolean;
      exento_comision_hasta: string;
      saldo_minimo_requerido_nio: number;
      ganancias_totales_nio: number;
      ahorro_comision_0_pct_nio: number;
      cuentas_bancarias: BankAccount[];
      movimientos: WalletMovement[];
    };
    police_record_locked?: boolean;
    available_rides?: Array<
      Ride & {
        distancia_al_pasajero_km: number;
        pasajero: {
          nombre: string;
          calificacion_promedio: number;
          total_viajes: number;
          cedula_verificada: boolean;
        } | null;
      }
    >;
    pending_offers?: RideOffer[];
    active_ride?: Ride | null;
    active_ride_passenger?: {
      pasajero_id: string;
      nombre: string;
      telefono_ni: string;
      calificacion_promedio: number;
      total_viajes: number;
    } | null;
    unread_trip_chat?: number;
    ride_history?: Ride[];
    expenses?: DriverExpense[];
    notifications?: AppNotification[];
  }>;
  addDriverExpense(payload: {
    conductor_id: string;
    categoria: DriverExpense["categoria"];
    descripcion: string;
    monto_nio: number;
  }): Promise<DriverExpense>;
  deleteDriverExpense(gastoId: string, conductorId: string): Promise<{ ok: boolean }>;
  uploadDriverPoliceRecord(payload: {
    conductor_id: string;
    record_policia_url: string;
    record_emision?: string;
    record_vencimiento?: string;
  }): Promise<Driver>;
  markNotificationsRead(usuarioId: string): Promise<{ ok: boolean }>;
  adminGetNotifications(adminToken: string): Promise<AppNotification[]>;
  adminSendNotification(
    payload: {
      destinatario_rol: AppNotification["destinatario_rol"];
      destinatario_id?: string;
      titulo: string;
      mensaje: string;
      tipo?: AppNotification["tipo"];
    },
    adminToken: string
  ): Promise<AppNotification>;
  resetSandboxData?(): void;
}

function genId(prefix: string): string {
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

const SANDBOX_ADMINS: Array<{
  admin_id: string;
  nombre: string;
  email: string;
  password: string;
  rol: AdminRole;
}> = [
  {
    admin_id: "ADM-001",
    nombre: "Director Operaciones NI",
    email: "admin@vektodrive.ni",
    password: "VektoAdmin2026!",
    rol: "SUPERADMIN",
  },
  {
    admin_id: "ADM-002",
    nombre: "Validador Documental 48h",
    email: "validador@vektodrive.ni",
    password: "VektoValida2026!",
    rol: "VALIDADOR",
  },
  {
    admin_id: "ADM-003",
    nombre: "Soporte en Vivo NI",
    email: "soporte@vektodrive.ni",
    password: "VektoSoporte2026!",
    rol: "SOPORTE",
  },
  {
    admin_id: "ADM-004",
    nombre: "Finanzas y Recargas",
    email: "finanzas@vektodrive.ni",
    password: "VektoFinanzas2026!",
    rol: "FINANZAS",
  },
];

// ============================================================================
// IMPLEMENTACIÓN 1: SANDBOX REPOSITORY (Instantáneo sin .env, sincronizado)
// ============================================================================

class SandboxRepository implements VektoRepository {
  public readonly mode = "SANDBOX" as const;
  private memoryState: SandboxDatabaseState | null = null;

  private readState(): SandboxDatabaseState {
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as SandboxDatabaseState;
          this.memoryState = parsed;
          return parsed;
        }
      } catch {
        // fallback to memory
      }
    }
    if (!this.memoryState) {
      this.memoryState = createInitialSandboxState();
      this.writeState(this.memoryState);
    }
    return this.memoryState;
  }

  private writeState(next: SandboxDatabaseState): void {
    this.memoryState = next;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        if (typeof BroadcastChannel !== "undefined") {
          const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
          ch.postMessage({ type: "STATE_UPDATED", at: Date.now() });
          ch.close();
        }
      } catch {
        // storage quota fallback
      }
    }
  }

  public resetSandboxData(): void {
    this.writeState(createInitialSandboxState());
  }

  private parseAdminToken(token?: string): AdminSession["admin"] | null {
    if (!token || !token.startsWith("SANDBOX_ADMIN:")) return null;
    const email = token.replace("SANDBOX_ADMIN:", "");
    const found = SANDBOX_ADMINS.find((a) => a.email === email);
    return found
      ? { admin_id: found.admin_id, nombre: found.nombre, email: found.email, rol: found.rol }
      : null;
  }

  private pushLog(
    state: SandboxDatabaseState,
    adminToken: string,
    accion: string,
    entidad: string,
    entidadId: string,
    detalle: unknown
  ) {
    const admin = this.parseAdminToken(adminToken);
    state.admins_logs.unshift({
      log_id: genId("LOG"),
      admin_email: admin?.email || "admin@vektodrive.ni",
      admin_rol: admin?.rol || "SUPERADMIN",
      accion,
      entidad,
      entidad_id: entidadId,
      detalle_json: JSON.stringify(detalle),
      creado_en: new Date().toISOString(),
    });
  }

  async getAppConfig(): Promise<AppConfigBundle> {
    return structuredClone(this.readState().config);
  }

  async updateGlobalConfig(
    updates: Partial<GlobalConfig>,
    adminToken: string
  ): Promise<AppConfigBundle> {
    const state = this.readState();
    state.config.global = { ...state.config.global, ...updates } as GlobalConfig;
    this.pushLog(state, adminToken, "ACTUALIZAR_CONFIG_GLOBAL", "Config_Global_Personalizacion", "GLOBAL", {
      claves: Object.keys(updates),
    });
    this.writeState(state);
    return structuredClone(state.config);
  }

  async upsertCityConfig(city: CityConfig, adminToken: string): Promise<CityConfig> {
    const state = this.readState();
    const normalized: CityConfig = {
      ...city,
      ciudad_id: city.ciudad_id.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_"),
    };
    const idx = state.config.ciudades.findIndex((c) => c.ciudad_id === normalized.ciudad_id);
    if (idx >= 0) state.config.ciudades[idx] = normalized;
    else state.config.ciudades.push(normalized);
    this.pushLog(state, adminToken, idx >= 0 ? "ACTUALIZAR_CIUDAD" : "CREAR_CIUDAD", "Config_Ciudades", normalized.ciudad_id, normalized);
    this.writeState(state);
    return normalized;
  }

  async toggleLaunchMode(
    modoLanzamientoGratis: boolean,
    ciudadId: string | "TODAS",
    adminToken: string
  ) {
    const state = this.readState();
    if (ciudadId === "TODAS") {
      state.config.global.modo_lanzamiento_global = modoLanzamientoGratis;
      state.config.ciudades = state.config.ciudades.map((c) => ({
        ...c,
        modo_lanzamiento_gratis: modoLanzamientoGratis,
      }));
    } else {
      state.config.ciudades = state.config.ciudades.map((c) =>
        c.ciudad_id === ciudadId ? { ...c, modo_lanzamiento_gratis: modoLanzamientoGratis } : c
      );
    }
    this.pushLog(state, adminToken, "SWITCH_MODO_LANZAMIENTO_0_COMISION", "Config_Ciudades", ciudadId, {
      modo_lanzamiento_gratis: modoLanzamientoGratis,
    });
    this.writeState(state);
    return {
      ciudad_id: ciudadId,
      modo_lanzamiento_gratis: modoLanzamientoGratis,
      mensaje: modoLanzamientoGratis
        ? "Modo Lanzamiento Gratis (0% Comisión) ACTIVADO."
        : "Cobro de comisión por viaje ACTIVADO (Billetera Prepago habilitada).",
    };
  }

  async upsertTemplate(tpl: TemplateItem, adminToken: string): Promise<TemplateItem> {
    const state = this.readState();
    const item: TemplateItem = { ...tpl, plantilla_id: tpl.plantilla_id || genId("TPL") };
    const idx = state.config.plantillas.findIndex((p) => p.plantilla_id === item.plantilla_id);
    if (idx >= 0) state.config.plantillas[idx] = item;
    else state.config.plantillas.push(item);
    this.pushLog(state, adminToken, "UPSERT_PLANTILLA", "Plantillas_y_Textos", item.plantilla_id, item);
    this.writeState(state);
    return item;
  }

  async upsertDocRequirement(doc: DocRequirement, adminToken: string): Promise<DocRequirement> {
    const state = this.readState();
    const item: DocRequirement = { ...doc, doc_id: doc.doc_id || genId("DOC") };
    const idx = state.config.requisitos_documentales.findIndex((r) => r.doc_id === item.doc_id);
    if (idx >= 0) state.config.requisitos_documentales[idx] = item;
    else state.config.requisitos_documentales.push(item);
    state.config.requisitos_documentales.sort((a, b) => a.orden - b.orden);
    this.pushLog(state, adminToken, "UPSERT_REQUISITO_DOC", "Requisitos_Documentales_Config", item.doc_id, item);
    this.writeState(state);
    return item;
  }

  async upsertBankAccount(acc: BankAccount, adminToken: string): Promise<BankAccount> {
    const state = this.readState();
    const item: BankAccount = { ...acc, cuenta_id: acc.cuenta_id || genId("CTA") };
    const idx = state.config.cuentas_bancarias.findIndex((b) => b.cuenta_id === item.cuenta_id);
    if (idx >= 0) state.config.cuentas_bancarias[idx] = item;
    else state.config.cuentas_bancarias.push(item);
    this.pushLog(state, adminToken, "UPSERT_CUENTA_BANCARIA", "Cuentas_Bancarias_Recarga", item.cuenta_id, item);
    this.writeState(state);
    return item;
  }

  async uploadBrandingAsset(
    clave: "logo_url" | "favicon_url" | "splash_url",
    base64: string,
    adminToken: string
  ) {
    const state = this.readState();
    state.config.global[clave] = base64;
    this.pushLog(state, adminToken, "SUBIR_BRANDING", "Config_Global_Personalizacion", clave, {
      bytes: base64.length,
    });
    this.writeState(state);
    return { clave, url: base64 };
  }

  async loginAdmin(email: string, password: string): Promise<AdminSession> {
    const normalized = email.trim().toLowerCase();
    const match = SANDBOX_ADMINS.find(
      (a) => a.email === normalized && a.password === password
    );
    if (!match) {
      throw new Error("Correo o contraseña incorrectos. Prueba admin@vektodrive.ni / VektoAdmin2026!");
    }
    const token = `SANDBOX_ADMIN:${match.email}`;
    const state = this.readState();
    this.pushLog(state, token, "LOGIN_ADMIN", "Admins_Usuarios", match.admin_id, { mode: "SANDBOX" });
    this.writeState(state);
    return {
      token,
      admin: {
        admin_id: match.admin_id,
        nombre: match.nombre,
        email: match.email,
        rol: match.rol,
      },
    };
  }

  async requestPassengerOtp(telefonoNi: string) {
    const normalized = normalizeNicaraguaPhone(telefonoNi);
    return { telefono_ni: normalized, otp_sandbox: "1234" };
  }

  async authPassenger(payload: {
    telefono_ni: string;
    pin?: string;
    otp?: string;
    nombre?: string;
    apellido?: string;
    correo?: string;
  }) {
    const state = this.readState();
    const telefono = normalizeNicaraguaPhone(payload.telefono_ni);
    const existing = state.pasajeros.find((p) => p.telefono_ni === telefono);
    if (existing) {
      return { token: `SANDBOX_PAX:${existing.pasajero_id}`, pasajero: existing, es_nuevo: false };
    }
    if (!payload.nombre || !payload.apellido) {
      throw new Error("Ingresa tu nombre y apellido para crear tu cuenta de pasajero.");
    }
    const created: Passenger = {
      pasajero_id: genId("PAS"),
      telefono_ni: telefono,
      nombre: payload.nombre.trim(),
      apellido: payload.apellido.trim(),
      correo: payload.correo?.trim() || "",
      foto_url: "",
      cedula_numero: "",
      cedula_verificada: false,
      contactos_emergencia: [],
      direcciones_favoritas: [],
      calificacion_promedio: 5.0,
      total_viajes: 0,
      estado: "ACTIVO",
      fecha_registro: new Date().toISOString(),
    };
    state.pasajeros.push(created);
    this.writeState(state);
    return { token: `SANDBOX_PAX:${created.pasajero_id}`, pasajero: created, es_nuevo: true };
  }

  async updatePassengerProfile(
    pasajeroId: string,
    patch: Partial<Passenger> & { foto_base64?: string }
  ): Promise<Passenger> {
    const state = this.readState();
    const idx = state.pasajeros.findIndex((p) => p.pasajero_id === pasajeroId);
    if (idx === -1) throw new Error("Pasajero no encontrado.");
    const updated: Passenger = {
      ...state.pasajeros[idx],
      ...patch,
      foto_url: patch.foto_base64 || patch.foto_url || state.pasajeros[idx].foto_url,
    };
    if (patch.cedula_numero) {
      updated.cedula_numero = validateNicaraguaCedula(patch.cedula_numero);
      updated.cedula_verificada = true;
    }
    state.pasajeros[idx] = updated;
    this.writeState(state);
    return updated;
  }

  async loginDriver(telefonoNi: string, _password: string) {
    const state = this.readState();
    const telefono = normalizeNicaraguaPhone(telefonoNi);
    const driver = state.conductores.find((d) => d.telefono_ni === telefono);
    if (!driver) throw new Error("Conductor no encontrado con ese número +505.");
    const vehiculos = state.vehiculos.filter((v) => v.conductor_id === driver.conductor_id && v.activo);
    return { token: `SANDBOX_DRV:${driver.conductor_id}`, conductor: driver, vehiculos };
  }

  async submitDriverApplication(payload: Parameters<VektoRepository["submitDriverApplication"]>[0]) {
    const state = this.readState();
    const telefono = normalizeNicaraguaPhone(payload.telefono_ni);
    const cedula = validateNicaraguaCedula(payload.cedula_numero);
    const placa = validateNicaraguaPlate(payload.vehiculo.placa || "");
    if (!isAdult18Plus(payload.fecha_nacimiento)) {
      throw new Error("Debes ser mayor de 18 años para conducir en Nicaragua.");
    }

    const conductorId = genId("CON");
    const vehiculoId = genId("VEH");
    const now = new Date().toISOString();
    const limit48h = new Date(
      Date.now() + (state.config.global.sla_verificacion_horas || 48) * 3600 * 1000
    ).toISOString();
    const city = state.config.ciudades.find((c) => c.ciudad_id === payload.ciudad_id);

    const conductor: Driver = {
      conductor_id: conductorId,
      telefono_ni: telefono,
      nombre_completo: payload.nombre_completo.trim(),
      fecha_nacimiento: payload.fecha_nacimiento,
      correo: payload.correo || "",
      ciudad_id: payload.ciudad_id.toUpperCase(),
      modalidad: payload.modalidad,
      app_navegacion_preferida: payload.app_navegacion_preferida || "WAZE",
      foto_perfil_url: payload.foto_perfil_url || "",
      cedula_numero: cedula,
      cedula_frente_url: payload.cedula_frente_url || "",
      cedula_reverso_url: payload.cedula_reverso_url || "",
      selfie_cedula_url: payload.selfie_cedula_url || "",
      record_policia_url: payload.record_policia_url || "",
      record_vencimiento: payload.record_vencimiento || "",
      licencia_numero: (payload.licencia_numero || "").toUpperCase(),
      licencia_categoria: payload.licencia_categoria || "",
      licencia_vencimiento: payload.licencia_vencimiento || "",
      licencia_frente_url: payload.licencia_frente_url || "",
      licencia_reverso_url: payload.licencia_reverso_url || "",
      estado_verificacion: "EN_REVISION",
      fecha_envio_solicitud: now,
      fecha_limite_48h: limit48h,
      documentos_rechazados: [],
      motivo_decision: "",
      revisado_por: "",
      fecha_decision: "",
      online: false,
      lat_actual: city?.lat_centro || 13.0918,
      lng_actual: city?.lng_centro || -86.3538,
      ultima_actualizacion_gps: now,
      es_conductor_fundador: false,
      exento_comision_hasta: "",
      saldo_billetera_nio: 0,
      calificacion_promedio: 5.0,
      total_viajes: 0,
    };

    const vehiculo: Vehicle = {
      vehiculo_id: vehiculoId,
      conductor_id: conductorId,
      tipo: payload.vehiculo.tipo || (payload.modalidad === "MOTO" ? "MOTO" : "SEDAN"),
      marca: payload.vehiculo.marca || "",
      modelo: payload.vehiculo.modelo || "",
      anio: Number(payload.vehiculo.anio || new Date().getFullYear()),
      color: payload.vehiculo.color || "",
      placa,
      capacidad: Number(payload.vehiculo.capacidad || (payload.modalidad === "MOTO" ? 1 : 4)),
      aire_acondicionado: Boolean(payload.vehiculo.aire_acondicionado),
      casco_extra: Boolean(payload.vehiculo.casco_extra),
      circulacion_url: payload.vehiculo.circulacion_url || "",
      soa_url: payload.vehiculo.soa_url || "",
      soa_vencimiento: payload.vehiculo.soa_vencimiento || "",
      inspeccion_mecanica_url: payload.vehiculo.inspeccion_mecanica_url || "",
      foto_frontal_url: payload.vehiculo.foto_frontal_url || "",
      foto_trasera_url: payload.vehiculo.foto_trasera_url || "",
      foto_lateral_url: payload.vehiculo.foto_lateral_url || "",
      foto_interior_o_casco_url: payload.vehiculo.foto_interior_o_casco_url || "",
      activo: true,
    };

    state.conductores.push(conductor);
    state.vehiculos.push(vehiculo);
    this.writeState(state);

    return {
      token: `SANDBOX_DRV:${conductorId}`,
      conductor,
      vehiculo,
      sla_limite_48h: limit48h,
    };
  }

  async resubmitObservedDocuments(conductorId: string, documentos: Record<string, string>) {
    const state = this.readState();
    const drv = state.conductores.find((c) => c.conductor_id === conductorId);
    if (!drv) throw new Error("Conductor no encontrado.");
    const veh = state.vehiculos.find((v) => v.conductor_id === conductorId && v.activo);

    Object.entries(documentos).forEach(([k, val]) => {
      if (k in drv) (drv as unknown as Record<string, unknown>)[k] = val;
      if (veh && k in veh) (veh as unknown as Record<string, unknown>)[k] = val;
    });
    drv.estado_verificacion = "EN_REVISION";
    drv.documentos_rechazados = [];
    drv.motivo_decision = "";
    drv.fecha_envio_solicitud = new Date().toISOString();
    drv.fecha_limite_48h = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    this.writeState(state);
    return { conductor: drv, mensaje: "Documentos corregidos enviados nuevamente a verificación." };
  }

  async getDriverStatus(conductorId: string) {
    const state = this.readState();
    const drv = state.conductores.find((c) => c.conductor_id === conductorId);
    if (!drv) throw new Error("Conductor no encontrado.");
    const vehiculos = state.vehiculos.filter((v) => v.conductor_id === conductorId && v.activo);
    const limitMs = new Date(drv.fecha_limite_48h).getTime();
    const horas = Math.max(0, Number(((limitMs - Date.now()) / 3600000).toFixed(1)));
    return { conductor: drv, vehiculos, horas_restantes_sla: horas };
  }

  async toggleDriverOnline(conductorId: string, online: boolean, lat?: number, lng?: number) {
    const state = this.readState();
    const drv = state.conductores.find((c) => c.conductor_id === conductorId);
    if (!drv) throw new Error("Conductor no encontrado.");
    if (online) {
      if (drv.estado_verificacion !== "APROBADO") {
        throw new Error(`Tu cuenta está en estado ${drv.estado_verificacion}. Debes estar APROBADO.`);
      }
      const city = state.config.ciudades.find((c) => c.ciudad_id === drv.ciudad_id);
      const launchFree = city ? city.modo_lanzamiento_gratis : true;
      const isExempt =
        drv.exento_comision_hasta && new Date(drv.exento_comision_hasta).getTime() > Date.now();
      if (!launchFree && !isExempt && drv.saldo_billetera_nio < (city?.saldo_minimo_billetera_nio || 50)) {
        throw new Error(
          `Saldo mínimo requerido C$${city?.saldo_minimo_billetera_nio || 50}. Realiza una recarga en tu Billetera.`
        );
      }
    }
    drv.online = online;
    if (lat !== undefined) drv.lat_actual = lat;
    if (lng !== undefined) drv.lng_actual = lng;
    drv.ultima_actualizacion_gps = new Date().toISOString();
    this.writeState(state);
    return drv;
  }

  async updateDriverNavPreference(conductorId: string, pref: NavAppPreference) {
    const state = this.readState();
    const drv = state.conductores.find((c) => c.conductor_id === conductorId);
    if (!drv) throw new Error("Conductor no encontrado.");
    drv.app_navegacion_preferida = pref;
    this.writeState(state);
    return drv;
  }

  async createRide(payload: Partial<Ride> & { pasajero_id: string; origen_referencia: string }) {
    const state = this.readState();
    if (!payload.origen_referencia || payload.origen_referencia.trim().length < 5) {
      throw new Error("Ingresa un Punto de referencia claro (mínimo 5 caracteres).");
    }
    const existingActive = state.viajes.find(
      (v) =>
        v.pasajero_id === payload.pasajero_id &&
        ["BUSCANDO", "ASIGNADO", "CONDUCTOR_LLEGO", "EN_CURSO"].includes(v.estado)
    );
    if (existingActive) {
      throw new Error(
        `Ya tienes un viaje activo (${existingActive.viaje_id}). Cancélalo o complétalo antes de crear uno nuevo.`
      );
    }
    const cityId = (payload.ciudad_id || "ESTELI").toUpperCase();
    const city = state.config.ciudades.find((c) => c.ciudad_id === cityId) || state.config.ciudades[0];
    const svc = payload.tipo_servicio || "MOTO";
    const km =
      payload.distancia_km && payload.distancia_km > 0
        ? payload.distancia_km
        : haversineKm(
            payload.origen_lat || city.lat_centro,
            payload.origen_lng || city.lng_centro,
            payload.destino_lat || city.lat_centro + 0.015,
            payload.destino_lng || city.lng_centro - 0.01
          );
    const fare = calculateFareEstimate({
      city,
      serviceType: svc,
      distanciaKm: km,
      duracionMin: payload.duracion_min,
      roundingMultiple: state.config.global.regla_redondeo_nio,
      exchangeRateUsdNio: state.config.global.tasa_cambio_usd_nio,
    });
    const offer =
      city.modo_operacion === "TARIFA_FIJA"
        ? fare.tarifa_sugerida_nio
        : payload.oferta_pasajero_nio || fare.tarifa_sugerida_nio;

    const ride: Ride = {
      viaje_id: genId("VIA"),
      pasajero_id: payload.pasajero_id,
      conductor_id: "",
      vehiculo_id: "",
      ciudad_id: city.ciudad_id,
      tipo_servicio: svc,
      origen_lat: payload.origen_lat || city.lat_centro,
      origen_lng: payload.origen_lng || city.lng_centro,
      origen_direccion: payload.origen_direccion || city.nombre_ciudad,
      origen_referencia: payload.origen_referencia.trim(),
      destino_lat: payload.destino_lat || city.lat_centro + 0.015,
      destino_lng: payload.destino_lng || city.lng_centro - 0.01,
      destino_direccion: payload.destino_direccion || "Destino seleccionado",
      destino_referencia: payload.destino_referencia || "",
      paradas: payload.paradas || [],
      distancia_km: fare.distancia_km,
      duracion_min: fare.duracion_min,
      precio_km_aplicado_nio: fare.precio_km_aplicado_nio,
      tarifa_sugerida_nio: fare.tarifa_sugerida_nio,
      oferta_pasajero_nio: offer,
      precio_final_nio: offer,
      metodo_pago: payload.metodo_pago || "EFECTIVO_NIO",
      notas_pasajero: payload.notas_pasajero || "",
      pin_inicio: String(Math.floor(1000 + Math.random() * 9000)),
      estado: "BUSCANDO",
      modo_lanzamiento_aplicado: city.modo_lanzamiento_gratis,
      comision_pct_aplicada: 0,
      comision_cobrada_nio: 0,
      ganancia_neta_conductor_nio: offer,
      motivo_cancelacion: "",
      token_rastreo_publico: `track-${Math.random().toString(36).slice(2, 12)}`,
      creado_en: new Date().toISOString(),
      aceptado_en: "",
      iniciado_en: "",
      completado_en: "",
    };

    state.viajes.unshift(ride);
    this.writeState(state);
    return ride;
  }

  async updatePassengerOffer(viajeId: string, nuevaOferta: number) {
    const state = this.readState();
    const ride = state.viajes.find((v) => v.viaje_id === viajeId);
    if (!ride) throw new Error("Viaje no encontrado.");
    ride.oferta_pasajero_nio = nuevaOferta;
    ride.precio_final_nio = nuevaOferta;
    this.writeState(state);
    return ride;
  }

  async getAvailableRidesForDriver(conductorId: string) {
    const state = this.readState();
    const drv = state.conductores.find((c) => c.conductor_id === conductorId);
    if (!drv) return [];
    return state.viajes
      .filter((v) => {
        if (v.estado !== "BUSCANDO") return false;
        if (v.ciudad_id !== drv.ciudad_id) return false;
        if (drv.modalidad === "AMBOS") return true;
        if (drv.modalidad === "MOTO") return v.tipo_servicio === "MOTO" || v.tipo_servicio === "ENVIO_MOTO";
        return v.tipo_servicio === "CARRO" || v.tipo_servicio === "CARRO_AC";
      })
      .map((v) => {
        const pax = state.pasajeros.find((p) => p.pasajero_id === v.pasajero_id);
        return {
          ...v,
          distancia_al_pasajero_km: haversineKm(drv.lat_actual, drv.lng_actual, v.origen_lat, v.origen_lng),
          pasajero: pax
            ? {
                nombre: `${pax.nombre} ${pax.apellido}`,
                calificacion_promedio: pax.calificacion_promedio,
                total_viajes: pax.total_viajes,
                cedula_verificada: pax.cedula_verificada,
              }
            : null,
        };
      });
  }

  async submitOffer(payload: {
    viaje_id: string;
    conductor_id: string;
    precio_ofertado_nio: number;
    eta_minutos: number;
  }) {
    const state = this.readState();
    const ride = state.viajes.find((v) => v.viaje_id === payload.viaje_id);
    if (!ride || ride.estado !== "BUSCANDO") {
      throw new Error("Este viaje ya no está disponible para ofertar.");
    }
    if (!Number.isFinite(payload.precio_ofertado_nio) || payload.precio_ofertado_nio <= 0) {
      throw new Error("Precio ofertado inválido.");
    }
    const existingPending = state.ofertas.find(
      (o) =>
        o.viaje_id === payload.viaje_id &&
        o.conductor_id === payload.conductor_id &&
        o.estado === "PENDIENTE"
    );
    if (existingPending) {
      existingPending.precio_ofertado_nio = payload.precio_ofertado_nio;
      existingPending.eta_minutos = payload.eta_minutos;
      existingPending.expira_en = new Date(
        Date.now() + state.config.global.segundos_subasta * 1000
      ).toISOString();
      this.writeState(state);
      return existingPending;
    }
    const veh = state.vehiculos.find((v) => v.conductor_id === payload.conductor_id && v.activo);
    const offer: RideOffer = {
      oferta_id: genId("OFE"),
      viaje_id: payload.viaje_id,
      conductor_id: payload.conductor_id,
      vehiculo_id: veh?.vehiculo_id || "",
      precio_ofertado_nio: payload.precio_ofertado_nio,
      eta_minutos: payload.eta_minutos,
      estado: "PENDIENTE",
      creado_en: new Date().toISOString(),
      expira_en: new Date(Date.now() + state.config.global.segundos_subasta * 1000).toISOString(),
    };
    state.ofertas.push(offer);
    this.writeState(state);
    return offer;
  }

  async acceptOffer(ofertaId: string) {
    const state = this.readState();
    const offer = state.ofertas.find((o) => o.oferta_id === ofertaId);
    if (!offer || offer.estado !== "PENDIENTE") {
      throw new Error("La oferta ya no está disponible, fue cancelada o expiró.");
    }
    if (offer.expira_en && new Date(offer.expira_en).getTime() < Date.now()) {
      offer.estado = "EXPIRADA";
      this.writeState(state);
      throw new Error("Esta oferta ya expiró. Elige otra oferta disponible.");
    }
    const ride = state.viajes.find((v) => v.viaje_id === offer.viaje_id);
    if (!ride || ride.estado !== "BUSCANDO") throw new Error("El viaje ya fue asignado o cancelado.");

    state.ofertas.forEach((o) => {
      if (o.viaje_id === ride.viaje_id) {
        o.estado = o.oferta_id === ofertaId ? "ACEPTADA" : "RECHAZADA";
      }
    });
    ride.conductor_id = offer.conductor_id;
    ride.vehiculo_id = offer.vehiculo_id;
    ride.precio_final_nio = offer.precio_ofertado_nio;
    ride.estado = "ASIGNADO";
    ride.aceptado_en = new Date().toISOString();
    this.writeState(state);
    return ride;
  }

  async cancelOffer(ofertaId: string, conductorId: string) {
    const state = this.readState();
    const offer = state.ofertas.find((o) => o.oferta_id === ofertaId);
    if (!offer) throw new Error("Oferta no encontrada.");
    if (offer.conductor_id !== conductorId) {
      throw new Error("No puedes cancelar la oferta de otro conductor.");
    }
    if (offer.estado !== "PENDIENTE") {
      throw new Error("Esta oferta ya fue aceptada o cerrada.");
    }
    offer.estado = "CANCELADA";
    this.writeState(state);
    return offer;
  }

  async rejectOffer(ofertaId: string) {
    const state = this.readState();
    const offer = state.ofertas.find((o) => o.oferta_id === ofertaId);
    if (!offer) throw new Error("Oferta no encontrada.");
    if (offer.estado === "PENDIENTE") {
      offer.estado = "RECHAZADA";
      this.writeState(state);
    }
    return offer;
  }

  async getDriverPendingOffers(conductorId: string) {
    const state = this.readState();
    const now = Date.now();
    return state.ofertas.filter(
      (o) =>
        o.conductor_id === conductorId &&
        o.estado === "PENDIENTE" &&
        (!o.expira_en || new Date(o.expira_en).getTime() > now)
    );
  }

  async cancelRide(payload: {
    viaje_id: string;
    actor_rol: "PASAJERO" | "CONDUCTOR";
    actor_id: string;
    motivo: string;
    reabrir_para_otros?: boolean;
  }) {
    const state = this.readState();
    const ride = state.viajes.find((v) => v.viaje_id === payload.viaje_id);
    if (!ride) throw new Error("Viaje no encontrado.");
    if (ride.estado === "COMPLETADO") {
      throw new Error("Un viaje ya completado no puede cancelarse.");
    }
    if (ride.estado === "CANCELADO") return ride;

    const cleanReason = (payload.motivo || `Cancelado por ${payload.actor_rol}`).trim();
    const reopen =
      payload.actor_rol === "CONDUCTOR" &&
      Boolean(payload.reabrir_para_otros) &&
      ride.estado !== "EN_CURSO";

    if (reopen) {
      ride.conductor_id = "";
      ride.vehiculo_id = "";
      ride.estado = "BUSCANDO";
      ride.aceptado_en = "";
      ride.motivo_cancelacion = `Conductor liberó viaje: ${cleanReason}`;
      this.writeState(state);
      return ride;
    }

    state.ofertas.forEach((o) => {
      if (o.viaje_id === ride.viaje_id && o.estado === "PENDIENTE") {
        o.estado = "CANCELADA";
      }
    });
    ride.estado = "CANCELADO";
    ride.motivo_cancelacion = `[${payload.actor_rol}] ${cleanReason}`;
    this.writeState(state);
    return ride;
  }

  async updateRideStatus(payload: {
    viaje_id: string;
    estado: RideStatus;
    pin_inicio?: string;
    motivo_cancelacion?: string;
  }) {
    const state = this.readState();
    const ride = state.viajes.find((v) => v.viaje_id === payload.viaje_id);
    if (!ride) throw new Error("Viaje no encontrado.");
    if (payload.estado === "EN_CURSO" && state.config.global.feature_pin_seguridad && payload.pin_inicio) {
      if (payload.pin_inicio.trim() !== ride.pin_inicio) {
        throw new Error("PIN de inicio incorrecto.");
      }
      ride.iniciado_en = new Date().toISOString();
    }
    if (payload.estado === "CANCELADO") {
      ride.motivo_cancelacion = payload.motivo_cancelacion || "Cancelado por el usuario";
    }
    if (payload.estado === "COMPLETADO" && ride.estado !== "COMPLETADO") {
      const city = state.config.ciudades.find((c) => c.ciudad_id === ride.ciudad_id);
      const drv = state.conductores.find((d) => d.conductor_id === ride.conductor_id);
      const pax = state.pasajeros.find((p) => p.pasajero_id === ride.pasajero_id);
      const launchFree = city ? city.modo_lanzamiento_gratis : true;
      const isExempt =
        drv?.exento_comision_hasta && new Date(drv.exento_comision_hasta).getTime() > Date.now();
      let pct = 0;
      let fee = 0;
      if (!launchFree && !isExempt && city) {
        pct =
          ride.tipo_servicio === "CARRO" || ride.tipo_servicio === "CARRO_AC"
            ? city.comision_pct_carro
            : ride.tipo_servicio === "ENVIO_MOTO"
            ? city.comision_pct_envio
            : city.comision_pct_moto;
        fee = Number(((ride.precio_final_nio * pct) / 100).toFixed(2));
      }
      ride.modo_lanzamiento_aplicado = launchFree || Boolean(isExempt);
      ride.comision_pct_aplicada = pct;
      ride.comision_cobrada_nio = fee;
      ride.ganancia_neta_conductor_nio = Number((ride.precio_final_nio - fee).toFixed(2));
      ride.completado_en = new Date().toISOString();
      if (drv) {
        drv.total_viajes += 1;
        drv.saldo_billetera_nio = Number((drv.saldo_billetera_nio - fee).toFixed(2));
        if (fee > 0) {
          state.billetera.unshift({
            movimiento_id: genId("MOV"),
            conductor_id: drv.conductor_id,
            viaje_id: ride.viaje_id,
            tipo: "DESCUENTO_COMISION",
            monto_nio: -fee,
            banco: "AUTOMATICO",
            referencia_bancaria: `COM-${ride.viaje_id}`,
            comprobante_url: "",
            estado: "APROBADO",
            admin_revisor: "SISTEMA",
            creado_en: new Date().toISOString(),
          });
        }
      }
      if (pax) pax.total_viajes += 1;
    }
    ride.estado = payload.estado;
    this.writeState(state);
    return ride;
  }

  async getRideDetail(viajeId: string) {
    const state = this.readState();
    const viaje = state.viajes.find((v) => v.viaje_id === viajeId);
    if (!viaje) throw new Error("Viaje no encontrado.");
    const ofertas = state.ofertas
      .filter((o) => o.viaje_id === viajeId && o.estado === "PENDIENTE")
      .map((o) => ({
        ...o,
        conductor: state.conductores.find((d) => d.conductor_id === o.conductor_id) || null,
        vehiculo: state.vehiculos.find((v) => v.vehiculo_id === o.vehiculo_id) || null,
      }));
    return {
      viaje,
      ofertas,
      conductor: state.conductores.find((d) => d.conductor_id === viaje.conductor_id) || null,
      vehiculo: state.vehiculos.find((v) => v.vehiculo_id === viaje.vehiculo_id) || null,
      pasajero: state.pasajeros.find((p) => p.pasajero_id === viaje.pasajero_id) || null,
    };
  }

  async getPublicTracking(token: string) {
    const state = this.readState();
    const viaje = state.viajes.find((v) => v.token_rastreo_publico === token);
    if (!viaje) throw new Error("Enlace de rastreo inválido o expirado.");
    const drv = state.conductores.find((d) => d.conductor_id === viaje.conductor_id);
    const veh = state.vehiculos.find((v) => v.vehiculo_id === viaje.vehiculo_id);
    return {
      viaje,
      conductor: drv
        ? {
            nombre_completo: drv.nombre_completo,
            calificacion_promedio: drv.calificacion_promedio,
            lat_actual: drv.lat_actual,
            lng_actual: drv.lng_actual,
            ultima_actualizacion_gps: drv.ultima_actualizacion_gps,
          }
        : null,
      vehiculo: veh
        ? { marca: veh.marca, modelo: veh.modelo, color: veh.color, placa: veh.placa, tipo: veh.tipo }
        : null,
    };
  }

  async rateRide(payload: Omit<Rating, "calificacion_id" | "creado_en">) {
    const state = this.readState();
    const item: Rating = {
      ...payload,
      calificacion_id: genId("CAL"),
      creado_en: new Date().toISOString(),
    };
    state.calificaciones.push(item);
    const matching = state.calificaciones.filter(
      (c) => c.para_rol === payload.para_rol && c.para_id === payload.para_id
    );
    const avg = Number(
      (matching.reduce((s, r) => s + r.estrellas, 0) / Math.max(1, matching.length)).toFixed(2)
    );
    if (payload.para_rol === "CONDUCTOR") {
      const drv = state.conductores.find((d) => d.conductor_id === payload.para_id);
      if (drv) drv.calificacion_promedio = avg;
    } else {
      const pax = state.pasajeros.find((p) => p.pasajero_id === payload.para_id);
      if (pax) pax.calificacion_promedio = avg;
    }
    this.writeState(state);
    return { calificacion: item, nuevo_promedio: avg };
  }

  async getRideHistory(rol: "PASAJERO" | "CONDUCTOR", usuarioId: string) {
    const state = this.readState();
    return state.viajes.filter((v) =>
      rol === "CONDUCTOR" ? v.conductor_id === usuarioId : v.pasajero_id === usuarioId
    );
  }

  async sendTripMessage(payload: Parameters<VektoRepository["sendTripMessage"]>[0]) {
    const state = this.readState();
    const msg: TripChatMessage = {
      mensaje_id: genId("MSGV"),
      viaje_id: payload.viaje_id,
      remitente_rol: payload.remitente_rol,
      remitente_id: payload.remitente_id,
      tipo: payload.tipo || "TEXTO",
      mensaje: payload.mensaje.trim(),
      leido: false,
      creado_en: new Date().toISOString(),
    };
    state.chat_viajes.push(msg);
    this.writeState(state);
    return msg;
  }

  async getTripMessages(viajeId: string) {
    return this.readState().chat_viajes.filter((m) => m.viaje_id === viajeId);
  }

  async markTripMessagesRead(viajeId: string, lectorRol: "PASAJERO" | "CONDUCTOR") {
    const state = this.readState();
    state.chat_viajes.forEach((m) => {
      if (m.viaje_id === viajeId && m.remitente_rol !== lectorRol) m.leido = true;
    });
    this.writeState(state);
  }

  async createSupportTicket(payload: Parameters<VektoRepository["createSupportTicket"]>[0]) {
    const state = this.readState();
    const now = new Date().toISOString();
    const ticket: SupportTicket = {
      ticket_id: genId("TKT"),
      viaje_id: payload.viaje_id || "",
      usuario_id: payload.usuario_id,
      rol: payload.rol,
      categoria: payload.categoria,
      prioridad:
        payload.categoria === "SOS"
          ? "CRITICA"
          : payload.categoria === "VERIFICACION_48H" || payload.categoria === "PROBLEMA_VIAJE"
          ? "ALTA"
          : "NORMAL",
      lat: payload.lat || 0,
      lng: payload.lng || 0,
      asunto: payload.asunto.trim(),
      estado: "ABIERTO",
      ultimo_mensaje_en: now,
      creado_en: now,
    };
    state.alertas_soporte.unshift(ticket);
    let primerMensaje: SupportChatMessage | null = null;
    if (payload.mensaje || payload.adjunto_base64) {
      primerMensaje = {
        mensaje_soporte_id: genId("MSGS"),
        ticket_id: ticket.ticket_id,
        usuario_id: payload.usuario_id,
        usuario_rol: payload.rol,
        remitente: "USUARIO",
        admin_nombre: "",
        mensaje: payload.mensaje?.trim() || "Adjunto enviado",
        adjunto_url: payload.adjunto_base64 || "",
        leido: false,
        creado_en: now,
      };
      state.chat_soporte.push(primerMensaje);
    }
    this.writeState(state);
    return { ticket, primer_mensaje: primerMensaje };
  }

  async sendSupportMessage(
    payload: { ticket_id: string; mensaje: string; adjunto_base64?: string },
    adminToken?: string
  ) {
    const state = this.readState();
    const ticket = state.alertas_soporte.find((t) => t.ticket_id === payload.ticket_id);
    if (!ticket) throw new Error("Ticket no encontrado.");
    const admin = this.parseAdminToken(adminToken);
    const now = new Date().toISOString();
    const msg: SupportChatMessage = {
      mensaje_soporte_id: genId("MSGS"),
      ticket_id: ticket.ticket_id,
      usuario_id: ticket.usuario_id,
      usuario_rol: ticket.rol === "SISTEMA" ? "CONDUCTOR" : ticket.rol,
      remitente: admin ? "ADMIN" : "USUARIO",
      admin_nombre: admin ? admin.nombre : "",
      mensaje: payload.mensaje.trim() || "Adjunto enviado",
      adjunto_url: payload.adjunto_base64 || "",
      leido: false,
      creado_en: now,
    };
    state.chat_soporte.push(msg);
    if (admin && ticket.estado === "ABIERTO") ticket.estado = "EN_ATENCION";
    ticket.ultimo_mensaje_en = now;
    this.writeState(state);
    return msg;
  }

  async getSupportTickets(
    filters?: { usuario_id?: string; estado?: string; categoria?: string },
    adminToken?: string
  ) {
    const state = this.readState();
    const isAdmin = Boolean(this.parseAdminToken(adminToken));
    const list = state.alertas_soporte
      .filter((t) => {
        if (!isAdmin && filters?.usuario_id) return t.usuario_id === filters.usuario_id;
        if (filters?.estado && filters.estado !== "TODOS" && t.estado !== filters.estado) return false;
        if (filters?.categoria && filters.categoria !== "TODAS" && t.categoria !== filters.categoria)
          return false;
        return true;
      })
      .map((t) => {
        const msgs = state.chat_soporte.filter((m) => m.ticket_id === t.ticket_id);
        const unread = msgs.filter(
          (m) => m.remitente === (isAdmin ? "USUARIO" : "ADMIN") && !m.leido
        ).length;
        const drv = state.conductores.find((d) => d.conductor_id === t.usuario_id);
        const pax = state.pasajeros.find((p) => p.pasajero_id === t.usuario_id);
        return {
          ...t,
          sin_leer: unread,
          ultimo_mensaje: msgs.length > 0 ? msgs[msgs.length - 1].mensaje : t.asunto,
          perfil_usuario: drv
            ? {
                nombre: drv.nombre_completo,
                telefono_ni: drv.telefono_ni,
                ciudad_id: drv.ciudad_id,
                estado_verificacion: drv.estado_verificacion,
              }
            : pax
            ? {
                nombre: `${pax.nombre} ${pax.apellido}`,
                telefono_ni: pax.telefono_ni,
                calificacion_promedio: pax.calificacion_promedio,
              }
            : null,
        };
      });

    const prioRank: Record<string, number> = { CRITICA: 0, ALTA: 1, NORMAL: 2 };
    list.sort((a, b) => {
      if (a.estado === "RESUELTO" && b.estado !== "RESUELTO") return 1;
      if (a.estado !== "RESUELTO" && b.estado === "RESUELTO") return -1;
      const pa = prioRank[a.prioridad] ?? 2;
      const pb = prioRank[b.prioridad] ?? 2;
      if (pa !== pb) return pa - pb;
      return b.ultimo_mensaje_en.localeCompare(a.ultimo_mensaje_en);
    });
    return list;
  }

  async getSupportMessages(ticketId: string, marcarLeidos = false, adminToken?: string) {
    const state = this.readState();
    const isAdmin = Boolean(this.parseAdminToken(adminToken));
    const msgs = state.chat_soporte.filter((m) => m.ticket_id === ticketId);
    if (marcarLeidos) {
      const targetSender = isAdmin ? "USUARIO" : "ADMIN";
      msgs.forEach((m) => {
        if (m.remitente === targetSender) m.leido = true;
      });
      this.writeState(state);
    }
    return msgs;
  }

  async resolveSupportTicket(ticketId: string, adminToken: string) {
    const state = this.readState();
    const ticket = state.alertas_soporte.find((t) => t.ticket_id === ticketId);
    if (!ticket) throw new Error("Ticket no encontrado.");
    ticket.estado = "RESUELTO";
    ticket.ultimo_mensaje_en = new Date().toISOString();
    this.pushLog(state, adminToken, "RESOLVER_TICKET_SOPORTE", "Alertas_SOS_Soporte", ticketId, {});
    this.writeState(state);
    return ticket;
  }

  async triggerSOSAlert(payload: Parameters<VektoRepository["triggerSOSAlert"]>[0]) {
    const res = await this.createSupportTicket({
      usuario_id: payload.usuario_id,
      rol: payload.rol,
      categoria: "SOS",
      viaje_id: payload.viaje_id,
      lat: payload.lat,
      lng: payload.lng,
      asunto: `🚨 ALERTA SOS EN VIVO — Viaje ${payload.viaje_id || "Activo"}`,
      mensaje:
        payload.mensaje ||
        `Botón SOS activado. Coordenadas GPS: ${payload.lat.toFixed(5)}, ${payload.lng.toFixed(5)}`,
    });
    const global = this.readState().config.global;
    return {
      ticket: res.ticket,
      emergencia_policia: global.telefono_policia,
      emergencia_cruz_roja: global.telefono_cruz_roja,
      whatsapp_soporte: global.whatsapp_soporte,
    };
  }

  async getWalletSummary(conductorId: string) {
    const state = this.readState();
    const drv = state.conductores.find((d) => d.conductor_id === conductorId);
    if (!drv) throw new Error("Conductor no encontrado.");
    const city = state.config.ciudades.find((c) => c.ciudad_id === drv.ciudad_id);
    const rides = state.viajes.filter((v) => v.conductor_id === conductorId && v.estado === "COMPLETADO");
    const ganancias = rides.reduce((s, r) => s + r.ganancia_neta_conductor_nio, 0);
    const ahorro = rides.reduce((s, r) => {
      if (!r.modo_lanzamiento_aplicado) return s;
      return s + (r.precio_final_nio * (city?.comision_pct_moto || 10)) / 100;
    }, 0);
    return {
      conductor_id: conductorId,
      saldo_billetera_nio: drv.saldo_billetera_nio,
      modo_lanzamiento_gratis: city ? city.modo_lanzamiento_gratis : true,
      es_conductor_fundador: drv.es_conductor_fundador,
      exento_comision_hasta: drv.exento_comision_hasta,
      saldo_minimo_requerido_nio: city?.saldo_minimo_billetera_nio || 50,
      ganancias_totales_nio: Number(ganancias.toFixed(2)),
      ahorro_comision_0_pct_nio: Number(ahorro.toFixed(2)),
      cuentas_bancarias: state.config.cuentas_bancarias.filter((b) => b.activa),
      movimientos: state.billetera.filter((m) => m.conductor_id === conductorId),
    };
  }

  async submitRechargeRequest(payload: Parameters<VektoRepository["submitRechargeRequest"]>[0]) {
    const state = this.readState();
    const mov: WalletMovement = {
      movimiento_id: genId("MOV"),
      conductor_id: payload.conductor_id,
      viaje_id: "",
      tipo: "RECARGA",
      monto_nio: payload.monto_nio,
      banco: payload.banco,
      referencia_bancaria: payload.referencia_bancaria,
      comprobante_url: payload.comprobante_base64 || "",
      estado: "PENDIENTE",
      admin_revisor: "",
      creado_en: new Date().toISOString(),
    };
    state.billetera.unshift(mov);
    this.writeState(state);
    return mov;
  }

  async approveRechargeOneClick(movimientoId: string, adminToken: string) {
    const state = this.readState();
    const mov = state.billetera.find((m) => m.movimiento_id === movimientoId);
    if (!mov || mov.estado !== "PENDIENTE") throw new Error("Recarga ya procesada.");
    const drv = state.conductores.find((d) => d.conductor_id === mov.conductor_id);
    if (!drv) throw new Error("Conductor no encontrado.");
    const admin = this.parseAdminToken(adminToken);
    drv.saldo_billetera_nio = Number((drv.saldo_billetera_nio + mov.monto_nio).toFixed(2));
    mov.estado = "APROBADO";
    mov.admin_revisor = admin?.email || "admin@vektodrive.ni";
    this.pushLog(state, adminToken, "APROBAR_RECARGA_1CLIC", "Billetera_Movimientos", movimientoId, {
      monto_nio: mov.monto_nio,
      nuevo_saldo: drv.saldo_billetera_nio,
    });
    this.writeState(state);
    return { movimiento: mov, nuevo_saldo_nio: drv.saldo_billetera_nio };
  }

  async rejectRechargeOneClick(movimientoId: string, motivo: string, adminToken: string) {
    const state = this.readState();
    const mov = state.billetera.find((m) => m.movimiento_id === movimientoId);
    if (!mov || mov.estado !== "PENDIENTE") throw new Error("Recarga ya procesada.");
    const admin = this.parseAdminToken(adminToken);
    mov.estado = "RECHAZADO";
    mov.admin_revisor = admin?.email || "admin@vektodrive.ni";
    this.pushLog(state, adminToken, "RECHAZAR_RECARGA_1CLIC", "Billetera_Movimientos", movimientoId, { motivo });
    this.writeState(state);
    return mov;
  }

  async creditBonusOneClick(
    conductorId: string,
    montoNio: number,
    referencia: string,
    adminToken: string
  ) {
    const state = this.readState();
    const drv = state.conductores.find((d) => d.conductor_id === conductorId);
    if (!drv) throw new Error("Conductor no encontrado.");
    const admin = this.parseAdminToken(adminToken);
    drv.saldo_billetera_nio = Number((drv.saldo_billetera_nio + montoNio).toFixed(2));
    const mov: WalletMovement = {
      movimiento_id: genId("MOV"),
      conductor_id: conductorId,
      viaje_id: "",
      tipo: "BONO_REFERIDO",
      monto_nio: montoNio,
      banco: "INTERNO",
      referencia_bancaria: referencia || "BONO-REFERIDO",
      comprobante_url: "",
      estado: "APROBADO",
      admin_revisor: admin?.email || "admin@vektodrive.ni",
      creado_en: new Date().toISOString(),
    };
    state.billetera.unshift(mov);
    this.pushLog(state, adminToken, "ACREDITAR_BONO_1CLIC", "Billetera_Movimientos", mov.movimiento_id, {
      conductorId,
      montoNio,
    });
    this.writeState(state);
    return { movimiento: mov, nuevo_saldo_nio: drv.saldo_billetera_nio };
  }

  async getDashboardSnapshot(_adminToken: string): Promise<DashboardSnapshot> {
    const state = this.readState();
    const onlineMoto = state.conductores.filter(
      (c) => c.online && c.estado_verificacion === "APROBADO" && (c.modalidad === "MOTO" || c.modalidad === "AMBOS")
    ).length;
    const onlineCarro = state.conductores.filter(
      (c) => c.online && c.estado_verificacion === "APROBADO" && (c.modalidad === "CARRO" || c.modalidad === "AMBOS")
    ).length;
    const viajesActivos = state.viajes.filter((v) =>
      ["BUSCANDO", "ASIGNADO", "CONDUCTOR_LLEGO", "EN_CURSO"].includes(v.estado)
    );
    const completados = state.viajes.filter((v) => v.estado === "COMPLETADO");
    const volumen = completados.reduce((s, r) => s + r.precio_final_nio, 0);
    const avgKm =
      completados.length > 0
        ? Number((completados.reduce((s, r) => s + r.distancia_km, 0) / completados.length).toFixed(2))
        : 0;
    const pendientes48h = state.conductores.filter(
      (c) => c.estado_verificacion === "EN_REVISION" || c.estado_verificacion === "CORRECCION_REQUERIDA"
    ).length;
    const sinLeer = state.chat_soporte.filter((m) => m.remitente === "USUARIO" && !m.leido).length;
    const sos = state.alertas_soporte.filter((t) => t.categoria === "SOS" && t.estado !== "RESUELTO");
    const recargasPend = state.billetera.filter((m) => m.tipo === "RECARGA" && m.estado === "PENDIENTE");

    return {
      kpis: {
        conductores_online_moto: onlineMoto,
        conductores_online_carro: onlineCarro,
        conductores_totales: state.conductores.length,
        viajes_en_curso: viajesActivos.length,
        viajes_completados: completados.length,
        distancia_promedio_km: avgKm,
        volumen_total_nio: Number(volumen.toFixed(2)),
        pendientes_sla_48h: pendientes48h,
        chats_soporte_sin_leer: sinLeer,
        alertas_sos_activas: sos.length,
        recargas_pendientes: recargasPend.length,
      },
      viajes_activos: viajesActivos,
      alertas_sos: sos,
      recargas_pendientes: recargasPend,
      conductores_en_mapa: state.conductores.filter((c) => c.online && c.estado_verificacion === "APROBADO"),
      ciudades_activas: state.config.ciudades.filter((c) => c.activa).length,
    };
  }

  async getDriverApprovalQueue(estado: string, _adminToken: string): Promise<DriverQueueItem[]> {
    const state = this.readState();
    const now = Date.now();
    const list: DriverQueueItem[] = state.conductores
      .filter((c) => !estado || estado === "TODOS" || c.estado_verificacion === estado)
      .map((c) => {
        const sentMs = new Date(c.fecha_envio_solicitud).getTime() || now;
        const limitMs = new Date(c.fecha_limite_48h).getTime() || sentMs + 48 * 3600000;
        const elapsed = Math.max(0, Number(((now - sentMs) / 3600000).toFixed(1)));
        const remaining = Number(((limitMs - now) / 3600000).toFixed(1));
        const semaforo: SlaSemaphore =
          elapsed >= 36 || remaining <= 0 ? "ROJO" : elapsed >= 24 ? "AMARILLO" : "VERDE";
        return {
          ...c,
          vehiculos: state.vehiculos.filter((v) => v.conductor_id === c.conductor_id),
          sla_horas_transcurridas: elapsed,
          sla_horas_restantes: Math.max(0, remaining),
          sla_vencido: remaining <= 0 && c.estado_verificacion === "EN_REVISION",
          sla_semaforo: semaforo,
        };
      });

    list.sort((a, b) => {
      const ap = a.estado_verificacion === "EN_REVISION" ? 0 : 1;
      const bp = b.estado_verificacion === "EN_REVISION" ? 0 : 1;
      if (ap !== bp) return ap - bp;
      return a.sla_horas_restantes - b.sla_horas_restantes;
    });
    return list;
  }

  private renderTpl(state: SandboxDatabaseState, tipo: string, vars: Record<string, string>) {
    const tpl = state.config.plantillas.find((p) => p.tipo === tipo && p.activo);
    return interpolateTemplate(tpl?.contenido_con_variables || "", vars);
  }

  private notifyDriverChat(state: SandboxDatabaseState, conductorId: string, adminName: string, asunto: string, msg: string) {
    const now = new Date().toISOString();
    let ticket = state.alertas_soporte.find(
      (t) => t.usuario_id === conductorId && t.categoria === "VERIFICACION_48H"
    );
    if (!ticket) {
      ticket = {
        ticket_id: genId("TKT"),
        viaje_id: "",
        usuario_id: conductorId,
        rol: "CONDUCTOR",
        categoria: "VERIFICACION_48H",
        prioridad: "NORMAL",
        lat: 0,
        lng: 0,
        asunto,
        estado: "EN_ATENCION",
        ultimo_mensaje_en: now,
        creado_en: now,
      };
      state.alertas_soporte.unshift(ticket);
    } else {
      ticket.ultimo_mensaje_en = now;
      ticket.estado = "EN_ATENCION";
    }
    state.chat_soporte.push({
      mensaje_soporte_id: genId("MSGS"),
      ticket_id: ticket.ticket_id,
      usuario_id: conductorId,
      usuario_rol: "CONDUCTOR",
      remitente: "ADMIN",
      admin_nombre: adminName,
      mensaje: msg,
      adjunto_url: "",
      leido: false,
      creado_en: now,
    });
  }

  async approveDriverOneClick(conductorId: string, adminToken: string) {
    const state = this.readState();
    const drv = state.conductores.find((c) => c.conductor_id === conductorId);
    if (!drv) throw new Error("Conductor no encontrado.");
    const admin = this.parseAdminToken(adminToken);
    drv.estado_verificacion = "APROBADO";
    drv.documentos_rechazados = [];
    drv.es_conductor_fundador = true;
    drv.motivo_decision = "Aprobado en 1 clic (<48h)";
    drv.revisado_por = admin?.email || "admin@vektodrive.ni";
    drv.fecha_decision = new Date().toISOString();

    const msg = this.renderTpl(state, "WHATSAPP_APROBADO", {
      nombre: drv.nombre_completo,
      modalidad: drv.modalidad,
      app_nombre: state.config.global.app_nombre,
      ciudad: drv.ciudad_id,
    });
    this.notifyDriverChat(state, conductorId, admin?.nombre || "Admin", "Cuenta Aprobada", msg);
    this.pushLog(state, adminToken, "APROBAR_CONDUCTOR_1CLIC", "Conductores", conductorId, { fundador: true });
    this.writeState(state);
    return { conductor: drv, mensaje_notificacion: msg, whatsapp_url: buildWhatsAppUrl(drv.telefono_ni, msg) };
  }

  async requestDriverCorrectionOneClick(
    conductorId: string,
    documentosRechazados: string[],
    motivo: string,
    adminToken: string
  ) {
    const state = this.readState();
    const drv = state.conductores.find((c) => c.conductor_id === conductorId);
    if (!drv) throw new Error("Conductor no encontrado.");
    const admin = this.parseAdminToken(adminToken);
    drv.estado_verificacion = "CORRECCION_REQUERIDA";
    drv.documentos_rechazados = documentosRechazados;
    drv.motivo_decision = motivo;
    drv.revisado_por = admin?.email || "admin@vektodrive.ni";
    drv.fecha_decision = new Date().toISOString();
    drv.online = false;

    const msg = this.renderTpl(state, "WHATSAPP_CORRECCION", {
      nombre: drv.nombre_completo,
      app_nombre: state.config.global.app_nombre,
      documentos: documentosRechazados.join(", "),
      motivo,
    });
    this.notifyDriverChat(state, conductorId, admin?.nombre || "Admin", "Corrección de documentos", msg);
    this.pushLog(state, adminToken, "PEDIR_CORRECCION_1CLIC", "Conductores", conductorId, {
      documentosRechazados,
      motivo,
    });
    this.writeState(state);
    return { conductor: drv, mensaje_notificacion: msg, whatsapp_url: buildWhatsAppUrl(drv.telefono_ni, msg) };
  }

  async rejectDriverOneClick(conductorId: string, motivo: string, adminToken: string) {
    const state = this.readState();
    const drv = state.conductores.find((c) => c.conductor_id === conductorId);
    if (!drv) throw new Error("Conductor no encontrado.");
    const admin = this.parseAdminToken(adminToken);
    drv.estado_verificacion = "RECHAZADO";
    drv.motivo_decision = motivo;
    drv.revisado_por = admin?.email || "admin@vektodrive.ni";
    drv.fecha_decision = new Date().toISOString();
    drv.online = false;

    const msg = this.renderTpl(state, "WHATSAPP_RECHAZADO", {
      nombre: drv.nombre_completo,
      app_nombre: state.config.global.app_nombre,
      motivo,
    });
    this.notifyDriverChat(state, conductorId, admin?.nombre || "Admin", "Resultado de solicitud", msg);
    this.pushLog(state, adminToken, "RECHAZAR_CONDUCTOR_1CLIC", "Conductores", conductorId, { motivo });
    this.writeState(state);
    return { conductor: drv, mensaje_notificacion: msg, whatsapp_url: buildWhatsAppUrl(drv.telefono_ni, msg) };
  }

  async manageDriverStatusOneClick(
    conductorId: string,
    accion: "SUSPENDER" | "REACTIVAR" | "EXONERAR_COMISION",
    adminToken: string,
    extra?: { motivo?: string; dias_exoneracion?: number }
  ) {
    const state = this.readState();
    const drv = state.conductores.find((c) => c.conductor_id === conductorId);
    if (!drv) throw new Error("Conductor no encontrado.");
    if (accion === "SUSPENDER") {
      drv.estado_verificacion = "SUSPENDIDO";
      drv.online = false;
      drv.motivo_decision = extra?.motivo || "Suspendido desde Admin";
    } else if (accion === "REACTIVAR") {
      drv.estado_verificacion = "APROBADO";
      drv.motivo_decision = extra?.motivo || "Reactivado en 1 clic";
    } else if (accion === "EXONERAR_COMISION") {
      const days = extra?.dias_exoneracion || 30;
      drv.exento_comision_hasta = new Date(Date.now() + days * 24 * 3600000).toISOString();
    }
    this.pushLog(state, adminToken, `GESTION_CONDUCTOR_${accion}`, "Conductores", conductorId, extra || {});
    this.writeState(state);
    return drv;
  }

  async exportSheetCsv(sheetName: string, adminToken: string) {
    const state = this.readState();
    const map: Record<string, unknown[]> = {
      Config_Ciudades: state.config.ciudades,
      Conductores: state.conductores,
      Vehiculos: state.vehiculos,
      Viajes: state.viajes,
      Pasajeros: state.pasajeros,
      Alertas_SOS_Soporte: state.alertas_soporte,
      Billetera_Movimientos: state.billetera,
      Cupones_Referidos: state.cupones,
      Admins_Logs: state.admins_logs,
    };
    const rows = (map[sheetName] || state.viajes) as Array<Record<string, unknown>>;
    const headers = rows.length > 0 ? Object.keys(rows[0]) : ["sin_datos"];
    const lines = [
      headers.join(","),
      ...rows.map((r) =>
        headers.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(",")
      ),
    ];
    this.pushLog(state, adminToken, "EXPORTAR_CSV", sheetName, sheetName, { filas: rows.length });
    this.writeState(state);
    return {
      sheet_name: sheetName,
      filename: `${sheetName}_${new Date().toISOString().slice(0, 10)}.csv`,
      csv: lines.join("\n"),
    };
  }

  async backupSpreadsheetToDrive(adminToken: string) {
    const state = this.readState();
    const id = genId("BKP");
    const name = `Backup_VektoDrive_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "_")}`;
    this.pushLog(state, adminToken, "BACKUP_GOOGLE_DRIVE_1CLIC", "SPREADSHEET", id, { name });
    this.writeState(state);
    return {
      backup_id: id,
      backup_name: name,
      backup_url: `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(state, null, 2))}`,
      creado_en: new Date().toISOString(),
    };
  }

  async getCouponsAndLogs(_adminToken: string) {
    const state = this.readState();
    return {
      cupones: state.cupones,
      recargas: state.billetera,
      logs: state.admins_logs.slice(0, 80),
    };
  }

  async upsertCoupon(cupon: Coupon, adminToken: string) {
    const state = this.readState();
    const item: Coupon = {
      ...cupon,
      cupon_id: cupon.cupon_id || genId("CUP"),
      codigo: cupon.codigo.trim().toUpperCase(),
      creado_en: cupon.creado_en || new Date().toISOString(),
    };
    const idx = state.cupones.findIndex((c) => c.cupon_id === item.cupon_id);
    if (idx >= 0) state.cupones[idx] = item;
    else state.cupones.unshift(item);
    this.pushLog(state, adminToken, "UPSERT_CUPON", "Cupones_Referidos", item.cupon_id, item);
    this.writeState(state);
    return item;
  }

  async getUsersDirectory(adminToken: string) {
    const state = this.readState();
    const res = executeVektoAction(state, "getUsersDirectory", {}, adminToken);
    return res.data as { pasajeros: Passenger[]; conductores: Array<Driver & { vehiculos: Vehicle[] }> };
  }

  async adminCreatePassenger(
    payload: {
      telefono_ni: string;
      nombre: string;
      apellido: string;
      password: string;
      correo?: string;
      cedula_numero?: string;
    },
    adminToken: string
  ) {
    const state = this.readState();
    const res = executeVektoAction(state, "adminCreatePassenger", payload, adminToken);
    this.writeState(state);
    return res.data as { pasajero: Passenger; whatsapp_url: string };
  }

  async adminCreateDriver(
    payload: {
      telefono_ni: string;
      nombre_completo: string;
      password: string;
      ciudad_id: string;
      modalidad: Driver["modalidad"];
      cedula_numero?: string;
      licencia_numero?: string;
      aprobar_inmediato?: boolean;
      vehiculo?: Partial<Vehicle>;
    },
    adminToken: string
  ) {
    const state = this.readState();
    const res = executeVektoAction(state, "adminCreateDriver", payload, adminToken);
    this.writeState(state);
    return res.data as { conductor: Driver; vehiculo: Vehicle; whatsapp_url: string };
  }

  async adminResetUserPassword(
    payload: { rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string; nueva_password: string },
    adminToken: string
  ) {
    const state = this.readState();
    const res = executeVektoAction(state, "adminResetUserPassword", payload, adminToken);
    this.writeState(state);
    return res.data as { ok: boolean; rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string; whatsapp_url: string };
  }

  async adminUpdatePassenger(payload: Partial<Passenger> & { pasajero_id: string }, adminToken: string) {
    const state = this.readState();
    const res = executeVektoAction(state, "adminUpdatePassenger", payload, adminToken);
    this.writeState(state);
    return res.data as Passenger;
  }

  async adminUpdateDriverAndVehicle(
    payload: Partial<Driver> & { conductor_id: string; vehiculo?: Partial<Vehicle> },
    adminToken: string
  ) {
    const state = this.readState();
    const res = executeVektoAction(state, "adminUpdateDriverAndVehicle", payload, adminToken);
    this.writeState(state);
    return res.data as { conductor: Driver; vehiculo: Vehicle | null };
  }

  async adminToggleBlockUser(
    payload: { rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string; bloquear: boolean },
    adminToken: string
  ) {
    const state = this.readState();
    const res = executeVektoAction(state, "adminToggleBlockUser", payload, adminToken);
    this.writeState(state);
    return res.data as Passenger | Driver;
  }

  async adminDeleteUser(
    payload: { rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string },
    adminToken: string
  ) {
    const state = this.readState();
    const res = executeVektoAction(state, "adminDeleteUser", payload, adminToken);
    this.writeState(state);
    return res.data as { ok: boolean; rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string };
  }

  async adminUpdateWalletMovement(
    payload: Partial<WalletMovement> & { movimiento_id: string },
    adminToken: string
  ) {
    const state = this.readState();
    const res = executeVektoAction(state, "adminUpdateWalletMovement", payload, adminToken);
    this.writeState(state);
    return res.data as WalletMovement;
  }

  async adminDeleteWalletMovement(movimientoId: string, adminToken: string) {
    const state = this.readState();
    const res = executeVektoAction(
      state,
      "adminDeleteWalletMovement",
      { movimiento_id: movimientoId },
      adminToken
    );
    this.writeState(state);
    return res.data as { ok: boolean; movimiento_id: string };
  }

  async adminDeleteCoupon(cuponId: string, adminToken: string) {
    const state = this.readState();
    const res = executeVektoAction(state, "adminDeleteCoupon", { cupon_id: cuponId }, adminToken);
    this.writeState(state);
    return res.data as { ok: boolean; cupon_id: string };
  }

  async logoutUserSession(payload: {
    rol: "PASAJERO" | "CONDUCTOR";
    usuario_id: string;
    session_id?: string;
  }) {
    const state = this.readState();
    const res = executeVektoAction(state, "logoutUserSession", payload);
    this.writeState(state);
    return res.data as { ok: boolean };
  }

  async getPassengerLiveBundle(payload: {
    pasajero_id: string;
    session_id?: string;
    active_ride_id?: string;
  }) {
    const state = this.readState();
    const res = executeVektoAction(state, "getPassengerLiveBundle", payload);
    return res.data as Awaited<ReturnType<VektoRepository["getPassengerLiveBundle"]>>;
  }

  async getDriverLiveBundle(payload: { conductor_id: string; session_id?: string }) {
    const state = this.readState();
    const res = executeVektoAction(state, "getDriverLiveBundle", payload);
    return res.data as Awaited<ReturnType<VektoRepository["getDriverLiveBundle"]>>;
  }

  async addDriverExpense(payload: {
    conductor_id: string;
    categoria: DriverExpense["categoria"];
    descripcion: string;
    monto_nio: number;
  }) {
    const state = this.readState();
    const res = executeVektoAction(state, "addDriverExpense", payload);
    this.writeState(state);
    return res.data as DriverExpense;
  }

  async deleteDriverExpense(gastoId: string, conductorId: string) {
    const state = this.readState();
    const res = executeVektoAction(state, "deleteDriverExpense", {
      gasto_id: gastoId,
      conductor_id: conductorId,
    });
    this.writeState(state);
    return res.data as { ok: boolean };
  }

  async uploadDriverPoliceRecord(payload: {
    conductor_id: string;
    record_policia_url: string;
    record_emision?: string;
    record_vencimiento?: string;
  }) {
    const state = this.readState();
    const res = executeVektoAction(state, "uploadDriverPoliceRecord", payload);
    this.writeState(state);
    return res.data as Driver;
  }

  async markNotificationsRead(usuarioId: string) {
    const state = this.readState();
    const res = executeVektoAction(state, "markNotificationsRead", { usuario_id: usuarioId });
    this.writeState(state);
    return res.data as { ok: boolean };
  }

  async adminGetNotifications(adminToken: string) {
    const state = this.readState();
    const res = executeVektoAction(state, "adminGetNotifications", {}, adminToken);
    return res.data as AppNotification[];
  }

  async adminSendNotification(
    payload: {
      destinatario_rol: AppNotification["destinatario_rol"];
      destinatario_id?: string;
      titulo: string;
      mensaje: string;
      tipo?: AppNotification["tipo"];
    },
    adminToken: string
  ) {
    const state = this.readState();
    const res = executeVektoAction(state, "adminSendNotification", payload, adminToken);
    this.writeState(state);
    return res.data as AppNotification;
  }
}

// ============================================================================
// IMPLEMENTACIÓN 2: GOOGLE APPS SCRIPT REST REPOSITORY (Producción Piloto)
// ============================================================================

class GasApiRepository implements VektoRepository {
  public readonly mode: "CLOUD" | "GAS";
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(baseUrl: string, apiKey = "", mode: "CLOUD" | "GAS" = "GAS") {
    this.baseUrl = baseUrl;
    this.apiKey = apiKey;
    this.mode = mode;
  }

  private async post<T>(action: string, payload: unknown = {}, token = ""): Promise<T> {
    const res = await fetch(this.baseUrl, {
      method: "POST",
      headers: {
        "Content-Type": this.mode === "CLOUD" ? "application/json" : "text/plain;charset=utf-8",
      },
      cache: "no-store",
      body: JSON.stringify({ action, payload, token, apiKey: this.apiKey }),
    });
    if (!res.ok) {
      let errDetail = `Error de conexión (${res.status}).`;
      try {
        const errJson = (await res.json()) as { error?: string };
        if (errJson.error) errDetail = errJson.error;
      } catch {
        // ignore
      }
      throw new Error(errDetail);
    }
    const json = (await res.json()) as ApiResponse<T>;
    if (!json.ok) {
      throw new Error(json.error || `Error en acción ${action}`);
    }
    return json.data as T;
  }

  getAppConfig() {
    return this.post<AppConfigBundle>("getAppConfig");
  }
  updateGlobalConfig(updates: Partial<GlobalConfig>, adminToken: string) {
    return this.post<AppConfigBundle>("updateGlobalConfig", { updates }, adminToken);
  }
  upsertCityConfig(city: CityConfig, adminToken: string) {
    return this.post<CityConfig>("upsertCityConfig", { ciudad: city }, adminToken);
  }
  toggleLaunchMode(modoLanzamientoGratis: boolean, ciudadId: string | "TODAS", adminToken: string) {
    return this.post<{ ciudad_id: string; modo_lanzamiento_gratis: boolean; mensaje: string }>(
      "toggleLaunchMode",
      { modo_lanzamiento_gratis: modoLanzamientoGratis, ciudad_id: ciudadId },
      adminToken
    );
  }
  upsertTemplate(tpl: TemplateItem, adminToken: string) {
    return this.post<TemplateItem>("upsertTemplate", { plantilla: tpl }, adminToken);
  }
  upsertDocRequirement(doc: DocRequirement, adminToken: string) {
    return this.post<DocRequirement>("upsertDocRequirement", { requisito: doc }, adminToken);
  }
  upsertBankAccount(acc: BankAccount, adminToken: string) {
    return this.post<BankAccount>("upsertBankAccount", { cuenta: acc }, adminToken);
  }
  uploadBrandingAsset(clave: "logo_url" | "favicon_url" | "splash_url", base64: string, adminToken: string) {
    return this.post<{ clave: string; url: string }>(
      "uploadBrandingAsset",
      { clave, base64 },
      adminToken
    );
  }
  loginAdmin(email: string, password: string) {
    return this.post<AdminSession>("loginAdmin", { email, password });
  }
  requestPassengerOtp(telefonoNi: string) {
    return this.post<{ telefono_ni: string; otp_sandbox: string }>("requestPassengerOtp", {
      telefono_ni: telefonoNi,
    });
  }
  authPassenger(payload: Parameters<VektoRepository["authPassenger"]>[0]) {
    return this.post<{ token: string; pasajero: Passenger; es_nuevo: boolean }>("authPassenger", payload);
  }
  updatePassengerProfile(pasajeroId: string, patch: Partial<Passenger> & { foto_base64?: string }) {
    return this.post<Passenger>("updatePassengerProfile", { pasajero_id: pasajeroId, ...patch });
  }
  loginDriver(telefonoNi: string, password: string) {
    return this.post<{ token: string; conductor: Driver; vehiculos: Vehicle[] }>("loginDriver", {
      telefono_ni: telefonoNi,
      password,
    });
  }
  submitDriverApplication(payload: Parameters<VektoRepository["submitDriverApplication"]>[0]) {
    return this.post<{ token: string; conductor: Driver; vehiculo: Vehicle; sla_limite_48h: string }>(
      "submitDriverApplication",
      payload
    );
  }
  resubmitObservedDocuments(conductorId: string, documentos: Record<string, string>) {
    return this.post<{ conductor: Driver; mensaje: string }>("resubmitObservedDocuments", {
      conductor_id: conductorId,
      documentos,
    });
  }
  getDriverStatus(conductorId: string) {
    return this.post<{ conductor: Driver; vehiculos: Vehicle[]; horas_restantes_sla: number }>(
      "getDriverStatus",
      { conductor_id: conductorId }
    );
  }
  toggleDriverOnline(conductorId: string, online: boolean, lat?: number, lng?: number) {
    return this.post<Driver>("toggleDriverOnline", {
      conductor_id: conductorId,
      online,
      lat_actual: lat,
      lng_actual: lng,
    });
  }
  updateDriverNavPreference(conductorId: string, pref: NavAppPreference) {
    return this.post<Driver>("updateDriverNavPreference", {
      conductor_id: conductorId,
      app_navegacion_preferida: pref,
    });
  }
  createRide(payload: Parameters<VektoRepository["createRide"]>[0]) {
    return this.post<Ride>("createRide", payload);
  }
  updatePassengerOffer(viajeId: string, nuevaOferta: number) {
    return this.post<Ride>("updatePassengerOffer", {
      viaje_id: viajeId,
      oferta_pasajero_nio: nuevaOferta,
    });
  }
  getAvailableRidesForDriver(conductorId: string) {
    return this.post<ReturnType<VektoRepository["getAvailableRidesForDriver"]> extends Promise<infer R> ? R : never>(
      "getAvailableRidesForDriver",
      { conductor_id: conductorId }
    );
  }
  submitOffer(payload: Parameters<VektoRepository["submitOffer"]>[0]) {
    return this.post<RideOffer>("submitOffer", payload);
  }
  acceptOffer(ofertaId: string) {
    return this.post<Ride>("acceptOffer", { oferta_id: ofertaId });
  }
  cancelOffer(ofertaId: string, conductorId: string) {
    return this.post<RideOffer>("cancelOffer", { oferta_id: ofertaId, conductor_id: conductorId });
  }
  rejectOffer(ofertaId: string) {
    return this.post<RideOffer>("rejectOffer", { oferta_id: ofertaId });
  }
  getDriverPendingOffers(conductorId: string) {
    return this.post<RideOffer[]>("getDriverPendingOffers", { conductor_id: conductorId });
  }
  cancelRide(payload: {
    viaje_id: string;
    actor_rol: "PASAJERO" | "CONDUCTOR";
    actor_id: string;
    motivo: string;
    reabrir_para_otros?: boolean;
  }) {
    return this.post<Ride>("cancelRide", payload);
  }
  updateRideStatus(payload: Parameters<VektoRepository["updateRideStatus"]>[0]) {
    return this.post<Ride>("updateRideStatus", payload);
  }
  getRideDetail(viajeId: string) {
    return this.post<ReturnType<VektoRepository["getRideDetail"]> extends Promise<infer R> ? R : never>(
      "getRideDetail",
      { viaje_id: viajeId }
    );
  }
  getPublicTracking(token: string) {
    return this.post<ReturnType<VektoRepository["getPublicTracking"]> extends Promise<infer R> ? R : never>(
      "getPublicTracking",
      { token }
    );
  }
  rateRide(payload: Omit<Rating, "calificacion_id" | "creado_en">) {
    return this.post<{ calificacion: Rating; nuevo_promedio: number }>("rateRide", payload);
  }
  getRideHistory(rol: "PASAJERO" | "CONDUCTOR", usuarioId: string) {
    return this.post<Ride[]>("getRideHistory", { rol, usuario_id: usuarioId });
  }
  sendTripMessage(payload: Parameters<VektoRepository["sendTripMessage"]>[0]) {
    return this.post<TripChatMessage>("sendTripMessage", payload);
  }
  getTripMessages(viajeId: string) {
    return this.post<TripChatMessage[]>("getTripMessages", { viaje_id: viajeId });
  }
  async markTripMessagesRead(viajeId: string, lectorRol: "PASAJERO" | "CONDUCTOR") {
    await this.post("markTripMessagesRead", { viaje_id: viajeId, lector_rol: lectorRol });
  }
  createSupportTicket(payload: Parameters<VektoRepository["createSupportTicket"]>[0]) {
    return this.post<{ ticket: SupportTicket; primer_mensaje: SupportChatMessage | null }>(
      "createSupportTicket",
      payload
    );
  }
  sendSupportMessage(
    payload: { ticket_id: string; mensaje: string; adjunto_base64?: string },
    adminToken?: string
  ) {
    return this.post<SupportChatMessage>("sendSupportMessage", payload, adminToken);
  }
  getSupportTickets(
    filters?: { usuario_id?: string; estado?: string; categoria?: string },
    adminToken?: string
  ) {
    return this.post<SupportTicket[]>("getSupportTickets", filters || {}, adminToken);
  }
  getSupportMessages(ticketId: string, marcarLeidos = false, adminToken?: string) {
    return this.post<SupportChatMessage[]>(
      "getSupportMessages",
      { ticket_id: ticketId, marcar_leidos: marcarLeidos },
      adminToken
    );
  }
  resolveSupportTicket(ticketId: string, adminToken: string) {
    return this.post<SupportTicket>("resolveSupportTicket", { ticket_id: ticketId }, adminToken);
  }
  triggerSOSAlert(payload: Parameters<VektoRepository["triggerSOSAlert"]>[0]) {
    return this.post<ReturnType<VektoRepository["triggerSOSAlert"]> extends Promise<infer R> ? R : never>(
      "triggerSOSAlert",
      payload
    );
  }
  getWalletSummary(conductorId: string) {
    return this.post<ReturnType<VektoRepository["getWalletSummary"]> extends Promise<infer R> ? R : never>(
      "getWalletSummary",
      { conductor_id: conductorId }
    );
  }
  submitRechargeRequest(payload: Parameters<VektoRepository["submitRechargeRequest"]>[0]) {
    return this.post<WalletMovement>("submitRechargeRequest", payload);
  }
  approveRechargeOneClick(movimientoId: string, adminToken: string) {
    return this.post<{ movimiento: WalletMovement; nuevo_saldo_nio: number }>(
      "approveRechargeOneClick",
      { movimiento_id: movimientoId },
      adminToken
    );
  }
  rejectRechargeOneClick(movimientoId: string, motivo: string, adminToken: string) {
    return this.post<WalletMovement>(
      "rejectRechargeOneClick",
      { movimiento_id: movimientoId, motivo },
      adminToken
    );
  }
  creditBonusOneClick(conductorId: string, montoNio: number, referencia: string, adminToken: string) {
    return this.post<{ movimiento: WalletMovement; nuevo_saldo_nio: number }>(
      "creditBonusOneClick",
      { conductor_id: conductorId, monto_nio: montoNio, referencia },
      adminToken
    );
  }
  getDashboardSnapshot(adminToken: string) {
    return this.post<DashboardSnapshot>("getDashboardSnapshot", {}, adminToken);
  }
  getDriverApprovalQueue(estado: string, adminToken: string) {
    return this.post<DriverQueueItem[]>("getDriverApprovalQueue", { estado }, adminToken);
  }
  approveDriverOneClick(conductorId: string, adminToken: string) {
    return this.post<{ conductor: Driver; mensaje_notificacion: string; whatsapp_url: string }>(
      "approveDriverOneClick",
      { conductor_id: conductorId },
      adminToken
    );
  }
  requestDriverCorrectionOneClick(
    conductorId: string,
    documentosRechazados: string[],
    motivo: string,
    adminToken: string
  ) {
    return this.post<{ conductor: Driver; mensaje_notificacion: string; whatsapp_url: string }>(
      "requestDriverCorrectionOneClick",
      { conductor_id: conductorId, documentos_rechazados: documentosRechazados, motivo },
      adminToken
    );
  }
  rejectDriverOneClick(conductorId: string, motivo: string, adminToken: string) {
    return this.post<{ conductor: Driver; mensaje_notificacion: string; whatsapp_url: string }>(
      "rejectDriverOneClick",
      { conductor_id: conductorId, motivo },
      adminToken
    );
  }
  manageDriverStatusOneClick(
    conductorId: string,
    accion: "SUSPENDER" | "REACTIVAR" | "EXONERAR_COMISION",
    adminToken: string,
    extra?: { motivo?: string; dias_exoneracion?: number }
  ) {
    return this.post<Driver>(
      "manageDriverStatusOneClick",
      { conductor_id: conductorId, accion, ...extra },
      adminToken
    );
  }
  exportSheetCsv(sheetName: string, adminToken: string) {
    return this.post<{ sheet_name: string; filename: string; csv: string }>(
      "exportSheetCsv",
      { sheet_name: sheetName },
      adminToken
    );
  }
  backupSpreadsheetToDrive(adminToken: string) {
    return this.post<{ backup_id: string; backup_name: string; backup_url: string; creado_en: string }>(
      "backupSpreadsheetToDrive",
      {},
      adminToken
    );
  }
  getCouponsAndLogs(adminToken: string) {
    return this.post<{ cupones: Coupon[]; recargas: WalletMovement[]; logs: AdminLog[] }>(
      "getCouponsAndLogs",
      {},
      adminToken
    );
  }
  upsertCoupon(cupon: Coupon, adminToken: string) {
    return this.post<Coupon>("upsertCoupon", { cupon }, adminToken);
  }
  getUsersDirectory(adminToken: string) {
    return this.post<{ pasajeros: Passenger[]; conductores: Array<Driver & { vehiculos: Vehicle[] }> }>(
      "getUsersDirectory",
      {},
      adminToken
    );
  }
  adminCreatePassenger(
    payload: {
      telefono_ni: string;
      nombre: string;
      apellido: string;
      password: string;
      correo?: string;
      cedula_numero?: string;
    },
    adminToken: string
  ) {
    return this.post<{ pasajero: Passenger; whatsapp_url: string }>(
      "adminCreatePassenger",
      payload,
      adminToken
    );
  }
  adminCreateDriver(
    payload: {
      telefono_ni: string;
      nombre_completo: string;
      password: string;
      ciudad_id: string;
      modalidad: Driver["modalidad"];
      cedula_numero?: string;
      licencia_numero?: string;
      aprobar_inmediato?: boolean;
      vehiculo?: Partial<Vehicle>;
    },
    adminToken: string
  ) {
    return this.post<{ conductor: Driver; vehiculo: Vehicle; whatsapp_url: string }>(
      "adminCreateDriver",
      payload,
      adminToken
    );
  }
  adminResetUserPassword(
    payload: { rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string; nueva_password: string },
    adminToken: string
  ) {
    return this.post<{ ok: boolean; rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string; whatsapp_url: string }>(
      "adminResetUserPassword",
      payload,
      adminToken
    );
  }
  adminUpdatePassenger(payload: Partial<Passenger> & { pasajero_id: string }, adminToken: string) {
    return this.post<Passenger>("adminUpdatePassenger", payload, adminToken);
  }
  adminUpdateDriverAndVehicle(
    payload: Partial<Driver> & { conductor_id: string; vehiculo?: Partial<Vehicle> },
    adminToken: string
  ) {
    return this.post<{ conductor: Driver; vehiculo: Vehicle | null }>(
      "adminUpdateDriverAndVehicle",
      payload,
      adminToken
    );
  }
  adminToggleBlockUser(
    payload: { rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string; bloquear: boolean },
    adminToken: string
  ) {
    return this.post<Passenger | Driver>("adminToggleBlockUser", payload, adminToken);
  }
  adminDeleteUser(
    payload: { rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string },
    adminToken: string
  ) {
    return this.post<{ ok: boolean; rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string }>(
      "adminDeleteUser",
      payload,
      adminToken
    );
  }
  adminUpdateWalletMovement(
    payload: Partial<WalletMovement> & { movimiento_id: string },
    adminToken: string
  ) {
    return this.post<WalletMovement>("adminUpdateWalletMovement", payload, adminToken);
  }
  adminDeleteWalletMovement(movimientoId: string, adminToken: string) {
    return this.post<{ ok: boolean; movimiento_id: string }>(
      "adminDeleteWalletMovement",
      { movimiento_id: movimientoId },
      adminToken
    );
  }
  adminDeleteCoupon(cuponId: string, adminToken: string) {
    return this.post<{ ok: boolean; cupon_id: string }>(
      "adminDeleteCoupon",
      { cupon_id: cuponId },
      adminToken
    );
  }
  logoutUserSession(payload: {
    rol: "PASAJERO" | "CONDUCTOR";
    usuario_id: string;
    session_id?: string;
  }) {
    return this.post<{ ok: boolean }>("logoutUserSession", payload);
  }
  getPassengerLiveBundle(payload: {
    pasajero_id: string;
    session_id?: string;
    active_ride_id?: string;
  }) {
    return this.post<Awaited<ReturnType<VektoRepository["getPassengerLiveBundle"]>>>(
      "getPassengerLiveBundle",
      payload
    );
  }
  getDriverLiveBundle(payload: { conductor_id: string; session_id?: string }) {
    return this.post<Awaited<ReturnType<VektoRepository["getDriverLiveBundle"]>>>(
      "getDriverLiveBundle",
      payload
    );
  }
  addDriverExpense(payload: {
    conductor_id: string;
    categoria: DriverExpense["categoria"];
    descripcion: string;
    monto_nio: number;
  }) {
    return this.post<DriverExpense>("addDriverExpense", payload);
  }
  deleteDriverExpense(gastoId: string, conductorId: string) {
    return this.post<{ ok: boolean }>("deleteDriverExpense", {
      gasto_id: gastoId,
      conductor_id: conductorId,
    });
  }
  uploadDriverPoliceRecord(payload: {
    conductor_id: string;
    record_policia_url: string;
    record_emision?: string;
    record_vencimiento?: string;
  }) {
    return this.post<Driver>("uploadDriverPoliceRecord", payload);
  }
  markNotificationsRead(usuarioId: string) {
    return this.post<{ ok: boolean }>("markNotificationsRead", { usuario_id: usuarioId });
  }
  adminGetNotifications(adminToken: string) {
    return this.post<AppNotification[]>("adminGetNotifications", {}, adminToken);
  }
  adminSendNotification(
    payload: {
      destinatario_rol: AppNotification["destinatario_rol"];
      destinatario_id?: string;
      titulo: string;
      mensaje: string;
      tipo?: AppNotification["tipo"];
    },
    adminToken: string
  ) {
    return this.post<AppNotification>("adminSendNotification", payload, adminToken);
  }
}

let cachedRepo: VektoRepository | null = null;

export function getVektoRepository(): VektoRepository {
  if (cachedRepo) return cachedRepo;
  const gasUrl =
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_GAS_API_URL || "" : "";
  const forceSandbox =
    typeof process !== "undefined" && process.env.NEXT_PUBLIC_FORCE_SANDBOX === "true";
  const apiKey =
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_API_KEY || "" : "";

  if (forceSandbox) {
    cachedRepo = new SandboxRepository();
    return cachedRepo;
  }
  if (gasUrl) {
    cachedRepo = new GasApiRepository(gasUrl, apiKey, "GAS");
    return cachedRepo;
  }
  if (typeof window !== "undefined") {
    // En producción web: usa SIEMPRE el backend real persistente en la nube (/api/vekto)
    const cloudBase =
      (typeof process !== "undefined" && process.env.NEXT_PUBLIC_CLOUD_API_URL) || "/api/vekto";
    cachedRepo = new GasApiRepository(cloudBase, apiKey, "CLOUD");
    return cachedRepo;
  }
  cachedRepo = new SandboxRepository();
  return cachedRepo;
}

export function subscribeSandboxSync(onUpdate: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) onUpdate();
  };
  window.addEventListener("storage", onStorage);

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    channel.onmessage = () => onUpdate();
  }

  return () => {
    window.removeEventListener("storage", onStorage);
    if (channel) channel.close();
  };
}
