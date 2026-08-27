import type { Metadata } from "next";
import { ReadyDayApp } from "./readyday-app";

export const metadata: Metadata = { title:"ReadyDay｜可体验原型", description:"导入通知、核对信息、生成计划、创建提醒、处理改期并完成复盘。" };
export default function Home(){ return <ReadyDayApp/>; }
