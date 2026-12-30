"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Smartphone, CheckCircle2, Share, ShieldCheck, ArrowRight } from "lucide-react";
import { VektoLogo } from "@/components/VektoLogo";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function InstallAppPage() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#F8FAFC] flex items-center justify-center p-5">
      <div className="w-full max-w-md rounded-3xl bg-[#151E32] border border-[#1E293B] p-6 space-y-6 shadow-2xl">
        <div className="flex flex-col items-center text-center space-y-3">
          <VektoLogo size={84} />
          <div>
            <h1 className="text-2xl font-display font-extrabold tracking-tight text-white">
              VEKTO <span className="text-[#059669]">DRIVE</span>
            </h1>
            <p className="text-xs text-[#94A3B8] mt-1">
              Tu ruta exacta, al precio justo. • Piloto Nicaragua
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-1.5 text-[11px] font-bold">
            <span className="px-2.5 py-1 rounded-full bg-[#0B1120] text-[#B4F000]">
              VEKTO MOTO C$20/km
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#0B1120] text-[#0EA5E9]">
              VEKTO AUTO C$40/km
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#059669]/20 text-[#10B981]">
              0% Comisión Lanzamiento
            </span>
          </div>
        </div>

        {installed ? (
          <div className="p-4 rounded-2xl bg-[#ECFDF5] text-[#065F46] text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-[#10B981] shrink-0" />
            ¡Vekto Drive se instaló en tu teléfono! Búscalo en tu pantalla de inicio.
          </div>
        ) : deferredPrompt ? (
          <button
            type="button"
            onClick={async () => {
              await deferredPrompt.prompt();
              const choice = await deferredPrompt.userChoice;
              if (choice.outcome === "accepted") setInstalled(true);
              setDeferredPrompt(null);
            }}
            className="w-full min-h-[54px] rounded-2xl bg-[#B4F000] hover:bg-lime-300 text-[#0B1120] font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-xl cursor-pointer"
          >
            <Download className="h-5 w-5" />
            Instalar App Vekto Drive Ahora
          </button>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="p-4 rounded-2xl bg-[#0B1120] border border-[#1E293B] space-y-1.5">
              <div className="font-display font-extrabold text-[#B4F000] flex items-center gap-1.5">
                <Smartphone className="h-4 w-4" /> En Android (Chrome / Edge)
              </div>
              <p className="text-[#94A3B8] leading-relaxed">
                1. Tocá los <strong>3 puntitos (⋮)</strong> arriba a la derecha.<br />
                2. Seleccioná <strong>&quot;Instalar aplicación&quot;</strong> o <strong>&quot;Agregar a la pantalla principal&quot;</strong>.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#0B1120] border border-[#1E293B] space-y-1.5">
              <div className="font-display font-extrabold text-[#0EA5E9] flex items-center gap-1.5">
                <Share className="h-4 w-4" /> En iPhone (Safari iOS)
              </div>
              <p className="text-[#94A3B8] leading-relaxed">
                1. Tocá el botón <strong>Compartir</strong> abajo en el centro.<br />
                2. Elegí <strong>&quot;Agregar a inicio&quot;</strong> y tocá <strong>Agregar</strong>.
              </p>
            </div>
          </div>
        )}

        <Link
          href="/"
          className="w-full min-h-[50px] rounded-2xl bg-[#059669] hover:bg-emerald-600 text-white font-display font-extrabold text-sm flex items-center justify-center gap-2"
        >
          Abrir Vekto Drive en el Navegador <ArrowRight className="h-4 w-4" />
        </Link>

        <div className="text-[10px] text-center text-[#94A3B8] flex items-center justify-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
          Aprobación de conductores en menos de 48 horas • Policía 118 • Cruz Roja 128
        </div>
      </div>
    </div>
  );
}
