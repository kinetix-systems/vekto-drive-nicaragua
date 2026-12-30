import { NextRequest, NextResponse } from "next/server";
import { get, put } from "@vercel/blob";
import fs from "node:fs/promises";
import path from "node:path";
import {
  createInitialSandboxState,
  executeVektoAction,
  type SandboxDatabaseState,
} from "@vekto/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BLOB_PATH = "vekto-drive-live-db-v1.json";
const LOCAL_FALLBACK_FILE = path.join(process.cwd(), ".vekto-cloud-local.json");

// Cola de serialización por instancia para evitar condiciones de carrera locales
let writeQueue: Promise<unknown> = Promise.resolve();

async function readCloudState(): Promise<SandboxDatabaseState> {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const result = await get(BLOB_PATH, { access: "private" });
      if (result && result.statusCode === 200 && result.stream) {
        const text = await new Response(result.stream).text();
        if (text && text.trim()) {
          return JSON.parse(text) as SandboxDatabaseState;
        }
      }
    } catch {
      // Primera ejecución: inicializar base de datos en Blob
    }
    const initial = createInitialSandboxState();
    await writeCloudState(initial);
    return initial;
  }

  // Respaldo de archivo compartido en desarrollo local sin token Blob
  try {
    const raw = await fs.readFile(LOCAL_FALLBACK_FILE, "utf8");
    return JSON.parse(raw) as SandboxDatabaseState;
  } catch {
    const initial = createInitialSandboxState();
    await fs.writeFile(LOCAL_FALLBACK_FILE, JSON.stringify(initial, null, 2), "utf8").catch(() => {});
    return initial;
  }
}

async function writeCloudState(state: SandboxDatabaseState): Promise<void> {
  const serialized = JSON.stringify(state);
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await put(BLOB_PATH, serialized, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    return;
  }
  await fs.writeFile(LOCAL_FALLBACK_FILE, serialized, "utf8").catch(() => {});
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    data: {
      status: "ONLINE",
      engine: process.env.BLOB_READ_WRITE_TOKEN ? "VERCEL_BLOB_CLOUD" : "LOCAL_FILE_CLOUD",
      timezone: "America/Managua",
    },
    timestamp: new Date().toISOString(),
  });
}

export async function POST(req: NextRequest) {
  let body: { action?: string; payload?: Record<string, unknown>; token?: string } = {};
  try {
    body = (await req.json()) as {
      action?: string;
      payload?: Record<string, unknown>;
      token?: string;
    };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Cuerpo JSON inválido.", timestamp: new Date().toISOString() },
      { status: 400 }
    );
  }

  const action = String(body.action || "").trim();
  const payload = body.payload || {};
  const token = String(body.token || "");

  if (!action) {
    return NextResponse.json(
      { ok: false, error: "Falta parámetro action.", timestamp: new Date().toISOString() },
      { status: 400 }
    );
  }

  // Serializar operaciones de escritura para consistencia estricta
  const task = writeQueue.then(async () => {
    const state = await readCloudState();
    const { data, mutated } = executeVektoAction(state, action, payload, token);
    if (mutated) {
      await writeCloudState(state);
    }
    return data;
  });

  writeQueue = task.catch(() => {});

  try {
    const data = await task;
    return NextResponse.json(
      {
        ok: true,
        data,
        timestamp: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Error interno en Vekto Cloud API.",
        timestamp: new Date().toISOString(),
      },
      { status: 400 }
    );
  }
}
