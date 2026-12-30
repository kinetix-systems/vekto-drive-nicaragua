"use client";

import React, { useCallback, useEffect, useState } from "react";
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

export function MovilidadShell() {
  const repo = getVektoRepository();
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

  const loadConfigAndRefresh = useCallback(async () => {
    const cfg = await repo.getAppConfig();
    setConfig(cfg);
    if (driver) {
      try {
        const st = await repo.getDriverStatus(driver.conductor_id);
        setDriver(st.conductor);
        setDriverVehicles(st.vehiculos);
      } catch {
        // ignore if driver removed
      }
    }
  }, [repo, driver?.conductor_id]);

  useEffect(() => {
    loadConfigAndRefresh();
    const unsub = subscribeSandboxSync(() => {
      loadConfigAndRefresh();
    });
    return () => unsub();
  }, [loadConfigAndRefresh]);

  if (!config) {
    return (
      <div className="min-h-screen bg-[#0B1120] text-[#F8FAFC] flex flex-col items-center justify-center gap-4">
        <VektoLogo size={64} />
        <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
          <RefreshCw className="h-4 w-4 text-[#B4F000] animate-spin" />
          Cargando Vekto Drive Nicaragua...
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
      <div className="min-h-screen bg-[#0B1120] text-[#F8FAFC] flex items-center justify-center p-6 text-center">
        <div className="max-w-sm space-y-4">
          <div className="flex justify-center">
            <VektoLogo size={64} logoUrl={g.logo_url} />
          </div>
          <div className="h-12 w-12 rounded-2xl mx-auto flex items-center justify-center bg-[#B4F000]/15 text-[#B4F000]">
            <Wrench className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-display font-extrabold">{g.app_nombre} en Mantenimiento</h1>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Estamos aplicando mejoras para darte un mejor servicio en Nicaragua. Volvemos en minutos.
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
          }}
          onDriverLogin={(_token, drv, vehs) => {
            setDriver(drv);
            setDriverVehicles(vehs);
            setSelectedCityId(drv.ciudad_id);
            setMode("CONDUCTOR");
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
      className="min-h-screen flex flex-col"
      style={{
        backgroundColor: isLight ? "#F8FAFC" : "#0B1120",
        color: isLight ? "#0F172A" : "#F8FAFC",
      }}
    >
      <InstallPwaBanner />

      {/* Header Obsidiana Vekto (#0B1120) con Isotipo V Oficial */}
      <header className="sticky top-0 z-30 px-4 py-2.5 bg-[#0B1120] border-b border-[#1E293B] text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <VektoLogo size={38} logoUrl={g.logo_url} />
          <div className="min-w-0">
            <div className="text-sm font-display font-extrabold tracking-tight leading-tight flex items-center gap-1">
              <span>VEKTO</span>
              <span className="text-[#059669]">DRIVE</span>
            </div>
            <select
              value={activeCity.ciudad_id}
              onChange={(e) => setSelectedCityId(e.target.value)}
              className="text-[11px] font-semibold bg-transparent text-[#94A3B8] focus:outline-none cursor-pointer"
            >
              {config.ciudades
                .filter((c) => c.activa)
                .map((c) => (
                  <option key={c.ciudad_id} value={c.ciudad_id} className="bg-[#0B1120] text-white">
                    📍 {c.nombre_ciudad}, NI
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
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
            className="min-h-[40px] px-3 rounded-xl bg-[#B4F000] text-[#0B1120] text-xs font-display font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            {mode === "PASAJERO" ? (
              <>
                <Bike className="h-4 w-4" /> Conductor
              </>
            ) : (
              <>
                <User className="h-4 w-4" /> Pasajero
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setThemeOverride(isLight ? "DARK" : "LIGHT")}
            className="min-h-[40px] px-2.5 rounded-xl bg-[#151E32] border border-[#1E293B] text-[#B4F000] cursor-pointer"
            title={isLight ? "Cambiar a Modo Nocturno" : "Cambiar a Modo Claro Solar"}
          >
            {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          <a
            href="/instalar"
            className="min-h-[40px] px-2.5 rounded-xl bg-[#151E32] border border-[#1E293B] text-[#0EA5E9] flex items-center justify-center"
            title="Instalar App Vekto Drive"
          >
            <Download className="h-4 w-4" />
          </a>

          {passenger && mode === "PASAJERO" && (
            <button
              type="button"
              onClick={() => setShowProfileModal(true)}
              className="min-h-[40px] px-2.5 rounded-xl bg-[#151E32] border border-[#1E293B] text-white cursor-pointer"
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
            }}
            className="min-h-[40px] px-2.5 rounded-xl bg-[#151E32] border border-[#1E293B] text-[#94A3B8] hover:text-white cursor-pointer"
            title="Cerrar sesión"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Banner Volt Lima (#B4F000) con texto Obsidiana (#0B1120) */}
      <div className="px-4 py-1.5 text-[11px] font-display font-extrabold text-center bg-[#B4F000] text-[#0B1120]">
        {mode === "CONDUCTOR" ? g.banner_conductor_texto : g.banner_pasajero_texto}
      </div>

      {/* Experiencia Principal */}
      <main className="flex-1">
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

      {/* Botón Flotante Permanente de Chat de Soporte en Vivo (Esmeralda Ruta #059669) */}
      {g.feature_chat_soporte && (
        <button
          type="button"
          onClick={() => setShowSupportDrawer(true)}
          className="fixed bottom-4 right-4 z-40 min-h-[48px] px-4 rounded-full bg-[#059669] hover:bg-emerald-600 text-white font-display font-extrabold text-xs shadow-2xl flex items-center gap-2 cursor-pointer"
        >
          <MessageCircleHeart className="h-5 w-5" />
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
