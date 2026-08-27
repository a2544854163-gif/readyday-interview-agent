import { env } from "cloudflare:workers";

type SmsEnv = typeof env & {
  READYDAY_AUTH_SECRET?: string;
  ALIYUN_SMS_ACCESS_KEY_ID?: string;
  ALIYUN_SMS_ACCESS_KEY_SECRET?: string;
  ALIYUN_SMS_SIGN_NAME?: string;
  ALIYUN_SMS_TEMPLATE_CODE?: string;
};

const encoder = new TextEncoder();

function runtime() { return env as SmsEnv; }

export function phoneAuthStatus() {
  const value = runtime();
  return {
    configured: Boolean(
      value.READYDAY_AUTH_SECRET &&
      value.ALIYUN_SMS_ACCESS_KEY_ID &&
      value.ALIYUN_SMS_ACCESS_KEY_SECRET &&
      value.ALIYUN_SMS_SIGN_NAME &&
      value.ALIYUN_SMS_TEMPLATE_CODE
    ),
  };
}

export function accountAuthStatus() {
  return { configured: Boolean(runtime().READYDAY_AUTH_SECRET) };
}

function authSecret() {
  const secret = runtime().READYDAY_AUTH_SECRET;
  if (!secret) throw new Error("账号恢复服务尚未配置");
  return secret;
}

function requiredConfig() {
  if (!phoneAuthStatus().configured) throw new Error("手机号绑定尚未启用，请先配置阿里云短信服务");
  return runtime() as Required<Pick<SmsEnv,
    "READYDAY_AUTH_SECRET" | "ALIYUN_SMS_ACCESS_KEY_ID" | "ALIYUN_SMS_ACCESS_KEY_SECRET" |
    "ALIYUN_SMS_SIGN_NAME" | "ALIYUN_SMS_TEMPLATE_CODE"
  >>;
}

export function normalizeMainlandPhone(value: unknown) {
  const phone = String(value || "").replace(/[\s-]/g, "");
  const normalized = phone.startsWith("+86") ? phone.slice(3) : phone.startsWith("0086") ? phone.slice(4) : phone;
  if (!/^1[3-9]\d{9}$/.test(normalized)) throw new Error("请输入有效的中国大陆手机号");
  return normalized;
}

export function maskPhone(phone: string) { return `${phone.slice(0, 3)}****${phone.slice(-4)}`; }

async function hmac(algorithm: "SHA-1" | "SHA-256", secret: string, value: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: algorithm }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}

function hex(bytes: Uint8Array) { return [...bytes].map((value) => value.toString(16).padStart(2, "0")).join(""); }
function base64(bytes: Uint8Array) { return btoa(String.fromCharCode(...bytes)); }

export async function secureHash(value: string) {
  return hex(await hmac("SHA-256", authSecret(), value));
}

export async function phoneHash(phone: string) { return secureHash(`phone:${phone}`); }
export async function codeHash(challengeId: string, hashedPhone: string, code: string) { return secureHash(`otp:${challengeId}:${hashedPhone}:${code}`); }
export async function sessionHash(token: string) { return secureHash(`session:${token}`); }
export function phoneUserId(hashedPhone: string) { return `phone-${hashedPhone.slice(0, 40)}`; }

export function randomCode() {
  const bytes = new Uint32Array(1); crypto.getRandomValues(bytes);
  return String(100000 + (bytes[0] % 900000));
}

export function randomToken() {
  const bytes = new Uint8Array(32); crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function percent(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
}

export async function sendVerificationSms(phone: string, code: string) {
  const config = requiredConfig();
  const parameters: Record<string, string> = {
    AccessKeyId: config.ALIYUN_SMS_ACCESS_KEY_ID,
    Action: "SendSms",
    Format: "JSON",
    PhoneNumbers: phone,
    RegionId: "cn-hangzhou",
    SignName: config.ALIYUN_SMS_SIGN_NAME,
    SignatureMethod: "HMAC-SHA1",
    SignatureNonce: crypto.randomUUID(),
    SignatureVersion: "1.0",
    TemplateCode: config.ALIYUN_SMS_TEMPLATE_CODE,
    TemplateParam: JSON.stringify({ code }),
    Timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    Version: "2017-05-25",
  };
  const canonical = Object.keys(parameters).sort().map((key) => `${percent(key)}=${percent(parameters[key])}`).join("&");
  const stringToSign = `GET&%2F&${percent(canonical)}`;
  const signature = base64(await hmac("SHA-1", `${config.ALIYUN_SMS_ACCESS_KEY_SECRET}&`, stringToSign));
  const response = await fetch(`https://dysmsapi.aliyuncs.com/?Signature=${percent(signature)}&${canonical}`, {
    signal: AbortSignal.timeout(15_000),
  });
  const payload = await response.json() as { Code?: string; Message?: string };
  if (!response.ok || payload.Code !== "OK") throw new Error(payload.Message || "验证码发送失败，请稍后重试");
}

function cookieValue(request: Request, name: string) {
  const source = request.headers.get("cookie") || "";
  return source.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1) || "";
}

export async function phoneSessionUser(request: Request) {
  if (!accountAuthStatus().configured) return null;
  const token = cookieValue(request, "readyday_account_session") || cookieValue(request, "readyday_phone_session");
  if (!token) return null;
  const hashed = await sessionHash(token);
  const row = await env.DB.prepare(`SELECT users.id,users.email,users.name,phone_identities.phone_last4
    FROM auth_sessions JOIN users ON users.id=auth_sessions.user_id
    LEFT JOIN phone_identities ON phone_identities.user_id=users.id
    WHERE auth_sessions.token_hash=? AND auth_sessions.expires_at>?`)
    .bind(hashed, Date.now()).first<Record<string, string | number | null>>();
  if (!row) return null;
  return { id: String(row.id), email: String(row.email), name: String(row.name), phoneLast4: String(row.phone_last4 || "") };
}

export function sessionCookie(token: string) {
  return `readyday_account_session=${token}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`;
}

export function clearSessionCookie() {
  return "readyday_account_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax";
}
