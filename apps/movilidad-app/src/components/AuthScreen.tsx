"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Phone,
  ShieldCheck,
  ArrowRight,
  Bike,
  User,
  KeyRound,
  AlertCircle,
  UserPlus,
  Download,
  Monitor,
  Smartphone,
  Tablet,
  Car,
  Package,
} from "lucide-react";
import type { AppConfigBundle, Driver, Passenger, Vehicle } from "@vekto/shared";
import { getVektoRepository } from "@vekto/shared";
import { VektoLogo } from "./VektoLogo";
import { useDeviceProfile } from "@/hooks/useDeviceProfile";

interface AuthScreenProps {
  config: AppConfigBundle;
  onPassengerLogin: (token: string, passenger: Passenger) => void;
  onDriverLogin: (token: string, driver: Driver, vehicles: Vehicle[]) => void;
  onOpenDriverWizard: () => void;
}

export function AuthScreen({
  config,
  onPassengerLogin,
  onDriverLogin,
  onOpenDriverWizard,
}: AuthScreenProps) {
  const repo = getVektoRepository();
  const device = useDeviceProfile();
  const g = config.global;

  const [tab, setTab] = useState<"PASAJERO" | "CONDUCTOR">("PASAJERO");
  const [phone, setPhone] = useState("+505 ");
  const [pinOrOtp, setPinOrOtp] = useState("");
  const [otpSent, setOtpSent] = useState<string | null>(null);
  const [isRegisteringPax, setIsRegisteringPax] = useState(false);
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [correo, setCorreo] = useState("");
  const [driverPassword, setDriverPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleRequestOtp() {
    setError("");
    setLoading(true);
    try {
      const res = await repo.requestPassengerOtp(phone);
      setPhone(res.telefono_ni);
      setOtpSent(res.otp_sandbox);
      setPinOrOtp(res.otp_sandbox);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verifica tu número +505");
    } finally {
      setLoading(false);
    }
  }

  async function handlePassengerSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await repo.authPassenger({
        telefono_ni: phone,
        pin: pinOrOtp || "1234",
        otp: pinOrOtp || "1234",
        nombre: isRegisteringPax ? nombre : undefined,
        apellido: isRegisteringPax ? apellido : undefined,
        correo: isRegisteringPax ? correo : undefined,
      });
      onPassengerLogin(res.token, res.pasajero);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "No se pudo iniciar sesión";
      if (msg.toLowerCase().includes("nombre y apellido")) {
        setIsRegisteringPax(true);
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleDriverSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await repo.loginDriver(phone, driverPassword || "123456");
      onDriverLogin(res.token, res.conductor, res.vehiculos);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Teléfono o contraseña incorrectos");
    } finally {
      setLoading(false);
    }
  }

  const DeviceIcon =
    device.kind === "DESKTOP" ? Monitor : device.kind === "TABLET" ? Tablet : Smartphone;

  return (
    <div className="min-h-[100dvh] bg-[#0B1120] text-[#F8FAFC] flex flex-col lg:grid lg:grid-cols-12 relative overflow-hidden">
      {/* Iluminación ambiental sutil */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(180,240,0,0.09),transparent_48%),radial-gradient(ellipse_at_bottom_right,rgba(14,165,233,0.10),transparent_45%)]" />

      {/* COLUMNA IZQUIERDA (PC / Desktop Showcase) */}
      <div className="hidden lg:flex lg:col-span-7 relative z-10 flex-col justify-between p-12 border-r border-white/[0.06]">
        <div className="flex items-center justify-between">
          <VektoLogo size={46} logoUrl={g.logo_url} showWordmark subBrand="DRIVE" />
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.05] border border-white/10 text-xs text-[#94A3B8]">
            <span className="h-2 w-2 rounded-full bg-[#10B981] animate-pulse" />
            Piloto Activo: Granada • Cobertura Nacional (17 Deptos.)
          </div>
        </div>

        <div className="max-w-xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#B4F000]/10 border border-[#B4F000]/25 text-[#B4F000] text-xs font-display font-bold tracking-wide">
            MOVILIDAD URBANA DE NUEVA GENERACIÓN
          </div>
          <h1 className="text-5xl font-display font-extrabold tracking-[-0.03em] leading-[1.08] text-white">
            Tu ruta exacta,{" "}
            <span className="text-[#B4F000]">al precio justo.</span>
          </h1>
          <p className="text-base text-[#94A3B8] leading-relaxed">
            Lanzamiento piloto en Granada con cobertura preparada para los 17 departamentos de
            Nicaragua: cálculo exacto por kilómetro, búsqueda inteligente de puntos de referencia,
            navegación Waze/Google Maps y escudo de seguridad en vivo.
          </p>

          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="p-4 rounded-2xl bg-[#151E32]/80 border border-white/[0.08]">
              <Bike className="h-5 w-5 text-[#B4F000] mb-2" />
              <div className="text-xs font-display font-extrabold text-white">VEKTO MOTO</div>
              <div className="text-lg font-display font-extrabold tabular-nums text-[#B4F000] mt-0.5">
                C$20<span className="text-xs font-normal text-[#94A3B8]">/km</span>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-[#151E32]/80 border border-white/[0.08]">
              <Car className="h-5 w-5 text-[#10B981] mb-2" />
              <div className="text-xs font-display font-extrabold text-white">VEKTO AUTO</div>
              <div className="text-lg font-display font-extrabold tabular-nums text-[#10B981] mt-0.5">
                C$40<span className="text-xs font-normal text-[#94A3B8]">/km</span>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-[#151E32]/80 border border-white/[0.08]">
              <Package className="h-5 w-5 text-[#0EA5E9] mb-2" />
              <div className="text-xs font-display font-extrabold text-white">VEKTO ENVÍOS</div>
              <div className="text-lg font-display font-extrabold tabular-nums text-[#0EA5E9] mt-0.5">
                C$20<span className="text-xs font-normal text-[#94A3B8]">/km</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[#94A3B8]">
          <div className="flex items-center gap-4">
            <Link
              href="/admin"
              className="px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white font-semibold transition"
            >
              VEKTO ADMIN →
            </Link>
            <Link
              href="/instalar"
              className="inline-flex items-center gap-1.5 text-[#0EA5E9] hover:text-sky-300 font-semibold"
            >
              <Download className="h-3.5 w-3.5" /> Instalar en Android / iOS
            </Link>
          </div>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#10B981]" />
            Emergencias NI: {g.telefono_policia} / {g.telefono_cruz_roja}
          </span>
        </div>
      </div>

      {/* COLUMNA DERECHA (Login / Registro elegante en Móvil, Tablet y PC) */}
      <div className="flex-1 lg:col-span-5 relative z-10 flex flex-col justify-between p-5 sm:p-8 lg:p-10 safe-top safe-bottom">
        {/* Top pill móvil/tablet */}
        <div className="flex items-center justify-between lg:justify-end gap-2">
          <div className="lg:hidden">
            <VektoLogo size={38} logoUrl={g.logo_url} showWordmark subBrand="DRIVE" />
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] text-[#94A3B8] font-medium">
              <DeviceIcon className="h-3.5 w-3.5 text-[#B4F000]" />
              {device.kind === "DESKTOP"
                ? "Escritorio"
                : device.os === "IOS"
                ? "iOS"
                : device.os === "ANDROID"
                ? "Android"
                : "Móvil"}
            </span>
            <Link
              href="/instalar"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#B4F000]/15 border border-[#B4F000]/30 text-[#B4F000] text-[11px] font-bold"
            >
              <Download className="h-3 w-3" /> App
            </Link>
          </div>
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-6 space-y-6">
          {/* Header móvil */}
          <div className="text-center lg:text-left space-y-2">
            <div className="flex justify-center lg:hidden mb-2">
              <VektoLogo size={72} logoUrl={g.logo_url} />
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-white">
              Bienvenido a <span className="text-[#B4F000]">Vekto</span>
            </h2>
            <p className="text-xs sm:text-sm text-[#94A3B8]">
              {tab === "PASAJERO"
                ? "Ingresa con tu número de celular para cotizar y pedir tu Moto o Auto."
                : "Arranca con Vekto Drive: 0% comisión en lanzamiento, 100% para ti."}
            </p>
          </div>

          {/* Tarjeta principal con vidrio oscuro elegante */}
          <div className="rounded-[28px] bg-[#151E32]/90 backdrop-blur-xl border border-white/[0.08] p-6 shadow-[0_24px_64px_rgba(0,0,0,0.45)] space-y-5">
            {/* Switch Pasajero / Conductor */}
            <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[#0B1120] border border-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  setTab("PASAJERO");
                  setError("");
                }}
                className={`min-h-[44px] rounded-xl text-xs font-display font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
                  tab === "PASAJERO"
                    ? "bg-[#B4F000] text-[#0B1120] shadow-md"
                    : "text-[#94A3B8] hover:text-white"
                }`}
              >
                <User className="h-4 w-4" /> Pasajero
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("CONDUCTOR");
                  setError("");
                }}
                className={`min-h-[44px] rounded-xl text-xs font-display font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
                  tab === "CONDUCTOR"
                    ? "bg-[#B4F000] text-[#0B1120] shadow-md"
                    : "text-[#94A3B8] hover:text-white"
                }`}
              >
                <Bike className="h-4 w-4" /> Conductor
              </button>
            </div>

            {error && (
              <div className="p-3.5 rounded-2xl bg-[#EF4444]/10 border border-[#EF4444]/30 text-red-200 text-xs flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#EF4444]" />
                <span>{error}</span>
              </div>
            )}

            {tab === "PASAJERO" ? (
              <form onSubmit={handlePassengerSubmit} className="space-y-4">
                {/* Selector súper visible: Crear Cuenta (prioridad lanzamiento) vs Iniciar Sesión */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRegisteringPax(true);
                      setError("");
                    }}
                    className={`min-h-[44px] px-3 rounded-2xl border-2 text-xs font-display font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      isRegisteringPax
                        ? "bg-[#059669] border-[#10B981] text-white shadow-lg shadow-emerald-500/20"
                        : "bg-[#059669]/15 border-[#10B981]/50 text-[#34D399] hover:bg-[#059669]/25"
                    }`}
                  >
                    <UserPlus className="h-4 w-4 shrink-0" />
                    Crear Cuenta
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsRegisteringPax(false);
                      setError("");
                    }}
                    className={`min-h-[44px] px-3 rounded-2xl border-2 text-xs font-display font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      !isRegisteringPax
                        ? "bg-white/10 border-[#B4F000] text-white"
                        : "bg-[#0B1120] border-white/10 text-[#94A3B8] hover:text-white"
                    }`}
                  >
                    <KeyRound className="h-4 w-4 shrink-0" />
                    Iniciar Sesión
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">
                    Número de Celular
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Phone className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+505 8888-0000"
                        className="w-full min-h-[50px] rounded-2xl pl-10 pr-3.5 text-sm bg-[#0B1120] border border-white/10 text-white placeholder-[#475569] focus:outline-none focus:border-[#B4F000] transition"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleRequestOtp}
                      className="px-4 rounded-2xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-[#B4F000] shrink-0 cursor-pointer transition"
                    >
                      Código
                    </button>
                  </div>
                  {otpSent && (
                    <p className="text-[11px] text-[#10B981] mt-1.5 font-medium">
                      Código de verificación generado: <strong className="tabular-nums">{otpSent}</strong>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">
                    {isRegisteringPax ? "Crea un PIN de Acceso (4 dígitos)" : "PIN de Acceso (4 dígitos)"}
                  </label>
                  <div className="relative">
                    <KeyRound className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      inputMode="numeric"
                      required
                      value={pinOrOtp}
                      onChange={(e) => setPinOrOtp(e.target.value)}
                      placeholder="••••"
                      className="w-full min-h-[50px] rounded-2xl pl-10 pr-3.5 text-sm bg-[#0B1120] border border-white/10 text-white placeholder-[#475569] focus:outline-none focus:border-[#B4F000] transition"
                    />
                  </div>
                </div>

                {isRegisteringPax && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        placeholder="Nombre"
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                        className="min-h-[48px] rounded-2xl px-3.5 text-sm bg-[#0B1120] border border-white/10 text-white placeholder-[#475569]"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Apellido"
                        value={apellido}
                        onChange={(e) => setApellido(e.target.value)}
                        className="min-h-[48px] rounded-2xl px-3.5 text-sm bg-[#0B1120] border border-white/10 text-white placeholder-[#475569]"
                      />
                    </div>
                    <input
                      type="email"
                      placeholder="Correo electrónico (opcional)"
                      value={correo}
                      onChange={(e) => setCorreo(e.target.value)}
                      className="w-full min-h-[48px] rounded-2xl px-3.5 text-sm bg-[#0B1120] border border-white/10 text-white placeholder-[#475569]"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[52px] rounded-2xl bg-[#B4F000] hover:bg-[#c3ff1a] text-[#0B1120] font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#B4F000]/15 transition cursor-pointer disabled:opacity-50"
                >
                  {loading
                    ? "Verificando..."
                    : isRegisteringPax
                    ? "Crear mi Cuenta Pasajero"
                    : "Ingresar con mi Celular"}
                  <ArrowRight className="h-4 w-4" />
                </button>

                {/* Banner rápido para registro de conductores incluso desde vista Pasajero */}
                <div className="pt-2 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={onOpenDriverWizard}
                    className="w-full min-h-[46px] rounded-2xl bg-[#059669]/15 hover:bg-[#059669]/25 border border-[#10B981]/40 text-[#34D399] font-display font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Bike className="h-4 w-4 shrink-0" />
                    ¿Quieres manejar? Regístrate como Conductor (0% Comisión)
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                {/* CTA Principal Prioritario de Registro para Conductores en Lanzamiento */}
                <div className="p-3.5 rounded-2xl bg-[#059669]/15 border-2 border-[#10B981]/60 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-display font-extrabold uppercase tracking-wide text-[#34D399]">
                      🚀 Nuevo Conductor · Lanzamiento
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#B4F000] text-[#0B1120] text-[10px] font-black">
                      0% COMISIÓN
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenDriverWizard}
                    className="w-full min-h-[50px] rounded-xl bg-[#059669] hover:bg-emerald-500 text-white font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4" />
                    Crear Cuenta / Registrarme como Conductor
                  </button>
                  <p className="text-[11px] text-emerald-200/80 text-center">
                    Moto, Carro o Ambos • Verificación rápida en menos de 48 horas
                  </p>
                </div>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-white/10" />
                  <span className="mx-3 text-[11px] font-semibold text-[#94A3B8]">
                    ¿Ya estás registrado? Inicia sesión
                  </span>
                  <div className="flex-grow border-t border-white/10" />
                </div>

                <form onSubmit={handleDriverSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">
                      Número de Celular
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+505 8412-3301"
                      className="w-full min-h-[50px] rounded-2xl px-3.5 text-sm bg-[#0B1120] border border-white/10 text-white placeholder-[#475569] focus:outline-none focus:border-[#B4F000]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">
                      Contraseña
                    </label>
                    <input
                      type="password"
                      required
                      value={driverPassword}
                      onChange={(e) => setDriverPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full min-h-[50px] rounded-2xl px-3.5 text-sm bg-[#0B1120] border border-white/10 text-white placeholder-[#475569] focus:outline-none focus:border-[#B4F000]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[52px] rounded-2xl bg-[#B4F000] hover:bg-[#c3ff1a] text-[#0B1120] font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#B4F000]/15 cursor-pointer"
                  >
                    {loading ? "Ingresando..." : "Ingresar como Conductor"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>

        {/* Footer limpio con acceso a Admin */}
        <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
          <Link href="/admin" className="hover:text-white transition font-semibold">
            Panel Administrativo
          </Link>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            Vekto Cloud En Vivo
          </span>
        </div>
      </div>
    </div>
  );
}
