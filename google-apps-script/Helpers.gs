/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — HELPERS Y UTILIDADES COMPARTIDAS (Helpers.gs)
 * ============================================================================
 * Provee acceso unificado a Google Sheets, Google Drive, LockService,
 * criptografía SHA-256/HMAC, validadores de Nicaragua y cálculo de tarifas.
 */

const SHEETS = {
  CONFIG_GLOBAL: "Config_Global_Personalizacion",
  PLANTILLAS: "Plantillas_y_Textos",
  REQUISITOS_DOC: "Requisitos_Documentales_Config",
  CUENTAS_BANCARIAS: "Cuentas_Bancarias_Recarga",
  CIUDADES: "Config_Ciudades",
  PASAJEROS: "Pasajeros",
  CONDUCTORES: "Conductores",
  VEHICULOS: "Vehiculos",
  VIAJES: "Viajes",
  OFERTAS: "Ofertas_Subasta",
  CHAT_VIAJES: "Chat_Viajes",
  CHAT_SOPORTE: "Chat_Soporte",
  ALERTAS_SOPORTE: "Alertas_SOS_Soporte",
  BILLETERA: "Billetera_Movimientos",
  CALIFICACIONES: "Calificaciones",
  CUPONES: "Cupones_Referidos",
  ADMINS_LOGS: "Admins_Logs",
  ADMINS_USUARIOS: "Admins_Usuarios",
  RESUMEN_KPIS: "Resumen_Diario_KPIs"
};

const PROP_KEYS = {
  SPREADSHEET_ID: "VEKTO_SPREADSHEET_ID",
  ROOT_FOLDER_ID: "VEKTO_DRIVE_ROOT_ID",
  CONDUCTORES_FOLDER_ID: "VEKTO_DRIVE_CONDUCTORES_ID",
  SOPORTE_FOLDER_ID: "VEKTO_DRIVE_SOPORTE_ID",
  BRANDING_FOLDER_ID: "VEKTO_DRIVE_BRANDING_ID",
  RECARGAS_FOLDER_ID: "VEKTO_DRIVE_RECARGAS_ID",
  BACKUPS_FOLDER_ID: "VEKTO_DRIVE_BACKUPS_ID",
  TOKEN_SECRET: "VEKTO_TOKEN_SECRET",
  API_SECRET: "API_SECRET"
};

/**
 * Obtiene la instancia activa de Google Spreadsheet de la plataforma.
 */
function getDbSpreadsheet() {
  const props = PropertiesService.getScriptProperties();
  const ssId = props.getProperty(PROP_KEYS.SPREADSHEET_ID);
  if (ssId) {
    return SpreadsheetApp.openById(ssId);
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty(PROP_KEYS.SPREADSHEET_ID, active.getId());
    return active;
  }
  throw new Error(
    "Base de datos no inicializada. Ejecuta primero inicializarPlataformaPiloto() en SetupDatabase.gs."
  );
}

/**
 * Obtiene una pestaña específica por nombre.
 */
function getDbSheet(sheetName) {
  const ss = getDbSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error("Pestaña no encontrada en Google Sheets: " + sheetName);
  }
  return sheet;
}

/**
 * Ejecuta una operación crítica dentro de un bloqueo global (LockService)
 * para prevenir condiciones de carrera en Sheets.
 */
