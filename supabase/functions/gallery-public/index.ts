// gallery-public — Edge Function pública da galeria do cliente.
// Valida senha no servidor (RPC gallery_public_data), aplica rate limit e
// devolve o álbum com URLs temporárias assinadas (R2 ou Supabase Storage).
//
// Não exige login. Configure verify_jwt = false.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, isRateLimited, json } from "../_shared/cors.ts";
import { getR2Config, presignR2 } from "../_shared/r2.ts";

const READ_EXPIRES = 3600;
const BUCKET = "gallery-media";

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }

  const headers = corsHeaders(origin);

  if (req.method !== "POST") {
    return json(405, { error: "Method not allowed" }, headers);
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (isRateLimited(`gallery-public:${ip}`, 60, 60_000)) {
    return json(429, { error: "rate_limited" }, headers);
  }

  try {
    const body = (await req.json()) as {
      slug?: unknown;
      password?: unknown;
      list?: unknown;
    };

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    // Listagem pública (landing /galeria): álbuns sem senha, com capa assinada.
    if (body.list === true) {
      const { data: albumsData, error: albumsError } = await admin.rpc("gallery_list_public");
      if (albumsError) {
        console.error("[gallery-public] list error:", albumsError);
        return json(500, { error: "internal_error" }, headers);
      }
      const albums = (albumsData ?? []) as Array<Record<string, unknown>>;
      const r2 = getR2Config();
      const coverKeys = Array.from(
        new Set(
          albums
            .map((album) => album.cover_key)
            .filter((key): key is string => typeof key === "string" && key.length > 0),
        ),
      );

      const coverUrls: Record<string, string> = {};
      if (coverKeys.length > 0) {
        if (r2) {
          await Promise.all(
            coverKeys.map(async (key) => {
              coverUrls[key] = await presignR2(r2, { method: "GET", key, expiresIn: READ_EXPIRES });
            }),
          );
        } else {
          const { data: signed } = await admin.storage
            .from(BUCKET)
            .createSignedUrls(coverKeys, READ_EXPIRES);
          for (const item of signed ?? []) {
            if (item.path && item.signedUrl) coverUrls[item.path] = item.signedUrl;
          }
        }
      }

      const payload = albums.map((album) => ({
        ...album,
        cover_url:
          typeof album.cover_key === "string" ? coverUrls[album.cover_key] ?? null : null,
      }));
      return json(200, { albums: payload }, headers);
    }

    const slug = typeof body.slug === "string" ? body.slug.trim() : "";
    const password = typeof body.password === "string" ? body.password : null;

    if (!slug) {
      return json(400, { error: "not_found" }, headers);
    }

    const { data, error } = await admin.rpc("gallery_public_data", {
      _slug: slug,
      _password: password,
    });

    if (error) {
      console.error("[gallery-public] rpc error:", error);
      return json(500, { error: "internal_error" }, headers);
    }

    const payload = data as {
      error?: string;
      gallery?: Record<string, unknown>;
      photos?: Array<Record<string, unknown>>;
    } | null;

    if (!payload || payload.error) {
      return json(200, { error: payload?.error ?? "not_found" }, headers);
    }

    const gallery = payload.gallery ?? {};
    const photos = payload.photos ?? [];
    const r2 = getR2Config();

    const keys = new Set<string>();
    for (const photo of photos) {
      for (const field of ["original_key", "web_key", "thumb_key"]) {
        const value = photo[field];
        if (typeof value === "string" && value) keys.add(value);
      }
    }
    if (typeof gallery.cover_key === "string" && gallery.cover_key) {
      keys.add(gallery.cover_key);
    }

    const urlMap: Record<string, string> = {};
    if (r2) {
      await Promise.all(
        Array.from(keys).map(async (key) => {
          urlMap[key] = await presignR2(r2, { method: "GET", key, expiresIn: READ_EXPIRES });
        }),
      );
    } else {
      const { data: signed, error: signError } = await admin.storage
        .from(BUCKET)
        .createSignedUrls(Array.from(keys), READ_EXPIRES);
      if (signError) {
        console.error("[gallery-public] sign error:", signError);
        return json(500, { error: "internal_error" }, headers);
      }
      for (const item of signed ?? []) {
        if (item.path && item.signedUrl) urlMap[item.path] = item.signedUrl;
      }
    }

    const allowOriginal =
      gallery.download_enabled === true && gallery.download_original_enabled === true;

    const signedPhotos = photos.map((photo) => {
      const original = typeof photo.original_key === "string" ? photo.original_key : "";
      const web = typeof photo.web_key === "string" ? photo.web_key : original;
      const thumb = typeof photo.thumb_key === "string" ? photo.thumb_key : web;
      return {
        id: photo.id,
        filename: photo.filename,
        width: photo.width,
        height: photo.height,
        size_bytes: photo.size_bytes,
        thumb_url: urlMap[thumb] ?? urlMap[web] ?? urlMap[original] ?? null,
        web_url: urlMap[web] ?? urlMap[original] ?? null,
        original_url: allowOriginal ? urlMap[original] ?? null : null,
      };
    });

    const coverKey = typeof gallery.cover_key === "string" ? gallery.cover_key : "";
    const coverUrl =
      (coverKey && urlMap[coverKey]) ||
      signedPhotos[0]?.web_url ||
      null;

    // Contador de visualizações (best effort, não bloqueia a resposta).
    void admin.rpc("gallery_register_view", { _slug: slug }).then(
      () => {},
      () => {},
    );

    return json(
      200,
      {
        gallery: { ...gallery, cover_url: coverUrl },
        photos: signedPhotos,
      },
      headers,
    );
  } catch (error) {
    console.error("[gallery-public] error:", error);
    return json(500, { error: "internal_error" }, headers);
  }
});
