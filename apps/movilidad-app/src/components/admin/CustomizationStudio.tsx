"use client";

import React, { useMemo, useState } from "react";
import {
  Palette,
  MapPinned,
  Sliders,
  FileCheck2,
  MessageSquareText,
  Upload,
  Plus,
  Rocket,
  Check,
  Building2,
  Sparkles,
  Calculator,
} from "lucide-react";
import type {
  AppConfigBundle,
  BankAccount,
  CityConfig,
  DocRequirement,
  DocScope,
  GlobalConfig,
  TemplateItem,
  TemplateType,
} from "@vekto/shared";
import {
  THEME_PRESETS,
  calculateFareEstimate,
  compressImageFileToBase64,
  formatCordobas,
  formatUsdRef,
} from "@vekto/shared";
import { MobileLivePreview } from "./MobileLivePreview";

type StudioTab = "marca" | "tarifas" | "servicios" | "documentos" | "plantillas";

interface CustomizationStudioProps {
  config: AppConfigBundle;
  busy: boolean;
  onSaveGlobal: (updates: Partial<GlobalConfig>) => Promise<void>;
  onUploadBranding: (clave: "logo_url" | "favicon_url" | "splash_url", base64: string) => Promise<void>;
  onSaveCity: (city: CityConfig) => Promise<void>;
  onSaveTemplate: (tpl: TemplateItem) => Promise<void>;
  onSaveDocRequirement: (doc: DocRequirement) => Promise<void>;
  onSaveBankAccount: (acc: BankAccount) => Promise<void>;
}

