/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — BILLETERA PREPAGO Y RECARGAS LOCALES (Wallet.gs)
 * ============================================================================
 */

/**
 * Resumen de billetera del conductor, ahorro acumulado en 0% comisión y movimientos.
 */
function handleGetWalletSummary(payload) {
  const conductorId = payload.conductor_id;
  const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", conductorId);
  if (!driver) throw new Error("Conductor no encontrado.");

  const city = findRowByKey(SHEETS.CIUDADES, "ciudad_id", driver.ciudad_id);
  const movimientos = sheetToObjects(SHEETS.BILLETERA)
    .filter(function (m) {
      return m.conductor_id === conductorId;
    })
    .reverse();

  const completedRides = sheetToObjects(SHEETS.VIAJES).filter(function (v) {
    return v.conductor_id === conductorId && v.estado === "COMPLETADO";
  });

  let ahorroLanzamiento = 0;
  let gananciasTotales = 0;
  completedRides.forEach(function (v) {
    const finalPrice = toNum(v.precio_final_nio, 0);
    gananciasTotales += toNum(v.ganancia_neta_conductor_nio, finalPrice);
    if (toBool(v.modo_lanzamiento_aplicado)) {
      const pctRef = city ? toNum(city.comision_pct_moto, 10) : 10;
      ahorroLanzamiento += (finalPrice * pctRef) / 100;
    }
  });

  const cuentasBancarias = sheetToObjects(SHEETS.CUENTAS_BANCARIAS).filter(function (c) {
    return toBool(c.activa);
  });

  return {
    conductor_id: conductorId,
    saldo_billetera_nio: toNum(driver.saldo_billetera_nio, 0),
    modo_lanzamiento_gratis: city ? toBool(city.modo_lanzamiento_gratis) : true,
    es_conductor_fundador: toBool(driver.es_conductor_fundador),
    exento_comision_hasta: driver.exento_comision_hasta || "",
    saldo_minimo_requerido_nio: city ? toNum(city.saldo_minimo_billetera_nio, 50) : 50,
    ganancias_totales_nio: Number(gananciasTotales.toFixed(2)),
    ahorro_comision_0_pct_nio: Number(ahorroLanzamiento.toFixed(2)),
    cuentas_bancarias: cuentasBancarias,
    movimientos: movimientos
  };
}

/**
 * Envía una solicitud de recarga de billetera subiendo el comprobante bancario a Drive.
 */
function handleSubmitRechargeRequest(payload) {
  if (!payload.conductor_id || toNum(payload.monto_nio, 0) <= 0) {
    throw new Error("conductor_id y monto_nio mayor a 0 son obligatorios.");
  }

  return withScriptLock(function () {
    const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", payload.conductor_id);
    if (!driver) throw new Error("Conductor no encontrado.");

    const comprobanteUrl = payload.comprobante_base64
      ? uploadBase64ImageToDrive("RECARGAS", driver.conductor_id, "comprobante", payload.comprobante_base64)
      : payload.comprobante_url || "";

    const mov = {
      movimiento_id: generateId("MOV"),
      conductor_id: driver.conductor_id,
      viaje_id: "",
      tipo: "RECARGA",
      monto_nio: toNum(payload.monto_nio, 0),
      banco: String(payload.banco || "BAC Credomatic"),
      referencia_bancaria: String(payload.referencia_bancaria || "").trim(),
      comprobante_url: comprobanteUrl,
      estado: "PENDIENTE",
      admin_revisor: "",
      creado_en: nowIsoNI()
    };

    appendObjectRow(SHEETS.BILLETERA, mov);
    return mov;
  });
}

/**
 * Acción Admin 1-Clic: Aprobar y Acreditar recarga de billetera con LockService.
 */
