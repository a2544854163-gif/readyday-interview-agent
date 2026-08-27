import { env } from "cloudflare:workers";
import { audit, ensureSchema, ensureUser } from "../../lib/readyday-server";
import {
  codeHash,
  maskPhone,
  normalizeMainlandPhone,
  phoneAuthStatus,
  phoneHash,
  phoneUserId,
  randomCode,
  randomToken,
  sendVerificationSms,
  sessionCookie,
  sessionHash,
} from "../../lib/phone-auth";

type Payload = Record<string, unknown>;
type Row = Record<string, string | number | null>;

function errorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "手机号验证失败";
  const status = /频繁|稍后/.test(message) ? 429 : /尚未启用|配置/.test(message) ? 503 : 400;
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  try {
    await ensureSchema();
    const user = await ensureUser(request);
    const body = await request.json() as Payload;
    const action = String(body.action || "");

    if (action === "sendCode") {
      if (!phoneAuthStatus().configured) throw new Error("手机号绑定尚未启用，请先配置阿里云短信服务");
      const phone = normalizeMainlandPhone(body.phone);
      const hashedPhone = await phoneHash(phone);
      const now = Date.now();
      const latest = await env.DB.prepare("SELECT sent_at FROM phone_challenges WHERE phone_hash=? ORDER BY sent_at DESC LIMIT 1").bind(hashedPhone).first<Row>();
      if (latest && now - Number(latest.sent_at) < 60_000) throw new Error("验证码发送过于频繁，请 60 秒后再试");
      const recent = await env.DB.prepare("SELECT COUNT(*) count FROM phone_challenges WHERE phone_hash=? AND sent_at>?").bind(hashedPhone, now - 3_600_000).first<Row>();
      if (Number(recent?.count || 0) >= 5) throw new Error("该手机号请求次数过多，请一小时后再试");
      const sourceRecent = await env.DB.prepare("SELECT COUNT(*) count FROM phone_challenges WHERE source_user_id=? AND sent_at>?").bind(user.id, now - 3_600_000).first<Row>();
      if (Number(sourceRecent?.count || 0) >= 8) throw new Error("当前设备请求次数过多，请一小时后再试");

      const challengeId = crypto.randomUUID();
      const code = randomCode();
      const hashedCode = await codeHash(challengeId, hashedPhone, code);
      await env.DB.prepare("INSERT INTO phone_challenges VALUES (?,?,?,?,?,?,?,NULL)")
        .bind(challengeId, hashedPhone, hashedCode, user.id, now + 5 * 60_000, 0, now).run();
      try { await sendVerificationSms(phone, code); }
      catch (error) {
        await env.DB.prepare("DELETE FROM phone_challenges WHERE id=?").bind(challengeId).run();
        throw error;
      }
      await audit(user.id, null, "phone_code_sent", { challengeId, phone: maskPhone(phone) });
      return Response.json({ challengeId, maskedPhone: maskPhone(phone), expiresIn: 300 });
    }

    if (action === "verifyCode") {
      const phone = normalizeMainlandPhone(body.phone);
      const code = String(body.code || "").trim();
      if (!/^\d{6}$/.test(code)) throw new Error("请输入 6 位短信验证码");
      const challengeId = String(body.challengeId || "");
      const hashedPhone = await phoneHash(phone);
      const challenge = await env.DB.prepare("SELECT * FROM phone_challenges WHERE id=? AND phone_hash=? AND source_user_id=? AND consumed_at IS NULL")
        .bind(challengeId, hashedPhone, user.id).first<Row>();
      if (!challenge) throw new Error("验证码记录不存在，请重新获取");
      if (Number(challenge.expires_at) < Date.now()) throw new Error("验证码已失效，请重新获取");
      if (Number(challenge.attempts) >= 5) throw new Error("验证码错误次数过多，请重新获取");
      const expected = await codeHash(challengeId, hashedPhone, code);
      if (expected !== String(challenge.code_hash)) {
        await env.DB.prepare("UPDATE phone_challenges SET attempts=attempts+1 WHERE id=?").bind(challengeId).run();
        throw new Error("验证码不正确，请重新输入");
      }

      const targetUserId = phoneUserId(hashedPhone);
      const now = Date.now();
      await env.DB.prepare("INSERT OR IGNORE INTO users VALUES (?,?,?,?)")
        .bind(targetUserId, `${hashedPhone.slice(0, 16)}@phone.readyday`, "手机号用户", now).run();
      await env.DB.prepare("INSERT OR IGNORE INTO phone_identities VALUES (?,?,?,?)")
        .bind(targetUserId, hashedPhone, phone.slice(-4), now).run();
      if (user.id !== targetUserId) {
        await env.DB.prepare(`INSERT OR IGNORE INTO recovery_identities (user_id,code_hash,code_hint,created_at,rotated_at)
          SELECT ?,code_hash,code_hint,created_at,rotated_at FROM recovery_identities WHERE user_id=?`).bind(targetUserId, user.id).run();
        await env.DB.batch([
          env.DB.prepare("UPDATE interviews SET user_id=? WHERE user_id=?").bind(targetUserId, user.id),
          env.DB.prepare("UPDATE source_documents SET user_id=? WHERE user_id=?").bind(targetUserId, user.id),
          env.DB.prepare("UPDATE memories SET user_id=? WHERE user_id=?").bind(targetUserId, user.id),
          env.DB.prepare("UPDATE feedback SET user_id=? WHERE user_id=?").bind(targetUserId, user.id),
          env.DB.prepare("UPDATE audit_logs SET user_id=? WHERE user_id=?").bind(targetUserId, user.id),
          env.DB.prepare("UPDATE ai_usage SET user_id=? WHERE user_id=?").bind(targetUserId, user.id),
          env.DB.prepare("UPDATE auth_sessions SET user_id=? WHERE user_id=?").bind(targetUserId, user.id),
          env.DB.prepare("DELETE FROM recovery_identities WHERE user_id=?").bind(user.id),
        ]);
      }
      await env.DB.prepare("UPDATE phone_challenges SET consumed_at=? WHERE id=?").bind(now, challengeId).run();
      await env.DB.prepare("DELETE FROM auth_sessions WHERE expires_at<=?").bind(now).run();
      const token = randomToken();
      await env.DB.prepare("INSERT INTO auth_sessions VALUES (?,?,?,?,?)")
        .bind(crypto.randomUUID(), targetUserId, await sessionHash(token), now + 30 * 24 * 60 * 60_000, now).run();
      await audit(targetUserId, null, "phone_bound", { phone: maskPhone(phone), migratedFrom: user.id });
      return Response.json({ ok: true, maskedPhone: maskPhone(phone) }, { headers: { "set-cookie": sessionCookie(token) } });
    }

    throw new Error("不支持的手机号验证操作");
  } catch (error) {
    return errorResponse(error);
  }
}
