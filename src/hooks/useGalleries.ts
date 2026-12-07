import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { galleryDb } from "@/lib/gallery/db";
import { callGalleryRpc, signReadUrls } from "@/lib/gallery/storage";
import { slugify } from "@/lib/gallery/format";
import type {
  Gallery,
  GalleryPhoto,
  GallerySettings,
  GalleryStats,
  GallerySummary,
} from "@/lib/gallery/types";

const QK = {
  all: ["galleries"] as const,
  list: ["galleries", "list"] as const,
  detail: (id: string) => ["galleries", "detail", id] as const,
  stats: ["galleries", "stats"] as const,
  settings: ["gallery-settings"] as const,
  favorites: (id: string) => ["galleries", "favorites", id] as const,
};

export interface GalleryPhotoWithUrls extends GalleryPhoto {
  thumb_url: string | null;
  web_url: string | null;
  original_url: string | null;
}

interface RawPhoto {
  id: string;
  gallery_id: string;
  thumb_key: string | null;
  web_key: string | null;
  original_key: string;
  size_bytes: number;
}

/** Lista de álbuns com métricas agregadas para o painel. */
export function useGalleries() {
  return useQuery({
    queryKey: QK.list,
    queryFn: async (): Promise<GallerySummary[]> => {
      const [galleriesRes, photosRes, favoritesRes, clientsRes] = await Promise.all([
        galleryDb.from("galleries").select("*").order("created_at", { ascending: false }),
        galleryDb.from("gallery_photos").select("id, gallery_id, thumb_key, size_bytes"),
        galleryDb.from("gallery_favorites").select("gallery_id"),
        galleryDb.from("clients").select("id, name"),
      ]);

      const error =
        galleriesRes.error ?? photosRes.error ?? favoritesRes.error ?? clientsRes.error;
      if (error) throw error;

      const galleries = (galleriesRes.data ?? []) as Gallery[];
      const photos = (photosRes.data ?? []) as RawPhoto[];
      const favorites = (favoritesRes.data ?? []) as { gallery_id: string }[];
      const clients = (clientsRes.data ?? []) as { id: string; name: string }[];

      const clientMap = new Map(clients.map((c) => [c.id, c.name]));
      const photosByGallery = new Map<string, RawPhoto[]>();
      for (const photo of photos) {
        const list = photosByGallery.get(photo.gallery_id) ?? [];
        list.push(photo);
        photosByGallery.set(photo.gallery_id, list);
      }
      const favoriteCount = new Map<string, number>();
      for (const fav of favorites) {
        favoriteCount.set(fav.gallery_id, (favoriteCount.get(fav.gallery_id) ?? 0) + 1);
      }

      const coverKeys = galleries
        .map((g) => photosByGallery.get(g.id)?.find((p) => p.id === g.cover_photo_id)?.thumb_key)
        .filter((k): k is string => !!k);

      const coverUrls = await signReadUrls(Array.from(new Set(coverKeys)));

      return galleries.map((gallery) => {
        const galleryPhotos = photosByGallery.get(gallery.id) ?? [];
        const cover =
          galleryPhotos.find((p) => p.id === gallery.cover_photo_id) ?? galleryPhotos[0];
        return {
          ...gallery,
          client_name: gallery.client_id ? clientMap.get(gallery.client_id) ?? null : null,
          photo_count: galleryPhotos.length,
          favorite_count: favoriteCount.get(gallery.id) ?? 0,
          storage_bytes: galleryPhotos.reduce((sum, p) => sum + Number(p.size_bytes ?? 0), 0),
          cover_thumb_url: cover?.thumb_key ? coverUrls[cover.thumb_key] ?? null : null,
        };
      });
    },
  });
}

/** Um álbum com fotos e URLs temporárias para o editor administrativo. */
export function useGallery(id: string | undefined) {
  return useQuery({
    queryKey: QK.detail(id ?? "none"),
    enabled: !!id,
    queryFn: async () => {
      const [galleryRes, photosRes, favoritesRes] = await Promise.all([
        galleryDb.from("galleries").select("*").eq("id", id).single(),
        galleryDb
          .from("gallery_photos")
          .select("*")
          .eq("gallery_id", id)
          .order("display_order", { ascending: true }),
        galleryDb.from("gallery_favorites").select("photo_id").eq("gallery_id", id),
      ]);

      const error = galleryRes.error ?? photosRes.error ?? favoritesRes.error;
      if (error) throw error;

      const photos = (photosRes.data ?? []) as GalleryPhoto[];
      const favoriteRows = (favoritesRes.data ?? []) as { photo_id: string }[];
      const favoriteCount = new Map<string, number>();
      for (const row of favoriteRows) {
        favoriteCount.set(row.photo_id, (favoriteCount.get(row.photo_id) ?? 0) + 1);
      }

      const keys = new Set<string>();
      for (const photo of photos) {
        if (photo.thumb_key) keys.add(photo.thumb_key);
        if (photo.web_key) keys.add(photo.web_key);
      }
      const urls = await signReadUrls(Array.from(keys));

      const photosWithUrls: GalleryPhotoWithUrls[] = photos.map((photo) => ({
        ...photo,
        thumb_url: photo.thumb_key ? urls[photo.thumb_key] ?? null : null,
        web_url: photo.web_key ? urls[photo.web_key] ?? null : null,
        original_url: urls[photo.original_key] ?? null,
      }));

      return {
        gallery: galleryRes.data as Gallery,
        photos: photosWithUrls,
        favoriteCount,
        favoritesTotal: favoriteRows.length,
      };
    },
  });
}

