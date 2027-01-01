"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Power,
  Navigation,
  Wallet,
  Award,
  MessageSquare,
  ShieldAlert,
  MapPin,
  Clock,
  CheckCircle2,
  ExternalLink,
  Upload,
  XCircle,
  AlertCircle,
  Map as MapIcon,
  History,
  Bell,
  UserCircle2,
  TrendingUp,
  TrendingDown,
  Plus,
  Trash2,
  Star,
  FileCheck2,
  LogOut,
  Car,
  Settings,
} from "lucide-react";
import { useAppPreferences } from "@/lib/preferences";
import type {
  AppConfigBundle,
  AppNotification,
  BankAccount,
  CityConfig,
  Driver,
  DriverExpense,
  NavAppPreference,
  Ride,
  RideOffer,
  Vehicle,
  WalletMovement,
} from "@vekto/shared";
import {
  buildNavigationLinks,
  compressImageFileToBase64,
  formatCordobas,
  getVektoRepository,
  subscribeSandboxSync,
} from "@vekto/shared";
import { TripChatDrawer } from "./TripChatDrawer";
import { SafetySosModal } from "./SafetySosModal";
import { RatingModal } from "./RatingModal";
import { CancelRideModal } from "./CancelRideModal";

const InteractiveMap = dynamic(() => import("./InteractiveMap"), { ssr: false });

type DriverTab = "MAPA" | "VIAJES" | "BILLETERA" | "AVISOS" | "PERFIL";

interface DriverRadarExperienceProps {
  config: AppConfigBundle;
  city: CityConfig;
  driver: Driver;
  vehicle: Vehicle | null;
  sessionId?: string;
  isLightTheme: boolean;
  onDriverUpdated: (next: Driver) => void;
  onSessionKicked: (reason: string) => void;
  onLogout: () => void;
  onOpenSettings?: () => void;
}

