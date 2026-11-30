import { cn } from "@/lib/utils";
import { useScrollReveal } from "@/hooks/useScrollReveal";

interface SectionTitleProps {
  title: string;
  subtitle?: string;
  align?: "left" | "center" | "right";
  className?: string;
  /** Use "h1" no título principal de cada página (hierarquia de headings/SEO) */
  as?: "h1" | "h2";
}

export function SectionTitle({ title, subtitle, align = "center", className, as = "h2" }: SectionTitleProps) {
  const { ref, isVisible } = useScrollReveal<HTMLDivElement>();
  const Heading = as;

  return (
    <div
      ref={ref}
      className={cn(
        "reveal mb-12 md:mb-16",
        isVisible && "visible",
        align === "center" && "text-center",
        align === "right" && "text-right",
        className
      )}
    >
      {subtitle && (
        <span className="inline-block text-gold text-sm font-medium tracking-widest uppercase mb-4">
          {subtitle}
        </span>
      )}
      <Heading className="font-display text-4xl md:text-5xl lg:text-6xl tracking-wide">
        {title}
      </Heading>
      <div className={cn(
        "section-divider mt-6",
        align === "left" && "mx-0",
        align === "right" && "ml-auto mr-0"
      )} />
    </div>
  );
}
