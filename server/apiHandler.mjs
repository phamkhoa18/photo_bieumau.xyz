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
function loadEnvFile() {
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

function generateBase32Secret(byteLength = 20) {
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

function generateHotp(secretBase32, counter) {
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
// Persistent 2FA State
// ========================
function getAuthState(adminEmail, envSecret) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(AUTH_STATE_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(AUTH_STATE_FILE, "utf8"));
      if (data.email === adminEmail && data.totpSecret) {
        return data;
      }
    } catch {
      // Fallback to creating new state
    }
  }
  const initialState = {
    email: adminEmail,
    totpSecret: envSecret || generateBase32Secret(20),
    totpEnabled: false,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(AUTH_STATE_FILE, JSON.stringify(initialState, null, 2), "utf8");
  return initialState;
}

function saveAuthState(state) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(
    AUTH_STATE_FILE,
    JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2),
    "utf8"
  );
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
// HTTP Helpers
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

// ========================
// Main API Middleware
// ========================
export async function handleApiRequest(req, res) {
  const env = loadEnvFile();
  const adminEmail = (env.ADMIN_EMAIL || "visaketqua@gmail.com").trim();
  const adminPassword = env.ADMIN_PASSWORD || "Apple0202";
  const jwtSecret = env.JWT_SECRET || "tt-ho-chieu-vn-secret-key-2026-drto";
  const sessionTtlSeconds = Number(env.SESSION_TTL_SECONDS || 7 * 24 * 3600); // Default 7 days

  const urlObj = new URL(req.url || "/", "http://localhost");
  const pathname = urlObj.pathname;
  const clientIp =
    (req.headers["x-forwarded-for"] || "").toString().split(",")[0].trim() ||
    req.socket?.remoteAddress ||
    "unknown";

  // 1. GET /api/auth/me
  if (req.method === "GET" && pathname === "/api/auth/me") {
    const authHeader = req.headers["authorization"] || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const payload = verifyJwt(token, jwtSecret);
    if (!payload || payload.stage !== "authenticated" || payload.sub !== adminEmail.toLowerCase()) {
      return sendJson(res, 401, { authenticated: false });
    }
    return sendJson(res, 200, {
      authenticated: true,
      user: { email: adminEmail },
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

    const state = getAuthState(adminEmail.toLowerCase(), env.ADMIN_TOTP_SECRET);
    const preAuthToken = signJwt(
      { sub: adminEmail.toLowerCase(), stage: "pre_2fa" },
      jwtSecret,
      10 * 60 // 10 minutes to complete 2FA
    );

    if (!state.totpEnabled) {
      const issuer = "TT Ho Chieu VN";
      const otpauthUrl = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(
        adminEmail
      )}?secret=${state.totpSecret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
      const qrCodeUrl = await QRCode.toDataURL(otpauthUrl, { width: 240, margin: 2 });

      return sendJson(res, 200, {
        require2FA: true,
        isSetup: true,
        qrCodeUrl,
        manualSecret: state.totpSecret,
        preAuthToken,
      });
    }

    return sendJson(res, 200, {
      require2FA: true,
      isSetup: false,
      preAuthToken,
    });
  }

  // 3. POST /api/auth/verify-2fa (Step 2: Verify 6-digit Google Authenticator code)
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

    const state = getAuthState(adminEmail.toLowerCase(), env.ADMIN_TOTP_SECRET);
    const isValidCode = verifyTotp(state.totpSecret, code, 1);

    if (!isValidCode) {
      recordFailedAttempt(clientIp);
      return sendJson(res, 401, {
        error: "Mã xác thực 6 số không đúng hoặc đã hết hạn.",
      });
    }

    clearFailedAttempts(clientIp);

    if (!state.totpEnabled) {
      state.totpEnabled = true;
      saveAuthState(state);
    }

    const sessionToken = signJwt(
      { sub: adminEmail.toLowerCase(), stage: "authenticated" },
      jwtSecret,
      sessionTtlSeconds
    );

    return sendJson(res, 200, {
      token: sessionToken,
      user: { email: adminEmail },
    });
  }

  // 4. POST /api/images/edits (Protected OpenAI Image Edits Proxy)
  if (req.method === "POST" && pathname === "/api/images/edits") {
    const authHeader = req.headers["authorization"] || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const payload = verifyJwt(token, jwtSecret);

    if (!payload || payload.stage !== "authenticated" || payload.sub !== adminEmail.toLowerCase()) {
      return sendJson(res, 401, {
        error: {
          message: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.",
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
