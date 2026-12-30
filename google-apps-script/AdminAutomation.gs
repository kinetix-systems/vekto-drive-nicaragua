/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — AUTOMATIZACIÓN ADMIN 1-CLIC (AdminAutomation.gs)
 * ============================================================================
 * Dashboard en vivo, cola documental SLA 48h con semáforo, acciones de 1 clic
 * (aprobar/corregir/rechazar/suspender/exonerar), exportación CSV y backups Drive.
 */

/**
 * Snapshot consolidado para el Dashboard principal de la WebApp Admin.
 */
function handleGetDashboardSnapshot(adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "VALIDADOR", "FINANZAS", "SOPORTE"]);

  const conductores = sheetToObjects(SHEETS.CONDUCTORES);
  const viajes = sheetToObjects(SHEETS.VIAJES);
  const tickets = sheetToObjects(SHEETS.ALERTAS_SOPORTE);
  const mensajesSoporte = sheetToObjects(SHEETS.CHAT_SOPORTE);
  const billetera = sheetToObjects(SHEETS.BILLETERA);
  const ciudades = sheetToObjects(SHEETS.CIUDADES);

  const onlineMoto = conductores.filter(function (c) {
    return toBool(c.online) && c.estado_verificacion === "APROBADO" && (c.modalidad === "MOTO" || c.modalidad === "AMBOS");
  }).length;
  const onlineCarro = conductores.filter(function (c) {
    return toBool(c.online) && c.estado_verificacion === "APROBADO" && (c.modalidad === "CARRO" || c.modalidad === "AMBOS");
  }).length;

  const viajesActivos = viajes.filter(function (v) {
    return ["BUSCANDO", "ASIGNADO", "CONDUCTOR_LLEGO", "EN_CURSO"].indexOf(v.estado) !== -1;
  });
  const viajesCompletados = viajes.filter(function (v) {
    return v.estado === "COMPLETADO";
  });

  const volumenTotalNio = viajesCompletados.reduce(function (acc, v) {
    return acc + toNum(v.precio_final_nio, 0);
  }, 0);
  const kmTotales = viajesCompletados.reduce(function (acc, v) {
    return acc + toNum(v.distancia_km, 0);
  }, 0);
  const distanciaPromedioKm =
    viajesCompletados.length > 0 ? Number((kmTotales / viajesCompletados.length).toFixed(2)) : 0;

  const pendientes48h = conductores.filter(function (c) {
    return c.estado_verificacion === "EN_REVISION" || c.estado_verificacion === "CORRECCION_REQUERIDA";
  });

  const chatsSinLeer = mensajesSoporte.filter(function (m) {
    return m.remitente === "USUARIO" && !toBool(m.leido);
  }).length;

  const alertasSosActivas = tickets.filter(function (t) {
    return t.categoria === "SOS" && t.estado !== "RESUELTO";
  });

  const recargasPendientes = billetera.filter(function (m) {
    return m.tipo === "RECARGA" && m.estado === "PENDIENTE";
  });

  return {
    kpis: {
      conductores_online_moto: onlineMoto,
      conductores_online_carro: onlineCarro,
      conductores_totales: conductores.length,
      viajes_en_curso: viajesActivos.length,
      viajes_completados: viajesCompletados.length,
      distancia_promedio_km: distanciaPromedioKm,
      volumen_total_nio: Number(volumenTotalNio.toFixed(2)),
      pendientes_sla_48h: pendientes48h.length,
      chats_soporte_sin_leer: chatsSinLeer,
      alertas_sos_activas: alertasSosActivas.length,
      recargas_pendientes: recargasPendientes.length
    },
    viajes_activos: viajesActivos,
    alertas_sos: alertasSosActivas,
    recargas_pendientes: recargasPendientes,
    conductores_en_mapa: conductores
      .filter(function (c) {
        return toBool(c.online) && c.estado_verificacion === "APROBADO";
      })
      .map(sanitizeDriver),
    ciudades_activas: ciudades.length
  };
}

/**
 * Cola inteligente de aprobación de conductores ordenada por vencimiento SLA 48h
 * con semáforo: VERDE (<24h), AMARILLO (24h-36h), ROJO (>36h o vencida).
 */
