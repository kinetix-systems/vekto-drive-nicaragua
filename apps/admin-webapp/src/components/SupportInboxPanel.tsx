"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ShieldAlert,
  Send,
  Paperclip,
  CheckCircle2,
  ExternalLink,
  MapPin,
  PhoneCall,
  Sparkles,
  User,
  X,
  Volume2,
} from "lucide-react";
import type {
  AdminSession,
  AppConfigBundle,
  SupportChatMessage,
  SupportTicket,
} from "@vekto/shared";
import {
  buildWhatsAppUrl,
  compressImageFileToBase64,
  getVektoRepository,
  interpolateTemplate,
} from "@vekto/shared";

interface SupportInboxPanelProps {
  config: AppConfigBundle;
  session: AdminSession;
  tickets: SupportTicket[];
  onRefresh: () => Promise<void>;
  onResolveTicket: (ticketId: string) => Promise<void>;
}

function playSosBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(660, ctx.currentTime + 0.15);
    osc.frequency.setValueAtTime(980, ctx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.55);
  } catch {
    // autoplay blocked
  }
}

export function SupportInboxPanel({
  config,
  session,
  tickets,
  onRefresh,
  onResolveTicket,
}: SupportInboxPanelProps) {
  const repo = getVektoRepository();
  const [filter, setFilter] = useState<string>("TODOS");
  const [selectedTicketId, setSelectedTicketId] = useState<string>(tickets[0]?.ticket_id || "");
  const [messages, setMessages] = useState<SupportChatMessage[]>([]);
  const [draftMsg, setDraftMsg] = useState("");
  const [sending, setSending] = useState(false);
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const quickReplies = useMemo(
    () =>
      config.plantillas.filter((p) => p.tipo === "RESPUESTA_RAPIDA_SOPORTE" && p.activo),
    [config.plantillas]
  );

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (filter === "SIN_LEER") return (t.sin_leer || 0) > 0;
      if (filter === "SOS") return t.categoria === "SOS" && t.estado !== "RESUELTO";
      if (filter === "VERIFICACION_48H") return t.categoria === "VERIFICACION_48H";
      if (filter === "RESUELTO") return t.estado === "RESUELTO";
      return true;
    });
  }, [tickets, filter]);

  const activeTicket = useMemo(() => {
    return (
      filteredTickets.find((t) => t.ticket_id === selectedTicketId) ||
      filteredTickets[0] ||
      tickets[0] ||
      null
    );
  }, [filteredTickets, tickets, selectedTicketId]);

  useEffect(() => {
    if (!activeTicket) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    repo.getSupportMessages(activeTicket.ticket_id, true, session.token).then((list) => {
      if (!cancelled) {
        setMessages(list);
        setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTicket?.ticket_id, tickets.length, repo, session.token]);

  async function handleSend(text?: string, attachmentBase64?: string) {
    if (!activeTicket) return;
    const body = (text ?? draftMsg).trim();
    if (!body && !attachmentBase64) return;
    setSending(true);
    try {
      await repo.sendSupportMessage(
        {
          ticket_id: activeTicket.ticket_id,
          mensaje: body || "Adjunto enviado desde Soporte",
          adjunto_base64: attachmentBase64,
        },
        session.token
      );
      setDraftMsg("");
      const updated = await repo.getSupportMessages(activeTicket.ticket_id, true, session.token);
      setMessages(updated);
      await onRefresh();
    } finally {
      setSending(false);
    }
  }

  async function handleAttachFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const b64 = await compressImageFileToBase64(file, 1024, 700);
    await handleSend("Adjunto de soporte", b64);
    e.target.value = "";
  }

  async function handleSimulateSos() {
    playSosBeep();
    const res = await repo.triggerSOSAlert({
      usuario_id: "PAS-260101-DEMO01",
      rol: "PASAJERO",
      viaje_id: "VIA-260101-DEMO02",
      lat: 13.0935,
      lng: -86.3561,
      mensaje: "🚨 Prueba de botón SOS desde Estelí (Parque Central). Solicito asistencia inmediata.",
    });
    await onRefresh();
    setSelectedTicketId(res.ticket.ticket_id);
  }

  const activeSosTickets = tickets.filter((t) => t.categoria === "SOS" && t.estado !== "RESUELTO");

  return (
    <div className="space-y-4">
      {/* Barra Superior Soporte + Monitor SOS */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "TODOS", label: "Todos" },
            { id: "SIN_LEER", label: "Sin Leer" },
            { id: "SOS", label: `🚨 SOS Crítico (${activeSosTickets.length})` },
            { id: "VERIFICACION_48H", label: "Verificación 48h" },
            { id: "RESUELTO", label: "Resueltos" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filter === f.id
                  ? f.id === "SOS"
                    ? "bg-red-500 text-white"
                    : "bg-lime-400 text-slate-950"
                  : "bg-slate-950 text-slate-300 border border-slate-800"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleSimulateSos}
          className="px-3.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Volume2 className="h-3.5 w-3.5" />
          Simular Alerta SOS (Prueba)
        </button>
      </div>

      {/* Layout estilo Intercom: Lista Izquierda + Chat Centro + Contexto Derecha */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 min-h-[620px]">
        {/* Columna 1: Conversaciones */}
        <div className="xl:col-span-3 rounded-3xl bg-slate-900 border border-slate-800 p-3 space-y-2 overflow-y-auto max-h-[660px]">
          {filteredTickets.map((t) => {
            const selected = activeTicket?.ticket_id === t.ticket_id;
            const isSos = t.categoria === "SOS" && t.estado !== "RESUELTO";
            return (
              <button
                key={t.ticket_id}
                type="button"
                onClick={() => setSelectedTicketId(t.ticket_id)}
                className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer ${
                  isSos
                    ? "bg-red-500/15 border-red-500/50"
                    : selected
                    ? "bg-slate-800 border-lime-400"
                    : "bg-slate-950/70 border-slate-800 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-extrabold text-white truncate">
                    {t.perfil_usuario?.nombre || t.usuario_id}
                  </span>
                  {(t.sin_leer || 0) > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-lime-400 text-slate-950 text-[10px] font-black">
                      {t.sin_leer}
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-semibold text-slate-300 truncate">{t.asunto}</div>
                <div className="text-[10px] text-slate-400 truncate mt-0.5">
                  {t.ultimo_mensaje}
                </div>
                <div className="flex items-center justify-between mt-2">
                  <span
                    className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                      isSos
                        ? "bg-red-600 text-white"
                        : t.estado === "RESUELTO"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-slate-800 text-sky-300"
                    }`}
                  >
                    {t.categoria} • {t.estado}
                  </span>
                  <span className="text-[9px] text-slate-500">{t.rol}</span>
                </div>
              </button>
            );
          })}

          {filteredTickets.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-500">
              No hay conversaciones en este filtro.
            </div>
          )}
        </div>

        {/* Columna 2: Chat en Vivo */}
        <div className="xl:col-span-6 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col overflow-hidden max-h-[660px]">
          {activeTicket ? (
            <>
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-950/50">
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-white truncate flex items-center gap-2">
                    {activeTicket.categoria === "SOS" && (
                      <ShieldAlert className="h-4 w-4 text-red-400 shrink-0" />
                    )}
                    {activeTicket.asunto}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Ticket {activeTicket.ticket_id} • {activeTicket.rol} • Prioridad{" "}
                    <strong className="text-white">{activeTicket.prioridad}</strong>
                  </div>
                </div>
                {activeTicket.estado !== "RESUELTO" && (
                  <button
                    type="button"
                    onClick={() => onResolveTicket(activeTicket.ticket_id)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Resolver 1-Clic
                  </button>
                )}
              </div>

              {/* Mensajes */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((m) => {
                  const isAdmin = m.remitente === "ADMIN";
                  return (
                    <div
                      key={m.mensaje_soporte_id}
                      className={`flex flex-col ${isAdmin ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-xs space-y-2 ${
                          isAdmin
                            ? "bg-lime-400 text-slate-950 font-medium rounded-br-sm"
                            : "bg-slate-800 text-slate-100 rounded-bl-sm"
                        }`}
                      >
                        <div className="text-[10px] opacity-70 font-bold">
                          {isAdmin ? m.admin_nombre || "Soporte Admin" : activeTicket.perfil_usuario?.nombre || "Usuario"}
                        </div>
                        <div className="leading-relaxed whitespace-pre-wrap">{m.mensaje}</div>
                        {m.adjunto_url && (
                          <button
                            type="button"
                            onClick={() => setZoomImg(m.adjunto_url)}
                            className="block rounded-xl overflow-hidden border border-black/20 cursor-pointer"
                          >
                            <img
                              src={m.adjunto_url}
                              alt="Adjunto soporte"
                              className="max-h-44 object-cover"
                            />
                          </button>
                        )}
                      </div>
                      <span className="text-[9px] text-slate-500 mt-1 px-1">
                        {new Date(m.creado_en).toLocaleTimeString("es-NI", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Respuestas Rápidas 1-Clic */}
              <div className="px-4 py-2 border-t border-slate-800/80 bg-slate-950/60 flex items-center gap-1.5 overflow-x-auto">
                <Sparkles className="h-3.5 w-3.5 text-lime-400 shrink-0" />
                {quickReplies.map((qr) => (
                  <button
                    key={qr.plantilla_id}
                    type="button"
                    onClick={() => {
                      const interpolated = interpolateTemplate(qr.contenido_con_variables, {
                        admin_nombre: session.admin.nombre,
                        app_nombre: config.global.app_nombre,
                      });
                      setDraftMsg(interpolated);
                    }}
                    className="px-2.5 py-1 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200 shrink-0 cursor-pointer"
                  >
                    {qr.titulo}
                  </button>
                ))}
              </div>

              {/* Input de envío */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="p-3 border-t border-slate-800 flex items-center gap-2 bg-slate-950"
              >
                <label className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer">
                  <Paperclip className="h-4 w-4" />
                  <input type="file" accept="image/*" className="hidden" onChange={handleAttachFile} />
                </label>
                <input
                  type="text"
                  value={draftMsg}
                  onChange={(e) => setDraftMsg(e.target.value)}
                  placeholder="Escribe una respuesta en vivo..."
                  className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-lime-400"
                />
                <button
                  type="submit"
                  disabled={sending || !draftMsg.trim()}
                  className="px-4 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  Enviar
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
              Selecciona una conversación de soporte.
            </div>
          )}
        </div>

        {/* Columna 3: Perfil y Acciones 1-Clic */}
        <div className="xl:col-span-3 rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-4">
          {activeTicket ? (
            <>
              <div className="flex items-center gap-3 pb-3 border-b border-slate-800">
                <div className="h-10 w-10 rounded-2xl bg-slate-800 flex items-center justify-center text-lime-400">
                  <User className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-white truncate">
                    {activeTicket.perfil_usuario?.nombre || activeTicket.usuario_id}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {activeTicket.perfil_usuario?.telefono_ni || "Sin teléfono"}
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Rol</span>
                  <span className="font-bold text-white">{activeTicket.rol}</span>
                </div>
                {activeTicket.perfil_usuario?.ciudad_id && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Ciudad</span>
                    <span className="font-bold text-white">{activeTicket.perfil_usuario.ciudad_id}</span>
                  </div>
                )}
                {activeTicket.perfil_usuario?.estado_verificacion && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Verificación</span>
                    <span className="font-bold text-amber-300">
                      {activeTicket.perfil_usuario.estado_verificacion}
                    </span>
                  </div>
                )}
                {activeTicket.viaje_id && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Viaje</span>
                    <span className="font-mono text-sky-300">{activeTicket.viaje_id}</span>
                  </div>
                )}
              </div>

              {/* Ubicación GPS si existe (ideal para SOS) */}
              {activeTicket.lat !== 0 && activeTicket.lng !== 0 && (
                <a
                  href={`https://www.google.com/maps/?q=${activeTicket.lat},${activeTicket.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2.5 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <MapPin className="h-4 w-4" />
                  Ver GPS en Google Maps
                </a>
              )}

              {/* Escalar / Responder por WhatsApp en 1 Clic */}
              {activeTicket.perfil_usuario?.telefono_ni && (
                <a
                  href={buildWhatsAppUrl(
                    activeTicket.perfil_usuario.telefono_ni,
                    `Hola ${activeTicket.perfil_usuario.nombre}, te escribimos del equipo de soporte de ${config.global.app_nombre} sobre tu ticket ${activeTicket.ticket_id}.`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5"
                >
                  Escalar por WhatsApp 1-Clic
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}

              {/* Líneas de emergencia Nicaragua */}
              <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/25 space-y-1.5">
                <div className="text-[11px] font-extrabold text-red-300 flex items-center gap-1.5">
                  <PhoneCall className="h-3.5 w-3.5" />
                  Emergencias Nicaragua
                </div>
                <div className="text-[11px] text-slate-300">
                  Policía Nacional: <strong className="text-white">{config.global.telefono_policia}</strong>
                </div>
                <div className="text-[11px] text-slate-300">
                  Cruz Roja: <strong className="text-white">{config.global.telefono_cruz_roja}</strong>
                </div>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500 text-center py-8">Sin contexto activo</div>
          )}
        </div>
      </div>

      {/* Modal de adjunto ampliado */}
      {zoomImg && (
        <div
          onClick={() => setZoomImg(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 cursor-pointer"
        >
          <div className="relative max-w-3xl max-h-[85vh]">
            <img src={zoomImg} alt="Adjunto ampliado" className="max-h-[82vh] rounded-2xl" />
            <button
              type="button"
              onClick={() => setZoomImg(null)}
              className="absolute top-2 right-2 p-2 rounded-full bg-slate-950 text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
