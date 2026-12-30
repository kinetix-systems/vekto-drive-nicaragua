"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  ZoomIn,
  RotateCw,
  ExternalLink,
  Search,
  ShieldCheck,
  Ban,
  RefreshCw,
  Award,
  X,
  Bike,
  Car,
} from "lucide-react";
import type { DriverQueueItem } from "@vekto/shared";

interface DriverApprovalQueuePanelProps {
  queue: DriverQueueItem[];
  busy: boolean;
  onApprove: (conductorId: string) => Promise<{ whatsapp_url: string; mensaje_notificacion: string } | null>;
  onRequestCorrection: (
    conductorId: string,
    docs: string[],
    motivo: string
  ) => Promise<{ whatsapp_url: string; mensaje_notificacion: string } | null>;
  onReject: (
    conductorId: string,
    motivo: string
  ) => Promise<{ whatsapp_url: string; mensaje_notificacion: string } | null>;
  onManageStatus: (
    conductorId: string,
    accion: "SUSPENDER" | "REACTIVAR" | "EXONERAR_COMISION",
    extra?: { motivo?: string; dias_exoneracion?: number }
  ) => Promise<void>;
}

const REJECTION_REASONS = [
  "Documento vencido o no vigente (Licencia, SOA o Récord de Policía)",
  "Cédula o selfie no coincide con la identidad del solicitante",
  "Vehículo no cumple antigüedad máxima o requisitos de seguridad",
  "Placa o Tarjeta de Circulación inconsistente",
];

interface DocViewerItem {
  key: string;
  label: string;
  url: string;
  meta?: string;
}

