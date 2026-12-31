"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bike,
  User,
  MessageCircleHeart,
  Wrench,
  LogOut,
  RefreshCw,
  UserCheck,
  Sun,
  Moon,
  Download,
  Shield,
  Menu,
  X,
  Settings,
} from "lucide-react";
import type { AppConfigBundle, Driver, NavAppPreference, Passenger, Vehicle } from "@vekto/shared";
import { getVektoRepository, subscribeSandboxSync } from "@vekto/shared";
import { useAppPreferences } from "@/lib/preferences";
import { SettingsModal } from "./SettingsModal";
import { AuthScreen } from "./AuthScreen";
import { DriverOnboardingWizard } from "./DriverOnboardingWizard";
import { DriverSlaStatusScreen } from "./DriverSlaStatusScreen";
import { PassengerProfileModal } from "./PassengerProfileModal";
import { SupportChatDrawer } from "./SupportChatDrawer";
import { PassengerRideExperience } from "./PassengerRideExperience";
import { DriverRadarExperience } from "./DriverRadarExperience";
import { VektoLogo } from "./VektoLogo";
import { InstallPwaBanner } from "./InstallPwaBanner";
import { useDeviceProfile } from "@/hooks/useDeviceProfile";

const USER_SESSION_KEY = "VEKTO_LIVE_USER_SESSION_V1";

