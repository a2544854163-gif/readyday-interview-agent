"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Item = Record<string, any>;
type AppState = {
  user: Item;
  interviews: Item[];
  tasks: Item[];
  reminders: Item[];
  memories: Item[];
  reflections: Item[];
  sources: Item[];
  auditLogs: Item[];
  system: { aiConfigured: boolean; provider: string; model: string | null };
};
type View = "today" | "interviews" | "import" | "parsing" | "review" | "plan" | "actions" | "detail" | "day" | "change" | "impact" | "reflection" | "memory" | "reminders" | "privacy" | "sources" | "history" | "error";

const sample = "您好，这里是云杉智能。邀请您参加 AI 产品设计师岗位面试，时间为 2026 年 9 月 18 日 10:30，线上腾讯会议：https://meeting.example/interview 。请提前 10 分钟进入。";
const fmt = (value?: string) => value ? new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value)) : "待确认";
const inputTime = (value?: string) => value ? new Date(value).toISOString().slice(0, 16) : "";
const fromInputTime = (value: string) => new Date(value).toISOString();

function Button({ children, onClick, kind = "primary", disabled = false }: { children: React.ReactNode; onClick: () => void; kind?: "primary" | "secondary" | "ghost" | "danger"; disabled?: boolean }) {
  return <button className={`rd-button ${kind}`} onClick={onClick} disabled={disabled}>{children}</button>;
}
function Pill({ children, tone = "green" }: { children: React.ReactNode; tone?: string }) { return <span className={`rd-pill ${tone}`}>{children}</span>; }
function Card({ children, tone = "default", onClick }: { children: React.ReactNode; tone?: string; onClick?: () => void }) { return <article className={`rd-card ${tone} ${onClick ? "clickable" : ""}`} onClick={onClick}>{children}</article>; }

