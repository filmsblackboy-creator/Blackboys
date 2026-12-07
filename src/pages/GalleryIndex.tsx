import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Images, Loader2, Search } from "lucide-react";
import logoBlackboy from "@/assets/logo-blackboy-films.svg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePublicGalleryList } from "@/hooks/usePublicGallery";
import { formatDate } from "@/lib/gallery/format";

export default function GalleryIndex() {
  const navigate = useNavigate();
  const { albums, loading, error } = usePublicGalleryList();
  const [code, setCode] = useState("");

  const goToAlbum = () => {
    const value = code.trim();
    if (!value) return;
    const slug = value.replace(/^.*\/galeria\//, "").replace(/[?#].*$/, "");
    navigate(`/galeria/${encodeURIComponent(slug)}`);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/60">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link to="/" className="flex items-center gap-3">
            <img src={logoBlackboy} alt="Blackboy Films" className="h-9 w-auto" />
          </Link>
          <Link to="/" className="text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-gold">
            Site principal
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-charcoal via-background to-background" />
        <div className="relative mx-auto max-w-3xl px-5 py-16 text-center sm:py-24">
          <p className="mb-3 text-[11px] uppercase tracking-[0.5em] text-gold">Blackboy Photography</p>
          <h1 className="font-display text-4xl tracking-wide text-white sm:text-5xl">
            Galeria de clientes
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Acesse o ensaio pelo link exclusivo enviado pela nossa equipe. Se você recebeu um código,
            informe abaixo.
          </p>

          <div className="mx-auto mt-8 flex max-w-md flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && goToAlbum()}
                placeholder="Código do álbum (ex: ensaio-ana-joao)"
                className="pl-9"
              />
            </div>
            <Button onClick={goToAlbum}>
              Acessar <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-5 pb-20">
        <h2 className="mb-4 font-display text-sm uppercase tracking-[0.2em] text-white">
          Galerias disponíveis
        </h2>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-gold" />
          </div>
        ) : error ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
            {error}
          </div>
        ) : albums.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center">
            <Images className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Nenhuma galeria pública disponível no momento. Use o link exclusivo recebido por
              WhatsApp ou e-mail.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {albums.map((album) => (
              <Link
                key={album.id}
                to={`/galeria/${album.slug}`}
                className="group overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-gold/40"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-black/30">
                  {album.cover_url ? (
                    <img
                      src={album.cover_url}
                      alt={album.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-muted-foreground">
                      <Images className="h-10 w-10" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3">
                    <h3 className="truncate font-display text-xl text-white">{album.title}</h3>
                    <p className="truncate text-xs text-white/70">
                      {[album.event_name, formatDate(album.event_date)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between px-3 py-2 text-xs text-muted-foreground">
                  <span>{album.photo_count} fotografias</span>
                  <span className="flex items-center gap-1 text-gold opacity-0 transition-opacity group-hover:opacity-100">
                    Abrir <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
