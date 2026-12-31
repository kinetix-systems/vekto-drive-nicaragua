"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  LayoutDashboard,
  Palette,
  ClipboardCheck,
  MessageSquareHeart,
  Wallet,
  LogOut,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  MapPin,
  X,
  Users,
} from "lucide-react";
import type {
  AdminLog,
  AdminSession,
  AppConfigBundle,
  AppNotification,
  BankAccount,
  CityConfig,
  Coupon,
  DashboardSnapshot,
  DocRequirement,
  Driver,
  DriverQueueItem,
  GlobalConfig,
  Passenger,
  SupportTicket,
  TemplateItem,
  Vehicle,
  WalletMovement,
} from "@vekto/shared";
import { getVektoRepository, subscribeSandboxSync } from "@vekto/shared";
import { DashboardPanel } from "./DashboardPanel";
import { CustomizationStudio } from "./CustomizationStudio";
import { DriverApprovalQueuePanel } from "./DriverApprovalQueuePanel";
import { SupportInboxPanel } from "./SupportInboxPanel";
import { FinanceWalletPanel } from "./FinanceWalletPanel";
import { UserManagementPanel } from "./UserManagementPanel";
import { VektoLogo } from "./VektoLogo";

type AdminNavTab = "dashboard" | "personalizacion" | "cola48h" | "usuarios" | "soporte" | "finanzas";

interface AdminShellProps {
  session: AdminSession;
  onLogout: () => void;
}

