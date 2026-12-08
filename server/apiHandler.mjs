import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import QRCode from "qrcode";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR = path.join(__dirname, "data");
const AUTH_STATE_FILE = path.join(DATA_DIR, "auth-state.json");

// Simple .env parser so changes in .env are always fresh
export function loadEnvFile() {
  const envPath = path.join(ROOT_DIR, ".env");
  const envVars = { ...process.env };
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      envVars[key] = val;
    }
  }
  return envVars;
}

// ========================
// TOTP (RFC 6238) Helpers
// ========================
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function generateBase32Secret(byteLength = 20) {
  const bytes = crypto.randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let output = "";
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(base32Str) {
  const cleaned = base32Str.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateHotp(secretBase32, counter) {
  const key = decodeBase32(secretBase32);
  const buf = Buffer.alloc(8);
  let tmp = BigInt(counter);
  for (let i = 7; i >= 0; i--) {
    buf[i] = Number(tmp & 0xffn);
    tmp >>= 8n;
  }
  const hmac = crypto.createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1000000;
  return code.toString().padStart(6, "0");
}

export function verifyTotp(secretBase32, token, window = 1) {
  const cleanToken = String(token || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleanToken)) return false;
  const currentCounter = Math.floor(Date.now() / 1000 / 30);
  for (let errorWindow = -window; errorWindow <= window; errorWindow++) {
    const expected = generateHotp(secretBase32, currentCounter + errorWindow);
    if (expected === cleanToken) {
      return true;
    }
  }
  return false;
}

async function buildAuthenticatorQr(adminEmail, authenticator) {
  const issuer = "TT Ho Chieu VN";
  const labelName = authenticator.name ? `${authenticator.name} (${adminEmail})` : adminEmail;
  const otpauthUrl = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(
    labelName
  )}?secret=${authenticator.secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
  const qrCodeUrl = await QRCode.toDataURL(otpauthUrl, { width: 260, margin: 2 });
  return {
    qrCodeUrl,
    manualSecret: authenticator.secret,
    otpauthUrl,
  };
}

// ========================
// JWT (HS256) Helpers
// ========================
function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), "utf8");
  return buf.toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function base64UrlDecode(str) {
  let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4 !== 0) {
    base64 += "=";
  }
  return Buffer.from(base64, "base64").toString("utf8");
}

function signJwt(payload, secret, expiresInSeconds) {
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = { ...payload, iat: now, exp: now + expiresInSeconds };
  const unsigned = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(fullPayload))}`;
  const signature = crypto
    .createHmac("sha256", secret)
    .update(unsigned)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${unsigned}.${signature}`;
}

function verifyJwt(token, secret) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const unsigned = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(unsigned)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(payloadB64));
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && now > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

// ========================
// Persistent Multi-2FA State
// ========================
export function saveAuthState(state) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const nextState = {
    ...state,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(AUTH_STATE_FILE, JSON.stringify(nextState, null, 2), "utf8");
  return nextState;
}

export function getAuthState(adminEmail, envSecret) {
  const normalizedEmail = adminEmail.toLowerCase();
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(AUTH_STATE_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(AUTH_STATE_FILE, "utf8"));

      // Case 1: New multi-authenticator format
      if (data.email === normalizedEmail && Array.isArray(data.authenticators) && data.authenticators.length > 0) {
        let dirty = false;
        let owner = data.authenticators.find((a) => a.id === "owner" || a.role === "owner");
        if (!owner) {
          owner = {
            id: "owner",
            name: "Quản trị gốc (Owner)",
            role: "owner",
            secret: envSecret || generateBase32Secret(20),
            enabled: false,
            createdAt: new Date().toISOString(),
            lastUsedAt: null,
          };
          data.authenticators.unshift(owner);
          dirty = true;
        } else if (envSecret && owner.secret !== envSecret) {
          owner.secret = envSecret;
          dirty = true;
        }
        return dirty ? saveAuthState(data) : data;
      }

      // Case 2: Migrate legacy single-secret format { email, totpSecret, totpEnabled }
      if (data.email === normalizedEmail && data.totpSecret) {
        const migrated = {
          email: normalizedEmail,
          authenticators: [
            {
              id: "owner",
              name: "Quản trị gốc (Owner)",
              role: "owner",
              secret: envSecret || data.totpSecret,
              enabled: Boolean(data.totpEnabled),
              createdAt: data.updatedAt || new Date().toISOString(),
              lastUsedAt: data.totpEnabled ? data.updatedAt || null : null,
            },
          ],
          updatedAt: new Date().toISOString(),
        };
        return saveAuthState(migrated);
      }
    } catch {
      // Fallback to creating new state below
    }
  }

  const nowIso = new Date().toISOString();
  const initialState = {
    email: normalizedEmail,
    authenticators: [
      {
        id: "owner",
        name: "Quản trị gốc (Owner)",
        role: "owner",
        secret: envSecret || generateBase32Secret(20),
        enabled: false,
        createdAt: nowIso,
        lastUsedAt: null,
      },
    ],
    updatedAt: nowIso,
  };
  return saveAuthState(initialState);
}

