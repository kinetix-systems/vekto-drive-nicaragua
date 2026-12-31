"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { NavAppPreference } from "@vekto/shared";
import {
  synthesizeVektoSound,
  unlockVektoAudio,
  type SoundProfile,
  type VektoSoundEvent,
} from "./sounds";

export type AppLanguage = "es" | "en";
export type ThemeModePref = "AUTO" | "LIGHT" | "DARK";
export type AppSkin =
  | "VEKTO_VOLT"
  | "GRANADA_COLONIAL"
  | "ESMERALDA_ECO"
  | "NOCHE_NEON"
  | "CARBON_PLATINUM";

export interface AppPreferences {
  lang: AppLanguage;
  themeMode: ThemeModePref;
  skin: AppSkin;
  navApp: NavAppPreference;
  soundsEnabled: boolean;
  soundVolume: number; // 0.2 - 1.0
  soundProfile: SoundProfile;
  vibrationEnabled: boolean;
  soundNewRide: boolean;
  soundMessages: boolean;
  soundNotifications: boolean;
  soundTripEvents: boolean;
  keepScreenAwake: boolean;
  autoOpenNav: boolean;
  largeTextMode: boolean;
  showUsdReference: boolean;
}

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  lang: "es",
  themeMode: "AUTO",
  skin: "VEKTO_VOLT",
  navApp: "WAZE",
  soundsEnabled: true,
  soundVolume: 0.85,
  soundProfile: "VEKTO_PRO",
  vibrationEnabled: true,
  soundNewRide: true,
  soundMessages: true,
  soundNotifications: true,
  soundTripEvents: true,
  keepScreenAwake: true,
  autoOpenNav: false,
  largeTextMode: false,
  showUsdReference: false,
};

export interface SkinPalette {
  id: AppSkin;
  nameEs: string;
  nameEn: string;
  accent: string;
  accentText: string;
  headerBg: string;
  lightBg: string;
  darkBg: string;
  previewGradient: string;
}

export const APP_SKINS: SkinPalette[] = [
  {
    id: "VEKTO_VOLT",
    nameEs: "Vekto Volt (Oficial)",
    nameEn: "Vekto Volt (Official)",
    accent: "#B4F000",
    accentText: "#0B1120",
    headerBg: "#0B1120",
    lightBg: "#F8FAFC",
    darkBg: "#0B1120",
    previewGradient: "linear-gradient(135deg, #0B1120 0%, #151E32 60%, #B4F000 100%)",
  },
  {
    id: "GRANADA_COLONIAL",
    nameEs: "Granada Colonial",
    nameEn: "Colonial Granada",
    accent: "#F59E0B",
    accentText: "#0B1120",
    headerBg: "#172554",
    lightBg: "#FFFBEB",
    darkBg: "#0F172A",
    previewGradient: "linear-gradient(135deg, #172554 0%, #1E3A8A 60%, #F59E0B 100%)",
  },
  {
    id: "ESMERALDA_ECO",
    nameEs: "Esmeralda Eco",
    nameEn: "Emerald Eco",
    accent: "#10B981",
    accentText: "#06281E",
    headerBg: "#064E3B",
    lightBg: "#ECFDF5",
    darkBg: "#042F2E",
    previewGradient: "linear-gradient(135deg, #064E3B 0%, #059669 60%, #34D399 100%)",
  },
  {
    id: "NOCHE_NEON",
    nameEs: "Noche AMOLED Cian",
    nameEn: "AMOLED Neon Cyan",
    accent: "#0EA5E9",
    accentText: "#020617",
    headerBg: "#020617",
    lightBg: "#F0F9FF",
    darkBg: "#000000",
    previewGradient: "linear-gradient(135deg, #000000 0%, #0F172A 60%, #0EA5E9 100%)",
  },
  {
    id: "CARBON_PLATINUM",
    nameEs: "Ejecutivo Platino",
    nameEn: "Executive Platinum",
    accent: "#E2E8F0",
    accentText: "#0F172A",
    headerBg: "#111827",
    lightBg: "#F3F4F6",
    darkBg: "#09090B",
    previewGradient: "linear-gradient(135deg, #111827 0%, #374151 60%, #E2E8F0 100%)",
  },
];

