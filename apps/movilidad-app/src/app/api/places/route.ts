import { NextRequest, NextResponse } from "next/server";
import { haversineKm } from "@vekto/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const reverse = searchParams.get("reverse") === "1";
  const lat = Number(searchParams.get("lat") || 11.9344);
  const lng = Number(searchParams.get("lng") || -85.956);
  const q = String(searchParams.get("q") || "").trim();
  const city = String(searchParams.get("city") || "Granada").trim();

  const headers = {
    "User-Agent": "VektoDriveNicaragua/1.0 (https://vekto-drive-app.vercel.app)",
    "Accept-Language": "es-NI,es;q=0.9",
  };

  try {
    if (reverse) {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
      const res = await fetch(url, { headers, cache: "no-store" });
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

    // Viewbox ~15km alrededor de la ciudad o ubicación del usuario para priorizar cercanía
    const delta = 0.14;
    const viewbox = `${(lng - delta).toFixed(4)},${(lat + delta).toFixed(4)},${(lng + delta).toFixed(4)},${(lat - delta).toFixed(4)}`;
    const queryWithCity = q.toLowerCase().includes(city.toLowerCase()) ? q : `${q}, ${city}`;
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ni&limit=6&addressdetails=1&viewbox=${viewbox}&q=${encodeURIComponent(
      queryWithCity
    )}`;

    const res = await fetch(url, { headers, cache: "no-store" });
    if (!res.ok) return NextResponse.json({ ok: true, results: [] });

    const raw = (await res.json()) as Array<{
      place_id: number;
      name?: string;
      display_name: string;
      type?: string;
      lat: string;
      lon: string;
    }>;

    const results = raw
      .map((item) => {
        const itemLat = Number(item.lat);
        const itemLng = Number(item.lon);
        const shortName = item.name || item.display_name.split(",")[0];
        const shortRef = item.display_name.split(",").slice(0, 3).join(", ");
        return {
          id: `NOM-${item.place_id}`,
          nombre: shortName,
          referencia: shortRef,
          categoria: item.type ? item.type.replace(/_/g, " ") : "Lugar",
          lat: itemLat,
          lng: itemLng,
          distancia_km: haversineKm(lat, lng, itemLat, itemLng),
          fuente: "NOMINATIM" as const,
        };
      })
      .sort((a, b) => a.distancia_km - b.distancia_km);

    return NextResponse.json({ ok: true, results });
  } catch {
    return NextResponse.json({ ok: true, results: [], label: "" });
  }
}
