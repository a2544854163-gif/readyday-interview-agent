import { env } from "cloudflare:workers";

export type Row = Record<string, string | number | null>;
export type ReadyDayUser = { id: string; email: string; name: string };

const schema = [
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS interviews (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, company TEXT NOT NULL, role TEXT NOT NULL, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, arrival_at TEXT, timezone TEXT NOT NULL, mode TEXT NOT NULL, location TEXT, meeting_url TEXT, status TEXT NOT NULL, current_version INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS interview_versions (id TEXT PRIMARY KEY, interview_id TEXT NOT NULL, version INTEGER NOT NULL, snapshot TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS source_documents (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, interview_id TEXT, filename TEXT NOT NULL, content_type TEXT NOT NULL, r2_key TEXT, source_text TEXT, status TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS plan_versions (id TEXT PRIMARY KEY, interview_id TEXT NOT NULL, interview_version INTEGER NOT NULL, version INTEGER NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, interview_id TEXT NOT NULL, plan_version INTEGER NOT NULL, lineage_key TEXT NOT NULL, title TEXT NOT NULL, due_at TEXT NOT NULL, status TEXT NOT NULL, reason TEXT, order_index INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS reminders (id TEXT PRIMARY KEY, interview_id TEXT NOT NULL, channel TEXT NOT NULL, scheduled_at TEXT NOT NULL, status TEXT NOT NULL, detail TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS memories (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, type TEXT NOT NULL, value TEXT NOT NULL, enabled INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS reflections (id TEXT PRIMARY KEY, interview_id TEXT NOT NULL, notes TEXT NOT NULL, summary TEXT NOT NULL, actions TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS audit_logs (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, interview_id TEXT, action TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_interviews_user_status ON interviews(user_id,status)`,
  `CREATE INDEX IF NOT EXISTS idx_tasks_interview_order ON tasks(interview_id,order_index)`,
  `CREATE INDEX IF NOT EXISTS idx_reminders_interview ON reminders(interview_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sources_user_created ON source_documents(user_id,created_at)`,
];

export async function ensureSchema() {
  await env.DB.batch(schema.map((sql) => env.DB.prepare(sql)));
}

export function currentUser(request: Request): ReadyDayUser {
  const platformId = request.headers.get("oai-authenticated-user-id");
  const session = (request.headers.get("x-readyday-session") || "shared-demo")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 64);
  const id = platformId || `readyday-${session || "shared-demo"}`;
  return {
    id,
    email: request.headers.get("oai-authenticated-user-email") || `${session || "demo"}@readyday.local`,
    name: platformId ? "同学" : "体验用户",
  };
}

export async function ensureUser(request: Request) {
  await ensureSchema();
  const user = currentUser(request);
  await env.DB.prepare("INSERT OR IGNORE INTO users VALUES (?,?,?,?)")
    .bind(user.id, user.email, user.name, Date.now())
    .run();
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

export function toBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

export async function openAIJSON(args: {
  instructions: string;
  content: Array<Record<string, unknown>>;
  schemaName: string;
  schema: Record<string, unknown>;
}) {
  const apiKey = env.OPENAI_API_KEY;
  if (!apiKey) return null;
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: env.OPENAI_MODEL || "gpt-4o-mini",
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
  const payload = await response.json() as { output_text?: string; error?: { message?: string } };
  if (!response.ok) throw new Error(payload.error?.message || "AI 服务暂时不可用");
  if (!payload.output_text) throw new Error("AI 没有返回可解析结果");
  return JSON.parse(payload.output_text) as Record<string, unknown>;
}

export function isoAt(base: string, deltaMinutes: number) {
  const date = new Date(base);
  date.setMinutes(date.getMinutes() + deltaMinutes);
  return date.toISOString();
}
