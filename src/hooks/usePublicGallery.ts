import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { galleryDb } from "@/lib/gallery/db";
import { callGalleryRpc } from "@/lib/gallery/storage";
import { getVisitorToken } from "@/lib/gallery/visitor";
import type {
  GalleryAlbumListing,
  PublicGallery,
  PublicGalleryPhoto,
} from "@/lib/gallery/types";

export type PublicGalleryStatus =
  | "loading"
  | "password"
  | "ready"
  | "expired"
  | "not_found"
  | "error";

interface PublicGalleryState {
  status: PublicGalleryStatus;
  gallery: PublicGallery | null;
  photos: PublicGalleryPhoto[];
  error: string | null;
}

interface PublicInvokeResponse {
  error?: string;
  gallery?: PublicGallery;
  photos?: PublicGalleryPhoto[];
  albums?: GalleryAlbumListing[];
}

async function invokePublic(body: Record<string, unknown>): Promise<PublicInvokeResponse> {
  const { data, error } = await supabase.functions.invoke("gallery-public", { body });
  if (error) throw error;
  return data as PublicInvokeResponse;
}

export function usePublicGallery(slug: string | undefined) {
  const [state, setState] = useState<PublicGalleryState>({
    status: "loading",
    gallery: null,
    photos: [],
    error: null,
  });
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const visitorRef = useRef<string>(getVisitorToken());
  const passwordRef = useRef<string | null>(null);

  const loadFavorites = useCallback(async (galleryId: string) => {
    try {
      const ids = await callGalleryRpc<string[]>("gallery_my_favorites", {
        _gallery_id: galleryId,
        _visitor_token: visitorRef.current,
      });
      setFavorites(new Set(ids ?? []));
    } catch {
      setFavorites(new Set());
    }
  }, []);

  const load = useCallback(
    async (password?: string | null) => {
      if (!slug) return;
      if (password !== undefined) passwordRef.current = password;
      setState((prev) => ({ ...prev, status: "loading", error: null }));

      try {
        const data = await invokePublic({ slug, password: passwordRef.current });

        if (data?.error) {
          const code = data.error as string;
          if (code === "password_required") {
            setState({ status: "password", gallery: null, photos: [], error: null });
          } else if (code === "invalid_password") {
            setState({ status: "password", gallery: null, photos: [], error: "Senha incorreta. Tente novamente." });
          } else if (code === "expired") {
            setState({ status: "expired", gallery: null, photos: [], error: null });
          } else if (code === "rate_limited") {
            setState({ status: "password", gallery: null, photos: [], error: "Muitas tentativas. Aguarde alguns minutos." });
          } else if (code === "not_found") {
            setState({ status: "not_found", gallery: null, photos: [], error: null });
          } else {
            setState({ status: "error", gallery: null, photos: [], error: "Não foi possível abrir a galeria." });
          }
          return;
        }

        const gallery = data.gallery as PublicGallery;
        const photos = (data.photos ?? []) as PublicGalleryPhoto[];
        setState({ status: "ready", gallery, photos, error: null });
        if (gallery?.id) void loadFavorites(gallery.id);
      } catch (error) {
        console.error("[gallery] load error", error);
        setState({
          status: "error",
          gallery: null,
          photos: [],
          error: "Galeria temporariamente indisponível.",
        });
      }
    },
    [slug, loadFavorites],
  );

  useEffect(() => {
    passwordRef.current = null;
    setFavorites(new Set());
    void load(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const toggleFavorite = useCallback(
    async (photoId: string) => {
      const gallery = state.gallery;
      if (!gallery) return;
      const wasFavorite = favorites.has(photoId);
      // Atualização otimista.
      setFavorites((prev) => {
        const next = new Set(prev);
        if (wasFavorite) next.delete(photoId);
        else next.add(photoId);
        return next;
      });
      try {
        await callGalleryRpc<boolean>("gallery_toggle_favorite", {
          _gallery_id: gallery.id,
          _photo_id: photoId,
          _visitor_token: visitorRef.current,
        });
      } catch (error) {
        // Reverte em caso de erro (limite, álbum indisponível, etc.).
        setFavorites((prev) => {
          const next = new Set(prev);
          if (wasFavorite) next.add(photoId);
          else next.delete(photoId);
          return next;
        });
        throw error;
      }
    },
    [favorites, state.gallery],
  );

  return {
    ...state,
    favorites,
    visitorToken: visitorRef.current,
    reload: load,
    toggleFavorite,
  };
}

export function usePublicGalleryList() {
  const [albums, setAlbums] = useState<GalleryAlbumListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const data = await invokePublic({ list: true });
        if (!active) return;
        setAlbums((data.albums ?? []) as GalleryAlbumListing[]);
      } catch (err) {
        if (!active) return;
        console.error("[gallery] list error", err);
        setError("Não foi possível carregar as galerias.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return { albums, loading, error };
}
