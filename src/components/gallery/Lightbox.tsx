import { ChevronLeft, ChevronRight, Download, Heart, Share2, X } from "lucide-react";
import { useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";
import type { PublicGalleryPhoto } from "@/lib/gallery/types";
import { downloadUrl } from "@/lib/gallery/download";
import { Watermark } from "./Watermark";

interface LightboxProps {
  photos: PublicGalleryPhoto[];
  index: number;
  onClose: () => void;
  onIndexChange: (index: number) => void;
  favorites: Set<string>;
  onToggleFavorite: (photoId: string) => void;
  downloadEnabled?: boolean;
  watermarkEnabled?: boolean;
  watermarkText?: string;
  onShare?: () => void;
}

export function Lightbox({
  photos,
  index,
  onClose,
  onIndexChange,
  favorites,
  onToggleFavorite,
  downloadEnabled,
  watermarkEnabled,
  watermarkText,
  onShare,
}: LightboxProps) {
  const photo = photos[index];
  const total = photos.length;

  const goPrev = useCallback(() => {
    onIndexChange((index - 1 + total) % total);
  }, [index, total, onIndexChange]);

  const goNext = useCallback(() => {
    onIndexChange((index + 1) % total);
  }, [index, total, onIndexChange]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") goPrev();
      if (event.key === "ArrowRight") goNext();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose, goPrev, goNext]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  if (!photo) return null;
  const isFavorite = favorites.has(photo.id);
  const source = photo.original_url ?? photo.web_url ?? photo.thumb_url;
  const downloadHref = photo.original_url ?? photo.web_url;

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-black/95 backdrop-blur-sm">
      {/* Topbar */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 text-white">
        <span className="text-xs tabular-nums text-white/60">
          {index + 1} / {total}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleFavorite(photo.id)}
            aria-label="Favoritar"
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-full transition-colors",
              isFavorite ? "bg-gold text-black" : "text-white/80 hover:bg-white/10",
            )}
          >
            <Heart className={cn("h-5 w-5", isFavorite && "fill-current")} />
          </button>
          {downloadEnabled && downloadHref && (
            <button
              type="button"
              onClick={() => void downloadUrl(downloadHref, photo.filename)}
              aria-label="Baixar fotografia"
              className="flex h-10 w-10 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10"
            >
              <Download className="h-5 w-5" />
            </button>
          )}
          {onShare && (
            <button
              type="button"
              onClick={onShare}
              aria-label="Compartilhar"
              className="flex h-10 w-10 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10"
            >
              <Share2 className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-10 w-10 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Imagem */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden px-2 pb-4">
        {source ? (
          <div className="relative max-h-full">
            <img
              src={source}
              alt={photo.filename}
              className="max-h-[calc(100vh-9rem)] max-w-full object-contain"
            />
            {watermarkEnabled && (
              <Watermark text={watermarkText ?? "Blackboy Photography"} className="opacity-60" />
            )}
          </div>
        ) : (
          <p className="text-white/50">Prévia indisponível.</p>
        )}

        {total > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Anterior"
              className="absolute left-2 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition-colors hover:bg-white/20"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Próxima"
              className="absolute right-2 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition-colors hover:bg-white/20"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
