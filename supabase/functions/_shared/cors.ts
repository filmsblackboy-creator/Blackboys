// CORS e utilitários compartilhados pelas Edge Functions da galeria.

export const ALLOWED_ORIGINS = [
  "https://blackboyfilms.com",
  "https://www.blackboyfilms.com",
];

const DEV_ORIGINS = /^http:\/\/localhost(:\d+)?$|^http:\/\/127\.0\.0\.1(:\d+)?$/;
const PREVIEW_ORIGINS =
  /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(vercel\.app|lovable\.app|netlify\.app)$/;

export function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  return (
    ALLOWED_ORIGINS.includes(origin) ||
    DEV_ORIGINS.test(origin) ||
    PREVIEW_ORIGINS.test(origin)
  );
}

export function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !isAllowedOrigin(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
  };
}

export function json(
  status: number,
  body: Record<string, unknown>,
  headers: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });
}

// Rate limit simples em memória (best effort: zera a cada cold start).
const hits = new Map<string, number[]>();

export function isRateLimited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    hits.set(key, list);
    return true;
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) hits.clear();
  return false;
}
