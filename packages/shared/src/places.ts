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
  // ================= COMERCIOS, BANCOS, FARMACIAS, RESTAURANTES Y HOTELES GRANADA =================
  {
    id: "GR-BAC",
    ciudad_id: "GRANADA",
    nombre: "BAC Credomatic Granada",
    categoria: "Banco",
    referencia: "Costado norte del Parque Central, frente a Plaza Independencia",
    lat: 11.9306,
    lng: -85.9562,
    keywords: ["bac", "credomatic", "banco", "atm", "cajero"],
  },
  {
    id: "GR-BANPRO",
    ciudad_id: "GRANADA",
    nombre: "Banpro Sucursal Granada",
    categoria: "Banco",
    referencia: "Calle Real Xalteva, a media cuadra del Parque Central",
    lat: 11.9301,
    lng: -85.9571,
    keywords: ["banpro", "banco", "atm", "cajero"],
  },
  {
    id: "GR-LAFISE",
    ciudad_id: "GRANADA",
    nombre: "Banco LAFISE Bancentro Granada",
    categoria: "Banco",
    referencia: "Calle Atravesada, frente a Plaza Comercial",
    lat: 11.9292,
    lng: -85.9568,
    keywords: ["lafise", "bancentro", "banco", "cajero"],
  },
  {
    id: "GR-FICOHSA",
    ciudad_id: "GRANADA",
    nombre: "Banco Ficohsa Granada",
    categoria: "Banco",
    referencia: "Esquina comercial Calle Atravesada, centro de Granada",
    lat: 11.9288,
    lng: -85.9572,
    keywords: ["ficohsa", "banco", "cajero"],
  },
  {
    id: "GR-PALI-CENTRO",
    ciudad_id: "GRANADA",
    nombre: "Supermercado Palí Granada Centro",
    categoria: "Supermercado",
    referencia: "Calle Atravesada, 2 cuadras al sur del Parque Central",
    lat: 11.9278,
    lng: -85.9567,
    keywords: ["pali", "super", "supermercado", "compras"],
  },
  {
    id: "GR-TIPTOP",
    ciudad_id: "GRANADA",
    nombre: "Pollo Tip-Top Granada",
    categoria: "Restaurante",
    referencia: "Esquina Calle Atravesada, zona comercial centro",
    lat: 11.9295,
    lng: -85.9576,
    keywords: ["tiptop", "tip top", "pollo", "restaurante", "comida"],
  },
  {
    id: "GR-ZAGUAN",
    ciudad_id: "GRANADA",
    nombre: "Restaurante El Zaguán",
    categoria: "Restaurante",
    referencia: "Detrás de la Catedral, Calle Cervantes",
    lat: 11.9291,
    lng: -85.9546,
    keywords: ["zaguan", "restaurante", "carnes", "asados", "catedral"],
  },
  {
    id: "GR-GARDEN-CAFE",
    ciudad_id: "GRANADA",
    nombre: "The Garden Café Granada",
    categoria: "Café",
    referencia: "Calle Libertad, esquina 1 cuadra al norte del Parque Central",
    lat: 11.9311,
    lng: -85.9554,
    keywords: ["garden", "cafe", "cafeteria", "desayuno", "restaurante"],
  },
  {
    id: "GR-SONRISAS",
    ciudad_id: "GRANADA",
    nombre: "Café de las Sonrisas",
    categoria: "Café",
    referencia: "Calle Real Xalteva, hamacas y café",
    lat: 11.9302,
    lng: -85.9612,
    keywords: ["sonrisas", "cafe", "hamacas", "xalteva"],
  },
  {
    id: "GR-PIZZAHUT",
    ciudad_id: "GRANADA",
    nombre: "Pizza Hut / Comidas Rápidas Granada",
    categoria: "Comida Rápida",
    referencia: "Zona comercial Calle Atravesada, centro",
    lat: 11.9315,
    lng: -85.9592,
    keywords: ["pizza", "hut", "comida", "rapida", "restaurante"],
  },
  {
    id: "GR-HOTEL-DARIO",
    ciudad_id: "GRANADA",
    nombre: "Hotel Darío Granada",
    categoria: "Hotel",
    referencia: "Sobre Calle La Calzada, a media cuadra de la Catedral",
    lat: 11.9297,
    lng: -85.9539,
    keywords: ["hotel", "dario", "calzada", "hospedaje"],
  },
  {
    id: "GR-HOTEL-ALHAMBRA",
    ciudad_id: "GRANADA",
    nombre: "Hotel Alhambra Granada",
    categoria: "Hotel",
    referencia: "Costado oeste del Parque Central Colón",
    lat: 11.9301,
    lng: -85.9565,
    keywords: ["hotel", "alhambra", "parque", "hospedaje"],
  },
  {
    id: "GR-HOTEL-PLAZA-COLON",
    ciudad_id: "GRANADA",
    nombre: "Hotel Plaza Colón",
    categoria: "Hotel",
    referencia: "Frente al Parque Central Colón, costado oeste",
    lat: 11.9297,
    lng: -85.9565,
    keywords: ["hotel", "plaza", "colon", "parque"],
  },
  {
    id: "GR-FARMACIA-SABA",
    ciudad_id: "GRANADA",
    nombre: "Farmacia Saba Granada",
    categoria: "Farmacia",
    referencia: "Calle Atravesada, frente a zona bancaria",
    lat: 11.9286,
    lng: -85.9569,
    keywords: ["farmacia", "saba", "medicinas", "salud"],
  },
  {
    id: "GR-FARMACIA-KIELSA",
    ciudad_id: "GRANADA",
    nombre: "Farmacia Kielsa Granada",
    categoria: "Farmacia",
    referencia: "Calle Real Xalteva, contiguo a La Merced",
    lat: 11.9299,
    lng: -85.9591,
    keywords: ["farmacia", "kielsa", "medicinas", "salud"],
  },
  {
    id: "GR-FARMACIA-VALUE",
    ciudad_id: "GRANADA",
    nombre: "Farmacia Value Granada",
    categoria: "Farmacia",
    referencia: "Cerca de Supermercado La Colonia, entrada a Granada",
    lat: 11.9331,
    lng: -85.9641,
    keywords: ["farmacia", "value", "medicinas", "colonia"],
  },
  {
    id: "GR-SINSA",
    ciudad_id: "GRANADA",
    nombre: "SINSA Ferretería Granada",
    categoria: "Ferretería",
    referencia: "Carretera Granada-Masaya, entrada principal",
    lat: 11.9355,
    lng: -85.9682,
    keywords: ["sinsa", "ferreteria", "construccion", "tienda"],
  },
  {
    id: "GR-GALLO",
    ciudad_id: "GRANADA",
    nombre: "El Gallo Más Gallo Granada",
    categoria: "Comercio",
    referencia: "Calle Atravesada, zona comercial",
    lat: 11.9282,
    lng: -85.9568,
    keywords: ["gallo", "electrodomesticos", "tienda", "comercio"],
  },
  {
    id: "GR-CURACAO",
    ciudad_id: "GRANADA",
    nombre: "La Curacao Granada",
    categoria: "Comercio",
    referencia: "Calle Atravesada, 1 cuadra al sur del Parque",
    lat: 11.9285,
    lng: -85.9566,
    keywords: ["curacao", "electrodomesticos", "tienda", "comercio"],
  },
  {
    id: "GR-ALCALDIA",
    ciudad_id: "GRANADA",
    nombre: "Alcaldía Municipal de Granada",
    categoria: "Institución",
    referencia: "Costado sur del Parque Central Colón",
    lat: 11.9292,
    lng: -85.9557,
    keywords: ["alcaldia", "municipal", "parque", "tramites"],
  },
  {
    id: "GR-POLICIA",
    ciudad_id: "GRANADA",
    nombre: "Policía Nacional de Granada",
    categoria: "Institución",
    referencia: "Calle Real Xalteva, contiguo a Fortaleza La Pólvora",
    lat: 11.9313,
    lng: -85.9655,
    keywords: ["policia", "nacional", "delegacion", "seguridad", "record"],
  },
  {
    id: "GR-CRUZROJA",
    ciudad_id: "GRANADA",
    nombre: "Cruz Roja / Cruz Blanca Granada",
    categoria: "Salud",
    referencia: "Zona norte del centro, entrada a Granada",
    lat: 11.9327,
    lng: -85.9605,
    keywords: ["cruz", "roja", "blanca", "ambulancia", "emergencia"],
  },
  {
    id: "GR-INATEC",
    ciudad_id: "GRANADA",
    nombre: "INATEC / Escuela Hotel Casa Luxemburgo",
    categoria: "Educación",
    referencia: "Centro Tecnológico de Granada",
    lat: 11.9341,
    lng: -85.9621,
    keywords: ["inatec", "tecnologico", "escuela", "curso"],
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
