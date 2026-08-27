import { env } from "cloudflare:workers";
import { ensureUser, Row } from "../../lib/readyday-server";

export async function GET(request: Request) {
  try {
    const user = await ensureUser(request);
    const sourceId = new URL(request.url).searchParams.get("sourceId") || "";
    const source = await env.DB.prepare("SELECT * FROM source_documents WHERE id=? AND user_id=?")
      .bind(sourceId, user.id).first<Row>();
    if (!source) return Response.json({ error: "来源文件不存在" }, { status: 404 });
    if (!source.r2_key) {
      return new Response(String(source.source_text || ""), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "private, no-store" } });
    }
    const object = await env.UPLOADS.get(String(source.r2_key));
    if (!object) return Response.json({ error: "来源文件已删除" }, { status: 404 });
    return new Response(object.body, {
      headers: {
        "content-type": String(source.content_type || "application/octet-stream"),
        "content-disposition": `inline; filename="${encodeURIComponent(String(source.filename || "source"))}"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "读取来源失败" }, { status: 500 });
  }
}
