// ============================================================================
// VEKTO DRIVE NICARAGUA — SIMULADOR END-TO-END COMPLETO (9 ETAPAS)
// Ejecuta y valida el ciclo completo de negocio:
// 1. Personalizar app en Admin
// 2. Registrar conductor inDrive Nicaragua (SLA 48h)
// 3. Chatear en Soporte (Conductor <-> Admin)
// 4. Aprobar conductor en 1 clic (<48h + Fundador)
// 5. Cotizar viaje por km (C$20/km Moto, C$40/km Carro) y solicitar viaje
// 6. Subasta en vivo + Chat del Viaje
// 7. Generar deep links Waze / Google Maps + Rastreo Público /rastreo/{token}
// 8. Completar viaje con 0% comisión (100% ganancia conductor)
// 9. Activar comisiones en 1 clic -> Recarga bancaria -> Descuento automático
// ============================================================================

import assert from "node:assert/strict";
import {
  buildNavigationLinks,
  calculateAllServiceFares,
  getVektoRepository,
} from "../packages/shared/dist/index.js";

async function runE2ESimulation() {
  process.env.NEXT_PUBLIC_FORCE_SANDBOX = "true";
  const repo = getVektoRepository();
  repo.resetSandboxData?.();

  console.log("\n🚀 INICIANDO SIMULACIÓN END-TO-END — VEKTO DRIVE NICARAGUA\n");

  // --------------------------------------------------------------------------
  // ETAPA 1: Login Admin y Personalización Total en 1 Clic
  // --------------------------------------------------------------------------
  const adminSession = await repo.loginAdmin("admin@vektodrive.ni", "VektoAdmin2026!");
  assert.equal(adminSession.admin.rol, "SUPERADMIN");

  const updatedCfg = await repo.updateGlobalConfig(
    {
      app_nombre: "Vekto Drive Estelí",
      color_primario: "#A3E635",
      banner_pasajero_texto: "⚡ Piloto Nicaragua Activo: Moto C$20/km • Carro C$40/km",
    },
    adminSession.token
  );
  assert.equal(updatedCfg.global.app_nombre, "Vekto Drive Estelí");
  console.log("✅ [1/9] Personalización Admin publicada en 1 clic:", updatedCfg.global.app_nombre);

  // --------------------------------------------------------------------------
  // ETAPA 2: Registro Completo de Conductor (Requisitos inDrive Nicaragua)
  // --------------------------------------------------------------------------
  const appRes = await repo.submitDriverApplication({
    telefono_ni: "+505 8711-2233",
    password: "DriverPass2026!",
    nombre_completo: "Lester Josué Morales",
    fecha_nacimiento: "1995-03-14",
    correo: "lester.morales@correo.ni",
    ciudad_id: "GRANADA",
    modalidad: "MOTO",
    app_navegacion_preferida: "WAZE",
    foto_perfil_url: "https://placehold.co/400x400/0f172a/a3e635?text=Selfie",
    cedula_numero: "201-140395-0007N",
    cedula_frente_url: "https://placehold.co/600x400?text=CedulaFrente",
    cedula_reverso_url: "https://placehold.co/600x400?text=CedulaReverso",
    selfie_cedula_url: "https://placehold.co/600x400?text=SelfieCedula",
    record_policia_url: "https://placehold.co/600x400?text=RecordPolicia",
    record_vencimiento: "2027-06-30",
    licencia_numero: "LIC-GR-88412",
    licencia_categoria: "Cat. 1 y 2 (Moto)",
    licencia_vencimiento: "2028-06-30",
    licencia_frente_url: "https://placehold.co/600x400?text=LicenciaFrente",
    licencia_reverso_url: "https://placehold.co/600x400?text=LicenciaReverso",
    vehiculo: {
      tipo: "MOTO",
      marca: "Bajaj",
      modelo: "Boxer 150",
      anio: 2024,
      color: "Negro",
      placa: "GR 91204",
      capacidad: 1,
      casco_extra: true,
      circulacion_url: "https://placehold.co/600x400?text=Circulacion",
      soa_url: "https://placehold.co/600x400?text=SOA",
      soa_vencimiento: "2027-08-30",
      foto_frontal_url: "https://placehold.co/600x400?text=Frontal",
      foto_trasera_url: "https://placehold.co/600x400?text=Trasera",
      foto_lateral_url: "https://placehold.co/600x400?text=Lateral",
      foto_interior_o_casco_url: "https://placehold.co/600x400?text=CascoExtra",
    },
  });
  assert.equal(appRes.conductor.estado_verificacion, "EN_REVISION");
  console.log(
    `✅ [2/9] Conductor registrado (${appRes.conductor.conductor_id}) — Placa ${appRes.vehiculo.placa} — Estado: ${appRes.conductor.estado_verificacion} (SLA 48h)`
  );

  // --------------------------------------------------------------------------
  // ETAPA 3: Chat de Soporte en Vivo (Conductor <-> Admin)
  // --------------------------------------------------------------------------
  const ticketRes = await repo.createSupportTicket({
    usuario_id: appRes.conductor.conductor_id,
    rol: "CONDUCTOR",
    categoria: "VERIFICACION_48H",
    asunto: "Consulta sobre verificación rápida en Estelí",
    mensaje: "Hola equipo, acabo de subir mi cédula, récord y SOA Ley 431.",
  });
  await repo.sendSupportMessage(
    {
      ticket_id: ticketRes.ticket.ticket_id,
      mensaje: "¡Hola Lester! Ya estamos validando tus fotos, te aprobamos en minutos.",
    },
    adminSession.token
  );
  const supportMsgs = await repo.getSupportMessages(ticketRes.ticket.ticket_id, true);
  assert.equal(supportMsgs.length, 2);
  console.log(
    `✅ [3/9] Chat de Soporte en vivo validado (${ticketRes.ticket.ticket_id} — ${supportMsgs.length} mensajes bidireccionales)`
  );

  // --------------------------------------------------------------------------
  // ETAPA 4: Aprobación en 1 Clic (<48h) + Insignia Fundador
  // --------------------------------------------------------------------------
  const queueBefore = await repo.getDriverApprovalQueue("EN_REVISION", adminSession.token);
  assert.ok(queueBefore.some((d) => d.conductor_id === appRes.conductor.conductor_id));

  const approvedRes = await repo.approveDriverOneClick(
    appRes.conductor.conductor_id,
    adminSession.token
  );
  assert.equal(approvedRes.conductor.estado_verificacion, "APROBADO");
  assert.equal(approvedRes.conductor.es_conductor_fundador, true);
  assert.ok(approvedRes.whatsapp_url.startsWith("https://wa.me/505"));
  console.log(
    `✅ [4/9] Conductor aprobado en 1 clic (<48h) + Fundador — WhatsApp listo: ${approvedRes.whatsapp_url.slice(0, 48)}...`
  );

  // --------------------------------------------------------------------------
  // ETAPA 5: Cotizar Viaje por Km (C$20/km Moto, C$40/km Carro) y Crear Viaje
  // --------------------------------------------------------------------------
  const granada = updatedCfg.ciudades.find((c) => c.ciudad_id === "GRANADA");
  assert.ok(granada);
  const quote = calculateAllServiceFares({
    city: granada,
    distanciaKm: 3.4,
    duracionMin: 9,
    roundingMultiple: updatedCfg.global.regla_redondeo_nio,
    exchangeRateUsdNio: updatedCfg.global.tasa_cambio_usd_nio,
  });
  assert.equal(quote.MOTO.tarifa_sugerida_nio, 70); // 3.4 * 20 = 68 -> redondeo C$5 = C$70
  assert.equal(quote.CARRO.tarifa_sugerida_nio, 135); // 3.4 * 40 = 136 -> redondeo C$5 = C$135
  assert.equal(quote.CARRO_AC.tarifa_sugerida_nio, 145); // 136 + 10 = 146 -> redondeo C$5 = C$145

  const paxAuth = await repo.authPassenger({ telefono_ni: "+505 8821-4410", pin: "1234" });
  const ride1 = await repo.createRide({
    pasajero_id: paxAuth.pasajero.pasajero_id,
    ciudad_id: "GRANADA",
    tipo_servicio: "MOTO",
    origen_lat: 11.9348,
    origen_lng: -85.9665,
    origen_direccion: "Gasolinera Puma La Inmaculada, Granada",
    origen_referencia: "Esquina de la Gasolinera Puma entrada a Granada",
    destino_lat: 11.9298,
    destino_lng: -85.9532,
    destino_direccion: "Calle La Calzada, Granada",
    destino_referencia: "Frente a la Catedral",
    distancia_km: 3.4,
    duracion_min: 9,
    oferta_pasajero_nio: quote.MOTO.tarifa_sugerida_nio,
  });
  assert.equal(ride1.tarifa_sugerida_nio, 70);
  console.log(
    `✅ [5/9] Cotización exacta 3.4 km — Moto: C$${quote.MOTO.tarifa_sugerida_nio} (C$20/km) | Carro: C$${quote.CARRO.tarifa_sugerida_nio} (C$40/km) | Viaje: ${ride1.viaje_id}`
  );

  // --------------------------------------------------------------------------
  // ETAPA 6: Subasta, Cancelación/Rechazo de Ofertas, Liberación y Chat del Viaje
  // --------------------------------------------------------------------------
  await repo.toggleDriverOnline(appRes.conductor.conductor_id, true, 13.091, -86.353);

  // 6a. Conductor envía oferta y la CANCELA antes de ser aceptada
  const tempOffer = await repo.submitOffer({
    viaje_id: ride1.viaje_id,
    conductor_id: appRes.conductor.conductor_id,
    precio_ofertado_nio: 90,
    eta_minutos: 6,
  });
  const cancelledOffer = await repo.cancelOffer(tempOffer.oferta_id, appRes.conductor.conductor_id);
  assert.equal(cancelledOffer.estado, "CANCELADA");

  // 6b. Conductor envía oferta y Pasajero la RECHAZA
  const rejectedCandidate = await repo.submitOffer({
    viaje_id: ride1.viaje_id,
    conductor_id: appRes.conductor.conductor_id,
    precio_ofertado_nio: 85,
    eta_minutos: 5,
  });
  const rejectedOffer = await repo.rejectOffer(rejectedCandidate.oferta_id);
  assert.equal(rejectedOffer.estado, "RECHAZADA");

  // 6c. Oferta final aceptada -> Conductor libera viaje -> Reasignación limpia
  const offerReopen = await repo.submitOffer({
    viaje_id: ride1.viaje_id,
    conductor_id: appRes.conductor.conductor_id,
    precio_ofertado_nio: 70,
    eta_minutos: 4,
  });
  await repo.acceptOffer(offerReopen.oferta_id);
  const reopenedRide = await repo.cancelRide({
    viaje_id: ride1.viaje_id,
    actor_rol: "CONDUCTOR",
    actor_id: appRes.conductor.conductor_id,
    motivo: "Llanta baja antes de llegar",
    reabrir_para_otros: true,
  });
  assert.equal(reopenedRide.estado, "BUSCANDO");

  // 6d. Nueva oferta aceptada definitivamente + Chat del Viaje
  const offer1 = await repo.submitOffer({
    viaje_id: ride1.viaje_id,
    conductor_id: appRes.conductor.conductor_id,
    precio_ofertado_nio: 70,
    eta_minutos: 4,
  });
  const assignedRide = await repo.acceptOffer(offer1.oferta_id);
  assert.equal(assignedRide.estado, "ASIGNADO");

  await repo.sendTripMessage({
    viaje_id: ride1.viaje_id,
    remitente_rol: "PASAJERO",
    remitente_id: paxAuth.pasajero.pasajero_id,
    tipo: "RESPUESTA_RAPIDA",
    mensaje: "Traigo camisa azul, estoy en el portón verde.",
  });
  await repo.sendTripMessage({
    viaje_id: ride1.viaje_id,
    remitente_rol: "CONDUCTOR",
    remitente_id: appRes.conductor.conductor_id,
    tipo: "RESPUESTA_RAPIDA",
    mensaje: "Llegué al punto de referencia, estoy afuera esperando.",
  });
  const tripMsgs = await repo.getTripMessages(ride1.viaje_id);
  assert.equal(tripMsgs.length, 2);
  console.log(
    `✅ [6/9] Cancelación/Rechazo de ofertas, liberación de viaje por conductor, subasta y Chat (${tripMsgs.length} msgs) verificados`
  );

  // --------------------------------------------------------------------------
  // ETAPA 7: Deep Links Waze / Google Maps + Rastreo Público /rastreo/{token}
  // --------------------------------------------------------------------------
  const pickupLinks = buildNavigationLinks(ride1.origen_lat, ride1.origen_lng);
  const destLinks = buildNavigationLinks(ride1.destino_lat, ride1.destino_lng);
  assert.ok(pickupLinks.wazeUrl.startsWith("https://waze.com/ul?ll="));
  assert.ok(destLinks.googleMapsUrl.startsWith("https://www.google.com/maps/dir/?api=1&destination="));

  const publicTrack = await repo.getPublicTracking(ride1.token_rastreo_publico);
  assert.equal(publicTrack.viaje.viaje_id, ride1.viaje_id);
  assert.equal(publicTrack.vehiculo?.placa, "GR 91204");
  console.log(
    `✅ [7/9] Navegación Waze & Google Maps + /rastreo/${ride1.token_rastreo_publico} verificados`
  );

  // --------------------------------------------------------------------------
  // ETAPA 8: Completar Viaje con 0% Comisión (Lanzamiento Gratis)
  // --------------------------------------------------------------------------
  await repo.updateRideStatus({ viaje_id: ride1.viaje_id, estado: "CONDUCTOR_LLEGO" });
  await repo.updateRideStatus({
    viaje_id: ride1.viaje_id,
    estado: "EN_CURSO",
    pin_inicio: ride1.pin_inicio,
  });
  const completedLaunch = await repo.updateRideStatus({
    viaje_id: ride1.viaje_id,
    estado: "COMPLETADO",
  });
  assert.equal(completedLaunch.modo_lanzamiento_aplicado, true);
  assert.equal(completedLaunch.comision_cobrada_nio, 0);
  assert.equal(completedLaunch.ganancia_neta_conductor_nio, 70);
  console.log(
    `✅ [8/9] Viaje completado en Modo Lanzamiento 0% Comisión — Ganancia neta conductor: C$${completedLaunch.ganancia_neta_conductor_nio} (100%)`
  );

  // --------------------------------------------------------------------------
  // ETAPA 9: Activar Comisiones en 1 Clic -> Recarga -> Descuento Automático
  // --------------------------------------------------------------------------
  const toggleRes = await repo.toggleLaunchMode(false, "GRANADA", adminSession.token);
  assert.equal(toggleRes.modo_lanzamiento_gratis, false);

  // Conductor envía recarga bancaria y Admin la aprueba en 1 clic
  const recharge = await repo.submitRechargeRequest({
    conductor_id: appRes.conductor.conductor_id,
    monto_nio: 200,
    banco: "BAC Credomatic",
    referencia_bancaria: "BAC-E2E-7712",
  });
  const approvedRec = await repo.approveRechargeOneClick(
    recharge.movimiento_id,
    adminSession.token
  );
  assert.equal(approvedRec.nuevo_saldo_nio, 200);

  // Segundo viaje ahora con comisión activa (10% sobre C$100 = C$10)
  const ride2 = await repo.createRide({
    pasajero_id: paxAuth.pasajero.pasajero_id,
    ciudad_id: "GRANADA",
    tipo_servicio: "MOTO",
    origen_lat: 11.9299,
    origen_lng: -85.9557,
    origen_direccion: "Parque Central Colón, Granada",
    origen_referencia: "Costado oeste de la Catedral",
    destino_lat: 11.9389,
    destino_lng: -85.9739,
    destino_direccion: "Hospital Amistad Japón-Nicaragua",
    distancia_km: 5.0,
    duracion_min: 12,
    oferta_pasajero_nio: 100,
  });
  const offer2 = await repo.submitOffer({
    viaje_id: ride2.viaje_id,
    conductor_id: appRes.conductor.conductor_id,
    precio_ofertado_nio: 100,
    eta_minutos: 3,
  });
  await repo.acceptOffer(offer2.oferta_id);
  const completedWithFee = await repo.updateRideStatus({
    viaje_id: ride2.viaje_id,
    estado: "COMPLETADO",
  });
  assert.equal(completedWithFee.modo_lanzamiento_aplicado, false);
  assert.equal(completedWithFee.comision_pct_aplicada, 10);
  assert.equal(completedWithFee.comision_cobrada_nio, 10);
  assert.equal(completedWithFee.ganancia_neta_conductor_nio, 90);

  const walletAfter = await repo.getWalletSummary(appRes.conductor.conductor_id);
  assert.equal(walletAfter.saldo_billetera_nio, 190);
  console.log(
    `✅ [9/9] Switch 1-Clic Comisiones + Recarga C$200 + Descuento automático C$10 (10%) -> Saldo final billetera: C$${walletAfter.saldo_billetera_nio}`
  );

  console.log("\n🎉 TODAS LAS 9 ETAPAS END-TO-END PASARON AL 100% SIN ERRORES!\n");
}

runE2ESimulation().catch((err) => {
  console.error("\n❌ FALLÓ LA SIMULACIÓN E2E:", err);
  process.exit(1);
});
