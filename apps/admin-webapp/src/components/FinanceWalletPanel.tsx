"use client";

import React, { useState } from "react";
import {
  Wallet,
  CheckCircle2,
  XCircle,
  Gift,
  Tag,
  Download,
  HardDrive,
  History,
  ZoomIn,
  X,
  Pencil,
  Trash2,
  RotateCcw,
} from "lucide-react";
import type { AdminLog, Coupon, DriverQueueItem, WalletMovement } from "@vekto/shared";
import { formatCordobas } from "@vekto/shared";

interface FinanceWalletPanelProps {
  drivers: DriverQueueItem[];
  recargas: WalletMovement[];
  cupones: Coupon[];
  logs: AdminLog[];
  busy: boolean;
  onApproveRecharge: (movimientoId: string) => Promise<void>;
  onRejectRecharge: (movimientoId: string, motivo: string) => Promise<void>;
  onCreditBonus: (conductorId: string, monto: number, referencia: string) => Promise<void>;
  onUpsertCoupon: (cupon: Coupon) => Promise<void>;
  onUpdateMovement: (
    payload: Partial<WalletMovement> & { movimiento_id: string }
  ) => Promise<unknown>;
  onDeleteMovement: (movimientoId: string) => Promise<unknown>;
  onDeleteCoupon: (cuponId: string) => Promise<unknown>;
  onExportCsv: (sheetName: string) => Promise<void>;
  onBackupDrive: () => Promise<void>;
}

