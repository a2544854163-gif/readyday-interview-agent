import { env } from "cloudflare:workers";
import { ensureUser, Row } from "../../lib/readyday-server";

function icsEscape(value: unknown) {
  return String(value || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function icsDate(value: unknown) {
  return new Date(String(value)).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export async function GET(request: Request) {
  try {
    const user = await ensureUser(request);
    const interviewId = new URL(request.url).searchParams.get("interviewId") || "";
    const interview = await env.DB.prepare("SELECT * FROM interviews WHERE id=? AND user_id=?").bind(interviewId, user.id).first<Row>();
    if (!interview) return Response.json({ error: "面试不存在" }, { status: 404 });
    const detail = interview.mode === "online" ? interview.meeting_url : interview.location;
    const calendar = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//ReadyDay//Interview Agent//ZH-CN",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      `UID:${interview.id}@readyday`,
      `DTSTAMP:${icsDate(new Date())}`,
      `DTSTART:${icsDate(interview.starts_at)}`,
      `DTEND:${icsDate(interview.ends_at)}`,
      `SUMMARY:${icsEscape(`${interview.company}｜${interview.role}面试`)}`,
      `DESCRIPTION:${icsEscape(detail)}`,
      interview.mode === "offline" ? `LOCATION:${icsEscape(interview.location)}` : `URL:${icsEscape(interview.meeting_url)}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT60M",
      "ACTION:DISPLAY",
      "DESCRIPTION:面试将在 60 分钟后开始",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ].filter(Boolean).join("\r\n");
    return new Response(calendar, {
      headers: {
        "content-type": "text/calendar; charset=utf-8",
        "content-disposition": `attachment; filename="readyday-${interview.id}.ics"`,
      },
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "生成日历失败" }, { status: 500 });
  }
}
