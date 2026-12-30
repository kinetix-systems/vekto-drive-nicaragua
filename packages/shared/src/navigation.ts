// ============================================================================
// VEKTO DRIVE NICARAGUA — GENERADOR DE DEEP LINKS WAZE, GOOGLE MAPS Y WHATSAPP
// ============================================================================

import type { NavAppPreference, NavDeepLinks, RideStop } from "./types.js";

/**
 * Genera deep links directos para Waze y Google Maps con soporte opcional
 * de paradas intermedias (waypoints en Google Maps).
 */
export function buildNavigationLinks(
  destLat: number,
  destLng: number,
  stops?: RideStop[]
): NavDeepLinks {
  const lat = Number(destLat).toFixed(6);
  const lng = Number(destLng).toFixed(6);

  const wazeUrl = `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;

  let googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
  if (stops && stops.length > 0) {
    const waypoints = stops
      .map((s) => `${Number(s.lat).toFixed(6)},${Number(s.lng).toFixed(6)}`)
      .join("|");
    googleMapsUrl += `&waypoints=${encodeURIComponent(waypoints)}`;
  }

  return { wazeUrl, googleMapsUrl };
}

/**
 * Devuelve la URL preferida del conductor (Waze o Google Maps) para abrir en 1 toque.
 */
export function getPreferredNavUrl(
  preference: NavAppPreference,
  destLat: number,
  destLng: number,
  stops?: RideStop[]
): string {
  const links = buildNavigationLinks(destLat, destLng, stops);
  return preference === "WAZE" ? links.wazeUrl : links.googleMapsUrl;
}

/**
 * Interpola variables {{clave}} en plantillas editables desde Admin.
 */
export function interpolateTemplate(
  template: string,
  variables: Record<string, string | number | undefined>
): string {
  let result = String(template || "");
  for (const [key, value] of Object.entries(variables)) {
    result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, "g"), String(value ?? ""));
  }
  return result;
}

/**
 * Construye un enlace directo de WhatsApp (https://wa.me/505XXXXXXXX?text=...).
 */
export function buildWhatsAppUrl(phoneNi: string, message: string): string {
  const digits = String(phoneNi || "").replace(/\D/g, "");
  const normalized = digits.length === 8 ? `505${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
