// ============================================================================
// VEKTO DRIVE NICARAGUA — MOTOR DE SONIDOS ÚNICOS Y LLAMATIVOS (WEB AUDIO API)
// Funciona 100% offline en PWA (Android / iOS / Desktop) sin archivos externos
// ============================================================================

export type VektoSoundEvent =
  | "NEW_RIDE"
  | "NEW_OFFER"
  | "RIDE_ACCEPTED"
  | "DRIVER_ARRIVED"
  | "RIDE_COMPLETED"
  | "MESSAGE"
  | "NOTIFICATION"
  | "CANCEL_OR_ALERT";

export type SoundProfile = "VEKTO_PRO" | "SUAVE" | "TURBO_MOTO";

interface ToneNote {
  freq: number;
  start: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Desbloquea el motor de audio en el primer toque del usuario (requisito iOS/Android).
 */
export function unlockVektoAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
}

function getNotesForEvent(event: VektoSoundEvent, profile: SoundProfile): ToneNote[] {
  const wave: OscillatorType =
    profile === "SUAVE" ? "sine" : profile === "TURBO_MOTO" ? "sawtooth" : "triangle";
  const pitchMul = profile === "TURBO_MOTO" ? 1.12 : profile === "SUAVE" ? 0.94 : 1.0;

  const p = (f: number) => Math.round(f * pitchMul);

  switch (event) {
    case "NEW_RIDE":
      // Pulso radar doble ascendente súper llamativo (ideal para moto/carro)
      return [
        { freq: p(587.33), start: 0, dur: 0.11, type: wave, gain: 0.9 },
        { freq: p(880.0), start: 0.11, dur: 0.14, type: wave, gain: 1.0 },
        { freq: p(1174.66), start: 0.27, dur: 0.2, type: wave, gain: 1.0 },
        { freq: p(880.0), start: 0.52, dur: 0.1, type: wave, gain: 0.85 },
        { freq: p(1174.66), start: 0.63, dur: 0.22, type: wave, gain: 1.0 },
      ];

    case "NEW_OFFER":
      // Acorde cristalino brillante cuando llega oferta de conductor al pasajero
      return [
        { freq: p(659.25), start: 0, dur: 0.12, type: "triangle", gain: 0.85 },
        { freq: p(987.77), start: 0.12, dur: 0.18, type: "triangle", gain: 0.95 },
        { freq: p(1318.51), start: 0.28, dur: 0.22, type: "sine", gain: 0.85 },
      ];

    case "RIDE_ACCEPTED":
      // Fanfarria de confirmación positiva (3 notas)
      return [
        { freq: p(523.25), start: 0, dur: 0.1, type: wave, gain: 0.85 },
        { freq: p(659.25), start: 0.1, dur: 0.1, type: wave, gain: 0.9 },
        { freq: p(1046.5), start: 0.2, dur: 0.28, type: wave, gain: 1.0 },
      ];

    case "DRIVER_ARRIVED":
      // Doble timbre cálido "ding-dong" de llegada
      return [
        { freq: p(987.77), start: 0, dur: 0.16, type: "sine", gain: 0.95 },
        { freq: p(783.99), start: 0.18, dur: 0.26, type: "sine", gain: 0.9 },
        { freq: p(987.77), start: 0.48, dur: 0.16, type: "sine", gain: 0.95 },
      ];

    case "RIDE_COMPLETED":
      // Acorde celebratorio armónico de viaje finalizado / cobrado
      return [
        { freq: p(523.25), start: 0, dur: 0.12, type: "triangle", gain: 0.8 },
        { freq: p(659.25), start: 0.09, dur: 0.14, type: "triangle", gain: 0.85 },
        { freq: p(783.99), start: 0.18, dur: 0.16, type: "triangle", gain: 0.9 },
        { freq: p(1046.5), start: 0.28, dur: 0.34, type: "sine", gain: 1.0 },
      ];

    case "MESSAGE":
      // "Pop" rápido y nítido de burbuja de chat
      return [
        { freq: p(740.0), start: 0, dur: 0.07, type: "sine", gain: 0.8 },
        { freq: p(1108.73), start: 0.07, dur: 0.12, type: "sine", gain: 0.9 },
      ];

    case "NOTIFICATION":
      // Campana moderna de 2 tonos para notificaciones y avisos
      return [
        { freq: p(880.0), start: 0, dur: 0.12, type: "sine", gain: 0.85 },
        { freq: p(1318.51), start: 0.13, dur: 0.22, type: "sine", gain: 0.9 },
      ];

    case "CANCEL_OR_ALERT":
      // Tono descendente de atención / cancelación
      return [
        { freq: p(440.0), start: 0, dur: 0.14, type: "triangle", gain: 0.9 },
        { freq: p(329.63), start: 0.15, dur: 0.22, type: "triangle", gain: 0.9 },
      ];
  }
}

export function getVibrationPattern(event: VektoSoundEvent): number | number[] {
  switch (event) {
    case "NEW_RIDE":
      return [140, 80, 140, 80, 180];
    case "NEW_OFFER":
      return [90, 50, 90];
    case "RIDE_ACCEPTED":
      return [100, 50, 150];
    case "DRIVER_ARRIVED":
      return [120, 70, 120];
    case "RIDE_COMPLETED":
      return [80, 40, 80, 40, 160];
    case "MESSAGE":
      return 60;
    case "NOTIFICATION":
      return [70, 40, 70];
    case "CANCEL_OR_ALERT":
      return [180, 60, 120];
  }
}

export function synthesizeVektoSound(
  event: VektoSoundEvent,
  options: {
    volume?: number;
    profile?: SoundProfile;
    vibrate?: boolean;
  } = {}
): void {
  const { volume = 0.85, profile = "VEKTO_PRO", vibrate = true } = options;

  if (vibrate && typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(getVibrationPattern(event));
    } catch {
      // ignore
    }
  }

  const ctx = getAudioContext();
  if (!ctx || volume <= 0.01) return;

  const notes = getNotesForEvent(event, profile);
  const now = ctx.currentTime + 0.02;
  const masterVol = Math.min(1, Math.max(0.05, volume)) * (profile === "TURBO_MOTO" ? 0.34 : 0.24);

  for (const n of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = n.type || "triangle";
    osc.frequency.setValueAtTime(n.freq, now + n.start);

    const peak = masterVol * (n.gain ?? 0.9);
    gain.gain.setValueAtTime(0.0001, now + n.start);
    gain.gain.exponentialRampToValueAtTime(peak, now + n.start + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + n.start);
    osc.stop(now + n.start + n.dur + 0.03);
  }
}
