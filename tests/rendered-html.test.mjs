import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

test("build contains the ReadyDay product shell", async()=>{
  const [page,layout]=await Promise.all([readFile(new URL("../app/page.tsx",import.meta.url),"utf8"),readFile(new URL("../app/layout.tsx",import.meta.url),"utf8")]);
  await access(new URL("../dist/server/index.js",import.meta.url));
  assert.match(page,/ReadyDayApp/); assert.match(layout,/ReadyDay｜校招面试任务 AI Agent/); assert.doesNotMatch(page+layout,/codex-preview|Your site is taking shape/);
});

test("contains long imported text inside the mobile canvas",async()=>{
  const css=await readFile(new URL("../app/globals.css",import.meta.url),"utf8");
  assert.match(css,/\.app-scroll>\*\{min-width:0;max-width:100%\}/);
  assert.match(css,/\.source-copy\{position:relative;z-index:0;display:block;width:100%;max-width:100%;overflow-wrap:anywhere;word-break:break-word\}/);
  assert.match(css,/h1,h2,h3,p,b,small,span,li,label,button \{ overflow-wrap:anywhere; \}/);
});

test("includes real input, editable tasks, reminders and versioned backend actions",async()=>{
  const [client,api,server,upload,calendar,schema]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/api/upload/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/api/calendar/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../db/schema.ts",import.meta.url),"utf8"),
  ]);
  for(const action of ["parse","confirm","updateJD","updateTask","createTask","deleteTask","enablePlan","pauseReminders","resumeReminders","applyChange","completeInterview","saveReflection","saveMemories","deleteSource","deleteInterview","discardInterview"])assert.match(api,new RegExp(action));
  for(const view of ["导入面试通知","核对面试信息","确认变更与新计划","面试复盘","提交体验反馈"])assert.match(client,new RegExp(view));
  assert.match(api,/input_image/); assert.match(api,/input_file/); assert.match(server,/DASHSCOPE_API_KEY/); assert.match(server,/qwen-vl-plus/); assert.match(server,/qwen-long/); assert.doesNotMatch(api,/星河科技/);
  assert.match(upload,/source_documents/); assert.match(upload,/UPLOADS\.put/); assert.match(calendar,/BEGIN:VCALENDAR/); assert.match(calendar,/VALARM/);
  assert.match(schema,/interviewVersions/); assert.match(schema,/planVersions/); assert.match(schema,/auditLogs/);
});

