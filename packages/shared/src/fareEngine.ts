// ============================================================================
// VEKTO DRIVE NICARAGUA — MOTOR DE TARIFAS POR KILÓMETRO Y RUTAS OSRM
// ============================================================================
// Tarifa transparente por defecto (editable en vivo por ciudad en Admin):
// • Moto:  C$20 por kilómetro
// • Carro: C$40 por kilómetro (+ recargo opcional A/C)

import type {
  CityConfig,
  FareEstimateBreakdown,
  RouteCalculationResult,
  ServiceType,
} from "./types.js";

export function roundCordobas(amount: number, multiple = 5): number {
  const step = Number(multiple) || 5;
  if (step <= 1) return Math.round(amount);
  return Math.round(amount / step) * step;
}

export function formatCordobas(amount: number): string {
  const rounded = Math.round(Number(amount || 0));
  return `C$${rounded.toLocaleString("es-NI")}`;
}

export function formatUsdRef(amountNio: number, exchangeRate = 36.62): string {
  const rate = exchangeRate > 0 ? exchangeRate : 36.62;
  const usd = Number(amountNio || 0) / rate;
  return `US$${usd.toFixed(2)}`;
}

/**
 * Fórmula transparente de tarifa por kilómetro:
 * tarifa = max(tarifa_min, tarifa_base + (distancia_km * precio_km) + recargo_ac)
 */
export function calculateFareEstimate(params: {
  city: CityConfig;
  serviceType: ServiceType;
  distanciaKm: number;
  duracionMin?: number;
  roundingMultiple?: number;
  exchangeRateUsdNio?: number;
  minOfferPct?: number;
  maxOfferPct?: number;
}): FareEstimateBreakdown {
  const {
    city,
    serviceType,
    roundingMultiple = 5,
    exchangeRateUsdNio = 36.62,
    minOfferPct = 80,
    maxOfferPct = 200,
  } = params;

  const km = Math.max(0.2, Number(params.distanciaKm || 0));
  const duracionMin = Math.max(2, Math.round(params.duracionMin ?? km * 2.7));

  let tarifaBase = 0;
  let precioKm = 20;
  let tarifaMin = 20;
  let recargoAc = 0;

  if (serviceType === "CARRO" || serviceType === "CARRO_AC") {
    tarifaBase = Number(city.tarifa_base_carro_nio || 0);
    precioKm = Number(city.precio_km_carro_nio || 40);
    tarifaMin = Number(city.tarifa_min_carro_nio || 40);
    if (serviceType === "CARRO_AC") {
      recargoAc = Number(city.recargo_carro_ac_nio || 10);
    }
  } else if (serviceType === "ENVIO_MOTO") {
    tarifaBase = Number(city.tarifa_base_moto_nio || 0);
    precioKm = Number(city.precio_km_envio_moto_nio || 20);
    tarifaMin = Number(city.tarifa_min_moto_nio || 20);
  } else {
    tarifaBase = Number(city.tarifa_base_moto_nio || 0);
    precioKm = Number(city.precio_km_moto_nio || 20);
    tarifaMin = Number(city.tarifa_min_moto_nio || 20);
  }

  const rawTotal = Math.max(tarifaMin, tarifaBase + km * precioKm + recargoAc);
  const suggested = roundCordobas(rawTotal, roundingMultiple);
  const usdRef = Number((suggested / (exchangeRateUsdNio || 36.62)).toFixed(2));
  const ofertaMin = Math.max(
    tarifaMin,
    roundCordobas((suggested * minOfferPct) / 100, roundingMultiple)
  );
  const ofertaMax = roundCordobas((suggested * maxOfferPct) / 100, roundingMultiple);

  const labelSvc =
    serviceType === "CARRO_AC"
      ? "Carro A/C"
      : serviceType === "CARRO"
      ? "Carro"
      : serviceType === "ENVIO_MOTO"
      ? "Envío Moto"
      : "Moto";

  const acPart = recargoAc > 0 ? ` + C$${recargoAc} A/C` : "";
  const basePart = tarifaBase > 0 ? `C$${tarifaBase} base + ` : "";
  const desgloseTexto = `${labelSvc}: ${formatCordobas(suggested)} (${basePart}${km.toFixed(1)} km × C$${precioKm}/km${acPart})`;

  return {
    tipo_servicio: serviceType,
    distancia_km: Number(km.toFixed(2)),
    duracion_min: duracionMin,
    tarifa_base_nio: tarifaBase,
    precio_km_aplicado_nio: precioKm,
    tarifa_min_nio: tarifaMin,
    recargo_ac_nio: recargoAc,
    tarifa_sin_redondeo_nio: Number(rawTotal.toFixed(2)),
    tarifa_sugerida_nio: suggested,
    tarifa_usd_ref: usdRef,
    oferta_min_permitida_nio: ofertaMin,
    oferta_max_permitida_nio: ofertaMax,
    desglose_texto: desgloseTexto,
  };
}

