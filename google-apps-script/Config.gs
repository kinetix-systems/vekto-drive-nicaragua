/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — CONFIGURACIÓN DINÁMICA Y PERSONALIZACIÓN (Config.gs)
 * ============================================================================
 */

/**
 * Devuelve TODA la configuración dinámica consumida al iniciar por la App Movilidad
 * y por el Estudio de Personalización de la WebApp Admin.
 */
function handleGetAppConfig() {
  const globalRows = sheetToObjects(SHEETS.CONFIG_GLOBAL);
  const globalMap = getGlobalConfigMap();
  const ciudades = sheetToObjects(SHEETS.CIUDADES).map(function (c) {
    return {
      ciudad_id: c.ciudad_id,
      nombre_ciudad: c.nombre_ciudad,
      activa: toBool(c.activa),
      modo_operacion: c.modo_operacion || "SUBASTA_INDRIVE",
      tarifa_base_moto_nio: toNum(c.tarifa_base_moto_nio, 0),
      precio_km_moto_nio: toNum(c.precio_km_moto_nio, 20),
      tarifa_min_moto_nio: toNum(c.tarifa_min_moto_nio, 20),
      tarifa_base_carro_nio: toNum(c.tarifa_base_carro_nio, 0),
      precio_km_carro_nio: toNum(c.precio_km_carro_nio, 40),
      tarifa_min_carro_nio: toNum(c.tarifa_min_carro_nio, 40),
      precio_km_envio_moto_nio: toNum(c.precio_km_envio_moto_nio, 20),
      recargo_carro_ac_nio: toNum(c.recargo_carro_ac_nio, 10),
      radio_busqueda_km: toNum(c.radio_busqueda_km, 5),
      modo_lanzamiento_gratis: toBool(c.modo_lanzamiento_gratis),
      comision_pct_moto: toNum(c.comision_pct_moto, 10),
      comision_pct_carro: toNum(c.comision_pct_carro, 10),
      comision_pct_envio: toNum(c.comision_pct_envio, 10),
      saldo_minimo_billetera_nio: toNum(c.saldo_minimo_billetera_nio, 50),
      lat_centro: toNum(c.lat_centro, 13.0918),
      lng_centro: toNum(c.lng_centro, -86.3538)
    };
  });

  const plantillas = sheetToObjects(SHEETS.PLANTILLAS).map(function (p) {
    return {
      plantilla_id: p.plantilla_id,
      tipo: p.tipo,
      titulo: p.titulo,
      contenido_con_variables: p.contenido_con_variables,
      activo: toBool(p.activo)
    };
  });

  const requisitosDoc = sheetToObjects(SHEETS.REQUISITOS_DOC)
    .map(function (r) {
      return {
        doc_id: r.doc_id,
        aplica_a: r.aplica_a,
        nombre_visible: r.nombre_visible,
        instruccion_foto: r.instruccion_foto,
        obligatorio: toBool(r.obligatorio),
        requiere_vencimiento: toBool(r.requiere_vencimiento),
        orden: toNum(r.orden, 99),
        activo: toBool(r.activo)
      };
    })
    .sort(function (a, b) {
      return a.orden - b.orden;
    });

  const cuentasBancarias = sheetToObjects(SHEETS.CUENTAS_BANCARIAS).map(function (b) {
    return {
      cuenta_id: b.cuenta_id,
      banco: b.banco,
      titular: b.titular,
      numero_cuenta: b.numero_cuenta,
      moneda: b.moneda,
      instrucciones: b.instrucciones,
      activa: toBool(b.activa)
    };
  });

  return {
    global: globalMap,
    global_items: globalRows,
    ciudades: ciudades,
    plantillas: plantillas,
    requisitos_documentales: requisitosDoc,
    cuentas_bancarias: cuentasBancarias
  };
}

/**
 * Actualiza en lote claves de Config_Global_Personalizacion desde el Estudio Admin.
 */
function handleUpdateGlobalConfig(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN"]);
  const updates = payload.updates || {};
  const keys = Object.keys(updates);
  if (keys.length === 0) {
    throw new Error("No se recibieron cambios de configuración.");
  }

  return withScriptLock(function () {
    const now = nowIsoNI();
    keys.forEach(function (clave) {
      const existing = findRowByKey(SHEETS.CONFIG_GLOBAL, "clave", clave);
      const val = updates[clave];
      if (existing) {
        updateRowByKey(SHEETS.CONFIG_GLOBAL, "clave", clave, {
          valor: val,
          ultima_actualizacion: now
        });
      } else {
        appendObjectRow(SHEETS.CONFIG_GLOBAL, {
          clave: clave,
          categoria: payload.categoria || "CUSTOM",
          valor: val,
          tipo_dato: typeof val === "boolean" ? "BOOLEAN" : typeof val === "number" ? "NUMBER" : "STRING",
          descripcion: "Configuración personalizada desde Admin",
          ultima_actualizacion: now
        });
      }
    });

    logAdminAction(
      adminSession.email,
      adminSession.rol,
      "ACTUALIZAR_CONFIG_GLOBAL",
      SHEETS.CONFIG_GLOBAL,
      "GLOBAL",
      { claves_actualizadas: keys }
    );

    return handleGetAppConfig();
  });
}

