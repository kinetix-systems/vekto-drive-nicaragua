"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { ShieldCheck, PhoneCall, MapPin, Car, RefreshCw, AlertTriangle } from "lucide-react";
import type { Driver, Ride, Vehicle } from "@vekto/shared";
import { formatCordobas, getVektoRepository } from "@vekto/shared";

const InteractiveMap = dynamic(() => import("@/components/InteractiveMap"), { ssr: false });

export default function PublicTrackingPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || "";
  const repo = getVektoRepository();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState<{
    viaje: Ride;
    conductor: Partial<Driver> | null;
    vehiculo: Partial<Vehicle> | null;
  } | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = async () => {
      try {
        const res = await repo.getPublicTracking(token);
        if (active) {
          setData(res);
          setError("");
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Enlace no encontrado");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    const interval = setInterval(load, 8000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [token, repo]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090D16] text-slate-200 flex items-center justify-center">
        <RefreshCw className="h-5 w-5 text-lime-400 animate-spin mr-2" />
        Cargando rastreo en vivo...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#090D16] text-slate-200 flex items-center justify-center p-6 text-center">
        <div className="max-w-sm space-y-3">
          <AlertTriangle className="h-10 w-10 text-amber-400 mx-auto" />
          <h1 className="text-lg font-extrabold">Enlace de rastreo no disponible</h1>
          <p className="text-xs text-slate-400">{error}</p>
        </div>
      </div>
    );
  }

  const { viaje, conductor, vehiculo } = data;

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col">
      <header className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-lime-400" />
          <div>
            <div className="text-sm font-black text-white">Rastreo en Vivo — Escudo de Seguridad</div>
            <div className="text-[11px] text-emerald-400 font-bold">
              Estado: {viaje.estado} • {viaje.ciudad_id}
            </div>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-lime-400/15 text-lime-300 text-xs font-black">
          {viaje.tipo_servicio}
        </span>
      </header>

      <div className="h-[44vh] w-full">
        <InteractiveMap
          center={[viaje.origen_lat, viaje.origen_lng]}
          origin={{ lat: viaje.origen_lat, lng: viaje.origen_lng, label: viaje.origen_referencia }}
          destination={{ lat: viaje.destino_lat, lng: viaje.destino_lng, label: viaje.destino_direccion }}
          driverLocation={
            conductor?.lat_actual
              ? {
                  lat: conductor.lat_actual,
                  lng: conductor.lng_actual || 0,
                  label: conductor.nombre_completo || "Conductor",
                }
              : null
          }
          routeGeometry={[
            [viaje.origen_lat, viaje.origen_lng],
            [viaje.destino_lat, viaje.destino_lng],
          ]}
          className="h-full w-full"
        />
      </div>

      <main className="flex-1 p-4 max-w-lg w-full mx-auto space-y-4">
        <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
          <div className="flex items-start gap-2.5 text-xs">
            <MapPin className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-bold">Origen / Referencia</div>
              <div className="font-bold text-white">{viaje.origen_referencia}</div>
              <div className="text-slate-400">{viaje.origen_direccion}</div>
            </div>
          </div>
          <div className="flex items-start gap-2.5 text-xs">
            <MapPin className="h-4 w-4 text-lime-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-bold">Destino</div>
              <div className="font-bold text-white">{viaje.destino_direccion}</div>
              {viaje.destino_referencia && (
                <div className="text-slate-400">{viaje.destino_referencia}</div>
              )}
            </div>
          </div>
          <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-400">
              {viaje.distancia_km} km • ~{viaje.duracion_min} min
            </span>
            <span className="font-black text-lime-400">{formatCordobas(viaje.precio_final_nio)}</span>
          </div>
        </div>

        {conductor && (
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-bold">Conductor Verificado</div>
              <div className="text-sm font-black text-white">{conductor.nombre_completo}</div>
              <div className="text-xs text-slate-300 flex items-center gap-1.5 mt-0.5">
                <Car className="h-3.5 w-3.5 text-sky-400" />
                {vehiculo ? `${vehiculo.marca} ${vehiculo.modelo} (${vehiculo.color})` : "Vehículo verificado"}
              </div>
            </div>
            {vehiculo?.placa && (
              <div className="px-3 py-2 rounded-xl bg-slate-950 border border-lime-400/40 font-mono font-black text-sm text-lime-300">
                {vehiculo.placa}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <a
            href="tel:118"
            className="min-h-[48px] rounded-2xl bg-red-600/20 border border-red-500/40 text-red-200 font-extrabold text-xs flex items-center justify-center gap-1.5"
          >
            <PhoneCall className="h-4 w-4" /> Policía NI (118)
          </a>
          <a
            href="tel:128"
            className="min-h-[48px] rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-200 font-extrabold text-xs flex items-center justify-center gap-1.5"
          >
            <PhoneCall className="h-4 w-4" /> Cruz Roja (128)
          </a>
        </div>
      </main>
    </div>
  );
}
