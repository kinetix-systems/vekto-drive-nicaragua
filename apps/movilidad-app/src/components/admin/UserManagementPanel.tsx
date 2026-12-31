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
  Pencil,
  Ban,
  ShieldCheck,
  Trash2,
  Bell,
  Send,
} from "lucide-react";
import type { AppConfigBundle, AppNotification, Driver, Passenger, Vehicle } from "@vekto/shared";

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
  onUpdatePassenger: (payload: Partial<Passenger> & { pasajero_id: string }) => Promise<unknown>;
  onUpdateDriverAndVehicle: (
    payload: Partial<Driver> & { conductor_id: string; vehiculo?: Partial<Vehicle> }
  ) => Promise<unknown>;
  onToggleBlockUser: (payload: {
    rol: "PASAJERO" | "CONDUCTOR";
    usuario_id: string;
    bloquear: boolean;
  }) => Promise<unknown>;
  onDeleteUser: (payload: { rol: "PASAJERO" | "CONDUCTOR"; usuario_id: string }) => Promise<unknown>;
  notifications?: AppNotification[];
  onSendNotification?: (payload: {
    destinatario_rol: AppNotification["destinatario_rol"];
    destinatario_id?: string;
    titulo: string;
    mensaje: string;
    tipo: AppNotification["tipo"];
  }) => Promise<unknown>;
}

