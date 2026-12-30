"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Lock, Mail, ArrowRight, AlertCircle, ArrowLeft } from "lucide-react";
import type { AdminSession } from "@vekto/shared";
import { getVektoRepository } from "@vekto/shared";
import { VektoLogo } from "./VektoLogo";

interface AdminLoginProps {
  onSuccess: (session: AdminSession) => void;
  appName?: string;
}

export function AdminLogin({ onSuccess, appName = "Vekto Drive" }: AdminLoginProps) {
  const repo = getVektoRepository();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
      setError(err instanceof Error ? err.message : "Credenciales inválidas");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[#0B1120] text-[#F8FAFC] flex items-center justify-center p-4 relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(180,240,0,0.10),transparent_45%),radial-gradient(circle_at_bottom_left,rgba(14,165,233,0.10),transparent_45%)]" />

      <div className="w-full max-w-md relative z-10 space-y-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8] hover:text-white font-semibold transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Volver a Vekto Drive App
        </Link>

        <div className="bg-[#151E32]/90 border border-white/10 rounded-[28px] p-8 shadow-[0_24px_64px_rgba(0,0,0,0.5)] backdrop-blur-xl">
          <div className="flex items-center gap-3.5 mb-6">
            <VektoLogo size={50} />
            <div>
              <h1 className="text-xl font-display font-extrabold tracking-tight text-white">
                VEKTO <span className="text-[#10B981]">ADMIN</span>
              </h1>
              <p className="text-xs text-[#94A3B8]">
                {appName} • Centro de Operaciones Nicaragua
              </p>
            </div>
          </div>

          <div className="mb-6 flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-[#0B1120] border border-white/[0.06] text-xs">
            <span className="text-[#94A3B8]">Estado del Servidor</span>
            <span className="font-bold px-2.5 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] animate-pulse" />
              {repo.mode === "GAS" ? "Google Sheets Live" : "Vekto Cloud En Vivo"}
            </span>
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-2xl bg-[#EF4444]/10 border border-[#EF4444]/30 px-3.5 py-3 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#EF4444]" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">
                Correo Corporativo
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[50px] bg-[#0B1120] border border-white/10 rounded-2xl pl-10 pr-3.5 text-sm text-white placeholder-[#475569] focus:outline-none focus:border-[#B4F000] transition"
                  placeholder="admin@vektodrive.ni"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[50px] bg-[#0B1120] border border-white/10 rounded-2xl pl-10 pr-3.5 text-sm text-white placeholder-[#475569] focus:outline-none focus:border-[#B4F000] transition"
                  placeholder="••••••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[52px] rounded-2xl bg-[#B4F000] hover:bg-[#c3ff1a] text-[#0B1120] font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#B4F000]/15 transition disabled:opacity-60 cursor-pointer"
            >
              {loading ? "Verificando acceso..." : "Ingresar al Centro de Control"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
