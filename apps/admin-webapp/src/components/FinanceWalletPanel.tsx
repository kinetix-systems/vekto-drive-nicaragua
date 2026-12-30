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
              Verifica el comprobante bancario (BAC, Banpro, LAFISE, Ficohsa) y acredita al instante con LockService.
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
              Backup Drive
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
                      {mov.banco} • Ref: <span className="font-mono text-slate-200">{mov.referencia_bancaria}</span>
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
                    onClick={() => onRejectRecharge(mov.movimiento_id, "Comprobante no confirmado en banco")}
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

      {/* Bonos de Referido + Cupones */}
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
          <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
            {cupones.map((c) => (
              <div
                key={c.cupon_id}
                className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono font-black text-lime-400">{c.codigo}</span>
                  <span className="text-slate-400 ml-2">
                    {c.tipo === "PORCENTAJE" ? `${c.valor_descuento}%` : formatCordobas(c.valor_descuento)} •{" "}
                    {c.aplica_a_rol}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onUpsertCoupon({ ...c, activo: !c.activo })}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                    c.activo ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {c.activo ? `Activo (${c.usos_actuales}/${c.usos_maximos})` : "Inactivo"}
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="Código (ej. ESTELI30)"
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
