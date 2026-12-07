// Geração de ZIP no próprio navegador (não sobrecarrega o servidor).
// Baixa as URLs assinadas e empacota com JSZip, com progresso e tolerância a falhas.

import JSZip from "jszip";
import type { PublicGalleryPhoto } from "./types";

export type ZipResolution = "original" | "social";

export interface ZipProgress {
  total: number;
  completed: number;
  failed: number;
  percent: number;
  current: string | null;
}

interface DownloadZipArgs {
  photos: PublicGalleryPhoto[];
  resolution: ZipResolution;
  albumTitle: string;
  onProgress?: (progress: ZipProgress) => void;
  concurrency?: number;
}

function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, "_").trim() || "foto";
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function downloadPhotosZip({
  photos,
  resolution,
  albumTitle,
  onProgress,
  concurrency = 4,
}: DownloadZipArgs): Promise<{ downloaded: number; failed: number }> {
  const zip = new JSZip();
  const folder = zip.folder(sanitizeFilename(albumTitle)) ?? zip;
  const total = photos.length;
  let completed = 0;
  let failed = 0;
  const usedNames = new Set<string>();

  const report = (current: string | null) => {
    onProgress?.({
      total,
      completed,
      failed,
      percent: total > 0 ? Math.round(((completed + failed) / total) * 100) : 0,
      current,
    });
  };

  report(null);

  const uniqueName = (filename: string) => {
    let name = sanitizeFilename(filename);
    if (usedNames.has(name)) {
      const dot = name.lastIndexOf(".");
      const base = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : "";
      let counter = 2;
      while (usedNames.has(`${base}-${counter}${ext}`)) counter += 1;
      name = `${base}-${counter}${ext}`;
    }
    usedNames.add(name);
    return name;
  };

  let cursor = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(concurrency, total)) }, async () => {
    while (cursor < total) {
      const index = cursor++;
      const photo = photos[index];
      const url = resolution === "original" ? photo.original_url : photo.web_url;
      report(photo.filename);
      if (!url) {
        failed += 1;
        report(photo.filename);
        continue;
      }
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        folder.file(uniqueName(photo.filename), blob);
        completed += 1;
      } catch {
        failed += 1;
      }
      report(photo.filename);
    }
  });

  await Promise.all(workers);

  if (completed === 0) {
    throw new Error("Não foi possível baixar as fotografias.");
  }

  const content = await zip.generateAsync({ type: "blob", compression: "STORE" }, (meta) => {
    onProgress?.({
      total,
      completed,
      failed,
      percent: 95 + Math.round(meta.percent / 20),
      current: "Compactando...",
    });
  });

  triggerDownload(content, `${sanitizeFilename(albumTitle)}-${resolution === "original" ? "original" : "social"}.zip`);
  return { downloaded: completed, failed };
}
