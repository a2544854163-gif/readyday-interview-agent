import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReadyDay｜校招面试任务 AI Agent",
  description: "把面试通知变成经过确认的面试记录、准备计划和提醒。",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
