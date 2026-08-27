import { all, ensureUser } from "../../lib/readyday-server";

export async function GET(request: Request) {
  try {
    const user = await ensureUser(request);
    const interviews = await all("SELECT * FROM interviews WHERE user_id=? ORDER BY created_at", user.id);
    const ids = interviews.map((item) => String(item.id));
    const marks = ids.map(() => "?").join(",") || "''";
    const data = {
      exported_at: new Date().toISOString(),
      account: { id: user.id, name: user.name },
      interviews,
      interview_versions: ids.length ? await all(`SELECT * FROM interview_versions WHERE interview_id IN (${marks}) ORDER BY interview_id,version`, ...ids) : [],
      plan_versions: ids.length ? await all(`SELECT * FROM plan_versions WHERE interview_id IN (${marks}) ORDER BY interview_id,version`, ...ids) : [],
      tasks: ids.length ? await all(`SELECT * FROM tasks WHERE interview_id IN (${marks}) ORDER BY interview_id,plan_version,order_index`, ...ids) : [],
      reminders: ids.length ? await all(`SELECT * FROM reminders WHERE interview_id IN (${marks}) ORDER BY interview_id,scheduled_at`, ...ids) : [],
      job_descriptions: ids.length ? await all(`SELECT * FROM job_descriptions WHERE interview_id IN (${marks})`, ...ids) : [],
      reflections: ids.length ? await all(`SELECT * FROM reflections WHERE interview_id IN (${marks})`, ...ids) : [],
      memories: await all("SELECT type,value,enabled,created_at FROM memories WHERE user_id=? ORDER BY created_at", user.id),
      sources: await all("SELECT id,interview_id,filename,content_type,source_text,status,created_at,purpose FROM source_documents WHERE user_id=? ORDER BY created_at", user.id),
      feedback: await all("SELECT rating,stage,message,contact,created_at FROM feedback WHERE user_id=? ORDER BY created_at", user.id),
      operation_history: await all("SELECT interview_id,action,payload,created_at FROM audit_logs WHERE user_id=? ORDER BY created_at", user.id),
    };
    return new Response(JSON.stringify(data, null, 2), { headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="readyday-data-${new Date().toISOString().slice(0, 10)}.json"`, "cache-control": "private, no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "数据导出失败" }, { status: 500 });
  }
}
