import { Heart, ImageOff } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { PublicGalleryPhoto } from "@/lib/gallery/types";
import { Watermark } from "./Watermark";

interface MasonryGalleryProps {
  photos: PublicGalleryPhoto[];
  favorites: Set<string>;
  onOpen: (index: number) => void;
  onToggleFavorite: (photoId: string) => void;
  watermarkEnabled?: boolean;
  watermarkText?: string;
  style?: "masonry" | "grid" | "cinematic";
  showFavoritesOnly?: boolean;
}

function LazyImage({
  photo,
  onOpen,
  className,
  contain = false,
}: {
  photo: PublicGalleryPhoto;
  onOpen: () => void;
  className?: string;
  contain?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const src = photo.thumb_url ?? photo.web_url;
  const aspect = photo.width && photo.height ? photo.width / photo.height : 0.75;

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "group relative block w-full overflow-hidden rounded-lg bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold",
        className,
      )}
      style={contain ? undefined : { aspectRatio: `${aspect}` }}
    >
      {!loaded && <span className="absolute inset-0 animate-pulse bg-white/10" />}
      {src ? (
        <img
          src={src}
          alt={photo.filename}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          className={cn(
            "h-full w-full object-cover transition-all duration-500 group-hover:scale-[1.03]",
            contain ? "object-contain" : "object-cover",
            loaded ? "opacity-100 blur-0" : "opacity-0 blur-md",
          )}
        />
      ) : (
        <span className="flex h-full min-h-[120px] w-full items-center justify-center text-white/30">
          <ImageOff className="h-6 w-6" />
        </span>
      )}
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
    </button>
  );
}

export function MasonryGallery({
  photos,
  favorites,
  onOpen,
  onToggleFavorite,
  watermarkEnabled,
  watermarkText = "Blackboy Photography",
  style = "masonry",
  showFavoritesOnly = false,
}: MasonryGalleryProps) {
  const list = showFavoritesOnly ? photos.filter((photo) => favorites.has(photo.id)) : photos;

  if (list.length === 0) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 text-white/50">
        <Heart className="h-8 w-8" />
        <p className="text-sm">
          {showFavoritesOnly
            ? "Você ainda não selecionou favoritos."
            : "Nenhuma fotografia disponível."}
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        style === "grid" && "grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4",
        style === "masonry" && "columns-2 gap-2 sm:columns-3 lg:columns-4 [column-fill:_balance]",
        style === "cinematic" && "columns-1 gap-4 sm:columns-2",
      )}
    >
      {list.map((photo) => {
        const originalIndex = photos.findIndex((p) => p.id === photo.id);
        const isFavorite = favorites.has(photo.id);
        return (
          <div
            key={photo.id}
            className={cn(
              "relative mb-2 break-inside-avoid",
              style === "cinematic" && "mb-4",
            )}
          >
            <div className="relative">
              <LazyImage
                photo={photo}
                onOpen={() => onOpen(originalIndex)}
                contain={style === "cinematic"}
              />
              {watermarkEnabled && (
                <Watermark text={watermarkText} className="rounded-lg opacity-70" />
              )}
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleFavorite(photo.id);
                }}
                aria-label={isFavorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}
                className={cn(
                  "absolute right-2 top-2 z-20 flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur transition-all",
                  isFavorite
                    ? "border-gold bg-gold text-black"
                    : "border-white/30 bg-black/40 text-white opacity-80 hover:opacity-100",
                )}
              >
                <Heart className={cn("h-4 w-4", isFavorite && "fill-current")} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
