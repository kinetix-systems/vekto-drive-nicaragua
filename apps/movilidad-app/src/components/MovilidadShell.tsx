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
} from "lucide-react";
import type { AppConfigBundle, Driver, Passenger, Vehicle } from "@vekto/shared";
import { getVektoRepository, subscribeSandboxSync } from "@vekto/shared";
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
  const [config, setConfig] = useState<AppConfigBundle | null>(null);
  const [mode, setMode] = useState<"PASAJERO" | "CONDUCTOR">("PASAJERO");
  const [selectedCityId, setSelectedCityId] = useState<string>("ESTELI");
  const [themeOverride, setThemeOverride] = useState<"LIGHT" | "DARK" | null>(null);

  const [passenger, setPassenger] = useState<Passenger | null>(null);
  const [driver, setDriver] = useState<Driver | null>(null);
  const [driverVehicles, setDriverVehicles] = useState<Vehicle[]>([]);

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
        };
        if (parsed.passenger) setPassenger(parsed.passenger);
        if (parsed.driver) setDriver(parsed.driver);
        if (parsed.vehicles) setDriverVehicles(parsed.vehicles);
        if (parsed.mode) setMode(parsed.mode);
        if (parsed.cityId) setSelectedCityId(parsed.cityId);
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
    }) => {
      try {
        window.localStorage.setItem(USER_SESSION_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    },
    []
  );

  const loadConfigAndRefresh = useCallback(async () => {
    try {
      const cfg = await repo.getAppConfig();
      setConfig(cfg);
      if (driver) {
        try {
          const st = await repo.getDriverStatus(driver.conductor_id);
          setDriver(st.conductor);
          setDriverVehicles(st.vehiculos);
        } catch {
          // ignore
        }
      }
    } catch {
      // keep last loaded state on transient blip
    }
  }, [repo, driver?.conductor_id]);

  useEffect(() => {
    loadConfigAndRefresh();
    const unsub = subscribeSandboxSync(() => {
      loadConfigAndRefresh();
    });
    const poll = setInterval(() => loadConfigAndRefresh(), 12000);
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
  const activeTheme = themeOverride || g.tema_default || "LIGHT";
  const isLight = activeTheme === "LIGHT";
  const activeCity =
    config.ciudades.find((c) => c.ciudad_id === selectedCityId) || config.ciudades[0];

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
        onCompleted={(_token, newDriver, newVehicle) => {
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
          onPassengerLogin={(_token, pax) => {
            setPassenger(pax);
            setMode("PASAJERO");
            persistSession({
              mode: "PASAJERO",
              passenger: pax,
              driver,
              vehicles: driverVehicles,
              cityId: selectedCityId,
            });
          }}
          onDriverLogin={(_token, drv, vehs) => {
            setDriver(drv);
            setDriverVehicles(vehs);
            setSelectedCityId(drv.ciudad_id);
            setMode("CONDUCTOR");
            persistSession({
              mode: "CONDUCTOR",
              passenger,
              driver: drv,
              vehicles: vehs,
              cityId: drv.ciudad_id,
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
        backgroundColor: isLight ? "#F8FAFC" : "#0B1120",
        color: isLight ? "#0F172A" : "#F8FAFC",
      }}
    >
      <InstallPwaBanner />

      {/* Header Flotante Glass Elegante (Obsidiana Translúcida) */}
      <header className="sticky top-0 z-30 safe-top bg-[#0B1120]/92 backdrop-blur-xl border-b border-white/[0.08] text-white">
        <div className="max-w-[1600px] mx-auto px-3.5 sm:px-5 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <VektoLogo size={36} logoUrl={g.logo_url} />
            <div className="min-w-0">
              <div className="text-sm font-display font-extrabold tracking-tight leading-none flex items-center gap-1">
                <span>VEKTO</span>
                <span className="text-[#10B981]">DRIVE</span>
              </div>
              <select
                value={activeCity.ciudad_id}
                onChange={(e) => setSelectedCityId(e.target.value)}
                className="text-[11px] font-medium bg-transparent text-[#94A3B8] hover:text-white focus:outline-none cursor-pointer mt-0.5"
              >
                {config.ciudades
                  .filter((c) => c.activa)
                  .map((c) => (
                    <option key={c.ciudad_id} value={c.ciudad_id} className="bg-[#0B1120] text-white">
                      📍 {c.nombre_ciudad}, Nicaragua
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Switch Pasajero <-> Conductor */}
            <button
              type="button"
              onClick={() => {
                if (mode === "PASAJERO") {
                  if (driver) setMode("CONDUCTOR");
                  else setShowDriverWizard(true);
                } else {
                  setMode("PASAJERO");
                }
              }}
              className="min-h-[40px] px-3.5 rounded-full bg-[#B4F000] hover:bg-[#c3ff1a] text-[#0B1120] text-xs font-display font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              {mode === "PASAJERO" ? (
                <>
                  <Bike className="h-4 w-4" />
                  <span className="hidden xs:inline">Conductor</span>
                </>
              ) : (
                <>
                  <User className="h-4 w-4" />
                  <span className="hidden xs:inline">Pasajero</span>
                </>
              )}
            </button>

            {/* Acceso directo Admin visible en PC / Tablet */}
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
              onClick={() => setThemeOverride(isLight ? "DARK" : "LIGHT")}
              className="h-10 w-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#B4F000] flex items-center justify-center cursor-pointer transition"
              title={isLight ? "Modo Nocturno" : "Modo Claro Solar"}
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
              onClick={() => {
                setPassenger(null);
                setDriver(null);
                setDriverVehicles([]);
                try {
                  window.localStorage.removeItem(USER_SESSION_KEY);
                } catch {
                  // ignore
                }
              }}
              className="h-10 w-10 rounded-full bg-white/[0.06] hover:bg-[#EF4444]/20 border border-white/10 text-[#94A3B8] hover:text-red-300 flex items-center justify-center cursor-pointer transition"
              title="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Experiencia Principal Adaptativa (Móvil/Tablet vs PC) */}
      <main className="flex-1 relative">
        {mode === "PASAJERO" ? (
          <PassengerRideExperience
            config={config}
            city={activeCity}
            passenger={effectivePassenger}
            isLightTheme={isLight}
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
            isLightTheme={isLight}
            onDriverUpdated={(next) => setDriver(next)}
          />
        ) : null}
      </main>

      {/* Botón Flotante Elegante de Soporte en Vivo */}
      {g.feature_chat_soporte && (
        <button
          type="button"
          onClick={() => setShowSupportDrawer(true)}
          className="fixed bottom-5 right-5 z-40 h-12 px-4 rounded-full bg-[#059669] hover:bg-emerald-600 text-white font-display font-extrabold text-xs shadow-[0_12px_32px_rgba(5,150,105,0.4)] flex items-center gap-2 cursor-pointer transition safe-bottom"
        >
          <MessageCircleHeart className="h-4 w-4" />
          Soporte
        </button>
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
