import { describe, expect, it, beforeEach } from "vitest";
import {
  extractStorageKey,
  formatBytes,
  formatDate,
  galleryShareUrl,
  keyFromPath,
  slugify,
  whatsappShareLink,
  daysUntil,
} from "@/lib/gallery/format";
import { getVisitorToken } from "@/lib/gallery/visitor";

describe("gallery/format", () => {
  it("slugify remove acentos e símbolos", () => {
    expect(slugify("Ensaio Ana & João — Verão 2026")).toBe("ensaio-ana-joao-verao-2026");
    expect(slugify("  Casamento   na Praia  ")).toBe("casamento-na-praia");
    expect(slugify("!!!")).toBe("");
  });

  it("formatBytes converte unidades", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5 MB");
    expect(formatBytes(1.5 * 1024 ** 3)).toBe("1,5 GB");
  });

  it("formatDate usa formato brasileiro", () => {
    expect(formatDate("2026-03-10")).toContain("2026");
    expect(formatDate(null)).toBe("");
  });

  it("daysUntil calcula diferença em dias", () => {
    const future = new Date(Date.now() + 3 * 86_400_000).toISOString();
    expect(daysUntil(future)).toBeGreaterThanOrEqual(2);
    expect(daysUntil(null)).toBeNull();
  });

  it("galleryShareUrl inclui o slug", () => {
    const url = galleryShareUrl("ensaio-ana-joao");
    expect(url.startsWith("http")).toBe(true);
    expect(url.endsWith("/galeria/ensaio-ana-joao")).toBe(true);
  });

  it("whatsappShareLink inclui telefone e mensagem", () => {
    const link = whatsappShareLink({
      phone: "(41) 99999-9999",
      message: "Sua galeria:",
      url: "https://exemplo.com/galeria/x",
    });
    expect(link.startsWith("https://wa.me/5541999999999?text=")).toBe(true);
    expect(decodeURIComponent(link)).toContain("Sua galeria:");
  });

  it("whatsappShareLink sem telefone abre seletor de contato", () => {
    const link = whatsappShareLink({ message: "Oi", url: "https://x.com" });
    expect(link.startsWith("https://wa.me/?text=")).toBe(true);
  });

  it("extrai chaves de URLs do storage", () => {
    expect(
      extractStorageKey(
        "https://abc.supabase.co/storage/v1/object/sign/gallery-media/galleries/id/web/a.webp?token=1",
      ),
    ).toBe("galleries/id/web/a.webp");
    expect(keyFromPath("galleries/id/web/a.webp")).toBe("galleries/id/web/a.webp");
  });
});

describe("gallery/visitor", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("gera um token estável entre chamadas", () => {
    const first = getVisitorToken();
    const second = getVisitorToken();
    expect(first.length).toBeGreaterThanOrEqual(8);
    expect(first).toBe(second);
  });
});
