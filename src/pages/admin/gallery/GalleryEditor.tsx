import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarClock,
  Copy,
  Eye,
  Heart,
  Images,
  Loader2,
  LockKeyhole,
  Save,
  Share2,
  Upload,
} from "lucide-react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PhotoUploader } from "@/components/admin/gallery/PhotoUploader";
import { PhotoAdminGrid } from "@/components/admin/gallery/PhotoAdminGrid";
import { GalleryPreviewDialog } from "@/components/admin/gallery/GalleryPreviewDialog";
import {
  useCreateGallery,
  useGallery,
  useGalleryFavorites,
  useGallerySettings,
  usePublishGallery,
  useSetGalleryPassword,
  useUpdateGallery,
} from "@/hooks/useGalleries";
import { useAllClients } from "@/hooks/useClients";
import { galleryShareUrl, slugify, whatsappShareLink, formatDate } from "@/lib/gallery/format";
import type { Gallery, GalleryStyle, GalleryVisibility } from "@/lib/gallery/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

function toLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const STATUS_LABEL: Record<string, string> = {
  draft: "Rascunho",
  published: "Publicado",
  expired: "Expirado",
};

// -------------------------------------------------------------
// NOVO ÁLBUM
// -------------------------------------------------------------
function NewGalleryForm() {
  const navigate = useNavigate();
  const createGallery = useCreateGallery();
  const { data: clients } = useAllClients();
  const { data: settings } = useGallerySettings();

  const [title, setTitle] = useState("");
  const [clientId, setClientId] = useState("");
  const [eventName, setEventName] = useState("");
  const [eventDate, setEventDate] = useState("");

  const handleCreate = () => {
    if (!title.trim()) {
      toast.error("Informe o nome do álbum.");
      return;
    }
    const expiryDays = settings?.default_expiry_days ?? null;
    const expiresAt = expiryDays
      ? new Date(Date.now() + expiryDays * 86_400_000).toISOString()
      : null;

    createGallery.mutate(
      {
        title: title.trim(),
        slug: slugify(title),
        client_id: clientId || null,
        event_name: eventName || null,
        event_date: eventDate || null,
        visibility: "public",
        watermark_enabled: settings?.default_watermark ?? false,
        download_enabled: settings?.default_download_enabled ?? true,
        download_original_enabled: settings?.default_download_enabled ?? true,
        favorites_enabled: settings?.default_favorites_enabled ?? true,
        max_favorites: settings?.default_max_favorites ?? null,
        presentation_style: "masonry",
        photo_order: "manual",
        expires_at: expiresAt,
      },
      { onSuccess: (gallery) => navigate(`/admin/albuns/${gallery.id}`) },
    );
  };

  return (
    <AdminLayout>
      <div className="mx-auto max-w-2xl space-y-6">
        <Button variant="ghost" size="sm" onClick={() => navigate("/admin/albuns")} className="-ml-2">
          <ArrowLeft className="mr-2 h-4 w-4" /> Voltar para galerias
        </Button>

        <div>
          <h1 className="text-2xl font-bold tracking-wide">Novo álbum</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Comece com as informações básicas. Você poderá enviar fotos e configurar tudo depois.
          </p>
        </div>

        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="space-y-2">
              <Label htmlFor="title">Nome do álbum *</Label>
              <Input
                id="title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Ex: Ensaio Ana & João"
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <Label>Cliente</Label>
              <Select value={clientId} onValueChange={setClientId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um cliente (opcional)" />
                </SelectTrigger>
                <SelectContent>
                  {(clients ?? []).map((client) => (
                    <SelectItem key={client.id} value={client.id}>
                      {client.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="eventName">Local / evento</Label>
                <Input
                  id="eventName"
                  value={eventName}
                  onChange={(event) => setEventName(event.target.value)}
                  placeholder="Ex: Fazenda Santa Clara"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="eventDate">Data</Label>
                <Input
                  id="eventDate"
                  type="date"
                  value={eventDate}
                  onChange={(event) => setEventDate(event.target.value)}
                />
              </div>
            </div>

            <Button onClick={handleCreate} disabled={createGallery.isPending} className="w-full">
              {createGallery.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Images className="mr-2 h-4 w-4" />
              )}
              Criar álbum
            </Button>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}

// -------------------------------------------------------------
// EDITAR ÁLBUM
// -------------------------------------------------------------
function EditGallery({ id }: { id: string }) {
  const navigate = useNavigate();
  const { data, isLoading, refetch } = useGallery(id);
  const { data: clients } = useAllClients();
  const updateGallery = useUpdateGallery();
  const publishGallery = usePublishGallery();
  const setGalleryPassword = useSetGalleryPassword();
  const { data: favoritesGroups } = useGalleryFavorites(id);

  const gallery = data?.gallery;
  const photos = useMemo(() => data?.photos ?? [], [data]);
  const favoriteCount = data?.favoriteCount ?? new Map<string, number>();

  const [tab, setTab] = useState("detalhes");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordAction, setPasswordAction] = useState<"set" | "clear" | null>(null);

  const [form, setForm] = useState({
    title: "",
    slug: "",
    client_id: "",
    event_name: "",
    event_date: "",
    welcome_message: "",
    description: "",
    visibility: "public" as GalleryVisibility,
    watermark_enabled: false,
    download_enabled: true,
    download_original_enabled: true,
    favorites_enabled: true,
    max_favorites: "",
    presentation_style: "masonry" as GalleryStyle,
    photo_order: "manual" as Gallery["photo_order"],
    expires_at: "",
  });

  useEffect(() => {
    if (!gallery) return;
    setForm({
      title: gallery.title,
      slug: gallery.slug,
      client_id: gallery.client_id ?? "",
      event_name: gallery.event_name ?? "",
      event_date: gallery.event_date ?? "",
      welcome_message: gallery.welcome_message ?? "",
      description: gallery.description ?? "",
      visibility: gallery.visibility,
      watermark_enabled: gallery.watermark_enabled,
      download_enabled: gallery.download_enabled,
      download_original_enabled: gallery.download_original_enabled,
      favorites_enabled: gallery.favorites_enabled,
      max_favorites: gallery.max_favorites != null ? String(gallery.max_favorites) : "",
      presentation_style: gallery.presentation_style,
      photo_order: gallery.photo_order,
      expires_at: toLocalInput(gallery.expires_at),
    });
    setPassword("");
    setPasswordAction(null);
  }, [gallery]);

  const shareUrl = gallery ? galleryShareUrl(gallery.slug) : "";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Link copiado!");
    } catch {
      toast.error("Não foi possível copiar.");
    }
  };

  const save = async () => {
    if (!gallery) return;
    if (!form.title.trim()) {
      toast.error("Informe o nome do álbum.");
      return;
    }
    const willBePrivate = form.visibility === "private";
    const hasPassword =
      passwordAction === "clear"
        ? false
        : passwordAction === "set" && password.trim()
          ? true
          : !!gallery.password_hash;
    if (willBePrivate && !hasPassword) {
      toast.error("Defina uma senha para o álbum privado.");
      return;
    }
    const slug = slugify(form.slug || form.title);
    await updateGallery.mutateAsync({
      id: gallery.id,
      title: form.title.trim(),
      slug,
      client_id: form.client_id || null,
      event_name: form.event_name || null,
      event_date: form.event_date || null,
      welcome_message: form.welcome_message || null,
      description: form.description || null,
      visibility: form.visibility,
      watermark_enabled: form.watermark_enabled,
      download_enabled: form.download_enabled,
      download_original_enabled:
        form.download_enabled && form.download_original_enabled,
      favorites_enabled: form.favorites_enabled,
      max_favorites: form.max_favorites ? Number(form.max_favorites) : null,
      presentation_style: form.presentation_style,
      photo_order: form.photo_order,
      expires_at: fromLocalInput(form.expires_at),
    });

    if (passwordAction === "set" && password.trim()) {
      await setGalleryPassword.mutateAsync({ id: gallery.id, password: password.trim() });
    } else if (passwordAction === "clear") {
      await setGalleryPassword.mutateAsync({ id: gallery.id, password: null });
    }
    setPassword("");
    setPasswordAction(null);
    refetch();
  };

  const togglePublish = () => {
    if (!gallery) return;
    const next = gallery.status === "published" ? "draft" : "published";
    publishGallery.mutate({ id: gallery.id, status: next });
  };

  const previewPhotos = useMemo(
    () =>
      photos.map((photo) => ({
        id: photo.id,
        filename: photo.filename,
        width: photo.width,
        height: photo.height,
        size_bytes: photo.size_bytes,
        thumb_url: photo.thumb_url,
        web_url: photo.web_url,
        original_url: photo.original_url,
      })),
    [photos],
  );

  if (isLoading || !gallery) {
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
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/admin/albuns")}
              className="-ml-2 mb-1"
            >
              <ArrowLeft className="mr-2 h-4 w-4" /> Galerias
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-bold tracking-wide">{gallery.title}</h1>
              <Badge
                variant="outline"
                className={cn(
                  gallery.status === "published"
                    ? "border-green-500/30 bg-green-500/15 text-green-400"
                    : gallery.status === "expired"
                      ? "border-red-500/30 bg-red-500/15 text-red-400"
                      : "border-border bg-muted text-muted-foreground",
                )}
              >
                {STATUS_LABEL[gallery.status]}
              </Badge>
            </div>
            <code className="mt-1 block truncate text-xs text-muted-foreground">
              {shareUrl}
            </code>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setPreviewOpen(true)}>
              <Eye className="mr-2 h-4 w-4" /> Pré-visualizar
            </Button>
            <Button variant="outline" size="sm" onClick={copyLink}>
              <Copy className="mr-2 h-4 w-4" /> Copiar link
            </Button>
            <Button
              variant={gallery.status === "published" ? "secondary" : "default"}
              size="sm"
              onClick={togglePublish}
              disabled={publishGallery.isPending}
            >
              {publishGallery.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {gallery.status === "published" ? "Despublicar" : "Publicar"}
            </Button>
            <Button size="sm" onClick={save} disabled={updateGallery.isPending || setGalleryPassword.isPending}>
              {(updateGallery.isPending || setGalleryPassword.isPending) && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              <Save className="mr-2 h-4 w-4" /> Salvar
            </Button>
          </div>
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex h-auto flex-wrap justify-start">
            <TabsTrigger value="detalhes">Detalhes</TabsTrigger>
            <TabsTrigger value="fotos">
              Fotografias <span className="ml-1.5 text-xs opacity-60">{photos.length}</span>
            </TabsTrigger>
            <TabsTrigger value="config">Configurações</TabsTrigger>
            <TabsTrigger value="compartilhar">Compartilhar</TabsTrigger>
            <TabsTrigger value="favoritos">
              Favoritos <span className="ml-1.5 text-xs opacity-60">{data?.favoritesTotal ?? 0}</span>
            </TabsTrigger>
          </TabsList>

          {/* DETALHES */}
          <TabsContent value="detalhes" className="mt-4 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Informações do álbum</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Nome do álbum *</Label>
                    <Input
                      value={form.title}
                      onChange={(event) => setForm({ ...form, title: event.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Link personalizado (slug)</Label>
                    <Input
                      value={form.slug}
                      onChange={(event) => setForm({ ...form, slug: event.target.value })}
                      onBlur={() => setForm({ ...form, slug: slugify(form.slug || form.title) })}
                      placeholder="ensaio-ana-joao"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Cliente</Label>
                    <Select
                      value={form.client_id || "none"}
                      onValueChange={(value) =>
                        setForm({ ...form, client_id: value === "none" ? "" : value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Sem cliente" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sem cliente</SelectItem>
                        {(clients ?? []).map((client) => (
                          <SelectItem key={client.id} value={client.id}>
                            {client.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Data do evento</Label>
                    <Input
                      type="date"
                      value={form.event_date}
                      onChange={(event) => setForm({ ...form, event_date: event.target.value })}
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Local / nome do evento</Label>
                    <Input
                      value={form.event_name}
                      onChange={(event) => setForm({ ...form, event_name: event.target.value })}
                      placeholder="Ex: Cerimônia na Praia"
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Mensagem de boas-vindas</Label>
                    <Textarea
                      value={form.welcome_message}
                      onChange={(event) => setForm({ ...form, welcome_message: event.target.value })}
                      rows={3}
                      placeholder="Um recado carinhoso para o cliente ao abrir a galeria..."
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Descrição (opcional)</Label>
                    <Textarea
                      value={form.description}
                      onChange={(event) => setForm({ ...form, description: event.target.value })}
                      rows={2}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* FOTOGRAFIAS */}
          <TabsContent value="fotos" className="mt-4 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Upload de fotografias</CardTitle>
              </CardHeader>
              <CardContent>
                <PhotoUploader
                  galleryId={gallery.id}
                  startOrder={photos.length}
                  onComplete={() => refetch()}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Upload className="h-4 w-4" /> Organização
                </CardTitle>
              </CardHeader>
              <CardContent>
                <PhotoAdminGrid
                  galleryId={gallery.id}
                  photos={photos}
                  coverPhotoId={gallery.cover_photo_id}
                  favoriteCount={favoriteCount}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* CONFIGURAÇÕES */}
          <TabsContent value="config" className="mt-4 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Acesso e privacidade</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Álbum privado (exige senha)</p>
                    <p className="text-xs text-muted-foreground">
                      Ative para exigir senha antes de exibir as fotografias.
                    </p>
                  </div>
                  <Switch
                    checked={form.visibility === "private"}
                    onCheckedChange={(checked) =>
                      setForm({ ...form, visibility: checked ? "private" : "public" })
                    }
                  />
                </div>

                {form.visibility === "private" && (
                  <div className="space-y-2 rounded-lg border border-border bg-background/40 p-3">
                    <Label className="flex items-center gap-2">
                      <LockKeyhole className="h-3.5 w-3.5 text-gold" /> Senha do álbum
                    </Label>
                    <Input
                      type="password"
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setPasswordAction("set");
                      }}
                      placeholder={gallery.password_hash ? "Definir nova senha" : "Definir senha"}
                    />
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-muted-foreground">
                        {gallery.password_hash
                          ? "Uma senha já está definida. Digite uma nova para substituir."
                          : "Nenhuma senha definida ainda."}
                      </p>
                      {gallery.password_hash && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => {
                            setPasswordAction("clear");
                            setPassword("");
                          }}
                        >
                          Remover senha
                        </Button>
                      )}
                    </div>
                    {passwordAction === "clear" && (
                      <p className="text-xs text-gold">A senha será removida ao salvar.</p>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <Label>Prazo de disponibilidade</Label>
                  <Input
                    type="datetime-local"
                    value={form.expires_at}
                    onChange={(event) => setForm({ ...form, expires_at: event.target.value })}
                  />
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Após essa data o álbum expira automaticamente.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Downloads e favoritos</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Permitir downloads</p>
                    <p className="text-xs text-muted-foreground">
                      Habilita download individual e em ZIP.
                    </p>
                  </div>
                  <Switch
                    checked={form.download_enabled}
                    onCheckedChange={(checked) =>
                      setForm({ ...form, download_enabled: checked })
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Download em resolução original</p>
                    <p className="text-xs text-muted-foreground">
                      Desligue para oferecer apenas versão otimizada para redes sociais.
                    </p>
                  </div>
                  <Switch
                    checked={form.download_original_enabled}
                    disabled={!form.download_enabled}
                    onCheckedChange={(checked) =>
                      setForm({ ...form, download_original_enabled: checked })
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Favoritos habilitados</p>
                    <p className="text-xs text-muted-foreground">
                      O cliente pode marcar as fotos preferidas.
                    </p>
                  </div>
                  <Switch
                    checked={form.favorites_enabled}
                    onCheckedChange={(checked) =>
                      setForm({ ...form, favorites_enabled: checked })
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label>Limite de favoritos (opcional)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={form.max_favorites}
                    onChange={(event) => setForm({ ...form, max_favorites: event.target.value })}
                    placeholder="Sem limite"
                    disabled={!form.favorites_enabled}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Marca-d'água nas prévias</p>
                    <p className="text-xs text-muted-foreground">
                      Aplica a marca Blackboy sobre as fotografias exibidas.
                    </p>
                  </div>
                  <Switch
                    checked={form.watermark_enabled}
                    onCheckedChange={(checked) =>
                      setForm({ ...form, watermark_enabled: checked })
                    }
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Apresentação</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Estilo da galeria</Label>
                  <Select
                    value={form.presentation_style}
                    onValueChange={(value) =>
                      setForm({ ...form, presentation_style: value as GalleryStyle })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="masonry">Masonry (proporções originais)</SelectItem>
                      <SelectItem value="grid">Grade uniforme</SelectItem>
                      <SelectItem value="cinematic">Cinematográfico (grande)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Ordenação das imagens</Label>
                  <Select
                    value={form.photo_order}
                    onValueChange={(value) =>
                      setForm({ ...form, photo_order: value as Gallery["photo_order"] })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manual">Manual (arrastar)</SelectItem>
                      <SelectItem value="newest">Mais recentes primeiro</SelectItem>
                      <SelectItem value="oldest">Mais antigas primeiro</SelectItem>
                      <SelectItem value="name">Nome do arquivo</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* COMPARTILHAR */}
          <TabsContent value="compartilhar" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Link exclusivo do cliente</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input readOnly value={shareUrl} className="font-mono text-xs" />
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={copyLink}>
                      <Copy className="mr-2 h-4 w-4" /> Copiar
                    </Button>
                    <Button
                      onClick={() =>
                        window.open(
                          whatsappShareLink({
                            message: `Olá! Sua galeria "${gallery.title}" está pronta:`,
                            url: shareUrl,
                          }),
                          "_blank",
                          "noopener,noreferrer",
                        )
                      }
                    >
                      <Share2 className="mr-2 h-4 w-4" /> WhatsApp
                    </Button>
                  </div>
                </div>

                {gallery.status !== "published" && (
                  <p className="rounded-lg border border-gold/30 bg-gold/10 p-3 text-xs text-gold">
                    Este álbum ainda não está publicado. O link só funcionará após publicar.
                  </p>
                )}

                <div className="rounded-lg border border-border bg-background/40 p-3 text-xs text-muted-foreground">
                  <p>Código do álbum: <span className="font-mono text-white">{gallery.slug}</span></p>
                  <p className="mt-1">O cliente acessa com o link, sem criar conta.</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* FAVORITOS */}
          <TabsContent value="favoritos" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Heart className="h-4 w-4 text-gold" /> Favoritos dos clientes
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!favoritesGroups || favoritesGroups.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Nenhum favorito marcado ainda. Os favoritos aparecem aqui conforme os clientes
                    selecionam as fotos.
                  </p>
                ) : (
                  <div className="space-y-5">
                    {favoritesGroups.map((group, index) => (
                      <div key={group.visitor}>
                        <p className="mb-2 text-xs uppercase tracking-[0.14em] text-muted-foreground">
                          Cliente {index + 1} · {group.items.length} favorito(s)
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {group.items.map((item) => (
                            <div
                              key={item.id}
                              className="h-16 w-16 overflow-hidden rounded-md border border-border bg-black/20"
                              title={item.filename}
                            >
                              {item.thumb_url ? (
                                <img
                                  src={item.thumb_url}
                                  alt={item.filename}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-muted-foreground">
                                  <Images className="h-4 w-4" />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {gallery.event_date && (
          <p className="text-center text-xs text-muted-foreground">
            Evento em {formatDate(gallery.event_date)}
          </p>
        )}
      </div>

      <GalleryPreviewDialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        gallery={gallery}
        photos={photos}
      />
    </AdminLayout>
  );
}

export default function GalleryEditor() {
  const { id } = useParams();
  return id ? <EditGallery id={id} /> : <NewGalleryForm />;
}
