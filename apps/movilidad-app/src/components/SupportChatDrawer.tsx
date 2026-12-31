"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  X,
  Send,
  Paperclip,
  Plus,
  ArrowLeft,
  MessageCircleHeart,
  ExternalLink,
} from "lucide-react";
import type {
  AppConfigBundle,
  SupportCategory,
  SupportChatMessage,
  SupportTicket,
} from "@vekto/shared";
import {
  buildWhatsAppUrl,
  compressImageFileToBase64,
  getVektoRepository,
  subscribeSandboxSync,
} from "@vekto/shared";

interface SupportChatDrawerProps {
  config: AppConfigBundle;
  userId: string;
  userRole: "PASAJERO" | "CONDUCTOR";
  defaultCategory?: SupportCategory;
  activeRideId?: string;
  onClose: () => void;
}

const CATEGORIES: Array<{ id: SupportCategory; label: string; emoji: string }> = [
  { id: "PROBLEMA_VIAJE", label: "Problema con viaje", emoji: "🛵" },
  { id: "VERIFICACION_48H", label: "Mi registro / 48h", emoji: "📋" },
  { id: "OBJETO_PERDIDO", label: "Objeto perdido", emoji: "🎒" },
  { id: "BILLETERA", label: "Recarga / Billetera", emoji: "💳" },
  { id: "SOS", label: "Seguridad", emoji: "🚨" },
  { id: "OTRO", label: "Otra consulta", emoji: "💬" },
];

