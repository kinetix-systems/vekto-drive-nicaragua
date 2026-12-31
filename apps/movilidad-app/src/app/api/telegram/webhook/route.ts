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
  resolveAdminChatId,
  sendTelegramPhotoFromDataUrl,
  telegramApi,
} from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BLOB_PATH = "vekto-drive-live-db-v2.json";

async function readLiveState(): Promise<SandboxDatabaseState> {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const result = await get(BLOB_PATH, { access: "private" });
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
    }

    return NextResponse.json({ ok: true });
  }

  // ==================== 2. COMANDOS DE TEXTO EN TELEGRAM (/start, /pendientes, /resumen) ====================
  if (update.message?.text && update.message.chat?.id) {
    const chatId = String(update.message.chat.id);
    const cmd = update.message.text.trim().toLowerCase();

    if (cmd.startsWith("/start") || cmd.startsWith("/id")) {
      let existingAdmin = await resolveAdminChatId();
      let justBound = false;
      if (!existingAdmin) {
        await bindAdminChatId(chatId);
        existingAdmin = chatId;
        justBound = true;
      }
      const authorized = await isAuthorizedAdminChat(chatId);
      await telegramApi("sendMessage", {
        chat_id: chatId,
        text: [
          `⚡ <b>VEKTO DRIVE NICARAGUA — CENTRO DE ALERTAS ACTIVO</b>`,
          ``,
          justBound
            ? `🎉 <b>¡Bot vinculado automáticamente a tu cuenta de Administrador!</b>`
            : authorized
            ? `✅ <b>Administrador autorizado</b>. Recibirás alertas en vivo de cada nuevo Pasajero y Conductor.`
            : `ℹ️ Este bot ya está vinculado a otro administrador. Tu Chat ID: <code>${chatId}</code>`,
          ``,
          `<b>Comandos rápidos:</b>`,
          `• /pendientes — Revisar, aprobar o rechazar conductores (SLA 48h)`,
          `• /resumen — Ver estado en vivo de Granada y toda Nicaragua`,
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

    if (!(await isAuthorizedAdminChat(chatId))) {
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
