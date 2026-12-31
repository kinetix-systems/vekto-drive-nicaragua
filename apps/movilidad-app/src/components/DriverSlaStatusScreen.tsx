"use client";

import React, { useEffect, useState } from "react";
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  MessageCircle,
  Camera,
  RefreshCw,
  XCircle,
} from "lucide-react";
import type { AppConfigBundle, Driver } from "@vekto/shared";
import { compressImageFileToBase64, getVektoRepository } from "@vekto/shared";

interface DriverSlaStatusScreenProps {
  config: AppConfigBundle;
  driver: Driver;
  onRefreshStatus: () => Promise<void>;
  onOpenSupportChat: () => void;
  onDriverUpdated: (next: Driver) => void;
}

const DOC_FIELD_MAP: Record<string, string> = {
  "Cédula (Frente)": "cedula_frente_url",
  "Cédula (Reverso)": "cedula_reverso_url",
  "Selfie con Cédula": "selfie_cedula_url",
  "Récord de Policía": "record_policia_url",
  "Licencia (Frente)": "licencia_frente_url",
  "Licencia (Reverso)": "licencia_reverso_url",
  "Tarjeta de Circulación": "circulacion_url",
  "Seguro Obligatorio SOA": "soa_url",
  "Inspección Mecánica": "inspeccion_mecanica_url",
  "Vehículo Frontal": "foto_frontal_url",
  "Vehículo Trasera": "foto_trasera_url",
  "Vehículo Lateral": "foto_lateral_url",
  "Interior / Casco Extra": "foto_interior_o_casco_url",
};

