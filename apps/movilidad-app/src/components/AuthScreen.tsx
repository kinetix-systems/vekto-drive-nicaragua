"use client";

import React, { useState } from "react";
import {
  Phone,
  ShieldCheck,
  ArrowRight,
  Bike,
  User,
  KeyRound,
  Sparkles,
  AlertCircle,
  UserPlus,
} from "lucide-react";
import type { AppConfigBundle, Driver, Passenger, Vehicle } from "@vekto/shared";
import { getVektoRepository } from "@vekto/shared";
import { VektoLogo } from "./VektoLogo";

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
  const g = config.global;
  const isLight = g.tema_default === "LIGHT";

  const [tab, setTab] = useState<"PASAJERO" | "CONDUCTOR">("PASAJERO");
  const [phone, setPhone] = useState("+505 8821-4410");
  const [pinOrOtp, setPinOrOtp] = useState("1234");
  const [otpSent, setOtpSent] = useState<string | null>(null);
  const [isRegisteringPax, setIsRegisteringPax] = useState(false);
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [correo, setCorreo] = useState("");
  const [driverPassword, setDriverPassword] = useState("123456");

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
      setError(err instanceof Error ? err.message : "Error enviando OTP");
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
        pin: pinOrOtp,
        otp: pinOrOtp,
        nombre: isRegisteringPax ? nombre : undefined,
        apellido: isRegisteringPax ? apellido : undefined,
        correo: isRegisteringPax ? correo : undefined,
      });
      onPassengerLogin(res.token, res.pasajero);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error al iniciar sesión";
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
      const res = await repo.loginDriver(phone, driverPassword);
      onDriverLogin(res.token, res.conductor, res.vehiculos);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error iniciando sesión de conductor");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-between p-4 sm:p-6 bg-[#0B1120] text-[#F8FAFC]">
      <div className="max-w-md w-full mx-auto my-auto space-y-5">
        {/* Marca Oficial Vekto Drive */}
        <div className="text-center space-y-2.5">
          <div className="flex justify-center">
            <VektoLogo size={76} logoUrl={g.logo_url} />
          </div>
          <h1 className="text-2xl font-display font-extrabold tracking-tight text-white">
            VEKTO <span className="text-[#059669]">DRIVE</span>
          </h1>
          <p className="text-xs text-[#94A3B8]">{g.app_eslogan}</p>
          <div className="inline-block px-3 py-1 rounded-full text-[11px] font-display font-bold bg-[#B4F000]/15 text-[#B4F000] border border-[#B4F000]/30 tabular-nums">
            🇳🇮 VEKTO MOTO C$20/km · VEKTO AUTO C$40/km
          </div>
        </div>

        {/* Tarjeta Auth */}
        <div className="rounded-3xl p-6 border shadow-2xl space-y-5 bg-[#151E32] border-[#1E293B]">
          {/* Switch Modo Pasajero / Conductor */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-black/20">
            <button
              type="button"
              onClick={() => {
                setTab("PASAJERO");
                setPhone("+505 8821-4410");
                setError("");
              }}
              className="min-h-[44px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
              style={
                tab === "PASAJERO"
                  ? { backgroundColor: g.color_primario, color: "#090D16" }
                  : { opacity: 0.7 }
              }
            >
              <User className="h-4 w-4" />
              Soy Pasajero
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("CONDUCTOR");
                setPhone("+505 8412-3301");
                setError("");
              }}
              className="min-h-[44px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
              style={
                tab === "CONDUCTOR"
                  ? { backgroundColor: g.color_primario, color: "#090D16" }
                  : { opacity: 0.7 }
              }
            >
              <Bike className="h-4 w-4" />
              Soy Conductor
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-red-300 text-xs flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {tab === "PASAJERO" ? (
            <form onSubmit={handlePassengerSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold mb-1.5 opacity-85">
                  Teléfono Nicaragua (+505)
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Phone className="h-4 w-4 opacity-50 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+505 8888-0000"
                      className="w-full min-h-[48px] rounded-xl pl-10 pr-3 text-sm bg-black/25 border border-white/10 focus:outline-none focus:border-lime-400"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleRequestOtp}
                    className="px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Enviar OTP
                  </button>
                </div>
                {otpSent && (
                  <p className="text-[11px] text-emerald-400 mt-1">
                    Código OTP Piloto enviado: <strong>{otpSent}</strong>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5 opacity-85">
                  PIN o Código OTP (4 dígitos)
                </label>
                <div className="relative">
                  <KeyRound className="h-4 w-4 opacity-50 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={pinOrOtp}
                    onChange={(e) => setPinOrOtp(e.target.value)}
                    placeholder="1234"
                    className="w-full min-h-[48px] rounded-xl pl-10 pr-3 text-sm bg-black/25 border border-white/10 focus:outline-none focus:border-lime-400"
                  />
                </div>
              </div>

              {isRegisteringPax && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Nombre"
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      className="min-h-[48px] rounded-xl px-3 text-sm bg-black/25 border border-white/10"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Apellido"
                      value={apellido}
                      onChange={(e) => setApellido(e.target.value)}
                      className="min-h-[48px] rounded-xl px-3 text-sm bg-black/25 border border-white/10"
                    />
                  </div>
                  <input
                    type="email"
                    placeholder="Correo electrónico (opcional)"
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                    className="w-full min-h-[48px] rounded-xl px-3 text-sm bg-black/25 border border-white/10"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[50px] rounded-2xl font-black text-sm flex items-center justify-center gap-2 shadow-lg transition cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: g.color_primario, color: "#090D16" }}
              >
                {loading ? "Ingresando..." : isRegisteringPax ? "Crear Cuenta Pasajero" : "Entrar como Pasajero"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsRegisteringPax((v) => !v);
                  if (!isRegisteringPax) setPhone("+505 8");
                }}
                className="w-full text-center text-xs opacity-75 hover:opacity-100 underline cursor-pointer"
              >
                {isRegisteringPax ? "Ya tengo cuenta de pasajero" : "¿Primera vez? Registrarme como pasajero"}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleDriverSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1.5 opacity-85">
                    Teléfono Conductor (+505)
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full min-h-[48px] rounded-xl px-3.5 text-sm bg-black/25 border border-white/10"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5 opacity-85">Contraseña</label>
                  <input
                    type="password"
                    required
                    value={driverPassword}
                    onChange={(e) => setDriverPassword(e.target.value)}
                    className="w-full min-h-[48px] rounded-xl px-3.5 text-sm bg-black/25 border border-white/10"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[50px] rounded-2xl font-black text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                  style={{ backgroundColor: g.color_primario, color: "#090D16" }}
                >
                  {loading ? "Verificando..." : "Entrar a Modo Conductor"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              <div className="pt-3 border-t border-white/10 space-y-2">
                <button
                  type="button"
                  onClick={onOpenDriverWizard}
                  className="w-full min-h-[50px] rounded-2xl border-2 font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                  style={{
                    borderColor: g.color_acento,
                    color: isLight ? g.color_secundario : g.color_acento,
                  }}
                >
                  <UserPlus className="h-4 w-4" />
                  Registrarme como Conductor (0% Comisión • Aprobación &lt;48h)
                </button>
              </div>
            </div>
          )}

          {/* Accesos rápidos piloto */}
          <div className="pt-4 border-t border-white/10 space-y-2">
            <div className="text-[11px] opacity-70 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" style={{ color: g.color_primario }} />
              Accesos rápidos para probar el piloto al instante:
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <button
                type="button"
                onClick={async () => {
                  const res = await repo.authPassenger({ telefono_ni: "+505 8821-4410", pin: "1234" });
                  onPassengerLogin(res.token, res.pasajero);
                }}
                className="p-2.5 rounded-xl bg-black/20 hover:bg-black/30 text-left border border-white/10 cursor-pointer"
              >
                <div className="font-bold">👩 Pasajera Estelí</div>
                <div className="opacity-70 text-[10px]">María José (+505 8821-4410)</div>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await repo.loginDriver("+505 8412-3301", "123456");
                  onDriverLogin(res.token, res.conductor, res.vehiculos);
                }}
                className="p-2.5 rounded-xl bg-black/20 hover:bg-black/30 text-left border border-white/10 cursor-pointer"
              >
                <div className="font-bold">🏍️ Conductor Moto</div>
                <div className="opacity-70 text-[10px]">Bayardo (Aprobado • Estelí)</div>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await repo.loginDriver("+505 8650-7712", "123456");
                  onDriverLogin(res.token, res.conductor, res.vehiculos);
                }}
                className="p-2.5 rounded-xl bg-black/20 hover:bg-black/30 text-left border border-white/10 cursor-pointer"
              >
                <div className="font-bold">🚗 Conductor Carro</div>
                <div className="opacity-70 text-[10px]">Erick (Aprobado • Estelí)</div>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await repo.loginDriver("+505 8920-5514", "123456");
                  onDriverLogin(res.token, res.conductor, res.vehiculos);
                }}
                className="p-2.5 rounded-xl bg-black/20 hover:bg-black/30 text-left border border-white/10 cursor-pointer"
              >
                <div className="font-bold">⏳ En Revisión 48h</div>
                <div className="opacity-70 text-[10px]">Jairo (Matagalpa SLA)</div>
              </button>
            </div>
          </div>
        </div>

        <p className="text-[10px] text-center opacity-55 flex items-center justify-center gap-1">
          <ShieldCheck className="h-3.5 w-3.5" />
          Emergencias NI: Policía {g.telefono_policia} • Cruz Roja {g.telefono_cruz_roja}
        </p>
      </div>
    </div>
  );
}
