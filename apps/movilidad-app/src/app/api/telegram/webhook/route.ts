import { after, NextRequest, NextResponse } from "next/server";
import { get, put } from "@vercel/blob";
import {
  createInitialSandboxState,
  executeVektoAction,
  stateToSheetsBackupBundle,
  VEKTO_GOOGLE_SHEET_ID,
  type SandboxDatabaseState,
} from "@vekto/shared";
import {
  bindAdminChatId,
  buildDriverReviewMessage,
  getTelegramConfig,
  notifySupportMessageTelegram,
  resolveAdminChatId,
  sendSupportReplyToTelegramUser,
  sendTelegramPhotoFromDataUrl,
  telegramApi,
} from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BLOB_PATH = "vekto-drive-live-db-v2.json";

async function readLiveState(): Promise<SandboxDatabaseState> {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const result = await get(BLOB_PATH, { access: "private", useCache: false });
      if (result && result.statusCode === 200 && result.stream) {
        const text = await new Response(result.stream).text();
        if (text && text.trim()) return JSON.parse(text) as SandboxDatabaseState;
      }
    } catch {
      // fallback
    }
  }
  return createInitialSandboxState();
}

async function writeLiveState(state: SandboxDatabaseState): Promise<void> {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await put(BLOB_PATH, JSON.stringify(state), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
  }
}

async function syncSheetsAfterTelegramMutation(state: SandboxDatabaseState) {
  const webhookUrl = process.env.GOOGLE_SHEETS_BACKUP_WEBHOOK_URL;
  if (!webhookUrl) return;
  try {
    const bundle = stateToSheetsBackupBundle(
      state,
      process.env.GOOGLE_SHEETS_BACKUP_ID || VEKTO_GOOGLE_SHEET_ID
    );
    await fetch(webhookUrl, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "syncCloudBackup",
        secret: process.env.VEKTO_BACKUP_SECRET || "",
        bundle,
      }),
    });
  } catch {
    // non-fatal
  }
}

function getInternalAdminToken(state: SandboxDatabaseState): string {
  const res = executeVektoAction(
    state,
    "loginAdmin",
    {
      email: process.env.VEKTO_ADMIN_EMAIL || "admin@vektodrive.ni",
      password: process.env.VEKTO_ADMIN_PASSWORD || "VektoAdmin2026!",
    },
    ""
  );
  return String((res.data as { token?: string }).token || "");
}

async function isAuthorizedAdminChat(incomingChatId: string): Promise<boolean> {
  const chatId = await resolveAdminChatId();
  if (!chatId) return false;
  return chatId
    .split(",")
    .map((s) => s.trim())
    .includes(String(incomingChatId));
}

export async function GET() {
  const cfg = getTelegramConfig();
  const resolvedChatId = await resolveAdminChatId();
  return NextResponse.json({
    ok: true,
    telegram_configured: Boolean(cfg.token && resolvedChatId),
    has_token: Boolean(cfg.token),
    has_chat_id: Boolean(resolvedChatId),
  });
}

