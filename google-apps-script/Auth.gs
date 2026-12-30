/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — AUTENTICACIÓN Y PERFILES (Auth.gs)
 * ============================================================================
 */

/**
 * Verifica que el token corresponda a un administrador con rol autorizado.
 */
function requireAdminRole(adminSession, allowedRoles) {
  if (!adminSession || adminSession.tipo !== "ADMIN") {
    throw new Error("Acceso denegado: se requiere sesión de administrador válida.");
  }
  if (allowedRoles && allowedRoles.length > 0) {
    if (adminSession.rol !== "SUPERADMIN" && allowedRoles.indexOf(adminSession.rol) === -1) {
      throw new Error("Permisos insuficientes para rol " + adminSession.rol + ".");
    }
  }
}

/**
 * Login seguro para WebApp Admin (email + contraseña SHA-256).
 */
function handleLoginAdmin(payload) {
  const email = String(payload.email || "").trim().toLowerCase();
  const password = String(payload.password || "");
  if (!email || !password) {
    throw new Error("Ingresa correo y contraseña de administrador.");
  }

  const admins = sheetToObjects(SHEETS.ADMINS_USUARIOS);
  let matched = null;
  for (let i = 0; i < admins.length; i++) {
    if (String(admins[i].email).trim().toLowerCase() === email) {
      matched = admins[i];
      break;
    }
  }
  if (!matched || !toBool(matched.activo)) {
    throw new Error("Credenciales inválidas o cuenta desactivada.");
  }
  if (matched.password_hash !== sha256Hex(password)) {
    throw new Error("Credenciales inválidas.");
  }

  const now = nowIsoNI();
  updateRowByKey(SHEETS.ADMINS_USUARIOS, "admin_id", matched.admin_id, {
    ultimo_acceso: now
  });

  const sessionPayload = {
    tipo: "ADMIN",
    admin_id: matched.admin_id,
    nombre: matched.nombre,
    email: matched.email,
    rol: matched.rol
  };
  const token = signSessionToken(sessionPayload);

  logAdminAction(matched.email, matched.rol, "LOGIN_ADMIN", SHEETS.ADMINS_USUARIOS, matched.admin_id, {
    ultimo_acceso: now
  });

  return {
    token: token,
    admin: sessionPayload
  };
}

/**
 * Solicita código OTP (+505) para Pasajero (en piloto devuelve código sandbox verificable).
 */
function handleRequestPassengerOtp(payload) {
  const telefono = normalizeNicaraguaPhone(payload.telefono_ni);
  const otp = String(Math.floor(1000 + Math.random() * 9000));
  const cache = CacheService.getScriptCache();
  cache.put("OTP_" + telefono, otp, 600);

  return {
    telefono_ni: telefono,
    otp_sandbox: otp,
    expira_segundos: 600,
    mensaje: "Código OTP enviado (Modo Piloto Nicaragua)."
  };
}

/**
 * Verifica OTP o PIN y autentica/registra al Pasajero.
 */
function handleAuthPassenger(payload) {
  const telefono = normalizeNicaraguaPhone(payload.telefono_ni);
  const pin = String(payload.pin || payload.otp || "1234").trim();

  return withScriptLock(function () {
    const pasajeros = sheetToObjects(SHEETS.PASAJEROS);
    let existing = null;
    for (let i = 0; i < pasajeros.length; i++) {
      if (String(pasajeros[i].telefono_ni).trim() === telefono) {
        existing = pasajeros[i];
        break;
      }
    }

    if (existing) {
      if (existing.estado === "BLOQUEADO" || existing.estado === "SUSPENDIDO") {
        throw new Error("Tu cuenta se encuentra suspendida. Contacta al Chat de Soporte.");
      }
      const cacheOtp = CacheService.getScriptCache().get("OTP_" + telefono);
      const validPin = existing.pin_hash === sha256Hex(pin) || (cacheOtp && cacheOtp === pin);
      if (!validPin) {
        throw new Error("PIN o código OTP incorrecto.");
      }

      const token = signSessionToken({
        tipo: "PASAJERO",
        pasajero_id: existing.pasajero_id,
        telefono_ni: existing.telefono_ni
      });
      return { token: token, pasajero: sanitizePassenger(existing), es_nuevo: false };
    }

    const nombre = String(payload.nombre || "").trim();
    const apellido = String(payload.apellido || "").trim();
    if (!nombre || !apellido) {
      throw new Error("Para registrarte como pasajero nuevo ingresa nombre y apellido.");
    }

    const newPassenger = {
      pasajero_id: generateId("PAS"),
      telefono_ni: telefono,
      pin_hash: sha256Hex(pin),
      nombre: nombre,
      apellido: apellido,
      correo: String(payload.correo || "").trim(),
      foto_url: payload.foto_base64
        ? uploadBase64ImageToDrive("SOPORTE", "PASAJEROS", "perfil", payload.foto_base64)
        : "",
      cedula_numero: payload.cedula_numero ? validateNicaraguaCedula(payload.cedula_numero) : "",
      cedula_verificada: false,
      contactos_emergencia_json: JSON.stringify(payload.contactos_emergencia || []),
      direcciones_favoritas_json: JSON.stringify(payload.direcciones_favoritas || []),
      calificacion_promedio: 5.0,
      total_viajes: 0,
      estado: "ACTIVO",
      fecha_registro: nowIsoNI()
    };

    appendObjectRow(SHEETS.PASAJEROS, newPassenger);
    const token = signSessionToken({
      tipo: "PASAJERO",
      pasajero_id: newPassenger.pasajero_id,
      telefono_ni: newPassenger.telefono_ni
    });
    return { token: token, pasajero: sanitizePassenger(newPassenger), es_nuevo: true };
  });
}

