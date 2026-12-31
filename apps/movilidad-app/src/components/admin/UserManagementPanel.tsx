"use client";

import React, { useMemo, useState } from "react";
import {
  Users,
  UserPlus,
  Bike,
  KeyRound,
  Search,
  CheckCircle2,
  ExternalLink,
  X,
} from "lucide-react";
import type { AppConfigBundle, Driver, Passenger, Vehicle } from "@vekto/shared";

interface UserManagementPanelProps {
  config: AppConfigBundle;
  pasajeros: Passenger[];
  conductores: Array<Driver & { vehiculos: Vehicle[] }>;
  busy: boolean;
  onCreatePassenger: (payload: {
    telefono_ni: string;
    nombre: string;
    apellido: string;
    password: string;
    correo?: string;
    cedula_numero?: string;
  }) => Promise<{ pasajero: Passenger; whatsapp_url: string } | null>;
  onCreateDriver: (payload: {
    telefono_ni: string;
    nombre_completo: string;
    password: string;
    ciudad_id: string;
    modalidad: Driver["modalidad"];
    cedula_numero?: string;
    licencia_numero?: string;
    aprobar_inmediato?: boolean;
    vehiculo?: Partial<Vehicle>;
  }) => Promise<{ conductor: Driver; vehiculo: Vehicle; whatsapp_url: string } | null>;
  onResetPassword: (payload: {
    rol: "PASAJERO" | "CONDUCTOR";
    usuario_id: string;
    nueva_password: string;
  }) => Promise<{ ok: boolean; whatsapp_url: string } | null>;
}

