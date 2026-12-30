/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — MOTOR DE VIAJES, SUBASTA INDRIVE Y TARIFAS KM (Rides.gs)
 * ============================================================================
 */

/**
 * Calcula tarifa estimada transparente por distancia en km (Moto C$20/km, Carro C$40/km)
 * con soporte para A/C, Envíos y redondeo a múltiplo de C$5.
 */
function handleEstimateFare(payload) {
  const ciudadId = String(payload.ciudad_id || "ESTELI").toUpperCase();
  const city = findRowByKey(SHEETS.CIUDADES, "ciudad_id", ciudadId);
  if (!city) throw new Error("Ciudad no configurada: " + ciudadId);

  const globalCfg = getGlobalConfigMap();
  const rounding = toNum(globalCfg.regla_redondeo_nio, 5);
  let distanciaKm = toNum(payload.distancia_km, 0);
  if (distanciaKm <= 0 && payload.origen_lat && payload.destino_lat) {
    distanciaKm = haversineKm(
      toNum(payload.origen_lat, 0),
      toNum(payload.origen_lng, 0),
      toNum(payload.destino_lat, 0),
      toNum(payload.destino_lng, 0)
    );
  }
  const duracionMin = toNum(payload.duracion_min, Math.max(3, Math.round(distanciaKm * 2.6)));
  const tasaUsd = toNum(globalCfg.tasa_cambio_usd_nio, 36.62);

  const servicios = ["MOTO", "CARRO", "CARRO_AC", "ENVIO_MOTO"];
  const cotizaciones = {};
  servicios.forEach(function (svc) {
    const calc = computeSuggestedFareForCity(city, svc, distanciaKm, rounding);
    calc.duracion_min = duracionMin;
    calc.tarifa_usd_ref = Number((calc.tarifa_sugerida_nio / tasaUsd).toFixed(2));
    cotizaciones[svc] = calc;
  });

  return {
    ciudad_id: ciudadId,
    modo_operacion: city.modo_operacion,
    distancia_km: Number(distanciaKm.toFixed(2)),
    duracion_min: duracionMin,
    tasa_cambio_usd_nio: tasaUsd,
    cotizaciones: cotizaciones
  };
}

/**
 * Crea una nueva solicitud de viaje (con punto de referencia obligatorio y tarifa por km).
 */