function handleGetDriverApprovalQueue(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "VALIDADOR", "SOPORTE"]);

  const filterEstado = payload.estado ? String(payload.estado).toUpperCase() : "";
  const conductores = sheetToObjects(SHEETS.CONDUCTORES);
  const vehiculos = sheetToObjects(SHEETS.VEHICULOS);
  const nowMs = Date.now();

  const items = conductores
    .filter(function (c) {
      if (filterEstado && filterEstado !== "TODOS") {
        return c.estado_verificacion === filterEstado;
      }
      return true;
    })
    .map(function (c) {
      const sentMs = c.fecha_envio_solicitud ? new Date(c.fecha_envio_solicitud).getTime() : nowMs;
      const limitMs = c.fecha_limite_48h
        ? new Date(c.fecha_limite_48h).getTime()
        : sentMs + 48 * 3600000;
      const horasTranscurridas = Math.max(0, Number(((nowMs - sentMs) / 3600000).toFixed(1)));
      const horasRestantes = Number(((limitMs - nowMs) / 3600000).toFixed(1));

      let semaforo = "VERDE";
      if (horasTranscurridas >= 36 || horasRestantes <= 0) semaforo = "ROJO";
      else if (horasTranscurridas >= 24) semaforo = "AMARILLO";

      const drvVehicles = vehiculos.filter(function (v) {
        return v.conductor_id === c.conductor_id;
      });

      return Object.assign({}, sanitizeDriver(c), {
        vehiculos: drvVehicles,
        sla_horas_transcurridas: horasTranscurridas,
        sla_horas_restantes: Math.max(0, horasRestantes),
        sla_vencido: horasRestantes <= 0 && c.estado_verificacion === "EN_REVISION",
        sla_semaforo: semaforo
      });
    });

  // Ordenar: primero EN_REVISION con menos horas restantes (más urgentes arriba)
  items.sort(function (a, b) {
    const aPending = a.estado_verificacion === "EN_REVISION" ? 0 : 1;
    const bPending = b.estado_verificacion === "EN_REVISION" ? 0 : 1;
    if (aPending !== bPending) return aPending - bPending;
    return a.sla_horas_restantes - b.sla_horas_restantes;
  });

  return items;
}

/**
 * Helper interno para renderizar plantillas WhatsApp con variables dinámicas.
 */
function renderTemplateByType(tipo, vars) {
  const templates = sheetToObjects(SHEETS.PLANTILLAS);
  let text = "";
  for (let i = 0; i < templates.length; i++) {
    if (templates[i].tipo === tipo && toBool(templates[i].activo)) {
      text = String(templates[i].contenido_con_variables || "");
      break;
    }
  }
  Object.keys(vars || {}).forEach(function (k) {
    text = text.replace(new RegExp("\\{\\{" + k + "\\}\\}", "g"), String(vars[k] || ""));
  });
  return text;
}

/**
 * Botón 1-Clic: APROBAR CONDUCTOR
 * Aprueba, otorga insignia Conductor Fundador, registra log, envía mensaje interno
 * en Chat de Soporte y devuelve enlace WhatsApp listo para abrir.
 */
