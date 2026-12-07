import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Heart,
  ImageOff,
  Loader2,
  Star,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  useDeletePhoto,
  useReorderPhotos,
  useSetCoverPhoto,
  type GalleryPhotoWithUrls,
} from "@/hooks/useGalleries";
import { cn } from "@/lib/utils";

interface PhotoAdminGridProps {
  galleryId: string;
  photos: GalleryPhotoWithUrls[];
  coverPhotoId: string | null;
  favoriteCount: Map<string, number>;
}

export function PhotoAdminGrid({
  galleryId,
  photos,
  coverPhotoId,
  favoriteCount,
}: PhotoAdminGridProps) {
  const reorder = useReorderPhotos();
  const setCover = useSetCoverPhoto();
  const deletePhoto = useDeletePhoto();

  const [order, setOrder] = useState<string[]>([]);
  const [toDelete, setToDelete] = useState<GalleryPhotoWithUrls | null>(null);
  const dragId = useRef<string | null>(null);

  useEffect(() => {
    setOrder(photos.map((photo) => photo.id));
  }, [photos]);

  const photoMap = useMemo(() => new Map(photos.map((photo) => [photo.id, photo])), [photos]);

  const ordered = useMemo(
    () => order.map((id) => photoMap.get(id)).filter((photo): photo is GalleryPhotoWithUrls => !!photo),
    [order, photoMap],
  );

  const persistOrder = (nextOrder: string[]) => {
    setOrder(nextOrder);
    void reorder.mutateAsync({ galleryId, orderedIds: nextOrder });
  };

  const move = (photoId: string, direction: -1 | 1) => {
    const index = order.indexOf(photoId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= order.length) return;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    persistOrder(next);
  };

  const handleDrop = (targetId: string) => {
    const sourceId = dragId.current;
    dragId.current = null;
    if (!sourceId || sourceId === targetId) return;
    const next = order.filter((id) => id !== sourceId);
    const targetIndex = next.indexOf(targetId);
    next.splice(targetIndex < 0 ? next.length : targetIndex, 0, sourceId);
    persistOrder(next);
  };

  if (photos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-12 text-center">
        <ImageOff className="h-8 w-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          Nenhuma fotografia ainda. Envie os arquivos acima para começar.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
        <span>{photos.length} fotografia(s) · arraste para reordenar</span>
        {reorder.isPending && <Loader2 className="h-4 w-4 animate-spin text-gold" />}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {ordered.map((photo, index) => {
          const isCover = photo.id === coverPhotoId;
          const favs = favoriteCount.get(photo.id) ?? 0;
          return (
            <div
              key={photo.id}
              draggable
              onDragStart={() => {
                dragId.current = photo.id;
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                handleDrop(photo.id);
              }}
              className={cn(
                "group relative overflow-hidden rounded-lg border bg-card",
                isCover ? "border-gold" : "border-border",
              )}
            >
              <div className="relative aspect-[4/3] bg-black/20">
                {photo.thumb_url || photo.web_url ? (
                  <img
                    src={photo.thumb_url ?? photo.web_url ?? ""}
                    alt={photo.filename}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground">
                    <ImageOff className="h-6 w-6" />
                  </div>
                )}

                <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] tabular-nums text-white">
                  {index + 1}
                </span>

                {isCover && (
                  <Badge className="absolute right-2 top-2 gap-1 border-gold/40 bg-gold text-black">
                    <Star className="h-3 w-3 fill-current" /> Capa
                  </Badge>
                )}

                {favs > 0 && (
                  <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white">
                    <Heart className="h-3 w-3 fill-gold text-gold" />
                    {favs}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-1 p-1.5">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  title="Definir como capa"
                  onClick={() => setCover.mutate({ galleryId, photoId: photo.id })}
                >
                  <Star className={cn("h-3.5 w-3.5", isCover && "fill-gold text-gold")} />
                </Button>
                <div className="flex items-center">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    disabled={index === 0}
                    onClick={() => move(photo.id, -1)}
                    title="Mover para esquerda"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    disabled={index === ordered.length - 1}
                    onClick={() => move(photo.id, 1)}
                    title="Mover para direita"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-destructive hover:text-destructive"
                  onClick={() => setToDelete(photo)}
                  title="Excluir fotografia"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <AlertDialog open={!!toDelete} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir fotografia?</AlertDialogTitle>
            <AlertDialogDescription>
              A imagem "{toDelete?.filename}" será removida do álbum e do armazenamento. Esta ação
              não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (!toDelete) return;
                deletePhoto.mutate(
                  { galleryId, photo: toDelete },
                  { onSettled: () => setToDelete(null) },
                );
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