/**
 * Actualiza perfil, contactos de emergencia (máx. 3), direcciones favoritas y cédula del pasajero.
 */
function handleUpdatePassengerProfile(payload) {
  const pasajeroId = payload.pasajero_id;
  if (!pasajeroId) throw new Error("pasajero_id es obligatorio.");

  return withScriptLock(function () {
    const patch = {};
    if (payload.nombre !== undefined) patch.nombre = String(payload.nombre).trim();
    if (payload.apellido !== undefined) patch.apellido = String(payload.apellido).trim();
    if (payload.correo !== undefined) patch.correo = String(payload.correo).trim();
    if (payload.cedula_numero !== undefined && payload.cedula_numero !== "") {
      patch.cedula_numero = validateNicaraguaCedula(payload.cedula_numero);
      patch.cedula_verificada = true;
    }
    if (Array.isArray(payload.contactos_emergencia)) {
      patch.contactos_emergencia_json = JSON.stringify(payload.contactos_emergencia.slice(0, 3));
    }
    if (Array.isArray(payload.direcciones_favoritas)) {
      patch.direcciones_favoritas_json = JSON.stringify(payload.direcciones_favoritas);
    }
    if (payload.foto_base64) {
      patch.foto_url = uploadBase64ImageToDrive("SOPORTE", pasajeroId, "foto_pasajero", payload.foto_base64);
    }

    const updated = updateRowByKey(SHEETS.PASAJEROS, "pasajero_id", pasajeroId, patch);
    if (!updated) throw new Error("Pasajero no encontrado.");
    return sanitizePassenger(updated);
  });
}

/**
 * Login de Conductor (+505 + contraseña) devolviendo expediente, vehículo y estado SLA 48h.
 */
function handleLoginDriver(payload) {
  const telefono = normalizeNicaraguaPhone(payload.telefono_ni);
  const password = String(payload.password || "");
  if (!password) throw new Error("Ingresa tu contraseña de conductor.");

  const conductores = sheetToObjects(SHEETS.CONDUCTORES);
  let driver = null;
  for (let i = 0; i < conductores.length; i++) {
    if (String(conductores[i].telefono_ni).trim() === telefono) {
      driver = conductores[i];
      break;
    }
  }
  if (!driver || driver.password_hash !== sha256Hex(password)) {
    throw new Error("Teléfono o contraseña de conductor incorrectos.");
  }

  const vehicles = sheetToObjects(SHEETS.VEHICULOS).filter(function (v) {
    return v.conductor_id === driver.conductor_id && toBool(v.activo);
  });

  const token = signSessionToken({
    tipo: "CONDUCTOR",
    conductor_id: driver.conductor_id,
    telefono_ni: driver.telefono_ni
  });

  return {
    token: token,
    conductor: sanitizeDriver(driver),
    vehiculos: vehicles
  };
}

function sanitizePassenger(p) {
  const copy = Object.assign({}, p);
  delete copy.pin_hash;
  delete copy._rowIndex;
  try {
    copy.contactos_emergencia =
      typeof copy.contactos_emergencia_json === "string" && copy.contactos_emergencia_json
        ? JSON.parse(copy.contactos_emergencia_json)
        : [];
  } catch (e) {
    copy.contactos_emergencia = [];
  }
  try {
    copy.direcciones_favoritas =
      typeof copy.direcciones_favoritas_json === "string" && copy.direcciones_favoritas_json
        ? JSON.parse(copy.direcciones_favoritas_json)
        : [];
  } catch (e) {
    copy.direcciones_favoritas = [];
  }
  copy.cedula_verificada = toBool(copy.cedula_verificada);
  copy.calificacion_promedio = toNum(copy.calificacion_promedio, 5);
  copy.total_viajes = toNum(copy.total_viajes, 0);
  return copy;
}

function sanitizeDriver(d) {
  const copy = Object.assign({}, d);
  delete copy.password_hash;
  delete copy._rowIndex;
  try {
    copy.documentos_rechazados =
      typeof copy.documentos_rechazados_json === "string" && copy.documentos_rechazados_json
        ? JSON.parse(copy.documentos_rechazados_json)
        : [];
  } catch (e) {
    copy.documentos_rechazados = [];
  }
  copy.online = toBool(copy.online);
  copy.es_conductor_fundador = toBool(copy.es_conductor_fundador);
  copy.saldo_billetera_nio = toNum(copy.saldo_billetera_nio, 0);
  copy.calificacion_promedio = toNum(copy.calificacion_promedio, 5);
  copy.total_viajes = toNum(copy.total_viajes, 0);
  copy.lat_actual = toNum(copy.lat_actual, 0);
  copy.lng_actual = toNum(copy.lng_actual, 0);
  return copy;
}
