import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, FolderOpen, HardDrive, Images, Loader2, Users } from "lucide-react";
import { useGalleryStats, useGallerySettings } from "@/hooks/useGalleries";
import { formatBytes } from "@/lib/gallery/format";
import { Button } from "@/components/ui/button";
import { getMediaProviderInfo } from "@/lib/gallery/storage";

const cards = [
  {
    key: "clients_total" as const,
    label: "Clientes",
    icon: Users,
    to: "/admin/clientes",
  },
  {
    key: "galleries_total" as const,
    label: "Álbuns",
    icon: FolderOpen,
    to: "/admin/albuns",
  },
  {
    key: "photos_total" as const,
    label: "Fotografias",
    icon: Images,
    to: "/admin/albuns",
  },
];

export function GalleryDashboardCards() {
  const { data, isLoading, isError } = useGalleryStats();
  const { data: settings } = useGallerySettings();
  const { data: provider } = useQuery({
    queryKey: ["gallery-media-provider"],
    queryFn: getMediaProviderInfo,
    staleTime: 5 * 60_000,
  });

  if (isError) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-4 text-sm text-muted-foreground">
        O módulo de galerias ainda não está ativo. Aplique a migração do Supabase e faça o deploy
        das Edge Functions para habilitar os indicadores.
      </div>
    );
  }

  const quota = Number(settings?.storage_quota_bytes ?? 0);
  const used = Number(data?.storage_bytes ?? 0);
  const percent = quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-sm uppercase tracking-[0.16em] text-white">
          Galerias fotográficas
        </h2>
        <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
          <Link to="/admin/albuns">
            Gerenciar
            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => (
          <Link
            key={card.key}
            to={card.to}
            className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-gold/40"
          >
            <div className="flex items-start gap-2 text-[11px] uppercase leading-tight tracking-[0.14em] text-muted-foreground">
              <card.icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{card.label}</span>
            </div>
            {isLoading ? (
              <Loader2 className="mt-3 h-6 w-6 animate-spin text-gold" />
            ) : (
              <p className="mt-2 font-display text-2xl tabular-nums text-white">
                {data?.[card.key] ?? 0}
              </p>
            )}
            <p className="mt-0.5 text-xs text-muted-foreground">
              {card.key === "galleries_total"
                ? `${data?.galleries_published ?? 0} publicados · ${data?.galleries_draft ?? 0} rascunhos`
                : card.key === "photos_total"
                  ? `${data?.favorites_total ?? 0} favoritos marcados`
                  : "Cadastro de clientes"}
            </p>
          </Link>
        ))}

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-start gap-2 text-[11px] uppercase leading-tight tracking-[0.14em] text-muted-foreground">
            <HardDrive className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>Armazenamento</span>
          </div>
          {isLoading ? (
            <Loader2 className="mt-3 h-6 w-6 animate-spin text-gold" />
          ) : (
            <p className="mt-2 font-display text-2xl tabular-nums text-white">
              {formatBytes(used)}
            </p>
          )}
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-gold" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {quota > 0 ? `${percent}% da cota` : "Cota não configurada"}
            {provider && !provider.r2 ? " · Supabase" : provider?.r2 ? " · R2" : ""}
          </p>
        </div>
      </div>
    </section>
  );
}
