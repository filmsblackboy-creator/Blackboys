// Adaptador de armazenamento da galeria.
// Primário: Cloudflare R2 via Edge Function (URLs assinadas).
// Fallback: Supabase Storage privado (quando o R2 ainda não está configurado).

import { supabase } from "@/integrations/supabase/client";
import { GALLERY_BUCKET, galleryDb } from "./db";

export type MediaProvider = "r2" | "supabase";

interface SignUploadResponse {
  provider?: MediaProvider;
  uploadUrl?: string;
  key?: string;
  error?: string;
}

async function callMediaFunction<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("gallery-media", { body });
  if (error) throw error;
  return data as T;
}

async function uploadToSupabase(
  key: string,
  blob: Blob,
  contentType: string,
): Promise<void> {
  const { error } = await supabase.storage
    .from(GALLERY_BUCKET)
    .upload(key, blob, { contentType, upsert: true, cacheControl: "31536000" });
  if (error) throw error;
}

/**
 * Envia um arquivo para o armazenamento.
 * Tenta o R2 (URL assinada) e cai para o Supabase Storage se indisponível.
 */
export async function uploadMedia(
  key: string,
  blob: Blob,
  contentType: string,
  attempt = 0,
): Promise<MediaProvider> {
  try {
    // Tenta a Edge Function do R2; se indisponível, segue direto ao Supabase.
    let signed: SignUploadResponse | null = null;
    try {
      signed = await callMediaFunction<SignUploadResponse>({
        action: "sign-upload",
        key,
        contentType,
      });
    } catch {
      signed = null;
    }

    if (signed?.provider === "r2" && signed.uploadUrl) {
      const response = await fetch(signed.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: blob,
      });
      if (!response.ok) {
        throw new Error(`R2 upload failed (${response.status})`);
      }
      return "r2";
    }

    await uploadToSupabase(key, blob, contentType);
    return "supabase";
  } catch (error) {
    if (attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      return uploadMedia(key, blob, contentType, attempt + 1);
    }
    throw error;
  }
}

/** Gera URLs temporárias de leitura (preview administrativo). */
export async function signReadUrls(keys: string[]): Promise<Record<string, string>> {
  if (keys.length === 0) return {};
  try {
    const data = await callMediaFunction<{ urls?: Record<string, string> }>({
      action: "sign-read",
      keys,
    });
    return data?.urls ?? {};
  } catch {
    // Fallback: Supabase Storage direto (admin autenticado tem SELECT).
    const urls: Record<string, string> = {};
    await Promise.all(
      keys.map(async (key) => {
        const { data } = await supabase.storage.from(GALLERY_BUCKET).createSignedUrl(key, 3600);
        if (data?.signedUrl) urls[key] = data.signedUrl;
      }),
    );
    return urls;
  }
}

/** Remove arquivos do armazenamento. */
export async function deleteMedia(keys: string[]): Promise<void> {
  const clean = keys.filter(Boolean);
  if (clean.length === 0) return;
  try {
    await callMediaFunction({ action: "delete", keys: clean });
    return;
  } catch {
    const { error } = await supabase.storage.from(GALLERY_BUCKET).remove(clean);
    if (error) throw error;
  }
}

/** Lê a configuração de armazenamento (R2 ou Supabase). */
export async function getMediaProviderInfo(): Promise<{ r2: boolean; bucket: string }> {
  try {
    const data = await callMediaFunction<{ r2: boolean; bucket: string }>({ action: "info" });
    return { r2: !!data?.r2, bucket: data?.bucket ?? GALLERY_BUCKET };
  } catch {
    return { r2: false, bucket: GALLERY_BUCKET };
  }
}

/** Chama uma RPC do banco com tipagem frouxa (tabelas novas). */
export async function callGalleryRpc<T>(
  fn: string,
  args: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await galleryDb.rpc(fn, args);
  if (error) throw error;
  return data as T;
}
