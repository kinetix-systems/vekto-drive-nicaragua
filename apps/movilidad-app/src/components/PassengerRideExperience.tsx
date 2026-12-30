"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Bike,
  Car,
  Package,
  MapPin,
  Navigation,
  Minus,
  Plus,
  MessageSquare,
  ShieldAlert,
  Clock,
  Star,
  History,
  XCircle,
  Sparkles,
  Wind,
  AlertCircle,
  ThumbsDown,
} from "lucide-react";
import type {
  AppConfigBundle,
  CityConfig,
  Driver,
  Passenger,
  PaymentMethod,
  Ride,
  RideOffer,
  ServiceType,
  Vehicle,
} from "@vekto/shared";
import {
  calculateAllServiceFares,
  calculateRoadRoute,
  formatCordobas,
  formatUsdRef,
  getVektoRepository,
  subscribeSandboxSync,
} from "@vekto/shared";
import { TripChatDrawer } from "./TripChatDrawer";
import { SafetySosModal } from "./SafetySosModal";
import { RatingModal } from "./RatingModal";
import { CancelRideModal } from "./CancelRideModal";

const InteractiveMap = dynamic(() => import("./InteractiveMap"), { ssr: false });

interface PassengerRideExperienceProps {
  config: AppConfigBundle;
  city: CityConfig;
  passenger: Passenger;
  isLightTheme: boolean;
}

function getCityPresets(city: CityConfig) {
  const lat = city.lat_centro;
  const lng = city.lng_centro;
  return [
    {
      label: `Centro / Parque (${city.nombre_ciudad})`,
      lat,
      lng,
      ref: `Frente al Parque Central de ${city.nombre_ciudad}, esquina oeste`,
    },
    {
      label: "Barrio / Zona Norte",
      lat: Number((lat + 0.015).toFixed(5)),
      lng: Number((lng - 0.008).toFixed(5)),
      ref: "De la gasolinera Puma 2 cuadras al norte, portón verde",
    },
    {
      label: "Terminal / Mercado",
      lat: Number((lat - 0.012).toFixed(5)),
      lng: Number((lng + 0.014).toFixed(5)),
      ref: "Entrada principal de la terminal de buses, junto a la farmacia",
    },
    {
      label: "Hospital / Universidad",
      lat: Number((lat + 0.021).toFixed(5)),
      lng: Number((lng - 0.015).toFixed(5)),
      ref: "Portón principal frente a la parada de taxis",
    },
  ];
}

