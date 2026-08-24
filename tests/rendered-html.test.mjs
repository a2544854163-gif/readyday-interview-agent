import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

test("build contains the ReadyDay product shell", async()=>{
  const [page,layout]=await Promise.all([readFile(new URL("../app/page.tsx",import.meta.url),"utf8"),readFile(new URL("../app/layout.tsx",import.meta.url),"utf8")]);
  await access(new URL("../dist/server/index.js",import.meta.url));
  assert.match(page,/ReadyDayApp/); assert.match(layout,/ReadyDay｜校招面试任务 AI Agent/); assert.doesNotMatch(page+layout,/codex-preview|Your site is taking shape/);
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
  for(const action of ["parse","confirm","updateTask","createTask","deleteTask","enablePlan","applyChange","completeInterview","saveReflection","saveMemories","deleteSource"])assert.match(api,new RegExp(action));
  for(const view of ["导入面试通知","核对面试信息","查看变更影响","面试复盘","记忆与隐私"])assert.match(client,new RegExp(view));
  assert.match(api,/input_image/); assert.match(api,/input_file/); assert.match(server,/DASHSCOPE_API_KEY/); assert.match(server,/qwen-vl-plus/); assert.match(server,/qwen-long/); assert.doesNotMatch(api,/星河科技/);
  assert.match(upload,/source_documents/); assert.match(upload,/UPLOADS\.put/); assert.match(calendar,/BEGIN:VCALENDAR/); assert.match(calendar,/VALARM/);
  assert.match(schema,/interviewVersions/); assert.match(schema,/planVersions/); assert.match(schema,/auditLogs/);
});

test("every product Button has an explicit action",async()=>{
  const client=await readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8");
  const buttons=[...client.matchAll(/<Button\b([^>]*)>/g)];
  assert.ok(buttons.length>20);
  for(const match of buttons)assert.match(match[1],/onClick=/,`Button is missing onClick: ${match[0]}`);
});

test("blocks incomplete records and preserves local interview time",async()=>{
  const [client,api]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
  ]);
  assert.match(client,/\+ 8 \* 3600000/);
  assert.match(client,/\$\{value\}:00\+08:00/);
  assert.match(client,/disabled=\{busy \|\| reviewMissing\.length > 0\}/);
  assert.match(api,/const missing = requiredFields\(item\)/);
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
  assert.match(api,/generatePlan\(nextInterview, user\.id\)/);
  assert.doesNotMatch(api,/UPDATE tasks SET due_at=/);
  assert.match(client,/恢复为新草稿/);
  assert.match(client,/打开原文件对照/);
  assert.match(source,/cache-control.*private, no-store/s);
});