export function DriverRadarExperience({
  config,
  city,
  driver,
  vehicle,
  sessionId,
  isLightTheme,
  onDriverUpdated,
  onSessionKicked,
  onLogout,
  onOpenSettings,
}: DriverRadarExperienceProps) {
  const repo = getVektoRepository();
  const { prefs, playSound, t } = useAppPreferences();
  const g = config.global;

  const [activeTab, setActiveTab] = useState<DriverTab>("MAPA");
  const [availableRides, setAvailableRides] = useState<
    Array<
      Ride & {
        distancia_al_pasajero_km: number;
        pasajero: {
          nombre: string;
          calificacion_promedio: number;
          total_viajes: number;
          cedula_verificada: boolean;
        } | null;
      }
    >
  >([]);
  const [pendingOffers, setPendingOffers] = useState<RideOffer[]>([]);
  const [ignoredIds, setIgnoredIds] = useState<string[]>([]);
  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const [activePassenger, setActivePassenger] = useState<{
    pasajero_id: string;
    nombre: string;
    telefono_ni: string;
    calificacion_promedio: number;
    total_viajes: number;
  } | null>(null);
  const [rideHistory, setRideHistory] = useState<Ride[]>([]);
  const [expenses, setExpenses] = useState<DriverExpense[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [unreadChat, setUnreadChat] = useState(0);
  const [showTripChat, setShowTripChat] = useState(false);
  const [showSos, setShowSos] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [completedRideToRate, setCompletedRideToRate] = useState<Ride | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [onlineError, setOnlineError] = useState("");
  const [etaPick, setEtaPick] = useState(4);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [togglingOnline, setTogglingOnline] = useState(false);

  // Billetera + Recargas + Gastos personales
  const [wallet, setWallet] = useState<{
    saldo_billetera_nio: number;
    modo_lanzamiento_gratis: boolean;
    es_conductor_fundador: boolean;
    exento_comision_hasta: string;
    saldo_minimo_requerido_nio: number;
    ganancias_totales_nio: number;
    ahorro_comision_0_pct_nio: number;
    cuentas_bancarias: BankAccount[];
    movimientos: WalletMovement[];
  } | null>(null);
  const [rechargeAmount, setRechargeAmount] = useState(200);
  const [rechargeBank, setRechargeBank] = useState(
    config.cuentas_bancarias[0]?.banco || "BAC Credomatic Nicaragua"
  );
  const [rechargeRef, setRechargeRef] = useState("");
  const [rechargeReceipt, setRechargeReceipt] = useState("");
  const [rechargeSent, setRechargeSent] = useState(false);

  // Formulario gasto operativo (Combustible / Mantenimiento)
  const [expCategory, setExpCategory] = useState<DriverExpense["categoria"]>("COMBUSTIBLE");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");

  // Carga diferida de Récord de Policía (plazo 5 días hábiles, máx 3 meses emisión)
  const [policePhoto, setPolicePhoto] = useState("");
  const [policeIssueDate, setPoliceIssueDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [policeMsg, setPoliceMsg] = useState("");
  const [policeLockedFromServer, setPoliceLockedFromServer] = useState(false);

  const policeRecordLocked =
    policeLockedFromServer ||
    Boolean(
      driver.record_policia_pendiente &&
        driver.record_policia_estado !== "APROBADO" &&
        driver.record_policia_limite &&
        nowTick > new Date(driver.record_policia_limite).getTime()
    );

  // Control anti-intermitencia: 1 sola petición en vuelo + versión monótona + detectores de sonido
  const inFlightRef = useRef(false);
  const lastVersionRef = useRef(0);
  const finishedRideIdsRef = useRef<Set<string>>(new Set());
  const prevRideIdsRef = useRef<Set<string> | null>(null);
  const prevUnreadChatRef = useRef(0);
  const prevUnreadNotifRef = useRef(0);
  const prevActiveRideStatusRef = useRef<string | null>(null);
  const [advancingStatus, setAdvancingStatus] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const refreshRadar = useCallback(
    async (force = false) => {
      if (inFlightRef.current && !force) return;
      if (typeof document !== "undefined" && document.hidden && !force) return;
      inFlightRef.current = true;
      try {
        const bundle = await repo.getDriverLiveBundle({
          conductor_id: driver.conductor_id,
          session_id: sessionId,
        });

        if (!bundle.session_valid) {
          onSessionKicked(
            bundle.reason || "Tu sesión fue cerrada porque se inició en otro dispositivo."
          );
          return;
        }

        // Ignorar respuestas viejas fuera de orden para eliminar parpadeos/intermitencia
        if (!force && bundle.state_version < lastVersionRef.current) {
          return;
        }
        lastVersionRef.current = bundle.state_version;

        if (bundle.conductor) onDriverUpdated(bundle.conductor);
        if (bundle.wallet) setWallet(bundle.wallet);
        setPoliceLockedFromServer(Boolean(bundle.police_record_locked));

        // Disparar sonidos únicos en vivo al detectar nuevos viajes, mensajes, avisos o cambios de estado
        const incomingRides = bundle.available_rides || [];
        if (prevRideIdsRef.current !== null && bundle.conductor?.online) {
          const hasBrandNewRide = incomingRides.some(
            (r) => !prevRideIdsRef.current!.has(r.viaje_id)
          );
          if (hasBrandNewRide) playSound("NEW_RIDE");
        }
        prevRideIdsRef.current = new Set(incomingRides.map((r) => r.viaje_id));

        const nextUnreadChat = bundle.unread_trip_chat || 0;
        if (nextUnreadChat > prevUnreadChatRef.current) {
          playSound("MESSAGE");
        }
        prevUnreadChatRef.current = nextUnreadChat;

        const nextNotifs = bundle.notifications || [];
        const nextUnreadNotifs = nextNotifs.filter(
          (n) => !n.leido_por.includes(driver.conductor_id)
        ).length;
        if (nextUnreadNotifs > prevUnreadNotifRef.current) {
          playSound("NOTIFICATION");
        }
        prevUnreadNotifRef.current = nextUnreadNotifs;

        const nextStatus = bundle.active_ride?.estado || null;
        if (nextStatus && nextStatus !== prevActiveRideStatusRef.current) {
          if (nextStatus === "ASIGNADO") {
            playSound("RIDE_ACCEPTED");
            if (prefs.autoOpenNav && bundle.active_ride) {
              const nav = buildNavigationLinks(
                bundle.active_ride.origen_lat,
                bundle.active_ride.origen_lng
              );
              window.open(
                prefs.navApp === "GOOGLE_MAPS" ? nav.googleMapsUrl : nav.wazeUrl,
                "_blank",
                "noopener,noreferrer"
              );
            }
          } else if (nextStatus === "EN_CURSO") {
            playSound("RIDE_ACCEPTED");
          } else if (nextStatus === "COMPLETADO") {
            playSound("RIDE_COMPLETED");
          }
        } else if (
          !nextStatus &&
          prevActiveRideStatusRef.current &&
          prevActiveRideStatusRef.current !== "COMPLETADO"
        ) {
          playSound("CANCEL_OR_ALERT");
        }
        prevActiveRideStatusRef.current = nextStatus;

        if (bundle.available_rides) setAvailableRides(bundle.available_rides);
        if (bundle.pending_offers) setPendingOffers(bundle.pending_offers);
        const safeActiveRide =
          bundle.active_ride && !finishedRideIdsRef.current.has(bundle.active_ride.viaje_id)
            ? bundle.active_ride
            : null;
        setActiveRide(safeActiveRide);
        setActivePassenger(safeActiveRide ? bundle.active_ride_passenger || null : null);
        setUnreadChat(nextUnreadChat);
        if (bundle.ride_history) setRideHistory(bundle.ride_history);
        if (bundle.expenses) setExpenses(bundle.expenses);
        if (bundle.notifications) setNotifications(bundle.notifications);
      } catch {
        // resiliencia silenciosa en 3G/4G intermitente
      } finally {
        inFlightRef.current = false;
      }
    },
    [repo, driver.conductor_id, sessionId, onDriverUpdated, onSessionKicked]
  );

  useEffect(() => {
    refreshRadar(true);
    const unsub = subscribeSandboxSync(() => refreshRadar(true));
    const onVis = () => {
      if (!document.hidden) refreshRadar(true);
    };
    document.addEventListener("visibilitychange", onVis);
    // 1 sola petición rápida cada 4s cuando está online o con viaje activo; 18s si está offline (optimizado)
    const intervalMs = driver.online || activeRide ? 4000 : 18000;
    const poll = setInterval(() => refreshRadar(false), intervalMs);
    return () => {
      unsub();
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(poll);
    };
  }, [refreshRadar, driver.online, activeRide]);

  // Marcar notificaciones como leídas al entrar a pestaña Avisos
  useEffect(() => {
    if (activeTab === "AVISOS") {
      const hasUnread = notifications.some((n) => !n.leido_por.includes(driver.conductor_id));
      if (hasUnread) {
        setNotifications((prev) =>
          prev.map((n) =>
            n.leido_por.includes(driver.conductor_id)
              ? n
              : { ...n, leido_por: [...n.leido_por, driver.conductor_id] }
          )
        );
        repo.markNotificationsRead(driver.conductor_id).catch(() => {});
      }
    }
  }, [activeTab, notifications, driver.conductor_id, repo]);

  async function handleToggleOnline() {
    setOnlineError("");
    setTogglingOnline(true);
    const targetOnline = !driver.online;
    // Actualización optimista inmediata (0ms)
    onDriverUpdated({ ...driver, online: targetOnline });
    try {
      const updated = await repo.toggleDriverOnline(
        driver.conductor_id,
        targetOnline,
        city.lat_centro,
        city.lng_centro
      );
      onDriverUpdated(updated);
      refreshRadar(true);
    } catch (err) {
      onDriverUpdated({ ...driver, online: !targetOnline });
      const msg = err instanceof Error ? err.message : "No se pudo cambiar estado";
      setOnlineError(msg);
      if (msg.toLowerCase().includes("récord") || msg.toLowerCase().includes("record")) {
        setActiveTab("PERFIL");
      } else {
        setActiveTab("BILLETERA");
      }
    } finally {
      setTogglingOnline(false);
    }
  }

  async function handleNavPref(pref: NavAppPreference) {
    onDriverUpdated({ ...driver, app_navegacion_preferida: pref });
    const updated = await repo.updateDriverNavPreference(driver.conductor_id, pref);
    onDriverUpdated(updated);
  }

  async function handleOffer(ride: Ride, addNio: number) {
    setOnlineError("");
    try {
      const createdOffer = await repo.submitOffer({
        viaje_id: ride.viaje_id,
        conductor_id: driver.conductor_id,
        precio_ofertado_nio: ride.oferta_pasajero_nio + addNio,
        eta_minutos: etaPick,
      });
      setPendingOffers((prev) => [
        createdOffer,
        ...prev.filter((o) => o.oferta_id !== createdOffer.oferta_id),
      ]);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(60);
      }
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : "Error enviando oferta");
    }
  }

  async function handleCancelPendingOffer(ofertaId: string) {
    setOnlineError("");
    setPendingOffers((prev) => prev.filter((o) => o.oferta_id !== ofertaId));
    try {
      await repo.cancelOffer(ofertaId, driver.conductor_id);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : "No se pudo cancelar la oferta");
      refreshRadar(true);
    }
  }

  async function handleAdvanceStatus(nextStatus: "CONDUCTOR_LLEGO" | "EN_CURSO" | "COMPLETADO") {
    if (!activeRide || advancingStatus) return;
    setPinError("");
    const currentRide = activeRide;

    if (nextStatus === "COMPLETADO") {
      // Transición instantánea (0ms) para que nunca se sienta lento ni se quede pegado
      finishedRideIdsRef.current.add(currentRide.viaje_id);
      const isFreeNow =
        isLaunchFree ||
        Boolean(
          driver.exento_comision_hasta &&
            new Date(driver.exento_comision_hasta).getTime() > Date.now()
        );
      const optimisticDone: Ride = {
        ...currentRide,
        estado: "COMPLETADO",
        modo_lanzamiento_aplicado: isFreeNow,
        comision_pct_aplicada: isFreeNow ? 0 : currentRide.comision_pct_aplicada,
        comision_cobrada_nio: isFreeNow ? 0 : currentRide.comision_cobrada_nio,
        ganancia_neta_conductor_nio: isFreeNow
          ? currentRide.precio_final_nio
          : currentRide.ganancia_neta_conductor_nio,
        completado_en: new Date().toISOString(),
      };
      playSound("RIDE_COMPLETED");
      setActiveRide(null);
      setCompletedRideToRate(optimisticDone);
      setAdvancingStatus(true);
      try {
        const updated = await repo.updateRideStatus({
          viaje_id: currentRide.viaje_id,
          estado: "COMPLETADO",
        });
        setCompletedRideToRate((prev) =>
          prev && prev.viaje_id === updated.viaje_id ? updated : prev
        );
        refreshRadar(true);
      } catch (err) {
        finishedRideIdsRef.current.delete(currentRide.viaje_id);
        setCompletedRideToRate(null);
        setActiveRide(currentRide);
        setPinError(err instanceof Error ? err.message : "Error finalizando viaje");
      } finally {
        setAdvancingStatus(false);
      }
      return;
    }

    setAdvancingStatus(true);
    try {
      const updated = await repo.updateRideStatus({
        viaje_id: currentRide.viaje_id,
        estado: nextStatus,
        pin_inicio: nextStatus === "EN_CURSO" ? pinInput : undefined,
      });
      if (nextStatus === "CONDUCTOR_LLEGO") playSound("DRIVER_ARRIVED");
      if (nextStatus === "EN_CURSO") {
        playSound("RIDE_ACCEPTED");
        if (prefs.autoOpenNav && destNav) {
          window.open(
            prefs.navApp === "GOOGLE_MAPS" ? destNav.googleMapsUrl : destNav.wazeUrl,
            "_blank",
            "noopener,noreferrer"
          );
        }
      }
      setActiveRide(updated);
      refreshRadar(true);
    } catch (err) {
      setPinError(err instanceof Error ? err.message : "Error actualizando estado");
    } finally {
      setAdvancingStatus(false);
    }
  }

  async function handleSubmitRecharge(e: React.FormEvent) {
    e.preventDefault();
    if (rechargeAmount <= 0 || !rechargeRef.trim()) return;
    await repo.submitRechargeRequest({
      conductor_id: driver.conductor_id,
      monto_nio: rechargeAmount,
      banco: rechargeBank,
      referencia_bancaria: rechargeRef.trim(),
      comprobante_base64: rechargeReceipt || undefined,
    });
    setRechargeRef("");
    setRechargeReceipt("");
    setRechargeSent(true);
    refreshRadar(true);
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(expAmount);
    if (!Number.isFinite(val) || val <= 0) return;
    const item = await repo.addDriverExpense({
      conductor_id: driver.conductor_id,
      categoria: expCategory,
      descripcion: expDesc.trim() || expCategory,
      monto_nio: val,
    });
    setExpenses((prev) => [item, ...prev]);
    setExpDesc("");
    setExpAmount("");
  }

  async function handleUploadPoliceRecord(e: React.FormEvent) {
    e.preventDefault();
    setPoliceMsg("");
    if (!policePhoto) {
      setPoliceMsg("Adjunta primero la foto clara de tu Récord de Policía.");
      return;
    }
    try {
      const updated = await repo.uploadDriverPoliceRecord({
        conductor_id: driver.conductor_id,
        record_policia_url: policePhoto,
        record_emision: policeIssueDate,
        record_vencimiento: new Date(
          new Date(policeIssueDate).getTime() + 180 * 24 * 3600 * 1000
        )
          .toISOString()
          .slice(0, 10),
      });
      onDriverUpdated(updated);
      setPolicePhoto("");
      setPoliceMsg("✅ Récord de Policía cargado correctamente. ¡Gracias por mantener tu perfil al día!");
    } catch (err) {
      setPoliceMsg(err instanceof Error ? err.message : "Error subiendo Récord de Policía");
    }
  }

  // Cálculos de ingresos y gastos (Hoy y Total)
  const completedRides = useMemo(
    () => rideHistory.filter((r) => r.estado === "COMPLETADO"),
    [rideHistory]
  );
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayIncome = useMemo(
    () =>
      completedRides
        .filter((r) => (r.completado_en || r.creado_en).slice(0, 10) === todayStr)
        .reduce((s, r) => s + r.ganancia_neta_conductor_nio, 0),
    [completedRides, todayStr]
  );
  const totalGrossIncome = useMemo(
    () => completedRides.reduce((s, r) => s + r.precio_final_nio, 0),
    [completedRides]
  );
  const totalCommissionsPaid = useMemo(
    () => completedRides.reduce((s, r) => s + r.comision_cobrada_nio, 0),
    [completedRides]
  );
  const totalPersonalExpenses = useMemo(
    () => expenses.reduce((s, e) => s + e.monto_nio, 0),
    [expenses]
  );
  const totalNetProfit = totalGrossIncome - totalCommissionsPaid - totalPersonalExpenses;
  const totalKmDriven = useMemo(
    () => Number(completedRides.reduce((s, r) => s + r.distancia_km, 0).toFixed(1)),
    [completedRides]
  );

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.leido_por.includes(driver.conductor_id)).length,
    [notifications, driver.conductor_id]
  );

  const isLaunchFree = wallet ? wallet.modo_lanzamiento_gratis : city.modo_lanzamiento_gratis;
  const visibleFeed = availableRides.filter((r) => !ignoredIds.includes(r.viaje_id));
  const pickupNav = activeRide
    ? buildNavigationLinks(activeRide.origen_lat, activeRide.origen_lng)
    : null;
  const destNav = activeRide
    ? buildNavigationLinks(activeRide.destino_lat, activeRide.destino_lng, activeRide.paradas)
    : null;

  const cardBg = isLightTheme ? "#FFFFFF" : "#151E32";
  const subSurface = isLightTheme ? "#F8FAFC" : "#0B1120";
  const borderColor = isLightTheme ? "#E2E8F0" : "#1E293B";
  const textPrimary = isLightTheme ? "#0F172A" : "#F8FAFC";
  const textSecondary = isLightTheme ? "#475569" : "#94A3B8";
  const priceColor = isLightTheme ? "#059669" : "#B4F000";

  const initials = driver.nombre_completo
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-[calc(100dvh-64px)] flex flex-col relative pb-20">
      {/* ================= TAB 1: MAPA FULL-SCREEN ESTILO UBER + RADAR INDRIVE ================= */}
      {activeTab === "MAPA" && (
        <div className="relative flex-1 min-h-[calc(100dvh-132px)] flex flex-col">
          {/* Mapa Full-Screen estilo Uber (altura definida garantizada para Leaflet) */}
          <div className="relative w-full h-[56dvh] sm:h-[60dvh] min-h-[380px] overflow-hidden bg-slate-200 dark:bg-slate-900">
            <InteractiveMap
              className="absolute inset-0 h-full w-full"
              center={[city.lat_centro, city.lng_centro]}
              origin={
                activeRide
                  ? {
                      lat: activeRide.origen_lat,
                      lng: activeRide.origen_lng,
                      label: activeRide.origen_referencia,
                    }
                  : null
              }
              stops={
                activeRide?.paradas?.map((s, i) => ({
                  lat: s.lat,
                  lng: s.lng,
                  label: `Parada ${i + 1}: ${s.direccion}`,
                })) || []
              }
              destination={
                activeRide
                  ? {
                      lat: activeRide.destino_lat,
                      lng: activeRide.destino_lng,
                      label: activeRide.destino_direccion,
                    }
                  : null
              }
              driverLocation={{
                lat: driver.lat_actual || city.lat_centro,
                lng: driver.lng_actual || city.lng_centro,
                label: driver.nombre_completo,
              }}
              routeColor="#0EA5E9"
              darkTiles={!isLightTheme}
              draggablePins={false}
            />

            {/* HUD Superior Estilo Uber: Ganancias Hoy + 30 Días 0% + Avatar Perfil */}
            <div className="absolute top-3 left-3 right-3 z-20 flex items-start justify-between gap-2 pointer-events-none">
              <button
                type="button"
                onClick={() => setActiveTab("BILLETERA")}
                className="pointer-events-auto px-3 py-1.5 rounded-full bg-[#0B1120]/90 backdrop-blur-md border border-white/15 text-white text-[11px] font-display font-extrabold shadow-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5 text-[#B4F000]" />
                Saldo: {formatCordobas(wallet?.saldo_billetera_nio ?? driver.saldo_billetera_nio)}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("BILLETERA")}
                className="pointer-events-auto flex flex-col items-center cursor-pointer"
              >
                <div className="px-4 py-2 rounded-full bg-[#0B1120] border-2 border-[#B4F000]/70 text-white font-display font-extrabold text-sm tabular-nums shadow-2xl">
                  {formatCordobas(todayIncome)}
                </div>
                <span className="mt-1 px-2.5 py-0.5 rounded-full bg-white/95 text-[#0B1120] text-[10px] font-black tracking-wide uppercase shadow">
                  HOY · 0% COMISIÓN
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("PERFIL")}
                className="pointer-events-auto h-11 w-11 rounded-full bg-[#0B1120] border-2 border-[#B4F000] text-[#B4F000] font-display font-extrabold text-xs shadow-xl flex items-center justify-center cursor-pointer relative"
                title="Mi Perfil de Conductor"
              >
                {initials || "VD"}
                <span className="absolute -bottom-1 -right-1 px-1 rounded-full bg-[#F59E0B] text-[#0B1120] text-[9px] font-black">
                  ★{Number(driver.calificacion_promedio || 5).toFixed(1)}
                </span>
              </button>
            </div>

            {/* Aviso flotante de Récord de Policía pendiente / vencido (5 días hábiles) */}
            {driver.record_policia_pendiente && !activeRide && (
              <button
                type="button"
                onClick={() => setActiveTab("PERFIL")}
                className={`absolute top-20 left-3 right-3 max-w-md mx-auto z-20 px-3.5 py-2.5 rounded-2xl border text-[11px] font-bold shadow-lg flex items-center justify-between gap-2 cursor-pointer ${
                  policeRecordLocked
                    ? "bg-[#FEF2F2]/95 border-[#EF4444] text-[#991B1B]"
                    : driver.record_policia_estado === "EN_REVISION"
                    ? "bg-[#EFF6FF]/95 border-[#0EA5E9] text-[#075985]"
                    : "bg-[#FFFBEB]/95 border-[#F59E0B] text-[#92400E]"
                }`}
              >
                <span>
                  {policeRecordLocked
                    ? driver.record_policia_estado === "EN_REVISION"
                      ? "🔒 Cuenta en pausa: tu Récord de Policía está EN REVISIÓN por el Admin."
                      : "🔒 Plazo de 5 días hábiles vencido: sube tu Récord de Policía para desbloquear."
                    : driver.record_policia_estado === "EN_REVISION"
                    ? "📋 Récord de Policía enviado — En revisión por el Admin."
                    : `⏳ Récord de Policía pendiente (plazo 5 días hábiles${
                        driver.record_policia_limite
                          ? `: ${driver.record_policia_limite.slice(0, 10)}`
                          : ""
                      })`}
                </span>
                <span className="underline shrink-0">Ver →</span>
              </button>
            )}

            {/* BOTÓN CIRCULAR GIGANTE ESTILO UBER "CONECTAR" O BLOQUEO POR PLAZO 5 DÍAS VENCIDO */}
            {!driver.online && !activeRide && (
              <div className="absolute bottom-8 left-4 right-4 z-20 flex flex-col items-center justify-center pointer-events-none">
                {policeRecordLocked ? (
                  <div className="pointer-events-auto max-w-sm w-full rounded-3xl bg-[#0B1120]/95 border-2 border-[#EF4444] text-white p-4 text-center shadow-2xl space-y-2.5">
                    <div className="text-xs font-display font-black text-[#FCA5A5]">
                      {driver.record_policia_estado === "EN_REVISION"
                        ? "⏳ Récord de Policía en Revisión"
                        : "🔒 Cuenta Bloqueada — Plazo de 5 Días Vencido"}
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {driver.record_policia_estado === "EN_REVISION"
                        ? "Ya recibimos tu Récord de Policía. En cuanto el administrador lo apruebe, tu botón CONECTAR se habilitará automáticamente."
                        : "Cumpliste los 5 días hábiles de prueba. Sube tu Récord de Policía actualizado (máx. 3 meses de emisión) y espera la aprobación para volver a conectarte."}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("PERFIL")}
                      className="w-full min-h-[42px] rounded-xl bg-[#EF4444] hover:bg-red-600 text-white font-display font-extrabold text-xs cursor-pointer"
                    >
                      {driver.record_policia_estado === "EN_REVISION"
                        ? "Ver Estado en Mi Perfil"
                        : "Subir Récord de Policía Ahora →"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={togglingOnline}
                    onClick={handleToggleOnline}
                    className="pointer-events-auto h-24 w-24 rounded-full bg-[#0B1120] border-[5px] border-[#B4F000] text-[#B4F000] shadow-[0_0_35px_rgba(180,240,0,0.45)] hover:scale-105 active:scale-95 transition flex flex-col items-center justify-center cursor-pointer"
                  >
                    <Power className="h-7 w-7 mb-0.5" />
                    <span className="text-[11px] font-display font-black tracking-wider">
                      {t("CONECTAR", "GO ONLINE")}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* PANEL INFERIOR DESLIZABLE (Offline / Online Radar inDrive / Viaje Activo) */}
          <div
            className="relative z-20 -mt-5 rounded-t-[28px] border-t border-x p-4 sm:p-5 max-w-2xl w-full mx-auto shadow-[0_-12px_36px_rgba(11,17,32,0.2)] space-y-3.5"
            style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
          >
            <div className="w-10 h-1 rounded-full bg-slate-300/60 mx-auto" />

            {onlineError && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#EF4444]/40 text-xs text-[#B91C1C] font-semibold flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#EF4444]" />
                <span>{onlineError}</span>
              </div>
            )}

            {/* Barra compacta de estado Online/Offline + Banner 30 días 0% */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-display font-extrabold flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      driver.online ? "bg-[#10B981] animate-pulse" : "bg-slate-400"
                    }`}
                  />
                  {driver.online
                    ? "Estás en línea — Radar activo"
                    : "Estás desconectado"}
                </div>
                <div className="text-[11px]" style={{ color: textSecondary }}>
                  {vehicle
                    ? `${vehicle.marca} ${vehicle.modelo} • ${vehicle.placa}`
                    : driver.modalidad}{" "}
                  • 🚀 30 días 0% comisión (100% tuyo)
                </div>
              </div>
              {driver.online && !activeRide && (
                <button
                  type="button"
                  onClick={handleToggleOnline}
                  className="px-3.5 py-2 rounded-full bg-[#FEF2F2] border border-[#EF4444]/40 text-[#DC2626] text-xs font-extrabold cursor-pointer"
                >
                  Desconectar
                </button>
              )}
            </div>

            {/* Mis Ofertas Pendientes */}
            {!activeRide && pendingOffers.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="text-xs font-display font-extrabold text-[#0EA5E9]">
                  Ofertas Enviadas ({pendingOffers.length}) — Esperando pasajero
                </div>
                {pendingOffers.map((off) => {
                  const secsLeft = Math.max(
                    0,
                    Math.floor((new Date(off.expira_en).getTime() - nowTick) / 1000)
                  );
                  return (
                    <div
                      key={off.oferta_id}
                      style={{ backgroundColor: subSurface, borderColor }}
                      className="p-3 rounded-2xl border flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-extrabold tabular-nums">
                          Oferta {formatCordobas(off.precio_ofertado_nio)} • ETA {off.eta_minutos} min
                        </div>
                        <div className="text-[11px] tabular-nums" style={{ color: textSecondary }}>
                          Expira en {secsLeft}s
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCancelPendingOffer(off.oferta_id)}
                        className="min-h-[38px] px-3 rounded-xl bg-[#FEF2F2] border border-[#EF4444]/40 text-[#DC2626] text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancelar
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ================= VIAJE ACTIVO ================= */}
            {activeRide ? (
              <div className="space-y-3.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="px-2.5 py-1 rounded-full bg-[#0B1120] text-[#B4F000] text-[10px] font-display font-extrabold">
                      {activeRide.estado.replace("_", " ")}
                    </span>
                    <div className="text-base font-display font-extrabold tabular-nums mt-1 flex flex-wrap items-center gap-1.5">
                      <span>{activePassenger?.nombre || "Pasajero"}</span>
                      {activePassenger && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-[#F59E0B] text-[11px] font-extrabold">
                          ★ {Number(activePassenger.calificacion_promedio || 5).toFixed(1)} (
                          {activePassenger.total_viajes} viajes)
                        </span>
                      )}
                      <span style={{ color: priceColor }}>
                        {formatCordobas(activeRide.precio_final_nio)}
                      </span>
                    </div>
                    <div className="text-xs tabular-nums" style={{ color: textSecondary }}>
                      {activeRide.distancia_km} km • 💵 Efectivo
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowTripChat(true)}
                      className="relative min-h-[44px] px-3 rounded-xl bg-[#0EA5E9]/15 border border-[#0EA5E9]/40 text-[#0EA5E9] text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquare className="h-4 w-4" /> Chat
                      {unreadChat > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#B4F000] text-[#0B1120] text-[10px] font-black">
                          {unreadChat}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSos(true)}
                      className="min-h-[44px] px-3 rounded-xl bg-[#EF4444] text-white text-xs font-black cursor-pointer"
                    >
                      <ShieldAlert className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div
                  className="p-3.5 rounded-2xl border space-y-2 text-xs"
                  style={{ backgroundColor: subSurface, borderColor }}
                >
                  <div className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 text-[#059669] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-[10px] uppercase text-[#059669] font-extrabold">
                        A · Punto de Recogida
                      </div>
                      <div className="font-bold">{activeRide.origen_referencia}</div>
                    </div>
                  </div>
                  {activeRide.paradas &&
                    activeRide.paradas.map((st, idx) => (
                      <div key={idx} className="flex items-start gap-2">
                        <MapPin className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
                        <div>
                          <div className="text-[10px] uppercase text-[#F59E0B] font-extrabold">
                            Parada Intermedia {idx + 1}
                          </div>
                          <div className="font-bold">{st.direccion}</div>
                        </div>
                      </div>
                    ))}
                  <div className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 text-[#0EA5E9] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-[10px] uppercase text-[#0EA5E9] font-extrabold">
                        B · Destino Final
                      </div>
                      <div className="font-bold">{activeRide.destino_direccion}</div>
                      {activeRide.destino_referencia && (
                        <div style={{ color: textSecondary }}>{activeRide.destino_referencia}</div>
                      )}
                    </div>
                  </div>
                  {activeRide.notas_pasajero && (
                    <div className="text-[11px] text-[#F59E0B] font-semibold pt-1">
                      📝 Nota: {activeRide.notas_pasajero}
                    </div>
                  )}
                </div>

                {/* Navegación Waze & Google Maps */}
                {activeRide.estado === "ASIGNADO" && pickupNav && (
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={pickupNav.wazeUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[46px] rounded-xl bg-[#0EA5E9] text-white font-display font-extrabold text-xs flex items-center justify-center gap-1.5"
                    >
                      Waze Recogida <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <a
                      href={pickupNav.googleMapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[46px] rounded-xl bg-[#059669] text-white font-display font-extrabold text-xs flex items-center justify-center gap-1.5"
                    >
                      Google Maps <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}

                {activeRide.estado === "EN_CURSO" && destNav && (
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={destNav.wazeUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[46px] rounded-xl bg-[#0EA5E9] text-white font-display font-extrabold text-xs flex items-center justify-center gap-1.5"
                    >
                      Waze al Destino <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <a
                      href={destNav.googleMapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[46px] rounded-xl bg-[#059669] text-white font-display font-extrabold text-xs flex items-center justify-center gap-1.5"
                    >
                      Google Maps <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}

                {activeRide.estado === "ASIGNADO" && (
                  <button
                    type="button"
                    onClick={() => handleAdvanceStatus("CONDUCTOR_LLEGO")}
                    className="w-full min-h-[50px] rounded-2xl bg-[#F59E0B] text-[#0B1120] font-display font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Clock className="h-4 w-4" /> Ya Llegué al Punto de Recogida
                  </button>
                )}

                {activeRide.estado === "CONDUCTOR_LLEGO" && (
                  <div className="space-y-2.5">
                    {g.feature_pin_seguridad && (
                      <div>
                        <label className="block text-[11px] mb-1" style={{ color: textSecondary }}>
                          PIN de 4 dígitos del pasajero
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          value={pinInput}
                          onChange={(e) => setPinInput(e.target.value)}
                          placeholder="0000"
                          style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                          className="w-full min-h-[48px] border rounded-xl px-3 text-center text-lg font-mono font-black tabular-nums tracking-widest"
                        />
                      </div>
                    )}
                    {pinError && <div className="text-xs text-[#EF4444] font-bold">{pinError}</div>}
                    <button
                      type="button"
                      onClick={() => handleAdvanceStatus("EN_CURSO")}
                      className="w-full min-h-[50px] rounded-2xl bg-[#0B1120] text-[#B4F000] font-display font-extrabold text-sm cursor-pointer"
                    >
                      Iniciar Viaje
                    </button>
                  </div>
                )}

                {activeRide.estado === "EN_CURSO" && (
                  <button
                    type="button"
                    onClick={() => handleAdvanceStatus("COMPLETADO")}
                    className="w-full min-h-[52px] rounded-2xl bg-[#059669] hover:bg-emerald-600 text-white font-display font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    Finalizar y Cobrar {formatCordobas(activeRide.precio_final_nio)}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowCancelModal(true)}
                  className="w-full min-h-[44px] rounded-2xl bg-[#FEF2F2] hover:bg-red-100 border border-[#EF4444]/40 text-[#DC2626] text-xs font-display font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="h-4 w-4" />
                  {activeRide.estado === "EN_CURSO"
                    ? "Cancelar / Reportar Interrupción"
                    : "Cancelar o Liberar Viaje"}
                </button>
              </div>
            ) : driver.online ? (
              /* ================= RADAR INDRIVE DE SOLICITUDES ================= */
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-display font-extrabold uppercase tracking-wide">
                    Solicitudes Cercanas ({visibleFeed.length})
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px]" style={{ color: textSecondary }}>
                    ETA:
                    <select
                      value={etaPick}
                      onChange={(e) => setEtaPick(Number(e.target.value))}
                      style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                      className="border rounded-lg px-2 py-1 text-xs"
                    >
                      <option value={3}>3 min</option>
                      <option value={5}>5 min</option>
                      <option value={8}>8 min</option>
                    </select>
                  </div>
                </div>

                {visibleFeed.length === 0 ? (
                  <div
                    className="rounded-2xl border p-5 text-center text-xs"
                    style={{ backgroundColor: subSurface, borderColor, color: textSecondary }}
                  >
                    Buscando pasajeros en {city.nombre_ciudad}... Las nuevas solicitudes aparecerán al instante.
                  </div>
                ) : (
                  visibleFeed.map((req) => {
                    const reqLeftSec = Math.max(
                      0,
                      180 - Math.floor((nowTick - new Date(req.creado_en).getTime()) / 1000)
                    );
                    const mm = Math.floor(reqLeftSec / 60);
                    const ss = String(reqLeftSec % 60).padStart(2, "0");
                    return (
                      <div
                        key={req.viaje_id}
                        className="rounded-2xl border-2 p-4 space-y-3 shadow-md"
                        style={{
                          backgroundColor: subSurface,
                          borderColor: isLightTheme ? "#0B1120" : "#B4F000",
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-2 py-0.5 rounded-full bg-[#0B1120] text-[#B4F000] text-[10px] font-black">
                                {req.tipo_servicio} • {req.distancia_km} km
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                                  reqLeftSec <= 30
                                    ? "bg-red-500/15 text-[#EF4444]"
                                    : "bg-sky-500/15 text-[#0EA5E9]"
                                }`}
                              >
                                ⏱️ {mm}:{ss}
                              </span>
                            </div>
                            <div className="text-xs font-bold mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span>{req.pasajero?.nombre || "Pasajero"}</span>
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-[#F59E0B] text-[11px] font-extrabold tabular-nums">
                                ★ {Number(req.pasajero?.calificacion_promedio ?? 5).toFixed(1)}
                              </span>
                              <span className="text-[11px]" style={{ color: textSecondary }}>
                                ({req.pasajero?.total_viajes ?? 0} viajes) • a {req.distancia_al_pasajero_km} km
                              </span>
                            </div>
                          </div>
                          <div className="text-right">
                            <div
                              className="text-2xl font-display font-extrabold tabular-nums leading-none"
                              style={{ color: priceColor }}
                            >
                              {formatCordobas(req.oferta_pasajero_nio)}
                            </div>
                            <div className="text-[10px] font-bold text-[#059669] mt-0.5">
                              💵 Efectivo
                            </div>
                          </div>
                        </div>

                        <div
                          className="p-3 rounded-xl border text-xs space-y-1"
                          style={{ backgroundColor: cardBg, borderColor }}
                        >
                          <div>
                            <strong className="text-[#059669]">A · Recoger:</strong>{" "}
                            {req.origen_referencia}
                          </div>
                          {req.paradas &&
                            req.paradas.map((st, idx) => (
                              <div key={idx}>
                                <strong className="text-[#F59E0B]">Parada {idx + 1}:</strong>{" "}
                                {st.direccion}
                              </div>
                            ))}
                          <div>
                            <strong className="text-[#0EA5E9]">B · Destino:</strong>{" "}
                            {req.destino_direccion}
                          </div>
                          {req.notas_pasajero && (
                            <div className="text-[11px] text-[#F59E0B] font-semibold">
                              📝 {req.notas_pasajero}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOffer(req, 0)}
                          className="w-full min-h-[50px] rounded-xl bg-[#B4F000] hover:bg-[#c3ff1a] text-[#0B1120] font-display font-extrabold text-sm shadow-md cursor-pointer"
                        >
                          Aceptar por {formatCordobas(req.oferta_pasajero_nio)}
                        </button>

                        <div className="grid grid-cols-4 gap-1.5">
                          {[10, 20, 30].map((extra) => (
                            <button
                              key={extra}
                              type="button"
                              onClick={() => handleOffer(req, extra)}
                              style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
                              className="min-h-[40px] rounded-xl border text-xs font-extrabold cursor-pointer"
                            >
                              {formatCordobas(req.oferta_pasajero_nio + extra)}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setIgnoredIds((prev) => [...prev, req.viaje_id])}
                            style={{ backgroundColor: cardBg, borderColor, color: textSecondary }}
                            className="min-h-[40px] rounded-xl border text-[11px] font-bold cursor-pointer"
                          >
                            Ignorar
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="text-center text-xs py-1" style={{ color: textSecondary }}>
                Toca el botón circular <strong>CONECTAR</strong> en el mapa para empezar a recibir solicitudes en {city.nombre_ciudad}.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: HISTORIAL DE VIAJES CON DETALLES ================= */}
      {activeTab === "VIAJES" && (
        <div className="max-w-2xl w-full mx-auto p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-display font-extrabold" style={{ color: textPrimary }}>
                Historial de Viajes ({rideHistory.length})
              </h2>
              <p className="text-xs" style={{ color: textSecondary }}>
                {completedRides.length} completados • {totalKmDriven} km recorridos
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs" style={{ color: textSecondary }}>
                Total Generado
              </div>
              <div className="text-lg font-display font-extrabold tabular-nums" style={{ color: priceColor }}>
                {formatCordobas(totalGrossIncome)}
              </div>
            </div>
          </div>

          {rideHistory.length === 0 ? (
            <div
              className="rounded-3xl border p-8 text-center text-xs"
              style={{ backgroundColor: cardBg, borderColor, color: textSecondary }}
            >
              Aún no tienes viajes registrados. Conéctate en el Mapa para aceptar tu primer viaje.
            </div>
          ) : (
            <div className="space-y-3">
              {rideHistory.map((r) => (
                <div
                  key={r.viaje_id}
                  className="rounded-2xl border p-4 space-y-2"
                  style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          r.estado === "COMPLETADO"
                            ? "bg-emerald-500/15 text-[#059669]"
                            : r.estado === "CANCELADO"
                            ? "bg-red-500/15 text-[#EF4444]"
                            : "bg-sky-500/15 text-[#0EA5E9]"
                        }`}
                      >
                        {r.estado}
                      </span>
                      <span className="text-[11px] font-semibold" style={{ color: textSecondary }}>
                        {new Date(r.completado_en || r.creado_en).toLocaleString("es-NI", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </span>
                    </div>
                    <span className="text-base font-display font-extrabold tabular-nums" style={{ color: priceColor }}>
                      {formatCordobas(r.precio_final_nio)}
                    </span>
                  </div>
                  <div className="text-xs space-y-1">
                    <div>
                      <strong className="text-[#059669]">A:</strong> {r.origen_referencia}
                    </div>
                    <div>
                      <strong className="text-[#0EA5E9]">B:</strong> {r.destino_direccion}
                    </div>
                  </div>
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-[11px]"
                    style={{ borderColor, color: textSecondary }}
                  >
                    <span>
                      {r.tipo_servicio} • {r.distancia_km} km • 💵 Efectivo
                    </span>
                    <span className="font-bold text-[#059669]">
                      {r.modo_lanzamiento_aplicado
                        ? `0% Comisión · Neto ${formatCordobas(r.ganancia_neta_conductor_nio)}`
                        : `Comisión -${formatCordobas(r.comision_cobrada_nio)} · Neto ${formatCordobas(r.ganancia_neta_conductor_nio)}`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: BILLETERA + REPORTE DE INGRESOS Y GASTOS ================= */}
      {activeTab === "BILLETERA" && (
        <div className="max-w-2xl w-full mx-auto p-4 space-y-4">
          {/* Banner 30 Días Libres de Comisión */}
          <div className="rounded-3xl p-4 bg-[#0B1120] border-2 border-[#B4F000] text-white space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-display font-extrabold text-[#B4F000] uppercase">
                🚀 30 Días Libres de Comisión — 100% Para Ti
              </span>
              {driver.es_conductor_fundador && (
                <span className="px-2 py-0.5 rounded-full bg-[#B4F000] text-[#0B1120] text-[10px] font-black">
                  Fundador
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#94A3B8]">
              {isLaunchFree ||
              (driver.exento_comision_hasta &&
                new Date(driver.exento_comision_hasta).getTime() > Date.now())
                ? "Actualmente en periodo promocional sin comisión: cada córdoba de tus viajes es 100% tuyo y tu saldo permanece en C$0 hasta que se activen comisiones."
                : `Billetera prepago activa. Saldo mínimo requerido: ${formatCordobas(wallet?.saldo_minimo_requerido_nio || 50)}.`}
            </p>
          </div>

          {/* Resumen Financiero: Saldo + Ingresos vs Gastos */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl border p-3.5" style={{ backgroundColor: cardBg, borderColor }}>
              <div className="text-[10px] uppercase font-bold" style={{ color: textSecondary }}>
                Saldo Billetera
              </div>
              <div className="text-lg font-display font-extrabold tabular-nums mt-0.5" style={{ color: priceColor }}>
                {formatCordobas(wallet?.saldo_billetera_nio ?? driver.saldo_billetera_nio)}
              </div>
            </div>
            <div className="rounded-2xl border p-3.5" style={{ backgroundColor: cardBg, borderColor }}>
              <div className="text-[10px] uppercase font-bold text-[#059669] flex items-center gap-1">
                <TrendingUp className="h-3 w-3" /> Ingresos Viajes
              </div>
              <div className="text-lg font-display font-extrabold tabular-nums mt-0.5 text-[#059669]">
                +{formatCordobas(totalGrossIncome)}
              </div>
            </div>
            <div className="rounded-2xl border p-3.5" style={{ backgroundColor: cardBg, borderColor }}>
              <div className="text-[10px] uppercase font-bold text-[#EF4444] flex items-center gap-1">
                <TrendingDown className="h-3 w-3" /> Gastos / Comis.
              </div>
              <div className="text-lg font-display font-extrabold tabular-nums mt-0.5 text-[#EF4444]">
                -{formatCordobas(totalPersonalExpenses + totalCommissionsPaid)}
              </div>
            </div>
            <div className="rounded-2xl border p-3.5" style={{ backgroundColor: cardBg, borderColor }}>
              <div className="text-[10px] uppercase font-bold" style={{ color: textSecondary }}>
                Utilidad Neta
              </div>
              <div className="text-lg font-display font-extrabold tabular-nums mt-0.5 text-[#0EA5E9]">
                {formatCordobas(totalNetProfit)}
              </div>
            </div>
          </div>

          {/* Registro Rápido de Gastos Operativos (Combustible, Mantenimiento, etc.) */}
          <form
            onSubmit={handleAddExpense}
            className="rounded-3xl border p-4 space-y-3"
            style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
          >
            <div className="text-xs font-display font-extrabold">
              Registrar Gasto Operativo (para tu reporte de ingresos vs gastos)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as DriverExpense["categoria"])}
                style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                className="min-h-[42px] border rounded-xl px-2.5 text-xs"
              >
                <option value="COMBUSTIBLE">⛽ Combustible</option>
                <option value="MANTENIMIENTO">🔧 Mantenimiento</option>
                <option value="LAVADO">🧼 Lavado</option>
                <option value="OTRO">🧾 Otro gasto</option>
              </select>
              <input
                type="number"
                required
                min={1}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Monto C$"
                style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                className="min-h-[42px] border rounded-xl px-3 text-xs"
              />
              <input
                type="text"
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder="Detalle (ej. Gasolina Puma)"
                style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                className="col-span-2 sm:col-span-1 min-h-[42px] border rounded-xl px-3 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-[#0B1120] text-[#B4F000] font-display font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Guardar Gasto en Reporte
            </button>

            {expenses.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t" style={{ borderColor }}>
                {expenses.slice(0, 8).map((ex) => (
                  <div
                    key={ex.gasto_id}
                    className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-xl"
                    style={{ backgroundColor: subSurface }}
                  >
                    <div>
                      <span className="font-bold">{ex.categoria}</span> · {ex.descripcion}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-[#EF4444] tabular-nums">
                        -{formatCordobas(ex.monto_nio)}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          setExpenses((prev) => prev.filter((x) => x.gasto_id !== ex.gasto_id));
                          await repo.deleteDriverExpense(ex.gasto_id, driver.conductor_id);
                        }}
                        className="text-slate-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </form>

          {/* Recarga Bancaria Local + Movimientos de Billetera */}
          <form
            onSubmit={handleSubmitRecharge}
            className="rounded-3xl border p-4 space-y-3"
            style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
          >
            <div className="text-xs font-display font-extrabold">
              Recargar Saldo en Billetera (Transferencia Nicaragua)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {config.cuentas_bancarias
                .filter((b) => b.activa)
                .map((b) => (
                  <div
                    key={b.cuenta_id}
                    style={{ backgroundColor: subSurface, borderColor }}
                    className="p-2.5 rounded-xl border text-[11px]"
                  >
                    <div className="font-bold">{b.banco}</div>
                    <div className="font-mono" style={{ color: priceColor }}>
                      {b.numero_cuenta} ({b.moneda})
                    </div>
                  </div>
                ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={20}
                value={rechargeAmount}
                onChange={(e) => setRechargeAmount(Number(e.target.value))}
                style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                className="min-h-[42px] border rounded-xl px-3 text-xs"
                placeholder="Monto C$"
              />
              <input
                type="text"
                required
                value={rechargeRef}
                onChange={(e) => setRechargeRef(e.target.value)}
                style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                className="min-h-[42px] border rounded-xl px-3 text-xs"
                placeholder="Ref. bancaria"
              />
            </div>
            <label
              style={{ backgroundColor: subSurface, borderColor, color: textSecondary }}
              className="flex items-center justify-center gap-2 min-h-[42px] rounded-xl border border-dashed text-xs cursor-pointer"
            >
              <Upload className="h-4 w-4 text-[#0EA5E9]" />
              {rechargeReceipt ? "Comprobante adjunto ✓" : "Adjuntar captura de transferencia"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) setRechargeReceipt(await compressImageFileToBase64(file, 900, 750));
                }}
              />
            </label>
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-[#059669] text-white font-display font-extrabold text-xs cursor-pointer"
            >
              Enviar Comprobante de Recarga
            </button>
            {rechargeSent && (
              <div className="text-xs text-[#059669] font-bold">
                ✅ Recarga enviada. El Admin la acreditará en 1 clic.
              </div>
            )}

            {wallet && wallet.movimientos.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t" style={{ borderColor }}>
                <div className="text-[11px] font-bold" style={{ color: textSecondary }}>
                  Movimientos de Billetera ({wallet.movimientos.length})
                </div>
                {wallet.movimientos.slice(0, 10).map((m) => (
                  <div
                    key={m.movimiento_id}
                    className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-xl"
                    style={{ backgroundColor: subSurface }}
                  >
                    <span>
                      {m.tipo.replace(/_/g, " ")} · {m.estado}
                    </span>
                    <span className="font-extrabold tabular-nums">
                      {formatCordobas(m.monto_nio)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {/* ================= TAB 4: NOTIFICACIONES / AVISOS ================= */}
      {activeTab === "AVISOS" && (
        <div className="max-w-2xl w-full mx-auto p-4 space-y-3">
          <h2 className="text-lg font-display font-extrabold" style={{ color: textPrimary }}>
            Notificaciones y Avisos ({notifications.length})
          </h2>
          {notifications.length === 0 ? (
            <div
              className="rounded-3xl border p-8 text-center text-xs"
              style={{ backgroundColor: cardBg, borderColor, color: textSecondary }}
            >
              No tienes notificaciones nuevas por ahora.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.notificacion_id}
                className="rounded-2xl border p-4 space-y-1.5"
                style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-display font-extrabold">{n.titulo}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#0EA5E9]/15 text-[#0EA5E9] text-[10px] font-bold">
                    {n.tipo}
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: textSecondary }}>
                  {n.mensaje}
                </p>
                <div className="text-[10px]" style={{ color: textSecondary }}>
                  {n.creado_por} •{" "}
                  {new Date(n.creado_en).toLocaleString("es-NI", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ================= TAB 5: PERFIL INFORMATIVO COMPLETO DEL CONDUCTOR ================= */}
      {activeTab === "PERFIL" && (
        <div className="max-w-2xl w-full mx-auto p-4 space-y-4">
          {/* Tarjeta Principal de Identidad, Calificación y Viajes */}
          <div
            className="rounded-3xl border p-5 space-y-4"
            style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
          >
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 rounded-2xl bg-[#0B1120] border-2 border-[#B4F000] text-[#B4F000] font-display font-extrabold text-xl flex items-center justify-center shrink-0">
                {initials || "VD"}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-base font-display font-extrabold truncate">
                  {driver.nombre_completo}
                </div>
                <div className="text-xs" style={{ color: textSecondary }}>
                  {driver.telefono_ni} • {driver.ciudad_id}
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-[#F59E0B] text-xs font-extrabold tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-[#F59E0B]" />
                    {Number(driver.calificacion_promedio || 5).toFixed(1)}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#059669]/15 text-[#059669] text-xs font-extrabold tabular-nums">
                    {driver.total_viajes} viajes
                  </span>
                  {driver.es_conductor_fundador && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0B1120] text-[#B4F000] text-[10px] font-black">
                      <Award className="h-3 w-3" /> Fundador · 30d 0%
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs pt-2 border-t" style={{ borderColor }}>
              <div className="p-2.5 rounded-xl" style={{ backgroundColor: subSurface }}>
                <div className="text-[10px]" style={{ color: textSecondary }}>
                  Cédula NI
                </div>
                <div className="font-mono font-bold">{driver.cedula_numero || "Registrada"}</div>
              </div>
              <div className="p-2.5 rounded-xl" style={{ backgroundColor: subSurface }}>
                <div className="text-[10px]" style={{ color: textSecondary }}>
                  Licencia ({driver.licencia_categoria || driver.modalidad})
                </div>
                <div className="font-mono font-bold">
                  {driver.licencia_numero || "Vigente"} · {driver.licencia_vencimiento || "OK"}
                </div>
              </div>
            </div>
          </div>

          {/* Datos del Vehículo */}
          {vehicle && (
            <div
              className="rounded-3xl border p-5 space-y-2.5"
              style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
            >
              <div className="text-xs font-display font-extrabold flex items-center gap-1.5">
                <Car className="h-4 w-4 text-[#0EA5E9]" /> Mi Vehículo Registrado
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl" style={{ backgroundColor: subSurface }}>
                  <div className="text-[10px]" style={{ color: textSecondary }}>
                    Vehículo
                  </div>
                  <div className="font-bold">
                    {vehicle.marca} {vehicle.modelo} ({vehicle.anio})
                  </div>
                </div>
                <div className="p-2.5 rounded-xl" style={{ backgroundColor: subSurface }}>
                  <div className="text-[10px]" style={{ color: textSecondary }}>
                    Placa / Color
                  </div>
                  <div className="font-mono font-black" style={{ color: priceColor }}>
                    {vehicle.placa} · {vehicle.color}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Carga Diferida / Actualización de Récord de Policía (Plazo 5 días hábiles, máx 3 meses emisión) */}
          <form
            onSubmit={handleUploadPoliceRecord}
            className="rounded-3xl border p-5 space-y-3"
            style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-display font-extrabold flex items-center gap-1.5">
                <FileCheck2 className="h-4 w-4 text-[#059669]" />
                Récord de Policía (Máx. 3 meses de emisión)
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  policeRecordLocked
                    ? "bg-red-500/20 text-[#DC2626]"
                    : driver.record_policia_estado === "EN_REVISION"
                    ? "bg-sky-500/20 text-[#0284C7]"
                    : driver.record_policia_estado === "RECHAZADO"
                    ? "bg-red-500/20 text-[#DC2626]"
                    : driver.record_policia_pendiente || !driver.record_policia_url
                    ? "bg-amber-500/20 text-[#D97706]"
                    : "bg-emerald-500/20 text-[#059669]"
                }`}
              >
                {policeRecordLocked
                  ? driver.record_policia_estado === "EN_REVISION"
                    ? "BLOQUEADO · EN REVISIÓN"
                    : "BLOQUEADO · PLAZO VENCIDO"
                  : driver.record_policia_estado === "EN_REVISION"
                  ? "EN REVISIÓN POR ADMIN"
                  : driver.record_policia_estado === "RECHAZADO"
                  ? "OBSERVADO · SUBIR NUEVO"
                  : driver.record_policia_pendiente || !driver.record_policia_url
                  ? "PENDIENTE (5 DÍAS HÁBILES)"
                  : "APROBADO ✓"}
              </span>
            </div>
            <p className="text-[11px]" style={{ color: textSecondary }}>
              {policeRecordLocked
                ? "Tu plazo de 5 días hábiles venció y tu cuenta está pausada. Sube tu Récord de Policía actualizado (máx. 3 meses de emisión); al ser aprobado por el administrador se desbloqueará automáticamente."
                : driver.record_policia_estado === "EN_REVISION"
                ? "Tu Récord de Policía fue enviado al administrador para aprobación. Recibirás una notificación en cuanto quede validado."
                : driver.record_policia_pendiente
                ? `Tienes hasta el ${driver.record_policia_limite?.slice(0, 10) || "5 días hábiles"} para subir tu Récord de Policía actualizado y que sea aprobado. Al vencerse el plazo la cuenta se bloqueará hasta su aprobación.`
                : "Tu Récord de Policía está aprobado. Puedes actualizarlo en cualquier momento desde aquí."}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] mb-1" style={{ color: textSecondary }}>
                  Fecha de Emisión (máx. 3 meses)
                </label>
                <input
                  type="date"
                  value={policeIssueDate}
                  onChange={(e) => setPoliceIssueDate(e.target.value)}
                  style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                  className="w-full min-h-[42px] border rounded-xl px-3 text-xs"
                />
              </div>
              <label
                style={{ backgroundColor: subSurface, borderColor, color: textSecondary }}
                className="flex items-center justify-center gap-2 min-h-[42px] mt-4 rounded-xl border border-dashed text-xs cursor-pointer"
              >
                <Upload className="h-4 w-4 text-[#059669]" />
                {policePhoto ? "Foto lista ✓" : "Subir foto Récord"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setPolicePhoto(await compressImageFileToBase64(f, 1000, 750));
                  }}
                />
              </label>
            </div>
            {policeMsg && (
              <div className="text-xs font-bold text-[#059669]">{policeMsg}</div>
            )}
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-[#059669] text-white font-display font-extrabold text-xs cursor-pointer"
            >
              Guardar Récord de Policía
            </button>
          </form>

          {/* Navegador Preferido + Cerrar Sesión */}
          <div
            className="rounded-3xl border p-5 space-y-3"
            style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold flex items-center gap-1.5">
                <Navigation className="h-4 w-4 text-[#0EA5E9]" /> Navegador Preferido
              </span>
              <div className="flex gap-1.5">
                {(["WAZE", "GOOGLE_MAPS"] as NavAppPreference[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleNavPref(p)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                      driver.app_navegacion_preferida === p
                        ? "bg-[#0EA5E9] text-white"
                        : "border"
                    }`}
                    style={
                      driver.app_navegacion_preferida !== p
                        ? { backgroundColor: subSurface, borderColor, color: textSecondary }
                        : undefined
                    }
                  >
                    {p === "WAZE" ? "Waze" : "Google Maps"}
                  </button>
                ))}
              </div>
            </div>

            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                className="w-full min-h-[46px] rounded-xl border font-display font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Settings className="h-4 w-4 text-[#059669]" />
                {t(
                  "Ajustes: Sonidos, Idioma (ES/EN), Tema y GPS",
                  "Settings: Sounds, Language, Theme & GPS"
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="w-full min-h-[46px] rounded-xl bg-[#FEF2F2] border border-[#EF4444]/40 text-[#DC2626] font-display font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="h-4 w-4" /> {t("Cerrar Sesión de Conductor", "Log Out Driver")}
            </button>
          </div>
        </div>
      )}

      {/* ================= BARRA DE NAVEGACIÓN INFERIOR FIJA (5 PESTAÑAS INSTANTÁNEAS) ================= */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 border-t backdrop-blur-xl"
        style={{
          backgroundColor: isLightTheme ? "rgba(255,255,255,0.96)" : "rgba(11,17,32,0.96)",
          borderColor,
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        <div className="max-w-2xl mx-auto grid grid-cols-5 h-16">
          {(
            [
              { id: "MAPA", label: t("Mapa", "Map"), icon: MapIcon, badge: visibleFeed.length },
              { id: "VIAJES", label: t("Viajes", "Trips"), icon: History, badge: 0 },
              { id: "BILLETERA", label: t("Billetera", "Wallet"), icon: Wallet, badge: 0 },
              { id: "AVISOS", label: t("Avisos", "Alerts"), icon: Bell, badge: unreadNotifCount },
              {
                id: "PERFIL",
                label: t("Perfil", "Profile"),
                icon: UserCircle2,
                badge: driver.record_policia_pendiente ? 1 : 0,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="relative flex flex-col items-center justify-center gap-0.5 cursor-pointer transition"
                style={{
                  color: active ? (isLightTheme ? "#059669" : "#B4F000") : textSecondary,
                }}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-black flex items-center justify-center shadow-sm animate-pulse">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-display font-bold leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modales */}
      {showCancelModal && activeRide && (
        <CancelRideModal
          config={config}
          ride={activeRide}
          actorRole="CONDUCTOR"
          onClose={() => setShowCancelModal(false)}
          onConfirm={async (motivo, reabrirParaOtros) => {
            const idToCancel = activeRide.viaje_id;
            finishedRideIdsRef.current.add(idToCancel);
            setShowCancelModal(false);
            setActiveRide(null);
            await repo.cancelRide({
              viaje_id: idToCancel,
              actor_rol: "CONDUCTOR",
              actor_id: driver.conductor_id,
              motivo,
              reabrir_para_otros: reabrirParaOtros,
            });
            refreshRadar(true);
          }}
        />
      )}

      {showTripChat && activeRide && (
        <TripChatDrawer
          config={config}
          ride={activeRide}
          myRole="CONDUCTOR"
          myId={driver.conductor_id}
          peerName={activePassenger?.nombre || "Pasajero"}
          peerPhone={activePassenger?.telefono_ni}
          onClose={() => {
            setShowTripChat(false);
            refreshRadar(true);
          }}
        />
      )}

      {showSos && activeRide && (
        <SafetySosModal
          config={config}
          ride={activeRide}
          userId={driver.conductor_id}
          userRole="CONDUCTOR"
          userName={driver.nombre_completo}
          plate={vehicle?.placa}
          onClose={() => setShowSos(false)}
        />
      )}

      {completedRideToRate && (
        <RatingModal
          config={config}
          ride={completedRideToRate}
          fromRole="CONDUCTOR"
          fromId={driver.conductor_id}
          toRole="PASAJERO"
          toId={completedRideToRate.pasajero_id}
          peerName={activePassenger?.nombre || "Pasajero"}
          onDone={() => {
            setCompletedRideToRate(null);
            refreshRadar(true);
          }}
        />
      )}
    </div>
  );
}
