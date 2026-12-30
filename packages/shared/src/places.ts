// ============================================================================
// VEKTO DRIVE NICARAGUA — DIRECTORIO DE PUNTOS DE REFERENCIA CONOCIDOS
// Búsqueda instantánea por coincidencia de palabra y cercanía GPS (haversine)
// ============================================================================

import { haversineKm } from "./fareEngine.js";

export interface KnownLandmark {
  id: string;
  ciudad_id: string;
  nombre: string;
  categoria: string;
  referencia: string;
  lat: number;
  lng: number;
  keywords: string[];
}

export const NICARAGUA_LANDMARKS: KnownLandmark[] = [
  // ================= GRANADA (PILOTO INICIAL) =================
  {
    id: "GR-PARQUE",
    ciudad_id: "GRANADA",
    nombre: "Parque Central Colón / Catedral de Granada",
    categoria: "Centro",
    referencia: "Costado oeste del Parque Central, frente a la Catedral",
    lat: 11.9299,
    lng: -85.9557,
    keywords: ["parque", "central", "colon", "catedral", "centro", "plaza"],
  },
  {
    id: "GR-CALZADA",
    ciudad_id: "GRANADA",
    nombre: "Calle La Calzada",
    categoria: "Turismo",
    referencia: "Inicio peatonal de Calle La Calzada, frente a la Catedral",
    lat: 11.9298,
    lng: -85.9532,
    keywords: ["calzada", "calle", "restaurantes", "bares", "peatonal"],
  },
  {
    id: "GR-HOSPITAL",
    ciudad_id: "GRANADA",
    nombre: "Hospital Amistad Japón-Nicaragua",
    categoria: "Salud",
    referencia: "Portón principal de consulta externa, carretera a Masaya",
    lat: 11.9389,
    lng: -85.9739,
    keywords: ["hospital", "japon", "amistad", "emergencia", "salud", "clinica"],
  },
  {
    id: "GR-PUMA-INMACULADA",
    ciudad_id: "GRANADA",
    nombre: "Gasolinera Puma La Inmaculada",
    categoria: "Gasolinera",
    referencia: "Esquina de la Gasolinera Puma, entrada a Granada",
    lat: 11.9348,
    lng: -85.9665,
    keywords: ["gasolinera", "puma", "inmaculada", "entrada", "combustible"],
  },
  {
    id: "GR-UNO-ESCUDO",
    ciudad_id: "GRANADA",
    nombre: "Gasolinera Uno El Escudo",
    categoria: "Gasolinera",
    referencia: "Frente a Gasolinera Uno sobre la carretera principal",
    lat: 11.9324,
    lng: -85.9628,
    keywords: ["gasolinera", "uno", "escudo", "pronto", "combustible"],
  },
  {
    id: "GR-PETRONIC",
    ciudad_id: "GRANADA",
    nombre: "Gasolinera Petronic / Rotonda Entrada Granada",
    categoria: "Gasolinera",
    referencia: "Junto a la gasolinera en la entrada principal de Granada",
    lat: 11.9365,
    lng: -85.9702,
    keywords: ["gasolinera", "petronic", "rotonda", "entrada"],
  },
  {
    id: "GR-MERCADO",
    ciudad_id: "GRANADA",
    nombre: "Mercado Municipal de Granada",
    categoria: "Comercio",
    referencia: "Entrada principal del Mercado Municipal, calle Atravesada",
    lat: 11.9267,
    lng: -85.9565,
    keywords: ["mercado", "municipal", "compras", "atravesada"],
  },
  {
    id: "GR-POLVORA",
    ciudad_id: "GRANADA",
    nombre: "Fortaleza La Pólvora",
    categoria: "Referencia",
    referencia: "Frente al portón de Fortaleza La Pólvora, calle Real Xalteva",
    lat: 11.9311,
    lng: -85.9662,
    keywords: ["polvora", "fortaleza", "xalteva", "calle real"],
  },
  {
    id: "GR-MALECON",
    ciudad_id: "GRANADA",
    nombre: "Malecón / Centro Turístico de Granada",
    categoria: "Turismo",
    referencia: "Final de Calle La Calzada frente al Lago Cocibolca",
    lat: 11.9293,
    lng: -85.9447,
    keywords: ["malecon", "lago", "turistico", "cocibolca", "muelle"],
  },
  {
    id: "GR-ASESE",
    ciudad_id: "GRANADA",
    nombre: "Puerto Asese (Isletas de Granada)",
    categoria: "Turismo",
    referencia: "Entrada a Puerto Asese, parada de lanchas",
    lat: 11.9114,
    lng: -85.9278,
    keywords: ["puerto", "asese", "isletas", "lanchas", "peninsula"],
  },
  {
    id: "GR-LACOLONIA",
    ciudad_id: "GRANADA",
    nombre: "Supermercado La Colonia Granada",
    categoria: "Supermercado",
    referencia: "Parqueo principal de Supermercado La Colonia",
    lat: 11.9329,
    lng: -85.9636,
    keywords: ["colonia", "super", "supermercado", "compras"],
  },
  {
    id: "GR-MAXIPALI",
    ciudad_id: "GRANADA",
    nombre: "Maxi Palí Granada",
    categoria: "Supermercado",
    referencia: "Entrada principal de Maxi Palí, carretera hacia Masaya",
    lat: 11.9371,
    lng: -85.9718,
    keywords: ["maxi", "pali", "super", "supermercado"],
  },
  {
    id: "GR-MERCED",
    ciudad_id: "GRANADA",
    nombre: "Iglesia La Merced",
    categoria: "Referencia",
    referencia: "Esquina frente a Iglesia La Merced, Calle Real",
    lat: 11.9299,
    lng: -85.9598,
    keywords: ["iglesia", "merced", "torre", "calle real"],
  },
  {
    id: "GR-XALTEVA",
    ciudad_id: "GRANADA",
    nombre: "Parque e Iglesia Xalteva",
    categoria: "Referencia",
    referencia: "Costado norte del Parque Xalteva",
    lat: 11.9304,
    lng: -85.9634,
    keywords: ["xalteva", "parque", "iglesia", "muros"],
  },
  {
    id: "GR-GUADALUPE",
    ciudad_id: "GRANADA",
    nombre: "Iglesia Guadalupe",
    categoria: "Referencia",
    referencia: "Frente a Iglesia Guadalupe, sobre Calle La Calzada",
    lat: 11.9295,
    lng: -85.9498,
    keywords: ["guadalupe", "iglesia", "calzada"],
  },
  {
    id: "GR-BUS-MGA",
    ciudad_id: "GRANADA",
    nombre: "Terminal de Microbuses a Managua (UCA)",
    categoria: "Transporte",
    referencia: "Frente a la terminal de microbuses expresos hacia Managua",
    lat: 11.9336,
    lng: -85.9593,
    keywords: ["terminal", "bus", "buses", "microbus", "managua", "uca", "parada"],
  },
  {
    id: "GR-BUS-RIVAS",
    ciudad_id: "GRANADA",
    nombre: "Terminal de Buses a Masaya y Rivas",
    categoria: "Transporte",
    referencia: "Costado sur del Mercado, salida de buses interurbanos",
    lat: 11.9254,
    lng: -85.9571,
    keywords: ["terminal", "buses", "masaya", "rivas", "nandaime", "mercado"],
  },
  {
    id: "GR-ESTADIO",
    ciudad_id: "GRANADA",
    nombre: "Estadio Roque Tadeo Zavala",
    categoria: "Deporte",
    referencia: "Entrada principal del Estadio de Béisbol de Granada",
    lat: 11.9359,
    lng: -85.9574,
    keywords: ["estadio", "beisbol", "roque", "tadeo", "zavala", "tiburones"],
  },
  {
    id: "GR-SALESIANO",
    ciudad_id: "GRANADA",
    nombre: "Colegio Salesiano San Juan Bosco",
    categoria: "Educación",
    referencia: "Portón principal del Colegio Salesiano",
    lat: 11.9332,
    lng: -85.9562,
    keywords: ["colegio", "salesiano", "escuela", "bosco", "capilla"],
  },
  {
    id: "GR-SANFRANCISCO",
    ciudad_id: "GRANADA",
    nombre: "Convento e Iglesia San Francisco",
    categoria: "Turismo",
    referencia: "Frente a las gradas del Convento San Francisco",
    lat: 11.9317,
    lng: -85.9535,
    keywords: ["convento", "san francisco", "museo", "iglesia"],
  },
  {
    id: "GR-VILLA-SANDINO",
    ciudad_id: "GRANADA",
    nombre: "Villa Sandino / Reparto San Ignacio",
    categoria: "Barrio",
    referencia: "Entrada principal de Villa Sandino, parada de caponeras",
    lat: 11.9219,
    lng: -85.9631,
    keywords: ["villa", "sandino", "barrio", "reparto", "san ignacio"],
  },
  {
    id: "GR-DOMINGAZO",
    ciudad_id: "GRANADA",
    nombre: "Barrio El Domingazo / Pancasán",
    categoria: "Barrio",
    referencia: "Esquina principal del Barrio El Domingazo",
    lat: 11.9261,
    lng: -85.9648,
    keywords: ["domingazo", "pancasan", "barrio"],
  },
  // ================= REFERENCIAS OTRAS CIUDADES DE NICARAGUA =================
  {
    id: "MGA-METRO",
    ciudad_id: "MANAGUA",
    nombre: "Metrocentro Managua",
    categoria: "Comercio",
    referencia: "Entrada principal frente a la Rotonda Rubén Darío",
    lat: 12.1282,
    lng: -86.2651,
    keywords: ["metrocentro", "rotonda", "managua", "mall"],
  },
  {
    id: "MSY-PARQUE",
    ciudad_id: "MASAYA",
    nombre: "Parque Central de Masaya",
    categoria: "Centro",
    referencia: "Frente a la Parroquia Nuestra Señora de la Asunción",
    lat: 11.9744,
    lng: -86.0942,
    keywords: ["parque", "masaya", "central", "iglesia"],
  },
  {
    id: "LE-CATEDRAL",
    ciudad_id: "LEON",
    nombre: "Catedral de León / Parque Central",
    categoria: "Centro",
    referencia: "Frente al atrio principal de la Catedral de León",
    lat: 12.4352,
    lng: -86.8781,
    keywords: ["catedral", "leon", "parque", "central"],
  },
  {
    id: "ES-PARQUE",
    ciudad_id: "ESTELI",
    nombre: "Parque Central 16 de Julio, Estelí",
    categoria: "Centro",
    referencia: "Frente a la Catedral de Estelí, costado oeste",
    lat: 13.0918,
    lng: -86.3538,
    keywords: ["parque", "esteli", "catedral", "central"],
  },
  {
    id: "ES-MULTI",
    ciudad_id: "ESTELI",
    nombre: "Multicentro Estelí",
    categoria: "Comercio",
    referencia: "Entrada principal frente a la parada de taxis",
    lat: 13.1068,
    lng: -86.3602,
    keywords: ["multicentro", "esteli", "mall", "compras"],
  },
  {
    id: "MT-PARQUE",
    ciudad_id: "MATAGALPA",
    nombre: "Parque Morazán / Catedral Matagalpa",
    categoria: "Centro",
    referencia: "Frente a la Catedral de Matagalpa",
    lat: 12.9256,
    lng: -85.9175,
    keywords: ["parque", "morazan", "catedral", "matagalpa"],
  },
  {
    id: "RI-PARQUE",
    ciudad_id: "RIVAS",
    nombre: "Parque Central Evaristo Carazo, Rivas",
    categoria: "Centro",
    referencia: "Frente a la Parroquia San Pedro, centro de Rivas",
    lat: 11.4372,
    lng: -85.8263,
    keywords: ["parque", "rivas", "central", "iglesia"],
  },
];

