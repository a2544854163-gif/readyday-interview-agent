/* eslint-disable jsx-a11y/media-has-caption -- AI-generated editable transcription is presented beside uploaded recordings. */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Item = Record<string, any>;
type AppState = {
  user: Item; interviews: Item[]; tasks: Item[]; reminders: Item[]; memories: Item[]; reflections: Item[]; sources: Item[]; auditLogs: Item[];
  interviewVersions: Item[]; planVersions: Item[]; taskVersions: Item[]; jobDescriptions: Item[]; jobDescriptionVersions: Item[]; reviewSnapshots: Array<{ interview_id: string; snapshot: Item }>;
  dayChecks: Record<string, boolean>;
  system: { aiConfigured: boolean; provider: string; model: string | null; smsConfigured: boolean; recoveryConfigured: boolean; usage: { limit: number; used: number; remaining: number; resetsAt: number } };
};
type View = "today" | "interviews" | "import" | "parsing" | "review" | "plan" | "actions" | "detail" | "jd" | "jd-review" | "day" | "change" | "impact" | "reflection" | "memory" | "reminders" | "privacy" | "privacy-policy" | "feedback" | "recovery" | "phone" | "sources" | "history" | "error";

const sample = "您好，这里是云杉智能。邀请您参加 AI 产品设计师岗位面试，时间为 2026 年 9 月 18 日 10:30，线上腾讯会议：https://meeting.example/interview 。请提前 10 分钟进入。";
const defaultTimeZone = "Asia/Shanghai";
const commonTimeZones = [
  { value: "Asia/Shanghai", label: "中国标准时间（上海）" },
  { value: "Asia/Hong_Kong", label: "香港时间" },
  { value: "Asia/Tokyo", label: "日本时间（东京）" },
  { value: "Asia/Singapore", label: "新加坡时间" },
  { value: "Europe/London", label: "英国时间（伦敦）" },
  { value: "America/New_York", label: "美国东部时间（纽约）" },
  { value: "America/Los_Angeles", label: "美国西部时间（洛杉矶）" },
];
const validTimeZone = (value?: string) => { try { new Intl.DateTimeFormat("en", { timeZone: value || "" }).format(); return true; } catch { return false; } };
const timeZoneOptions = (current?: string) => validTimeZone(current) && !commonTimeZones.some((item) => item.value === current) ? [{ value: current!, label: current! }, ...commonTimeZones] : commonTimeZones;
const timeZoneLabel = (value?: string) => commonTimeZones.find((item) => item.value === value)?.label || value || "中国标准时间（上海）";
const fmt = (value?: string, timeZone = defaultTimeZone) => value && !Number.isNaN(new Date(value).getTime()) ? new Intl.DateTimeFormat("zh-CN", { timeZone: validTimeZone(timeZone) ? timeZone : defaultTimeZone, month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value)) : "待确认";
const inputTime = (value?: string, timeZone = defaultTimeZone) => {
  if (!value || Number.isNaN(new Date(value).getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: validTimeZone(timeZone) ? timeZone : defaultTimeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour") === "24" ? "00" : part("hour")}:${part("minute")}`;
};
const timeZoneOffset = (date: Date, timeZone: string) => {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(date);
  const value = (type: string) => Number(parts.find((item) => item.type === type)?.value || 0);
  return Date.UTC(value("year"), value("month") - 1, value("day"), value("hour") % 24, value("minute"), value("second")) - date.getTime();
};
const fromInputTime = (value: string, timeZone = defaultTimeZone) => {
  const [datePart, timePart] = value.split("T");
  const [year, month, day] = datePart.split("-").map(Number); const [hour, minute] = timePart.split(":").map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute, 0);
  const zone = validTimeZone(timeZone) ? timeZone : defaultTimeZone;
  let utc = wall - timeZoneOffset(new Date(wall), zone);
  utc = wall - timeZoneOffset(new Date(utc), zone);
  return new Date(utc).toISOString();
};
const isoAtClient = (value: string, deltaMinutes: number) => new Date(new Date(value).getTime() + deltaMinutes * 60000).toISOString();
const safeMeetingURL = (value?: string) => { try { return ["http:", "https:"].includes(new URL(value || "").protocol); } catch { return false; } };
const withTimeZone = (item: Item, timeZone: string) => {
  const wallTime = inputTime(item.starts_at, item.timezone || defaultTimeZone);
  if (!wallTime) return { ...item, timezone: timeZone };
  const startsAt = fromInputTime(wallTime, timeZone);
  return { ...item, timezone: timeZone, starts_at: startsAt, ends_at: isoAtClient(startsAt, 60), arrival_at: isoAtClient(startsAt, item.mode === "offline" ? -30 : -10) };
};
const fieldNames: Record<string, string> = { company: "公司", role: "岗位", starts_at: "开始时间", timezone: "时区", mode: "面试方式", location: "面试地点", meeting_access: "会议号或会议链接", meeting_platform: "会议平台", meeting_code: "会议号/入会码" };
const modeLabel = (mode: string) => mode === "online" ? "线上" : mode === "offline" ? "线下" : "待确认";
const friendlyRequestError = (reason: unknown, fallback = "服务暂时不可用，请稍后重试") => {
  const raw = reason instanceof Error ? reason.message : String(reason || "");
  if (!raw || /Unexpected token|JSON|Internal Server Error|Failed to fetch|NetworkError|Load failed/i.test(raw)) return fallback;
  return raw;
};
const readApiJSON = async (response: Response, fallback: string) => {
  const body = await response.text();
  let json: Item = {};
  if (body) {
    try { json = JSON.parse(body); }
    catch {
      if (response.ok) throw new Error(fallback);
      json = { error: fallback };
    }
  }
  if (!response.ok) throw Object.assign(new Error(String(json.error || fallback)), { payload: json });
  return json;
};

function missingFields(item?: Item | null) {
  if (!item) return ["company", "role", "starts_at", "mode"];
  const missing: string[] = [];
  if (!String(item.company || "").trim()) missing.push("company");
  if (!String(item.role || "").trim()) missing.push("role");
  if (!item.starts_at || Number.isNaN(new Date(item.starts_at).getTime())) missing.push("starts_at");
  if (!validTimeZone(item.timezone)) missing.push("timezone");
  if (!["online", "offline"].includes(item.mode)) missing.push("mode");
  if (item.mode === "online" && !String(item.meeting_url || "").trim() && !String(item.meeting_code || "").trim()) missing.push("meeting_access");
  if (item.mode === "offline" && !String(item.location || "").trim()) missing.push("location");
  return missing;
}
function scheduleConflicts(target: Item | null | undefined, interviews: Item[] = [], excludeId = "") {
  if (!target?.starts_at) return [];
  const targetStart = new Date(target.starts_at).getTime();
  const targetEnd = new Date(target.ends_at || isoAtClient(target.starts_at, 60)).getTime();
  const targetArrival = new Date(target.arrival_at || isoAtClient(target.starts_at, target.mode === "offline" ? -30 : -10)).getTime();
  if (![targetStart, targetEnd, targetArrival].every(Number.isFinite)) return [];
  return interviews.filter((item) => item.id !== excludeId && !["completed", "archived"].includes(item.status) && item.starts_at).flatMap((item) => {
    const otherStart = new Date(item.starts_at).getTime();
    const otherEnd = new Date(item.ends_at || isoAtClient(item.starts_at, 60)).getTime();
    const otherArrival = new Date(item.arrival_at || isoAtClient(item.starts_at, item.mode === "offline" ? -30 : -10)).getTime();
    const direct = targetStart < otherEnd && targetEnd > otherStart;
    const buffer = targetArrival < otherEnd && targetEnd > otherArrival;
    return direct || buffer ? [{ ...item, severity: direct ? "direct" : "buffer" }] : [];
  });
}
function Button({ children, onClick, kind = "primary", disabled = false, disabledReason = "" }: { children: React.ReactNode; onClick: () => void; kind?: "primary" | "secondary" | "ghost" | "danger"; disabled?: boolean; disabledReason?: string }) { const label = children === "本轮结束，保存偏好并归档" ? "保存长期偏好（不会归档）" : children; return <button className={`rd-button ${kind}`} onClick={onClick} disabled={disabled} title={disabled ? disabledReason : undefined} aria-disabled={disabled}>{label}</button>; }
function Pill({ children, tone = "green" }: { children: React.ReactNode; tone?: string }) { return <span className={`rd-pill ${tone}`}>{children}</span>; }
function Card({ children, tone = "default", onClick }: { children: React.ReactNode; tone?: string; onClick?: () => void }) { return <article className={`rd-card ${tone} ${onClick ? "clickable" : ""}`} onClick={onClick} onKeyDown={onClick ? (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onClick(); } } : undefined} role={onClick ? "button" : undefined} tabIndex={onClick ? 0 : undefined}>{children}</article>; }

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
  const [changePreview, setChangePreview] = useState<Item | null>(null);
  const [notes, setNotes] = useState("");
  const [useAIReflection, setUseAIReflection] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingPaused, setRecordingPaused] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioSourceId, setAudioSourceId] = useState("");
  const [audioName, setAudioName] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [memoryChoices, setMemoryChoices] = useState<Record<string, boolean>>({ reminder_offset: true, route_buffer: true });
  const [historyGlobal, setHistoryGlobal] = useState(false);
  const [phone, setPhone] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneChallenge, setPhoneChallenge] = useState("");
  const [phoneMasked, setPhoneMasked] = useState("");
  const [jdDraft, setJdDraft] = useState("");
  const [jdDocumentId, setJdDocumentId] = useState("");
  const [jdUploaded, setJdUploaded] = useState("");
  const [conflictsAcknowledged, setConflictsAcknowledged] = useState(false);
  const [reminderPauseConfirm, setReminderPauseConfirm] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackStage, setFeedbackStage] = useState("overall");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [feedbackContact, setFeedbackContact] = useState("");
  const [recoveryInput, setRecoveryInput] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const pauseDialogRef = useRef<HTMLElement | null>(null);
  const pauseTriggerRef = useRef<HTMLElement | null>(null);
  const headers = useMemo(() => ({ "content-type": "application/json", "x-readyday-session": sessionId }), [sessionId]);
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2800); };

  const load = async (sid = sessionId) => {
    if (!sid) return;
    const response = await fetch("/api/readyday", { headers: { "x-readyday-session": sid } });
    const json = await readApiJSON(response, "暂时无法恢复面试进度，请稍后重试");
    setData(json);
    setSelected((current) => current && json.interviews.some((item: Item) => item.id === current) ? current : (json.interviews[0]?.id || ""));
  };
  const act = async (action: string, payload: Item = {}) => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/readyday", { method: "POST", headers, body: JSON.stringify({ action, ...payload }) });
      let json: Item;
      try { json = await readApiJSON(response, "操作暂时失败，请稍后重试"); }
      catch (reason: any) {
        const payload = reason?.payload || {};
        if (action === "parse" && payload.documentId) { setDocumentId(String(payload.documentId)); if (payload.filename) setUploaded(String(payload.filename)); }
        throw reason;
      }
      if (json.state) setData(json.state);
      return json;
    } catch (reason: any) {
      const message = friendlyRequestError(reason, "操作暂时失败，请稍后重试"); setError(message); notify(message); throw reason;
    } finally { setBusy(false); }
  };
  const phoneAct = async (action: "sendCode" | "verifyCode") => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/phone-auth", { method: "POST", headers, body: JSON.stringify({ action, phone, code: phoneCode, challengeId: phoneChallenge }) });
      const json = await readApiJSON(response, "手机号验证暂时失败，请稍后重试");
      if (action === "sendCode") {
        setPhoneChallenge(String(json.challengeId)); setPhoneMasked(String(json.maskedPhone)); setPhoneCode("");
        notify(`验证码已发送至 ${json.maskedPhone}`);
      } else {
        await load(sessionId); setPhoneChallenge(""); setPhoneCode(""); setView("privacy");
        notify("手机号已绑定，当前数据可跨设备恢复");
      }
    } catch (reason: any) {
      const message = friendlyRequestError(reason, "手机号验证暂时失败，请稍后重试"); setError(message); notify(message);
    } finally { setBusy(false); }
  };

  const recoveryAct = async (action: "create" | "rotate" | "recover") => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/recovery", { method: "POST", headers, body: JSON.stringify({ action, code: recoveryInput }) });
      const json = await readApiJSON(response, "恢复码操作暂时失败，请稍后重试");
      if (action === "recover") {
        await load(sessionId); setRecoveryInput(""); setView("privacy"); notify("数据已恢复到当前设备");
      } else {
        setRecoveryCode(String(json.code || "")); await load(sessionId); notify(action === "rotate" ? "已生成新的恢复码" : "恢复码已生成");
      }
    } catch (reason) {
      const message = friendlyRequestError(reason, "恢复码操作暂时失败，请稍后重试"); setError(message); notify(message);
    } finally { setBusy(false); }
  };

  const exportData = async () => {
    try {
      const response = await fetch("/api/export", { headers: { "x-readyday-session": sessionId } });
      if (!response.ok) throw new Error("数据导出失败");
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
      anchor.href = url; anchor.download = `readyday-data-${new Date().toISOString().slice(0, 10)}.json`; anchor.click(); URL.revokeObjectURL(url); notify("数据导出已开始");
    } catch (reason) { notify(friendlyRequestError(reason, "数据导出失败，请稍后重试")); }
  };

  useEffect(() => {
    let sid = localStorage.getItem("readyday-session");
    if (!sid) { sid = crypto.randomUUID(); localStorage.setItem("readyday-session", sid); }
    setPrivacyAccepted(localStorage.getItem("readyday-privacy-v1") === "accepted");
    setSessionId(sid); load(sid).catch((reason) => setError(friendlyRequestError(reason, "暂时无法恢复面试进度，请稍后重试")));
  }, []);
  useEffect(() => () => {
    if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    if (audioUrl) URL.revokeObjectURL(audioUrl);
  }, [audioUrl]);
  useEffect(() => {
    if (!reminderPauseConfirm) return;
    pauseTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = pauseDialogRef.current;
    const focusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') || []);
    window.setTimeout(() => focusable()[0]?.focus(), 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setReminderPauseConfirm(false); return; }
      if (event.key !== "Tab") return;
      const items = focusable(); if (!items.length) return;
      const first = items[0]; const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); window.setTimeout(() => pauseTriggerRef.current?.focus(), 0); };
  }, [reminderPauseConfirm]);
  useEffect(() => {
    if (!entered || !sessionId) return;
    const syncTimer = window.setInterval(() => load(sessionId).catch(() => {}), 60000);
    return () => window.clearInterval(syncTimer);
  }, [entered, sessionId]);
  useEffect(() => {
    if (!data || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    for (const reminder of data.reminders.filter((item) => item.channel === "browser" && item.status === "due")) {
      const interview = data.interviews.find((item) => item.id === reminder.interview_id);
      new Notification("ReadyDay 面试提醒", { body: `${interview?.company || "面试"} · ${interview?.role || "请查看准备任务"}` });
      fetch("/api/readyday", { method: "POST", headers, body: JSON.stringify({ action: "markReminderDelivered", interviewId: reminder.interview_id, reminderId: reminder.id }) }).then(() => load()).catch(() => {});
    }
  }, [data, headers]);

  const active = useMemo(() => data?.interviews.find((item) => item.id === selected) || data?.interviews[0], [data, selected]);
  useEffect(() => {
    setNow(Date.now());
    if (view !== "day" || !active?.starts_at) return;
    const target = new Date(active.arrival_at || active.starts_at).getTime();
    if (!Number.isFinite(target) || target <= Date.now()) return;
    const clockTimer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(clockTimer);
  }, [view, active?.starts_at, active?.arrival_at]);
  const todayInterview = useMemo(() => {
    const interviews = (data?.interviews || []).filter((item) => item.status !== "archived");
    const actionKey = (item: Item): [number, number] => {
      const start = new Date(item.starts_at || "").getTime();
      const due = (data?.tasks || []).filter((task) => task.interview_id === item.id && task.status === "pending").map((task) => new Date(task.due_at).getTime()).filter(Number.isFinite);
      if (item.status === "completed") return [0, -Number(item.updated_at || 0)];
      if (["needs_review", "draft_plan"].includes(item.status)) return [1, Number.isFinite(start) ? start : Number.MAX_SAFE_INTEGER];
      if (item.status === "planned") return [2, Math.min(...due, Number.isFinite(start) ? start : Number.MAX_SAFE_INTEGER)];
      return [3, -Number(item.updated_at || 0)];
    };
    return [...interviews].sort((left, right) => {
      const leftKey = actionKey(left); const rightKey = actionKey(right);
      return leftKey[0] - rightKey[0] || leftKey[1] - rightKey[1];
    })[0];
  }, [data]);
  const tasks = useMemo(() => data?.tasks.filter((item) => item.interview_id === active?.id) || [], [data, active]);
  const activeJD = useMemo(() => data?.jobDescriptions.find((item) => item.interview_id === active?.id), [data, active]);
  const todayTasks = useMemo(() => (data?.tasks.filter((item) => item.status === "pending" && data.interviews.find((interview) => interview.id === item.interview_id)?.status === "planned") || []).sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime()), [data]);
  const reflection = useMemo(() => data?.reflections.find((item) => item.interview_id === active?.id), [data, active]);
  const reminderOffset = useMemo(() => Math.max(5, Math.min(1440, Number(data?.memories.find((item) => item.type === "reminder_offset" && item.enabled)?.value || 60))), [data]);
  const pendingTask = tasks.find((item) => item.status === "pending");
  const reviewCandidate = active ? (draft?.id === active.id ? draft : { ...active }) : null;
  const persistedMeta = data?.reviewSnapshots.find((item) => item.interview_id === active?.id)?.snapshot;
  const reviewMeta = draft?.id === active?.id && parseMeta ? parseMeta : persistedMeta;
  const reviewMissing = missingFields(reviewCandidate);
  const reviewConflicts = scheduleConflicts(reviewCandidate, data?.interviews || [], active?.id);
  const activeSources = data?.sources.filter((item) => item.interview_id === active?.id) || [];
  const processRounds = useMemo(() => (data?.interviews || []).filter((item) => String(item.process_id || item.id) === String(active?.process_id || active?.id)).sort((a, b) => Number(a.round_index || 1) - Number(b.round_index || 1)), [data, active]);
  const previousRound = processRounds.filter((item) => Number(item.round_index || 1) < Number(active?.round_index || 1)).at(-1);
  const previousRoundReflection = data?.reflections.find((item) => item.interview_id === previousRound?.id);
  const retrySources = data?.sources.filter((item) => !item.interview_id && item.purpose !== "job_description" && ["uploaded", "processing", "parse_failed"].includes(item.status)) || [];
  const activeVersions = data?.interviewVersions.filter((item) => item.interview_id === active?.id && item.reason !== "parsed_draft").filter((item, index, items) => items.findIndex((candidate) => candidate.version === item.version) === index) || [];
  const historyInterview = historyGlobal ? null : active;
  const historyVersions = data?.interviewVersions.filter((item) => item.interview_id === historyInterview?.id && item.reason !== "parsed_draft").filter((item, index, items) => items.findIndex((candidate) => candidate.version === item.version) === index) || [];
  const dueReminders = data?.reminders.filter((item) => item.status === "due" && item.channel === "in_app") || [];
  const activeReminders = data?.reminders.filter((item) => item.status !== "cancelled" && data.interviews.find((interview) => interview.id === item.interview_id)?.status === "planned") || [];
  const interviewReminders = data?.reminders.filter((item) => item.interview_id === active?.id) || [];
  const readyDayReminders = interviewReminders.filter((item) => item.channel !== "ics");
  const hasSystemCalendarEvent = interviewReminders.some((item) => item.channel === "ics");
  const remindersPaused = readyDayReminders.some((item) => item.status === "paused");
  const cancelledReminderCount = data?.reminders.filter((item) => item.status === "cancelled").length || 0;
  const checkDone = Boolean(active && data?.dayChecks?.[active.id]);
  const go = (next: View) => {
    if (view === "reflection" && next === "memory" && !reflection) {
      setHistory(["interviews"]); setView("detail"); notify("已跳过复盘，本轮保持已完成；可直接进入下一轮"); return;
    }
    setHistory((items) => [...items, view]); setView(next);
  };
  const back = () => { setView(history.at(-1) || "today"); setHistory((items) => items.slice(0, -1)); };
  const nav = (next: View) => { setHistory([]); setView(next); };
  const openInterview = (item: Item) => {
    setHistory((items) => [...items, view]);
    const storedJD = data?.jobDescriptions.find((entry) => entry.interview_id === item.id);
    setSelected(item.id); setDraft(item.status === "needs_review" ? { ...item, job_description: storedJD?.raw_text || "" } : null); setParseMeta(null); setChangePreview(null); setConflictsAcknowledged(false); setReminderPauseConfirm(false);
    setJdDraft(item.status === "needs_review" ? String(storedJD?.raw_text || "") : ""); setJdDocumentId(""); setJdUploaded("");
    setNotes(String(data?.reflections.find((entry) => entry.interview_id === item.id)?.notes || "")); setUseAIReflection(false);
    const savedAudio = data?.sources.find((entry) => entry.interview_id === item.id && entry.purpose === "reflection_audio");
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(""); setAudioSourceId(String(savedAudio?.id || "")); setAudioName(String(savedAudio?.filename || "")); setRecordingSeconds(0); setRecording(false); setRecordingPaused(false);
    setMemoryChoices({ reminder_offset: true, route_buffer: true });
    const savedChannels = data?.reminders.filter((entry) => entry.interview_id === item.id).map((entry) => String(entry.channel)) || [];
    setChannels(savedChannels.length ? [...new Set(savedChannels)] : ["in_app", "ics"]);
    setView(item.status === "needs_review" ? "review" : item.status === "draft_plan" ? "plan" : "detail");
  };

  const deleteSourceById = async (sourceId: string) => {
    const response = await fetch("/api/readyday", { method: "POST", headers, body: JSON.stringify({ action: "deleteSource", sourceId }) });
    if (!response.ok) throw new Error("旧上传文件清理失败");
  };
  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError(""); const form = new FormData(); form.append("file", file); form.append("purpose", "interview_notice");
    try {
      const response = await fetch("/api/upload", { method: "POST", headers: { "x-readyday-session": sessionId }, body: form }); const json = await response.json();
      if (!response.ok) throw new Error(json.error || "上传失败");
      const previousId = documentId;
      if (previousId && previousId !== json.documentId) {
        try { await deleteSourceById(previousId); }
        catch (reason) {
          try { await deleteSourceById(json.documentId); } catch {}
          throw reason;
        }
      }
      setDocumentId(json.documentId); setUploaded(`${json.filename} · ${(json.size / 1024 / 1024).toFixed(1)} MB`); if (json.extractedText) setSource(json.extractedText);
      notify("文件已保存，可以开始解析");
    } catch (reason: any) { setError(reason.message); notify(reason.message); } finally { setBusy(false); }
  };
  const removeUpload = async () => { if (!documentId) return; try { await deleteSourceById(documentId); setDocumentId(""); setUploaded(""); setSource(""); await load(); notify("已移除上传文件"); } catch (reason: any) { notify(String(reason.message || reason)); } };
  const uploadJD = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError(""); const form = new FormData(); form.append("file", file); form.append("purpose", "job_description");
    try {
      const response = await fetch("/api/upload", { method: "POST", headers: { "x-readyday-session": sessionId }, body: form }); const json = await response.json();
      if (!response.ok) throw new Error(json.error || "JD 上传失败");
      const previousId = jdDocumentId;
      if (previousId && previousId !== json.documentId) {
        try { await deleteSourceById(previousId); }
        catch (reason) { try { await deleteSourceById(json.documentId); } catch {} throw reason; }
      }
      setJdDocumentId(String(json.documentId)); setJdUploaded(`${json.filename} · ${(json.size / 1024 / 1024).toFixed(1)} MB`); setJdDraft(String(json.extractedText || ""));
      notify("JD 文件已保存，确认后将由 AI 解析");
    } catch (reason: any) { setError(String(reason.message || reason)); notify(String(reason.message || reason)); }
    finally { setBusy(false); }
  };
  const removeJDUpload = async () => {
    if (!jdDocumentId) return;
    try { await deleteSourceById(jdDocumentId); setJdDocumentId(""); setJdUploaded(""); setJdDraft(""); await load(); notify("已移除 JD 文件"); }
    catch (reason: any) { notify(String(reason.message || reason)); }
  };
  const useSample = async () => {
    if (documentId && !window.confirm("切换到测试文本会删除当前尚未解析的上传文件，是否继续？")) return;
    try { if (documentId) await deleteSourceById(documentId); setSource(sample); setDocumentId(""); setUploaded(""); notify("已填入测试文本"); }
    catch (reason: any) { notify(String(reason.message || reason)); }
  };
  const parse = async () => {
    go("parsing");
    try { const json = await act("parse", { sourceText: source, documentId: documentId || undefined }); setSelected(json.interviewId); setDraft({ ...json.state.interviews.find((item: Item) => item.id === json.interviewId) }); setParseMeta(json.parsed); setSource(""); setDocumentId(""); setUploaded(""); setJdDocumentId(""); setJdUploaded(""); setJdDraft(""); setNotes(""); setView("review"); }
    catch { setView("error"); }
  };
  const retrySource = async (item: Item) => {
    if (documentId && documentId !== item.id && !window.confirm("切换来源会删除当前尚未解析的来源，是否继续？")) return;
    try {
      if (documentId && documentId !== item.id) await deleteSourceById(documentId);
      setDocumentId(item.id); setUploaded(item.filename); setSource(String(item.source_text || "")); setError("");
      notify("来源已恢复，可以重新解析或改为手工录入");
    } catch (reason: any) { notify(String(reason.message || reason)); }
  };
  const startManual = async () => {
    try { const json = await act("createManual", { sourceText: source, documentId: documentId || undefined }); setSelected(json.interviewId); setDraft({ ...json.state.interviews.find((item: Item) => item.id === json.interviewId) }); setParseMeta(json.parsed); setSource(""); setDocumentId(""); setUploaded(""); setJdDocumentId(""); setJdUploaded(""); setJdDraft(""); setNotes(""); setView("review"); } catch {}
  };
  const confirm = async () => {
    if (!reviewCandidate || reviewMissing.length) { notify(`还需确认：${reviewMissing.map((item) => fieldNames[item]).join("、")}`); return; }
    if (reviewConflicts.length && !conflictsAcknowledged) { notify("请先确认时间冲突提示"); return; }
    try { const json = await act("confirm", { interviewId: reviewCandidate.id, interview: { ...reviewCandidate, job_description: jdDraft || reviewCandidate.job_description || "" }, jobDescriptionDocumentId: jdDocumentId || undefined, conflictsAcknowledged }); setJdDocumentId(""); setJdUploaded(""); setJdDraft(""); notify(json.planReason || "准备计划已生成"); setView((jdDraft || jdDocumentId) ? "jd-review" : "plan"); } catch {}
  };
  const discardActive = async () => {
    if (!active || !window.confirm("确定放弃这条尚未启用的记录吗？关联来源、计划草稿和操作记录会一并删除。")) return;
    try {
      if (jdDocumentId) await deleteSourceById(jdDocumentId);
      await act("discardInterview", { interviewId: active.id });
      setSelected(""); setDraft(null); setParseMeta(null); setEditingTask(null); setJdDocumentId(""); setJdUploaded(""); setJdDraft(""); setView("today"); setHistory([]);
      notify("未启用的记录已放弃");
    } catch {}
  };
  const deleteInterview = async () => {
    if (!active || !window.confirm(`确定删除“${active.company || "这场面试"} · ${active.role || "面试记录"}”吗？面试信息、JD、任务、提醒、历史版本和来源文件都会永久删除。`)) return;
    try {
      await act("deleteInterview", { interviewId: active.id });
      setSelected(""); setDraft(null); setParseMeta(null); setEditingTask(null); setView("interviews"); setHistory([]);
      notify("面试记录已删除");
    } catch {}
  };
  const saveJD = async () => {
    if (!active || (!jdDraft.trim() && !jdDocumentId)) { notify("请粘贴岗位 JD 或上传截图、PDF、TXT"); return; }
    if (!window.confirm("保存后会依据新 JD 生成一个新的计划草稿。当前计划保留在历史中，已启用的提醒会暂停，待你核对并重新启用新计划。是否继续？")) return;
    try {
      const json = await act("updateJD", { interviewId: active.id, jobDescription: jdDraft, jobDescriptionDocumentId: jdDocumentId || undefined });
      setJdDocumentId(""); setJdUploaded(""); setJdDraft(""); setHistory(["detail"]); setView("jd-review"); notify(json.planReason || "JD 已分析，请核对证据");
    } catch {}
  };
  const cancelJDEditor = async () => {
    if (jdDocumentId) {
      try { await deleteSourceById(jdDocumentId); }
      catch (reason: any) { notify(String(reason.message || reason)); return; }
    }
    setJdDocumentId(""); setJdUploaded(""); setJdDraft(""); back();
  };
  const saveTask = async () => { if (!editingTask || !active) return; try { await act("updateTask", { interviewId: active.id, taskId: editingTask.id, title: editingTask.title, dueAt: editingTask.due_at, reason: editingTask.reason }); setEditingTask(null); notify("任务已保存"); } catch {} };
  const addTask = async () => { if (!active) return; try { await act("createTask", { interviewId: active.id, title: "新增准备任务", dueAt: new Date(new Date(active.starts_at).getTime() - 3600000).toISOString(), reason: "用户添加" }); notify("已新增任务"); } catch {} };
  const toggleTask = async (interviewId: string, task: Item) => {
    try {
      await act("toggleTask", { interviewId, taskId: task.id });
      notify(task.status === "completed" ? "任务已恢复为待完成" : "任务已标记完成");
    } catch {}
  };
  const enableBrowserNotification = async () => {
    if (!("Notification" in window)) { notify("当前浏览器不支持网页通知"); return false; }
    const permission = await Notification.requestPermission(); if (permission === "granted") { notify("网页通知权限已开启"); return true; }
    notify("网页通知未授权，已自动保留应用内提醒"); return false;
  };
  const enablePlan = async (selectedChannels = channels) => {
    if (!active) return; let validChannels = [...selectedChannels];
    if (validChannels.includes("browser") && !(await enableBrowserNotification())) validChannels = validChannels.filter((item) => item !== "browser");
    if (!validChannels.length) validChannels = ["in_app"];
    try { await act("enablePlan", { interviewId: active.id, channels: validChannels }); notify("计划与提醒已启用"); setHistory(["interviews"]); setView("detail"); } catch {}
  };
  const pauseReminders = async (interviewId = active?.id) => {
    if (!interviewId) return;
    try { await act("pauseReminders", { interviewId }); setReminderPauseConfirm(false); notify("这场面试的 ReadyDay 提醒已暂停"); } catch {}
  };
  const resumeReminders = async (interviewId = active?.id) => {
    if (!interviewId) return;
    try { await act("resumeReminders", { interviewId }); notify("这场面试的 ReadyDay 提醒已恢复"); } catch {}
  };
  const toggleChannel = (id: string) => setChannels((items) => { if (items.includes(id) && items.length === 1) { notify("至少保留一种提醒方式"); return items; } return items.includes(id) ? items.filter((value) => value !== id) : [...items, id]; });
  const previewInterviewChange = async () => {
    if (!active || !change) return;
    try { const json = await act("previewChange", { interviewId: active.id, change }); setChangePreview(json.preview); setConflictsAcknowledged(false); go("impact"); notify("新计划已生成，请逐项确认"); }
    catch {}
  };
  const downloadICS = async (interviewId = active?.id) => {
    if (!interviewId) return; const interview = data?.interviews.find((item) => item.id === interviewId);
    const response = await fetch(`/api/calendar?interviewId=${encodeURIComponent(interviewId)}`, { headers: { "x-readyday-session": sessionId } }); if (!response.ok) { notify("日历文件生成失败"); return; }
    const blob = await response.blob(); const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${interview?.company || "ReadyDay"}-面试.ics`; anchor.click(); URL.revokeObjectURL(url); notify("ICS 日历文件已下载");
  };
  const openSystemCalendar = () => {
    const agent = navigator.userAgent;
    const targetTime = active?.starts_at ? new Date(active.starts_at).getTime() : Date.now();
    if (/iPhone|iPad|iPod/i.test(agent)) {
      window.location.href = "calshow:";
    } else if (/Macintosh|Mac OS X/i.test(agent)) {
      window.location.href = "ical://";
    } else if (/Android/i.test(agent)) {
      window.location.href = `intent://com.android.calendar/time/${targetTime}#Intent;scheme=content;package=com.android.calendar;end`;
    } else {
      window.open("https://calendar.google.com/calendar/u/0/r", "_blank", "noopener,noreferrer");
    }
    window.setTimeout(() => notify("如未唤起日历，当前浏览器可能拦截外部应用；请下载 ICS 或手动打开日历"), 700);
  };
  const openSource = async (sourceId: string) => {
    const response = await fetch(`/api/source?sourceId=${encodeURIComponent(sourceId)}`, { headers: { "x-readyday-session": sessionId } }); if (!response.ok) { notify("来源文件读取失败"); return; }
    const url = URL.createObjectURL(await response.blob()); window.open(url, "_blank", "noopener,noreferrer"); window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const openDestination = () => {
    if (!active) return; const url = active.mode === "online" ? (safeMeetingURL(active.meeting_url) ? active.meeting_url : "") : active.location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(active.location)}` : "";
    if (!url) { notify("还没有可打开的链接或地址"); return; } window.open(url, "_blank", "noopener,noreferrer");
  };
  const clearRecordingTimer = () => { if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current); recordingTimerRef.current = null; };
  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    clearRecordingTimer(); setRecording(false); setRecordingPaused(false);
  };
  const uploadReflectionAudio = async (file?: File) => {
    if (!file || !active) return;
    if (file.size > 10 * 1024 * 1024) { notify("单段录音不能超过 10MB"); return; }
    setBusy(true); setError("");
    const form = new FormData(); form.append("file", file); form.append("purpose", "reflection_audio"); form.append("interviewId", active.id);
    try {
      const response = await fetch("/api/upload", { method: "POST", headers: { "x-readyday-session": sessionId }, body: form });
      const json = await readApiJSON(response, "录音上传失败，请稍后重试");
      if (audioSourceId && audioSourceId !== json.documentId) await deleteSourceById(audioSourceId);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioSourceId(String(json.documentId)); setAudioName(String(json.filename)); setAudioUrl(URL.createObjectURL(file));
      await load(); notify("录音已保存，可以开始 AI 转写");
    } catch (reason: any) { const message = friendlyRequestError(reason, "录音上传失败"); setError(message); notify(message); }
    finally { setBusy(false); }
  };
  const startRecording = async () => {
    if (!active) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { notify("当前浏览器不支持录音，请使用上传录音"); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const preferred = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, preferred ? { mimeType: preferred } : undefined);
      mediaStreamRef.current = stream; mediaRecorderRef.current = recorder; audioChunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) audioChunksRef.current.push(event.data); };
      recorder.onerror = () => { stopRecording(); notify("录音中断，请检查麦克风权限"); };
      recorder.onstop = () => {
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop()); mediaStreamRef.current = null;
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: mimeType }); audioChunksRef.current = [];
        if (blob.size) void uploadReflectionAudio(new File([blob], `面试复盘口述-${Date.now()}.${mimeType.includes("ogg") ? "ogg" : "webm"}`, { type: mimeType }));
      };
      recorder.start(1000); setRecording(true); setRecordingPaused(false); setRecordingSeconds(0);
      recordingTimerRef.current = window.setInterval(() => setRecordingSeconds((seconds) => { if (seconds >= 299) { window.setTimeout(stopRecording, 0); return 300; } return seconds + 1; }), 1000);
    } catch (reason: any) {
      const denied = reason?.name === "NotAllowedError" || reason?.name === "SecurityError";
      notify(denied ? "没有获得麦克风权限；可以在浏览器设置中开启，或直接上传录音" : "无法启动录音，请改用上传录音");
    }
  };
  const toggleRecordingPause = () => {
    const recorder = mediaRecorderRef.current; if (!recorder || !recording) return;
    if (recorder.state === "recording") { recorder.pause(); setRecordingPaused(true); clearRecordingTimer(); }
    else if (recorder.state === "paused") { recorder.resume(); setRecordingPaused(false); recordingTimerRef.current = window.setInterval(() => setRecordingSeconds((seconds) => { if (seconds >= 299) { window.setTimeout(stopRecording, 0); return 300; } return seconds + 1; }), 1000); }
  };
  const loadAudioPreview = async () => {
    if (!audioSourceId) return;
    const response = await fetch(`/api/source?sourceId=${encodeURIComponent(audioSourceId)}`, { headers: { "x-readyday-session": sessionId } });
    if (!response.ok) { notify("录音读取失败"); return; }
    if (audioUrl) URL.revokeObjectURL(audioUrl); setAudioUrl(URL.createObjectURL(await response.blob()));
  };
  const removeReflectionAudio = async () => {
    stopRecording();
    try { if (audioSourceId) await deleteSourceById(audioSourceId); if (audioUrl) URL.revokeObjectURL(audioUrl); setAudioSourceId(""); setAudioName(""); setAudioUrl(""); setRecordingSeconds(0); await load(); notify("复盘录音已删除"); }
    catch (reason: any) { notify(friendlyRequestError(reason, "录音删除失败")); }
  };
  const transcribeReflectionRecording = async () => {
    if (!active || !audioSourceId) return;
    try { const json = await act("transcribeReflectionAudio", { interviewId: active.id, sourceId: audioSourceId }); setNotes((value) => value.trim() ? `${value.trim()}\n\n【录音转写】\n${json.transcript}` : String(json.transcript)); notify("录音已转写，请核对文字后生成复盘"); }
    catch {}
  };
  const createNextRound = async () => {
    if (!active) return;
    try {
      const json = await act("createNextRound", { interviewId: active.id });
      const next = json.state?.interviews?.find((item: Item) => item.id === json.interviewId);
      if (!next) throw new Error("下一轮记录创建失败");
      setSelected(next.id); setDraft({ ...next }); setParseMeta(null); setNotes(""); setUseAIReflection(false); setAudioSourceId(""); setAudioName(""); if (audioUrl) URL.revokeObjectURL(audioUrl); setAudioUrl("");
      setHistory(["interviews"]); setView("review"); notify(json.reused ? "已打开现有下一轮" : "下一轮已创建，请补充时间与面试方式");
    } catch (reason: any) { notify(friendlyRequestError(reason, "下一轮创建失败")); }
  };
  const archiveActiveRound = async () => {
    if (!active || active.status !== "completed") return;
    if (!window.confirm("归档后本轮将作为历史记录保留，仍可回看并进入下一轮。确认归档本轮吗？")) return;
    try { await act("archiveInterview", { interviewId: active.id, explicitlyConfirmed: true }); notify("本轮已归档，历史记录仍可回看"); }
    catch (reason: any) { notify(friendlyRequestError(reason, "归档失败")); }
  };
  const countdown = useMemo(() => {
    if (!active?.starts_at) return "--:--:--"; const target = new Date(active.arrival_at || active.starts_at).getTime(); const seconds = Math.max(0, Math.floor((target - now) / 1000));
    return `${Math.floor(seconds / 3600).toString().padStart(2, "0")}:${Math.floor((seconds % 3600) / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
  }, [active, now]);
  const countdownExpired = Boolean(active?.starts_at && new Date(active.arrival_at || active.starts_at).getTime() <= now);

  if (!data && !error) return <main className="loading-stage"><div className="loading-orbit">AI</div><p>正在恢复你的面试进度…</p></main>;
  if (!entered) return <main className="landing"><section><Pill>ReadyDay · Public Beta</Pill><h1>让每一场面试，<br />从通知开始就准备好。</h1><p>导入真实截图、PDF 或文本，核对解析结果，生成动态计划，并完成提醒、改期与复盘。</p><div className="landing-points"><Card tone="green"><b>01 真实输入</b><span>不同通知产生不同结果</span></Card><Card tone="green"><b>02 人工确认</b><span>信息不完整不能生成计划</span></Card><Card tone="green"><b>03 恢复码同步</b><span>{data?.user.recoveryBound ? `已设置恢复码 · 尾号 ${data.user.recoveryHint}` : "无需手机号，设置恢复码后可跨设备找回"}</span></Card></div>{error && !data && <p className="error-text">{error}</p>}<label className="landing-consent"><input type="checkbox" checked={privacyAccepted} onChange={(event) => { setPrivacyAccepted(event.target.checked); if (event.target.checked) localStorage.setItem("readyday-privacy-v1", "accepted"); else localStorage.removeItem("readyday-privacy-v1"); }} /><span>我已阅读并同意数据处理说明，知道在使用 AI 功能时，通知、JD 或复盘录音会发送给阿里云百炼进行解析或转写。</span></label><button className="landing-policy-link" onClick={() => { setEntered(true); setView("privacy-policy"); }}>查看隐私与数据说明</button><Button onClick={async () => { if (!privacyAccepted) { notify("请先阅读并同意数据处理说明"); return; } if (!data) { try { await load(); } catch { return; } } try { await act("acceptPrivacy", { version: "public-beta-v1-2026-08-31" }); } catch { return; } setEntered(true); }} disabled={!privacyAccepted} disabledReason="请先阅读并同意数据处理说明">直接进入 ReadyDay</Button><p className="landing-account-note">无需登录；建议进入后立即设置恢复码，避免清理浏览器数据后无法找回。</p></section></main>;

  const hasInterviews = Boolean(data?.interviews.length);
  const changeMissing = missingFields(change);
  const timeChanged = Boolean(active && change && active.starts_at !== change.starts_at);
  const timezoneChanged = Boolean(active && change && active.timezone !== change.timezone);
  const modeChanged = Boolean(active && change && active.mode !== change.mode);
  const locationChanged = Boolean(active && change && (change.mode === "online" ? active.meeting_url !== change.meeting_url : active.location !== change.location));
  const changeCount = [timeChanged, timezoneChanged, modeChanged, locationChanged].filter(Boolean).length;
  const changeConflicts = scheduleConflicts(change, data?.interviews || [], active?.id);
  const changeHint = changeMissing.length
    ? `请先补全：${changeMissing.map((item) => fieldNames[item]).join("、")}`
    : changeCount === 0
      ? "修改任一信息后，才会生成新的任务和提醒预览。"
      : `已识别 ${changeCount} 项变化，可以生成完整影响预览。`;
  const removedKinds = modeChanged ? (change?.mode === "online" ? "路线规划、出发与到达" : "设备测试与提前入会") : "";
  const addedKinds = modeChanged ? (change?.mode === "online" ? "设备测试与提前入会" : "路线规划、证件与到达") : "";
  const bottomActive = (["today", "interviews", "detail", "reminders", "privacy"] as View[]).includes(view)
    ? (view === "detail" ? "interviews" : view)
    : "";

  return <main className="product-stage"><section className="app-phone"><div className="app-scroll">
    {toast && <div className="rd-toast">{toast}</div>}{error && !["import", "error"].includes(view) && <Card tone="red"><b>操作未完成</b><p>{error}</p></Card>}

    {view === "today" && <><Header title={`你好，${data?.user.name || "同学"}`} action="＋ 导入" onAction={() => go("import")} />
      {dueReminders.length > 0 && <Card tone="amber"><b>现在有 {dueReminders.length} 个面试提醒</b><p>打开提醒中心查看并处理。</p><Button kind="secondary" onClick={() => nav("reminders")}>查看提醒</Button></Card>}
      {!hasInterviews ? <Empty title="还没有面试记录" body="导入一份真实通知，ReadyDay 会从你的内容开始建立计划。" action="导入通知" onAction={() => go("import")} /> : <><Pill>待继续</Pill><Card tone="green"><small>{todayInterview?.company || "待确认公司"} · {todayInterview?.role || "待确认岗位"}</small><h2>{todayInterview?.status === "needs_review" ? "继续核对面试信息" : todayInterview?.status === "draft_plan" ? "继续编辑并启用计划" : (todayTasks.find((task) => task.interview_id === todayInterview?.id)?.title || (todayInterview?.status === "completed" ? "完成复盘并归档" : "准备已经完成"))}</h2><p>{fmt(todayInterview?.starts_at, todayInterview?.timezone)}</p><Button onClick={() => todayInterview && openInterview(todayInterview)}>{todayInterview?.status === "needs_review" ? "继续核对" : todayInterview?.status === "draft_plan" ? "查看计划草稿" : "查看面试"}</Button></Card><SectionTitle>最优先的准备</SectionTitle>{todayTasks.slice(0, 3).map((task) => { const interview = data?.interviews.find((item) => item.id === task.interview_id); return <Task key={task.id} task={task} timezone={interview?.timezone} context={`${interview?.company || "待确认公司"} · ${interview?.role || "待确认岗位"}`} onClick={() => toggleTask(task.interview_id, task)} />; })}{!todayTasks.length && <Card><p>当前没有未完成的准备任务。</p></Card>}</>}
      <Bottom active="today" nav={nav} /></>}

    {view === "interviews" && <>
      <Header title="面试" action="＋ 新建" onAction={() => go("import")} />
      {!hasInterviews ? <Empty title="面试列表为空" body="新建记录后，准备任务和提醒会集中显示在这里。" action="新建面试" onAction={() => go("import")} /> : data?.interviews.map((item) => {
        const reminders = data.reminders.filter((entry) => entry.interview_id === item.id && entry.channel !== "ics" && entry.status !== "cancelled");
        const reminderState = reminders.some((entry) => entry.status === "paused")
          ? { key: "paused", label: "提醒已暂停", detail: "不会触达，任务仍保留", tone: "amber" }
          : reminders.some((entry) => ["planned", "due"].includes(entry.status))
            ? { key: "active", label: "提醒中", detail: reminders.some((entry) => entry.status === "due") ? "现在有提醒待处理" : "ReadyDay 将按计划触达", tone: "green" }
            : reminders.length
              ? { key: "delivered", label: "提醒已触达", detail: "本场没有待触达提醒", tone: "gray" }
              : { key: "none", label: "未开启提醒", detail: item.status === "draft_plan" ? "启用计划后可设置" : "ReadyDay 当前不会主动触达", tone: "gray" };
        return <Card key={item.id}>
          <button className="interview-list-main" onClick={() => openInterview(item)} aria-label={`查看 ${item.company || "待确认公司"} ${item.role || "待确认岗位"}`}>
            <div className="row"><div><b>{item.company || "待确认公司"}</b><p>{item.role || "待确认岗位"} · {item.round_name || `第${item.round_index || 1}轮`}</p><small>{fmt(item.starts_at, item.timezone)}</small></div><Pill tone={item.status === "needs_review" ? "amber" : ["completed", "archived"].includes(item.status) ? "gray" : "green"}>{item.status === "needs_review" ? "待核对" : item.status === "completed" ? "待复盘" : item.status === "archived" ? "已归档" : item.status === "draft_plan" ? "计划草稿" : "准备中"}</Pill></div>
          </button>
          <div className="interview-reminder-row">
            <div><Pill tone={reminderState.tone}>{reminderState.label}</Pill><small>{reminderState.detail}</small></div>
            {item.status === "planned" && reminderState.key === "active" && <button className="compact-control" onClick={() => { setSelected(item.id); setReminderPauseConfirm(true); }}>暂停</button>}
            {item.status === "planned" && reminderState.key === "paused" && <button className="compact-control resume" onClick={() => resumeReminders(item.id)} disabled={busy}>{busy ? "处理中" : "恢复"}</button>}
          </div>
        </Card>;
      })}
      <Bottom active="interviews" nav={nav} />
    </>}

    {view === "import" && <><Header title="导入面试通知" back={back} step="1 / 4" /><p className="muted">内容仅用于解析面试信息。你可以在“我的—来源文件”中随时删除原文件。</p><ActionHint>今日 AI 额度剩余 {data?.system.usage.remaining ?? 0} / {data?.system.usage.limit ?? 0} 次；手工录入不消耗额度。</ActionHint>{retrySources.length > 0 && <><SectionTitle>恢复未完成的解析</SectionTitle>{retrySources.map((item) => <Card key={item.id} tone={item.status === "parse_failed" ? "amber" : "blue"}><div className="row"><div><b>{item.filename}</b><p>{item.status === "parse_failed" ? "上次解析失败，原始内容已保存" : "来源已保存，尚未完成解析"}</p></div><Pill tone={item.status === "parse_failed" ? "amber" : "blue"}>{item.status === "parse_failed" ? "可重试" : "待继续"}</Pill></div><Button kind="secondary" onClick={() => retrySource(item)}>使用此来源重试</Button></Card>)}</>}<label className="upload-box"><input type="file" accept="image/jpeg,image/png,image/webp,.pdf,.txt" onChange={(event) => upload(event.target.files?.[0])} /><span className="upload-icon">↑</span><b>{uploaded || "选择截图、PDF 或 TXT"}</b><small>最多 12 MB</small></label>{documentId && <div className="split-actions"><Button kind="secondary" onClick={() => openSource(documentId)}>预览文件</Button><Button kind="danger" onClick={removeUpload}>移除文件</Button></div>}<label className="field-label">或粘贴通知文本<textarea value={source} onChange={(event) => setSource(event.target.value)} rows={8} placeholder="粘贴 HR 发来的真实面试通知…" /></label>{error && <p className="error-text">{error}</p>}{!source.trim() && !documentId && <ActionHint>请先粘贴通知文本或选择文件，解析按钮才会启用。</ActionHint>}<div className="bottom-actions"><Button onClick={parse} disabled={busy || (!source.trim() && !documentId)} disabledReason="请先粘贴通知文本或选择文件">{busy ? "处理中…" : "开始解析"}</Button><Button kind="secondary" onClick={startManual} disabled={busy} disabledReason="正在处理上一项操作">跳过 AI，手工录入</Button>{process.env.NODE_ENV !== "production" && <Button kind="ghost" onClick={useSample}>填入测试文本</Button>}</div></>}

    {view === "parsing" && <><Header title="正在解析通知" step="1 / 4" /><div className="center-state"><div className="loading-orbit">AI</div><h2>正在读取你的内容</h2><p>识别文字、时间、方式、地点和会议链接</p></div><Card tone="green">✓ 来源已保存</Card><Card tone="blue">● 正在结构化字段</Card></>}

    {view === "review" && active && reviewCandidate && <><Header title="核对面试信息" back={back} step="2 / 4" /><div className="row"><Pill tone={reviewMissing.length ? "amber" : "green"}>{reviewMissing.length ? `还需确认 ${reviewMissing.length} 项` : "必填信息已完整"}</Pill><small>{data?.system.model}</small></div>{Number(reviewCandidate.round_index || 1) > 1 && <><Card tone="violet"><b>同一求职进程 · 第 {reviewCandidate.round_index} 轮</b><p>公司、岗位与 JD 已从上一轮继承；时间、方式、任务和提醒将作为新一轮独立保存。</p></Card><Field label="本轮名称" value={String(reviewCandidate.round_name || "")} onChange={(value) => setDraft({ ...reviewCandidate, round_name: value })} /></>}{reviewMissing.length > 0 && <Card tone="amber"><b>不能生成计划</b><p>请补充：{reviewMissing.map((item) => fieldNames[item]).join("、")}</p></Card>}
      <Field label="公司" value={reviewCandidate.company} onChange={(value) => setDraft({ ...reviewCandidate, company: value })} confidence={reviewMeta?.confidence?.company} evidence={reviewMeta?.evidence?.company} warn={reviewMissing.includes("company")} /><Field label="岗位" value={reviewCandidate.role} onChange={(value) => setDraft({ ...reviewCandidate, role: value })} confidence={reviewMeta?.confidence?.role} evidence={reviewMeta?.evidence?.role} warn={reviewMissing.includes("role")} /><SelectField label="面试时区" value={reviewCandidate.timezone || defaultTimeZone} onChange={(value) => setDraft(withTimeZone(reviewCandidate, value))} options={timeZoneOptions(reviewCandidate.timezone)} warn={reviewMissing.includes("timezone")} /><DateField label="开始时间" value={reviewCandidate.starts_at} timezone={reviewCandidate.timezone} onChange={(value) => setDraft({ ...reviewCandidate, starts_at: value, ends_at: isoAtClient(value, 60), arrival_at: isoAtClient(value, reviewCandidate.mode === "offline" ? -30 : -10) })} evidence={reviewMeta?.evidence?.starts_at} warn={reviewMissing.includes("starts_at")} />
      <SelectField label="面试方式" value={reviewCandidate.mode} onChange={(value) => setDraft({ ...reviewCandidate, mode: value, location: value === "online" ? "" : reviewCandidate.location, meeting_url: value === "offline" ? "" : reviewCandidate.meeting_url, meeting_code: value === "offline" ? "" : reviewCandidate.meeting_code, arrival_at: reviewCandidate.starts_at ? new Date(new Date(reviewCandidate.starts_at).getTime() - (value === "offline" ? 30 : 10) * 60000).toISOString() : "" })} options={[{ value: "online", label: "线上" }, { value: "offline", label: "线下" }, { value: "unknown", label: "待确认" }]} evidence={reviewMeta?.evidence?.mode} warn={reviewMissing.includes("mode")} />{reviewCandidate.mode === "online" ? <Field label="会议号或会议链接" value={reviewCandidate.meeting_url || reviewCandidate.meeting_code || ""} onChange={(value) => setDraft({ ...reviewCandidate, meeting_url: safeMeetingURL(value) ? value.trim() : "", meeting_code: safeMeetingURL(value) ? "" : value })} confidence={reviewMeta?.confidence?.location_or_link} evidence={reviewMeta?.evidence?.location_or_link} warn={reviewMissing.includes("meeting_access")} /> : <Field label={reviewCandidate.mode === "offline" ? "面试地点" : "地点或入会信息"} value={reviewCandidate.location} onChange={(value) => setDraft({ ...reviewCandidate, location: value })} confidence={reviewMeta?.confidence?.location_or_link} evidence={reviewMeta?.evidence?.location_or_link} warn={reviewMissing.includes("location")} />}
      {reviewCandidate.mode === "online" && <><Field label="会议平台（可选）" value={reviewCandidate.meeting_platform || ""} onChange={(value) => setDraft({ ...reviewCandidate, meeting_platform: value })} /><Card tone="blue"><b>线上面试准备</b><p>会议号或会议链接填写一个即可。系统按所选时区显示时间，默认提前 10 分钟入会，并提醒检查摄像头、麦克风、网络与备用设备。</p></Card></>}
      <SectionTitle>岗位 JD（可选）</SectionTitle><p className="muted">上传 JD 截图、PDF、TXT 或粘贴正文。AI 会读取原文件、提取带证据的要求，再生成案例、材料和表达任务。</p><label className="upload-box compact"><input type="file" accept="image/jpeg,image/png,image/webp,.pdf,.txt" onChange={(event) => uploadJD(event.target.files?.[0])} /><span className="upload-icon">↑</span><b>{jdUploaded || "选择 JD 截图、PDF 或 TXT"}</b><small>最多 12 MB · 由 AI 解析</small></label>{jdDocumentId && <div className="split-actions"><Button kind="secondary" onClick={() => openSource(jdDocumentId)}>预览 JD 文件</Button><Button kind="danger" onClick={removeJDUpload}>移除文件</Button></div>}<label className="field-label">或粘贴岗位正文<textarea rows={7} maxLength={12000} value={jdDraft} onChange={(event) => setJdDraft(event.target.value)} placeholder="粘贴岗位职责、任职要求、加分项…" /></label><small className="muted">{jdDraft.length} / 12000</small>
      <SectionTitle>原始来源</SectionTitle>{activeSources.map((item) => <Card key={item.id} tone="blue"><b>{item.filename}</b>{item.content_type === "text/plain" && <pre className="source-copy">{item.source_text}</pre>}{item.has_file === 1 && <Button kind="secondary" onClick={() => openSource(item.id)}>打开原文件对照</Button>}</Card>)}{reviewConflicts.length > 0 && <Card tone="red"><b>发现时间冲突</b>{reviewConflicts.map((item) => <p key={item.id}>{item.severity === "direct" ? "时间重叠" : "到场缓冲重叠"}：{item.company} · {item.role}<br />{fmt(item.starts_at, item.timezone)}</p>)}<label className="confirm-check"><input type="checkbox" checked={conflictsAcknowledged} onChange={(event) => setConflictsAcknowledged(event.target.checked)} />我已核对冲突，仍要继续生成计划</label></Card>}{reviewMissing.length > 0 && <ActionHint>补全上方高亮字段后，才会生成准备计划。</ActionHint>}<div className="bottom-actions"><Button onClick={confirm} disabled={busy || reviewMissing.length > 0 || (reviewConflicts.length > 0 && !conflictsAcknowledged)} disabledReason={reviewMissing.length ? `请补全：${reviewMissing.map((item) => fieldNames[item]).join("、")}` : reviewConflicts.length && !conflictsAcknowledged ? "请先确认时间冲突" : "正在生成计划"}>{reviewMissing.length ? `还需确认 ${reviewMissing.length} 项` : reviewConflicts.length && !conflictsAcknowledged ? "确认时间冲突后继续" : busy ? "正在生成计划…" : "确认并生成动态计划"}</Button><Button kind="danger" onClick={discardActive}>放弃这条记录</Button></div></>}

    {view === "plan" && active && <><Header title="准备计划" back={back} step="3 / 4" /><div className="row"><Pill tone="violet">AI 动态计划 · V{active.current_version}</Pill><small>基于 {fmt(active.starts_at, active.timezone)} · {timeZoneLabel(active.timezone)}</small></div><ActionHint>当前是计划草稿：任务可编辑，但任务勾选会在计划启用后开放。</ActionHint>{activeJD ? <Card tone="blue"><div className="row"><b>JD 匹配依据</b><Pill tone="blue">{activeJD.engine === "local-structured" ? "本地结构化" : "模型分析"}</Pill></div><p>{activeJD.analysis?.summary}</p><div className="tag-row">{(activeJD.analysis?.keywords || []).slice(0, 8).map((keyword: string) => <Pill key={keyword} tone="gray">{keyword}</Pill>)}</div>{(activeJD.analysis?.requirements || []).slice(0, 4).map((requirement: Item, index: number) => <div className="jd-requirement" key={`${requirement.requirement}-${index}`}><b>{requirement.requirement}</b><small>原文：{requirement.evidence}</small></div>)}<small>针对性任务必须对应明确 JD 原文；启用前仍可人工编辑。</small><Button kind="secondary" onClick={() => { setJdDraft(String(activeJD.raw_text || "")); go("jd"); }}>更新 JD 并生成新版</Button></Card> : <Card tone="blue"><b>还没有岗位 JD</b><p>可以现在补充，ReadyDay 会保留当前版本并生成一份有岗位依据的新计划。</p><Button kind="secondary" onClick={() => { setJdDraft(""); go("jd"); }}>补充岗位 JD</Button></Card>}{!tasks.length && <Card tone="amber"><b>计划还没有任务</b><p>请添加至少一项准备任务，才能启用计划与提醒。</p></Card>}{tasks.map((task) => editingTask?.id === task.id ? <TaskEditor key={task.id} task={editingTask} timezone={active.timezone} setTask={setEditingTask} onSave={saveTask} onDelete={async () => { if (!window.confirm("确定删除这项任务吗？")) return; try { await act("deleteTask", { interviewId: active.id, taskId: task.id }); setEditingTask(null); } catch {} }} /> : <Task key={task.id} task={task} timezone={active.timezone} onEdit={editingPlan ? () => setEditingTask({ ...task }) : undefined} />)}{editingPlan && <Button kind="secondary" onClick={addTask}>＋ 添加任务</Button>}<Card tone="violet"><b>计划依据</b><p>截止时间基于已确认的面试时间、方式、{activeJD ? "岗位 JD 显式要求和" : ""}你主动保存的偏好生成。改期会复用 JD 分析并创建新版本，不覆盖旧计划。</p></Card><div className="bottom-actions"><Button onClick={() => go("actions")} disabled={!tasks.length || busy} disabledReason={!tasks.length ? "请至少保留一项准备任务" : "正在处理上一项操作"}>{busy ? "处理中…" : tasks.length ? "启用这份计划" : "至少保留 1 项任务"}</Button><Button kind="ghost" onClick={() => { setEditingPlan((value) => !value); setEditingTask(null); }}>{editingPlan ? "完成编辑" : "编辑任务"}</Button><Button kind="danger" onClick={deleteInterview}>删除整场面试</Button></div></>}

    {view === "actions" && active && <><Header title="启用提醒" back={back} step="4 / 4" /><p className="muted">请核对实际触达时间。网页通知仅在页面运行且已授权时触达；ICS 下载后由系统日历负责提醒。</p>{[["in_app", "应用内提醒", `${fmt(isoAtClient(active.starts_at, -reminderOffset), active.timezone)} · 打开 ReadyDay 时显示`], ["browser", "网页通知", `${fmt(isoAtClient(active.starts_at, -reminderOffset), active.timezone)} · 页面运行时触达`], ["ics", "ICS 日历文件", `${fmt(active.starts_at, active.timezone)} 面试事件 · 提前 ${reminderOffset} 分钟`]].map(([id, title, sub]) => <Card key={id} onClick={() => toggleChannel(id)}><div className="row"><div><b>{title}</b><p>{sub}</p></div><Pill tone={channels.includes(id) ? "green" : "gray"}>{channels.includes(id) ? "已选择" : "已关闭"}</Pill></div></Card>)}<Card tone="blue"><b>本次提醒使用的信息</b><p>{active.company} · {active.role}<br />{fmt(active.starts_at, active.timezone)} · {timeZoneLabel(active.timezone)}</p></Card><div className="bottom-actions"><Button onClick={() => enablePlan()} disabled={busy}>确认并启用</Button><Button kind="ghost" onClick={() => enablePlan(["in_app"])}>仅保留应用内提醒</Button></div></>}

    {view === "detail" && active && <>
      <Header title={active.company || "待确认公司"} back={back} action={active.status === "planned" ? "更新信息" : undefined} onAction={() => { setChange({ ...active }); setChangePreview(null); setConflictsAcknowledged(false); go("change"); }} />
      <Pill tone={["completed", "archived"].includes(active.status) ? "gray" : "green"}>{active.status === "completed" ? "待复盘" : active.status === "archived" ? "已归档" : active.status === "draft_plan" ? "计划草稿" : "准备中"}</Pill>
      <h1 className="role-title">{active.role}</h1>
      <div className="round-timeline" aria-label="面试轮次时间线">{processRounds.map((round) => <button key={round.id} className={round.id === active.id ? "active" : ""} onClick={() => openInterview(round)}><span>{round.round_name || `第${round.round_index || 1}轮`}</span><small>{round.id === active.id ? "当前查看" : ["completed", "archived"].includes(round.status) ? "可回溯" : "进行中"}</small></button>)}</div>
      {previousRoundReflection && <Card tone="violet"><b>上一轮复盘已进入本轮准备依据</b><p>{previousRoundReflection.summary}</p><small>{previousRoundReflection.actions}</small></Card>}
      <Card><b>{fmt(active.starts_at, active.timezone)}–{fmt(active.ends_at, active.timezone).split(" ").at(-1)}</b><p>{active.mode === "online" ? [active.meeting_platform, active.meeting_url].filter(Boolean).join(" · ") : active.location}</p>{active.mode === "online" && active.meeting_code && <p>会议号 / 入会信息：{active.meeting_code}</p>}<small>{timeZoneLabel(active.timezone)} · {active.mode === "online" ? "建议提前 10 分钟入会" : "建议提前 30 分钟到达"} · 信息与计划版本 V{active.current_version}</small></Card>
      <SectionTitle>提醒设置</SectionTitle>
      {!readyDayReminders.length ? <Card><b>没有启用 ReadyDay 提醒</b><p>当前没有应用内或网页通知。你仍可在系统日历中管理已导入的 ICS 事件。</p></Card> : remindersPaused ? <Card tone="amber"><div className="row"><div><b>这场面试的提醒已暂停</b><p>任务、计划和面试记录保持不变；改期后仍保持暂停，直到你主动恢复。</p></div><Pill tone="amber">已暂停</Pill></div><Button onClick={resumeReminders} disabled={busy}>{busy ? "正在恢复…" : "恢复这场面试的提醒"}</Button></Card> : <Card tone="blue"><div className="row"><div><b>ReadyDay 提醒进行中</b><p>{readyDayReminders.map((item) => item.channel === "browser" ? "网页通知" : "应用内提醒").join(" · ")}</p></div><Pill tone="green">已启用</Pill></div><Button kind="secondary" onClick={() => setReminderPauseConfirm(true)}>暂停这场面试的提醒</Button></Card>}
      {active.status === "planned" && <div className="calendar-management"><div><b>系统日历单独管理</b><p>{hasSystemCalendarEvent ? "已生成这场面试的 ICS；可以打开日历查找事件，但无法自动定位到导入后的具体记录。" : "尚未生成系统日历事件；可以先下载 ICS，再由手机日历导入。"}</p></div><div className="calendar-management-actions"><button onClick={openSystemCalendar}>打开系统日历</button><button onClick={() => downloadICS(active.id)}>{hasSystemCalendarEvent ? "重新下载 ICS" : "下载 ICS"}</button></div></div>}
      <SectionTitle>当前下一步</SectionTitle>
      <Card tone="green"><b>{active.status === "archived" ? "本轮已归档，可继续推进" : active.status === "completed" ? "复盘本轮，或直接进入下一轮" : pendingTask?.title || "所有准备已完成"}</b><p>{active.status === "archived" ? "上一轮记录仍可回溯；收到下一轮通知后可直接创建新一轮" : active.status === "completed" ? (reflection ? "复盘已保存，可据此创建下一轮准备计划" : "尚未复盘也可以先创建下一轮，之后仍能回来补充") : pendingTask ? fmt(pendingTask.due_at, active.timezone) : "可进入面试日模式"}</p>{pendingTask && active.status === "planned" && <Button onClick={() => toggleTask(active.id, pendingTask)}>标记完成</Button>}</Card>
      <SectionTitle>准备进度 <span>{tasks.filter((item) => item.status === "completed").length} / {tasks.filter((item) => item.status !== "cancelled").length}</span></SectionTitle>
      {tasks.map((task) => <Task key={task.id} task={task} timezone={active.timezone} onClick={task.status !== "cancelled" && active.status === "planned" ? () => toggleTask(active.id, task) : undefined} />)}
      <SectionTitle>岗位 JD</SectionTitle><Card tone={activeJD ? "blue" : "default"}><b>{activeJD ? "已用于当前准备计划" : "尚未补充岗位 JD"}</b><p>{activeJD?.analysis?.summary || "补充职责与任职要求后，可以生成更有岗位针对性的准备任务。"}</p>{activeJD && <Button onClick={() => go("jd-review")}>查看 JD 解析与原文证据</Button>}{!["completed", "archived"].includes(active.status) && <Button kind="secondary" onClick={() => { setJdDraft(String(activeJD?.raw_text || "")); go("jd"); }}>{activeJD ? "更新 JD 并生成新版" : "补充 JD 并生成新版"}</Button>}</Card>
      <Card onClick={() => { setHistoryGlobal(false); go("history"); }}><b>版本历史</b><p>{activeVersions.length} 个可回看的信息与计划版本</p></Card>
      {["completed", "archived"].includes(active.status) ? <div className="round-next-actions"><Button onClick={createNextRound}>进入下一轮面试</Button>{active.status === "completed" && <Button kind="secondary" onClick={() => go("reflection")}>{reflection ? "查看或更新本轮复盘" : "先完成本轮复盘"}</Button>}{active.status === "completed" && <Button kind="ghost" onClick={archiveActiveRound}>归档本轮</Button>}{active.status === "completed" && <Button kind="ghost" onClick={async () => { try { await act("undoComplete", { interviewId: active.id }); notify("已撤销完成状态"); } catch {} }}>撤销完成</Button>}</div> : active.status === "planned" && <Button kind="secondary" onClick={() => go("day")}>进入面试日</Button>}
      <div className="bottom-actions"><Button kind="danger" onClick={deleteInterview}>删除整场面试</Button></div>
      <Bottom active="interviews" nav={nav} />
    </>}

    {view === "jd" && active && <><Header title={activeJD ? "更新岗位 JD" : "补充岗位 JD"} back={cancelJDEditor} /><p className="muted">上传截图、PDF、TXT，或直接粘贴正文。百炼会先读取文件，再提取 JD 原文中明确出现的要求。</p><label className="upload-box compact"><input type="file" accept="image/jpeg,image/png,image/webp,.pdf,.txt" onChange={(event) => uploadJD(event.target.files?.[0])} /><span className="upload-icon">AI</span><b>{jdUploaded || "选择 JD 截图、PDF 或 TXT"}</b><small>最多 12 MB · 无需手工转录</small></label>{jdDocumentId && <div className="split-actions"><Button kind="secondary" onClick={() => openSource(jdDocumentId)}>预览 JD 文件</Button><Button kind="danger" onClick={removeJDUpload}>移除文件</Button></div>}<label className="field-label">或粘贴岗位正文<textarea rows={10} maxLength={12000} value={jdDraft} onChange={(event) => setJdDraft(event.target.value)} placeholder="粘贴岗位职责、任职要求、加分项…" /></label><small className="muted">{jdDraft.length} / 12000</small><Card tone="amber"><b>保存后的影响</b><p>AI 会先展示带原文证据的 JD 分析；当前计划进入历史，新任务作为草稿展示。若此前已启用提醒，需要核对后重新启用。</p></Card><div className="bottom-actions"><Button onClick={saveJD} disabled={busy || (!jdDraft.trim() && !jdDocumentId)} disabledReason={!jdDraft.trim() && !jdDocumentId ? "请粘贴岗位 JD 或上传文件" : "正在解析并生成新计划"}>{busy ? "正在解析 JD…" : "AI 解析并生成新版计划"}</Button><Button kind="ghost" onClick={cancelJDEditor}>取消</Button></div></>}

    {view === "jd-review" && active && activeJD && <><Header title="核对 JD 解析" back={() => setView("plan")} step="JD 证据确认" /><div className="row"><Pill tone="blue">{activeJD.engine === "local-structured" ? "结构化兜底" : "百炼模型解析"}</Pill><small>计划版本 V{active.current_version}</small></div><Card tone="blue"><b>岗位准备重点</b><p>{activeJD.analysis?.summary || "未生成摘要，请查看下方原文证据。"}</p><div className="tag-row">{(activeJD.analysis?.keywords || []).map((keyword: string) => <Pill key={keyword} tone="gray">{keyword}</Pill>)}</div></Card><SectionTitle>AI 提取的要求与证据</SectionTitle>{(activeJD.analysis?.requirements || []).length ? activeJD.analysis.requirements.map((requirement: Item, index: number) => <Card key={`${requirement.requirement}-${index}`}><div className="row"><b>{requirement.requirement}</b><Pill tone="green">有原文</Pill></div><p className="evidence-quote">“{requirement.evidence}”</p></Card>) : <Card tone="amber"><b>没有提取到可靠要求</b><p>可以返回修改 JD，或直接进入计划后手工添加任务。</p></Card>}<Card tone="amber"><b>解析结果的使用边界</b><p>只有带原文证据的要求会进入计划；AI 不会把行业常识补成 JD 事实。当前计划仍是草稿，启用前可以编辑。</p></Card><details className="source-details"><summary>查看解析后的 JD 原文</summary><pre className="source-copy">{activeJD.raw_text}</pre></details><div className="bottom-actions"><Button onClick={() => setView("plan")}>确认分析并查看新版计划</Button><Button kind="secondary" onClick={() => { setJdDraft(String(activeJD.raw_text || "")); go("jd"); }}>修改 JD 并重新解析</Button></div></>}

    {view === "day" && active && <><Header title="面试日" back={back} /><div className="day-hero"><small>{countdownExpired ? (active.mode === "online" ? "已到建议入会时间" : "已到建议到达时间") : `距离${active.mode === "online" ? "提前入会" : "建议到达"}`}</small><strong>{countdownExpired ? "现在" : countdown}</strong><p>{active.mode === "online" ? `建议提前 10 分钟进入会议 · ${timeZoneLabel(active.timezone)}` : `建议在 ${fmt(active.arrival_at, active.timezone)} 前到达 · ${timeZoneLabel(active.timezone)}`}</p><Button kind="secondary" onClick={openDestination}>{active.mode === "online" ? "打开会议" : "打开地图"}</Button></div><SectionTitle>现在要做</SectionTitle><Card tone="green"><b>{active.mode === "online" ? "最后检查设备" : "最后检查材料"}</b><p>{active.mode === "online" ? "摄像头 · 麦克风 · 网络" : "身份证 · 作品集 · 笔记本"}</p><Button onClick={async () => { try { await act("setDayCheck", { interviewId: active.id, completed: !checkDone }); notify(checkDone ? "已取消完成" : "检查已完成"); } catch {} }}>{checkDone ? "✓ 已完成检查" : "完成检查"}</Button></Card><SectionTitle>关键入口</SectionTitle><Card onClick={openDestination}><b>{active.mode === "online" ? "会议链接" : "面试地址"}</b><p>{active.mode === "online" ? active.meeting_url : active.location}</p></Card><Button kind="secondary" onClick={async () => { try { await act("completeInterview", { interviewId: active.id }); setHistory(["detail"]); setView("reflection"); } catch {} }}>面试结束，标记完成</Button></>}

    {view === "change" && active && change && <><Header title="更新面试信息" back={back} /><p className="muted">修改不会立即覆盖当前信息。ReadyDay 会先生成完整的新任务与提醒时间，确认后才应用。</p><SelectField label="面试时区" value={change.timezone || defaultTimeZone} onChange={(value) => { setChange(withTimeZone(change, value)); setChangePreview(null); setConflictsAcknowledged(false); }} options={timeZoneOptions(change.timezone)} warn={changeMissing.includes("timezone")} /><DateField label="开始时间" value={change.starts_at} timezone={change.timezone} onChange={(value) => { setChange({ ...change, starts_at: value, ends_at: isoAtClient(value, 60), arrival_at: isoAtClient(value, change.mode === "offline" ? -30 : -10) }); setChangePreview(null); setConflictsAcknowledged(false); }} warn={changeMissing.includes("starts_at")} /><SelectField label="面试方式" value={change.mode} onChange={(value) => { setChange({ ...change, mode: value, location: "", meeting_url: "", arrival_at: change.starts_at ? isoAtClient(change.starts_at, value === "offline" ? -30 : -10) : "" }); setChangePreview(null); setConflictsAcknowledged(false); }} options={[{ value: "online", label: "线上" }, { value: "offline", label: "线下" }]} /><Field label={change.mode === "online" ? "会议链接" : "面试地点"} value={change.mode === "online" ? change.meeting_url : change.location} onChange={(value) => { setChange({ ...change, [change.mode === "online" ? "meeting_url" : "location"]: value }); setChangePreview(null); setConflictsAcknowledged(false); }} warn={changeMissing.includes(change.mode === "online" ? "meeting_url" : "location")} />{changeConflicts.length > 0 && <Card tone="red"><b>新时间存在冲突</b>{changeConflicts.map((item) => <p key={item.id}>{item.severity === "direct" ? "面试时间重叠" : "到场/入会缓冲重叠"}：{item.company} · {item.role}<br />{fmt(item.starts_at, item.timezone)}</p>)}</Card>}<ActionHint tone={changeCount > 0 && !changeMissing.length ? "success" : "default"}>{changeHint}</ActionHint><div className="bottom-actions"><Button onClick={previewInterviewChange} disabled={busy || changeMissing.length > 0 || changeCount === 0} disabledReason={changeHint}>{busy ? "正在生成新计划…" : "生成并查看完整影响"}</Button><Button kind="ghost" onClick={back}>取消变更</Button></div></>}

    {view === "impact" && active && change && changePreview && <><Header title="确认变更与新计划" back={back} /><Pill tone="blue">{[timeChanged, timezoneChanged, modeChanged, locationChanged].filter(Boolean).length} 项信息变化 · 将创建 V{changePreview.version}</Pill>{(timeChanged || timezoneChanged) && <Card tone="blue"><b>时间与时区</b><p>{fmt(active.starts_at, active.timezone)} · {timeZoneLabel(active.timezone)}<br />→ {fmt(change.starts_at, change.timezone)} · {timeZoneLabel(change.timezone)}</p></Card>}{modeChanged && <Card tone="blue"><b>方式</b><p>{modeLabel(active.mode)} → {modeLabel(change.mode)}</p></Card>}{locationChanged && <Card tone="blue"><b>{change.mode === "online" ? "会议链接" : "面试地点"}</b><p>{change.mode === "online" ? change.meeting_url : change.location}</p></Card>}<SectionTitle>变更影响摘要</SectionTitle><div className="impact-grid"><Card tone="violet"><b>{changePreview.impactSummary?.rescheduledTaskCount || 0} 项</b><p>待办截止时间重算</p></Card><Card tone="green"><b>{changePreview.impactSummary?.completedPreservedCount || 0} 项</b><p>已完成任务保留</p></Card><Card tone="blue"><b>{changePreview.impactSummary?.reminderCount || 0} 个</b><p>提醒按新时间重建</p></Card><Card><b>V{changePreview.baseVersion}</b><p>旧版本保留可恢复</p></Card></div>{modeChanged && <><Card tone="amber"><b>旧场景任务退出当前计划</b><p>{removedKinds}</p></Card><Card tone="green"><b>生成新场景任务</b><p>{addedKinds}</p></Card></>}{changePreview.conflicts?.length > 0 && <Card tone="red"><b>时间冲突必须人工确认</b>{changePreview.conflicts.map((item: Item) => <p key={item.id}>{item.severity === "direct" ? "面试时间重叠" : "到场/入会缓冲重叠"}：{item.company} · {item.role}<br />{fmt(item.starts_at, item.timezone)}</p>)}<label className="confirm-check"><input type="checkbox" checked={conflictsAcknowledged} onChange={(event) => setConflictsAcknowledged(event.target.checked)} />我已核对冲突，仍要应用这次变更</label></Card>}<SectionTitle>请确认新的准备任务</SectionTitle>{changePreview.tasks.map((task: Item) => <Task key={`${task.lineage_key}-${task.due_at}`} task={task} timezone={change.timezone} />)}<SectionTitle>请确认新的提醒时间</SectionTitle>{changePreview.reminders.length ? changePreview.reminders.map((item: Item) => <Card key={item.channel} tone="blue"><b>{item.channel === "in_app" ? "应用内提醒" : item.channel === "browser" ? "网页通知" : "ICS 日历事件"}</b><p>{fmt(item.scheduled_at, change.timezone)} · {timeZoneLabel(change.timezone)}</p></Card>) : <Card tone="amber"><b>当前没有已启用提醒</b><p>应用变更后可在提醒设置中重新启用。</p></Card>}<Button onClick={async () => { try { await act("applyChange", { interviewId: active.id, previewId: changePreview.previewId, conflictsAcknowledged }); setChangePreview(null); setHistory(["interviews"]); setView("detail"); notify(`已创建并启用信息与计划版本 V${changePreview.version}`); } catch {} }} disabled={busy || (changePreview.conflicts?.length > 0 && !conflictsAcknowledged)} disabledReason="请先确认时间冲突">{changePreview.conflicts?.length > 0 && !conflictsAcknowledged ? "确认冲突后才能应用" : "确认以上任务与提醒并应用"}</Button></>}

    {view === "reflection" && active && <>
      <Header title={`${active.round_name || "本轮"} · 面试复盘`} back={back} />
      <Card tone="amber"><b>录音与隐私</b><p>建议只录制面试结束后的个人口述复盘。如录到面试官或其他人的声音，请先获得对方许可。</p></Card>
      <div className="recording-panel">
        <div className="recording-status"><span className={recording ? "recording-dot active" : "recording-dot"} /><div><b>{recording ? recordingPaused ? "录音已暂停" : "正在录音" : audioSourceId ? "录音已保存" : "口述本轮面试经过"}</b><small>{Math.floor(recordingSeconds / 60).toString().padStart(2, "0")}:{(recordingSeconds % 60).toString().padStart(2, "0")} · 最长 5 分钟</small></div></div>
        {recording ? <div className="split-actions"><Button kind="secondary" onClick={toggleRecordingPause}>{recordingPaused ? "继续录音" : "暂停"}</Button><Button onClick={stopRecording}>停止并保存</Button></div> : <Button onClick={startRecording} disabled={busy}>开始录音</Button>}
        <label className="audio-upload"><input type="file" accept="audio/webm,audio/ogg,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/aac,.mp3,.m4a,.wav,.webm,.ogg" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadReflectionAudio(file); event.currentTarget.value = ""; }} /><span>或上传已有录音</span></label>
      </div>
      {audioSourceId && <Card tone="blue"><b>{audioName || "本轮复盘录音"}</b><p>录音与本轮绑定；切换到下一轮后仍可回来播放、转写或删除。</p>{audioUrl ? <audio className="reflection-audio" controls src={audioUrl} /> : <Button kind="secondary" onClick={loadAudioPreview}>加载并播放录音</Button>}<div className="split-actions"><Button onClick={transcribeReflectionRecording} disabled={busy}>{busy ? "正在转写…" : "AI 转写到文字"}</Button><Button kind="danger" onClick={removeReflectionAudio}>删除录音</Button></div></Card>}
      <h2>刚才聊了什么？</h2>
      <textarea className="large-input" rows={8} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="可输入文字，也可先录音或上传录音，再让 AI 转写。请核对问题、回答、感受与后续行动…" />
      <label className={`ai-analysis-choice ${useAIReflection ? "selected" : ""} ${data?.system.aiConfigured ? "" : "disabled"}`}>
        <input type="checkbox" checked={useAIReflection} disabled={!data?.system.aiConfigured || busy} onChange={(event) => setUseAIReflection(event.target.checked)} />
        <span><b>使用 AI 分析本轮复盘（可选）</b><small>{data?.system.aiConfigured ? `开启后将复盘文字发送给 ${data.system.model || "已连接模型"}，生成总结与行动建议；关闭时仅在本地整理并保存。` : "当前未连接分析模型，仍可本地保存复盘；录音转写需单独点击。"}</small></span>
      </label>
      {reflection && <><SectionTitle>请确认整理结果</SectionTitle><Card tone="violet"><b>总结</b><p>{reflection.summary}</p></Card><Card tone="violet"><b>后续行动</b><p>{reflection.actions}</p></Card></>}
      {!reflection && !notes.trim() && <ActionHint>先输入复盘内容，或录音并转写；是否使用模型分析由你决定。</ActionHint>}
      <div className="bottom-actions">{!reflection ? <Button onClick={async () => { try { await act("saveReflection", { interviewId: active.id, notes, useAI: useAIReflection }); await load(); notify(useAIReflection ? "AI 分析已完成，请确认结果" : "本轮复盘已本地整理并保存"); } catch {} }} disabled={!notes.trim() || busy} disabledReason={!notes.trim() ? "请先输入或转写复盘内容" : "正在保存复盘"}>{busy ? (useAIReflection ? "正在分析…" : "正在保存…") : (useAIReflection ? "使用 AI 分析并保存" : "仅保存本轮复盘")}</Button> : <><Button onClick={createNextRound}>推进到下一轮面试</Button><Button kind="secondary" onClick={() => go("memory")}>本轮结束，保存偏好并归档</Button></>}<Button kind="ghost" onClick={() => go("memory")}>暂时跳过复盘</Button></div>
    </>}

    {view === "memory" && active && <><Header title="保存偏好记忆" back={back} /><p className="muted">只有勾选的偏好会进入后续计划；保存偏好不会归档本轮。归档只能在已完成详情页主动操作。</p><Card tone={memoryChoices.reminder_offset ? "green" : "default"} onClick={() => setMemoryChoices((items) => ({ ...items, reminder_offset: !items.reminder_offset }))}><div className="row"><div><b>默认提前 {reminderOffset} 分钟提醒</b><p>来源：本次提醒设置</p></div><Pill tone={memoryChoices.reminder_offset ? "green" : "gray"}>{memoryChoices.reminder_offset ? "已选择" : "不保存"}</Pill></div></Card>{active.mode === "offline" && <Card tone={memoryChoices.route_buffer ? "green" : "default"} onClick={() => setMemoryChoices((items) => ({ ...items, route_buffer: !items.route_buffer }))}><div className="row"><div><b>线下面试预留 30 分钟到达缓冲</b><p>来源：本次面试计划</p></div><Pill tone={memoryChoices.route_buffer ? "green" : "gray"}>{memoryChoices.route_buffer ? "已选择" : "不保存"}</Pill></div></Card>}<div className="bottom-actions"><Button onClick={async () => { const items = [{ type: "reminder_offset", value: String(reminderOffset), enabled: memoryChoices.reminder_offset }, ...(active.mode === "offline" ? [{ type: "route_buffer", value: "30", enabled: memoryChoices.route_buffer }] : [])].filter((item) => item.enabled); try { if (items.length) await act("saveMemories", { interviewId: active.id, items }); setHistory(["interviews"]); setView("detail"); notify(items.length ? "偏好已保存，本轮保持已完成" : "未保存偏好，本轮保持已完成"); } catch {} }}>保存偏好并返回</Button><Button kind="ghost" onClick={() => { setHistory(["interviews"]); setView("detail"); notify("未保存长期偏好，本轮保持已完成"); }}>不保存，返回已完成详情</Button></div></>}

    {view === "reminders" && <>
      <Header title="提醒" />
      {!activeReminders.length ? <Empty title="还没有进行中的提醒" body="确认并启用一份准备计划后，提醒会显示在这里。" action="查看面试" onAction={() => nav("interviews")} /> : activeReminders.map((item) => {
        const interview = data?.interviews.find((entry) => entry.id === item.interview_id);
        const reminderAction = item.channel === "ics" ? () => downloadICS(item.interview_id) : item.status === "due" ? () => act("markReminderDelivered", { interviewId: item.interview_id, reminderId: item.id }).then(() => notify("提醒已标记为已读")).catch(() => {}) : undefined;
        const channelName = item.channel === "in_app" ? "应用内提醒" : item.channel === "browser" ? "网页通知" : "ICS 日历文件";
        return <Card key={item.id} tone={item.status === "due" || item.status === "paused" ? "amber" : "default"} onClick={reminderAction}><div className="row"><div><b>{interview?.company || "面试"} · {interview?.role || "待确认岗位"}</b><p>{channelName} · {item.detail}</p><small>{fmt(item.scheduled_at, interview?.timezone)} · {timeZoneLabel(interview?.timezone)}</small></div><Pill tone={item.status === "due" || item.status === "paused" ? "amber" : item.status === "ready" ? "blue" : "gray"}>{item.status === "due" ? "现在提醒" : item.status === "paused" ? "已暂停" : item.status === "ready" ? "点击下载" : item.status === "delivered" ? "已触达" : "已计划"}</Pill></div></Card>;
      })}
      {cancelledReminderCount > 0 && <Card><b>{cancelledReminderCount} 个历史提醒已自动结束</b><p>对应面试已经完成或归档，不再触达。</p></Card>}
      <Card tone="amber"><b>网页通知仅在页面运行时触达</b><p>{typeof Notification !== "undefined" ? `当前权限：${Notification.permission}。关闭 ReadyDay 后，请以系统日历提醒为准。` : "当前浏览器不支持；请使用 ICS 加入系统日历。"}</p></Card>
      <Button kind="secondary" onClick={enableBrowserNotification}>开启当前页面的网页通知</Button>
      <Bottom active="reminders" nav={nav} />
    </>}

    {view === "privacy" && <><Header title="我的" />
      <SectionTitle>Public Beta</SectionTitle><Card tone="blue"><div className="row"><div><b>今日 AI 额度</b><p>北京时间每天 00:00 恢复；设置恢复码后额度提高。</p></div><Pill tone="blue">{data?.system.usage.remaining ?? 0} / {data?.system.usage.limit ?? 0}</Pill></div></Card>
      <SectionTitle>参与改进</SectionTitle><Card tone="green" onClick={() => go("feedback")}><div className="row"><div><b>提交体验反馈</b><p>告诉我们哪一步顺畅、哪一步卡住；不会上传你的通知或 JD 原文。</p></div><Pill>约 1 分钟</Pill></div></Card>
      <SectionTitle>账号与同步</SectionTitle><Card tone={data?.user.recoveryBound ? "green" : "blue"} onClick={() => go("recovery")}><div className="row"><div><b>{data?.user.recoveryBound ? `恢复码已设置 · 尾号 ${data.user.recoveryHint}` : "设置恢复码"}</b><p>{data?.user.recoveryBound ? "可在其他设备输入恢复码找回当前数据。" : "无需手机号；建议现在设置，避免清理浏览器后无法找回。"}</p></div><Pill tone={data?.user.recoveryBound ? "green" : "blue"}>{data?.user.recoveryBound ? "可恢复" : "推荐"}</Pill></div></Card>
      {(data?.system.smsConfigured || data?.user.phoneBound) && <Card tone={data?.user.phoneBound ? "green" : "default"} onClick={data?.user.phoneBound ? undefined : () => go("phone")}><div className="row"><div><b>{data?.user.phoneBound ? `手机号已绑定 · 尾号 ${data.user.phoneLast4}` : "绑定手机号（可选）"}</b><p>手机号不是使用 ReadyDay 的前置条件。</p></div><Pill tone={data?.user.phoneBound ? "green" : "gray"}>{data?.user.phoneBound ? "已绑定" : "可选"}</Pill></div></Card>}
      <SectionTitle>已保存的偏好</SectionTitle>{data?.memories.length ? data.memories.map((item) => <Card key={item.id}><div className="row"><div><b>{item.type === "reminder_offset" ? "默认提醒时间" : item.type === "route_buffer" ? "线下路线缓冲" : item.type}</b><p>{item.value} 分钟</p></div><Pill tone={item.enabled ? "green" : "gray"}>{item.enabled ? "启用中" : "已停用"}</Pill></div><div className="split-actions"><Button kind="secondary" onClick={() => act("toggleMemory", { memoryId: item.id }).catch(() => {})}>{item.enabled ? "停用" : "启用"}</Button><Button kind="danger" onClick={async () => { if (!window.confirm("确定删除这项长期偏好吗？")) return; try { await act("deleteMemory", { memoryId: item.id }); } catch {} }}>删除</Button></div></Card>) : <Card><p>还没有保存长期偏好。</p></Card>}
      <SectionTitle>隐私与数据</SectionTitle><Card onClick={() => go("privacy-policy")}><b>隐私与数据说明</b><p>查看处理目的、第三方服务、保存方式和你的数据权利。</p></Card><Card onClick={exportData}><b>导出我的数据</b><p>下载包含面试、计划、提醒、复盘和操作历史的 JSON 文件。</p></Card><Card onClick={() => go("sources")}><b>来源文件</b><p>{data?.sources.length || 0} 份 · 可预览或单独删除</p></Card><Card onClick={() => { setHistoryGlobal(true); go("history"); }}><b>全局操作历史</b><p>{data?.auditLogs.length || 0} 条记录 · 覆盖所有面试</p></Card><Card tone="red"><b>删除当前账号的体验数据</b><p>删除面试、文件、任务、偏好与反馈；恢复码本身不会自动分享给任何人。</p><Button kind="danger" onClick={async () => { if (!window.confirm("确定删除当前体验的全部 ReadyDay 数据吗？")) return; try { await act("reset"); setSelected(""); setPrivacyAccepted(false); localStorage.removeItem("readyday-privacy-v1"); setEntered(false); setView("today"); notify("体验数据已清空"); } catch {} }}>清空我的体验数据</Button></Card><Bottom active="privacy" nav={nav} /></>}

    {view === "recovery" && <><Header title="恢复码与跨设备同步" back={back} />{recoveryCode && <Card tone="green"><b>请立即保存这组恢复码</b><p className="recovery-code">{recoveryCode}</p><p>为了保护账号，ReadyDay 之后不会再次显示完整恢复码。丢失后只能在当前设备重新生成。</p><Button kind="secondary" onClick={() => navigator.clipboard.writeText(recoveryCode).then(() => notify("恢复码已复制")).catch(() => notify("请长按恢复码手动复制"))}>复制恢复码</Button></Card>}<Card tone={data?.user.recoveryBound ? "green" : "blue"}><b>{data?.user.recoveryBound ? `当前账号已有恢复码 · 尾号 ${data.user.recoveryHint}` : "为当前数据生成恢复码"}</b><p>恢复码可代替手机号，在其他设备找回面试、计划、提醒和复盘。请勿发送给他人。</p><Button onClick={() => { if (data?.user.recoveryBound && !window.confirm("生成新恢复码后，旧恢复码会立即失效。继续吗？")) return; recoveryAct(data?.user.recoveryBound ? "rotate" : "create"); }} disabled={busy || !data?.system.recoveryConfigured} disabledReason="账号恢复服务尚未配置">{busy ? "正在生成…" : data?.user.recoveryBound ? "重新生成恢复码" : "生成恢复码"}</Button></Card><SectionTitle>在这台设备恢复已有数据</SectionTitle><label className="field-label">输入恢复码<input autoCapitalize="characters" autoComplete="off" value={recoveryInput} onChange={(event) => setRecoveryInput(event.target.value.toUpperCase().replace(/[^A-Z2-9-]/g, "").slice(0, 24))} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" /></label>{error && <p className="error-text">{error}</p>}<Button onClick={() => recoveryAct("recover")} disabled={busy || recoveryInput.replace(/-/g, "").length !== 20} disabledReason="请输入完整的 20 位恢复码">{busy ? "正在恢复…" : "恢复并切换到已有数据"}</Button><ActionHint>连续错误尝试会被限流。恢复成功后，当前设备将使用被恢复账号的数据。</ActionHint></>}

    {view === "privacy-policy" && <><Header title="隐私与数据说明" back={back} /><p className="muted">版本：Public Beta V1 · 2026-08-27</p><Card tone="blue"><b>你始终拥有最终确认权</b><p>ReadyDay 不会把 AI 解析结果直接当成真实面试信息。公司、岗位、时间、方式、地点与链接需要由你核对后确认。</p></Card><SectionTitle>处理哪些数据</SectionTitle><Card><b>你主动提供的内容</b><p>面试通知、岗位 JD、面试信息、准备任务、提醒设置、复盘、长期偏好，以及你主动填写的反馈和可选联系方式。</p></Card><SectionTitle>为什么处理</SectionTitle><Card><p>用于解析通知和 JD、生成准备计划、保持改期前后数据一致、创建提醒、恢复账号数据以及改进产品体验，不用于广告画像。</p></Card><SectionTitle>第三方服务</SectionTitle><Card><b>阿里云百炼</b><p>当你使用 AI 解析或生成计划时，相关文本、图片或 PDF 会发送给阿里云百炼处理。</p></Card><Card><b>Cloudflare / Sites</b><p>用于托管程序、结构化数据和你上传的私有文件。上传内容不会作为公开网页展示。</p></Card><SectionTitle>保存与删除</SectionTitle><Card><p>当前 Beta 会保存数据，直到你删除单个来源、删除面试或在“我的”中清空体验数据。反馈联系方式仅用于回访。你可以随时导出结构化数据；导出文件不包含 R2 中的二进制原文件。</p></Card><SectionTitle>提醒边界</SectionTitle><Card tone="amber"><p>网页通知仅在页面运行时触达；系统日历事件由手机日历管理，ReadyDay 无法远程修改或删除已导入的日历事件。</p></Card><Button kind="secondary" onClick={back}>返回</Button></>}

    {view === "feedback" && <><Header title="体验反馈" back={back} /><p className="muted">这条反馈会用于改进 ReadyDay。我们只保存你主动填写的内容，不会附带面试通知、JD 原文或上传文件。</p><SectionTitle>整体体验</SectionTitle><div className="rating-row" role="radiogroup" aria-label="体验评分">{[1,2,3,4,5].map((rating) => <button key={rating} type="button" className={feedbackRating === rating ? "selected" : ""} onClick={() => setFeedbackRating(rating)} role="radio" aria-checked={feedbackRating === rating}>{rating}<small>{rating === 1 ? "很难用" : rating === 5 ? "很好用" : ""}</small></button>)}</div><label className="field-label">最想反馈哪一步<select value={feedbackStage} onChange={(event) => setFeedbackStage(event.target.value)}><option value="first_use">首次进入与理解产品</option><option value="import_parse">导入通知与 AI 解析</option><option value="plan_reminder">准备计划与提醒</option><option value="change_recovery">改期、冲突与恢复</option><option value="overall">整体体验</option></select></label><label className="field-label">发生了什么<textarea rows={7} maxLength={1000} value={feedbackMessage} onChange={(event) => setFeedbackMessage(event.target.value)} placeholder="例如：我想补充 JD，但没有立刻找到入口……" /><small>{feedbackMessage.length} / 1000</small></label><label className="field-label">联系方式（可选）<input maxLength={120} value={feedbackContact} onChange={(event) => setFeedbackContact(event.target.value)} placeholder="邮箱、微信或手机号；仅用于回访" /></label>{error && <p className="error-text">{error}</p>}<Button onClick={async () => { try { await act("submitFeedback", { rating: feedbackRating, stage: feedbackStage, message: feedbackMessage, contact: feedbackContact }); setFeedbackRating(0); setFeedbackStage("overall"); setFeedbackMessage(""); setFeedbackContact(""); setView("privacy"); notify("谢谢，反馈已提交"); } catch {} }} disabled={busy || !feedbackRating || feedbackMessage.trim().length < 5} disabledReason={!feedbackRating ? "请先选择体验评分" : "请至少填写 5 个字符"}>{busy ? "正在提交…" : "提交反馈"}</Button><ActionHint>如需撤回，请在“我的”中清空体验数据；这会同时删除当前账号的反馈。</ActionHint></>}

    {view === "phone" && <><Header title="绑定或恢复手机号" back={back} /><p className="muted">验证成功后，当前浏览器里的面试、文件、任务和偏好会合并到该手机号账号。</p>{!data?.system.smsConfigured && <Card tone="amber"><b>短信服务尚未配置</b><p>需要先在阿里云短信服务中配置签名、验证码模板和专用访问凭证；ReadyDay 不会使用固定验证码代替真实短信。</p></Card>}<label className="field-label">中国大陆手机号<input inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value.replace(/[^\d+\s-]/g, ""))} placeholder="请输入 11 位手机号" /></label>{phoneChallenge && <><ActionHint tone="success">验证码已发送至 {phoneMasked}，5 分钟内有效。</ActionHint><label className="field-label">短信验证码<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={phoneCode} onChange={(event) => setPhoneCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="请输入 6 位验证码" /></label></>}{error && <p className="error-text">{error}</p>}<div className="bottom-actions">{phoneChallenge ? <><Button onClick={() => phoneAct("verifyCode")} disabled={phoneCode.length !== 6 || busy} disabledReason="请输入完整的 6 位验证码">{busy ? "正在验证…" : "验证并合并当前数据"}</Button><Button kind="ghost" onClick={() => phoneAct("sendCode")} disabled={busy}>重新发送验证码</Button></> : <Button onClick={() => phoneAct("sendCode")} disabled={!data?.system.smsConfigured || !/^1[3-9]\d{9}$/.test(phone.replace(/[\s-]/g, "")) || busy} disabledReason={!data?.system.smsConfigured ? "请先配置阿里云短信服务" : "请输入有效手机号"}>{busy ? "正在发送…" : "发送验证码"}</Button>}</div><Card><b>隐私说明</b><p>发送验证码时手机号会传给阿里云短信服务；ReadyDay 仅保存不可逆手机号标识和尾号，不在业务数据库保存完整手机号。</p></Card></>}

    {view === "sources" && <><Header title="来源文件" back={back} />{data?.sources.length ? data.sources.map((item) => { const interview = data.interviews.find((entry) => entry.id === item.interview_id); return <Card key={item.id}><div className="row"><div><b>{item.filename}</b><p>{interview ? `${interview.company || "待确认公司"} · ${interview.role || "待确认岗位"}` : item.status === "parse_failed" ? "解析失败 · 可返回导入页重试" : "尚未关联面试记录"}</p><small>{item.content_type} · {new Date(item.created_at).toLocaleString("zh-CN")}</small></div><button className="text-link danger-link" onClick={async () => { if (!window.confirm(`删除 ${item.filename}？结构化面试信息会保留，但之后无法对照原文件。`)) return; try { await act("deleteSource", { sourceId: item.id }); notify("来源文件已删除"); } catch {} }}>删除</button></div>{item.content_type === "text/plain" ? <pre className="source-copy">{item.source_text}</pre> : <Button kind="secondary" onClick={() => openSource(item.id)}>打开原文件</Button>}</Card>; }) : <Empty title="没有来源文件" body="上传的截图、PDF 和文本会显示在这里。" action="导入通知" onAction={() => setView("import")} />}</>}

    {view === "history" && <><Header title={historyInterview ? `${historyInterview.company || "面试"} · 版本历史` : "全局操作历史"} back={back} />{historyInterview && historyVersions.length > 0 && <><p className="muted">历史版本只读。准备中记录可将旧版本恢复为新的计划草稿；已完成和归档记录仅供查看。</p>{historyVersions.map((item) => { let snapshot: Item = {}; try { snapshot = JSON.parse(item.snapshot || "{}"); } catch {} const isCurrent = Number(item.version) === Number(historyInterview.current_version); const versionTasks = data?.taskVersions.filter((task) => task.interview_id === historyInterview.id && Number(task.plan_version) === Number(item.version)) || []; return <Card key={item.id} tone={isCurrent ? "green" : "default"}><div className="row"><div><b>V{item.version} · {reasonName(item.reason)}</b><p>{fmt(snapshot.starts_at, snapshot.timezone)} · {modeLabel(snapshot.mode)} · {snapshot.timezone || defaultTimeZone}</p><small>{new Date(item.created_at).toLocaleString("zh-CN")}</small></div><Pill tone={isCurrent ? "green" : "gray"}>{isCurrent ? "当前" : "历史"}</Pill></div><div className="version-tasks">{versionTasks.map((task) => <p key={task.id}>• {task.title} · {task.status === "completed" ? "已完成" : fmt(task.due_at, snapshot.timezone)}</p>)}</div>{!isCurrent && !["completed", "archived"].includes(historyInterview.status) && <Button kind="secondary" onClick={async () => { if (!window.confirm(`将 V${item.version} 恢复为新的计划草稿？`)) return; try { await act("restoreVersion", { interviewId: historyInterview.id, version: item.version }); setHistory(["interviews"]); setView("plan"); notify("历史版本已恢复为新草稿"); } catch {} }}>恢复为新草稿</Button>}</Card>; })}</>}{data?.auditLogs.filter((item) => !historyInterview || item.interview_id === historyInterview.id).length ? <><SectionTitle>操作记录</SectionTitle>{data.auditLogs.filter((item) => !historyInterview || item.interview_id === historyInterview.id).map((item) => { const interview = data.interviews.find((entry) => entry.id === item.interview_id); return <Card key={item.id}><b>{actionName(item.action)}</b><p>{historyInterview ? "" : `${interview?.company || "系统"} · `}{new Date(item.created_at).toLocaleString("zh-CN")}</p></Card>; })}</> : <Card><p>暂无操作记录。</p></Card>}</>}

    {view === "error" && <><Header title="解析遇到问题" back={back} /><div className="center-state error"><div className="error-orbit">!</div><h2>没有生成伪造结果</h2><p>原始输入和上传文件仍然保留</p></div><Card tone="red"><b>{friendlyRequestError(error, "解析暂时失败")}</b><p>你可以重试，也可以直接进入完整的手工录入流程。</p></Card><Button onClick={() => setView("import")}>返回并重试</Button><Button kind="secondary" onClick={startManual}>保留来源并手工录入</Button></>}
  </div>{bottomActive && <Bottom active={bottomActive} nav={nav} />}{reminderPauseConfirm && <div className="rd-sheet-backdrop"><button className="rd-sheet-dismiss-layer" onClick={() => setReminderPauseConfirm(false)} aria-label="关闭暂停提醒确认框" /><section ref={pauseDialogRef} className="rd-sheet" role="dialog" aria-modal="true" aria-labelledby="pause-reminder-title" aria-describedby="pause-reminder-description" tabIndex={-1}><div className="rd-sheet-handle" /><h2 id="pause-reminder-title">暂停这场面试的提醒？</h2><p id="pause-reminder-description">仅暂停 ReadyDay 的应用内和网页通知。任务、计划和面试记录不会删除。</p><Card tone="amber"><b>系统日历需单独管理</b><p>已添加到手机日历的事件不受本次操作影响；如需调整，请前往手机日历处理。</p></Card><Button onClick={pauseReminders} disabled={busy}>{busy ? "正在暂停…" : "确认暂停"}</Button><Button kind="secondary" onClick={() => setReminderPauseConfirm(false)}>取消</Button></section></div>}</section><aside className="experience-panel"><Pill>{data?.system.aiConfigured ? "百炼已连接" : "模型待连接"}</Pill><h2>每一步都可核对，<br />每次变化都可恢复。</h2><p>缺失信息不会被自动补成真实值；改期会生成新的信息与计划版本；提醒会明确区分“计划、到期、触达”。</p><ol><li>输入文本或上传真实文件</li><li>逐字段对照来源并补全必填项</li><li>编辑计划并选择提醒方式</li><li>改期后查看任务替换与版本历史</li></ol><button className="panel-link" onClick={() => setEntered(false)}>查看产品说明</button></aside></main>;
}