export async function POST(req: NextRequest) {
  // Validar secreto opcional del webhook si está configurado
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (expectedSecret) {
    const headerSecret = req.headers.get("x-telegram-bot-api-secret-token") || "";
    if (headerSecret !== expectedSecret) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
  }

  let update: {
    message?: {
      chat?: { id?: number | string; first_name?: string; username?: string };
      text?: string;
      reply_to_message?: {
        text?: string;
        caption?: string;
      };
    };
    callback_query?: {
      id: string;
      data?: string;
      message?: {
        message_id: number;
        chat: { id: number | string };
        text?: string;
      };
    };
  } = {};

  try {
    update = await req.json();
  } catch {
    return NextResponse.json({ ok: true });
  }

  // ==================== 1. ACCIONES DE BOTONES INLINE (APROBAR / RECHAZAR / CORREGIR / VER FOTOS) ====================
  if (update.callback_query) {
    const cb = update.callback_query;
    const chatId = String(cb.message?.chat?.id || "");
    const messageId = cb.message?.message_id;
    const data = String(cb.data || "");

    if (!(await isAuthorizedAdminChat(chatId))) {
      await telegramApi("answerCallbackQuery", {
        callback_query_id: cb.id,
        text: "⛔ Solo el administrador autorizado de Vekto Drive puede ejecutar esta acción.",
        show_alert: true,
      });
      return NextResponse.json({ ok: true });
    }

    const parts = data.split(":");
    if (parts[0] === "drv" && parts.length >= 3) {
      const actionType = parts[1];
      const conductorId = parts.slice(2).join(":");

      const state = await readLiveState();
      const drv = state.conductores.find((c) => c.conductor_id === conductorId);
      const veh = state.vehiculos.find((v) => v.conductor_id === conductorId) || null;

      if (!drv) {
        await telegramApi("answerCallbackQuery", {
          callback_query_id: cb.id,
          text: "Conductor no encontrado en la base de datos.",
          show_alert: true,
        });
        return NextResponse.json({ ok: true });
      }

      if (actionType === "detail") {
        await telegramApi("answerCallbackQuery", {
          callback_query_id: cb.id,
          text: "Enviando expediente y documentos...",
        });

        const docsChecklist = [
          `📋 <b>EXPEDIENTE COMPLETO — ${drv.nombre_completo}</b>`,
          `🆔 <code>${drv.conductor_id}</code>`,
          `📱 Teléfono: <code>${drv.telefono_ni}</code>`,
          `🪪 Cédula: <code>${drv.cedula_numero}</code> (${drv.cedula_frente_url ? "✅ Frente" : "❌ Sin frente"} / ${drv.cedula_reverso_url ? "✅ Reverso" : "❌ Sin reverso"})`,
          `🤳 Selfie con Cédula: ${drv.selfie_cedula_url ? "✅ Subida" : "❌ Pendiente"}`,
          `🛡️ Récord Policía: ${drv.record_policia_url ? "✅ Subido" : "❌ Pendiente"} (Vence: ${drv.record_vencimiento || "N/A"})`,
          `🚦 Licencia: ${drv.licencia_numero || "N/A"} · ${drv.licencia_categoria || "N/A"} (Vence: ${drv.licencia_vencimiento || "N/A"})`,
          veh
            ? `🚘 ${veh.marca} ${veh.modelo} ${veh.anio} (${veh.color}) • Placa <b>${veh.placa}</b> • SOA vence ${veh.soa_vencimiento || "N/A"}`
            : `🚘 Sin vehículo registrado`,
        ].join("\n");

        await telegramApi("sendMessage", {
          chat_id: chatId,
          text: docsChecklist,
          parse_mode: "HTML",
          reply_markup: {
            inline_keyboard: [
              [
                { text: "✅ Aprobar (1 Clic)", callback_data: `drv:approve:${drv.conductor_id}` },
                { text: "❌ Rechazar", callback_data: `drv:reject:${drv.conductor_id}` },
              ],
              [
                { text: "⚠️ Pedir Corrección", callback_data: `drv:correct:${drv.conductor_id}` },
              ],
            ],
          },
        });

        // Enviar hasta 4 fotos reales cargadas para revisión visual rápida desde Telegram
        const photoEntries: Array<[string, string]> = [
          ["🤳 Selfie con Cédula", drv.selfie_cedula_url],
          ["🪪 Cédula Frente", drv.cedula_frente_url],
          ["🚦 Licencia Frente", drv.licencia_frente_url],
          ["🚘 Foto Frontal Vehículo", veh?.foto_frontal_url || ""],
        ].filter(([, url]) => Boolean(url && (url.startsWith("data:image/") || url.startsWith("http")))) as Array<[string, string]>;

        for (const [label, url] of photoEntries.slice(0, 4)) {
          await sendTelegramPhotoFromDataUrl(
            chatId,
            url,
            `${label} — <b>${drv.nombre_completo}</b>`
          );
        }

        return NextResponse.json({ ok: true });
      }

      const adminToken = getInternalAdminToken(state);
      let statusBanner = "";
      let whatsappUrl = "";

      try {
        if (actionType === "approve") {
          const res = executeVektoAction(
            state,
            "approveDriverOneClick",
            { conductor_id: conductorId },
            adminToken
          );
          whatsappUrl = String((res.data as { whatsapp_url?: string }).whatsapp_url || "");
          statusBanner = `✅ <b>APROBADO EN 1 CLIC DESDE TELEGRAM</b>\n🏅 Insignia Conductor Fundador otorgada.`;
        } else if (actionType === "reject") {
          const res = executeVektoAction(
            state,
            "rejectDriverOneClick",
            {
              conductor_id: conductorId,
              motivo: "Documentos no cumplen requisitos de verificación (revisado desde Telegram).",
            },
            adminToken
          );
          whatsappUrl = String((res.data as { whatsapp_url?: string }).whatsapp_url || "");
          statusBanner = `❌ <b>RECHAZADO DESDE TELEGRAM</b>\nRegistrado en auditoría y notificado en soporte.`;
        } else if (actionType === "correct") {
          const res = executeVektoAction(
            state,
            "requestDriverCorrectionOneClick",
            {
              conductor_id: conductorId,
              documentos_rechazados: ["cedula_frente_url", "selfie_cedula_url"],
              motivo: "Por favor vuelve a subir fotos claras y legibles de tus documentos.",
            },
            adminToken
          );
          whatsappUrl = String((res.data as { whatsapp_url?: string }).whatsapp_url || "");
          statusBanner = `⚠️ <b>CORRECCIÓN SOLICITADA DESDE TELEGRAM</b>\nEl conductor ya puede re-subir sus fotos desde la app.`;
        }

        await writeLiveState(state);
        const snapshotCopy = structuredClone(state);
        after(async () => {
          await syncSheetsAfterTelegramMutation(snapshotCopy);
        });

        await telegramApi("answerCallbackQuery", {
          callback_query_id: cb.id,
          text:
            actionType === "approve"
              ? "✅ Conductor APROBADO correctamente"
              : actionType === "reject"
              ? "❌ Conductor RECHAZADO"
              : "⚠️ Corrección solicitada al conductor",
        });

        if (messageId) {
          const keyboard = whatsappUrl
            ? [
                [{ text: "💬 Enviar Aviso por WhatsApp", url: whatsappUrl }],
                [{ text: "🌐 Ver en Panel Admin", url: "https://vekto-drive-app.vercel.app/admin" }],
              ]
            : [[{ text: "🌐 Ver en Panel Admin", url: "https://vekto-drive-app.vercel.app/admin" }]];

          await telegramApi("editMessageText", {
            chat_id: chatId,
            message_id: messageId,
            text: `${buildDriverReviewMessage(drv, veh).text}\n\n${statusBanner}`,
            parse_mode: "HTML",
            reply_markup: { inline_keyboard: keyboard },
          });
        }
      } catch (err) {
        await telegramApi("answerCallbackQuery", {
          callback_query_id: cb.id,
          text: `Error: ${err instanceof Error ? err.message : "No se pudo ejecutar"}`,
          show_alert: true,
        });
      }
    } else if (parts[0] === "rec" && parts.length >= 3) {
      // Aprobar o rechazar Récord de Policía (plazo 5 días hábiles) en 1 clic desde Telegram
      const actionType = parts[1];
      const conductorId = parts.slice(2).join(":");
      const state = await readLiveState();
      const adminToken = getInternalAdminToken(state);
      try {
        if (actionType === "approve") {
          executeVektoAction(state, "approveDriverPoliceRecord", { conductor_id: conductorId }, adminToken);
        } else {
          executeVektoAction(
            state,
            "rejectDriverPoliceRecord",
            {
              conductor_id: conductorId,
              motivo: "Documento ilegible o con más de 3 meses de emisión (revisado en Telegram).",
            },
            adminToken
          );
        }
        state.state_version = (state.state_version || 1) + 1;
        await writeLiveState(state);
        const snapshotCopy = structuredClone(state);
        after(async () => {
          await syncSheetsAfterTelegramMutation(snapshotCopy);
        });
        await telegramApi("answerCallbackQuery", {
          callback_query_id: cb.id,
          text:
            actionType === "approve"
              ? "✅ Récord de Policía APROBADO — Conductor habilitado"
              : "❌ Récord rechazado — Se notificó al conductor",
        });
        if (messageId) {
          await telegramApi("editMessageText", {
            chat_id: chatId,
            message_id: messageId,
            text: `${cb.message?.text || ""}\n\n${
              actionType === "approve"
                ? "✅ <b>RÉCORD APROBADO EN 1 CLIC — CONDUCTOR HABILITADO</b>"
                : "❌ <b>RÉCORD RECHAZADO — SE SOLICITÓ NUEVA FOTO AL CONDUCTOR</b>"
            }`,
            parse_mode: "HTML",
          });
        }
      } catch (err) {
        await telegramApi("answerCallbackQuery", {
          callback_query_id: cb.id,
          text: `Error: ${err instanceof Error ? err.message : "No se pudo actualizar"}`,
          show_alert: true,
        });
      }
    } else if (parts[0] === "tkt" && parts[1] === "resolve" && parts.length >= 3) {
      // Resolver ticket de soporte en 1 clic desde Telegram
      const ticketId = parts.slice(2).join(":");
      const state = await readLiveState();
      const adminToken = getInternalAdminToken(state);
      try {
        executeVektoAction(state, "resolveSupportTicket", { ticket_id: ticketId }, adminToken);
        state.state_version = (state.state_version || 1) + 1;
        await writeLiveState(state);
        const snapshotCopy = structuredClone(state);
        after(async () => {
          await syncSheetsAfterTelegramMutation(snapshotCopy);
        });
        await telegramApi("answerCallbackQuery", {
          callback_query_id: cb.id,
          text: `✅ Ticket ${ticketId} marcado como RESUELTO`,
        });
        if (messageId) {
          await telegramApi("editMessageText", {
            chat_id: chatId,
            message_id: messageId,
            text: `${cb.message?.text || ""}\n\n✅ <b>TICKET RESUELTO DESDE TELEGRAM</b>`,
            parse_mode: "HTML",
          });
        }
      } catch (err) {
        await telegramApi("answerCallbackQuery", {
          callback_query_id: cb.id,
          text: `Error: ${err instanceof Error ? err.message : "No se pudo resolver"}`,
          show_alert: true,
        });
      }
    }

    return NextResponse.json({ ok: true });
  }

  // ==================== 2. COMANDOS, RESPUESTAS SOPORTE Y CHAT USUARIOS EN TELEGRAM ====================
  if (update.message?.text && update.message.chat?.id) {
    const chatId = String(update.message.chat.id);
    const rawText = update.message.text.trim();
    const cmd = rawText.toLowerCase();
    const authorizedAdmin = await isAuthorizedAdminChat(chatId);

    // 2A. Deep link de usuario desde la App: /start soporte_PASAJERO_<id> o /start soporte_CONDUCTOR_<id>
    if (cmd.startsWith("/start soporte_")) {
      const arg = rawText.slice("/start ".length).trim();
      const match = arg.match(/^soporte_(PASAJERO|CONDUCTOR)_(.+)$/i);
      if (match) {
        const rol = match[1].toUpperCase() as "PASAJERO" | "CONDUCTOR";
        const usuarioId = match[2].trim();
        const state = await readLiveState();
        if (!state.telegram_support_links) state.telegram_support_links = {};
        state.telegram_support_links[chatId] = {
          usuario_id: usuarioId,
          rol,
        };
        await writeLiveState(state);
        await telegramApi("sendMessage", {
          chat_id: chatId,
          text: [
            `👋 <b>¡Hola! Estás conectado con Soporte Vekto Drive Nicaragua.</b>`,
            ``,
            `Escribe aquí tu consulta, problema o duda y nuestro equipo te responderá de inmediato (tanto aquí en Telegram como dentro de la App).`,
          ].join("\n"),
          parse_mode: "HTML",
        });
        return NextResponse.json({ ok: true });
      }
    }

    if (cmd.startsWith("/start") || cmd.startsWith("/id")) {
      let existingAdmin = await resolveAdminChatId();
      let justBound = false;
      if (!existingAdmin) {
        await bindAdminChatId(chatId);
        existingAdmin = chatId;
        justBound = true;
      }
      const authorized = await isAuthorizedAdminChat(chatId);
      if (!authorized) {
        // Usuario normal (Pasajero/Conductor) que abrió el bot para soporte directo
        await telegramApi("sendMessage", {
          chat_id: chatId,
          text: [
            `👋 <b>Bienvenido a Soporte Vekto Drive Nicaragua</b>`,
            ``,
            `Escribe tu consulta o problema aquí mismo y un agente te responderá de inmediato.`,
          ].join("\n"),
          parse_mode: "HTML",
        });
        return NextResponse.json({ ok: true });
      }
      await telegramApi("sendMessage", {
        chat_id: chatId,
        text: [
          `⚡ <b>VEKTO DRIVE NICARAGUA — CENTRO DE ALERTAS Y SOPORTE ACTIVO</b>`,
          ``,
          justBound
            ? `🎉 <b>¡Bot vinculado automáticamente a tu cuenta de Administrador!</b>`
            : `✅ <b>Administrador autorizado</b>. Recibirás alertas de registros, Récords de Policía y chats de soporte en vivo.`,
          ``,
          `<b>Comandos rápidos:</b>`,
          `• /pendientes — Revisar, aprobar o rechazar conductores (SLA 48h)`,
          `• /soporte — Ver tickets de soporte abiertos`,
          `• /resumen — Ver estado en vivo de Granada y toda Nicaragua`,
          `• <i>Haz Reply (Responder) a cualquier mensaje de soporte para contestar directo a la App.</i>`,
        ].join("\n"),
        parse_mode: "HTML",
      });

      // Si acaba de vincularse, mostrar de inmediato cualquier conductor pendiente de aprobación
      if (justBound) {
        const state = await readLiveState();
        const pending = state.conductores.filter((c) =>
          ["EN_REVISION", "CORRECCION_REQUERIDA"].includes(c.estado_verificacion)
        );
        for (const drv of pending.slice(0, 3)) {
          const veh = state.vehiculos.find((v) => v.conductor_id === drv.conductor_id) || null;
          const { text, reply_markup } = buildDriverReviewMessage(drv, veh);
          await telegramApi("sendMessage", {
            chat_id: chatId,
            text,
            parse_mode: "HTML",
            reply_markup,
          });
        }
      }
      return NextResponse.json({ ok: true });
    }

    // 2B. Si NO es Admin -> es un Pasajero/Conductor escribiendo a Soporte desde Telegram (Telegram -> App + Admin)
    if (!authorizedAdmin) {
      const state = await readLiveState();
      if (!state.telegram_support_links) state.telegram_support_links = {};
      const link = state.telegram_support_links[chatId];
      const userId = link?.usuario_id || `TG-${chatId}`;
      const userRole: "PASAJERO" | "CONDUCTOR" = link?.rol || "PASAJERO";
      const pax = state.pasajeros.find((p) => p.pasajero_id === userId);
      const drv = state.conductores.find((c) => c.conductor_id === userId);
      const userName = pax
        ? `${pax.nombre} ${pax.apellido}`
        : drv
        ? drv.nombre_completo
        : update.message.chat.first_name || update.message.chat.username || `Usuario TG ${chatId}`;
      const userPhone = pax?.telefono_ni || drv?.telefono_ni || "";

      // Buscar ticket abierto existente de este usuario o crear uno nuevo
      let openTicket = state.alertas_soporte.find(
        (t) =>
          (link?.ticket_id && t.ticket_id === link.ticket_id && t.estado !== "RESUELTO") ||
          (t.usuario_id === userId && t.estado !== "RESUELTO")
      );
      let createdMsg;
      if (!openTicket) {
        const res = executeVektoAction(
          state,
          "createSupportTicket",
          {
            usuario_id: userId,
            rol: userRole,
            categoria: "OTRO",
            asunto: `Soporte vía Telegram (${userName})`,
            mensaje: rawText,
          },
          ""
        );
        const created = res.data as {
          ticket: typeof state.alertas_soporte[number];
          primer_mensaje: typeof state.chat_soporte[number];
        };
        openTicket = created.ticket;
        createdMsg = created.primer_mensaje;
      } else {
        const res = executeVektoAction(
          state,
          "sendSupportMessage",
          {
            ticket_id: openTicket.ticket_id,
            mensaje: rawText,
          },
          ""
        );
        createdMsg = res.data as typeof state.chat_soporte[number];
      }

      state.telegram_support_links[chatId] = {
        usuario_id: userId,
        rol: userRole,
        ticket_id: openTicket.ticket_id,
      };
      state.state_version = (state.state_version || 1) + 1;
      await writeLiveState(state);

      if (openTicket && createdMsg) {
        await notifySupportMessageTelegram({
          ticket: openTicket,
          message: createdMsg,
          userName,
          userPhone,
          source: "TELEGRAM",
        });
      }

      await telegramApi("sendMessage", {
        chat_id: chatId,
        text: `✅ Mensaje recibido (Ticket <code>${openTicket.ticket_id}</code>). Nuestro equipo de soporte te responderá en breve.`,
        parse_mode: "HTML",
      });
      return NextResponse.json({ ok: true });
    }

    // 2C. Si ES Admin y hace Reply a un mensaje de soporte o escribe /responder TKT-... <texto>
    const replySourceText =
      update.message.reply_to_message?.text || update.message.reply_to_message?.caption || "";
    const replyTicketMatch = replySourceText.match(/TKT-[A-Z0-9-]+/i);
    const cmdReplyMatch = rawText.match(/^\/responder\s+(TKT-[A-Z0-9-]+)\s+([\s\S]+)$/i);

    if (replyTicketMatch || cmdReplyMatch) {
      const ticketId = (cmdReplyMatch ? cmdReplyMatch[1] : replyTicketMatch![0]).toUpperCase();
      const replyBody = cmdReplyMatch ? cmdReplyMatch[2].trim() : rawText;
      if (replyBody) {
        const state = await readLiveState();
        const ticket = state.alertas_soporte.find((t) => t.ticket_id === ticketId);
        if (!ticket) {
          await telegramApi("sendMessage", {
            chat_id: chatId,
            text: `⚠️ No encontré el ticket <code>${ticketId}</code>.`,
            parse_mode: "HTML",
          });
          return NextResponse.json({ ok: true });
        }
        const adminToken = getInternalAdminToken(state);
        executeVektoAction(
          state,
          "sendSupportMessage",
          { ticket_id: ticketId, mensaje: replyBody },
          adminToken
        );
        // Notificar también en la bandeja de Avisos dentro de la App
        if (!state.notificaciones) state.notificaciones = [];
        state.notificaciones.unshift({
          notificacion_id: `NOTIF-${Date.now().toString(36).toUpperCase()}`,
          destinatario_rol: "USUARIO",
          destinatario_id: ticket.usuario_id,
          titulo: `💬 Respuesta de Soporte (${ticketId})`,
          mensaje: replyBody,
          tipo: "INFO",
          leido_por: [],
          creado_por: "Soporte Vekto (Telegram)",
          creado_en: new Date().toISOString(),
        });
        state.state_version = (state.state_version || 1) + 1;
        await writeLiveState(state);

        // Si el usuario tiene chat vinculado en Telegram, reenviarle la respuesta también a su Telegram
        const links = state.telegram_support_links || {};
        const userChatId = Object.keys(links).find(
          (cid) => links[cid]?.usuario_id === ticket.usuario_id
        );
        if (userChatId) {
          await sendSupportReplyToTelegramUser(userChatId, ticketId, "Soporte Vekto", replyBody);
        }

        await telegramApi("sendMessage", {
          chat_id: chatId,
          text: `✅ Respuesta enviada a la App${userChatId ? " y al Telegram del usuario" : ""} (<code>${ticketId}</code>).`,
          parse_mode: "HTML",
        });
        return NextResponse.json({ ok: true });
      }
    }

    if (cmd.startsWith("/soporte")) {
      const state = await readLiveState();
      const openTickets = state.alertas_soporte.filter((t) => t.estado !== "RESUELTO");
      if (openTickets.length === 0) {
        await telegramApi("sendMessage", {
          chat_id: chatId,
          text: "✅ No hay tickets de soporte abiertos en este momento.",
          parse_mode: "HTML",
        });
        return NextResponse.json({ ok: true });
      }
      const lines = openTickets.slice(0, 8).map((t) => {
        const last = state.chat_soporte.filter((m) => m.ticket_id === t.ticket_id).slice(-1)[0];
        return `• <code>${t.ticket_id}</code> [${t.rol}] ${t.asunto}\n  <i>${(last?.mensaje || "").slice(0, 80)}</i>`;
      });
      await telegramApi("sendMessage", {
        chat_id: chatId,
        text: [
          `💬 <b>TICKETS DE SOPORTE ABIERTOS (${openTickets.length})</b>`,
          ``,
          ...lines,
          ``,
          `<i>Usa</i> <code>/responder TKT-... tu mensaje</code> <i>o haz Reply a una alerta para responder en vivo.</i>`,
        ].join("\n"),
        parse_mode: "HTML",
      });
      return NextResponse.json({ ok: true });
    }

    if (cmd.startsWith("/pendientes")) {
      const state = await readLiveState();
      const pending = state.conductores.filter((c) =>
        ["EN_REVISION", "CORRECCION_REQUERIDA"].includes(c.estado_verificacion)
      );
      if (pending.length === 0) {
        await telegramApi("sendMessage", {
          chat_id: chatId,
          text: "✅ <b>Cola SLA 48h al día:</b> No hay conductores pendientes de revisión en este momento.",
          parse_mode: "HTML",
        });
        return NextResponse.json({ ok: true });
      }
      await telegramApi("sendMessage", {
        chat_id: chatId,
        text: `⏳ <b>${pending.length} conductor(es) pendiente(s) de verificación:</b>`,
        parse_mode: "HTML",
      });
      for (const drv of pending.slice(0, 5)) {
        const veh = state.vehiculos.find((v) => v.conductor_id === drv.conductor_id) || null;
        const { text, reply_markup } = buildDriverReviewMessage(drv, veh);
        await telegramApi("sendMessage", {
          chat_id: chatId,
          text,
          parse_mode: "HTML",
          reply_markup,
        });
      }
      return NextResponse.json({ ok: true });
    }

    if (cmd.startsWith("/resumen")) {
      const state = await readLiveState();
      const pendingCount = state.conductores.filter((c) =>
        ["EN_REVISION", "CORRECCION_REQUERIDA"].includes(c.estado_verificacion)
      ).length;
      const approvedCount = state.conductores.filter((c) => c.estado_verificacion === "APROBADO").length;
      const onlineCount = state.conductores.filter((c) => c.online).length;
      const activeRides = state.viajes.filter((v) =>
        ["BUSCANDO", "ASIGNADO", "CONDUCTOR_LLEGO", "EN_CURSO"].includes(v.estado)
      ).length;
      const completedRides = state.viajes.filter((v) => v.estado === "COMPLETADO").length;

      await telegramApi("sendMessage", {
        chat_id: chatId,
        text: [
          `📊 <b>RESUMEN EN VIVO — VEKTO DRIVE NICARAGUA</b>`,
          ``,
          `👥 <b>Pasajeros registrados:</b> ${state.pasajeros.length}`,
          `🏍️ <b>Conductores aprobados:</b> ${approvedCount} (${onlineCount} online)`,
          `⏳ <b>Pendientes SLA 48h:</b> ${pendingCount}`,
          `🛣️ <b>Viajes activos:</b> ${activeRides} · <b>Completados:</b> ${completedRides}`,
          `📍 <b>Ciudades activas:</b> ${state.config.ciudades.filter((c) => c.activa).map((c) => c.nombre_ciudad).join(", ")}`,
        ].join("\n"),
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [
            [
              { text: "🌐 Panel Admin", url: "https://vekto-drive-app.vercel.app/admin" },
              {
                text: "📊 Google Sheet",
                url: "https://docs.google.com/spreadsheets/d/1A0LlHMWMaSnepJ7o4Zbobt5uSA_IfhrQlpYUdyMm9ms/edit",
              },
            ],
          ],
        },
      });
      return NextResponse.json({ ok: true });
    }
  }

  return NextResponse.json({ ok: true });
}
