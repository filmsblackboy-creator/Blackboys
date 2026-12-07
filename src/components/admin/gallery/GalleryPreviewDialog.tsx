import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GalleryCover } from "@/components/gallery/GalleryCover";
import { MasonryGallery } from "@/components/gallery/MasonryGallery";
import { Lightbox } from "@/components/gallery/Lightbox";
import type { Gallery, PublicGallery, PublicGalleryPhoto } from "@/lib/gallery/types";
import type { GalleryPhotoWithUrls } from "@/hooks/useGalleries";

interface GalleryPreviewDialogProps {
  open: boolean;
  onClose: () => void;
  gallery: Gallery;
  photos: GalleryPhotoWithUrls[];
}

/** Pré-visualização do álbum antes da publicação, usando URLs assinadas do admin. */
export function GalleryPreviewDialog({ open, onClose, gallery, photos }: GalleryPreviewDialogProps) {
  const [entered, setEntered] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [favorites] = useState<Set<string>>(new Set());

  const publicPhotos: PublicGalleryPhoto[] = useMemo(
    () =>
      photos.map((photo) => ({
        id: photo.id,
        filename: photo.filename,
        width: photo.width,
        height: photo.height,
        size_bytes: photo.size_bytes,
        thumb_url: photo.thumb_url,
        web_url: photo.web_url,
        original_url: photo.original_url,
      })),
    [photos],
  );

  const cover =
    photos.find((photo) => photo.id === gallery.cover_photo_id) ?? photos[0] ?? null;

  const publicGallery: PublicGallery = {
    id: gallery.id,
    title: gallery.title,
    slug: gallery.slug,
    event_name: gallery.event_name,
    event_date: gallery.event_date,
    welcome_message: gallery.welcome_message,
    description: gallery.description,
    visibility: gallery.visibility,
    watermark_enabled: gallery.watermark_enabled,
    download_enabled: gallery.download_enabled,
    download_original_enabled: gallery.download_original_enabled,
    favorites_enabled: gallery.favorites_enabled,
    max_favorites: gallery.max_favorites,
    presentation_style: gallery.presentation_style,
    photo_order: gallery.photo_order,
    expires_at: gallery.expires_at,
    cover_url: cover?.web_url ?? cover?.thumb_url ?? null,
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-black">
      <div className="sticky top-0 z-20 flex items-center justify-between bg-black/80 px-4 py-2 backdrop-blur">
        <p className="text-xs uppercase tracking-[0.2em] text-white/60">
          Pré-visualização {gallery.status !== "published" && "· não publicado"}
        </p>
        <Button variant="ghost" size="sm" className="text-white" onClick={onClose}>
          <X className="h-4 w-4" /> Fechar
        </Button>
      </div>

      {!entered ? (
        <GalleryCover gallery={publicGallery} onEnter={() => setEntered(true)} />
      ) : (
        <div className="mx-auto max-w-6xl px-3 py-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl tracking-wide text-white">{gallery.title}</h2>
              <p className="text-sm text-white/50">{publicPhotos.length} fotografias</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setEntered(false)}>
              Ver capa
            </Button>
          </div>
          <MasonryGallery
            photos={publicPhotos}
            favorites={favorites}
            onOpen={setLightbox}
            onToggleFavorite={() => {}}
            watermarkEnabled={gallery.watermark_enabled}
            style={gallery.presentation_style}
          />
        </div>
      )}

      {lightbox !== null && (
        <Lightbox
          photos={publicPhotos}
          index={lightbox}
          onClose={() => setLightbox(null)}
          onIndexChange={setLightbox}
          favorites={favorites}
          onToggleFavorite={() => {}}
          downloadEnabled={gallery.download_enabled}
          watermarkEnabled={gallery.watermark_enabled}
        />
      )}
    </div>
  );
}
