/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — SINCRONIZADOR DIRECTO VERCEL BLOB CLOUD -> GOOGLE SHEETS
 * ============================================================================
 * Uso: npm run backup:sheets
 * - Descarga el estado vivo real desde Vercel Blob Cloud (/api/vekto)
 * - Crea y formatea las 17 pestañas (16 operativas + Admins_Logs) en el Google Sheet
 * - Escribe todos los registros en bloque mediante `gsheets mutate batch`
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createInitialSandboxState,
  stateToSheetsBackupBundle,
  VEKTO_GOOGLE_SHEET_ID,
} from "../packages/shared/dist/index.js";

const CLOUD_API_URL =
  process.env.VEKTO_CLOUD_API_URL || "https://vekto-drive-app.vercel.app/api/vekto";
const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_BACKUP_ID || VEKTO_GOOGLE_SHEET_ID;
const ADMIN_EMAIL = process.env.VEKTO_ADMIN_EMAIL || "admin@vektodrive.ni";
const ADMIN_PASSWORD = process.env.VEKTO_ADMIN_PASSWORD || "VektoAdmin2026!";

function runGsheets(args) {
  const out = execFileSync("gsheets", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return out.trim();
}

async function fetchLiveCloudBundle() {
  console.log(`☁️  Conectando con Vercel Blob Cloud: ${CLOUD_API_URL}`);
  try {
    const loginRes = await fetch(CLOUD_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "adminLogin",
        payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
      }),
    });
    const loginJson = await loginRes.json();
    if (!loginJson.ok || !loginJson.data?.token) {
      throw new Error(loginJson.error || "Fallo login admin en Cloud");
    }

    const bundleRes = await fetch(CLOUD_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "getSheetsBackupBundle",
        token: loginJson.data.token,
        payload: { spreadsheet_id: SPREADSHEET_ID },
      }),
    });
    const bundleJson = await bundleRes.json();
    if (bundleJson.ok && bundleJson.data?.tabs) {
      console.log(
        `✅ Snapshot EN VIVO descargado de Vercel Blob Cloud (${bundleJson.data.total_pestanas} pestañas)`
      );
      return bundleJson.data;
    }
    throw new Error(bundleJson.error || "getSheetsBackupBundle no disponible aún");
  } catch (err) {
    console.warn(`⚠️  Fallback a semilla local (${err.message})`);
    return stateToSheetsBackupBundle(createInitialSandboxState(), SPREADSHEET_ID);
  }
}

