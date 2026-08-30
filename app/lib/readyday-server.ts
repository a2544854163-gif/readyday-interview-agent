import { env } from "cloudflare:workers";
import { accountAuthStatus, phoneSessionUser } from "./phone-auth";

export type Row = Record<string, string | number | null>;
export type ReadyDayUser = { id: string; email: string; name: string; phoneLast4?: string };

const schema = [
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS interviews (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, company TEXT NOT NULL, role TEXT NOT NULL, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, arrival_at TEXT, timezone TEXT NOT NULL, mode TEXT NOT NULL, location TEXT, meeting_url TEXT, meeting_platform TEXT NOT NULL DEFAULT '', meeting_code TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, current_version INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, process_id TEXT NOT NULL, round_index INTEGER NOT NULL DEFAULT 1, round_name TEXT NOT NULL DEFAULT '第一轮')`,
  `CREATE TABLE IF NOT EXISTS job_descriptions (interview_id TEXT PRIMARY KEY, raw_text TEXT NOT NULL, analysis TEXT NOT NULL, engine TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS job_description_versions (id TEXT PRIMARY KEY, interview_id TEXT NOT NULL, version INTEGER NOT NULL, raw_text TEXT NOT NULL, analysis TEXT NOT NULL, engine TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS interview_versions (id TEXT PRIMARY KEY, interview_id TEXT NOT NULL, version INTEGER NOT NULL, snapshot TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS source_documents (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, interview_id TEXT, filename TEXT NOT NULL, content_type TEXT NOT NULL, r2_key TEXT, source_text TEXT, status TEXT NOT NULL, created_at INTEGER NOT NULL, purpose TEXT NOT NULL DEFAULT 'interview_notice')`,
  `CREATE TABLE IF NOT EXISTS plan_versions (id TEXT PRIMARY KEY, interview_id TEXT NOT NULL, interview_version INTEGER NOT NULL, version INTEGER NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, interview_id TEXT NOT NULL, plan_version INTEGER NOT NULL, lineage_key TEXT NOT NULL, title TEXT NOT NULL, due_at TEXT NOT NULL, status TEXT NOT NULL, reason TEXT, order_index INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS reminders (id TEXT PRIMARY KEY, interview_id TEXT NOT NULL, channel TEXT NOT NULL, scheduled_at TEXT NOT NULL, status TEXT NOT NULL, detail TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS memories (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, type TEXT NOT NULL, value TEXT NOT NULL, enabled INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS reflections (id TEXT PRIMARY KEY, interview_id TEXT NOT NULL, notes TEXT NOT NULL, summary TEXT NOT NULL, actions TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS audit_logs (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, interview_id TEXT, action TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS phone_identities (user_id TEXT PRIMARY KEY, phone_hash TEXT NOT NULL UNIQUE, phone_last4 TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS phone_challenges (id TEXT PRIMARY KEY, phone_hash TEXT NOT NULL, code_hash TEXT NOT NULL, source_user_id TEXT NOT NULL, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL, sent_at INTEGER NOT NULL, consumed_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS auth_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS feedback (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, rating INTEGER NOT NULL, stage TEXT NOT NULL, message TEXT NOT NULL, contact TEXT, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS recovery_identities (user_id TEXT PRIMARY KEY, code_hash TEXT NOT NULL UNIQUE, code_hint TEXT NOT NULL, created_at INTEGER NOT NULL, rotated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ai_usage (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, finished_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS idx_interviews_user_status ON interviews(user_id,status)`,
  `CREATE INDEX IF NOT EXISTS idx_tasks_interview_order ON tasks(interview_id,order_index)`,
  `CREATE INDEX IF NOT EXISTS idx_reminders_interview ON reminders(interview_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sources_user_created ON source_documents(user_id,created_at)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_jd_versions_interview_version ON job_description_versions(interview_id,version)`,
  `CREATE INDEX IF NOT EXISTS idx_phone_challenges_hash_sent ON phone_challenges(phone_hash,sent_at)`,
  `CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_feedback_user_created ON feedback(user_id,created_at)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_recovery_identities_hash ON recovery_identities(code_hash)`,
  `CREATE INDEX IF NOT EXISTS idx_ai_usage_user_created ON ai_usage(user_id,created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON ai_usage(created_at)`,
];

export async function ensureSchema() {
  await env.DB.batch(schema.map((sql) => env.DB.prepare(sql)));
  const interviewColumns = (await env.DB.prepare("PRAGMA table_info(interviews)").all<Row>()).results;
  if (!interviewColumns.some((column) => column.name === "process_id")) {
    await env.DB.prepare("ALTER TABLE interviews ADD COLUMN process_id TEXT").run();
  }
  if (!interviewColumns.some((column) => column.name === "round_index")) {
    await env.DB.prepare("ALTER TABLE interviews ADD COLUMN round_index INTEGER NOT NULL DEFAULT 1").run();
  }
  if (!interviewColumns.some((column) => column.name === "round_name")) {
    await env.DB.prepare("ALTER TABLE interviews ADD COLUMN round_name TEXT NOT NULL DEFAULT '第一轮'").run();
  }
  if (!interviewColumns.some((column) => column.name === "meeting_platform")) {
    await env.DB.prepare("ALTER TABLE interviews ADD COLUMN meeting_platform TEXT NOT NULL DEFAULT ''").run();
  }
  if (!interviewColumns.some((column) => column.name === "meeting_code")) {
    await env.DB.prepare("ALTER TABLE interviews ADD COLUMN meeting_code TEXT NOT NULL DEFAULT ''").run();
  }
  await env.DB.prepare("UPDATE interviews SET process_id=id WHERE process_id IS NULL OR process_id=''").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_interviews_process_round ON interviews(process_id,round_index)").run();
  const sourceColumns = (await env.DB.prepare("PRAGMA table_info(source_documents)").all<Row>()).results;
  if (!sourceColumns.some((column) => column.name === "purpose")) {
    await env.DB.prepare("ALTER TABLE source_documents ADD COLUMN purpose TEXT NOT NULL DEFAULT 'interview_notice'").run();
  }
  await env.DB.prepare("UPDATE source_documents SET purpose='job_description' WHERE status='jd_parsed' AND purpose!='job_description'").run();
}

export async function currentUser(request: Request): Promise<ReadyDayUser> {
  const phoneUser = await phoneSessionUser(request);
  if (phoneUser) return phoneUser;
  const platformId = request.headers.get("oai-authenticated-user-id");
  const session = (request.headers.get("x-readyday-session") || "shared-demo")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 64);
  const id = platformId || `readyday-${session || "shared-demo"}`;
  const encodedName = request.headers.get("oai-authenticated-user-full-name");
  const displayName = encodedName && request.headers.get("oai-authenticated-user-full-name-encoding") === "percent-encoded-utf-8"
    ? decodeURIComponent(encodedName)
    : null;
  return {
    id,
    email: request.headers.get("oai-authenticated-user-email") || `${session || "demo"}@readyday.local`,
    name: platformId ? displayName || request.headers.get("oai-authenticated-user-email") || "同学" : "体验用户",
  };
}

export async function ensureUser(request: Request) {
  await ensureSchema();
  const user = await currentUser(request);
  await env.DB.prepare("INSERT OR IGNORE INTO users VALUES (?,?,?,?)")
    .bind(user.id, user.email, user.name, Date.now())
    .run();
  await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO interview_versions (id,interview_id,version,snapshot,reason,created_at)
      SELECT 'legacy-' || interviews.id || '-' || interviews.current_version,
        interviews.id,interviews.current_version,
        json_object(
          'id',interviews.id,'company',interviews.company,'role',interviews.role,
          'starts_at',interviews.starts_at,'ends_at',interviews.ends_at,'arrival_at',interviews.arrival_at,
          'timezone',interviews.timezone,'mode',interviews.mode,'location',interviews.location,
          'meeting_url',interviews.meeting_url,'meeting_platform',interviews.meeting_platform,'meeting_code',interviews.meeting_code,
          'process_id',interviews.process_id,'round_index',interviews.round_index,'round_name',interviews.round_name,
          'status',interviews.status,'current_version',interviews.current_version
        ),'legacy_backfill',interviews.updated_at
      FROM interviews
      WHERE interviews.user_id=? AND interviews.status!='needs_review'
        AND NOT EXISTS (
          SELECT 1 FROM interview_versions
          WHERE interview_versions.interview_id=interviews.id
            AND interview_versions.version=interviews.current_version
            AND interview_versions.reason!='parsed_draft'
        )`).bind(user.id),
    env.DB.prepare(`INSERT OR IGNORE INTO job_description_versions (id,interview_id,version,raw_text,analysis,engine,created_at)
      SELECT 'legacy-jd-' || job_descriptions.interview_id || '-' || interviews.current_version,
        job_descriptions.interview_id,interviews.current_version,job_descriptions.raw_text,
        job_descriptions.analysis,job_descriptions.engine,job_descriptions.updated_at
      FROM job_descriptions JOIN interviews ON interviews.id=job_descriptions.interview_id
      WHERE interviews.user_id=?`).bind(user.id),
    env.DB.prepare(`UPDATE reminders SET status='cancelled'
      WHERE status IN ('planned','due','ready') AND interview_id IN (
        SELECT id FROM interviews WHERE user_id=? AND status IN ('completed','archived')
      )`).bind(user.id),
  ]);
  return user;
}

export async function all(sql: string, ...bindings: unknown[]) {
  return (await env.DB.prepare(sql).bind(...bindings).all<Row>()).results;
}

export async function audit(userId: string, interviewId: string | null, action: string, payload: unknown) {
  await env.DB.prepare("INSERT INTO audit_logs VALUES (?,?,?,?,?,?)")
    .bind(crypto.randomUUID(), userId, interviewId, action, JSON.stringify(payload), Date.now())
    .run();
}

export async function requirePrivacyConsent(userId: string) {
  const consent = await env.DB.prepare("SELECT 1 ok FROM audit_logs WHERE user_id=? AND action='privacy_consent_accepted' LIMIT 1").bind(userId).first<Row>();
  if (!consent) throw new Error("请先阅读并同意隐私与数据说明");
}

export function toBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

type ModelArgs = {
  userId: string;
  usageKind: "notice_parse" | "jd_analysis" | "plan_generation" | "reflection" | "audio_transcription";
  instructions: string;
  content: Array<Record<string, unknown>>;
  schemaName: string;
  schema: Record<string, unknown>;
};

type JSONSchema = {
  type?: string;
  enum?: unknown[];
  required?: string[];
  properties?: Record<string, JSONSchema>;
  items?: JSONSchema;
  minItems?: number;
  maxItems?: number;
  additionalProperties?: boolean;
};

function validateJSONSchema(value: unknown, schema: JSONSchema, path = "result"): string[] {
  const errors: string[] = [];
  if (schema.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [`${path} 必须是对象`];
    const record = value as Record<string, unknown>;
    for (const key of schema.required || []) if (!(key in record)) errors.push(`${path}.${key} 缺失`);
    if (schema.additionalProperties === false && schema.properties) {
      for (const key of Object.keys(record)) if (!(key in schema.properties)) errors.push(`${path}.${key} 不在 Schema 中`);
    }
    for (const [key, child] of Object.entries(schema.properties || {})) {
      if (key in record) errors.push(...validateJSONSchema(record[key], child, `${path}.${key}`));
    }
  } else if (schema.type === "array") {
    if (!Array.isArray(value)) return [`${path} 必须是数组`];
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path} 至少需要 ${schema.minItems} 项`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${path} 最多允许 ${schema.maxItems} 项`);
    if (schema.items) value.forEach((item, index) => errors.push(...validateJSONSchema(item, schema.items!, `${path}[${index}]`)));
  } else if (schema.type === "string" && typeof value !== "string") errors.push(`${path} 必须是字符串`);
  else if (schema.type === "number" && (typeof value !== "number" || !Number.isFinite(value))) errors.push(`${path} 必须是有限数字`);
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path} 不在允许值中`);
  return errors;
}

function assertModelOutput(value: unknown, schema: JSONSchema) {
  const errors = validateJSONSchema(value, schema);
  if (errors.length) throw new Error(`AI 返回结构不完整：${errors.slice(0, 4).join("；")}`);
  return value as Record<string, unknown>;
}

type RuntimeAIEnv = typeof env & {
  AI_PROVIDER?: string;
  DASHSCOPE_API_KEY?: string;
  BAILIAN_BASE_URL?: string;
  BAILIAN_MODEL?: string;
  BAILIAN_VISION_MODEL?: string;
  BAILIAN_DOCUMENT_MODEL?: string;
  BAILIAN_ASR_MODEL?: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
};

function aiEnv() {
  return env as RuntimeAIEnv;
}

export function aiStatus() {
  const runtime = aiEnv();
  const provider = (runtime.AI_PROVIDER || (runtime.DASHSCOPE_API_KEY ? "bailian" : "openai")).toLowerCase();
  const apiKey = provider === "bailian"
    ? runtime.DASHSCOPE_API_KEY || runtime.OPENAI_API_KEY
    : runtime.OPENAI_API_KEY;
  const rawModel = provider === "bailian"
    ? runtime.BAILIAN_MODEL || "qwen-plus"
    : runtime.OPENAI_MODEL || "gpt-4o-mini";
  return {
    aiConfigured: Boolean(apiKey),
    provider,
    model: apiKey ? `${provider === "bailian" ? "百炼" : "OpenAI"} · ${rawModel}` : null,
  };
}

function parseJSONOutput(value: string) {
  const clean = value.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(clean) as Record<string, unknown>;
}

async function callOpenAIJSON(args: ModelArgs, apiKey: string) {
  const runtime = aiEnv();
  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      signal: AbortSignal.timeout(30_000),
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: runtime.OPENAI_MODEL || "gpt-4o-mini",
        store: false,
        instructions: args.instructions,
        input: [{ role: "user", content: args.content }],
        text: {
          format: {
            type: "json_schema",
            name: args.schemaName,
            strict: true,
            schema: args.schema,
          },
        },
      }),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
      throw new Error("无法连接 OpenAI API，请检查当前网络或代理设置后重试");
    }
    throw new Error("OpenAI API 网络连接失败，请检查当前网络或代理设置后重试");
  }
  const payload = await response.json() as { output_text?: string; error?: { message?: string } };
  if (!response.ok) throw new Error(payload.error?.message || "AI 服务暂时不可用");
  if (!payload.output_text) throw new Error("AI 没有返回可解析结果");
  return parseJSONOutput(payload.output_text);
}

function dataUrlToBlob(dataUrl: string) {
  const match = dataUrl.match(/^data:([^;,]+);base64,(.+)$/s);
  if (!match) throw new Error("上传文件编码无效，请重新上传");
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new Blob([bytes], { type: match[1] });
}

async function uploadBailianFile(baseUrl: string, apiKey: string, item: Record<string, unknown>) {
  const form = new FormData();
  form.append("purpose", "file-extract");
  form.append("file", dataUrlToBlob(String(item.file_data || "")), String(item.filename || "interview.pdf"));
  const response = await fetch(`${baseUrl}/files`, {
    method: "POST",
    signal: AbortSignal.timeout(60_000),
    headers: { authorization: `Bearer ${apiKey}` },
    body: form,
  });
  const payload = await response.json() as { id?: string; error?: { message?: string } };
  if (!response.ok || !payload.id) throw new Error(payload.error?.message || "百炼无法读取该文档，请重新上传");
  return payload.id;
}

async function deleteBailianFile(baseUrl: string, apiKey: string, fileId: string) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/files/${encodeURIComponent(fileId)}`, {
        method: "DELETE",
        signal: AbortSignal.timeout(15_000),
        headers: { authorization: `Bearer ${apiKey}` },
      });
      if (response.ok || response.status === 404) return;
    } catch {
      // Cleanup is retried once and must not replace the model result with a cleanup error.
    }
  }
}

async function callBailianJSON(args: ModelArgs, apiKey: string) {
  const runtime = aiEnv();
  const baseUrl = (runtime.BAILIAN_BASE_URL || "https://dashscope.aliyuncs.com/compatible-mode/v1").replace(/\/$/, "");
  const fileItem = args.content.find((item) => item.type === "input_file");
  const hasImage = args.content.some((item) => item.type === "input_image");
  const fileId = fileItem ? await uploadBailianFile(baseUrl, apiKey, fileItem) : null;
  const model = fileId
    ? runtime.BAILIAN_DOCUMENT_MODEL || "qwen-long"
    : hasImage
      ? runtime.BAILIAN_VISION_MODEL || "qwen-vl-plus"
      : runtime.BAILIAN_MODEL || "qwen-plus";
  const userContent = args.content.flatMap((item) => {
    if (item.type === "input_text") return [{ type: "text", text: String(item.text || "") }];
    if (item.type === "input_image") return [{ type: "image_url", image_url: { url: String(item.image_url || "") } }];
    return [];
  });
  if (!userContent.length) userContent.push({ type: "text", text: "请解析上传的面试通知文件。" });
  const schemaInstruction = `${args.instructions}\n请只输出 JSON 对象，不要输出 Markdown。结果必须符合以下 JSON Schema：\n${JSON.stringify(args.schema)}`;
  const messages: Array<Record<string, unknown>> = [
    { role: "system", content: schemaInstruction },
    ...(fileId ? [{ role: "system", content: `fileid://${fileId}` }] : []),
    {
      role: "user",
      content: fileId
        ? userContent.map((item) => "text" in item ? String(item.text) : "").filter(Boolean).join("\n") || "请解析上传的面试通知文件。"
        : userContent,
    },
  ];
  try {
    let response: Response;
    try {
      response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        signal: AbortSignal.timeout(fileId ? 90_000 : hasImage ? 60_000 : 45_000),
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages,
          response_format: { type: "json_object" },
          enable_thinking: false,
        }),
      });
    } catch (error) {
      if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
        throw new Error("连接阿里云百炼超时，请稍后重试");
      }
      throw new Error("阿里云百炼网络连接失败，请检查网络后重试");
    }
    const payload = await response.json() as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };
    if (!response.ok) throw new Error(payload.error?.message || "阿里云百炼服务暂时不可用");
    const output = payload.choices?.[0]?.message?.content;
    if (!output) throw new Error("阿里云百炼没有返回可解析结果");
    return parseJSONOutput(output);
  } finally {
    if (fileId) await deleteBailianFile(baseUrl, apiKey, fileId);
  }
}

