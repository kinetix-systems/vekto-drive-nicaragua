// ============================================================================
// VEKTO DRIVE NICARAGUA — MOTOR DE NOTIFICACIONES Y APROBACIÓN VÍA TELEGRAM
// Envía alertas en tiempo real al bot del Admin y permite revisar/aprobar/rechazar
// ============================================================================

import { get, put } from "@vercel/blob";
import type { Driver, Passenger, SupportChatMessage, SupportTicket, Vehicle } from "@vekto/shared";

export const TELEGRAM_BOT_USERNAME = "VektoDrive_bot";
const ADMIN_PANEL_URL = "https://vekto-drive-app.vercel.app/admin";
const GOOGLE_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1A0LlHMWMaSnepJ7o4Zbobt5uSA_IfhrQlpYUdyMm9ms/edit";
const TELEGRAM_BINDING_BLOB = "vekto-telegram-admin-chat.json";

let cachedBoundChatId: string | null = null;

export function isTelegramConfigured(): boolean {
  return Boolean((process.env.TELEGRAM_BOT_TOKEN || "").trim());
}

export function getTelegramConfig() {
  return {
    token: (process.env.TELEGRAM_BOT_TOKEN || "").trim(),
    chatId: (process.env.TELEGRAM_ADMIN_CHAT_ID || "").trim(),
  };
}

/**
 * Obtiene el Chat ID del administrador desde variable de entorno o desde Private Vercel Blob
 * (vinculado automáticamente la primera vez que el dueño pulsa /start en @VektoDrive_bot).
 */
export async function resolveAdminChatId(): Promise<string> {
  const envId = (process.env.TELEGRAM_ADMIN_CHAT_ID || "").trim();
  if (envId) return envId;
  if (cachedBoundChatId) return cachedBoundChatId;
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const res = await get(TELEGRAM_BINDING_BLOB, { access: "private", useCache: false });
      if (res && res.statusCode === 200 && res.stream) {
        const parsed = JSON.parse(await new Response(res.stream).text()) as { chat_id?: string };
        if (parsed.chat_id) {
          cachedBoundChatId = String(parsed.chat_id).trim();
          return cachedBoundChatId;
        }
      }
    } catch {
      // aún no vinculado
    }
  }
  return "";
}

export async function bindAdminChatId(chatId: string): Promise<void> {
  const clean = String(chatId).trim();
  cachedBoundChatId = clean;
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await put(
      TELEGRAM_BINDING_BLOB,
      JSON.stringify({ chat_id: clean, bound_at: new Date().toISOString() }),
      {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      }
    );
  }
}

function escapeHtml(text: unknown): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function telegramApi(
  method: string,
  body: Record<string, unknown>
): Promise<{ ok: boolean; result?: unknown; description?: string }> {
  const { token } = getTelegramConfig();
  if (!token) return { ok: false, description: "TELEGRAM_BOT_TOKEN no configurado" };
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await res.json()) as { ok: boolean; result?: unknown; description?: string };
  } catch (err) {
    return { ok: false, description: err instanceof Error ? err.message : "Error Telegram API" };
  }
}

export async function sendTelegramPhotoFromDataUrl(
  chatId: string | number,
  dataUrlOrHttp: string,
  caption: string
): Promise<boolean> {
  const { token } = getTelegramConfig();
  if (!token || !dataUrlOrHttp) return false;
  try {
    if (dataUrlOrHttp.startsWith("http://") || dataUrlOrHttp.startsWith("https://")) {
      const r = await telegramApi("sendPhoto", {
        chat_id: chatId,
        photo: dataUrlOrHttp,
        caption,
        parse_mode: "HTML",
      });
      return r.ok;
    }
    const match = dataUrlOrHttp.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) return false;
    const mime = match[1];
    const b64 = match[2];
    const buffer = Buffer.from(b64, "base64");
    const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
    const form = new FormData();
    form.append("chat_id", String(chatId));
    form.append("caption", caption);
    form.append("parse_mode", "HTML");
    form.append("photo", new Blob([buffer], { type: mime }), `documento.${ext}`);

    const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
      method: "POST",
      body: form,
    });
    const json = (await res.json()) as { ok?: boolean };
    return Boolean(json.ok);
  } catch {
    return false;
  }
}

/**
 * Notificación inmediata cuando se registra un nuevo PASAJERO.
 */
