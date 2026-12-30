"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Car,
  Camera,
  CheckCircle2,
  ShieldCheck,
  AlertCircle,
  Sparkles,
  FileCheck,
} from "lucide-react";
import type {
  AppConfigBundle,
  Driver,
  DriverModality,
  NavAppPreference,
  Vehicle,
  VehicleType,
} from "@vekto/shared";
import {
  compressImageFileToBase64,
  getVektoRepository,
  isAdult18Plus,
  isValidNicaraguaCedula,
  isValidNicaraguaPhone,
  isValidNicaraguaPlate,
} from "@vekto/shared";

interface DriverOnboardingWizardProps {
  config: AppConfigBundle;
  onBack: () => void;
  onCompleted: (token: string, driver: Driver, vehicle: Vehicle) => void;
}

interface UploadFieldProps {
  label: string;
  hint: string;
  value: string;
  onChange: (dataUrl: string) => void;
  required?: boolean;
}

function PhotoUploadCard({ label, hint, value, onChange, required = true }: UploadFieldProps) {
  const [compressing, setCompressing] = useState(false);

  async function handlePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    try {
      const b64 = await compressImageFileToBase64(file, 1200, 760);
      onChange(b64);
    } finally {
      setCompressing(false);
    }
  }

  return (
    <div
      className={`rounded-2xl border p-3 space-y-2 ${
        value ? "border-emerald-500/50 bg-emerald-500/5" : "border-white/10 bg-black/25"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            {value && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
            {label} {required && <span className="text-lime-400">*</span>}
          </div>
          <div className="text-[10px] opacity-70 leading-snug mt-0.5">{hint}</div>
        </div>
      </div>

      {value && (
        <img
          src={value}
          alt={label}
          className="h-24 w-full object-cover rounded-xl border border-white/10"
        />
      )}

      <div className="flex items-center gap-2">
        <label className="flex-1 min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
          <Camera className="h-3.5 w-3.5 text-lime-400" />
          {compressing ? "Comprimiendo..." : value ? "Cambiar foto" : "Tomar / Subir foto"}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handlePick}
          />
        </label>
        {!value && (
          <button
            type="button"
            onClick={() =>
              onChange(
                `https://placehold.co/640x420/0f172a/a3e635?text=${encodeURIComponent(label)}`
              )
            }
            className="px-2.5 min-h-[42px] rounded-xl bg-slate-800 text-[10px] font-bold text-slate-300 cursor-pointer"
            title="Cargar foto de prueba piloto"
          >
            Demo
          </button>
        )}
      </div>
    </div>
  );
}

