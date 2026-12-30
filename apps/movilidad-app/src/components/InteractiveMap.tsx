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
  onMapClick?: (lat: number, lng: number) => void;
  className?: string;
}

function createPinIcon(bgColor: string, label: string) {
  return L.divIcon({
    className: "vekto-custom-pin",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:${bgColor};color:#090D16;font-weight:900;font-size:12px;border:3px solid #090D16;box-shadow:0 4px 12px rgba(0,0,0,0.45);">${label}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

export default function InteractiveMap({
  center,
  origin,
  destination,
  driverLocation,
  routeGeometry,
  routeColor = "#A3E635",
  accentColor = "#10B981",
  onMapClick,
  className = "h-72 w-full",
}: InteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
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

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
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

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: Array<[number, number]> = [];

    if (routeGeometry && routeGeometry.length >= 2) {
      L.polyline(routeGeometry, {
        color: routeColor,
        weight: 5,
        opacity: 0.92,
      }).addTo(group);
      routeGeometry.forEach((pt) => boundsPoints.push(pt));
    }

    if (origin) {
      L.marker([origin.lat, origin.lng], {
        icon: createPinIcon(accentColor, "A"),
      })
        .bindPopup(origin.label || "Punto de Recogida")
        .addTo(group);
      boundsPoints.push([origin.lat, origin.lng]);
    }

    if (destination) {
      L.marker([destination.lat, destination.lng], {
        icon: createPinIcon(routeColor, "B"),
      })
        .bindPopup(destination.label || "Destino")
        .addTo(group);
      boundsPoints.push([destination.lat, destination.lng]);
    }

    if (driverLocation && driverLocation.lat !== 0) {
      L.marker([driverLocation.lat, driverLocation.lng], {
        icon: createPinIcon("#38BDF8", "🛵"),
      })
        .bindPopup(driverLocation.label || "Conductor en camino")
        .addTo(group);
      boundsPoints.push([driverLocation.lat, driverLocation.lng]);
    }

    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 16 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 15);
    } else {
      map.setView(center, 14);
    }
  }, [center, origin, destination, driverLocation, routeGeometry, routeColor, accentColor]);

  return <div ref={containerRef} className={className} />;
}
