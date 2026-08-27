import type { Metadata } from "next";
import { ReadyDayApp } from "./readyday-app";

export const metadata: Metadata = { title:"ReadyDay｜校招面试任务 AI Agent", description:"导入面试通知和岗位 JD，核对 AI 解析结果，生成准备计划、提醒，并处理改期与复盘。" };
export default function Home(){ return <ReadyDayApp/>; }