export async function modelJSON(args: ModelArgs) {
  const runtime = aiEnv();
  const status = aiStatus();
  if (!status.aiConfigured) return null;
  const call = status.provider === "bailian"
    ? (next: ModelArgs) => callBailianJSON(next, runtime.DASHSCOPE_API_KEY || runtime.OPENAI_API_KEY!)
    : (next: ModelArgs) => callOpenAIJSON(next, runtime.OPENAI_API_KEY!);
  const usageId = crypto.randomUUID();
  const dayWindow = publicBetaDayWindow();
  const identity = await env.DB.prepare("SELECT 1 ok FROM recovery_identities WHERE user_id=? UNION SELECT 1 ok FROM phone_identities WHERE user_id=? LIMIT 1").bind(args.userId, args.userId).first<Row>();
  const userLimit = identity ? 12 : 6;
  const used = await env.DB.prepare("SELECT COUNT(*) count FROM ai_usage WHERE user_id=? AND created_at>=?").bind(args.userId, dayWindow.start).first<Row>();
  if (Number(used?.count || 0) >= userLimit) throw new Error(`今日 AI 解析额度已用完（${userLimit} 次），北京时间明日 00:00 自动恢复`);
  const globalUsed = await env.DB.prepare("SELECT COUNT(*) count FROM ai_usage WHERE created_at>=?").bind(dayWindow.start).first<Row>();
  if (Number(globalUsed?.count || 0) >= 500) throw new Error("今日公开 Beta 模型额度已达上限，请明日再试");
  const running = await env.DB.prepare("SELECT 1 ok FROM ai_usage WHERE user_id=? AND status='running' AND created_at>? LIMIT 1").bind(args.userId, Date.now() - 120_000).first<Row>();
  if (running) throw new Error("上一个 AI 任务仍在处理，请稍候后再试");
  await env.DB.prepare("INSERT INTO ai_usage VALUES (?,?,?,?,?,NULL)").bind(usageId, args.userId, args.usageKind, "running", Date.now()).run();
  try {
    const first = await call(args);
    try {
      const result = assertModelOutput(first, args.schema as JSONSchema);
      await env.DB.prepare("UPDATE ai_usage SET status='succeeded',finished_at=? WHERE id=?").bind(Date.now(), usageId).run();
      return result;
    } catch {
      const repair = await call({
        ...args,
        instructions: `${args.instructions}\n上一次输出未通过结构校验。请重新生成完整结果，严格保留所有必填字段、字段类型和数组数量，不得附加 Schema 之外的字段。`,
      });
      const result = assertModelOutput(repair, args.schema as JSONSchema);
      await env.DB.prepare("UPDATE ai_usage SET status='succeeded',finished_at=? WHERE id=?").bind(Date.now(), usageId).run();
      return result;
    }
  } catch (error) {
    await env.DB.prepare("UPDATE ai_usage SET status='failed',finished_at=? WHERE id=?").bind(Date.now(), usageId).run();
    throw error;
  }
}

