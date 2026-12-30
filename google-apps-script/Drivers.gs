/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — CONDUCTORES, DOCUMENTOS INDRIVE NI Y SLA 48H (Drivers.gs)
 * ============================================================================
 */

/**
 * Envía el registro completo de un conductor (Wizard Moto / Carro / Ambos),
 * sube sus documentos a Google Drive (/Piloto_Movilidad_NI/Conductores/{ID}/),
 * valida requisitos de Nicaragua y activa el temporizador SLA de 48 horas.
 */
function handleSubmitDriverApplication(payload) {
  const telefono = normalizeNicaraguaPhone(payload.telefono_ni);
  const cedula = validateNicaraguaCedula(payload.cedula_numero);
  const veh = payload.vehiculo || {};
  const placa = validateNicaraguaPlate(veh.placa);

  if (!payload.nombre_completo || !payload.fecha_nacimiento || !payload.ciudad_id) {
    throw new Error("nombre_completo, fecha_nacimiento y ciudad_id son obligatorios.");
  }

  // Verificar mayoría de edad (>= 18 años)
  const birth = new Date(payload.fecha_nacimiento);
  const ageYears = (Date.now() - birth.getTime()) / (365.25 * 24 * 3600 * 1000);
  if (isNaN(ageYears) || ageYears < 18) {
    throw new Error("Debes ser mayor de 18 años para registrarte como conductor.");
  }

  // Verificar antigüedad máxima del vehículo según Config_Global
  const globalCfg = getGlobalConfigMap();
  const maxAge = toNum(globalCfg.antiguedad_max_vehiculo_anios, 15);
  const currentYear = new Date().getFullYear();
  const vehYear = toNum(veh.anio, currentYear);
  if (currentYear - vehYear > maxAge) {
    throw new Error(
      "El año del vehículo excede la antigüedad máxima permitida (" + maxAge + " años)."
    );
  }

  return withScriptLock(function () {
    const existingDrivers = sheetToObjects(SHEETS.CONDUCTORES);
    for (let i = 0; i < existingDrivers.length; i++) {
      if (String(existingDrivers[i].telefono_ni).trim() === telefono) {
        throw new Error("Ya existe una cuenta de conductor con ese teléfono.");
      }
    }

    const conductorId = generateId("CON");
    const vehiculoId = generateId("VEH");
    const now = nowIsoNI();
    const slaHoras = toNum(globalCfg.sla_verificacion_horas, 48);
    const fechaLimite48h = addHoursIsoNI(new Date(), slaHoras);

    const resolveDoc = function (urlOrBase64, fileName) {
      if (!urlOrBase64) return "";
      return uploadBase64ImageToDrive("CONDUCTORES", conductorId, fileName, urlOrBase64);
    };

    const driverRow = {
      conductor_id: conductorId,
      telefono_ni: telefono,
      password_hash: sha256Hex(payload.password || "123456"),
      nombre_completo: String(payload.nombre_completo).trim(),
      fecha_nacimiento: payload.fecha_nacimiento,
      correo: String(payload.correo || "").trim(),
      ciudad_id: String(payload.ciudad_id).trim().toUpperCase(),
      modalidad: String(payload.modalidad || "MOTO").toUpperCase(),
      app_navegacion_preferida: payload.app_navegacion_preferida || "WAZE",
      foto_perfil_url: resolveDoc(payload.foto_perfil_url, "foto_perfil"),
      cedula_numero: cedula,
      cedula_frente_url: resolveDoc(payload.cedula_frente_url, "cedula_frente"),
      cedula_reverso_url: resolveDoc(payload.cedula_reverso_url, "cedula_reverso"),
      selfie_cedula_url: resolveDoc(payload.selfie_cedula_url, "selfie_cedula"),
      record_policia_url: resolveDoc(payload.record_policia_url, "record_policia"),
      record_vencimiento: payload.record_vencimiento || "",
      licencia_numero: String(payload.licencia_numero || "").trim().toUpperCase(),
      licencia_categoria: String(payload.licencia_categoria || "").trim(),
      licencia_vencimiento: payload.licencia_vencimiento || "",
      licencia_frente_url: resolveDoc(payload.licencia_frente_url, "licencia_frente"),
      licencia_reverso_url: resolveDoc(payload.licencia_reverso_url, "licencia_reverso"),
      estado_verificacion: "EN_REVISION",
      fecha_envio_solicitud: now,
      fecha_limite_48h: fechaLimite48h,
      documentos_rechazados_json: "[]",
      motivo_decision: "",
      revisado_por: "",
      fecha_decision: "",
      online: false,
      lat_actual: toNum(payload.lat_actual, 0),
      lng_actual: toNum(payload.lng_actual, 0),
      ultima_actualizacion_gps: now,
      es_conductor_fundador: false,
      exento_comision_hasta: "",
      saldo_billetera_nio: 0,
      calificacion_promedio: 5.0,
      total_viajes: 0
    };

    const vehicleRow = {
      vehiculo_id: vehiculoId,
      conductor_id: conductorId,
      tipo: String(veh.tipo || (driverRow.modalidad === "MOTO" ? "MOTO" : "SEDAN")).toUpperCase(),
      marca: String(veh.marca || "").trim(),
      modelo: String(veh.modelo || "").trim(),
      anio: vehYear,
      color: String(veh.color || "").trim(),
      placa: placa,
      capacidad: toNum(veh.capacidad, driverRow.modalidad === "MOTO" ? 1 : 4),
      aire_acondicionado: toBool(veh.aire_acondicionado),
      casco_extra: toBool(veh.casco_extra),
      circulacion_url: resolveDoc(veh.circulacion_url, "circulacion"),
      soa_url: resolveDoc(veh.soa_url, "soa_ley_431"),
      soa_vencimiento: veh.soa_vencimiento || "",
      inspeccion_mecanica_url: resolveDoc(veh.inspeccion_mecanica_url, "inspeccion_mecanica"),
      foto_frontal_url: resolveDoc(veh.foto_frontal_url, "veh_frontal"),
      foto_trasera_url: resolveDoc(veh.foto_trasera_url, "veh_trasera"),
      foto_lateral_url: resolveDoc(veh.foto_lateral_url, "veh_lateral"),
      foto_interior_o_casco_url: resolveDoc(veh.foto_interior_o_casco_url, "veh_interior_casco"),
      activo: true
    };

    appendObjectRow(SHEETS.CONDUCTORES, driverRow);
    appendObjectRow(SHEETS.VEHICULOS, vehicleRow);

    const token = signSessionToken({
      tipo: "CONDUCTOR",
      conductor_id: conductorId,
      telefono_ni: telefono
    });

    return {
      token: token,
      conductor: sanitizeDriver(driverRow),
      vehiculo: vehicleRow,
      sla_limite_48h: fechaLimite48h
    };
  });
}

