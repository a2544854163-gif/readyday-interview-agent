import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

test("build contains the ReadyDay product shell", async()=>{
  const [page,layout]=await Promise.all([readFile(new URL("../app/page.tsx",import.meta.url),"utf8"),readFile(new URL("../app/layout.tsx",import.meta.url),"utf8")]);
  await access(new URL("../dist/server/index.js",import.meta.url));
  assert.match(page,/ReadyDayApp/); assert.match(layout,/ReadyDay｜校招面试任务 AI Agent/); assert.doesNotMatch(page+layout,/codex-preview|Your site is taking shape/);
});

test("includes the complete task flow and backend routes",async()=>{
  const [client,api,upload,schema]=await Promise.all([
    readFile(new URL("../app/readyday-app.tsx",import.meta.url),"utf8"),
    readFile(new URL("../app/api/readyday/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../app/api/upload/route.ts",import.meta.url),"utf8"),
    readFile(new URL("../db/schema.ts",import.meta.url),"utf8"),
  ]);
  for(const action of ["parse","confirm","enablePlan","applyChange","completeInterview","saveReflection","saveMemories"])assert.match(api,new RegExp(action));
  for(const view of ["导入面试通知","核对面试信息","查看变更影响","面试复盘","记忆与隐私"])assert.match(client,new RegExp(view));
  assert.match(upload,/UPLOADS\.put/); assert.match(schema,/interviewVersions/); assert.match(schema,/planVersions/); assert.match(schema,/auditLogs/);
});
