// Utilitários de formatação e links do sistema de galerias.

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function formatBytes(bytes: number | null | undefined): string {
  const value = Number(bytes ?? 0);
  if (!Number.isFinite(value) || value <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const scaled = value / Math.pow(1024, index);
  return `${scaled.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${units[index]}`;
}

export function formatDate(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value.length <= 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export function formatDateTime(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function daysUntil(value?: string | null): number | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / 86_400_000);
}

/** Link absoluto do álbum público. */
export function galleryShareUrl(slug: string): string {
  if (typeof window === "undefined") return `/galeria/${slug}`;
  return `${window.location.origin}/galeria/${slug}`;
}

/** Link de compartilhamento pelo WhatsApp. */
export function whatsappShareLink(params: {
  phone?: string | null;
  message: string;
  url: string;
}): string {
  const text = encodeURIComponent(`${params.message} ${params.url}`);
  let phone = (params.phone ?? "").replace(/\D/g, "");
  // Normaliza números brasileiros locais (DDD + número) com o código do país.
  if (phone.length === 10 || phone.length === 11) phone = `55${phone}`;
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function extractStorageKey(url: string): string | null {
  if (!url) return null;
  const match = url.match(/\/gallery-media\/(.+?)(?:\?|$)/);
  if (match) return decodeURIComponent(match[1]);
  return null;
}

/** Extrai a chave de um caminho do bucket (aceita URL assinada ou key crua). */
export function keyFromPath(pathOrUrl: string): string | null {
  if (!pathOrUrl) return null;
  if (pathOrUrl.startsWith("http")) return extractStorageKey(pathOrUrl);
  return pathOrUrl;
}