function sanitizeAuthenticator(item) {
  return {
    id: item.id,
    name: item.name,
    role: item.role,
    enabled: Boolean(item.enabled),
    createdAt: item.createdAt || null,
    createdBy: item.createdBy || null,
    lastUsedAt: item.lastUsedAt || null,
  };
}

// ========================
// Rate Limiter (Brute-force protection)
// ========================
const rateLimitMap = new Map();
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry) return { allowed: true };
  if (now - entry.firstAttemptAt > LOCKOUT_MS) {
    rateLimitMap.delete(ip);
    return { allowed: true };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    const remainingSec = Math.ceil((LOCKOUT_MS - (now - entry.firstAttemptAt)) / 1000);
    return { allowed: false, remainingSec };
  }
  return { allowed: true };
}

function recordFailedAttempt(ip) {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now - entry.firstAttemptAt > LOCKOUT_MS) {
    rateLimitMap.set(ip, { count: 1, firstAttemptAt: now });
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(ip) {
  rateLimitMap.delete(ip);
}

// ========================
// HTTP & Session Helpers
// ========================
function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readRawBody(req, maxBytes = 50 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function readJsonBody(req) {
  const buf = await readRawBody(req, 1024 * 1024);
  if (!buf.length) return {};
  return JSON.parse(buf.toString("utf8"));
}

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function authenticateRequest(req, jwtSecret, adminEmail, state) {
  const authHeader = req.headers["authorization"] || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const payload = verifyJwt(token, jwtSecret);
  if (!payload || payload.stage !== "authenticated" || payload.sub !== adminEmail.toLowerCase()) {
    return null;
  }

  if (payload.authId) {
    const matched = state.authenticators.find((a) => a.id === payload.authId && a.enabled);
    if (!matched) {
      return null;
    }
    return {
      email: adminEmail,
      authId: matched.id,
      authName: matched.name,
      role: matched.role,
    };
  }

  // Legacy token (issued before multi-2FA upgrade): map to owner if owner is enabled
  const owner = state.authenticators.find((a) => a.id === "owner" || a.role === "owner");
  if (owner && owner.enabled) {
    return {
      email: adminEmail,
      authId: owner.id,
      authName: owner.name,
      role: owner.role,
    };
  }
  return null;
}

// ========================
// Main API Middleware
// ========================
export async function handleApiRequest(req, res) {
  const env = loadEnvFile();
  const adminEmail = (env.ADMIN_EMAIL || "visaketqua@gmail.com").trim();
  const adminPassword = env.ADMIN_PASSWORD || "Apple0202";
  const jwtSecret = env.JWT_SECRET || "tt-ho-chieu-vn-secret-key-2026-drto";
  const sessionTtlSeconds = Number(env.SESSION_TTL_SECONDS || 7 * 24 * 3600); // Default 7 days
  const envTotpSecret = env.ADMIN_TOTP_SECRET ? env.ADMIN_TOTP_SECRET.trim() : undefined;

  const urlObj = new URL(req.url || "/", "http://localhost");
  const pathname = urlObj.pathname;
  const clientIp =
    (req.headers["x-forwarded-for"] || "").toString().split(",")[0].trim() ||
    req.socket?.remoteAddress ||
    "unknown";

  // 1. GET /api/auth/me
  if (req.method === "GET" && pathname === "/api/auth/me") {
    const state = getAuthState(adminEmail, envTotpSecret);
    const authUser = authenticateRequest(req, jwtSecret, adminEmail, state);
    if (!authUser) {
      return sendJson(res, 401, { authenticated: false });
    }
    return sendJson(res, 200, {
      authenticated: true,
      user: authUser,
    });
  }

  // 2. POST /api/auth/login (Step 1: Verify Email + Password)
  if (req.method === "POST" && pathname === "/api/auth/login") {
    const rate = checkRateLimit(clientIp);
    if (!rate.allowed) {
      return sendJson(res, 429, {
        error: `Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ${rate.remainingSec} giây.`,
      });
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { error: "Dữ liệu yêu cầu không hợp lệ." });
    }

    const emailInput = String(body.email || "").trim().toLowerCase();
    const passwordInput = String(body.password || "");

    const isEmailMatch = safeCompare(emailInput, adminEmail.toLowerCase());
    const isPassMatch = safeCompare(passwordInput, adminPassword);

    if (!isEmailMatch || !isPassMatch) {
      recordFailedAttempt(clientIp);
      return sendJson(res, 401, { error: "Email hoặc mật khẩu không chính xác." });
    }

    const state = getAuthState(adminEmail, envTotpSecret);
    const owner = state.authenticators.find((a) => a.id === "owner" || a.role === "owner");
    const preAuthToken = signJwt(
      { sub: adminEmail.toLowerCase(), stage: "pre_2fa" },
      jwtSecret,
      10 * 60 // 10 minutes to complete 2FA
    );

    if (owner && !owner.enabled) {
      const { qrCodeUrl, manualSecret } = await buildAuthenticatorQr(adminEmail, owner);
      return sendJson(res, 200, {
        require2FA: true,
        isSetup: true,
        qrCodeUrl,
        manualSecret,
        preAuthToken,
      });
    }

    return sendJson(res, 200, {
      require2FA: true,
      isSetup: false,
      preAuthToken,
    });
  }

  // 3. POST /api/auth/verify-2fa (Step 2: Verify 6-digit code across all active authenticators)
  if (req.method === "POST" && pathname === "/api/auth/verify-2fa") {
    const rate = checkRateLimit(clientIp);
    if (!rate.allowed) {
      return sendJson(res, 429, {
        error: `Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ${rate.remainingSec} giây.`,
      });
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { error: "Dữ liệu yêu cầu không hợp lệ." });
    }

    const { preAuthToken, code } = body;
    const payload = verifyJwt(preAuthToken, jwtSecret);
    if (!payload || payload.stage !== "pre_2fa" || payload.sub !== adminEmail.toLowerCase()) {
      return sendJson(res, 401, {
        error: "Phiên xác thực bước 1 đã hết hạn. Vui lòng đăng nhập lại.",
      });
    }

    const state = getAuthState(adminEmail, envTotpSecret);
    const rolePriority = { owner: 0, manager: 1, staff: 2 };
    const candidates = [...state.authenticators]
      .filter((a) => a.enabled || a.role === "owner" || a.id === "owner")
      .sort((a, b) => (rolePriority[a.role] ?? 3) - (rolePriority[b.role] ?? 3));

    let matched = null;
    for (const candidate of candidates) {
      if (verifyTotp(candidate.secret, code, 1)) {
        matched = candidate;
        break;
      }
    }

    if (!matched) {
      recordFailedAttempt(clientIp);
      return sendJson(res, 401, {
        error: "Mã xác thực 6 số không đúng hoặc đã hết hạn.",
      });
    }

    clearFailedAttempts(clientIp);

    matched.enabled = true;
    matched.lastUsedAt = new Date().toISOString();
    saveAuthState(state);

    const authUser = {
      email: adminEmail,
      authId: matched.id,
      authName: matched.name,
      role: matched.role,
    };

    const sessionToken = signJwt(
      {
        sub: adminEmail.toLowerCase(),
        stage: "authenticated",
        authId: matched.id,
        authName: matched.name,
        role: matched.role,
      },
      jwtSecret,
      sessionTtlSeconds
    );

    return sendJson(res, 200, {
      token: sessionToken,
      user: authUser,
    });
  }

  // 4. Multi-2FA Management APIs (Owner & Manager only)
  if (pathname === "/api/auth/authenticators" || pathname.startsWith("/api/auth/authenticators/")) {
    const state = getAuthState(adminEmail, envTotpSecret);
    const authUser = authenticateRequest(req, jwtSecret, adminEmail, state);
    if (!authUser) {
      return sendJson(res, 401, { error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." });
    }
    if (authUser.role !== "owner" && authUser.role !== "manager") {
      return sendJson(res, 403, {
        error: "Mã đăng nhập của nhân viên không có quyền quản lý 2FA.",
      });
    }

    // 4a. GET /api/auth/authenticators
    if (req.method === "GET" && pathname === "/api/auth/authenticators") {
      return sendJson(res, 200, {
        authenticators: state.authenticators.map(sanitizeAuthenticator),
        currentAuthId: authUser.authId,
        currentRole: authUser.role,
      });
    }

    // 4b. POST /api/auth/authenticators (Create new Staff / Manager authenticator)
    if (req.method === "POST" && pathname === "/api/auth/authenticators") {
      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        return sendJson(res, 400, { error: "Dữ liệu yêu cầu không hợp lệ." });
      }

      const cleanName = String(body.name || "").trim();
      if (!cleanName) {
        return sendJson(res, 400, { error: "Vui lòng nhập tên gợi nhớ (ví dụ: Sếp Tuấn, NV Hương)." });
      }
      if (cleanName.length > 60) {
        return sendJson(res, 400, { error: "Tên quá dài (tối đa 60 ký tự)." });
      }

      const targetRole = body.role === "manager" ? "manager" : "staff";
      const newItem = {
        id: `auth_${crypto.randomBytes(6).toString("hex")}`,
        name: cleanName,
        role: targetRole,
        secret: generateBase32Secret(20),
        enabled: true,
        createdAt: new Date().toISOString(),
        createdBy: authUser.authName,
        lastUsedAt: null,
      };

      state.authenticators.push(newItem);
      saveAuthState(state);

      const { qrCodeUrl, manualSecret } = await buildAuthenticatorQr(adminEmail, newItem);
      return sendJson(res, 201, {
        authenticator: sanitizeAuthenticator(newItem),
        qrCodeUrl,
        manualSecret,
      });
    }

    // 4c. GET /api/auth/authenticators/:id/qr
    const qrMatch = pathname.match(/^\/api\/auth\/authenticators\/([^/]+)\/qr$/);
    if (req.method === "GET" && qrMatch) {
      const targetId = decodeURIComponent(qrMatch[1]);
      const target = state.authenticators.find((a) => a.id === targetId);
      if (!target) {
        return sendJson(res, 404, { error: "Không tìm thấy mã Auth này." });
      }
      if ((target.role === "owner" || target.id === "owner") && authUser.role !== "owner") {
        return sendJson(res, 403, {
          error: "Chỉ Quản trị gốc (Owner) mới được xem lại mã QR gốc.",
        });
      }

      const { qrCodeUrl, manualSecret } = await buildAuthenticatorQr(adminEmail, target);
      return sendJson(res, 200, {
        authenticator: sanitizeAuthenticator(target),
        qrCodeUrl,
        manualSecret,
      });
    }

    // 4d. DELETE /api/auth/authenticators/:id
    const delMatch = pathname.match(/^\/api\/auth\/authenticators\/([^/]+)$/);
    if (req.method === "DELETE" && delMatch) {
      const targetId = decodeURIComponent(delMatch[1]);
      const idx = state.authenticators.findIndex((a) => a.id === targetId);
      if (idx === -1) {
        return sendJson(res, 404, { error: "Không tìm thấy mã Auth này." });
      }

      const target = state.authenticators[idx];
      if (target.role === "owner" || target.id === "owner") {
        return sendJson(res, 400, { error: "Không thể xóa mã Quản trị gốc (Owner)." });
      }
      if (target.id === authUser.authId) {
        return sendJson(res, 400, {
          error: "Không thể tự xóa mã Auth mà bạn đang dùng để đăng nhập hiện tại.",
        });
      }

      state.authenticators.splice(idx, 1);
      saveAuthState(state);

      return sendJson(res, 200, {
        success: true,
        deletedId: target.id,
      });
    }
  }

  // 5. POST /api/images/edits (Protected OpenAI Image Edits Proxy)
  if (req.method === "POST" && pathname === "/api/images/edits") {
    const state = getAuthState(adminEmail, envTotpSecret);
    const authUser = authenticateRequest(req, jwtSecret, adminEmail, state);

    if (!authUser) {
      return sendJson(res, 401, {
        error: {
          message: "Phiên đăng nhập không hợp lệ hoặc đã bị thu hồi. Vui lòng đăng nhập lại.",
        },
      });
    }

    const openAiKey = env.OPENAI_API_KEY;
    const openAiUrl = env.OPENAI_API_URL || "https://api.openai.com/v1/images/edits";

    if (!openAiKey) {
      return sendJson(res, 500, {
        error: { message: "Server chưa cấu hình OPENAI_API_KEY trong .env." },
      });
    }

    const contentType = req.headers["content-type"];
    if (!contentType || !contentType.includes("multipart/form-data")) {
      return sendJson(res, 400, {
        error: { message: "Yêu cầu phải ở định dạng multipart/form-data." },
      });
    }

    try {
      const rawBody = await readRawBody(req, 50 * 1024 * 1024);
      const upstreamRes = await fetch(openAiUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openAiKey}`,
          "Content-Type": contentType,
        },
        body: rawBody,
      });

      const responseText = await upstreamRes.text();
      res.writeHead(upstreamRes.status, {
        "Content-Type": upstreamRes.headers.get("content-type") || "application/json",
        "Cache-Control": "no-store",
      });
      res.end(responseText);
      return;
    } catch (err) {
      console.error("OpenAI Proxy Error:", err);
      return sendJson(res, 502, {
        error: { message: err?.message || "Lỗi kết nối từ Server tới OpenAI API." },
      });
    }
  }

  return sendJson(res, 404, { error: "API endpoint không tồn tại." });
}
