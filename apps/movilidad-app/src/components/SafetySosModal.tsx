"use client";

import React, { useState } from "react";
import { ShieldAlert, PhoneCall, Share2, X, CheckCircle2, ExternalLink } from "lucide-react";
import type { AppConfigBundle, EmergencyContact, Ride } from "@vekto/shared";
import { buildWhatsAppUrl, getVektoRepository, interpolateTemplate } from "@vekto/shared";

interface SafetySosModalProps {
  config: AppConfigBundle;
  ride: Ride;
  userId: string;
  userRole: "PASAJERO" | "CONDUCTOR";
  userName: string;
  plate?: string;
  emergencyContacts?: EmergencyContact[];
  onClose: () => void;
}

export function SafetySosModal({
  config,
  ride,
  userId,
  userRole,
  userName,
  plate = "En asignación",
  emergencyContacts = [],
  onClose,
}: SafetySosModalProps) {
  const repo = getVektoRepository();
  const g = config.global;
  const [sosSent, setSosSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);

  const originUrl =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_MOVILIDAD_URL || "http://localhost:3000";
  const publicTrackUrl = `${originUrl}/rastreo/${ride.token_rastreo_publico}`;

  const shareWhatsAppUrl = `https://wa.me/?text=${encodeURIComponent(
    `🛡️ Sigue mi viaje en vivo en ${g.app_nombre} (${ride.ciudad_id}):\nOrigen: ${ride.origen_referencia}\nDestino: ${ride.destino_direccion}\nPlaca: ${plate}\nRastreo en vivo: ${publicTrackUrl}`
  )}`;

  const sosTemplate =
    config.plantillas.find((p) => p.tipo === "WHATSAPP_SOS")?.contenido_con_variables ||
    "🚨 ALERTA SOS {{app_nombre}}: {{nombre}} necesita ayuda en {{ciudad}}. Placa {{placa}}. GPS: https://maps.google.com/?q={{lat}},{{lng}}";

  const sosText = interpolateTemplate(sosTemplate, {
    app_nombre: g.app_nombre,
    nombre: userName,
    ciudad: ride.ciudad_id,
    viaje_id: ride.viaje_id,
    placa: plate,
    lat: ride.origen_lat,
    lng: ride.origen_lng,
  });

  async function handleTriggerSos() {
    setSending(true);
    try {
      await repo.triggerSOSAlert({
        usuario_id: userId,
        rol: userRole,
        viaje_id: ride.viaje_id,
        lat: ride.origen_lat,
        lng: ride.origen_lng,
        mensaje: `${sosText} | Rastreo: ${publicTrackUrl}`,
      });
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate([200, 100, 200]);
      }
      setSosSent(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-slate-900 border border-red-500/40 p-5 space-y-4 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-red-400 font-black text-base">
            <ShieldAlert className="h-5 w-5" />
            Escudo de Seguridad &amp; SOS
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Compartir Enlace Público /rastreo/{token} */}
        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5">
          <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
            <Share2 className="h-4 w-4 text-lime-400" />
            Compartir Viaje en Vivo (/rastreo)
          </div>
          <div className="text-[11px] font-mono text-sky-300 break-all bg-slate-900 p-2 rounded-xl">
            {publicTrackUrl}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <a
              href={shareWhatsAppUrl}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1"
            >
              WhatsApp <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(publicTrackUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="min-h-[44px] rounded-xl bg-slate-800 text-white font-bold text-xs cursor-pointer"
            >
              {copied ? "Copiado ✓" : "Copiar Enlace"}
            </button>
          </div>
        </div>

        {/* Llamadas Emergencia Nicaragua 118 / 128 */}
        <div className="grid grid-cols-2 gap-2.5">
          <a
            href={`tel:${g.telefono_policia}`}
            className="min-h-[52px] rounded-2xl bg-red-600/20 border border-red-500/40 text-red-200 font-extrabold text-xs flex items-center justify-center gap-2"
          >
            <PhoneCall className="h-4 w-4 text-red-400" />
            Policía ({g.telefono_policia})
          </a>
          <a
            href={`tel:${g.telefono_cruz_roja}`}
            className="min-h-[52px] rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-200 font-extrabold text-xs flex items-center justify-center gap-2"
          >
            <PhoneCall className="h-4 w-4 text-amber-400" />
            Cruz Roja ({g.telefono_cruz_roja})
          </a>
        </div>

        {/* Botón Alerta SOS Crítica al Centro Admin */}
        {sosSent ? (
          <div className="p-4 rounded-2xl bg-red-500/20 border border-red-500 text-xs text-red-100 space-y-1.5">
            <div className="font-black flex items-center gap-1.5 text-red-300">
              <CheckCircle2 className="h-4 w-4" /> ALERTA SOS ENVIADA AL CENTRO ADMIN
            </div>
            <p>Tu ubicación GPS y datos del viaje ya suenan con prioridad crítica en el panel de monitoreo.</p>
          </div>
        ) : (
          <button
            type="button"
            disabled={sending}
            onClick={handleTriggerSos}
            className="w-full min-h-[54px] rounded-2xl bg-red-600 hover:bg-red-500 text-white font-black text-sm shadow-xl cursor-pointer disabled:opacity-50"
          >
            {sending ? "Enviando SOS..." : "🚨 ACTIVAR ALERTA SOS AL ADMIN AHORA"}
          </button>
        )}

        {/* Avisar a contactos de emergencia */}
        {emergencyContacts.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] font-bold text-slate-400">
              Avisar por WhatsApp a tus Contactos de Emergencia:
            </div>
            {emergencyContacts.map((c, idx) => (
              <a
                key={`${c.telefono}-${idx}`}
                href={buildWhatsAppUrl(c.telefono, `${sosText}\nRastreo: ${publicTrackUrl}`)}
                target="_blank"
                rel="noreferrer"
                className="w-full min-h-[42px] px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold text-emerald-300 flex items-center justify-between"
              >
                <span>Avisar a {c.nombre}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
