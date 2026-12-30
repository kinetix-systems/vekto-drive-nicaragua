"use client";

import React, { useState } from "react";
import {
  Bike,
  Car,
  Package,
  MapPin,
  Shield,
  MessageCircle,
  Navigation,
  Sparkles,
  Wrench,
  Wallet,
} from "lucide-react";
import type { AppConfigBundle, CityConfig } from "@vekto/shared";
import { calculateFareEstimate, formatCordobas } from "@vekto/shared";
import { VektoLogo } from "./VektoLogo";

interface MobileLivePreviewProps {
  config: AppConfigBundle;
  selectedCity: CityConfig;
  previewDistanceKm?: number;
}

export function MobileLivePreview({
  config,
  selectedCity,
  previewDistanceKm = 3.4,
}: MobileLivePreviewProps) {
  const [roleView, setRoleView] = useState<"PASAJERO" | "CONDUCTOR">("PASAJERO");
  const g = config.global;
  const isLight = g.tema_default === "LIGHT";

  const motoFare = calculateFareEstimate({
    city: selectedCity,
    serviceType: "MOTO",
    distanciaKm: previewDistanceKm,
    roundingMultiple: g.regla_redondeo_nio,
    exchangeRateUsdNio: g.tasa_cambio_usd_nio,
  });

  const carroFare = calculateFareEstimate({
    city: selectedCity,
    serviceType: "CARRO",
    distanciaKm: previewDistanceKm,
    roundingMultiple: g.regla_redondeo_nio,
    exchangeRateUsdNio: g.tasa_cambio_usd_nio,
  });

  return (
    <div className="flex flex-col items-center">
      <div className="flex items-center gap-2 mb-3 bg-slate-900 border border-slate-800 p-1 rounded-xl">
        <button
          type="button"
          onClick={() => setRoleView("PASAJERO")}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
            roleView === "PASAJERO"
              ? "bg-lime-400 text-slate-950"
              : "text-slate-400 hover:text-white"
          }`}
        >
          Modo Pasajero
        </button>
        <button
          type="button"
          onClick={() => setRoleView("CONDUCTOR")}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
            roleView === "CONDUCTOR"
              ? "bg-lime-400 text-slate-950"
              : "text-slate-400 hover:text-white"
          }`}
        >
          Modo Conductor
        </button>
      </div>

      {/* Teléfono simulado en vivo */}
      <div
        className="w-[320px] h-[630px] rounded-[40px] border-[6px] border-slate-800 shadow-2xl overflow-hidden flex flex-col relative transition-colors"
        style={{
          backgroundColor: g.color_fondo,
          color: isLight ? "#0F172A" : "#F8FAFC",
        }}
      >
        {/* Notch superior */}
        <div className="flex items-center justify-between px-6 pt-3 pb-2 text-[10px] opacity-75">
          <span>9:41 AM</span>
          <div className="w-20 h-4 rounded-full bg-black/50" />
          <span>4G NI</span>
        </div>

        {/* Header de Marca Dinámica */}
        <div
          className="px-4 py-2.5 flex items-center justify-between border-b"
          style={{
            backgroundColor: isLight ? "#FFFFFF" : g.color_secundario,
            borderColor: isLight ? "#E2E8F0" : "rgba(255,255,255,0.08)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <VektoLogo size={28} logoUrl={g.logo_url} />
            <div className="min-w-0">
              <div className="text-xs font-display font-extrabold truncate">{g.app_nombre}</div>
              <div className="text-[10px] opacity-70 truncate">{selectedCity.nombre_ciudad}, NI</div>
            </div>
          </div>

          <span
            className="text-[10px] font-bold px-2 py-1 rounded-full shrink-0"
            style={{
              backgroundColor: `${g.color_primario}22`,
              color: isLight ? g.color_secundario : g.color_primario,
            }}
          >
            {roleView === "PASAJERO" ? "Pasajero" : "Conductor"}
          </span>
        </div>

        {/* Pantalla de Mantenimiento */}
        {g.modo_mantenimiento ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
            <div
              className="h-14 w-14 rounded-2xl flex items-center justify-center"
              style={{ backgroundColor: `${g.color_primario}25`, color: g.color_primario }}
            >
              <Wrench className="h-7 w-7" />
            </div>
            <h4 className="font-bold text-base">Modo Mantenimiento</h4>
            <p className="text-xs opacity-75">
              {g.app_nombre} está aplicando mejoras. Volveremos en pocos minutos.
            </p>
          </div>
        ) : roleView === "PASAJERO" ? (
          /* ================= VISTA PASAJERO ================= */
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Banner Promocional Pasajero */}
            <div
              className="px-3 py-1.5 text-[10px] font-semibold text-center"
              style={{ backgroundColor: g.color_primario, color: "#090D16" }}
            >
              {g.banner_pasajero_texto}
            </div>

            {/* Simulación de mapa con ruta */}
            <div className="relative h-40 bg-slate-800/70 overflow-hidden flex items-center justify-center">
              <div className="absolute inset-0 opacity-25 bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:14px_14px]" />
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 320 160">
                <path
                  d="M 55 118 Q 145 45, 255 58"
                  fill="none"
                  stroke={g.color_primario}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray="6 4"
                />
                <circle cx="55" cy="118" r="7" fill={g.color_acento} />
                <circle cx="255" cy="58" r="7" fill={g.color_primario} />
              </svg>
              <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-slate-950/85 text-white text-[10px] font-bold flex items-center gap-1">
                <Navigation className="h-3 w-3" style={{ color: g.color_primario }} />
                {previewDistanceKm.toFixed(1)} km • ~{motoFare.duracion_min} min
              </div>
              {g.feature_chat_soporte && (
                <div
                  className="absolute bottom-2.5 right-2.5 h-8 w-8 rounded-full flex items-center justify-center shadow-lg"
                  style={{ backgroundColor: g.color_acento, color: "#090D16" }}
                  title="Chat Soporte en Vivo"
                >
                  <MessageCircle className="h-4 w-4" />
                </div>
              )}
              <div className="absolute bottom-2.5 left-2.5 px-2 py-1 rounded-lg bg-red-600 text-white text-[9px] font-extrabold flex items-center gap-1">
                <Shield className="h-3 w-3" /> SOS {g.telefono_policia}
              </div>
            </div>

            {/* Bottom sheet Pasajero */}
            <div
              className="flex-1 p-3.5 rounded-t-3xl -mt-3 relative z-10 flex flex-col justify-between shadow-xl"
              style={{ backgroundColor: isLight ? "#FFFFFF" : g.color_secundario }}
            >
              <div className="space-y-2.5">
                <div className="text-[10px] font-semibold opacity-70 truncate">{g.app_eslogan}</div>

                {/* Punto de referencia Nicaragua */}
                <div
                  className="rounded-xl p-2.5 border text-[11px] flex items-start gap-2"
                  style={{
                    borderColor: isLight ? "#E2E8F0" : "rgba(255,255,255,0.12)",
                    backgroundColor: isLight ? "#F8FAFC" : "rgba(0,0,0,0.25)",
                  }}
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: g.color_primario }} />
                  <div className="leading-tight">
                    <div className="font-bold">Punto de referencia (Obligatorio)</div>
                    <div className="opacity-70 text-[10px]">
                      De la gasolinera Puma 2c al sur, portón verde
                    </div>
                  </div>
                </div>

                {/* Servicios activos dinámicamente */}
                <div className="grid grid-cols-2 gap-2">
                  {g.feature_moto && (
                    <div
                      className="rounded-xl p-2 border-2"
                      style={{
                        borderColor: g.color_primario,
                        backgroundColor: `${g.color_primario}14`,
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <Bike className="h-4 w-4" style={{ color: g.color_primario }} />
                        <span className="text-xs font-black">
                          {formatCordobas(motoFare.tarifa_sugerida_nio)}
                        </span>
                      </div>
                      <div className="text-[10px] font-bold mt-1">Moto</div>
                      <div className="text-[9px] opacity-75">
                        ~C${selectedCity.precio_km_moto_nio}/km
                      </div>
                    </div>
                  )}

                  {g.feature_carro && (
                    <div
                      className="rounded-xl p-2 border"
                      style={{
                        borderColor: isLight ? "#CBD5E1" : "rgba(255,255,255,0.14)",
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <Car className="h-4 w-4" style={{ color: g.color_acento }} />
                        <span className="text-xs font-black">
                          {formatCordobas(carroFare.tarifa_sugerida_nio)}
                        </span>
                      </div>
                      <div className="text-[10px] font-bold mt-1">
                        Carro {g.feature_carro_ac ? "/ A/C" : ""}
                      </div>
                      <div className="text-[9px] opacity-75">
                        ~C${selectedCity.precio_km_carro_nio}/km
                      </div>
                    </div>
                  )}
                </div>

                {g.feature_envios && (
                  <div className="flex items-center justify-between text-[10px] px-2.5 py-1.5 rounded-lg bg-black/15">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Package className="h-3.5 w-3.5" style={{ color: g.color_acento }} />
                      Envíos / Mandados en Moto
                    </span>
                    <span className="font-bold">C${selectedCity.precio_km_envio_moto_nio}/km</span>
                  </div>
                )}
              </div>

              {/* Botón CTA */}
              <div className="pt-2 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] opacity-80">
                  <span>
                    Modo:{" "}
                    <strong>
                      {selectedCity.modo_operacion === "SUBASTA_INDRIVE"
                        ? "Oferta inDrive"
                        : "Tarifa Fija"}
                    </strong>
                  </span>
                  <span>Redondeo C${g.regla_redondeo_nio}</span>
                </div>
                <div
                  className="w-full py-2.5 rounded-xl font-extrabold text-xs text-center shadow-md"
                  style={{ backgroundColor: g.color_primario, color: "#090D16" }}
                >
                  {selectedCity.modo_operacion === "SUBASTA_INDRIVE"
                    ? `Ofertar ${formatCordobas(motoFare.tarifa_sugerida_nio)} y Pedir Moto`
                    : `Confirmar Viaje (${formatCordobas(motoFare.tarifa_sugerida_nio)})`}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ================= VISTA CONDUCTOR ================= */
          <div className="flex-1 flex flex-col p-3.5 gap-3 justify-between">
            <div className="space-y-3">
              {/* Banner 0% Comisión vs Billetera Prepago */}
              {selectedCity.modo_lanzamiento_gratis ? (
                <div
                  className="rounded-2xl p-3 text-xs font-bold shadow-md"
                  style={{ backgroundColor: g.color_primario, color: "#090D16" }}
                >
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <Sparkles className="h-4 w-4" />
                    <span>0% COMISIÓN ACTIVO</span>
                  </div>
                  <p className="text-[10px] font-semibold leading-snug">
                    {g.banner_conductor_texto}
                  </p>
                </div>
              ) : (
                <div
                  className="rounded-2xl p-3 border text-xs"
                  style={{
                    borderColor: g.color_acento,
                    backgroundColor: `${g.color_acento}18`,
                  }}
                >
                  <div className="flex items-center justify-between font-bold mb-1">
                    <span className="flex items-center gap-1.5">
                      <Wallet className="h-4 w-4" style={{ color: g.color_acento }} />
                      Billetera Prepago Activa
                    </span>
                    <span>C$150</span>
                  </div>
                  <p className="text-[10px] opacity-80">
                    Comisión Moto {selectedCity.comision_pct_moto}% • Carro{" "}
                    {selectedCity.comision_pct_carro}% • Saldo mín. C$
                    {selectedCity.saldo_minimo_billetera_nio}
                  </p>
                </div>
              )}

              {/* Tarjeta solicitud radar */}
              <div
                className="rounded-2xl p-3 border space-y-2"
                style={{
                  backgroundColor: isLight ? "#FFFFFF" : g.color_secundario,
                  borderColor: isLight ? "#E2E8F0" : "rgba(255,255,255,0.1)",
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase opacity-70">
                    Solicitud Moto • {previewDistanceKm.toFixed(1)} km
                  </span>
                  <span
                    className="text-sm font-black"
                    style={{ color: isLight ? g.color_secundario : g.color_primario }}
                  >
                    {formatCordobas(motoFare.tarifa_sugerida_nio)}
                  </span>
                </div>
                <div className="text-[11px] leading-snug">
                  <strong>Recoger:</strong> De la gasolinera Puma 2c al sur, portón verde
                </div>
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <div className="py-1.5 rounded-lg bg-sky-500/20 text-sky-400 text-[10px] font-bold text-center">
                    Abrir en Waze
                  </div>
                  <div className="py-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 text-[10px] font-bold text-center">
                    Google Maps
                  </div>
                </div>
              </div>
            </div>

            <div
              className="py-2.5 rounded-xl text-center text-xs font-extrabold"
              style={{ backgroundColor: g.color_acento, color: "#090D16" }}
            >
              Aceptar Viaje ({selectedCity.modo_lanzamiento_gratis ? "Ganas 100%" : "Descuenta comisión"})
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
