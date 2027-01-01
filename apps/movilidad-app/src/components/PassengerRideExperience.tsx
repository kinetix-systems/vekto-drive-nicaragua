"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  LocateFixed,
  Search,
  Loader2,
  X,
  Move,
  Bell,
} from "lucide-react";
import type {
  AppConfigBundle,
  AppNotification,
  CityConfig,
  Driver,
  LandmarkSearchResult,
  Passenger,
  PaymentMethod,
  Ride,
  RideOffer,
  RideStop,
  ServiceType,
  Vehicle,
} from "@vekto/shared";
import {
  calculateAllServiceFares,
  calculateRoadRoute,
  findNearestLandmark,
  formatCordobas,
  formatUsdRef,
  getVektoRepository,
  searchKnownLandmarks,
  subscribeSandboxSync,
} from "@vekto/shared";
import { TripChatDrawer } from "./TripChatDrawer";
import { SafetySosModal } from "./SafetySosModal";
import { RatingModal } from "./RatingModal";
import { CancelRideModal } from "./CancelRideModal";
import { useAppPreferences } from "@/lib/preferences";

const InteractiveMap = dynamic(() => import("./InteractiveMap"), { ssr: false });

interface PassengerRideExperienceProps {
  config: AppConfigBundle;
  city: CityConfig;
  passenger: Passenger;
  sessionId?: string;
  isLightTheme: boolean;
  onPassengerUpdated?: (next: Passenger) => void;
  onSessionKicked?: (reason: string) => void;
}

function getCityPresets(city: CityConfig) {
  const known = searchKnownLandmarks({
    query: "",
    ciudadId: city.ciudad_id,
    refLat: city.lat_centro,
    refLng: city.lng_centro,
    limit: 6,
  });
  if (known.length >= 2) {
    return known.map((k) => ({
      label: k.nombre,
      lat: k.lat,
      lng: k.lng,
      ref: k.referencia,
      categoria: k.categoria,
    }));
  }
  const lat = city.lat_centro;
  const lng = city.lng_centro;
  return [
    {
      label: `Parque Central (${city.nombre_ciudad})`,
      lat,
      lng,
      ref: `Frente al Parque Central de ${city.nombre_ciudad}, esquina oeste`,
      categoria: "Centro",
    },
    {
      label: `Gasolinera Entrada (${city.nombre_ciudad})`,
      lat: Number((lat + 0.011).toFixed(5)),
      lng: Number((lng - 0.008).toFixed(5)),
      ref: "Esquina de la gasolinera entrada principal",
      categoria: "Gasolinera",
    },
    {
      label: `Mercado / Terminal (${city.nombre_ciudad})`,
      lat: Number((lat - 0.009).toFixed(5)),
      lng: Number((lng + 0.009).toFixed(5)),
      ref: "Entrada principal del mercado / terminal de buses",
      categoria: "Comercio",
    },
    {
      label: `Hospital Regional (${city.nombre_ciudad})`,
      lat: Number((lat + 0.016).toFixed(5)),
      lng: Number((lng - 0.012).toFixed(5)),
      ref: "Portón principal frente a consulta externa",
      categoria: "Salud",
    },
  ];
}

function formatProximityLabel(km: number): string {
  if (km < 1) {
    return `a ${Math.max(10, Math.round(km * 1000))} m`;
  }
  return `a ${km.toFixed(1)} km`;
}

