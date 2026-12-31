"use client";

import React from "react";
import {
  X,
  Volume2,
  VolumeX,
  Sun,
  Moon,
  Sparkles,
  Globe,
  Navigation,
  Smartphone,
  Vibrate,
  Palette,
  DollarSign,
  Type,
  RotateCcw,
  Play,
  Check,
  SlidersHorizontal,
} from "lucide-react";
import type { NavAppPreference } from "@vekto/shared";
import {
  APP_SKINS,
  useAppPreferences,
  type AppLanguage,
  type ThemeModePref,
} from "@/lib/preferences";
import type { SoundProfile, VektoSoundEvent } from "@/lib/sounds";

interface SettingsModalProps {
  isLight: boolean;
  isDriverMode?: boolean;
  onSyncDriverNav?: (pref: NavAppPreference) => Promise<void> | void;
  onClose: () => void;
}

export function SettingsModal({
  isLight,
  isDriverMode = false,
  onSyncDriverNav,
  onClose,
}: SettingsModalProps) {
  const { prefs, skinPalette, updatePrefs, resetPrefs, playSound, t } = useAppPreferences();

  const cardBg = isLight ? "#FFFFFF" : "#0F172A";
  const subBg = isLight ? "#F8FAFC" : "#151E32";
  const borderColor = isLight ? "#E2E8F0" : "#1E293B";
  const textPrimary = isLight ? "#0F172A" : "#F8FAFC";
  const textSecondary = isLight ? "#475569" : "#94A3B8";

  const previewItems: Array<{ event: VektoSoundEvent; labelEs: string; labelEn: string }> = [
    { event: "NEW_RIDE", labelEs: "Viaje nuevo", labelEn: "New ride" },
    { event: "NEW_OFFER", labelEs: "Nueva oferta", labelEn: "New offer" },
    { event: "MESSAGE", labelEs: "Mensaje chat", labelEn: "Chat message" },
    { event: "NOTIFICATION", labelEs: "Notificación", labelEn: "Notification" },
    { event: "DRIVER_ARRIVED", labelEs: "Llegada", labelEn: "Arrival" },
    { event: "RIDE_COMPLETED", labelEs: "Finalizado", labelEn: "Completed" },
  ];

  async function handleSelectNav(nav: NavAppPreference) {
    updatePrefs({ navApp: nav });
    if (onSyncDriverNav) {
      await onSyncDriverNav(nav);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="w-full max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden"
        style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ backgroundColor: skinPalette.headerBg, borderColor: "rgba(255,255,255,0.1)" }}
        >
          <div className="flex items-center gap-2.5 text-white">
            <div
              className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: skinPalette.accent, color: skinPalette.accentText }}
            >
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-display font-extrabold leading-tight">
                {t("Configuraciones y Ajustes", "Settings & Preferences")}
              </div>
              <div className="text-[11px] text-slate-300">
                {t(
                  "Sonidos, idioma, tema visual, navegador y comodidad",
                  "Sounds, language, visual theme, GPS navigator & comfort"
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            aria-label={t("Cerrar", "Close")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Contenido scrollable */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* 1. IDIOMA / LANGUAGE */}
          <section
            className="rounded-2xl border p-4 space-y-3"
            style={{ backgroundColor: subBg, borderColor }}
          >
            <div className="text-xs font-display font-extrabold flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#0EA5E9]" />
              {t("Idioma de la Aplicación", "App Language")}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "es" as AppLanguage, flag: "🇳🇮", title: "Español", sub: "Nicaragua" },
                  { id: "en" as AppLanguage, flag: "🇺🇸", title: "English", sub: "International / Tourists" },
                ] as const
              ).map((item) => {
                const active = prefs.lang === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updatePrefs({ lang: item.id })}
                    style={{
                      backgroundColor: active ? skinPalette.headerBg : cardBg,
                      borderColor: active ? skinPalette.accent : borderColor,
                      color: active ? "#FFFFFF" : textPrimary,
                    }}
                    className="p-3 rounded-xl border-2 text-left transition cursor-pointer flex items-center justify-between"
                  >
                    <div>
                      <div className="text-xs font-extrabold">
                        {item.flag} {item.title}
                      </div>
                      <div className="text-[10px] opacity-75">{item.sub}</div>
                    </div>
                    {active && <Check className="h-4 w-4 shrink-0" style={{ color: skinPalette.accent }} />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. MODO VISUAL + TEMAS / FONDOS */}
          <section
            className="rounded-2xl border p-4 space-y-3.5"
            style={{ backgroundColor: subBg, borderColor }}
          >
            <div className="text-xs font-display font-extrabold flex items-center gap-2">
              <Palette className="h-4 w-4 text-[#10B981]" />
              {t("Apariencia y Tema de Fondo", "Appearance & Visual Theme")}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "LIGHT" as ThemeModePref, icon: <Sun className="h-3.5 w-3.5" />, es: "Claro", en: "Light" },
                  { id: "DARK" as ThemeModePref, icon: <Moon className="h-3.5 w-3.5" />, es: "Oscuro", en: "Dark" },
                  { id: "AUTO" as ThemeModePref, icon: <Sparkles className="h-3.5 w-3.5" />, es: "Auto", en: "Auto" },
                ] as const
              ).map((m) => {
                const active = prefs.themeMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updatePrefs({ themeMode: m.id })}
                    style={{
                      backgroundColor: active ? skinPalette.accent : cardBg,
                      color: active ? skinPalette.accentText : textPrimary,
                      borderColor: active ? skinPalette.accent : borderColor,
                    }}
                    className="min-h-[42px] rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    {m.icon}
                    {t(m.es, m.en)}
                  </button>
                );
              })}
            </div>

            <div>
              <div className="text-[11px] font-bold mb-2" style={{ color: textSecondary }}>
                {t("Estilo visual y colores de fondo", "Theme & background palette")}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {APP_SKINS.map((sk) => {
                  const active = prefs.skin === sk.id;
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      onClick={() => updatePrefs({ skin: sk.id })}
                      style={{
                        backgroundColor: cardBg,
                        borderColor: active ? sk.accent : borderColor,
                      }}
                      className="p-2.5 rounded-xl border-2 flex items-center gap-2.5 text-left cursor-pointer transition"
                    >
                      <span
                        className="h-8 w-8 rounded-lg shrink-0 border border-white/20 shadow-inner"
                        style={{ background: sk.previewGradient }}
                      />
                      <span className="text-xs font-bold flex-1 truncate">
                        {prefs.lang === "en" ? sk.nameEn : sk.nameEs}
                      </span>
                      {active && <Check className="h-4 w-4 shrink-0" style={{ color: sk.accent }} />}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 3. SONIDOS ÚNICOS Y VIBRACIÓN */}
          <section
            className="rounded-2xl border p-4 space-y-3.5"
            style={{ backgroundColor: subBg, borderColor }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-display font-extrabold flex items-center gap-2">
                {prefs.soundsEnabled ? (
                  <Volume2 className="h-4 w-4 text-[#059669]" />
                ) : (
                  <VolumeX className="h-4 w-4 text-[#EF4444]" />
                )}
                {t("Sonidos y Alertas de la App", "App Sounds & Alerts")}
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !prefs.soundsEnabled;
                  updatePrefs({ soundsEnabled: next });
                  if (next) playSound("NOTIFICATION", true);
                }}
                className={`px-3 py-1.5 rounded-full text-[11px] font-black cursor-pointer transition ${
                  prefs.soundsEnabled
                    ? "bg-[#10B981] text-white"
                    : "bg-slate-400/30 text-slate-500"
                }`}
              >
                {prefs.soundsEnabled ? t("ACTIVADOS", "ON") : t("SILENCIADOS", "OFF")}
              </button>
            </div>

            {/* Perfil de tono */}
            <div>
              <div className="text-[11px] font-bold mb-1.5" style={{ color: textSecondary }}>
                {t("Estilo de sonido", "Sound style")}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "VEKTO_PRO" as SoundProfile, es: "Vekto Pro", en: "Vekto Pro" },
                    { id: "SUAVE" as SoundProfile, es: "Suave", en: "Soft" },
                    { id: "TURBO_MOTO" as SoundProfile, es: "Turbo Moto", en: "Loud Moto" },
                  ] as const
                ).map((p) => {
                  const active = prefs.soundProfile === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        updatePrefs({ soundProfile: p.id });
                        setTimeout(() => playSound("NEW_RIDE", true), 40);
                      }}
                      style={{
                        backgroundColor: active ? skinPalette.headerBg : cardBg,
                        borderColor: active ? skinPalette.accent : borderColor,
                        color: active ? skinPalette.accent : textPrimary,
                      }}
                      className="min-h-[40px] rounded-xl border text-[11px] font-extrabold cursor-pointer"
                    >
                      {t(p.es, p.en)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Volumen */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span style={{ color: textSecondary }}>{t("Volumen de alertas", "Alert volume")}</span>
                <span className="font-mono font-bold">{Math.round(prefs.soundVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                step={5}
                value={Math.round(prefs.soundVolume * 100)}
                onChange={(e) => updatePrefs({ soundVolume: Number(e.target.value) / 100 })}
                className="w-full accent-[#10B981] cursor-pointer"
              />
            </div>

            {/* Toggles por tipo de evento */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {(
                [
                  {
                    key: "soundNewRide" as const,
                    es: "Viaje nuevo / Oferta",
                    en: "New ride / Offer",
                  },
                  {
                    key: "soundMessages" as const,
                    es: "Mensajes del chat",
                    en: "Chat messages",
                  },
                  {
                    key: "soundNotifications" as const,
                    es: "Avisos y notificaciones",
                    en: "Notifications",
                  },
                  {
                    key: "soundTripEvents" as const,
                    es: "Llegada y viaje finalizado",
                    en: "Arrival & completed",
                  },
                  {
                    key: "vibrationEnabled" as const,
                    es: "Vibración táctil",
                    en: "Haptic vibration",
                  },
                ] as const
              ).map((row) => {
                const checked = prefs[row.key];
                return (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => updatePrefs({ [row.key]: !checked })}
                    style={{ backgroundColor: cardBg, borderColor }}
                    className="p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="font-semibold flex items-center gap-1.5 truncate">
                      {row.key === "vibrationEnabled" && <Vibrate className="h-3.5 w-3.5 text-[#0EA5E9]" />}
                      {t(row.es, row.en)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                        checked ? "bg-[#10B981]/20 text-[#059669]" : "bg-slate-400/20 text-slate-500"
                      }`}
                    >
                      {checked ? "ON" : "OFF"}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Probador de sonidos en 1 toque */}
            <div>
              <div className="text-[11px] font-bold mb-1.5" style={{ color: textSecondary }}>
                {t("Probar sonidos únicos:", "Preview unique sounds:")}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {previewItems.map((it) => (
                  <button
                    key={it.event}
                    type="button"
                    onClick={() => playSound(it.event, true)}
                    style={{ backgroundColor: cardBg, borderColor }}
                    className="px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 hover:border-[#059669] cursor-pointer transition"
                  >
                    <Play className="h-3 w-3 text-[#059669] fill-[#059669]" />
                    <span>{t(it.labelEs, it.labelEn)}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* 4. NAVEGADOR PREDETERMINADO (WAZE / GOOGLE MAPS) */}
          <section
            className="rounded-2xl border p-4 space-y-3"
            style={{ backgroundColor: subBg, borderColor }}
          >
            <div className="text-xs font-display font-extrabold flex items-center gap-2">
              <Navigation className="h-4 w-4 text-[#0EA5E9]" />
              {t("Navegador GPS Predeterminado", "Default GPS Navigator")}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["WAZE", "GOOGLE_MAPS"] as NavAppPreference[]).map((nav) => {
                const active = prefs.navApp === nav;
                return (
                  <button
                    key={nav}
                    type="button"
                    onClick={() => handleSelectNav(nav)}
                    style={{
                      backgroundColor: active ? "#0EA5E9" : cardBg,
                      color: active ? "#FFFFFF" : textPrimary,
                      borderColor: active ? "#0EA5E9" : borderColor,
                    }}
                    className="min-h-[46px] rounded-xl border-2 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <span>{nav === "WAZE" ? "🚗 Waze" : "🗺️ Google Maps"}</span>
                    {active && <Check className="h-4 w-4" />}
                  </button>
                );
              })}
            </div>
            {isDriverMode && (
              <button
                type="button"
                onClick={() => updatePrefs({ autoOpenNav: !prefs.autoOpenNav })}
                style={{ backgroundColor: cardBg, borderColor }}
                className="w-full p-3 rounded-xl border flex items-center justify-between gap-2 text-xs cursor-pointer"
              >
                <span className="font-semibold text-left">
                  {t(
                    "Abrir Waze/Maps automáticamente al aceptar o iniciar viaje",
                    "Auto-open Waze/Maps when accepting or starting a ride"
                  )}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                    prefs.autoOpenNav
                      ? "bg-[#10B981]/20 text-[#059669]"
                      : "bg-slate-400/20 text-slate-500"
                  }`}
                >
                  {prefs.autoOpenNav ? "ON" : "OFF"}
                </span>
              </button>
            )}
          </section>

          {/* 5. PREFERENCIAS EXTRAS DE COMODIDAD Y RUTA */}
          <section
            className="rounded-2xl border p-4 space-y-2.5"
            style={{ backgroundColor: subBg, borderColor }}
          >
            <div className="text-xs font-display font-extrabold flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[#F59E0B]" />
              {t("Comodidad, Ruta y Turistas", "Comfort, Road & Tourists")}
            </div>

            <button
              type="button"
              onClick={() => updatePrefs({ keepScreenAwake: !prefs.keepScreenAwake })}
              style={{ backgroundColor: cardBg, borderColor }}
              className="w-full p-3 rounded-xl border flex items-center justify-between gap-2 text-xs cursor-pointer"
            >
              <div className="text-left">
                <div className="font-bold">
                  {t("Mantener pantalla encendida", "Keep screen awake")}
                </div>
                <div className="text-[10px]" style={{ color: textSecondary }}>
                  {t(
                    "Evita que el teléfono se bloquee mientras manejas o esperas viaje",
                    "Prevents screen sleep while driving or tracking a ride"
                  )}
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 ${
                  prefs.keepScreenAwake
                    ? "bg-[#10B981]/20 text-[#059669]"
                    : "bg-slate-400/20 text-slate-500"
                }`}
              >
                {prefs.keepScreenAwake ? "ON" : "OFF"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => updatePrefs({ largeTextMode: !prefs.largeTextMode })}
              style={{ backgroundColor: cardBg, borderColor }}
              className="w-full p-3 rounded-xl border flex items-center justify-between gap-2 text-xs cursor-pointer"
            >
              <div className="text-left flex items-center gap-2">
                <Type className="h-4 w-4 text-[#059669] shrink-0" />
                <div>
                  <div className="font-bold">
                    {t("Texto grande (lectura bajo el sol)", "Large text (high legibility)")}
                  </div>
                  <div className="text-[10px]" style={{ color: textSecondary }}>
                    {t("Aumenta el tamaño de letras y tarifas", "Increases font size for easier reading")}
                  </div>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 ${
                  prefs.largeTextMode
                    ? "bg-[#10B981]/20 text-[#059669]"
                    : "bg-slate-400/20 text-slate-500"
                }`}
              >
                {prefs.largeTextMode ? "ON" : "OFF"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => updatePrefs({ showUsdReference: !prefs.showUsdReference })}
              style={{ backgroundColor: cardBg, borderColor }}
              className="w-full p-3 rounded-xl border flex items-center justify-between gap-2 text-xs cursor-pointer"
            >
              <div className="text-left flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-[#F59E0B] shrink-0" />
                <div>
                  <div className="font-bold">
                    {t("Mostrar referencia en USD ($)", "Show USD ($) reference")}
                  </div>
                  <div className="text-[10px]" style={{ color: textSecondary }}>
                    {t(
                      "Ideal para pasajeros extranjeros en Granada",
                      "Helpful for international visitors in Nicaragua"
                    )}
                  </div>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 ${
                  prefs.showUsdReference
                    ? "bg-[#10B981]/20 text-[#059669]"
                    : "bg-slate-400/20 text-slate-500"
                }`}
              >
                {prefs.showUsdReference ? "ON" : "OFF"}
              </span>
            </button>
          </section>

          <button
            type="button"
            onClick={() => {
              resetPrefs();
              playSound("NOTIFICATION", true);
            }}
            style={{ borderColor, color: textSecondary }}
            className="w-full min-h-[42px] rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 hover:text-[#EF4444] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t("Restablecer configuraciones por defecto", "Reset to default settings")}
          </button>
        </div>
      </div>
    </div>
  );
}
