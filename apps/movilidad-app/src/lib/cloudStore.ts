// ============================================================================
// VEKTO DRIVE NICARAGUA — ADAPTADOR DE ALMACENAMIENTO CLOUD RESILIENTE
// Prioridad 1: Upstash Redis REST (500,000 ops/mes gratis, ~10ms, 0 caché vieja)
// Prioridad 2: Vercel Blob (solo si Redis no está configurado y Blob no suspendido)
// Prioridad 3: Archivo local / memoria de respaldo en desarrollo
// ============================================================================

import { get, put } from "@vercel/blob";
import fs from "node:fs/promises";
import path from "node:path";

const LOCAL_DIR = process.cwd();

function getRedisCredentials(): { url: string; token: string } | null {
  const url = (
    process.env.KV_REST_API_URL ||
    process.env.UPSTASH_REDIS_REST_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const token = (
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    ""
  ).trim();
  if (url && token) return { url, token };
  return null;
}

export function getActiveStorageEngine():
  | "UPSTASH_REDIS"
  | "VERCEL_BLOB_CLOUD"
  | "LOCAL_FILE_CLOUD" {
  if (getRedisCredentials()) return "UPSTASH_REDIS";
  if (process.env.BLOB_READ_WRITE_TOKEN) return "VERCEL_BLOB_CLOUD";
  return "LOCAL_FILE_CLOUD";
}

export async function cloudReadJson<T>(key: string): Promise<T | null> {
  const redis = getRedisCredentials();
  if (redis) {
    try {
      const res = await fetch(`${redis.url}/get/${encodeURIComponent(key)}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${redis.token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const body = (await res.json()) as { result?: string | null };
        if (body.result && typeof body.result === "string") {
          return JSON.parse(body.result) as T;
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const result = await get(key, { access: "private", useCache: false });
      if (result && result.statusCode === 200 && result.stream) {
        const text = await new Response(result.stream).text();
        if (text && text.trim()) {
          return JSON.parse(text) as T;
        }
      }
    } catch {
      // Si el store de Vercel Blob está suspendido o vacío, no romper el flujo
      return null;
    }
  }

  try {
    const safeName = `.vekto-local-${key.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const raw = await fs.readFile(path.join(LOCAL_DIR, safeName), "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function cloudWriteJson(key: string, value: unknown): Promise<void> {
  const serialized = JSON.stringify(value);
  const redis = getRedisCredentials();
  if (redis) {
    // Upstash REST API acepta comandos como arreglo JSON en POST /
    const res = await fetch(redis.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redis.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["SET", key, serialized]),
      cache: "no-store",
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`Error escribiendo en Upstash Redis (${res.status}): ${txt}`);
    }
    return;
  }

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await put(key, serialized, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    return;
  }

  const safeName = `.vekto-local-${key.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  await fs.writeFile(path.join(LOCAL_DIR, safeName), serialized, "utf8").catch(() => {});
}
