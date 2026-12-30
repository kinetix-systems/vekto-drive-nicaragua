/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — TRIGGERS AUTOMÁTICOS PROGRAMADOS (Triggers.gs)
 * ============================================================================
 * 1. Monitor SLA 48 horas (cada hora)
 * 2. Guardia de vencimientos documentales (diario 7:00 AM Managua)
 * 3. Limpieza automática de viajes/ofertas expiradas (cada 15 minutos)
 * 4. Resumen operativo diario automático (diario 11:55 PM Managua)
 */

/**
 * Elimina triggers previos de este proyecto e instala los 4 triggers limpios.
 */
function instalarTriggersAutomaticos() {
  eliminarTriggersAutomaticos();

  // 1. Monitor SLA 48h — cada 1 hora
  ScriptApp.newTrigger("triggerMonitorSLA48Horas")
    .timeBased()
    .everyHours(1)
    .create();

  // 2. Guardia de vencimientos documentales — diario a las 7 AM
  ScriptApp.newTrigger("triggerGuardiaVencimientosDocumentales")
    .timeBased()
    .everyDays(1)
    .atHour(7)
    .create();

  // 3. Limpieza automática — cada 15 minutos
  ScriptApp.newTrigger("triggerLimpiezaViajesYOfertas")
    .timeBased()
    .everyMinutes(15)
    .create();

  // 4. Resumen operativo diario — diario a las 23h
  ScriptApp.newTrigger("triggerResumenOperativoDiario")
    .timeBased()
    .everyDays(1)
    .atHour(23)
    .create();

  Logger.log("4 Triggers automáticos de Vekto Drive instalados correctamente.");
  return { triggers_instalados: 4 };
}

/**
 * Elimina todos los triggers programados del script.
 */
function eliminarTriggersAutomaticos() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function (t) {
    ScriptApp.deleteTrigger(t);
  });
}

/**
 * TRIGGER 1 (Cada hora): Monitor SLA 48 horas.
 * Detecta solicitudes EN_REVISION que superan 36h o están por cumplir/vencieron 48h
 * y crea alertas prioritarias en Alertas_SOS_Soporte sin duplicar tickets abiertos.
 */
function triggerMonitorSLA48Horas() {
  return withScriptLock(function () {
    const conductores = sheetToObjects(SHEETS.CONDUCTORES);
    const tickets = sheetToObjects(SHEETS.ALERTAS_SOPORTE);
    const nowMs = Date.now();
    let alertasGeneradas = 0;

    conductores.forEach(function (c) {
      if (c.estado_verificacion !== "EN_REVISION") return;
      const sentMs = c.fecha_envio_solicitud ? new Date(c.fecha_envio_solicitud).getTime() : nowMs;
      const horas = (nowMs - sentMs) / 3600000;
      if (horas < 36) return;

      const yaTieneAlerta = tickets.some(function (t) {
        return (
          t.usuario_id === c.conductor_id &&
          t.categoria === "VERIFICACION_48H" &&
          t.prioridad === "CRITICA" &&
          t.estado !== "RESUELTO"
        );
      });
      if (yaTieneAlerta) return;

      const vencida = horas >= 48;
      appendObjectRow(SHEETS.ALERTAS_SOPORTE, {
        ticket_id: generateId("TKT"),
        viaje_id: "",
        usuario_id: c.conductor_id,
        rol: "SISTEMA",
        categoria: "VERIFICACION_48H",
        prioridad: "CRITICA",
        lat: 0,
        lng: 0,
        asunto:
          (vencida ? "🔴 SLA 48H VENCIDO: " : "🟡 SLA >36H POR VENCER: ") +
          c.nombre_completo +
          " (" +
          c.ciudad_id +
          ") — " +
          horas.toFixed(1) +
          "h",
        estado: "ABIERTO",
        ultimo_mensaje_en: nowIsoNI(),
        creado_en: nowIsoNI()
      });
      alertasGeneradas++;
    });

    if (alertasGeneradas > 0) {
      logAdminAction("SISTEMA", "TRIGGER", "MONITOR_SLA_48H", SHEETS.CONDUCTORES, "BATCH", {
        alertas_generadas: alertasGeneradas
      });
    }
    return { alertas_generadas: alertasGeneradas };
  });
}