function handleCreateRide(payload) {
  if (!payload.pasajero_id || !payload.origen_referencia) {
    throw new Error("pasajero_id y origen_referencia (Punto de referencia) son obligatorios.");
  }
  if (String(payload.origen_referencia).trim().length < 5) {
    throw new Error("Escribe un Punto de referencia claro (mínimo 5 caracteres).");
  }

  return withScriptLock(function () {
    // Seguridad: impedir viajes activos duplicados simultáneos para el mismo pasajero
    const existingActive = sheetToObjects(SHEETS.VIAJES).find(function (v) {
      return (
        v.pasajero_id === payload.pasajero_id &&
        ["BUSCANDO", "ASIGNADO", "CONDUCTOR_LLEGO", "EN_CURSO"].indexOf(v.estado) !== -1
      );
    });
    if (existingActive) {
      throw new Error(
        "Ya tienes un viaje activo (" + existingActive.viaje_id + "). Cancélalo o complétalo antes de pedir otro."
      );
    }

    const ciudadId = String(payload.ciudad_id || "ESTELI").toUpperCase();
    const city = findRowByKey(SHEETS.CIUDADES, "ciudad_id", ciudadId);
    if (!city || !toBool(city.activa)) {
      throw new Error("La ciudad seleccionada no está activa actualmente.");
    }

    const globalCfg = getGlobalConfigMap();
    const rounding = toNum(globalCfg.regla_redondeo_nio, 5);
    const tipoServicio = String(payload.tipo_servicio || "MOTO").toUpperCase();

    let distanciaKm = toNum(payload.distancia_km, 0);
    if (distanciaKm <= 0) {
      distanciaKm = haversineKm(
        toNum(payload.origen_lat, city.lat_centro),
        toNum(payload.origen_lng, city.lng_centro),
        toNum(payload.destino_lat, city.lat_centro),
        toNum(payload.destino_lng, city.lng_centro)
      );
    }
    const duracionMin = toNum(payload.duracion_min, Math.max(3, Math.round(distanciaKm * 2.6)));
    const fare = computeSuggestedFareForCity(city, tipoServicio, distanciaKm, rounding);

    const isFixed = city.modo_operacion === "TARIFA_FIJA";
    const ofertaPasajero = isFixed
      ? fare.tarifa_sugerida_nio
      : Math.max(
          fare.tarifa_min_nio,
          toNum(payload.oferta_pasajero_nio, fare.tarifa_sugerida_nio)
        );

    const pinInicio = String(Math.floor(1000 + Math.random() * 9000));
    const viaje = {
      viaje_id: generateId("VIA"),
      pasajero_id: payload.pasajero_id,
      conductor_id: "",
      vehiculo_id: "",
      ciudad_id: ciudadId,
      tipo_servicio: tipoServicio,
      origen_lat: toNum(payload.origen_lat, city.lat_centro),
      origen_lng: toNum(payload.origen_lng, city.lng_centro),
      origen_direccion: String(payload.origen_direccion || "").trim(),
      origen_referencia: String(payload.origen_referencia).trim(),
      destino_lat: toNum(payload.destino_lat, city.lat_centro),
      destino_lng: toNum(payload.destino_lng, city.lng_centro),
      destino_direccion: String(payload.destino_direccion || "").trim(),
      destino_referencia: String(payload.destino_referencia || "").trim(),
      paradas_json: JSON.stringify(payload.paradas || []),
      distancia_km: fare.distancia_km,
      duracion_min: duracionMin,
      precio_km_aplicado_nio: fare.precio_km_aplicado_nio,
      tarifa_sugerida_nio: fare.tarifa_sugerida_nio,
      oferta_pasajero_nio: ofertaPasajero,
      precio_final_nio: ofertaPasajero,
      metodo_pago: payload.metodo_pago || "EFECTIVO_NIO",
      notas_pasajero: String(payload.notas_pasajero || "").trim(),
      pin_inicio: pinInicio,
      estado: "BUSCANDO",
      modo_lanzamiento_aplicado: toBool(city.modo_lanzamiento_gratis),
      comision_pct_aplicada: 0,
      comision_cobrada_nio: 0,
      ganancia_neta_conductor_nio: ofertaPasajero,
      motivo_cancelacion: "",
      token_rastreo_publico: generatePublicToken(),
      creado_en: nowIsoNI(),
      aceptado_en: "",
      iniciado_en: "",
      completado_en: ""
    };

    appendObjectRow(SHEETS.VIAJES, viaje);
    return viaje;
  });
}

/**
 * Permite al pasajero subir su oferta en vivo mientras el viaje está en estado BUSCANDO.
 */
function handleUpdatePassengerOffer(payload) {
  return withScriptLock(function () {
    const viaje = findRowByKey(SHEETS.VIAJES, "viaje_id", payload.viaje_id);
    if (!viaje) throw new Error("Viaje no encontrado.");
    if (viaje.estado !== "BUSCANDO") {
      throw new Error("Solo puedes modificar la oferta mientras buscas conductor.");
    }
    const nuevaOferta = toNum(payload.oferta_pasajero_nio, 0);
    if (nuevaOferta <= 0) throw new Error("Oferta inválida.");
    return updateRowByKey(SHEETS.VIAJES, "viaje_id", viaje.viaje_id, {
      oferta_pasajero_nio: nuevaOferta,
      precio_final_nio: nuevaOferta
    });
  });
}

/**
 * Feed en vivo de solicitudes BUSCANDO disponibles para un conductor según ciudad y modalidad.
 */
