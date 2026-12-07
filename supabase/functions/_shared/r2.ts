// Helpers de R2 (Cloudflare) para Edge Functions.
// Assinatura AWS SigV4 usando Web Crypto — sem dependências externas.

const encoder = new TextEncoder();

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

export function getR2Config(): R2Config | null {
  const accountId = Deno.env.get("R2_ACCOUNT_ID");
  const accessKeyId = Deno.env.get("R2_ACCESS_KEY_ID");
  const secretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY");
  const bucket = Deno.env.get("R2_BUCKET");
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

async function sha256Hex(data: string | ArrayBuffer): Promise<string> {
  const buf = typeof data === "string" ? encoder.encode(data) : data;
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return toHex(new Uint8Array(hash));
}

async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(data));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function encodeKeyPath(key: string): string {
  return key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

interface SignedUrlOptions {
  method: "GET" | "PUT" | "DELETE";
  key: string;
  expiresIn?: number;
  contentType?: string;
}

/**
 * Gera uma URL pré-assinada (SigV4) para o bucket R2.
 * Funciona para GET (download), PUT (upload) e DELETE.
 */
export async function presignR2(config: R2Config, options: SignedUrlOptions): Promise<string> {
  const { method, key, expiresIn = 3600, contentType } = options;
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const path = `/${config.bucket}/${encodeKeyPath(key)}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;

  const query: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${config.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(Math.min(Math.max(expiresIn, 60), 604800)),
    "X-Amz-SignedHeaders": "host",
  };

  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(query[k])}`)
    .join("&");

  const canonicalRequest = [
    method,
    path,
    canonicalQuery,
    `host:${host}\n`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const canonicalRequestHash = await sha256Hex(canonicalRequest);
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    canonicalRequestHash,
  ].join("\n");

  let signingKey = encoder.encode(`AWS4${config.secretAccessKey}`);
  signingKey = new Uint8Array(await hmac(signingKey, dateStamp));
  signingKey = new Uint8Array(await hmac(signingKey, "auto"));
  signingKey = new Uint8Array(await hmac(signingKey, "s3"));
  signingKey = new Uint8Array(await hmac(signingKey, "aws4_request"));

  const signature = toHex(new Uint8Array(await hmac(signingKey, stringToSign)));

  return `https://${host}${path}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export async function r2Fetch(
  config: R2Config,
  method: "GET" | "DELETE",
  key: string,
): Promise<Response> {
  const methodUrl = await presignR2(config, { method: method === "GET" ? "GET" : "DELETE", key, expiresIn: 300 });
  const res = await fetch(methodUrl, { method });
  return res;
}

export async function r2PutObject(
  config: R2Config,
  key: string,
  body: ArrayBuffer | Uint8Array,
  contentType: string,
): Promise<Response> {
  // Assina PUT. O content-type não entra na assinatura (host-only),
  // então o R2 aceita o cabeçalho livremente.
  const url = await presignR2(config, { method: "PUT", key, expiresIn: 900 });
  return fetch(url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body,
  });
}

export async function r2DeleteObject(config: R2Config, key: string): Promise<Response> {
  const url = await presignR2(config, { method: "DELETE", key, expiresIn: 300 });
  return fetch(url, { method: "DELETE" });
}

export async function r2GetObject(config: R2Config, key: string): Promise<Response> {
  const url = await presignR2(config, { method: "GET", key, expiresIn: 300 });
  return fetch(url);
}
