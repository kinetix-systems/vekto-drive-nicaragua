/**
 * ============================================================================
 * VEKTO DRIVE NICARAGUA — ROUTER REST PRINCIPAL (Code.gs)
 * ============================================================================
 * Punto de entrada Web App (doGet / doPost) que atiende tanto a
 * apps/movilidad-app como a apps/admin-webapp sobre la misma BD en Google Sheets.
 */

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = params.action || "health";
    const token = params.token || "";
    const session = verifySessionToken(token);
    const result = dispatchAction(action, params, session);
    return buildJsonOutput(true, result);
  } catch (err) {
    return buildJsonOutput(false, null, err.message || String(err));
  }
}

function doPost(e) {
  try {
    let body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    const params = (e && e.parameter) || {};
    const action = body.action || params.action || "";
    const token = body.token || params.token || "";
    const payload = body.payload || body;
    const session = verifySessionToken(token);

    // Validación opcional de API_SECRET si fue configurada en ScriptProperties
    const expectedApiSecret = PropertiesService.getScriptProperties().getProperty(PROP_KEYS.API_SECRET);
    if (expectedApiSecret && body.apiKey && body.apiKey !== expectedApiSecret) {
      return buildJsonOutput(false, null, "API Key inválida.");
    }

    const result = dispatchAction(action, payload, session);
    return buildJsonOutput(true, result);
  } catch (err) {
    return buildJsonOutput(false, null, err.message || String(err));
  }
}

/**
 * Despacha cada acción REST al módulo correspondiente.
 */
