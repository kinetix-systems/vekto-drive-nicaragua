"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Download,
  Smartphone,
  CheckCircle2,
  Share,
  ShieldCheck,
  ArrowRight,
  Monitor,
  QrCode,
  Sparkles,
} from "lucide-react";
import { VektoLogo } from "@/components/VektoLogo";
import { useDeviceProfile } from "@/hooks/useDeviceProfile";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function InstallAppPage() {
  const device = useDeviceProfile();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [shareUrl, setShareUrl] = useState("https://vekto-drive-app.vercel.app");

  useEffect(() => {
    if (typeof window === "undefined") return;
    setShareUrl(window.location.origin);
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

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&bgcolor=0B1120&color=B4F000&margin=8&data=${encodeURIComponent(
    `${shareUrl}/instalar`
  )}`;

  return (
    <div className="min-h-[100dvh] bg-[#0B1120] text-[#F8FAFC] flex items-center justify-center p-5 relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(180,240,0,0.10),transparent_48%),radial-gradient(circle_at_bottom_left,rgba(14,165,233,0.10),transparent_45%)]" />

      <div className="w-full max-w-lg relative z-10 rounded-[32px] bg-[#151E32]/90 backdrop-blur-xl border border-white/10 p-6 sm:p-8 space-y-6 shadow-[0_24px_70px_rgba(0,0,0,0.55)]">
        <div className="flex flex-col items-center text-center space-y-3">
          <VektoLogo size={88} />
          <div>
            <h1 className="text-3xl font-display font-extrabold tracking-tight text-white">
              VEKTO <span className="text-[#10B981]">DRIVE</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">
              Tu ruta exacta, al precio justo. • Compatible Android, iOS, Tablet y PC
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 text-[11px] font-display font-bold">
            <span className="px-3 py-1 rounded-full bg-[#0B1120] border border-white/10 text-[#B4F000]">
              VEKTO MOTO C$20/km
            </span>
            <span className="px-3 py-1 rounded-full bg-[#0B1120] border border-white/10 text-[#0EA5E9]">
              VEKTO AUTO C$40/km
            </span>
            <span className="px-3 py-1 rounded-full bg-[#059669]/20 border border-[#059669]/40 text-[#10B981]">
              0% Comisión Lanzamiento
            </span>
          </div>
        </div>

        {/* Estado detectado automáticamente */}
        <div className="px-4 py-2.5 rounded-2xl bg-[#0B1120] border border-white/[0.08] flex items-center justify-between text-xs">
          <span className="text-[#94A3B8]">Dispositivo detectado</span>
          <span className="font-display font-extrabold text-[#B4F000] flex items-center gap-1.5">
            {device.kind === "DESKTOP" ? (
              <>
                <Monitor className="h-3.5 w-3.5" /> PC / Escritorio
              </>
            ) : device.os === "IOS" ? (
              <>
                <Smartphone className="h-3.5 w-3.5" /> iPhone / iPad (iOS)
              </>
            ) : (
              <>
                <Smartphone className="h-3.5 w-3.5" /> Android / Móvil
              </>
            )}
          </span>
        </div>

        {installed || device.isStandalone ? (
          <div className="p-4 rounded-2xl bg-[#ECFDF5] text-[#065F46] text-xs font-bold flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-[#10B981] shrink-0" />
            ¡Vekto Drive ya está instalada en tu dispositivo!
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
            className="w-full min-h-[56px] rounded-2xl bg-[#B4F000] hover:bg-[#c3ff1a] text-[#0B1120] font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-xl shadow-[#B4F000]/20 cursor-pointer transition"
          >
            <Download className="h-5 w-5" />
            Instalar App Vekto Drive en 1 Toque
          </button>
        ) : device.kind === "DESKTOP" ? (
          <div className="p-5 rounded-2xl bg-[#0B1120] border border-white/10 flex flex-col sm:flex-row items-center gap-5">
            <img
              src={qrImageUrl}
              alt="QR Instalador Vekto Drive"
              width={148}
              height={148}
              className="rounded-2xl border border-[#B4F000]/30 shrink-0"
            />
            <div className="space-y-2 text-center sm:text-left">
              <div className="text-xs font-display font-extrabold text-[#B4F000] flex items-center justify-center sm:justify-start gap-1.5">
                <QrCode className="h-4 w-4" /> Escaneá desde Android o iPhone
              </div>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Apuntá la cámara de tu teléfono a este código QR para instalar{" "}
                <strong className="text-white">Vekto Drive</strong> al instante sin pasar por tiendas.
              </p>
              <div className="text-[11px] text-[#0EA5E9] font-mono break-all">
                {shareUrl}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-xs">
            {device.os === "IOS" ? (
              <div className="p-4 rounded-2xl bg-[#0B1120] border border-[#0EA5E9]/40 space-y-2">
                <div className="font-display font-extrabold text-[#0EA5E9] flex items-center gap-1.5">
                  <Share className="h-4 w-4" /> Instalar en iPhone / iPad (Safari)
                </div>
                <ol className="text-[#94A3B8] space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>
                    Tocá el ícono <strong className="text-white">Compartir</strong> (cuadro con flecha) en la barra inferior.
                  </li>
                  <li>
                    Deslizá hacia abajo y tocá <strong className="text-white">&quot;Agregar a pantalla de inicio&quot;</strong>.
                  </li>
                  <li>
                    Tocá <strong className="text-[#B4F000]">Agregar</strong> y verás la <strong>V</strong> de Vekto Drive en tu menú.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-[#0B1120] border border-[#B4F000]/40 space-y-2">
                <div className="font-display font-extrabold text-[#B4F000] flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4" /> Instalar en Android (Chrome / Edge)
                </div>
                <ol className="text-[#94A3B8] space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>
                    Tocá el menú <strong className="text-white">(⋮)</strong> arriba a la derecha.
                  </li>
                  <li>
                    Seleccioná <strong className="text-white">&quot;Instalar aplicación&quot;</strong> o <strong className="text-white">&quot;Agregar a la pantalla principal&quot;</strong>.
                  </li>
                  <li>
                    Confirmá y abrí <strong className="text-[#B4F000]">Vekto Drive</strong> como app nativa.
                  </li>
                </ol>
              </div>
            )}
          </div>
        )}

        <Link
          href="/"
          className="w-full min-h-[52px] rounded-2xl bg-[#059669] hover:bg-emerald-600 text-white font-display font-extrabold text-sm flex items-center justify-center gap-2 transition"
        >
          Entrar a Vekto Drive Ahora <ArrowRight className="h-4 w-4" />
        </Link>

        <div className="text-[11px] text-center text-[#94A3B8] flex items-center justify-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[#10B981]" />
          Aprobación de conductores en &lt;48h • Policía 118 • Cruz Roja 128
        </div>
      </div>
    </div>
  );
}
