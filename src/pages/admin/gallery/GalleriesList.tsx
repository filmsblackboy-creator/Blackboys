import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CalendarDays,
  Copy,
  Eye,
  FolderOpen,
  Heart,
  Images,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Share2,
  Star,
  Trash2,
} from "lucide-react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useDeleteGallery,
  useDuplicateGallery,
  useGalleries,
} from "@/hooks/useGalleries";
import { formatBytes, formatDate, galleryShareUrl, whatsappShareLink } from "@/lib/gallery/format";
import type { GallerySummary } from "@/lib/gallery/types";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | "draft" | "published" | "expired";

const STATUS_META: Record<string, { label: string; className: string }> = {
  draft: { label: "Rascunho", className: "bg-muted text-muted-foreground border-border" },
  published: { label: "Publicado", className: "bg-green-500/15 text-green-400 border-green-500/30" },
  expired: { label: "Expirado", className: "bg-red-500/15 text-red-400 border-red-500/30" },
};

function effectiveStatus(gallery: GallerySummary) {
  if (
    gallery.status === "published" &&
    gallery.expires_at &&
    new Date(gallery.expires_at).getTime() < Date.now()
  ) {
    return "expired";
  }
  return gallery.status;
}

export default function GalleriesList() {
  const navigate = useNavigate();
  const { data: galleries, isLoading } = useGalleries();
  const deleteGallery = useDeleteGallery();
  const duplicateGallery = useDuplicateGallery();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [toDelete, setToDelete] = useState<GallerySummary | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (galleries ?? []).filter((gallery) => {
      const status = effectiveStatus(gallery);
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (!term) return true;
      return (
        gallery.title.toLowerCase().includes(term) ||
        gallery.slug.toLowerCase().includes(term) ||
        (gallery.client_name ?? "").toLowerCase().includes(term) ||
        (gallery.event_name ?? "").toLowerCase().includes(term)
      );
    });
  }, [galleries, search, statusFilter]);

  const counts = useMemo(() => {
    const base = { all: 0, draft: 0, published: 0, expired: 0 };
    for (const gallery of galleries ?? []) {
      base.all += 1;
      base[effectiveStatus(gallery) as "draft" | "published" | "expired"] += 1;
    }
    return base;
  }, [galleries]);

  const copyLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(galleryShareUrl(slug));
      toast.success("Link copiado!");
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
  };

  const openShare = (gallery: GallerySummary) => {
    const url = galleryShareUrl(gallery.slug);
    window.open(
      whatsappShareLink({
        message: `Olá! Sua galeria de fotos "${gallery.title}" está pronta:`,
        url,
      }),
      "_blank",
      "noopener,noreferrer",
    );
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-wide">Galerias</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Álbuns de entrega para seus clientes — link exclusivo, senha opcional e favoritos.
            </p>
          </div>
          <Button asChild>
            <Link to="/admin/albuns/new">
              <Plus className="mr-2 h-4 w-4" />
              Novo álbum
            </Link>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["all", "published", "draft", "expired"] as StatusFilter[]).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                statusFilter === status
                  ? "border-gold bg-gold text-black"
                  : "border-border bg-card text-muted-foreground hover:text-white",
              )}
            >
              {status === "all" ? "Todos" : STATUS_META[status].label}
              <span className="ml-1.5 opacity-70">{counts[status]}</span>
            </button>
          ))}

          <div className="relative ml-auto w-full max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar álbum, cliente ou evento..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-gold" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card py-16 text-center">
            <FolderOpen className="mx-auto mb-3 h-12 w-12 text-muted-foreground" />
            <h3 className="text-lg font-medium">Nenhum álbum encontrado</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {search || statusFilter !== "all"
                ? "Ajuste a busca ou o filtro de status."
                : "Crie seu primeiro álbum de entrega."}
            </p>
            {!search && statusFilter === "all" && (
              <Button asChild className="mt-4">
                <Link to="/admin/albuns/new">
                  <Plus className="mr-2 h-4 w-4" /> Criar álbum
                </Link>
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((gallery) => {
              const status = effectiveStatus(gallery);
              const meta = STATUS_META[status];
              return (
                <article
                  key={gallery.id}
                  className="group overflow-hidden rounded-xl border border-border bg-card"
                >
                  <div className="relative aspect-[16/9] overflow-hidden bg-black/30">
                    {gallery.cover_thumb_url ? (
                      <img
                        src={gallery.cover_thumb_url}
                        alt={gallery.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-muted-foreground">
                        <Images className="h-10 w-10" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                    <Badge variant="outline" className={cn("absolute left-3 top-3", meta.className)}>
                      {meta.label}
                    </Badge>
                    <div className="absolute bottom-3 left-3 right-3">
                      <h3 className="truncate font-display text-xl text-white">{gallery.title}</h3>
                      <p className="truncate text-xs text-white/70">
                        {gallery.client_name ?? "Sem cliente vinculado"}
                        {gallery.event_name ? ` · ${gallery.event_name}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 p-3">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Images className="h-3.5 w-3.5" /> {gallery.photo_count}
                      </span>
                      <span className="flex items-center gap-1">
                        <Heart className="h-3.5 w-3.5" /> {gallery.favorite_count}
                      </span>
                      <span>{formatBytes(gallery.storage_bytes)}</span>
                      {gallery.event_date && (
                        <span className="flex items-center gap-1">
                          <CalendarDays className="h-3.5 w-3.5" /> {formatDate(gallery.event_date)}
                        </span>
                      )}
                      {gallery.cover_photo_id && (
                        <span className="flex items-center gap-1 text-gold">
                          <Star className="h-3.5 w-3.5 fill-current" /> capa
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <code className="truncate rounded bg-muted/60 px-2 py-1 text-[11px] text-muted-foreground">
                        /galeria/{gallery.slug}
                      </code>
                      <div className="flex items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Copiar link"
                          onClick={() => void copyLink(gallery.slug)}
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Compartilhar no WhatsApp"
                          onClick={() => openShare(gallery)}
                        >
                          <Share2 className="h-4 w-4" />
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost" title="Mais ações">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => navigate(`/admin/albuns/${gallery.id}`)}>
                              <Pencil className="mr-2 h-4 w-4" /> Editar álbum
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => window.open(`/galeria/${gallery.slug}`, "_blank")}
                            >
                              <Eye className="mr-2 h-4 w-4" /> Pré-visualizar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={duplicateGallery.isPending}
                              onClick={() => duplicateGallery.mutate(gallery.id)}
                            >
                              <Copy className="mr-2 h-4 w-4" /> Duplicar
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setToDelete(gallery)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" /> Excluir
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <AlertDialog open={!!toDelete} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir álbum?</AlertDialogTitle>
            <AlertDialogDescription>
              O álbum "{toDelete?.title}" e seus arquivos serão removidos permanentemente. Esta ação
              não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (!toDelete) return;
                deleteGallery.mutate(toDelete.id, { onSettled: () => setToDelete(null) });
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
