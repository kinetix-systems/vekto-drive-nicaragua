import { after, NextRequest, NextResponse } from "next/server";
import {
  createInitialSandboxState,
  executeVektoAction,
  stateToSheetsBackupBundle,
  VEKTO_GOOGLE_SHEET_ID,
  VEKTO_GOOGLE_SHEET_URL,
  type Driver,
  type Passenger,
  type SandboxDatabaseState,
  type SupportChatMessage,
  type SupportTicket,
  type Vehicle,
} from "@vekto/shared";
import { cloudReadJson, cloudWriteJson, getActiveStorageEngine } from "@/lib/cloudStore";
import {
  isTelegramConfigured,
  notifyNewDriverTelegram,
  notifyNewPassengerTelegram,
  notifyPoliceRecordUploadedTelegram,
  notifySupportMessageTelegram,
  sendSupportReplyToTelegramUser,
} from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BLOB_PATH = "vekto-drive-live-db-v2.json";

// Cola de serialización por instancia + caché en memoria solo para getAppConfig
let writeQueue: Promise<unknown> = Promise.resolve();
let lastAutoBackupTs = 0;
let cachedCloudState: SandboxDatabaseState | null = null;
let cachedCloudAt = 0;
const READ_CACHE_TTL_MS = 10000;

// Solo cacheamos getAppConfig (configuración semi-estática) para eliminar al 100%
// la intermitencia entre instancias serverless de Vercel en viajes y radar en vivo.
const STATIC_CACHED_ACTIONS = new Set(["getAppConfig"]);
const DIRECT_FRESH_READ_ACTIONS = new Set([
  "getDriverLiveBundle",
  "getPassengerLiveBundle",
  "getDriverStatus",
  "getAvailableRidesForDriver",
  "getDriverPendingOffers",
  "getRideDetail",
  "getPublicTracking",
  "getRideHistory",
  "getTripMessages",
  "getSupportTickets",
  "getSupportMessages",
  "getWalletSummary",
  "getDashboardSnapshot",
  "getDriverApprovalQueue",
  "getCouponsAndLogs",
  "getUsersDirectory",
  "adminGetNotifications",
]);

async function readCloudState(preferCache = false): Promise<SandboxDatabaseState> {
  if (preferCache && cachedCloudState && Date.now() - cachedCloudAt < READ_CACHE_TTL_MS) {
    return cachedCloudState;
  }
  const existing = await cloudReadJson<SandboxDatabaseState>(BLOB_PATH);
  if (existing && Array.isArray(existing.conductores)) {
    cachedCloudState = existing;
    cachedCloudAt = Date.now();
    return existing;
  }
  if (cachedCloudState) {
    return cachedCloudState;
  }
  const initial = createInitialSandboxState();
  try {
    await writeCloudState(initial);
  } catch {
    cachedCloudState = initial;
    cachedCloudAt = Date.now();
  }
  return initial;
}

async function writeCloudState(state: SandboxDatabaseState): Promise<void> {
  cachedCloudState = state;
  cachedCloudAt = Date.now();
  await cloudWriteJson(BLOB_PATH, state);
}

const REALTIME_SHEETS_SYNC_ACTIONS = new Set([
  "authPassenger",
  "registerPassenger",
  "updatePassengerProfile",
  "submitDriverApplication",
  "registerDriver",
  "uploadDriverPoliceRecord",
  "adminCreatePassenger",
  "adminCreateDriver",
  "adminResetUserPassword",
  "adminUpdatePassenger",
  "adminUpdateDriverAndVehicle",
  "adminToggleBlockUser",
  "adminDeleteUser",
  "adminUpdateWalletMovement",
  "adminDeleteWalletMovement",
  "adminDeleteCoupon",
  "upsertCoupon",
  "creditBonusOneClick",
  "approveDriverOneClick",
  "requestDriverCorrectionOneClick",
  "rejectDriverOneClick",
  "manageDriverStatusOneClick",
  "createRide",
  "acceptOffer",
  "updateRideStatus",
  "cancelRide",
  "triggerSOSAlert",
  "openSupportTicket",
  "resolveSupportTicket",
  "submitRechargeRequest",
  "approveRechargeOneClick",
  "rejectRechargeOneClick",
  "upsertCityConfig",
  "toggleLaunchMode",
  "updateGlobalConfig",
]);