function withScriptLock(fn, timeoutMs) {
  const lock = LockService.getScriptLock();
  const waitMs = timeoutMs || 15000;
  if (!lock.tryLock(waitMs)) {
    throw new Error(
      "El servidor está procesando otra operación crítica. Intenta de nuevo en unos segundos."
    );
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

/**
 * Retorna la fecha/hora actual en formato ISO 8601 con zona horaria de Nicaragua (UTC-6).
 */
function nowIsoNI() {
  return Utilities.formatDate(new Date(), "America/Managua", "yyyy-MM-dd'T'HH:mm:ss'-06:00'");
}

/**
 * Retorna la fecha actual en formato yyyy-MM-dd en zona horaria de Nicaragua.
 */
function todayDateNI() {
  return Utilities.formatDate(new Date(), "America/Managua", "yyyy-MM-dd");
}

/**
 * Suma horas a una fecha ISO o Date y devuelve ISO NI.
 */
function addHoursIsoNI(baseDate, hours) {
  const dt = baseDate instanceof Date ? new Date(baseDate.getTime()) : new Date(baseDate);
  dt.setTime(dt.getTime() + hours * 3600 * 1000);
  return Utilities.formatDate(dt, "America/Managua", "yyyy-MM-dd'T'HH:mm:ss'-06:00'");
}

/**
 * Suma minutos a una fecha y devuelve ISO NI.
 */
function addMinutesIsoNI(baseDate, minutes) {
  const dt = baseDate instanceof Date ? new Date(baseDate.getTime()) : new Date(baseDate);
  dt.setTime(dt.getTime() + minutes * 60 * 1000);
  return Utilities.formatDate(dt, "America/Managua", "yyyy-MM-dd'T'HH:mm:ss'-06:00'");
}

/**
 * Genera un ID único legible con prefijo (ej. VIA-20260415-A8F2K1).
 */
function generateId(prefix) {
  const datePart = Utilities.formatDate(new Date(), "America/Managua", "yyMMdd");
  const randomPart = Utilities.getUuid().replace(/-/g, "").substring(0, 6).toUpperCase();
  return prefix + "-" + datePart + "-" + randomPart;
}

/**
 * Genera un token aleatorio largo para enlaces públicos de rastreo.
 */
function generatePublicToken() {
  return (
    Utilities.getUuid().replace(/-/g, "") +
    Utilities.getUuid().replace(/-/g, "").substring(0, 8)
  );
}

/**
 * Calcula hash SHA-256 en hexadecimal.
 */
function sha256Hex(plainText) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(plainText || ""),
    Utilities.Charset.UTF_8
  );
  return bytes
    .map(function (b) {
      const unsigned = b < 0 ? b + 256 : b;
      return (unsigned < 16 ? "0" : "") + unsigned.toString(16);
    })
    .join("");
}

/**
 * Obtiene o crea el secreto HMAC para tokens de sesión.
 */
function getTokenSecret() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty(PROP_KEYS.TOKEN_SECRET);
  if (!secret) {
    secret = Utilities.getUuid() + "-" + Utilities.getUuid();
    props.setProperty(PROP_KEYS.TOKEN_SECRET, secret);
  }
  return secret;
}

/**
 * Firma un token de sesión tipo JWT simplificado (base64url payload + firma HMAC-SHA256).
 */
function signSessionToken(payloadObj) {
  const payload = Object.assign({}, payloadObj, {
    iat: Date.now(),
    exp: Date.now() + 7 * 24 * 3600 * 1000
  });
  const encodedPayload = Utilities.base64EncodeWebSafe(JSON.stringify(payload));
  const sigBytes = Utilities.computeHmacSha256Signature(encodedPayload, getTokenSecret());
  const encodedSig = Utilities.base64EncodeWebSafe(sigBytes);
  return encodedPayload + "." + encodedSig;
}

/**
 * Verifica un token firmado y retorna el payload si es válido y no expiró.
 */
function verifySessionToken(token) {
  if (!token || typeof token !== "string" || token.indexOf(".") === -1) {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const encodedPayload = parts[0];
  const providedSig = parts[1];
  const expectedSigBytes = Utilities.computeHmacSha256Signature(encodedPayload, getTokenSecret());
  const expectedSig = Utilities.base64EncodeWebSafe(expectedSigBytes);
  if (providedSig !== expectedSig) return null;
  try {
    const jsonStr = Utilities.newBlob(Utilities.base64DecodeWebSafe(encodedPayload)).getDataAsString();
    const payload = JSON.parse(jsonStr);
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch (err) {
    return null;
  }
}

/**
 * Normaliza booleanos desde Google Sheets.
 */
function toBool(val) {
  if (val === true || val === 1) return true;
  if (typeof val === "string") {
    const upper = val.trim().toUpperCase();
    return upper === "TRUE" || upper === "SI" || upper === "1" || upper === "YES";
  }
  return false;
}

/**
 * Normaliza números desde Google Sheets.
 */
function toNum(val, fallback) {
  if (val === null || val === undefined || val === "") {
    return fallback !== undefined ? fallback : 0;
  }
  const n = Number(val);
  return isNaN(n) ? (fallback !== undefined ? fallback : 0) : n;
}

/**
 * Convierte todas las filas de una pestaña a un arreglo de objetos indexados por encabezados.
 */
function sheetToObjects(sheetName) {
  const sheet = getDbSheet(sheetName);
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0].map(function (h) {
    return String(h).trim();
  });

  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const isEmpty = row.every(function (cell) {
      return cell === "" || cell === null || cell === undefined;
    });
    if (isEmpty) continue;

    const obj = { _rowIndex: i + 1 };
    for (let c = 0; c < headers.length; c++) {
      let cellVal = row[c];
      if (cellVal instanceof Date) {
        cellVal = Utilities.formatDate(cellVal, "America/Managua", "yyyy-MM-dd'T'HH:mm:ss'-06:00'");
      }
      obj[headers[c]] = cellVal;
    }
    rows.push(obj);
  }
  return rows;
}

