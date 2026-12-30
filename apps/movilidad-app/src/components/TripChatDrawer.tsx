"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X, Send, Phone, MapPin, CheckCheck, Sparkles } from "lucide-react";
import type { AppConfigBundle, Ride, TripChatMessage } from "@vekto/shared";
import { getVektoRepository, subscribeSandboxSync } from "@vekto/shared";

interface TripChatDrawerProps {
  config: AppConfigBundle;
  ride: Ride;
  myRole: "PASAJERO" | "CONDUCTOR";
  myId: string;
  peerName: string;
  peerPhone?: string;
  onClose: () => void;
}

export function TripChatDrawer({
  config,
  ride,
  myRole,
  myId,
  peerName,
  peerPhone,
  onClose,
}: TripChatDrawerProps) {
  const repo = getVektoRepository();
  const g = config.global;
  const [messages, setMessages] = useState<TripChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const quickReplies = useMemo(
    () =>
      config.plantillas.filter(
        (p) => p.tipo === "RESPUESTA_RAPIDA_CHAT_VIAJE" && p.activo
      ),
    [config.plantillas]
  );

  const loadMessages = useCallback(async () => {
    const list = await repo.getTripMessages(ride.viaje_id);
    setMessages(list);
    await repo.markTripMessagesRead(ride.viaje_id, myRole);
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }, [repo, ride.viaje_id, myRole]);

  useEffect(() => {
    loadMessages();
    const unsub = subscribeSandboxSync(() => loadMessages());
    const poll = setInterval(() => loadMessages(), 4000);
    return () => {
      unsub();
      clearInterval(poll);
    };
  }, [loadMessages]);

  async function sendText(
    text: string,
    tipo: "TEXTO" | "RESPUESTA_RAPIDA" | "UBICACION" = "TEXTO"
  ) {
    if (!text.trim()) return;
    setSending(true);
    try {
      await repo.sendTripMessage({
        viaje_id: ride.viaje_id,
        remitente_rol: myRole,
        remitente_id: myId,
        tipo,
        mensaje: text.trim(),
      });
      setDraft("");
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(40);
      }
      await loadMessages();
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md h-[84vh] rounded-t-3xl sm:rounded-3xl bg-slate-900 border border-slate-800 flex flex-col overflow-hidden text-slate-100 shadow-2xl">
        {/* Cabecera Chat del Viaje */}
        <div className="px-4 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-white truncate">
              Chat del Viaje — {peerName}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              📍 Ref: {ride.origen_referencia}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {peerPhone && (
              <a
                href={`tel:${peerPhone.replace(/\s+/g, "")}`}
                className="min-h-[40px] px-3 rounded-xl bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-xs font-bold flex items-center gap-1"
              >
                <Phone className="h-3.5 w-3.5" /> Llamar
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-900 text-slate-300 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Burbujas en vivo */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {messages.length === 0 && (
            <div className="text-center text-xs text-slate-500 py-8">
              Usa este chat para afinar referencias exactas, ropa, portón o cambio de billetes.
            </div>
          )}
          {messages.map((m) => {
            const mine = m.remitente_rol === myRole;
            return (
              <div
                key={m.mensaje_id}
                className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[84%] rounded-2xl px-3.5 py-2.5 text-xs ${
                    mine
                      ? "rounded-br-sm font-semibold"
                      : "bg-slate-800 text-slate-100 rounded-bl-sm"
                  }`}
                  style={
                    mine ? { backgroundColor: g.color_primario, color: "#090D16" } : undefined
                  }
                >
                  <div>{m.mensaje}</div>
                  <div className="flex items-center justify-end gap-1 mt-1 text-[9px] opacity-65">
                    <span>
                      {new Date(m.creado_en).toLocaleTimeString("es-NI", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    {mine && <CheckCheck className={`h-3 w-3 ${m.leido ? "opacity-100" : "opacity-40"}`} />}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {/* Botón Reenviar Punto de Referencia + Respuestas Rápidas 1-Toque */}
        <div className="px-3 py-2 border-t border-slate-800 bg-slate-950/70 space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() =>
                sendText(
                  `📍 Mi punto de referencia exacto: ${ride.origen_referencia} (${ride.origen_direccion})`,
                  "UBICACION"
                )
              }
              className="px-2.5 py-1.5 rounded-full bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <MapPin className="h-3 w-3" /> Reenviar Referencia
            </button>
            {quickReplies.map((qr) => (
              <button
                key={qr.plantilla_id}
                type="button"
                onClick={() => sendText(qr.contenido_con_variables, "RESPUESTA_RAPIDA")}
                className="px-2.5 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200 flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Sparkles className="h-3 w-3 text-lime-400" />
                {qr.titulo}
              </button>
            ))}
          </div>
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendText(draft, "TEXTO");
          }}
          className="p-3 bg-slate-950 border-t border-slate-800 flex items-center gap-2"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Escribe un mensaje..."
            className="flex-1 min-h-[46px] bg-slate-900 border border-slate-800 rounded-xl px-3.5 text-xs text-white"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="min-h-[46px] px-4 rounded-xl font-black text-xs flex items-center justify-center disabled:opacity-40 cursor-pointer"
            style={{ backgroundColor: g.color_primario, color: "#090D16" }}
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
