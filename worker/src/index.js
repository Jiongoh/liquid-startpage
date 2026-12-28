/**
 * Cloudflare Worker for Safari Homepage
 *
 * Security & Architecture:
 * - Workers Static Assets with `run_worker_first: true` gates every page/asset.
 * - Per-browser Device Tokens (`v1.<deviceId>.<secret>.<hmac>`) are verified with
 *   stateless HMAC-SHA256 FIRST so unauthenticated traffic triggers 0 D1 reads.
 * - Authorized Safari browsers receive a first-party HttpOnly Secure Cookie (auto-renewed);
 *   Windows Edge extension uses `Authorization: Bearer <token>`.
 * - New browsers are enrolled via short-lived (5 min), single-use pairing codes issued
 *   from an already-authorized browser, or via ADMIN_SECRET for initial bootstrap / recovery.
 */

const COOKIE_NAME = "sh_device";
const COOKIE_MAX_AGE = 365 * 24 * 60 * 60; // 1 year
const PAIR_CODE_TTL_MS = 5 * 60 * 1000;    // 5 minutes
const LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000;
const MAX_PAYLOAD_BYTES = 256 * 1024;
const MAX_SNAPSHOTS = 20;
const CODE_ALPHABET = "234679ACDEFGHJKMNPQRTUVWXY"; // Unambiguous chars (no 0/O, 1/I/L, 5/S, 8/B, Z)

const DEFAULT_STATE_PAYLOAD = {
  engine: "https://www.google.com/search?q=",
  tiles: [
    { name: "Google", url: "https://www.google.com" },
    { name: "YouTube", url: "https://www.youtube.com" },
    { name: "GitHub", url: "https://github.com" },
    { name: "Reddit", url: "https://www.reddit.com" },
    { name: "X", url: "https://x.com" },
    { name: "Gmail", url: "https://mail.google.com" },
    { name: "Wikipedia", url: "https://www.wikipedia.org" },
    { name: "Amazon", url: "https://www.amazon.com" },
    { name: "Netflix", url: "https://www.netflix.com" },
    { name: "Claude", url: "https://claude.ai" }
  ]
};

/* ---------- Crypto & Encoding Helpers ---------- */

const encoder = new TextEncoder();

function bufToHex(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function randomHex(byteLength) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bufToHex(bytes);
}

function generatePairingCode() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let raw = "";
  for (let i = 0; i < 8; i++) {
    raw += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return raw.slice(0, 4) + "-" + raw.slice(4);
}

function normalizePairingCode(code) {
  return String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

async function sha256Hex(input) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(String(input)));
  return bufToHex(digest);
}

async function hmacSha256Hex(secretKey, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secretKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return bufToHex(sig);
}

async function timingSafeEqual(hmacKey, a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(hmacKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const [ha, hb] = await Promise.all([
    crypto.subtle.sign("HMAC", key, encoder.encode(a)),
    crypto.subtle.sign("HMAC", key, encoder.encode(b))
  ]);
  const va = new Uint8Array(ha);
  const vb = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < va.length; i++) diff |= va[i] ^ vb[i];
  return diff === 0;
}

async function mintDeviceToken(deviceId, hmacKey) {
  const secret = randomHex(24);
  const base = `v1.${deviceId}.${secret}`;
  const sig = await hmacSha256Hex(hmacKey, base);
  return `${base}.${sig}`;
}

