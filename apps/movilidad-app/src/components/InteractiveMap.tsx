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
  onMapClick?: (lat: number, lng: number) => void;
  className?: string;
}

function createPinIcon(kind: "ORIGIN" | "DEST" | "DRIVER") {
  if (kind === "ORIGIN") {
    return L.divIcon({
      className: "vekto-pin-origin",
      html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:36px;height:36px;">
        <div style="position:absolute;inset:0;border-radius:9999px;background:rgba(5,150,105,0.25);"></div>
        <div style="width:18px;height:18px;border-radius:9999px;background:#059669;border:3.5px solid #FFFFFF;box-shadow:0 4px 14px rgba(11,17,32,0.45);"></div>
      </div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });
  }
  if (kind === "DEST") {
    return L.divIcon({
      className: "vekto-pin-dest",
      html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:12px;background:#0B1120;color:#B4F000;font-weight:900;font-size:13px;border:2.5px solid #B4F000;box-shadow:0 8px 20px rgba(11,17,32,0.45);">B</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
  }
  return L.divIcon({
    className: "vekto-pin-driver",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:#0EA5E9;color:#FFFFFF;font-size:16px;border:3px solid #FFFFFF;box-shadow:0 6px 18px rgba(14,165,233,0.5);">🛵</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });
}

const LIGHT_TILE_URL = "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
const DARK_TILE_URL = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

export default function InteractiveMap({
  center,
  origin,
  destination,
  driverLocation,
  routeGeometry,
  routeColor = "#0EA5E9",
  darkTiles = false,
  onMapClick,
  className = "h-full w-full",
}: InteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onClickRef = useRef(onMapClick);
  onClickRef.current = onMapClick;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom: 14,
      zoomControl: false,
      attributionControl: false,
    });

    const tiles = L.tileLayer(darkTiles ? DARK_TILE_URL : LIGHT_TILE_URL, {
      maxZoom: 20,
      subdomains: "abcd",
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
    tileLayerRef.current = tiles;
    layerGroupRef.current = group;

    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Actualizar estilo de mapa claro/oscuro sin recrear instancia
  useEffect(() => {
    if (!tileLayerRef.current) return;
    tileLayerRef.current.setUrl(darkTiles ? DARK_TILE_URL : LIGHT_TILE_URL);
  }, [darkTiles]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: Array<[number, number]> = [];

    if (routeGeometry && routeGeometry.length >= 2) {
      // Casing oscuro elegante + polilínea Cian Vector (#0EA5E9)
      L.polyline(routeGeometry, {
        color: "#0B1120",
        weight: 8,
        opacity: darkTiles ? 0.65 : 0.22,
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
      L.marker([origin.lat, origin.lng], {
        icon: createPinIcon("ORIGIN"),
      })
        .bindPopup(origin.label || "Punto de Recogida")
        .addTo(group);
      boundsPoints.push([origin.lat, origin.lng]);
    }

    if (destination) {
      L.marker([destination.lat, destination.lng], {
        icon: createPinIcon("DEST"),
      })
        .bindPopup(destination.label || "Destino")
        .addTo(group);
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

    if (boundsPoints.length >= 2) {
      const isDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
      map.fitBounds(L.latLngBounds(boundsPoints), {
        paddingTopLeft: isDesktop ? [460, 90] : [40, 80],
        paddingBottomRight: [40, 40],
        maxZoom: 16,
      });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 15);
    } else {
      map.setView(center, 14);
    }
  }, [center, origin, destination, driverLocation, routeGeometry, routeColor, darkTiles]);

  return <div ref={containerRef} className={className} />;
}