function handleApproveDriverOneClick(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "VALIDADOR"]);

  return withScriptLock(function () {
    const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", payload.conductor_id);
    if (!driver) throw new Error("Conductor no encontrado.");

    const now = nowIsoNI();
    const globalCfg = getGlobalConfigMap();
    const updated = updateRowByKey(SHEETS.CONDUCTORES, "conductor_id", driver.conductor_id, {
      estado_verificacion: "APROBADO",
      documentos_rechazados_json: "[]",
      motivo_decision: payload.motivo || "Documentación verificada y aprobada en <48h",
      revisado_por: adminSession.email,
      fecha_decision: now,
      es_conductor_fundador: payload.es_conductor_fundador !== undefined ? toBool(payload.es_conductor_fundador) : true
    });

    const msgText = renderTemplateByType("WHATSAPP_APROBADO", {
      nombre: driver.nombre_completo,
      modalidad: driver.modalidad,
      app_nombre: globalCfg.app_nombre || "Vekto Drive",
      ciudad: driver.ciudad_id
    });

    // Notificar automáticamente en Chat de Soporte interno
    notifyDriverInSupportChat(driver.conductor_id, adminSession.nombre, "Aprobación de Cuenta Conductor", msgText);

    logAdminAction(
      adminSession.email,
      adminSession.rol,
      "APROBAR_CONDUCTOR_1CLIC",
      SHEETS.CONDUCTORES,
      driver.conductor_id,
      { es_conductor_fundador: true }
    );

    const waPhone = String(driver.telefono_ni || "").replace(/\D/g, "");
    return {
      conductor: sanitizeDriver(updated),
      mensaje_notificacion: msgText,
      whatsapp_url: "https://wa.me/" + waPhone + "?text=" + encodeURIComponent(msgText)
    };
  });
}

/**
 * Botón 1-Clic: PEDIR CORRECCIÓN DOCUMENTAL
 * Marca exactamente los documentos observados, cambia estado a CORRECCION_REQUERIDA
 * y arma el mensaje exacto por WhatsApp + Chat de Soporte.
 */
function handleRequestDriverCorrectionOneClick(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "VALIDADOR"]);
  const docsRechazados = Array.isArray(payload.documentos_rechazados) ? payload.documentos_rechazados : [];
  if (docsRechazados.length === 0) {
    throw new Error("Selecciona al menos un documento observado para pedir corrección.");
  }

  return withScriptLock(function () {
    const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", payload.conductor_id);
    if (!driver) throw new Error("Conductor no encontrado.");

    const now = nowIsoNI();
    const motivo = String(payload.motivo || "Foto borrosa o documento vencido. Vuelve a subirlo claro.");
    const globalCfg = getGlobalConfigMap();

    const updated = updateRowByKey(SHEETS.CONDUCTORES, "conductor_id", driver.conductor_id, {
      estado_verificacion: "CORRECCION_REQUERIDA",
      documentos_rechazados_json: JSON.stringify(docsRechazados),
      motivo_decision: motivo,
      revisado_por: adminSession.email,
      fecha_decision: now,
      online: false
    });

    const msgText = renderTemplateByType("WHATSAPP_CORRECCION", {
      nombre: driver.nombre_completo,
      app_nombre: globalCfg.app_nombre || "Vekto Drive",
      documentos: docsRechazados.join(", "),
      motivo: motivo
    });

    notifyDriverInSupportChat(driver.conductor_id, adminSession.nombre, "Corrección de Documentos", msgText);

    logAdminAction(
      adminSession.email,
      adminSession.rol,
      "PEDIR_CORRECCION_1CLIC",
      SHEETS.CONDUCTORES,
      driver.conductor_id,
      { documentos_rechazados: docsRechazados, motivo: motivo }
    );

    const waPhone = String(driver.telefono_ni || "").replace(/\D/g, "");
    return {
      conductor: sanitizeDriver(updated),
      mensaje_notificacion: msgText,
      whatsapp_url: "https://wa.me/" + waPhone + "?text=" + encodeURIComponent(msgText)
    };
  });
}

/**
 * Botón 1-Clic: RECHAZAR CONDUCTOR con motivo predefinido.
 */
function handleRejectDriverOneClick(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "VALIDADOR"]);

  return withScriptLock(function () {
    const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", payload.conductor_id);
    if (!driver) throw new Error("Conductor no encontrado.");

    const now = nowIsoNI();
    const motivo = String(payload.motivo || "No cumple con los requisitos documentales de Nicaragua.");
    const globalCfg = getGlobalConfigMap();

    const updated = updateRowByKey(SHEETS.CONDUCTORES, "conductor_id", driver.conductor_id, {
      estado_verificacion: "RECHAZADO",
      motivo_decision: motivo,
      revisado_por: adminSession.email,
      fecha_decision: now,
      online: false
    });

    const msgText = renderTemplateByType("WHATSAPP_RECHAZADO", {
      nombre: driver.nombre_completo,
      app_nombre: globalCfg.app_nombre || "Vekto Drive",
      motivo: motivo
    });

    notifyDriverInSupportChat(driver.conductor_id, adminSession.nombre, "Resultado de Verificación", msgText);

    logAdminAction(
      adminSession.email,
      adminSession.rol,
      "RECHAZAR_CONDUCTOR_1CLIC",
      SHEETS.CONDUCTORES,
      driver.conductor_id,
      { motivo: motivo }
    );

    const waPhone = String(driver.telefono_ni || "").replace(/\D/g, "");
    return {
      conductor: sanitizeDriver(updated),
      mensaje_notificacion: msgText,
      whatsapp_url: "https://wa.me/" + waPhone + "?text=" + encodeURIComponent(msgText)
    };
  });
}

