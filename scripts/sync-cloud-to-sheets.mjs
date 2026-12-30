/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — GENERADOR / SINCRONIZADOR VERCEL BLOB CLOUD -> SHEETS
 * ============================================================================
 * Uso:
 *   node scripts/sync-cloud-to-sheets.mjs --prepare <outDir>
 *     Descarga el estado EN VIVO desde Vercel Blob Cloud (/api/vekto) y genera
 *     batch.json + tabs.json + summary.json listos para aplicar con `gsheets`.
 */

import fs from "node:fs";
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

async function fetchLiveCloudBundle() {
  console.log(`☁️  Conectando con Vercel Blob Cloud: ${CLOUD_API_URL}`);
  const loginRes = await fetch(CLOUD_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "loginAdmin",
      payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    }),
  });
  const loginJson = await loginRes.json();
  if (!loginJson.ok || !loginJson.data?.token) {
    throw new Error(loginJson.error || "Fallo loginAdmin en Cloud");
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
  if (!bundleJson.ok || !bundleJson.data?.tabs) {
    throw new Error(bundleJson.error || "No se pudo obtener getSheetsBackupBundle");
  }
  console.log(
    `✅ Snapshot EN VIVO descargado de Vercel Blob Cloud (${bundleJson.data.total_pestanas} pestañas)`
  );
  return bundleJson.data;
}

function buildFormatRequests(tabs, sheetIdMap) {
  const requests = [];
  for (const tab of tabs) {
    const sid = sheetIdMap.get(tab.name);
    if (sid === undefined) continue;
    const cols = tab.rows[0]?.length || 10;
    const hex = tab.tabColor.replace("#", "");
    const r = parseInt(hex.slice(0, 2), 16) / 255;
    const g = parseInt(hex.slice(2, 4), 16) / 255;
    const b = parseInt(hex.slice(4, 6), 16) / 255;

    requests.push({
      updateSheetProperties: {
        properties: {
          sheetId: sid,
          tabColorStyle: { rgbColor: { red: r, green: g, blue: b } },
          gridProperties: { frozenRowCount: 1 },
        },
        fields: "tabColorStyle,gridProperties.frozenRowCount",
      },
    });
    requests.push({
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
        fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)",
      },
    });
    requests.push({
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
  return { requests };
}

async function main() {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf("--prepare");
  const outDir = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : ".vekto-sheets-sync";

  const formatIdx = args.indexOf("--build-format");
  if (formatIdx >= 0) {
    const sheetsJsonPath = args[formatIdx + 1];
    const bundlePath = path.join(outDir, "bundle.json");
    const bundle = JSON.parse(fs.readFileSync(bundlePath, "utf8"));
    const sheetsRaw = JSON.parse(
      fs.readFileSync(sheetsJsonPath, "utf8").replace(/^\uFEFF/, "")
    );
    const list = Array.isArray(sheetsRaw) ? sheetsRaw : sheetsRaw.sheets || [];
    const idMap = new Map();
    for (const s of list) {
      const title = s.title ?? s.Title ?? s.name ?? "";
      const sid = s.sheetId ?? s.sheet_id ?? s.id ?? s.ID;
      if (title && sid !== undefined) idMap.set(title, Number(sid));
    }
    const formatReq = buildFormatRequests(bundle.tabs, idMap);
    fs.writeFileSync(
      path.join(outDir, "format.json"),
      JSON.stringify(formatReq, null, 2),
      "utf8"
    );
    console.log(`🎨 format.json generado para ${idMap.size} pestañas.`);
    return;
  }

  fs.mkdirSync(outDir, { recursive: true });
  let bundle;
  try {
    bundle = await fetchLiveCloudBundle();
  } catch (err) {
    console.warn(`⚠️  Usando estado inicial local (${err.message})`);
    bundle = stateToSheetsBackupBundle(createInitialSandboxState(), SPREADSHEET_ID);
  }

  const batchOps = [];
  for (const tab of bundle.tabs) {
    if (tab.rows.length > 0) {
      batchOps.push({
        op: "write",
        range: `${tab.name}!A1`,
        data: tab.rows,
      });
    }
  }

  fs.writeFileSync(path.join(outDir, "bundle.json"), JSON.stringify(bundle, null, 2), "utf8");
  fs.writeFileSync(path.join(outDir, "batch.json"), JSON.stringify(batchOps, null, 2), "utf8");
  fs.writeFileSync(
    path.join(outDir, "tabs.txt"),
    bundle.tabs.map((t) => t.name).join("\n"),
    "utf8"
  );

  console.log(`📦 Archivos de respaldo listos en ${outDir} (${bundle.tabs.length} pestañas)`);
  for (const [name, count] of Object.entries(bundle.resumen_filas)) {
    console.log(`   - ${name}: ${count} filas`);
  }
}

main().catch((err) => {
  console.error("❌ Error:", err);
  process.exit(1);
});