/**
 * TRIGGER 2 (Diario 7:00 AM): Guardia de vencimientos documentales.
 * Verifica vencimientos de Licencia, Récord de Policía y Seguro Obligatorio SOA (Ley 431).
 * Alerta a 15, 7 y 1 día antes; suspende automáticamente al vencer.
 */
function triggerGuardiaVencimientosDocumentales() {
  return withScriptLock(function () {
    const conductores = sheetToObjects(SHEETS.CONDUCTORES);
    const vehiculos = sheetToObjects(SHEETS.VEHICULOS);
    const todayMs = new Date(todayDateNI() + "T00:00:00-06:00").getTime();
    const dayMs = 24 * 3600 * 1000;

    let suspendidos = 0;
    let avisos = 0;

    conductores.forEach(function (c) {
      if (c.estado_verificacion !== "APROBADO") return;

      const veh = vehiculos.find(function (v) {
        return v.conductor_id === c.conductor_id && toBool(v.activo);
      });

      const checks = [
        { nombre: "Licencia de Conducir", fecha: c.licencia_vencimiento },
        { nombre: "Récord de Policía", fecha: c.record_vencimiento },
        { nombre: "Seguro Obligatorio SOA (Ley 431)", fecha: veh ? veh.soa_vencimiento : "" }
      ];

      const vencidos = [];
      const porVencer = [];

      checks.forEach(function (chk) {
        if (!chk.fecha) return;
        const expMs = new Date(String(chk.fecha).substring(0, 10) + "T00:00:00-06:00").getTime();
        if (isNaN(expMs)) return;
        const diffDays = Math.ceil((expMs - todayMs) / dayMs);

        if (diffDays <= 0) {
          vencidos.push(chk.nombre + " (vencido)");
        } else if (diffDays === 15 || diffDays === 7 || diffDays === 1) {
          porVencer.push(chk.nombre + " (vence en " + diffDays + " día(s))");
        }
      });

      if (vencidos.length > 0) {
        updateRowByKey(SHEETS.CONDUCTORES, "conductor_id", c.conductor_id, {
          estado_verificacion: "SUSPENDIDO",
          online: false,
          motivo_decision: "Suspensión automática por documento vencido: " + vencidos.join(", ")
        });
        notifyDriverInSupportChat(
          c.conductor_id,
          "Guardia Automática",
          "Suspensión por documento vencido",
          "Tu cuenta fue suspendida automáticamente porque venció: " +
            vencidos.join(", ") +
            ". Sube la renovación vigente para reactivarte en menos de 48h."
        );
        suspendidos++;
      } else if (porVencer.length > 0) {
        notifyDriverInSupportChat(
          c.conductor_id,
          "Guardia Automática",
          "Aviso de vencimiento próximo",
          "Recordatorio preventivo: " +
            porVencer.join(", ") +
            ". Renueva y actualiza tus documentos antes del vencimiento para evitar suspensión."
        );
        avisos++;
      }
    });

    logAdminAction("SISTEMA", "TRIGGER", "GUARDIA_VENCIMIENTOS", SHEETS.CONDUCTORES, "DIARIO", {
      suspendidos: suspendidos,
      avisos: avisos
    });
    return { suspendidos: suspendidos, avisos: avisos };
  });
}

/**
 * TRIGGER 3 (Cada 15 min): Limpieza automática de viajes BUSCANDO > 15 min y ofertas expiradas.
 */