/**
 * Obtiene los encabezados de una pestaña.
 */
function getSheetHeaders(sheetName) {
  const sheet = getDbSheet(sheetName);
  const lastCol = sheet.getLastColumn();
  if (lastCol < 1) return [];
  return sheet
    .getRange(1, 1, 1, lastCol)
    .getValues()[0]
    .map(function (h) {
      return String(h).trim();
    });
}

/**
 * Inserta un objeto como nueva fila respetando exactamente el orden de columnas.
 */
function appendObjectRow(sheetName, dataObj) {
  const sheet = getDbSheet(sheetName);
  const headers = getSheetHeaders(sheetName);
  const rowValues = headers.map(function (header) {
    if (dataObj[header] === undefined || dataObj[header] === null) return "";
    if (typeof dataObj[header] === "object") return JSON.stringify(dataObj[header]);
    return dataObj[header];
  });
  sheet.appendRow(rowValues);
  return dataObj;
}

/**
 * Busca una fila por columna clave y retorna el objeto con `_rowIndex`.
 */
function findRowByKey(sheetName, keyCol, keyVal) {
  const rows = sheetToObjects(sheetName);
  const target = String(keyVal).trim();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][keyCol]).trim() === target) {
      return rows[i];
    }
  }
  return null;
}

/**
 * Actualiza los campos provistos de la fila que coincida con keyCol === keyVal.
 */
function updateRowByKey(sheetName, keyCol, keyVal, patchObj) {
  const sheet = getDbSheet(sheetName);
  const headers = getSheetHeaders(sheetName);
  const keyIndex = headers.indexOf(keyCol);
  if (keyIndex === -1) {
    throw new Error("Columna clave no existe: " + keyCol + " en " + sheetName);
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;

  const range = sheet.getRange(2, 1, lastRow - 1, headers.length);
  const values = range.getValues();
  const target = String(keyVal).trim();

  for (let r = 0; r < values.length; r++) {
    if (String(values[r][keyIndex]).trim() === target) {
      const updatedRow = values[r].slice();
      headers.forEach(function (h, idx) {
        if (Object.prototype.hasOwnProperty.call(patchObj, h)) {
          const val = patchObj[h];
          updatedRow[idx] =
            val === undefined || val === null
              ? ""
              : typeof val === "object"
              ? JSON.stringify(val)
              : val;
        }
      });
      sheet.getRange(r + 2, 1, 1, headers.length).setValues([updatedRow]);

      const resultObj = {};
      headers.forEach(function (h, idx) {
        resultObj[h] = updatedRow[idx];
      });
      return resultObj;
    }
  }
  return null;
}

/**
 * Lee el mapa clave -> valor tipado de Config_Global_Personalizacion.
 */
function getGlobalConfigMap() {
  const rows = sheetToObjects(SHEETS.CONFIG_GLOBAL);
  const map = {};
  rows.forEach(function (r) {
    const tipo = String(r.tipo_dato || "STRING").toUpperCase();
    let val = r.valor;
    if (tipo === "BOOLEAN") val = toBool(val);
    else if (tipo === "NUMBER") val = toNum(val, 0);
    else if (tipo === "JSON") {
      try {
        val = typeof val === "string" && val.trim() ? JSON.parse(val) : val;
      } catch (e) {
        val = r.valor;
      }
    }
    map[r.clave] = val;
  });
  return map;
}

/**
 * Valida formato de teléfono de Nicaragua (+505 XXXX-XXXX o 8 dígitos).
 */
function normalizeNicaraguaPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  let local = digits;
  if (local.startsWith("505") && local.length === 11) {
    local = local.substring(3);
  }
  if (local.length !== 8 || !/^[2578]/.test(local)) {
    throw new Error("Teléfono nicaragüense inválido. Usa formato +505 XXXX-XXXX (8 dígitos).");
  }
  return "+505 " + local.substring(0, 4) + "-" + local.substring(4);
}