test("pauses and resumes one interview without deleting tasks or changing ICS",async()=>{
  const [client,api,css]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/globals.css",import.meta.url),"utf8"),
  ]);
  assert.match(client,/暂停这场面试的提醒/);
  assert.match(client,/恢复这场面试的提醒/);
  assert.match(client,/系统日历需单独管理/);
  assert.match(client,/已添加到手机日历的事件不受本次操作影响/);
  assert.doesNotMatch(client,/系统日历提醒不会被远程关闭/);
  assert.match(client,/打开系统日历/);
  assert.match(client,/重新下载 ICS/);
  assert.match(client,/window\.location\.href = "calshow:"/);
  assert.match(client,/window\.location\.href = "ical:\/\/"/);
  assert.match(client,/intent:\/\/com\.android\.calendar\/time/);
  assert.match(client,/calendar\.google\.com\/calendar\/u\/0\/r/);
  assert.match(client,/无法自动定位到导入后的具体记录/);
  assert.match(client,/active\.status === "planned" && <div className="calendar-management"/);
  assert.match(client,/当前浏览器可能拦截外部应用/);
  assert.match(client,/任务、计划和面试记录不会删除/);
  assert.match(client,/interview-reminder-row/);
  assert.match(client,/提醒已暂停/);
  assert.match(client,/未开启提醒/);
  assert.match(client,/resumeReminders\(item\.id\)/);
  assert.match(api,/action === "pauseReminders"/);
  assert.match(api,/channel!='ics' AND status IN \('planned','due'\)/);
  assert.match(api,/UPDATE reminders SET status='paused'/);
  assert.match(api,/action === "resumeReminders"/);
  assert.match(api,/CASE WHEN scheduled_at<=\? THEN 'due' ELSE 'planned'/);
  assert.match(api,/remindersWerePaused \? "paused" : "planned"/);
  assert.match(css,/\.rd-sheet-backdrop\{position:absolute;inset:0;z-index:40/);
  assert.match(css,/\.interview-reminder-row\{/);
  assert.match(css,/\.compact-control\.resume\{/);
  assert.match(css,/\.compact-control\{position:relative;flex:none;min-width:auto;min-height:44px;padding:0 4px;border:0;background:transparent/);
  assert.match(css,/\.calendar-management-actions button\{min-height:44px/);
});

test("analyzes an optional JD and maps explicit requirements into plan tasks",async()=>{
  const [client,api,server,schema,migration]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
    readFile(new URL("../db/schema.ts",import.meta.url),"utf8"),
    readFile(new URL("../drizzle/0004_black_amphibian.sql",import.meta.url),"utf8"),
  ]);
  assert.match(client,/岗位 JD（可选）/); assert.match(client,/maxLength=\{12000\}/); assert.match(client,/JD 匹配依据/);
  assert.match(api,/readyday_job_description_analysis/); assert.match(api,/只提取原文明确写出的职责/); assert.match(api,/job_description_analysis/);
  assert.match(api,/normalizedSource\.includes\(evidence\)/); assert.match(api,/guaranteedJDTasks/);
  assert.match(api,/至少生成一项针对 JD 要求的案例\/材料任务/); assert.match(api,/jdAnalyzed/); assert.match(api,/jobDescriptions:/);
  assert.match(api,/"job_descriptions"/); assert.match(api,/"job_description_versions"/);
  assert.match(server,/CREATE TABLE IF NOT EXISTS job_descriptions/); assert.match(schema,/jobDescriptions/); assert.match(migration,/CREATE TABLE `job_descriptions`/);
});

test("shows a dedicated JD evidence review before the generated plan",async()=>{
  const client=await readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8");
  assert.match(client,/"jd-review"/);
  assert.match(client,/核对 JD 解析/);
  assert.match(client,/AI 提取的要求与证据/);
  assert.match(client,/查看 JD 解析与原文证据/);
  assert.match(client,/解析结果的使用边界/);
});

test("detects schedule conflicts and requires impact acknowledgement",async()=>{
  const client=await readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8");
  const api=await readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8");
  assert.match(client,/发现时间冲突/);
  assert.match(client,/变更影响摘要/);
  assert.match(client,/待办截止时间重算/);
  assert.match(client,/时间冲突必须人工确认/);
  assert.match(api,/findScheduleConflicts/);
  assert.match(api,/impactSummary/);
  assert.match(api,/预览中存在时间冲突，请人工确认后再应用/);
});

test("binds every plan version to its JD snapshot and isolates upload purposes",async()=>{
  const [client,api,server,upload,schema,migration]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/api/upload/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../db/schema.ts",import.meta.url),"utf8"),
    readFile(new URL("../drizzle/0005_lame_bill_hollister.sql",import.meta.url),"utf8"),
  ]);
  assert.match(server,/CREATE TABLE IF NOT EXISTS job_description_versions/);
  assert.match(schema,/jobDescriptionVersions/); assert.match(migration,/CREATE TABLE `job_description_versions`/);
  assert.match(api,/SELECT \* FROM job_description_versions WHERE interview_id=\? AND version=\?/);
  assert.match(api,/targetJD[\s\S]*?DELETE FROM job_descriptions WHERE interview_id=\?/);
  assert.match(api,/jobDescriptionVersions:/);
  assert.match(upload,/form\.get\("purpose"\)/); assert.match(upload,/岗位 JD PDF 最多支持 30 页/);
  assert.match(client,/form\.append\("purpose", "interview_notice"\)/);
  assert.match(client,/form\.append\("purpose", "job_description"\)/);
  assert.match(client,/item\.purpose !== "job_description"/);
});

