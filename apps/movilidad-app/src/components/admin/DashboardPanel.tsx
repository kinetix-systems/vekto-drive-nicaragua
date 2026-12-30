"use client";

import React, { useState } from "react";
import {
  Bike,
  Car,
  Route,
  Clock,
  MessageSquareWarning,
  ShieldAlert,
  Sparkles,
  Download,
  HardDrive,
  Wrench,
  Power,
  MapPin,
  CheckCircle2,
  ArrowUpRight,
  Wallet,
} from "lucide-react";
import type { AppConfigBundle, DashboardSnapshot } from "@vekto/shared";
import { formatCordobas, VEKTO_GOOGLE_SHEET_URL } from "@vekto/shared";

interface DashboardPanelProps {
  config: AppConfigBundle;
  snapshot: DashboardSnapshot;
  busyAction: string | null;
  onToggleGlobalLaunch: (enable: boolean) => Promise<void>;
  onToggleCityLaunch: (ciudadId: string, enable: boolean) => Promise<void>;
  onToggleCityActive: (ciudadId: string, activa: boolean) => Promise<void>;
  onToggleMaintenance: (enable: boolean) => Promise<void>;
  onToggleFeature: (
    key: "feature_moto" | "feature_carro" | "feature_carro_ac" | "feature_envios",
    val: boolean
  ) => Promise<void>;
  onExportCsv: (sheetName: string) => Promise<void>;
  onBackupDrive: () => Promise<void>;
  onNavigateTab: (tab: string) => void;
}

