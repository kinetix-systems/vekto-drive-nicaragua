"use client";

import React, { useMemo, useState } from "react";
import { Star, CheckCircle2 } from "lucide-react";
import type { AppConfigBundle, Ride } from "@vekto/shared";
import { formatCordobas, getVektoRepository } from "@vekto/shared";

interface RatingModalProps {
  config: AppConfigBundle;
  ride: Ride;
  fromRole: "PASAJERO" | "CONDUCTOR";
  fromId: string;
  toRole: "PASAJERO" | "CONDUCTOR";
  toId: string;
  peerName: string;
  onDone: () => void;
}

export function RatingModal({
  config,
  ride,
  fromRole,
  fromId,
  toRole,
  toId,
  peerName,
  onDone,
}: RatingModalProps) {
  const repo = getVektoRepository();
  const g = config.global;
  const [stars, setStars] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [blockPair, setBlockPair] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const tags = useMemo(
    () =>
      config.plantillas
        .filter((p) => p.tipo === "ETIQUETA_CALIFICACION" && p.activo)
        .map((p) => p.contenido_con_variables),
    [config.plantillas]
  );

  function toggleTag(t: string) {
    setSelectedTags((prev) =>
      prev.includes(t) ? prev.filter((item) => item !== t) : [...prev, t]
    );
  }

  function handleSubmit() {
    if (submitting) return;
    setSubmitting(true);
    // Enviar en segundo plano y cerrar al instante (0ms) para experiencia nativa fluida
    repo
      .rateRide({
        viaje_id: ride.viaje_id,
        de_rol: fromRole,
        de_id: fromId,
        para_rol: toRole,
        para_id: toId,
        estrellas: stars,
        etiquetas: selectedTags,
        comentario: comment,
        bloquear_emparejamiento: blockPair,
      })
      .catch(() => {});
    onDone();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-5 text-slate-100 shadow-2xl">
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-extrabold">
            <CheckCircle2 className="h-4 w-4" /> Viaje Completado
          </div>
          <h3 className="text-lg font-black text-white">
            ¿Cómo estuvo tu viaje con {peerName}?
          </h3>
          <div className="text-sm text-slate-300">
            Total pagado:{" "}
            <strong style={{ color: g.color_primario }}>{formatCordobas(ride.precio_final_nio)}</strong>{" "}
            • {ride.distancia_km} km
          </div>
          {fromRole === "CONDUCTOR" && (
            <div className="text-xs text-emerald-400 font-bold">
              {ride.modo_lanzamiento_aplicado
                ? `🚀 0% Comisión Lanzamiento — Ganancia neta: ${formatCordobas(ride.ganancia_neta_conductor_nio)}`
                : `Comisión ${ride.comision_pct_aplicada}% (-${formatCordobas(ride.comision_cobrada_nio)}) • Neto: ${formatCordobas(ride.ganancia_neta_conductor_nio)}`}
            </div>
          )}
        </div>

        {/* Calificación 0 a 5 Estrellas (estilo inDrive) */}
        <div className="space-y-2 text-center">
          <div className="flex items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={() => setStars(0)}
              className={`h-9 px-2.5 rounded-xl border text-xs font-extrabold cursor-pointer transition ${
                stars === 0
                  ? "bg-red-500/20 border-red-400 text-red-300"
                  : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
              }`}
              title="0 estrellas"
            >
              0 ★
            </button>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setStars(n)}
                className="p-1.5 cursor-pointer transition hover:scale-110"
              >
                <Star
                  className={`h-9 w-9 ${
                    n <= stars ? "text-amber-400 fill-amber-400" : "text-slate-600"
                  }`}
                />
              </button>
            ))}
          </div>
          <div className="text-xs font-extrabold text-amber-400 tabular-nums">
            Calificación seleccionada: {stars}.0 / 5.0 ★
          </div>
        </div>

        {/* Etiquetas rápidas */}
        <div className="flex flex-wrap justify-center gap-2">
          {tags.map((t) => {
            const active = selectedTags.includes(t);
            return (
              <button
                key={t}
                type="button"
                onClick={() => toggleTag(t)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                  active
                    ? "bg-lime-400 text-slate-950 border-lime-400"
                    : "bg-slate-950 text-slate-300 border-slate-800"
                }`}
              >
                {t}
              </button>
            );
          })}
        </div>

        <input
          type="text"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Comentario opcional..."
          className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
        />

        {stars <= 2 && (
          <label className="flex items-center gap-2 text-xs text-red-300">
            <input
              type="checkbox"
              checked={blockPair}
              onChange={(e) => setBlockPair(e.target.checked)}
              className="accent-red-500"
            />
            No volver a emparejarme con esta persona
          </label>
        )}

        <button
          type="button"
          disabled={submitting}
          onClick={handleSubmit}
          className="w-full min-h-[50px] rounded-2xl font-black text-sm cursor-pointer disabled:opacity-50"
          style={{ backgroundColor: g.color_primario, color: "#090D16" }}
        >
          {submitting ? "Enviando..." : "Enviar Calificación"}
        </button>
      </div>
    </div>
  );
}