export function DriverSlaStatusScreen({
  config,
  driver,
  onRefreshStatus,
  onOpenSupportChat,
  onDriverUpdated,
}: DriverSlaStatusScreenProps) {
  const repo = getVektoRepository();
  const g = config.global;
  const [countdown, setCountdown] = useState("47h 59m");
  const [reuploads, setReuploads] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const updateTimer = () => {
      const limitMs = new Date(driver.fecha_limite_48h).getTime();
      const diffMs = Math.max(0, limitMs - Date.now());
      const hrs = Math.floor(diffMs / 3600000);
      const mins = Math.floor((diffMs % 3600000) / 60000);
      const secs = Math.floor((diffMs % 60000) / 1000);
      setCountdown(`${hrs}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`);
    };
    updateTimer();
    const t = setInterval(updateTimer, 1000);
    return () => clearInterval(t);
  }, [driver.fecha_limite_48h]);

  async function handlePickReplacement(docLabel: string, file?: File) {
    if (!file) return;
    const field = DOC_FIELD_MAP[docLabel] || "cedula_frente_url";
    const b64 = await compressImageFileToBase64(file, 1200, 760);
    setReuploads((prev) => ({ ...prev, [field]: b64 }));
  }

  async function handleResubmit() {
    if (Object.keys(reuploads).length === 0) return;
    setSubmitting(true);
    try {
      const res = await repo.resubmitObservedDocuments(driver.conductor_id, reuploads);
      onDriverUpdated(res.conductor);
      setReuploads({});
    } finally {
      setSubmitting(false);
    }
  }

  const isCorrection = driver.estado_verificacion === "CORRECCION_REQUERIDA";
  const isRejected =
    driver.estado_verificacion === "RECHAZADO" || driver.estado_verificacion === "SUSPENDIDO";

  return (
    <div className="p-4 pb-24 max-w-lg mx-auto space-y-4">
      {/* Tarjeta principal de estado SLA 48h */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 text-center space-y-3">
        <div
          className={`h-16 w-16 rounded-2xl mx-auto flex items-center justify-center ${
            isCorrection
              ? "bg-amber-500/20 text-amber-400"
              : isRejected
              ? "bg-red-500/20 text-red-400"
              : "bg-lime-400/20 text-lime-400"
          }`}
        >
          {isCorrection ? (
            <AlertTriangle className="h-8 w-8" />
          ) : isRejected ? (
            <XCircle className="h-8 w-8" />
          ) : (
            <Clock className="h-8 w-8" />
          )}
        </div>

        <h2 className="text-lg font-black text-white">
          {isCorrection
            ? "Corrección Documental Requerida"
            : isRejected
            ? `Cuenta ${driver.estado_verificacion}`
            : "Tu Solicitud Está en Revisión"}
        </h2>

        {driver.estado_verificacion === "EN_REVISION" && (
          <>
            <p className="text-xs text-slate-300 leading-relaxed">
              Nuestro equipo de validación en Nicaragua revisa tu expediente. Garantizamos respuesta en un plazo máximo de{" "}
              <strong>{g.sla_verificacion_horas} horas</strong>.
            </p>
            <div className="py-3 px-4 rounded-2xl bg-slate-950 border border-lime-400/30 inline-block">
              <div className="text-[10px] uppercase text-slate-400 font-bold">
                Cuenta Regresiva SLA 48h
              </div>
              <div className="text-2xl font-black font-mono text-lime-400">{countdown}</div>
            </div>
          </>
        )}

        {driver.motivo_decision && (
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 text-left">
            <strong>Mensaje del validador:</strong> {driver.motivo_decision}
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onRefreshStatus}
            className="flex-1 min-h-[48px] rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4 text-lime-400" />
            Actualizar Estado
          </button>
          {g.feature_chat_soporte && (
            <button
              type="button"
              onClick={onOpenSupportChat}
              className="flex-1 min-h-[48px] rounded-2xl font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: g.color_primario, color: "#090D16" }}
            >
              <MessageCircle className="h-4 w-4" />
              Chat de Soporte
            </button>
          )}
        </div>
      </div>

      {/* Re-subida exclusiva de documentos observados */}
      {isCorrection && driver.documentos_rechazados.length > 0 && (
        <div className="rounded-3xl bg-slate-900 border border-amber-500/40 p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-amber-300">
            Re-sube únicamente los documentos observados:
          </h3>
          {driver.documentos_rechazados.map((docLabel) => {
            const field = DOC_FIELD_MAP[docLabel] || "cedula_frente_url";
            const uploaded = reuploads[field];
            return (
              <div
                key={docLabel}
                className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  {uploaded ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                  )}
                  {docLabel}
                </div>
                <label className="px-3 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-[11px] flex items-center gap-1 cursor-pointer">
                  <Camera className="h-3.5 w-3.5" />
                  {uploaded ? "Lista ✓" : "Subir foto"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handlePickReplacement(docLabel, e.target.files?.[0])}
                  />
                </label>
              </div>
            );
          })}

          <button
            type="button"
            disabled={submitting || Object.keys(reuploads).length === 0}
            onClick={handleResubmit}
            className="w-full min-h-[50px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm disabled:opacity-40 cursor-pointer"
          >
            {submitting ? "Enviando..." : "Re-enviar Documentos Corregidos"}
          </button>
        </div>
      )}

      {/* Checklist documental enviado */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-2.5">
        <div className="text-xs font-extrabold text-slate-300">
          Resumen de Expediente ({driver.ciudad_id} • {driver.modalidad})
        </div>
        {[
          { label: "Cédula de Identidad + Selfie", ok: Boolean(driver.cedula_frente_url), pendingText: "Pendiente" },
          {
            label: "Récord de Policía (Conducta)",
            ok: Boolean(driver.record_policia_url),
            pendingText: driver.record_policia_pendiente
              ? `Plazo 5 días hábiles (${driver.record_policia_limite?.slice(0, 10) || "próximo"})`
              : "Pendiente",
          },
          { label: "Licencia de Conducir Vigente", ok: Boolean(driver.licencia_frente_url), pendingText: "Pendiente" },
          { label: "Vehículo + Circulación + SOA Ley 431", ok: true, pendingText: "Pendiente" },
        ].map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between text-xs py-2 border-b border-slate-800/70 last:border-0"
          >
            <span className="text-slate-300">{row.label}</span>
            {row.ok ? (
              <span className="text-emerald-400 font-bold flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Recibido
              </span>
            ) : (
              <span className="text-amber-400 font-bold flex items-center gap-1 text-[11px]">
                <Clock className="h-3.5 w-3.5" /> {row.pendingText}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