/**
 * Valida formato de Cédula de Identidad nicaragüense: XXX-XXXXXX-XXXXL.
 */
function validateNicaraguaCedula(cedula) {
  const clean = String(cedula || "").trim().toUpperCase();
  const regex = /^\d{3}-\d{6}-\d{4}[A-Z]$/;
  if (!regex.test(clean)) {
    throw new Error("Cédula nicaragüense inválida. Formato esperado: XXX-XXXXXX-XXXXL.");
  }
  return clean;
}

/**
 * Valida formato de placa vehicular de Nicaragua (M, LE, GR, MT, ES, CH, JI, BO, CT, NS, RN, RS, etc.).
 */
function validateNicaraguaPlate(plate) {
  const clean = String(plate || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
  const regex = /^(M|LE|GR|MT|ES|CH|JI|BO|CT|NS|RN|RS|MY|RI|MZ|SJ|CD)\s?\d{3,6}$/;
  if (!regex.test(clean)) {
    throw new Error(
      "Placa nicaragüense inválida. Ejemplo válido: ES 24819, MT 10452 o M 345120."
    );
  }
  return clean;
}

/**
 * Redondea un monto en Córdobas al múltiplo configurado (por defecto C$5).
 */
function roundCordobas(amount, multiple) {
  const step = toNum(multiple, 5);
  if (step <= 1) return Math.round(amount);
  return Math.round(amount / step) * step;
}

/**
 * Calcula tarifa sugerida transparente por distancia en km y ciudad.
 * Moto: C$20/km | Carro: C$40/km (editables por ciudad desde Admin).
 */
function computeSuggestedFareForCity(cityRow, serviceType, distanciaKm, roundingMultiple) {
  const km = Math.max(0.2, toNum(distanciaKm, 1));
  const svc = String(serviceType || "MOTO").toUpperCase();
  let tarifaBase = 0;
  let precioKm = 20;
  let tarifaMin = 20;
  let recargoAc = 0;

  if (svc === "CARRO" || svc === "CARRO_AC") {
    tarifaBase = toNum(cityRow.tarifa_base_carro_nio, 0);
    precioKm = toNum(cityRow.precio_km_carro_nio, 40);
    tarifaMin = toNum(cityRow.tarifa_min_carro_nio, 40);
    if (svc === "CARRO_AC") {
      recargoAc = toNum(cityRow.recargo_carro_ac_nio, 10);
    }
  } else if (svc === "ENVIO_MOTO") {
    tarifaBase = toNum(cityRow.tarifa_base_moto_nio, 0);
    precioKm = toNum(cityRow.precio_km_envio_moto_nio, 20);
    tarifaMin = toNum(cityRow.tarifa_min_moto_nio, 20);
  } else {
    tarifaBase = toNum(cityRow.tarifa_base_moto_nio, 0);
    precioKm = toNum(cityRow.precio_km_moto_nio, 20);
    tarifaMin = toNum(cityRow.tarifa_min_moto_nio, 20);
  }

  const rawTotal = Math.max(tarifaMin, tarifaBase + km * precioKm + recargoAc);
  const roundedTotal = roundCordobas(rawTotal, roundingMultiple || 5);

  return {
    distancia_km: Number(km.toFixed(2)),
    tarifa_base_nio: tarifaBase,
    precio_km_aplicado_nio: precioKm,
    tarifa_min_nio: tarifaMin,
    recargo_ac_nio: recargoAc,
    tarifa_sin_redondeo_nio: Number(rawTotal.toFixed(2)),
    tarifa_sugerida_nio: roundedTotal
  };
}

/**
 * Distancia Haversine en kilómetros como respaldo si el cliente no envía distancia OSRM.
 */
function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = function (deg) {
    return (deg * Math.PI) / 180;
  };
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c * 1.25).toFixed(2));
}

