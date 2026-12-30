import { NextRequest, NextResponse } from "next/server";
import { haversineKm } from "@vekto/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface PlaceResult {
  id: string;
  nombre: string;
  referencia: string;
  categoria: string;
  lat: number;
  lng: number;
  distancia_km: number;
  fuente: "NOMINATIM" | "PHOTON" | "GOOGLE";
}

const CATEGORY_MAP: Record<string, string> = {
  restaurant: "Restaurante",
  fast_food: "Comida Rápida",
  cafe: "Café",
  bar: "Bar",
  pub: "Bar",
  pharmacy: "Farmacia",
  hospital: "Hospital",
  clinic: "Clínica",
  doctors: "Clínica",
  bank: "Banco",
  atm: "Cajero / Banco",
  supermarket: "Supermercado",
  convenience: "Pulpería / Tienda",
  shop: "Comercio",
  mall: "Centro Comercial",
  hotel: "Hotel",
  hostel: "Hostal",
  guest_house: "Hospedaje",
  fuel: "Gasolinera",
  school: "Colegio",
  university: "Universidad",
  college: "Instituto",
  place_of_worship: "Iglesia",
  park: "Parque",
  bus_station: "Terminal",
  marketplace: "Mercado",
  police: "Policía",
  townhall: "Alcaldía",
  hardware: "Ferretería",
  bakery: "Panadería",
  clothes: "Tienda de Ropa",
  electronics: "Electrónica",
  beauty: "Salón / Belleza",
  hairdresser: "Barbería / Salón",
  car_repair: "Taller",
  gym: "Gimnasio",
  fitness_centre: "Gimnasio",
};

function translateCategory(raw?: string): string {
  if (!raw) return "Comercio / Lugar";
  const key = raw.toLowerCase().trim();
  return CATEGORY_MAP[key] || raw.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

const HEADERS = {
  "User-Agent": "VektoDriveNicaragua/1.1 (https://vekto-drive-app.vercel.app)",
  "Accept-Language": "es-NI,es;q=0.9",
};

async function searchPhoton(
  q: string,
  lat: number,
  lng: number,
  city: string
): Promise<PlaceResult[]> {
  try {
    // Bounding box Nicaragua aprox: lon -87.7..-82.7, lat 10.7..15.1
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(
      q
    )}&lat=${lat}&lon=${lng}&limit=10&bbox=-87.7,10.7,-82.7,15.1`;
    const res = await fetch(url, { headers: HEADERS, cache: "no-store" });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: {
          osm_id?: number;
          name?: string;
          street?: string;
          district?: string;
          city?: string;
          state?: string;
          osm_value?: string;
          osm_key?: string;
        };
      }>;
    };
    const features = json.features || [];
    return features
      .filter((f) => f.geometry?.coordinates && (f.properties?.name || f.properties?.street))
      .map((f, idx) => {
        const [itemLng, itemLat] = f.geometry!.coordinates!;
        const p = f.properties || {};
        const name = p.name || p.street || "Lugar";
        const refParts = [p.street, p.district, p.city || city].filter(
          (v) => v && v.toLowerCase() !== name.toLowerCase()
        );
        return {
          id: `PHO-${p.osm_id || idx}-${itemLat.toFixed(4)}`,
          nombre: name,
          referencia: refParts.length > 0 ? refParts.slice(0, 3).join(", ") : `${city}, Nicaragua`,
          categoria: translateCategory(p.osm_value || p.osm_key),
          lat: itemLat,
          lng: itemLng,
          distancia_km: haversineKm(lat, lng, itemLat, itemLng),
          fuente: "PHOTON" as const,
        };
      });
  } catch {
    return [];
  }
}

async function searchNominatim(
  q: string,
  lat: number,
  lng: number,
  city: string
): Promise<PlaceResult[]> {
  try {
    const delta = 0.18;
    const viewbox = `${(lng - delta).toFixed(4)},${(lat + delta).toFixed(4)},${(lng + delta).toFixed(4)},${(lat - delta).toFixed(4)}`;
    const queryWithCity = q.toLowerCase().includes(city.toLowerCase()) ? q : `${q}, ${city}`;
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ni&limit=10&addressdetails=1&viewbox=${viewbox}&q=${encodeURIComponent(
      queryWithCity
    )}`;
    const res = await fetch(url, { headers: HEADERS, cache: "no-store" });
    if (!res.ok) return [];
    const raw = (await res.json()) as Array<{
      place_id: number;
      name?: string;
      display_name: string;
      type?: string;
      category?: string;
      lat: string;
      lon: string;
    }>;
    return raw.map((item) => {
      const itemLat = Number(item.lat);
      const itemLng = Number(item.lon);
      const shortName = item.name || item.display_name.split(",")[0];
      const shortRef = item.display_name.split(",").slice(0, 3).join(", ");
      return {
        id: `NOM-${item.place_id}`,
        nombre: shortName,
        referencia: shortRef,
        categoria: translateCategory(item.type || item.category),
        lat: itemLat,
        lng: itemLng,
        distancia_km: haversineKm(lat, lng, itemLat, itemLng),
        fuente: "NOMINATIM" as const,
      };
    });
  } catch {
    return [];
  }
}