/** Fotografias favoritas agrupadas por visitante (visão do fotógrafo). */
export function useGalleryFavorites(galleryId: string | undefined) {
  return useQuery({
    queryKey: QK.favorites(galleryId ?? "none"),
    enabled: !!galleryId,
    queryFn: async () => {
      const [favRes, photosRes] = await Promise.all([
        galleryDb
          .from("gallery_favorites")
          .select("photo_id, visitor_token, created_at")
          .eq("gallery_id", galleryId)
          .order("created_at", { ascending: true }),
        galleryDb.from("gallery_photos").select("id, filename, thumb_key").eq("gallery_id", galleryId),
      ]);
      const error = favRes.error ?? photosRes.error;
      if (error) throw error;

      const photos = (photosRes.data ?? []) as { id: string; filename: string; thumb_key: string | null }[];
      const photoMap = new Map(photos.map((p) => [p.id, p]));
      const keys = photos.map((p) => p.thumb_key).filter((k): k is string => !!k);
      const urls = await signReadUrls(keys);

      const groups = new Map<string, { visitor: string; items: { id: string; filename: string; thumb_url: string | null }[] }>();
      for (const fav of (favRes.data ?? []) as { photo_id: string; visitor_token: string }[]) {
        const photo = photoMap.get(fav.photo_id);
        if (!photo) continue;
        const group = groups.get(fav.visitor_token) ?? { visitor: fav.visitor_token, items: [] };
        group.items.push({
          id: photo.id,
          filename: photo.filename,
          thumb_url: photo.thumb_key ? urls[photo.thumb_key] ?? null : null,
        });
        groups.set(fav.visitor_token, group);
      }
      return Array.from(groups.values());
    },
  });
}

export function useGalleryStats() {
  return useQuery({
    queryKey: QK.stats,
    queryFn: () => callGalleryRpc<GalleryStats>("gallery_admin_stats", {}),
  });
}

export function useGallerySettings() {
  return useQuery({
    queryKey: QK.settings,
    queryFn: async (): Promise<GallerySettings> => {
      const { data, error } = await galleryDb.from("gallery_settings").select("*").eq("id", true).single();
      if (error) throw error;
      return data as GallerySettings;
    },
  });
}

// -------------------------------------------------------------
// MUTAÇÕES
// -------------------------------------------------------------

function useInvalidateGalleries() {
  const queryClient = useQueryClient();
  return (id?: string) => {
    queryClient.invalidateQueries({ queryKey: QK.all });
    queryClient.invalidateQueries({ queryKey: QK.settings });
    if (id) queryClient.invalidateQueries({ queryKey: QK.detail(id) });
  };
}

export interface GalleryInput {
  title: string;
  slug?: string;
  client_id?: string | null;
  event_name?: string | null;
  event_date?: string | null;
  welcome_message?: string | null;
  description?: string | null;
  visibility?: Gallery["visibility"];
  watermark_enabled?: boolean;
  download_enabled?: boolean;
  download_original_enabled?: boolean;
  favorites_enabled?: boolean;
  max_favorites?: number | null;
  presentation_style?: Gallery["presentation_style"];
  photo_order?: Gallery["photo_order"];
  expires_at?: string | null;
  status?: Gallery["status"];
}

export function useCreateGallery() {
  const invalidate = useInvalidateGalleries();
  return useMutation({
    mutationFn: async (input: GalleryInput) => {
      const baseSlug = slugify(input.slug || input.title) || `album-${Date.now()}`;
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const slug = attempt === 0 ? baseSlug : `${baseSlug}-${attempt + 1}`;
        const payload = {
          ...input,
          slug,
          status: input.status ?? "draft",
          published_at: input.status === "published" ? new Date().toISOString() : null,
        };
        const { data, error } = await galleryDb.from("galleries").insert(payload).select().single();
        if (!error) return data as Gallery;
        // 23505 = unique_violation (slug já em uso): tenta um sufixo.
        if (error.code !== "23505") throw error;
      }
      throw new Error("Não foi possível gerar um link único para o álbum.");
    },
    onSuccess: () => {
      invalidate();
      toast.success("Álbum criado!");
    },
    onError: (error) => {
      console.error(error);
      toast.error("Erro ao criar álbum");
    },
  });
}

export function useUpdateGallery() {
  const invalidate = useInvalidateGalleries();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<GalleryInput> & { id: string }) => {
      const { error } = await galleryDb.from("galleries").update(updates).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_data, variables) => {
      invalidate(variables.id);
      toast.success("Álbum atualizado!");
    },
    onError: (error) => {
      console.error(error);
      toast.error("Erro ao atualizar álbum");
    },
  });
}

