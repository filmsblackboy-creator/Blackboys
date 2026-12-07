// Leitura de dimensões e geração de versões otimizadas no navegador.
// As miniaturas são geradas antes do upload (não sobrecarrega o servidor).

export interface ImageMeta {
  width: number;
  height: number;
}

export interface ImageVariant {
  blob: Blob;
  width: number;
  height: number;
  ext: string;
  contentType: string;
}

const isImage = (file: File) => file.type.startsWith("image/");

export async function getImageDimensions(file: File): Promise<ImageMeta | null> {
  if (!isImage(file)) return null;
  try {
    const bitmap = await createImageBitmap(file);
    const meta = { width: bitmap.width, height: bitmap.height };
    bitmap.close?.();
    return meta;
  } catch {
    return null;
  }
}

function fitWithin(width: number, height: number, max: number) {
  if (width <= max && height <= max) return { width, height };
  const ratio = Math.min(max / width, max / height);
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

/**
 * Gera uma versão redimensionada em WebP.
 * Retorna null quando o navegador não consegue decodificar a imagem.
 */
export async function createImageVariant(
  file: File,
  maxDimension: number,
  quality = 0.82,
): Promise<ImageVariant | null> {
  if (!isImage(file)) return null;
  try {
    const bitmap = await createImageBitmap(file);
    const target = fitWithin(bitmap.width, bitmap.height, maxDimension);

    const canvas =
      typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(target.width, target.height)
        : Object.assign(document.createElement("canvas"), {
            width: target.width,
            height: target.height,
          });

    const ctx = (canvas as HTMLCanvasElement | OffscreenCanvas).getContext("2d") as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (!ctx) {
      bitmap.close?.();
      return null;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, target.width, target.height);
    bitmap.close?.();

    const blob = await new Promise<Blob | null>((resolve) => {
      if ("convertToBlob" in canvas) {
        (canvas as OffscreenCanvas).convertToBlob({ type: "image/webp", quality }).then(resolve, () => resolve(null));
      } else {
        (canvas as HTMLCanvasElement).toBlob(
          (result) => resolve(result),
          "image/webp",
          quality,
        );
      }
    });

    if (!blob) return null;
    return { blob, width: target.width, height: target.height, ext: "webp", contentType: "image/webp" };
  } catch {
    return null;
  }
}

export function fileExtension(file: File): string {
  const fromName = file.name.split(".").pop()?.toLowerCase();
  if (fromName && fromName.length <= 6) return fromName;
  if (file.type === "image/jpeg") return "jpg";
  if (file.type === "image/png") return "png";
  if (file.type === "image/webp") return "webp";
  if (file.type === "image/avif") return "avif";
  return "bin";
}

export function normalizeImageContentType(file: File): string {
  if (file.type && file.type.startsWith("image/")) return file.type;
  const ext = fileExtension(file);
  const map: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    avif: "image/avif",
  };
  return map[ext] ?? "application/octet-stream";
}