export function UserManagementPanel({
  config,
  pasajeros,
  conductores,
  busy,
  onCreatePassenger,
  onCreateDriver,
  onResetPassword,
  onUpdatePassenger,
  onUpdateDriverAndVehicle,
  onToggleBlockUser,
  onDeleteUser,
  notifications = [],
  onSendNotification,
}: UserManagementPanelProps) {
  const [subTab, setSubTab] = useState<
    "DIRECTORIO" | "ALTA_PASAJERO" | "ALTA_CONDUCTOR" | "NOTIFICACIONES"
  >("DIRECTORIO");
  const [notifRol, setNotifRol] = useState<AppNotification["destinatario_rol"]>("TODOS");
  const [notifUserId, setNotifUserId] = useState("");
  const [notifTipo, setNotifTipo] = useState<AppNotification["tipo"]>("INFO");
  const [notifTitulo, setNotifTitulo] = useState("");
  const [notifMensaje, setNotifMensaje] = useState("");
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

  // Modal eliminar con confirmación segura
  const [deleteTarget, setDeleteTarget] = useState<{
    rol: "PASAJERO" | "CONDUCTOR";
    id: string;
    nombre: string;
    telefono: string;
  } | null>(null);

  // Modal editar Pasajero
  const [editPax, setEditPax] = useState<{
    pasajero_id: string;
    nombre: string;
    apellido: string;
    telefono_ni: string;
    correo: string;
    cedula_numero: string;
    estado: Passenger["estado"];
  } | null>(null);

  // Modal editar Conductor + Vehículo
  const [editDrv, setEditDrv] = useState<{
    conductor_id: string;
    nombre_completo: string;
    telefono_ni: string;
    correo: string;
    ciudad_id: string;
    modalidad: Driver["modalidad"];
    cedula_numero: string;
    licencia_numero: string;
    licencia_categoria: string;
    licencia_vencimiento: string;
    record_vencimiento: string;
    estado_verificacion: Driver["estado_verificacion"];
    saldo_billetera_nio: number;
    veh_tipo: Vehicle["tipo"];
    veh_marca: string;
    veh_modelo: string;
    veh_anio: number;
    veh_color: string;
    veh_placa: string;
    veh_capacidad: number;
    veh_ac: boolean;
    veh_casco: boolean;
    veh_soa_vencimiento: string;
  } | null>(null);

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

  async function handleSaveEditPassenger(e: React.FormEvent) {
    e.preventDefault();
    if (!editPax) return;
    const res = await onUpdatePassenger(editPax);
    if (res) {
      setEditPax(null);
    }
  }

  async function handleSaveEditDriver(e: React.FormEvent) {
    e.preventDefault();
    if (!editDrv) return;
    const res = await onUpdateDriverAndVehicle({
      conductor_id: editDrv.conductor_id,
      nombre_completo: editDrv.nombre_completo,
      telefono_ni: editDrv.telefono_ni,
      correo: editDrv.correo,
      ciudad_id: editDrv.ciudad_id,
      modalidad: editDrv.modalidad,
      cedula_numero: editDrv.cedula_numero,
      licencia_numero: editDrv.licencia_numero,
      licencia_categoria: editDrv.licencia_categoria,
      licencia_vencimiento: editDrv.licencia_vencimiento,
      record_vencimiento: editDrv.record_vencimiento,
      estado_verificacion: editDrv.estado_verificacion,
      saldo_billetera_nio: Number(editDrv.saldo_billetera_nio),
      vehiculo: {
        tipo: editDrv.veh_tipo,
        marca: editDrv.veh_marca,
        modelo: editDrv.veh_modelo,
        anio: Number(editDrv.veh_anio),
        color: editDrv.veh_color,
        placa: editDrv.veh_placa,
        capacidad: Number(editDrv.veh_capacidad),
        aire_acondicionado: editDrv.veh_ac,
        casco_extra: editDrv.veh_casco,
        soa_vencimiento: editDrv.veh_soa_vencimiento,
      },
    });
    if (res) {
      setEditDrv(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Encabezado + Selector de sub-vista */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold text-white flex items-center gap-2">
            <Users className="h-5 w-5 text-lime-400" />
            Usuarios, Perfiles, Vehículos y Control Total
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Edita perfiles y vehículos, bloquea/desbloquea, elimina cuentas, restablece contraseñas o crea altas manuales (sincronizado con Cloud + Google Sheet).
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
          {onSendNotification && (
            <button
              type="button"
              onClick={() => setSubTab("NOTIFICACIONES")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                subTab === "NOTIFICACIONES"
                  ? "bg-amber-400 text-slate-950"
                  : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
              }`}
            >
              <Bell className="h-3.5 w-3.5" /> Enviar Notificación ({notifications.length})
            </button>
          )}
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

      {/* ================= SUB-TAB 1: DIRECTORIO COMPLETO ================= */}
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
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {filteredPax.map((p) => {
                  const isBlocked = p.estado !== "ACTIVO";
                  return (
                    <div
                      key={p.pasajero_id}
                      className={`p-3.5 rounded-2xl border space-y-2.5 ${
                        isBlocked
                          ? "bg-red-950/20 border-red-500/30"
                          : "bg-slate-950/80 border-slate-800"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                            <span>
                              {p.nombre} {p.apellido}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                                isBlocked
                                  ? "bg-red-500/20 text-red-300"
                                  : "bg-emerald-500/20 text-emerald-300"
                              }`}
                            >
                              {p.estado}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {p.telefono_ni} • ★ {p.calificacion_promedio} ({p.total_viajes} viajes)
                            {p.correo ? ` • ${p.correo}` : ""}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setEditPax({
                              pasajero_id: p.pasajero_id,
                              nombre: p.nombre,
                              apellido: p.apellido,
                              telefono_ni: p.telefono_ni,
                              correo: p.correo || "",
                              cedula_numero: p.cedula_numero || "",
                              estado: p.estado,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" /> Editar
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setResetTarget({
                              rol: "PASAJERO",
                              id: p.pasajero_id,
                              nombre: `${p.nombre} ${p.apellido}`,
                              telefono: p.telefono_ni,
                            });
                            setNewPass("");
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <KeyRound className="h-3 w-3" /> Clave
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            onToggleBlockUser({
                              rol: "PASAJERO",
                              usuario_id: p.pasajero_id,
                              bloquear: !isBlocked,
                            })
                          }
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                            isBlocked
                              ? "bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-300"
                              : "bg-orange-500/15 hover:bg-orange-500/25 border-orange-500/35 text-orange-300"
                          }`}
                        >
                          {isBlocked ? (
                            <>
                              <ShieldCheck className="h-3 w-3" /> Activar
                            </>
                          ) : (
                            <>
                              <Ban className="h-3 w-3" /> Bloquear
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setDeleteTarget({
                              rol: "PASAJERO",
                              id: p.pasajero_id,
                              nombre: `${p.nombre} ${p.apellido}`,
                              telefono: p.telefono_ni,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer ml-auto"
                        >
                          <Trash2 className="h-3 w-3" /> Eliminar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Lista de Conductores */}
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <div className="text-sm font-bold text-white">
                Conductores y Vehículos ({filteredDrv.length})
              </div>
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {filteredDrv.map((c) => {
                  const v = c.vehiculos[0];
                  const isBlocked = c.estado_verificacion === "SUSPENDIDO" || c.estado_verificacion === "RECHAZADO";
                  return (
                    <div
                      key={c.conductor_id}
                      className={`p-3.5 rounded-2xl border space-y-2.5 ${
                        isBlocked
                          ? "bg-red-950/20 border-red-500/30"
                          : "bg-slate-950/80 border-slate-800"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate flex items-center gap-1.5 flex-wrap">
                            <span>{c.nombre_completo}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                                c.estado_verificacion === "APROBADO"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : isBlocked
                                  ? "bg-red-500/20 text-red-300"
                                  : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {c.estado_verificacion}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {c.telefono_ni} • {c.ciudad_id} • {c.modalidad} • Saldo C${c.saldo_billetera_nio}
                          </div>
                          {v && (
                            <div className="text-[11px] text-slate-300 truncate mt-0.5">
                              🚘 {v.marca} {v.modelo} {v.anio} ({v.color}) • Placa{" "}
                              <strong className="font-mono text-lime-300">{v.placa}</strong>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setEditDrv({
                              conductor_id: c.conductor_id,
                              nombre_completo: c.nombre_completo,
                              telefono_ni: c.telefono_ni,
                              correo: c.correo || "",
                              ciudad_id: c.ciudad_id,
                              modalidad: c.modalidad,
                              cedula_numero: c.cedula_numero || "",
                              licencia_numero: c.licencia_numero || "",
                              licencia_categoria: c.licencia_categoria || "",
                              licencia_vencimiento: c.licencia_vencimiento || "",
                              record_vencimiento: c.record_vencimiento || "",
                              estado_verificacion: c.estado_verificacion,
                              saldo_billetera_nio: c.saldo_billetera_nio,
                              veh_tipo: v?.tipo || "MOTO",
                              veh_marca: v?.marca || "",
                              veh_modelo: v?.modelo || "",
                              veh_anio: v?.anio || 2022,
                              veh_color: v?.color || "",
                              veh_placa: v?.placa || "",
                              veh_capacidad: v?.capacidad || 1,
                              veh_ac: Boolean(v?.aire_acondicionado),
                              veh_casco: Boolean(v?.casco_extra),
                              veh_soa_vencimiento: v?.soa_vencimiento || "",
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" /> Editar Perfil/Vehículo
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setResetTarget({
                              rol: "CONDUCTOR",
                              id: c.conductor_id,
                              nombre: c.nombre_completo,
                              telefono: c.telefono_ni,
                            });
                            setNewPass("");
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <KeyRound className="h-3 w-3" /> Clave
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            onToggleBlockUser({
                              rol: "CONDUCTOR",
                              usuario_id: c.conductor_id,
                              bloquear: !isBlocked,
                            })
                          }
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                            isBlocked
                              ? "bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-300"
                              : "bg-orange-500/15 hover:bg-orange-500/25 border-orange-500/35 text-orange-300"
                          }`}
                        >
                          {isBlocked ? (
                            <>
                              <ShieldCheck className="h-3 w-3" /> Activar
                            </>
                          ) : (
                            <>
                              <Ban className="h-3 w-3" /> Bloquear
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setDeleteTarget({
                              rol: "CONDUCTOR",
                              id: c.conductor_id,
                              nombre: c.nombre_completo,
                              telefono: c.telefono_ni,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer ml-auto"
                        >
                          <Trash2 className="h-3 w-3" /> Eliminar
                        </button>
                      </div>
                    </div>
                  );
                })}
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

      {/* ================= SUB-TAB 4: ENVIAR NOTIFICACIONES ================= */}
      {subTab === "NOTIFICACIONES" && onSendNotification && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!notifTitulo.trim() || !notifMensaje.trim()) return;
              const res = await onSendNotification({
                destinatario_rol: notifRol,
                destinatario_id: notifRol === "USUARIO" ? notifUserId : undefined,
                titulo: notifTitulo.trim(),
                mensaje: notifMensaje.trim(),
                tipo: notifTipo,
              });
              if (res) {
                setLastSuccessMsg(`Notificación enviada a ${notifRol}.`);
                setLastWhatsappUrl("");
                setNotifTitulo("");
                setNotifMensaje("");
              }
            }}
            className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-4"
          >
            <div className="text-sm font-extrabold text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-amber-400" />
              Enviar Notificación Directa a la App
            </div>
            <p className="text-xs text-slate-400">
              Aparecerá al instante en la pestaña <strong>Avisos</strong> de conductores y en la campanita de pasajeros.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Destinatarios</label>
                <select
                  value={notifRol}
                  onChange={(e) => setNotifRol(e.target.value as AppNotification["destinatario_rol"])}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
                >
                  <option value="TODOS">Todos (Conductores + Pasajeros)</option>
                  <option value="CONDUCTORES">Solo Conductores</option>
                  <option value="PASAJEROS">Solo Pasajeros</option>
                  <option value="USUARIO">Un Usuario Específico</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Categoría</label>
                <select
                  value={notifTipo}
                  onChange={(e) => setNotifTipo(e.target.value as AppNotification["tipo"])}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
                >
                  <option value="INFO">Información</option>
                  <option value="PROMO">Promoción / 30 días 0%</option>
                  <option value="DOCUMENTO">Recordatorio Documentos</option>
                  <option value="ALERTA">Alerta Operativa</option>
                </select>
              </div>
            </div>

            {notifRol === "USUARIO" && (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Seleccionar Usuario</label>
                <select
                  required
                  value={notifUserId}
                  onChange={(e) => setNotifUserId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
                >
                  <option value="">-- Elegir conductor o pasajero --</option>
                  <optgroup label="Conductores">
                    {conductores.map((c) => (
                      <option key={c.conductor_id} value={c.conductor_id}>
                        [Conductor] {c.nombre_completo} ({c.telefono_ni})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Pasajeros">
                    {pasajeros.map((p) => (
                      <option key={p.pasajero_id} value={p.pasajero_id}>
                        [Pasajero] {p.nombre} {p.apellido} ({p.telefono_ni})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Título del Aviso *</label>
              <input
                type="text"
                required
                value={notifTitulo}
                onChange={(e) => setNotifTitulo(e.target.value)}
                placeholder="Ej. 🎉 30 días gratis en Granada / Recordatorio Récord"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Mensaje *</label>
              <textarea
                rows={4}
                required
                value={notifMensaje}
                onChange={(e) => setNotifMensaje(e.target.value)}
                placeholder="Escribe el comunicado claro para tus usuarios..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {busy ? "Enviando..." : "Enviar Notificación Ahora"}
            </button>
          </form>

          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <div className="text-sm font-extrabold text-white">
              Historial de Notificaciones Enviadas ({notifications.length})
            </div>
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
              {notifications.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-8">
                  Aún no hay notificaciones registradas.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.notificacion_id}
                    className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{n.titulo}</span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-500/15 text-amber-300">
                        {n.destinatario_rol}
                        {n.destinatario_id ? ` · ${n.destinatario_id}` : ""}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{n.mensaje}</p>
                    <div className="text-[10px] text-slate-500 flex items-center justify-between pt-1">
                      <span>Por: {n.creado_por}</span>
                      <span>
                        {n.tipo} • {new Date(n.creado_en).toLocaleString("es-NI")}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL EDITAR PASAJERO ================= */}
      {editPax && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditPassenger}
            className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700 p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-extrabold text-white flex items-center gap-2">
                <Pencil className="h-4 w-4 text-sky-400" /> Editar Perfil de Pasajero
              </div>
              <button
                type="button"
                onClick={() => setEditPax(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Nombre</label>
                <input
                  type="text"
                  required
                  value={editPax.nombre}
                  onChange={(e) => setEditPax({ ...editPax, nombre: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Apellido</label>
                <input
                  type="text"
                  required
                  value={editPax.apellido}
                  onChange={(e) => setEditPax({ ...editPax, apellido: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Celular</label>
                <input
                  type="tel"
                  required
                  value={editPax.telefono_ni}
                  onChange={(e) => setEditPax({ ...editPax, telefono_ni: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Estado</label>
                <select
                  value={editPax.estado}
                  onChange={(e) =>
                    setEditPax({ ...editPax, estado: e.target.value as Passenger["estado"] })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="ACTIVO">ACTIVO</option>
                  <option value="SUSPENDIDO">SUSPENDIDO</option>
                  <option value="BLOQUEADO">BLOQUEADO</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Correo</label>
                <input
                  type="email"
                  value={editPax.correo}
                  onChange={(e) => setEditPax({ ...editPax, correo: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Cédula NI</label>
                <input
                  type="text"
                  value={editPax.cedula_numero}
                  onChange={(e) => setEditPax({ ...editPax, cedula_numero: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-xs cursor-pointer"
            >
              Guardar Cambios del Pasajero
            </button>
          </form>
        </div>
      )}

      {/* ================= MODAL EDITAR CONDUCTOR + VEHÍCULO ================= */}
      {editDrv && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveEditDriver}
            className="w-full max-w-2xl rounded-3xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl my-auto"
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-extrabold text-white flex items-center gap-2">
                <Pencil className="h-4 w-4 text-lime-400" /> Editar Perfil de Conductor y Vehículo
              </div>
              <button
                type="button"
                onClick={() => setEditDrv(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="text-[11px] font-bold uppercase text-lime-400">Datos del Conductor</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Nombre Completo</label>
                <input
                  type="text"
                  required
                  value={editDrv.nombre_completo}
                  onChange={(e) => setEditDrv({ ...editDrv, nombre_completo: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Celular</label>
                <input
                  type="tel"
                  required
                  value={editDrv.telefono_ni}
                  onChange={(e) => setEditDrv({ ...editDrv, telefono_ni: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Correo</label>
                <input
                  type="email"
                  value={editDrv.correo}
                  onChange={(e) => setEditDrv({ ...editDrv, correo: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Ciudad</label>
                <select
                  value={editDrv.ciudad_id}
                  onChange={(e) => setEditDrv({ ...editDrv, ciudad_id: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white"
                >
                  {config.ciudades.map((c) => (
                    <option key={c.ciudad_id} value={c.ciudad_id}>
                      {c.nombre_ciudad}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Modalidad</label>
                <select
                  value={editDrv.modalidad}
                  onChange={(e) =>
                    setEditDrv({ ...editDrv, modalidad: e.target.value as Driver["modalidad"] })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white"
                >
                  <option value="MOTO">MOTO</option>
                  <option value="CARRO">CARRO</option>
                  <option value="AMBOS">AMBOS</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Estado</label>
                <select
                  value={editDrv.estado_verificacion}
                  onChange={(e) =>
                    setEditDrv({
                      ...editDrv,
                      estado_verificacion: e.target.value as Driver["estado_verificacion"],
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white"
                >
                  <option value="APROBADO">APROBADO</option>
                  <option value="EN_REVISION">EN_REVISION</option>
                  <option value="CORRECCION_REQUERIDA">CORRECCION_REQUERIDA</option>
                  <option value="SUSPENDIDO">SUSPENDIDO</option>
                  <option value="RECHAZADO">RECHAZADO</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Saldo Billetera (C$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={editDrv.saldo_billetera_nio}
                  onChange={(e) =>
                    setEditDrv({ ...editDrv, saldo_billetera_nio: Number(e.target.value) })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Cédula NI</label>
                <input
                  type="text"
                  value={editDrv.cedula_numero}
                  onChange={(e) => setEditDrv({ ...editDrv, cedula_numero: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Licencia #</label>
                <input
                  type="text"
                  value={editDrv.licencia_numero}
                  onChange={(e) => setEditDrv({ ...editDrv, licencia_numero: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Venc. Licencia</label>
                <input
                  type="date"
                  value={editDrv.licencia_vencimiento}
                  onChange={(e) => setEditDrv({ ...editDrv, licencia_vencimiento: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="text-[11px] font-bold uppercase text-sky-400 pt-2 border-t border-slate-800">
              Datos del Vehículo
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Tipo</label>
                <select
                  value={editDrv.veh_tipo}
                  onChange={(e) =>
                    setEditDrv({ ...editDrv, veh_tipo: e.target.value as Vehicle["tipo"] })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white"
                >
                  <option value="MOTO">MOTO</option>
                  <option value="SEDAN">SEDAN</option>
                  <option value="HATCHBACK">HATCHBACK</option>
                  <option value="SUV">SUV</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Marca</label>
                <input
                  type="text"
                  value={editDrv.veh_marca}
                  onChange={(e) => setEditDrv({ ...editDrv, veh_marca: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Modelo</label>
                <input
                  type="text"
                  value={editDrv.veh_modelo}
                  onChange={(e) => setEditDrv({ ...editDrv, veh_modelo: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Placa</label>
                <input
                  type="text"
                  value={editDrv.veh_placa}
                  onChange={(e) => setEditDrv({ ...editDrv, veh_placa: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-center">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Año</label>
                <input
                  type="number"
                  value={editDrv.veh_anio}
                  onChange={(e) => setEditDrv({ ...editDrv, veh_anio: Number(e.target.value) })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Color</label>
                <input
                  type="text"
                  value={editDrv.veh_color}
                  onChange={(e) => setEditDrv({ ...editDrv, veh_color: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Venc. SOA</label>
                <input
                  type="date"
                  value={editDrv.veh_soa_vencimiento}
                  onChange={(e) => setEditDrv({ ...editDrv, veh_soa_vencimiento: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="flex flex-col gap-1 text-[11px] text-slate-300 pt-3">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editDrv.veh_ac}
                    onChange={(e) => setEditDrv({ ...editDrv, veh_ac: e.target.checked })}
                  />
                  Aire A/C
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editDrv.veh_casco}
                    onChange={(e) => setEditDrv({ ...editDrv, veh_casco: e.target.checked })}
                  />
                  Casco Extra
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-extrabold text-xs cursor-pointer"
            >
              Guardar Perfil y Vehículo
            </button>
          </form>
        </div>
      )}

      {/* ================= MODAL RESTABLECER CONTRASEÑA ================= */}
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

      {/* ================= MODAL CONFIRMAR ELIMINACIÓN ================= */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-red-500/50 p-5 space-y-4 shadow-2xl">
            <div className="text-sm font-extrabold text-red-300 flex items-center gap-2">
              <Trash2 className="h-4 w-4 text-red-400" /> Confirmar Eliminación
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              ¿Seguro que deseas eliminar permanentemente a{" "}
              <strong>{deleteTarget.nombre}</strong> ({deleteTarget.telefono})? Esta acción se registrará en auditoría y se sincronizará con Google Sheets.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="py-2.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await onDeleteUser({ rol: deleteTarget.rol, usuario_id: deleteTarget.id });
                  setDeleteTarget(null);
                }}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
              >
                Sí, Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
