import { supabase } from "@/integrations/supabase/client";

/**
 * Client com as tabelas de galeria.
 * O arquivo `types.ts` do Supabase é gerado automaticamente e ainda não
 * conhece estas tabelas; usamos o client sem o Database estrito para não
 * depender de regeneração. Os tipos do domínio ficam em `types.ts`.
 */
export const galleryDb =
  supabase as unknown as import("@supabase/supabase-js").SupabaseClient;

export const GALLERY_BUCKET = "gallery-media";
