"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import { Plus, Minus, Crosshair } from "lucide-react";

export interface MapMarkerPoint {
  lat: number;
  lng: number;
  label?: string;
}

interface InteractiveMapProps {
  center: [number, number];
  origin?: MapMarkerPoint | null;
  stops?: MapMarkerPoint[];
  destination?: MapMarkerPoint | null;
  driverLocation?: MapMarkerPoint | null;
  routeGeometry?: Array<[number, number]>;
  routeColor?: string;
  accentColor?: string;
  darkTiles?: boolean;
  draggablePins?: boolean;
  onMapClick?: (lat: number, lng: number) => void;
  onOriginDragEnd?: (lat: number, lng: number) => void;
  onStopDragEnd?: (index: number, lat: number, lng: number) => void;
  onDestinationDragEnd?: (lat: number, lng: number) => void;
  className?: string;
}

function createPinIcon(kind: "ORIGIN" | "DEST" | "DRIVER" | "STOP", stopIndex?: number) {
  if (kind === "ORIGIN") {
    return L.divIcon({
      className: "vekto-pin-origin",
      html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:40px;height:40px;cursor:grab;">
        <div style="position:absolute;inset:0;border-radius:9999px;background:rgba(5,150,105,0.28);"></div>
        <div style="width:24px;height:24px;border-radius:9999px;background:#059669;color:#FFFFFF;font-weight:900;font-size:12px;display:flex;align-items:center;justify-content:center;border:3px solid #FFFFFF;box-shadow:0 4px 14px rgba(11,17,32,0.45);">A</div>
      </div>`,
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });
  }
  if (kind === "STOP") {
    const num = (stopIndex ?? 0) + 1;
    return L.divIcon({
      className: "vekto-pin-stop",
      html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:#F59E0B;color:#0B1120;font-weight:900;font-size:12px;border:3px solid #FFFFFF;box-shadow:0 6px 16px rgba(11,17,32,0.45);cursor:grab;">${num}</div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });
  }
  if (kind === "DEST") {
    return L.divIcon({
      className: "vekto-pin-dest",
      html: `<div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:12px;background:#0B1120;color:#B4F000;font-weight:900;font-size:13px;border:2.5px solid #B4F000;box-shadow:0 8px 20px rgba(11,17,32,0.45);cursor:grab;">B</div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });
  }
  return L.divIcon({
    className: "vekto-pin-driver",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:#0EA5E9;color:#FFFFFF;font-size:16px;border:3px solid #FFFFFF;box-shadow:0 6px 18px rgba(14,165,233,0.5);">🛵</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });
}

const OSM_TILE_PRIMARY = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_TILE_FALLBACK = "https://a.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png";

export default function InteractiveMap({
  center,
  origin,
  stops = [],
  destination,
  driverLocation,
  routeGeometry,
  routeColor = "#0EA5E9",
  darkTiles = false,
  draggablePins = true,
  onMapClick,
  onOriginDragEnd,
  onStopDragEnd,
  onDestinationDragEnd,
  className = "h-full w-full",
}: InteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  // Protege el zoom/paneo manual del usuario: NUNCA re-encuadra si el usuario hizo zoom o movió el mapa
  const userInteractedRef = useRef(false);
  const hasInitialFitRef = useRef(false);
  const lastCityKeyRef = useRef("");
  const lastBoundsRef = useRef<Array<[number, number]>>([]);

  const onClickRef = useRef(onMapClick);
  const onOriginDragRef = useRef(onOriginDragEnd);
  const onStopDragRef = useRef(onStopDragEnd);
  const onDestDragRef = useRef(onDestinationDragEnd);
  onClickRef.current = onMapClick;
  onOriginDragRef.current = onOriginDragEnd;
  onStopDragRef.current = onStopDragEnd;
  onDestDragRef.current = onDestinationDragEnd;

  // Inicializar Leaflet una sola vez
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom: 15,
      minZoom: 7,
      maxZoom: 19,
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: true,
      touchZoom: true,
      doubleClickZoom: true,
      pinchZoom: true,
    } as L.MapOptions);

    const tiles = L.tileLayer(OSM_TILE_PRIMARY, {
      maxZoom: 19,
      keepBuffer: 6,
      updateWhenIdle: false,
    }).addTo(map);

    let tileErrors = 0;
    let switchedFallback = false;
    tiles.on("tileerror", () => {
      tileErrors++;
      if (!switchedFallback && tileErrors >= 3) {
        switchedFallback = true;
        tiles.setUrl(OSM_TILE_FALLBACK);
      }
    });
    tileLayerRef.current = tiles;

    // Si el usuario hace zoom o arrastra el mapa, respetamos su vista al 100%
    map.on("zoomstart", () => {
      userInteractedRef.current = true;
    });
    map.on("dragstart", () => {
      userInteractedRef.current = true;
    });

    map.on("click", (e: L.LeafletMouseEvent) => {
      userInteractedRef.current = true;
      if (onClickRef.current) {
        onClickRef.current(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      }
    });

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      tileLayerRef.current?.redraw();
    });
    ro.observe(containerRef.current);

    const initPaintTimer = setTimeout(() => {
      map.invalidateSize({ animate: false });
      tileLayerRef.current?.redraw();
    }, 150);

    return () => {
      clearTimeout(initPaintTimer);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Asegurar que el mapa siempre recargue sus mosaicos al cambiar de estado (ej. al cancelar un viaje)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = setTimeout(() => {
      map.invalidateSize({ animate: false });
      tileLayerRef.current?.redraw();
    }, 120);
    return () => clearTimeout(t);
  }, [draggablePins]);

  // Re-centrar únicamente cuando el usuario cambia a otra ciudad
  const cityKey = `${center[0].toFixed(4)},${center[1].toFixed(4)}`;
  useEffect(() => {
    if (lastCityKeyRef.current && lastCityKeyRef.current !== cityKey) {
      userInteractedRef.current = false;
      hasInitialFitRef.current = false;
    }
    lastCityKeyRef.current = cityKey;
  }, [cityKey]);

  // Claves primitivas estables para evitar redibujos innecesarios en cada tick de 1 segundo
  const originLat = origin?.lat ?? null;
  const originLng = origin?.lng ?? null;
  const originLabel = origin?.label ?? "";
  const destLat = destination?.lat ?? null;
  const destLng = destination?.lng ?? null;
  const destLabel = destination?.label ?? "";
  const drvLat = driverLocation?.lat ?? null;
  const drvLng = driverLocation?.lng ?? null;
  const drvLabel = driverLocation?.label ?? "";
  const stopsKey = JSON.stringify(stops.map((s) => [s.lat, s.lng, s.label || ""]));
  const routeKey = routeGeometry
    ? `${routeGeometry.length}:${routeGeometry[0]?.[0] ?? 0}:${routeGeometry[routeGeometry.length - 1]?.[0] ?? 0}`
    : "";

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: Array<[number, number]> = [];

    if (routeGeometry && routeGeometry.length >= 2) {
      L.polyline(routeGeometry, {
        color: "#0B1120",
        weight: 8,
        opacity: darkTiles ? 0.6 : 0.2,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(group);

      L.polyline(routeGeometry, {
        color: routeColor,
        weight: 4.5,
        opacity: 0.98,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(group);
      routeGeometry.forEach((pt) => boundsPoints.push(pt));
    }

    if (originLat !== null && originLng !== null) {
      const originMarker = L.marker([originLat, originLng], {
        icon: createPinIcon("ORIGIN"),
        draggable: draggablePins,
      })
        .bindPopup(originLabel || "Punto A — Recogida (arrastrá para ajustar)")
        .addTo(group);

      if (draggablePins) {
        originMarker.on("dragend", () => {
          const pos = originMarker.getLatLng();
          userInteractedRef.current = true;
          onOriginDragRef.current?.(
            Number(pos.lat.toFixed(6)),
            Number(pos.lng.toFixed(6))
          );
        });
      }
      boundsPoints.push([originLat, originLng]);
    }

    stops.forEach((st, idx) => {
      const stopMarker = L.marker([st.lat, st.lng], {
        icon: createPinIcon("STOP", idx),
        draggable: draggablePins,
      })
        .bindPopup(st.label || `Parada ${idx + 1} (arrastrá para ajustar)`)
        .addTo(group);

      if (draggablePins) {
        stopMarker.on("dragend", () => {
          const pos = stopMarker.getLatLng();
          userInteractedRef.current = true;
          onStopDragRef.current?.(
            idx,
            Number(pos.lat.toFixed(6)),
            Number(pos.lng.toFixed(6))
          );
        });
      }
      boundsPoints.push([st.lat, st.lng]);
    });

    if (destLat !== null && destLng !== null) {
      const destMarker = L.marker([destLat, destLng], {
        icon: createPinIcon("DEST"),
        draggable: draggablePins,
      })
        .bindPopup(destLabel || "Punto B — Destino (arrastrá para ajustar)")
        .addTo(group);

      if (draggablePins) {
        destMarker.on("dragend", () => {
          const pos = destMarker.getLatLng();
          userInteractedRef.current = true;
          onDestDragRef.current?.(
            Number(pos.lat.toFixed(6)),
            Number(pos.lng.toFixed(6))
          );
        });
      }
      boundsPoints.push([destLat, destLng]);
    }

    if (drvLat !== null && drvLng !== null && drvLat !== 0) {
      L.marker([drvLat, drvLng], {
        icon: createPinIcon("DRIVER"),
      })
        .bindPopup(drvLabel || "Conductor en camino")
        .addTo(group);
      boundsPoints.push([drvLat, drvLng]);
    }

    lastBoundsRef.current = boundsPoints;

    // Solo encuadrar automáticamente la primera vez (o al cambiar de ciudad), NUNCA sobreescribir el zoom del usuario
    if (!hasInitialFitRef.current && !userInteractedRef.current && boundsPoints.length > 0) {
      hasInitialFitRef.current = true;
      if (boundsPoints.length >= 2) {
        const isDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
        map.fitBounds(L.latLngBounds(boundsPoints), {
          paddingTopLeft: isDesktop ? [460, 75] : [36, 70],
          paddingBottomRight: [36, 48],
          maxZoom: 16,
          animate: false,
        });
      } else {
        map.setView(boundsPoints[0], 15, { animate: false });
      }
    }
  }, [
    originLat,
    originLng,
    originLabel,
    destLat,
    destLng,
    destLabel,
    drvLat,
    drvLng,
    drvLabel,
    stopsKey,
    routeKey,
    routeColor,
    darkTiles,
    draggablePins,
  ]);

  function handleZoomIn() {
    userInteractedRef.current = true;
    mapRef.current?.zoomIn();
  }

  function handleZoomOut() {
    userInteractedRef.current = true;
    mapRef.current?.zoomOut();
  }

  function handleRecenterRoute() {
    const map = mapRef.current;
    const pts = lastBoundsRef.current;
    if (!map || pts.length === 0) return;
    if (pts.length >= 2) {
      const isDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
      map.fitBounds(L.latLngBounds(pts), {
        paddingTopLeft: isDesktop ? [460, 75] : [36, 70],
        paddingBottomRight: [36, 48],
        maxZoom: 16,
      });
    } else {
      map.setView(pts[0], 16);
    }
  }

  return (
    <div className={className.includes("absolute") ? className : `relative ${className}`}>
      <div
        ref={containerRef}
        className={`absolute inset-0 h-full w-full ${darkTiles ? "vekto-map-dark" : "vekto-map-light"}`}
      />
      {/* Controles limpios de Zoom (+ / -) y Centrar Ruta (respetan siempre el zoom manual) */}
      <div className="absolute right-3 top-14 z-[400] flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Acercar mapa"
          title="Acercar (+)"
          className="h-9 w-9 rounded-xl bg-[#0B1120]/90 hover:bg-[#0B1120] text-white border border-white/15 shadow-lg flex items-center justify-center cursor-pointer"
        >
          <Plus className="h-4 w-4 text-[#B4F000]" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Alejar mapa"
          title="Alejar (−)"
          className="h-9 w-9 rounded-xl bg-[#0B1120]/90 hover:bg-[#0B1120] text-white border border-white/15 shadow-lg flex items-center justify-center cursor-pointer"
        >
          <Minus className="h-4 w-4 text-white" />
        </button>
        <button
          type="button"
          onClick={handleRecenterRoute}
          aria-label="Centrar ruta completa"
          title="Ver ruta completa"
          className="h-9 w-9 rounded-xl bg-[#0B1120]/90 hover:bg-[#0B1120] text-[#0EA5E9] border border-white/15 shadow-lg flex items-center justify-center cursor-pointer"
        >
          <Crosshair className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
