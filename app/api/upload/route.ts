import { env } from "cloudflare:workers";
import { audit, ensureUser, publicBetaDayWindow, requirePrivacyConsent, Row } from "../../lib/readyday-server";

const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf", "text/plain"];
const allowedAudio = ["audio/webm", "audio/ogg", "audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/wav", "audio/x-wav", "audio/aac"];

export async function POST(request: Request) {
  try {
    const user = await ensureUser(request);
    await requirePrivacyConsent(user.id);
    const form = await request.formData();
    const file = form.get("file");
    const rawPurpose = String(form.get("purpose") || "interview_notice");
    const purpose = rawPurpose === "job_description" ? "job_description" : rawPurpose === "reflection_audio" ? "reflection_audio" : "interview_notice";
    const interviewId = purpose === "reflection_audio" ? String(form.get("interviewId") || "") : "";
    if (!(file instanceof File)) return Response.json({ error: "请选择文件" }, { status: 400 });
    const contentType = file.type.split(";")[0].toLowerCase();
    const sizeLimit = purpose === "reflection_audio" ? 10 : 12;
    if (file.size > sizeLimit * 1024 * 1024) return Response.json({ error: `文件不能超过 ${sizeLimit}MB` }, { status: 400 });
    if (purpose === "reflection_audio") {
      if (!allowedAudio.includes(contentType)) return Response.json({ error: "支持 WebM、MP3、M4A、WAV、OGG 和 AAC 音频" }, { status: 400 });
      const interview = await env.DB.prepare("SELECT id FROM interviews WHERE id=? AND user_id=?").bind(interviewId, user.id).first<Row>();
      if (!interview) return Response.json({ error: "面试记录不存在" }, { status: 404 });
    } else if (!allowed.includes(contentType)) return Response.json({ error: "支持 JPG、PNG、WebP、PDF 和 TXT" }, { status: 400 });
    const dayWindow = publicBetaDayWindow();
    const usage = await env.DB.prepare(`SELECT COUNT(*) count,COALESCE(SUM(CAST(json_extract(payload,'$.size') AS INTEGER)),0) bytes
      FROM audit_logs WHERE user_id=? AND action IN ('source_uploaded','reflection_audio_uploaded') AND created_at>=?`).bind(user.id, dayWindow.start).first<Row>();
    if (Number(usage?.count || 0) >= 10 || Number(usage?.bytes || 0) + file.size > 30 * 1024 * 1024) {
      return Response.json({ error: "今日上传额度已用完（最多 10 个文件或 30MB），请明日再试" }, { status: 429 });
    }

    const id = crypto.randomUUID();
    const key = `uploads/${user.id}/${Date.now()}-${id}-${file.name}`;
    const bytes = await file.arrayBuffer();
    const sourceText = contentType === "text/plain" ? new TextDecoder().decode(bytes) : null;
    if (purpose === "job_description" && sourceText && sourceText.length > 12000) {
      return Response.json({ error: "岗位 JD 文本最多支持 12000 个字符，请删减无关内容后重试" }, { status: 400 });
    }
    if (purpose === "job_description" && contentType === "application/pdf") {
      const pageMarkers = new TextDecoder().decode(bytes).match(/\/Type\s*\/Page\b/g)?.length || 0;
      if (pageMarkers > 30) return Response.json({ error: "岗位 JD PDF 最多支持 30 页，请只保留岗位相关页面" }, { status: 400 });
    }
    await env.UPLOADS.put(key, bytes, { httpMetadata: { contentType } });
    try {
      await env.DB.prepare("INSERT INTO source_documents (id,user_id,interview_id,filename,content_type,r2_key,source_text,status,created_at,purpose) VALUES (?,?,?,?,?,?,?,?,?,?)")
        .bind(id, user.id, interviewId || null, file.name, contentType, key, sourceText, "uploaded", Date.now(), purpose)
        .run();
    } catch (error) {
      await env.UPLOADS.delete(key);
      throw error;
    }
    try { await audit(user.id, interviewId || null, purpose === "reflection_audio" ? "reflection_audio_uploaded" : "source_uploaded", { id, filename: file.name, contentType, size: file.size, purpose }); }
    catch { /* The upload is authoritative; audit failure must not orphan or hide it. */ }
    return Response.json({
      documentId: id,
      filename: file.name,
      contentType,
      size: file.size,
      status: "uploaded",
      purpose,
      extractedText: sourceText,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "上传失败";
    return Response.json({ error: message }, { status: /隐私与数据说明/.test(message) ? 403 : 500 });
  }
}
