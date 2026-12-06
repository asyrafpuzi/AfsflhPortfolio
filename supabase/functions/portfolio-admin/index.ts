import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
let secretKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
if (secretKeys) {
  try { secretKey = JSON.parse(secretKeys).default || secretKey; } catch { /* use legacy key */ }
}
const publicKeys = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
let publicKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
if (!publicKey && publicKeys) {
  try { publicKey = JSON.parse(publicKeys).default || publicKey; } catch { /* use legacy key */ }
}
const supabase = createClient(Deno.env.get("SUPABASE_URL")!, secretKey || publicKey);
const PASSCODE = Deno.env.get("PORTFOLIO_ADMIN_PASSCODE") || "";
const BUCKET = "portfolio-media";
const allowedOrigins = new Set([
  "https://afsflh-portfolio.vercel.app",
  "http://localhost:5500",
  "http://127.0.0.1:5500"
]);
const attempts = new Map<string, { count: number; until: number }>();

const headers = (request: Request) => {
  const origin = request.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "https://afsflh-portfolio.vercel.app",
    "Access-Control-Allow-Headers": "authorization, x-admin-token, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json"
  };
};

const response = (request: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: headers(request) });

const hash = async (value: string) => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

const clientKey = (request: Request) =>
  request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

const isRateLimited = (request: Request) => {
  const now = Date.now();
  const key = clientKey(request);
  const current = attempts.get(key);
  if (!current || current.until < now) {
    attempts.set(key, { count: 0, until: now + 300000 });
    return false;
  }
  return current.count >= 5;
};

const registerFailedAttempt = (request: Request) => {
  const key = clientKey(request);
  const current = attempts.get(key) || { count: 0, until: Date.now() + 300000 };
  attempts.set(key, { ...current, count: current.count + 1 });
};

const getToken = (request: Request) =>
  request.headers.get("x-admin-token") ||
  request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";

const authorize = async (request: Request) => {
  const token = getToken(request);
  if (!token) return false;
  const tokenHash = await hash(token);
  const { data, error } = await supabase.from("admin_sessions")
    .select("token_hash, expires_at").eq("token_hash", tokenHash).maybeSingle();
  if (error || !data) return false;
  if (new Date(data.expires_at).getTime() <= Date.now()) {
    await supabase.from("admin_sessions").delete().eq("token_hash", tokenHash);
    return false;
  }
  return true;
};

const getPortfolio = async () => {
  const { data, error } = await supabase.from("portfolio_content")
    .select("content, services, projects, updated_at")
    .eq("site_id", "artasuflet").maybeSingle();
  if (error) throw error;
  return data || { content: {}, services: [], projects: [], updated_at: null };
};

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: headers(request) });

  try {
    const url = new URL(request.url);
    const contentType = request.headers.get("content-type") || "";
    let body: Record<string, unknown> = {};
    if (request.method === "POST") {
      body = contentType.includes("multipart/form-data")
        ? Object.fromEntries(await request.formData())
        : await request.json();
    }
    const action = String(body.action || url.searchParams.get("action") || "");

    if (action === "login") {
      if (isRateLimited(request)) return response(request, { error: "Too many attempts. Try again later." }, 429);
      if (body.passcode !== PASSCODE) {
        registerFailedAttempt(request);
        return response(request, { error: "Incorrect passcode." }, 401);
      }
      attempts.delete(clientKey(request));
      const token = crypto.randomUUID() + "." + crypto.randomUUID();
      const { error } = await supabase.from("admin_sessions").insert({
        token_hash: await hash(token),
        expires_at: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString()
      });
      if (error) throw error;
      return response(request, { token, expiresIn: 28800 });
    }

    if (action === "public") return response(request, await getPortfolio());
    if (!(await authorize(request))) return response(request, { error: "Admin access required." }, 401);

    if (action === "save") {
      const content = typeof body.content === "object" && body.content ? body.content : {};
      const services = Array.isArray(body.services) ? body.services : [];
      const projects = Array.isArray(body.projects) ? body.projects : [];
      const { error } = await supabase.from("portfolio_content").upsert({
        site_id: "artasuflet", content, services, projects, updated_at: new Date().toISOString()
      }, { onConflict: "site_id" });
      if (error) throw error;
      return response(request, { saved: true, updatedAt: new Date().toISOString() });
    }

    if (action === "upload") {
      const file = body.file;
      if (!(file instanceof File)) return response(request, { error: "Image file is required." }, 400);
      if (!file.type.startsWith("image/")) return response(request, { error: "Only image files are allowed." }, 400);
      if (file.size > 8 * 1024 * 1024) return response(request, { error: "Images must be smaller than 8 MB." }, 400);
      const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `portfolio/${crypto.randomUUID()}.${extension}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
        contentType: file.type, cacheControl: "3600", upsert: false
      });
      if (error) throw error;
      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
      return response(request, { url: data.publicUrl });
    }

    if (action === "logout") {
      const token = getToken(request);
      if (token) await supabase.from("admin_sessions").delete().eq("token_hash", await hash(token));
      return response(request, { signedOut: true });
    }

    if (action === "content") return response(request, await getPortfolio());
    return response(request, { error: "Unknown action." }, 400);
  } catch (error) {
    console.error(error);
    return response(request, { error: error instanceof Error ? error.message : "Server error." }, 500);
  }
});
