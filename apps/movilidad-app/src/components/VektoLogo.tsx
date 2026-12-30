"use client";

import React from "react";

interface VektoLogoProps {
  size?: number;
  logoUrl?: string;
  showWordmark?: boolean;
  subBrand?: string;
  darkText?: boolean;
}

/**
 * Isotipo oficial Vekto Drive:
 * Dos trazos paralelos Volt Lima (#B4F000) convergiendo hacia un vértice
 * dentro de un squircle Obsidiana Vekto (#0B1120).
 */
export function VektoLogo({
  size = 40,
  logoUrl,
  showWordmark = false,
  subBrand = "DRIVE",
  darkText = false,
}: VektoLogoProps) {
  const customUploadedLogo =
    logoUrl &&
    logoUrl !== "/icon-192.png" &&
    logoUrl !== "/vekto-icon.svg" &&
    (logoUrl.startsWith("data:") || logoUrl.startsWith("http"));

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      {customUploadedLogo ? (
        <img
          src={logoUrl}
          alt="Vekto Drive"
          width={size}
          height={size}
          style={{ width: size, height: size }}
          className="rounded-xl object-cover shadow-md border border-[#1E293B] shrink-0"
        />
      ) : (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 512 512"
          width={size}
          height={size}
          className="shrink-0 drop-shadow-sm"
          aria-label="Vekto Drive"
        >
          <rect x="0" y="0" width="512" height="512" rx="118" fill="#0B1120" />
          <rect
            x="16"
            y="16"
            width="480"
            height="480"
            rx="104"
            fill="#0E1629"
            stroke="#1E293B"
            strokeWidth="8"
          />
          <path d="M116 146 H204 L256 244 L224 302 L168 196 H116 Z" fill="#B4F000" />
          <path d="M138 206 H172 L248 348 L354 146 H408 L266 408 H228 L138 206 Z" fill="#B4F000" />
          <path d="M312 146 H356 L262 324 L236 276 L312 146 Z" fill="#B4F000" />
        </svg>
      )}

      {showWordmark && (
        <div className="leading-none">
          <div
            className="font-display font-extrabold tracking-tight text-base"
            style={{ color: darkText ? "#0F172A" : "#F8FAFC" }}
          >
            VEKTO
          </div>
          <div
            className="font-display font-bold tracking-[0.22em] text-[10px] mt-0.5"
            style={{ color: "#059669" }}
          >
            {subBrand}
          </div>
        </div>
      )}
    </div>
  );
}