/**
 * Crea o actualiza una ciudad de Nicaragua y sus tarifas por km (Moto C$20 / Carro C$40 por defecto).
 */
function handleUpsertCityConfig(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "FINANZAS"]);
  const city = payload.ciudad || payload;
  if (!city.ciudad_id || !city.nombre_ciudad) {
    throw new Error("ciudad_id y nombre_ciudad son obligatorios.");
  }

  const normalizedId = String(city.ciudad_id)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, "_");

  return withScriptLock(function () {
    const rowData = {
      ciudad_id: normalizedId,
      nombre_ciudad: String(city.nombre_ciudad).trim(),
      activa: city.activa !== undefined ? toBool(city.activa) : true,
      modo_operacion: city.modo_operacion || "SUBASTA_INDRIVE",
      tarifa_base_moto_nio: toNum(city.tarifa_base_moto_nio, 0),
      precio_km_moto_nio: toNum(city.precio_km_moto_nio, 20),
      tarifa_min_moto_nio: toNum(city.tarifa_min_moto_nio, 20),
      tarifa_base_carro_nio: toNum(city.tarifa_base_carro_nio, 0),
      precio_km_carro_nio: toNum(city.precio_km_carro_nio, 40),
      tarifa_min_carro_nio: toNum(city.tarifa_min_carro_nio, 40),
      precio_km_envio_moto_nio: toNum(city.precio_km_envio_moto_nio, 20),
      recargo_carro_ac_nio: toNum(city.recargo_carro_ac_nio, 10),
      radio_busqueda_km: toNum(city.radio_busqueda_km, 5),
      modo_lanzamiento_gratis:
        city.modo_lanzamiento_gratis !== undefined ? toBool(city.modo_lanzamiento_gratis) : true,
      comision_pct_moto: toNum(city.comision_pct_moto, 10),
      comision_pct_carro: toNum(city.comision_pct_carro, 10),
      comision_pct_envio: toNum(city.comision_pct_envio, 10),
      saldo_minimo_billetera_nio: toNum(city.saldo_minimo_billetera_nio, 50),
      lat_centro: toNum(city.lat_centro, 13.0918),
      lng_centro: toNum(city.lng_centro, -86.3538)
    };

    const existing = findRowByKey(SHEETS.CIUDADES, "ciudad_id", normalizedId);
    if (existing) {
      updateRowByKey(SHEETS.CIUDADES, "ciudad_id", normalizedId, rowData);
    } else {
      appendObjectRow(SHEETS.CIUDADES, rowData);
    }

    logAdminAction(
      adminSession.email,
      adminSession.rol,
      existing ? "ACTUALIZAR_CIUDAD" : "CREAR_CIUDAD",
      SHEETS.CIUDADES,
      normalizedId,
      rowData
    );

    return rowData;
  });
}

/**
 * Switch 1-Clic: Activar o desactivar Modo Lanzamiento Gratis (0% Comisión)
 * de forma global o para una ciudad específica.
 */
function handleToggleLaunchMode(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "FINANZAS"]);
  const enabled = toBool(payload.modo_lanzamiento_gratis);
  const ciudadId = payload.ciudad_id ? String(payload.ciudad_id).trim().toUpperCase() : "TODAS";

  return withScriptLock(function () {
    const now = nowIsoNI();
    if (ciudadId === "TODAS") {
      updateRowByKey(SHEETS.CONFIG_GLOBAL, "clave", "modo_lanzamiento_global", {
        valor: enabled,
        ultima_actualizacion: now
      });
      const ciudades = sheetToObjects(SHEETS.CIUDADES);
      ciudades.forEach(function (c) {
        updateRowByKey(SHEETS.CIUDADES, "ciudad_id", c.ciudad_id, {
          modo_lanzamiento_gratis: enabled
        });
      });
    } else {
      const updated = updateRowByKey(SHEETS.CIUDADES, "ciudad_id", ciudadId, {
        modo_lanzamiento_gratis: enabled
      });
      if (!updated) throw new Error("Ciudad no encontrada: " + ciudadId);
    }

    logAdminAction(
      adminSession.email,
      adminSession.rol,
      "SWITCH_MODO_LANZAMIENTO_0_COMISION",
      SHEETS.CIUDADES,
      ciudadId,
      { modo_lanzamiento_gratis: enabled }
    );

    return {
      ciudad_id: ciudadId,
      modo_lanzamiento_gratis: enabled,
      mensaje: enabled
        ? "Modo Lanzamiento Gratis (0% Comisión) ACTIVADO."
        : "Cobro de comisión por viaje ACTIVADO (Billetera Prepago habilitada)."
    };
  });
}

