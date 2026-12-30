/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — CHAT DE SOPORTE EN VIVO Y SOS (SupportChat.gs)
 * ============================================================================
 * Conecta Pasajeros y Conductores con la Bandeja de Soporte en Vivo del Admin
 * y gestiona alertas críticas SOS con coordenadas GPS.
 */

/**
 * Crea un ticket de soporte (y primer mensaje opcional con foto adjunta a Drive).
 */
function handleCreateSupportTicket(payload) {
  if (!payload.usuario_id || !payload.asunto) {
    throw new Error("usuario_id y asunto son obligatorios para crear un ticket.");
  }

  return withScriptLock(function () {
    const now = nowIsoNI();
    const ticketId = generateId("TKT");
    const categoria = String(payload.categoria || "OTRO").toUpperCase();
    const prioridad =
      categoria === "SOS"
        ? "CRITICA"
        : categoria === "VERIFICACION_48H" || categoria === "PROBLEMA_VIAJE"
        ? "ALTA"
        : String(payload.prioridad || "NORMAL").toUpperCase();

    const ticketRow = {
      ticket_id: ticketId,
      viaje_id: payload.viaje_id || "",
      usuario_id: payload.usuario_id,
      rol: String(payload.rol || "PASAJERO").toUpperCase(),
      categoria: categoria,
      prioridad: prioridad,
      lat: toNum(payload.lat, 0),
      lng: toNum(payload.lng, 0),
      asunto: String(payload.asunto).trim(),
      estado: "ABIERTO",
      ultimo_mensaje_en: now,
      creado_en: now
    };
    appendObjectRow(SHEETS.ALERTAS_SOPORTE, ticketRow);

    let firstMessage = null;
    if (payload.mensaje || payload.adjunto_base64) {
      const adjuntoUrl = payload.adjunto_base64
        ? uploadBase64ImageToDrive("SOPORTE", ticketId, "adjunto", payload.adjunto_base64)
        : "";
      firstMessage = {
        mensaje_soporte_id: generateId("MSGS"),
        ticket_id: ticketId,
        usuario_id: ticketRow.usuario_id,
        usuario_rol: ticketRow.rol === "SISTEMA" ? "CONDUCTOR" : ticketRow.rol,
        remitente: "USUARIO",
        admin_nombre: "",
        mensaje: String(payload.mensaje || "Archivo adjunto enviado.").trim(),
        adjunto_url: adjuntoUrl,
        leido: false,
        creado_en: now
      };
      appendObjectRow(SHEETS.CHAT_SOPORTE, firstMessage);
    }

    return {
      ticket: ticketRow,
      primer_mensaje: firstMessage
    };
  });
}

/**
 * Envía un mensaje en un ticket de soporte (desde USUARIO o desde ADMIN).
 */
function handleSendSupportMessage(payload, adminSession) {
  if (!payload.ticket_id) throw new Error("ticket_id es obligatorio.");
  if (!payload.mensaje && !payload.adjunto_base64) {
    throw new Error("Debes enviar un mensaje de texto o una imagen adjunta.");
  }

  return withScriptLock(function () {
    const ticket = findRowByKey(SHEETS.ALERTAS_SOPORTE, "ticket_id", payload.ticket_id);
    if (!ticket) throw new Error("Ticket de soporte no encontrado.");

    const isAdmin = adminSession && adminSession.tipo === "ADMIN";
    const now = nowIsoNI();
    const adjuntoUrl = payload.adjunto_base64
      ? uploadBase64ImageToDrive("SOPORTE", ticket.ticket_id, "adjunto_chat", payload.adjunto_base64)
      : payload.adjunto_url || "";

    const msgRow = {
      mensaje_soporte_id: generateId("MSGS"),
      ticket_id: ticket.ticket_id,
      usuario_id: ticket.usuario_id,
      usuario_rol: ticket.rol === "SISTEMA" ? "CONDUCTOR" : ticket.rol,
      remitente: isAdmin ? "ADMIN" : "USUARIO",
      admin_nombre: isAdmin ? adminSession.nombre : "",
      mensaje: String(payload.mensaje || "Imagen adjunta").trim(),
      adjunto_url: adjuntoUrl,
      leido: false,
      creado_en: now
    };
    appendObjectRow(SHEETS.CHAT_SOPORTE, msgRow);

    const newStatus = isAdmin && ticket.estado === "ABIERTO" ? "EN_ATENCION" : ticket.estado;
    updateRowByKey(SHEETS.ALERTAS_SOPORTE, "ticket_id", ticket.ticket_id, {
      estado: newStatus,
      ultimo_mensaje_en: now
    });

    return msgRow;
  });
}

/**
 * Lista tickets de soporte (para un usuario específico o todos para la Bandeja Admin).
 */