export function AdminShell({ session, onLogout }: AdminShellProps) {
  const repo = getVektoRepository();
  const [activeTab, setActiveTab] = useState<AdminNavTab>("dashboard");
  const [config, setConfig] = useState<AppConfigBundle | null>(null);
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [queue, setQueue] = useState<DriverQueueItem[]>([]);
  const [usersDir, setUsersDir] = useState<{
    pasajeros: Passenger[];
    conductores: Array<Driver & { vehiculos: Vehicle[] }>;
  }>({ pasajeros: [], conductores: [] });
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [financeData, setFinanceData] = useState<{
    cupones: Coupon[];
    recargas: WalletMovement[];
    logs: AdminLog[];
  }>({ cupones: [], recargas: [], logs: [] });

  const [dismissedSosIds, setDismissedSosIds] = useState<string[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [commandQuery, setCommandQuery] = useState("");
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [cfg, snap, drvQueue, tktList, fin, dir, notifs] = await Promise.all([
        repo.getAppConfig(),
        repo.getDashboardSnapshot(session.token),
        repo.getDriverApprovalQueue("TODOS", session.token),
        repo.getSupportTickets({}, session.token),
        repo.getCouponsAndLogs(session.token),
        repo.getUsersDirectory(session.token),
        repo.adminGetNotifications(session.token),
      ]);
      setConfig(cfg);
      setSnapshot(snap);
      setQueue(drvQueue);
      setTickets(tktList);
      setFinanceData(fin);
      setUsersDir(dir);
      setNotifications(notifs);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Error cargando datos");
    }
  }, [repo, session.token, showToast]);

  useEffect(() => {
    refreshAll();
    const unsub = subscribeSandboxSync(() => {
      refreshAll();
    });
    const poll = setInterval(() => {
      refreshAll();
    }, 15000);
    return () => {
      unsub();
      clearInterval(poll);
    };
  }, [refreshAll]);

  async function runAction<T>(label: string, fn: () => Promise<T>, okMsg: string): Promise<T | null> {
    setBusyAction(label);
    try {
      const res = await fn();
      await refreshAll();
      showToast("ok", okMsg);
      return res;
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Error ejecutando acción");
      return null;
    } finally {
      setBusyAction(null);
    }
  }

  async function handleExportCsv(sheetName: string) {
    const res = await runAction(
      "csv",
      () => repo.exportSheetCsv(sheetName, session.token),
      `CSV de ${sheetName} generado y descargado.`
    );
    if (res) {
      const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
    }
  }

  async function handleBackupDrive() {
    const res = await runAction(
      "backup",
      () => repo.backupSpreadsheetToDrive(session.token),
      "Respaldo generado en 1 clic correctamente."
    );
    if (res && res.backup_url.startsWith("data:")) {
      const a = document.createElement("a");
      a.href = res.backup_url;
      a.download = `${res.backup_name}.json`;
      a.click();
    }
  }

  const quickCommands = [
    { label: "Ir a Dashboard 1-Clic", action: () => setActiveTab("dashboard") },
    { label: "Abrir Estudio de Personalización Total", action: () => setActiveTab("personalizacion") },
    { label: "Ver Cola Documental SLA 48h", action: () => setActiveTab("cola48h") },
    { label: "Abrir Bandeja de Chat de Soporte & SOS", action: () => setActiveTab("soporte") },
    { label: "Ir a Finanzas, Recargas y Cupones", action: () => setActiveTab("finanzas") },
    {
      label: config?.global.modo_lanzamiento_global
        ? "Desactivar 0% Comisión (Activar Cobro)"
        : "Activar Lanzamiento 0% Comisión Global",
      action: () =>
        runAction(
          "launch",
          () =>
            repo.toggleLaunchMode(
              !config?.global.modo_lanzamiento_global,
              "TODAS",
              session.token
            ),
          "Estado de comisión global actualizado."
        ),
    },
  ].filter(
    (c) => !commandQuery.trim() || c.label.toLowerCase().includes(commandQuery.toLowerCase())
  );

  if (!config || !snapshot) {
    return (
      <div className="min-h-screen bg-[#070B14] text-slate-200 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm">
          <RefreshCw className="h-5 w-5 text-lime-400 animate-spin" />
          Cargando Centro de Control Admin...
        </div>
      </div>
    );
  }

  const prioritySosModalTicket = snapshot.alertas_sos.find(
    (t) => !dismissedSosIds.includes(t.ticket_id)
  );

  const NAV_ITEMS: Array<{
    id: AdminNavTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    badgeTone?: string;
  }> = [
    { id: "dashboard", label: "Dashboard 1-Clic", icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: "personalizacion", label: "Personalización Total", icon: <Palette className="h-4 w-4" /> },
    {
      id: "cola48h",
      label: "Cola SLA 48h",
      icon: <ClipboardCheck className="h-4 w-4" />,
      badge: snapshot.kpis.pendientes_sla_48h,
      badgeTone: "bg-amber-400 text-slate-950",
    },
    {
      id: "usuarios",
      label: "Usuarios / Alta Manual",
      icon: <Users className="h-4 w-4" />,
    },
    {
      id: "soporte",
      label: "Chat Soporte & SOS",
      icon: <MessageSquareHeart className="h-4 w-4" />,
      badge: snapshot.kpis.chats_soporte_sin_leer + snapshot.kpis.alertas_sos_activas,
      badgeTone:
        snapshot.kpis.alertas_sos_activas > 0
          ? "bg-red-500 text-white"
          : "bg-sky-400 text-slate-950",
    },
    {
      id: "finanzas",
      label: "Finanzas y Recargas",
      icon: <Wallet className="h-4 w-4" />,
      badge: snapshot.kpis.recargas_pendientes,
      badgeTone: "bg-purple-400 text-slate-950",
    },
  ];

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 bg-slate-950 border-r border-slate-800/80 hidden lg:flex flex-col justify-between p-4">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <VektoLogo size={40} logoUrl={config.global.logo_url} showWordmark subBrand="ADMIN" />
          </div>

          <nav className="space-y-1.5">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between transition cursor-pointer ${
                  activeTab === item.id
                    ? "bg-lime-400 text-slate-950 shadow-md"
                    : "text-slate-300 hover:bg-slate-900"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      activeTab === item.id ? "bg-slate-950 text-lime-400" : item.badgeTone
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        <div className="pt-4 border-t border-slate-800 space-y-2.5">
          <a
            href="/simulador"
            className="w-full px-3 py-2 rounded-xl bg-lime-400/10 hover:bg-lime-400/20 border border-lime-400/30 text-lime-300 text-xs font-bold flex items-center justify-center gap-1.5 transition"
          >
            ▶ Simulador E2E (9 Etapas)
          </a>
          <div className="px-2">
            <div className="text-xs font-bold text-white truncate">{session.admin.nombre}</div>
            <div className="text-[10px] text-slate-400 truncate">
              {session.admin.rol} • {session.admin.email}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full px-3 py-2 rounded-xl bg-slate-900 hover:bg-red-500/15 hover:text-red-300 text-slate-400 text-xs font-semibold flex items-center gap-2 transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Cerrar Sesión
          </button>
        </div>
      </aside>

      {/* Área Principal */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-slate-800/80 bg-slate-950/70 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={commandQuery}
              onChange={(e) => setCommandQuery(e.target.value)}
              placeholder="Barra de comandos rápidos (ej. comisión, tarifas, soporte, 48h...)"
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-lime-400"
            />
            {commandQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-1.5 z-50">
                {quickCommands.map((cmd) => (
                  <button
                    key={cmd.label}
                    type="button"
                    onClick={() => {
                      cmd.action();
                      setCommandQuery("");
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800 text-xs text-slate-200 cursor-pointer"
                  >
                    {cmd.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                repo.mode === "GAS"
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-amber-500/15 text-amber-300"
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-current" />
              {repo.mode === "GAS" ? "Google Sheets Live" : "Sandbox Sync"}
            </span>
            <button
              type="button"
              onClick={() => refreshAll()}
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
              title="Sincronizar ahora"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Navegación móvil */}
        <div className="flex lg:hidden gap-1.5 overflow-x-auto px-4 py-2 border-b border-slate-800 bg-slate-950">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 ${
                activeTab === item.id ? "bg-lime-400 text-slate-950" : "bg-slate-900 text-slate-300"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Toast flotante */}
        {toast && (
          <div
            className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-bold flex items-center gap-2 ${
              toast.type === "ok"
                ? "bg-emerald-950/95 border-emerald-500/40 text-emerald-200"
                : "bg-red-950/95 border-red-500/40 text-red-200"
            }`}
          >
            {toast.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-400" />
            )}
            {toast.text}
          </div>
        )}

        {/* Modal Prioritario SOS cuando se dispara una alerta crítica */}
        {prioritySosModalTicket && activeTab !== "soporte" && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-lg rounded-3xl bg-slate-950 border-2 border-red-500 p-6 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-2xl bg-red-600 text-white flex items-center justify-center animate-bounce">
                    <ShieldAlert className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="text-sm font-black text-red-400 uppercase">
                      🚨 ALERTA SOS CRÍTICA EN VIVO
                    </div>
                    <div className="text-base font-extrabold text-white">
                      {prioritySosModalTicket.asunto}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDismissedSosIds((prev) => [...prev, prioritySosModalTicket.ticket_id])
                  }
                  className="p-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs text-red-100 space-y-1">
                <div>Ticket: <strong>{prioritySosModalTicket.ticket_id}</strong> • Rol: {prioritySosModalTicket.rol}</div>
                {prioritySosModalTicket.viaje_id && (
                  <div>Viaje: <strong>{prioritySosModalTicket.viaje_id}</strong></div>
                )}
                <div>
                  Emergencias Nicaragua: Policía <strong>{config.global.telefono_policia}</strong> • Cruz Roja{" "}
                  <strong>{config.global.telefono_cruz_roja}</strong>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {prioritySosModalTicket.lat !== 0 && (
                  <a
                    href={`https://www.google.com/maps/?q=${prioritySosModalTicket.lat},${prioritySosModalTicket.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 py-2.5 rounded-xl bg-sky-500 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5"
                  >
                    <MapPin className="h-4 w-4" /> Abrir Mapa GPS
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDismissedSosIds((prev) => [...prev, prioritySosModalTicket.ticket_id]);
                    setActiveTab("soporte");
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-xs cursor-pointer"
                >
                  Atender en Bandeja SOS
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Contenido Principal */}
        <main className="p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {activeTab === "dashboard" && (
            <DashboardPanel
              config={config}
              snapshot={snapshot}
              busyAction={busyAction}
              onToggleGlobalLaunch={async (enable) => {
                await runAction(
                  "launch-global",
                  () => repo.toggleLaunchMode(enable, "TODAS", session.token),
                  enable
                    ? "Lanzamiento 0% Comisión ACTIVADO en toda Nicaragua."
                    : "Cobro de comisión ACTIVADO globalmente (Billetera Prepago)."
                );
              }}
              onToggleCityLaunch={async (ciudadId, enable) => {
                await runAction(
                  `launch-${ciudadId}`,
                  () => repo.toggleLaunchMode(enable, ciudadId, session.token),
                  `Comisión de ${ciudadId} actualizada en 1 clic.`
                );
              }}
              onToggleCityActive={async (ciudadId, activa) => {
                const target = config.ciudades.find((c) => c.ciudad_id === ciudadId);
                if (!target) return;
                await runAction(
                  `city-active-${ciudadId}`,
                  () => repo.upsertCityConfig({ ...target, activa }, session.token),
                  activa
                    ? `${target.nombre_ciudad} ACTIVADA en la App en 1 clic.`
                    : `${target.nombre_ciudad} desactivada de la App.`
                );
              }}
              onToggleMaintenance={async (enable) => {
                await runAction(
                  "maint",
                  () => repo.updateGlobalConfig({ modo_mantenimiento: enable }, session.token),
                  enable ? "Modo mantenimiento ACTIVADO." : "Plataforma EN LÍNEA nuevamente."
                );
              }}
              onToggleFeature={async (key, val) => {
                await runAction(
                  key,
                  () => repo.updateGlobalConfig({ [key]: val }, session.token),
                  "Servicio actualizado en tiempo real."
                );
              }}
              onExportCsv={handleExportCsv}
              onBackupDrive={handleBackupDrive}
              onNavigateTab={(t) => setActiveTab(t as AdminNavTab)}
            />
          )}

          {activeTab === "personalizacion" && (
            <CustomizationStudio
              config={config}
              busy={busyAction !== null}
              onSaveGlobal={async (updates: Partial<GlobalConfig>) => {
                await runAction(
                  "save-global",
                  () => repo.updateGlobalConfig(updates, session.token),
                  "Cambios publicados en 1 clic y sincronizados con la App de Movilidad."
                );
              }}
              onUploadBranding={async (clave, base64) => {
                await runAction(
                  "upload-branding",
                  () => repo.uploadBrandingAsset(clave, base64, session.token),
                  "Recurso visual de marca subido y aplicado."
                );
              }}
              onSaveCity={async (city: CityConfig) => {
                await runAction(
                  "save-city",
                  () => repo.upsertCityConfig(city, session.token),
                  `Tarifas de ${city.nombre_ciudad} guardadas (Moto C$${city.precio_km_moto_nio}/km, Carro C$${city.precio_km_carro_nio}/km).`
                );
              }}
              onSaveTemplate={async (tpl: TemplateItem) => {
                await runAction(
                  "save-tpl",
                  () => repo.upsertTemplate(tpl, session.token),
                  "Plantilla guardada correctamente."
                );
              }}
              onSaveDocRequirement={async (doc: DocRequirement) => {
                await runAction(
                  "save-doc",
                  () => repo.upsertDocRequirement(doc, session.token),
                  "Requisito documental actualizado."
                );
              }}
              onSaveBankAccount={async (acc: BankAccount) => {
                await runAction(
                  "save-bank",
                  () => repo.upsertBankAccount(acc, session.token),
                  "Cuenta bancaria actualizada."
                );
              }}
            />
          )}

          {activeTab === "cola48h" && (
            <DriverApprovalQueuePanel
              queue={queue}
              busy={busyAction !== null}
              onApprove={(conductorId) =>
                runAction(
                  "approve-driver",
                  () => repo.approveDriverOneClick(conductorId, session.token),
                  "Conductor APROBADO en 1 clic + Insignia Fundador otorgada."
                )
              }
              onRequestCorrection={(conductorId, docs, motivo) =>
                runAction(
                  "correct-driver",
                  () =>
                    repo.requestDriverCorrectionOneClick(
                      conductorId,
                      docs,
                      motivo,
                      session.token
                    ),
                  "Solicitud de corrección enviada al conductor."
                )
              }
              onReject={(conductorId, motivo) =>
                runAction(
                  "reject-driver",
                  () => repo.rejectDriverOneClick(conductorId, motivo, session.token),
                  "Solicitud rechazada y registrada en auditoría."
                )
              }
              onManageStatus={async (conductorId, accion, extra) => {
                await runAction(
                  "manage-driver",
                  () =>
                    repo.manageDriverStatusOneClick(conductorId, accion, session.token, extra),
                  `Acción ${accion} aplicada en 1 clic.`
                );
              }}
            />
          )}

          {activeTab === "usuarios" && (
            <UserManagementPanel
              config={config}
              pasajeros={usersDir.pasajeros}
              conductores={usersDir.conductores}
              busy={busyAction !== null}
              onCreatePassenger={(payload) =>
                runAction(
                  "create-pax",
                  () => repo.adminCreatePassenger(payload, session.token),
                  "Pasajero registrado manualmente y sincronizado."
                )
              }
              onCreateDriver={(payload) =>
                runAction(
                  "create-drv",
                  () => repo.adminCreateDriver(payload, session.token),
                  "Conductor registrado manualmente y sincronizado."
                )
              }
              onResetPassword={(payload) =>
                runAction(
                  "reset-pass",
                  () => repo.adminResetUserPassword(payload, session.token),
                  "Contraseña restablecida correctamente."
                )
              }
              onUpdatePassenger={(payload) =>
                runAction(
                  "upd-pax",
                  () => repo.adminUpdatePassenger(payload, session.token),
                  "Perfil de pasajero actualizado."
                )
              }
              onUpdateDriverAndVehicle={(payload) =>
                runAction(
                  "upd-drv",
                  () => repo.adminUpdateDriverAndVehicle(payload, session.token),
                  "Perfil de conductor y vehículo actualizados."
                )
              }
              onToggleBlockUser={(payload) =>
                runAction(
                  "blk-usr",
                  () => repo.adminToggleBlockUser(payload, session.token),
                  payload.bloquear ? "Usuario bloqueado correctamente." : "Usuario reactivado."
                )
              }
              onDeleteUser={(payload) =>
                runAction(
                  "del-usr",
                  () => repo.adminDeleteUser(payload, session.token),
                  "Usuario eliminado permanentemente y registrado en auditoría."
                )
              }
              notifications={notifications}
              onSendNotification={(payload) =>
                runAction(
                  "send-notif",
                  () => repo.adminSendNotification(payload, session.token),
                  "Notificación enviada en tiempo real a los usuarios."
                )
              }
            />
          )}

          {activeTab === "soporte" && (
            <SupportInboxPanel
              config={config}
              session={session}
              tickets={tickets}
              onRefresh={refreshAll}
              onResolveTicket={async (ticketId) => {
                await runAction(
                  "resolve-ticket",
                  () => repo.resolveSupportTicket(ticketId, session.token),
                  `Ticket ${ticketId} marcado como RESUELTO en 1 clic.`
                );
              }}
            />
          )}

          {activeTab === "finanzas" && (
            <FinanceWalletPanel
              drivers={queue}
              recargas={financeData.recargas}
              cupones={financeData.cupones}
              logs={financeData.logs}
              busy={busyAction !== null}
              onApproveRecharge={async (movId) => {
                await runAction(
                  "approve-recharge",
                  () => repo.approveRechargeOneClick(movId, session.token),
                  "Recarga aprobada y saldo acreditado en la billetera del conductor."
                );
              }}
              onRejectRecharge={async (movId, motivo) => {
                await runAction(
                  "reject-recharge",
                  () => repo.rejectRechargeOneClick(movId, motivo, session.token),
                  "Recarga rechazada."
                );
              }}
              onCreditBonus={async (conductorId, monto, ref) => {
                await runAction(
                  "credit-bonus",
                  () => repo.creditBonusOneClick(conductorId, monto, ref, session.token),
                  `Bono de C$${monto} acreditado en 1 clic.`
                );
              }}
              onUpsertCoupon={async (cupon) => {
                await runAction(
                  "upsert-coupon",
                  () => repo.upsertCoupon(cupon, session.token),
                  `Cupón ${cupon.codigo} guardado correctamente.`
                );
              }}
              onUpdateMovement={(payload) =>
                runAction(
                  "upd-mov",
                  () => repo.adminUpdateWalletMovement(payload, session.token),
                  "Movimiento actualizado y saldo recalculado."
                )
              }
              onDeleteMovement={(movId) =>
                runAction(
                  "del-mov",
                  () => repo.adminDeleteWalletMovement(movId, session.token),
                  "Movimiento eliminado y saldo revertido automáticamente."
                )
              }
              onDeleteCoupon={(cuponId) =>
                runAction(
                  "del-cup",
                  () => repo.adminDeleteCoupon(cuponId, session.token),
                  "Cupón eliminado correctamente."
                )
              }
              onExportCsv={handleExportCsv}
              onBackupDrive={handleBackupDrive}
            />
          )}
        </main>
      </div>
    </div>
  );
}