export async function notifyNewPassengerTelegram(passenger: Passenger): Promise<boolean> {
  const { token } = getTelegramConfig();
  const chatId = await resolveAdminChatId();
  if (!token || !chatId) return false;

  const fechaNi = new Date(passenger.fecha_registro || Date.now()).toLocaleString("es-NI", {
    timeZone: "America/Managua",
  });

  const text = [
    `🟢 <b>NUEVO PASAJERO REGISTRADO — VEKTO DRIVE</b>`,
    ``,
    `👤 <b>Nombre:</b> ${escapeHtml(passenger.nombre)} ${escapeHtml(passenger.apellido)}`,
    `📱 <b>Celular:</b> <code>${escapeHtml(passenger.telefono_ni)}</code>`,
    passenger.correo ? `📧 <b>Correo:</b> ${escapeHtml(passenger.correo)}` : null,
    `🆔 <b>ID:</b> <code>${escapeHtml(passenger.pasajero_id)}</code>`,
    `🕒 <b>Hora NI:</b> ${escapeHtml(fechaNi)}`,
  ]
    .filter(Boolean)
    .join("\n");

  const res = await telegramApi("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [
          { text: "🌐 Abrir Panel Admin", url: ADMIN_PANEL_URL },
          { text: "📊 Ver Google Sheet", url: GOOGLE_SHEET_URL },
        ],
      ],
    },
  });
  return res.ok;
}

/**
 * Construye el texto y los botones interactivos (Aprobar / Corregir / Rechazar / Ver Expediente)
 * para un conductor pendiente de revisión.
 */
export function buildDriverReviewMessage(driver: Driver, vehicle: Vehicle | null) {
  const icon = driver.modalidad === "CARRO" ? "🚗" : driver.modalidad === "AMBOS" ? "🏍️🚗" : "🏍️";
  const text = [
    `${icon} <b>NUEVO CONDUCTOR REGISTRADO — SLA &lt;48H</b>`,
    ``,
    `👤 <b>Conductor:</b> ${escapeHtml(driver.nombre_completo)}`,
    `📱 <b>Celular:</b> <code>${escapeHtml(driver.telefono_ni)}</code>`,
    `📍 <b>Ciudad:</b> ${escapeHtml(driver.ciudad_id)} · <b>Modalidad:</b> ${escapeHtml(driver.modalidad)}`,
    `🪪 <b>Cédula:</b> <code>${escapeHtml(driver.cedula_numero || "Pendiente")}</code>`,
    `🚦 <b>Licencia:</b> ${escapeHtml(driver.licencia_categoria || "N/A")} (Vence: ${escapeHtml(driver.licencia_vencimiento || "N/A")})`,
    `🛡️ <b>Récord Policía:</b> Vence ${escapeHtml(driver.record_vencimiento || "N/A")}`,
    vehicle
      ? `🚘 <b>Vehículo:</b> ${escapeHtml(vehicle.marca)} ${escapeHtml(vehicle.modelo)} ${escapeHtml(vehicle.anio)} (${escapeHtml(vehicle.color)}) • Placa <b>${escapeHtml(vehicle.placa)}</b>`
      : `🚘 <b>Vehículo:</b> Sin datos aún`,
    vehicle?.soa_vencimiento
      ? `📄 <b>SOA (Ley 431):</b> Vence ${escapeHtml(vehicle.soa_vencimiento)}`
      : null,
    `🆔 <b>ID:</b> <code>${escapeHtml(driver.conductor_id)}</code>`,
    `⏳ <b>Estado:</b> <b>${escapeHtml(driver.estado_verificacion)}</b>`,
  ]
    .filter(Boolean)
    .join("\n");

  const reply_markup = {
    inline_keyboard: [
      [
        { text: "✅ Aprobar (1 Clic)", callback_data: `drv:approve:${driver.conductor_id}` },
        { text: "❌ Rechazar", callback_data: `drv:reject:${driver.conductor_id}` },
      ],
      [
        { text: "⚠️ Pedir Corrección", callback_data: `drv:correct:${driver.conductor_id}` },
        { text: "📄 Ver Fotos / Docs", callback_data: `drv:detail:${driver.conductor_id}` },
      ],
      [{ text: "🌐 Abrir Cola 48h en Admin", url: ADMIN_PANEL_URL }],
    ],
  };

  return { text, reply_markup };
}

/**
 * Notificación inmediata cuando se registra un nuevo CONDUCTOR (con botones de aprobación).
 */
export async function notifyNewDriverTelegram(
  driver: Driver,
  vehicle: Vehicle | null
): Promise<boolean> {
  const { token } = getTelegramConfig();
  const chatId = await resolveAdminChatId();
  if (!token || !chatId) return false;
  const { text, reply_markup } = buildDriverReviewMessage(driver, vehicle);
  const res = await telegramApi("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    reply_markup,
  });
  return res.ok;
}

/**
 * Envía al Admin en Telegram cada ticket o mensaje de Soporte en vivo (App -> Telegram).
 * El Admin puede hacer "Responder (Reply)" directo a este mensaje para contestar a la App.
 */
