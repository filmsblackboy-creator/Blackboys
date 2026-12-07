import { cn } from "@/lib/utils";

interface WatermarkProps {
  text: string;
  className?: string;
}

/** Marca-d'água diagonal repetida sobre as prévias (somente visual). */
export function Watermark({ text, className }: WatermarkProps) {
  const items = Array.from({ length: 14 });
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 z-10 select-none overflow-hidden",
        className,
      )}
      aria-hidden="true"
    >
      <div className="absolute inset-0 grid grid-cols-3 place-items-center gap-10 -rotate-[24deg] scale-150">
        {items.map((_, index) => (
          <span
            key={index}
            className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.4em] text-white/25 drop-shadow"
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}
