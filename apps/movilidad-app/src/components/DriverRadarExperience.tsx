"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Power,
  Navigation,
  MessageSquare,
  ShieldAlert,
  Sparkles,
  Wallet,
  Award,
  CheckCircle2,
  MapPin,
  Upload,
  ExternalLink,
  Clock,
  AlertCircle,
  XCircle,
} from "lucide-react";
import type {
  AppConfigBundle,
  BankAccount,
  CityConfig,
  Driver,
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

interface DriverRadarExperienceProps {
  config: AppConfigBundle;
  city: CityConfig;
  driver: Driver;
  vehicle?: Vehicle | null;
  isLightTheme: boolean;
  onDriverUpdated: (next: Driver) => void;
}

export function DriverRadarExperience({
  config,
  city,
  driver,
  vehicle,
  isLightTheme,
  onDriverUpdated,
}: DriverRadarExperienceProps) {
  const repo = getVektoRepository();
  const g = config.global;

  const [onlineError, setOnlineError] = useState("");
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
  const [etaPick, setEtaPick] = useState<number>(4);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const [passengerName, setPassengerName] = useState("Pasajero");
  const [passengerPhone, setPassengerPhone] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [unreadChat, setUnreadChat] = useState(0);
  const [showTripChat, setShowTripChat] = useState(false);
  const [showSos, setShowSos] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [completedRideToRate, setCompletedRideToRate] = useState<Ride | null>(null);

  const [wallet, setWallet] = useState<{
    saldo_billetera_nio: number;
    modo_lanzamiento_gratis: boolean;
    saldo_minimo_requerido_nio: number;
    ganancias_totales_nio: number;
    ahorro_comision_0_pct_nio: number;
    cuentas_bancarias: BankAccount[];
    movimientos: WalletMovement[];
  } | null>(null);
  const [showWalletPanel, setShowWalletPanel] = useState(false);
  const [rechargeAmount, setRechargeAmount] = useState(200);
  const [rechargeBank, setRechargeBank] = useState("BAC Credomatic");
  const [rechargeRef, setRechargeRef] = useState("");
  const [rechargeReceipt, setRechargeReceipt] = useState("");
  const [rechargeSent, setRechargeSent] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const refreshRadar = useCallback(async () => {
    try {
      const [drvStatus, wSummary, history, feed, myOffers] = await Promise.all([
        repo.getDriverStatus(driver.conductor_id),
        repo.getWalletSummary(driver.conductor_id),
        repo.getRideHistory("CONDUCTOR", driver.conductor_id),
        repo.getAvailableRidesForDriver(driver.conductor_id),
        repo.getDriverPendingOffers(driver.conductor_id),
      ]);
      onDriverUpdated(drvStatus.conductor);
      setWallet(wSummary);
      setAvailableRides(feed);
      setPendingOffers(myOffers);

      const openRide = history.find((r) =>
        ["ASIGNADO", "CONDUCTOR_LLEGO", "EN_CURSO"].includes(r.estado)
      );
      if (openRide) {
        setActiveRide(openRide);
        const detail = await repo.getRideDetail(openRide.viaje_id);
        if (detail.pasajero) {
          setPassengerName(`${detail.pasajero.nombre} ${detail.pasajero.apellido}`);
          setPassengerPhone(detail.pasajero.telefono_ni);
        }
        const msgs = await repo.getTripMessages(openRide.viaje_id);
        setUnreadChat(msgs.filter((m) => m.remitente_rol === "PASAJERO" && !m.leido).length);
      } else {
        setActiveRide(null);
      }
    } catch {
      // graceful offline resilience
    }
  }, [repo, driver.conductor_id, onDriverUpdated]);

  useEffect(() => {
    refreshRadar();
    const unsub = subscribeSandboxSync(() => refreshRadar());
    // Polling ágil de 2.5s para que los conductores vean solicitudes y respuestas al instante
    const poll = setInterval(() => refreshRadar(), 2500);
    return () => {
      unsub();
      clearInterval(poll);
    };
  }, [refreshRadar]);

  async function handleToggleOnline() {
    setOnlineError("");
    try {
      const updated = await repo.toggleDriverOnline(
        driver.conductor_id,
        !driver.online,
        city.lat_centro,
        city.lng_centro
      );
      onDriverUpdated(updated);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : "No se pudo cambiar estado");
      setShowWalletPanel(true);
    }
  }

  async function handleNavPref(pref: NavAppPreference) {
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
      setPendingOffers((prev) => [createdOffer, ...prev.filter((o) => o.oferta_id !== createdOffer.oferta_id)]);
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
      refreshRadar();
    }
  }

  async function handleAdvanceStatus(nextStatus: "CONDUCTOR_LLEGO" | "EN_CURSO" | "COMPLETADO") {
    if (!activeRide) return;
    setPinError("");
    try {
      const updated = await repo.updateRideStatus({
        viaje_id: activeRide.viaje_id,
        estado: nextStatus,
        pin_inicio: nextStatus === "EN_CURSO" ? pinInput : undefined,
      });
      if (nextStatus === "COMPLETADO") {
        setCompletedRideToRate(updated);
        setActiveRide(null);
      } else {
        setActiveRide(updated);
      }
      await refreshRadar();
    } catch (err) {
      setPinError(err instanceof Error ? err.message : "Error actualizando estado");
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
    await refreshRadar();
  }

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

  return (
    <div className="p-4 pb-28 max-w-lg mx-auto space-y-4">
      {/* Banner 0% Comisión vs Billetera Prepago */}
      {isLaunchFree ? (
        <div className="rounded-3xl p-4 space-y-2 shadow-lg bg-[#0B1120] border border-[#B4F000]/40 text-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-display font-extrabold uppercase flex items-center gap-1.5 text-[#B4F000]">
              <Sparkles className="h-4 w-4" /> Lanzamiento: 0% Comisión
            </span>
            {driver.es_conductor_fundador && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#B4F000] text-[#0B1120] text-[10px] font-black flex items-center gap-1">
                <Award className="h-3 w-3" /> Fundador
              </span>
            )}
          </div>
          <div className="text-xs font-semibold text-[#F8FAFC] leading-snug">
            Arrancá con Vekto Drive: 0% comisión, 100% para vos en {city.nombre_ciudad}.
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
            <div className="p-2.5 rounded-xl bg-[#151E32] border border-[#1E293B]">
              <div className="text-[#94A3B8]">Ganancias acumuladas</div>
              <div className="text-base font-display font-extrabold tabular-nums text-[#B4F000]">
                {formatCordobas(wallet?.ganancias_totales_nio || 0)}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#151E32] border border-[#1E293B]">
              <div className="text-[#94A3B8]">Ahorro 0% comisión</div>
              <div className="text-base font-display font-extrabold tabular-nums text-[#10B981]">
                {formatCordobas(wallet?.ahorro_comision_0_pct_nio || 0)}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          className="rounded-3xl border-2 border-[#F59E0B] p-4 space-y-2.5"
          style={{ backgroundColor: cardBg, color: textPrimary }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#F59E0B] text-xs font-display font-extrabold">
              <Wallet className="h-4 w-4" /> Billetera Prepago Activa
            </div>
            <span className="text-lg font-display font-extrabold tabular-nums" style={{ color: priceColor }}>
              {formatCordobas(wallet?.saldo_billetera_nio || driver.saldo_billetera_nio)}
            </span>
          </div>
          <div className="text-[11px]" style={{ color: textSecondary }}>
            Comisión activa: Moto {city.comision_pct_moto}% • Carro {city.comision_pct_carro}% •
            Saldo mínimo: <strong>C${city.saldo_minimo_billetera_nio}</strong>.
          </div>
          <button
            type="button"
            onClick={() => setShowWalletPanel((v) => !v)}
            className="w-full min-h-[44px] rounded-xl bg-[#F59E0B] text-[#0B1120] font-display font-extrabold text-xs cursor-pointer"
          >
            {showWalletPanel ? "Ocultar Recarga Bancaria" : "Recargar Saldo (BAC / Banpro / LAFISE)"}
          </button>
        </div>
      )}

      {showWalletPanel && wallet && (
        <div
          className="rounded-3xl border p-4 space-y-3"
          style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
        >
          <div className="text-xs font-display font-extrabold">
            Cuentas Bancarias Oficiales (Nicaragua)
          </div>
          <div className="space-y-1.5">
            {wallet.cuentas_bancarias.map((acc) => (
              <div
                key={acc.cuenta_id}
                style={{ backgroundColor: subSurface, borderColor }}
                className="p-2.5 rounded-xl border text-[11px]"
              >
                <div className="font-bold">
                  {acc.banco} ({acc.moneda}):{" "}
                  <span className="font-mono" style={{ color: priceColor }}>
                    {acc.numero_cuenta}
                  </span>
                </div>
                <div style={{ color: textSecondary }}>{acc.instrucciones}</div>
              </div>
            ))}
          </div>

          {rechargeSent && (
            <div className="p-2.5 rounded-xl bg-[#ECFDF5] border border-[#10B981]/40 text-xs text-[#065F46] font-bold">
              ✅ Comprobante enviado al Admin. Tu saldo se acreditará en 1 clic tras verificación.
            </div>
          )}

          <form onSubmit={handleSubmitRecharge} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={20}
                value={rechargeAmount}
                onChange={(e) => setRechargeAmount(Number(e.target.value))}
                placeholder="Monto C$"
                style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                className="min-h-[44px] border rounded-xl px-3 text-xs"
              />
              <select
                value={rechargeBank}
                onChange={(e) => setRechargeBank(e.target.value)}
                style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                className="min-h-[44px] border rounded-xl px-2 text-xs"
              >
                {wallet.cuentas_bancarias.map((b) => (
                  <option key={b.cuenta_id} value={b.banco}>
                    {b.banco}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              required
              value={rechargeRef}
              onChange={(e) => setRechargeRef(e.target.value)}
              placeholder="Número de referencia bancaria *"
              style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
              className="w-full min-h-[44px] border rounded-xl px-3 text-xs"
            />
            <label
              style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
              className="w-full min-h-[44px] rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Upload className="h-4 w-4 text-[#059669]" />
              {rechargeReceipt ? "Comprobante cargado ✓" : "Subir foto del comprobante"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setRechargeReceipt(await compressImageFileToBase64(f, 1024, 700));
                }}
              />
            </label>
            <button
              type="submit"
              className="w-full min-h-[48px] rounded-2xl bg-[#059669] text-white font-display font-extrabold text-xs cursor-pointer"
            >
              Enviar Solicitud de Recarga
            </button>
          </form>
        </div>
      )}

      {/* Interruptor Conectado / Desconectado + Navegador Preferido */}
      <div
        className="rounded-3xl border p-4 space-y-3"
        style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
      >
        {onlineError && (
          <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#EF4444]/40 text-xs text-[#B91C1C] font-semibold flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#EF4444]" />
            <span>{onlineError}</span>
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-display font-extrabold">
              {driver.online ? "🟢 Estás Conectado" : "⚫ Estás Desconectado"}
            </div>
            <div className="text-[11px]" style={{ color: textSecondary }}>
              {vehicle ? `${vehicle.marca} ${vehicle.modelo} • ${vehicle.placa}` : driver.modalidad}
            </div>
          </div>
          <button
            type="button"
            onClick={handleToggleOnline}
            className={`min-h-[48px] px-5 rounded-2xl font-display font-extrabold text-xs flex items-center gap-2 cursor-pointer transition ${
              driver.online
                ? "bg-[#B4F000] text-[#0B1120] shadow-md"
                : "bg-[#0B1120] text-white border border-[#1E293B]"
            }`}
          >
            <Power className="h-4 w-4" />
            {driver.online ? "Conectado" : "Conectarme"}
          </button>
        </div>

        <div className="flex items-center justify-between pt-2 border-t text-xs" style={{ borderColor }}>
          <span className="flex items-center gap-1.5" style={{ color: textSecondary }}>
            <Navigation className="h-3.5 w-3.5 text-[#0EA5E9]" />
            Navegador favorito:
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
                    : "border text-[#475569]"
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
      </div>

      {/* MIS OFERTAS PENDIENTES (CON BOTÓN CANCELAR OFERTA EN 1 TOQUE) */}
      {!activeRide && pendingOffers.length > 0 && (
        <div
          className="rounded-3xl border-2 border-[#0EA5E9]/50 p-4 space-y-2.5"
          style={{ backgroundColor: cardBg, color: textPrimary }}
        >
          <div className="text-xs font-display font-extrabold text-[#0EA5E9]">
            Mis Ofertas Enviadas ({pendingOffers.length}) — Esperando respuesta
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
                    Viaje {off.viaje_id} • Expira en {secsLeft}s
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCancelPendingOffer(off.oferta_id)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#FEF2F2] border border-[#EF4444]/40 text-[#DC2626] text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <XCircle className="h-3.5 w-3.5" /> Cancelar Oferta
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ================= VIAJE ACTIVO DEL CONDUCTOR + WAZE / GMaps + CANCELAR ================= */}
      {activeRide ? (
        <div
          className="rounded-3xl border-2 p-5 space-y-4 shadow-xl"
          style={{
            backgroundColor: cardBg,
            borderColor: isLightTheme ? "#0B1120" : "#B4F000",
            color: textPrimary,
          }}
        >
          <div className="flex items-center justify-between">
            <div>
              <span className="px-2.5 py-1 rounded-full bg-[#0B1120] text-[#B4F000] text-[10px] font-display font-extrabold">
                {activeRide.estado.replace("_", " ")}
              </span>
              <div className="text-base font-display font-extrabold tabular-nums mt-1">
                {passengerName} •{" "}
                <span style={{ color: priceColor }}>{formatCordobas(activeRide.precio_final_nio)}</span>
              </div>
              <div className="text-xs tabular-nums" style={{ color: textSecondary }}>
                {activeRide.distancia_km} km • {activeRide.metodo_pago}
              </div>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setShowTripChat(true)}
                className="relative min-h-[46px] px-3 rounded-xl bg-[#0EA5E9]/15 border border-[#0EA5E9]/40 text-[#0EA5E9] text-xs font-bold flex items-center gap-1 cursor-pointer"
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
                className="min-h-[46px] px-3 rounded-xl bg-[#EF4444] text-white text-xs font-black cursor-pointer"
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
                  A · Punto de Recogida (Referencia)
                </div>
                <div className="font-bold">{activeRide.origen_referencia}</div>
              </div>
            </div>
            {activeRide.paradas && activeRide.paradas.length > 0 && activeRide.paradas.map((st, idx) => (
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
                📝 Nota del pasajero: {activeRide.notas_pasajero}
              </div>
            )}
          </div>

          {/* NAVEGACIÓN EXTERNA OBLIGATORIA: WAZE Y GOOGLE MAPS */}
          {activeRide.estado === "ASIGNADO" && pickupNav && (
            <div className="p-3.5 rounded-2xl bg-[#0EA5E9]/10 border border-[#0EA5E9]/40 space-y-2.5">
              <div className="text-xs font-display font-extrabold text-[#0EA5E9] flex items-center gap-1.5">
                <Navigation className="h-4 w-4" />
                Navegar al Punto de Recogida
              </div>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={pickupNav.wazeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[48px] rounded-xl bg-[#0EA5E9] hover:bg-sky-400 text-white font-display font-extrabold text-xs flex items-center justify-center gap-1.5"
                >
                  Abrir en Waze <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href={pickupNav.googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[48px] rounded-xl bg-[#059669] hover:bg-emerald-600 text-white font-display font-extrabold text-xs flex items-center justify-center gap-1.5"
                >
                  Google Maps <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}

          {activeRide.estado === "EN_CURSO" && destNav && (
            <div className="p-3.5 rounded-2xl bg-[#0EA5E9]/10 border border-[#0EA5E9]/40 space-y-2.5">
              <div className="text-xs font-display font-extrabold text-[#0EA5E9] flex items-center gap-1.5">
                <Navigation className="h-4 w-4" />
                Navegar al Destino Final
              </div>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={destNav.wazeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[48px] rounded-xl bg-[#0EA5E9] hover:bg-sky-400 text-white font-display font-extrabold text-xs flex items-center justify-center gap-1.5"
                >
                  Waze al Destino <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href={destNav.googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[48px] rounded-xl bg-[#059669] hover:bg-emerald-600 text-white font-display font-extrabold text-xs flex items-center justify-center gap-1.5"
                >
                  Google Maps <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}

          {activeRide.estado === "ASIGNADO" && (
            <button
              type="button"
              onClick={() => handleAdvanceStatus("CONDUCTOR_LLEGO")}
              className="w-full min-h-[52px] rounded-2xl bg-[#F59E0B] text-[#0B1120] font-display font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Clock className="h-4 w-4" /> Ya Llegué al Punto de Recogida
            </button>
          )}

          {activeRide.estado === "CONDUCTOR_LLEGO" && (
            <div className="space-y-2.5">
              {g.feature_pin_seguridad && (
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: textSecondary }}>
                    PIN de 4 dígitos del pasajero (Demo: {activeRide.pin_inicio})
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder={activeRide.pin_inicio}
                    style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                    className="w-full min-h-[48px] border rounded-xl px-3 text-center text-lg font-mono font-black tabular-nums tracking-widest"
                  />
                </div>
              )}
              {pinError && <div className="text-xs text-[#EF4444] font-bold">{pinError}</div>}
              <button
                type="button"
                onClick={() => handleAdvanceStatus("EN_CURSO")}
                className="w-full min-h-[52px] rounded-2xl bg-[#0B1120] text-[#B4F000] font-display font-extrabold text-sm cursor-pointer"
              >
                Iniciar Viaje
              </button>
            </div>
          )}

          {activeRide.estado === "EN_CURSO" && (
            <button
              type="button"
              onClick={() => handleAdvanceStatus("COMPLETADO")}
              className="w-full min-h-[54px] rounded-2xl bg-[#059669] hover:bg-emerald-600 text-white font-display font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="h-5 w-5" />
              Finalizar Viaje y Cobrar {formatCordobas(activeRide.precio_final_nio)}
            </button>
          )}

          {/* BOTÓN CANCELAR / LIBERAR VIAJE PARA EL CONDUCTOR */}
          <button
            type="button"
            onClick={() => setShowCancelModal(true)}
            className="w-full min-h-[46px] rounded-2xl bg-[#FEF2F2] hover:bg-red-100 border border-[#EF4444]/40 text-[#DC2626] text-xs font-display font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <XCircle className="h-4 w-4" />
            {activeRide.estado === "EN_CURSO"
              ? "Cancelar / Reportar Interrupción"
              : "Cancelar o Liberar Viaje"}
          </button>
        </div>
      ) : (
        /* ================= FEED DE SOLICITUDES EN VIVO ================= */
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-display font-extrabold" style={{ color: textPrimary }}>
              Radar de Solicitudes ({visibleFeed.length})
            </h3>
            <div className="flex items-center gap-1.5 text-[11px]" style={{ color: textSecondary }}>
              ETA llegada:
              <select
                value={etaPick}
                onChange={(e) => setEtaPick(Number(e.target.value))}
                style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
                className="border rounded-lg px-2 py-1"
              >
                <option value={3}>3 min</option>
                <option value={5}>5 min</option>
                <option value={8}>8 min</option>
              </select>
            </div>
          </div>

          {!driver.online ? (
            <div
              className="rounded-3xl border p-8 text-center text-xs"
              style={{ backgroundColor: cardBg, borderColor, color: textSecondary }}
            >
              Enciende el interruptor <strong>Conectarme</strong> arriba para recibir solicitudes en {city.nombre_ciudad}.
            </div>
          ) : visibleFeed.length === 0 ? (
            <div
              className="rounded-3xl border p-8 text-center text-xs"
              style={{ backgroundColor: cardBg, borderColor, color: textSecondary }}
            >
              Radar activo en {city.nombre_ciudad}. Esperando nuevas solicitudes de pasajeros...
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
                className="rounded-3xl border p-4 space-y-3 shadow-sm"
                style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#0B1120] text-[#B4F000] text-[10px] font-display font-extrabold">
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
                    <div className="text-xs font-bold mt-1.5 flex flex-wrap items-center gap-1.5" style={{ color: textSecondary }}>
                      <span style={{ color: textPrimary }}>{req.pasajero?.nombre || "Pasajero"}</span>
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-500/15 text-[#F59E0B] font-extrabold tabular-nums">
                        ★ {Number(req.pasajero?.calificacion_promedio ?? 5).toFixed(1)}
                      </span>
                      <span className="font-semibold tabular-nums">
                        ({req.pasajero?.total_viajes ?? 0} viajes)
                      </span>
                      <span>• a {req.distancia_al_pasajero_km} km</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className="text-xl font-display font-extrabold tabular-nums"
                      style={{ color: priceColor }}
                    >
                      {formatCordobas(req.oferta_pasajero_nio)}
                    </div>
                    <div className="text-[10px] font-bold text-[#059669]">
                      💵 Efectivo
                    </div>
                  </div>
                </div>

                <div
                  className="p-3 rounded-2xl border text-xs space-y-1"
                  style={{ backgroundColor: subSurface, borderColor }}
                >
                  <div>
                    <strong className="text-[#059669]">A · Recoger:</strong> {req.origen_referencia}
                  </div>
                  {req.paradas && req.paradas.length > 0 && req.paradas.map((st, idx) => (
                    <div key={idx}>
                      <strong className="text-[#F59E0B]">Parada {idx + 1}:</strong> {st.direccion}
                    </div>
                  ))}
                  <div>
                    <strong className="text-[#0EA5E9]">B · Destino:</strong> {req.destino_direccion}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleOffer(req, 0)}
                    className="min-h-[48px] rounded-xl bg-[#0B1120] text-[#B4F000] font-display font-extrabold text-xs cursor-pointer"
                  >
                    Aceptar {formatCordobas(req.oferta_pasajero_nio)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIgnoredIds((prev) => [...prev, req.viaje_id])}
                    style={{ backgroundColor: subSurface, borderColor, color: textSecondary }}
                    className="min-h-[48px] rounded-xl border font-bold text-xs cursor-pointer"
                  >
                    Ignorar
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {[10, 20, 30].map((extra) => (
                    <button
                      key={extra}
                      type="button"
                      onClick={() => handleOffer(req, extra)}
                      style={{ backgroundColor: subSurface, borderColor, color: textPrimary }}
                      className="min-h-[40px] rounded-xl border hover:border-[#059669] text-[11px] font-bold cursor-pointer"
                    >
                      +C${extra}
                    </button>
                  ))}
                </div>
              </div>
              );
            })
          )}
        </div>
      )}

      {/* Modales */}
      {showCancelModal && activeRide && (
        <CancelRideModal
          config={config}
          ride={activeRide}
          actorRole="CONDUCTOR"
          onClose={() => setShowCancelModal(false)}
          onConfirm={async (motivo, reabrirParaOtros) => {
            await repo.cancelRide({
              viaje_id: activeRide.viaje_id,
              actor_rol: "CONDUCTOR",
              actor_id: driver.conductor_id,
              motivo,
              reabrir_para_otros: reabrirParaOtros,
            });
            setActiveRide(null);
            await refreshRadar();
          }}
        />
      )}

      {showTripChat && activeRide && (
        <TripChatDrawer
          config={config}
          ride={activeRide}
          myRole="CONDUCTOR"
          myId={driver.conductor_id}
          peerName={passengerName}
          peerPhone={passengerPhone}
          onClose={() => {
            setShowTripChat(false);
            refreshRadar();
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
          peerName={passengerName}
          onDone={() => {
            setCompletedRideToRate(null);
            refreshRadar();
          }}
        />
      )}
    </div>
  );
}
