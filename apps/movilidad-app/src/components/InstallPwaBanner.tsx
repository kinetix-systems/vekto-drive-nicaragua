"use client";

import React, { useEffect, useState } from "react";
import { Download, X, Share } from "lucide-react";
import { VektoLogo } from "./VektoLogo";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallPwaBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Registrar Service Worker oficial PWA
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) {
      setIsInstalled(true);
      return;
    }

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIos(/iphone|ipad|ipod/.test(ua));

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (isInstalled || dismissed) return null;
  if (!deferredPrompt && !isIos) return null;

  return (
    <div className="bg-[#0B1120] border-b border-[#1E293B] px-4 py-2.5 text-white flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <VektoLogo size={32} />
        <div className="min-w-0">
          <div className="text-xs font-display font-extrabold truncate">
            Instalá Vekto Drive en tu teléfono
          </div>
          <div className="text-[10px] text-[#94A3B8] truncate">
            {isIos
              ? "Toca Compartir → Agregar a pantalla de inicio"
              : "App ligera sin Play Store • Acceso en 1 toque"}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {deferredPrompt ? (
          <button
            type="button"
            onClick={async () => {
              await deferredPrompt.prompt();
              const choice = await deferredPrompt.userChoice;
              if (choice.outcome === "accepted") setIsInstalled(true);
              setDeferredPrompt(null);
            }}
            className="px-3 py-1.5 rounded-xl bg-[#B4F000] text-[#0B1120] font-display font-extrabold text-xs flex items-center gap-1 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Instalar
          </button>
        ) : (
          <span className="px-2.5 py-1 rounded-xl bg-[#151E32] text-[#B4F000] text-[10px] font-bold flex items-center gap-1">
            <Share className="h-3 w-3" /> Safari iOS
          </span>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="p-1 text-[#94A3B8] hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
