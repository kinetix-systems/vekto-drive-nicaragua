"use client";

import React, { useState } from "react";
import { Lock, Mail, Sparkles, ArrowRight, AlertCircle } from "lucide-react";
import type { AdminSession } from "@vekto/shared";
import { getVektoRepository } from "@vekto/shared";
import { VektoLogo } from "./VektoLogo";

interface AdminLoginProps {
  onSuccess: (session: AdminSession) => void;
  appName?: string;
}

const DEMO_ROLES = [
  { label: "SuperAdmin", email: "admin@vektodrive.ni", pass: "VektoAdmin2026!" },
  { label: "Validador 48h", email: "validador@vektodrive.ni", pass: "VektoValida2026!" },
  { label: "Soporte", email: "soporte@vektodrive.ni", pass: "VektoSoporte2026!" },
  { label: "Finanzas", email: "finanzas@vektodrive.ni", pass: "VektoFinanzas2026!" },
];

export function AdminLogin({ onSuccess, appName = "Vekto Drive" }: AdminLoginProps) {
  const repo = getVektoRepository();
  const [email, setEmail] = useState("admin@vektodrive.ni");
  const [password, setPassword] = useState("VektoAdmin2026!");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const session = await repo.loginAdmin(email, password);
      onSuccess(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de autenticación");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(163,230,53,0.12),transparent_45%),radial-gradient(circle_at_bottom_left,rgba(16,185,129,0.12),transparent_45%)]" />

      <div className="w-full max-w-md relative z-10">
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-8 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center gap-3 mb-6">
            <VektoLogo size={48} />
            <div>
              <h1 className="text-xl font-display font-extrabold tracking-tight text-white">
                VEKTO <span className="text-[#059669]">ADMIN</span>
              </h1>
              <p className="text-xs text-[#94A3B8]">
                {appName} • Centro de Control Independiente NI
              </p>
            </div>
          </div>

          <div className="mb-6 flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
            <span className="text-slate-400">Motor de Datos</span>
            <span
              className={`font-semibold px-2 py-0.5 rounded-full ${
                repo.mode === "GAS"
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "bg-amber-500/15 text-amber-300"
              }`}
            >
              {repo.mode === "GAS" ? "Google Sheets Live" : "Sandbox Local Sincronizado"}
            </span>
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Correo de Administrador
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-lime-400"
                  placeholder="admin@vektodrive.ni"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-lime-400"
                  placeholder="••••••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
            >
              {loading ? "Verificando acceso..." : "Ingresar al Centro de Control"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {repo.mode === "SANDBOX" && (
            <div className="mt-6 pt-5 border-t border-slate-800">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-2.5">
                <Sparkles className="h-3.5 w-3.5 text-lime-400" />
                <span>Acceso rápido por rol (Modo Demo Piloto):</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ROLES.map((r) => (
                  <button
                    key={r.email}
                    type="button"
                    onClick={() => {
                      setEmail(r.email);
                      setPassword(r.pass);
                    }}
                    className="text-left px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 transition cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-white">{r.label}</div>
                    <div className="text-[10px] text-slate-400 truncate">{r.email}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
