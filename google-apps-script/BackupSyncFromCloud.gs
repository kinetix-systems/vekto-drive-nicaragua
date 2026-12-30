/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — RESPALDO AUTOMÁTICO VERCEL BLOB CLOUD -> GOOGLE SHEETS
 * ============================================================================
 * Archivo: BackupSyncFromCloud.gs
 * Spreadsheet destino: Vekto Drive Nicaragua — Base de Datos Piloto
 * ID: 1A0LlHMWMaSnepJ7o4Zbobt5uSA_IfhrQlpYUdyMm9ms
 *
 * CÓMO ACTIVAR EL RESPALDO AUTOMÁTICO 24/7 EN 1 MINUTO:
 * 1. Abre tu Google Sheet -> Extensiones -> Apps Script.
 * 2. Pega este archivo y guarda.
 * 3. Ejecuta la función `instalarRespaldoAutomaticoCloud()` (autoriza permisos).
 *    -> Desde ese momento, Google Sheets jalará automáticamente un respaldo
 *       completo de Vercel Blob Cloud CADA HORA (24/7).
 * 4. (Opcional para sincronización en 1 clic desde /admin):
 *    Implementar -> Nueva implementación -> Aplicación web -> Acceso: Cualquier usuario.
 *    Copia la URL generada y agrégala en Vercel como `GOOGLE_SHEETS_BACKUP_WEBHOOK_URL`.
 */

var VEKTO_CLOUD_CONFIG = {
  SPREADSHEET_ID: "1A0LlHMWMaSnepJ7o4Zbobt5uSA_IfhrQlpYUdyMm9ms",
  CLOUD_API_URL: "https://vekto-drive-app.vercel.app/api/vekto",
  ADMIN_EMAIL: "admin@vektodrive.ni",
  ADMIN_PASSWORD: "VektoAdmin2026!",
};

/**
 * Instala un trigger horario automático que respalda Vercel Blob Cloud en este Sheet.
 */
function instalarRespaldoAutomaticoCloud() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "sincronizarRespaldoDesdeVercelCloud") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger("sincronizarRespaldoDesdeVercelCloud")
    .timeBased()
    .everyHours(1)
    .create();

  // Ejecutar inmediatamente la primera sincronización
  return sincronizarRespaldoDesdeVercelCloud();
}

/**
 * Jala el estado vivo completo desde Vercel Blob Cloud y actualiza todas las pestañas.
 */
function sincronizarRespaldoDesdeVercelCloud() {
  var loginRes = UrlFetchApp.fetch(VEKTO_CLOUD_CONFIG.CLOUD_API_URL, {
    method: "post",
    contentType: "application/json",
    muteHttpExceptions: true,
    payload: JSON.stringify({
      action: "loginAdmin",
      payload: {
        email: VEKTO_CLOUD_CONFIG.ADMIN_EMAIL,
        password: VEKTO_CLOUD_CONFIG.ADMIN_PASSWORD,
      },
    }),
  });
  var loginJson = JSON.parse(loginRes.getContentText());
  if (!loginJson.ok || !loginJson.data || !loginJson.data.token) {
    throw new Error("No se pudo autenticar contra Vekto Cloud: " + loginRes.getContentText());
  }

  var bundleRes = UrlFetchApp.fetch(VEKTO_CLOUD_CONFIG.CLOUD_API_URL, {
    method: "post",
    contentType: "application/json",
    muteHttpExceptions: true,
    payload: JSON.stringify({
      action: "getSheetsBackupBundle",
      token: loginJson.data.token,
      payload: {
        spreadsheet_id: VEKTO_CLOUD_CONFIG.SPREADSHEET_ID,
      },
    }),
  });
  var bundleJson = JSON.parse(bundleRes.getContentText());
  if (!bundleJson.ok || !bundleJson.data || !bundleJson.data.tabs) {
    throw new Error("Error descargando respaldo Cloud: " + bundleRes.getContentText());
  }

  return aplicarRespaldoEnSpreadsheet(bundleJson.data);
}

/**
 * Webhook receptor para respaldos instantáneos disparados desde /admin (1 clic).
 */
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents || "{}");
    if (body.action === "syncCloudBackup" && body.bundle && body.bundle.tabs) {
      var res = aplicarRespaldoEnSpreadsheet(body.bundle);
      return ContentService.createTextOutput(
        JSON.stringify({ ok: true, data: res })
      ).setMimeType(ContentService.MimeType.JSON);
    }
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: "Acción no soportada" })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Escribe de forma atómica (con LockService) todas las pestañas en el Google Sheet.
 */
function aplicarRespaldoEnSpreadsheet(bundle) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = SpreadsheetApp.openById(VEKTO_CLOUD_CONFIG.SPREADSHEET_ID);
    ss.setSpreadsheetTimeZone("America/Managua");
    var updated = 0;

    bundle.tabs.forEach(function (tab) {
      var sheet = ss.getSheetByName(tab.name);
      if (!sheet) {
        sheet = ss.insertSheet(tab.name);
      }
      if (tab.tabColor) {
        sheet.setTabColor(tab.tabColor);
      }
      sheet.clearContents();
      if (tab.rows && tab.rows.length > 0) {
        var numRows = tab.rows.length;
        var numCols = tab.rows[0].length;
        sheet.getRange(1, 1, numRows, numCols).setValues(tab.rows);
        sheet
          .getRange(1, 1, 1, numCols)
          .setBackground("#0B1120")
          .setFontColor("#B4F000")
          .setFontWeight("bold");
        sheet.setFrozenRows(1);
      }
      updated++;
    });

    Logger.log("Respaldo Cloud -> Google Sheets completado: " + updated + " pestañas.");
    return { pestanas_actualizadas: updated, generado_en: bundle.generado_en };
  } finally {
    lock.releaseLock();
  }
}