async function pushToGoogleSheetsWebhook(state: SandboxDatabaseState): Promise<boolean> {
  const webhookUrl = process.env.GOOGLE_SHEETS_BACKUP_WEBHOOK_URL;
  if (!webhookUrl) return false;
  try {
    const bundle = stateToSheetsBackupBundle(
      state,
      process.env.GOOGLE_SHEETS_BACKUP_ID || VEKTO_GOOGLE_SHEET_ID
    );
    const res = await fetch(webhookUrl, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "syncCloudBackup",
        secret: process.env.VEKTO_BACKUP_SECRET || "",
        bundle,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Guarda una copia histórica en Private Vercel Blob (backups/...) y, si existe
 * GOOGLE_SHEETS_BACKUP_WEBHOOK_URL, empuja las pestañas al Google Sheet de respaldo.
 */
async function performCloudBackup(
  state: SandboxDatabaseState,
  reason: "MANUAL_1CLIC" | "AUTO_CHECKPOINT"
): Promise<{
  blob_backup_path: string | null;
  sheets_webhook_synced: boolean;
  spreadsheet_url: string;
}> {
  const nowSlug = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  let blobBackupPath: string | null = null;

  try {
    blobBackupPath = `backups/vekto-snapshot-${nowSlug}-${reason.toLowerCase()}.json`;
    await cloudWriteJson(blobBackupPath, state);
  } catch {
    blobBackupPath = null;
  }

  const sheetsWebhookSynced = await pushToGoogleSheetsWebhook(state);

  return {
    blob_backup_path: blobBackupPath,
    sheets_webhook_synced: sheetsWebhookSynced,
    spreadsheet_url: VEKTO_GOOGLE_SHEET_URL,
  };
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    data: {
      status: "ONLINE",
      engine: getActiveStorageEngine(),
      backup_sheet_id: process.env.GOOGLE_SHEETS_BACKUP_ID || VEKTO_GOOGLE_SHEET_ID,
      backup_sheet_url: VEKTO_GOOGLE_SHEET_URL,
      sheets_webhook_active: Boolean(process.env.GOOGLE_SHEETS_BACKUP_WEBHOOK_URL),
      telegram_bot_active: isTelegramConfigured(),
      timezone: "America/Managua",
    },
    timestamp: new Date().toISOString(),
  });
}

export async function POST(req: NextRequest) {
  let body: { action?: string; payload?: Record<string, unknown>; token?: string } = {};
  try {
    body = (await req.json()) as {
      action?: string;
      payload?: Record<string, unknown>;
      token?: string;
    };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Cuerpo JSON inválido.", timestamp: new Date().toISOString() },
      { status: 400 }
    );
  }

  const action = String(body.action || "").trim();
  const payload = body.payload || {};
  const token = String(body.token || "");

  if (!action) {
    return NextResponse.json(
      { ok: false, error: "Falta parámetro action.", timestamp: new Date().toISOString() },
      { status: 400 }
    );
  }

  // Lectura rápida: caché 10s solo para getAppConfig; lectura FRESCA directa para bundles en vivo (0 intermitencia)
  if (STATIC_CACHED_ACTIONS.has(action) || DIRECT_FRESH_READ_ACTIONS.has(action)) {
    try {
      const state = await readCloudState(STATIC_CACHED_ACTIONS.has(action));
      const { data } = executeVektoAction(state, action, payload, token);
      return NextResponse.json(
        { ok: true, data, timestamp: new Date().toISOString() },
        { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } }
      );
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          error: err instanceof Error ? err.message : "Error consultando Vekto Cloud API.",
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }
  }

  // Serializar operaciones de escritura para consistencia estricta
  const task = writeQueue.then(async () => {
    const state = await readCloudState(false);
    const prevPassengerCount = state.pasajeros.length;
    const { data, mutated } = executeVektoAction(state, action, payload, token);

    if (mutated) {
      state.state_version = (state.state_version || 1) + 1;
      await writeCloudState(state);
    }

    // Notificaciones inmediatas a Telegram cuando se registra un nuevo Pasajero o Conductor
    if (isTelegramConfigured()) {
      if (action === "authPassenger" && state.pasajeros.length > prevPassengerCount) {
        const newPax = (data as { pasajero?: Passenger })?.pasajero;
        if (newPax) {
          after(async () => {
            await notifyNewPassengerTelegram(newPax);
          });
        }
      } else if (action === "submitDriverApplication" || action === "registerDriver") {
        const reg = data as { conductor?: Driver; vehiculo?: Vehicle };
        const newDriver = reg?.conductor;
        const newVehicle = reg?.vehiculo || null;
        if (newDriver) {
          after(async () => {
            await notifyNewDriverTelegram(newDriver, newVehicle);
          });
        }
      } else if (action === "uploadDriverPoliceRecord") {
        const updatedDrv = data as Driver;
        if (updatedDrv?.conductor_id) {
          after(async () => {
            await notifyPoliceRecordUploadedTelegram(updatedDrv);
          });
        }
      } else if (action === "createSupportTicket") {
        const res = data as { ticket?: SupportTicket; primer_mensaje?: SupportChatMessage | null };
        if (res?.ticket && res?.primer_mensaje) {
          const pax = state.pasajeros.find((p) => p.pasajero_id === res.ticket?.usuario_id);
          const drv = state.conductores.find((c) => c.conductor_id === res.ticket?.usuario_id);
          const userName = pax
            ? `${pax.nombre} ${pax.apellido}`
            : drv
            ? drv.nombre_completo
            : res.ticket.usuario_id;
          const userPhone = pax?.telefono_ni || drv?.telefono_ni || "";
          const tktCopy = structuredClone(res.ticket);
          const msgCopy = structuredClone(res.primer_mensaje);
          after(async () => {
            await notifySupportMessageTelegram({
              ticket: tktCopy,
              message: msgCopy,
              userName,
              userPhone,
              source: "APP",
            });
          });
        }
      } else if (action === "sendSupportMessage") {
        const sentMsg = data as SupportChatMessage;
        const ticket = state.alertas_soporte.find((t) => t.ticket_id === sentMsg?.ticket_id);
        if (sentMsg && ticket) {
          if (sentMsg.remitente === "USUARIO") {
            const pax = state.pasajeros.find((p) => p.pasajero_id === ticket.usuario_id);
            const drv = state.conductores.find((c) => c.conductor_id === ticket.usuario_id);
            const userName = pax
              ? `${pax.nombre} ${pax.apellido}`
              : drv
              ? drv.nombre_completo
              : ticket.usuario_id;
            const userPhone = pax?.telefono_ni || drv?.telefono_ni || "";
            const tktCopy = structuredClone(ticket);
            const msgCopy = structuredClone(sentMsg);
            after(async () => {
              await notifySupportMessageTelegram({
                ticket: tktCopy,
                message: msgCopy,
                userName,
                userPhone,
                source: "APP",
              });
            });
          } else if (sentMsg.remitente === "ADMIN") {
            // Si el usuario tiene chat vinculado en Telegram, reenviarle la respuesta del Admin
            const links = state.telegram_support_links || {};
            const matchedChatId = Object.keys(links).find(
              (cid) => links[cid]?.usuario_id === ticket.usuario_id
            );
            if (matchedChatId) {
              const adminName = sentMsg.admin_nombre || "Soporte Vekto";
              const msgText = sentMsg.mensaje;
              const tktId = ticket.ticket_id;
              after(async () => {
                await sendSupportReplyToTelegramUser(matchedChatId, tktId, adminName, msgText);
              });
            }
          }
        }
      }
    }

    // Respaldo inmediato en 1 clic hacia Blob Snapshots + Google Sheets webhook
    if (action === "backupSpreadsheetToDrive") {
      const backupMeta = await performCloudBackup(state, "MANUAL_1CLIC");
      lastAutoBackupTs = Date.now();
      return {
        ...(data as Record<string, unknown>),
        ...backupMeta,
      };
    }

    // Sincronización en tiempo real hacia Google Sheets en eventos clave (sin retrasar la respuesta)
    if (mutated && REALTIME_SHEETS_SYNC_ACTIONS.has(action) && process.env.GOOGLE_SHEETS_BACKUP_WEBHOOK_URL) {
      const snapshotCopy = structuredClone(state);
      after(async () => {
        await pushToGoogleSheetsWebhook(snapshotCopy);
      });
    }

    // Checkpoint automático de seguridad en Vercel Blob cada 15 minutos cuando hay mutaciones
    if (mutated && Date.now() - lastAutoBackupTs > 15 * 60 * 1000) {
      lastAutoBackupTs = Date.now();
      const snapshotCopy = structuredClone(state);
      after(async () => {
        await performCloudBackup(snapshotCopy, "AUTO_CHECKPOINT");
      });
    }

    return data;
  });

  writeQueue = task.catch(() => {});

  try {
    const data = await task;
    return NextResponse.json(
      {
        ok: true,
        data,
        timestamp: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Error interno en Vekto Cloud API.",
        timestamp: new Date().toISOString(),
      },
      { status: 400 }
    );
  }
}