/**
 * Botón 1-Clic: Suspender / Reactivar o Exonerar Comisión de un conductor.
 */
function handleManageDriverStatusOneClick(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "VALIDADOR", "FINANZAS"]);

  return withScriptLock(function () {
    const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", payload.conductor_id);
    if (!driver) throw new Error("Conductor no encontrado.");

    const patch = {};
    if (payload.accion === "SUSPENDER") {
      patch.estado_verificacion = "SUSPENDIDO";
      patch.online = false;
      patch.motivo_decision = payload.motivo || "Suspendido por administración";
    } else if (payload.accion === "REACTIVAR") {
      patch.estado_verificacion = "APROBADO";
      patch.motivo_decision = payload.motivo || "Reactivado en 1 clic";
    } else if (payload.accion === "EXONERAR_COMISION") {
      const dias = toNum(payload.dias_exoneracion, 30);
      patch.exento_comision_hasta = addHoursIsoNI(new Date(), dias * 24);
    } else {
      throw new Error("Acción no soportada: " + payload.accion);
    }

    const updated = updateRowByKey(SHEETS.CONDUCTORES, "conductor_id", driver.conductor_id, patch);
    logAdminAction(
      adminSession.email,
      adminSession.rol,
      "GESTION_CONDUCTOR_" + payload.accion,
      SHEETS.CONDUCTORES,
      driver.conductor_id,
      patch
    );
    return sanitizeDriver(updated);
  });
}

/**
 * Inserta notificación automática en el Chat de Soporte del conductor.
 */
function notifyDriverInSupportChat(conductorId, adminNombre, asunto, mensaje) {
  const now = nowIsoNI();
  const tickets = sheetToObjects(SHEETS.ALERTAS_SOPORTE).filter(function (t) {
    return t.usuario_id === conductorId && t.categoria === "VERIFICACION_48H";
  });

  let ticketId;
  if (tickets.length > 0) {
    ticketId = tickets[tickets.length - 1].ticket_id;
    updateRowByKey(SHEETS.ALERTAS_SOPORTE, "ticket_id", ticketId, {
      estado: "EN_ATENCION",
      ultimo_mensaje_en: now
    });
  } else {
    ticketId = generateId("TKT");
    appendObjectRow(SHEETS.ALERTAS_SOPORTE, {
      ticket_id: ticketId,
      viaje_id: "",
      usuario_id: conductorId,
      rol: "CONDUCTOR",
      categoria: "VERIFICACION_48H",
      prioridad: "NORMAL",
      lat: 0,
      lng: 0,
      asunto: asunto,
      estado: "EN_ATENCION",
      ultimo_mensaje_en: now,
      creado_en: now
    });
  }

  appendObjectRow(SHEETS.CHAT_SOPORTE, {
    mensaje_soporte_id: generateId("MSGS"),
    ticket_id: ticketId,
    usuario_id: conductorId,
    usuario_rol: "CONDUCTOR",
    remitente: "ADMIN",
    admin_nombre: adminNombre || "Equipo Verificación",
    mensaje: mensaje,
    adjunto_url: "",
    leido: false,
    creado_en: now
  });
}

/**
 * 1-Clic: Exporta cualquier pestaña de Google Sheets a texto CSV descargable.
 */