export function SupportChatDrawer({
  config,
  userId,
  userRole,
  defaultCategory = "OTRO",
  activeRideId = "",
  onClose,
}: SupportChatDrawerProps) {
  const repo = getVektoRepository();
  const g = config.global;

  const [view, setView] = useState<"LIST" | "NEW" | "CHAT">("LIST");
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportChatMessage[]>([]);

  // Nuevo ticket
  const [category, setCategory] = useState<SupportCategory>(defaultCategory);
  const [subject, setSubject] = useState("");
  const [firstMessage, setFirstMessage] = useState("");
  const [firstAttachment, setFirstAttachment] = useState("");

  // Chat activo
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadTickets = useCallback(async () => {
    const list = await repo.getSupportTickets({ usuario_id: userId });
    setTickets(list);
  }, [repo, userId]);

  const loadMessages = useCallback(
    async (ticketId: string) => {
      const msgs = await repo.getSupportMessages(ticketId, true);
      setMessages(msgs);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    },
    [repo]
  );

  useEffect(() => {
    loadTickets();
    const unsub = subscribeSandboxSync(() => {
      loadTickets();
      if (activeTicket) loadMessages(activeTicket.ticket_id);
    });
    const poll = setInterval(() => {
      loadTickets();
      if (activeTicket) loadMessages(activeTicket.ticket_id);
    }, 6000);
    return () => {
      unsub();
      clearInterval(poll);
    };
  }, [loadTickets, loadMessages, activeTicket]);

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!firstMessage.trim() && !firstAttachment) return;
    setSending(true);
    try {
      const catLabel = CATEGORIES.find((c) => c.id === category)?.label || "Soporte";
      const res = await repo.createSupportTicket({
        usuario_id: userId,
        rol: userRole,
        categoria: category,
        viaje_id: activeRideId,
        asunto: subject.trim() || catLabel,
        mensaje: firstMessage.trim(),
        adjunto_base64: firstAttachment || undefined,
      });
      setSubject("");
      setFirstMessage("");
      setFirstAttachment("");
      await loadTickets();
      setActiveTicket(res.ticket);
      await loadMessages(res.ticket.ticket_id);
      setView("CHAT");
    } finally {
      setSending(false);
    }
  }

  async function handleSendReply(attachmentBase64?: string) {
    if (!activeTicket) return;
    const text = draft.trim();
    if (!text && !attachmentBase64) return;
    setSending(true);
    try {
      await repo.sendSupportMessage({
        ticket_id: activeTicket.ticket_id,
        mensaje: text || "Imagen adjunta",
        adjunto_base64: attachmentBase64,
      });
      setDraft("");
      await loadMessages(activeTicket.ticket_id);
      await loadTickets();
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md h-[88vh] rounded-t-3xl sm:rounded-3xl bg-slate-900 border border-slate-800 flex flex-col overflow-hidden shadow-2xl text-slate-100">
        {/* Header Soporte */}
        <div className="px-4 py-3.5 border-b border-slate-800 bg-slate-950 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {view !== "LIST" && (
              <button
                type="button"
                onClick={() => setView("LIST")}
                className="p-2 rounded-xl bg-slate-900 text-slate-300 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <MessageCircleHeart className="h-5 w-5 shrink-0" style={{ color: g.color_primario }} />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white truncate">
                Soporte en Vivo • {g.app_nombre}
              </div>
              <div className="text-[10px] text-emerald-400">
                Conectado en vivo con @VektoDrive_bot (Telegram) y Admin
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-900 text-slate-300 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* VISTA 1: LISTA DE TICKETS */}
        {view === "LIST" && (
          <div className="flex-1 flex flex-col justify-between overflow-hidden">
            <div className="p-4 space-y-3 overflow-y-auto flex-1">
              <a
                href={`https://t.me/VektoDrive_bot?start=soporte_${userRole}_${encodeURIComponent(userId)}`}
                target="_blank"
                rel="noreferrer"
                className="w-full min-h-[52px] rounded-2xl bg-[#0EA5E9] hover:bg-sky-400 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg transition"
              >
                ✈️ Asistencia Inmediata en Telegram (@VektoDrive_bot)
                <ExternalLink className="h-4 w-4" />
              </a>

              <button
                type="button"
                onClick={() => setView("NEW")}
                className="w-full min-h-[48px] rounded-2xl font-black text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer"
                style={{ backgroundColor: g.color_primario, color: "#090D16" }}
              >
                <Plus className="h-4 w-4" />
                Chat Directo Aquí en la App (Sincronizado con Telegram)
              </button>

              <div className="text-[11px] font-bold text-slate-400 pt-1">
                Tus conversaciones ({tickets.length})
              </div>

              {tickets.map((t) => (
                <button
                  key={t.ticket_id}
                  type="button"
                  onClick={async () => {
                    setActiveTicket(t);
                    await loadMessages(t.ticket_id);
                    setView("CHAT");
                  }}
                  className="w-full text-left p-3.5 rounded-2xl bg-slate-950 border border-slate-800 hover:border-lime-400/50 transition space-y-1 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white truncate">{t.asunto}</span>
                    {(t.sin_leer || 0) > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-lime-400 text-slate-950 text-[10px] font-black">
                        {t.sin_leer}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">{t.ultimo_mensaje}</div>
                  <div className="flex items-center justify-between text-[10px] pt-1">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${
                        t.estado === "RESUELTO"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-sky-500/20 text-sky-300"
                      }`}
                    >
                      {t.categoria} • {t.estado}
                    </span>
                    <span className="text-slate-500">{t.ticket_id}</span>
                  </div>
                </button>
              ))}

              {tickets.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500">
                  Aún no tienes tickets de soporte. ¡Toca arriba para escribirnos en vivo!
                </div>
              )}
            </div>

            <div className="p-3.5 border-t border-slate-800 bg-slate-950">
              <a
                href={buildWhatsAppUrl(
                  g.whatsapp_soporte,
                  `Hola soporte ${g.app_nombre}, necesito ayuda (${userRole} ${userId}).`
                )}
                target="_blank"
                rel="noreferrer"
                className="w-full min-h-[44px] rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5"
              >
                Escribir también por WhatsApp ({g.whatsapp_soporte})
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        )}

        {/* VISTA 2: NUEVO TICKET */}
        {view === "NEW" && (
          <form onSubmit={handleCreateTicket} className="flex-1 overflow-y-auto p-4 space-y-4">
            <div>
              <div className="text-xs font-bold text-white mb-2">¿En qué te podemos ayudar?</div>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`min-h-[46px] px-3 rounded-2xl border text-left text-xs font-bold flex items-center gap-2 cursor-pointer ${
                      category === cat.id
                        ? "bg-lime-400 text-slate-950 border-lime-400"
                        : "bg-slate-950 text-slate-200 border-slate-800"
                    }`}
                  >
                    <span>{cat.emoji}</span>
                    <span className="truncate">{cat.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Asunto breve</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ej. Consulta sobre mi verificación o viaje"
                className="w-full min-h-[46px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Cuéntanos los detalles *</label>
              <textarea
                rows={4}
                required
                value={firstMessage}
                onChange={(e) => setFirstMessage(e.target.value)}
                placeholder="Escribe tu mensaje para el equipo de soporte..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white"
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="px-3.5 py-2.5 rounded-xl bg-slate-800 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer">
                <Paperclip className="h-4 w-4 text-lime-400" />
                {firstAttachment ? "Foto adjunta ✓" : "Adjuntar captura / foto"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const b64 = await compressImageFileToBase64(f, 1024, 700);
                      setFirstAttachment(b64);
                    }
                  }}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full min-h-[50px] rounded-2xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
              style={{ backgroundColor: g.color_primario, color: "#090D16" }}
            >
              <Send className="h-4 w-4" />
              {sending ? "Abriendo chat..." : "Enviar al Equipo de Soporte"}
            </button>
          </form>
        )}

        {/* VISTA 3: CONVERSACIÓN EN VIVO */}
        {view === "CHAT" && activeTicket && (
          <>
            <div className="px-4 py-2 bg-slate-950/60 border-b border-slate-800 text-[11px] text-slate-400 flex justify-between">
              <span className="truncate font-bold text-slate-200">{activeTicket.asunto}</span>
              <span className="shrink-0 text-sky-400">{activeTicket.estado}</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((m) => {
                const isMine = m.remitente === "USUARIO";
                return (
                  <div
                    key={m.mensaje_soporte_id}
                    className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[84%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1.5 ${
                        isMine
                          ? "rounded-br-sm font-medium"
                          : "bg-slate-800 text-slate-100 rounded-bl-sm"
                      }`}
                      style={
                        isMine
                          ? { backgroundColor: g.color_primario, color: "#090D16" }
                          : undefined
                      }
                    >
                      {!isMine && (
                        <div className="text-[10px] font-bold text-lime-400">
                          {m.admin_nombre || "Soporte Admin"}
                        </div>
                      )}
                      <div className="whitespace-pre-wrap leading-relaxed">{m.mensaje}</div>
                      {m.adjunto_url && (
                        <img
                          src={m.adjunto_url}
                          alt="Adjunto"
                          className="max-h-40 rounded-xl border border-black/20"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendReply();
              }}
              className="p-3 border-t border-slate-800 bg-slate-950 flex items-center gap-2"
            >
              <label className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 cursor-pointer">
                <Paperclip className="h-4 w-4" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const b64 = await compressImageFileToBase64(f, 1024, 700);
                      await handleSendReply(b64);
                    }
                    e.target.value = "";
                  }}
                />
              </label>
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Escribe a soporte..."
                className="flex-1 min-h-[46px] bg-slate-900 border border-slate-800 rounded-xl px-3 text-xs text-white"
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
          </>
        )}
      </div>
    </div>
  );
}
