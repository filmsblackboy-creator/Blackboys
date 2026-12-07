// gallery-media — Edge Function administrativa.
// Gera URLs assinadas para upload/leitura/exclusão de mídia no R2
// (ou usa o Supabase Storage como fallback quando o R2 não está configurado).
//
// Requer JWT válido de admin/editor. Configure verify_jwt = true.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { getR2Config, presignR2, r2DeleteObject } from "../_shared/r2.ts";

const ROLE_ALLOWED = ["admin", "editor"];
const READ_EXPIRES = 3600;
const UPLOAD_EXPIRES = 900;

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }

  const headers = corsHeaders(origin);

  if (req.method !== "POST") {
    return json(405, { error: "Method not allowed" }, headers);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return json(401, { error: "Missing authorization" }, headers);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  try {
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) {
      return json(401, { error: "Invalid session" }, headers);
    }

    const admin = createClient(supabaseUrl, serviceKey);
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    if (!roleRow || !ROLE_ALLOWED.includes(roleRow.role)) {
      return json(403, { error: "Forbidden" }, headers);
    }

    const body = (await req.json()) as {
      action?: string;
      keys?: unknown;
      key?: unknown;
      contentType?: unknown;
    };

    const action = body.action;
    const r2 = getR2Config();
    const bucket = "gallery-media";

    if (action === "info") {
      return json(200, { r2: !!r2, bucket }, headers);
    }

    if (action === "sign-upload") {
      const key = typeof body.key === "string" ? body.key : "";
      const contentType =
        typeof body.contentType === "string" ? body.contentType : "application/octet-stream";
      if (!key) return json(400, { error: "Missing key" }, headers);

      if (r2) {
        const url = await presignR2(r2, {
          method: "PUT",
          key,
          expiresIn: UPLOAD_EXPIRES,
          contentType,
        });
        return json(200, { provider: "r2", uploadUrl: url, key }, headers);
      }
      // Fallback: cliente envia direto ao Supabase Storage (RLS de admin).
      return json(200, { provider: "supabase", key }, headers);
    }

    if (action === "sign-read" || action === "delete") {
      const keys = Array.isArray(body.keys)
        ? body.keys.filter((k): k is string => typeof k === "string" && k.length > 0)
        : [];
      if (keys.length === 0) {
        return json(400, { error: "Missing keys" }, headers);
      }
      if (keys.length > 500) {
        return json(400, { error: "Too many keys" }, headers);
      }

      if (action === "delete") {
        if (r2) {
          await Promise.all(keys.map((key) => r2DeleteObject(r2, key)));
          return json(200, { provider: "r2", deleted: keys.length }, headers);
        }
        const { error } = await admin.storage.from(bucket).remove(keys);
        if (error) return json(500, { error: error.message }, headers);
        return json(200, { provider: "supabase", deleted: keys.length }, headers);
      }

      const urls: Record<string, string> = {};
      if (r2) {
        await Promise.all(
          keys.map(async (key) => {
            urls[key] = await presignR2(r2, {
              method: "GET",
              key,
              expiresIn: READ_EXPIRES,
            });
          }),
        );
      } else {
        const { data, error } = await admin.storage.from(bucket).createSignedUrls(keys, READ_EXPIRES);
        if (error) return json(500, { error: error.message }, headers);
        for (const item of data ?? []) {
          if (item.path && item.signedUrl) urls[item.path] = item.signedUrl;
        }
      }
      return json(200, { provider: r2 ? "r2" : "supabase", urls }, headers);
    }

    return json(400, { error: "Unknown action" }, headers);
  } catch (error) {
    console.error("[gallery-media] error:", error);
    return json(500, { error: "Internal error" }, headers);
  }
});