function dispatchAction(action, payload, session) {
  switch (action) {
    // --- SALUD & SETUP ---
    case "health":
      return {
        status: "ONLINE",
        platform: "Vekto Drive Nicaragua — Google Apps Script Backend",
        timezone: "America/Managua"
      };

    // --- CONFIGURACIÓN & PERSONALIZACIÓN DINÁMICA (Config.gs) ---
    case "getAppConfig":
      return handleGetAppConfig();
    case "updateGlobalConfig":
      return handleUpdateGlobalConfig(payload, session);
    case "upsertCityConfig":
      return handleUpsertCityConfig(payload, session);
    case "toggleLaunchMode":
      return handleToggleLaunchMode(payload, session);
    case "upsertTemplate":
      return handleUpsertTemplate(payload, session);
    case "upsertDocRequirement":
      return handleUpsertDocRequirement(payload, session);
    case "upsertBankAccount":
      return handleUpsertBankAccount(payload, session);
    case "uploadBrandingAsset":
      return handleUploadBrandingAsset(payload, session);

    // --- AUTENTICACIÓN (Auth.gs) ---
    case "loginAdmin":
      return handleLoginAdmin(payload);
    case "requestPassengerOtp":
      return handleRequestPassengerOtp(payload);
    case "authPassenger":
      return handleAuthPassenger(payload);
    case "updatePassengerProfile":
      return handleUpdatePassengerProfile(payload);
    case "loginDriver":
      return handleLoginDriver(payload);

    // --- CONDUCTORES & DOCUMENTOS INDRIVE NI (Drivers.gs) ---
    case "submitDriverApplication":
      return handleSubmitDriverApplication(payload);
    case "resubmitObservedDocuments":
      return handleResubmitObservedDocuments(payload);
    case "getDriverStatus":
      return handleGetDriverStatus(payload);
    case "toggleDriverOnline":
      return handleToggleDriverOnline(payload);
    case "updateDriverNavPreference":
      return handleUpdateDriverNavPreference(payload);
    case "getNearbyDrivers":
      return handleGetNearbyDrivers(payload);

    // --- VIAJES, TARIFAS POR KM & SUBASTA (Rides.gs) ---
    case "estimateFare":
      return handleEstimateFare(payload);
    case "createRide":
      return handleCreateRide(payload);
    case "updatePassengerOffer":
      return handleUpdatePassengerOffer(payload);
    case "getAvailableRidesForDriver":
      return handleGetAvailableRidesForDriver(payload);
    case "submitOffer":
      return handleSubmitOffer(payload);
    case "acceptOffer":
      return handleAcceptOffer(payload);
    case "cancelOffer":
      return handleCancelOffer(payload);
    case "rejectOffer":
      return handleRejectOffer(payload);
    case "getDriverPendingOffers":
      return handleGetDriverPendingOffers(payload);
    case "cancelRide":
      return handleCancelRide(payload);
    case "updateRideStatus":
      return handleUpdateRideStatus(payload);
    case "getRideDetail":
      return handleGetRideDetail(payload);
    case "getPublicTracking":
      return handleGetPublicTracking(payload);
    case "rateRide":
      return handleRateRide(payload);
    case "getRideHistory":
      return handleGetRideHistory(payload);

    // --- CHAT DEL VIAJE (Chat.gs) ---
    case "sendTripMessage":
      return handleSendTripMessage(payload);
    case "getTripMessages":
      return handleGetTripMessages(payload);
    case "markTripMessagesRead":
      return handleMarkTripMessagesRead(payload);

    // --- CHAT DE SOPORTE EN VIVO & SOS (SupportChat.gs) ---
    case "createSupportTicket":
      return handleCreateSupportTicket(payload);
    case "sendSupportMessage":
      return handleSendSupportMessage(payload, session);
    case "getSupportTickets":
      return handleGetSupportTickets(payload, session);
    case "getSupportMessages":
      return handleGetSupportMessages(payload, session);
    case "resolveSupportTicket":
      return handleResolveSupportTicket(payload, session);
    case "triggerSOSAlert":
      return handleTriggerSOSAlert(payload);

    // --- BILLETERA PREPAGO & RECARGAS (Wallet.gs) ---
    case "getWalletSummary":
      return handleGetWalletSummary(payload);
    case "submitRechargeRequest":
      return handleSubmitRechargeRequest(payload);
    case "approveRechargeOneClick":
      return handleApproveRechargeOneClick(payload, session);
    case "rejectRechargeOneClick":
      return handleRejectRechargeOneClick(payload, session);
    case "creditBonusOneClick":
      return handleCreditBonusOneClick(payload, session);

    // --- AUTOMATIZACIÓN ADMIN 1-CLIC (AdminAutomation.gs) ---
    case "getDashboardSnapshot":
      return handleGetDashboardSnapshot(session);
    case "getDriverApprovalQueue":
      return handleGetDriverApprovalQueue(payload, session);
    case "approveDriverOneClick":
      return handleApproveDriverOneClick(payload, session);
    case "requestDriverCorrectionOneClick":
      return handleRequestDriverCorrectionOneClick(payload, session);
    case "rejectDriverOneClick":
      return handleRejectDriverOneClick(payload, session);
    case "manageDriverStatusOneClick":
      return handleManageDriverStatusOneClick(payload, session);
    case "exportSheetCsv":
      return handleExportSheetCsv(payload, session);
    case "backupSpreadsheetToDrive":
      return handleBackupSpreadsheetToDrive(session);
    case "getCouponsAndLogs":
      return handleGetCouponsAndLogs(session);
    case "upsertCoupon":
      return handleUpsertCoupon(payload, session);

    // --- EJECUCIÓN MANUAL DE TRIGGERS DESDE ADMIN ---
    case "runTriggerSLA":
      requireAdminRole(session, ["SUPERADMIN", "VALIDADOR"]);
      return triggerMonitorSLA48Horas();
    case "runTriggerVencimientos":
      requireAdminRole(session, ["SUPERADMIN", "VALIDADOR"]);
      return triggerGuardiaVencimientosDocumentales();
    case "runTriggerLimpieza":
      requireAdminRole(session, ["SUPERADMIN"]);
      return triggerLimpiezaViajesYOfertas();
    case "runTriggerResumenDiario":
      requireAdminRole(session, ["SUPERADMIN", "FINANZAS"]);
      return triggerResumenOperativoDiario();

    default:
      throw new Error("Acción REST no reconocida: " + action);
  }
}