export function MovilidadShell() {
  const repo = getVektoRepository();
  const device = useDeviceProfile();
  const { prefs, skinPalette, updatePrefs, t } = useAppPreferences();
  const [config, setConfig] = useState<AppConfigBundle | null>(null);
  const [mode, setMode] = useState<"PASAJERO" | "CONDUCTOR">("PASAJERO");
  const [selectedCityId, setSelectedCityId] = useState<string>("GRANADA");
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const [passenger, setPassenger] = useState<Passenger | null>(null);
  const [driver, setDriver] = useState<Driver | null>(null);
  const [driverVehicles, setDriverVehicles] = useState<Vehicle[]>([]);
  const [sessionId, setSessionId] = useState<string>("");
  const [sessionNotice, setSessionNotice] = useState<string>("");

  const [showDriverWizard, setShowDriverWizard] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showSupportDrawer, setShowSupportDrawer] = useState(false);

  // Restaurar sesión de usuario en el dispositivo
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(USER_SESSION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          mode?: "PASAJERO" | "CONDUCTOR";
          passenger?: Passenger | null;
          driver?: Driver | null;
          vehicles?: Vehicle[];
          cityId?: string;
          sessionId?: string;
        };
        if (parsed.passenger) setPassenger(parsed.passenger);
        if (parsed.driver) setDriver(parsed.driver);
        if (parsed.vehicles) setDriverVehicles(parsed.vehicles);
        if (parsed.mode) setMode(parsed.mode);
        if (parsed.cityId) setSelectedCityId(parsed.cityId);
        if (parsed.sessionId) setSessionId(parsed.sessionId);
      }
    } catch {
      // ignore
    }
  }, []);

  const persistSession = useCallback(
    (next: {
      mode: "PASAJERO" | "CONDUCTOR";
      passenger: Passenger | null;
      driver: Driver | null;
      vehicles: Vehicle[];
      cityId: string;
      sessionId: string;
    }) => {
      try {
        window.localStorage.setItem(USER_SESSION_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    },
    []
  );

  // Cierre de sesión instantáneo y definitivo (limpia estado local, modales, localStorage y sesión en servidor)
  const handleLogout = useCallback(
    (notice = "") => {
      const paxId = passenger?.pasajero_id;
      const drvId = driver?.conductor_id;
      const curSid = sessionId;

      setShowMobileMenu(false);
      setShowProfileModal(false);
      setShowSupportDrawer(false);
      setShowDriverWizard(false);
      setPassenger(null);
      setDriver(null);
      setDriverVehicles([]);
      setSessionId("");
      setMode("PASAJERO");
      if (notice) setSessionNotice(notice);

      try {
        window.localStorage.removeItem(USER_SESSION_KEY);
      } catch {
        // ignore
      }

      if (paxId) {
        repo
          .logoutUserSession({ rol: "PASAJERO", usuario_id: paxId, session_id: curSid })
          .catch(() => {});
      }
      if (drvId) {
        repo
          .logoutUserSession({ rol: "CONDUCTOR", usuario_id: drvId, session_id: curSid })
          .catch(() => {});
      }
    },
    [passenger?.pasajero_id, driver?.conductor_id, sessionId, repo]
  );

  const loadConfigAndRefresh = useCallback(async () => {
    try {
      const cfg = await repo.getAppConfig();
      setConfig(cfg);
    } catch {
      // keep last loaded state on transient blip
    }
  }, [repo]);

  useEffect(() => {
    loadConfigAndRefresh();
    const unsub = subscribeSandboxSync(() => {
      loadConfigAndRefresh();
    });
    const poll = setInterval(() => loadConfigAndRefresh(), 30000);
    return () => {
      unsub();
      clearInterval(poll);
    };
  }, [loadConfigAndRefresh]);

  if (!config) {
    return (
      <div className="min-h-[100dvh] bg-[#0B1120] text-[#F8FAFC] flex flex-col items-center justify-center gap-4">
        <VektoLogo size={68} />
        <div className="flex items-center gap-2 text-xs text-[#94A3B8] font-medium">
          <RefreshCw className="h-4 w-4 text-[#B4F000] animate-spin" />
          Conectando con Vekto Drive Nicaragua...
        </div>
      </div>
    );
  }

  const g = config.global;
  const activeTheme =
    prefs.themeMode === "AUTO" ? g.tema_default || "LIGHT" : prefs.themeMode;
  const isLight = activeTheme === "LIGHT";
  const activeCities = config.ciudades.filter((c) => c.activa);
  const cityPool = activeCities.length > 0 ? activeCities : config.ciudades;
  const activeCity =
    cityPool.find((c) => c.ciudad_id === selectedCityId) || cityPool[0];

  if (g.modo_mantenimiento) {
    return (
      <div className="min-h-[100dvh] bg-[#0B1120] text-[#F8FAFC] flex items-center justify-center p-6 text-center">
        <div className="max-w-sm space-y-5">
          <div className="flex justify-center">
            <VektoLogo size={72} logoUrl={g.logo_url} />
          </div>
          <div className="h-12 w-12 rounded-2xl mx-auto flex items-center justify-center bg-[#B4F000]/15 text-[#B4F000]">
            <Wrench className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-display font-extrabold">{g.app_nombre} en Mantenimiento</h1>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Estamos aplicando mejoras en tiempo real para ofrecerte un viaje más rápido y seguro.
          </p>
        </div>
      </div>
    );
  }

  if (showDriverWizard) {
    return (
      <DriverOnboardingWizard
        config={config}
        onBack={() => setShowDriverWizard(false)}
        onCompleted={(tok, newDriver, newVehicle) => {
          const sid = tok.split(":")[2] || "";
          setSessionNotice("");
          setSessionId(sid);
          setDriver(newDriver);
          setDriverVehicles([newVehicle]);
          setSelectedCityId(newDriver.ciudad_id);
          setMode("CONDUCTOR");
          setShowDriverWizard(false);
          persistSession({
            mode: "CONDUCTOR",
            passenger,
            driver: newDriver,
            vehicles: [newVehicle],
            cityId: newDriver.ciudad_id,
            sessionId: sid,
          });
        }}
      />
    );
  }

  if (!passenger && !driver) {
    return (
      <>
        <InstallPwaBanner />
        <AuthScreen
          config={config}
          sessionNotice={sessionNotice}
          onPassengerLogin={(tok, pax) => {
            const sid = tok.split(":")[2] || "";
            setSessionNotice("");
            setSessionId(sid);
            setPassenger(pax);
            setDriver(null);
            setDriverVehicles([]);
            setMode("PASAJERO");
            persistSession({
              mode: "PASAJERO",
              passenger: pax,
              driver: null,
              vehicles: [],
              cityId: selectedCityId,
              sessionId: sid,
            });
          }}
          onDriverLogin={(tok, drv, vehs) => {
            const sid = tok.split(":")[2] || "";
            setSessionNotice("");
            setSessionId(sid);
            setDriver(drv);
            setDriverVehicles(vehs);
            setPassenger(null);
            setSelectedCityId(drv.ciudad_id);
            setMode("CONDUCTOR");
            persistSession({
              mode: "CONDUCTOR",
              passenger: null,
              driver: drv,
              vehicles: vehs,
              cityId: drv.ciudad_id,
              sessionId: sid,
            });
          }}
          onOpenDriverWizard={() => setShowDriverWizard(true)}
        />
      </>
    );
  }

  const effectivePassenger: Passenger = passenger || {
    pasajero_id: driver!.conductor_id,
    telefono_ni: driver!.telefono_ni,
    nombre: driver!.nombre_completo.split(" ")[0] || "Usuario",
    apellido: driver!.nombre_completo.split(" ").slice(1).join(" ") || "",
    correo: driver!.correo,
    foto_url: driver!.foto_perfil_url,
    cedula_numero: driver!.cedula_numero,
    cedula_verificada: true,
    contactos_emergencia: [],
    direcciones_favoritas: [],
    calificacion_promedio: driver!.calificacion_promedio,
    total_viajes: driver!.total_viajes,
    estado: "ACTIVO",
    fecha_registro: driver!.fecha_envio_solicitud,
  };

  const activeUserId =
    mode === "CONDUCTOR"
      ? driver?.conductor_id || effectivePassenger.pasajero_id
      : effectivePassenger.pasajero_id;

  return (
    <div
      className="min-h-[100dvh] flex flex-col relative"
      style={{
        backgroundColor: isLight ? skinPalette.lightBg : skinPalette.darkBg,
        color: isLight ? "#0F172A" : "#F8FAFC",
      }}
    >
      <InstallPwaBanner />

      {/* Header Flotante Glass Elegante (Sin Superposiciones en Móvil) */}
      <header
        className="sticky top-0 z-30 safe-top backdrop-blur-xl border-b border-white/[0.08] text-white"
        style={{ backgroundColor: `${skinPalette.headerBg}F2` }}
      >
        <div className="max-w-[1600px] mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-2">
          {/* Izquierda: Logo + Marca + Ciudad Activa (strictly bounded) */}
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            <div className="shrink-0">
              <VektoLogo size={34} logoUrl={g.logo_url} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] sm:text-sm font-display font-extrabold tracking-tight leading-none flex items-center gap-1 whitespace-nowrap">
                <span>VEKTO</span>
                <span className="text-[#10B981]">DRIVE</span>
              </div>
              {cityPool.length > 1 ? (
                <select
                  value={activeCity.ciudad_id}
                  onChange={(e) => setSelectedCityId(e.target.value)}
                  className="max-w-full truncate text-[11px] font-medium bg-transparent text-[#94A3B8] hover:text-white focus:outline-none cursor-pointer mt-0.5 block"
                >
                  {cityPool.map((c) => (
                    <option key={c.ciudad_id} value={c.ciudad_id} className="bg-[#0B1120] text-white">
                      📍 {c.nombre_ciudad}, NI
                    </option>
                  ))}
                </select>
              ) : (
                <div className="text-[11px] font-medium text-[#94A3B8] truncate mt-0.5 flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#B4F000] shrink-0" />
                  <span className="truncate">{activeCity.nombre_ciudad}, Nicaragua</span>
                </div>
              )}
            </div>
          </div>

          {/* Derecha: Acciones sin colisión */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Switch Pasajero <-> Conductor */}
            <button
              type="button"
              onClick={() => {
                setShowMobileMenu(false);
                if (mode === "PASAJERO") {
                  if (driver) setMode("CONDUCTOR");
                  else setShowDriverWizard(true);
                } else {
                  setMode("PASAJERO");
                }
              }}
              style={{
                backgroundColor: skinPalette.accent,
                color: skinPalette.accentText,
              }}
              className="min-h-[38px] sm:min-h-[40px] px-3 sm:px-3.5 rounded-full hover:opacity-95 text-xs font-display font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer shrink-0"
            >
              {mode === "PASAJERO" ? (
                <>
                  <Bike className="h-4 w-4 shrink-0" />
                  <span>{t("Conductor", "Driver")}</span>
                </>
              ) : (
                <>
                  <User className="h-4 w-4 shrink-0" />
                  <span>{t("Pasajero", "Passenger")}</span>
                </>
              )}
            </button>

            {/* Botón Ajustes visible siempre (Móvil + Desktop) */}
            <button
              type="button"
              onClick={() => {
                setShowMobileMenu(false);
                setShowSettingsModal(true);
              }}
              className="h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/10 text-white flex items-center justify-center cursor-pointer transition shrink-0"
              title={t("Configuraciones y Ajustes", "Settings & Preferences")}
              aria-label={t("Ajustes", "Settings")}
            >
              <Settings className="h-4 w-4" style={{ color: skinPalette.accent }} />
            </button>

            {/* Controles Desktop / Tablet */}
            <div className="hidden sm:flex items-center gap-1.5">
              {device.kind !== "MOBILE" && (
                <Link
                  href="/admin"
                  className="min-h-[40px] px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-white flex items-center gap-1.5 transition"
                >
                  <Shield className="h-3.5 w-3.5 text-[#B4F000]" />
                  Admin
                </Link>
              )}

              <button
                type="button"
                onClick={() => updatePrefs({ themeMode: isLight ? "DARK" : "LIGHT" })}
                className="h-10 w-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#B4F000] flex items-center justify-center cursor-pointer transition"
                title={isLight ? t("Modo Nocturno", "Dark Mode") : t("Modo Claro Solar", "Light Mode")}
              >
                {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>

              {!device.isStandalone && (
                <Link
                  href="/instalar"
                  className="h-10 w-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#0EA5E9] flex items-center justify-center transition"
                  title="Instalar App Vekto Drive"
                >
                  <Download className="h-4 w-4" />
                </Link>
              )}

              {passenger && mode === "PASAJERO" && (
                <button
                  type="button"
                  onClick={() => setShowProfileModal(true)}
                  className="h-10 w-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white flex items-center justify-center cursor-pointer transition"
                  title="Mi perfil"
                >
                  <UserCheck className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => handleLogout("")}
                className="h-10 w-10 rounded-full bg-white/[0.06] hover:bg-[#EF4444]/20 border border-white/10 text-[#94A3B8] hover:text-red-300 flex items-center justify-center cursor-pointer transition"
                title="Cerrar sesión"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>

            {/* Botón Menú Móvil Compacto (elimina cualquier colisión en teléfonos) */}
            <button
              type="button"
              onClick={() => setShowMobileMenu((v) => !v)}
              aria-label="Abrir menú"
              className="sm:hidden h-9 w-9 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/10 text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              {showMobileMenu ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Menú desplegable limpio en Móvil */}
        {showMobileMenu && (
          <div className="sm:hidden border-t border-white/10 bg-[#0B1120] px-3.5 py-3 space-y-1.5 shadow-2xl">
            <button
              type="button"
              onClick={() => {
                setShowSettingsModal(true);
                setShowMobileMenu(false);
              }}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-white/[0.08] text-white text-xs font-bold flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Settings className="h-4 w-4 text-[#B4F000]" />
                {t("Configuraciones, Sonidos e Idioma", "Settings, Sounds & Language")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                updatePrefs({ themeMode: isLight ? "DARK" : "LIGHT" });
                setShowMobileMenu(false);
              }}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-white/[0.05] text-white text-xs font-bold flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                {isLight ? (
                  <Moon className="h-4 w-4 text-[#B4F000]" />
                ) : (
                  <Sun className="h-4 w-4 text-[#B4F000]" />
                )}
                {isLight
                  ? t("Activar Modo Nocturno", "Switch to Dark Mode")
                  : t("Activar Modo Claro Solar", "Switch to Light Mode")}
              </span>
            </button>

            {passenger && mode === "PASAJERO" && (
              <button
                type="button"
                onClick={() => {
                  setShowProfileModal(true);
                  setShowMobileMenu(false);
                }}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-white/[0.05] text-white text-xs font-bold flex items-center gap-2.5"
              >
                <UserCheck className="h-4 w-4 text-[#10B981]" />
                Mi Perfil y Contactos SOS
              </button>
            )}

            {!device.isStandalone && (
              <Link
                href="/instalar"
                onClick={() => setShowMobileMenu(false)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0EA5E9]/15 border border-[#0EA5E9]/30 text-[#0EA5E9] text-xs font-bold flex items-center gap-2.5"
              >
                <Download className="h-4 w-4" />
                Instalar App Vekto Drive
              </Link>
            )}

            <Link
              href="/admin"
              onClick={() => setShowMobileMenu(false)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-white/[0.05] text-[#B4F000] text-xs font-bold flex items-center gap-2.5"
            >
              <Shield className="h-4 w-4" />
              Centro de Control Admin
            </Link>

            <button
              type="button"
              onClick={() => handleLogout("")}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#EF4444]/15 text-red-300 text-xs font-bold flex items-center gap-2.5 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              Cerrar Sesión
            </button>
          </div>
        )}
      </header>

      {/* Experiencia Principal Adaptativa (Móvil/Tablet vs PC) */}
      <main className="flex-1 relative">
        {mode === "PASAJERO" ? (
          <PassengerRideExperience
            config={config}
            city={activeCity}
            passenger={effectivePassenger}
            sessionId={sessionId}
            isLightTheme={isLight}
            onPassengerUpdated={(next) => setPassenger(next)}
            onSessionKicked={(reason) => handleLogout(reason)}
          />
        ) : driver && driver.estado_verificacion !== "APROBADO" ? (
          <DriverSlaStatusScreen
            config={config}
            driver={driver}
            onRefreshStatus={loadConfigAndRefresh}
            onOpenSupportChat={() => setShowSupportDrawer(true)}
            onDriverUpdated={(next) => setDriver(next)}
          />
        ) : driver ? (
          <DriverRadarExperience
            config={config}
            city={activeCity}
            driver={driver}
            vehicle={driverVehicles[0] || null}
            sessionId={sessionId}
            isLightTheme={isLight}
            onDriverUpdated={(next) => setDriver(next)}
            onSessionKicked={(reason) => handleLogout(reason)}
            onLogout={() => handleLogout("")}
            onOpenSettings={() => setShowSettingsModal(true)}
          />
        ) : null}
      </main>

      {/* Botón Flotante Elegante de Soporte en Vivo (Perfectamente centrado en todos los dispositivos) */}
      {g.feature_chat_soporte && (
        <button
          type="button"
          onClick={() => setShowSupportDrawer(true)}
          style={{
            bottom:
              mode === "CONDUCTOR"
                ? "calc(4.75rem + env(safe-area-inset-bottom, 0px))"
                : "calc(1.25rem + env(safe-area-inset-bottom, 0px))",
          }}
          className="fixed right-4 z-40 h-11 px-4 rounded-full bg-[#059669] hover:bg-emerald-600 text-white font-display font-extrabold text-xs leading-none shadow-[0_10px_28px_rgba(5,150,105,0.4)] inline-flex items-center justify-center gap-2 cursor-pointer transition"
        >
          <MessageCircleHeart className="h-4 w-4 shrink-0" />
          <span>{t("Soporte", "Support")}</span>
        </button>
      )}

      {showSettingsModal && (
        <SettingsModal
          isLight={isLight}
          isDriverMode={mode === "CONDUCTOR"}
          onSyncDriverNav={
            driver
              ? async (pref: NavAppPreference) => {
                  try {
                    const updated = await repo.updateDriverNavPreference(driver.conductor_id, pref);
                    setDriver(updated);
                  } catch {
                    // non-fatal
                  }
                }
              : undefined
          }
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showProfileModal && passenger && (
        <PassengerProfileModal
          config={config}
          passenger={passenger}
          onClose={() => setShowProfileModal(false)}
          onUpdated={(next) => setPassenger(next)}
        />
      )}

      {showSupportDrawer && (
        <SupportChatDrawer
          config={config}
          userId={activeUserId}
          userRole={mode}
          defaultCategory={
            mode === "CONDUCTOR" && driver?.estado_verificacion !== "APROBADO"
              ? "VERIFICACION_48H"
              : "OTRO"
          }
          onClose={() => setShowSupportDrawer(false)}
        />
      )}
    </div>
  );
}