function Header({ title, back, step, action, onAction }: { title: string; back?: () => void; step?: string; action?: string; onAction?: () => void }) { return <header className="screen-header"><div className="header-title">{back && <button className="back-button" onClick={back}>‹</button>}<h1>{title}</h1></div>{step && <Pill tone="gray">{step}</Pill>}{action && <button className="text-link" onClick={onAction}>{action}</button>}</header>; }
function SectionTitle({ children }: { children: React.ReactNode }) { return <h2 className="section-title">{children}</h2>; }
function ActionHint({ children, tone = "default" }: { children: React.ReactNode; tone?: "default" | "success" }) { return <p className={`action-hint ${tone}`}>{children}</p>; }
function Evidence({ value }: { value?: string }) { return value ? <small className="field-evidence">来源：{value}</small> : null; }
function Field({ label, value, onChange, confidence, evidence, warn = false }: { label: string; value: string; onChange: (value: string) => void; confidence?: number; evidence?: string; warn?: boolean }) { return <label className={`field-label ${warn || (confidence !== undefined && confidence < 0.7) ? "warn" : ""}`}>{label}<input value={value || ""} onChange={(event) => onChange(event.target.value)} />{confidence !== undefined && <small>解析置信度 {Math.round(confidence * 100)}%</small>}<Evidence value={evidence} /></label>; }
function DateField({ label, value, timezone = defaultTimeZone, onChange, evidence, warn = false }: { label: string; value: string; timezone?: string; onChange: (value: string) => void; evidence?: string; warn?: boolean }) { return <label className={`field-label ${warn ? "warn" : ""}`}>{label}<input type="datetime-local" value={inputTime(value, timezone)} onInput={(event) => event.currentTarget.value && onChange(fromInputTime(event.currentTarget.value, timezone))} /><small>时区：{timeZoneLabel(timezone)}</small><Evidence value={evidence} /></label>; }
function SelectField({ label, value, onChange, options, evidence, warn = false }: { label: string; value: string; onChange: (value: string) => void; options: Array<{ value: string; label: string }>; evidence?: string; warn?: boolean }) { return <label className={`field-label ${warn ? "warn" : ""}`}>{label}<select value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><Evidence value={evidence} /></label>; }
function Task({ task, timezone = defaultTimeZone, context, onClick, onEdit }: { task: Item; timezone?: string; context?: string; onClick?: () => void; onEdit?: () => void }) { const marker = task.status === "completed" ? "✓" : task.status === "cancelled" ? "—" : ""; return <Card tone={task.status === "cancelled" ? "amber" : "default"}><div className="task-line">{onClick ? <button className={`check ${task.status === "completed" ? "done" : ""}`} onClick={onClick} aria-label={task.status === "completed" ? `将“${task.title}”恢复为待完成` : `将“${task.title}”标记完成`}><span>{marker}</span></button> : <span className={`check static ${task.status === "completed" ? "done" : ""}`} aria-hidden="true"><span>{marker}</span></span>}<div className="task-copy">{context && <small>{context}</small>}<b>{task.title}</b><p>{task.status === "completed" ? "已完成" : task.status === "cancelled" ? task.reason : `${fmt(task.due_at, timezone)} · ${timeZoneLabel(timezone)}`}</p>{task.reason && task.status !== "cancelled" && <small className="task-reason">{task.reason}</small>}</div>{onEdit && <button className="text-link" onClick={onEdit}>编辑</button>}</div></Card>; }
function TaskEditor({ task, timezone = defaultTimeZone, setTask, onSave, onDelete }: { task: Item; timezone?: string; setTask: (task: Item) => void; onSave: () => void; onDelete: () => void }) { return <Card tone="blue"><Field label="任务名称" value={task.title} onChange={(value) => setTask({ ...task, title: value })} warn={!task.title.trim()} /><DateField label="截止时间" value={task.due_at} timezone={timezone} onChange={(value) => setTask({ ...task, due_at: value })} /><Field label="安排原因" value={task.reason || ""} onChange={(value) => setTask({ ...task, reason: value })} />{!task.title.trim() && <ActionHint>任务名称不能为空，补全后才能保存。</ActionHint>}<div className="split-actions"><Button onClick={onSave} disabled={!task.title.trim()} disabledReason="请先填写任务名称">保存</Button><Button kind="danger" onClick={onDelete}>删除</Button></div></Card>; }
function Empty({ title, body, action, onAction }: { title: string; body: string; action: string; onAction: () => void }) { return <div className="empty-state"><span>＋</span><h2>{title}</h2><p>{body}</p><Button onClick={onAction}>{action}</Button></div>; }
function Bottom({ active, nav }: { active: string; nav: (view: View) => void }) { return <nav className="rd-bottom"><button className={active === "today" ? "active" : ""} onClick={() => nav("today")}><i />今天</button><button className={active === "interviews" ? "active" : ""} onClick={() => nav("interviews")}><i />面试</button><button className={active === "reminders" ? "active" : ""} onClick={() => nav("reminders")}><i />提醒</button><button className={active === "privacy" ? "active" : ""} onClick={() => nav("privacy")}><i />我的</button></nav>; }
function reasonName(reason: string) { return ({ confirmed_information: "信息确认", user_confirmed_change: "确认变更", legacy_backfill: "历史版本补全" } as Record<string, string>)[reason] || (reason.startsWith("restored_from_v") ? `从 V${reason.replace("restored_from_v", "")} 恢复` : reason); }
function actionName(action: string) { return ({ source_uploaded: "上传来源文件", parse_completed: "完成通知解析", parse_failed: "解析失败并保留来源", manual_entry_started: "开始手工录入", information_confirmed: "确认面试信息", task_updated: "编辑准备任务", day_check_updated: "更新面试日检查", plan_enabled: "启用计划与提醒", reminders_paused: "暂停本场提醒", reminders_resumed: "恢复本场提醒", change_preview_created: "生成变更预览", change_applied: "应用面试变更", version_restored: "恢复历史版本", interview_completed: "标记面试完成", completion_undone: "撤销面试完成", reflection_saved: "保存面试复盘", memories_confirmed: "确认长期偏好", interview_archived: "完成归档", phone_code_sent: "发送手机号验证码", phone_bound: "绑定或恢复手机号", recovery_code_created: "创建恢复码", recovery_code_rotated: "更新恢复码", account_recovered: "通过恢复码恢复账号", recovery_attempt_failed: "恢复码验证失败", feedback_submitted: "提交体验反馈" } as Record<string, string>)[action] || action; }
