import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, HardDrive, Loader2, Save, ShieldCheck, Wifi } from "lucide-react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useGallerySettings, useUpdateGallerySettings } from "@/hooks/useGalleries";
import { getMediaProviderInfo } from "@/lib/gallery/storage";

export default function SettingsPage() {
  const { data: settings, isLoading } = useGallerySettings();
  const updateSettings = useUpdateGallerySettings();
  const { data: provider } = useQuery({
    queryKey: ["gallery-media-provider"],
    queryFn: getMediaProviderInfo,
    staleTime: 5 * 60_000,
  });

  const [form, setForm] = useState({
    brand_name: "Blackboy Films",
    logo_url: "",
    whatsapp_number: "",
    storage_quota_gb: 100,
    default_download_enabled: true,
    default_favorites_enabled: true,
    default_max_favorites: "",
    default_watermark: false,
    default_expiry_days: "",
  });

  useEffect(() => {
    if (!settings) return;
    setForm({
      brand_name: settings.brand_name ?? "Blackboy Films",
      logo_url: settings.logo_url ?? "",
      whatsapp_number: settings.whatsapp_number ?? "",
      storage_quota_gb: Math.round((Number(settings.storage_quota_bytes) || 0) / 1024 ** 3) || 100,
      default_download_enabled: settings.default_download_enabled,
      default_favorites_enabled: settings.default_favorites_enabled,
      default_max_favorites:
        settings.default_max_favorites != null ? String(settings.default_max_favorites) : "",
      default_watermark: settings.default_watermark,
      default_expiry_days:
        settings.default_expiry_days != null ? String(settings.default_expiry_days) : "",
    });
  }, [settings]);

  const save = () => {
    updateSettings.mutate({
      brand_name: form.brand_name.trim() || "Blackboy Films",
      logo_url: form.logo_url.trim() || null,
      whatsapp_number: form.whatsapp_number.replace(/\D/g, "") || null,
      storage_quota_bytes: Math.max(1, Number(form.storage_quota_gb) || 100) * 1024 ** 3,
      default_download_enabled: form.default_download_enabled,
      default_favorites_enabled: form.default_favorites_enabled,
      default_max_favorites: form.default_max_favorites ? Number(form.default_max_favorites) : null,
      default_watermark: form.default_watermark,
      default_expiry_days: form.default_expiry_days ? Number(form.default_expiry_days) : null,
    });
  };

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="flex justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-gold" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-wide">Configurações</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Padrões da galeria, identidade da marca e integrações de armazenamento.
            </p>
          </div>
          <Button onClick={save} disabled={updateSettings.isPending}>
            {updateSettings.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Salvar
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="h-4 w-4 text-gold" /> Identidade da marca
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Nome da marca</Label>
              <Input
                value={form.brand_name}
                onChange={(event) => setForm({ ...form, brand_name: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>URL do logotipo (opcional)</Label>
              <Input
                value={form.logo_url}
                onChange={(event) => setForm({ ...form, logo_url: event.target.value })}
                placeholder="https://.../logo.svg"
              />
            </div>
            <div className="space-y-2">
              <Label>WhatsApp da marca</Label>
              <Input
                value={form.whatsapp_number}
                onChange={(event) => setForm({ ...form, whatsapp_number: event.target.value })}
                placeholder="Ex: 5541999999999"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <HardDrive className="h-4 w-4 text-gold" /> Padrões dos álbuns
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Cota de armazenamento (GB)</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.storage_quota_gb}
                  onChange={(event) =>
                    setForm({ ...form, storage_quota_gb: Number(event.target.value) })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Validade padrão (dias)</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.default_expiry_days}
                  onChange={(event) =>
                    setForm({ ...form, default_expiry_days: event.target.value })
                  }
                  placeholder="Sem expiração"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">Downloads habilitados por padrão</p>
                <p className="text-xs text-muted-foreground">Novos álbuns herdam esta opção.</p>
              </div>
              <Switch
                checked={form.default_download_enabled}
                onCheckedChange={(checked) =>
                  setForm({ ...form, default_download_enabled: checked })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">Favoritos habilitados por padrão</p>
                <p className="text-xs text-muted-foreground">O cliente pode marcar preferidas.</p>
              </div>
              <Switch
                checked={form.default_favorites_enabled}
                onCheckedChange={(checked) =>
                  setForm({ ...form, default_favorites_enabled: checked })
                }
              />
            </div>

            <div className="space-y-2">
              <Label>Limite padrão de favoritos</Label>
              <Input
                type="number"
                min={0}
                value={form.default_max_favorites}
                onChange={(event) =>
                  setForm({ ...form, default_max_favorites: event.target.value })
                }
                placeholder="Sem limite"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">Marca-d'água por padrão</p>
                <p className="text-xs text-muted-foreground">Aplicada às prévias dos novos álbuns.</p>
              </div>
              <Switch
                checked={form.default_watermark}
                onCheckedChange={(checked) => setForm({ ...form, default_watermark: checked })}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-gold" /> Integrações
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/40 p-3">
              <div className="flex items-center gap-2">
                <Wifi className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="font-medium text-white">Cloudflare R2</p>
                  <p className="text-xs text-muted-foreground">
                    Armazenamento primário das fotografias (bucket privado).
                  </p>
                </div>
              </div>
              <Badge
                variant="outline"
                className={
                  provider?.r2
                    ? "border-green-500/30 bg-green-500/15 text-green-400"
                    : "border-gold/30 bg-gold/15 text-gold"
                }
              >
                {provider?.r2 ? "Conectado" : "Pendente"}
              </Badge>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/40 p-3">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="font-medium text-white">Supabase</p>
                  <p className="text-xs text-muted-foreground">
                    Autenticação, banco de dados e fallback de storage.
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="border-green-500/30 bg-green-500/15 text-green-400">
                Ativo
              </Badge>
            </div>

            <div className="rounded-lg border border-border bg-background/40 p-3 text-xs text-muted-foreground">
              <p className="mb-1 font-medium text-white">Variáveis de ambiente do R2</p>
              <code className="block break-all">
                R2_ACCOUNT_ID · R2_ACCESS_KEY_ID · R2_SECRET_ACCESS_KEY · R2_BUCKET
              </code>
              <p className="mt-2">
                Configure nos Secrets das Edge Functions do Supabase. Sem elas, o sistema usa o
                Supabase Storage privado automaticamente.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
