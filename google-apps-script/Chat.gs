/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — CHAT DEL VIAJE EN VIVO (Chat.gs)
 * ============================================================================
 * Mensajería directa Pasajero <-> Conductor durante viajes activos
 * (ASIGNADO, CONDUCTOR_LLEGO, EN_CURSO).
 */

function handleSendTripMessage(payload) {
  if (!payload.viaje_id || !payload.remitente_id || !payload.mensaje) {
    throw new Error("viaje_id, remitente_id y mensaje son obligatorios.");
  }

  return withScriptLock(function () {
    const viaje = findRowByKey(SHEETS.VIAJES, "viaje_id", payload.viaje_id);
    if (!viaje) throw new Error("Viaje no encontrado.");

    const msgRow = {
      mensaje_id: generateId("MSGV"),
      viaje_id: viaje.viaje_id,
      remitente_rol: String(payload.remitente_rol || "PASAJERO").toUpperCase(),
      remitente_id: payload.remitente_id,
      tipo: String(payload.tipo || "TEXTO").toUpperCase(),
      mensaje: String(payload.mensaje).trim(),
      leido: false,
      creado_en: nowIsoNI()
    };

    appendObjectRow(SHEETS.CHAT_VIAJES, msgRow);
    return msgRow;
  });
}

function handleGetTripMessages(payload) {
  const viajeId = payload.viaje_id;
  if (!viajeId) throw new Error("viaje_id es obligatorio.");

  const messages = sheetToObjects(SHEETS.CHAT_VIAJES)
    .filter(function (m) {
      return m.viaje_id === viajeId;
    })
    .map(function (m) {
      return {
        mensaje_id: m.mensaje_id,
        viaje_id: m.viaje_id,
        remitente_rol: m.remitente_rol,
        remitente_id: m.remitente_id,
        tipo: m.tipo,
        mensaje: m.mensaje,
        leido: toBool(m.leido),
        creado_en: m.creado_en
      };
    });

  return messages;
}

function handleMarkTripMessagesRead(payload) {
  const viajeId = payload.viaje_id;
  const lectorRol = String(payload.lector_rol || "").toUpperCase();
  if (!viajeId || !lectorRol) throw new Error("viaje_id y lector_rol son obligatorios.");

  return withScriptLock(function () {
    const all = sheetToObjects(SHEETS.CHAT_VIAJES);
    let updatedCount = 0;
    all.forEach(function (m) {
      if (m.viaje_id === viajeId && m.remitente_rol !== lectorRol && !toBool(m.leido)) {
        updateRowByKey(SHEETS.CHAT_VIAJES, "mensaje_id", m.mensaje_id, { leido: true });
        updatedCount++;
      }
    });
    return { marcados_leidos: updatedCount };
  });
}
