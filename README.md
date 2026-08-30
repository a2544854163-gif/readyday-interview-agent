# ReadyDay｜校招面试任务 AI Agent

ReadyDay 将截图、PDF 或文本形式的面试通知，转化为经过用户确认的面试记录、岗位准备计划和提醒，并在多轮推进、补充 JD、改期、面试日与录音复盘阶段保持信息一致。

当前版本为 V0.3.0 Public Beta。产品默认允许游客直接使用；设置恢复码后，可在其他设备找回同一份数据，不依赖手机号或企业短信资质。

[体验正式版](https://readyday-interview-agent.a2544854163.chatgpt.site)

## 开源范围

ReadyDay 以 MIT License 开源，公开前端、后端、数据库 Schema、迁移、自动化检查和自部署说明。任何人都可以使用、修改和分发代码。

以下内容不会进入公开仓库：阿里云百炼 API Key、短信凭证、托管平台令牌、生产数据库、用户上传文件和用户反馈。`package.json` 中保留 `private: true` 只是防止误发布到 npm，不影响仓库的开源许可。

## 已实现的核心闭环

1. 导入面试通知或岗位 JD：支持文本、图片与 PDF。
2. 使用阿里云百炼解析，展示字段证据、置信度和缺失项。
3. 用户校正并确认面试信息，生成可编辑的准备计划。
4. 启用应用内提醒、页面运行时浏览器通知或下载 ICS。
5. 在改期前预览时间冲突、任务截止和提醒变化。
6. 将面试信息、JD 快照和计划按版本绑定，可从历史版本创建新草稿。
7. 完成面试后可在程序内录音或上传录音，经 AI 转写后生成复盘。
8. 同一求职进程支持多轮面试；每轮通知、线上会议信息、任务、提醒、录音与复盘独立保存，并可从轮次时间线回溯。
9. 在“我的 → 提交体验反馈”中提交评分、使用阶段和问题描述；联系方式完全可选，不会自动附带通知或 JD 原文。
10. 在“我的 → 恢复码与跨设备同步”中生成 20 位高强度恢复码，并可在新设备恢复数据。
11. 匿名用户和已设置恢复码的用户使用不同的每日 AI 配额，单账号并发任务和全站日调用量均受保护。
12. 在“我的 → 隐私与数据”中查看处理说明、导出结构化数据或删除体验数据。

暂停单场面试提醒只影响 ReadyDay 的应用内和网页通知，不删除任务、计划或面试记录，也不会修改已经写入系统日历的事件。

## 技术结构

- 前端：React 19、vinext、TypeScript
- 持久化：Cloudflare D1
- 私有来源文件：Cloudflare R2
- AI：阿里云百炼 DashScope，通知/JD 分流解析与 Qwen3-ASR 录音转写
- 手机号验证：阿里云短信，可选配置
- 部署：OpenAI Sites / Cloudflare Worker 运行时

`.openai/hosting.json` 只保存 Sites 项目标识以及 D1、R2 的逻辑绑定名称。API Key、短信凭证等运行时密钥不得提交到仓库。

## 本地运行

要求 Node.js `>=22.13.0`。

```bash
npm install
cp .env.example .env.local
npm run dev
```

`npm start` 是 Cloudflare-aware 本地预览的别名，与 `npm run dev` 相同。项目依赖 Sites 注入的 D1/R2 绑定，不使用普通 Node Server 作为生产运行时。

本地地址以终端输出为准。未配置百炼时仍可浏览产品和手工录入，但真实 AI 解析不可用。

## 环境变量

```bash
AI_PROVIDER=bailian
DASHSCOPE_API_KEY=
BAILIAN_MODEL=qwen-plus
BAILIAN_VISION_MODEL=qwen-vl-plus
BAILIAN_DOCUMENT_MODEL=qwen-long
BAILIAN_ASR_MODEL=qwen3-asr-flash

READYDAY_AUTH_SECRET=
ALIYUN_SMS_ACCESS_KEY_ID=
ALIYUN_SMS_ACCESS_KEY_SECRET=
ALIYUN_SMS_SIGN_NAME=
ALIYUN_SMS_TEMPLATE_CODE=
```

`READYDAY_AUTH_SECRET` 是恢复码和账号会话的必要配置。手机号绑定属于可选能力；若短信配置不完整，公开界面不会把手机号显示为必需入口，也不会使用固定验证码伪装真实短信。

## 验证命令

```bash
npm run lint
npm test
```

`npm test` 会先完成部署构建，再执行 34 项自动化构建与契约检查，覆盖解析、JD、时间冲突、版本、提醒、失败恢复、恢复码、公开额度、数据导出、手机号绑定和反馈隐私边界等关键规则。

这些检查不是完整浏览器 E2E，也不等同于真实用户测试。发布前仍需人工完成以下浏览器任务：

- 导入通知 → 核对 → 计划 → 提醒；
- 后补 JD → 证据核对 → 更新计划；
- 制造时间冲突 → 预览影响 → 确认改期；
- 暂停和恢复单场提醒 → 打开系统日历或下载 ICS；
- 模拟解析失败 → 重试或手工继续。

## 运行边界

- 浏览器通知依赖页面运行环境，不是真正的后台 Web Push。
- ICS 是当前跨会话的系统日历兜底；系统日历事件需由用户在手机日历中单独管理。
- 邮件提醒和后台推送尚未实现。
- 作品集中的用户画像属于场景化设计画像，不代表已经完成量化用户研究。

## 发布

提交前先确保 `npm run lint`、`npm test` 全部通过。正式版本由 Sites 构建并注入 D1、R2 和托管环境变量；不要把 `.env.local` 或任何真实密钥提交到 Git。

完整复现与发布步骤见 [SELF_HOSTING.md](docs/SELF_HOSTING.md)。提交代码前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)；安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

## License

[MIT](LICENSE) © ReadyDay contributors