export async function transcribeAudio(userId: string, buffer: ArrayBuffer, contentType: string) {
  const runtime = aiEnv();
  const status = aiStatus();
  if (!status.aiConfigured || status.provider !== "bailian" || !runtime.DASHSCOPE_API_KEY) {
    throw new Error("录音转写需要先连接阿里云百炼");
  }
  if (!contentType.startsWith("audio/")) throw new Error("请选择有效的音频文件");
  if (buffer.byteLength > 10 * 1024 * 1024) throw new Error("单段录音不能超过 10MB，请分段录制或压缩后上传");

  const usageId = crypto.randomUUID();
  const dayWindow = publicBetaDayWindow();
  const identity = await env.DB.prepare("SELECT 1 ok FROM recovery_identities WHERE user_id=? UNION SELECT 1 ok FROM phone_identities WHERE user_id=? LIMIT 1").bind(userId, userId).first<Row>();
  const userLimit = identity ? 12 : 6;
  const used = await env.DB.prepare("SELECT COUNT(*) count FROM ai_usage WHERE user_id=? AND created_at>=?").bind(userId, dayWindow.start).first<Row>();
  if (Number(used?.count || 0) >= userLimit) throw new Error(`今日 AI 额度已用完（${userLimit} 次），北京时间明日 00:00 自动恢复`);
  const globalUsed = await env.DB.prepare("SELECT COUNT(*) count FROM ai_usage WHERE created_at>=?").bind(dayWindow.start).first<Row>();
  if (Number(globalUsed?.count || 0) >= 500) throw new Error("今日公开 Beta 模型额度已达上限，请明日再试");
  const running = await env.DB.prepare("SELECT 1 ok FROM ai_usage WHERE user_id=? AND status='running' AND created_at>? LIMIT 1").bind(userId, Date.now() - 120_000).first<Row>();
  if (running) throw new Error("上一个 AI 任务仍在处理，请稍候后再试");
  await env.DB.prepare("INSERT INTO ai_usage VALUES (?,?,?,?,?,NULL)").bind(usageId, userId, "audio_transcription", "running", Date.now()).run();

  try {
    const baseUrl = (runtime.BAILIAN_BASE_URL || "https://dashscope.aliyuncs.com/compatible-mode/v1").replace(/\/$/, "");
    const audioData = `data:${contentType};base64,${toBase64(buffer)}`;
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: AbortSignal.timeout(90_000),
      headers: { "content-type": "application/json", authorization: `Bearer ${runtime.DASHSCOPE_API_KEY}` },
      body: JSON.stringify({
        model: runtime.BAILIAN_ASR_MODEL || "qwen3-asr-flash",
        messages: [{ role: "user", content: [{ type: "input_audio", input_audio: { data: audioData } }] }],
        stream: false,
        asr_options: { enable_itn: true },
      }),
    });
    const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
    if (!response.ok) throw new Error(payload.error?.message || "录音转写暂时失败");
    const transcript = String(payload.choices?.[0]?.message?.content || "").trim();
    if (!transcript) throw new Error("没有识别到清晰语音，请检查录音后重试");
    await env.DB.prepare("UPDATE ai_usage SET status='succeeded',finished_at=? WHERE id=?").bind(Date.now(), usageId).run();
    return transcript;
  } catch (error) {
    await env.DB.prepare("UPDATE ai_usage SET status='failed',finished_at=? WHERE id=?").bind(Date.now(), usageId).run();
    if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) throw new Error("录音转写超时，请缩短录音后重试");
    throw error;
  }
}

export async function usageStatus(userId: string) {
  const dayWindow = publicBetaDayWindow();
  const identity = await env.DB.prepare("SELECT 1 ok FROM recovery_identities WHERE user_id=? UNION SELECT 1 ok FROM phone_identities WHERE user_id=? LIMIT 1").bind(userId, userId).first<Row>();
  const limit = identity ? 12 : 6;
  const used = await env.DB.prepare("SELECT COUNT(*) count FROM ai_usage WHERE user_id=? AND created_at>=?").bind(userId, dayWindow.start).first<Row>();
  return { limit, used: Number(used?.count || 0), remaining: Math.max(0, limit - Number(used?.count || 0)), resetsAt: dayWindow.resetsAt };
}

export function publicBetaDayWindow() {
  const day = 86_400_000; const chinaOffset = 8 * 3_600_000; const now = Date.now();
  const start = Math.floor((now + chinaOffset) / day) * day - chinaOffset;
  return { start, resetsAt: start + day };
}

export function publicBetaStatus() {
  return { recoveryConfigured: accountAuthStatus().configured };
}

export function isoAt(base: string, deltaMinutes: number) {
  const date = new Date(base);
  date.setMinutes(date.getMinutes() + deltaMinutes);
  return date.toISOString();
}
