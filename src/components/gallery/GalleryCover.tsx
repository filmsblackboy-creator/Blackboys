import { ArrowRight, CalendarDays, MapPin } from "lucide-react";
import logoBlackboy from "@/assets/logo-blackboy-films.svg";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/gallery/format";
import type { PublicGallery } from "@/lib/gallery/types";

interface GalleryCoverProps {
  gallery: PublicGallery;
  onEnter: () => void;
  brandName?: string;
}

export function GalleryCover({ gallery, onEnter, brandName }: GalleryCoverProps) {
  return (
    <section className="relative flex min-h-screen w-full items-center justify-center overflow-hidden">
      {/* Capa fotográfica em tela cheia */}
      {gallery.cover_url ? (
        <img
          src={gallery.cover_url}
          alt={gallery.title}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-black via-charcoal to-black" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-black/30" />
      <div className="absolute inset-0 bg-black/20" />

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col items-center px-6 py-20 text-center">
        <img src={logoBlackboy} alt={brandName ?? "Blackboy Films"} className="mb-10 h-12 w-auto sm:h-14" />

        <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.5em] text-gold">
          Galeria de cliente
        </p>
        <h1 className="font-display text-4xl leading-none tracking-wide text-white sm:text-6xl">
          {gallery.title}
        </h1>

        {gallery.client_name && gallery.client_name !== gallery.title && (
          <p className="mt-3 text-sm uppercase tracking-[0.3em] text-white/60">
            {gallery.client_name}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-white/70">
          {gallery.event_name && <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-gold" />{gallery.event_name}</span>}
          {gallery.event_date && <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-gold" />{formatDate(gallery.event_date)}</span>}
        </div>

        {gallery.welcome_message && (
          <p className="mx-auto mt-6 max-w-xl text-sm leading-relaxed text-white/70">
            {gallery.welcome_message}
          </p>
        )}

        <Button
          size="lg"
          onClick={onEnter}
          className="mt-10 gap-2 px-8 text-base"
        >
          Acessar galeria
          <ArrowRight className="h-4 w-4" />
        </Button>

        <p className="mt-12 text-[10px] uppercase tracking-[0.35em] text-white/30">
          Produção audiovisual premium
        </p>
      </div>
    </section>
  );
}