/**
 * Permite al conductor re-subir únicamente los documentos observados cuando su
 * estado es CORRECCION_REQUERIDA y reinicia su solicitud a EN_REVISION.
 */
function handleResubmitObservedDocuments(payload) {
  const conductorId = payload.conductor_id;
  if (!conductorId) throw new Error("conductor_id es obligatorio.");

  return withScriptLock(function () {
    const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", conductorId);
    if (!driver) throw new Error("Conductor no encontrado.");

    const docs = payload.documentos || {};
    const driverPatch = {
      estado_verificacion: "EN_REVISION",
      documentos_rechazados_json: "[]",
      motivo_decision: "",
      fecha_envio_solicitud: nowIsoNI(),
      fecha_limite_48h: addHoursIsoNI(new Date(), 48)
    };
    const vehiclePatch = {};

    const driverDocFields = [
      "foto_perfil_url",
      "cedula_frente_url",
      "cedula_reverso_url",
      "selfie_cedula_url",
      "record_policia_url",
      "licencia_frente_url",
      "licencia_reverso_url"
    ];
    const vehicleDocFields = [
      "circulacion_url",
      "soa_url",
      "inspeccion_mecanica_url",
      "foto_frontal_url",
      "foto_trasera_url",
      "foto_lateral_url",
      "foto_interior_o_casco_url"
    ];

    driverDocFields.forEach(function (field) {
      if (docs[field]) {
        driverPatch[field] = uploadBase64ImageToDrive("CONDUCTORES", conductorId, field, docs[field]);
      }
    });
    if (payload.record_vencimiento) driverPatch.record_vencimiento = payload.record_vencimiento;
    if (payload.licencia_vencimiento) driverPatch.licencia_vencimiento = payload.licencia_vencimiento;

    vehicleDocFields.forEach(function (field) {
      if (docs[field]) {
        vehiclePatch[field] = uploadBase64ImageToDrive("CONDUCTORES", conductorId, field, docs[field]);
      }
    });
    if (payload.soa_vencimiento) vehiclePatch.soa_vencimiento = payload.soa_vencimiento;

    const updatedDriver = updateRowByKey(SHEETS.CONDUCTORES, "conductor_id", conductorId, driverPatch);

    if (Object.keys(vehiclePatch).length > 0) {
      const vehicles = sheetToObjects(SHEETS.VEHICULOS).filter(function (v) {
        return v.conductor_id === conductorId && toBool(v.activo);
      });
      if (vehicles.length > 0) {
        updateRowByKey(SHEETS.VEHICULOS, "vehiculo_id", vehicles[0].vehiculo_id, vehiclePatch);
      }
    }

    return {
      conductor: sanitizeDriver(updatedDriver),
      mensaje: "Documentos corregidos enviados a verificación (SLA máximo 48 horas)."
    };
  });
}