export function ReadyDayApp() {
  const [data, setData] = useState<AppState | null>(null);
  const [entered, setEntered] = useState(false);
  const [view, setView] = useState<View>("today");
  const [history, setHistory] = useState<View[]>([]);
  const [selected, setSelected] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [source, setSource] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [uploaded, setUploaded] = useState("");
  const [draft, setDraft] = useState<Item | null>(null);
  const [parseMeta, setParseMeta] = useState<Item | null>(null);
  const [channels, setChannels] = useState(["in_app", "ics"]);
  const [editingPlan, setEditingPlan] = useState(false);
  const [editingTask, setEditingTask] = useState<Item | null>(null);
  const [change, setChange] = useState<Item | null>(null);
  const [notes, setNotes] = useState("");
  const [recording, setRecording] = useState(false);
  const [checkDone, setCheckDone] = useState(false);
  const [now, setNow] = useState(Date.now());
  const recognitionRef = useRef<any>(null);

  const headers = useMemo(() => ({ "content-type": "application/json", "x-readyday-session": sessionId }), [sessionId]);
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2600); };

  const load = async (sid = sessionId) => {
    if (!sid) return;
    const response = await fetch("/api/readyday", { headers: { "x-readyday-session": sid } });
    const json = await response.json();
    if (!response.ok) throw new Error(json.error || "加载失败");
    setData(json);
    setSelected((current) => current && json.interviews.some((item: Item) => item.id === current) ? current : (json.interviews[0]?.id || ""));
  };

  useEffect(() => {
    let sid = localStorage.getItem("readyday-session");
    if (!sid) { sid = crypto.randomUUID(); localStorage.setItem("readyday-session", sid); }
    setSessionId(sid);
    load(sid).catch((reason) => setError(String(reason.message || reason)));
  }, []);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);

  const active = useMemo(() => data?.interviews.find((item) => item.id === selected) || data?.interviews[0], [data, selected]);
  const tasks = useMemo(() => data?.tasks.filter((item) => item.interview_id === active?.id) || [], [data, active]);
  const reminders = useMemo(() => data?.reminders.filter((item) => item.interview_id === active?.id) || [], [data, active]);
  const reflection = useMemo(() => data?.reflections.find((item) => item.interview_id === active?.id), [data, active]);
  const pendingTask = tasks.find((item) => item.status === "pending");

  const go = (next: View) => { setHistory((items) => [...items, view]); setView(next); };
  const back = () => { setView(history.at(-1) || "today"); setHistory((items) => items.slice(0, -1)); };
  const nav = (next: View) => { setHistory([]); setView(next); };

  const act = async (action: string, payload: Item = {}) => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/readyday", { method: "POST", headers, body: JSON.stringify({ action, ...payload }) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "操作失败");
      if (json.state) setData(json.state);
      return json;
    } finally { setBusy(false); }
  };

  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError("");
    const form = new FormData(); form.append("file", file);
    try {
      const response = await fetch("/api/upload", { method: "POST", headers: { "x-readyday-session": sessionId }, body: form });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "上传失败");
      setDocumentId(json.documentId);
      setUploaded(`${json.filename} · ${(json.size / 1024 / 1024).toFixed(1)} MB`);
      if (json.extractedText) setSource(json.extractedText);
      notify("文件已真实上传并等待解析");
    } catch (reason: any) { setError(reason.message); }
    finally { setBusy(false); }
  };

  const parse = async () => {
    go("parsing");
    try {
      const json = await act("parse", { sourceText: source, documentId: documentId || undefined });
      setSelected(json.interviewId);
      const next = json.state.interviews.find((item: Item) => item.id === json.interviewId);
      setDraft(next);
      setParseMeta(json.parsed);
      setView("review");
    } catch (reason: any) { setError(reason.message); setView("error"); }
  };

  const confirm = async () => {
    if (!draft) return;
    const json = await act("confirm", { interviewId: draft.id, interview: draft });
    notify(json.planReason || "准备计划已根据面试时间生成");
    setView("plan");
  };

  const saveTask = async () => {
    if (!editingTask || !active) return;
    await act("updateTask", { interviewId: active.id, taskId: editingTask.id, title: editingTask.title, dueAt: editingTask.due_at, reason: editingTask.reason });
    setEditingTask(null); notify("任务已保存");
  };

  const addTask = async () => {
    if (!active) return;
    await act("createTask", { interviewId: active.id, title: "新增准备任务", dueAt: new Date(new Date(active.starts_at).getTime() - 60 * 60 * 1000).toISOString(), reason: "用户添加" });
    notify("已新增任务");
  };

  const enablePlan = async (selectedChannels = channels) => {
    if (!active) return;
    if (selectedChannels.includes("browser")) await enableBrowserNotification(false);
    await act("enablePlan", { interviewId: active.id, channels: selectedChannels });
    notify("计划与提醒已启用"); setView("detail");
  };

  const enableBrowserNotification = async (showSuccess = true) => {
    if (!("Notification" in window)) { notify("当前浏览器不支持网页通知"); return false; }
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      new Notification("ReadyDay 通知已开启", { body: active ? `${active.company}面试提醒已准备` : "你将在页面打开时收到提醒" });
      if (showSuccess) notify("网页通知已开启并发送测试通知");
      return true;
    }
    notify("未获得通知权限"); return false;
  };

  const downloadICS = async () => {
    if (!active) return;
    const response = await fetch(`/api/calendar?interviewId=${encodeURIComponent(active.id)}`, { headers: { "x-readyday-session": sessionId } });
    if (!response.ok) { notify("日历文件生成失败"); return; }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${active.company}-面试.ics`; anchor.click();
    URL.revokeObjectURL(url); notify("ICS 日历文件已下载");
  };

  const openDestination = () => {
    if (!active) return;
    const url = active.mode === "online" ? active.meeting_url : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(active.location || "")}`;
    if (!url) { notify("还没有可打开的链接或地址"); return; }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const startVoice = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) { notify("当前浏览器不支持语音转文字，请使用系统听写或手动输入"); return; }
    if (recording) { recognitionRef.current?.stop(); setRecording(false); return; }
    const recognition = new SpeechRecognition();
    recognition.lang = "zh-CN"; recognition.continuous = true; recognition.interimResults = false;
    recognition.onresult = (event: any) => { const text = Array.from(event.results).map((result: any) => result[0].transcript).join(""); setNotes((value) => `${value}${value ? "\n" : ""}${text}`); };
    recognition.onend = () => setRecording(false);
    recognition.onerror = () => { setRecording(false); notify("语音识别中断，请检查麦克风权限"); };
    recognitionRef.current = recognition; recognition.start(); setRecording(true);
  };

  const countdown = useMemo(() => {
    if (!active) return "--:--:--";
    const target = new Date(active.arrival_at || active.starts_at).getTime();
    const seconds = Math.max(0, Math.floor((target - now) / 1000));
    const hours = Math.floor(seconds / 3600).toString().padStart(2, "0");
    const minutes = Math.floor((seconds % 3600) / 60).toString().padStart(2, "0");
    const secs = (seconds % 60).toString().padStart(2, "0");
    return `${hours}:${minutes}:${secs}`;
  }, [active, now]);

  if (!data && !error) return <main className="loading-stage"><div className="loading-orbit">AI</div><p>正在恢复你的面试进度…</p></main>;
  if (!entered) return <main className="landing"><section><Pill>ReadyDay</Pill><h1>让每一场面试，<br />从通知开始就准备好。</h1><p>导入真实截图、PDF 或文本，核对解析结果，生成相对时间计划，并完成提醒、改期与复盘。</p><div className="landing-points"><Card tone="green"><b>01 真实输入</b><span>不再使用预设解析结果</span></Card><Card tone="green"><b>02 真实保存</b><span>每个体验设备拥有独立数据</span></Card><Card tone="green"><b>03 真实动作</b><span>地图、会议、ICS 与通知可执行</span></Card></div><Button onClick={() => setEntered(true)}>进入 ReadyDay</Button></section></main>;

  const hasInterviews = Boolean(data?.interviews.length);
  return <main className="product-stage">
    <section className="app-phone">
      {toast && <div className="rd-toast">{toast}</div>}
      {view === "today" && <>
        <Header title={`你好，${data?.user.name || "同学"}`} action="＋ 导入" onAction={() => go("import")} />
        {!data?.system.aiConfigured && <Card tone="amber"><b>真实模型尚未连接</b><p>文本会使用本地结构化解析；图片和 PDF 需要配置服务端模型密钥。</p></Card>}
        {!hasInterviews ? <Empty title="还没有面试记录" body="导入一份真实通知，ReadyDay 会从你的内容开始建立计划。" action="导入通知" onAction={() => go("import")} /> : <>
          <Pill>下一步</Pill>
          <Card tone="green"><small>{active?.company} · {active?.role}</small><h2>{pendingTask?.title || (active?.status === "needs_review" ? "继续核对面试信息" : "准备已经完成")}</h2><p>{fmt(active?.starts_at)}</p><Button onClick={() => go(active?.status === "needs_review" ? "review" : "detail")}>{active?.status === "needs_review" ? "继续核对" : "查看面试"}</Button></Card>
          <SectionTitle>今天的准备</SectionTitle>{tasks.filter((item) => item.status !== "cancelled").slice(0, 3).map((task) => <Task key={task.id} task={task} onClick={() => act("toggleTask", { interviewId: active?.id, taskId: task.id })} />)}
        </>}
        <Bottom active="today" nav={nav} />
      </>}

      {view === "interviews" && <>
        <Header title="面试" action="＋ 新建" onAction={() => go("import")} />
        {!hasInterviews ? <Empty title="面试列表为空" body="新建记录后，准备任务和提醒会集中显示在这里。" action="新建面试" onAction={() => go("import")} /> : data?.interviews.map((item) => <Card key={item.id} onClick={() => { setSelected(item.id); setView(item.status === "needs_review" ? "review" : "detail"); }}><div className="row"><div><b>{item.company}</b><p>{item.role}</p><small>{fmt(item.starts_at)}</small></div><Pill tone={item.status === "needs_review" ? "amber" : item.status === "completed" ? "gray" : "green"}>{item.status === "needs_review" ? "待核对" : item.status === "completed" ? "已完成" : "准备中"}</Pill></div></Card>)}
        <Bottom active="interviews" nav={nav} />
      </>}

      {view === "import" && <>
        <Header title="导入面试通知" back={back} step="1 / 4" />
        <p className="muted">上传内容会真实进入解析流程。图片与 PDF 使用视觉模型，TXT 和粘贴文本直接读取。</p>
        <label className="upload-box"><input type="file" accept="image/jpeg,image/png,image/webp,.pdf,.txt" onChange={(event) => upload(event.target.files?.[0])} /><span className="upload-icon">↑</span><b>{uploaded || "选择截图、PDF 或 TXT"}</b><small>最多 12 MB</small></label>
        <label className="field-label">或粘贴通知文本<textarea value={source} onChange={(event) => setSource(event.target.value)} rows={8} placeholder="粘贴 HR 发来的真实面试通知…" /></label>
        {error && <p className="error-text">{error}</p>}
        <div className="bottom-actions"><Button onClick={parse} disabled={busy || (!source.trim() && !documentId)}>{busy ? "处理中…" : "开始真实解析"}</Button><Button kind="ghost" onClick={() => { setSource(sample); setDocumentId(""); setUploaded(""); }}>填入测试文本</Button></div>
      </>}

      {view === "parsing" && <><Header title="正在解析通知" step="1 / 4" /><div className="center-state"><div className="loading-orbit">AI</div><h2>正在读取你的内容</h2><p>识别文字、时间、方式、地点和会议链接</p></div><Card tone="green">✓ 来源已保存</Card><Card tone="blue">● 正在结构化字段</Card></>}

      {view === "review" && active && <>
        <Header title="核对面试信息" back={back} step="2 / 4" />
        <div className="row"><Pill tone={parseMeta?.missing_fields?.length ? "amber" : "green"}>{parseMeta?.missing_fields?.length ? `缺少 ${parseMeta.missing_fields.length} 项` : "核心字段已提取"}</Pill><small>{data?.system.aiConfigured ? data.system.model : "本地解析"}</small></div>
        <Field label="公司" value={draft?.company ?? active.company} onChange={(value) => setDraft({ ...active, ...draft, company: value })} confidence={parseMeta?.confidence?.company} />
        <Field label="岗位" value={draft?.role ?? active.role} onChange={(value) => setDraft({ ...active, ...draft, role: value })} confidence={parseMeta?.confidence?.role} />
        <DateField label="开始时间" value={draft?.starts_at ?? active.starts_at} onChange={(value) => setDraft({ ...active, ...draft, starts_at: value, ends_at: new Date(new Date(value).getTime() + 3600000).toISOString() })} />
        <SelectField label="面试方式" value={draft?.mode ?? active.mode} onChange={(value) => setDraft({ ...active, ...draft, mode: value })} options={[{ value: "online", label: "线上" }, { value: "offline", label: "线下" }, { value: "unknown", label: "待确认" }]} />
        <Field label={(draft?.mode ?? active.mode) === "online" ? "会议链接" : "面试地点"} value={(draft?.mode ?? active.mode) === "online" ? (draft?.meeting_url ?? active.meeting_url) : (draft?.location ?? active.location)} onChange={(value) => setDraft({ ...active, ...draft, [(draft?.mode ?? active.mode) === "online" ? "meeting_url" : "location"]: value })} confidence={parseMeta?.confidence?.location_or_link} />
        {parseMeta?.evidence && <Card tone="blue"><b>来源证据</b><p>{Object.values(parseMeta.evidence).filter(Boolean).join(" · ") || "未找到明确原文，请人工确认"}</p></Card>}
        <Button onClick={confirm} disabled={busy}>确认并生成动态计划</Button>
      </>}

      {view === "plan" && active && <>
        <Header title="准备计划" back={back} step="3 / 4" />
        <div className="row"><Pill tone="violet">{data?.system.aiConfigured ? "AI 动态计划" : "相对时间计划"}</Pill><small>基于 {fmt(active.starts_at)}</small></div>
        {tasks.map((task) => editingTask?.id === task.id ? <TaskEditor key={task.id} task={editingTask!} setTask={(value) => setEditingTask(value)} onSave={saveTask} onDelete={async () => { await act("deleteTask", { interviewId: active.id, taskId: task.id }); setEditingTask(null); }} /> : <Task key={task.id} task={task} onEdit={editingPlan ? () => setEditingTask({ ...task }) : undefined} />)}
        {editingPlan && <Button kind="secondary" onClick={addTask}>＋ 添加任务</Button>}
        <Card tone="violet"><b>计划依据</b><p>所有截止时间都由当前面试时间倒排，改期后会按时间差同步移动。</p></Card>
        <div className="bottom-actions"><Button onClick={() => go("actions")}>启用这份计划</Button><Button kind="ghost" onClick={() => { setEditingPlan((value) => !value); setEditingTask(null); }}>{editingPlan ? "完成编辑" : "编辑任务"}</Button></div>
      </>}

      {view === "actions" && <>
        <Header title="启用提醒" back={back} step="4 / 4" />
        <p className="muted">选择的动作会真实保存。ICS 可导入系统日历；网页通知仅在浏览器允许且页面运行时触达。</p>
        {[["in_app", "应用内提醒", "面试前 60 分钟"], ["browser", "网页通知", "需要授权浏览器通知"], ["ics", "ICS 日历文件", "包含系统级 60 分钟提醒"]].map(([id, title, sub]) => <Card key={id} onClick={() => setChannels((items) => items.includes(id) ? items.filter((value) => value !== id) : [...items, id])}><div className="row"><div><b>{title}</b><p>{sub}</p></div><Pill tone={channels.includes(id) ? "green" : "gray"}>{channels.includes(id) ? "已选择" : "已关闭"}</Pill></div></Card>)}
        <div className="bottom-actions"><Button onClick={() => enablePlan()} disabled={busy}>确认并启用</Button><Button kind="ghost" onClick={() => enablePlan(["in_app"])}>仅保留应用内提醒</Button></div>
      </>}

      {view === "detail" && active && <>
        <Header title={active.company} back={() => setView("interviews")} action="更新信息" onAction={() => { setChange({ ...active }); go("change"); }} />
        <Pill>{active.status === "completed" ? "已完成" : "准备中"}</Pill><h1 className="role-title">{active.role}</h1>
        <Card><b>{fmt(active.starts_at)}–{fmt(active.ends_at).split(" ").at(-1)}</b><p>{active.mode === "online" ? active.meeting_url : active.location}</p><small>信息版本 V{active.current_version}</small></Card>
        <SectionTitle>当前下一步</SectionTitle><Card tone="green"><b>{pendingTask?.title || "所有准备已完成"}</b><p>{pendingTask ? fmt(pendingTask.due_at) : "可以进入面试日模式"}</p>{pendingTask && <Button onClick={() => act("toggleTask", { interviewId: active.id, taskId: pendingTask.id })}>标记完成</Button>}</Card>
        <SectionTitle>准备进度 <span>{tasks.filter((item) => item.status === "completed").length} / {tasks.filter((item) => item.status !== "cancelled").length}</span></SectionTitle>
        {tasks.map((task) => <Task key={task.id} task={task} onClick={task.status !== "cancelled" ? () => act("toggleTask", { interviewId: active.id, taskId: task.id }) : undefined} />)}
        <div className="split-actions"><Button kind="secondary" onClick={() => go("day")}>进入面试日</Button><Button kind="ghost" onClick={() => go("reflection")}>记录复盘</Button></div><Bottom active="interviews" nav={nav} />
      </>}

      {view === "day" && active && <>
        <Header title="面试日" back={back} />
        <div className="day-hero"><small>距离{active.mode === "online" ? "提前入会" : "建议到达"}</small><strong>{countdown}</strong><p>{active.mode === "online" ? "建议提前 10 分钟进入会议" : `建议在 ${fmt(active.arrival_at)} 前到达`}</p><Button kind="secondary" onClick={openDestination}>{active.mode === "online" ? "打开会议" : "打开地图"}</Button></div>
        <SectionTitle>现在要做</SectionTitle><Card tone="green"><b>{active.mode === "online" ? "最后检查设备" : "最后检查材料"}</b><p>{active.mode === "online" ? "摄像头 · 麦克风 · 网络" : "身份证 · 作品集 · 笔记本"}</p><Button onClick={() => { setCheckDone((value) => !value); notify(checkDone ? "已取消完成" : "检查已完成"); }}>{checkDone ? "✓ 已完成检查" : "完成检查"}</Button></Card>
        <SectionTitle>关键入口</SectionTitle><Card onClick={openDestination}><b>{active.mode === "online" ? "会议链接" : "面试地址"}</b><p>{active.mode === "online" ? active.meeting_url : active.location}</p></Card>
        <Button kind="secondary" onClick={async () => { await act("completeInterview", { interviewId: active.id }); go("reflection"); }}>面试结束，标记完成</Button>
      </>}

      {view === "change" && active && change && <>
        <Header title="更新面试信息" back={back} />
        <p className="muted">修改不会立即覆盖当前信息，下一步会先展示真实影响。</p>
        <DateField label="开始时间" value={change.starts_at} onChange={(value) => setChange({ ...change, starts_at: value, ends_at: new Date(new Date(value).getTime() + 3600000).toISOString(), arrival_at: new Date(new Date(value).getTime() - (change.mode === "offline" ? 30 : 10) * 60000).toISOString() })} />
        <SelectField label="面试方式" value={change.mode} onChange={(value) => setChange({ ...change, mode: value })} options={[{ value: "online", label: "线上" }, { value: "offline", label: "线下" }]} />
        <Field label={change.mode === "online" ? "会议链接" : "面试地点"} value={change.mode === "online" ? change.meeting_url : change.location} onChange={(value) => setChange({ ...change, [change.mode === "online" ? "meeting_url" : "location"]: value })} />
        <div className="bottom-actions"><Button onClick={() => go("impact")}>查看影响</Button><Button kind="ghost" onClick={back}>取消变更</Button></div>
      </>}

      {view === "impact" && active && change && <>
        <Header title="查看变更影响" back={back} />
        <Pill tone="blue">{[active.starts_at !== change.starts_at, active.mode !== change.mode, active.location !== change.location, active.meeting_url !== change.meeting_url].filter(Boolean).length} 项信息变化</Pill>
        {active.starts_at !== change.starts_at && <Card tone="blue"><b>时间</b><p>{fmt(active.starts_at)} → {fmt(change.starts_at)}</p></Card>}
        {active.mode !== change.mode && <Card tone="blue"><b>方式</b><p>{active.mode === "online" ? "线上" : "线下"} → {change.mode === "online" ? "线上" : "线下"}</p></Card>}
        <SectionTitle>将同步更新</SectionTitle><Card><b>{tasks.filter((item) => item.status === "pending").length} 个未完成任务</b><p>按新旧面试时间差整体移动</p></Card><Card><b>{reminders.length} 个提醒</b><p>同步到新的面试时间</p></Card>
        {change.mode === "online" && tasks.some((item) => item.lineage_key === "route" && item.status === "pending") && <Card tone="amber"><b>路线任务</b><p>将标记为“因变更取消”</p></Card>}
        <Button onClick={async () => { await act("applyChange", { interviewId: active.id, change }); setView("detail"); notify(`已创建信息版本 V${Number(active.current_version) + 1}`); }}>应用变更</Button>
      </>}

      {view === "reflection" && active && <>
        <Header title="面试复盘" back={back} />
        <h2>刚才聊了什么？</h2><textarea className="large-input" rows={7} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="记录问题、回答、感受和后续行动…" />
        <Button kind="secondary" onClick={startVoice}>{recording ? "■ 停止语音记录" : "🎙 开始语音转文字"}</Button>
        {reflection && <><SectionTitle>已整理结果</SectionTitle><Card tone="violet"><b>总结</b><p>{reflection.summary}</p></Card><Card tone="violet"><b>后续行动</b><p>{reflection.actions}</p></Card></>}
        <div className="bottom-actions"><Button onClick={async () => { await act("saveReflection", { interviewId: active.id, notes }); await load(); notify("复盘已整理并保存"); }} disabled={!notes.trim() || busy}>整理并保存复盘</Button><Button kind="ghost" onClick={() => go("memory")}>进入记忆确认</Button></div>
      </>}

      {view === "memory" && active && <>
        <Header title="保存偏好记忆" back={back} /><p className="muted">只保存你确认的偏好，不会自动推断长期记忆。</p>
        <Card tone="green"><b>默认提前 60 分钟提醒</b><p>来源：本次提醒设置</p></Card>{active.mode === "offline" && <Card tone="green"><b>线下面试预留 30 分钟到达缓冲</b><p>来源：本次面试计划</p></Card>}
        <div className="bottom-actions"><Button onClick={async () => { const items = [{ type: "reminder_offset", value: "60" }, ...(active.mode === "offline" ? [{ type: "route_buffer", value: "30" }] : [])]; await act("saveMemories", { items }); setView("interviews"); notify("偏好已保存"); }}>保存这些偏好</Button><Button kind="ghost" onClick={() => setView("interviews")}>全部不保存</Button></div>
      </>}

      {view === "reminders" && <>
        <Header title="提醒" />
        {!data?.reminders.length ? <Empty title="还没有提醒" body="确认并启用一份准备计划后，提醒会显示在这里。" action="查看面试" onAction={() => nav("interviews")} /> : data.reminders.map((item) => <Card key={item.id} onClick={item.channel === "ics" ? downloadICS : undefined}><div className="row"><div><b>{item.channel === "in_app" ? "应用内提醒" : item.channel === "browser" ? "网页通知" : "ICS 日历文件"}</b><p>{item.detail}</p><small>{fmt(item.scheduled_at)}</small></div><Pill tone={item.status === "ready" ? "blue" : "green"}>{item.status === "ready" ? "点击下载" : "已计划"}</Pill></div></Card>)}
        <Card tone="amber"><b>网页通知状态</b><p>{typeof Notification !== "undefined" ? `当前权限：${Notification.permission}` : "当前浏览器不支持"}</p></Card><Button kind="secondary" onClick={() => enableBrowserNotification()}>检查并开启网页通知</Button><Bottom active="reminders" nav={nav} />
      </>}

      {view === "privacy" && <>
        <Header title="记忆与隐私" />
        <SectionTitle>已保存的偏好</SectionTitle>{data?.memories.length ? data.memories.map((item) => <Card key={item.id}><div className="row"><div><b>{item.type === "reminder_offset" ? "默认提醒时间" : "线下路线缓冲"}</b><p>{item.value} 分钟</p></div><Pill>启用中</Pill></div></Card>) : <Card><p>还没有保存长期偏好。</p></Card>}
        <SectionTitle>数据管理</SectionTitle><Card onClick={() => go("sources")}><b>来源文件</b><p>{data?.sources.length || 0} 份 · 可单独删除</p></Card><Card onClick={() => go("history")}><b>操作历史</b><p>{data?.auditLogs.length || 0} 条确认与变更记录</p></Card>
        <Card tone="red"><b>重置当前设备数据</b><p>删除本设备体验产生的面试、文件、任务和偏好。</p><Button kind="danger" onClick={async () => { if (!window.confirm("确定删除当前设备的全部 ReadyDay 数据吗？")) return; await act("reset"); setSelected(""); setView("today"); notify("体验数据已清空"); }}>清空我的体验数据</Button></Card><Bottom active="privacy" nav={nav} />
      </>}

      {view === "sources" && <><Header title="来源文件" back={back} />{data?.sources.length ? data.sources.map((item) => <Card key={item.id}><div className="row"><div><b>{item.filename}</b><p>{item.content_type}</p><small>{new Date(item.created_at).toLocaleString("zh-CN")}</small></div><button className="text-link danger-link" onClick={async () => { if (!window.confirm(`删除 ${item.filename}？`)) return; await act("deleteSource", { sourceId: item.id }); notify("来源文件已删除"); }}>删除</button></div></Card>) : <Empty title="没有来源文件" body="上传的截图、PDF 和文本会显示在这里。" action="导入通知" onAction={() => setView("import")} />}</>}
      {view === "history" && <><Header title="操作历史" back={back} />{data?.auditLogs.length ? data.auditLogs.map((item) => <Card key={item.id}><b>{actionName(item.action)}</b><p>{new Date(item.created_at).toLocaleString("zh-CN")}</p></Card>) : <Card><p>暂无操作记录。</p></Card>}</>}

      {view === "error" && <><Header title="解析遇到问题" back={back} /><div className="center-state error"><div className="error-orbit">!</div><h2>没有生成伪造结果</h2><p>原始输入和上传文件仍然保留</p></div><Card tone="red"><b>{error || "解析失败"}</b><p>{data?.system.aiConfigured ? "可以重试或改为手工录入" : "连接模型后即可解析图片与 PDF；文本仍可使用本地解析"}</p></Card><Button onClick={() => setView("import")}>返回并重试</Button><Button kind="secondary" onClick={() => { const blank = { id: crypto.randomUUID(), company: "", role: "", starts_at: new Date(Date.now() + 86400000).toISOString(), ends_at: new Date(Date.now() + 90000000).toISOString(), arrival_at: new Date(Date.now() + 84600000).toISOString(), timezone: "Asia/Shanghai", mode: "unknown", location: "", meeting_url: "" }; setDraft(blank); notify("请从导入页输入至少一段文本后再解析"); setView("import"); }}>改为文本或手工输入</Button></>}
    </section>
    <aside className="experience-panel"><Pill>{data?.system.aiConfigured ? (data.system.provider === "bailian" ? "百炼已连接" : "OpenAI 已连接") : "模型待连接"}</Pill><h2>现在的输入和动作，<br />都会影响真实数据。</h2><p>新版本不会再把任意内容替换成星河科技示例。你可以输入不同公司、日期和方式，对比解析与计划结果。</p><ol><li>输入真实文本或上传文件</li><li>检查来源证据和置信度</li><li>编辑任务并下载 ICS</li><li>改期后核对任务时间变化</li></ol><button className="panel-link" onClick={() => setEntered(false)}>查看产品说明</button></aside>
  </main>;
}