test("lets existing interviews update JD safely and delete the full record",async()=>{
  const [client,api]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
  ]);
  assert.match(client,/补充 JD 并生成新版/); assert.match(client,/更新 JD 并生成新版/); assert.match(client,/删除整场面试/);
  assert.match(client,/当前计划保留在历史中/); assert.match(client,/面试信息、JD、任务、提醒、历史版本和来源文件都会永久删除/);
  assert.match(api,/action === "updateJD"/); assert.match(api,/status='draft_plan',current_version=\?/); assert.match(api,/"jd_updated"/);
  assert.match(api,/UPDATE plan_versions SET status='history'/); assert.match(api,/UPDATE reminders SET status='cancelled'/);
  assert.match(api,/action === "deleteInterview"/); assert.match(api,/"job_descriptions"/); assert.match(api,/DELETE FROM interviews WHERE id=\? AND user_id=\?/);
});

test("accepts JD screenshots, PDFs and text files for real AI parsing",async()=>{
  const [client,api]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
  ]);
  assert.match(client,/const uploadJD = async/); assert.match(client,/选择 JD 截图、PDF 或 TXT/); assert.match(client,/无需手工转录/);
  assert.match(client,/jobDescriptionDocumentId/); assert.match(client,/AI 解析并生成新版计划/);
  assert.match(api,/readyday_job_description_file_analysis/); assert.match(api,/input_image/); assert.match(api,/input_file/);
  assert.match(api,/先把截图或 PDF 中可辨认的岗位正文完整整理到 source_text/);
  assert.match(api,/status='jd_parsed'/); assert.match(api,/JD 文件不存在或已失效/);
});

test("normalizes long JD analyses instead of rejecting more than ten findings",async()=>{
  const api=await readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8");
  const schemaBlock=api.slice(api.indexOf("const jdSchema"),api.indexOf("function normalizeIso"));
  assert.doesNotMatch(schemaBlock,/maxItems/);
  assert.match(api,/groundedRequirements[\s\S]*?\.slice\(0, 10\)/);
  assert.match(api,/按与面试准备的相关性排序/);
});

test("updates the interview-day countdown every second without polling the backend every second",async()=>{
  const client=await readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8");
  assert.match(client,/setInterval\(\(\) => setNow\(Date\.now\(\)\), 1000\)/);
  assert.match(client,/setInterval\(\(\) => load\(sessionId\)\.catch\(\(\) => \{\}\), 60000\)/);
  assert.doesNotMatch(client,/setInterval\([^;]*load\(sessionId\)[^;]*1000\)/);
  assert.match(client,/seconds % 60/);
});

test("every product Button has an explicit action",async()=>{
  const client=await readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8");
  const buttons=[...client.matchAll(/<Button\b([^>]*)>/g)];
  assert.ok(buttons.length>20);
  for(const match of buttons)assert.match(match[1],/onClick=/,`Button is missing onClick: ${match[0]}`);
});

test("blocks incomplete records and preserves interview-local time zones",async()=>{
  const [client,api]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
  ]);
  assert.match(client,/timeZoneOffset/);
  assert.match(client,/onInput=.*fromInputTime\(event\.currentTarget\.value, timezone\)/);
  assert.match(client,/面试时区/);
  assert.match(client,/disabled=\{busy \|\| reviewMissing\.length > 0 \|\| \(reviewConflicts\.length > 0 && !conflictsAcknowledged\)\}/);
  assert.match(api,/const missing = requiredFields\(item\)/);
  assert.match(api,/validTimeZone/);
  assert.match(api,/safeMeetingURL/);
  assert.match(api,/parsed\.starts_at = normalizeOptionalIso/);
  assert.doesNotMatch(api,/Date\.now\(\) \+ 24 \* 60 \* 60 \* 1000/);
});

test("restores review metadata and keeps immutable plan versions",async()=>{
  const [client,api,source]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/api/source/route.ts",import.meta.url),"utf8"),
  ]);
  assert.match(api,/reviewSnapshots/);
  assert.match(api,/tasks\.plan_version=interviews\.current_version/);
  assert.match(api,/action === "restoreVersion"/);
  assert.match(api,/generatePlan\(nextInterview as Row, userId\)/);
  assert.doesNotMatch(api,/UPDATE tasks SET due_at=/);
  assert.match(client,/恢复为新草稿/);
  assert.match(client,/打开原文件对照/);
  assert.match(source,/cache-control.*private, no-store/s);
});

