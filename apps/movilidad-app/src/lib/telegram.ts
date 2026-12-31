// ============================================================================
// VEKTO DRIVE NICARAGUA — MOTOR DE NOTIFICACIONES Y APROBACIÓN VÍA TELEGRAM
// Envía alertas en tiempo real al bot del Admin y permite revisar/aprobar/rechazar
// ============================================================================

import type { Driver, Passenger, Vehicle } from "@vekto/shared";

const ADMIN_PANEL_URL = "https://vekto-drive-app.vercel.app/admin";
const GOOGLE_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1A0LlHMWMaSnepJ7o4Zbobt5uSA_IfhrQlpYUdyMm9ms/edit";

export function isTelegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_ADMIN_CHAT_ID);
}

export function getTelegramConfig() {
  return {
    token: (process.env.TELEGRAM_BOT_TOKEN || "").trim(),
    chatId: (process.env.TELEGRAM_ADMIN_CHAT_ID || "").trim(),
  };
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
  const { token, chatId } = getTelegramConfig();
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
  const { token, chatId } = getTelegramConfig();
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