/**
 * Actualiza o agrega una plantilla/texto (WhatsApp, Respuestas Rápidas, Cancelaciones, Etiquetas).
 */
function handleUpsertTemplate(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "SOPORTE"]);
  const tpl = payload.plantilla || payload;
  if (!tpl.tipo || !tpl.titulo || !tpl.contenido_con_variables) {
    throw new Error("tipo, titulo y contenido_con_variables son obligatorios.");
  }

  return withScriptLock(function () {
    const id = tpl.plantilla_id || generateId("TPL");
    const rowData = {
      plantilla_id: id,
      tipo: tpl.tipo,
      titulo: tpl.titulo,
      contenido_con_variables: tpl.contenido_con_variables,
      activo: tpl.activo !== undefined ? toBool(tpl.activo) : true
    };
    const existing = findRowByKey(SHEETS.PLANTILLAS, "plantilla_id", id);
    if (existing) {
      updateRowByKey(SHEETS.PLANTILLAS, "plantilla_id", id, rowData);
    } else {
      appendObjectRow(SHEETS.PLANTILLAS, rowData);
    }
    logAdminAction(adminSession.email, adminSession.rol, "UPSERT_PLANTILLA", SHEETS.PLANTILLAS, id, rowData);
    return rowData;
  });
}

/**
 * Actualiza o agrega un requisito documental configurable (inDrive Nicaragua).
 */
function handleUpsertDocRequirement(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "VALIDADOR"]);
  const doc = payload.requisito || payload;
  if (!doc.nombre_visible) {
    throw new Error("nombre_visible es obligatorio.");
  }

  return withScriptLock(function () {
    const id = doc.doc_id || generateId("DOC");
    const rowData = {
      doc_id: id,
      aplica_a: doc.aplica_a || "TODOS",
      nombre_visible: doc.nombre_visible,
      instruccion_foto: doc.instruccion_foto || "",
      obligatorio: doc.obligatorio !== undefined ? toBool(doc.obligatorio) : true,
      requiere_vencimiento: toBool(doc.requiere_vencimiento),
      orden: toNum(doc.orden, 99),
      activo: doc.activo !== undefined ? toBool(doc.activo) : true
    };
    const existing = findRowByKey(SHEETS.REQUISITOS_DOC, "doc_id", id);
    if (existing) {
      updateRowByKey(SHEETS.REQUISITOS_DOC, "doc_id", id, rowData);
    } else {
      appendObjectRow(SHEETS.REQUISITOS_DOC, rowData);
    }
    logAdminAction(adminSession.email, adminSession.rol, "UPSERT_REQUISITO_DOC", SHEETS.REQUISITOS_DOC, id, rowData);
    return rowData;
  });
}

/**
 * Actualiza o agrega una cuenta bancaria de recarga en Nicaragua.
 */
function handleUpsertBankAccount(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "FINANZAS"]);
  const acc = payload.cuenta || payload;
  if (!acc.banco || !acc.numero_cuenta) {
    throw new Error("banco y numero_cuenta son obligatorios.");
  }

  return withScriptLock(function () {
    const id = acc.cuenta_id || generateId("CTA");
    const rowData = {
      cuenta_id: id,
      banco: acc.banco,
      titular: acc.titular || "",
      numero_cuenta: acc.numero_cuenta,
      moneda: acc.moneda || "NIO",
      instrucciones: acc.instrucciones || "",
      activa: acc.activa !== undefined ? toBool(acc.activa) : true
    };
    const existing = findRowByKey(SHEETS.CUENTAS_BANCARIAS, "cuenta_id", id);
    if (existing) {
      updateRowByKey(SHEETS.CUENTAS_BANCARIAS, "cuenta_id", id, rowData);
    } else {
      appendObjectRow(SHEETS.CUENTAS_BANCARIAS, rowData);
    }
    logAdminAction(adminSession.email, adminSession.rol, "UPSERT_CUENTA_BANCARIA", SHEETS.CUENTAS_BANCARIAS, id, rowData);
    return rowData;
  });
}

/**
 * Sube un recurso visual de marca (logo, favicon, splash) a Google Drive y actualiza Config_Global.
 */
function handleUploadBrandingAsset(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN"]);
  const clave = payload.clave; // logo_url | favicon_url | splash_url
  if (["logo_url", "favicon_url", "splash_url"].indexOf(clave) === -1) {
    throw new Error("clave de branding inválida. Usa logo_url, favicon_url o splash_url.");
  }
  const url = uploadBase64ImageToDrive("BRANDING", "", clave, payload.base64);
  updateRowByKey(SHEETS.CONFIG_GLOBAL, "clave", clave, {
    valor: url,
    ultima_actualizacion: nowIsoNI()
  });
  logAdminAction(adminSession.email, adminSession.rol, "SUBIR_BRANDING", SHEETS.CONFIG_GLOBAL, clave, { url: url });
  return { clave: clave, url: url };
}