export function CustomizationStudio({
  config,
  busy,
  onSaveGlobal,
  onUploadBranding,
  onSaveCity,
  onSaveTemplate,
  onSaveDocRequirement,
  onSaveBankAccount,
}: CustomizationStudioProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>("marca");
  const [draftGlobal, setDraftGlobal] = useState<GlobalConfig>(config.global);
  const [selectedCityId, setSelectedCityId] = useState<string>(
    config.ciudades.find((c) => c.activa)?.ciudad_id || config.ciudades[0]?.ciudad_id || "GRANADA"
  );
  const [simKm, setSimKm] = useState<number>(3.4);

  // Estado para "Crear Nueva Ciudad en 1 Clic"
  const [showNewCity, setShowNewCity] = useState(false);
  const [newCityName, setNewCityName] = useState("");
  const [newCityLat, setNewCityLat] = useState("12.4347");
  const [newCityLng, setNewCityLng] = useState("-86.8780");

  // Estado para nueva plantilla, documento y banco
  const [newTplTitle, setNewTplTitle] = useState("");
  const [newTplType, setNewTplType] = useState<TemplateType>("RESPUESTA_RAPIDA_CHAT_VIAJE");
  const [newTplBody, setNewTplBody] = useState("");

  const [newDocName, setNewDocName] = useState("");
  const [newDocScope, setNewDocScope] = useState<DocScope>("TODOS");
  const [newDocInstr, setNewDocInstr] = useState("");
  const [newDocExp, setNewDocExp] = useState(false);

  const [newBankName, setNewBankName] = useState("");
  const [newBankNumber, setNewBankNumber] = useState("");
  const [newBankHolder, setNewBankHolder] = useState("Vekto Drive Nicaragua Piloto");
  const [newBankCurrency, setNewBankCurrency] = useState<"NIO" | "USD">("NIO");

  // Sincronizar si cambia config externa
  React.useEffect(() => {
    setDraftGlobal(config.global);
  }, [config.global]);

  const selectedCity = useMemo(() => {
    return (
      config.ciudades.find((c) => c.ciudad_id === selectedCityId) || config.ciudades[0]
    );
  }, [config.ciudades, selectedCityId]);

  const [draftCity, setDraftCity] = useState<CityConfig>(selectedCity);
  React.useEffect(() => {
    if (selectedCity) setDraftCity(selectedCity);
  }, [selectedCity]);

  const previewConfig: AppConfigBundle = useMemo(
    () => ({
      ...config,
      global: draftGlobal,
      ciudades: config.ciudades.map((c) =>
        c.ciudad_id === draftCity.ciudad_id ? draftCity : c
      ),
    }),
    [config, draftGlobal, draftCity]
  );

  const simMoto = calculateFareEstimate({
    city: draftCity,
    serviceType: "MOTO",
    distanciaKm: simKm,
    roundingMultiple: draftGlobal.regla_redondeo_nio,
    exchangeRateUsdNio: draftGlobal.tasa_cambio_usd_nio,
  });
  const simCarro = calculateFareEstimate({
    city: draftCity,
    serviceType: "CARRO",
    distanciaKm: simKm,
    roundingMultiple: draftGlobal.regla_redondeo_nio,
    exchangeRateUsdNio: draftGlobal.tasa_cambio_usd_nio,
  });
  const simCarroAc = calculateFareEstimate({
    city: draftCity,
    serviceType: "CARRO_AC",
    distanciaKm: simKm,
    roundingMultiple: draftGlobal.regla_redondeo_nio,
    exchangeRateUsdNio: draftGlobal.tasa_cambio_usd_nio,
  });

  async function handleFileUpload(
    clave: "logo_url" | "favicon_url" | "splash_url",
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    const base64 = await compressImageFileToBase64(file, 800, 600);
    setDraftGlobal((prev) => ({ ...prev, [clave]: base64 }));
    await onUploadBranding(clave, base64);
  }

  async function handleCreateCity(e: React.FormEvent) {
    e.preventDefault();
    if (!newCityName.trim()) return;
    const id = newCityName
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_");
    const created: CityConfig = {
      ciudad_id: id,
      nombre_ciudad: newCityName.trim(),
      activa: true,
      modo_operacion: "SUBASTA_INDRIVE",
      tarifa_base_moto_nio: 0,
      precio_km_moto_nio: 20,
      tarifa_min_moto_nio: 20,
      tarifa_base_carro_nio: 0,
      precio_km_carro_nio: 40,
      tarifa_min_carro_nio: 40,
      precio_km_envio_moto_nio: 20,
      recargo_carro_ac_nio: 10,
      radio_busqueda_km: 5,
      modo_lanzamiento_gratis: true,
      comision_pct_moto: 10,
      comision_pct_carro: 10,
      comision_pct_envio: 10,
      saldo_minimo_billetera_nio: 50,
      lat_centro: Number(newCityLat) || 12.4347,
      lng_centro: Number(newCityLng) || -86.878,
    };
    await onSaveCity(created);
    setSelectedCityId(created.ciudad_id);
    setNewCityName("");
    setShowNewCity(false);
  }

  const TABS: Array<{ id: StudioTab; label: string; icon: React.ReactNode }> = [
    { id: "marca", label: "Marca y Diseño", icon: <Palette className="h-4 w-4" /> },
    { id: "tarifas", label: "Tarifas / Km y Ciudades", icon: <MapPinned className="h-4 w-4" /> },
    { id: "servicios", label: "Servicios y Flags", icon: <Sliders className="h-4 w-4" /> },
    { id: "documentos", label: "Requisitos inDrive NI", icon: <FileCheck2 className="h-4 w-4" /> },
    { id: "plantillas", label: "Plantillas, Bancos y Legales", icon: <MessageSquareText className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-5">
      {/* Encabezado del Estudio */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-slate-900 border border-slate-800 p-5">
        <div>
          <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-lime-400" />
            Estudio de Personalización Total — Sin Tocar Código
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Todo lo que editas aquí se previsualiza al instante en el teléfono y se publica en 1 clic a la App de Movilidad.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => onSaveGlobal(draftGlobal)}
          className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-extrabold text-xs flex items-center gap-2 shadow-lg shadow-lime-400/15 transition disabled:opacity-50 cursor-pointer"
        >
          <Rocket className="h-4 w-4" />
          {busy ? "Publicando..." : "Publicar Cambios en 1 Clic"}
        </button>
      </div>

      {/* Pestañas del Estudio */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              activeTab === t.id
                ? "bg-lime-400 text-slate-950 shadow-md"
                : "bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* Grid Principal: Editor Izquierda + Teléfono Live Derecha */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* ================= TAB 1: MARCA Y DISEÑO ================= */}
          {activeTab === "marca" && (
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-6">
              <div>
                <h3 className="text-sm font-bold text-white mb-3">
                  Presets Visuales de 1 Clic
                </h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {THEME_PRESETS.map((preset) => {
                    const selected =
                      draftGlobal.color_primario.toLowerCase() ===
                      preset.color_primario.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          setDraftGlobal((prev) => ({
                            ...prev,
                            color_primario: preset.color_primario,
                            color_secundario: preset.color_secundario,
                            color_acento: preset.color_acento,
                            color_fondo: preset.color_fondo,
                            tema_default: preset.tema_default,
                          }))
                        }
                        className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                          selected
                            ? "border-lime-400 bg-lime-400/10"
                            : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-2">
                          <span
                            className="h-4 w-4 rounded-full border border-white/20"
                            style={{ backgroundColor: preset.color_primario }}
                          />
                          <span
                            className="h-4 w-4 rounded-full border border-white/20"
                            style={{ backgroundColor: preset.color_acento }}
                          />
                          <span
                            className="h-4 w-4 rounded-full border border-white/20"
                            style={{ backgroundColor: preset.color_fondo }}
                          />
                        </div>
                        <div className="text-xs font-bold text-white">{preset.nombre}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">
                          {preset.descripcion}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Nombre de la Aplicación
                  </label>
                  <input
                    type="text"
                    value={draftGlobal.app_nombre}
                    onChange={(e) =>
                      setDraftGlobal({ ...draftGlobal, app_nombre: e.target.value })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Eslogan Comercial
                  </label>
                  <input
                    type="text"
                    value={draftGlobal.app_eslogan}
                    onChange={(e) =>
                      setDraftGlobal({ ...draftGlobal, app_eslogan: e.target.value })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
              </div>

              {/* Selectores de color y tema */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                {(
                  [
                    { key: "color_primario", label: "Primario" },
                    { key: "color_secundario", label: "Secundario" },
                    { key: "color_acento", label: "Acento" },
                    { key: "color_fondo", label: "Fondo" },
                  ] as const
                ).map((c) => (
                  <div key={c.key} className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                    <label className="block text-[11px] text-slate-400 mb-1">{c.label}</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={String(draftGlobal[c.key])}
                        onChange={(e) =>
                          setDraftGlobal({ ...draftGlobal, [c.key]: e.target.value })
                        }
                        className="h-7 w-9 rounded cursor-pointer bg-transparent border-0"
                      />
                      <span className="text-[11px] font-mono text-slate-200 uppercase">
                        {String(draftGlobal[c.key])}
                      </span>
                    </div>
                  </div>
                ))}

                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <label className="block text-[11px] text-slate-400 mb-1">Tema</label>
                  <select
                    value={draftGlobal.tema_default}
                    onChange={(e) =>
                      setDraftGlobal({
                        ...draftGlobal,
                        tema_default: e.target.value as "DARK" | "LIGHT",
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                  >
                    <option value="DARK">Oscuro</option>
                    <option value="LIGHT">Claro</option>
                  </select>
                </div>
              </div>

              {/* Subida de Logo / Favicon / Splash */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(
                  [
                    { key: "logo_url", label: "Logo Principal" },
                    { key: "favicon_url", label: "Ícono / Favicon" },
                    { key: "splash_url", label: "Splash Screen" },
                  ] as const
                ).map((asset) => (
                  <label
                    key={asset.key}
                    className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-dashed border-slate-700 hover:border-lime-400 bg-slate-950/60 cursor-pointer transition"
                  >
                    {draftGlobal[asset.key] ? (
                      <img
                        src={String(draftGlobal[asset.key])}
                        alt={asset.label}
                        className="h-12 w-12 rounded-xl object-cover"
                      />
                    ) : (
                      <Upload className="h-5 w-5 text-lime-400" />
                    )}
                    <span className="text-xs font-semibold text-white">{asset.label}</span>
                    <span className="text-[10px] text-slate-400">Subir imagen (auto ≤800KB)</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(asset.key, e)}
                    />
                  </label>
                ))}
              </div>

              {/* Banners promocionales en vivo */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Banner Promocional — Modo Pasajero
                  </label>
                  <input
                    type="text"
                    value={draftGlobal.banner_pasajero_texto}
                    onChange={(e) =>
                      setDraftGlobal({ ...draftGlobal, banner_pasajero_texto: e.target.value })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Banner Promocional — Modo Conductor (Lanzamiento 0%)
                  </label>
                  <input
                    type="text"
                    value={draftGlobal.banner_conductor_texto}
                    onChange={(e) =>
                      setDraftGlobal({ ...draftGlobal, banner_conductor_texto: e.target.value })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 2: TARIFAS POR KM Y CIUDADES ================= */}
          {activeTab === "tarifas" && (
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {config.ciudades.map((c) => (
                    <button
                      key={c.ciudad_id}
                      type="button"
                      onClick={() => setSelectedCityId(c.ciudad_id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        selectedCityId === c.ciudad_id
                          ? "bg-lime-400 text-slate-950"
                          : "bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      {c.nombre_ciudad}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewCity((v) => !v)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nueva Ciudad NI
                </button>
              </div>

              {showNewCity && (
                <form
                  onSubmit={handleCreateCity}
                  className="p-4 rounded-2xl bg-slate-950 border border-emerald-500/30 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
                >
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Nombre Ciudad</label>
                    <input
                      type="text"
                      required
                      placeholder="Ej. León o Granada"
                      value={newCityName}
                      onChange={(e) => setNewCityName(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Latitud Centro</label>
                    <input
                      type="number"
                      step="0.0001"
                      value={newCityLat}
                      onChange={(e) => setNewCityLat(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Longitud Centro</label>
                    <input
                      type="number"
                      step="0.0001"
                      value={newCityLng}
                      onChange={(e) => setNewCityLng(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs cursor-pointer"
                  >
                    Crear en 1 Clic (C$20/C$40)
                  </button>
                </form>
              )}

              {/* Editor de ciudad seleccionada */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-slate-950 border border-lime-400/25 space-y-3">
                  <div className="text-xs font-extrabold text-lime-400">🏍️ Tarifas Moto (C$)</div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Precio por Kilómetro (C$/km)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={draftCity.precio_km_moto_nio}
                      onChange={(e) =>
                        setDraftCity({ ...draftCity, precio_km_moto_nio: Number(e.target.value) })
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Base (C$)</label>
                      <input
                        type="number"
                        min={0}
                        value={draftCity.tarifa_base_moto_nio}
                        onChange={(e) =>
                          setDraftCity({ ...draftCity, tarifa_base_moto_nio: Number(e.target.value) })
                        }
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Mínima (C$)</label>
                      <input
                        type="number"
                        min={5}
                        value={draftCity.tarifa_min_moto_nio}
                        onChange={(e) =>
                          setDraftCity({ ...draftCity, tarifa_min_moto_nio: Number(e.target.value) })
                        }
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Envíos / Mandados (C$/km)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={draftCity.precio_km_envio_moto_nio}
                      onChange={(e) =>
                        setDraftCity({
                          ...draftCity,
                          precio_km_envio_moto_nio: Number(e.target.value),
                        })
                      }
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950 border border-sky-400/25 space-y-3">
                  <div className="text-xs font-extrabold text-sky-400">🚗 Tarifas Carro (C$)</div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Precio por Kilómetro (C$/km)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={draftCity.precio_km_carro_nio}
                      onChange={(e) =>
                        setDraftCity({ ...draftCity, precio_km_carro_nio: Number(e.target.value) })
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Base (C$)</label>
                      <input
                        type="number"
                        min={0}
                        value={draftCity.tarifa_base_carro_nio}
                        onChange={(e) =>
                          setDraftCity({
                            ...draftCity,
                            tarifa_base_carro_nio: Number(e.target.value),
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Mínima (C$)</label>
                      <input
                        type="number"
                        min={10}
                        value={draftCity.tarifa_min_carro_nio}
                        onChange={(e) =>
                          setDraftCity({
                            ...draftCity,
                            tarifa_min_carro_nio: Number(e.target.value),
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Recargo Carro A/C (C$)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={draftCity.recargo_carro_ac_nio}
                      onChange={(e) =>
                        setDraftCity({ ...draftCity, recargo_carro_ac_nio: Number(e.target.value) })
                      }
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="text-xs font-extrabold text-amber-300">⚙️ Reglas y Comisión</div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Modo de Operación</label>
                    <select
                      value={draftCity.modo_operacion}
                      onChange={(e) =>
                        setDraftCity({
                          ...draftCity,
                          modo_operacion: e.target.value as CityConfig["modo_operacion"],
                        })
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white"
                    >
                      <option value="SUBASTA_INDRIVE">Subasta estilo inDrive</option>
                      <option value="TARIFA_FIJA">Tarifa Fija Exacta</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Comisión Moto %</label>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        value={draftCity.comision_pct_moto}
                        onChange={(e) =>
                          setDraftCity({ ...draftCity, comision_pct_moto: Number(e.target.value) })
                        }
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Comisión Carro %</label>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        value={draftCity.comision_pct_carro}
                        onChange={(e) =>
                          setDraftCity({ ...draftCity, comision_pct_carro: Number(e.target.value) })
                        }
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Radio (km)</label>
                      <input
                        type="number"
                        min={1}
                        value={draftCity.radio_busqueda_km}
                        onChange={(e) =>
                          setDraftCity({ ...draftCity, radio_busqueda_km: Number(e.target.value) })
                        }
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Saldo Mín. C$</label>
                      <input
                        type="number"
                        min={0}
                        value={draftCity.saldo_minimo_billetera_nio}
                        onChange={(e) =>
                          setDraftCity({
                            ...draftCity,
                            saldo_minimo_billetera_nio: Number(e.target.value),
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-emerald-300 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftCity.activa}
                      onChange={(e) =>
                        setDraftCity({ ...draftCity, activa: e.target.checked })
                      }
                      className="accent-emerald-400"
                    />
                    Ciudad Activa en la App
                  </label>
                  <label className="flex items-center gap-2 text-xs text-lime-300 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftCity.modo_lanzamiento_gratis}
                      onChange={(e) =>
                        setDraftCity({ ...draftCity, modo_lanzamiento_gratis: e.target.checked })
                      }
                      className="accent-lime-400"
                    />
                    Modo Lanzamiento 0% Comisión
                  </label>
                </div>
              </div>

              {/* Simulador de Tarifa por Km en Vivo */}
              <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Calculator className="h-4 w-4 text-lime-400" />
                    Simulador Transparente por Distancia — {draftCity.nombre_ciudad}
                  </div>
                  <span className="text-xs font-black text-lime-400">
                    Distancia de prueba: {simKm.toFixed(1)} km
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={18}
                  step={0.1}
                  value={simKm}
                  onChange={(e) => setSimKm(Number(e.target.value))}
                  className="w-full accent-lime-400 cursor-pointer"
                />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                    <div className="text-slate-400 text-[11px]">Moto (~C${draftCity.precio_km_moto_nio}/km)</div>
                    <div className="text-lg font-black text-lime-400">
                      {formatCordobas(simMoto.tarifa_sugerida_nio)}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Ref: {formatUsdRef(simMoto.tarifa_sugerida_nio, draftGlobal.tasa_cambio_usd_nio)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                    <div className="text-slate-400 text-[11px]">Carro (~C${draftCity.precio_km_carro_nio}/km)</div>
                    <div className="text-lg font-black text-sky-400">
                      {formatCordobas(simCarro.tarifa_sugerida_nio)}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Ref: {formatUsdRef(simCarro.tarifa_sugerida_nio, draftGlobal.tasa_cambio_usd_nio)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                    <div className="text-slate-400 text-[11px]">Carro A/C (+C${draftCity.recargo_carro_ac_nio})</div>
                    <div className="text-lg font-black text-emerald-400">
                      {formatCordobas(simCarroAc.tarifa_sugerida_nio)}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Redondeo múltiplo C${draftGlobal.regla_redondeo_nio}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onSaveCity(draftCity)}
                  className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-extrabold text-xs flex items-center gap-2 cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  Guardar Tarifas de {draftCity.nombre_ciudad}
                </button>
              </div>
            </div>
          )}

          {/* ================= TAB 3: SERVICIOS Y FEATURE FLAGS ================= */}
          {activeTab === "servicios" && (
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-6">
              <div>
                <h3 className="text-sm font-bold text-white mb-3">
                  Feature Flags (Encender / Apagar Funciones en 1 Clic)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(
                    [
                      { key: "feature_moto", label: "Servicio de Moto", desc: "Mototaxis y viajes rápidos en 2 ruedas" },
                      { key: "feature_carro", label: "Servicio de Carro", desc: "Sedán, Hatchback y SUV particulares" },
                      { key: "feature_carro_ac", label: "Carro con Aire Acondicionado", desc: "Categoría Carro A/C con recargo configurable" },
                      { key: "feature_envios", label: "Envíos y Mandados en Moto", desc: "Paquetería y mandados urbanos rápidos" },
                      { key: "feature_pin_seguridad", label: "PIN de Seguridad al Iniciar", desc: "Código de 4 dígitos para confirmar abordaje" },
                      { key: "feature_tarifa_fija", label: "Habilitar Tarifa Fija", desc: "Permite operar ciudades sin negociación" },
                      { key: "feature_chat_soporte", label: "Chat de Soporte en Vivo", desc: "Botón de ayuda conectado a Bandeja Admin" },
                      { key: "feature_verificacion_cedula_pasajero", label: "Verificación Cédula Pasajero", desc: "Insignia de Pasajero Verificado" },
                      { key: "feature_referidos", label: "Cupones y Referidos", desc: "Códigos promocionales y bonos de invitación" },
                    ] as const
                  ).map((flag) => {
                    const active = Boolean(draftGlobal[flag.key]);
                    return (
                      <button
                        key={flag.key}
                        type="button"
                        onClick={() =>
                          setDraftGlobal({ ...draftGlobal, [flag.key]: !active })
                        }
                        className={`p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                          active
                            ? "bg-emerald-500/10 border-emerald-500/35"
                            : "bg-slate-950 border-slate-800 opacity-75"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold text-white">{flag.label}</div>
                          <div className="text-[11px] text-slate-400">{flag.desc}</div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 ${
                            active
                              ? "bg-emerald-400 text-slate-950"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {active ? "ON" : "OFF"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-800">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Tasa USD / NIO</label>
                  <input
                    type="number"
                    step="0.01"
                    value={draftGlobal.tasa_cambio_usd_nio}
                    onChange={(e) =>
                      setDraftGlobal({ ...draftGlobal, tasa_cambio_usd_nio: Number(e.target.value) })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Redondeo C$</label>
                  <input
                    type="number"
                    min={1}
                    value={draftGlobal.regla_redondeo_nio}
                    onChange={(e) =>
                      setDraftGlobal({ ...draftGlobal, regla_redondeo_nio: Number(e.target.value) })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Subasta (seg.)</label>
                  <input
                    type="number"
                    min={30}
                    value={draftGlobal.segundos_subasta}
                    onChange={(e) =>
                      setDraftGlobal({ ...draftGlobal, segundos_subasta: Number(e.target.value) })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Espera Gratis (min)</label>
                  <input
                    type="number"
                    min={1}
                    value={draftGlobal.minutos_espera_gratis}
                    onChange={(e) =>
                      setDraftGlobal({
                        ...draftGlobal,
                        minutos_espera_gratis: Number(e.target.value),
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Antigüedad Máx. (años)</label>
                  <input
                    type="number"
                    min={5}
                    value={draftGlobal.antiguedad_max_vehiculo_anios}
                    onChange={(e) =>
                      setDraftGlobal({
                        ...draftGlobal,
                        antiguedad_max_vehiculo_anios: Number(e.target.value),
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">SLA Verificación (h)</label>
                  <input
                    type="number"
                    min={12}
                    value={draftGlobal.sla_verificacion_horas}
                    onChange={(e) =>
                      setDraftGlobal({
                        ...draftGlobal,
                        sla_verificacion_horas: Number(e.target.value),
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Google Maps API Key (Opcional — vacío usa OSRM gratis)
                  </label>
                  <input
                    type="text"
                    value={draftGlobal.google_maps_api_key}
                    onChange={(e) =>
                      setDraftGlobal({ ...draftGlobal, google_maps_api_key: e.target.value })
                    }
                    placeholder="AIza..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 4: REQUISITOS DOCUMENTALES INDRIVE NI ================= */}
          {activeTab === "documentos" && (
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-5">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Requisitos Documentales para Conductores (Estándar inDrive Nicaragua)
                </h3>
                <p className="text-xs text-slate-400">
                  Activa, desactiva, renombra o agrega documentos exigidos en el registro de Moto y Carro.
                </p>
              </div>

              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {config.requisitos_documentales.map((doc) => (
                  <div
                    key={doc.doc_id}
                    className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{doc.nombre_visible}</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-bold text-lime-300">
                          {doc.aplica_a}
                        </span>
                        {doc.requiere_vencimiento && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-[10px] font-semibold text-amber-300">
                            Vencimiento
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{doc.instruccion_foto}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveDocRequirement({ ...doc, obligatorio: !doc.obligatorio })
                        }
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                          doc.obligatorio
                            ? "bg-sky-500/20 text-sky-300"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {doc.obligatorio ? "Obligatorio" : "Opcional"}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSaveDocRequirement({ ...doc, activo: !doc.activo })}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                          doc.activo
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-red-500/20 text-red-300"
                        }`}
                      >
                        {doc.activo ? "Activo" : "Inactivo"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="text-xs font-bold text-lime-400">+ Agregar Requisito Documental</div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    placeholder="Nombre del documento"
                    value={newDocName}
                    onChange={(e) => setNewDocName(e.target.value)}
                    className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <select
                    value={newDocScope}
                    onChange={(e) => setNewDocScope(e.target.value as DocScope)}
                    className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="TODOS">Aplica a TODOS</option>
                    <option value="MOTO">Solo MOTO</option>
                    <option value="CARRO">Solo CARRO</option>
                  </select>
                  <label className="flex items-center gap-2 text-xs text-slate-300 px-2">
                    <input
                      type="checkbox"
                      checked={newDocExp}
                      onChange={(e) => setNewDocExp(e.target.checked)}
                      className="accent-lime-400"
                    />
                    Controlar fecha vencimiento
                  </label>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Instrucción clara de cómo tomar la foto..."
                    value={newDocInstr}
                    onChange={(e) => setNewDocInstr(e.target.value)}
                    className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!newDocName.trim()) return;
                      await onSaveDocRequirement({
                        doc_id: "",
                        aplica_a: newDocScope,
                        nombre_visible: newDocName.trim(),
                        instruccion_foto: newDocInstr.trim() || "Foto nítida y legible.",
                        obligatorio: true,
                        requiere_vencimiento: newDocExp,
                        orden: config.requisitos_documentales.length + 1,
                        activo: true,
                      });
                      setNewDocName("");
                      setNewDocInstr("");
                    }}
                    className="px-4 py-2 rounded-xl bg-lime-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Agregar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 5: PLANTILLAS, BANCOS Y LEGALES ================= */}
          {activeTab === "plantillas" && (
            <div className="space-y-5">
              {/* Plantillas WhatsApp y Respuestas Rápidas */}
              <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-4">
                <h3 className="text-sm font-bold text-white">
                  Plantillas WhatsApp, Respuestas Rápidas de Chat y Etiquetas
                </h3>

                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {config.plantillas.map((tpl) => (
                    <div
                      key={tpl.plantilla_id}
                      className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{tpl.titulo}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-sky-300 font-semibold">
                          {tpl.tipo}
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        defaultValue={tpl.contenido_con_variables}
                        onBlur={(e) => {
                          if (e.target.value !== tpl.contenido_con_variables) {
                            onSaveTemplate({ ...tpl, contenido_con_variables: e.target.value });
                          }
                        }}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200"
                      />
                    </div>
                  ))}
                </div>

                {/* Agregar plantilla */}
                <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-2">
                  <select
                    value={newTplType}
                    onChange={(e) => setNewTplType(e.target.value as TemplateType)}
                    className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white"
                  >
                    <option value="RESPUESTA_RAPIDA_CHAT_VIAJE">Respuesta Rápida Chat Viaje</option>
                    <option value="RESPUESTA_RAPIDA_SOPORTE">Respuesta Rápida Soporte</option>
                    <option value="MOTIVO_CANCELACION">Motivo Cancelación</option>
                    <option value="ETIQUETA_CALIFICACION">Etiqueta Calificación</option>
                    <option value="WHATSAPP_APROBADO">Plantilla WhatsApp</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Título corto"
                    value={newTplTitle}
                    onChange={(e) => setNewTplTitle(e.target.value)}
                    className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Texto de la plantilla..."
                      value={newTplBody}
                      onChange={(e) => setNewTplBody(e.target.value)}
                      className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newTplTitle.trim() || !newTplBody.trim()) return;
                        await onSaveTemplate({
                          plantilla_id: "",
                          tipo: newTplType,
                          titulo: newTplTitle.trim(),
                          contenido_con_variables: newTplBody.trim(),
                          activo: true,
                        });
                        setNewTplTitle("");
                        setNewTplBody("");
                      }}
                      className="px-3 py-2 rounded-xl bg-lime-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Cuentas Bancarias Nicaragua */}
              <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-amber-400" />
                  Cuentas Bancarias de Recarga (Nicaragua)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {config.cuentas_bancarias.map((acc) => (
                    <div
                      key={acc.cuenta_id}
                      className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">
                          {acc.banco} ({acc.moneda})
                        </div>
                        <div className="text-xs font-mono text-lime-400">{acc.numero_cuenta}</div>
                        <div className="text-[11px] text-slate-400">{acc.titular}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSaveBankAccount({ ...acc, activa: !acc.activa })}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                          acc.activa
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {acc.activa ? "Activa" : "Oculta"}
                      </button>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                  <input
                    type="text"
                    placeholder="Banco (ej. Avanz)"
                    value={newBankName}
                    onChange={(e) => setNewBankName(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    placeholder="Número de cuenta"
                    value={newBankNumber}
                    onChange={(e) => setNewBankNumber(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <select
                    value={newBankCurrency}
                    onChange={(e) => setNewBankCurrency(e.target.value as "NIO" | "USD")}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="NIO">Córdobas (NIO)</option>
                    <option value="USD">Dólares (USD)</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!newBankName.trim() || !newBankNumber.trim()) return;
                      await onSaveBankAccount({
                        cuenta_id: "",
                        banco: newBankName.trim(),
                        titular: newBankHolder,
                        numero_cuenta: newBankNumber.trim(),
                        moneda: newBankCurrency,
                        instrucciones: "Envía comprobante desde la sección Billetera.",
                        activa: true,
                      });
                      setNewBankName("");
                      setNewBankNumber("");
                    }}
                    className="rounded-xl bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    + Agregar Banco
                  </button>
                </div>
              </div>

              {/* Emergencias y Legales */}
              <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-4">
                <h3 className="text-sm font-bold text-white">
                  Teléfonos de Emergencia, WhatsApp Soporte y Legales
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">WhatsApp Soporte</label>
                    <input
                      type="text"
                      value={draftGlobal.whatsapp_soporte}
                      onChange={(e) =>
                        setDraftGlobal({ ...draftGlobal, whatsapp_soporte: e.target.value })
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Policía Nacional</label>
                    <input
                      type="text"
                      value={draftGlobal.telefono_policia}
                      onChange={(e) =>
                        setDraftGlobal({ ...draftGlobal, telefono_policia: e.target.value })
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Cruz Roja</label>
                    <input
                      type="text"
                      value={draftGlobal.telefono_cruz_roja}
                      onChange={(e) =>
                        setDraftGlobal({ ...draftGlobal, telefono_cruz_roja: e.target.value })
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Términos y Condiciones
                  </label>
                  <textarea
                    rows={3}
                    value={draftGlobal.terminos_condiciones}
                    onChange={(e) =>
                      setDraftGlobal({ ...draftGlobal, terminos_condiciones: e.target.value })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Política de Privacidad
                  </label>
                  <textarea
                    rows={3}
                    value={draftGlobal.politica_privacidad}
                    onChange={(e) =>
                      setDraftGlobal({ ...draftGlobal, politica_privacidad: e.target.value })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Vista Previa Móvil en Vivo (Sticky Derecha) */}
        <div className="xl:col-span-4 xl:sticky xl:top-6 rounded-3xl bg-slate-900/80 border border-slate-800 p-5 flex flex-col items-center">
          <div className="text-xs font-bold text-slate-300 mb-3 text-center">
            Vista Previa Móvil en Vivo ({draftCity.nombre_ciudad})
          </div>
          <MobileLivePreview
            config={previewConfig}
            selectedCity={draftCity}
            previewDistanceKm={simKm}
          />
        </div>
      </div>
    </div>
  );
}
