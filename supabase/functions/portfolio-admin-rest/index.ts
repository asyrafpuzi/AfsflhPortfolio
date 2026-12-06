import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const projectUrl = Deno.env.get("SUPABASE_URL") || "";
const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
const publicKeys = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
let apiKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY") || "";
try { if (secretKeys) apiKey = JSON.parse(secretKeys).default || apiKey; } catch { /* fallback */ }
try { if (!apiKey && publicKeys) apiKey = JSON.parse(publicKeys).default || apiKey; } catch { /* fallback */ }

const PASSCODE = Deno.env.get("PORTFOLIO_ADMIN_PASSCODE") || "";
const BUCKET = "portfolio-media";
const attempts = new Map<string, { count: number; until: number }>();
const allowedOrigins = new Set(["https://afsflh-portfolio.vercel.app", "http://localhost:5500", "http://127.0.0.1:5500"]);

const responseHeaders = (request: Request) => {
  const origin = request.headers.get("origin") || "";
  return { "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "https://afsflh-portfolio.vercel.app", "Access-Control-Allow-Headers": "authorization, x-admin-token, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Vary": "Origin", "Content-Type": "application/json" };
};
const reply = (request: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: responseHeaders(request) });
const authHeaders = (extra: Record<string, string> = {}) => ({ apikey: apiKey, Authorization: `Bearer ${apiKey}`, ...extra });
const rest = async (path: string, init: RequestInit = {}) => {
  if (!projectUrl || !apiKey) throw new Error("Supabase API credentials are not available to this function.");
  const headers = { ...authHeaders(), ...(init.headers || {}) };
  const result = await fetch(`${projectUrl}${path}`, { ...init, headers });
  const text = await result.text();
  if (!result.ok) throw new Error(text || `Supabase request failed (${result.status}).`);
  return text ? JSON.parse(text) : null;
};
const sha256 = async (value: string) => { const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)); return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join(""); };
const clientKey = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
const tokenFrom = (request: Request) => request.headers.get("x-admin-token") || request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
const isLimited = (request: Request) => { const current = attempts.get(clientKey(request)); return Boolean(current && current.until > Date.now() && current.count >= 5); };
const failed = (request: Request) => { const key = clientKey(request); const current = attempts.get(key) || { count: 0, until: Date.now() + 300000 }; attempts.set(key, { count: current.count + 1, until: current.until }); };

const portfolio = async () => {
  const rows = await rest("/rest/v1/portfolio_content?select=content,services,projects,updated_at&site_id=eq.artasuflet&limit=1");
  return rows[0] || { content: {}, services: [], projects: [], updated_at: null };
};
const authorized = async (request: Request) => {
  const token = tokenFrom(request); if (!token) return false;
  const rows = await rest(`/rest/v1/admin_sessions?select=token_hash,expires_at&token_hash=eq.${encodeURIComponent(await sha256(token))}&limit=1`);
  if (!rows[0]) return false;
  if (new Date(rows[0].expires_at).getTime() <= Date.now()) { await rest(`/rest/v1/admin_sessions?token_hash=eq.${encodeURIComponent(rows[0].token_hash)}`, { method: "DELETE" }); return false; }
  return true;
};

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: responseHeaders(request) });
  try {
    const url = new URL(request.url);
    const contentType = request.headers.get("content-type") || "";
    let body: Record<string, any> = {};
    if (request.method === "POST") body = contentType.includes("multipart/form-data") ? Object.fromEntries(await request.formData()) : await request.json();
    const action = String(body.action || url.searchParams.get("action") || "");

    if (action === "login") {
      if (isLimited(request)) return reply(request, { error: "Too many attempts. Try again later." }, 429);
      if (body.passcode !== PASSCODE) { failed(request); return reply(request, { error: "Incorrect passcode." }, 401); }
      attempts.delete(clientKey(request));
      const token = `${crypto.randomUUID()}.${crypto.randomUUID()}`;
      await rest("/rest/v1/admin_sessions", { method: "POST", headers: { Prefer: "return=minimal", "Content-Type": "application/json" }, body: JSON.stringify({ token_hash: await sha256(token), expires_at: new Date(Date.now() + 28800000).toISOString() }) });
      return reply(request, { token, expiresIn: 28800 });
    }
    if (action === "public") return reply(request, await portfolio());
    if (!(await authorized(request))) return reply(request, { error: "Admin access required." }, 401);
    if (action === "content") return reply(request, await portfolio());
    if (action === "save") {
      await rest("/rest/v1/portfolio_content", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal", "Content-Type": "application/json" }, body: JSON.stringify({ site_id: "artasuflet", content: body.content || {}, services: Array.isArray(body.services) ? body.services : [], projects: Array.isArray(body.projects) ? body.projects : [], updated_at: new Date().toISOString() }) });
      return reply(request, { saved: true });
    }
    if (action === "upload") {
      const file = body.file;
      if (!(file instanceof File) || !file.type.startsWith("image/")) return reply(request, { error: "A valid image file is required." }, 400);
      if (file.size > 8 * 1024 * 1024) return reply(request, { error: "Images must be smaller than 8 MB." }, 400);
      const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `portfolio/${crypto.randomUUID()}.${extension}`;
      await rest(`/storage/v1/object/${BUCKET}/${path}`, { method: "POST", headers: { "Content-Type": file.type, "x-upsert": "false" }, body: file });
      return reply(request, { url: `${projectUrl}/storage/v1/object/public/${BUCKET}/${path}` });
    }
    if (action === "logout") { const token = tokenFrom(request); if (token) await rest(`/rest/v1/admin_sessions?token_hash=eq.${encodeURIComponent(await sha256(token))}`, { method: "DELETE" }); return reply(request, { signedOut: true }); }
    return reply(request, { error: "Unknown action." }, 400);
  } catch (error) { console.error(error); return reply(request, { error: error instanceof Error ? error.message : "Server error." }, 500); }
});
