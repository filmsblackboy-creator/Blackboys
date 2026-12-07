import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ImagePlus, Loader2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { uploadGalleryPhotos, type UploadProgress, type UploadResult } from "@/lib/gallery/upload";
import { cn } from "@/lib/utils";

interface PhotoUploaderProps {
  galleryId: string;
  startOrder: number;
  onComplete: () => void;
}

export function PhotoUploader({ galleryId, startOrder, onComplete }: PhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);
  const uploading = !!progress && progress.percent < 100;

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((file) => file.type.startsWith("image/"));
    if (files.length === 0) return;

    setResult(null);
    setProgress({ total: files.length, completed: 0, failed: 0, currentName: null, percent: 0 });

    const outcome = await uploadGalleryPhotos({
      galleryId,
      files,
      startOrder,
      concurrency: 4,
      onProgress: setProgress,
    });

    setResult(outcome);
    setTimeout(() => setProgress(null), 1200);
    onComplete();
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!uploading) void handleFiles(event.dataTransfer.files);
        }}
        onClick={() => !uploading && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if ((event.key === "Enter" || event.key === " ") && !uploading) inputRef.current?.click();
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
          dragging ? "border-gold bg-gold/10" : "border-border bg-card hover:border-gold/50",
          uploading && "pointer-events-none opacity-80",
        )}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gold/10">
          {uploading ? (
            <Loader2 className="h-6 w-6 animate-spin text-gold" />
          ) : (
            <UploadCloud className="h-6 w-6 text-gold" />
          )}
        </div>
        <div>
          <p className="font-medium text-white">
            {uploading ? "Enviando fotografias..." : "Arraste as fotografias aqui"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            ou clique para selecionar — envie centenas de arquivos de uma vez (JPG, PNG, WebP)
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" disabled={uploading}>
          <ImagePlus className="mr-2 h-4 w-4" />
          Selecionar fotos
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(event) => void handleFiles(event.target.files)}
        />
      </div>

      {progress && (
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
            <span className="truncate">
              {progress.currentName ? progress.currentName : "Preparando envio..."}
            </span>
            <span className="tabular-nums">{progress.percent}%</span>
          </div>
          <Progress value={progress.percent} className="h-2" />
          <p className="mt-2 text-xs text-muted-foreground">
            {progress.completed} enviadas · {progress.failed} com falha · {progress.total} no total
          </p>
        </div>
      )}

      {result && (
        <div className="flex items-start gap-2 rounded-lg border border-border bg-card p-3 text-sm">
          {result.failed.length === 0 ? (
            <>
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-400" />
              <span className="text-muted-foreground">
                {result.uploaded} fotografia(s) enviada(s) com sucesso.
              </span>
            </>
          ) : (
            <>
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
              <div className="min-w-0 text-muted-foreground">
                <p>
                  {result.uploaded} enviada(s), {result.failed.length} com falha. Tente reenviar os
                  arquivos abaixo:
                </p>
                <ul className="mt-1 list-inside list-disc text-xs">
                  {result.failed.slice(0, 6).map((failure) => (
                    <li key={failure.name} className="truncate">
                      {failure.name} — {failure.error}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