test("closes terminal states and requires a confirmed change preview",async()=>{
  const [client,api]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
  ]);
  assert.match(api,/action === "previewChange"/);
  assert.match(api,/请先预览并确认新的准备任务/);
  assert.match(api,/只有准备中的面试可以修改准备进度/);
  assert.match(api,/请先完成面试，再记录复盘/);
  assert.match(api,/已完成或归档的面试只能查看历史，不能恢复/);
  assert.match(client,/确认以上任务与提醒并应用/);
  assert.match(client,/active\.status === "planned"/);
  assert.match(client,/上一轮记录仍可回溯/);
});

test("keeps cross-interview work isolated and shows global priority",async()=>{
  const client=await readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8");
  assert.match(client,/const actionKey =/);
  assert.match(client,/item\.status === "completed".*return \[0,/);
  assert.match(client,/item\.status === "planned".*return \[2,/);
  assert.match(client,/return \[3, -Number\(item\.updated_at/);
  assert.match(client,/item\.status === "pending".*status === "planned"/);
  assert.match(client,/setNotes\(String\(data\?\.reflections\.find/);
  assert.match(client,/data\?\.dayChecks\?\.\[active\.id\]/);
  assert.match(client,/act\("setDayCheck"/);
  assert.match(client,/setChannels\(savedChannels\.length/);
  assert.match(client,/setMemoryChoices\(\{ reminder_offset: true, route_buffer: true \}\)/);
});

test("validates AI structures, version task history and upload cleanup",async()=>{
  const [client,api,server]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
  ]);
  assert.match(server,/validateJSONSchema/);
  assert.match(server,/上一次输出未通过结构校验/);
  assert.match(api,/taskVersions/);
  assert.match(client,/versionTasks/);
  assert.match(client,/deleteSourceById\(previousId\)/);
  assert.match(client,/setHistoryGlobal\(true\)/);
});

test("persists time zones, binds change previews and keeps GET state read-only",async()=>{
  const api=await readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8");
  assert.match(api,/UPDATE interviews SET starts_at=\?,ends_at=\?,arrival_at=\?,timezone=\?/);
  assert.match(api,/change_preview_created/);
  assert.match(api,/previewId/);
  assert.match(api,/storedPreview\.tasks/);
  assert.doesNotMatch(api,/Array\.isArray\(body\.tasks\)/);
  assert.doesNotMatch(api,/UPDATE reminders SET status='due'/);
  assert.match(api,/CASE WHEN reminders\.status='planned'.*THEN 'due'/s);
});

test("handles provider failures and cleans up temporary files",async()=>{
  const [client,server,upload]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/api/upload/route.ts",import.meta.url),"utf8"),
  ]);
  assert.equal((server.match(/catch \(error\)/g)||[]).length>=2,true);
  assert.match(server,/DELETE/);
  assert.match(server,/deleteBailianFile/);
  assert.match(server,/finally \{\s*if \(fileId\)/s);
  assert.match(upload,/await env\.UPLOADS\.delete\(key\)/);
  assert.match(client,/deleteSourceById\(json\.documentId\)/);
  assert.match(client,/throw reason/);
});

test("preserves failed sources and allows abandoned drafts to be discarded",async()=>{
  const [client,api]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
  ]);
  assert.match(api,/status='parse_failed'/);
  assert.match(api,/action === "discardInterview"/);
  assert.match(api,/只有尚未启用的记录可以放弃/);
  assert.match(client,/恢复未完成的解析/);
  assert.match(client,/使用此来源重试/);
  assert.match(client,/放弃这条记录/);
});

test("closes reminder lifecycle and derives the calendar alarm",async()=>{
  const [client,api,calendar]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/api/calendar/route.ts",import.meta.url),"utf8"),
  ]);
  assert.match(api,/UPDATE reminders SET status='cancelled'/);
  assert.match(api,/WHEN channel='ics' THEN 'ready'/);
  assert.match(api,/interviews\.status='planned' THEN 'due'/);
  assert.match(client,/activeReminders/);
  assert.match(client,/历史提醒已自动结束/);
  assert.match(calendar,/TRIGGER:-PT\$\{reminderOffset\}M/);
  assert.doesNotMatch(calendar,/TRIGGER:-PT60M/);
});

test("backfills legacy versions and preserves entry navigation",async()=>{
  const [client,server]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
  ]);
  assert.match(server,/legacy_backfill/);
  assert.match(server,/json_object/);
  assert.match(client,/const openInterview = \(item: Item\) => \{\s*setHistory/s);
  assert.match(client,/title=\{active\.company \|\| "待确认公司"\} back=\{back\}/);
  assert.match(client,/active\.status === "completed" \? "复盘本轮，或直接进入下一轮" : pendingTask/);
});