export async function notifySupportMessageTelegram(params: {
  ticket: SupportTicket;
  message: SupportChatMessage;
  userName: string;
  userPhone: string;
  source?: "APP" | "TELEGRAM";
}): Promise<boolean> {
  const { token } = getTelegramConfig();
  const chatId = await resolveAdminChatId();
  if (!token || !chatId) return false;

  const { ticket, message, userName, userPhone, source = "APP" } = params;
  const isSos = ticket.categoria === "SOS" || ticket.prioridad === "CRITICA";
  const badge = isSos ? "🚨 <b>ALERTA SOS / SOPORTE CRÍTICO</b>" : "💬 <b>SOPORTE EN VIVO — VEKTO DRIVE</b>";

  const text = [
    badge,
    ``,
    `🎫 <b>Ticket:</b> <code>${escapeHtml(ticket.ticket_id)}</code>`,
    `👤 <b>Usuario:</b> ${escapeHtml(userName)} (${escapeHtml(ticket.rol)})`,
    userPhone ? `📱 <b>Celular:</b> <code>${escapeHtml(userPhone)}</code>` : null,
    `🏷️ <b>Categoría:</b> ${escapeHtml(ticket.categoria)} · <b>Origen:</b> ${source === "TELEGRAM" ? "Telegram Bot" : "App Vekto"}`,
    `📌 <b>Asunto:</b> ${escapeHtml(ticket.asunto)}`,
    ``,
    `✉️ <b>Mensaje:</b>`,
    `${escapeHtml(message.mensaje)}`,
    ``,
    `↩️ <i>Responde (Reply) a este mensaje para contestar directo al usuario en la App y Telegram.</i>`,
  ]
    .filter(Boolean)
    .join("\n");

  const res = await telegramApi("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [
          { text: "✅ Marcar Resuelto", callback_data: `tkt:resolve:${ticket.ticket_id}` },
          { text: "🌐 Abrir en Admin", url: ADMIN_PANEL_URL },
        ],
      ],
    },
  });

  if (message.adjunto_url && (message.adjunto_url.startsWith("data:image/") || message.adjunto_url.startsWith("http"))) {
    await sendTelegramPhotoFromDataUrl(
      chatId,
      message.adjunto_url,
      `📎 Adjunto de <b>${escapeHtml(userName)}</b> • <code>${escapeHtml(ticket.ticket_id)}</code>`
    );
  }

  return res.ok;
}

/**
 * Envía una respuesta del Admin directamente al chat de Telegram del usuario (si abrió el bot).
 */
export async function sendSupportReplyToTelegramUser(
  userChatId: string,
  ticketId: string,
  adminName: string,
  replyText: string
): Promise<boolean> {
  if (!userChatId) return false;
  const res = await telegramApi("sendMessage", {
    chat_id: userChatId,
    text: [
      `💬 <b>Soporte Vekto Drive (${escapeHtml(adminName)})</b>`,
      `🎫 <code>${escapeHtml(ticketId)}</code>`,
      ``,
      `${escapeHtml(replyText)}`,
      ``,
      `<i>Puedes responder aquí mismo o desde el Chat de Soporte en la App.</i>`,
    ].join("\n"),
    parse_mode: "HTML",
  });
  return res.ok;
}

/**
 * Notifica al Admin en Telegram cuando un conductor sube su Récord de Policía (plazo 5 días hábiles)
 * con foto real + botones de Aprobar / Rechazar en 1 clic.
 */
export async function notifyPoliceRecordUploadedTelegram(driver: Driver): Promise<boolean> {
  const { token } = getTelegramConfig();
  const chatId = await resolveAdminChatId();
  if (!token || !chatId) return false;

  const text = [
    `🛡️ <b>RÉCORD DE POLICÍA SUBIDO — REQUIERE APROBACIÓN</b>`,
    ``,
    `👤 <b>Conductor:</b> ${escapeHtml(driver.nombre_completo)}`,
    `📱 <b>Celular:</b> <code>${escapeHtml(driver.telefono_ni)}</code>`,
    `📍 <b>Ciudad:</b> ${escapeHtml(driver.ciudad_id)}`,
    `📅 <b>Emisión declarada:</b> ${escapeHtml(driver.record_policia_emision || "No indicada")}`,
    `⏳ <b>Límite 5 días hábiles:</b> ${escapeHtml(driver.record_policia_limite?.slice(0, 10) || "Pendiente")}`,
    `🆔 <b>ID:</b> <code>${escapeHtml(driver.conductor_id)}</code>`,
  ].join("\n");

  const res = await telegramApi("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [
          { text: "✅ Aprobar Récord (Habilitar)", callback_data: `rec:approve:${driver.conductor_id}` },
          { text: "❌ Rechazar", callback_data: `rec:reject:${driver.conductor_id}` },
        ],
        [{ text: "🌐 Abrir Panel Admin", url: ADMIN_PANEL_URL }],
      ],
    },
  });

  if (driver.record_policia_url && (driver.record_policia_url.startsWith("data:image/") || driver.record_policia_url.startsWith("http"))) {
    await sendTelegramPhotoFromDataUrl(
      chatId,
      driver.record_policia_url,
      `🛡️ Récord de Policía — <b>${escapeHtml(driver.nombre_completo)}</b> (<code>${escapeHtml(driver.conductor_id)}</code>)`
    );
  }

  return res.ok;
}
