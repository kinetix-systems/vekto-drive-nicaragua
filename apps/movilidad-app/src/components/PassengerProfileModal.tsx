"use client";

import React, { useState } from "react";
import { X, ShieldCheck, Plus, Trash2, MapPin, Phone, CheckCircle2 } from "lucide-react";
import type { AppConfigBundle, EmergencyContact, FavoriteAddress, Passenger } from "@vekto/shared";
import { getVektoRepository, isValidNicaraguaCedula } from "@vekto/shared";

interface PassengerProfileModalProps {
  config: AppConfigBundle;
  passenger: Passenger;
  onClose: () => void;
  onUpdated: (next: Passenger) => void;
}

export function PassengerProfileModal({
  config,
  passenger,
  onClose,
  onUpdated,
}: PassengerProfileModalProps) {
  const repo = getVektoRepository();
  const [nombre, setNombre] = useState(passenger.nombre);
  const [apellido, setApellido] = useState(passenger.apellido);
  const [correo, setCorreo] = useState(passenger.correo);
  const [cedula, setCedula] = useState(passenger.cedula_numero);
  const [contacts, setContacts] = useState<EmergencyContact[]>(
    passenger.contactos_emergencia || []
  );
  const [favorites, setFavorites] = useState<FavoriteAddress[]>(
    passenger.direcciones_favoritas || []
  );

  const [newContactName, setNewContactName] = useState("");
  const [newContactPhone, setNewContactPhone] = useState("+505 ");

  const [newFavLabel, setNewFavLabel] = useState("");
  const [newFavRef, setNewFavRef] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSave() {
    setError("");
    if (cedula.trim() && !isValidNicaraguaCedula(cedula)) {
      setError("Formato de cédula inválido. Ejemplo: 161-140596-0002K");
      return;
    }
    setSaving(true);
    try {
      const updated = await repo.updatePassengerProfile(passenger.pasajero_id, {
        nombre,
        apellido,
        correo,
        cedula_numero: cedula.trim() || undefined,
        contactos_emergencia: contacts.slice(0, 3),
        direcciones_favoritas: favorites,
      });
      onUpdated(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el perfil");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-5 text-slate-100">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-white">Mi Perfil de Pasajero</h3>
            <p className="text-xs text-slate-400">
              {passenger.telefono_ni} • ⭐ {passenger.calificacion_promedio} ({passenger.total_viajes} viajes)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Nombre</label>
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Apellido</label>
            <input
              type="text"
              value={apellido}
              onChange={(e) => setApellido(e.target.value)}
              className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Correo electrónico</label>
          <input
            type="email"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white"
          />
        </div>

        {/* Verificación opcional de Cédula */}
        {config.global.feature_verificacion_cedula_pasajero && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" />
                Insignia Pasajero Verificado (Opcional)
              </span>
              {passenger.cedula_verificada && (
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950">
                  VERIFICADO
                </span>
              )}
            </div>
            <input
              type="text"
              value={cedula}
              onChange={(e) => setCedula(e.target.value.toUpperCase())}
              placeholder="Cédula Nicaragua: XXX-XXXXXX-XXXXL"
              className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-white font-mono"
            />
          </div>
        )}

        {/* Hasta 3 Contactos de Emergencia WhatsApp */}
        <div className="space-y-2.5">
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            <Phone className="h-3.5 w-3.5 text-red-400" />
            Contactos de Emergencia SOS (máx. 3)
          </div>
          {contacts.map((c, idx) => (
            <div
              key={`${c.telefono}-${idx}`}
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs"
            >
              <div>
                <div className="font-bold text-white">{c.nombre}</div>
                <div className="text-[11px] text-slate-400">{c.telefono}</div>
              </div>
              <button
                type="button"
                onClick={() => setContacts(contacts.filter((_, i) => i !== idx))}
                className="p-1.5 text-red-400 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {contacts.length < 3 && (
            <div className="grid grid-cols-5 gap-2">
              <input
                type="text"
                placeholder="Nombre"
                value={newContactName}
                onChange={(e) => setNewContactName(e.target.value)}
                className="col-span-2 min-h-[42px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 text-xs text-white"
              />
              <input
                type="tel"
                placeholder="+505 8888-0000"
                value={newContactPhone}
                onChange={(e) => setNewContactPhone(e.target.value)}
                className="col-span-2 min-h-[42px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newContactName.trim() || newContactPhone.trim().length < 8) return;
                  setContacts([
                    ...contacts,
                    { nombre: newContactName.trim(), telefono: newContactPhone.trim() },
                  ]);
                  setNewContactName("");
                  setNewContactPhone("+505 ");
                }}
                className="rounded-xl bg-slate-800 hover:bg-slate-700 text-lime-400 flex items-center justify-center cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Direcciones Favoritas con Punto de Referencia */}
        <div className="space-y-2.5">
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-lime-400" />
            Direcciones Favoritas (con Punto de Referencia)
          </div>
          {favorites.map((fav, idx) => (
            <div
              key={`${fav.etiqueta}-${idx}`}
              className="flex items-start justify-between p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs gap-2"
            >
              <div>
                <div className="font-bold text-lime-300">{fav.etiqueta}</div>
                <div className="text-[11px] text-slate-300">{fav.referencia}</div>
              </div>
              <button
                type="button"
                onClick={() => setFavorites(favorites.filter((_, i) => i !== idx))}
                className="p-1.5 text-red-400 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <div className="grid grid-cols-5 gap-2">
            <input
              type="text"
              placeholder="Ej. Casa"
              value={newFavLabel}
              onChange={(e) => setNewFavLabel(e.target.value)}
              className="col-span-2 min-h-[42px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 text-xs text-white"
            />
            <input
              type="text"
              placeholder="De la Puma 2c al sur..."
              value={newFavRef}
              onChange={(e) => setNewFavRef(e.target.value)}
              className="col-span-2 min-h-[42px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => {
                if (!newFavLabel.trim() || !newFavRef.trim()) return;
                setFavorites([
                  ...favorites,
                  {
                    etiqueta: newFavLabel.trim(),
                    direccion: newFavLabel.trim(),
                    referencia: newFavRef.trim(),
                    lat: config.ciudades[0]?.lat_centro || 13.0918,
                    lng: config.ciudades[0]?.lng_centro || -86.3538,
                  },
                ]);
                setNewFavLabel("");
                setNewFavRef("");
              }}
              className="rounded-xl bg-slate-800 hover:bg-slate-700 text-lime-400 flex items-center justify-center cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="w-full min-h-[50px] rounded-2xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <CheckCircle2 className="h-4 w-4" />
          {saving ? "Guardando..." : "Guardar Perfil"}
        </button>
      </div>
    </div>
  );
}