function handleExportSheetCsv(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "FINANZAS", "VALIDADOR", "SOPORTE"]);
  const sheetName = payload.sheet_name || SHEETS.VIAJES;
  const sheet = getDbSheet(sheetName);
  const values = sheet.getDataRange().getValues();
  const csv = values
    .map(function (row) {
      return row
        .map(function (cell) {
          const s = cell instanceof Date ? cell.toISOString() : String(cell === null || cell === undefined ? "" : cell);
          return '"' + s.replace(/"/g, '""') + '"';
        })
        .join(",");
    })
    .join("\n");

  logAdminAction(adminSession.email, adminSession.rol, "EXPORTAR_CSV", sheetName, sheetName, {
    filas: values.length
  });

  return {
    sheet_name: sheetName,
    filename: sheetName + "_" + todayDateNI() + ".csv",
    csv: csv
  };
}

/**
 * 1-Clic: Genera un respaldo completo del archivo Google Sheets en /Piloto_Movilidad_NI/Backups/.
 */
function handleBackupSpreadsheetToDrive(adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "FINANZAS"]);
  const ss = getDbSpreadsheet();
  const props = PropertiesService.getScriptProperties();
  const backupsFolderId = props.getProperty(PROP_KEYS.BACKUPS_FOLDER_ID);
  const folder = backupsFolderId ? DriveApp.getFolderById(backupsFolderId) : DriveApp.getRootFolder();

  const backupName = "Backup_VektoDrive_" + Utilities.formatDate(new Date(), "America/Managua", "yyyyMMdd_HHmm");
  const copyFile = DriveApp.getFileById(ss.getId()).makeCopy(backupName, folder);

  logAdminAction(adminSession.email, adminSession.rol, "BACKUP_GOOGLE_DRIVE_1CLIC", "SPREADSHEET", copyFile.getId(), {
    backup_url: copyFile.getUrl()
  });

  return {
    backup_id: copyFile.getId(),
    backup_name: backupName,
    backup_url: copyFile.getUrl(),
    creado_en: nowIsoNI()
  };
}

/**
 * Consulta cupones, referidos y auditoría de logs para el Panel Admin.
 */
function handleGetCouponsAndLogs(adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "FINANZAS", "SOPORTE", "VALIDADOR"]);
  return {
    cupones: sheetToObjects(SHEETS.CUPONES),
    recargas: sheetToObjects(SHEETS.BILLETERA).reverse(),
    logs: sheetToObjects(SHEETS.ADMINS_LOGS).slice(-100).reverse(),
    resumen_kpis: sheetToObjects(SHEETS.RESUMEN_KPIS).slice(-30).reverse()
  };
}

/**
 * Crea o actualiza un cupón promocional o bono de referido.
 */
function handleUpsertCoupon(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "FINANZAS"]);
  const c = payload.cupon || payload;
  if (!c.codigo) throw new Error("codigo del cupón es obligatorio.");

  return withScriptLock(function () {
    const id = c.cupon_id || generateId("CUP");
    const rowData = {
      cupon_id: id,
      codigo: String(c.codigo).trim().toUpperCase(),
      tipo: c.tipo || "MONTO_NIO",
      valor_descuento: toNum(c.valor_descuento, 20),
      monto_minimo_nio: toNum(c.monto_minimo_nio, 40),
      aplica_a_rol: c.aplica_a_rol || "PASAJERO",
      usos_actuales: toNum(c.usos_actuales, 0),
      usos_maximos: toNum(c.usos_maximos, 100),
      ciudad_id: c.ciudad_id || "TODAS",
      expira_en: c.expira_en || "2027-12-31",
      activo: c.activo !== undefined ? toBool(c.activo) : true,
      creado_en: c.creado_en || nowIsoNI()
    };

    const existing = findRowByKey(SHEETS.CUPONES, "cupon_id", id);
    if (existing) updateRowByKey(SHEETS.CUPONES, "cupon_id", id, rowData);
    else appendObjectRow(SHEETS.CUPONES, rowData);

    logAdminAction(adminSession.email, adminSession.rol, "UPSERT_CUPON", SHEETS.CUPONES, id, rowData);
    return rowData;
  });
}