/**
 * Obtiene estado actual del conductor, vehículo(s) y tiempo restante de SLA 48h.
 */
function handleGetDriverStatus(payload) {
  const conductorId = payload.conductor_id;
  const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", conductorId);
  if (!driver) throw new Error("Conductor no encontrado.");

  const vehicles = sheetToObjects(SHEETS.VEHICULOS).filter(function (v) {
    return v.conductor_id === conductorId && toBool(v.activo);
  });

  const nowMs = Date.now();
  const limitMs = driver.fecha_limite_48h ? new Date(driver.fecha_limite_48h).getTime() : nowMs;
  const remainingHours = Math.max(0, Number(((limitMs - nowMs) / 3600000).toFixed(1)));

  return {
    conductor: sanitizeDriver(driver),
    vehiculos: vehicles,
    horas_restantes_sla: remainingHours
  };
}

/**
 * Interruptor Conectado/Desconectado y actualización GPS en tiempo real del conductor.
 */
function handleToggleDriverOnline(payload) {
  const conductorId = payload.conductor_id;
  if (!conductorId) throw new Error("conductor_id es obligatorio.");

  return withScriptLock(function () {
    const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", conductorId);
    if (!driver) throw new Error("Conductor no encontrado.");

    const wantsOnline = toBool(payload.online);
    if (wantsOnline) {
      if (driver.estado_verificacion !== "APROBADO") {
        throw new Error(
          "Solo conductores APROBADOS pueden conectarse. Estado actual: " + driver.estado_verificacion
        );
      }
      // Si el modo lanzamiento gratis está desactivado en su ciudad y no está exento, validar saldo mínimo
      const city = findRowByKey(SHEETS.CIUDADES, "ciudad_id", driver.ciudad_id);
      const launchFree = city ? toBool(city.modo_lanzamiento_gratis) : true;
      const isExempt =
        driver.exento_comision_hasta && new Date(driver.exento_comision_hasta).getTime() > Date.now();
      const minBalance = city ? toNum(city.saldo_minimo_billetera_nio, 50) : 50;

      if (!launchFree && !isExempt && toNum(driver.saldo_billetera_nio, 0) < minBalance) {
        throw new Error(
          "Saldo insuficiente en billetera (mínimo C$" +
            minBalance +
            "). Realiza una recarga para conectarte."
        );
      }
    }

    const patch = {
      online: wantsOnline,
      ultima_actualizacion_gps: nowIsoNI()
    };
    if (payload.lat_actual !== undefined) patch.lat_actual = toNum(payload.lat_actual, driver.lat_actual);
    if (payload.lng_actual !== undefined) patch.lng_actual = toNum(payload.lng_actual, driver.lng_actual);

    const updated = updateRowByKey(SHEETS.CONDUCTORES, "conductor_id", conductorId, patch);
    return sanitizeDriver(updated);
  });
}

/**
 * Guarda la app de navegación preferida del conductor (WAZE | GOOGLE_MAPS).
 */
function handleUpdateDriverNavPreference(payload) {
  const conductorId = payload.conductor_id;
  const pref = String(payload.app_navegacion_preferida || "WAZE").toUpperCase();
  if (pref !== "WAZE" && pref !== "GOOGLE_MAPS") {
    throw new Error("Preferencia de navegación inválida. Usa WAZE o GOOGLE_MAPS.");
  }
  const updated = updateRowByKey(SHEETS.CONDUCTORES, "conductor_id", conductorId, {
    app_navegacion_preferida: pref
  });
  if (!updated) throw new Error("Conductor no encontrado.");
  return sanitizeDriver(updated);
}

/**
 * Devuelve conductores conectados en una ciudad para mostrar en el mapa operativo.
 */
function handleGetNearbyDrivers(payload) {
  const ciudadId = payload.ciudad_id ? String(payload.ciudad_id).toUpperCase() : "";
  const drivers = sheetToObjects(SHEETS.CONDUCTORES).filter(function (d) {
    const isOnline = toBool(d.online) && d.estado_verificacion === "APROBADO";
    const matchCity = !ciudadId || String(d.ciudad_id).toUpperCase() === ciudadId;
    return isOnline && matchCity;
  });

  return drivers.map(function (d) {
    return {
      conductor_id: d.conductor_id,
      nombre_completo: d.nombre_completo,
      modalidad: d.modalidad,
      ciudad_id: d.ciudad_id,
      lat_actual: toNum(d.lat_actual, 0),
      lng_actual: toNum(d.lng_actual, 0),
      calificacion_promedio: toNum(d.calificacion_promedio, 5),
      es_conductor_fundador: toBool(d.es_conductor_fundador)
    };
  });
}