async function main() {
  const bundle = await fetchLiveCloudBundle();

  // 1. Ajustar zona horaria de Nicaragua
  try {
    runGsheets([
      "mutate",
      "change-settings",
      SPREADSHEET_ID,
      "--locale",
      "es_NI",
      "--timezone",
      "America/Managua",
    ]);
  } catch {
    // Some locales fall back to es_MX
    try {
      runGsheets([
        "mutate",
        "change-settings",
        SPREADSHEET_ID,
        "--timezone",
        "America/Managua",
      ]);
    } catch {
      // non-fatal
    }
  }

  // 2. Leer pestañas existentes
  const rawList = runGsheets(["readonly", "list-sheets", SPREADSHEET_ID, "--json"]);
  let existingSheets = [];
  try {
    const parsed = JSON.parse(rawList);
    existingSheets = Array.isArray(parsed) ? parsed : parsed.sheets || [];
  } catch {
    existingSheets = [];
  }

  const getTitle = (s) => s.title ?? s.Title ?? s.name ?? "";
  const getId = (s) => s.sheetId ?? s.sheet_id ?? s.id ?? s.ID ?? 0;

  // Renombrar hoja inicial predeterminada ("Sheet1" / "Sheet 1" / "Hoja 1") a la primera pestaña
  const firstTabName = bundle.tabs[0].name;
  const hasFirstTab = existingSheets.some((s) => getTitle(s) === firstTabName);
  if (!hasFirstTab && existingSheets.length === 1) {
    const defaultSheetId = String(getId(existingSheets[0]));
    console.log(`🔄 Renombrando hoja inicial (${getTitle(existingSheets[0])}) -> ${firstTabName}`);
    runGsheets([
      "mutate",
      "rename-sheet",
      SPREADSHEET_ID,
      "--sheet-id",
      defaultSheetId,
      "--title",
      firstTabName,
    ]);
    existingSheets[0] = { title: firstTabName, sheetId: Number(defaultSheetId) };
  }

  // 3. Crear pestañas faltantes
  const existingTitles = new Set(existingSheets.map(getTitle));
  for (const tab of bundle.tabs) {
    if (!existingTitles.has(tab.name)) {
      console.log(`➕ Creando pestaña: ${tab.name}`);
      runGsheets(["mutate", "add-sheet", SPREADSHEET_ID, "--title", tab.name]);
    }
  }

  // Refrescar IDs reales de pestañas para formatear encabezados
  const updatedListRaw = runGsheets(["readonly", "list-sheets", SPREADSHEET_ID, "--json"]);
  const updatedParsed = JSON.parse(updatedListRaw);
  const sheetList = Array.isArray(updatedParsed) ? updatedParsed : updatedParsed.sheets || [];
  const sheetIdMap = new Map();
  for (const s of sheetList) {
    sheetIdMap.set(getTitle(s), Number(getId(s)));
  }

  // 4. Escribir todas las pestañas en un solo lote (clear + write por pestaña)
  const batchOps = [];
  for (const tab of bundle.tabs) {
    batchOps.push({ op: "clear", range: `${tab.name}!A1:AZ2000` });
    if (tab.rows.length > 0) {
      batchOps.push({
        op: "write",
        range: `${tab.name}!A1`,
        data: tab.rows,
      });
    }
  }

  const tmpBatchFile = path.join(os.tmpdir(), `vekto-sheets-batch-${Date.now()}.json`);
  fs.writeFileSync(tmpBatchFile, JSON.stringify(batchOps, null, 2), "utf8");
  try {
    console.log(`📤 Sincronizando ${bundle.tabs.length} pestañas en lote hacia Google Sheets...`);
    runGsheets(["mutate", "batch", SPREADSHEET_ID, "-f", tmpBatchFile]);
  } finally {
    fs.unlinkSync(tmpBatchFile);
  }

  // 5. Aplicar formato corporativo Vekto Drive (#0B1120 fondo + #B4F000 texto bold + fila 1 congelada + colores de pestaña)
  const rawRequests = [];
  for (const tab of bundle.tabs) {
    const sid = sheetIdMap.get(tab.name);
    if (sid === undefined) continue;
    const cols = tab.rows[0]?.length || 10;

    // Convertir color hex de pestaña a RGB 0..1
    const hex = tab.tabColor.replace("#", "");
    const r = parseInt(hex.slice(0, 2), 16) / 255;
    const g = parseInt(hex.slice(2, 4), 16) / 255;
    const b = parseInt(hex.slice(4, 6), 16) / 255;

    rawRequests.push({
      updateSheetProperties: {
        properties: {
          sheetId: sid,
          tabColorStyle: { rgbColor: { red: r, green: g, blue: b } },
          gridProperties: { frozenRowCount: 1 },
        },
        fields: "tabColorStyle,gridProperties.frozenRowCount",
      },
    });

    rawRequests.push({
      repeatCell: {
        range: {
          sheetId: sid,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: cols,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 11 / 255, green: 17 / 255, blue: 32 / 255 },
            horizontalAlignment: "CENTER",
            textFormat: {
              foregroundColor: { red: 180 / 255, green: 240 / 255, blue: 0 },
              bold: true,
              fontSize: 10,
            },
          },
        },
        fields:
          "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)",
      },
    });

    rawRequests.push({
      autoResizeDimensions: {
        dimensions: {
          sheetId: sid,
          dimension: "COLUMNS",
          startIndex: 0,
          endIndex: cols,
        },
      },
    });
  }

  const tmpFormatFile = path.join(os.tmpdir(), `vekto-sheets-format-${Date.now()}.json`);
  fs.writeFileSync(tmpFormatFile, JSON.stringify({ requests: rawRequests }, null, 2), "utf8");
  try {
    console.log("🎨 Aplicando estilo Vekto Drive (#0B1120 / #B4F000), filas congeladas y auto-ancho...");
    runGsheets(["mutate", "raw-batch", SPREADSHEET_ID, "-f", tmpFormatFile]);
  } finally {
    fs.unlinkSync(tmpFormatFile);
  }

  console.log("\n🎉 RESPALDO VERCEL BLOB CLOUD -> GOOGLE SHEETS COMPLETADO CON ÉXITO!");
  console.log(`🔗 Enlace directo: https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit`);
  console.log(`📊 Pestañas sincronizadas (${bundle.tabs.length}):`);
  for (const [name, count] of Object.entries(bundle.resumen_filas)) {
    console.log(`   - ${name}: ${count} filas`);
  }
}

main().catch((err) => {
  console.error("❌ Error en respaldo Cloud -> Sheets:", err);
  process.exit(1);
});