async function searchGooglePlacesIfConfigured(
  q: string,
  lat: number,
  lng: number,
  city: string
): Promise<PlaceResult[]> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) return [];
  try {
    const queryText = q.toLowerCase().includes(city.toLowerCase()) ? q : `${q} ${city} Nicaragua`;
    const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(
      queryText
    )}&location=${lat},${lng}&radius=12000&language=es&key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{
        place_id: string;
        name: string;
        formatted_address?: string;
        types?: string[];
        geometry?: { location?: { lat: number; lng: number } };
      }>;
    };
    return (data.results || [])
      .filter((r) => r.geometry?.location)
      .slice(0, 8)
      .map((r) => {
        const itemLat = r.geometry!.location!.lat;
        const itemLng = r.geometry!.location!.lng;
        return {
          id: `GGL-${r.place_id}`,
          nombre: r.name,
          referencia: r.formatted_address || `${city}, Nicaragua`,
          categoria: translateCategory(r.types?.[0]),
          lat: itemLat,
          lng: itemLng,
          distancia_km: haversineKm(lat, lng, itemLat, itemLng),
          fuente: "GOOGLE" as const,
        };
      });
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const reverse = searchParams.get("reverse") === "1";
  const lat = Number(searchParams.get("lat") || 11.9344);
  const lng = Number(searchParams.get("lng") || -85.956);
  const q = String(searchParams.get("q") || "").trim();
  const city = String(searchParams.get("city") || "Granada").trim();

  try {
    if (reverse) {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
      const res = await fetch(url, { headers: HEADERS, cache: "no-store" });
      if (!res.ok) return NextResponse.json({ ok: true, label: "" });
      const data = (await res.json()) as {
        name?: string;
        display_name?: string;
        address?: {
          road?: string;
          neighbourhood?: string;
          suburb?: string;
          city?: string;
          town?: string;
        };
      };
      const parts = [
        data.name,
        data.address?.road,
        data.address?.neighbourhood || data.address?.suburb,
        data.address?.city || data.address?.town,
      ].filter(Boolean);
      const label =
        parts.length > 0
          ? parts.slice(0, 3).join(", ")
          : (data.display_name || "").split(",").slice(0, 3).join(", ");
      return NextResponse.json({ ok: true, label });
    }

    if (q.length < 2) {
      return NextResponse.json({ ok: true, results: [] });
    }

    // Consultar en paralelo Photon (comercios/POIs por cercanía) + Nominatim + Google Places (si tiene API Key)
    const [googleRes, photonRes, nomRes] = await Promise.all([
      searchGooglePlacesIfConfigured(q, lat, lng, city),
      searchPhoton(q, lat, lng, city),
      searchNominatim(q, lat, lng, city),
    ]);

    // Deduplicar por nombre + proximidad y ordenar por cercanía real al usuario
    const merged: PlaceResult[] = [];
    for (const item of [...googleRes, ...photonRes, ...nomRes]) {
      const normName = item.nombre.toLowerCase().trim();
      const dup = merged.some(
        (m) =>
          m.nombre.toLowerCase().trim() === normName &&
          haversineKm(m.lat, m.lng, item.lat, item.lng) < 0.25
      );
      if (!dup) merged.push(item);
    }

    merged.sort((a, b) => a.distancia_km - b.distancia_km);

    return NextResponse.json({
      ok: true,
      results: merged.slice(0, 12),
    });
  } catch {
    return NextResponse.json({ ok: true, results: [], label: "" });
  }
}