export function FinanceWalletPanel({
  drivers,
  recargas,
  cupones,
  logs,
  busy,
  onApproveRecharge,
  onRejectRecharge,
  onCreditBonus,
  onUpsertCoupon,
  onUpdateMovement,
  onDeleteMovement,
  onDeleteCoupon,
  onExportCsv,
  onBackupDrive,
}: FinanceWalletPanelProps) {
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [bonusDriverId, setBonusDriverId] = useState<string>(drivers[0]?.conductor_id || "");
  const [bonusAmount, setBonusAmount] = useState<number>(50);
  const [bonusRef, setBonusRef] = useState("BONO-REFERIDO-NI");

  const [newCode, setNewCode] = useState("");
  const [newDiscount, setNewDiscount] = useState(25);
  const [newRole, setNewRole] = useState<Coupon["aplica_a_rol"]>("PASAJERO");

  // Modales de edición de Movimientos Financieros y Cupones
  const [editMov, setEditMov] = useState<WalletMovement | null>(null);
  const [editCoupon, setEditCoupon] = useState<Coupon | null>(null);

  const pendingRecharges = recargas.filter(
    (m) => m.tipo === "RECARGA" && m.estado === "PENDIENTE"
  );

  const driverName = (id: string) =>
    drivers.find((d) => d.conductor_id === id)?.nombre_completo || id;

  return (
    <div className="space-y-6">
      {/* Cola de Recargas de Billetera (1 Clic) */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <Wallet className="h-5 w-5 text-purple-400" />
              Cola de Recargas Locales — Aprobar y Acreditar en 1 Clic
            </h2>
            <p className="text-xs text-slate-400">
              Verifica comprobantes bancarios, acredita bonos, corrige errores y revierte saldos automáticamente.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onExportCsv("Billetera_Movimientos")}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-lime-400" />
              CSV Billetera
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onBackupDrive}
              className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-bold text-emerald-300 flex items-center gap-1.5 cursor-pointer"
            >
              <HardDrive className="h-3.5 w-3.5" />
              Backup Cloud
            </button>
          </div>
        </div>

        {pendingRecharges.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {pendingRecharges.map((mov) => (
              <div
                key={mov.movimiento_id}
                className="rounded-2xl bg-slate-950 border border-purple-500/30 p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-white">
                      {driverName(mov.conductor_id)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {mov.banco} • Ref:{" "}
                      <span className="font-mono text-slate-200">{mov.referencia_bancaria}</span>
                    </div>
                  </div>
                  <div className="text-lg font-black text-lime-400">
                    {formatCordobas(mov.monto_nio)}
                  </div>
                </div>

                {mov.comprobante_url && (
                  <button
                    type="button"
                    onClick={() => setReceiptUrl(mov.comprobante_url)}
                    className="relative h-32 rounded-xl overflow-hidden border border-slate-800 group cursor-pointer"
                  >
                    <img
                      src={mov.comprobante_url}
                      alt="Comprobante"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                      <span className="text-xs font-bold text-white flex items-center gap-1">
                        <ZoomIn className="h-4 w-4 text-lime-400" /> Ver Comprobante
                      </span>
                    </div>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onApproveRecharge(mov.movimiento_id)}
                    className="py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Aprobar 1-Clic
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onRejectRecharge(mov.movimiento_id, "Comprobante no confirmado en banco")
                    }
                    className="py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-slate-950 border border-slate-800 p-6 text-center text-xs text-slate-400">
            ✅ No hay recargas pendientes por validar.
          </div>
        )}
      </div>

      {/* Historial Completo de Movimientos (Recargas, Bonos, Créditos, Comisiones) con Editar / Anular / Eliminar */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-4">
        <div>
          <h3 className="text-sm font-extrabold text-white">
            Movimientos Financieros, Créditos y Bonos ({recargas.length})
          </h3>
          <p className="text-xs text-slate-400">
            Edita montos/estados, anula o elimina cualquier movimiento erróneo: el saldo de la billetera del conductor se recalcula automáticamente.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-800">
                <th className="pb-2 font-semibold">Conductor</th>
                <th className="pb-2 font-semibold">Tipo</th>
                <th className="pb-2 font-semibold">Monto</th>
                <th className="pb-2 font-semibold">Banco / Ref</th>
                <th className="pb-2 font-semibold">Estado</th>
                <th className="pb-2 font-semibold text-right">Correcciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {recargas.map((m) => (
                <tr key={m.movimiento_id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 font-bold text-white">{driverName(m.conductor_id)}</td>
                  <td className="py-2.5 text-slate-300">{m.tipo.replace(/_/g, " ")}</td>
                  <td className="py-2.5 font-extrabold tabular-nums text-lime-400">
                    {formatCordobas(m.monto_nio)}
                  </td>
                  <td className="py-2.5 text-slate-400">
                    {m.banco || "—"} {m.referencia_bancaria ? `· ${m.referencia_bancaria}` : ""}
                  </td>
                  <td className="py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        m.estado === "APROBADO"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : m.estado === "PENDIENTE"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-red-500/20 text-red-300"
                      }`}
                    >
                      {m.estado}
                    </span>
                  </td>
                  <td className="py-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setEditMov({ ...m })}
                        className="p-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 cursor-pointer"
                        title="Editar movimiento"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {m.estado !== "RECHAZADO" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            onUpdateMovement({
                              movimiento_id: m.movimiento_id,
                              estado: "RECHAZADO",
                            })
                          }
                          className="p-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 cursor-pointer"
                          title="Anular / Cancelar y revertir saldo"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (
                            typeof window === "undefined" ||
                            window.confirm(
                              `¿Eliminar este movimiento (${m.tipo} ${formatCordobas(m.monto_nio)}) y ajustar automáticamente el saldo del conductor?`
                            )
                          ) {
                            onDeleteMovement(m.movimiento_id);
                          }
                        }}
                        className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 cursor-pointer"
                        title="Eliminar y revertir saldo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {recargas.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    Sin movimientos financieros registrados todavía.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bonos de Referido + Cupones (con Editar / Activar / Eliminar) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <Gift className="h-4 w-4 text-lime-400" />
            Acreditar Bono de Referido / Lanzamiento en 1 Clic
          </h3>
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Conductor</label>
              <select
                value={bonusDriverId}
                onChange={(e) => setBonusDriverId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
              >
                {drivers.map((d) => (
                  <option key={d.conductor_id} value={d.conductor_id}>
                    {d.nombre_completo} ({d.ciudad_id} — Saldo {formatCordobas(d.saldo_billetera_nio)})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Monto (C$)</label>
                <input
                  type="number"
                  value={bonusAmount}
                  onChange={(e) => setBonusAmount(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Referencia</label>
                <input
                  type="text"
                  value={bonusRef}
                  onChange={(e) => setBonusRef(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={busy || !bonusDriverId || bonusAmount === 0}
              onClick={() => onCreditBonus(bonusDriverId, bonusAmount, bonusRef)}
              className="w-full py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-extrabold text-xs cursor-pointer"
            >
              Acreditar {formatCordobas(bonusAmount)} en 1 Clic
            </button>
          </div>
        </div>

        <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <Tag className="h-4 w-4 text-sky-400" />
            Cupones Promocionales y Códigos de Referidos
          </h3>
          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {cupones.map((c) => (
              <div
                key={c.cupon_id}
                className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono font-black text-lime-400">{c.codigo}</span>
                  <span className="text-slate-400 ml-2">
                    {c.tipo === "PORCENTAJE" ? `${c.valor_descuento}%` : formatCordobas(c.valor_descuento)} •{" "}
                    {c.aplica_a_rol}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUpsertCoupon({ ...c, activo: !c.activo })}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                      c.activo ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {c.activo ? `Activo (${c.usos_actuales}/${c.usos_maximos})` : "Inactivo"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setEditCoupon({ ...c })}
                    className="p-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 cursor-pointer"
                    title="Editar cupón"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (
                        typeof window === "undefined" ||
                        window.confirm(`¿Eliminar el cupón ${c.codigo}?`)
                      ) {
                        onDeleteCoupon(c.cupon_id);
                      }
                    }}
                    className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 cursor-pointer"
                    title="Eliminar cupón"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="Código (ej. GRANADA30)"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white uppercase"
            />
            <input
              type="number"
              min={5}
              value={newDiscount}
              onChange={(e) => setNewDiscount(Number(e.target.value))}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as Coupon["aplica_a_rol"])}
              className="bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-white"
            >
              <option value="PASAJERO">Pasajero</option>
              <option value="CONDUCTOR">Conductor</option>
              <option value="TODOS">Todos</option>
            </select>
          </div>
          <button
            type="button"
            disabled={busy || !newCode.trim()}
            onClick={async () => {
              await onUpsertCoupon({
                cupon_id: "",
                codigo: newCode.trim().toUpperCase(),
                tipo: "MONTO_NIO",
                valor_descuento: newDiscount,
                monto_minimo_nio: 40,
                aplica_a_rol: newRole,
                usos_actuales: 0,
                usos_maximos: 200,
                ciudad_id: "TODAS",
                expira_en: "2027-12-31",
                activo: true,
                creado_en: "",
              });
              setNewCode("");
            }}
            className="w-full py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-xs cursor-pointer"
          >
            + Crear Cupón en 1 Clic
          </button>
        </div>
      </div>

      {/* Bitácora de Auditoría Automática (Admins_Logs) */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <History className="h-4 w-4 text-slate-400" />
            Bitácora de Auditoría Automática (Admins_Logs)
          </h3>
          <button
            type="button"
            onClick={() => onExportCsv("Admins_Logs")}
            className="text-xs font-bold text-lime-400 hover:text-lime-300 cursor-pointer"
          >
            Descargar CSV Logs
          </button>
        </div>
        <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/70 text-xs">
          {logs.slice(0, 20).map((log) => (
            <div key={log.log_id} className="py-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-lime-300">{log.accion}</span>
                <span className="text-slate-400 ml-2">
                  {log.entidad} ({log.entidad_id})
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                {log.admin_email} • {new Date(log.creado_en).toLocaleString("es-NI")}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Modal Editar Movimiento Financiero */}
      {editMov && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onUpdateMovement(editMov);
              setEditMov(null);
            }}
            className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700 p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-extrabold text-white">Editar Movimiento Financiero</div>
              <button
                type="button"
                onClick={() => setEditMov(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Tipo</label>
                <select
                  value={editMov.tipo}
                  onChange={(e) =>
                    setEditMov({ ...editMov, tipo: e.target.value as WalletMovement["tipo"] })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="RECARGA">RECARGA</option>
                  <option value="BONO_REFERIDO">BONO_REFERIDO</option>
                  <option value="BONO_LANZAMIENTO">BONO_LANZAMIENTO</option>
                  <option value="AJUSTE_ADMIN">AJUSTE_ADMIN</option>
                  <option value="DESCUENTO_COMISION">DESCUENTO_COMISION</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Estado</label>
                <select
                  value={editMov.estado}
                  onChange={(e) =>
                    setEditMov({ ...editMov, estado: e.target.value as WalletMovement["estado"] })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="APROBADO">APROBADO</option>
                  <option value="PENDIENTE">PENDIENTE</option>
                  <option value="RECHAZADO">RECHAZADO (Anulado)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Monto (C$)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={Math.abs(editMov.monto_nio)}
                  onChange={(e) => setEditMov({ ...editMov, monto_nio: Number(e.target.value) })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Banco</label>
                <input
                  type="text"
                  value={editMov.banco}
                  onChange={(e) => setEditMov({ ...editMov, banco: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Referencia / Motivo</label>
              <input
                type="text"
                value={editMov.referencia_bancaria}
                onChange={(e) => setEditMov({ ...editMov, referencia_bancaria: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-extrabold text-xs cursor-pointer"
            >
              Guardar y Recalcular Saldo Automáticamente
            </button>
          </form>
        </div>
      )}

      {/* Modal Editar Cupón */}
      {editCoupon && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onUpsertCoupon(editCoupon);
              setEditCoupon(null);
            }}
            className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700 p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-extrabold text-white">Editar Cupón</div>
              <button
                type="button"
                onClick={() => setEditCoupon(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Código</label>
                <input
                  type="text"
                  required
                  value={editCoupon.codigo}
                  onChange={(e) =>
                    setEditCoupon({ ...editCoupon, codigo: e.target.value.toUpperCase() })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Valor Descuento</label>
                <input
                  type="number"
                  required
                  value={editCoupon.valor_descuento}
                  onChange={(e) =>
                    setEditCoupon({ ...editCoupon, valor_descuento: Number(e.target.value) })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Aplica a Rol</label>
                <select
                  value={editCoupon.aplica_a_rol}
                  onChange={(e) =>
                    setEditCoupon({
                      ...editCoupon,
                      aplica_a_rol: e.target.value as Coupon["aplica_a_rol"],
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="PASAJERO">Pasajero</option>
                  <option value="CONDUCTOR">Conductor</option>
                  <option value="TODOS">Todos</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Usos Máximos</label>
                <input
                  type="number"
                  value={editCoupon.usos_maximos}
                  onChange={(e) =>
                    setEditCoupon({ ...editCoupon, usos_maximos: Number(e.target.value) })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-xs cursor-pointer"
            >
              Guardar Cambios del Cupón
            </button>
          </form>
        </div>
      )}

      {receiptUrl && (
        <div
          onClick={() => setReceiptUrl(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 cursor-pointer"
        >
          <div className="relative max-w-xl">
            <img src={receiptUrl} alt="Comprobante bancario" className="max-h-[82vh] rounded-2xl" />
            <button
              type="button"
              onClick={() => setReceiptUrl(null)}
              className="absolute top-2 right-2 p-2 rounded-full bg-slate-950 text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