export function PassengerRideExperience({
  config,
  city,
  passenger,
  sessionId,
  isLightTheme,
  onPassengerUpdated,
  onSessionKicked,
}: PassengerRideExperienceProps) {
  const repo = getVektoRepository();
  const { prefs, playSound, t } = useAppPreferences();
  const g = config.global;
  const routeCyan = g.color_ruta || "#0EA5E9";
  const presets = useMemo(() => getCityPresets(city), [city]);

  type RouteTarget = "ORIGEN" | "STOP_0" | "STOP_1" | "DESTINO";
  const [pinMode, setPinMode] = useState<RouteTarget>("ORIGEN");
  const defaultOrigin = presets[1] || presets[0];
  const defaultDest = presets[0];
  const [origin, setOrigin] = useState({
    lat: defaultOrigin.lat,
    lng: defaultOrigin.lng,
    direccion: defaultOrigin.label,
  });
  const [originRef, setOriginRef] = useState(
    passenger.direcciones_favoritas[0]?.referencia ||
      `${defaultOrigin.label} — ${defaultOrigin.ref}`
  );
  const [stops, setStops] = useState<RideStop[]>([]);
  const [destination, setDestination] = useState({
    lat: defaultDest.lat,
    lng: defaultDest.lng,
    direccion: defaultDest.label,
  });
  const [destRef, setDestRef] = useState(defaultDest.ref);

  // GPS real del usuario + búsqueda inteligente de comercios por cercanía y palabra
  const [userGps, setUserGps] = useState<{ lat: number; lng: number } | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState("");
  const [activeSearchField, setActiveSearchField] = useState<RouteTarget | null>(null);
  const [remotePlaces, setRemotePlaces] = useState<LandmarkSearchResult[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [routeKm, setRouteKm] = useState<number>(2.1);
  const [routeMin, setRouteMin] = useState<number>(6);
  const [routeGeom, setRouteGeom] = useState<Array<[number, number]>>([
    [defaultOrigin.lat, defaultOrigin.lng],
    [defaultDest.lat, defaultDest.lng],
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
  const [showNotifs, setShowNotifs] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [history, setHistory] = useState<Ride[]>([]);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const inFlightRef = useRef(false);
  const lastVersionRef = useRef(0);
  const prevOfferIdsRef = useRef<Set<string> | null>(null);
  const prevUnreadChatRef = useRef(0);
  const prevUnreadNotifRef = useRef(0);
  const prevRideStatusRef = useRef<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const p = getCityPresets(city);
    const orig = p[1] || p[0];
    const dst = p[0];
    setOrigin({ lat: orig.lat, lng: orig.lng, direccion: orig.label });
    setOriginRef(`${orig.label} — ${orig.ref}`);
    setDestination({ lat: dst.lat, lng: dst.lng, direccion: dst.label });
    setDestRef(dst.ref);
  }, [city.ciudad_id]);

  // Punto de referencia de cercanía (GPS real si está activo, sino pin de origen actual)
  const proximityRef = useMemo(
    () => ({
      lat: userGps?.lat ?? origin.lat,
      lng: userGps?.lng ?? origin.lng,
    }),
    [userGps, origin.lat, origin.lng]
  );

  // Coincidencias instantáneas locales (comercios + puntos conocidos ordenados por cercanía real)
  const activeQuery =
    activeSearchField === "ORIGEN"
      ? originRef
      : activeSearchField === "DESTINO"
      ? destination.direccion
      : activeSearchField === "STOP_0"
      ? stops[0]?.direccion || ""
      : activeSearchField === "STOP_1"
      ? stops[1]?.direccion || ""
      : "";

  const localPlaceMatches = useMemo(() => {
    if (!activeSearchField) return [];
    return searchKnownLandmarks({
      query: activeQuery,
      ciudadId: city.ciudad_id,
      refLat: proximityRef.lat,
      refLng: proximityRef.lng,
      limit: 8,
    });
  }, [activeSearchField, activeQuery, city.ciudad_id, proximityRef.lat, proximityRef.lng]);

  // Búsqueda online en paralelo (Photon + OSM Nominatim + Google Places si configurado) con debounce
  useEffect(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    if (!activeSearchField || activeQuery.trim().length < 2) {
      setRemotePlaces([]);
      setSearchingRemote(false);
      return;
    }
    setSearchingRemote(true);
    searchDebounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/places?q=${encodeURIComponent(activeQuery.trim())}&lat=${proximityRef.lat}&lng=${proximityRef.lng}&city=${encodeURIComponent(city.nombre_ciudad)}`
        );
        if (!res.ok) {
          setRemotePlaces([]);
          return;
        }
        const data = (await res.json()) as {
          results?: Array<{
            id: string;
            nombre: string;
            referencia: string;
            categoria: string;
            lat: number;
            lng: number;
            distancia_km: number;
          }>;
        };
        const mapped: LandmarkSearchResult[] = (data.results || []).map((r) => ({
          id: r.id,
          ciudad_id: city.ciudad_id,
          nombre: r.nombre,
          categoria: r.categoria,
          referencia: r.referencia,
          lat: r.lat,
          lng: r.lng,
          keywords: [],
          distancia_km: r.distancia_km,
          fuente: "NOMINATIM",
        }));
        setRemotePlaces(mapped);
      } catch {
        setRemotePlaces([]);
      } finally {
        setSearchingRemote(false);
      }
    }, 280);

    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, [activeSearchField, activeQuery, proximityRef.lat, proximityRef.lng, city.ciudad_id, city.nombre_ciudad]);

  // Combinar sugerencias locales + comercios online deduplicados y ordenados por cercanía
  const mergedSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const combined: LandmarkSearchResult[] = [];
    for (const item of [...localPlaceMatches, ...remotePlaces]) {
      const key = item.nombre.toLowerCase().trim();
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(item);
    }
    combined.sort((a, b) => a.distancia_km - b.distancia_km);
    return combined.slice(0, 10);
  }, [localPlaceMatches, remotePlaces]);

  // Resolver coordenadas (por GPS o al mover un pin manualmente) a punto de referencia + calle real
  const resolveCoordsToAddress = useCallback(
    async (lat: number, lng: number, target: RouteTarget, fromGps = false) => {
      const nearest = findNearestLandmark(lat, lng, city.ciudad_id);
      const nearText =
        nearest && nearest.distancia_km <= 0.8
          ? `Cerca de ${nearest.nombre} (${formatProximityLabel(nearest.distancia_km)})`
          : "";

      const applyLabel = (label: string, refText: string) => {
        if (target === "ORIGEN") {
          setOrigin({ lat, lng, direccion: label });
          if (refText) setOriginRef(refText);
        } else if (target === "DESTINO") {
          setDestination({ lat, lng, direccion: label });
          if (refText) setDestRef(refText);
        } else {
          const idx = target === "STOP_0" ? 0 : 1;
          setStops((prev) =>
            prev.map((s, i) => (i === idx ? { ...s, lat, lng, direccion: label, referencia: refText || label } : s))
          );
        }
      };

      const initialLabel =
        nearText ||
        (fromGps
          ? "Mi ubicación GPS exacta"
          : target === "ORIGEN"
          ? `Recogida en ${city.nombre_ciudad}`
          : target === "DESTINO"
          ? `Destino marcado en ${city.nombre_ciudad}`
          : `Parada en ${city.nombre_ciudad}`);
      applyLabel(initialLabel, nearText);

      try {
        const res = await fetch(`/api/places?reverse=1&lat=${lat}&lng=${lng}`);
        if (!res.ok) return;
        const data = (await res.json()) as { label?: string };
        const streetLabel = (data.label || "").trim();
        if (!streetLabel) return;
        const finalRef = nearText ? `${nearText} · ${streetLabel}` : streetLabel;
        applyLabel(streetLabel, finalRef);
      } catch {
        // mantener fallback local sin bloquear
      }
    },
    [city.ciudad_id, city.nombre_ciudad]
  );

  // Agregar parada intermedia (hasta 2 paradas extra = 2 o 3 destinos en el mismo viaje)
  function handleAddIntermediateStop() {
    if (stops.length >= 2) return;
    const midLat = Number(((origin.lat + destination.lat) / 2 + stops.length * 0.003).toFixed(6));
    const midLng = Number(((origin.lng + destination.lng) / 2 - stops.length * 0.003).toFixed(6));
    const nextIdx = stops.length;
    setStops((prev) => [
      ...prev,
      {
        direccion: "",
        referencia: "",
        lat: midLat,
        lng: midLng,
      },
    ]);
    const targetKey: RouteTarget = nextIdx === 0 ? "STOP_0" : "STOP_1";
    setPinMode(targetKey);
    setActiveSearchField(targetKey);
  }

  function handleRemoveStop(index: number) {
    setStops((prev) => prev.filter((_, i) => i !== index));
    if (activeSearchField === `STOP_${index}`) setActiveSearchField(null);
    if (pinMode === `STOP_${index}`) setPinMode("DESTINO");
  }

  // Activar GPS real del teléfono/PC para fijar mi ubicación exacta y ordenar búsquedas por cercanía
  function handleUseMyGps() {
    setActionError("");
    setGpsStatusMsg("");
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setActionError("Tu navegador no soporta GPS. Podés arrastrar el pin A manualmente en el mapa.");
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setUserGps({ lat, lng });
        setPinMode("ORIGEN");
        await resolveCoordsToAddress(lat, lng, "ORIGEN", true);
        setGpsStatusMsg("Ubicación GPS activada · comercios ordenados por cercanía");
        setLocatingGps(false);
      },
      (err) => {
        setLocatingGps(false);
        setActionError(
          err.code === 1
            ? "Activa el permiso de ubicación en tu navegador o arrastrá el pin A manualmente en el mapa."
            : "No se pudo obtener señal GPS ahora. Arrastrá el pin A directamente en el mapa."
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  }

  function handleSelectSuggestion(item: LandmarkSearchResult, target: RouteTarget) {
    if (target === "ORIGEN") {
      setOrigin({ lat: item.lat, lng: item.lng, direccion: item.nombre });
      setOriginRef(
        item.referencia && item.referencia !== item.nombre
          ? `${item.nombre} — ${item.referencia}`
          : item.nombre
      );
    } else if (target === "DESTINO") {
      setDestination({ lat: item.lat, lng: item.lng, direccion: item.nombre });
      setDestRef(item.referencia || item.nombre);
    } else {
      const idx = target === "STOP_0" ? 0 : 1;
      setStops((prev) =>
        prev.map((s, i) =>
          i === idx
            ? {
                lat: item.lat,
                lng: item.lng,
                direccion: item.nombre,
                referencia: item.referencia || item.nombre,
              }
            : s
        )
      );
    }
    setActiveSearchField(null);
  }

  const stopsCoordsKey = stops.map((s) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`).join("|");

  useEffect(() => {
    let active = true;
    const waypoints = [
      { lat: origin.lat, lng: origin.lng },
      ...stops.map((s) => ({ lat: s.lat, lng: s.lng })),
      { lat: destination.lat, lng: destination.lng },
    ];
    calculateRoadRoute(
      waypoints,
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
  }, [origin.lat, origin.lng, destination.lat, destination.lng, stopsCoordsKey]);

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

  const refreshRideState = useCallback(
    async (force = false) => {
      if (inFlightRef.current && !force) return;
      if (typeof document !== "undefined" && document.hidden && !force) return;
      inFlightRef.current = true;
      try {
        const bundle = await repo.getPassengerLiveBundle({
          pasajero_id: passenger.pasajero_id,
          session_id: sessionId,
          active_ride_id: activeRideId || undefined,
        });

        if (!bundle.session_valid) {
          onSessionKicked?.(
            bundle.reason || "Tu sesión fue cerrada porque se inició en otro dispositivo."
          );
          return;
        }

        if (!force && bundle.state_version < lastVersionRef.current) return;
        lastVersionRef.current = bundle.state_version;

        if (bundle.pasajero) onPassengerUpdated?.(bundle.pasajero);
        if (bundle.ride_history) setHistory(bundle.ride_history);
        if (bundle.notifications) setNotifications(bundle.notifications);

        // Disparar sonidos únicos en vivo para Pasajero (ofertas, llegada, fin, mensajes, avisos)
        const nextOffers = bundle.ofertas || [];
        if (prevOfferIdsRef.current !== null && bundle.ride?.estado === "BUSCANDO") {
          const hasNewOffer = nextOffers.some((o) => !prevOfferIdsRef.current!.has(o.oferta_id));
          if (hasNewOffer) playSound("NEW_OFFER");
        }
        prevOfferIdsRef.current = new Set(nextOffers.map((o) => o.oferta_id));

        const nextChatUnread = bundle.unread_trip_chat || 0;
        if (nextChatUnread > prevUnreadChatRef.current) {
          playSound("MESSAGE");
        }
        prevUnreadChatRef.current = nextChatUnread;
        setUnreadTripChat(nextChatUnread);

        const nextNotifUnread = (bundle.notifications || []).filter(
          (n) => !n.leido_por.includes(passenger.pasajero_id)
        ).length;
        if (nextNotifUnread > prevUnreadNotifRef.current) {
          playSound("NOTIFICATION");
        }
        prevUnreadNotifRef.current = nextNotifUnread;

        const nextRideStatus = bundle.ride?.estado || null;
        if (nextRideStatus && nextRideStatus !== prevRideStatusRef.current) {
          if (nextRideStatus === "ASIGNADO") playSound("RIDE_ACCEPTED");
          else if (nextRideStatus === "CONDUCTOR_LLEGO") playSound("DRIVER_ARRIVED");
          else if (nextRideStatus === "COMPLETADO") playSound("RIDE_COMPLETED");
          else if (nextRideStatus === "CANCELADO") playSound("CANCEL_OR_ALERT");
        }
        prevRideStatusRef.current = nextRideStatus;

        if (bundle.ride && !["COMPLETADO", "CANCELADO"].includes(bundle.ride.estado)) {
          setActiveRideId(bundle.ride.viaje_id);
          setRideDetail({
            viaje: bundle.ride,
            ofertas: bundle.ofertas || [],
            conductor: bundle.conductor || null,
            vehiculo: bundle.vehiculo || null,
          });
        } else if (bundle.ride && bundle.ride.estado === "COMPLETADO") {
          setRideDetail({
            viaje: bundle.ride,
            ofertas: [],
            conductor: bundle.conductor || null,
            vehiculo: bundle.vehiculo || null,
          });
          setShowRatingModal(true);
        } else {
          setRideDetail(null);
          setActiveRideId(null);
        }
      } catch {
        // graceful offline resilience
      } finally {
        inFlightRef.current = false;
      }
    },
    [repo, passenger.pasajero_id, sessionId, activeRideId, onPassengerUpdated, onSessionKicked]
  );

  useEffect(() => {
    refreshRideState(true);
    const unsub = subscribeSandboxSync(() => refreshRideState(true));
    const onVis = () => {
      if (!document.hidden) refreshRideState(true);
    };
    document.addEventListener("visibilitychange", onVis);
    // 1 sola petición rápida cada 3.5s cuando hay búsqueda/viaje activo; 20s en reposo (optimizado para consumo mínimo)
    const pollMs = activeRideId ? 3500 : 20000;
    const poll = setInterval(() => refreshRideState(false), pollMs);
    return () => {
      unsub();
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(poll);
    };
  }, [refreshRideState, activeRideId]);

  // Auto-expirar solicitud de pasajero si supera el tiempo de espera (3 minutos) sin ser aceptada
  const REQUEST_WAIT_SECONDS = 180;
  const expiredRideTriggeredRef = useRef<string | null>(null);
  useEffect(() => {
    const r = rideDetail?.viaje;
    if (!r || r.estado !== "BUSCANDO") return;
    const elapsedSec = Math.floor((nowTick - new Date(r.creado_en).getTime()) / 1000);
    if (elapsedSec >= REQUEST_WAIT_SECONDS && expiredRideTriggeredRef.current !== r.viaje_id) {
      expiredRideTriggeredRef.current = r.viaje_id;
      setActiveRideId(null);
      setRideDetail(null);
      setActionError("Tu solicitud expiró tras 3 minutos sin respuesta. Podés volver a pedirla ahora.");
      repo
        .cancelRide({
          viaje_id: r.viaje_id,
          actor_rol: "PASAJERO",
          actor_id: passenger.pasajero_id,
          motivo: "Tiempo de espera de solicitud agotado (3 min)",
        })
        .catch(() => {});
    }
  }, [nowTick, rideDetail?.viaje, passenger.pasajero_id, repo]);

  async function handleRequestRide() {
    setActionError("");
    if (originRef.trim().length < 5) {
      setActionError("Escribe un Punto de referencia claro (ej. De la gasolinera Puma 2c al sur).");
      return;
    }
    setSubmitting(true);
    try {
      const createdRide = await repo.createRide({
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
        paradas: stops.map((s, idx) => ({
          ...s,
          direccion: s.direccion.trim() || `Parada intermedia ${idx + 1}`,
          referencia: s.referencia.trim() || s.direccion.trim() || `Parada ${idx + 1}`,
        })),
        distancia_km: routeKm,
        duracion_min: routeMin,
        oferta_pasajero_nio:
          city.modo_operacion === "TARIFA_FIJA"
            ? selectedFare.tarifa_sugerida_nio
            : offerNio,
        metodo_pago: paymentMethod,
        notas_pasajero: notes,
      });
      // Actualización inmediata en UI sin esperar 3 consultas extra
      setActiveRideId(createdRide.viaje_id);
      setRideDetail({
        viaje: createdRide,
        ofertas: [],
        conductor: null,
        vehiculo: null,
      });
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
      rateLabel: "Ágil y rápido",
    },
    {
      id: "CARRO",
      label: "VEKTO AUTO",
      enabled: g.feature_carro,
      icon: <Car className="h-5 w-5" />,
      rateLabel: "Cómodo 4 pas.",
    },
    {
      id: "CARRO_AC",
      label: "AUTO A/C",
      enabled: g.feature_carro_ac,
      icon: <Wind className="h-5 w-5" />,
      rateLabel: "Climatizado",
    },
    {
      id: "ENVIO_MOTO",
      label: "VEKTO ENVÍOS",
      enabled: g.feature_envios,
      icon: <Package className="h-5 w-5" />,
      rateLabel: "Mandados",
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
      {/* Mapa Interactivo Full-Bleed (OpenStreetMap Gratis + OSRM + Pines Arrastrables) */}
      <div className="relative h-[44vh] min-h-[280px] lg:h-full w-full">
        <InteractiveMap
          center={[city.lat_centro, city.lng_centro]}
          origin={{
            lat: ride ? ride.origen_lat : origin.lat,
            lng: ride ? ride.origen_lng : origin.lng,
            label: ride ? ride.origen_referencia : originRef,
          }}
          stops={
            ride
              ? (ride.paradas || []).map((s, i) => ({
                  lat: s.lat,
                  lng: s.lng,
                  label: `Parada ${i + 1}: ${s.direccion}`,
                }))
              : stops.map((s, i) => ({
                  lat: s.lat,
                  lng: s.lng,
                  label: s.direccion || `Parada ${i + 1}`,
                }))
          }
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
          draggablePins={!ride}
          onMapClick={(lat, lng) => {
            if (ride) return;
            resolveCoordsToAddress(lat, lng, pinMode, false);
          }}
          onOriginDragEnd={(lat, lng) => {
            if (ride) return;
            resolveCoordsToAddress(lat, lng, "ORIGEN", false);
          }}
          onStopDragEnd={(index, lat, lng) => {
            if (ride) return;
            resolveCoordsToAddress(lat, lng, index === 0 ? "STOP_0" : "STOP_1", false);
          }}
          onDestinationDragEnd={(lat, lng) => {
            if (ride) return;
            resolveCoordsToAddress(lat, lng, "DESTINO", false);
          }}
          className="h-full w-full"
        />

        {/* Pill flotante ruta real */}
        <div className="absolute top-3 left-3 lg:left-[460px] z-20 px-3 py-1.5 rounded-full bg-[#0B1120]/90 backdrop-blur-md border border-white/10 text-white text-xs font-display font-extrabold tabular-nums flex items-center gap-1.5 shadow-xl">
          <Navigation className="h-3.5 w-3.5 text-[#0EA5E9]" />
          {(ride ? ride.distancia_km : routeKm).toFixed(1)} km • ~{ride ? ride.duracion_min : routeMin} min
          {stops.length > 0 && !ride && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#F59E0B] text-[#0B1120] text-[9px] font-black">
              +{stops.length} parada{stops.length > 1 ? "s" : ""}
            </span>
          )}
        </div>

        <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
          {!ride && (
            <button
              type="button"
              onClick={() => {
                const cycle: RouteTarget[] = [
                  "ORIGEN",
                  ...(stops.length >= 1 ? (["STOP_0"] as RouteTarget[]) : []),
                  ...(stops.length >= 2 ? (["STOP_1"] as RouteTarget[]) : []),
                  "DESTINO",
                ];
                const idx = cycle.indexOf(pinMode);
                setPinMode(cycle[(idx + 1) % cycle.length]);
              }}
              className="px-3 py-1.5 rounded-full bg-[#0B1120]/90 backdrop-blur-md border border-white/10 text-white text-[11px] font-semibold shadow-xl cursor-pointer"
            >
              Marcar en mapa:{" "}
              <strong className="text-[#B4F000]">
                {pinMode === "ORIGEN"
                  ? "A (Recogida)"
                  : pinMode === "DESTINO"
                  ? "B (Destino)"
                  : pinMode === "STOP_0"
                  ? "Parada 1"
                  : "Parada 2"}
              </strong>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowNotifs((v) => !v);
              setShowHistory(false);
              repo.markNotificationsRead(passenger.pasajero_id).catch(() => {});
              setNotifications((prev) =>
                prev.map((n) =>
                  n.leido_por.includes(passenger.pasajero_id)
                    ? n
                    : { ...n, leido_por: [...n.leido_por, passenger.pasajero_id] }
                )
              );
            }}
            className="relative h-9 w-9 rounded-full bg-[#0B1120]/90 backdrop-blur-md border border-white/10 text-white shadow-xl flex items-center justify-center cursor-pointer"
            title="Notificaciones"
          >
            <Bell className="h-4 w-4 text-[#B4F000]" />
            {notifications.filter((n) => !n.leido_por.includes(passenger.pasajero_id)).length > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-black flex items-center justify-center">
                {notifications.filter((n) => !n.leido_por.includes(passenger.pasajero_id)).length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowHistory((v) => !v);
              setShowNotifs(false);
            }}
            className="h-9 w-9 rounded-full bg-[#0B1120]/90 backdrop-blur-md border border-white/10 text-white shadow-xl flex items-center justify-center cursor-pointer"
            title="Historial de viajes"
          >
            <History className="h-4 w-4" />
          </button>
        </div>

        {/* Botón GPS Mi Ubicación + Ayuda Arrastrar Pin */}
        {!ride && (
          <div className="absolute bottom-9 left-3 right-3 lg:left-[460px] lg:bottom-5 z-20 flex items-center justify-between gap-2 pointer-events-none">
            <div className="pointer-events-auto px-3 py-1.5 rounded-full bg-[#0B1120]/85 backdrop-blur-md border border-white/10 text-[11px] font-semibold text-white/95 flex items-center gap-1.5 shadow-lg">
              <Move className="h-3 w-3 text-[#B4F000] shrink-0" />
              <span className="truncate">Hacé zoom libre y arrastrá pin A, 1 o B</span>
            </div>
            <button
              type="button"
              onClick={handleUseMyGps}
              disabled={locatingGps}
              className="pointer-events-auto h-10 px-3.5 rounded-full bg-[#059669] hover:bg-emerald-500 text-white text-xs font-display font-extrabold shadow-xl flex items-center gap-1.5 cursor-pointer shrink-0 border-2 border-white/90"
              title="Ubicarme por GPS"
            >
              {locatingGps ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LocateFixed className="h-4 w-4" />
              )}
              <span>{userGps ? "Mi GPS ✓" : "Mi Ubicación"}</span>
            </button>
          </div>
        )}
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
                      setOriginRef(`${p.label} — ${p.ref}`);
                    } else if (pinMode === "DESTINO") {
                      setDestination({ lat: p.lat, lng: p.lng, direccion: p.label });
                      setDestRef(p.ref);
                    } else {
                      const idx = pinMode === "STOP_0" ? 0 : 1;
                      setStops((prev) =>
                        prev.map((s, i) =>
                          i === idx ? { lat: p.lat, lng: p.lng, direccion: p.label, referencia: p.ref } : s
                        )
                      );
                    }
                  }}
                  style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                  className="px-3 py-1.5 rounded-full border text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  📍 {p.label}
                </button>
              ))}
            </div>

            {/* Planificador de Ruta Claro: A Recogida -> Paradas Intermedias (2 Destinos) -> B Destino Final */}
            {gpsStatusMsg && (
              <div className="px-3 py-2 rounded-xl bg-[#ECFDF5] border border-[#10B981]/40 text-[#059669] text-[11px] font-bold flex items-center gap-1.5">
                <LocateFixed className="h-3.5 w-3.5 shrink-0" />
                <span>{gpsStatusMsg}</span>
              </div>
            )}

            <div className="space-y-3 relative">
              {/* 1. BLOQUE A: PUNTO DE RECOGIDA */}
              <div
                className="rounded-2xl p-3 border-2 space-y-2 relative"
                style={{
                  backgroundColor: subSurface,
                  borderColor:
                    pinMode === "ORIGEN"
                      ? isLightTheme
                        ? "#059669"
                        : "#B4F000"
                      : borderColor,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setPinMode("ORIGEN")}
                    className="text-[11px] font-display font-extrabold uppercase tracking-wide flex items-center gap-1.5 cursor-pointer"
                    style={{ color: priceColor }}
                  >
                    <span className="h-5 w-5 rounded-full bg-[#059669] text-white text-[10px] font-black inline-flex items-center justify-center">
                      A
                    </span>
                    Punto de Recogida *
                  </button>
                  <button
                    type="button"
                    onClick={handleUseMyGps}
                    disabled={locatingGps}
                    className="text-[11px] font-bold text-[#0EA5E9] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <LocateFixed className="h-3 w-3" />
                    {locatingGps ? "Ubicando..." : "Usar mi GPS"}
                  </button>
                </div>

                <div className="relative">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={originRef}
                    onFocus={() => {
                      setPinMode("ORIGEN");
                      setActiveSearchField("ORIGEN");
                    }}
                    onChange={(e) => {
                      setOriginRef(e.target.value);
                      setActiveSearchField("ORIGEN");
                    }}
                    placeholder="Buscar comercio, banco, restaurante, gasolinera o calle..."
                    style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
                    className="w-full min-h-[44px] border rounded-xl pl-9 pr-9 text-xs font-medium"
                  />
                  {originRef && (
                    <button
                      type="button"
                      onClick={() => {
                        setOriginRef("");
                        setActiveSearchField("ORIGEN");
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                      aria-label="Limpiar punto de recogida"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {activeSearchField === "ORIGEN" && (
                  <div
                    className="mt-1 rounded-xl border shadow-2xl overflow-hidden max-h-64 overflow-y-auto z-30"
                    style={{ backgroundColor: cardBg, borderColor }}
                  >
                    <div
                      className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider flex items-center justify-between border-b"
                      style={{ backgroundColor: subSurface, borderColor, color: textSecondary }}
                    >
                      <span>
                        {userGps
                          ? "Comercios y lugares ordenados por cercanía GPS"
                          : `Comercios y puntos conocidos en ${city.nombre_ciudad}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveSearchField(null)}
                        className="text-slate-400 hover:text-slate-600 font-bold"
                      >
                        Cerrar ✕
                      </button>
                    </div>
                    {searchingRemote && (
                      <div className="px-3 py-2 text-[11px] text-[#0EA5E9] flex items-center gap-1.5">
                        <Loader2 className="h-3 w-3 animate-spin" /> Buscando comercios y direcciones en Nicaragua...
                      </div>
                    )}
                    {mergedSuggestions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectSuggestion(item, "ORIGEN")}
                        className="w-full text-left px-3 py-2.5 border-b last:border-b-0 hover:bg-emerald-500/10 transition flex items-start justify-between gap-2 cursor-pointer"
                        style={{ borderColor }}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold truncate" style={{ color: textPrimary }}>
                              {item.nombre}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-500/15 text-[9px] font-bold uppercase" style={{ color: textSecondary }}>
                              {item.categoria}
                            </span>
                          </div>
                          <div className="text-[11px] truncate mt-0.5" style={{ color: textSecondary }}>
                            {item.referencia}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-[#059669]/15 text-[#059669] text-[10px] font-extrabold tabular-nums shrink-0">
                          {formatProximityLabel(item.distancia_km)}
                        </span>
                      </button>
                    ))}
                    {mergedSuggestions.length === 0 && !searchingRemote && (
                      <div className="px-3 py-2.5 text-[11px]" style={{ color: textSecondary }}>
                        Sin coincidencias exactas. Escribí tu punto de referencia o arrastrá el pin A en el mapa.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 2. PARADAS INTERMEDIAS OPCIONALES (2 O MÁS DESTINOS EN UN MISMO VIAJE) */}
              {stops.map((stop, idx) => {
                const targetKey: RouteTarget = idx === 0 ? "STOP_0" : "STOP_1";
                return (
                  <div
                    key={targetKey}
                    className="rounded-2xl p-3 border-2 space-y-2 relative"
                    style={{
                      backgroundColor: subSurface,
                      borderColor: pinMode === targetKey ? "#F59E0B" : borderColor,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPinMode(targetKey)}
                        className="text-[11px] font-display font-extrabold uppercase tracking-wide flex items-center gap-1.5 text-[#F59E0B] cursor-pointer"
                      >
                        <span className="h-5 w-5 rounded-full bg-[#F59E0B] text-[#0B1120] text-[10px] font-black inline-flex items-center justify-center">
                          {idx + 1}
                        </span>
                        Parada Intermedia {idx + 1} (Antes del Destino)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveStop(idx)}
                        className="text-[11px] font-bold text-[#EF4444] hover:underline cursor-pointer"
                      >
                        Quitar ✕
                      </button>
                    </div>
                    <div className="relative">
                      <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={stop.direccion}
                        onFocus={() => {
                          setPinMode(targetKey);
                          setActiveSearchField(targetKey);
                        }}
                        onChange={(e) => {
                          const val = e.target.value;
                          setStops((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, direccion: val, referencia: val } : s))
                          );
                          setActiveSearchField(targetKey);
                        }}
                        placeholder={`Buscar comercio o lugar para Parada ${idx + 1}...`}
                        style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
                        className="w-full min-h-[44px] border rounded-xl pl-9 pr-8 text-xs font-medium"
                      />
                    </div>

                    {activeSearchField === targetKey && (
                      <div
                        className="mt-1 rounded-xl border shadow-2xl overflow-hidden max-h-60 overflow-y-auto z-30"
                        style={{ backgroundColor: cardBg, borderColor }}
                      >
                        <div
                          className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider flex items-center justify-between border-b"
                          style={{ backgroundColor: subSurface, borderColor, color: textSecondary }}
                        >
                          <span>Comercios cercanos para Parada {idx + 1}</span>
                          <button
                            type="button"
                            onClick={() => setActiveSearchField(null)}
                            className="text-slate-400 hover:text-slate-600 font-bold"
                          >
                            Cerrar ✕
                          </button>
                        </div>
                        {searchingRemote && (
                          <div className="px-3 py-2 text-[11px] text-[#0EA5E9] flex items-center gap-1.5">
                            <Loader2 className="h-3 w-3 animate-spin" /> Buscando comercios...
                          </div>
                        )}
                        {mergedSuggestions.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectSuggestion(item, targetKey)}
                            className="w-full text-left px-3 py-2.5 border-b last:border-b-0 hover:bg-amber-500/10 transition flex items-start justify-between gap-2 cursor-pointer"
                            style={{ borderColor }}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold truncate" style={{ color: textPrimary }}>
                                  {item.nombre}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-[#D97706] text-[9px] font-bold uppercase">
                                  {item.categoria}
                                </span>
                              </div>
                              <div className="text-[11px] truncate mt-0.5" style={{ color: textSecondary }}>
                                {item.referencia}
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-[#D97706] text-[10px] font-extrabold tabular-nums shrink-0">
                              {formatProximityLabel(item.distancia_km)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* 3. BLOQUE B: DESTINO FINAL + BOTÓN AGREGAR PARADA INTERMEDIA */}
              <div
                className="rounded-2xl p-3 border-2 space-y-2 relative"
                style={{
                  backgroundColor: subSurface,
                  borderColor: pinMode === "DESTINO" ? "#0EA5E9" : borderColor,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setPinMode("DESTINO")}
                    className="text-[11px] font-display font-extrabold uppercase tracking-wide flex items-center gap-1.5 cursor-pointer"
                    style={{ color: isLightTheme ? "#0B1120" : "#F8FAFC" }}
                  >
                    <span className="h-5 w-5 rounded-md bg-[#0B1120] text-[#B4F000] border border-[#B4F000]/60 text-[10px] font-black inline-flex items-center justify-center">
                      B
                    </span>
                    Destino Final *
                  </button>
                  {stops.length < 2 && (
                    <button
                      type="button"
                      onClick={handleAddIntermediateStop}
                      className="px-2.5 py-1 rounded-full bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 border border-[#F59E0B]/40 text-[#D97706] text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="h-3 w-3" />
                      {stops.length === 0 ? "Parada previa (2 destinos)" : "Otra parada"}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="relative">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={destination.direccion}
                      onFocus={() => {
                        setPinMode("DESTINO");
                        setActiveSearchField("DESTINO");
                      }}
                      onChange={(e) => {
                        setDestination({ ...destination, direccion: e.target.value });
                        setActiveSearchField("DESTINO");
                      }}
                      placeholder="Buscar destino (ej. Calzada, Hotel, Banco, Palí...)"
                      style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
                      className="w-full min-h-[44px] border rounded-xl pl-9 pr-8 text-xs font-medium"
                    />
                    {destination.direccion && (
                      <button
                        type="button"
                        onClick={() => {
                          setDestination({ ...destination, direccion: "" });
                          setActiveSearchField("DESTINO");
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                        aria-label="Limpiar destino"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={destRef}
                    onChange={(e) => setDestRef(e.target.value)}
                    placeholder="Detalle del destino (portón, edificio...)"
                    style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
                    className="min-h-[44px] border rounded-xl px-3 text-xs"
                  />
                </div>

                {activeSearchField === "DESTINO" && (
                  <div
                    className="mt-1 rounded-xl border shadow-2xl overflow-hidden max-h-64 overflow-y-auto z-30"
                    style={{ backgroundColor: cardBg, borderColor }}
                  >
                    <div
                      className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider flex items-center justify-between border-b"
                      style={{ backgroundColor: subSurface, borderColor, color: textSecondary }}
                    >
                      <span>Comercios, hoteles, bancos y destinos ({city.nombre_ciudad})</span>
                      <button
                        type="button"
                        onClick={() => setActiveSearchField(null)}
                        className="text-slate-400 hover:text-slate-600 font-bold"
                      >
                        Cerrar ✕
                      </button>
                    </div>
                    {searchingRemote && (
                      <div className="px-3 py-2 text-[11px] text-[#0EA5E9] flex items-center gap-1.5">
                        <Loader2 className="h-3 w-3 animate-spin" /> Buscando comercios y direcciones en Nicaragua...
                      </div>
                    )}
                    {mergedSuggestions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectSuggestion(item, "DESTINO")}
                        className="w-full text-left px-3 py-2.5 border-b last:border-b-0 hover:bg-sky-500/10 transition flex items-start justify-between gap-2 cursor-pointer"
                        style={{ borderColor }}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold truncate" style={{ color: textPrimary }}>
                              {item.nombre}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-[#0EA5E9] text-[9px] font-bold uppercase">
                              {item.categoria}
                            </span>
                          </div>
                          <div className="text-[11px] truncate mt-0.5" style={{ color: textSecondary }}>
                            {item.referencia}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-[#0EA5E9]/15 text-[#0EA5E9] text-[10px] font-extrabold tabular-nums shrink-0">
                          {formatProximityLabel(item.distancia_km)}
                        </span>
                      </button>
                    ))}
                    {mergedSuggestions.length === 0 && !searchingRemote && (
                      <div className="px-3 py-2.5 text-[11px]" style={{ color: textSecondary }}>
                        Sin coincidencias exactas. Podés acercar el mapa con + y arrastrar el pin B exactamente al lugar.
                      </div>
                    )}
                  </div>
                )}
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
                <span className="font-bold tabular-nums">
                  {t("Estimado", "Estimate")}: {routeKm.toFixed(1)} km • ~{routeMin} min ·{" "}
                  {t("Sugerido", "Suggested")} {formatCordobas(selectedFare.tarifa_sugerida_nio)}
                </span>
                {prefs.showUsdReference && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-[#D97706] text-[11px] font-extrabold tabular-nums">
                    ≈ {formatUsdRef(offerNio, g.tasa_cambio_usd_nio)}
                  </span>
                )}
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
                      {t("Tu Oferta", "Your Offer")}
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
                  className="min-h-[44px] border rounded-xl px-3 text-xs font-semibold"
                >
                  <option value="EFECTIVO_NIO">💵 Efectivo Córdobas (C$)</option>
                  <option value="EFECTIVO_USD">💵 Efectivo Dólares (USD)</option>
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

            {/* ESTADO BUSCANDO: TEMPORIZADOR DE ESPERA + OFERTAS EN VIVO CON ESTRELLAS Y VIAJES */}
            {ride.estado === "BUSCANDO" && (() => {
              const reqLeftSec = Math.max(
                0,
                REQUEST_WAIT_SECONDS - Math.floor((nowTick - new Date(ride.creado_en).getTime()) / 1000)
              );
              const mm = Math.floor(reqLeftSec / 60);
              const ss = String(reqLeftSec % 60).padStart(2, "0");
              const pct = Math.max(0, Math.min(100, (reqLeftSec / REQUEST_WAIT_SECONDS) * 100));
              return (
              <div className="space-y-3">
                <div
                  className="p-3.5 rounded-2xl border space-y-2.5"
                  style={{ backgroundColor: subSurface, borderColor }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold flex items-center gap-1.5">
                        Buscando conductores en {city.nombre_ciudad}...
                      </div>
                      <div className="text-[11px] tabular-nums" style={{ color: textSecondary }}>
                        Tu oferta:{" "}
                        <strong style={{ color: priceColor }}>
                          {formatCordobas(ride.oferta_pasajero_nio)}
                        </strong>{" "}
                        • ⏱️ Expira en{" "}
                        <strong className={reqLeftSec <= 30 ? "text-[#EF4444]" : "text-[#0EA5E9]"}>
                          {mm}:{ss}
                        </strong>
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const nextVal = ride.oferta_pasajero_nio + 10;
                          setRideDetail((prev) =>
                            prev ? { ...prev, viaje: { ...prev.viaje, oferta_pasajero_nio: nextVal, precio_final_nio: nextVal } } : prev
                          );
                          await repo.updatePassengerOffer(ride.viaje_id, nextVal);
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
                  <div className="h-1.5 w-full rounded-full bg-slate-500/20 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-1000"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: reqLeftSec <= 30 ? "#EF4444" : "#059669",
                      }}
                    />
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
                              <div className="text-xs flex flex-wrap items-center gap-1.5 mt-0.5" style={{ color: textSecondary }}>
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-500/15 text-[#F59E0B] font-extrabold tabular-nums">
                                  <Star className="h-3 w-3 fill-[#F59E0B]" />
                                  {(o.conductor?.calificacion_promedio ?? 5).toFixed(1)}
                                </span>
                                <span className="font-bold tabular-nums">
                                  ({o.conductor?.total_viajes ?? 0} viajes)
                                </span>
                                <span>
                                  • {o.vehiculo?.marca} {o.vehiculo?.modelo} ({o.vehiculo?.placa})
                                </span>
                              </div>
                              <div className="text-[11px] font-bold text-[#059669] mt-1 tabular-nums">
                                Llega en ~{o.eta_minutos} min • Oferta expira en {secsLeft}s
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
                                  const accepted = await repo.acceptOffer(o.oferta_id);
                                  setRideDetail((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          viaje: accepted,
                                          ofertas: [],
                                          conductor: o.conductor || prev.conductor,
                                          vehiculo: o.vehiculo || prev.vehiculo,
                                        }
                                      : prev
                                  );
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
                                setRideDetail((prev) =>
                                  prev
                                    ? { ...prev, ofertas: prev.ofertas.filter((x) => x.oferta_id !== o.oferta_id) }
                                    : prev
                                );
                                await repo.rejectOffer(o.oferta_id);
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
                    Esperando ofertas de conductores cercanos...
                  </div>
                )}
              </div>
              );
            })()}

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
                    <div className="text-xs flex flex-wrap items-center gap-1.5 mt-0.5" style={{ color: textSecondary }}>
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-500/15 text-[#F59E0B] font-extrabold tabular-nums">
                        <Star className="h-3 w-3 fill-[#F59E0B]" />
                        {Number(rideDetail.conductor.calificacion_promedio || 5).toFixed(1)}
                      </span>
                      <span className="font-bold tabular-nums">
                        ({rideDetail.conductor.total_viajes} viajes)
                      </span>
                      <span>
                        • {rideDetail.vehiculo?.marca} {rideDetail.vehiculo?.modelo} ({rideDetail.vehiculo?.color})
                      </span>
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

        {/* Notificaciones desplegables para Pasajero */}
        {showNotifs && (
          <div className="mt-5 pt-4 border-t space-y-2.5" style={{ borderColor }}>
            <div className="flex items-center justify-between">
              <div className="text-xs font-display font-extrabold flex items-center gap-1.5">
                <Bell className="h-3.5 w-3.5 text-[#059669]" />
                Notificaciones ({notifications.length})
              </div>
              <button
                type="button"
                onClick={() => setShowNotifs(false)}
                className="text-[11px] font-bold"
                style={{ color: textSecondary }}
              >
                Cerrar ✕
              </button>
            </div>
            {notifications.length === 0 ? (
              <div className="text-xs py-2" style={{ color: textSecondary }}>
                Sin notificaciones nuevas.
              </div>
            ) : (
              notifications.slice(0, 8).map((n) => (
                <div
                  key={n.notificacion_id}
                  style={{ backgroundColor: subSurface, borderColor }}
                  className="p-3 rounded-2xl border space-y-1 text-xs"
                >
                  <div className="font-bold">{n.titulo}</div>
                  <div className="text-[11px]" style={{ color: textSecondary }}>
                    {n.mensaje}
                  </div>
                </div>
              ))
            )}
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
            const rideIdToCancel = ride.viaje_id;
            // Liberación inmediata de UI (0ms de espera percibida)
            setShowCancelModal(false);
            setActiveRideId(null);
            setRideDetail(null);
            await repo.cancelRide({
              viaje_id: rideIdToCancel,
              actor_rol: "PASAJERO",
              actor_id: passenger.pasajero_id,
              motivo,
            });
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
