import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AlertTriangle, HardDrive, Loader2, RefreshCw, Server, ShieldCheck } from "lucide-react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useGalleries,
  useGallerySettings,
  useGalleryStats,
  useRefreshExpiredGalleries,
} from "@/hooks/useGalleries";
import { getMediaProviderInfo } from "@/lib/gallery/storage";
import { formatBytes } from "@/lib/gallery/format";

export default function StoragePage() {
  const { data: galleries, isLoading } = useGalleries();
  const { data: stats } = useGalleryStats();
  const { data: settings } = useGallerySettings();
  const refreshExpired = useRefreshExpiredGalleries();

  const { data: provider } = useQuery({
    queryKey: ["gallery-media-provider"],
    queryFn: getMediaProviderInfo,
    staleTime: 5 * 60_000,
  });

  const used = Number(stats?.storage_bytes ?? 0);
  const quota = Number(settings?.storage_quota_bytes ?? 0);
  const percent = quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0;
  const remaining = Math.max(0, quota - used);

  const sorted = [...(galleries ?? [])].sort((a, b) => b.storage_bytes - a.storage_bytes);
  const totalAlbumBytes = sorted.reduce((sum, gallery) => sum + gallery.storage_bytes, 0);

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-wide">Armazenamento</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Monitoramento do espaço usado pelas fotografias dos álbuns.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => refreshExpired.mutate()}
            disabled={refreshExpired.isPending}
          >
            {refreshExpired.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Atualizar expirados
          </Button>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              <HardDrive className="h-3.5 w-3.5" /> Espaço utilizado
            </div>
            <p className="mt-2 font-display text-3xl tabular-nums text-white">{formatBytes(used)}</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-gold" style={{ width: `${percent}%` }} />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {quota > 0 ? `${percent}% da cota de ${formatBytes(quota)}` : "Cota não configurada"}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              <Server className="h-3.5 w-3.5" /> Provedor de mídia
            </div>
            <p className="mt-2 font-display text-2xl text-white">
              {provider?.r2 ? "Cloudflare R2" : "Supabase Storage"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Bucket privado <code className="text-white">{provider?.bucket ?? "gallery-media"}</code>{" "}
              · URLs assinadas
            </p>
            <Badge
              variant="outline"
              className={
                provider?.r2
                  ? "mt-2 border-green-500/30 bg-green-500/15 text-green-400"
                  : "mt-2 border-gold/30 bg-gold/15 text-gold"
              }
            >
              {provider?.r2 ? "R2 conectado" : "Fallback Supabase"}
            </Badge>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5" /> Espaço restante
            </div>
            <p className="mt-2 font-display text-3xl tabular-nums text-white">
              {quota > 0 ? formatBytes(remaining) : "—"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {stats?.photos_total ?? 0} fotografias em {stats?.galleries_total ?? 0} álbuns
            </p>
          </div>
        </div>

        {percent >= 90 && quota > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              O armazenamento está em {percent}% da cota. Considere exportar ou remover álbuns
              antigos.
            </p>
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-border">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead>Álbum</TableHead>
                <TableHead className="text-center">Fotos</TableHead>
                <TableHead className="text-right">Tamanho</TableHead>
                <TableHead className="hidden md:table-cell">Uso</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center">
                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-gold" />
                  </TableCell>
                </TableRow>
              ) : sorted.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                    Nenhum álbum cadastrado ainda.
                  </TableCell>
                </TableRow>
              ) : (
                sorted.map((gallery) => {
                  const share = totalAlbumBytes > 0 ? (gallery.storage_bytes / totalAlbumBytes) * 100 : 0;
                  return (
                    <TableRow key={gallery.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded bg-muted/20">
                            {gallery.cover_thumb_url ? (
                              <img
                                src={gallery.cover_thumb_url}
                                alt={gallery.title}
                                className="h-full w-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium">{gallery.title}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {gallery.client_name ?? gallery.slug}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-center tabular-nums">{gallery.photo_count}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatBytes(gallery.storage_bytes)}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <div className="h-1.5 w-32 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-gold" style={{ width: `${share}%` }} />
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild size="sm" variant="ghost">
                          <Link to={`/admin/albuns/${gallery.id}`}>Gerenciar</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </AdminLayout>
  );
}
