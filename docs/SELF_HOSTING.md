# 自部署 ReadyDay

## 1. 准备运行环境

- Node.js 22.13 或更高版本
- 一个支持 Cloudflare Worker、D1 与 R2 的 Sites 项目
- 阿里云百炼 API Key；仅在需要真实 AI 解析时配置
- `READYDAY_AUTH_SECRET`；恢复码和账号会话必需
- 阿里云短信配置；仅在需要手机号绑定时配置

## 2. 安装与验证

```bash
npm install
cp .env.example .env.local
npm run lint
npm test
```

不要提交 `.env.local`。公开仓库只保留空值示例。

## 3. 数据绑定

`.openai/hosting.json` 中的 `d1` 和 `r2` 是逻辑绑定名。部署平台负责创建并连接真实资源。首次运行会创建运行所需表，版本化迁移同时保存在 `drizzle/`。

## 4. 生产变量

至少配置：

```text
AI_PROVIDER=bailian
DASHSCOPE_API_KEY=（通过托管平台 Secret 配置）
BAILIAN_MODEL=qwen-plus
BAILIAN_VISION_MODEL=qwen-vl-plus
BAILIAN_DOCUMENT_MODEL=qwen-long
READYDAY_AUTH_SECRET=（通过托管平台 Secret 配置）
```

短信为可选能力，变量名见 `.env.example`。所有凭证都应使用托管平台的 Secret 功能保存。

## 5. 上线前人工验收

- 文本、图片、PDF 三种通知均能解析或安全失败。
- 缺失字段必须人工补全，AI 结果不可直接写入已确认记录。
- 后补 JD 会生成新计划版本；失败时保留当前计划。
- 改期先显示冲突和影响，再由用户确认。
- 暂停提醒不删除计划；ICS 仍需在系统日历单独管理。
- 体验反馈不附带通知原文，清空体验数据会删除该用户的反馈。

## 6. 运营与隐私

生产数据库和 R2 文件不属于开源内容。公开演示前应给出隐私说明、设置保留周期，并只让必要的维护者读取反馈表。
