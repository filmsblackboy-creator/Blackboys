import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Somente o site pode chamar a função a partir de um navegador.
// Chamadas sem Origin (curl/server-to-server) continuam sendo barradas
// pelo rate limit + validação abaixo.
const ALLOWED_ORIGINS = [
  "https://blackboyfilms.com",
  "https://www.blackboyfilms.com",
];

const DEV_ORIGINS = /^http:\/\/localhost(:\d+)?$|^http:\/\/127\.0\.0\.1(:\d+)?$/;
const PREVIEW_ORIGINS = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(vercel\.app|lovable\.app|netlify\.app)$/;

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  return (
    ALLOWED_ORIGINS.includes(origin) ||
    DEV_ORIGINS.test(origin) ||
    PREVIEW_ORIGINS.test(origin)
  );
}

// Rate limit simples em memória (melhor esforço: zera a cada cold start)
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;
const hits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (list.length >= RATE_LIMIT) {
    hits.set(ip, list);
    return true;
  }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5_000) hits.clear();
  return false;
}

const corsHeaders = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Max-Age": "86400",
});

interface WebhookConfig {
  enabled: boolean;
  url: string;
  secret?: string;
  send_on_create: boolean;
  send_on_update: boolean;
  send_on_status_change: boolean;
}

type WebhookEvent = "lead_created" | "lead_updated" | "status_changed" | "test";
const VALID_EVENTS: WebhookEvent[] = [
  "lead_created",
  "lead_updated",
  "status_changed",
  "test",
];
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (status: number, body: Record<string, unknown>, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    if (!origin || !isAllowedOrigin(origin)) return new Response("ok", { status: 204 });
    return new Response("ok", { headers: corsHeaders(origin) });
  }

  // Sem Origin permitido não há CORS a conceder — navegador bloqueia sozinho.
  const headers: Record<string, string> = origin && isAllowedOrigin(origin)
    ? corsHeaders(origin)
    : {};

  if (req.method !== "POST") {
    return json(405, { error: "Method not allowed" }, headers);
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (isRateLimited(ip)) {
    return json(429, { error: "Too many requests" }, headers);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body = (await req.json()) as {
      event?: unknown;
      data?: unknown;
      previous_status?: unknown;
    };

    const event = body.event;
    if (typeof event !== "string" || !VALID_EVENTS.includes(event as WebhookEvent)) {
      return json(400, { error: "Invalid event" }, headers);
    }
    if (typeof body.data !== "object" || body.data === null || Array.isArray(body.data)) {
      return json(400, { error: "Invalid payload" }, headers);
    }

    let data = body.data as Record<string, unknown>;
    const previousStatus =
      typeof body.previous_status === "string"
        ? body.previous_status.slice(0, 64)
        : undefined;

    // Para eventos reais o lead é relido do banco: o corpo enviado pelo
    // navegador não é fonte de verdade, então não dá para forjar leads.
    if (event !== "test") {
      const id = typeof data.id === "string" ? data.id : "";
      if (!UUID_RE.test(id)) {
        return json(400, { error: "Invalid lead id" }, headers);
      }

      const { data: lead, error: leadError } = await supabase
        .from("leads")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (leadError) {
        console.error("[webhook-proxy] Error fetching lead:", leadError);
        return json(500, { error: "Failed to fetch lead" }, headers);
      }
      if (!lead) {
        return json(404, { error: "Lead not found" }, headers);
      }
      data = lead as Record<string, unknown>;
    }

    console.log(`[webhook-proxy] Received event: ${event}`);

    const { data: configData, error: configError } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "webhook_config")
      .maybeSingle();

    if (configError) {
      console.error("[webhook-proxy] Error fetching config:", configError);
      return json(500, { error: "Failed to fetch webhook config" }, headers);
    }
    if (!configData) {
      return json(200, { success: true, message: "No webhook configured" }, headers);
    }

    const config = configData.value as unknown as WebhookConfig;

    if (!config.enabled || !config.url) {
      return json(200, { success: true, message: "Webhook is disabled" }, headers);
    }

    if (event === "lead_created" && !config.send_on_create) {
      return json(200, { success: true, message: "Event type disabled" }, headers);
    }
    if (event === "lead_updated" && !config.send_on_update) {
      return json(200, { success: true, message: "Event type disabled" }, headers);
    }
    if (event === "status_changed" && !config.send_on_status_change) {
      return json(200, { success: true, message: "Event type disabled" }, headers);
    }

    const payload: Record<string, unknown> = {
      event,
      timestamp: new Date().toISOString(),
      source: "blackboy_films",
      data: {
        id: data.id,
        name: data.name,
        email: data.email,
        phone: data.phone,
        phone_e164: data.phone_e164,
        niche: data.niche,
        city: data.city,
        message: data.message,
        status: data.status,
        notes: data.notes,
        source_page: data.source_page,
        utm_source: data.utm_source,
        utm_medium: data.utm_medium,
        utm_campaign: data.utm_campaign,
        utm_content: data.utm_content,
        utm_term: data.utm_term,
        consent: data.consent,
        created_at: data.created_at,
      },
    };

    if (event === "status_changed" && previousStatus) {
      payload.previous_status = previousStatus;
    }

    // Segredo do destino: variável de ambiente tem prioridade sobre o banco
    const secret = Deno.env.get("WEBHOOK_SECRET") || config.secret;

    const outgoingHeaders: Record<string, string> = {
      "Content-Type": "application/json",
      "User-Agent": "BlackboyFilms-Webhook/1.0",
    };
    if (secret) {
      outgoingHeaders["x-webhook-secret"] = secret;
    }

    console.log(`[webhook-proxy] Sending to: ${config.url}`);

    const webhookResponse = await fetch(config.url, {
      method: "POST",
      headers: outgoingHeaders,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });

    console.log(`[webhook-proxy] Webhook response status: ${webhookResponse.status}`);

    // Nunca devolver o corpo da resposta do destino ao chamador
    return json(200, {
      success: webhookResponse.ok,
      status: webhookResponse.status,
      message: webhookResponse.ok
        ? "Webhook sent successfully"
        : "Webhook request failed",
    }, headers);
  } catch (error) {
    console.error("[webhook-proxy] Error:", error);
    return json(500, { error: "Internal error" }, headers);
  }
});
