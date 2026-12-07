// Token anônimo do visitante (sem conta), usado para favoritos.
const STORAGE_KEY = "bb_gallery_visitor";

export function getVisitorToken(): string {
  if (typeof window === "undefined") return "server";

  try {
    const existing = window.localStorage.getItem(STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
  } catch {
    // localStorage indisponível (modo privado) — segue com token efêmero.
  }

  const token =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `v-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

  try {
    window.localStorage.setItem(STORAGE_KEY, token);
  } catch {
    // ignora
  }
  return token;
}