export function UserManagementPanel({
  config,
  pasajeros,
  conductores,
  busy,
  onCreatePassenger,
  onCreateDriver,
  onResetPassword,
}: UserManagementPanelProps) {
  const [subTab, setSubTab] = useState<"DIRECTORIO" | "ALTA_PASAJERO" | "ALTA_CONDUCTOR">("DIRECTORIO");
  const [search, setSearch] = useState("");
  const [lastWhatsappUrl, setLastWhatsappUrl] = useState<string>("");
  const [lastSuccessMsg, setLastSuccessMsg] = useState<string>("");

  // Modal restablecer contraseña
  const [resetTarget, setResetTarget] = useState<{
    rol: "PASAJERO" | "CONDUCTOR";
    id: string;
    nombre: string;
    telefono: string;
  } | null>(null);
  const [newPass, setNewPass] = useState("");

  // Formulario Alta Manual Pasajero
  const [paxNombre, setPaxNombre] = useState("");
  const [paxApellido, setPaxApellido] = useState("");
  const [paxPhone, setPaxPhone] = useState("+505 ");
  const [paxPassword, setPaxPassword] = useState("");
  const [paxCorreo, setPaxCorreo] = useState("");
  const [paxCedula, setPaxCedula] = useState("");

  // Formulario Alta Manual Conductor
  const activeCity = config.ciudades.find((c) => c.activa) || config.ciudades[0];
  const [drvNombre, setDrvNombre] = useState("");
  const [drvPhone, setDrvPhone] = useState("+505 ");
  const [drvPassword, setDrvPassword] = useState("");
  const [drvCiudad, setDrvCiudad] = useState(activeCity?.ciudad_id || "GRANADA");
  const [drvModalidad, setDrvModalidad] = useState<Driver["modalidad"]>("MOTO");
  const [drvCedula, setDrvCedula] = useState("");
  const [drvLicencia, setDrvLicencia] = useState("");
  const [drvMarca, setDrvMarca] = useState("");
  const [drvModelo, setDrvModelo] = useState("");
  const [drvAnio, setDrvAnio] = useState("2022");
  const [drvColor, setDrvColor] = useState("");
  const [drvPlaca, setDrvPlaca] = useState("GR ");
  const [drvApproveNow, setDrvApproveNow] = useState(true);

  const q = search.trim().toLowerCase();
  const filteredPax = useMemo(
    () =>
      pasajeros.filter(
        (p) =>
          !q ||
          `${p.nombre} ${p.apellido} ${p.telefono_ni} ${p.pasajero_id} ${p.correo}`
            .toLowerCase()
            .includes(q)
      ),
    [pasajeros, q]
  );
  const filteredDrv = useMemo(
    () =>
      conductores.filter(
        (c) =>
          !q ||
          `${c.nombre_completo} ${c.telefono_ni} ${c.conductor_id} ${c.ciudad_id} ${c.vehiculos[0]?.placa || ""}`
            .toLowerCase()
            .includes(q)
      ),
    [conductores, q]
  );

  async function handleSubmitPassenger(e: React.FormEvent) {
    e.preventDefault();
    setLastWhatsappUrl("");
    setLastSuccessMsg("");
    const res = await onCreatePassenger({
      telefono_ni: paxPhone,
      nombre: paxNombre,
      apellido: paxApellido,
      password: paxPassword,
      correo: paxCorreo || undefined,
      cedula_numero: paxCedula || undefined,
    });
    if (res) {
      setLastSuccessMsg(
        `Pasajero ${res.pasajero.nombre} ${res.pasajero.apellido} (${res.pasajero.telefono_ni}) creado y sincronizado.`
      );
      setLastWhatsappUrl(res.whatsapp_url);
      setPaxNombre("");
      setPaxApellido("");
      setPaxPhone("+505 ");
      setPaxPassword("");
      setPaxCorreo("");
      setPaxCedula("");
    }
  }

  async function handleSubmitDriver(e: React.FormEvent) {
    e.preventDefault();
    setLastWhatsappUrl("");
    setLastSuccessMsg("");
    const res = await onCreateDriver({
      telefono_ni: drvPhone,
      nombre_completo: drvNombre,
      password: drvPassword,
      ciudad_id: drvCiudad,
      modalidad: drvModalidad,
      cedula_numero: drvCedula || undefined,
      licencia_numero: drvLicencia || undefined,
      aprobar_inmediato: drvApproveNow,
      vehiculo: {
        tipo: drvModalidad === "MOTO" ? "MOTO" : "SEDAN",
        marca: drvMarca || "Honda",
        modelo: drvModelo || (drvModalidad === "MOTO" ? "CB125" : "Sedán"),
        anio: Number(drvAnio) || 2022,
        color: drvColor || "Negro",
        placa: drvPlaca,
      },
    });
    if (res) {
      setLastSuccessMsg(
        `Conductor ${res.conductor.nombre_completo} (${res.conductor.telefono_ni} · Placa ${res.vehiculo.placa}) creado como ${res.conductor.estado_verificacion}.`
      );
      setLastWhatsappUrl(res.whatsapp_url);
      setDrvNombre("");
      setDrvPhone("+505 ");
      setDrvPassword("");
      setDrvCedula("");
      setDrvLicencia("");
      setDrvMarca("");
      setDrvModelo("");
      setDrvColor("");
      setDrvPlaca("GR ");
    }
  }

  async function handleConfirmReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget || newPass.trim().length < 4) return;
    const res = await onResetPassword({
      rol: resetTarget.rol,
      usuario_id: resetTarget.id,
      nueva_password: newPass.trim(),
    });
    if (res) {
      setLastSuccessMsg(`Contraseña restablecida para ${resetTarget.nombre} (${resetTarget.telefono}).`);
      setLastWhatsappUrl(res.whatsapp_url);
      setResetTarget(null);
      setNewPass("");
    }
  }

  return (
    <div className="space-y-6">
      {/* Encabezado + Selector de sub-vista */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold text-white flex items-center gap-2">
            <Users className="h-5 w-5 text-lime-400" />
            Usuarios, Alta Manual y Restablecimiento de Contraseñas
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Registra pasajeros o conductores manualmente (sincronizados al instante en Cloud + Google Sheet) o restablece contraseñas de forma segura.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab("DIRECTORIO")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
              subTab === "DIRECTORIO"
                ? "bg-lime-400 text-slate-950"
                : "bg-slate-950 text-slate-300 border border-slate-800"
            }`}
          >
            Directorio ({pasajeros.length + conductores.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("ALTA_PASAJERO")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
              subTab === "ALTA_PASAJERO"
                ? "bg-emerald-500 text-slate-950"
                : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" /> + Pasajero Manual
          </button>
          <button
            type="button"
            onClick={() => setSubTab("ALTA_CONDUCTOR")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
              subTab === "ALTA_CONDUCTOR"
                ? "bg-sky-400 text-slate-950"
                : "bg-sky-500/15 text-sky-300 border border-sky-500/30"
            }`}
          >
            <Bike className="h-3.5 w-3.5" /> + Conductor Manual
          </button>
        </div>
      </div>

      {/* Banner de éxito + envío directo por WhatsApp */}
      {lastSuccessMsg && (
        <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/40 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{lastSuccessMsg}</span>
          </div>
          {lastWhatsappUrl && (
            <a
              href={lastWhatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5"
            >
              Enviar Credenciales por WhatsApp <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      {/* ================= SUB-TAB 1: DIRECTORIO + RESET CONTRASEÑA ================= */}
      {subTab === "DIRECTORIO" && (
        <div className="space-y-5">
          <div className="relative max-w-md">
            <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, celular, placa o ID..."
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-lime-400"
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Lista de Pasajeros */}
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <div className="text-sm font-bold text-white">
                Pasajeros Registrados ({filteredPax.length})
              </div>
              <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                {filteredPax.map((p) => (
                  <div
                    key={p.pasajero_id}
                    className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {p.nombre} {p.apellido}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {p.telefono_ni} • ★ {p.calificacion_promedio} ({p.total_viajes} viajes)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget({
                          rol: "PASAJERO",
                          id: p.pasajero_id,
                          nombre: `${p.nombre} ${p.apellido}`,
                          telefono: p.telefono_ni,
                        });
                        setNewPass("");
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Nueva Clave
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Lista de Conductores */}
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <div className="text-sm font-bold text-white">
                Conductores Registrados ({filteredDrv.length})
              </div>
              <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                {filteredDrv.map((c) => (
                  <div
                    key={c.conductor_id}
                    className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                        <span>{c.nombre_completo}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                            c.estado_verificacion === "APROBADO"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {c.estado_verificacion}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {c.telefono_ni} • {c.ciudad_id} • {c.modalidad}
                        {c.vehiculos[0]?.placa ? ` • ${c.vehiculos[0].placa}` : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget({
                          rol: "CONDUCTOR",
                          id: c.conductor_id,
                          nombre: c.nombre_completo,
                          telefono: c.telefono_ni,
                        });
                        setNewPass("");
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Nueva Clave
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 2: ALTA MANUAL PASAJERO ================= */}
      {subTab === "ALTA_PASAJERO" && (
        <form
          onSubmit={handleSubmitPassenger}
          className="rounded-3xl bg-slate-900 border border-slate-800 p-6 max-w-xl space-y-4"
        >
          <h3 className="text-sm font-extrabold text-emerald-300">
            + Registrar Pasajero Manualmente
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Nombre *</label>
              <input
                type="text"
                required
                value={paxNombre}
                onChange={(e) => setPaxNombre(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Apellido *</label>
              <input
                type="text"
                required
                value={paxApellido}
                onChange={(e) => setPaxApellido(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Celular (+505) *</label>
              <input
                type="tel"
                required
                value={paxPhone}
                onChange={(e) => setPaxPhone(e.target.value)}
                placeholder="+505 8888-0000"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Contraseña Inicial (mín. 4) *</label>
              <input
                type="text"
                required
                minLength={4}
                value={paxPassword}
                onChange={(e) => setPaxPassword(e.target.value)}
                placeholder="Ej. Granada2026"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Correo (opcional)</label>
              <input
                type="email"
                value={paxCorreo}
                onChange={(e) => setPaxCorreo(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Cédula NI (opcional)</label>
              <input
                type="text"
                value={paxCedula}
                onChange={(e) => setPaxCedula(e.target.value)}
                placeholder="201-010195-0001A"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs cursor-pointer disabled:opacity-50"
          >
            {busy ? "Registrando..." : "Crear Pasajero y Guardar en Cloud + Sheet"}
          </button>
        </form>
      )}

      {/* ================= SUB-TAB 3: ALTA MANUAL CONDUCTOR ================= */}
      {subTab === "ALTA_CONDUCTOR" && (
        <form
          onSubmit={handleSubmitDriver}
          className="rounded-3xl bg-slate-900 border border-slate-800 p-6 max-w-2xl space-y-4"
        >
          <h3 className="text-sm font-extrabold text-sky-300">
            + Registrar Conductor y Vehículo Manualmente
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Nombre Completo *</label>
              <input
                type="text"
                required
                value={drvNombre}
                onChange={(e) => setDrvNombre(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Celular (+505) *</label>
              <input
                type="tel"
                required
                value={drvPhone}
                onChange={(e) => setDrvPhone(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Contraseña Inicial *</label>
              <input
                type="text"
                required
                minLength={4}
                value={drvPassword}
                onChange={(e) => setDrvPassword(e.target.value)}
                placeholder="Ej. Vekto2026"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Ciudad</label>
              <select
                value={drvCiudad}
                onChange={(e) => setDrvCiudad(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              >
                {config.ciudades.map((c) => (
                  <option key={c.ciudad_id} value={c.ciudad_id}>
                    {c.nombre_ciudad}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Modalidad</label>
              <select
                value={drvModalidad}
                onChange={(e) => setDrvModalidad(e.target.value as Driver["modalidad"])}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              >
                <option value="MOTO">Moto</option>
                <option value="CARRO">Carro</option>
                <option value="AMBOS">Ambos</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Cédula NI (opcional)</label>
              <input
                type="text"
                value={drvCedula}
                onChange={(e) => setDrvCedula(e.target.value)}
                placeholder="201-010195-0001A"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Licencia (opcional)</label>
              <input
                type="text"
                value={drvLicencia}
                onChange={(e) => setDrvLicencia(e.target.value)}
                placeholder="LIC-GR-00123"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <input
              type="text"
              placeholder="Marca (Honda)"
              value={drvMarca}
              onChange={(e) => setDrvMarca(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              placeholder="Modelo (CB125)"
              value={drvModelo}
              onChange={(e) => setDrvModelo(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              placeholder="Año"
              value={drvAnio}
              onChange={(e) => setDrvAnio(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              placeholder="Color"
              value={drvColor}
              onChange={(e) => setDrvColor(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              required
              placeholder="Placa (GR 12345)"
              value={drvPlaca}
              onChange={(e) => setDrvPlaca(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-lime-300 cursor-pointer">
            <input
              type="checkbox"
              checked={drvApproveNow}
              onChange={(e) => setDrvApproveNow(e.target.checked)}
              className="accent-lime-400"
            />
            Aprobar inmediatamente (+ Insignia Conductor Fundador · listo para conectarse hoy)
          </label>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-extrabold text-xs cursor-pointer disabled:opacity-50"
          >
            {busy ? "Registrando..." : "Crear Conductor y Guardar en Cloud + Sheet"}
          </button>
        </form>
      )}

      {/* Modal Restablecer Contraseña */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReset}
            className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-extrabold text-white flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-amber-400" />
                Restablecer Contraseña
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="text-xs text-slate-300">
              Usuario: <strong>{resetTarget.nombre}</strong> ({resetTarget.telefono}) ·{" "}
              <span className="text-lime-400 font-bold">{resetTarget.rol}</span>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Nueva Contraseña Temporal (mín. 4 caracteres)
              </label>
              <input
                type="text"
                required
                minLength={4}
                autoFocus
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="Ej. Vekto2026"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer"
            >
              Guardar Nueva Contraseña
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
