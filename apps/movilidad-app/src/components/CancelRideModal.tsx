"use client";

import React, { useMemo, useState } from "react";
import { X, AlertTriangle, XCircle } from "lucide-react";
import type { AppConfigBundle, Ride } from "@vekto/shared";

interface CancelRideModalProps {
  config: AppConfigBundle;
  ride: Ride;
  actorRole: "PASAJERO" | "CONDUCTOR";
  onClose: () => void;
  onConfirm: (motivo: string, reabrirParaOtros: boolean) => Promise<void>;
}

export function CancelRideModal({
  config,
  ride,
  actorRole,
  onClose,
  onConfirm,
}: CancelRideModalProps) {
  const dynamicReasons = useMemo(() => {
    const list = config.plantillas
      .filter((p) => p.tipo === "MOTIVO_CANCELACION" && p.activo)
      .map((p) => p.contenido_con_variables);
    return list.length > 0
      ? list
      : [
          "El tiempo de espera es demasiado alto",
          "Cambié de planes o ya no necesito el viaje",
          "Error en el punto de recogida o destino",
          "No respondió mensajes ni llamadas",
        ];
  }, [config.plantillas]);

  const [selectedReason, setSelectedReason] = useState(dynamicReasons[0]);
  const [customReason, setCustomReason] = useState("");
  const [reopenForOthers, setReopenForOthers] = useState(
    actorRole === "CONDUCTOR" && ride.estado !== "EN_CURSO"
  );
  const [loading, setLoading] = useState(false);

  const isInProgress = ride.estado === "EN_CURSO";

  async function handleConfirm() {
    setLoading(true);
    try {
      const reason = customReason.trim() || selectedReason;
      await onConfirm(reason, reopenForOthers);
      onClose();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#151E32] border border-[#1E293B] p-5 space-y-4 text-[#F8FAFC] shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#EF4444] font-display font-extrabold text-base">
            <AlertTriangle className="h-5 w-5" />
            {isInProgress ? "Finalizar / Cancelar Viaje en Curso" : "Cancelar Viaje"}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-[#0B1120] text-[#94A3B8] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-[#94A3B8] leading-relaxed">
          {isInProgress
            ? "Este viaje ya está en curso. Confirma el motivo para cerrarlo de forma segura y dejar registro en soporte."
            : "Selecciona el motivo de cancelación para mantener la plataforma justa y segura en Nicaragua."}
        </p>

        <div className="space-y-2">
          {dynamicReasons.map((reason) => (
            <button
              key={reason}
              type="button"
              onClick={() => {
                setSelectedReason(reason);
                setCustomReason("");
              }}
              className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                selectedReason === reason && !customReason
                  ? "bg-[#B4F000]/15 border-[#B4F000] text-white"
                  : "bg-[#0B1120] border-[#1E293B] text-[#94A3B8] hover:text-white"
              }`}
            >
              {reason}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={customReason}
          onChange={(e) => setCustomReason(e.target.value)}
          placeholder="O escribe otro motivo específico (opcional)..."
          className="w-full min-h-[44px] bg-[#0B1120] border border-[#1E293B] rounded-xl px-3 text-xs text-white placeholder-[#94A3B8]"
        />

        {actorRole === "CONDUCTOR" && !isInProgress && (
          <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#0B1120] border border-[#0EA5E9]/40 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={reopenForOthers}
              onChange={(e) => setReopenForOthers(e.target.checked)}
              className="mt-0.5 accent-[#B4F000]"
            />
            <div>
              <div className="font-bold text-white">Liberar viaje para otro conductor</div>
              <div className="text-[11px] text-[#94A3B8]">
                Recomendado: el pasajero regresa a búsqueda inmediata sin tener que pedir de nuevo.
              </div>
            </div>
          </label>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] rounded-2xl bg-[#0B1120] border border-[#1E293B] text-white font-bold text-xs cursor-pointer"
          >
            Volver al viaje
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleConfirm}
            className="min-h-[48px] rounded-2xl bg-[#EF4444] hover:bg-red-500 text-white font-display font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <XCircle className="h-4 w-4" />
            {loading ? "Cancelando..." : "Confirmar Cancelación"}
          </button>
        </div>
      </div>
    </div>
  );
}
