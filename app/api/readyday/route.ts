import { env } from "cloudflare:workers";

type Row = Record<string, string | number | null>;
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
];

async function ensureSchema(){ await env.DB.batch(schema.map(sql=>env.DB.prepare(sql))); }
function currentUser(request:Request){ return { id:request.headers.get("oai-authenticated-user-id")||"readyday-demo-user", email:request.headers.get("oai-authenticated-user-email")||"demo@readyday.local", name:"杨好" }; }
async function all(sql:string,...bindings:unknown[]){ return (await env.DB.prepare(sql).bind(...bindings).all<Row>()).results; }
async function audit(userId:string,interviewId:string|null,action:string,payload:unknown){ await env.DB.prepare("INSERT INTO audit_logs VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),userId,interviewId,action,JSON.stringify(payload),Date.now()).run(); }

async function seed(request:Request){
  const user=currentUser(request); await env.DB.prepare("INSERT OR IGNORE INTO users VALUES (?,?,?,?)").bind(user.id,user.email,user.name,Date.now()).run();
  const count=await env.DB.prepare("SELECT COUNT(*) count FROM interviews WHERE user_id=?").bind(user.id).first<{count:number}>(); if((count?.count||0)>0)return user;
  const id=crypto.randomUUID(),now=Date.now();
  const sample={company:"星河科技",role:"AI 产品设计实习生",startsAt:"2026-09-12T14:00:00+08:00",endsAt:"2026-09-12T15:00:00+08:00",arrivalAt:"2026-09-12T13:45:00+08:00",timezone:"Asia/Shanghai",mode:"offline",location:"上海市徐汇区漕溪北路 88 号",meetingUrl:""};
  await env.DB.batch([
    env.DB.prepare("INSERT INTO interviews VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,user.id,sample.company,sample.role,sample.startsAt,sample.endsAt,sample.arrivalAt,sample.timezone,sample.mode,sample.location,sample.meetingUrl,"planned",1,now,now),
    env.DB.prepare("INSERT INTO interview_versions VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),id,1,JSON.stringify(sample),"initial_confirmation",now),
    env.DB.prepare("INSERT INTO plan_versions VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),id,1,1,"active",now),
  ]);
  const tasks=[["portfolio","确认作品集与简历版本","2026-09-10T20:00:00+08:00","completed"],["route","规划路线与出发缓冲","2026-09-11T18:00:00+08:00","pending"],["documents","准备身份证和笔记本","2026-09-11T22:00:00+08:00","pending"],["arrival","提前到达并签到",sample.arrivalAt,"pending"]];
  await env.DB.batch(tasks.map((t,i)=>env.DB.prepare("INSERT INTO tasks VALUES (?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),id,1,t[0],t[1],t[2],t[3],null,i)));
  await env.DB.batch([["in_app","2026-09-11T20:00:00+08:00","planned","准备证件"],["email","2026-09-12T12:45:00+08:00","planned","出发前 60 分钟"],["ics",sample.startsAt,"ready","日历文件可下载"]].map(r=>env.DB.prepare("INSERT INTO reminders VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),id,...r)));
  return user;
}

async function state(request:Request){
  await ensureSchema(); const user=await seed(request); const interviews=await all("SELECT * FROM interviews WHERE user_id=? ORDER BY updated_at DESC",user.id); const ids=interviews.map((i:Row)=>String(i.id)); const marks=ids.map(()=>"?").join(",")||"''";
  return {user,interviews,tasks:ids.length?await all(`SELECT * FROM tasks WHERE interview_id IN (${marks}) ORDER BY order_index`,...ids):[],reminders:ids.length?await all(`SELECT * FROM reminders WHERE interview_id IN (${marks})`,...ids):[],memories:await all("SELECT * FROM memories WHERE user_id=? ORDER BY created_at DESC",user.id),reflections:ids.length?await all(`SELECT * FROM reflections WHERE interview_id IN (${marks})`,...ids):[]};
}

function parseSource(source:string){
  const clean=source.replace(/\s+/g," ").trim(); const company=clean.match(/([\u4e00-\u9fa5A-Za-z0-9]{2,18}(?:科技|智能|制造|集团|公司))/)?.[1]||"星河科技"; const role=clean.match(/((?:AI|产品|交互|用户体验|UX|UI)[^，。；\n]{0,14}(?:实习生|设计师|经理))/i)?.[1]||"AI 产品设计实习生"; const tm=clean.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日[^\d]{0,10}(\d{1,2}):(\d{2})/); const mo=Number(tm?.[1]||9),d=Number(tm?.[2]||12),h=Number(tm?.[3]||14),m=Number(tm?.[4]||0),pad=(n:number)=>String(n).padStart(2,"0"); const mode=/线上|腾讯会议|飞书会议|zoom|meeting/i.test(clean)?"online":"offline"; const startsAt=`2026-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(m)}:00+08:00`; return {company,role,startsAt,endsAt:`2026-${pad(mo)}-${pad(d)}T${pad(h+1)}:${pad(m)}:00+08:00`,arrivalAt:`2026-${pad(mo)}-${pad(d)}T${pad(Math.max(0,h-1))}:45:00+08:00`,timezone:"Asia/Shanghai",mode,location:mode==="offline"?(clean.match(/(?:地点|地址)[：:]?\s*([^，。；\n]{4,40})/)?.[1]||"上海市徐汇区漕溪北路 88 号"):"",meetingUrl:mode==="online"?(clean.match(/https?:\/\/[^\s，。]+/)?.[0]||"https://meeting.example/readyday"):"",source:clean};
}

export async function GET(request:Request){ try{return Response.json(await state(request));}catch(e){return Response.json({error:e instanceof Error?e.message:"加载失败"},{status:500});} }

export async function POST(request:Request){
  try{
    await ensureSchema(); const user=await seed(request); const body=await request.json() as Record<string,any>; const action=String(body.action||"");
    if(action==="parse"){
      if(String(body.sourceText||"").includes("模拟失败"))return Response.json({error:"模型响应超时",recoverable:true},{status:503});
      const p=parseSource(String(body.sourceText||"")),id=crypto.randomUUID(),now=Date.now(); await env.DB.batch([
        env.DB.prepare("INSERT INTO interviews VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,user.id,p.company,p.role,p.startsAt,p.endsAt,p.arrivalAt,p.timezone,p.mode,p.location,p.meetingUrl,"needs_review",1,now,now),
        env.DB.prepare("INSERT INTO interview_versions VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),id,1,JSON.stringify(p),"ai_parse_draft",now),
        env.DB.prepare("INSERT INTO source_documents VALUES (?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),user.id,id,"粘贴的面试通知","text/plain",null,p.source,"parsed",now),
      ]); await audit(user.id,id,"parse_completed",p); return Response.json({interviewId:id,parsed:p,state:await state(request)});
    }
    const id=String(body.interviewId||"");
    if(action==="confirm"){
      const i=body.interview,now=Date.now(); await env.DB.prepare("UPDATE interviews SET company=?,role=?,starts_at=?,ends_at=?,arrival_at=?,timezone=?,mode=?,location=?,meeting_url=?,status='draft_plan',updated_at=? WHERE id=? AND user_id=?").bind(i.company,i.role,i.starts_at,i.ends_at,i.arrival_at,i.timezone||"Asia/Shanghai",i.mode,i.location||"",i.meeting_url||"",now,id,user.id).run();
      const existing=await env.DB.prepare("SELECT COUNT(*) count FROM tasks WHERE interview_id=?").bind(id).first<{count:number}>(); if(!(existing?.count||0)){ await env.DB.prepare("INSERT INTO plan_versions VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),id,1,1,"draft",now).run(); const rows=i.mode==="online"?[["link","确认会议链接","2026-09-11T20:00:00+08:00"],["device","测试摄像头、麦克风和网络","2026-09-11T21:00:00+08:00"],["materials","确认简历与作品集版本","2026-09-11T22:00:00+08:00"],["join","提前进入会议","2026-09-12T13:50:00+08:00"]]:[["materials","确认简历与作品集版本","2026-09-10T20:00:00+08:00"],["route","规划路线与出发缓冲","2026-09-11T18:00:00+08:00"],["documents","准备身份证和笔记本","2026-09-11T22:00:00+08:00"],["arrival","提前到达并签到",i.arrival_at]]; await env.DB.batch(rows.map((r,idx)=>env.DB.prepare("INSERT INTO tasks VALUES (?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),id,1,r[0],r[1],r[2],"pending",null,idx))); } await audit(user.id,id,"information_confirmed",i);
    }else if(action==="enablePlan"){
      await env.DB.batch([env.DB.prepare("UPDATE interviews SET status='planned',updated_at=? WHERE id=? AND user_id=?").bind(Date.now(),id,user.id),env.DB.prepare("UPDATE plan_versions SET status='active' WHERE interview_id=?").bind(id),env.DB.prepare("DELETE FROM reminders WHERE interview_id=?").bind(id)]); const channels=Array.isArray(body.channels)?body.channels:["in_app"]; await env.DB.batch(channels.map((c:string)=>env.DB.prepare("INSERT INTO reminders VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),id,c,"2026-09-12T12:45:00+08:00",c==="ics"?"ready":"planned",c==="email"?"出发前 60 分钟":c==="ics"?"日历文件可下载":"准备证件"))); await audit(user.id,id,"plan_enabled",channels);
    }else if(action==="toggleTask") await env.DB.prepare("UPDATE tasks SET status=CASE WHEN status='completed' THEN 'pending' ELSE 'completed' END WHERE id=? AND interview_id=?").bind(String(body.taskId),id).run();
    else if(action==="applyChange"){
      const cur=await env.DB.prepare("SELECT * FROM interviews WHERE id=? AND user_id=?").bind(id,user.id).first<Row>(); if(!cur)throw new Error("面试不存在"); const version=Number(cur.current_version)+1,now=Date.now(),change=body.change; await env.DB.batch([env.DB.prepare("INSERT INTO interview_versions VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),id,version,JSON.stringify({...cur,...change}),"user_confirmed_change",now),env.DB.prepare("UPDATE interviews SET starts_at=?,ends_at=?,arrival_at=?,mode=?,location=?,meeting_url=?,current_version=?,updated_at=? WHERE id=?").bind(change.starts_at,change.ends_at,change.arrival_at||cur.arrival_at,change.mode,change.location||"",change.meeting_url||"",version,now,id),env.DB.prepare("INSERT INTO plan_versions VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),id,version,version,"active",now),env.DB.prepare("UPDATE tasks SET due_at=datetime(due_at,'+2 hours') WHERE interview_id=? AND status!='completed'").bind(id),env.DB.prepare("UPDATE reminders SET scheduled_at=datetime(scheduled_at,'+2 hours') WHERE interview_id=?").bind(id)]); await audit(user.id,id,"change_applied",change);
    }else if(action==="completeInterview") await env.DB.prepare("UPDATE interviews SET status='completed',updated_at=? WHERE id=? AND user_id=?").bind(Date.now(),id,user.id).run();
    else if(action==="saveReflection"){ const notes=String(body.notes||""); await env.DB.prepare("DELETE FROM reflections WHERE interview_id=?").bind(id).run(); await env.DB.prepare("INSERT INTO reflections VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),id,notes,"面试重点已整理","补充作品集中失败恢复的设计过程",Date.now()).run(); }
    else if(action==="saveMemories"){ const items=Array.isArray(body.items)?body.items:[]; if(items.length)await env.DB.batch(items.map((m:{type:string,value:string})=>env.DB.prepare("INSERT INTO memories VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),user.id,m.type,m.value,1,Date.now()))); }
    else if(action==="reset"){ const owned=(await all("SELECT id FROM interviews WHERE user_id=?",user.id)).map((x:Row)=>String(x.id)); for(const oid of owned)await env.DB.batch(["interview_versions","source_documents","plan_versions","tasks","reminders","reflections"].map(t=>env.DB.prepare(`DELETE FROM ${t} WHERE interview_id=?`).bind(oid))); await env.DB.batch([env.DB.prepare("DELETE FROM interviews WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM memories WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM audit_logs WHERE user_id=?").bind(user.id)]); await seed(request); }
    return Response.json({state:await state(request)});
  }catch(e){ return Response.json({error:e instanceof Error?e.message:"操作失败"},{status:500}); }
}