export function calculateAllServiceFares(params: {
  city: CityConfig;
  distanciaKm: number;
  duracionMin?: number;
  roundingMultiple?: number;
  exchangeRateUsdNio?: number;
  minOfferPct?: number;
  maxOfferPct?: number;
}): Record<ServiceType, FareEstimateBreakdown> {
  const services: ServiceType[] = ["MOTO", "CARRO", "CARRO_AC", "ENVIO_MOTO"];
  const result = {} as Record<ServiceType, FareEstimateBreakdown>;
  for (const svc of services) {
    result[svc] = calculateFareEstimate({ ...params, serviceType: svc });
  }
  return result;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // Factor vial urbano ~1.28x sobre línea recta como respaldo cuando no hay OSRM
  return Number((R * c * 1.28).toFixed(2));
}

/**
 * Calcula ruta real por calles usando OSRM (gratis para piloto Nicaragua).
 * Si la red está intermitente (3G/offline), cae de forma resiliente a Haversine vial.
 */
export async function calculateRoadRoute(
  points: Array<{ lat: number; lng: number }>,
  osrmBaseUrl = "https://router.project-osrm.org"
): Promise<RouteCalculationResult> {
  if (points.length < 2) {
    return {
      distancia_km: 1,
      duracion_min: 4,
      geometry: points.map((p) => [p.lat, p.lng]),
      fuente: "HAVERSINE_FALLBACK",
    };
  }

  try {
    const coords = points.map((p) => `${p.lng},${p.lat}`).join(";");
    const url = `${osrmBaseUrl.replace(/\/$/, "")}/route/v1/driving/${coords}?overview=full&geometries=geojson`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        routes?: Array<{
          distance: number;
          duration: number;
          geometry?: { coordinates?: Array<[number, number]> };
        }>;
      };
      const route = json.routes?.[0];
      if (route && route.distance > 0) {
        const geometry: Array<[number, number]> = (route.geometry?.coordinates || []).map(
          ([lng, lat]) => [lat, lng]
        );
        return {
          distancia_km: Number(Math.max(0.2, route.distance / 1000).toFixed(2)),
          duracion_min: Math.max(2, Math.round(route.duration / 60)),
          geometry: geometry.length >= 2 ? geometry : points.map((p) => [p.lat, p.lng]),
          fuente: "OSRM",
        };
      }
    }
  } catch {
    // Respaldo resiliente para zonas con cobertura 3G/4G intermitente
  }

  let totalKm = 0;
  for (let i = 0; i < points.length - 1; i++) {
    totalKm += haversineKm(points[i].lat, points[i].lng, points[i + 1].lat, points[i + 1].lng);
  }
  const safeKm = Math.max(0.3, Number(totalKm.toFixed(2)));
  return {
    distancia_km: safeKm,
    duracion_min: Math.max(3, Math.round(safeKm * 2.8)),
    geometry: points.map((p) => [p.lat, p.lng]),
    fuente: "HAVERSINE_FALLBACK",
  };
}