function normalizeQuery(str: string): string {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export interface LandmarkSearchResult extends KnownLandmark {
  distancia_km: number;
  fuente: "LOCAL" | "NOMINATIM";
}

/**
 * Busca puntos de referencia conocidos por coincidencia de palabra
 * y los ordena por cercanía GPS respecto a `refLat, refLng`.
 */
export function searchKnownLandmarks(params: {
  query: string;
  ciudadId?: string;
  refLat: number;
  refLng: number;
  limit?: number;
}): LandmarkSearchResult[] {
  const { query, ciudadId, refLat, refLng, limit = 8 } = params;
  const q = normalizeQuery(query);

  const scoped = NICARAGUA_LANDMARKS.filter((l) => {
    if (ciudadId && l.ciudad_id !== ciudadId && !q) return false;
    if (!q) return !ciudadId || l.ciudad_id === ciudadId;
    const haystack = normalizeQuery(
      `${l.nombre} ${l.referencia} ${l.categoria} ${l.keywords.join(" ")} ${l.ciudad_id}`
    );
    const tokens = q.split(/\s+/).filter(Boolean);
    return tokens.every((tok) => haystack.includes(tok));
  });

  const withDistance: LandmarkSearchResult[] = scoped.map((l) => ({
    ...l,
    distancia_km: haversineKm(refLat, refLng, l.lat, l.lng),
    fuente: "LOCAL",
  }));

  withDistance.sort((a, b) => {
    // Priorizar misma ciudad y luego distancia más cercana
    const aSame = ciudadId && a.ciudad_id === ciudadId ? 0 : 1;
    const bSame = ciudadId && b.ciudad_id === ciudadId ? 0 : 1;
    if (aSame !== bSame) return aSame - bSame;
    return a.distancia_km - b.distancia_km;
  });

  return withDistance.slice(0, limit);
}

/**
 * Encuentra el punto de referencia conocido más cercano a unas coordenadas GPS
 * (ideal al activar "Mi Ubicación" o al arrastrar el pin manualmente en el mapa).
 */
export function findNearestLandmark(
  lat: number,
  lng: number,
  ciudadId?: string
): LandmarkSearchResult | null {
  const candidates = NICARAGUA_LANDMARKS.filter(
    (l) => !ciudadId || l.ciudad_id === ciudadId
  );
  const pool = candidates.length > 0 ? candidates : NICARAGUA_LANDMARKS;
  let best: LandmarkSearchResult | null = null;
  for (const item of pool) {
    const d = haversineKm(lat, lng, item.lat, item.lng);
    if (!best || d < best.distancia_km) {
      best = { ...item, distancia_km: d, fuente: "LOCAL" };
    }
  }
  return best;
}