function handleGetAvailableRidesForDriver(payload) {
  const conductorId = payload.conductor_id;
  const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", conductorId);
  if (!driver) throw new Error("Conductor no encontrado.");

  const pasajeros = sheetToObjects(SHEETS.PASAJEROS);
  const pasajeroMap = {};
  pasajeros.forEach(function (p) {
    pasajeroMap[p.pasajero_id] = sanitizePassenger(p);
  });

  const mod = String(driver.modalidad || "MOTO").toUpperCase();
  const rides = sheetToObjects(SHEETS.VIAJES).filter(function (v) {
    if (v.estado !== "BUSCANDO") return false;
    if (String(v.ciudad_id).toUpperCase() !== String(driver.ciudad_id).toUpperCase()) return false;
    if (mod === "AMBOS") return true;
    if (mod === "MOTO") return v.tipo_servicio === "MOTO" || v.tipo_servicio === "ENVIO_MOTO";
    return v.tipo_servicio === "CARRO" || v.tipo_servicio === "CARRO_AC";
  });

  return rides.map(function (v) {
    const pax = pasajeroMap[v.pasajero_id] || null;
    const distToPickup =
      toNum(driver.lat_actual, 0) !== 0
        ? haversineKm(
            toNum(driver.lat_actual, 0),
            toNum(driver.lng_actual, 0),
            toNum(v.origen_lat, 0),
            toNum(v.origen_lng, 0)
          )
        : 1.2;
    return Object.assign({}, v, {
      distancia_al_pasajero_km: distToPickup,
      pasajero: pax
        ? {
            nombre: pax.nombre + " " + pax.apellido,
            calificacion_promedio: pax.calificacion_promedio,
            total_viajes: pax.total_viajes,
            cedula_verificada: pax.cedula_verificada
          }
        : null
    });
  });
}

/**
 * Envía una oferta o contraoferta de un conductor para un viaje en subasta.
 */
function handleSubmitOffer(payload) {
  return withScriptLock(function () {
    const viaje = findRowByKey(SHEETS.VIAJES, "viaje_id", payload.viaje_id);
    if (!viaje || viaje.estado !== "BUSCANDO") {
      throw new Error("Este viaje ya no está disponible para ofertar.");
    }
    const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", payload.conductor_id);
    if (!driver || driver.estado_verificacion !== "APROBADO") {
      throw new Error("Tu cuenta de conductor debe estar APROBADA para ofertar.");
    }

    const precio = toNum(payload.precio_ofertado_nio, 0);
    if (precio <= 0 || precio > 20000) {
      throw new Error("Precio ofertado fuera de rango permitido.");
    }

    // Seguridad: evitar ofertas duplicadas pendientes del mismo conductor en el mismo viaje
    const existingPending = sheetToObjects(SHEETS.OFERTAS).find(function (o) {
      return (
        o.viaje_id === viaje.viaje_id &&
        o.conductor_id === driver.conductor_id &&
        o.estado === "PENDIENTE"
      );
    });
    if (existingPending) {
      return updateRowByKey(SHEETS.OFERTAS, "oferta_id", existingPending.oferta_id, {
        precio_ofertado_nio: precio,
        eta_minutos: toNum(payload.eta_minutos, 5)
      });
    }

    const vehicles = sheetToObjects(SHEETS.VEHICULOS).filter(function (v) {
      return v.conductor_id === driver.conductor_id && toBool(v.activo);
    });
    const vehicleId = payload.vehiculo_id || (vehicles.length > 0 ? vehicles[0].vehiculo_id : "");

    const globalCfg = getGlobalConfigMap();
    const auctionSecs = toNum(globalCfg.segundos_subasta, 120);
    const now = nowIsoNI();
    const expiraEn = addMinutesIsoNI(new Date(), Math.max(1, auctionSecs / 60));

    const offer = {
      oferta_id: generateId("OFE"),
      viaje_id: viaje.viaje_id,
      conductor_id: driver.conductor_id,
      vehiculo_id: vehicleId,
      precio_ofertado_nio: toNum(payload.precio_ofertado_nio, viaje.oferta_pasajero_nio),
      eta_minutos: toNum(payload.eta_minutos, 5),
      estado: "PENDIENTE",
      creado_en: now,
      expira_en: expiraEn
    };

    appendObjectRow(SHEETS.OFERTAS, offer);
    return offer;
  });
}

/**
 * Acepta una oferta de conductor (o asignación directa) con bloqueo LockService
 * para garantizar que un viaje nunca se asigne a dos conductores.
 */