async function verifySignedTokenFormat(token, hmacKey) {
  if (typeof token !== "string" || token.length < 100 || token.length > 220) {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return null;
  const [, deviceId, secret, sig] = parts;
  if (!/^[0-9a-f-]{36}$/i.test(deviceId)) return null;
  if (!/^[0-9a-f]{48}$/i.test(secret)) return null;
  if (!/^[0-9a-f]{64}$/i.test(sig)) return null;

  const expectedSig = await hmacSha256Hex(hmacKey, `v1.${deviceId}.${secret}`);
  const ok = await timingSafeEqual(hmacKey, sig, expectedSig);
  return ok ? deviceId : null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* ---------- HTTP / Cookie / CORS Helpers ---------- */

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function buildAuthCookie(token, isHttps) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${COOKIE_MAX_AGE}`
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

function buildClearCookie(isHttps) {
  const parts = [
    `${COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0"
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

function isAllowedCorsOrigin(origin, requestUrl) {
  if (!origin) return false;
  if (origin === requestUrl.origin) return true;
  if (origin.startsWith("chrome-extension://")) return true;
  if (origin.startsWith("safari-web-extension://")) return true;
  if (origin.startsWith("moz-extension://")) return true;
  return false;
}

function applySecurityAndCorsHeaders(headers, request, requestUrl) {
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "no-referrer");

  const origin = request.headers.get("Origin");
  if (origin && isAllowedCorsOrigin(origin, requestUrl)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type, If-None-Match");
    headers.set("Access-Control-Expose-Headers", "ETag");
    headers.set("Vary", "Origin");
  }
}

function jsonResponse(data, status, request, requestUrl, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders
  });
  applySecurityAndCorsHeaders(headers, request, requestUrl);
  return new Response(JSON.stringify(data), { status, headers });
}

function extractToken(request) {
  const auth = request.headers.get("Authorization");
  if (auth && auth.startsWith("Bearer ")) {
    return { token: auth.slice(7).trim(), source: "bearer" };
  }
  const cookies = parseCookies(request.headers.get("Cookie"));
  if (cookies[COOKIE_NAME]) {
    return { token: cookies[COOKIE_NAME], source: "cookie" };
  }
  return { token: null, source: null };
}

function sanitizeDeviceName(raw) {
  const s = String(raw || "").trim().slice(0, 40);
  return s || "Unnamed Browser";
}

function sanitizeClientType(raw) {
  const allowed = new Set(["safari-mac", "safari-ios", "edge-ext", "web"]);
  return allowed.has(raw) ? raw : "web";
}

async function readJsonBody(request, maxBytes = MAX_PAYLOAD_BYTES) {
  const cl = request.headers.get("Content-Length");
  if (cl && Number(cl) > maxBytes) {
    throw new Error("PAYLOAD_TOO_LARGE");
  }
  const text = await request.text();
  if (encoder.encode(text).length > maxBytes) {
    throw new Error("PAYLOAD_TOO_LARGE");
  }
  try {
    return JSON.parse(text || "{}");
  } catch {
    throw new Error("INVALID_JSON");
  }
}

/* ---------- Core Authentication (Zero D1 Reads on Invalid Token) ---------- */

async function authenticateRequest(request, env, ctx) {
  if (!env.TOKEN_HMAC_KEY || !env.ADMIN_SECRET) {
    return { ok: false, reason: "server_not_configured" };
  }
  const { token, source } = extractToken(request);
  if (!token) return { ok: false, reason: "missing_token" };

  // Step 1: Stateless HMAC check in CPU memory (0 D1 reads for random visitors/bots)
  const deviceId = await verifySignedTokenFormat(token, env.TOKEN_HMAC_KEY);
  if (!deviceId) return { ok: false, reason: "invalid_signature" };

  // Step 2: Primary-key D1 lookup (reads 1 row)
  const row = await env.DB.prepare(
    "SELECT id, name, client_type, token_hash, created_at, last_seen_at, revoked_at FROM devices WHERE id = ?"
  ).bind(deviceId).first();

  if (!row || row.revoked_at !== null) {
    return { ok: false, reason: "revoked_or_unknown" };
  }

  const presentedHash = await sha256Hex(token);
  const hashMatches = await timingSafeEqual(env.TOKEN_HMAC_KEY, presentedHash, row.token_hash);
  if (!hashMatches) {
    return { ok: false, reason: "hash_mismatch" };
  }

  // Step 3: Throttled last_seen_at update
  const now = Date.now();
  if (now - Number(row.last_seen_at || 0) > LAST_SEEN_THROTTLE_MS) {
    ctx.waitUntil(
      env.DB.prepare("UPDATE devices SET last_seen_at = ? WHERE id = ?")
        .bind(now, row.id)
        .run()
        .catch((err) => console.error(JSON.stringify({ event: "last_seen_update_err", err: String(err) })))
    );
  }

  return {
    ok: true,
    token,
    source,
    device: {
      id: row.id,
      name: row.name,
      clientType: row.client_type,
      createdAt: row.created_at,
      lastSeenAt: row.last_seen_at
    }
  };
}

