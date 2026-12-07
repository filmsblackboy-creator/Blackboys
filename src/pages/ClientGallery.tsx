import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Download,
  Heart,
  Images,
  Loader2,
  LockKeyhole,
  Share2,
  XCircle,
} from "lucide-react";
import logoBlackboy from "@/assets/logo-blackboy-films.svg";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GalleryCover } from "@/components/gallery/GalleryCover";
import { MasonryGallery } from "@/components/gallery/MasonryGallery";
import { Lightbox } from "@/components/gallery/Lightbox";
import { PasswordGate } from "@/components/gallery/PasswordGate";
import { usePublicGallery } from "@/hooks/usePublicGallery";
import { downloadPhotosZip, type ZipProgress } from "@/lib/gallery/zip";
import { formatDate, galleryShareUrl, whatsappShareLink } from "@/lib/gallery/format";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const WATERMARK_TEXT = "Blackboy Photography";

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-5 text-center">
      {children}
    </div>
  );
}

export default function ClientGallery() {
  const { slug } = useParams();
  const { status, gallery, photos, favorites, error, reload, toggleFavorite } = usePublicGallery(slug);

  const [entered, setEntered] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [resolution, setResolution] = useState<"original" | "social">("original");
  const [zipProgress, setZipProgress] = useState<ZipProgress | null>(null);

  useEffect(() => {
    setEntered(false);
    setLightbox(null);
    setFavoritesOnly(false);
  }, [slug]);

  const favoritePhotos = useMemo(
    () => photos.filter((photo) => favorites.has(photo.id)),
    [photos, favorites],
  );

  const allowOriginal = !!gallery?.download_original_enabled;

  const handleFavorite = async (photoId: string) => {
    try {
      await toggleFavorite(photoId);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes("favorite_limit")) {
        toast.error(
          gallery?.max_favorites
            ? `Limite de ${gallery.max_favorites} favoritos atingido.`
            : "Limite de favoritos atingido.",
        );
      } else if (message.includes("favorites_disabled")) {
        toast.error("Os favoritos estão desativados nesta galeria.");
      } else {
        toast.error("Não foi possível atualizar o favorito.");
      }
    }
  };

  const handleShare = async () => {
    if (!gallery) return;
    const url = galleryShareUrl(gallery.slug);
    const shareData = {
      title: gallery.title,
      text: `${gallery.title} — Blackboy Photography`,
      url,
    };
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        // usuário cancelou ou API indisponível — segue para o fallback.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado!");
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
  };

  const runZip = async (onlyFavorites: boolean) => {
    if (!gallery || !gallery.download_enabled) return;
    const list = onlyFavorites ? favoritePhotos : photos;
    if (list.length === 0) {
      toast.error(onlyFavorites ? "Nenhuma favorita selecionada." : "Nenhuma fotografia para baixar.");
      return;
    }
    const useResolution = resolution === "original" && allowOriginal ? "original" : "social";
    setZipProgress({ total: list.length, completed: 0, failed: 0, percent: 0, current: null });
    try {
      const result = await downloadPhotosZip({
        photos: list,
        resolution: useResolution,
        albumTitle: gallery.title,
        onProgress: setZipProgress,
      });
      if (result.failed > 0) {
        toast.warning(`${result.downloaded} baixadas, ${result.failed} falharam.`);
      } else {
        toast.success("Download concluído!");
      }
    } catch (err) {
      console.error(err);
      toast.error("Não foi possível gerar o arquivo ZIP.");
    } finally {
      setZipProgress(null);
    }
  };

  // ---------------------------------------------------------
  // Estados de acesso
  // ---------------------------------------------------------
  if (status === "loading") {
    return (
      <Screen>
        <img src={logoBlackboy} alt="Blackboy Films" className="mb-8 h-10 w-auto opacity-80" />
        <Loader2 className="h-8 w-8 animate-spin text-gold" />
        <p className="mt-4 text-sm text-muted-foreground">Abrindo sua galeria...</p>
      </Screen>
    );
  }

  if (status === "password") {
    return (
      <div className="min-h-screen bg-background">
        <div className="flex items-center justify-center pt-10">
          <img src={logoBlackboy} alt="Blackboy Films" className="h-10 w-auto" />
        </div>
        <PasswordGate
          onSubmit={(password) => reload(password)}
          loading={false}
          error={error}
          albumTitle={undefined}
        />
        <div className="pb-10 text-center">
          <Link to="/galeria" className="text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-gold">
            Voltar às galerias
          </Link>
        </div>
      </div>
    );
  }

  if (status === "expired") {
    return (
      <Screen>
        <XCircle className="mb-4 h-10 w-10 text-gold" />
        <h1 className="font-display text-2xl text-white">Galeria expirada</h1>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          O prazo de disponibilidade desta galeria terminou. Entre em contato com a Blackboy
          Photography para reativar o acesso.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/galeria">Voltar às galerias</Link>
        </Button>
      </Screen>
    );
  }

  if (status === "not_found") {
    return (
      <Screen>
        <LockKeyhole className="mb-4 h-10 w-10 text-muted-foreground" />
        <h1 className="font-display text-2xl text-white">Galeria não encontrada</h1>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          Verifique o link recebido ou solicite um novo acesso à nossa equipe.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/galeria">Voltar às galerias</Link>
        </Button>
      </Screen>
    );
  }

  if (status === "error" || !gallery) {
    return (
      <Screen>
        <XCircle className="mb-4 h-10 w-10 text-red-400" />
        <h1 className="font-display text-2xl text-white">Galeria indisponível</h1>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          {error ?? "Tente novamente em instantes."}
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/galeria">Voltar às galerias</Link>
        </Button>
      </Screen>
    );
  }

  // ---------------------------------------------------------
  // Capa em tela cheia
  // ---------------------------------------------------------
  if (!entered) {
    return (
      <div className="min-h-screen bg-background">
        <GalleryCover gallery={gallery} onEnter={() => setEntered(true)} />
      </div>
    );
  }

  // ---------------------------------------------------------
  // Galeria
  // ---------------------------------------------------------
  return (
    <div className="min-h-screen bg-black text-white">
      {/* Cabeçalho */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          <Link to="/galeria" className="flex items-center gap-2 text-white/60 hover:text-white">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <img src={logoBlackboy} alt="Blackboy Films" className="h-8 w-auto" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-lg tracking-wide text-white">{gallery.title}</p>
            <p className="truncate text-[11px] text-white/50">
              {[gallery.event_name, formatDate(gallery.event_date)].filter(Boolean).join(" · ") ||
                `${photos.length} fotografias`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {gallery.favorites_enabled && (
              <Button
                variant={favoritesOnly ? "default" : "outline"}
                size="sm"
                className="gap-1.5"
                onClick={() => setFavoritesOnly((value) => !value)}
              >
                <Heart className={cn("h-4 w-4", favoritesOnly && "fill-current")} />
                <span className="tabular-nums">{favorites.size}</span>
                <span className="hidden sm:inline">
                  {favoritesOnly ? "Ver todas" : "Favoritas"}
                </span>
              </Button>
            )}

            {gallery.download_enabled && (
              <div className="hidden items-center gap-1.5 sm:flex">
                <Select
                  value={allowOriginal ? resolution : "social"}
                  onValueChange={(value) => setResolution(value as "original" | "social")}
                >
                  <SelectTrigger className="h-8 w-[150px] border-white/15 bg-white/5 text-xs text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {allowOriginal && <SelectItem value="original">Resolução original</SelectItem>}
                    <SelectItem value="social">Otimizada (redes)</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 border-white/15 bg-white/5 text-white hover:bg-white/10"
                  onClick={() => void runZip(favoritesOnly)}
                  disabled={!!zipProgress}
                >
                  <Download className="h-4 w-4" />
                  {favoritesOnly ? `Baixar favoritas (${favorites.size})` : "Baixar álbum (ZIP)"}
                </Button>
              </div>
            )}

            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 border-white/15 bg-white/5 text-white hover:bg-white/10"
              onClick={() => void handleShare()}
            >
              <Share2 className="h-4 w-4" />
              <span className="hidden sm:inline">Compartilhar</span>
            </Button>
          </div>
        </div>

        {gallery.favorites_enabled && (
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 pb-2 text-[11px] text-white/40">
            <span>
              {gallery.max_favorites
                ? `${favorites.size} de ${gallery.max_favorites} favoritas`
                : `${favorites.size} favorita(s) marcada(s)`}
            </span>
            {gallery.download_enabled && (
              <span className="sm:hidden">
                <Button
                  size="sm"
                  variant="link"
                  className="h-auto p-0 text-[11px] text-gold"
                  onClick={() => void runZip(favoritesOnly)}
                  disabled={!!zipProgress}
                >
                  Baixar {favoritesOnly ? "favoritas" : "álbum"}
                </Button>
              </span>
            )}
          </div>
        )}
      </header>

      {gallery.welcome_message && (
        <div className="mx-auto max-w-3xl px-5 py-8 text-center">
          <p className="text-sm leading-relaxed text-white/60">{gallery.welcome_message}</p>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-3 pb-24 pt-4 sm:px-5">
        {photos.length === 0 ? (
          <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 text-white/50">
            <Images className="h-8 w-8" />
            <p className="text-sm">As fotografias estão sendo preparadas.</p>
          </div>
        ) : (
          <MasonryGallery
            photos={photos}
            favorites={favorites}
            onOpen={setLightbox}
            onToggleFavorite={(id) => void handleFavorite(id)}
            watermarkEnabled={gallery.watermark_enabled}
            watermarkText={WATERMARK_TEXT}
            style={gallery.presentation_style}
            showFavoritesOnly={favoritesOnly}
          />
        )}

        {gallery.download_enabled && (
          <div className="mt-10 flex flex-col items-center gap-3 border-t border-white/10 pt-8 text-center">
            <p className="text-xs text-white/40">
              {photos.length} fotografias · entrega Blackboy Photography
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                onClick={() => void runZip(false)}
                disabled={!!zipProgress}
                className="gap-2"
              >
                <Download className="h-4 w-4" />
                Baixar álbum completo (ZIP)
              </Button>
              {gallery.favorites_enabled && favorites.size > 0 && (
                <Button
                  variant="outline"
                  className="gap-2 border-white/15 bg-white/5 text-white hover:bg-white/10"
                  onClick={() => void runZip(true)}
                  disabled={!!zipProgress}
                >
                  <Heart className="h-4 w-4" />
                  Baixar favoritas ({favorites.size})
                </Button>
              )}
              <Button
                variant="ghost"
                className="gap-2 text-white/70"
                asChild
              >
                <a
                  href={whatsappShareLink({
                    message: `Minha galeria "${gallery.title}" está pronta:`,
                    url: galleryShareUrl(gallery.slug),
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Share2 className="h-4 w-4" /> Indicar por WhatsApp
                </a>
              </Button>
            </div>
            <p className="text-[11px] text-white/30">
              {allowOriginal
                ? "Downloads em alta resolução preservam a qualidade original."
                : "Downloads otimizados para redes sociais."}
            </p>
          </div>
        )}
      </main>

      {lightbox !== null && (
        <Lightbox
          photos={photos}
          index={lightbox}
          onClose={() => setLightbox(null)}
          onIndexChange={setLightbox}
          favorites={favorites}
          onToggleFavorite={(id) => void handleFavorite(id)}
          downloadEnabled={gallery.download_enabled}
          watermarkEnabled={gallery.watermark_enabled}
          watermarkText={WATERMARK_TEXT}
          onShare={() => void handleShare()}
        />
      )}

      {zipProgress && (
        <div className="fixed inset-x-0 bottom-0 z-[90] border-t border-white/10 bg-black/95 px-4 py-4 backdrop-blur">
          <div className="mx-auto max-w-lg">
            <div className="mb-2 flex items-center justify-between text-xs text-white/70">
              <span className="truncate">
                {zipProgress.current
                  ? zipProgress.current
                  : "Preparando download..."}
              </span>
              <span className="tabular-nums">{zipProgress.percent}%</span>
            </div>
            <Progress value={zipProgress.percent} className="h-2" />
            <p className="mt-2 text-[11px] text-white/40">
              {zipProgress.completed} de {zipProgress.total} fotografias
              {zipProgress.failed > 0 ? ` · ${zipProgress.failed} falha(s)` : ""}
            </p>
          </div>
        </div>
      )}

      {zipProgress && zipProgress.percent >= 100 && (
        <div className="fixed bottom-24 left-1/2 z-[91] -translate-x-1/2">
          <span className="flex items-center gap-1.5 rounded-full bg-green-500/20 px-3 py-1 text-xs text-green-300">
            <Check className="h-3.5 w-3.5" /> Download iniciado
          </span>
        </div>
      )}
    </div>
  );
}