export function useDeleteGallery() {
  const invalidate = useInvalidateGalleries();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data: photos } = await galleryDb
        .from("gallery_photos")
        .select("original_key, web_key, thumb_key")
        .eq("gallery_id", id);

      // Remove os arquivos do bucket antes da linha (best effort).
      const keys = ((photos ?? []) as { original_key: string; web_key: string | null; thumb_key: string | null }[])
        .flatMap((p) => [p.original_key, p.web_key, p.thumb_key])
        .filter((k): k is string => !!k);
      if (keys.length > 0) {
        const { deleteMedia } = await import("@/lib/gallery/storage");
        await deleteMedia(keys).catch(() => {});
      }

      const { error } = await galleryDb.from("galleries").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Álbum excluído!");
    },
    onError: (error) => {
      console.error(error);
      toast.error("Erro ao excluir álbum");
    },
  });
}

export function useDuplicateGallery() {
  const invalidate = useInvalidateGalleries();
  return useMutation({
    mutationFn: async (id: string) => callGalleryRpc<string>("gallery_duplicate", { _gallery_id: id }),
    onSuccess: () => {
      invalidate();
      toast.success("Álbum duplicado como rascunho!");
    },
    onError: (error) => {
      console.error(error);
      toast.error("Erro ao duplicar álbum");
    },
  });
}

export function useSetGalleryPassword() {
  return useMutation({
    mutationFn: async ({ id, password }: { id: string; password: string | null }) =>
      callGalleryRpc<void>("gallery_set_password", { _gallery_id: id, _password: password }),
    onSuccess: () => toast.success("Senha do álbum atualizada!"),
    onError: (error) => {
      console.error(error);
      toast.error("Erro ao atualizar senha");
    },
  });
}

export function usePublishGallery() {
  const invalidate = useInvalidateGalleries();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Gallery["status"] }) => {
      const { error } = await galleryDb
        .from("galleries")
        .update({
          status,
          published_at: status === "published" ? new Date().toISOString() : null,
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      invalidate(vars.id);
      toast.success(vars.status === "published" ? "Álbum publicado!" : "Álbum despublicado.");
    },
    onError: (error) => {
      console.error(error);
      toast.error("Erro ao alterar publicação");
    },
  });
}

export function useReorderPhotos() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ galleryId, orderedIds }: { galleryId: string; orderedIds: string[] }) => {
      await Promise.all(
        orderedIds.map((id, index) =>
          galleryDb.from("gallery_photos").update({ display_order: index }).eq("id", id),
        ),
      );
      return galleryId;
    },
    onSuccess: (galleryId) => {
      queryClient.invalidateQueries({ queryKey: QK.detail(galleryId) });
      queryClient.invalidateQueries({ queryKey: QK.list });
    },
    onError: (error) => {
      console.error(error);
      toast.error("Erro ao reordenar fotografias");
    },
  });
}

export function useSetCoverPhoto() {
  const invalidate = useInvalidateGalleries();
  return useMutation({
    mutationFn: async ({ galleryId, photoId }: { galleryId: string; photoId: string }) => {
      const { error } = await galleryDb
        .from("galleries")
        .update({ cover_photo_id: photoId })
        .eq("id", galleryId);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      invalidate(vars.galleryId);
      toast.success("Capa atualizada!");
    },
    onError: (error) => {
      console.error(error);
      toast.error("Erro ao definir capa");
    },
  });
}

export function useDeletePhoto() {
  const invalidate = useInvalidateGalleries();
  return useMutation({
    mutationFn: async ({ galleryId, photo }: { galleryId: string; photo: GalleryPhotoWithUrls }) => {
      const { deleteMedia } = await import("@/lib/gallery/storage");
      const keys = [photo.original_key, photo.web_key, photo.thumb_key].filter(
        (k): k is string => !!k,
      );
      await deleteMedia(keys).catch(() => {});
      const { error } = await galleryDb.from("gallery_photos").delete().eq("id", photo.id);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      invalidate(vars.galleryId);
      toast.success("Fotografia removida.");
    },
    onError: (error) => {
      console.error(error);
      toast.error("Erro ao remover fotografia");
    },
  });
}

export function useUpdateGallerySettings() {
  const invalidate = useInvalidateGalleries();
  return useMutation({
    mutationFn: async (updates: Partial<GallerySettings>) => {
      const { error } = await galleryDb.from("gallery_settings").update(updates).eq("id", true);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Configurações salvas!");
    },
    onError: (error) => {
      console.error(error);
      toast.error("Erro ao salvar configurações");
    },
  });
}

export function useRefreshExpiredGalleries() {
  const invalidate = useInvalidateGalleries();
  return useMutation({
    mutationFn: () => callGalleryRpc<number>("gallery_refresh_expired", {}),
    onSuccess: () => invalidate(),
  });
}
