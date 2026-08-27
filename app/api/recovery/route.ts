import { env } from "cloudflare:workers";
import { audit, ensureSchema, ensureUser, Row } from "../../lib/readyday-server";
import { accountAuthStatus, randomToken, secureHash, sessionCookie, sessionHash } from "../../lib/phone-auth";

type Payload = Record<string, unknown>;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomRecoveryCode() {
  const bytes = new Uint8Array(20); crypto.getRandomValues(bytes);
  const raw = [...bytes].map((value) => alphabet[value % alphabet.length]).join("");
  return raw.match(/.{1,4}/g)!.join("-");
}

function normalizeCode(value: unknown) {
  const code = String(value || "").toUpperCase().replace(/[^A-Z2-9]/g, "");
  if (code.length !== 20 || [...code].some((character) => !alphabet.includes(character))) throw new Error("请输入完整的 20 位恢复码");
  return code;
}

async function codeHash(code: string) { return secureHash(`recovery:${code}`); }

async function moveUserData(fromUserId: string, toUserId: string) {
  if (fromUserId === toUserId) return;
  await env.DB.batch([
    env.DB.prepare("UPDATE interviews SET user_id=? WHERE user_id=?").bind(toUserId, fromUserId),
    env.DB.prepare("UPDATE source_documents SET user_id=? WHERE user_id=?").bind(toUserId, fromUserId),
    env.DB.prepare("UPDATE memories SET user_id=? WHERE user_id=?").bind(toUserId, fromUserId),
    env.DB.prepare("UPDATE feedback SET user_id=? WHERE user_id=?").bind(toUserId, fromUserId),
    env.DB.prepare("UPDATE audit_logs SET user_id=? WHERE user_id=?").bind(toUserId, fromUserId),
    env.DB.prepare("UPDATE ai_usage SET user_id=? WHERE user_id=?").bind(toUserId, fromUserId),
    env.DB.prepare("UPDATE auth_sessions SET user_id=? WHERE user_id=?").bind(toUserId, fromUserId),
    env.DB.prepare("DELETE FROM recovery_identities WHERE user_id=?").bind(fromUserId),
  ]);
}

export async function POST(request: Request) {
  try {
    await ensureSchema();
    if (!accountAuthStatus().configured) return Response.json({ error: "恢复码服务尚未配置" }, { status: 503 });
    const user = await ensureUser(request);
    const body = await request.json() as Payload;
    const action = String(body.action || "");

    if (action === "create" || action === "rotate") {
      const code = randomRecoveryCode();
      const normalized = normalizeCode(code);
      const now = Date.now();
      const existing = await env.DB.prepare("SELECT created_at FROM recovery_identities WHERE user_id=?").bind(user.id).first<Row>();
      await env.DB.prepare(`INSERT INTO recovery_identities VALUES (?,?,?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET code_hash=excluded.code_hash,code_hint=excluded.code_hint,rotated_at=excluded.rotated_at`)
        .bind(user.id, await codeHash(normalized), normalized.slice(-4), Number(existing?.created_at || now), now).run();
      await audit(user.id, null, existing ? "recovery_code_rotated" : "recovery_code_created", { hint: normalized.slice(-4) });
      return Response.json({ code, hint: normalized.slice(-4) });
    }

    if (action === "recover") {
      const recent = await env.DB.prepare("SELECT COUNT(*) count FROM audit_logs WHERE user_id=? AND action='recovery_attempt_failed' AND created_at>?").bind(user.id, Date.now() - 3_600_000).first<Row>();
      if (Number(recent?.count || 0) >= 8) return Response.json({ error: "恢复尝试过于频繁，请一小时后再试" }, { status: 429 });
      const normalized = normalizeCode(body.code);
      const identity = await env.DB.prepare("SELECT user_id,code_hint FROM recovery_identities WHERE code_hash=?").bind(await codeHash(normalized)).first<Row>();
      if (!identity) {
        await audit(user.id, null, "recovery_attempt_failed", {});
        return Response.json({ error: "恢复码不正确，请核对后重试" }, { status: 400 });
      }
      const targetUserId = String(identity.user_id);
      await moveUserData(user.id, targetUserId);
      const token = randomToken(); const now = Date.now();
      await env.DB.prepare("DELETE FROM auth_sessions WHERE expires_at<=?").bind(now).run();
      await env.DB.prepare("INSERT INTO auth_sessions VALUES (?,?,?,?,?)").bind(crypto.randomUUID(), targetUserId, await sessionHash(token), now + 30 * 24 * 60 * 60_000, now).run();
      await audit(targetUserId, null, "account_recovered", { migratedFrom: user.id });
      return Response.json({ ok: true, hint: String(identity.code_hint) }, { headers: { "set-cookie": sessionCookie(token) } });
    }

    return Response.json({ error: "不支持的恢复码操作" }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "账号恢复失败" }, { status: 400 });
  }
}