function handleApproveRechargeOneClick(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "FINANZAS"]);

  return withScriptLock(function () {
    const mov = findRowByKey(SHEETS.BILLETERA, "movimiento_id", payload.movimiento_id);
    if (!mov) throw new Error("Movimiento de recarga no encontrado.");
    if (mov.estado !== "PENDIENTE") {
      throw new Error("Este movimiento ya fue procesado (estado: " + mov.estado + ").");
    }

    const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", mov.conductor_id);
    if (!driver) throw new Error("Conductor asociado no encontrado.");

    const monto = toNum(mov.monto_nio, 0);
    const nuevoSaldo = Number((toNum(driver.saldo_billetera_nio, 0) + monto).toFixed(2));

    updateRowByKey(SHEETS.CONDUCTORES, "conductor_id", driver.conductor_id, {
      saldo_billetera_nio: nuevoSaldo
    });
    const updatedMov = updateRowByKey(SHEETS.BILLETERA, "movimiento_id", mov.movimiento_id, {
      estado: "APROBADO",
      admin_revisor: adminSession.email
    });

    logAdminAction(
      adminSession.email,
      adminSession.rol,
      "APROBAR_RECARGA_1CLIC",
      SHEETS.BILLETERA,
      mov.movimiento_id,
      { conductor_id: driver.conductor_id, monto_nio: monto, nuevo_saldo_nio: nuevoSaldo }
    );

    return {
      movimiento: updatedMov,
      nuevo_saldo_nio: nuevoSaldo
    };
  });
}

/**
 * Acción Admin 1-Clic: Rechazar comprobante de recarga.
 */
function handleRejectRechargeOneClick(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "FINANZAS"]);

  return withScriptLock(function () {
    const mov = findRowByKey(SHEETS.BILLETERA, "movimiento_id", payload.movimiento_id);
    if (!mov) throw new Error("Movimiento no encontrado.");
    if (mov.estado !== "PENDIENTE") {
      throw new Error("El movimiento ya fue procesado.");
    }

    const updated = updateRowByKey(SHEETS.BILLETERA, "movimiento_id", mov.movimiento_id, {
      estado: "RECHAZADO",
      admin_revisor: adminSession.email
    });

    logAdminAction(
      adminSession.email,
      adminSession.rol,
      "RECHAZAR_RECARGA_1CLIC",
      SHEETS.BILLETERA,
      mov.movimiento_id,
      { motivo: payload.motivo || "Comprobante no verificado" }
    );

    return updated;
  });
}

/**
 * Acción Admin 1-Clic: Acreditar Bono de Referido o Ajuste Manual de Saldo.
 */
function handleCreditBonusOneClick(payload, adminSession) {
  requireAdminRole(adminSession, ["SUPERADMIN", "FINANZAS"]);
  const monto = toNum(payload.monto_nio, 0);
  if (!payload.conductor_id || monto === 0) {
    throw new Error("conductor_id y monto_nio distinto de 0 son obligatorios.");
  }

  return withScriptLock(function () {
    const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", payload.conductor_id);
    if (!driver) throw new Error("Conductor no encontrado.");

    const nuevoSaldo = Number((toNum(driver.saldo_billetera_nio, 0) + monto).toFixed(2));
    updateRowByKey(SHEETS.CONDUCTORES, "conductor_id", driver.conductor_id, {
      saldo_billetera_nio: nuevoSaldo
    });

    const mov = {
      movimiento_id: generateId("MOV"),
      conductor_id: driver.conductor_id,
      viaje_id: "",
      tipo: payload.tipo || "BONO_REFERIDO",
      monto_nio: monto,
      banco: "INTERNO",
      referencia_bancaria: payload.referencia || "BONO-ADMIN",
      comprobante_url: "",
      estado: "APROBADO",
      admin_revisor: adminSession.email,
      creado_en: nowIsoNI()
    };
    appendObjectRow(SHEETS.BILLETERA, mov);

    logAdminAction(
      adminSession.email,
      adminSession.rol,
      "ACREDITAR_BONO_1CLIC",
      SHEETS.BILLETERA,
      mov.movimiento_id,
      { conductor_id: driver.conductor_id, monto_nio: monto, nuevo_saldo_nio: nuevoSaldo }
    );

    return { movimiento: mov, nuevo_saldo_nio: nuevoSaldo };
  });
}