/* ---------- Device Enrollment Helper ---------- */

async function createRegisteredDevice(env, name, clientType) {
  const id = crypto.randomUUID();
  const token = await mintDeviceToken(id, env.TOKEN_HMAC_KEY);
  const tokenHash = await sha256Hex(token);
  const now = Date.now();

  await env.DB.prepare(
    "INSERT INTO devices (id, name, client_type, token_hash, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(id, name, clientType, tokenHash, now, now).run();

  return {
    token,
    device: { id, name, clientType, createdAt: now, lastSeenAt: now }
  };
}

/* ---------- API Handlers ---------- */

async function handleBootstrap(request, url, env) {
  if (!env.ADMIN_SECRET || !env.TOKEN_HMAC_KEY) {
    return jsonResponse({ error: "Server secrets not configured" }, 500, request, url);
  }
  const body = await readJsonBody(request, 4096);
  const adminSecret = typeof body.adminSecret === "string" ? body.adminSecret.trim() : "";
  const valid = await timingSafeEqual(env.TOKEN_HMAC_KEY, adminSecret, env.ADMIN_SECRET);
  if (!valid) {
    await sleep(350);
    console.log(JSON.stringify({ event: "auth_bootstrap_failed" }));
    return jsonResponse({ error: "Invalid admin secret" }, 401, request, url);
  }

  const name = sanitizeDeviceName(body.deviceName);
  const clientType = sanitizeClientType(body.clientType);
  const mode = body.mode === "token" ? "token" : "cookie";

  const { token, device } = await createRegisteredDevice(env, name, clientType);
  console.log(JSON.stringify({ event: "auth_bootstrap_success", deviceId: device.id, clientType }));

  const isHttps = url.protocol === "https:";
  const extraHeaders = mode === "cookie" ? { "Set-Cookie": buildAuthCookie(token, isHttps) } : {};
  const responseBody = mode === "token" ? { ok: true, device, token } : { ok: true, device };
  return jsonResponse(responseBody, 200, request, url, extraHeaders);
}

async function handlePairClaim(request, url, env, ctx) {
  const body = await readJsonBody(request, 4096);
  const normalized = normalizePairingCode(body.code);
  if (normalized.length !== 8) {
    await sleep(300);
    return jsonResponse({ error: "Invalid pairing code format" }, 400, request, url);
  }

  const codeHash = await sha256Hex(normalized);
  const now = Date.now();

  // Atomically claim the one-time pairing code so concurrent requests cannot race
  const claimed = await env.DB.prepare(
    "UPDATE pairing_codes SET used_at = ? WHERE code_hash = ? AND used_at IS NULL AND expires_at > ? RETURNING device_name, client_type, created_by_device_id"
  ).bind(now, codeHash, now).first();

  if (!claimed) {
    // Diagnostic lookup (1 indexed PK read) so Observability logs show exact reason
    const existing = await env.DB.prepare(
      "SELECT expires_at, used_at FROM pairing_codes WHERE code_hash = ?"
    ).bind(codeHash).first().catch(() => null);
    let reason = "not_found";
    if (existing) {
      if (existing.used_at !== null) reason = "already_used";
      else if (Number(existing.expires_at) <= now) reason = "expired";
      else reason = "race_or_unknown";
    }
    await sleep(350);
    console.log(JSON.stringify({ event: "auth_pair_failed", reason, hashPrefix: codeHash.slice(0, 12) }));
    return jsonResponse({ error: "Pairing code is invalid or expired" }, 401, request, url);
  }

  const name = sanitizeDeviceName(body.deviceName || claimed.device_name);
  const clientType = sanitizeClientType(body.clientType || claimed.client_type);
  const mode = body.mode === "token" ? "token" : "cookie";

  const { token, device } = await createRegisteredDevice(env, name, clientType);
  console.log(JSON.stringify({ event: "auth_pair_success", deviceId: device.id, invitedBy: claimed.created_by_device_id }));

  // Prune old pairing codes in the background
  ctx.waitUntil(
    env.DB.prepare("DELETE FROM pairing_codes WHERE expires_at < ? OR used_at IS NOT NULL")
      .bind(now - 60000)
      .run()
      .catch(() => {})
  );

  const isHttps = url.protocol === "https:";
  const extraHeaders = mode === "cookie" ? { "Set-Cookie": buildAuthCookie(token, isHttps) } : {};
  const responseBody = mode === "token" ? { ok: true, device, token } : { ok: true, device };
  return jsonResponse(responseBody, 200, request, url, extraHeaders);
}

async function handleLogout(request, url, env, auth) {
  const isHttps = url.protocol === "https:";
  if (auth.ok && url.searchParams.get("revoke") === "1") {
    await env.DB.prepare("UPDATE devices SET revoked_at = ? WHERE id = ?")
      .bind(Date.now(), auth.device.id)
      .run();
  }
  return jsonResponse(
    { ok: true },
    200,
    request,
    url,
    { "Set-Cookie": buildClearCookie(isHttps) }
  );
}

async function handleListDevices(request, url, env, auth) {
  const res = await env.DB.prepare(
    "SELECT id, name, client_type, created_at, last_seen_at FROM devices WHERE revoked_at IS NULL ORDER BY last_seen_at DESC"
  ).all();

  const devices = (res.results || []).map((r) => ({
    id: r.id,
    name: r.name,
    clientType: r.client_type,
    createdAt: r.created_at,
    lastSeenAt: r.last_seen_at,
    isCurrent: r.id === auth.device.id
  }));

  return jsonResponse({ devices, currentDeviceId: auth.device.id }, 200, request, url);
}

async function handleCreatePairCode(request, url, env, auth, ctx) {
  const body = await readJsonBody(request, 2048);
  const deviceName = sanitizeDeviceName(body.deviceName || "New Browser");
  const clientType = sanitizeClientType(body.clientType);

  const code = generatePairingCode();
  const codeHash = await sha256Hex(normalizePairingCode(code));
  const now = Date.now();
  const expiresAt = now + PAIR_CODE_TTL_MS;

  await env.DB.prepare(
    "INSERT INTO pairing_codes (code_hash, device_name, client_type, created_by_device_id, expires_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(codeHash, deviceName, clientType, auth.device.id, expiresAt).run();

  ctx.waitUntil(
    env.DB.prepare("DELETE FROM pairing_codes WHERE expires_at < ?")
      .bind(now)
      .run()
      .catch(() => {})
  );

  const pairUrl = `${url.origin}/pair?code=${encodeURIComponent(code)}`;
  console.log(JSON.stringify({ event: "pair_code_created", by: auth.device.id, targetName: deviceName }));
  return jsonResponse({ code, pairUrl, expiresAt, ttlSeconds: Math.round(PAIR_CODE_TTL_MS / 1000) }, 201, request, url);
}

async function handleRenameDevice(request, url, env, deviceId) {
  const body = await readJsonBody(request, 1024);
  const name = sanitizeDeviceName(body.name);
  const res = await env.DB.prepare(
    "UPDATE devices SET name = ? WHERE id = ? AND revoked_at IS NULL"
  ).bind(name, deviceId).run();

  if (!res.meta || res.meta.changes === 0) {
    return jsonResponse({ error: "Device not found" }, 404, request, url);
  }
  return jsonResponse({ ok: true, id: deviceId, name }, 200, request, url);
}

async function handleRevokeDevice(request, url, env, auth, deviceId) {
  if (deviceId === auth.device.id && url.searchParams.get("force") !== "1") {
    return jsonResponse({ error: "Cannot revoke current device without force=1" }, 400, request, url);
  }
  const now = Date.now();
  const res = await env.DB.prepare(
    "UPDATE devices SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL"
  ).bind(now, deviceId).run();

  if (!res.meta || res.meta.changes === 0) {
    return jsonResponse({ error: "Device not found" }, 404, request, url);
  }
  console.log(JSON.stringify({ event: "device_revoked", target: deviceId, by: auth.device.id }));
  const extraHeaders = deviceId === auth.device.id
    ? { "Set-Cookie": buildClearCookie(url.protocol === "https:") }
    : {};
  return jsonResponse({ ok: true, revokedId: deviceId }, 200, request, url, extraHeaders);
}

async function ensureStateRow(env) {
  let row = await env.DB.prepare(
    "SELECT version, payload, updated_at, updated_by_device_id FROM homepage_state WHERE id = 1"
  ).first();
  if (!row) {
    const now = Date.now();
    const payload = JSON.stringify(DEFAULT_STATE_PAYLOAD);
    await env.DB.prepare(
      "INSERT OR IGNORE INTO homepage_state (id, version, payload, updated_at) VALUES (1, 1, ?, ?)"
    ).bind(payload, now).run();
    row = { version: 1, payload, updated_at: now, updated_by_device_id: null };
  }
  return row;
}

async function handleGetState(request, url, env, auth) {
  const row = await ensureStateRow(env);
  const etag = `"v${row.version}"`;
  const ifNoneMatch = request.headers.get("If-None-Match");
  if (ifNoneMatch && ifNoneMatch.trim() === etag) {
    const headers = new Headers({ ETag: etag, "Cache-Control": "no-store" });
    applySecurityAndCorsHeaders(headers, request, url);
    return new Response(null, { status: 304, headers });
  }

  let parsedPayload = DEFAULT_STATE_PAYLOAD;
  try { parsedPayload = JSON.parse(row.payload); } catch {}

  return jsonResponse(
    {
      version: row.version,
      updatedAt: row.updated_at,
      payload: parsedPayload,
      device: auth.device
    },
    200,
    request,
    url,
    { ETag: etag }
  );
}

async function handlePutState(request, url, env, auth) {
  const body = await readJsonBody(request, MAX_PAYLOAD_BYTES);
  if (!body || typeof body.payload !== "object" || body.payload === null || Array.isArray(body.payload)) {
    return jsonResponse({ error: "Missing or invalid payload object" }, 400, request, url);
  }

  const serialized = JSON.stringify(body.payload);
  if (encoder.encode(serialized).length > MAX_PAYLOAD_BYTES) {
    return jsonResponse({ error: "Payload exceeds limit" }, 413, request, url);
  }

  const current = await ensureStateRow(env);
  if (typeof body.baseVersion === "number" && body.baseVersion !== current.version) {
    let latestPayload = DEFAULT_STATE_PAYLOAD;
    try { latestPayload = JSON.parse(current.payload); } catch {}
    return jsonResponse(
      {
        error: "Version conflict",
        version: current.version,
        updatedAt: current.updated_at,
        payload: latestPayload
      },
      409,
      request,
      url
    );
  }

  const nextVersion = Number(current.version) + 1;
  const now = Date.now();

  await env.DB.batch([
    env.DB.prepare(
      "UPDATE homepage_state SET version = ?, payload = ?, updated_at = ?, updated_by_device_id = ? WHERE id = 1"
    ).bind(nextVersion, serialized, now, auth.device.id),
    env.DB.prepare(
      "INSERT INTO state_snapshots (version, payload, created_at, device_id) VALUES (?, ?, ?, ?)"
    ).bind(nextVersion, serialized, now, auth.device.id),
    env.DB.prepare(
      "DELETE FROM state_snapshots WHERE id NOT IN (SELECT id FROM state_snapshots ORDER BY version DESC LIMIT ?)"
    ).bind(MAX_SNAPSHOTS)
  ]);

  return jsonResponse(
    { ok: true, version: nextVersion, updatedAt: now },
    200,
    request,
    url,
    { ETag: `"v${nextVersion}"` }
  );
}

async function handleListSnapshots(request, url, env) {
  const res = await env.DB.prepare(
    "SELECT version, created_at, device_id FROM state_snapshots ORDER BY version DESC LIMIT ?"
  ).bind(MAX_SNAPSHOTS).all();
  return jsonResponse({ snapshots: res.results || [] }, 200, request, url);
}

/* ---------- Edge-Cached Favicon Proxy ---------- */

const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

function isValidPublicDomain(d) {
  if (!d || d.length > 253 || !DOMAIN_RE.test(d)) return false;
  if (/^\d+(\.\d+)+$/.test(d)) return false; // reject IPv4 literals
  const lower = d.toLowerCase();
  if (lower === "localhost" || lower.endsWith(".local") || lower.endsWith(".internal") || lower.endsWith(".lan")) {
    return false;
  }
  return true;
}

async function handleIconProxy(request, url, ctx) {
  const domain = (url.searchParams.get("domain") || "").trim().toLowerCase();
  if (!isValidPublicDomain(domain)) {
    return jsonResponse({ error: "Invalid domain" }, 400, request, url);
  }

  const cache = caches.default;
  const cacheKey = new Request(`${url.origin}/__icon_cache/${encodeURIComponent(domain)}`, { method: "GET" });
  const cached = await cache.match(cacheKey);
  if (cached) {
    const resp = new Response(cached.body, cached);
    applySecurityAndCorsHeaders(resp.headers, request, url);
    return resp;
  }

  const sources = [
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
    `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`
  ];

  for (const src of sources) {
    try {
      const upstream = await fetch(src, {
        headers: { "User-Agent": "SafariHomepageIconProxy/1.0" },
        cf: { cacheTtl: 604800, cacheEverything: true }
      });
      if (!upstream.ok) {
        await upstream.body?.cancel();
        continue;
      }
      const ct = upstream.headers.get("Content-Type") || "image/png";
      if (!ct.startsWith("image/")) {
        await upstream.body?.cancel();
        continue;
      }
      const bytes = await upstream.arrayBuffer();
      if (bytes.byteLength < 64 || bytes.byteLength > 512 * 1024) continue;

      const cacheResp = new Response(bytes, {
        status: 200,
        headers: {
          "Content-Type": ct,
          "Cache-Control": "public, max-age=604800"
        }
      });
      ctx.waitUntil(cache.put(cacheKey, cacheResp.clone()));

      const out = new Response(bytes, { status: 200, headers: new Headers(cacheResp.headers) });
      applySecurityAndCorsHeaders(out.headers, request, url);
      return out;
    } catch {
      // Try next icon source
    }
  }

  return jsonResponse({ error: "Icon not found" }, 404, request, url);
}

/* ---------- Edge-Cached Search Autocomplete Proxy (Google / Baidu / GitHub) ---------- */

function formatStarCount(n) {
  const num = Number(n || 0);
  if (num >= 1000) return `${(num / 1000).toFixed(num >= 10000 ? 0 : 1)}k`;
  return String(num);
}

async function handleSuggestProxy(request, url, ctx) {
  const engine = (url.searchParams.get("engine") || "google").trim().toLowerCase();
  const q = (url.searchParams.get("q") || "").trim().slice(0, 120);
  const lang = (url.searchParams.get("hl") || "zh-CN").trim().slice(0, 16) || "zh-CN";

  if (engine !== "google" && engine !== "baidu" && engine !== "github") {
    return jsonResponse({ error: "Unsupported engine" }, 400, request, url);
  }
  if (!q) {
    return jsonResponse({ engine, query: "", items: [] }, 200, request, url);
  }

  const cache = caches.default;
  const cacheKey = new Request(
    `${url.origin}/__suggest_cache/${engine}/${encodeURIComponent(lang)}/${encodeURIComponent(q.toLowerCase())}`,
    { method: "GET" }
  );
  const cached = await cache.match(cacheKey);
  if (cached) {
    const resp = new Response(cached.body, cached);
    applySecurityAndCorsHeaders(resp.headers, request, url);
    return resp;
  }

  let items = [];
  try {
    if (engine === "google") {
      const upstream = await fetch(
        `https://suggestqueries.google.com/complete/search?client=firefox&hl=${encodeURIComponent(lang)}&q=${encodeURIComponent(q)}`,
        {
          headers: { "User-Agent": "Mozilla/5.0" },
          signal: AbortSignal.timeout(3000)
        }
      );
      if (upstream.ok) {
        const data = await upstream.json();
        const raw = Array.isArray(data?.[1]) ? data[1] : [];
        items = raw
          .filter((s) => typeof s === "string" && s.trim().length > 0)
          .slice(0, 6)
          .map((text) => ({
            kind: "suggest",
            text: text.trim(),
            url: `https://www.google.com/search?q=${encodeURIComponent(text.trim())}`
          }));
      } else {
        await upstream.body?.cancel();
      }
    } else if (engine === "baidu") {
      const upstream = await fetch(
        `https://www.baidu.com/sugrec?prod=pc&wd=${encodeURIComponent(q)}`,
        {
          headers: { "User-Agent": "Mozilla/5.0" },
          signal: AbortSignal.timeout(3000)
        }
      );
      if (upstream.ok) {
        const data = await upstream.json();
        const raw = Array.isArray(data?.g) ? data.g : [];
        items = raw
          .map((entry) => (typeof entry?.q === "string" ? entry.q.trim() : ""))
          .filter(Boolean)
          .slice(0, 6)
          .map((text) => ({
            kind: "suggest",
            text,
            url: `https://www.baidu.com/s?wd=${encodeURIComponent(text)}`
          }));
      } else {
        await upstream.body?.cancel();
      }
    } else if (engine === "github") {
      const upstream = await fetch(
        `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&per_page=5&sort=stars`,
        {
          headers: {
            "User-Agent": "LiquidStartpage/2.0",
            Accept: "application/vnd.github+json"
          },
          signal: AbortSignal.timeout(3500)
        }
      );
      if (upstream.ok) {
        const data = await upstream.json();
        const raw = Array.isArray(data?.items) ? data.items : [];
        items = raw
          .filter((r) => r && typeof r.full_name === "string" && typeof r.html_url === "string")
          .slice(0, 5)
          .map((r) => ({
            kind: "repo",
            text: r.full_name,
            url: r.html_url,
            subtitle: typeof r.description === "string" ? r.description.slice(0, 120) : "",
            meta: `★ ${formatStarCount(r.stargazers_count)}`
          }));
      } else {
        await upstream.body?.cancel();
      }
    }
  } catch {
    // Graceful empty fallback on upstream timeout/error
  }

  const body = JSON.stringify({ engine, query: q, items });
  const cacheHeaders = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": items.length > 0 ? "public, max-age=300" : "no-store"
  });
  if (items.length > 0) {
    ctx.waitUntil(cache.put(cacheKey, new Response(body, { status: 200, headers: cacheHeaders })));
  }

  const outHeaders = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "private, max-age=60"
  });
  applySecurityAndCorsHeaders(outHeaders, request, url);
  return new Response(body, { status: 200, headers: outHeaders });
}