export function DashboardPanel({
  config,
  snapshot,
  busyAction,
  onToggleGlobalLaunch,
  onToggleCityLaunch,
  onToggleCityActive,
  onToggleMaintenance,
  onToggleFeature,
  onExportCsv,
  onBackupDrive,
  onNavigateTab,
}: DashboardPanelProps) {
  const [exportSheet, setExportSheet] = useState("Viajes");
  const k = snapshot.kpis;
  const launchActive = config.global.modo_lanzamiento_global;

  return (
    <div className="space-y-6">
      {/* Alerta SOS en vivo si existe */}
      {snapshot.alertas_sos.length > 0 && (
        <div className="rounded-2xl bg-red-500/15 border border-red-500/40 p-4 flex flex-wrap items-center justify-between gap-4 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-red-500 text-white flex items-center justify-center">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <div className="font-bold text-red-200 text-sm">
                🚨 {snapshot.alertas_sos.length} Alerta(s) SOS Activa(s)
              </div>
              <div className="text-xs text-red-300/90">
                {snapshot.alertas_sos[0].asunto}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("soporte")}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
          >
            Atender SOS Ahora
          </button>
        </div>
      )}

      {/* Barra Maestra de Interruptores de 1 Clic */}
      <div className="rounded-3xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-lime-400" />
              Barra de Automatización — Acciones de 1 Clic
            </h2>
            <p className="text-xs text-slate-400">
              Controla el modelo comercial (0% comisión), mantenimiento, servicios y respaldos al instante.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={exportSheet}
              onChange={(e) => setExportSheet(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200"
            >
              <option value="Viajes">Viajes</option>
              <option value="Conductores">Conductores</option>
              <option value="Pasajeros">Pasajeros</option>
              <option value="Config_Ciudades">Config_Ciudades</option>
              <option value="Billetera_Movimientos">Billetera_Movimientos</option>
              <option value="Alertas_SOS_Soporte">Alertas_SOS_Soporte</option>
              <option value="Admins_Logs">Admins_Logs</option>
            </select>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => onExportCsv(exportSheet)}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-lime-400" />
              Exportar CSV
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={onBackupDrive}
              className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <HardDrive className="h-3.5 w-3.5" />
              Backup Cloud 1-Clic
            </button>
            <a
              href={VEKTO_GOOGLE_SHEET_URL}
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-2 rounded-xl bg-lime-400/15 hover:bg-lime-400/25 border border-lime-400/35 text-lime-300 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
              Google Sheet Respaldo
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {/* Switch 1: Lanzamiento 0% Comisión Global */}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => onToggleGlobalLaunch(!launchActive)}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              launchActive
                ? "bg-lime-400/15 border-lime-400/50 text-lime-200"
                : "bg-amber-500/10 border-amber-500/40 text-amber-200"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wide">
                Comisión Conductores
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  launchActive
                    ? "bg-lime-400 text-slate-950"
                    : "bg-amber-400 text-slate-950"
                }`}
              >
                {launchActive ? "0% GRATIS" : "COBRANDO %"}
              </span>
            </div>
            <div className="text-sm font-bold text-white">
              {launchActive ? "🚀 Lanzamiento 0% Activo" : "💳 Billetera Prepago Activa"}
            </div>
            <div className="text-[11px] opacity-80 mt-0.5">
              Clic para {launchActive ? "activar cobro de comisión" : "volver a 0% gratis"} global
            </div>
          </button>

          {/* Switch 2: Modo Mantenimiento */}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => onToggleMaintenance(!config.global.modo_mantenimiento)}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              config.global.modo_mantenimiento
                ? "bg-red-500/15 border-red-500/40 text-red-200"
                : "bg-slate-950/70 border-slate-800 hover:border-slate-700 text-slate-300"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <Wrench className="h-4 w-4 text-slate-400" />
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  config.global.modo_mantenimiento
                    ? "bg-red-500 text-white"
                    : "bg-emerald-500/20 text-emerald-400"
                }`}
              >
                {config.global.modo_mantenimiento ? "PAUSADA" : "EN LÍNEA"}
              </span>
            </div>
            <div className="text-sm font-bold text-white">Modo Mantenimiento</div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {config.global.modo_mantenimiento
                ? "App bloqueada temporalmente"
                : "Operando con normalidad"}
            </div>
          </button>

          {/* Switch 3: Servicios Moto / Carro / A/C / Envíos */}
          <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 md:col-span-2">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Power className="h-3.5 w-3.5 text-lime-400" />
                Servicios Activos (1 Clic ON/OFF)
              </span>
              <span className="text-[11px] text-slate-400">
                Sincronizado con App Movilidad
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { key: "feature_moto", label: "Moto", rate: "C$20/km" },
                  { key: "feature_carro", label: "Carro", rate: "C$40/km" },
                  { key: "feature_carro_ac", label: "Carro A/C", rate: "+C$10" },
                  { key: "feature_envios", label: "Envíos", rate: "Moto" },
                ] as const
              ).map((svc) => {
                const active = Boolean(config.global[svc.key]);
                return (
                  <button
                    key={svc.key}
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => onToggleFeature(svc.key, !active)}
                    className={`px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                      active
                        ? "bg-emerald-500/15 border-emerald-500/40 text-white"
                        : "bg-slate-900 border-slate-800 text-slate-500"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">{svc.label}</span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          active ? "bg-emerald-400" : "bg-slate-600"
                        }`}
                      />
                    </div>
                    <div className="text-[10px] opacity-75">{svc.rate}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* KPIs en Vivo */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Flota Online</span>
            <Bike className="h-4 w-4 text-lime-400" />
          </div>
          <div className="text-2xl font-black text-white">
            {k.conductores_online_moto + k.conductores_online_carro}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            🏍️ {k.conductores_online_moto} Moto • 🚗 {k.conductores_online_carro} Carro
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Viajes en Curso</span>
            <Route className="h-4 w-4 text-sky-400" />
          </div>
          <div className="text-2xl font-black text-white">{k.viajes_en_curso}</div>
          <div className="text-[11px] text-slate-400 mt-1">
            {k.viajes_completados} completados • {k.distancia_promedio_km} km prom.
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Volumen Piloto</span>
            <Car className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400">
            {formatCordobas(k.volumen_total_nio)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {snapshot.ciudades_activas} ciudades activas NI
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab("cola48h")}
          className="text-left rounded-2xl bg-slate-900 hover:bg-slate-800/80 border border-amber-500/30 p-4 transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-amber-300 text-xs mb-2">
            <span>Cola SLA 48h</span>
            <Clock className="h-4 w-4" />
          </div>
          <div className="text-2xl font-black text-white">{k.pendientes_sla_48h}</div>
          <div className="text-[11px] text-amber-300/80 mt-1 flex items-center gap-1">
            Revisar expedientes <ArrowUpRight className="h-3 w-3" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("soporte")}
          className="text-left rounded-2xl bg-slate-900 hover:bg-slate-800/80 border border-sky-500/30 p-4 transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-sky-300 text-xs mb-2">
            <span>Soporte Sin Leer</span>
            <MessageSquareWarning className="h-4 w-4" />
          </div>
          <div className="text-2xl font-black text-white">{k.chats_soporte_sin_leer}</div>
          <div className="text-[11px] text-sky-300/80 mt-1 flex items-center gap-1">
            Abrir Bandeja Live <ArrowUpRight className="h-3 w-3" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("finanzas")}
          className="text-left rounded-2xl bg-slate-900 hover:bg-slate-800/80 border border-slate-800 p-4 transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Recargas Pend.</span>
            <Wallet className="h-4 w-4 text-purple-400" />
          </div>
          <div className="text-2xl font-black text-white">{k.recargas_pendientes}</div>
          <div className="text-[11px] text-slate-400 mt-1">
            Aprobar en 1 clic
          </div>
        </button>
      </div>

      {/* Control Rápido por Ciudad Nicaragua + Radar Operativo */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-3xl bg-slate-900 border border-slate-800 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white">
                Cobertura Nacional Nicaragua ({config.ciudades.filter((c) => c.activa).length}/{config.ciudades.length} Activas)
              </h3>
              <p className="text-xs text-slate-400">
                Piloto activo en Granada. Enciende o apaga cualquier departamento de Nicaragua o su comisión 0% en 1 clic.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("personalizacion")}
              className="text-xs font-semibold text-lime-400 hover:text-lime-300 cursor-pointer"
            >
              Editar tarifas →
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-400 border-b border-slate-800">
                  <th className="pb-2.5 font-semibold">Ciudad / Depto.</th>
                  <th className="pb-2.5 font-semibold">Estado (1 Clic)</th>
                  <th className="pb-2.5 font-semibold">Moto / km</th>
                  <th className="pb-2.5 font-semibold">Carro / km</th>
                  <th className="pb-2.5 font-semibold text-right">Comisión (1 Clic)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {config.ciudades.map((c) => (
                  <tr key={c.ciudad_id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 font-semibold text-white">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            c.activa ? "bg-emerald-400" : "bg-slate-600"
                          }`}
                        />
                        {c.nombre_ciudad}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => onToggleCityActive(c.ciudad_id, !c.activa)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                          c.activa
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/25"
                            : "bg-slate-800 text-slate-400 border border-slate-700 hover:text-white"
                        }`}
                      >
                        {c.activa ? "Activa" : "Inactiva"}
                      </button>
                    </td>
                    <td className="py-2.5 font-bold text-lime-400">C${c.precio_km_moto_nio}/km</td>
                    <td className="py-2.5 font-bold text-sky-400">C${c.precio_km_carro_nio}/km</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => onToggleCityLaunch(c.ciudad_id, !c.modo_lanzamiento_gratis)}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                          c.modo_lanzamiento_gratis
                            ? "bg-lime-400/15 text-lime-300 border border-lime-400/30 hover:bg-lime-400/25"
                            : "bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25"
                        }`}
                      >
                        {c.modo_lanzamiento_gratis
                          ? "0% Gratis"
                          : `Cobrando ${c.comision_pct_moto}%`}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Radar Operativo en Vivo */}
        <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-1">
              <MapPin className="h-4 w-4 text-lime-400" />
              Mapa Operativo en Vivo
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Conductores conectados y viajes activos reportando GPS.
            </p>

            <div className="space-y-2.5">
              {snapshot.conductores_en_mapa.map((drv) => (
                <div
                  key={drv.conductor_id}
                  className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {drv.nombre_completo}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {drv.modalidad} • {drv.ciudad_id} • ⭐ {drv.calificacion_promedio}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-bold shrink-0">
                    ONLINE
                  </span>
                </div>
              ))}
              {snapshot.conductores_en_mapa.length === 0 && (
                <div className="text-xs text-slate-500 py-4 text-center">
                  No hay conductores conectados en este momento.
                </div>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800">
            <div className="text-xs font-bold text-slate-300 mb-2">Viajes Activos</div>
            {snapshot.viajes_activos.length > 0 ? (
              <div className="space-y-2">
                {snapshot.viajes_activos.slice(0, 3).map((r) => (
                  <div
                    key={r.viaje_id}
                    className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/20 text-[11px]"
                  >
                    <div className="flex items-center justify-between font-bold text-sky-200">
                      <span>
                        {r.tipo_servicio} • {r.ciudad_id}
                      </span>
                      <span>{formatCordobas(r.precio_final_nio)}</span>
                    </div>
                    <div className="text-slate-300 truncate mt-0.5">
                      {r.origen_referencia}
                    </div>
                    <div className="text-[10px] text-sky-300/80 mt-0.5">
                      {r.distancia_km} km • Estado: {r.estado}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                Sin viajes activos en curso.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