export function PassengerRideExperience({
  config,
  city,
  passenger,
  isLightTheme,
}: PassengerRideExperienceProps) {
  const repo = getVektoRepository();
  const g = config.global;
  const routeCyan = g.color_ruta || "#0EA5E9";
  const presets = useMemo(() => getCityPresets(city), [city]);

  const [pinMode, setPinMode] = useState<"ORIGEN" | "DESTINO">("DESTINO");
  const [origin, setOrigin] = useState({
    lat: presets[1].lat,
    lng: presets[1].lng,
    direccion: presets[1].label,
  });
  const [originRef, setOriginRef] = useState(
    passenger.direcciones_favoritas[0]?.referencia || presets[1].ref
  );
  const [destination, setDestination] = useState({
    lat: presets[3].lat,
    lng: presets[3].lng,
    direccion: presets[3].label,
  });
  const [destRef, setDestRef] = useState(presets[3].ref);

  const [routeKm, setRouteKm] = useState<number>(3.4);
  const [routeMin, setRouteMin] = useState<number>(9);
  const [routeGeom, setRouteGeom] = useState<Array<[number, number]>>([
    [presets[1].lat, presets[1].lng],
    [presets[3].lat, presets[3].lng],
  ]);
  const [routeSource, setRouteSource] = useState<"OSRM" | "HAVERSINE_FALLBACK">("OSRM");

  const [serviceType, setServiceType] = useState<ServiceType>("MOTO");
  const [offerNio, setOfferNio] = useState<number>(70);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("EFECTIVO_NIO");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");

  // Viaje activo
  const [activeRideId, setActiveRideId] = useState<string | null>(null);
  const [rideDetail, setRideDetail] = useState<{
    viaje: Ride;
    ofertas: RideOffer[];
    conductor: Driver | null;
    vehiculo: Vehicle | null;
  } | null>(null);
  const [unreadTripChat, setUnreadTripChat] = useState(0);
  const [showTripChat, setShowTripChat] = useState(false);
  const [showSosModal, setShowSosModal] = useState(false);
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<Ride[]>([]);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const p = getCityPresets(city);
    setOrigin({ lat: p[1].lat, lng: p[1].lng, direccion: p[1].label });
    setDestination({ lat: p[3].lat, lng: p[3].lng, direccion: p[3].label });
  }, [city.ciudad_id]);

  useEffect(() => {
    let active = true;
    calculateRoadRoute(
      [
        { lat: origin.lat, lng: origin.lng },
        { lat: destination.lat, lng: destination.lng },
      ],
      process.env.NEXT_PUBLIC_OSRM_BASE_URL || "https://router.project-osrm.org"
    ).then((res) => {
      if (!active) return;
      setRouteKm(res.distancia_km);
      setRouteMin(res.duracion_min);
      setRouteGeom(res.geometry);
      setRouteSource(res.fuente);
    });
    return () => {
      active = false;
    };
  }, [origin.lat, origin.lng, destination.lat, destination.lng]);

  const fares = useMemo(
    () =>
      calculateAllServiceFares({
        city,
        distanciaKm: routeKm,
        duracionMin: routeMin,
        roundingMultiple: g.regla_redondeo_nio,
        exchangeRateUsdNio: g.tasa_cambio_usd_nio,
        minOfferPct: g.rango_oferta_min_pct,
        maxOfferPct: g.rango_oferta_max_pct,
      }),
    [city, routeKm, routeMin, g]
  );

  const selectedFare = fares[serviceType];

  useEffect(() => {
    setOfferNio(selectedFare.tarifa_sugerida_nio);
  }, [selectedFare.tarifa_sugerida_nio, serviceType]);

  const refreshRideState = useCallback(async () => {
    try {
      const list = await repo.getRideHistory("PASAJERO", passenger.pasajero_id);
      setHistory(list);

      const openRide =
        (activeRideId ? list.find((r) => r.viaje_id === activeRideId) : null) ||
        list.find((r) =>
          ["BUSCANDO", "ASIGNADO", "CONDUCTOR_LLEGO", "EN_CURSO"].includes(r.estado)
        );

      if (openRide && !["COMPLETADO", "CANCELADO"].includes(openRide.estado)) {
        setActiveRideId(openRide.viaje_id);
        const detail = await repo.getRideDetail(openRide.viaje_id);
        setRideDetail({
          viaje: detail.viaje,
          ofertas: detail.ofertas,
          conductor: detail.conductor,
          vehiculo: detail.vehiculo,
        });
        const msgs = await repo.getTripMessages(openRide.viaje_id);
        setUnreadTripChat(msgs.filter((m) => m.remitente_rol === "CONDUCTOR" && !m.leido).length);
      } else if (activeRideId) {
        const detail = await repo.getRideDetail(activeRideId).catch(() => null);
        if (detail?.viaje.estado === "COMPLETADO") {
          setRideDetail({
            viaje: detail.viaje,
            ofertas: detail.ofertas,
            conductor: detail.conductor,
            vehiculo: detail.vehiculo,
          });
          setShowRatingModal(true);
        } else {
          setRideDetail(null);
          setActiveRideId(null);
        }
      }
    } catch {
      // graceful offline resilience
    }
  }, [repo, passenger.pasajero_id, activeRideId]);

  useEffect(() => {
    refreshRideState();
    const unsub = subscribeSandboxSync(() => refreshRideState());
    const poll = setInterval(() => refreshRideState(), 5000);
    return () => {
      unsub();
      clearInterval(poll);
    };
  }, [refreshRideState]);

  async function handleRequestRide() {
    setActionError("");
    if (originRef.trim().length < 5) {
      setActionError("Escribe un Punto de referencia claro (ej. De la gasolinera Puma 2c al sur).");
      return;
    }
    setSubmitting(true);
    try {
      const ride = await repo.createRide({
        pasajero_id: passenger.pasajero_id,
        ciudad_id: city.ciudad_id,
        tipo_servicio: serviceType,
        origen_lat: origin.lat,
        origen_lng: origin.lng,
        origen_direccion: origin.direccion,
        origen_referencia: originRef.trim(),
        destino_lat: destination.lat,
        destino_lng: destination.lng,
        destino_direccion: destination.direccion,
        destino_referencia: destRef.trim(),
        distancia_km: routeKm,
        duracion_min: routeMin,
        oferta_pasajero_nio:
          city.modo_operacion === "TARIFA_FIJA"
            ? selectedFare.tarifa_sugerida_nio
            : offerNio,
        metodo_pago: paymentMethod,
        notas_pasajero: notes,
      });
      setActiveRideId(ride.viaje_id);
      await refreshRideState();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "No se pudo solicitar el viaje");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSimulateDriverOffer() {
    if (!rideDetail) return;
    setActionError("");
    try {
      const drvId =
        rideDetail.viaje.tipo_servicio === "CARRO" ||
        rideDetail.viaje.tipo_servicio === "CARRO_AC"
          ? "CON-260101-CARR01"
          : "CON-260101-MOTO01";
      await repo.submitOffer({
        viaje_id: rideDetail.viaje.viaje_id,
        conductor_id: drvId,
        precio_ofertado_nio: rideDetail.viaje.oferta_pasajero_nio,
        eta_minutos: 4,
      });
      await refreshRideState();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Error simulando oferta");
    }
  }

  const ride = rideDetail?.viaje || null;
  const allServiceOptions: Array<{
    id: ServiceType;
    label: string;
    enabled: boolean;
    icon: React.ReactNode;
    rateLabel: string;
  }> = [
    {
      id: "MOTO",
      label: "VEKTO MOTO",
      enabled: g.feature_moto,
      icon: <Bike className="h-5 w-5" />,
      rateLabel: `C$${city.precio_km_moto_nio}/km`,
    },
    {
      id: "CARRO",
      label: "VEKTO AUTO",
      enabled: g.feature_carro,
      icon: <Car className="h-5 w-5" />,
      rateLabel: `C$${city.precio_km_carro_nio}/km`,
    },
    {
      id: "CARRO_AC",
      label: "AUTO A/C",
      enabled: g.feature_carro_ac,
      icon: <Wind className="h-5 w-5" />,
      rateLabel: `+C$${city.recargo_carro_ac_nio} A/C`,
    },
    {
      id: "ENVIO_MOTO",
      label: "VEKTO ENVÍOS",
      enabled: g.feature_envios,
      icon: <Package className="h-5 w-5" />,
      rateLabel: `C$${city.precio_km_envio_moto_nio}/km`,
    },
  ];
  const serviceOptions = allServiceOptions.filter((s) => s.enabled);

  // Paleta dual solar (Claro) vs nocturna (Oscuro)
  const cardBg = isLightTheme ? "#FFFFFF" : "#151E32";
  const subSurface = isLightTheme ? "#F8FAFC" : "#0B1120";
  const borderColor = isLightTheme ? "#E2E8F0" : "#1E293B";
  const textPrimary = isLightTheme ? "#0F172A" : "#F8FAFC";
  const textSecondary = isLightTheme ? "#475569" : "#94A3B8";
  const priceColor = isLightTheme ? "#059669" : "#B4F000";

  return (
    <div className="flex flex-col lg:block min-h-[calc(100dvh-64px)] lg:h-[calc(100dvh-64px)] relative overflow-hidden">
      {/* Mapa Interactivo Full-Bleed (CartoDB Voyager / Dark Matter + OSRM) */}
      <div className="relative h-[44vh] min-h-[270px] lg:h-full w-full">
        <InteractiveMap
          center={[city.lat_centro, city.lng_centro]}
          origin={{
            lat: ride ? ride.origen_lat : origin.lat,
            lng: ride ? ride.origen_lng : origin.lng,
            label: ride ? ride.origen_referencia : originRef,
          }}
          destination={{
            lat: ride ? ride.destino_lat : destination.lat,
            lng: ride ? ride.destino_lng : destination.lng,
            label: ride ? ride.destino_direccion : destination.direccion,
          }}
          driverLocation={
            rideDetail?.conductor
              ? {
                  lat: rideDetail.conductor.lat_actual,
                  lng: rideDetail.conductor.lng_actual,
                  label: rideDetail.conductor.nombre_completo,
                }
              : null
          }
          routeGeometry={routeGeom}
          routeColor={routeCyan}
          accentColor="#B4F000"
          darkTiles={!isLightTheme}
          onMapClick={(lat, lng) => {
            if (ride) return;
            if (pinMode === "ORIGEN") {
              setOrigin({
                lat,
                lng,
                direccion: `Pin en ${city.nombre_ciudad} (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
              });
            } else {
              setDestination({
                lat,
                lng,
                direccion: `Destino marcado (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
              });
            }
          }}
          className="h-full w-full"
        />

        {/* Pill flotante ruta real */}
        <div className="absolute top-3.5 left-3.5 lg:left-[460px] z-20 px-3.5 py-2 rounded-full bg-[#0B1120]/90 backdrop-blur-md border border-white/10 text-white text-xs font-display font-extrabold tabular-nums flex items-center gap-2 shadow-xl">
          <Navigation className="h-3.5 w-3.5 text-[#0EA5E9]" />
          {(ride ? ride.distancia_km : routeKm).toFixed(1)} km • ~{ride ? ride.duracion_min : routeMin} min
          <span className="text-[10px] text-[#94A3B8] font-medium">
            {routeSource === "OSRM" ? "Ruta Real" : "GPS"}
          </span>
        </div>

        <div className="absolute top-3.5 right-3.5 z-20 flex items-center gap-2">
          {!ride && (
            <button
              type="button"
              onClick={() => setPinMode((m) => (m === "ORIGEN" ? "DESTINO" : "ORIGEN"))}
              className="px-3.5 py-2 rounded-full bg-[#0B1120]/90 backdrop-blur-md border border-white/10 text-white text-[11px] font-semibold shadow-xl cursor-pointer"
            >
              Marcar: <strong className="text-[#B4F000]">{pinMode}</strong>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="h-9 w-9 rounded-full bg-[#0B1120]/90 backdrop-blur-md border border-white/10 text-white shadow-xl flex items-center justify-center cursor-pointer"
            title="Historial de viajes"
          >
            <History className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Panel Flotante Adaptativo: Bottom Sheet en Móvil/Tablet · Dock Izquierdo Glass en PC */}
      <div
        className="flex-1 -mt-6 lg:mt-0 lg:absolute lg:top-4 lg:left-4 lg:bottom-4 lg:w-[430px] lg:overflow-y-auto rounded-t-[30px] lg:rounded-[28px] relative z-20 p-5 pb-24 lg:pb-6 max-w-xl w-full mx-auto lg:mx-0 shadow-[0_-12px_40px_rgba(11,17,32,0.18)] lg:shadow-[0_24px_60px_rgba(11,17,32,0.32)] border"
        style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
      >
        {/* Indicador visual drag-handle en móvil */}
        <div className="w-10 h-1 rounded-full bg-slate-300/60 mx-auto mb-3.5 lg:hidden" />
        {actionError && (
          <div className="mb-3 p-3 rounded-2xl bg-[#FEF2F2] border border-[#EF4444]/40 text-[#B91C1C] text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#EF4444]" />
            <span>{actionError}</span>
          </div>
        )}

        {/* ================= SIN VIAJE ACTIVO: COTIZADOR POR KM ================= */}
        {!ride ? (
          <div className="space-y-4">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {presets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    if (pinMode === "ORIGEN") {
                      setOrigin({ lat: p.lat, lng: p.lng, direccion: p.label });
                      setOriginRef(p.ref);
                    } else {
                      setDestination({ lat: p.lat, lng: p.lng, direccion: p.label });
                      setDestRef(p.ref);
                    }
                  }}
                  style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                  className="px-3 py-1.5 rounded-full border text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  📍 {p.label}
                </button>
              ))}
            </div>

            {/* Punto de Referencia Obligatorio */}
            <div className="space-y-2.5">
              <div
                className="rounded-2xl p-3 border-2 space-y-1.5"
                style={{
                  backgroundColor: subSurface,
                  borderColor: isLightTheme ? "#059669" : "#B4F000",
                }}
              >
                <label
                  className="text-[11px] font-display font-extrabold uppercase tracking-wide flex items-center gap-1.5"
                  style={{ color: priceColor }}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Punto de Referencia de Recogida (Obligatorio) *
                </label>
                <input
                  type="text"
                  value={originRef}
                  onChange={(e) => setOriginRef(e.target.value)}
                  placeholder="Ej. De la gasolinera Puma 2 cuadras al sur, portón verde"
                  style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
                  className="w-full min-h-[44px] border rounded-xl px-3 text-xs font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={destination.direccion}
                  onChange={(e) =>
                    setDestination({ ...destination, direccion: e.target.value })
                  }
                  placeholder="Destino (toca el mapa o escribe)"
                  style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                  className="min-h-[44px] border rounded-xl px-3 text-xs"
                />
                <input
                  type="text"
                  value={destRef}
                  onChange={(e) => setDestRef(e.target.value)}
                  placeholder="Referencia del destino (opcional)"
                  style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                  className="min-h-[44px] border rounded-xl px-3 text-xs"
                />
              </div>
            </div>

            {/* Tarjetas de Servicio: VEKTO MOTO / VEKTO AUTO / AUTO A/C / VEKTO ENVÍOS */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {serviceOptions.map((svc) => {
                const f = fares[svc.id];
                const active = serviceType === svc.id;
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => setServiceType(svc.id)}
                    className="p-3 rounded-2xl border-2 text-left transition cursor-pointer"
                    style={{
                      borderColor: active
                        ? isLightTheme
                          ? "#0B1120"
                          : "#B4F000"
                        : borderColor,
                      backgroundColor: active
                        ? isLightTheme
                          ? "#0B1120"
                          : "rgba(180,240,0,0.14)"
                        : subSurface,
                      color: active ? "#F8FAFC" : textPrimary,
                    }}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span
                        style={{
                          color: active
                            ? "#B4F000"
                            : svc.id === "ENVIO_MOTO"
                            ? "#0EA5E9"
                            : priceColor,
                        }}
                      >
                        {svc.icon}
                      </span>
                      <span
                        className="text-sm font-display font-extrabold tabular-nums"
                        style={{ color: active ? "#B4F000" : priceColor }}
                      >
                        {formatCordobas(f.tarifa_sugerida_nio)}
                      </span>
                    </div>
                    <div className="text-[11px] font-display font-extrabold">{svc.label}</div>
                    <div
                      className="text-[10px] tabular-nums"
                      style={{ color: active ? "#94A3B8" : textSecondary }}
                    >
                      {svc.rateLabel}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desglose transparente + Oferta inDrive */}
            <div
              className="p-3.5 rounded-2xl border space-y-3"
              style={{ backgroundColor: subSurface, borderColor }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold tabular-nums">{selectedFare.desglose_texto}</span>
                <span className="text-[11px] tabular-nums" style={{ color: textSecondary }}>
                  Ref: {formatUsdRef(offerNio, g.tasa_cambio_usd_nio)}
                </span>
              </div>

              {city.modo_operacion === "SUBASTA_INDRIVE" ? (
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setOfferNio((v) =>
                        Math.max(selectedFare.oferta_min_permitida_nio, v - 5)
                      )
                    }
                    style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
                    className="min-h-[48px] px-4 rounded-xl border font-display font-extrabold text-sm flex items-center gap-1 cursor-pointer"
                  >
                    <Minus className="h-4 w-4" /> C$5
                  </button>
                  <div className="text-center">
                    <div
                      className="text-[10px] uppercase font-bold"
                      style={{ color: textSecondary }}
                    >
                      Tu Oferta
                    </div>
                    <div
                      className="text-2xl font-display font-extrabold tabular-nums"
                      style={{ color: priceColor }}
                    >
                      {formatCordobas(offerNio)}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setOfferNio((v) =>
                          Math.min(selectedFare.oferta_max_permitida_nio, v + 5)
                        )
                      }
                      style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
                      className="min-h-[48px] px-3 rounded-xl border font-display font-extrabold text-xs flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> C$5
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOfferNio((v) =>
                          Math.min(selectedFare.oferta_max_permitida_nio, v + 10)
                        )
                      }
                      style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
                      className="min-h-[48px] px-3 rounded-xl border font-display font-extrabold text-xs flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> C$10
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-xs font-bold" style={{ color: "#059669" }}>
                  Tarifa Fija en {city.nombre_ciudad}: {formatCordobas(selectedFare.tarifa_sugerida_nio)}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
                  className="min-h-[44px] border rounded-xl px-3 text-xs font-medium"
                >
                  <option value="EFECTIVO_NIO">💵 Efectivo Córdobas (C$)</option>
                  <option value="EFECTIVO_USD">💵 Efectivo Dólares (USD)</option>
                  <option value="TRANSFERENCIA">🏦 Transferencia Local</option>
                </select>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder='Notas (ej. "Pago con C$500")'
                  style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
                  className="min-h-[44px] border rounded-xl px-3 text-xs"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={submitting || !originRef.trim()}
              onClick={handleRequestRide}
              className="w-full min-h-[54px] rounded-2xl font-display font-extrabold text-sm shadow-xl transition cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: isLightTheme ? "#0B1120" : "#B4F000",
                color: isLightTheme ? "#B4F000" : "#0B1120",
              }}
            >
              {submitting
                ? "Publicando solicitud..."
                : city.modo_operacion === "SUBASTA_INDRIVE"
                ? `Ofertar ${formatCordobas(offerNio)} y Pedir ${serviceType}`
                : `Confirmar Viaje (${formatCordobas(selectedFare.tarifa_sugerida_nio)})`}
            </button>
          </div>
        ) : (
          /* ================= VIAJE ACTIVO (CON CANCELACIÓN DE OFERTAS Y VIAJE) ================= */
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="px-2.5 py-1 rounded-full bg-[#0EA5E9]/15 text-[#0EA5E9] text-[11px] font-display font-extrabold">
                  {ride.estado.replace("_", " ")}
                </span>
                <div className="text-xs font-bold tabular-nums mt-1" style={{ color: textSecondary }}>
                  {ride.tipo_servicio} • {ride.distancia_km} km •{" "}
                  <strong style={{ color: priceColor }}>{formatCordobas(ride.precio_final_nio)}</strong>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {ride.estado !== "BUSCANDO" && (
                  <button
                    type="button"
                    onClick={() => setShowTripChat(true)}
                    className="relative min-h-[46px] px-3.5 rounded-xl bg-[#0EA5E9]/15 border border-[#0EA5E9]/40 text-[#0EA5E9] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="h-4 w-4" /> Chat
                    {unreadTripChat > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#B4F000] text-[#0B1120] text-[10px] font-black">
                        {unreadTripChat}
                      </span>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowSosModal(true)}
                  className="min-h-[46px] px-3.5 rounded-xl bg-[#EF4444] text-white text-xs font-display font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldAlert className="h-4 w-4" /> SOS
                </button>
              </div>
            </div>

            {/* ESTADO BUSCANDO: OFERTAS EN VIVO CON RECHAZAR + CONTADOR TABULAR */}
            {ride.estado === "BUSCANDO" && (
              <div className="space-y-3">
                <div
                  className="p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2"
                  style={{ backgroundColor: subSurface, borderColor }}
                >
                  <div>
                    <div className="text-xs font-extrabold">
                      Buscando conductores en {city.nombre_ciudad}...
                    </div>
                    <div className="text-[11px] tabular-nums" style={{ color: textSecondary }}>
                      Tu oferta actual:{" "}
                      <strong style={{ color: priceColor }}>
                        {formatCordobas(ride.oferta_pasajero_nio)}
                      </strong>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await repo.updatePassengerOffer(ride.viaje_id, ride.oferta_pasajero_nio + 10);
                        await refreshRideState();
                      }}
                      className="px-3 py-2 rounded-xl bg-[#0B1120] text-[#B4F000] text-xs font-extrabold cursor-pointer"
                    >
                      +C$10
                    </button>
                    {repo.mode === "SANDBOX" && (
                      <button
                        type="button"
                        onClick={handleSimulateDriverOffer}
                        className="px-3 py-2 rounded-xl bg-[#059669]/15 border border-[#059669]/40 text-[#059669] text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" /> Simular Oferta
                      </button>
                    )}
                  </div>
                </div>

                {rideDetail && rideDetail.ofertas.length > 0 ? (
                  <div className="space-y-2.5">
                    {rideDetail.ofertas.map((o) => {
                      const secsLeft = Math.max(
                        0,
                        Math.floor((new Date(o.expira_en).getTime() - nowTick) / 1000)
                      );
                      return (
                        <div
                          key={o.oferta_id}
                          className="p-4 rounded-2xl border-2 space-y-3"
                          style={{
                            backgroundColor: subSurface,
                            borderColor: isLightTheme ? "#0B1120" : "#B4F000",
                          }}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-sm font-display font-extrabold">
                                {o.conductor?.nombre_completo || "Conductor Verificado"}
                              </div>
                              <div className="text-xs flex items-center gap-2" style={{ color: textSecondary }}>
                                <span className="flex items-center gap-0.5 text-[#F59E0B] font-bold">
                                  <Star className="h-3.5 w-3.5 fill-[#F59E0B]" />
                                  {o.conductor?.calificacion_promedio || 5}
                                </span>
                                <span>
                                  • {o.vehiculo?.marca} {o.vehiculo?.modelo} ({o.vehiculo?.placa})
                                </span>
                              </div>
                              <div className="text-[11px] font-bold text-[#059669] mt-0.5 tabular-nums">
                                Llega en ~{o.eta_minutos} min • Expira en {secsLeft}s
                              </div>
                            </div>
                            <div
                              className="text-xl font-display font-extrabold tabular-nums"
                              style={{ color: priceColor }}
                            >
                              {formatCordobas(o.precio_ofertado_nio)}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                setActionError("");
                                try {
                                  await repo.acceptOffer(o.oferta_id);
                                  await refreshRideState();
                                } catch (err) {
                                  setActionError(
                                    err instanceof Error ? err.message : "Error aceptando oferta"
                                  );
                                }
                              }}
                              className="min-h-[46px] rounded-xl bg-[#0B1120] text-[#B4F000] font-display font-extrabold text-xs cursor-pointer"
                            >
                              Aceptar Oferta
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await repo.rejectOffer(o.oferta_id);
                                await refreshRideState();
                              }}
                              className="min-h-[46px] rounded-xl bg-[#FEF2F2] border border-[#EF4444]/40 text-[#EF4444] font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <ThumbsDown className="h-3.5 w-3.5" /> Rechazar Oferta
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center text-xs py-3" style={{ color: textSecondary }}>
                    Esperando ofertas de conductores...
                  </div>
                )}
              </div>
            )}

            {/* ESTADOS ASIGNADO / CONDUCTOR_LLEGO / EN_CURSO */}
            {ride.estado !== "BUSCANDO" && rideDetail?.conductor && (
              <div className="space-y-3">
                <div
                  className="p-4 rounded-2xl border flex items-center justify-between gap-3"
                  style={{ backgroundColor: subSurface, borderColor }}
                >
                  <div>
                    <div className="text-sm font-display font-extrabold">
                      {rideDetail.conductor.nombre_completo}
                    </div>
                    <div className="text-xs" style={{ color: textSecondary }}>
                      ⭐ {rideDetail.conductor.calificacion_promedio} • {rideDetail.vehiculo?.marca}{" "}
                      {rideDetail.vehiculo?.modelo} ({rideDetail.vehiculo?.color})
                    </div>
                    <div
                      className="text-xs font-mono font-black mt-1"
                      style={{ color: priceColor }}
                    >
                      Placa: {rideDetail.vehiculo?.placa || "Verificada"}
                    </div>
                  </div>
                  {g.feature_pin_seguridad && ride.estado !== "EN_CURSO" && (
                    <div className="px-3 py-2 rounded-xl bg-[#0B1120] border border-[#B4F000]/40 text-center">
                      <div className="text-[9px] uppercase font-bold text-[#B4F000]">PIN Inicio</div>
                      <div className="text-lg font-display font-extrabold font-mono tabular-nums text-white">
                        {ride.pin_inicio}
                      </div>
                    </div>
                  )}
                </div>

                {ride.estado === "CONDUCTOR_LLEGO" && (
                  <div className="p-3 rounded-2xl bg-[#FFFBEB] border border-[#F59E0B]/40 text-xs text-[#92400E] font-semibold flex items-center gap-2">
                    <Clock className="h-4 w-4 shrink-0 text-[#F59E0B]" />
                    Tu conductor llegó al punto de referencia ({g.minutos_espera_gratis} min de espera gratis).
                  </div>
                )}

                <div
                  className="p-3 rounded-2xl border text-xs space-y-1"
                  style={{ backgroundColor: subSurface, borderColor }}
                >
                  <div>
                    <strong>Recogida:</strong> {ride.origen_referencia}
                  </div>
                  <div>
                    <strong>Destino:</strong> {ride.destino_direccion}
                  </div>
                </div>
              </div>
            )}

            {/* BOTÓN CANCELAR VIAJE VISIBLE EN TODOS LOS ESTADOS ACTIVOS */}
            <button
              type="button"
              onClick={() => setShowCancelModal(true)}
              className="w-full min-h-[48px] rounded-2xl bg-[#FEF2F2] hover:bg-red-100 border border-[#EF4444]/40 text-[#DC2626] text-xs font-display font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <XCircle className="h-4 w-4" />
              {ride.estado === "EN_CURSO" ? "Cancelar / Abortar Viaje en Curso" : "Cancelar Viaje"}
            </button>
          </div>
        )}

        {/* Historial desplegable */}
        {showHistory && (
          <div className="mt-5 pt-4 border-t space-y-2.5" style={{ borderColor }}>
            <div className="text-xs font-display font-extrabold">
              Historial de Viajes ({history.length})
            </div>
            {history.slice(0, 6).map((h) => (
              <div
                key={h.viaje_id}
                style={{ backgroundColor: subSurface, borderColor }}
                className="p-3 rounded-2xl border flex items-center justify-between text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold truncate">{h.destino_direccion}</div>
                  <div className="text-[10px] tabular-nums" style={{ color: textSecondary }}>
                    {h.tipo_servicio} • {h.distancia_km} km • {h.estado}
                  </div>
                </div>
                <span className="font-display font-extrabold tabular-nums shrink-0" style={{ color: priceColor }}>
                  {formatCordobas(h.precio_final_nio)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modales */}
      {showCancelModal && ride && (
        <CancelRideModal
          config={config}
          ride={ride}
          actorRole="PASAJERO"
          onClose={() => setShowCancelModal(false)}
          onConfirm={async (motivo) => {
            await repo.cancelRide({
              viaje_id: ride.viaje_id,
              actor_rol: "PASAJERO",
              actor_id: passenger.pasajero_id,
              motivo,
            });
            setActiveRideId(null);
            setRideDetail(null);
            await refreshRideState();
          }}
        />
      )}

      {showTripChat && ride && (
        <TripChatDrawer
          config={config}
          ride={ride}
          myRole="PASAJERO"
          myId={passenger.pasajero_id}
          peerName={rideDetail?.conductor?.nombre_completo || "Conductor"}
          peerPhone={rideDetail?.conductor?.telefono_ni}
          onClose={() => {
            setShowTripChat(false);
            refreshRideState();
          }}
        />
      )}

      {showSosModal && ride && (
        <SafetySosModal
          config={config}
          ride={ride}
          userId={passenger.pasajero_id}
          userRole="PASAJERO"
          userName={`${passenger.nombre} ${passenger.apellido}`}
          plate={rideDetail?.vehiculo?.placa}
          emergencyContacts={passenger.contactos_emergencia}
          onClose={() => setShowSosModal(false)}
        />
      )}

      {showRatingModal && ride && rideDetail?.conductor && (
        <RatingModal
          config={config}
          ride={ride}
          fromRole="PASAJERO"
          fromId={passenger.pasajero_id}
          toRole="CONDUCTOR"
          toId={rideDetail.conductor.conductor_id}
          peerName={rideDetail.conductor.nombre_completo}
          onDone={() => {
            setShowRatingModal(false);
            setActiveRideId(null);
            setRideDetail(null);
            refreshRideState();
          }}
        />
      )}
    </div>
  );
}