function handleAcceptOffer(payload) {
  return withScriptLock(function () {
    const offer = findRowByKey(SHEETS.OFERTAS, "oferta_id", payload.oferta_id);
    if (!offer || offer.estado !== "PENDIENTE") {
      throw new Error("La oferta ya no está disponible, fue cancelada o expiró.");
    }
    if (offer.expira_en && new Date(offer.expira_en).getTime() < Date.now()) {
      updateRowByKey(SHEETS.OFERTAS, "oferta_id", offer.oferta_id, { estado: "EXPIRADA" });
      throw new Error("Esta oferta ya expiró. Elige otra oferta disponible.");
    }
    const viaje = findRowByKey(SHEETS.VIAJES, "viaje_id", offer.viaje_id);
    if (!viaje || viaje.estado !== "BUSCANDO") {
      throw new Error("El viaje ya fue asignado o cancelado.");
    }

    // Marcar oferta aceptada y rechazar las demás del mismo viaje
    const allOffers = sheetToObjects(SHEETS.OFERTAS);
    allOffers.forEach(function (o) {
      if (o.viaje_id === viaje.viaje_id) {
        updateRowByKey(SHEETS.OFERTAS, "oferta_id", o.oferta_id, {
          estado: o.oferta_id === offer.oferta_id ? "ACEPTADA" : "RECHAZADA"
        });
      }
    });

    const precioFinal = toNum(offer.precio_ofertado_nio, viaje.oferta_pasajero_nio);
    const updatedViaje = updateRowByKey(SHEETS.VIAJES, "viaje_id", viaje.viaje_id, {
      conductor_id: offer.conductor_id,
      vehiculo_id: offer.vehiculo_id,
      precio_final_nio: precioFinal,
      estado: "ASIGNADO",
      aceptado_en: nowIsoNI()
    });

    return updatedViaje;
  });
}

/**
 * Actualiza el ciclo de vida del viaje:
 * ASIGNADO -> CONDUCTOR_LLEGO -> EN_CURSO (valida PIN si está activo) -> COMPLETADO (0% o comisión) | CANCELADO.
 */
function handleUpdateRideStatus(payload) {
  return withScriptLock(function () {
    const viaje = findRowByKey(SHEETS.VIAJES, "viaje_id", payload.viaje_id);
    if (!viaje) throw new Error("Viaje no encontrado.");

    const nuevoEstado = String(payload.estado || "").toUpperCase();
    const now = nowIsoNI();
    const patch = { estado: nuevoEstado };

    if (nuevoEstado === "EN_CURSO") {
      const globalCfg = getGlobalConfigMap();
      if (toBool(globalCfg.feature_pin_seguridad) && payload.pin_inicio) {
        if (String(payload.pin_inicio).trim() !== String(viaje.pin_inicio).trim()) {
          throw new Error("PIN de inicio incorrecto. Pide el código de 4 dígitos al pasajero.");
        }
      }
      patch.iniciado_en = now;
    } else if (nuevoEstado === "CANCELADO") {
      patch.motivo_cancelacion = String(payload.motivo_cancelacion || "Cancelado por el usuario");
    } else if (nuevoEstado === "COMPLETADO") {
      if (viaje.estado === "COMPLETADO") {
        return viaje;
      }
      const city = findRowByKey(SHEETS.CIUDADES, "ciudad_id", viaje.ciudad_id);
      const driver = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", viaje.conductor_id);
      const pax = findRowByKey(SHEETS.PASAJEROS, "pasajero_id", viaje.pasajero_id);

      const precioFinal = toNum(viaje.precio_final_nio, viaje.oferta_pasajero_nio);
      const launchFree = city ? toBool(city.modo_lanzamiento_gratis) : true;
      const driverExempt =
        driver &&
        driver.exento_comision_hasta &&
        new Date(driver.exento_comision_hasta).getTime() > Date.now();

      let comisionPct = 0;
      let comisionCobrada = 0;

      if (!launchFree && !driverExempt && city) {
        if (viaje.tipo_servicio === "CARRO" || viaje.tipo_servicio === "CARRO_AC") {
          comisionPct = toNum(city.comision_pct_carro, 10);
        } else if (viaje.tipo_servicio === "ENVIO_MOTO") {
          comisionPct = toNum(city.comision_pct_envio, 10);
        } else {
          comisionPct = toNum(city.comision_pct_moto, 10);
        }
        comisionCobrada = Number(((precioFinal * comisionPct) / 100).toFixed(2));
      }

      patch.modo_lanzamiento_aplicado = launchFree || Boolean(driverExempt);
      patch.comision_pct_aplicada = comisionPct;
      patch.comision_cobrada_nio = comisionCobrada;
      patch.ganancia_neta_conductor_nio = Number((precioFinal - comisionCobrada).toFixed(2));
      patch.completado_en = now;

      // Actualizar contadores y descontar comisión de billetera si aplica
      if (driver) {
        const nuevoSaldo = Number((toNum(driver.saldo_billetera_nio, 0) - comisionCobrada).toFixed(2));
        updateRowByKey(SHEETS.CONDUCTORES, "conductor_id", driver.conductor_id, {
          total_viajes: toNum(driver.total_viajes, 0) + 1,
          saldo_billetera_nio: nuevoSaldo
        });
        if (comisionCobrada > 0) {
          appendObjectRow(SHEETS.BILLETERA, {
            movimiento_id: generateId("MOV"),
            conductor_id: driver.conductor_id,
            viaje_id: viaje.viaje_id,
            tipo: "DESCUENTO_COMISION",
            monto_nio: -comisionCobrada,
            banco: "AUTOMATICO",
            referencia_bancaria: "COMISION-" + viaje.viaje_id,
            comprobante_url: "",
            estado: "APROBADO",
            admin_revisor: "SISTEMA",
            creado_en: now
          });
        }
      }
      if (pax) {
        updateRowByKey(SHEETS.PASAJEROS, "pasajero_id", pax.pasajero_id, {
          total_viajes: toNum(pax.total_viajes, 0) + 1
        });
      }
    }

    return updateRowByKey(SHEETS.VIAJES, "viaje_id", viaje.viaje_id, patch);
  });
}