test("keeps plan confirmation atomic and blocks empty plans",async()=>{
  const [client,api]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
  ]);
  const confirmStart=api.indexOf('if (action === "confirm")');
  const confirmEnd=api.indexOf('if (action === "updateTask")');
  const confirmBlock=api.slice(confirmStart,confirmEnd);
  assert.ok(confirmBlock.indexOf("await generatePlan")<confirmBlock.indexOf("UPDATE interviews SET"));
  assert.match(confirmBlock,/\.\.\.tasks\.map/);
  assert.match(api,/SELECT COUNT\(\*\) count FROM tasks WHERE interview_id=\? AND plan_version=\? AND status!='cancelled'/);
  assert.match(api,/请至少保留一项准备任务后再启用计划/);
  assert.match(client,/至少保留 1 项任务/);
});

test("normalizes terminal navigation and disambiguates record lists",async()=>{
  const client=await readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8");
  assert.match(client,/completeInterview[\s\S]*?setHistory\(\["detail"\]\); setView\("reflection"\)/);
  assert.match(client,/restoreVersion[\s\S]*?setHistory\(\["interviews"\]\); setView\("plan"\)/);
  assert.match(client,/interview\?\.role \|\| "待确认岗位"/);
  assert.match(client,/interview \? `\$\{interview\.company/);
});

test("explains unavailable actions and never renders inert task buttons",async()=>{
  const client=await readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8");
  assert.match(client,/disabledReason/);
  assert.match(client,/修改任一信息后，才会生成新的任务和提醒预览/);
  assert.match(client,/当前是计划草稿：任务可编辑，但任务勾选会在计划启用后开放/);
  assert.match(client,/onClick \? <button className=\{`check/);
  assert.doesNotMatch(client,/disabled=\{!onClick\}/);
  assert.match(client,/aria-label=\{task\.status === "completed"/);
});

test("keeps the bottom navigation outside the independent scroll region",async()=>{
  const [client,css]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/globals.css",import.meta.url),"utf8"),
  ]);
  assert.match(client,/className="app-phone"><div className="app-scroll"/);
  assert.match(client,/<\/div>\{bottomActive && <Bottom active=\{bottomActive\}/);
  assert.match(css,/\.app-phone\{[^}]*overflow:hidden[^}]*display:flex[^}]*flex-direction:column/);
  assert.match(css,/\.app-scroll\{[^}]*overflow-y:auto/);
  assert.match(css,/\.rd-bottom\{position:relative/);
  assert.doesNotMatch(css,/\.rd-bottom\{position:absolute/);
});

