// ============================================================================
// VEKTO DRIVE NICARAGUA — MOTOR DE NEGOCIO UNIFICADO (packages/shared)
// Ejecutado en servidor (/api/vekto + Private Vercel Blob) para sincronización
// real en tiempo real entre Android, iOS, Tablets y PCs.
// ============================================================================

import { calculateFareEstimate, haversineKm } from "./fareEngine.js";
import { buildWhatsAppUrl, interpolateTemplate } from "./navigation.js";
import type { SandboxDatabaseState } from "./seedData.js";
import { stateToSheetsBackupBundle } from "./sheetsBackup.js";
import type {
  AdminRole,
  AdminSession,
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

const ADMIN_ACCOUNTS: Array<{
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

function genId(prefix: string): string {
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

function hashUserPassword(raw: string): string {
  const clean = `VEKTO_NI_SALT_2026:${String(raw || "").trim()}`;
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `VKH_${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).toUpperCase()}`;
}

function setUserPassword(
  state: SandboxDatabaseState,
  role: "PASAJERO" | "CONDUCTOR",
  id: string,
  plainPassword: string
) {
  if (!state.user_credentials) state.user_credentials = {};
  state.user_credentials[`${role}:${id}`] = hashUserPassword(plainPassword);
}

function verifyUserPassword(
  state: SandboxDatabaseState,
  role: "PASAJERO" | "CONDUCTOR",
  id: string,
  plainPassword: string
): boolean {
  const stored = state.user_credentials?.[`${role}:${id}`];
  const candidate = String(plainPassword || "").trim();
  if (!stored) {
    return candidate.length >= 4;
  }
  return stored === hashUserPassword(candidate);
}

function addBusinessDaysIso(businessDays: number): string {
  const date = new Date();
  let added = 0;
  while (added < businessDays) {
    date.setDate(date.getDate() + 1);
    const day = date.getDay();
    if (day !== 0 && day !== 6) added++;
  }
  return date.toISOString();
}

function isPoliceRecordExpiredLock(drv: Driver): boolean {
  if (!drv.record_policia_pendiente) return false;
  if (drv.record_policia_estado === "APROBADO") return false;
  if (!drv.record_policia_limite) return false;
  return Date.now() > new Date(drv.record_policia_limite).getTime();
}

function issueSingleSession(
  state: SandboxDatabaseState,
  role: "PASAJERO" | "CONDUCTOR",
  id: string
): string {
  if (!state.active_sessions) state.active_sessions = {};
  const sessionId = `SES-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase()}`;
  state.active_sessions[`${role}:${id}`] = {
    session_id: sessionId,
    updated_at: new Date().toISOString(),
  };
  return sessionId;
}

function isSessionValid(
  state: SandboxDatabaseState,
  role: "PASAJERO" | "CONDUCTOR",
  id: string,
  sessionId?: string
): boolean {
  const active = state.active_sessions?.[`${role}:${id}`];
  if (!active) return true; // Retrocompatibilidad antes de emitir sesión única
  if (!sessionId) return false;
  return active.session_id === sessionId;
}

function getUserNotifications(
  state: SandboxDatabaseState,
  role: "PASAJERO" | "CONDUCTOR",
  userId: string
): AppNotification[] {
  const list = state.notificaciones || [];
  return list
    .filter((n) => {
      if (n.destinatario_rol === "TODOS") return true;
      if (role === "CONDUCTOR" && n.destinatario_rol === "CONDUCTORES") return true;
      if (role === "PASAJERO" && n.destinatario_rol === "PASAJEROS") return true;
      if (n.destinatario_rol === "USUARIO" && n.destinatario_id === userId) return true;
      return false;
    })
    .slice(0, 40);
}

function parseAdminToken(token?: string): AdminSession["admin"] | null {
  if (!token || !token.startsWith("VEKTO_ADMIN:")) return null;
  const email = token.replace("VEKTO_ADMIN:", "");
  const found = ADMIN_ACCOUNTS.find((a) => a.email === email);
  return found
    ? { admin_id: found.admin_id, nombre: found.nombre, email: found.email, rol: found.rol }
    : null;
}

function requireAdmin(token?: string, allowed?: AdminRole[]): AdminSession["admin"] {
  const admin = parseAdminToken(token);
  if (!admin) {
    throw new Error("Sesión de administrador requerida o expirada.");
  }
  if (allowed && allowed.length > 0 && admin.rol !== "SUPERADMIN" && !allowed.includes(admin.rol)) {
    throw new Error(`Permisos insuficientes para rol ${admin.rol}.`);
  }
  return admin;
}

function pushAuditLog(
  state: SandboxDatabaseState,
  admin: AdminSession["admin"] | null,
  accion: string,
  entidad: string,
  entidadId: string,
  detalle: unknown
) {
  state.admins_logs.unshift({
    log_id: genId("LOG"),
    admin_email: admin?.email || "SISTEMA",
    admin_rol: admin?.rol || "AUTOMATIZACION",
    accion,
    entidad,
    entidad_id: entidadId,
    detalle_json: JSON.stringify(detalle),
    creado_en: new Date().toISOString(),
  });
  if (state.admins_logs.length > 300) {
    state.admins_logs = state.admins_logs.slice(0, 300);
  }
}

function renderTpl(state: SandboxDatabaseState, tipo: string, vars: Record<string, string>): string {
  const tpl = state.config.plantillas.find((p) => p.tipo === tipo && p.activo);
  return interpolateTemplate(tpl?.contenido_con_variables || "", vars);
}

function notifyDriverChat(
  state: SandboxDatabaseState,
  conductorId: string,
  adminName: string,
  asunto: string,
  msg: string
) {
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

export interface EngineDispatchResult {
  data: unknown;
  mutated: boolean;
}

/**
 * Despachador puro de acciones Vekto Drive sobre el estado persistente.
 * Retorna `{ data, mutated }` para que el servidor solo escriba en Blob cuando hubo mutación.
 */
export function executeVektoAction(
  state: SandboxDatabaseState,
  action: string,
  payload: Record<string, unknown> = {},
  token = ""
): EngineDispatchResult {
  const now = new Date().toISOString();

  // Auto-expirar ofertas vencidas antes de operar
  const nowMs = Date.now();
  let expiredAny = false;
  state.ofertas.forEach((o) => {
    if (o.estado === "PENDIENTE" && o.expira_en && new Date(o.expira_en).getTime() < nowMs) {
      o.estado = "EXPIRADA";
      expiredAny = true;
    }
  });

  switch (action) {
    case "health":
      return {
        data: { status: "ONLINE", engine: "VEKTO_CLOUD", timezone: "America/Managua" },
        mutated: expiredAny,
      };

    // ==================== CONFIG & PERSONALIZACIÓN ====================
    case "getAppConfig":
      return { data: state.config, mutated: expiredAny };

    case "updateGlobalConfig": {
      const admin = requireAdmin(token, ["SUPERADMIN"]);
      const updates = (payload.updates || {}) as Partial<GlobalConfig>;
      state.config.global = { ...state.config.global, ...updates } as GlobalConfig;
      pushAuditLog(state, admin, "ACTUALIZAR_CONFIG_GLOBAL", "Config_Global_Personalizacion", "GLOBAL", {
        claves: Object.keys(updates),
      });
      return { data: state.config, mutated: true };
    }

    case "upsertCityConfig": {
      const admin = requireAdmin(token, ["SUPERADMIN", "FINANZAS"]);
      const city = (payload.ciudad || payload) as CityConfig;
      if (!city.ciudad_id || !city.nombre_ciudad) {
        throw new Error("ciudad_id y nombre_ciudad son obligatorios.");
      }
      const normalized: CityConfig = {
        ...city,
        ciudad_id: city.ciudad_id.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_"),
      };
      const idx = state.config.ciudades.findIndex((c) => c.ciudad_id === normalized.ciudad_id);
      if (idx >= 0) state.config.ciudades[idx] = normalized;
      else state.config.ciudades.push(normalized);
      pushAuditLog(
        state,
        admin,
        idx >= 0 ? "ACTUALIZAR_CIUDAD" : "CREAR_CIUDAD",
        "Config_Ciudades",
        normalized.ciudad_id,
        normalized
      );
      return { data: normalized, mutated: true };
    }

    case "toggleLaunchMode": {
      const admin = requireAdmin(token, ["SUPERADMIN", "FINANZAS"]);
      const enabled = Boolean(payload.modo_lanzamiento_gratis);
      const ciudadId = String(payload.ciudad_id || "TODAS").toUpperCase();
      if (ciudadId === "TODAS") {
        state.config.global.modo_lanzamiento_global = enabled;
        state.config.ciudades = state.config.ciudades.map((c) => ({
          ...c,
          modo_lanzamiento_gratis: enabled,
        }));
      } else {
        state.config.ciudades = state.config.ciudades.map((c) =>
          c.ciudad_id === ciudadId ? { ...c, modo_lanzamiento_gratis: enabled } : c
        );
      }
      pushAuditLog(state, admin, "SWITCH_MODO_LANZAMIENTO_0_COMISION", "Config_Ciudades", ciudadId, {
        modo_lanzamiento_gratis: enabled,
      });
      return {
        data: {
          ciudad_id: ciudadId,
          modo_lanzamiento_gratis: enabled,
          mensaje: enabled
            ? "Modo Lanzamiento Gratis (0% Comisión) ACTIVADO."
            : "Cobro de comisión por viaje ACTIVADO (Billetera Prepago habilitada).",
        },
        mutated: true,
      };
    }

    case "upsertTemplate": {
      const admin = requireAdmin(token, ["SUPERADMIN", "SOPORTE"]);
      const tpl = (payload.plantilla || payload) as TemplateItem;
      const item: TemplateItem = { ...tpl, plantilla_id: tpl.plantilla_id || genId("TPL") };
      const idx = state.config.plantillas.findIndex((p) => p.plantilla_id === item.plantilla_id);
      if (idx >= 0) state.config.plantillas[idx] = item;
      else state.config.plantillas.push(item);
      pushAuditLog(state, admin, "UPSERT_PLANTILLA", "Plantillas_y_Textos", item.plantilla_id, item);
      return { data: item, mutated: true };
    }

    case "upsertDocRequirement": {
      const admin = requireAdmin(token, ["SUPERADMIN", "VALIDADOR"]);
      const doc = (payload.requisito || payload) as DocRequirement;
      const item: DocRequirement = { ...doc, doc_id: doc.doc_id || genId("DOC") };
      const idx = state.config.requisitos_documentales.findIndex((r) => r.doc_id === item.doc_id);
      if (idx >= 0) state.config.requisitos_documentales[idx] = item;
      else state.config.requisitos_documentales.push(item);
      state.config.requisitos_documentales.sort((a, b) => a.orden - b.orden);
      pushAuditLog(state, admin, "UPSERT_REQUISITO_DOC", "Requisitos_Documentales_Config", item.doc_id, item);
      return { data: item, mutated: true };
    }

    case "upsertBankAccount": {
      const admin = requireAdmin(token, ["SUPERADMIN", "FINANZAS"]);
      const acc = (payload.cuenta || payload) as BankAccount;
      const item: BankAccount = { ...acc, cuenta_id: acc.cuenta_id || genId("CTA") };
      const idx = state.config.cuentas_bancarias.findIndex((b) => b.cuenta_id === item.cuenta_id);
      if (idx >= 0) state.config.cuentas_bancarias[idx] = item;
      else state.config.cuentas_bancarias.push(item);
      pushAuditLog(state, admin, "UPSERT_CUENTA_BANCARIA", "Cuentas_Bancarias_Recarga", item.cuenta_id, item);
      return { data: item, mutated: true };
    }

    case "uploadBrandingAsset": {
      const admin = requireAdmin(token, ["SUPERADMIN"]);
      const clave = payload.clave as "logo_url" | "favicon_url" | "splash_url";
      const base64 = String(payload.base64 || "");
      state.config.global[clave] = base64;
      pushAuditLog(state, admin, "SUBIR_BRANDING", "Config_Global_Personalizacion", clave, {
        size: base64.length,
      });
      return { data: { clave, url: base64 }, mutated: true };
    }

    // ==================== AUTH ====================
    case "loginAdmin": {
      const email = String(payload.email || "").trim().toLowerCase();
      const password = String(payload.password || "");
      const match = ADMIN_ACCOUNTS.find((a) => a.email === email && a.password === password);
      if (!match) {
        throw new Error("Credenciales de administrador inválidas.");
      }
      const adminToken = `VEKTO_ADMIN:${match.email}`;
      pushAuditLog(
        state,
        { admin_id: match.admin_id, nombre: match.nombre, email: match.email, rol: match.rol },
        "LOGIN_ADMIN",
        "Admins_Usuarios",
        match.admin_id,
        {}
      );
      return {
        data: {
          token: adminToken,
          admin: {
            admin_id: match.admin_id,
            nombre: match.nombre,
            email: match.email,
            rol: match.rol,
          },
        },
        mutated: true,
      };
    }

    case "requestPassengerOtp": {
      const normalized = normalizeNicaraguaPhone(String(payload.telefono_ni || ""));
      return { data: { telefono_ni: normalized, otp_sandbox: "1234" }, mutated: expiredAny };
    }

    case "authPassenger": {
      const telefono = normalizeNicaraguaPhone(String(payload.telefono_ni || ""));
      const rawPassword = String(payload.password || payload.pin || payload.otp || "").trim();
      if (rawPassword.length < 4) {
        throw new Error("Ingresa una contraseña de al menos 4 caracteres.");
      }
      const existing = state.pasajeros.find((p) => p.telefono_ni === telefono);
      if (existing) {
        if (existing.estado !== "ACTIVO") {
          throw new Error("Tu cuenta se encuentra suspendida. Contacta a Soporte.");
        }
        if (!verifyUserPassword(state, "PASAJERO", existing.pasajero_id, rawPassword)) {
          throw new Error("Contraseña incorrecta. Verifica tu contraseña o solicita restablecerla en Soporte.");
        }
        if (!state.user_credentials?.[`PASAJERO:${existing.pasajero_id}`]) {
          setUserPassword(state, "PASAJERO", existing.pasajero_id, rawPassword);
        }
        const sessionId = issueSingleSession(state, "PASAJERO", existing.pasajero_id);
        return {
          data: {
            token: `VEKTO_PAX:${existing.pasajero_id}:${sessionId}`,
            session_id: sessionId,
            pasajero: existing,
            es_nuevo: false,
          },
          mutated: true,
        };
      }
      const nombre = String(payload.nombre || "").trim();
      const apellido = String(payload.apellido || "").trim();
      if (!nombre || !apellido) {
        throw new Error("Ingresa tu nombre y apellido para crear tu cuenta de pasajero.");
      }
      const created: Passenger = {
        pasajero_id: genId("PAS"),
        telefono_ni: telefono,
        nombre,
        apellido,
        correo: String(payload.correo || "").trim(),
        foto_url: "",
        cedula_numero: "",
        cedula_verificada: false,
        contactos_emergencia: [],
        direcciones_favoritas: [],
        calificacion_promedio: 5.0,
        total_viajes: 0,
        estado: "ACTIVO",
        fecha_registro: now,
      };
      state.pasajeros.push(created);
      setUserPassword(state, "PASAJERO", created.pasajero_id, rawPassword);
      const sessionId = issueSingleSession(state, "PASAJERO", created.pasajero_id);
      return {
        data: {
          token: `VEKTO_PAX:${created.pasajero_id}:${sessionId}`,
          session_id: sessionId,
          pasajero: created,
          es_nuevo: true,
        },
        mutated: true,
      };
    }

    case "updatePassengerProfile": {
      const pasajeroId = String(payload.pasajero_id || "");
      const idx = state.pasajeros.findIndex((p) => p.pasajero_id === pasajeroId);
      if (idx === -1) throw new Error("Pasajero no encontrado.");
      const updated: Passenger = {
        ...state.pasajeros[idx],
        ...(payload as Partial<Passenger>),
        foto_url:
          String(payload.foto_base64 || "") ||
          String(payload.foto_url || "") ||
          state.pasajeros[idx].foto_url,
      };
      if (payload.cedula_numero) {
        updated.cedula_numero = validateNicaraguaCedula(String(payload.cedula_numero));
        updated.cedula_verificada = true;
      }
      state.pasajeros[idx] = updated;
      return { data: updated, mutated: true };
    }

    case "loginDriver": {
      const telefono = normalizeNicaraguaPhone(String(payload.telefono_ni || ""));
      const rawPassword = String(payload.password || "").trim();
      if (rawPassword.length < 4) {
        throw new Error("Ingresa tu contraseña de conductor (mínimo 4 caracteres).");
      }
      const driver = state.conductores.find((d) => d.telefono_ni === telefono);
      if (!driver) throw new Error("No existe una cuenta de conductor con ese número de celular.");
      if (!verifyUserPassword(state, "CONDUCTOR", driver.conductor_id, rawPassword)) {
        throw new Error("Contraseña incorrecta. Verifica tu contraseña o solicita restablecerla al Admin.");
      }
      if (!state.user_credentials?.[`CONDUCTOR:${driver.conductor_id}`]) {
        setUserPassword(state, "CONDUCTOR", driver.conductor_id, rawPassword);
      }
      const sessionId = issueSingleSession(state, "CONDUCTOR", driver.conductor_id);
      const vehiculos = state.vehiculos.filter(
        (v) => v.conductor_id === driver.conductor_id && v.activo
      );
      return {
        data: {
          token: `VEKTO_DRV:${driver.conductor_id}:${sessionId}`,
          session_id: sessionId,
          conductor: driver,
          vehiculos,
        },
        mutated: true,
      };
    }

    // ==================== CONDUCTORES & SLA 48H ====================
    case "submitDriverApplication": {
      const telefono = normalizeNicaraguaPhone(String(payload.telefono_ni || ""));
      if (state.conductores.some((c) => c.telefono_ni === telefono)) {
        throw new Error("Ya existe un conductor registrado con ese teléfono +505.");
      }
      const cedula = validateNicaraguaCedula(String(payload.cedula_numero || ""));
      const veh = (payload.vehiculo || {}) as Partial<Vehicle>;
      const placa = validateNicaraguaPlate(String(veh.placa || ""));
      if (!isAdult18Plus(String(payload.fecha_nacimiento || ""))) {
        throw new Error("Debes ser mayor de 18 años para conducir en Nicaragua.");
      }
      const conductorId = genId("CON");
      const vehiculoId = genId("VEH");
      const limit48h = new Date(
        Date.now() + (state.config.global.sla_verificacion_horas || 48) * 3600 * 1000
      ).toISOString();
      const ciudadId = String(payload.ciudad_id || "ESTELI").toUpperCase();
      const city = state.config.ciudades.find((c) => c.ciudad_id === ciudadId);

      const recordUrl = String(payload.record_policia_url || "").trim();
      const recordPendiente = !recordUrl;
      const recordLimite5Habiles = recordPendiente ? addBusinessDaysIso(5) : "";

      const conductor: Driver = {
        conductor_id: conductorId,
        telefono_ni: telefono,
        nombre_completo: String(payload.nombre_completo || "").trim(),
        fecha_nacimiento: String(payload.fecha_nacimiento || ""),
        correo: String(payload.correo || "").trim(),
        ciudad_id: ciudadId,
        modalidad: (payload.modalidad as Driver["modalidad"]) || "MOTO",
        app_navegacion_preferida: (payload.app_navegacion_preferida as NavAppPreference) || "WAZE",
        foto_perfil_url: String(payload.foto_perfil_url || ""),
        cedula_numero: cedula,
        cedula_frente_url: String(payload.cedula_frente_url || ""),
        cedula_reverso_url: String(payload.cedula_reverso_url || ""),
        selfie_cedula_url: String(payload.selfie_cedula_url || ""),
        record_policia_url: recordUrl,
        record_vencimiento: String(payload.record_vencimiento || ""),
        record_policia_pendiente: recordPendiente,
        record_policia_limite: recordLimite5Habiles,
        record_policia_estado: recordPendiente ? "PENDIENTE" : "EN_REVISION",
        licencia_numero: String(payload.licencia_numero || "").toUpperCase(),
        licencia_categoria: String(payload.licencia_categoria || ""),
        licencia_vencimiento: String(payload.licencia_vencimiento || ""),
        licencia_frente_url: String(payload.licencia_frente_url || ""),
        licencia_reverso_url: String(payload.licencia_reverso_url || ""),
        estado_verificacion: "EN_REVISION",
        fecha_envio_solicitud: now,
        fecha_limite_48h: limit48h,
        documentos_rechazados: [],
        motivo_decision: "",
        revisado_por: "",
        fecha_decision: "",
        online: false,
        lat_actual: city?.lat_centro || 11.9344,
        lng_actual: city?.lng_centro || -85.956,
        ultima_actualizacion_gps: now,
        es_conductor_fundador: false,
        exento_comision_hasta: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
        saldo_billetera_nio: 0,
        calificacion_promedio: 5.0,
        total_viajes: 0,
      };

      const vehiculo: Vehicle = {
        vehiculo_id: vehiculoId,
        conductor_id: conductorId,
        tipo: veh.tipo || (conductor.modalidad === "MOTO" ? "MOTO" : "SEDAN"),
        marca: String(veh.marca || ""),
        modelo: String(veh.modelo || ""),
        anio: Number(veh.anio || new Date().getFullYear()),
        color: String(veh.color || ""),
        placa,
        capacidad: Number(veh.capacidad || (conductor.modalidad === "MOTO" ? 1 : 4)),
        aire_acondicionado: Boolean(veh.aire_acondicionado),
        casco_extra: Boolean(veh.casco_extra),
        circulacion_url: String(veh.circulacion_url || ""),
        soa_url: String(veh.soa_url || ""),
        soa_vencimiento: String(veh.soa_vencimiento || ""),
        inspeccion_mecanica_url: String(veh.inspeccion_mecanica_url || ""),
        foto_frontal_url: String(veh.foto_frontal_url || ""),
        foto_trasera_url: String(veh.foto_trasera_url || ""),
        foto_lateral_url: String(veh.foto_lateral_url || ""),
        foto_interior_o_casco_url: String(veh.foto_interior_o_casco_url || ""),
        activo: true,
      };

      state.conductores.push(conductor);
      state.vehiculos.push(vehiculo);
      const drvPassword = String(payload.password || "").trim();
      if (drvPassword.length >= 4) {
        setUserPassword(state, "CONDUCTOR", conductorId, drvPassword);
      }
      if (recordPendiente) {
        if (!state.notificaciones) state.notificaciones = [];
        state.notificaciones.unshift({
          notificacion_id: genId("NOTIF"),
          destinatario_rol: "USUARIO",
          destinatario_id: conductorId,
          titulo: "⏳ Récord de Policía — Plazo de 5 días hábiles",
          mensaje: `Ya puedes probar Vekto Drive. Recuerda subir tu Récord de Policía actualizado (máx. 3 meses de emisión) antes del ${recordLimite5Habiles.slice(0, 10)} desde tu Perfil para seguir haciendo viajes.`,
          tipo: "DOCUMENTO",
          leido_por: [],
          creado_por: "Sistema Vekto Drive",
          creado_en: now,
        });
      }
      const sessionId = issueSingleSession(state, "CONDUCTOR", conductorId);
      return {
        data: {
          token: `VEKTO_DRV:${conductorId}:${sessionId}`,
          session_id: sessionId,
          conductor,
          vehiculo,
          sla_limite_48h: limit48h,
        },
        mutated: true,
      };
    }

    case "resubmitObservedDocuments": {
      const conductorId = String(payload.conductor_id || "");
      const drv = state.conductores.find((c) => c.conductor_id === conductorId);
      if (!drv) throw new Error("Conductor no encontrado.");
      const veh = state.vehiculos.find((v) => v.conductor_id === conductorId && v.activo);
      const docs = (payload.documentos || {}) as Record<string, string>;
      Object.entries(docs).forEach(([k, val]) => {
        if (k in drv) (drv as unknown as Record<string, unknown>)[k] = val;
        if (veh && k in veh) (veh as unknown as Record<string, unknown>)[k] = val;
      });
      drv.estado_verificacion = "EN_REVISION";
      drv.documentos_rechazados = [];
      drv.motivo_decision = "";
      drv.fecha_envio_solicitud = now;
      drv.fecha_limite_48h = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
      return {
        data: { conductor: drv, mensaje: "Documentos corregidos enviados a verificación (<48h)." },
        mutated: true,
      };
    }

    case "getDriverStatus": {
      const conductorId = String(payload.conductor_id || "");
      const drv = state.conductores.find((c) => c.conductor_id === conductorId);
      if (!drv) throw new Error("Conductor no encontrado.");
      const vehiculos = state.vehiculos.filter((v) => v.conductor_id === conductorId && v.activo);
      const limitMs = new Date(drv.fecha_limite_48h).getTime();
      const horas = Math.max(0, Number(((limitMs - Date.now()) / 3600000).toFixed(1)));
      return { data: { conductor: drv, vehiculos, horas_restantes_sla: horas }, mutated: expiredAny };
    }

    case "toggleDriverOnline": {
      const conductorId = String(payload.conductor_id || "");
      const online = Boolean(payload.online);
      const drv = state.conductores.find((c) => c.conductor_id === conductorId);
      if (!drv) throw new Error("Conductor no encontrado.");
      if (online) {
        if (drv.estado_verificacion !== "APROBADO") {
          throw new Error(`Tu cuenta está en estado ${drv.estado_verificacion}. Debes estar APROBADO.`);
        }
        if (isPoliceRecordExpiredLock(drv)) {
          drv.online = false;
          throw new Error(
            drv.record_policia_estado === "EN_REVISION"
              ? "⛔ Tu plazo de 5 días hábiles venció. Tu Récord de Policía está EN REVISIÓN; podrás conectarte en cuanto sea aprobado."
              : "⛔ Tu plazo de 5 días hábiles venció. Sube tu Récord de Policía actualizado (máx. 3 meses de emisión) en tu Perfil y espera la aprobación para volver a conectarte."
          );
        }
        const city = state.config.ciudades.find((c) => c.ciudad_id === drv.ciudad_id);
        const launchFree =
          Boolean(state.config.global.modo_lanzamiento_global) ||
          (city ? city.modo_lanzamiento_gratis : true);
        const isExempt =
          drv.exento_comision_hasta && new Date(drv.exento_comision_hasta).getTime() > Date.now();
        if (!launchFree && !isExempt && drv.saldo_billetera_nio < (city?.saldo_minimo_billetera_nio || 50)) {
          throw new Error(
            `Saldo mínimo requerido C$${city?.saldo_minimo_billetera_nio || 50}. Recarga tu Billetera.`
          );
        }
      }
      drv.online = online;
      if (payload.lat_actual !== undefined) drv.lat_actual = Number(payload.lat_actual);
      if (payload.lng_actual !== undefined) drv.lng_actual = Number(payload.lng_actual);
      drv.ultima_actualizacion_gps = now;
      return { data: drv, mutated: true };
    }

    case "updateDriverNavPreference": {
      const conductorId = String(payload.conductor_id || "");
      const drv = state.conductores.find((c) => c.conductor_id === conductorId);
      if (!drv) throw new Error("Conductor no encontrado.");
      drv.app_navegacion_preferida = (payload.app_navegacion_preferida as NavAppPreference) || "WAZE";
      return { data: drv, mutated: true };
    }

    // ==================== VIAJES, SUBASTA Y CANCELACIÓN ====================
    case "createRide": {
      const pasajeroId = String(payload.pasajero_id || "");
      const origenRef = String(payload.origen_referencia || "").trim();
      if (!pasajeroId || origenRef.length < 5) {
        throw new Error("Escribe un Punto de referencia claro (mínimo 5 caracteres).");
      }
      const existingActive = state.viajes.find(
        (v) =>
          v.pasajero_id === pasajeroId &&
          ["BUSCANDO", "ASIGNADO", "CONDUCTOR_LLEGO", "EN_CURSO"].includes(v.estado)
      );
      if (existingActive) {
        throw new Error(
          `Ya tienes un viaje activo (${existingActive.viaje_id}). Cancélalo o complétalo antes de crear uno nuevo.`
        );
      }

      const cityId = String(payload.ciudad_id || "ESTELI").toUpperCase();
      const city = state.config.ciudades.find((c) => c.ciudad_id === cityId) || state.config.ciudades[0];
      const svc = (payload.tipo_servicio as Ride["tipo_servicio"]) || "MOTO";
      const km =
        Number(payload.distancia_km) > 0
          ? Number(payload.distancia_km)
          : haversineKm(
              Number(payload.origen_lat || city.lat_centro),
              Number(payload.origen_lng || city.lng_centro),
              Number(payload.destino_lat || city.lat_centro + 0.015),
              Number(payload.destino_lng || city.lng_centro - 0.01)
            );
      const fare = calculateFareEstimate({
        city,
        serviceType: svc,
        distanciaKm: km,
        duracionMin: payload.duracion_min ? Number(payload.duracion_min) : undefined,
        roundingMultiple: state.config.global.regla_redondeo_nio,
        exchangeRateUsdNio: state.config.global.tasa_cambio_usd_nio,
      });
      const offer =
        city.modo_operacion === "TARIFA_FIJA"
          ? fare.tarifa_sugerida_nio
          : Number(payload.oferta_pasajero_nio || fare.tarifa_sugerida_nio);

      const ride: Ride = {
        viaje_id: genId("VIA"),
        pasajero_id: pasajeroId,
        conductor_id: "",
        vehiculo_id: "",
        ciudad_id: city.ciudad_id,
        tipo_servicio: svc,
        origen_lat: Number(payload.origen_lat || city.lat_centro),
        origen_lng: Number(payload.origen_lng || city.lng_centro),
        origen_direccion: String(payload.origen_direccion || city.nombre_ciudad),
        origen_referencia: origenRef,
        destino_lat: Number(payload.destino_lat || city.lat_centro + 0.015),
        destino_lng: Number(payload.destino_lng || city.lng_centro - 0.01),
        destino_direccion: String(payload.destino_direccion || "Destino seleccionado"),
        destino_referencia: String(payload.destino_referencia || ""),
        paradas: (payload.paradas as Ride["paradas"]) || [],
        distancia_km: fare.distancia_km,
        duracion_min: fare.duracion_min,
        precio_km_aplicado_nio: fare.precio_km_aplicado_nio,
        tarifa_sugerida_nio: fare.tarifa_sugerida_nio,
        oferta_pasajero_nio: offer,
        precio_final_nio: offer,
        metodo_pago: (payload.metodo_pago as Ride["metodo_pago"]) || "EFECTIVO_NIO",
        notas_pasajero: String(payload.notas_pasajero || ""),
        pin_inicio: String(Math.floor(1000 + Math.random() * 9000)),
        estado: "BUSCANDO",
        modo_lanzamiento_aplicado: city.modo_lanzamiento_gratis,
        comision_pct_aplicada: 0,
        comision_cobrada_nio: 0,
        ganancia_neta_conductor_nio: offer,
        motivo_cancelacion: "",
        token_rastreo_publico: `track-${Math.random().toString(36).slice(2, 12)}`,
        creado_en: now,
        aceptado_en: "",
        iniciado_en: "",
        completado_en: "",
      };
      state.viajes.unshift(ride);
      return { data: ride, mutated: true };
    }

    case "updatePassengerOffer": {
      const ride = state.viajes.find((v) => v.viaje_id === String(payload.viaje_id));
      if (!ride || ride.estado !== "BUSCANDO") throw new Error("Viaje no disponible para editar oferta.");
      const val = Number(payload.oferta_pasajero_nio);
      if (!Number.isFinite(val) || val <= 0) throw new Error("Oferta inválida.");
      ride.oferta_pasajero_nio = val;
      ride.precio_final_nio = val;
      return { data: ride, mutated: true };
    }

    case "getAvailableRidesForDriver": {
      const drv = state.conductores.find((c) => c.conductor_id === String(payload.conductor_id));
      if (!drv) return { data: [], mutated: expiredAny };
      const feed = state.viajes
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
      return { data: feed, mutated: expiredAny };
    }

    case "submitOffer": {
      const viajeId = String(payload.viaje_id || "");
      const conductorId = String(payload.conductor_id || "");
      const drvCheck = state.conductores.find((c) => c.conductor_id === conductorId);
      if (drvCheck && isPoliceRecordExpiredLock(drvCheck)) {
        drvCheck.online = false;
        throw new Error(
          "⛔ Plazo de 5 días hábiles vencido: sube tu Récord de Policía y espera su aprobación para aceptar viajes."
        );
      }
      const precio = Number(payload.precio_ofertado_nio);
      const eta = Number(payload.eta_minutos || 4);
      const ride = state.viajes.find((v) => v.viaje_id === viajeId);
      if (!ride || ride.estado !== "BUSCANDO") throw new Error("Este viaje ya no está disponible.");
      if (!Number.isFinite(precio) || precio <= 0 || precio > 20000) {
        throw new Error("Precio ofertado fuera de rango.");
      }
      const existing = state.ofertas.find(
        (o) => o.viaje_id === viajeId && o.conductor_id === conductorId && o.estado === "PENDIENTE"
      );
      if (existing) {
        existing.precio_ofertado_nio = precio;
        existing.eta_minutos = eta;
        existing.expira_en = new Date(
          Date.now() + state.config.global.segundos_subasta * 1000
        ).toISOString();
        return { data: existing, mutated: true };
      }
      const veh = state.vehiculos.find((v) => v.conductor_id === conductorId && v.activo);
      const offer: RideOffer = {
        oferta_id: genId("OFE"),
        viaje_id: viajeId,
        conductor_id: conductorId,
        vehiculo_id: veh?.vehiculo_id || "",
        precio_ofertado_nio: precio,
        eta_minutos: eta,
        estado: "PENDIENTE",
        creado_en: now,
        expira_en: new Date(Date.now() + state.config.global.segundos_subasta * 1000).toISOString(),
      };
      state.ofertas.push(offer);
      return { data: offer, mutated: true };
    }

    case "acceptOffer": {
      const offer = state.ofertas.find((o) => o.oferta_id === String(payload.oferta_id));
      if (!offer || offer.estado !== "PENDIENTE") {
        throw new Error("La oferta ya no está disponible, fue cancelada o expiró.");
      }
      const ride = state.viajes.find((v) => v.viaje_id === offer.viaje_id);
      if (!ride || ride.estado !== "BUSCANDO") throw new Error("El viaje ya fue asignado o cancelado.");
      state.ofertas.forEach((o) => {
        if (o.viaje_id === ride.viaje_id) {
          o.estado = o.oferta_id === offer.oferta_id ? "ACEPTADA" : "RECHAZADA";
        }
      });
      ride.conductor_id = offer.conductor_id;
      ride.vehiculo_id = offer.vehiculo_id;
      ride.precio_final_nio = offer.precio_ofertado_nio;
      ride.estado = "ASIGNADO";
      ride.aceptado_en = now;
      return { data: ride, mutated: true };
    }

    case "cancelOffer": {
      const offer = state.ofertas.find((o) => o.oferta_id === String(payload.oferta_id));
      if (!offer) throw new Error("Oferta no encontrada.");
      if (payload.conductor_id && offer.conductor_id !== String(payload.conductor_id)) {
        throw new Error("No puedes cancelar la oferta de otro conductor.");
      }
      if (offer.estado !== "PENDIENTE") throw new Error("Esta oferta ya fue cerrada.");
      offer.estado = "CANCELADA";
      return { data: offer, mutated: true };
    }

    case "rejectOffer": {
      const offer = state.ofertas.find((o) => o.oferta_id === String(payload.oferta_id));
      if (!offer) throw new Error("Oferta no encontrada.");
      if (offer.estado === "PENDIENTE") offer.estado = "RECHAZADA";
      return { data: offer, mutated: true };
    }

    case "getDriverPendingOffers": {
      const conductorId = String(payload.conductor_id || "");
      const list = state.ofertas.filter(
        (o) => o.conductor_id === conductorId && o.estado === "PENDIENTE"
      );
      return { data: list, mutated: expiredAny };
    }

    case "cancelRide": {
      const ride = state.viajes.find((v) => v.viaje_id === String(payload.viaje_id));
      if (!ride) throw new Error("Viaje no encontrado.");
      if (ride.estado === "COMPLETADO") throw new Error("Un viaje completado no puede cancelarse.");
      if (ride.estado === "CANCELADO") return { data: ride, mutated: expiredAny };

      const actorRol = String(payload.actor_rol || "PASAJERO").toUpperCase();
      const motivo = String(payload.motivo || `Cancelado por ${actorRol}`).trim();
      const reopen =
        actorRol === "CONDUCTOR" && Boolean(payload.reabrir_para_otros) && ride.estado !== "EN_CURSO";

      if (reopen) {
        ride.conductor_id = "";
        ride.vehiculo_id = "";
        ride.estado = "BUSCANDO";
        ride.aceptado_en = "";
        ride.motivo_cancelacion = `Conductor liberó viaje: ${motivo}`;
        return { data: ride, mutated: true };
      }

      state.ofertas.forEach((o) => {
        if (o.viaje_id === ride.viaje_id && o.estado === "PENDIENTE") o.estado = "CANCELADA";
      });
      ride.estado = "CANCELADO";
      ride.motivo_cancelacion = `[${actorRol}] ${motivo}`;
      return { data: ride, mutated: true };
    }

    case "updateRideStatus": {
      const ride = state.viajes.find((v) => v.viaje_id === String(payload.viaje_id));
      if (!ride) throw new Error("Viaje no encontrado.");
      const nextStatus = String(payload.estado || "") as RideStatus;

      if (nextStatus === "EN_CURSO") {
        if (state.config.global.feature_pin_seguridad && payload.pin_inicio) {
          if (String(payload.pin_inicio).trim() !== ride.pin_inicio) {
            throw new Error("PIN de inicio incorrecto. Verifica el código de 4 dígitos.");
          }
        }
        ride.iniciado_en = now;
      } else if (nextStatus === "CANCELADO") {
        ride.motivo_cancelacion = String(payload.motivo_cancelacion || "Cancelado por el usuario");
      } else if (nextStatus === "COMPLETADO" && ride.estado !== "COMPLETADO") {
        const city = state.config.ciudades.find((c) => c.ciudad_id === ride.ciudad_id);
        const drv = state.conductores.find((d) => d.conductor_id === ride.conductor_id);
        const pax = state.pasajeros.find((p) => p.pasajero_id === ride.pasajero_id);
        const launchFree =
          Boolean(state.config.global.modo_lanzamiento_global) ||
          (city ? city.modo_lanzamiento_gratis : true);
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
        ride.completado_en = now;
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
              creado_en: now,
            });
          }
        }
        if (pax) pax.total_viajes += 1;
      }
      ride.estado = nextStatus;
      return { data: ride, mutated: true };
    }

    case "getRideDetail": {
      const viaje = state.viajes.find((v) => v.viaje_id === String(payload.viaje_id));
      if (!viaje) throw new Error("Viaje no encontrado.");
      const ofertas = state.ofertas
        .filter((o) => o.viaje_id === viaje.viaje_id && o.estado === "PENDIENTE")
        .map((o) => ({
          ...o,
          conductor: state.conductores.find((d) => d.conductor_id === o.conductor_id) || null,
          vehiculo: state.vehiculos.find((v) => v.vehiculo_id === o.vehiculo_id) || null,
        }));
      return {
        data: {
          viaje,
          ofertas,
          conductor: state.conductores.find((d) => d.conductor_id === viaje.conductor_id) || null,
          vehiculo: state.vehiculos.find((v) => v.vehiculo_id === viaje.vehiculo_id) || null,
          pasajero: state.pasajeros.find((p) => p.pasajero_id === viaje.pasajero_id) || null,
        },
        mutated: expiredAny,
      };
    }

    case "getPublicTracking": {
      const viaje = state.viajes.find((v) => v.token_rastreo_publico === String(payload.token));
      if (!viaje) throw new Error("Enlace de rastreo inválido o expirado.");
      const drv = state.conductores.find((d) => d.conductor_id === viaje.conductor_id);
      const veh = state.vehiculos.find((v) => v.vehiculo_id === viaje.vehiculo_id);
      return {
        data: {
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
        },
        mutated: expiredAny,
      };
    }

    case "rateRide": {
      const item: Rating = {
        ...(payload as Omit<Rating, "calificacion_id" | "creado_en">),
        calificacion_id: genId("CAL"),
        creado_en: now,
      };
      state.calificaciones.push(item);
      const matching = state.calificaciones.filter(
        (c) => c.para_rol === item.para_rol && c.para_id === item.para_id
      );
      const avg = Number(
        (matching.reduce((s, r) => s + r.estrellas, 0) / Math.max(1, matching.length)).toFixed(2)
      );
      if (item.para_rol === "CONDUCTOR") {
        const drv = state.conductores.find((d) => d.conductor_id === item.para_id);
        if (drv) drv.calificacion_promedio = avg;
      } else {
        const pax = state.pasajeros.find((p) => p.pasajero_id === item.para_id);
        if (pax) pax.calificacion_promedio = avg;
      }
      return { data: { calificacion: item, nuevo_promedio: avg }, mutated: true };
    }

    case "getRideHistory": {
      const rol = String(payload.rol || "PASAJERO").toUpperCase();
      const uid = String(payload.usuario_id || "");
      const list = state.viajes.filter((v) =>
        rol === "CONDUCTOR" ? v.conductor_id === uid : v.pasajero_id === uid
      );
      return { data: list, mutated: expiredAny };
    }

    // ==================== CHAT DEL VIAJE ====================
    case "sendTripMessage": {
      const msg: TripChatMessage = {
        mensaje_id: genId("MSGV"),
        viaje_id: String(payload.viaje_id || ""),
        remitente_rol: (payload.remitente_rol as "PASAJERO" | "CONDUCTOR") || "PASAJERO",
        remitente_id: String(payload.remitente_id || ""),
        tipo: (payload.tipo as TripChatMessage["tipo"]) || "TEXTO",
        mensaje: String(payload.mensaje || "").trim(),
        leido: false,
        creado_en: now,
      };
      state.chat_viajes.push(msg);
      return { data: msg, mutated: true };
    }

    case "getTripMessages": {
      const list = state.chat_viajes.filter((m) => m.viaje_id === String(payload.viaje_id));
      return { data: list, mutated: expiredAny };
    }

    case "markTripMessagesRead": {
      const viajeId = String(payload.viaje_id || "");
      const lectorRol = String(payload.lector_rol || "");
      let changed = false;
      state.chat_viajes.forEach((m) => {
        if (m.viaje_id === viajeId && m.remitente_rol !== lectorRol && !m.leido) {
          m.leido = true;
          changed = true;
        }
      });
      return { data: { ok: true }, mutated: changed || expiredAny };
    }

    // ==================== CHAT SOPORTE & SOS ====================
    case "createSupportTicket": {
      const categoria = (payload.categoria as SupportCategory) || "OTRO";
      const ticket: SupportTicket = {
        ticket_id: genId("TKT"),
        viaje_id: String(payload.viaje_id || ""),
        usuario_id: String(payload.usuario_id || ""),
        rol: (payload.rol as "PASAJERO" | "CONDUCTOR") || "PASAJERO",
        categoria,
        prioridad:
          categoria === "SOS"
            ? "CRITICA"
            : categoria === "VERIFICACION_48H" || categoria === "PROBLEMA_VIAJE"
            ? "ALTA"
            : "NORMAL",
        lat: Number(payload.lat || 0),
        lng: Number(payload.lng || 0),
        asunto: String(payload.asunto || "Consulta de soporte").trim(),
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
          usuario_id: ticket.usuario_id,
          usuario_rol: ticket.rol === "SISTEMA" ? "CONDUCTOR" : ticket.rol,
          remitente: "USUARIO",
          admin_nombre: "",
          mensaje: String(payload.mensaje || "Adjunto enviado").trim(),
          adjunto_url: String(payload.adjunto_base64 || ""),
          leido: false,
          creado_en: now,
        };
        state.chat_soporte.push(primerMensaje);
      }
      return { data: { ticket, primer_mensaje: primerMensaje }, mutated: true };
    }

    case "sendSupportMessage": {
      const ticket = state.alertas_soporte.find((t) => t.ticket_id === String(payload.ticket_id));
      if (!ticket) throw new Error("Ticket no encontrado.");
      const admin = parseAdminToken(token);
      const msg: SupportChatMessage = {
        mensaje_soporte_id: genId("MSGS"),
        ticket_id: ticket.ticket_id,
        usuario_id: ticket.usuario_id,
        usuario_rol: ticket.rol === "SISTEMA" ? "CONDUCTOR" : ticket.rol,
        remitente: admin ? "ADMIN" : "USUARIO",
        admin_nombre: admin ? admin.nombre : "",
        mensaje: String(payload.mensaje || "Adjunto enviado").trim(),
        adjunto_url: String(payload.adjunto_base64 || ""),
        leido: false,
        creado_en: now,
      };
      state.chat_soporte.push(msg);
      if (admin && ticket.estado === "ABIERTO") ticket.estado = "EN_ATENCION";
      ticket.ultimo_mensaje_en = now;
      return { data: msg, mutated: true };
    }

    case "getSupportTickets": {
      const isAdmin = Boolean(parseAdminToken(token));
      const list = state.alertas_soporte
        .filter((t) => {
          if (!isAdmin && payload.usuario_id) return t.usuario_id === String(payload.usuario_id);
          if (payload.estado && payload.estado !== "TODOS" && t.estado !== payload.estado) return false;
          if (payload.categoria && payload.categoria !== "TODAS" && t.categoria !== payload.categoria)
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
      return { data: list, mutated: expiredAny };
    }

    case "getSupportMessages": {
      const ticketId = String(payload.ticket_id || "");
      const isAdmin = Boolean(parseAdminToken(token));
      const msgs = state.chat_soporte.filter((m) => m.ticket_id === ticketId);
      let changed = false;
      if (payload.marcar_leidos) {
        const targetSender = isAdmin ? "USUARIO" : "ADMIN";
        msgs.forEach((m) => {
          if (m.remitente === targetSender && !m.leido) {
            m.leido = true;
            changed = true;
          }
        });
      }
      return { data: msgs, mutated: changed || expiredAny };
    }

    case "resolveSupportTicket": {
      const admin = requireAdmin(token, ["SUPERADMIN", "SOPORTE", "VALIDADOR"]);
      const ticket = state.alertas_soporte.find((t) => t.ticket_id === String(payload.ticket_id));
      if (!ticket) throw new Error("Ticket no encontrado.");
      ticket.estado = "RESUELTO";
      ticket.ultimo_mensaje_en = now;
      pushAuditLog(state, admin, "RESOLVER_TICKET_SOPORTE", "Alertas_SOS_Soporte", ticket.ticket_id, {});
      return { data: ticket, mutated: true };
    }

    case "triggerSOSAlert": {
      const res = executeVektoAction(state, "createSupportTicket", {
        ...payload,
        categoria: "SOS",
        asunto: `🚨 ALERTA SOS EN VIVO — Viaje ${payload.viaje_id || "Activo"}`,
      });
      const created = res.data as { ticket: SupportTicket };
      return {
        data: {
          ticket: created.ticket,
          emergencia_policia: state.config.global.telefono_policia,
          emergencia_cruz_roja: state.config.global.telefono_cruz_roja,
          whatsapp_soporte: state.config.global.whatsapp_soporte,
        },
        mutated: true,
      };
    }

    // ==================== BILLETERA & FINANZAS ====================
    case "getWalletSummary": {
      const conductorId = String(payload.conductor_id || "");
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
        data: {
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
        },
        mutated: expiredAny,
      };
    }

    case "submitRechargeRequest": {
      const mov: WalletMovement = {
        movimiento_id: genId("MOV"),
        conductor_id: String(payload.conductor_id || ""),
        viaje_id: "",
        tipo: "RECARGA",
        monto_nio: Number(payload.monto_nio || 0),
        banco: String(payload.banco || "BAC Credomatic"),
        referencia_bancaria: String(payload.referencia_bancaria || "").trim(),
        comprobante_url: String(payload.comprobante_base64 || ""),
        estado: "PENDIENTE",
        admin_revisor: "",
        creado_en: now,
      };
      state.billetera.unshift(mov);
      return { data: mov, mutated: true };
    }

    case "approveRechargeOneClick": {
      const admin = requireAdmin(token, ["SUPERADMIN", "FINANZAS"]);
      const mov = state.billetera.find((m) => m.movimiento_id === String(payload.movimiento_id));
      if (!mov || mov.estado !== "PENDIENTE") throw new Error("Recarga ya procesada.");
      const drv = state.conductores.find((d) => d.conductor_id === mov.conductor_id);
      if (!drv) throw new Error("Conductor no encontrado.");
      drv.saldo_billetera_nio = Number((drv.saldo_billetera_nio + mov.monto_nio).toFixed(2));
      mov.estado = "APROBADO";
      mov.admin_revisor = admin.email;
      pushAuditLog(state, admin, "APROBAR_RECARGA_1CLIC", "Billetera_Movimientos", mov.movimiento_id, {
        monto_nio: mov.monto_nio,
        nuevo_saldo: drv.saldo_billetera_nio,
      });
      return { data: { movimiento: mov, nuevo_saldo_nio: drv.saldo_billetera_nio }, mutated: true };
    }

    case "rejectRechargeOneClick": {
      const admin = requireAdmin(token, ["SUPERADMIN", "FINANZAS"]);
      const mov = state.billetera.find((m) => m.movimiento_id === String(payload.movimiento_id));
      if (!mov || mov.estado !== "PENDIENTE") throw new Error("Recarga ya procesada.");
      mov.estado = "RECHAZADO";
      mov.admin_revisor = admin.email;
      pushAuditLog(state, admin, "RECHAZAR_RECARGA_1CLIC", "Billetera_Movimientos", mov.movimiento_id, {
        motivo: payload.motivo || "",
      });
      return { data: mov, mutated: true };
    }

    case "creditBonusOneClick": {
      const admin = requireAdmin(token, ["SUPERADMIN", "FINANZAS"]);
      const conductorId = String(payload.conductor_id || "");
      const monto = Number(payload.monto_nio || 0);
      const drv = state.conductores.find((d) => d.conductor_id === conductorId);
      if (!drv) throw new Error("Conductor no encontrado.");
      drv.saldo_billetera_nio = Number((drv.saldo_billetera_nio + monto).toFixed(2));
      const mov: WalletMovement = {
        movimiento_id: genId("MOV"),
        conductor_id: conductorId,
        viaje_id: "",
        tipo: "BONO_REFERIDO",
        monto_nio: monto,
        banco: "INTERNO",
        referencia_bancaria: String(payload.referencia || "BONO-REFERIDO"),
        comprobante_url: "",
        estado: "APROBADO",
        admin_revisor: admin.email,
        creado_en: now,
      };
      state.billetera.unshift(mov);
      pushAuditLog(state, admin, "ACREDITAR_BONO_1CLIC", "Billetera_Movimientos", mov.movimiento_id, {
        conductorId,
        monto,
      });
      return { data: { movimiento: mov, nuevo_saldo_nio: drv.saldo_billetera_nio }, mutated: true };
    }

    // ==================== ADMIN AUTOMATION 1-CLIC ====================
    case "getDashboardSnapshot": {
      requireAdmin(token);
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

      const snap: DashboardSnapshot = {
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
      return { data: snap, mutated: expiredAny };
    }

    case "getDriverApprovalQueue": {
      requireAdmin(token);
      const estado = String(payload.estado || "TODOS");
      const list: DriverQueueItem[] = state.conductores
        .filter((c) => !estado || estado === "TODOS" || c.estado_verificacion === estado)
        .map((c) => {
          const sentMs = new Date(c.fecha_envio_solicitud).getTime() || nowMs;
          const limitMs = new Date(c.fecha_limite_48h).getTime() || sentMs + 48 * 3600000;
          const elapsed = Math.max(0, Number(((nowMs - sentMs) / 3600000).toFixed(1)));
          const remaining = Number(((limitMs - nowMs) / 3600000).toFixed(1));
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
      return { data: list, mutated: expiredAny };
    }

    case "approveDriverOneClick": {
      const admin = requireAdmin(token, ["SUPERADMIN", "VALIDADOR"]);
      const drv = state.conductores.find((c) => c.conductor_id === String(payload.conductor_id));
      if (!drv) throw new Error("Conductor no encontrado.");
      drv.estado_verificacion = "APROBADO";
      drv.documentos_rechazados = [];
      drv.es_conductor_fundador = true;
      drv.exento_comision_hasta = new Date(Date.now() + 30 * 24 * 3600000).toISOString();
      if (!drv.record_policia_pendiente && drv.record_policia_url) {
        drv.record_policia_estado = "APROBADO";
      }
      drv.motivo_decision = "Aprobado en 1 clic (<48h) · 30 días 0% comisión";
      drv.revisado_por = admin.email;
      drv.fecha_decision = now;
      if (!state.notificaciones) state.notificaciones = [];
      state.notificaciones.unshift({
        notificacion_id: genId("NOTIF"),
        destinatario_rol: "USUARIO",
        destinatario_id: drv.conductor_id,
        titulo: "🎉 ¡Cuenta Aprobada! 30 días con 0% comisión",
        mensaje: `Felicidades ${drv.nombre_completo}, tu cuenta ya está activa en ${drv.ciudad_id}. Disfrutá 30 días libres de comisión (ganás el 100% de tus viajes).${drv.record_policia_pendiente ? " Recuerda subir tu Récord de Policía dentro de 5 días hábiles desde tu Perfil." : ""}`,
        tipo: "PROMO",
        leido_por: [],
        creado_por: admin.nombre,
        creado_en: now,
      });
      const msg = renderTpl(state, "WHATSAPP_APROBADO", {
        nombre: drv.nombre_completo,
        modalidad: drv.modalidad,
        app_nombre: state.config.global.app_nombre,
        ciudad: drv.ciudad_id,
      });
      notifyDriverChat(state, drv.conductor_id, admin.nombre, "Cuenta Aprobada", msg);
      pushAuditLog(state, admin, "APROBAR_CONDUCTOR_1CLIC", "Conductores", drv.conductor_id, {
        fundador: true,
      });
      return {
        data: {
          conductor: drv,
          mensaje_notificacion: msg,
          whatsapp_url: buildWhatsAppUrl(drv.telefono_ni, msg),
        },
        mutated: true,
      };
    }

    case "requestDriverCorrectionOneClick": {
      const admin = requireAdmin(token, ["SUPERADMIN", "VALIDADOR"]);
      const drv = state.conductores.find((c) => c.conductor_id === String(payload.conductor_id));
      if (!drv) throw new Error("Conductor no encontrado.");
      const docs = (payload.documentos_rechazados as string[]) || [];
      const motivo = String(payload.motivo || "Foto borrosa o documento vencido.");
      drv.estado_verificacion = "CORRECCION_REQUERIDA";
      drv.documentos_rechazados = docs;
      drv.motivo_decision = motivo;
      drv.revisado_por = admin.email;
      drv.fecha_decision = now;
      drv.online = false;
      const msg = renderTpl(state, "WHATSAPP_CORRECCION", {
        nombre: drv.nombre_completo,
        app_nombre: state.config.global.app_nombre,
        documentos: docs.join(", "),
        motivo,
      });
      notifyDriverChat(state, drv.conductor_id, admin.nombre, "Corrección de documentos", msg);
      pushAuditLog(state, admin, "PEDIR_CORRECCION_1CLIC", "Conductores", drv.conductor_id, {
        docs,
        motivo,
      });
      return {
        data: {
          conductor: drv,
          mensaje_notificacion: msg,
          whatsapp_url: buildWhatsAppUrl(drv.telefono_ni, msg),
        },
        mutated: true,
      };
    }

    case "rejectDriverOneClick": {
      const admin = requireAdmin(token, ["SUPERADMIN", "VALIDADOR"]);
      const drv = state.conductores.find((c) => c.conductor_id === String(payload.conductor_id));
      if (!drv) throw new Error("Conductor no encontrado.");
      const motivo = String(payload.motivo || "No cumple requisitos Nicaragua.");
      drv.estado_verificacion = "RECHAZADO";
      drv.motivo_decision = motivo;
      drv.revisado_por = admin.email;
      drv.fecha_decision = now;
      drv.online = false;
      const msg = renderTpl(state, "WHATSAPP_RECHAZADO", {
        nombre: drv.nombre_completo,
        app_nombre: state.config.global.app_nombre,
        motivo,
      });
      notifyDriverChat(state, drv.conductor_id, admin.nombre, "Resultado de solicitud", msg);
      pushAuditLog(state, admin, "RECHAZAR_CONDUCTOR_1CLIC", "Conductores", drv.conductor_id, { motivo });
      return {
        data: {
          conductor: drv,
          mensaje_notificacion: msg,
          whatsapp_url: buildWhatsAppUrl(drv.telefono_ni, msg),
        },
        mutated: true,
      };
    }

    case "manageDriverStatusOneClick": {
      const admin = requireAdmin(token, ["SUPERADMIN", "VALIDADOR", "FINANZAS"]);
      const drv = state.conductores.find((c) => c.conductor_id === String(payload.conductor_id));
      if (!drv) throw new Error("Conductor no encontrado.");
      const accion = String(payload.accion || "");
      if (accion === "SUSPENDER") {
        drv.estado_verificacion = "SUSPENDIDO";
        drv.online = false;
        drv.motivo_decision = String(payload.motivo || "Suspendido desde Admin");
      } else if (accion === "REACTIVAR") {
        drv.estado_verificacion = "APROBADO";
        drv.motivo_decision = String(payload.motivo || "Reactivado en 1 clic");
      } else if (accion === "EXONERAR_COMISION") {
        const days = Number(payload.dias_exoneracion || 30);
        drv.exento_comision_hasta = new Date(Date.now() + days * 24 * 3600000).toISOString();
      }
      pushAuditLog(state, admin, `GESTION_CONDUCTOR_${accion}`, "Conductores", drv.conductor_id, payload);
      return { data: drv, mutated: true };
    }

    case "exportSheetCsv": {
      const admin = requireAdmin(token);
      const sheetName = String(payload.sheet_name || "Viajes");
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
        ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(",")),
      ];
      pushAuditLog(state, admin, "EXPORTAR_CSV", sheetName, sheetName, { filas: rows.length });
      return {
        data: {
          sheet_name: sheetName,
          filename: `${sheetName}_${now.slice(0, 10)}.csv`,
          csv: lines.join("\n"),
        },
        mutated: true,
      };
    }

    case "backupSpreadsheetToDrive": {
      const admin = requireAdmin(token, ["SUPERADMIN", "FINANZAS"]);
      const id = genId("BKP");
      const name = `Backup_VektoDrive_${now.slice(0, 16).replace(/[:T]/g, "_")}`;
      pushAuditLog(state, admin, "BACKUP_GOOGLE_DRIVE_1CLIC", "CLOUD_DB", id, { name });
      return {
        data: {
          backup_id: id,
          backup_name: name,
          backup_url: `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(state, null, 2))}`,
          creado_en: now,
        },
        mutated: true,
      };
    }

    case "getSheetsBackupBundle": {
      requireAdmin(token, ["SUPERADMIN", "FINANZAS"]);
      const sheetId = payload.spreadsheet_id ? String(payload.spreadsheet_id) : undefined;
      return {
        data: stateToSheetsBackupBundle(state, sheetId),
        mutated: expiredAny,
      };
    }

    case "getUsersDirectory": {
      requireAdmin(token);
      return {
        data: {
          pasajeros: state.pasajeros,
          conductores: state.conductores.map((c) => ({
            ...c,
            vehiculos: state.vehiculos.filter((v) => v.conductor_id === c.conductor_id),
          })),
        },
        mutated: expiredAny,
      };
    }

    case "adminCreatePassenger": {
      const admin = requireAdmin(token, ["SUPERADMIN", "SOPORTE", "VALIDADOR"]);
      const telefono = normalizeNicaraguaPhone(String(payload.telefono_ni || ""));
      if (state.pasajeros.some((p) => p.telefono_ni === telefono)) {
        throw new Error("Ya existe un pasajero registrado con ese número de celular.");
      }
      const nombre = String(payload.nombre || "").trim();
      const apellido = String(payload.apellido || "").trim();
      const password = String(payload.password || "").trim();
      if (!nombre || !apellido) throw new Error("Nombre y apellido son obligatorios.");
      if (password.length < 4) throw new Error("La contraseña debe tener al menos 4 caracteres.");
      let cedula = "";
      if (String(payload.cedula_numero || "").trim()) {
        cedula = validateNicaraguaCedula(String(payload.cedula_numero));
      }
      const created: Passenger = {
        pasajero_id: genId("PAS"),
        telefono_ni: telefono,
        nombre,
        apellido,
        correo: String(payload.correo || "").trim(),
        foto_url: "",
        cedula_numero: cedula,
        cedula_verificada: Boolean(cedula),
        contactos_emergencia: [],
        direcciones_favoritas: [],
        calificacion_promedio: 5.0,
        total_viajes: 0,
        estado: "ACTIVO",
        fecha_registro: now,
      };
      state.pasajeros.unshift(created);
      setUserPassword(state, "PASAJERO", created.pasajero_id, password);
      pushAuditLog(state, admin, "ALTA_MANUAL_PASAJERO", "Pasajeros", created.pasajero_id, {
        nombre: `${nombre} ${apellido}`,
        telefono,
      });
      const waMsg = `Hola ${nombre}, tu cuenta en Vekto Drive fue creada. Ingresa en https://vekto-drive-app.vercel.app con tu celular ${telefono} y contraseña: ${password}`;
      return {
        data: {
          pasajero: created,
          whatsapp_url: buildWhatsAppUrl(telefono, waMsg),
        },
        mutated: true,
      };
    }

    case "adminCreateDriver": {
      const admin = requireAdmin(token, ["SUPERADMIN", "VALIDADOR"]);
      const telefono = normalizeNicaraguaPhone(String(payload.telefono_ni || ""));
      if (state.conductores.some((c) => c.telefono_ni === telefono)) {
        throw new Error("Ya existe un conductor registrado con ese número de celular.");
      }
      const nombreCompleto = String(payload.nombre_completo || "").trim();
      const password = String(payload.password || "").trim();
      if (!nombreCompleto) throw new Error("El nombre completo es obligatorio.");
      if (password.length < 4) throw new Error("La contraseña debe tener al menos 4 caracteres.");
      const ciudadId = String(payload.ciudad_id || "GRANADA").toUpperCase();
      const city = state.config.ciudades.find((c) => c.ciudad_id === ciudadId);
      const modalidad = (payload.modalidad as Driver["modalidad"]) || "MOTO";
      const cedula = String(payload.cedula_numero || "").trim()
        ? validateNicaraguaCedula(String(payload.cedula_numero))
        : "";
      const veh = (payload.vehiculo || {}) as Partial<Vehicle>;
      const placa = String(veh.placa || "").trim()
        ? validateNicaraguaPlate(String(veh.placa))
        : "GR 00001";
      const aprobarInmediato = payload.aprobar_inmediato !== false;

      const conductorId = genId("CON");
      const vehiculoId = genId("VEH");
      const limit48h = new Date(Date.now() + 48 * 3600 * 1000).toISOString();

      const conductor: Driver = {
        conductor_id: conductorId,
        telefono_ni: telefono,
        nombre_completo: nombreCompleto,
        fecha_nacimiento: String(payload.fecha_nacimiento || "1995-01-01"),
        correo: String(payload.correo || "").trim(),
        ciudad_id: ciudadId,
        modalidad,
        app_navegacion_preferida: "WAZE",
        foto_perfil_url: "",
        cedula_numero: cedula,
        cedula_frente_url: "",
        cedula_reverso_url: "",
        selfie_cedula_url: "",
        record_policia_url: "",
        record_vencimiento: String(payload.record_vencimiento || "2027-12-31"),
        licencia_numero: String(payload.licencia_numero || "").toUpperCase(),
        licencia_categoria: String(
          payload.licencia_categoria || (modalidad === "MOTO" ? "Cat. 1 y 2 (Moto)" : "Cat. 3 (Auto)")
        ),
        licencia_vencimiento: String(payload.licencia_vencimiento || "2028-12-31"),
        licencia_frente_url: "",
        licencia_reverso_url: "",
        estado_verificacion: aprobarInmediato ? "APROBADO" : "EN_REVISION",
        fecha_envio_solicitud: now,
        fecha_limite_48h: limit48h,
        documentos_rechazados: [],
        motivo_decision: aprobarInmediato ? "Alta manual aprobada por Admin" : "",
        revisado_por: aprobarInmediato ? admin.email : "",
        fecha_decision: aprobarInmediato ? now : "",
        online: false,
        lat_actual: city?.lat_centro || 11.9344,
        lng_actual: city?.lng_centro || -85.956,
        ultima_actualizacion_gps: now,
        es_conductor_fundador: aprobarInmediato,
        exento_comision_hasta: "",
        saldo_billetera_nio: 0,
        calificacion_promedio: 5.0,
        total_viajes: 0,
      };

      const vehiculo: Vehicle = {
        vehiculo_id: vehiculoId,
        conductor_id: conductorId,
        tipo: veh.tipo || (modalidad === "MOTO" ? "MOTO" : "SEDAN"),
        marca: String(veh.marca || "Honda"),
        modelo: String(veh.modelo || (modalidad === "MOTO" ? "CB125" : "Sedán")),
        anio: Number(veh.anio || 2022),
        color: String(veh.color || "Negro"),
        placa,
        capacidad: Number(veh.capacidad || (modalidad === "MOTO" ? 1 : 4)),
        aire_acondicionado: Boolean(veh.aire_acondicionado),
        casco_extra: Boolean(veh.casco_extra ?? modalidad === "MOTO"),
        circulacion_url: "",
        soa_url: "",
        soa_vencimiento: String(veh.soa_vencimiento || "2027-12-31"),
        inspeccion_mecanica_url: "",
        foto_frontal_url: "",
        foto_trasera_url: "",
        foto_lateral_url: "",
        foto_interior_o_casco_url: "",
        activo: true,
      };

      state.conductores.unshift(conductor);
      state.vehiculos.unshift(vehiculo);
      setUserPassword(state, "CONDUCTOR", conductorId, password);
      pushAuditLog(state, admin, "ALTA_MANUAL_CONDUCTOR", "Conductores", conductorId, {
        nombre: nombreCompleto,
        telefono,
        placa,
        aprobado: aprobarInmediato,
      });
      const waMsg = `Hola ${nombreCompleto}, tu cuenta de Conductor en Vekto Drive fue registrada (${conductor.estado_verificacion}). Ingresa en https://vekto-drive-app.vercel.app (pestaña Conductor) con tu celular ${telefono} y contraseña: ${password}`;
      return {
        data: {
          conductor,
          vehiculo,
          whatsapp_url: buildWhatsAppUrl(telefono, waMsg),
        },
        mutated: true,
      };
    }

    case "adminResetUserPassword": {
      const admin = requireAdmin(token, ["SUPERADMIN", "SOPORTE", "VALIDADOR"]);
      const rol = String(payload.rol || "PASAJERO").toUpperCase() as "PASAJERO" | "CONDUCTOR";
      const usuarioId = String(payload.usuario_id || "");
      const newPassword = String(payload.nueva_password || "").trim();
      if (newPassword.length < 4) {
        throw new Error("La nueva contraseña debe tener al menos 4 caracteres.");
      }
      let telefono = "";
      let nombre = "";
      if (rol === "PASAJERO") {
        const pax = state.pasajeros.find((p) => p.pasajero_id === usuarioId);
        if (!pax) throw new Error("Pasajero no encontrado.");
        telefono = pax.telefono_ni;
        nombre = pax.nombre;
      } else {
        const drv = state.conductores.find((d) => d.conductor_id === usuarioId);
        if (!drv) throw new Error("Conductor no encontrado.");
        telefono = drv.telefono_ni;
        nombre = drv.nombre_completo;
      }
      setUserPassword(state, rol, usuarioId, newPassword);
      pushAuditLog(state, admin, "RESTABLECER_CONTRASENA", rol, usuarioId, {
        telefono,
      });
      const waMsg = `Hola ${nombre}, tu contraseña de Vekto Drive (${rol === "PASAJERO" ? "Pasajero" : "Conductor"}) fue restablecida. Tu nueva contraseña temporal es: ${newPassword}`;
      return {
        data: {
          ok: true,
          rol,
          usuario_id: usuarioId,
          whatsapp_url: buildWhatsAppUrl(telefono, waMsg),
        },
        mutated: true,
      };
    }

    case "adminUpdatePassenger": {
      const admin = requireAdmin(token, ["SUPERADMIN", "SOPORTE", "VALIDADOR"]);
      const pasajeroId = String(payload.pasajero_id || "");
      const idx = state.pasajeros.findIndex((p) => p.pasajero_id === pasajeroId);
      if (idx === -1) throw new Error("Pasajero no encontrado.");
      const prev = state.pasajeros[idx];
      const nextPhone = payload.telefono_ni
        ? normalizeNicaraguaPhone(String(payload.telefono_ni))
        : prev.telefono_ni;
      if (
        nextPhone !== prev.telefono_ni &&
        state.pasajeros.some((p) => p.pasajero_id !== pasajeroId && p.telefono_ni === nextPhone)
      ) {
        throw new Error("Ese número de celular ya pertenece a otro pasajero.");
      }
      const nextCedula = String(payload.cedula_numero ?? prev.cedula_numero).trim();
      const updated: Passenger = {
        ...prev,
        nombre: String(payload.nombre ?? prev.nombre).trim() || prev.nombre,
        apellido: String(payload.apellido ?? prev.apellido).trim() || prev.apellido,
        telefono_ni: nextPhone,
        correo: String(payload.correo ?? prev.correo).trim(),
        cedula_numero: nextCedula ? validateNicaraguaCedula(nextCedula) : "",
        cedula_verificada: Boolean(nextCedula),
        estado: (payload.estado as Passenger["estado"]) || prev.estado,
      };
      state.pasajeros[idx] = updated;
      pushAuditLog(state, admin, "EDITAR_PASAJERO", "Pasajeros", pasajeroId, {
        nombre: `${updated.nombre} ${updated.apellido}`,
        estado: updated.estado,
      });
      return { data: updated, mutated: true };
    }

    case "adminUpdateDriverAndVehicle": {
      const admin = requireAdmin(token, ["SUPERADMIN", "VALIDADOR", "FINANZAS"]);
      const conductorId = String(payload.conductor_id || "");
      const idx = state.conductores.findIndex((c) => c.conductor_id === conductorId);
      if (idx === -1) throw new Error("Conductor no encontrado.");
      const prev = state.conductores[idx];
      const nextPhone = payload.telefono_ni
        ? normalizeNicaraguaPhone(String(payload.telefono_ni))
        : prev.telefono_ni;
      if (
        nextPhone !== prev.telefono_ni &&
        state.conductores.some((c) => c.conductor_id !== conductorId && c.telefono_ni === nextPhone)
      ) {
        throw new Error("Ese número de celular ya pertenece a otro conductor.");
      }
      const nextCedula = String(payload.cedula_numero ?? prev.cedula_numero).trim();
      const nextEstado = (payload.estado_verificacion as Driver["estado_verificacion"]) || prev.estado_verificacion;
      const updatedDriver: Driver = {
        ...prev,
        nombre_completo: String(payload.nombre_completo ?? prev.nombre_completo).trim() || prev.nombre_completo,
        telefono_ni: nextPhone,
        correo: String(payload.correo ?? prev.correo).trim(),
        ciudad_id: String(payload.ciudad_id ?? prev.ciudad_id).toUpperCase(),
        modalidad: (payload.modalidad as Driver["modalidad"]) || prev.modalidad,
        cedula_numero: nextCedula ? validateNicaraguaCedula(nextCedula) : "",
        licencia_numero: String(payload.licencia_numero ?? prev.licencia_numero).trim().toUpperCase(),
        licencia_categoria: String(payload.licencia_categoria ?? prev.licencia_categoria).trim(),
        licencia_vencimiento: String(payload.licencia_vencimiento ?? prev.licencia_vencimiento).trim(),
        record_vencimiento: String(payload.record_vencimiento ?? prev.record_vencimiento).trim(),
        estado_verificacion: nextEstado,
        online: nextEstado === "SUSPENDIDO" || nextEstado === "RECHAZADO" ? false : prev.online,
        saldo_billetera_nio:
          payload.saldo_billetera_nio !== undefined
            ? Number(payload.saldo_billetera_nio)
            : prev.saldo_billetera_nio,
      };
      state.conductores[idx] = updatedDriver;

      let updatedVehicle: Vehicle | null = null;
      const vehPayload = payload.vehiculo as Partial<Vehicle> | undefined;
      if (vehPayload) {
        const vIdx = state.vehiculos.findIndex((v) => v.conductor_id === conductorId);
        if (vIdx >= 0) {
          const prevV = state.vehiculos[vIdx];
          const nextPlaca = String(vehPayload.placa ?? prevV.placa).trim();
          updatedVehicle = {
            ...prevV,
            tipo: (vehPayload.tipo as Vehicle["tipo"]) || prevV.tipo,
            marca: String(vehPayload.marca ?? prevV.marca).trim(),
            modelo: String(vehPayload.modelo ?? prevV.modelo).trim(),
            anio: vehPayload.anio !== undefined ? Number(vehPayload.anio) : prevV.anio,
            color: String(vehPayload.color ?? prevV.color).trim(),
            placa: nextPlaca ? validateNicaraguaPlate(nextPlaca) : prevV.placa,
            capacidad: vehPayload.capacidad !== undefined ? Number(vehPayload.capacidad) : prevV.capacidad,
            aire_acondicionado:
              vehPayload.aire_acondicionado !== undefined
                ? Boolean(vehPayload.aire_acondicionado)
                : prevV.aire_acondicionado,
            casco_extra:
              vehPayload.casco_extra !== undefined ? Boolean(vehPayload.casco_extra) : prevV.casco_extra,
            soa_vencimiento: String(vehPayload.soa_vencimiento ?? prevV.soa_vencimiento).trim(),
          };
          state.vehiculos[vIdx] = updatedVehicle;
        }
      }
      pushAuditLog(state, admin, "EDITAR_CONDUCTOR_VEHICULO", "Conductores", conductorId, {
        nombre: updatedDriver.nombre_completo,
        placa: updatedVehicle?.placa || "",
      });
      return { data: { conductor: updatedDriver, vehiculo: updatedVehicle }, mutated: true };
    }

    case "adminToggleBlockUser": {
      const admin = requireAdmin(token, ["SUPERADMIN", "SOPORTE", "VALIDADOR"]);
      const rol = String(payload.rol || "PASAJERO").toUpperCase() as "PASAJERO" | "CONDUCTOR";
      const usuarioId = String(payload.usuario_id || "");
      const bloquear = Boolean(payload.bloquear);
      if (rol === "PASAJERO") {
        const pax = state.pasajeros.find((p) => p.pasajero_id === usuarioId);
        if (!pax) throw new Error("Pasajero no encontrado.");
        pax.estado = bloquear ? "BLOQUEADO" : "ACTIVO";
        pushAuditLog(state, admin, bloquear ? "BLOQUEAR_PASAJERO" : "DESBLOQUEAR_PASAJERO", "Pasajeros", usuarioId, {
          estado: pax.estado,
        });
        return { data: pax, mutated: true };
      } else {
        const drv = state.conductores.find((d) => d.conductor_id === usuarioId);
        if (!drv) throw new Error("Conductor no encontrado.");
        drv.estado_verificacion = bloquear ? "SUSPENDIDO" : "APROBADO";
        if (bloquear) drv.online = false;
        drv.motivo_decision = bloquear ? "Bloqueado por administrador" : "Reactivado por administrador";
        drv.revisado_por = admin.email;
        drv.fecha_decision = now;
        pushAuditLog(state, admin, bloquear ? "BLOQUEAR_CONDUCTOR" : "DESBLOQUEAR_CONDUCTOR", "Conductores", usuarioId, {
          estado: drv.estado_verificacion,
        });
        return { data: drv, mutated: true };
      }
    }

    case "adminDeleteUser": {
      const admin = requireAdmin(token, ["SUPERADMIN"]);
      const rol = String(payload.rol || "PASAJERO").toUpperCase() as "PASAJERO" | "CONDUCTOR";
      const usuarioId = String(payload.usuario_id || "");
      if (rol === "PASAJERO") {
        const pax = state.pasajeros.find((p) => p.pasajero_id === usuarioId);
        if (!pax) throw new Error("Pasajero no encontrado.");
        state.pasajeros = state.pasajeros.filter((p) => p.pasajero_id !== usuarioId);
        if (state.user_credentials) delete state.user_credentials[`PASAJERO:${usuarioId}`];
        pushAuditLog(state, admin, "ELIMINAR_PASAJERO", "Pasajeros", usuarioId, {
          nombre: `${pax.nombre} ${pax.apellido}`,
          telefono: pax.telefono_ni,
        });
      } else {
        const drv = state.conductores.find((d) => d.conductor_id === usuarioId);
        if (!drv) throw new Error("Conductor no encontrado.");
        state.conductores = state.conductores.filter((d) => d.conductor_id !== usuarioId);
        state.vehiculos = state.vehiculos.filter((v) => v.conductor_id !== usuarioId);
        if (state.user_credentials) delete state.user_credentials[`CONDUCTOR:${usuarioId}`];
        pushAuditLog(state, admin, "ELIMINAR_CONDUCTOR", "Conductores", usuarioId, {
          nombre: drv.nombre_completo,
          telefono: drv.telefono_ni,
        });
      }
      return { data: { ok: true, rol, usuario_id: usuarioId }, mutated: true };
    }

    case "adminUpdateWalletMovement": {
      const admin = requireAdmin(token, ["SUPERADMIN", "FINANZAS"]);
      const movId = String(payload.movimiento_id || "");
      const idx = state.billetera.findIndex((m) => m.movimiento_id === movId);
      if (idx === -1) throw new Error("Movimiento financiero no encontrado.");
      const prev = state.billetera[idx];
      const nextTipo = (payload.tipo as WalletMovement["tipo"]) || prev.tipo;
      const nextMonto = payload.monto_nio !== undefined ? Number(payload.monto_nio) : prev.monto_nio;
      const nextEstado = (payload.estado as WalletMovement["estado"]) || prev.estado;

      // Calcular impacto exacto en saldo del conductor para evitar descuadres
      const signedEffect = (tipo: WalletMovement["tipo"], monto: number, estado: WalletMovement["estado"]) => {
        if (estado !== "APROBADO") return 0;
        const abs = Math.abs(monto);
        return tipo === "DESCUENTO_COMISION" ? -abs : abs;
      };
      const oldDelta = signedEffect(prev.tipo, prev.monto_nio, prev.estado);
      const newDelta = signedEffect(nextTipo, nextMonto, nextEstado);
      const diff = newDelta - oldDelta;

      const drv = state.conductores.find((d) => d.conductor_id === prev.conductor_id);
      if (drv && diff !== 0) {
        drv.saldo_billetera_nio = Number((drv.saldo_billetera_nio + diff).toFixed(2));
      }

      const updated: WalletMovement = {
        ...prev,
        tipo: nextTipo,
        monto_nio: nextTipo === "DESCUENTO_COMISION" ? -Math.abs(nextMonto) : Math.abs(nextMonto),
        banco: String(payload.banco ?? prev.banco).trim(),
        referencia_bancaria: String(payload.referencia_bancaria ?? prev.referencia_bancaria).trim(),
        estado: nextEstado,
        admin_revisor: admin.email,
      };
      state.billetera[idx] = updated;
      pushAuditLog(state, admin, "EDITAR_MOVIMIENTO_FINANCIERO", "Billetera_Movimientos", movId, {
        anterior: { monto: prev.monto_nio, estado: prev.estado },
        nuevo: { monto: updated.monto_nio, estado: updated.estado },
        ajuste_saldo: diff,
      });
      return { data: updated, mutated: true };
    }

    case "adminDeleteWalletMovement": {
      const admin = requireAdmin(token, ["SUPERADMIN", "FINANZAS"]);
      const movId = String(payload.movimiento_id || "");
      const mov = state.billetera.find((m) => m.movimiento_id === movId);
      if (!mov) throw new Error("Movimiento financiero no encontrado.");

      // Si estaba APROBADO, revertir automáticamente su efecto en el saldo del conductor
      if (mov.estado === "APROBADO") {
        const drv = state.conductores.find((d) => d.conductor_id === mov.conductor_id);
        if (drv) {
          const abs = Math.abs(mov.monto_nio);
          const revert = mov.tipo === "DESCUENTO_COMISION" ? abs : -abs;
          drv.saldo_billetera_nio = Number((drv.saldo_billetera_nio + revert).toFixed(2));
        }
      }
      state.billetera = state.billetera.filter((m) => m.movimiento_id !== movId);
      pushAuditLog(state, admin, "ELIMINAR_MOVIMIENTO_FINANCIERO", "Billetera_Movimientos", movId, {
        conductor_id: mov.conductor_id,
        tipo: mov.tipo,
        monto_nio: mov.monto_nio,
        estado_previo: mov.estado,
      });
      return { data: { ok: true, movimiento_id: movId }, mutated: true };
    }

    case "adminDeleteCoupon": {
      const admin = requireAdmin(token, ["SUPERADMIN", "FINANZAS"]);
      const cuponId = String(payload.cupon_id || "");
      const found = state.cupones.find((c) => c.cupon_id === cuponId);
      if (!found) throw new Error("Cupón no encontrado.");
      state.cupones = state.cupones.filter((c) => c.cupon_id !== cuponId);
      pushAuditLog(state, admin, "ELIMINAR_CUPON", "Cupones_Referidos", cuponId, {
        codigo: found.codigo,
      });
      return { data: { ok: true, cupon_id: cuponId }, mutated: true };
    }

    // ==================== SESIÓN ÚNICA + BUNDLES BFF ULTRARRÁPIDOS ====================
    case "logoutUserSession": {
      const rol = String(payload.rol || "").toUpperCase() as "PASAJERO" | "CONDUCTOR";
      const uid = String(payload.usuario_id || "");
      const sid = String(payload.session_id || "");
      if (state.active_sessions && uid && rol) {
        const key = `${rol}:${uid}`;
        if (!sid || state.active_sessions[key]?.session_id === sid) {
          delete state.active_sessions[key];
          if (rol === "CONDUCTOR") {
            const drv = state.conductores.find((d) => d.conductor_id === uid);
            if (drv) drv.online = false;
          }
          return { data: { ok: true }, mutated: true };
        }
      }
      return { data: { ok: true }, mutated: expiredAny };
    }

    case "getPassengerLiveBundle": {
      const pasajeroId = String(payload.pasajero_id || "");
      const sessionId = String(payload.session_id || "");
      const activeRideId = String(payload.active_ride_id || "");
      const pax = state.pasajeros.find((p) => p.pasajero_id === pasajeroId) || null;
      const valid = pax ? isSessionValid(state, "PASAJERO", pasajeroId, sessionId) : false;
      if (!valid || !pax || pax.estado !== "ACTIVO") {
        return {
          data: {
            session_valid: false,
            reason:
              !pax
                ? "Cuenta no encontrada."
                : pax.estado !== "ACTIVO"
                ? "Tu cuenta fue bloqueada o suspendida."
                : "Tu cuenta inició sesión en otro dispositivo. Solo se permite una sesión activa a la vez.",
            state_version: state.state_version || 1,
          },
          mutated: expiredAny,
        };
      }

      const history = state.viajes.filter((v) => v.pasajero_id === pasajeroId);
      const openRide =
        (activeRideId ? history.find((r) => r.viaje_id === activeRideId) : null) ||
        history.find((r) =>
          ["BUSCANDO", "ASIGNADO", "CONDUCTOR_LLEGO", "EN_CURSO"].includes(r.estado)
        ) ||
        null;

      const rideForDetail = openRide && !["COMPLETADO", "CANCELADO"].includes(openRide.estado)
        ? openRide
        : activeRideId
        ? history.find((r) => r.viaje_id === activeRideId && r.estado === "COMPLETADO") || null
        : null;

      const ofertas =
        rideForDetail && rideForDetail.estado === "BUSCANDO"
          ? state.ofertas
              .filter((o) => o.viaje_id === rideForDetail.viaje_id && o.estado === "PENDIENTE")
              .map((o) => ({
                ...o,
                conductor: state.conductores.find((d) => d.conductor_id === o.conductor_id) || null,
                vehiculo: state.vehiculos.find((v) => v.vehiculo_id === o.vehiculo_id) || null,
              }))
          : [];

      const conductor = rideForDetail?.conductor_id
        ? state.conductores.find((d) => d.conductor_id === rideForDetail.conductor_id) || null
        : null;
      const vehiculo = rideForDetail?.vehiculo_id
        ? state.vehiculos.find((v) => v.vehiculo_id === rideForDetail.vehiculo_id) || null
        : null;
      const unreadTripChat = rideForDetail
        ? state.chat_viajes.filter(
            (m) => m.viaje_id === rideForDetail.viaje_id && m.remitente_rol === "CONDUCTOR" && !m.leido
          ).length
        : 0;

      return {
        data: {
          session_valid: true,
          state_version: state.state_version || 1,
          pasajero: pax,
          ride: rideForDetail,
          ofertas,
          conductor,
          vehiculo,
          unread_trip_chat: unreadTripChat,
          ride_history: history.slice(0, 30),
          notifications: getUserNotifications(state, "PASAJERO", pasajeroId),
        },
        mutated: expiredAny,
      };
    }

    case "getDriverLiveBundle": {
      const conductorId = String(payload.conductor_id || "");
      const sessionId = String(payload.session_id || "");
      const drv = state.conductores.find((d) => d.conductor_id === conductorId) || null;
      const valid = drv ? isSessionValid(state, "CONDUCTOR", conductorId, sessionId) : false;
      if (!valid || !drv || drv.estado_verificacion === "SUSPENDIDO") {
        return {
          data: {
            session_valid: false,
            reason:
              !drv
                ? "Cuenta de conductor no encontrada."
                : drv.estado_verificacion === "SUSPENDIDO"
                ? "Tu cuenta fue suspendida por el administrador."
                : "Tu cuenta de conductor inició sesión en otro dispositivo. Solo se permite una sesión activa.",
            state_version: state.state_version || 1,
          },
          mutated: expiredAny,
        };
      }

      const vehiculos = state.vehiculos.filter((v) => v.conductor_id === conductorId && v.activo);
      const city = state.config.ciudades.find((c) => c.ciudad_id === drv.ciudad_id);
      const history = state.viajes.filter((v) => v.conductor_id === conductorId);
      const completed = history.filter((v) => v.estado === "COMPLETADO");
      const activeRide =
        history.find((v) => ["ASIGNADO", "CONDUCTOR_LLEGO", "EN_CURSO"].includes(v.estado)) || null;

      const activeRidePassenger = activeRide
        ? state.pasajeros.find((p) => p.pasajero_id === activeRide.pasajero_id) || null
        : null;
      const unreadTripChat = activeRide
        ? state.chat_viajes.filter(
            (m) => m.viaje_id === activeRide.viaje_id && m.remitente_rol === "PASAJERO" && !m.leido
          ).length
        : 0;

      const availableRides = state.viajes
        .filter((v) => {
          if (v.estado !== "BUSCANDO") return false;
          if (v.ciudad_id !== drv.ciudad_id) return false;
          const reqCat = v.tipo_servicio === "CARRO" || v.tipo_servicio === "CARRO_AC" ? "CARRO" : "MOTO";
          if (drv.modalidad !== "AMBOS" && drv.modalidad !== reqCat) return false;
          return true;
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

      const pendingOffers = state.ofertas.filter(
        (o) => o.conductor_id === conductorId && o.estado === "PENDIENTE"
      );

      const movs = state.billetera.filter((m) => m.conductor_id === conductorId);
      const gananciasTotales = completed.reduce((sum, r) => sum + r.ganancia_neta_conductor_nio, 0);
      const ahorro0 = completed
        .filter((r) => r.modo_lanzamiento_aplicado)
        .reduce((sum, r) => sum + Math.round(r.precio_final_nio * 0.1), 0);

      const wallet = {
        conductor_id: conductorId,
        saldo_billetera_nio: drv.saldo_billetera_nio,
        modo_lanzamiento_gratis:
          Boolean(city?.modo_lanzamiento_gratis) || state.config.global.modo_lanzamiento_global,
        es_conductor_fundador: drv.es_conductor_fundador,
        exento_comision_hasta: drv.exento_comision_hasta,
        saldo_minimo_requerido_nio: city?.saldo_minimo_billetera_nio || 50,
        ganancias_totales_nio: gananciasTotales,
        ahorro_comision_0_pct_nio: ahorro0,
        cuentas_bancarias: state.config.cuentas_bancarias.filter((b) => b.activa),
        movimientos: movs,
      };

      const expenses = (state.gastos_conductores || []).filter(
        (g) => g.conductor_id === conductorId
      );

      const policeLocked = isPoliceRecordExpiredLock(drv);
      let forcedOffline = false;
      if (policeLocked && drv.online) {
        drv.online = false;
        forcedOffline = true;
      }

      return {
        data: {
          session_valid: true,
          state_version: state.state_version || 1,
          conductor: drv,
          vehiculos,
          wallet,
          police_record_locked: policeLocked,
          available_rides: policeLocked ? [] : availableRides,
          pending_offers: pendingOffers,
          active_ride: activeRide,
          active_ride_passenger: activeRidePassenger
            ? {
                pasajero_id: activeRidePassenger.pasajero_id,
                nombre: `${activeRidePassenger.nombre} ${activeRidePassenger.apellido}`,
                telefono_ni: activeRidePassenger.telefono_ni,
                calificacion_promedio: activeRidePassenger.calificacion_promedio,
                total_viajes: activeRidePassenger.total_viajes,
              }
            : null,
          unread_trip_chat: unreadTripChat,
          ride_history: history.slice(0, 50),
          expenses: expenses.slice(0, 50),
          notifications: getUserNotifications(state, "CONDUCTOR", conductorId),
        },
        mutated: expiredAny || forcedOffline,
      };
    }

    // ==================== GASTOS DEL CONDUCTOR Y RÉCORD DE POLICÍA 5 DÍAS HÁBILES ====================
    case "addDriverExpense": {
      const conductorId = String(payload.conductor_id || "");
      const monto = Number(payload.monto_nio || 0);
      if (!conductorId || !Number.isFinite(monto) || monto <= 0) {
        throw new Error("Ingresa un monto de gasto válido en C$.");
      }
      if (!state.gastos_conductores) state.gastos_conductores = [];
      const item: DriverExpense = {
        gasto_id: genId("GAS"),
        conductor_id: conductorId,
        categoria: (payload.categoria as DriverExpense["categoria"]) || "COMBUSTIBLE",
        descripcion: String(payload.descripcion || "Gasto operativo").trim(),
        monto_nio: monto,
        creado_en: now,
      };
      state.gastos_conductores.unshift(item);
      return { data: item, mutated: true };
    }

    case "deleteDriverExpense": {
      const gastoId = String(payload.gasto_id || "");
      const conductorId = String(payload.conductor_id || "");
      if (state.gastos_conductores) {
        state.gastos_conductores = state.gastos_conductores.filter(
          (g) => !(g.gasto_id === gastoId && g.conductor_id === conductorId)
        );
      }
      return { data: { ok: true }, mutated: true };
    }

    case "uploadDriverPoliceRecord": {
      const conductorId = String(payload.conductor_id || "");
      const recordUrl = String(payload.record_policia_url || "").trim();
      const fechaEmision = String(payload.record_emision || "").trim();
      const recordVenc = String(payload.record_vencimiento || "").trim();
      const drv = state.conductores.find((d) => d.conductor_id === conductorId);
      if (!drv) throw new Error("Conductor no encontrado.");
      if (!recordUrl) throw new Error("Debes adjuntar la foto de tu Récord de Policía.");
      if (fechaEmision) {
        const diffDays = (Date.now() - new Date(fechaEmision).getTime()) / (1000 * 3600 * 24);
        if (diffDays > 95) {
          throw new Error("El Récord de Policía debe tener máximo 3 meses de emisión.");
        }
      }
      drv.record_policia_url = recordUrl;
      if (fechaEmision) drv.record_policia_emision = fechaEmision;
      if (recordVenc) drv.record_vencimiento = recordVenc;
      // Queda en revisión hasta que el Administrador lo apruebe (si el plazo de 5 días ya venció, sigue bloqueado hasta aprobación)
      drv.record_policia_pendiente = true;
      drv.record_policia_estado = "EN_REVISION";
      if (!state.notificaciones) state.notificaciones = [];
      state.notificaciones.unshift({
        notificacion_id: genId("NOTIF"),
        destinatario_rol: "USUARIO",
        destinatario_id: conductorId,
        titulo: "📋 Récord de Policía enviado a revisión",
        mensaje:
          "Recibimos tu Récord de Policía actualizado. Nuestro equipo lo revisará a la brevedad y te notificaremos en cuanto quede aprobado.",
        tipo: "DOCUMENTO",
        leido_por: [],
        creado_por: "Sistema Vekto Drive",
        creado_en: now,
      });
      return { data: drv, mutated: true };
    }

    case "approveDriverPoliceRecord": {
      const admin = requireAdmin(token, ["SUPERADMIN", "VALIDADOR"]);
      const conductorId = String(payload.conductor_id || "");
      const drv = state.conductores.find((d) => d.conductor_id === conductorId);
      if (!drv) throw new Error("Conductor no encontrado.");
      drv.record_policia_pendiente = false;
      drv.record_policia_estado = "APROBADO";
      drv.record_policia_limite = "";
      if (!state.notificaciones) state.notificaciones = [];
      state.notificaciones.unshift({
        notificacion_id: genId("NOTIF"),
        destinatario_rol: "USUARIO",
        destinatario_id: conductorId,
        titulo: "✅ Récord de Policía Aprobado",
        mensaje:
          "Tu Récord de Policía fue verificado y aprobado. Tu cuenta está 100% habilitada para conectarte y realizar viajes.",
        tipo: "DOCUMENTO",
        leido_por: [],
        creado_por: admin.nombre,
        creado_en: now,
      });
      pushAuditLog(state, admin, "APROBAR_RECORD_POLICIA", "Conductores", conductorId, {});
      return { data: drv, mutated: true };
    }

    case "rejectDriverPoliceRecord": {
      const admin = requireAdmin(token, ["SUPERADMIN", "VALIDADOR"]);
      const conductorId = String(payload.conductor_id || "");
      const motivo = String(
        payload.motivo || "Foto borrosa o Récord de Policía con más de 3 meses de emisión."
      );
      const drv = state.conductores.find((d) => d.conductor_id === conductorId);
      if (!drv) throw new Error("Conductor no encontrado.");
      drv.record_policia_pendiente = true;
      drv.record_policia_estado = "RECHAZADO";
      if (isPoliceRecordExpiredLock(drv)) {
        drv.online = false;
      }
      if (!state.notificaciones) state.notificaciones = [];
      state.notificaciones.unshift({
        notificacion_id: genId("NOTIF"),
        destinatario_rol: "USUARIO",
        destinatario_id: conductorId,
        titulo: "⚠️ Récord de Policía observado — Sube una nueva foto",
        mensaje: `Motivo: ${motivo}. Sube tu Récord actualizado (máx. 3 meses de emisión) desde tu Perfil.`,
        tipo: "ALERTA",
        leido_por: [],
        creado_por: admin.nombre,
        creado_en: now,
      });
      pushAuditLog(state, admin, "RECHAZAR_RECORD_POLICIA", "Conductores", conductorId, { motivo });
      return { data: drv, mutated: true };
    }

    // ==================== NOTIFICACIONES EN VIVO (ADMIN -> CONDUCTORES / PASAJEROS) ====================
    case "markNotificationsRead": {
      const userId = String(payload.usuario_id || "");
      if (!userId || !state.notificaciones) return { data: { ok: true }, mutated: expiredAny };
      let changed = false;
      state.notificaciones.forEach((n) => {
        if (!n.leido_por.includes(userId)) {
          n.leido_por.push(userId);
          changed = true;
        }
      });
      return { data: { ok: true }, mutated: expiredAny || changed };
    }

    case "adminGetNotifications": {
      requireAdmin(token);
      return { data: state.notificaciones || [], mutated: expiredAny };
    }

    case "adminSendNotification": {
      const admin = requireAdmin(token, ["SUPERADMIN", "SOPORTE", "VALIDADOR"]);
      const titulo = String(payload.titulo || "").trim();
      const mensaje = String(payload.mensaje || "").trim();
      if (!titulo || !mensaje) throw new Error("Título y mensaje son obligatorios.");
      if (!state.notificaciones) state.notificaciones = [];
      const item: AppNotification = {
        notificacion_id: genId("NOTIF"),
        destinatario_rol:
          (payload.destinatario_rol as AppNotification["destinatario_rol"]) || "TODOS",
        destinatario_id: String(payload.destinatario_id || "").trim(),
        titulo,
        mensaje,
        tipo: (payload.tipo as AppNotification["tipo"]) || "INFO",
        leido_por: [],
        creado_por: admin.nombre,
        creado_en: now,
      };
      state.notificaciones.unshift(item);
      if (state.notificaciones.length > 120) {
        state.notificaciones = state.notificaciones.slice(0, 120);
      }
      pushAuditLog(state, admin, "ENVIAR_NOTIFICACION", "Notificaciones", item.notificacion_id, {
        destinatario_rol: item.destinatario_rol,
        titulo: item.titulo,
      });
      return { data: item, mutated: true };
    }

    case "getCouponsAndLogs": {
      requireAdmin(token);
      return {
        data: {
          cupones: state.cupones,
          recargas: state.billetera,
          logs: state.admins_logs.slice(0, 80),
        },
        mutated: expiredAny,
      };
    }

    case "upsertCoupon": {
      const admin = requireAdmin(token, ["SUPERADMIN", "FINANZAS"]);
      const c = (payload.cupon || payload) as Coupon;
      const item: Coupon = {
        ...c,
        cupon_id: c.cupon_id || genId("CUP"),
        codigo: c.codigo.trim().toUpperCase(),
        creado_en: c.creado_en || now,
      };
      const idx = state.cupones.findIndex((x) => x.cupon_id === item.cupon_id);
      if (idx >= 0) state.cupones[idx] = item;
      else state.cupones.unshift(item);
      pushAuditLog(state, admin, "UPSERT_CUPON", "Cupones_Referidos", item.cupon_id, item);
      return { data: item, mutated: true };
    }

    default:
      throw new Error(`Acción no reconocida: ${action}`);
  }
}
