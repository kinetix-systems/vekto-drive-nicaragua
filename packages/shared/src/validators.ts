// ============================================================================
// VEKTO DRIVE NICARAGUA — VALIDADORES NICARAGUA Y COMPRESIÓN DE IMÁGENES
// ============================================================================

export function normalizeNicaraguaPhone(phone: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  let local = digits;
  if (local.startsWith("505") && local.length === 11) {
    local = local.substring(3);
  }
  if (local.length !== 8 || !/^[2578]/.test(local)) {
    throw new Error("Teléfono nicaragüense inválido. Usa formato +505 XXXX-XXXX (8 dígitos).");
  }
  return `+505 ${local.substring(0, 4)}-${local.substring(4)}`;
}

export function isValidNicaraguaPhone(phone: string): boolean {
  try {
    normalizeNicaraguaPhone(phone);
    return true;
  } catch {
    return false;
  }
}

export function validateNicaraguaCedula(cedula: string): string {
  const clean = String(cedula || "").trim().toUpperCase();
  if (!/^\d{3}-\d{6}-\d{4}[A-Z]$/.test(clean)) {
    throw new Error("Cédula inválida. Formato Nicaragua: XXX-XXXXXX-XXXXL (ej. 161-140596-0002K).");
  }
  return clean;
}

export function isValidNicaraguaCedula(cedula: string): boolean {
  return /^\d{3}-\d{6}-\d{4}[A-Z]$/.test(String(cedula || "").trim().toUpperCase());
}

export const NICARAGUA_PLATE_PREFIXES = [
  "M",
  "LE",
  "GR",
  "MT",
  "ES",
  "CH",
  "JI",
  "BO",
  "CT",
  "NS",
  "RN",
  "RS",
  "MY",
  "RI",
  "MZ",
  "SJ",
  "CD",
] as const;

export function validateNicaraguaPlate(plate: string): string {
  const clean = String(plate || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
  const regex = /^(M|LE|GR|MT|ES|CH|JI|BO|CT|NS|RN|RS|MY|RI|MZ|SJ|CD)\s?\d{3,6}$/;
  if (!regex.test(clean)) {
    throw new Error("Placa nicaragüense inválida (ej. ES 48219, MT 39104, M 345120).");
  }
  return clean;
}

export function isValidNicaraguaPlate(plate: string): boolean {
  return /^(M|LE|GR|MT|ES|CH|JI|BO|CT|NS|RN|RS|MY|RI|MZ|SJ|CD)\s?\d{3,6}$/.test(
    String(plate || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, " ")
  );
}

export function isAdult18Plus(isoBirthDate: string): boolean {
  if (!isoBirthDate) return false;
  const birth = new Date(isoBirthDate);
  if (Number.isNaN(birth.getTime())) return false;
  const ageMs = Date.now() - birth.getTime();
  return ageMs >= 18 * 365.25 * 24 * 3600 * 1000;
}

/**
 * Comprime una imagen del lado del cliente a JPEG/WebP <= maxSizeKB (por defecto 800KB)
 * optimizada para Android gama baja/media y redes 3G/4G en Nicaragua.
 */
export async function compressImageFileToBase64(
  file: File,
  maxWidth = 1280,
  maxSizeKB = 780
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el archivo de imagen."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Archivo de imagen corrupto o formato no soportado."));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(img.width, img.height, 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas no disponible para compresión."));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        while (dataUrl.length * 0.75 > maxSizeKB * 1024 && quality > 0.3) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL("image/jpeg", quality);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