/**
 * Obtiene el detalle completo de un viaje con ofertas, conductor, vehículo y enlaces Waze/GMaps.
 */
function handleGetRideDetail(payload) {
  const viaje = findRowByKey(SHEETS.VIAJES, "viaje_id", payload.viaje_id);
  if (!viaje) throw new Error("Viaje no encontrado.");

  const ofertas = sheetToObjects(SHEETS.OFERTAS)
    .filter(function (o) {
      return o.viaje_id === viaje.viaje_id && o.estado === "PENDIENTE";
    })
    .map(function (o) {
      const drv = findRowByKey(SHEETS.CONDUCTORES, "conductor_id", o.conductor_id);
      const veh = findRowByKey(SHEETS.VEHICULOS, "vehiculo_id", o.vehiculo_id);
      return Object.assign({}, o, {
        conductor: drv ? sanitizeDriver(drv) : null,
        vehiculo: veh || null
      });
    });

  const driver = viaje.conductor_id
    ? findRowByKey(SHEETS.CONDUCTORES, "conductor_id", viaje.conductor_id)
    : null;
  const vehicle = viaje.vehiculo_id
    ? findRowByKey(SHEETS.VEHICULOS, "vehiculo_id", viaje.vehiculo_id)
    : null;
  const passenger = findRowByKey(SHEETS.PASAJEROS, "pasajero_id", viaje.pasajero_id);

  return {
    viaje: viaje,
    ofertas: ofertas,
    conductor: driver ? sanitizeDriver(driver) : null,
    vehiculo: vehicle || null,
    pasajero: passenger ? sanitizePassenger(passenger) : null,
    navegacion: {
      recogida_waze: "https://waze.com/ul?ll=" + viaje.origen_lat + "," + viaje.origen_lng + "&navigate=yes",
      recogida_google_maps:
        "https://www.google.com/maps/dir/?api=1&destination=" +
        viaje.origen_lat +
        "," +
        viaje.origen_lng +
        "&travelmode=driving",
      destino_waze: "https://waze.com/ul?ll=" + viaje.destino_lat + "," + viaje.destino_lng + "&navigate=yes",
      destino_google_maps:
        "https://www.google.com/maps/dir/?api=1&destination=" +
        viaje.destino_lat +
        "," +
        viaje.destino_lng +
        "&travelmode=driving"
    }
  };
}

/**
 * Vista pública de Escudo de Seguridad (/rastreo/{token}) sin exponer datos privados sensibles.
 */
