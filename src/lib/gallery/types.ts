// Tipos do domínio de galerias fotográficas.
// As tabelas ainda não estão no Database gerado, então usamos um client
// levemente tipado (ver db.ts) para não depender da regeneração de types.

export type GalleryStatus = "draft" | "published" | "expired";
export type GalleryVisibility = "public" | "private";
export type GalleryStyle = "masonry" | "grid" | "cinematic";
export type GalleryPhotoOrder = "manual" | "newest" | "oldest" | "name";

export interface Gallery {
  id: string;
  client_id: string | null;
  title: string;
  slug: string;
  event_name: string | null;
  event_date: string | null;
  cover_photo_id: string | null;
  welcome_message: string | null;
  description: string | null;
  status: GalleryStatus;
  visibility: GalleryVisibility;
  password_hash: string | null;
  watermark_enabled: boolean;
  download_enabled: boolean;
  download_original_enabled: boolean;
  favorites_enabled: boolean;
  max_favorites: number | null;
  presentation_style: GalleryStyle;
  photo_order: GalleryPhotoOrder;
  expires_at: string | null;
  published_at: string | null;
  view_count: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface GalleryPhoto {
  id: string;
  gallery_id: string;
  original_key: string;
  web_key: string | null;
  thumb_key: string | null;
  filename: string;
  mime_type: string | null;
  width: number | null;
  height: number | null;
  size_bytes: number;
  display_order: number;
  created_at: string;
}

export interface GalleryFavorite {
  id: string;
  gallery_id: string;
  photo_id: string;
  visitor_token: string;
  created_at: string;
}

export interface GallerySettings {
  id: boolean;
  brand_name: string;
  logo_url: string | null;
  whatsapp_number: string | null;
  default_download_enabled: boolean;
  default_favorites_enabled: boolean;
  default_max_favorites: number | null;
  default_watermark: boolean;
  storage_quota_bytes: number;
  default_expiry_days: number | null;
  updated_at: string;
}

/** Álbum com dados agregados usados na listagem administrativa. */
export interface GallerySummary extends Gallery {
  client_name: string | null;
  photo_count: number;
  favorite_count: number;
  storage_bytes: number;
  cover_thumb_url: string | null;
}

export interface GalleryStats {
  galleries_total: number;
  galleries_published: number;
  galleries_draft: number;
  galleries_expired: number;
  photos_total: number;
  favorites_total: number;
  storage_bytes: number;
  clients_total: number;
}

/** Fotografia já resolvida com URLs assinadas, como o cliente vê. */
export interface PublicGalleryPhoto {
  id: string;
  filename: string;
  width: number | null;
  height: number | null;
  size_bytes: number;
  thumb_url: string | null;
  web_url: string | null;
  original_url: string | null;
  favorite?: boolean;
}

/** Álbum público retornado pela Edge Function gallery-public. */
export interface PublicGallery {
  id: string;
  title: string;
  slug: string;
  client_name?: string | null;
  event_name: string | null;
  event_date: string | null;
  welcome_message: string | null;
  description: string | null;
  visibility: GalleryVisibility;
  watermark_enabled: boolean;
  download_enabled: boolean;
  download_original_enabled: boolean;
  favorites_enabled: boolean;
  max_favorites: number | null;
  presentation_style: GalleryStyle;
  photo_order: GalleryPhotoOrder;
  expires_at: string | null;
  cover_url: string | null;
}

export interface GalleryAlbumListing {
  id: string;
  slug: string;
  title: string;
  event_name: string | null;
  event_date: string | null;
  cover_key: string | null;
  cover_url?: string | null;
  photo_count: number;
}

export type GalleryErrorCode =
  | "not_found"
  | "expired"
  | "password_required"
  | "invalid_password"
  | "rate_limited"
  | "internal_error";