export function DriverOnboardingWizard({
  config,
  onBack,
  onCompleted,
}: DriverOnboardingWizardProps) {
  const repo = getVektoRepository();
  const g = config.global;
  const activeCities = config.ciudades.filter((c) => c.activa);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Paso 1: Datos Personales
  const [modalidad, setModalidad] = useState<DriverModality>("MOTO");
  const [ciudadId, setCiudadId] = useState(activeCities[0]?.ciudad_id || "ESTELI");
  const [nombreCompleto, setNombreCompleto] = useState("");
  const [fechaNacimiento, setFechaNacimiento] = useState("1995-05-15");
  const [telefonoNi, setTelefonoNi] = useState("+505 ");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("123456");
  const [navPref, setNavPref] = useState<NavAppPreference>("WAZE");
  const [fotoPerfil, setFotoPerfil] = useState("");

  // Paso 2: Cédula + Selfie + Récord Policía
  const [cedulaNumero, setCedulaNumero] = useState("");
  const [cedulaFrente, setCedulaFrente] = useState("");
  const [cedulaReverso, setCedulaReverso] = useState("");
  const [selfieCedula, setSelfieCedula] = useState("");
  const [recordPolicia, setRecordPolicia] = useState("");
  const [recordVencimiento, setRecordVencimiento] = useState("2027-06-30");

  // Paso 3: Licencia Vigente
  const [licenciaNumero, setLicenciaNumero] = useState("");
  const [licenciaCategoria, setLicenciaCategoria] = useState("Cat. 1 y 2 (Moto)");
  const [licenciaVencimiento, setLicenciaVencimiento] = useState("2028-06-30");
  const [licenciaFrente, setLicenciaFrente] = useState("");
  const [licenciaReverso, setLicenciaReverso] = useState("");

  // Paso 4: Vehículo + SOA Ley 431 + 4 Fotos
  const [vehTipo, setVehTipo] = useState<VehicleType>("MOTO");
  const [marca, setMarca] = useState("");
  const [modelo, setModelo] = useState("");
  const [anio, setAnio] = useState(2023);
  const [color, setColor] = useState("");
  const [placa, setPlaca] = useState("");
  const [capacidad, setCapacidad] = useState(1);
  const [aireAcondicionado, setAireAcondicionado] = useState(false);
  const [cascoExtra, setCascoExtra] = useState(true);
  const [circulacionUrl, setCirculacionUrl] = useState("");
  const [soaUrl, setSoaUrl] = useState("");
  const [soaVencimiento, setSoaVencimiento] = useState("2027-08-30");
  const [inspeccionUrl, setInspeccionUrl] = useState("");
  const [fotoFrontal, setFotoFrontal] = useState("");
  const [fotoTrasera, setFotoTrasera] = useState("");
  const [fotoLateral, setFotoLateral] = useState("");
  const [fotoInteriorCasco, setFotoInteriorCasco] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(true);

  function fillQuickDemoDriver() {
    const rand = Math.floor(1000 + Math.random() * 8999);
    setModalidad("MOTO");
    setCiudadId(activeCities[0]?.ciudad_id || "ESTELI");
    setNombreCompleto(`Lester Josué Morales`);
    setFechaNacimiento("1995-03-14");
    setTelefonoNi(`+505 88${String(rand).slice(0, 2)}-${rand}`);
    setCorreo("lester.morales@correo.ni");
    setFotoPerfil("https://placehold.co/400x400/0f172a/a3e635?text=Selfie+Perfil");
    setCedulaNumero("161-140395-0007N");
    setCedulaFrente("https://placehold.co/640x420/0f172a/a3e635?text=Cedula+Frente");
    setCedulaReverso("https://placehold.co/640x420/0f172a/a3e635?text=Cedula+Reverso");
    setSelfieCedula("https://placehold.co/640x420/0f172a/a3e635?text=Selfie+con+Cedula");
    setRecordPolicia("https://placehold.co/640x420/0f172a/a3e635?text=Record+Policia");
    setLicenciaNumero(`LIC-ES-${rand}`);
    setLicenciaCategoria("Cat. 1 y 2 (Moto)");
    setLicenciaFrente("https://placehold.co/640x420/0f172a/a3e635?text=Licencia+Frente");
    setLicenciaReverso("https://placehold.co/640x420/0f172a/a3e635?text=Licencia+Reverso");
    setVehTipo("MOTO");
    setMarca("Bajaj");
    setModelo("Boxer 150");
    setAnio(2024);
    setColor("Negro");
    setPlaca(`ES ${rand}2`);
    setCapacidad(1);
    setCascoExtra(true);
    setCirculacionUrl("https://placehold.co/640x420/0f172a/a3e635?text=Circulacion");
    setSoaUrl("https://placehold.co/640x420/0f172a/a3e635?text=SOA+Ley+431");
    setFotoFrontal("https://placehold.co/640x420/0f172a/a3e635?text=Frontal+con+Placa");
    setFotoTrasera("https://placehold.co/640x420/0f172a/a3e635?text=Trasera+con+Placa");
    setFotoLateral("https://placehold.co/640x420/0f172a/a3e635?text=Lateral+Moto");
    setFotoInteriorCasco("https://placehold.co/640x420/0f172a/a3e635?text=Casco+Extra");
    setError("");
  }

  function validateStep(current: number): boolean {
    setError("");
    if (current === 1) {
      if (!nombreCompleto.trim()) {
        setError("Ingresa tu nombre completo tal como aparece en tu Cédula.");
        return false;
      }
      if (!isAdult18Plus(fechaNacimiento)) {
        setError("Debes ser mayor de 18 años para conducir en Nicaragua.");
        return false;
      }
      if (!isValidNicaraguaPhone(telefonoNi)) {
        setError("Ingresa un teléfono válido de Nicaragua (+505 XXXX-XXXX).");
        return false;
      }
      if (!fotoPerfil) {
        setError("Sube tu selfie de perfil (puedes tocar 'Demo' para pruebas).");
        return false;
      }
    }
    if (current === 2) {
      if (!isValidNicaraguaCedula(cedulaNumero)) {
        setError("Cédula inválida. Formato exacto: XXX-XXXXXX-XXXXL (ej. 161-140395-0007N).");
        return false;
      }
      if (!cedulaFrente || !cedulaReverso || !selfieCedula || !recordPolicia) {
        setError("Debes subir Cédula (frente y reverso), Selfie con Cédula y Récord de Policía.");
        return false;
      }
    }
    if (current === 3) {
      if (!licenciaNumero.trim() || !licenciaFrente || !licenciaReverso) {
        setError("Completa número de licencia y fotos frente/reverso.");
        return false;
      }
    }
    if (current === 4) {
      if (!marca.trim() || !modelo.trim() || !color.trim()) {
        setError("Ingresa marca, modelo y color del vehículo.");
        return false;
      }
      if (!isValidNicaraguaPlate(placa)) {
        setError("Placa nicaragüense inválida (ej. ES 48219, MT 39104, M 345120).");
        return false;
      }
      const maxAge = g.antiguedad_max_vehiculo_anios || 15;
      if (new Date().getFullYear() - anio > maxAge) {
        setError(`El año del vehículo no puede superar ${maxAge} años de antigüedad.`);
        return false;
      }
      if (
        !circulacionUrl ||
        !soaUrl ||
        !fotoFrontal ||
        !fotoTrasera ||
        !fotoLateral ||
        !fotoInteriorCasco
      ) {
        setError(
          "Debes subir Tarjeta de Circulación, Seguro SOA (Ley 431) y las 4 fotos obligatorias del vehículo."
        );
        return false;
      }
      if (!acceptTerms) {
        setError("Debes aceptar los Términos y Condiciones.");
        return false;
      }
    }
    return true;
  }

  async function handleSubmitApplication() {
    if (!validateStep(4)) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await repo.submitDriverApplication({
        telefono_ni: telefonoNi,
        password,
        nombre_completo: nombreCompleto,
        fecha_nacimiento: fechaNacimiento,
        correo,
        ciudad_id: ciudadId,
        modalidad,
        app_navegacion_preferida: navPref,
        foto_perfil_url: fotoPerfil,
        cedula_numero: cedulaNumero,
        cedula_frente_url: cedulaFrente,
        cedula_reverso_url: cedulaReverso,
        selfie_cedula_url: selfieCedula,
        record_policia_url: recordPolicia,
        record_vencimiento: recordVencimiento,
        licencia_numero: licenciaNumero,
        licencia_categoria: licenciaCategoria,
        licencia_vencimiento: licenciaVencimiento,
        licencia_frente_url: licenciaFrente,
        licencia_reverso_url: licenciaReverso,
        vehiculo: {
          tipo: vehTipo,
          marca,
          modelo,
          anio,
          color,
          placa,
          capacidad,
          aire_acondicionado: aireAcondicionado,
          casco_extra: cascoExtra,
          circulacion_url: circulacionUrl,
          soa_url: soaUrl,
          soa_vencimiento: soaVencimiento,
          inspeccion_mecanica_url: inspeccionUrl,
          foto_frontal_url: fotoFrontal,
          foto_trasera_url: fotoTrasera,
          foto_lateral_url: fotoLateral,
          foto_interior_o_casco_url: fotoInteriorCasco,
        },
      });
      onCompleted(res.token, res.conductor, res.vehiculo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error enviando solicitud");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="min-h-screen p-4 pb-10"
      style={{ backgroundColor: g.color_fondo, color: "#F8FAFC" }}
    >
      <div className="max-w-lg mx-auto space-y-4">
        {/* Header Wizard */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" /> Volver
          </button>
          <button
            type="button"
            onClick={fillQuickDemoDriver}
            className="min-h-[44px] px-3 rounded-xl bg-lime-400/15 border border-lime-400/35 text-lime-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" /> Autocompletar Demo NI
          </button>
        </div>

        {/* Banner 0% Comisión + SLA 48h */}
        <div
          className="rounded-2xl p-4 space-y-1"
          style={{ backgroundColor: g.color_primario, color: "#090D16" }}
        >
          <div className="text-xs font-black uppercase">
            🚀 Registro Conductor inDrive Nicaragua — 0% Comisión Lanzamiento
          </div>
          <div className="text-[11px] font-semibold">
            Verificamos tu expediente en menos de {g.sla_verificacion_horas} horas y ganas insignia de Conductor Fundador.
          </div>
        </div>

        {/* Indicador de pasos */}
        <div className="grid grid-cols-4 gap-1.5">
          {[
            { n: 1, label: "Perfil" },
            { n: 2, label: "Cédula/Policía" },
            { n: 3, label: "Licencia" },
            { n: 4, label: "Vehículo/SOA" },
          ].map((s) => (
            <div
              key={s.n}
              className={`rounded-xl py-2 px-2 text-center border text-[10px] font-extrabold ${
                step === s.n
                  ? "bg-lime-400 text-slate-950 border-lime-400"
                  : step > s.n
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                  : "bg-slate-900 text-slate-500 border-slate-800"
              }`}
            >
              {s.n}. {s.label}
            </div>
          ))}
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Contenedor de pasos */}
        <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-4">
          {step === 1 && (
            <>
              <h2 className="text-base font-extrabold text-white">1. Datos Personales y Modalidad</h2>
              <div className="grid grid-cols-3 gap-2">
                {(["MOTO", "CARRO", "AMBOS"] as DriverModality[]).map((mod) => (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => {
                      setModalidad(mod);
                      if (mod === "MOTO") {
                        setVehTipo("MOTO");
                        setLicenciaCategoria("Cat. 1 y 2 (Moto)");
                        setCapacidad(1);
                      } else if (mod === "CARRO") {
                        setVehTipo("SEDAN");
                        setLicenciaCategoria("Cat. 3 y 4 (Carro)");
                        setCapacidad(4);
                      } else {
                        setLicenciaCategoria("Cat. 2 y 3 (Moto y Carro)");
                      }
                    }}
                    className={`min-h-[52px] rounded-2xl border text-xs font-extrabold flex flex-col items-center justify-center gap-1 cursor-pointer ${
                      modalidad === mod
                        ? "bg-lime-400 text-slate-950 border-lime-400"
                        : "bg-slate-950 text-slate-300 border-slate-800"
                    }`}
                  >
                    {mod === "CARRO" ? <Car className="h-4 w-4" /> : <Bike className="h-4 w-4" />}
                    {mod}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Ciudad de Operación (Nicaragua)</label>
                <select
                  value={ciudadId}
                  onChange={(e) => setCiudadId(e.target.value)}
                  className="w-full min-h-[48px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-sm text-white"
                >
                  {activeCities.map((c) => (
                    <option key={c.ciudad_id} value={c.ciudad_id}>
                      {c.nombre_ciudad} (Moto C${c.precio_km_moto_nio}/km • Carro C${c.precio_km_carro_nio}/km)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Nombre Completo *</label>
                <input
                  type="text"
                  value={nombreCompleto}
                  onChange={(e) => setNombreCompleto(e.target.value)}
                  placeholder="Tal como aparece en tu Cédula"
                  className="w-full min-h-[48px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Fecha Nacimiento (≥18) *</label>
                  <input
                    type="date"
                    value={fechaNacimiento}
                    onChange={(e) => setFechaNacimiento(e.target.value)}
                    className="w-full min-h-[48px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Teléfono +505 *</label>
                  <input
                    type="tel"
                    value={telefonoNi}
                    onChange={(e) => setTelefonoNi(e.target.value)}
                    placeholder="+505 8888-0000"
                    className="w-full min-h-[48px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Navegador Favorito</label>
                  <select
                    value={navPref}
                    onChange={(e) => setNavPref(e.target.value as NavAppPreference)}
                    className="w-full min-h-[48px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
                  >
                    <option value="WAZE">Waze (Recomendado)</option>
                    <option value="GOOGLE_MAPS">Google Maps</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Contraseña</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[48px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
                  />
                </div>
              </div>

              <PhotoUploadCard
                label="Selfie de Perfil (Rostro Claro)"
                hint="Sin gorra ni lentes oscuros, buena iluminación."
                value={fotoPerfil}
                onChange={setFotoPerfil}
              />
            </>
          )}

          {step === 2 && (
            <>
              <h2 className="text-base font-extrabold text-white">
                2. Cédula Nicaragüense y Récord de Policía
              </h2>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Número de Cédula (XXX-XXXXXX-XXXXL) *
                </label>
                <input
                  type="text"
                  value={cedulaNumero}
                  onChange={(e) => setCedulaNumero(e.target.value.toUpperCase())}
                  placeholder="161-140395-0007N"
                  className="w-full min-h-[48px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-sm font-mono text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <PhotoUploadCard
                  label="Cédula de Identidad (Frente)"
                  hint="Foto nítida sin reflejos."
                  value={cedulaFrente}
                  onChange={setCedulaFrente}
                />
                <PhotoUploadCard
                  label="Cédula de Identidad (Reverso)"
                  hint="Código de barras y dirección legibles."
                  value={cedulaReverso}
                  onChange={setCedulaReverso}
                />
              </div>
              <PhotoUploadCard
                label="Selfie Sosteniendo la Cédula"
                hint="Tu rostro y los datos de tu Cédula deben verse claros."
                value={selfieCedula}
                onChange={setSelfieCedula}
              />
              <PhotoUploadCard
                label="Récord de Policía (Certificado de Conducta)"
                hint="Emitido por la Policía Nacional de Nicaragua y vigente."
                value={recordPolicia}
                onChange={setRecordPolicia}
              />
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Fecha de Vencimiento del Récord de Policía
                </label>
                <input
                  type="date"
                  value={recordVencimiento}
                  onChange={(e) => setRecordVencimiento(e.target.value)}
                  className="w-full min-h-[48px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
                />
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h2 className="text-base font-extrabold text-white">
                3. Licencia de Conducir Vigente (Nicaragua)
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Número de Licencia *</label>
                  <input
                    type="text"
                    value={licenciaNumero}
                    onChange={(e) => setLicenciaNumero(e.target.value.toUpperCase())}
                    placeholder="LIC-ES-90214"
                    className="w-full min-h-[48px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Vencimiento *</label>
                  <input
                    type="date"
                    value={licenciaVencimiento}
                    onChange={(e) => setLicenciaVencimiento(e.target.value)}
                    className="w-full min-h-[48px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Categoría de Licencia</label>
                <select
                  value={licenciaCategoria}
                  onChange={(e) => setLicenciaCategoria(e.target.value)}
                  className="w-full min-h-[48px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
                >
                  <option value="Cat. 1 y 2 (Moto)">Cat. 1 o 2 (Motocicletas)</option>
                  <option value="Cat. 3 y 4 (Carro)">Cat. 3 o 4 (Automóviles / Camionetas)</option>
                  <option value="Profesional">Categoría Profesional</option>
                  <option value="Cat. 2 y 3 (Moto y Carro)">Cat. 2 y 3 (Moto y Carro)</option>
                </select>
              </div>
              <PhotoUploadCard
                label="Licencia de Conducir (Frente)"
                hint="Foto clara con número y vencimiento legibles."
                value={licenciaFrente}
                onChange={setLicenciaFrente}
              />
              <PhotoUploadCard
                label="Licencia de Conducir (Reverso)"
                hint="Muestra las categorías autorizadas."
                value={licenciaReverso}
                onChange={setLicenciaReverso}
              />
            </>
          )}

          {step === 4 && (
            <>
              <h2 className="text-base font-extrabold text-white">
                4. Vehículo, Seguro SOA (Ley 431) y 4 Fotos Reales
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Tipo</label>
                  <select
                    value={vehTipo}
                    onChange={(e) => setVehTipo(e.target.value as VehicleType)}
                    className="w-full min-h-[46px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
                  >
                    <option value="MOTO">Moto</option>
                    <option value="SEDAN">Sedán</option>
                    <option value="HATCHBACK">Hatchback</option>
                    <option value="SUV">SUV</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Placa Nicaragua *</label>
                  <input
                    type="text"
                    value={placa}
                    onChange={(e) => setPlaca(e.target.value.toUpperCase())}
                    placeholder="ES 48219 / MT 39104"
                    className="w-full min-h-[46px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs font-mono text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Marca *"
                  value={marca}
                  onChange={(e) => setMarca(e.target.value)}
                  className="min-h-[46px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Modelo *"
                  value={modelo}
                  onChange={(e) => setModelo(e.target.value)}
                  className="min-h-[46px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
                />
                <input
                  type="number"
                  placeholder="Año"
                  value={anio}
                  onChange={(e) => setAnio(Number(e.target.value))}
                  className="min-h-[46px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 items-center">
                <input
                  type="text"
                  placeholder="Color *"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="min-h-[46px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
                />
                {vehTipo === "MOTO" ? (
                  <label className="flex items-center gap-2 text-xs text-lime-300 px-2">
                    <input
                      type="checkbox"
                      checked={cascoExtra}
                      onChange={(e) => setCascoExtra(e.target.checked)}
                      className="accent-lime-400"
                    />
                    Tengo Casco Extra Pasajero
                  </label>
                ) : (
                  <label className="flex items-center gap-2 text-xs text-sky-300 px-2">
                    <input
                      type="checkbox"
                      checked={aireAcondicionado}
                      onChange={(e) => setAireAcondicionado(e.target.checked)}
                      className="accent-lime-400"
                    />
                    Tiene Aire Acondicionado
                  </label>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <PhotoUploadCard
                  label="Tarjeta de Circulación"
                  hint="Debe coincidir con la placa."
                  value={circulacionUrl}
                  onChange={setCirculacionUrl}
                />
                <PhotoUploadCard
                  label="Seguro Obligatorio SOA (Ley 431)"
                  hint="Póliza vigente con fecha visible."
                  value={soaUrl}
                  onChange={setSoaUrl}
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Vencimiento del Seguro SOA *
                </label>
                <input
                  type="date"
                  value={soaVencimiento}
                  onChange={(e) => setSoaVencimiento(e.target.value)}
                  className="w-full min-h-[46px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
                />
              </div>

              {vehTipo !== "MOTO" && (
                <PhotoUploadCard
                  label="Inspección Mecánica y Emisión de Gases"
                  hint="Opcional si tu vehículo es reciente."
                  value={inspeccionUrl}
                  onChange={setInspeccionUrl}
                  required={false}
                />
              )}

              <div className="text-xs font-bold text-lime-300 pt-1">
                4 Fotos Reales Obligatorias del Vehículo
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <PhotoUploadCard
                  label="Frontal (con placa visible)"
                  hint="Frente completo y placa legible."
                  value={fotoFrontal}
                  onChange={setFotoFrontal}
                />
                <PhotoUploadCard
                  label="Trasera (con placa visible)"
                  hint="Parte trasera con placa legible."
                  value={fotoTrasera}
                  onChange={setFotoTrasera}
                />
                <PhotoUploadCard
                  label="Vista Lateral"
                  hint="Costado completo del vehículo."
                  value={fotoLateral}
                  onChange={setFotoLateral}
                />
                <PhotoUploadCard
                  label={vehTipo === "MOTO" ? "Casco Extra para Pasajero" : "Interior / Asientos"}
                  hint={
                    vehTipo === "MOTO"
                      ? "Foto del casco adicional limpio."
                      : "Foto clara de asientos limpios."
                  }
                  value={fotoInteriorCasco}
                  onChange={setFotoInteriorCasco}
                />
              </div>

              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 space-y-2">
                <div className="font-bold text-slate-200 flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-lime-400" />
                  Términos y Condiciones ({g.app_nombre})
                </div>
                <p className="leading-relaxed">{g.terminos_condiciones}</p>
                <label className="flex items-center gap-2 text-white font-semibold pt-1">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                    className="accent-lime-400"
                  />
                  Acepto los Términos y la Política de Privacidad
                </label>
              </div>
            </>
          )}

          {/* Controles de navegación entre pasos */}
          <div className="flex gap-2.5 pt-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4)}
                className="min-h-[50px] px-4 rounded-2xl bg-slate-800 text-white font-bold text-xs cursor-pointer"
              >
                Anterior
              </button>
            )}
            {step < 4 ? (
              <button
                type="button"
                onClick={() => {
                  if (validateStep(step)) {
                    setStep((s) => (s + 1) as 1 | 2 | 3 | 4);
                  }
                }}
                className="flex-1 min-h-[50px] rounded-2xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                style={{ backgroundColor: g.color_primario, color: "#090D16" }}
              >
                Siguiente Paso <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitApplication}
                className="flex-1 min-h-[52px] rounded-2xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: g.color_primario, color: "#090D16" }}
              >
                <FileCheck className="h-4 w-4" />
                {submitting ? "Enviando expediente..." : "Enviar Solicitud (SLA <48h)"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