function handleGetPublicTracking(payload) {
  const token = String(payload.token || "").trim();
  if (!token) throw new Error("Token de rastreo requerido.");

  const viaje = findRowByKey(SHEETS.VIAJES, "token_rastreo_publico", token);
  if (!viaje) throw new Error("Enlace de rastreo no válido o expirado.");

  const driver = viaje.conductor_id
    ? findRowByKey(SHEETS.CONDUCTORES, "conductor_id", viaje.conductor_id)
    : null;
  const vehicle = viaje.vehiculo_id
    ? findRowByKey(SHEETS.VEHICULOS, "vehiculo_id", viaje.vehiculo_id)
    : null;

  return {
    viaje_id: viaje.viaje_id,
    ciudad_id: viaje.ciudad_id,
    tipo_servicio: viaje.tipo_servicio,
    estado: viaje.estado,
    origen_direccion: viaje.origen_direccion,
    origen_referencia: viaje.origen_referencia,
    origen_lat: toNum(viaje.origen_lat, 0),
    origen_lng: toNum(viaje.origen_lng, 0),
    destino_direccion: viaje.destino_direccion,
    destino_referencia: viaje.destino_referencia,
    destino_lat: toNum(viaje.destino_lat, 0),
    destino_lng: toNum(viaje.destino_lng, 0),
    distancia_km: toNum(viaje.distancia_km, 0),
    duracion_min: toNum(viaje.duracion_min, 0),
    conductor: driver
      ? {
          nombre_completo: driver.nombre_completo,
          calificacion_promedio: toNum(driver.calificacion_promedio, 5),
          lat_actual: toNum(driver.lat_actual, 0),
          lng_actual: toNum(driver.lng_actual, 0),
          ultima_actualizacion_gps: driver.ultima_actualizacion_gps
        }
      : null,
    vehiculo: vehicle
      ? {
          marca: vehicle.marca,
          modelo: vehicle.modelo,
          color: vehicle.color,
          placa: vehicle.placa,
          tipo: vehicle.tipo
        }
      : null
  };
}

/**
 * Calificación mutua 1-5 estrellas con etiquetas rápidas y recálculo de promedio.
 */
function handleRateRide(payload) {
  return withScriptLock(function () {
    const estrellas = Math.min(5, Math.max(1, toNum(payload.estrellas, 5)));
    const ratingRow = {
      calificacion_id: generateId("CAL"),
      viaje_id: payload.viaje_id,
      de_rol: String(payload.de_rol).toUpperCase(),
      de_id: payload.de_id,
      para_rol: String(payload.para_rol).toUpperCase(),
      para_id: payload.para_id,
      estrellas: estrellas,
      etiquetas_json: JSON.stringify(payload.etiquetas || []),
      comentario: String(payload.comentario || "").trim(),
      bloquear_emparejamiento: toBool(payload.bloquear_emparejamiento),
      creado_en: nowIsoNI()
    };
    appendObjectRow(SHEETS.CALIFICACIONES, ratingRow);

    // Recalcular promedio del destinatario
    const allRatings = sheetToObjects(SHEETS.CALIFICACIONES).filter(function (c) {
      return c.para_rol === ratingRow.para_rol && c.para_id === ratingRow.para_id;
    });
    const avg =
      allRatings.reduce(function (acc, item) {
        return acc + toNum(item.estrellas, 5);
      }, 0) / Math.max(1, allRatings.length);
    const roundedAvg = Number(avg.toFixed(2));

    if (ratingRow.para_rol === "CONDUCTOR") {
      updateRowByKey(SHEETS.CONDUCTORES, "conductor_id", ratingRow.para_id, {
        calificacion_promedio: roundedAvg
      });
    } else if (ratingRow.para_rol === "PASAJERO") {
      updateRowByKey(SHEETS.PASAJEROS, "pasajero_id", ratingRow.para_id, {
        calificacion_promedio: roundedAvg
      });
    }

    return { calificacion: ratingRow, nuevo_promedio: roundedAvg };
  });
}

/**
 * Permite al conductor retirar/cancelar su propia oferta PENDIENTE con LockService.
 */