/**
 * Obtiene o crea una subcarpeta dentro de una carpeta padre en Google Drive.
 */
function getOrCreateSubfolder(parentFolder, folderName) {
  const iter = parentFolder.getFoldersByName(folderName);
  if (iter.hasNext()) {
    return iter.next();
  }
  return parentFolder.createFolder(folderName);
}

/**
 * Sube una imagen base64 (JPEG/WebP/PNG) a Google Drive en la carpeta de destino
 * y devuelve la URL pública de visualización directa.
 */
function uploadBase64ImageToDrive(category, entityId, fileName, base64DataUrl) {
  if (!base64DataUrl) {
    throw new Error("Imagen vacía o no proporcionada.");
  }
  if (String(base64DataUrl).startsWith("http://") || String(base64DataUrl).startsWith("https://")) {
    return base64DataUrl;
  }

  const props = PropertiesService.getScriptProperties();
  let baseFolderId = props.getProperty(PROP_KEYS.ROOT_FOLDER_ID);
  if (category === "CONDUCTORES") baseFolderId = props.getProperty(PROP_KEYS.CONDUCTORES_FOLDER_ID);
  else if (category === "SOPORTE") baseFolderId = props.getProperty(PROP_KEYS.SOPORTE_FOLDER_ID);
  else if (category === "BRANDING") baseFolderId = props.getProperty(PROP_KEYS.BRANDING_FOLDER_ID);
  else if (category === "RECARGAS") baseFolderId = props.getProperty(PROP_KEYS.RECARGAS_FOLDER_ID);

  if (!baseFolderId) {
    throw new Error("Carpeta de Google Drive no configurada. Ejecuta inicializarPlataformaPiloto().");
  }

  const parentFolder = DriveApp.getFolderById(baseFolderId);
  const targetFolder = entityId
    ? getOrCreateSubfolder(parentFolder, String(entityId))
    : parentFolder;

  let mimeType = "image/jpeg";
  let rawBase64 = String(base64DataUrl);
  const match = rawBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (match) {
    mimeType = match[1];
    rawBase64 = match[2];
  }

  const bytes = Utilities.base64Decode(rawBase64);
  if (bytes.length > 1024 * 1024) {
    throw new Error("La imagen excede 1MB. Comprime el archivo a máx. 800KB antes de subir.");
  }

  const ext = mimeType.indexOf("png") !== -1 ? ".png" : mimeType.indexOf("webp") !== -1 ? ".webp" : ".jpg";
  const safeName =
    String(fileName || "archivo")
      .replace(/[^a-zA-Z0-9_-]/g, "_") +
    "_" +
    Date.now() +
    ext;

  const blob = Utilities.newBlob(bytes, mimeType, safeName);
  const file = targetFolder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return "https://drive.google.com/uc?export=view&id=" + file.getId();
}

/**
 * Registra una acción de auditoría en Admins_Logs.
 */
function logAdminAction(actorEmail, actorRol, accion, entidad, entidadId, detalleObj) {
  try {
    appendObjectRow(SHEETS.ADMINS_LOGS, {
      log_id: generateId("LOG"),
      admin_email: actorEmail || "SISTEMA",
      admin_rol: actorRol || "AUTOMATIZACION",
      accion: accion,
      entidad: entidad || "",
      entidad_id: entidadId || "",
      detalle_json: typeof detalleObj === "string" ? detalleObj : JSON.stringify(detalleObj || {}),
      creado_en: nowIsoNI()
    });
  } catch (err) {
    Logger.log("Error registrando audit log: " + err.message);
  }
}

/**
 * Construye respuesta JSON estándar para Google Apps Script Web App.
 */
function buildJsonOutput(ok, data, errorMsg) {
  const payload = {
    ok: Boolean(ok),
    timestamp: nowIsoNI()
  };
  if (ok) {
    payload.data = data !== undefined ? data : null;
  } else {
    payload.error = errorMsg || "Error interno en el servidor.";
  }
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}