test("keeps cover copy readable across dark and light surfaces",async()=>{
  const css=await readFile(new URL("../app/globals.css",import.meta.url),"utf8");
  assert.match(css,/\.landing\{[^}]*background:#10231a[^}]*color:white/);
  assert.match(css,/\.landing h1\{color:#fff/);
  assert.match(css,/\.landing-points \.rd-card\{[^}]*color:var\(--ink\)/);
  assert.match(css,/\.landing-points b\{color:var\(--green-dark\)/);
});

test("allows guests to enter without ChatGPT authentication",async()=>{
  const [client,server]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
  ]);
  assert.match(client,/直接进入 ReadyDay/);
  assert.match(client,/无需登录；建议进入后立即设置恢复码/);
  assert.doesNotMatch(client,/signin-with-chatgpt/);
  assert.doesNotMatch(client,/使用 ChatGPT 登录/);
  assert.doesNotMatch(server,/请先登录 ChatGPT/);
  assert.match(server,/platformId \|\| `readyday-\$\{session/);
});

test("binds phone accounts with expiring OTPs, hashed sessions and guest-data migration",async()=>{
  const [client,auth,phoneApi,server,schema]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/phone-auth.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/api/phone-auth/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
    readFile(new URL("../db/schema.ts",import.meta.url),"utf8"),
  ]);
  assert.match(client,/绑定或恢复手机号/);
  assert.match(client,/验证并合并当前数据/);
  assert.match(auth,/HMAC/);
  assert.match(auth,/HttpOnly; Secure; SameSite=Lax/);
  assert.match(phoneApi,/now \+ 5 \* 60_000/);
  assert.match(phoneApi,/attempts\) >= 5/);
  assert.match(phoneApi,/UPDATE interviews SET user_id=\?/);
  assert.match(phoneApi,/UPDATE source_documents SET user_id=\?/);
  assert.match(phoneApi,/UPDATE memories SET user_id=\?/);
  assert.match(phoneApi,/UPDATE feedback SET user_id=\?/);
  assert.match(server,/phoneSessionUser/);
  assert.match(schema,/phoneIdentities/);
  assert.match(schema,/authSessions/);
  assert.doesNotMatch(phoneApi,/123456/);
});

test("collects privacy-scoped product feedback with validation and deletion",async()=>{
  const [client,api,server,schema]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
    readFile(new URL("../db/schema.ts",import.meta.url),"utf8"),
  ]);
  assert.match(client,/提交体验反馈/);
  assert.match(client,/不会附带面试通知、JD 原文或上传文件/);
  assert.match(api,/action === "submitFeedback"/);
  assert.match(api,/message\.length < 5 \|\| message\.length > 1000/);
  assert.match(api,/DELETE FROM feedback WHERE user_id=\?/);
  assert.match(server,/CREATE TABLE IF NOT EXISTS feedback/);
  assert.match(schema,/export const feedback/);
});

test("supports recovery-code accounts without requiring phone SMS",async()=>{
  const [client,recovery,auth,server,schema,migration]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/recovery/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/phone-auth.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
    readFile(new URL("../db/schema.ts",import.meta.url),"utf8"),
    readFile(new URL("../drizzle/0007_romantic_doctor_faustus.sql",import.meta.url),"utf8"),
  ]);
  assert.match(client,/恢复码与跨设备同步/); assert.match(client,/XXXX-XXXX-XXXX-XXXX-XXXX/);
  assert.match(client,/为了保护账号，ReadyDay 之后不会再次显示完整恢复码/);
  assert.match(recovery,/randomRecoveryCode/); assert.match(recovery,/secureHash\(`recovery:/);
  assert.match(recovery,/recovery_attempt_failed/); assert.match(recovery,/UPDATE interviews SET user_id=/);
  assert.match(auth,/readyday_account_session/); assert.match(auth,/HttpOnly; Secure; SameSite=Lax/);
  assert.match(server,/CREATE TABLE IF NOT EXISTS recovery_identities/);
  assert.match(schema,/recoveryIdentities/); assert.match(migration,/CREATE TABLE `recovery_identities`/);
});

test("enforces public-beta AI quotas and exposes remaining usage",async()=>{
  const [client,server,schema,migration]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
    readFile(new URL("../db/schema.ts",import.meta.url),"utf8"),
    readFile(new URL("../drizzle/0007_romantic_doctor_faustus.sql",import.meta.url),"utf8"),
  ]);
  assert.match(client,/今日 AI 额度剩余/); assert.match(client,/手工录入不消耗额度/);
  assert.match(server,/const userLimit = identity \? 12 : 6/); assert.match(server,/globalUsed/);
  assert.match(server,/status='running'/); assert.match(server,/UPDATE ai_usage SET status='failed'/);
  assert.match(schema,/aiUsage/); assert.match(migration,/CREATE TABLE `ai_usage`/);
});