function triggerLimpiezaViajesYOfertas() {
  return withScriptLock(function () {
    const nowMs = Date.now();
    let ofertasExpiradas = 0;
    let viajesExpirados = 0;

    const ofertas = sheetToObjects(SHEETS.OFERTAS);
    ofertas.forEach(function (o) {
      if (o.estado !== "PENDIENTE") return;
      const expMs = o.expira_en ? new Date(o.expira_en).getTime() : 0;
      if (expMs > 0 && nowMs > expMs) {
        updateRowByKey(SHEETS.OFERTAS, "oferta_id", o.oferta_id, { estado: "EXPIRADA" });
        ofertasExpiradas++;
      }
    });

    const viajes = sheetToObjects(SHEETS.VIAJES);
    viajes.forEach(function (v) {
      if (v.estado !== "BUSCANDO") return;
      const createdMs = v.creado_en ? new Date(v.creado_en).getTime() : nowMs;
      if (nowMs - createdMs > 15 * 60 * 1000) {
        updateRowByKey(SHEETS.VIAJES, "viaje_id", v.viaje_id, {
          estado: "CANCELADO",
          motivo_cancelacion: "Expirado automáticamente sin conductor asignado"
        });
        viajesExpirados++;
      }
    });

    return {
      ofertas_expiradas: ofertasExpiradas,
      viajes_expirados: viajesExpirados
    };
  });
}

/**
 * TRIGGER 4 (Diario 11:00 PM): Consolida KPIs del día en Resumen_Diario_KPIs.
 */
function triggerResumenOperativoDiario() {
  return withScriptLock(function () {
    const fecha = todayDateNI();
    const viajesHoy = sheetToObjects(SHEETS.VIAJES).filter(function (v) {
      return String(v.creado_en || "").startsWith(fecha);
    });
    const completados = viajesHoy.filter(function (v) {
      return v.estado === "COMPLETADO";
    });
    const cancelados = viajesHoy.filter(function (v) {
      return v.estado === "CANCELADO";
    });

    const kmTotales = completados.reduce(function (acc, v) {
      return acc + toNum(v.distancia_km, 0);
    }, 0);
    const volumenBruto = completados.reduce(function (acc, v) {
      return acc + toNum(v.precio_final_nio, 0);
    }, 0);
    const comisionTotal = completados.reduce(function (acc, v) {
      return acc + toNum(v.comision_cobrada_nio, 0);
    }, 0);

    const conductores = sheetToObjects(SHEETS.CONDUCTORES);
    const conductoresNuevos = conductores.filter(function (c) {
      return String(c.fecha_envio_solicitud || "").startsWith(fecha);
    }).length;
    const conductoresAprobados = conductores.filter(function (c) {
      return String(c.fecha_decision || "").startsWith(fecha) && c.estado_verificacion === "APROBADO";
    }).length;

    const ticketsHoy = sheetToObjects(SHEETS.ALERTAS_SOPORTE);
    const ticketsResueltos = ticketsHoy.filter(function (t) {
      return t.estado === "RESUELTO" && String(t.ultimo_mensaje_en || "").startsWith(fecha);
    }).length;
    const alertasSos = ticketsHoy.filter(function (t) {
      return t.categoria === "SOS" && String(t.creado_en || "").startsWith(fecha);
    }).length;

    const kpiRow = {
      fecha: fecha,
      viajes_totales: viajesHoy.length,
      viajes_completados: completados.length,
      viajes_cancelados: cancelados.length,
      km_recorridos_totales: Number(kmTotales.toFixed(2)),
      volumen_bruto_nio: Number(volumenBruto.toFixed(2)),
      comision_recaudada_nio: Number(comisionTotal.toFixed(2)),
      conductores_nuevos: conductoresNuevos,
      conductores_aprobados: conductoresAprobados,
      tickets_soporte_resueltos: ticketsResueltos,
      alertas_sos_registradas: alertasSos,
      generado_en: nowIsoNI()
    };

    const existing = findRowByKey(SHEETS.RESUMEN_KPIS, "fecha", fecha);
    if (existing) {
      updateRowByKey(SHEETS.RESUMEN_KPIS, "fecha", fecha, kpiRow);
    } else {
      appendObjectRow(SHEETS.RESUMEN_KPIS, kpiRow);
    }

    logAdminAction("SISTEMA", "TRIGGER", "RESUMEN_OPERATIVO_DIARIO", SHEETS.RESUMEN_KPIS, fecha, kpiRow);
    return kpiRow;
  });
}
