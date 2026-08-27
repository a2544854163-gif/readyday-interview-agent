# 为 ReadyDay 做贡献

感谢你帮助 ReadyDay 变得更可靠。开始前请先搜索已有 Issue，避免重复工作。

## 提交问题

- 缺陷：写明设备、浏览器、复现步骤、预期结果和实际结果。
- 体验建议：写明所在流程（导入、核对、计划、提醒、改期或复盘）以及真实目标。
- 不要上传真实面试通知、JD、手机号、会议链接、API Key 或其他隐私数据。
- 安全问题不要公开提交，请按 `SECURITY.md` 报告。

## 本地开发

1. Fork 并克隆仓库。
2. 复制 `.env.example` 为 `.env.local`，只在本机填写自己的凭证。
3. 运行 `npm install` 与 `npm run dev`。
4. 提交前运行 `npm run lint` 和 `npm test`。

Pull Request 应聚焦一个问题，说明用户影响、数据变化、失败兜底和验证结果。涉及 D1 Schema 时，必须同时提交 Drizzle 迁移文件。