function handleCancelOffer(payload) {
  return withScriptLock(function () {
    const offer = findRowByKey(SHEETS.OFERTAS, "oferta_id", payload.oferta_id);
    if (!offer) throw new Error("Oferta no encontrada.");
    if (offer.estado !== "PENDIENTE") {
      throw new Error("Solo se pueden cancelar ofertas en estado PENDIENTE.");
    }
    if (payload.conductor_id && offer.conductor_id !== payload.conductor_id) {
      throw new Error("No tienes permiso para cancelar la oferta de otro conductor.");
    }
    return updateRowByKey(SHEETS.OFERTAS, "oferta_id", offer.oferta_id, {
      estado: "CANCELADA"
    });
  });
}

/**
 * Permite al pasajero rechazar/descartar una oferta específica durante la subasta.
 */
function handleRejectOffer(payload) {
  return withScriptLock(function () {
    const offer = findRowByKey(SHEETS.OFERTAS, "oferta_id", payload.oferta_id);
    if (!offer) throw new Error("Oferta no encontrada.");
    if (offer.estado !== "PENDIENTE") return offer;
    return updateRowByKey(SHEETS.OFERTAS, "oferta_id", offer.oferta_id, {
      estado: "RECHAZADA"
    });
  });
}

/**
 * Lista las ofertas PENDIENTES activas enviadas por un conductor para poder cancelarlas.
 */
function handleGetDriverPendingOffers(payload) {
  const conductorId = payload.conductor_id;
  const nowMs = Date.now();
  return sheetToObjects(SHEETS.OFERTAS).filter(function (o) {
    if (o.conductor_id !== conductorId || o.estado !== "PENDIENTE") return false;
    if (o.expira_en && new Date(o.expira_en).getTime() < nowMs) return false;
    return true;
  });
}

/**
 * Cancelación segura de viaje tanto por PASAJERO como por CONDUCTOR.
 * Si el conductor cancela antes de iniciar y reabrir_para_otros=true,
 * el viaje vuelve a BUSCANDO para que el pasajero no quede varado.
 */
function handleCancelRide(payload) {
  return withScriptLock(function () {
    const viaje = findRowByKey(SHEETS.VIAJES, "viaje_id", payload.viaje_id);
    if (!viaje) throw new Error("Viaje no encontrado.");
    if (viaje.estado === "COMPLETADO") {
      throw new Error("Un viaje ya completado no puede cancelarse.");
    }
    if (viaje.estado === "CANCELADO") {
      return viaje;
    }

    const actorRol = String(payload.actor_rol || "PASAJERO").toUpperCase();
    const motivo = String(payload.motivo || "Cancelado por " + actorRol).trim();
    const reabrir = actorRol === "CONDUCTOR" && toBool(payload.reabrir_para_otros) && viaje.estado !== "EN_CURSO";

    if (reabrir) {
      return updateRowByKey(SHEETS.VIAJES, "viaje_id", viaje.viaje_id, {
        conductor_id: "",
        vehiculo_id: "",
        estado: "BUSCANDO",
        aceptado_en: "",
        motivo_cancelacion: "Conductor anterior liberó el viaje: " + motivo
      });
    }

    // Expirar/cancelar ofertas pendientes de ese viaje
    const allOffers = sheetToObjects(SHEETS.OFERTAS);
    allOffers.forEach(function (o) {
      if (o.viaje_id === viaje.viaje_id && o.estado === "PENDIENTE") {
        updateRowByKey(SHEETS.OFERTAS, "oferta_id", o.oferta_id, { estado: "CANCELADA" });
      }
    });

    return updateRowByKey(SHEETS.VIAJES, "viaje_id", viaje.viaje_id, {
      estado: "CANCELADO",
      motivo_cancelacion: "[" + actorRol + "] " + motivo
    });
  });
}

/**
 * Historial de viajes del pasajero o conductor.
 */
function handleGetRideHistory(payload) {
  const rol = String(payload.rol || "PASAJERO").toUpperCase();
  const userId = payload.usuario_id;
  const allRides = sheetToObjects(SHEETS.VIAJES);
  return allRides
    .filter(function (v) {
      return rol === "CONDUCTOR" ? v.conductor_id === userId : v.pasajero_id === userId;
    })
    .reverse();
}
