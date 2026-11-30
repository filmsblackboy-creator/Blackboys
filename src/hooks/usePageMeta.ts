import { useEffect } from "react";

export const SITE_NAME = "Blackboy Films";
export const SITE_URL = "https://blackboyfilms.com";

interface PageMeta {
  /** Título completo da aba (já inclui o nome do site) */
  title: string;
  description?: string;
  /** Caminho da rota, ex.: "/works" */
  path?: string;
  noindex?: boolean;
}

function setTag(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(
    `meta[${attr}="${key}"]`
  );
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.rel = "canonical";
    document.head.appendChild(el);
  }
  el.href = href;
}

/**
 * SPA não tem <title> por rota: sem isso, o Google, o GA4 e o histórico de
 * navegação veem sempre o mesmo título (o da home).
 */
export function usePageMeta({ title, description, path, noindex }: PageMeta) {
  useEffect(() => {
    document.title = title;

    const url = `${SITE_URL}${path ?? window.location.pathname}`;

    if (description) {
      setTag("name", "description", description);
      setTag("property", "og:description", description);
      setTag("name", "twitter:description", description);
    }

    setTag("property", "og:title", title);
    setTag("name", "twitter:title", title);
    setTag("property", "og:url", url);

    setCanonical(noindex ? SITE_URL : url);

    if (noindex) {
      setTag("name", "robots", "noindex, nofollow, noarchive");
    } else {
      setTag("name", "robots", "index, follow");
    }
  }, [title, description, path, noindex]);
}
