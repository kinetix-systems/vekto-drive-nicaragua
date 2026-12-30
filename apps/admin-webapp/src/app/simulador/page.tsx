"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Play,
  CheckCircle2,
  ArrowLeft,
  ExternalLink,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import {
  buildNavigationLinks,
  calculateAllServiceFares,
  formatCordobas,
  getVektoRepository,
} from "@vekto/shared";

interface StepResult {
  step: number;
  title: string;
  detail: string;
  linkUrl?: string;
  linkLabel?: string;
}

export default function E2ESimulatorPage() {
  const repo = getVektoRepository();
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<StepResult[]>([]);
  const [error, setError] = useState("");

  async function runFullSimulation() {
    setRunning(true);
    setError("");
    setResults([]);
    const log: StepResult[] = [];
    const push = (item: StepResult) => {
      log.push(item);
      setResults([...log]);
    };

    try {
      repo.resetSandboxData?.();

      // 1. Personalizar app en Admin
      const admin = await repo.loginAdmin("admin@vektodrive.ni", "VektoAdmin2026!");
      const cfg = await repo.updateGlobalConfig(
        {
          app_nombre: "Vekto Drive Nicaragua",
          color_primario: "#A3E635",
          banner_pasajero_texto: "⚡ Moto C$20/km • Carro C$40/km • Negocia tu viaje",
        },
        admin.token
      );
      push({
        step: 1,
        title: "Personalización publicada en Admin",
        detail: `Marca "${cfg.global.app_nombre}" y banners sincronizados en 1 clic.`,
      });

      // 2. Registrar conductor inDrive NI
      const reg = await repo.submitDriverApplication({
        telefono_ni: "+505 8711-2233",
        password: "DriverPass2026!",
        nombre_completo: "Lester Josué Morales",
        fecha_nacimiento: "1995-03-14",
        ciudad_id: "ESTELI",
        modalidad: "MOTO",
        app_navegacion_preferida: "WAZE",
        foto_perfil_url: "https://placehold.co/400x400/0f172a/a3e635?text=Selfie",
        cedula_numero: "161-140395-0007N",
        cedula_frente_url: "https://placehold.co/600x400?text=CedulaFrente",
        cedula_reverso_url: "https://placehold.co/600x400?text=CedulaReverso",
        selfie_cedula_url: "https://placehold.co/600x400?text=SelfieCedula",
        record_policia_url: "https://placehold.co/600x400?text=RecordPolicia",
        record_vencimiento: "2027-06-30",
        licencia_numero: "LIC-ES-88412",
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
          placa: "ES 91204",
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
      push({
        step: 2,
        title: "Conductor registrado con requisitos inDrive NI",
        detail: `${reg.conductor.nombre_completo} (Placa ${reg.vehiculo.placa}) en cola SLA 48h.`,
      });

      // 3. Chatear en Soporte
      const tkt = await repo.createSupportTicket({
        usuario_id: reg.conductor.conductor_id,
        rol: "CONDUCTOR",
        categoria: "VERIFICACION_48H",
        asunto: "Seguimiento verificación 48h",
        mensaje: "Subí mi cédula, récord y SOA Ley 431, ¿todo legible?",
      });
      await repo.sendSupportMessage(
        {
          ticket_id: tkt.ticket.ticket_id,
          mensaje: "¡Hola Lester! Todo excelente, procedemos con tu aprobación inmediata.",
        },
        admin.token
      );
      push({
        step: 3,
        title: "Chat de Soporte en vivo bidireccional",
        detail: `Ticket ${tkt.ticket.ticket_id} atendido en vivo desde Bandeja Admin.`,
      });

      // 4. Aprobar en 1 clic <48h
      const apr = await repo.approveDriverOneClick(reg.conductor.conductor_id, admin.token);
      push({
        step: 4,
        title: "Conductor aprobado en 1 clic (<48h + Fundador)",
        detail: "Insignia Conductor Fundador otorgada + aviso interno y enlace WhatsApp generado.",
        linkUrl: apr.whatsapp_url,
        linkLabel: "Ver WhatsApp generado",
      });

      // 5. Cotizar viaje por km (C$20/km Moto, C$40/km Carro)
      const esteli = cfg.ciudades.find((c) => c.ciudad_id === "ESTELI")!;
      const fares = calculateAllServiceFares({
        city: esteli,
        distanciaKm: 3.4,
        duracionMin: 9,
        roundingMultiple: cfg.global.regla_redondeo_nio,
      });
      const pax = await repo.authPassenger({ telefono_ni: "+505 8821-4410", pin: "1234" });
      const ride1 = await repo.createRide({
        pasajero_id: pax.pasajero.pasajero_id,
        ciudad_id: "ESTELI",
        tipo_servicio: "MOTO",
        origen_lat: 13.0892,
        origen_lng: -86.3515,
        origen_direccion: "Barrio El Rosario, Estelí",
        origen_referencia: "De la gasolinera Puma 2c al sur, portón verde",
        destino_lat: 13.1068,
        destino_lng: -86.3602,
        destino_direccion: "Multicentro Estelí",
        distancia_km: 3.4,
        duracion_min: 9,
        oferta_pasajero_nio: fares.MOTO.tarifa_sugerida_nio,
      });
      push({
        step: 5,
        title: "Cotización transparente por km (C$20 Moto / C$40 Carro)",
        detail: `Ruta 3.4 km → Moto ${formatCordobas(fares.MOTO.tarifa_sugerida_nio)} | Carro ${formatCordobas(fares.CARRO.tarifa_sugerida_nio)} | Solicitud ${ride1.viaje_id}.`,
      });

      // 6. Subasta + Chat del Viaje
      await repo.toggleDriverOnline(reg.conductor.conductor_id, true, 13.091, -86.353);
      const offer = await repo.submitOffer({
        viaje_id: ride1.viaje_id,
        conductor_id: reg.conductor.conductor_id,
        precio_ofertado_nio: 70,
        eta_minutos: 4,
      });
      await repo.acceptOffer(offer.oferta_id);
      await repo.sendTripMessage({
        viaje_id: ride1.viaje_id,
        remitente_rol: "PASAJERO",
        remitente_id: pax.pasajero.pasajero_id,
        tipo: "RESPUESTA_RAPIDA",
        mensaje: "Traigo camisa azul, te espero en el portón verde.",
      });
      push({
        step: 6,
        title: "Subasta aceptada y Chat del Viaje activo",
        detail: "Oferta aceptada con bloqueo seguro y mensajes coordinados en vivo.",
      });

      // 7. Abrir Waze y Google Maps
      const nav = buildNavigationLinks(ride1.destino_lat, ride1.destino_lng);
      push({
        step: 7,
        title: "Navegación directa Waze y Google Maps + /rastreo",
        detail: `Deep links listos para recogida y destino + token público ${ride1.token_rastreo_publico}.`,
        linkUrl: nav.wazeUrl,
        linkLabel: "Abrir en Waze",
      });

      // 8. Completar viaje con 0% comisión
      await repo.updateRideStatus({ viaje_id: ride1.viaje_id, estado: "CONDUCTOR_LLEGO" });
      await repo.updateRideStatus({
        viaje_id: ride1.viaje_id,
        estado: "EN_CURSO",
        pin_inicio: ride1.pin_inicio,
      });
      const done0 = await repo.updateRideStatus({
        viaje_id: ride1.viaje_id,
        estado: "COMPLETADO",
      });
      push({
        step: 8,
        title: "Viaje completado con 0% Comisión (Lanzamiento)",
        detail: `Cobrado: ${formatCordobas(done0.precio_final_nio)} • Comisión: C$0 • Ganancia neta conductor: ${formatCordobas(done0.ganancia_neta_conductor_nio)} (100%).`,
      });

      // 9. Activar comisiones en 1 clic -> recarga -> descuento automático
      await repo.toggleLaunchMode(false, "ESTELI", admin.token);
      const rec = await repo.submitRechargeRequest({
        conductor_id: reg.conductor.conductor_id,
        monto_nio: 200,
        banco: "BAC Credomatic",
        referencia_bancaria: "BAC-SIM-901",
      });
      await repo.approveRechargeOneClick(rec.movimiento_id, admin.token);
      const ride2 = await repo.createRide({
        pasajero_id: pax.pasajero.pasajero_id,
        ciudad_id: "ESTELI",
        tipo_servicio: "MOTO",
        origen_lat: 13.0892,
        origen_lng: -86.3515,
        origen_direccion: "Parque Central Estelí",
        origen_referencia: "Frente a la Catedral",
        destino_lat: 13.115,
        destino_lng: -86.365,
        destino_direccion: "Salida Norte Estelí",
        distancia_km: 5.0,
        duracion_min: 12,
        oferta_pasajero_nio: 100,
      });
      const offer2 = await repo.submitOffer({
        viaje_id: ride2.viaje_id,
        conductor_id: reg.conductor.conductor_id,
        precio_ofertado_nio: 100,
        eta_minutos: 3,
      });
      await repo.acceptOffer(offer2.oferta_id);
      const doneFee = await repo.updateRideStatus({
        viaje_id: ride2.viaje_id,
        estado: "COMPLETADO",
      });
      const w = await repo.getWalletSummary(reg.conductor.conductor_id);
      push({
        step: 9,
        title: "Switch 1-Clic Comisiones → Billetera Prepago",
        detail: `Recarga C$200 aprobada en 1 clic → Viaje C$100 descontó C$${doneFee.comision_cobrada_nio} (10%) → Saldo final billetera: ${formatCordobas(w.saldo_billetera_nio)}.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error ejecutando simulador");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-300 hover:text-white inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" /> Volver al Panel Admin
          </Link>
          <span className="px-3 py-1 rounded-full bg-lime-400/15 text-lime-300 text-xs font-bold">
            Simulador Piloto Nicaragua (9 Etapas)
          </span>
        </div>

        <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-xl font-black text-white flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-lime-400" />
                Simulador End-to-End de Toda la Plataforma
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                Ejecuta automáticamente el flujo completo: Personalizar Admin → Registrar Conductor → Chat Soporte → Aprobar 1-Clic (&lt;48h) → Cotizar C$20/C$40/km → Chat Viaje → Waze/GMaps → 0% Comisión → Switch Comisiones.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={running}
                onClick={runFullSimulation}
                className="px-5 py-3 rounded-2xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-black text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                {running ? "Ejecutando..." : "Ejecutar Simulación Completa"}
              </button>
              <button
                type="button"
                onClick={() => {
                  repo.resetSandboxData?.();
                  setResults([]);
                }}
                className="px-3.5 py-3 rounded-2xl bg-slate-800 text-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                title="Reiniciar datos Sandbox"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="space-y-2.5 pt-2">
            {results.map((r) => (
              <div
                key={r.step}
                className="p-4 rounded-2xl bg-slate-950 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-extrabold text-white">
                      Etapa {r.step}/9 — {r.title}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">{r.detail}</div>
                  </div>
                </div>
                {r.linkUrl && (
                  <a
                    href={r.linkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-300 text-[11px] font-bold flex items-center gap-1"
                  >
                    {r.linkLabel} <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