function handleGetSupportTickets(payload, adminSession) {
  const isAdmin = adminSession && adminSession.tipo === "ADMIN";
  const allTickets = sheetToObjects(SHEETS.ALERTAS_SOPORTE);
  const allMessages = sheetToObjects(SHEETS.CHAT_SOPORTE);

  const filtered = allTickets.filter(function (t) {
    if (!isAdmin && payload.usuario_id) {
      return t.usuario_id === payload.usuario_id;
    }
    if (payload.estado && t.estado !== payload.estado) return false;
    if (payload.categoria && t.categoria !== payload.categoria) return false;
    return true;
  });

  const enriched = filtered.map(function (t) {
    const msgs = allMessages.filter(function (m) {
      return m.ticket_id === t.ticket_id;
    });
    const unreadCount = msgs.filter(function (m) {
      const targetSender = isAdmin ? "USUARIO" : "ADMIN";
      return m.remitente === targetSender && !toBool(m.leido);
    }).length;
    const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;

    let perfil = null;
    if (t.rol === "CONDUCTOR") {
      const drv = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", t.usuario_id);
      if (drv) {
        perfil = {
          nombre: drv.nombre_completo,
          telefono_ni: drv.telefono_ni,
          ciudad_id: drv.ciudad_id,
          estado_verificacion: drv.estado_verificacion
        };
      }
    } else if (t.rol === "PASAJERO") {
      const pax = findRowByKey(SHEETS.PASAJEROS, "pasajero_id", t.usuario_id);
      if (pax) {
        perfil = {
          nombre: pax.nombre + " " + pax.apellido,
          telefono_ni: pax.telefono_ni,
          calificacion_promedio: toNum(pax.calificacion_promedio, 5)
        };
      }
    }

    return Object.assign({}, t, {
      sin_leer: unreadCount,
      ultimo_mensaje: lastMsg ? lastMsg.mensaje : t.asunto,
      perfil_usuario: perfil
    });
  });

  // Priorizar SOS CRITICA y más recientes
  const prioOrder = { CRITICA: 0, ALTA: 1, NORMAL: 2 };
  enriched.sort(function (a, b) {
    if (a.estado === "RESUELTO" && b.estado !== "RESUELTO") return 1;
    if (a.estado !== "RESUELTO" && b.estado === "RESUELTO") return -1;
    const pa = prioOrder[a.prioridad] !== undefined ? prioOrder[a.prioridad] : 2;
    const pb = prioOrder[b.prioridad] !== undefined ? prioOrder[b.prioridad] : 2;
    if (pa !== pb) return pa - pb;
    return String(b.ultimo_mensaje_en).localeCompare(String(a.ultimo_mensaje_en));
  });

  return enriched;
}

/**
 * Obtiene mensajes de un ticket y opcionalmente los marca como leídos.
 */
function handleGetSupportMessages(payload, adminSession) {
  const ticketId = payload.ticket_id;
  if (!ticketId) throw new Error("ticket_id es obligatorio.");

  const isAdmin = adminSession && adminSession.tipo === "ADMIN";
  const all = sheetToObjects(SHEETS.CHAT_SOPORTE).filter(function (m) {
    return m.ticket_id === ticketId;
  });

  if (toBool(payload.marcar_leidos)) {
    const senderToMark = isAdmin ? "USUARIO" : "ADMIN";
    all.forEach(function (m) {
      if (m.remitente === senderToMark && !toBool(m.leido)) {
        updateRowByKey(SHEETS.CHAT_SOPORTE, "mensaje_soporte_id", m.mensaje_soporte_id, {
          leido: true
        });
        m.leido = true;
      }
    });
  }

  return all.map(function (m) {
    return {
      mensaje_soporte_id: m.mensaje_soporte_id,
      ticket_id: m.ticket_id,
      usuario_id: m.usuario_id,
      usuario_rol: m.usuario_rol,
      remitente: m.remitente,
      admin_nombre: m.admin_nombre,
      mensaje: m.mensaje,
      adjunto_url: m.adjunto_url,
      leido: toBool(m.leido),
      creado_en: m.creado_en
    };
  });
}

/**
 * Resuelve un ticket de soporte en 1 clic desde la WebApp Admin.
 */
function handleResolveSupportTicket(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "SOPORTE", "VALIDADOR"]);
  return withScriptLock(function () {
    const ticket = updateRowByKey(SHEETS.ALERTAS_SOPORTE, "ticket_id", payload.ticket_id, {
      estado: "RESUELTO",
      ultimo_mensaje_en: nowIsoNI()
    });
    if (!ticket) throw new Error("Ticket no encontrado.");

    logAdminAction(
      adminSession.email,
      adminSession.rol,
      "RESOLVER_TICKET_SOPORTE",
      SHEETS.ALERTAS_SOPORTE,
      payload.ticket_id,
      { nota: payload.nota || "" }
    );
    return ticket;
  });
}

/**
 * Dispara una Alerta SOS Crítica con ubicación GPS, placa y enlace WhatsApp listo para emergencias.
 */
function handleTriggerSOSAlert(payload) {
  return withScriptLock(function () {
    const ticketRes = handleCreateSupportTicket({
      viaje_id: payload.viaje_id || "",
      usuario_id: payload.usuario_id,
      rol: payload.rol || "PASAJERO",
      categoria: "SOS",
      prioridad: "CRITICA",
      lat: payload.lat,
      lng: payload.lng,
      asunto: "🚨 ALERTA SOS EN VIVO — Viaje " + (payload.viaje_id || "Sin viaje"),
      mensaje:
        payload.mensaje ||
        "Botón SOS activado desde la app. Ubicación GPS: " + payload.lat + ", " + payload.lng
    });

    const globalCfg = getGlobalConfigMap();
    return {
      ticket: ticketRes.ticket,
      emergencia_policia: globalCfg.telefono_policia || "118",
      emergencia_cruz_roja: globalCfg.telefono_cruz_roja || "128",
      whatsapp_soporte: globalCfg.whatsapp_soporte || "+505 8888-2026"
    };
  });
}