function Header({ title, back, step, action, onAction }: { title: string; back?: () => void; step?: string; action?: string; onAction?: () => void }) { return <header className="screen-header"><div className="header-title">{back && <button className="back-button" onClick={back}>‹</button>}<h1>{title}</h1></div>{step && <Pill tone="gray">{step}</Pill>}{action && <button className="text-link" onClick={onAction}>{action}</button>}</header>; }
function SectionTitle({ children }: { children: React.ReactNode }) { return <h2 className="section-title">{children}</h2>; }
function Field({ label, value, onChange, confidence }: { label: string; value: string; onChange: (value: string) => void; confidence?: number }) { return <label className={`field-label ${confidence !== undefined && confidence < 0.7 ? "warn" : ""}`}>{label}<input value={value || ""} onChange={(event) => onChange(event.target.value)} />{confidence !== undefined && <small>解析置信度 {Math.round(confidence * 100)}%</small>}</label>; }
function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) { return <label className="field-label">{label}<input type="datetime-local" value={inputTime(value)} onChange={(event) => event.target.value && onChange(fromInputTime(event.target.value))} /></label>; }
function SelectField({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: Array<{ value: string; label: string }> }) { return <label className="field-label">{label}<select value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>; }
function Task({ task, onClick, onEdit }: { task: Item; onClick?: () => void; onEdit?: () => void }) { return <Card tone={task.status === "cancelled" ? "amber" : "default"}><div className="task-line"><button className={`check ${task.status === "completed" ? "done" : ""}`} onClick={onClick} disabled={!onClick}>{task.status === "completed" ? "✓" : task.status === "cancelled" ? "—" : ""}</button><div className="task-copy"><b>{task.title}</b><p>{task.status === "completed" ? "已完成" : task.status === "cancelled" ? task.reason : fmt(task.due_at)}</p>{task.reason && task.status !== "cancelled" && <small>{task.reason}</small>}</div>{onEdit && <button className="text-link" onClick={onEdit}>编辑</button>}</div></Card>; }
function TaskEditor({ task, setTask, onSave, onDelete }: { task: Item; setTask: (task: Item) => void; onSave: () => void; onDelete: () => void }) { return <Card tone="blue"><Field label="任务名称" value={task.title} onChange={(value) => setTask({ ...task, title: value })} /><DateField label="截止时间" value={task.due_at} onChange={(value) => setTask({ ...task, due_at: value })} /><Field label="安排原因" value={task.reason || ""} onChange={(value) => setTask({ ...task, reason: value })} /><div className="split-actions"><Button onClick={onSave}>保存</Button><Button kind="danger" onClick={onDelete}>删除</Button></div></Card>; }
function Empty({ title, body, action, onAction }: { title: string; body: string; action: string; onAction: () => void }) { return <div className="empty-state"><span>＋</span><h2>{title}</h2><p>{body}</p><Button onClick={onAction}>{action}</Button></div>; }
function Bottom({ active, nav }: { active: string; nav: (view: View) => void }) { return <nav className="rd-bottom"><button className={active === "today" ? "active" : ""} onClick={() => nav("today")}><i />今天</button><button className={active === "interviews" ? "active" : ""} onClick={() => nav("interviews")}><i />面试</button><button className={active === "reminders" ? "active" : ""} onClick={() => nav("reminders")}><i />提醒</button><button className={active === "privacy" ? "active" : ""} onClick={() => nav("privacy")}><i />我的</button></nav>; }
function actionName(action: string) { return ({ source_uploaded: "上传来源文件", parse_completed: "完成通知解析", information_confirmed: "确认面试信息", task_updated: "编辑准备任务", plan_enabled: "启用计划与提醒", change_applied: "应用面试变更", reflection_saved: "保存面试复盘" } as Record<string, string>)[action] || action; }
