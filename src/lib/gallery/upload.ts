// Upload em lotes de fotografias, com geração de miniaturas, concorrência
// controlada, recuperação de falhas e progresso por arquivo.

import { galleryDb } from "./db";
import { createImageVariant, fileExtension, getImageDimensions, normalizeImageContentType } from "./image";
import { deleteMedia, uploadMedia } from "./storage";

export interface UploadProgress {
  total: number;
  completed: number;
  failed: number;
  currentName: string | null;
  percent: number;
}

export interface UploadResult {
  uploaded: number;
  failed: { name: string; error: string }[];
}

interface UploadGalleryPhotoArgs {
  galleryId: string;
  files: File[];
  startOrder?: number;
  concurrency?: number;
  onProgress?: (progress: UploadProgress) => void;
}

function buildKeys(galleryId: string, photoId: string, originalExt: string) {
  return {
    original: `galleries/${galleryId}/original/${photoId}.${originalExt}`,
    web: `galleries/${galleryId}/web/${photoId}.webp`,
    thumb: `galleries/${galleryId}/thumb/${photoId}.webp`,
  };
}

async function uploadOne(
  galleryId: string,
  file: File,
  displayOrder: number,
): Promise<{ inserted: boolean }> {
  const photoId = crypto.randomUUID();
  const originalExt = fileExtension(file);
  const contentType = normalizeImageContentType(file);
  const keys = buildKeys(galleryId, photoId, originalExt);

  const [dimensions, webVariant, thumbVariant] = await Promise.all([
    getImageDimensions(file),
    createImageVariant(file, 2000, 0.84),
    createImageVariant(file, 640, 0.78),
  ]);

  const uploadedKeys: string[] = [];

  try {
    // Original sempre preservado sem perda.
    await uploadMedia(keys.original, file, contentType);
    uploadedKeys.push(keys.original);

    let webKey: string | null = null;
    let thumbKey: string | null = null;

    if (webVariant) {
      await uploadMedia(keys.web, webVariant.blob, webVariant.contentType);
      webKey = keys.web;
      uploadedKeys.push(keys.web);
    }
    if (thumbVariant) {
      await uploadMedia(keys.thumb, thumbVariant.blob, thumbVariant.contentType);
      thumbKey = keys.thumb;
      uploadedKeys.push(keys.thumb);
    }

    const payload = {
      id: photoId,
      gallery_id: galleryId,
      original_key: keys.original,
      web_key: webKey,
      thumb_key: thumbKey,
      filename: file.name,
      mime_type: contentType,
      width: dimensions?.width ?? webVariant?.width ?? null,
      height: dimensions?.height ?? webVariant?.height ?? null,
      size_bytes: file.size,
      display_order: displayOrder,
    };

    const { error } = await galleryDb.from("gallery_photos").insert(payload);
    if (error) throw error;

    return { inserted: true };
  } catch (error) {
    // Rollback dos arquivos já enviados para não deixar lixo no bucket.
    if (uploadedKeys.length > 0) {
      await deleteMedia(uploadedKeys).catch(() => {});
    }
    throw error;
  }
}

export async function uploadGalleryPhotos({
  galleryId,
  files,
  startOrder = 0,
  concurrency = 4,
  onProgress,
}: UploadGalleryPhotoArgs): Promise<UploadResult> {
  const total = files.length;
  let completed = 0;
  let failed = 0;
  const failures: { name: string; error: string }[] = [];

  const report = (currentName: string | null) => {
    onProgress?.({
      total,
      completed,
      failed,
      currentName,
      percent: total > 0 ? Math.round(((completed + failed) / total) * 100) : 0,
    });
  };

  report(null);

  let cursor = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(concurrency, total)) }, async () => {
    while (cursor < total) {
      const index = cursor++;
      const file = files[index];
      report(file.name);
      try {
        await uploadOne(galleryId, file, startOrder + index);
        completed += 1;
      } catch (error) {
        failed += 1;
        failures.push({
          name: file.name,
          error: error instanceof Error ? error.message : "Falha no upload",
        });
      }
      report(file.name);
    }
  });

  await Promise.all(workers);
  report(null);

  return { uploaded: completed, failed: failures };
}