export function DriverApprovalQueuePanel({
  queue,
  busy,
  onApprove,
  onRequestCorrection,
  onReject,
  onManageStatus,
}: DriverApprovalQueuePanelProps) {
  const [statusFilter, setStatusFilter] = useState<string>("EN_REVISION");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>(queue[0]?.conductor_id || "");
  const [observedDocs, setObservedDocs] = useState<string[]>([]);
  const [correctionReason, setCorrectionReason] = useState(
    "Foto borrosa o reflejo en el documento. Por favor tómala nuevamente con buena luz."
  );
  const [rejectReason, setRejectReason] = useState(REJECTION_REASONS[0]);
  const [lastWhatsapp, setLastWhatsapp] = useState<{ url: string; text: string } | null>(null);

  // Lightbox con zoom y rotación
  const [lightbox, setLightbox] = useState<{ label: string; url: string } | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);

  const filtered = useMemo(() => {
    return queue.filter((d) => {
      if (statusFilter !== "TODOS" && d.estado_verificacion !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const plate = d.vehiculos[0]?.placa?.toLowerCase() || "";
        return (
          d.nombre_completo.toLowerCase().includes(q) ||
          d.ciudad_id.toLowerCase().includes(q) ||
          d.cedula_numero.toLowerCase().includes(q) ||
          plate.includes(q)
        );
      }
      return true;
    });
  }, [queue, statusFilter, search]);

  const selectedDriver = useMemo(() => {
    return (
      filtered.find((d) => d.conductor_id === selectedId) ||
      filtered[0] ||
      queue[0] ||
      null
    );
  }, [filtered, queue, selectedId]);

  const driverDocs: DocViewerItem[] = useMemo(() => {
    if (!selectedDriver) return [];
    const veh = selectedDriver.vehiculos[0];
    return [
      { key: "Cédula (Frente)", label: "Cédula Frente", url: selectedDriver.cedula_frente_url, meta: selectedDriver.cedula_numero },
      { key: "Cédula (Reverso)", label: "Cédula Reverso", url: selectedDriver.cedula_reverso_url },
      { key: "Selfie con Cédula", label: "Selfie + Cédula", url: selectedDriver.selfie_cedula_url },
      {
        key: "Récord de Policía",
        label: "Récord de Policía",
        url: selectedDriver.record_policia_url,
        meta: selectedDriver.record_vencimiento ? `Vence: ${selectedDriver.record_vencimiento}` : undefined,
      },
      {
        key: "Licencia (Frente)",
        label: "Licencia Frente",
        url: selectedDriver.licencia_frente_url,
        meta: `${selectedDriver.licencia_categoria || ""} • Vence: ${selectedDriver.licencia_vencimiento || "N/A"}`,
      },
      { key: "Licencia (Reverso)", label: "Licencia Reverso", url: selectedDriver.licencia_reverso_url },
      { key: "Tarjeta de Circulación", label: "Circulación", url: veh?.circulacion_url || "", meta: veh ? `Placa ${veh.placa}` : undefined },
      {
        key: "Seguro Obligatorio SOA",
        label: "SOA (Ley 431)",
        url: veh?.soa_url || "",
        meta: veh?.soa_vencimiento ? `Vence: ${veh.soa_vencimiento}` : undefined,
      },
      { key: "Inspección Mecánica", label: "Inspección Mecánica", url: veh?.inspeccion_mecanica_url || "" },
      { key: "Vehículo Frontal", label: "Foto Frontal (Placa)", url: veh?.foto_frontal_url || "" },
      { key: "Vehículo Trasera", label: "Foto Trasera (Placa)", url: veh?.foto_trasera_url || "" },
      { key: "Vehículo Lateral", label: "Foto Lateral", url: veh?.foto_lateral_url || "" },
      {
        key: "Interior / Casco Extra",
        label: selectedDriver.modalidad === "MOTO" ? "Casco Extra Pasajero" : "Interior Asientos",
        url: veh?.foto_interior_o_casco_url || "",
      },
    ].filter((d) => Boolean(d.url));
  }, [selectedDriver]);

  function toggleObserved(key: string) {
    setObservedDocs((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  }

  function renderSemaphoreBadge(item: DriverQueueItem) {
    if (item.estado_verificacion !== "EN_REVISION") {
      const tone =
        item.estado_verificacion === "APROBADO"
          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
          : item.estado_verificacion === "CORRECCION_REQUERIDA"
          ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
          : "bg-red-500/15 text-red-300 border-red-500/30";
      return (
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${tone}`}>
          {item.estado_verificacion}
        </span>
      );
    }
    if (item.sla_semaforo === "ROJO") {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-red-500/20 text-red-300 border border-red-500/40">
          🔴 {item.sla_horas_transcurridas}h / 48h (URGENTE)
        </span>
      );
    }
    if (item.sla_semaforo === "AMARILLO") {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
          🟡 {item.sla_horas_transcurridas}h / 48h
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
        🟢 {item.sla_horas_transcurridas}h / 48h
      </span>
    );
  }

  return (
    <div className="space-y-5">
      {/* Encabezado y filtros */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
            <Clock className="h-5 w-5 text-amber-400" />
            Cola Automatizada de Aprobación — SLA Máximo 48 Horas
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Ordenada automáticamente por urgencia: 🟢 &lt;24h • 🟡 24h–36h • 🔴 &gt;36h o vencida.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nombre, cédula o placa..."
              className="bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white"
            />
          </div>
          {["EN_REVISION", "CORRECCION_REQUERIDA", "APROBADO", "SUSPENDIDO", "RECHAZADO", "TODOS"].map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                  statusFilter === st
                    ? "bg-lime-400 text-slate-950"
                    : "bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700"
                }`}
              >
                {st.replace("_", " ")}
              </button>
            )
          )}
        </div>
      </div>

      {/* Notificación WhatsApp generada tras acción 1 clic */}
      {lastWhatsapp && (
        <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/40 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold text-emerald-300">
              ✅ Decisión aplicada + Mensaje enviado al Chat de Soporte interno
            </div>
            <div className="text-xs text-emerald-100/90 mt-1 line-clamp-2">{lastWhatsapp.text}</div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={lastWhatsapp.url}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5"
            >
              Abrir WhatsApp
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() => setLastWhatsapp(null)}
              className="p-2 rounded-xl bg-slate-900 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Split Layout: Lista Cola Izquierda + Visor Documental Derecha */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-4 space-y-2.5 max-h-[760px] overflow-y-auto pr-1">
          {filtered.map((item) => {
            const active = selectedDriver?.conductor_id === item.conductor_id;
            const veh = item.vehiculos[0];
            return (
              <button
                key={item.conductor_id}
                type="button"
                onClick={() => {
                  setSelectedId(item.conductor_id);
                  setObservedDocs([]);
                }}
                className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                  active
                    ? "bg-slate-900 border-lime-400 shadow-lg shadow-lime-400/5"
                    : "bg-slate-900/60 border-slate-800 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-extrabold text-white truncate">
                    {item.nombre_completo}
                  </span>
                  {renderSemaphoreBadge(item)}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="flex items-center gap-1">
                    {item.modalidad === "MOTO" ? (
                      <Bike className="h-3.5 w-3.5 text-lime-400" />
                    ) : (
                      <Car className="h-3.5 w-3.5 text-sky-400" />
                    )}
                    {item.modalidad} • {item.ciudad_id}
                  </span>
                  <span className="font-mono text-slate-300">{veh?.placa || "Sin placa"}</span>
                </div>
                <div className="text-[10px] text-slate-500 mt-1.5 flex items-center justify-between">
                  <span>{item.telefono_ni}</span>
                  <span>Restan {item.sla_horas_restantes}h SLA</span>
                </div>
              </button>
            );
          })}

          {filtered.length === 0 && (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-xs text-slate-400">
              No hay solicitudes de conductores en este filtro.
            </div>
          )}
        </div>

        {/* Panel Visor Completo + Acciones 1 Clic */}
        <div className="xl:col-span-8">
          {selectedDriver ? (
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-6">
              {/* Cabecera del Expediente */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-800">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-extrabold text-white">
                      {selectedDriver.nombre_completo}
                    </h3>
                    {renderSemaphoreBadge(selectedDriver)}
                    {selectedDriver.es_conductor_fundador && (
                      <span className="px-2 py-0.5 rounded-full bg-lime-400/15 text-lime-300 text-[10px] font-bold flex items-center gap-1">
                        <Award className="h-3 w-3" /> Fundador
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
                    <span>📱 {selectedDriver.telefono_ni}</span>
                    <span>🪪 Cédula: {selectedDriver.cedula_numero}</span>
                    <span>📍 {selectedDriver.ciudad_id}</span>
                    <span>🪪 Licencia: {selectedDriver.licencia_categoria || selectedDriver.licencia_numero}</span>
                  </div>
                  {selectedDriver.vehiculos[0] && (
                    <div className="text-xs text-sky-300 font-semibold pt-1">
                      Vehículo: {selectedDriver.vehiculos[0].marca} {selectedDriver.vehiculos[0].modelo}{" "}
                      ({selectedDriver.vehiculos[0].anio}, {selectedDriver.vehiculos[0].color}) • Placa{" "}
                      <span className="font-mono bg-slate-950 px-2 py-0.5 rounded border border-slate-700">
                        {selectedDriver.vehiculos[0].placa}
                      </span>{" "}
                      • {selectedDriver.vehiculos[0].aire_acondicionado ? "Con A/C" : selectedDriver.vehiculos[0].casco_extra ? "Con Casco Extra" : "Estándar"}
                    </div>
                  )}
                </div>

                {/* Botón principal Aprobar 1 Clic */}
                <div className="flex flex-wrap gap-2">
                  {selectedDriver.estado_verificacion !== "APROBADO" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        const res = await onApprove(selectedDriver.conductor_id);
                        if (res) {
                          setLastWhatsapp({
                            url: res.whatsapp_url,
                            text: res.mensaje_notificacion,
                          });
                        }
                      }}
                      className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-lg cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Aprobar en 1 Clic (+ Fundador)
                    </button>
                  )}

                  {selectedDriver.estado_verificacion === "APROBADO" && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          onManageStatus(selectedDriver.conductor_id, "EXONERAR_COMISION", {
                            dias_exoneracion: 30,
                          })
                        }
                        className="px-3.5 py-2 rounded-xl bg-lime-400/15 border border-lime-400/40 text-lime-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Exonerar Comisión 30d
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          onManageStatus(selectedDriver.conductor_id, "SUSPENDER", {
                            motivo: "Suspendido preventivamente desde Admin",
                          })
                        }
                        className="px-3.5 py-2 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Ban className="h-4 w-4" />
                        Suspender 1-Clic
                      </button>
                    </>
                  )}

                  {selectedDriver.estado_verificacion === "SUSPENDIDO" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onManageStatus(selectedDriver.conductor_id, "REACTIVAR", {
                          motivo: "Reactivado tras validar renovación",
                        })
                      }
                      className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Reactivar en 1 Clic
                    </button>
                  )}
                </div>
              </div>

              {/* Galería de Documentos inDrive NI con Checkboxes de Corrección + Zoom/Rotar */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="text-xs font-bold text-slate-200">
                    Expediente Completo ({driverDocs.length} documentos) — Clic para Zoom/Rotar o marca checkbox para pedir corrección
                  </div>
                  {observedDocs.length > 0 && (
                    <span className="text-xs font-bold text-amber-300">
                      {observedDocs.length} marcado(s) para corrección
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {driverDocs.map((doc) => {
                    const checked = observedDocs.includes(doc.key);
                    return (
                      <div
                        key={doc.key}
                        className={`rounded-2xl border overflow-hidden transition ${
                          checked
                            ? "border-amber-400 bg-amber-500/10"
                            : "border-slate-800 bg-slate-950"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setLightbox({ label: doc.label, url: doc.url });
                            setZoom(1);
                            setRotation(0);
                          }}
                          className="relative w-full h-28 bg-slate-900 block group cursor-pointer"
                        >
                          <img
                            src={doc.url}
                            alt={doc.label}
                            className="w-full h-full object-cover group-hover:scale-105 transition"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                            <span className="px-2 py-1 rounded-lg bg-slate-950/90 text-white text-[10px] font-bold flex items-center gap-1">
                              <ZoomIn className="h-3 w-3 text-lime-400" /> Ampliar
                            </span>
                          </div>
                        </button>
                        <div className="p-2.5 space-y-1">
                          <label className="flex items-start gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleObserved(doc.key)}
                              className="mt-0.5 accent-amber-400"
                            />
                            <span className="text-[11px] font-bold text-slate-200 leading-tight">
                              {doc.label}
                            </span>
                          </label>
                          {doc.meta && (
                            <div className="text-[10px] text-slate-400 pl-5 truncate">
                              {doc.meta}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Barra inferior: Pedir Corrección en 1 Clic + Rechazar en 1 Clic */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-800">
                <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/25 space-y-2.5">
                  <div className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4" />
                    Pedir Corrección en 1 Clic
                  </div>
                  <input
                    type="text"
                    value={correctionReason}
                    onChange={(e) => setCorrectionReason(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={busy || observedDocs.length === 0}
                    onClick={async () => {
                      const res = await onRequestCorrection(
                        selectedDriver.conductor_id,
                        observedDocs,
                        correctionReason
                      );
                      if (res) {
                        setLastWhatsapp({
                          url: res.whatsapp_url,
                          text: res.mensaje_notificacion,
                        });
                        setObservedDocs([]);
                      }
                    }}
                    className="w-full py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs disabled:opacity-40 cursor-pointer"
                  >
                    Solicitar Corrección ({observedDocs.length} doc.)
                  </button>
                </div>

                <div className="p-4 rounded-2xl bg-red-500/5 border border-red-500/25 space-y-2.5">
                  <div className="text-xs font-extrabold text-red-300 flex items-center gap-1.5">
                    <XCircle className="h-4 w-4" />
                    Rechazar Solicitud en 1 Clic
                  </div>
                  <select
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    {REJECTION_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const res = await onReject(selectedDriver.conductor_id, rejectReason);
                      if (res) {
                        setLastWhatsapp({
                          url: res.whatsapp_url,
                          text: res.mensaje_notificacion,
                        });
                      }
                    }}
                    className="w-full py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-xs disabled:opacity-40 cursor-pointer"
                  >
                    Rechazar en 1 Clic
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-12 text-center text-xs text-slate-400">
              Selecciona un conductor de la cola para revisar su expediente completo.
            </div>
          )}
        </div>
      </div>

      {/* Visor Modal con Zoom y Rotación */}
      {lightbox && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl rounded-3xl bg-slate-950 border border-slate-800 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
              <div className="text-sm font-bold text-white">{lightbox.label}</div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => (z >= 2 ? 1 : Number((z + 0.5).toFixed(1))))}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-lime-400 flex items-center gap-1 cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" /> Zoom {zoom}x
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-sky-400 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" /> Rotar {rotation}°
                </button>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  className="p-1.5 rounded-xl bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="h-[70vh] overflow-auto flex items-center justify-center p-6 bg-slate-900/50">
              <img
                src={lightbox.url}
                alt={lightbox.label}
                style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
                className="max-h-full max-w-full rounded-xl transition-transform duration-200"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
