"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";

export interface MapMarkerPoint {
  lat: number;
  lng: number;
  label?: string;
}

interface InteractiveMapProps {
  center: [number, number];
  origin?: MapMarkerPoint | null;
  destination?: MapMarkerPoint | null;
  driverLocation?: MapMarkerPoint | null;
  routeGeometry?: Array<[number, number]>;
  routeColor?: string;
  accentColor?: string;
  darkTiles?: boolean;
  draggablePins?: boolean;
  onMapClick?: (lat: number, lng: number) => void;
  onOriginDragEnd?: (lat: number, lng: number) => void;
  onDestinationDragEnd?: (lat: number, lng: number) => void;
  className?: string;
}

function createPinIcon(kind: "ORIGIN" | "DEST" | "DRIVER") {
  if (kind === "ORIGIN") {
    return L.divIcon({
      className: "vekto-pin-origin",
      html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:40px;height:40px;cursor:grab;">
        <div style="position:absolute;inset:0;border-radius:9999px;background:rgba(5,150,105,0.28);"></div>
        <div style="width:22px;height:22px;border-radius:9999px;background:#059669;color:#FFFFFF;font-weight:900;font-size:11px;display:flex;align-items:center;justify-content:center;border:3px solid #FFFFFF;box-shadow:0 4px 14px rgba(11,17,32,0.45);">A</div>
      </div>`,
      iconSize: [40, 40],
      iconAnchor: [20, 20],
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

// OpenStreetMap estándar (100% gratuito, sin API key requerida y calles completas de Granada y toda Nicaragua)
const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

export default function InteractiveMap({
  center,
  origin,
  destination,
  driverLocation,
  routeGeometry,
  routeColor = "#0EA5E9",
  darkTiles = false,
  draggablePins = true,
  onMapClick,
  onOriginDragEnd,
  onDestinationDragEnd,
  className = "h-full w-full",
}: InteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const userManuallyMovedRef = useRef(false);

  const onClickRef = useRef(onMapClick);
  const onOriginDragRef = useRef(onOriginDragEnd);
  const onDestDragRef = useRef(onDestinationDragEnd);
  onClickRef.current = onMapClick;
  onOriginDragRef.current = onOriginDragEnd;
  onDestDragRef.current = onDestinationDragEnd;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom: 15,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer(OSM_TILE_URL, {
      maxZoom: 19,
    }).addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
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
      map.invalidateSize();
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Re-centrar cuando cambia la ciudad activa
  useEffect(() => {
    userManuallyMovedRef.current = false;
  }, [center[0], center[1]]);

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

    if (origin) {
      const originMarker = L.marker([origin.lat, origin.lng], {
        icon: createPinIcon("ORIGIN"),
        draggable: draggablePins,
      })
        .bindPopup(origin.label || "Punto de Recogida (arrastrá para ajustar)")
        .addTo(group);

      if (draggablePins) {
        originMarker.on("dragend", () => {
          const pos = originMarker.getLatLng();
          userManuallyMovedRef.current = true;
          onOriginDragRef.current?.(
            Number(pos.lat.toFixed(6)),
            Number(pos.lng.toFixed(6))
          );
        });
      }
      boundsPoints.push([origin.lat, origin.lng]);
    }

    if (destination) {
      const destMarker = L.marker([destination.lat, destination.lng], {
        icon: createPinIcon("DEST"),
        draggable: draggablePins,
      })
        .bindPopup(destination.label || "Destino (arrastrá para ajustar)")
        .addTo(group);

      if (draggablePins) {
        destMarker.on("dragend", () => {
          const pos = destMarker.getLatLng();
          userManuallyMovedRef.current = true;
          onDestDragRef.current?.(
            Number(pos.lat.toFixed(6)),
            Number(pos.lng.toFixed(6))
          );
        });
      }
      boundsPoints.push([destination.lat, destination.lng]);
    }

    if (driverLocation && driverLocation.lat !== 0) {
      L.marker([driverLocation.lat, driverLocation.lng], {
        icon: createPinIcon("DRIVER"),
      })
        .bindPopup(driverLocation.label || "Conductor en camino")
        .addTo(group);
      boundsPoints.push([driverLocation.lat, driverLocation.lng]);
    }

    if (!userManuallyMovedRef.current) {
      if (boundsPoints.length >= 2) {
        const isDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
        map.fitBounds(L.latLngBounds(boundsPoints), {
          paddingTopLeft: isDesktop ? [460, 75] : [36, 70],
          paddingBottomRight: [36, 36],
          maxZoom: 16,
        });
      } else if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 15);
      } else {
        map.setView(center, 15);
      }
    }
  }, [
    center,
    origin,
    destination,
    driverLocation,
    routeGeometry,
    routeColor,
    darkTiles,
    draggablePins,
  ]);

  return (
    <div
      ref={containerRef}
      className={`${className} ${darkTiles ? "vekto-map-dark" : "vekto-map-light"}`}
    />
  );
}