/* ---------- Static Asset Gate ---------- */

async function serveAsset(env, request, url, assetPath, statusOverride = null, extraHeaders = {}) {
  const assetUrl = new URL(assetPath, url.origin);
  const assetReq = new Request(assetUrl.toString(), {
    method: "GET",
    headers: { Accept: request.headers.get("Accept") || "*/*" }
  });
  const assetResp = await env.ASSETS.fetch(assetReq);
  const headers = new Headers(assetResp.headers);
  for (const [k, v] of Object.entries(extraHeaders)) {
    headers.set(k, v);
  }
  applySecurityAndCorsHeaders(headers, request, url);
  return new Response(assetResp.body, {
    status: statusOverride !== null ? statusOverride : assetResp.status,
    headers
  });
}

/* ---------- Main Fetch Entrypoint ---------- */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    const path = url.pathname;

    // Handle CORS preflight
    if (method === "OPTIONS") {
      const headers = new Headers();
      applySecurityAndCorsHeaders(headers, request, url);
      return new Response(null, { status: 204, headers });
    }

    try {
      // Minimal health check (0 D1 reads, leaks no user data)
      if (path === "/api/health" && method === "GET") {
        return jsonResponse({ ok: true, service: "safari-homepage" }, 200, request, url);
      }

      // Public auth endpoints
      if (path === "/api/auth/bootstrap" && method === "POST") {
        return await handleBootstrap(request, url, env);
      }
      if (path === "/api/auth/pair" && method === "POST") {
        return await handlePairClaim(request, url, env, ctx);
      }
      if (path === "/api/auth/logout" && method === "POST") {
        const auth = await authenticateRequest(request, env, ctx);
        return await handleLogout(request, url, env, auth);
      }

      // Public non-sensitive manifest & pairing screen
      if ((path === "/manifest.json") && method === "GET") {
        return await serveAsset(env, request, url, "/manifest.json", null, {
          "Cache-Control": "public, max-age=3600"
        });
      }
      if ((path === "/pair" || path === "/lock.html") && method === "GET") {
        return await serveAsset(env, request, url, "/lock.html", 200, {
          "Cache-Control": "no-store"
        });
      }

      // Authenticate everything else (0 D1 reads when unauthenticated!)
      const auth = await authenticateRequest(request, env, ctx);

      // API routes require valid device auth
      if (path.startsWith("/api/")) {
        if (!auth.ok) {
          return jsonResponse({ error: "Unauthorized", reason: auth.reason }, 401, request, url);
        }

        if (path === "/api/state" && method === "GET") {
          return await handleGetState(request, url, env, auth);
        }
        if (path === "/api/state" && method === "PUT") {
          return await handlePutState(request, url, env, auth);
        }
        if (path === "/api/state/snapshots" && method === "GET") {
          return await handleListSnapshots(request, url, env);
        }
        if (path === "/api/devices" && method === "GET") {
          return await handleListDevices(request, url, env, auth);
        }
        if (path === "/api/devices/pair-code" && method === "POST") {
          return await handleCreatePairCode(request, url, env, auth, ctx);
        }
        if (path.startsWith("/api/devices/")) {
          const deviceId = decodeURIComponent(path.slice("/api/devices/".length));
          if (!/^[0-9a-f-]{36}$/i.test(deviceId)) {
            return jsonResponse({ error: "Invalid device ID" }, 400, request, url);
          }
          if (method === "PATCH") return await handleRenameDevice(request, url, env, deviceId);
          if (method === "DELETE") return await handleRevokeDevice(request, url, env, auth, deviceId);
        }
        if (path === "/api/icon" && method === "GET") {
          return await handleIconProxy(request, url, ctx);
        }
        if (path === "/api/suggest" && method === "GET") {
          return await handleSuggestProxy(request, url, ctx);
        }

        return jsonResponse({ error: "Not found" }, 404, request, url);
      }

      // Page & static asset routes: strictly gated behind device auth!
      if (!auth.ok) {
        if (path === "/" || path === "/index.html") {
          return await serveAsset(env, request, url, "/lock.html", 401, {
            "Cache-Control": "no-store"
          });
        }
        return jsonResponse({ error: "Unauthorized" }, 401, request, url);
      }

      // Authorized: serve homepage / static assets, sliding-renew cookie on root document load
      const targetPath = path === "/" ? "/index.html" : path;
      const isImmutableAsset = targetPath.startsWith("/assets/");
      const extraHeaders = {
        "Cache-Control": isImmutableAsset
          ? "private, max-age=31536000, immutable"
          : "private, no-cache"
      };
      if ((path === "/" || path === "/index.html") && auth.source === "cookie") {
        extraHeaders["Set-Cookie"] = buildAuthCookie(auth.token, url.protocol === "https:");
      }
      return await serveAsset(env, request, url, targetPath, null, extraHeaders);
    } catch (err) {
      if (err && err.message === "PAYLOAD_TOO_LARGE") {
        return jsonResponse({ error: "Payload too large" }, 413, request, url);
      }
      if (err && err.message === "INVALID_JSON") {
        return jsonResponse({ error: "Invalid JSON body" }, 400, request, url);
      }
      console.error(JSON.stringify({ event: "unhandled_error", path, method, error: String(err) }));
      return jsonResponse({ error: "Internal server error" }, 500, request, url);
    }
  }
};