export function getSkinPalette(skin: AppSkin): SkinPalette {
  return APP_SKINS.find((s) => s.id === skin) || APP_SKINS[0];
}

const PREFS_STORAGE_KEY = "VEKTO_APP_PREFS_V1";

interface AppPreferencesContextValue {
  prefs: AppPreferences;
  skinPalette: SkinPalette;
  updatePrefs: (partial: Partial<AppPreferences>) => void;
  resetPrefs: () => void;
  playSound: (event: VektoSoundEvent, forcePreview?: boolean) => void;
  t: (es: string, en: string) => string;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(null);

export function AppPreferencesProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<AppPreferences>(DEFAULT_APP_PREFERENCES);

  // Cargar preferencias guardadas en localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AppPreferences>;
        setPrefs((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore
    }
  }, []);

  // Desbloquear Web Audio API en el primer gesto del usuario
  useEffect(() => {
    const unlock = () => unlockVektoAudio();
    window.addEventListener("pointerdown", unlock, { passive: true, once: true });
    window.addEventListener("keydown", unlock, { passive: true, once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // Aplicar atributo de idioma y modo texto grande al documento
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = prefs.lang === "en" ? "en" : "es-NI";
    document.documentElement.style.fontSize = prefs.largeTextMode ? "112%" : "";
  }, [prefs.lang, prefs.largeTextMode]);

  // Mantener pantalla encendida (Screen Wake Lock API) para conductores/viajes
  useEffect(() => {
    if (!prefs.keepScreenAwake || typeof navigator === "undefined") return;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
    };
    if (!nav.wakeLock) return;
    let sentinel: { release: () => Promise<void> } | null = null;
    let active = true;

    const acquire = async () => {
      try {
        if (active && !document.hidden) {
          sentinel = await nav.wakeLock!.request("screen");
        }
      } catch {
        // algunos navegadores restringen wakeLock sin batería/gesto
      }
    };

    acquire();
    const onVis = () => {
      if (!document.hidden) acquire();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVis);
      sentinel?.release().catch(() => {});
    };
  }, [prefs.keepScreenAwake]);

  const updatePrefs = useCallback((partial: Partial<AppPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...partial };
      try {
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const resetPrefs = useCallback(() => {
    setPrefs(DEFAULT_APP_PREFERENCES);
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(DEFAULT_APP_PREFERENCES));
    } catch {
      // ignore
    }
  }, []);

  const playSound = useCallback(
    (event: VektoSoundEvent, forcePreview = false) => {
      if (!forcePreview) {
        if (!prefs.soundsEnabled) return;
        if ((event === "NEW_RIDE" || event === "NEW_OFFER") && !prefs.soundNewRide) return;
        if (event === "MESSAGE" && !prefs.soundMessages) return;
        if (event === "NOTIFICATION" && !prefs.soundNotifications) return;
        if (
          (event === "RIDE_ACCEPTED" ||
            event === "DRIVER_ARRIVED" ||
            event === "RIDE_COMPLETED" ||
            event === "CANCEL_OR_ALERT") &&
          !prefs.soundTripEvents
        ) {
          return;
        }
      }
      synthesizeVektoSound(event, {
        volume: prefs.soundVolume,
        profile: prefs.soundProfile,
        vibrate: prefs.vibrationEnabled,
      });
    },
    [prefs]
  );

  const t = useCallback(
    (es: string, en: string) => (prefs.lang === "en" ? en : es),
    [prefs.lang]
  );

  const skinPalette = getSkinPalette(prefs.skin);

  return (
    <AppPreferencesContext.Provider
      value={{ prefs, skinPalette, updatePrefs, resetPrefs, playSound, t }}
    >
      {children}
    </AppPreferencesContext.Provider>
  );
}

export function useAppPreferences(): AppPreferencesContextValue {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    return {
      prefs: DEFAULT_APP_PREFERENCES,
      skinPalette: APP_SKINS[0],
      updatePrefs: () => {},
      resetPrefs: () => {},
      playSound: () => {},
      t: (es) => es,
    };
  }
  return ctx;
}