test("requires explicit data-processing consent and exports user-owned data",async()=>{
  const [client,api,server,upload,exportApi]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/api/upload/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/api/export/route.ts",import.meta.url),"utf8"),
  ]);
  assert.match(client,/我已阅读并同意数据处理说明/); assert.match(client,/阿里云百炼/);
  assert.match(client,/act\("acceptPrivacy"/); assert.match(api,/privacy_consent_accepted/);
  assert.match(server,/requirePrivacyConsent/); assert.match(upload,/requirePrivacyConsent/);
  assert.match(upload,/30 \* 1024 \* 1024/); assert.match(upload,/最多 10 个文件或 30MB/);
  assert.match(client,/导出我的数据/); assert.match(client,/隐私与数据说明/);
  assert.match(exportApi,/WHERE user_id=\?/); assert.match(exportApi,/cache-control.*private, no-store/s);
  assert.doesNotMatch(exportApi,/phone_hash|token_hash|code_hash/);
});

test("records uploads transcribes and preserves round-scoped reflection audio",async()=>{
  const [client,api,server,upload]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/api/upload/route.ts",import.meta.url),"utf8"),
  ]);
  assert.match(client,/getUserMedia/); assert.match(client,/new MediaRecorder/); assert.match(client,/暂停/);
  assert.match(client,/accept="audio\/webm/); assert.match(client,/AI 转写到文字/); assert.match(client,/录音与本轮绑定/);
  assert.match(api,/transcribeReflectionAudio/); assert.match(api,/purpose='reflection_audio'/);
  assert.match(server,/qwen3-asr-flash/); assert.match(server,/type: "input_audio"/);
  assert.match(upload,/purpose === "reflection_audio"/); assert.match(upload,/sizeLimit = purpose === "reflection_audio" \? 10 : 12/);
  assert.match(client,/使用 AI 分析本轮复盘（可选）/); assert.match(client,/useAI: useAIReflection/);
  assert.match(client,/仅保存本轮复盘/); assert.match(client,/disabled={!data\?\.system\.aiConfigured \|\| busy}/);
  assert.match(api,/const useAI = body\.useAI === true/); assert.match(api,/useAI \? await modelJSON/);
  assert.match(api,/当前未连接复盘分析模型/); assert.match(api,/aiRequested: useAI/);
});

test("supports online details and reversible multi-round interview processes",async()=>{
  const [client,api,server,schema,migration]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/lib/readyday-server.ts",import.meta.url),"utf8"),
    readFile(new URL("../db/schema.ts",import.meta.url),"utf8"),
    readFile(new URL("../drizzle/0008_noisy_kang.sql",import.meta.url),"utf8"),
  ]);
  assert.match(client,/round-timeline/); assert.match(client,/可回溯/); assert.match(client,/推进到下一轮面试/);
  assert.match(client,/active\.status.*completed.*进入下一轮面试/s); assert.match(client,/尚未复盘也可以先创建下一轮/);
  assert.match(client,/view === "reflection" && next === "memory" && !reflection/); assert.match(client,/本轮保持已完成；可直接进入下一轮/);
  assert.equal((client.match(/act\("archiveInterview"/g)||[]).length,1); assert.match(client,/explicitlyConfirmed: true/);
  assert.match(client,/保存偏好不会归档本轮/); assert.match(client,/不保存，返回已完成详情/);
  assert.match(client,/保存长期偏好（不会归档）/);
  assert.match(api,/归档必须由用户在已完成详情页明确确认/);
  assert.match(client,/会议平台（可选）/); assert.match(client,/会议号或会议链接/); assert.match(client,/填写一个即可/); assert.match(client,/提前 10 分钟入会/);
  assert.match(api,/action === "createNextRound"/); assert.match(api,/previous_round_reflection/);
  assert.match(api,/meeting_url.*meeting_code.*meeting_access/); assert.doesNotMatch(api,/!safeMeetingURL\(item\.meeting_url\).*missing\.push\("meeting_url"\)/);
  for(const field of ["process_id","round_index","round_name","meeting_platform","meeting_code"]){ assert.match(server,new RegExp(field)); assert.match(schema,new RegExp(field.replace(/_([a-z])/g,(_,c)=>c.toUpperCase()))); assert.match(migration,new RegExp(field)); }
  assert.match(migration,/UPDATE `interviews` SET `process_id`=`id`/);
});
