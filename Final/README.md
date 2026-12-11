# Narrative Lab — Updated Final

## 启动
1. 解压后，用 VS Code 打开此项目文件夹（能看到 package.json）。
2. 需要 Node.js 20+。打开 Terminal → New Terminal，运行：

```bash
npm start
```

无需 npm install。打开终端显示的 Narrative Lab 地址。
默认 http://localhost:3000；端口被占用时会自动尝试 3001 等端口，请使用终端显示的地址。
按 Ctrl+C 停止服务。请使用 npm start，不要用 Live Server 或直接双击 HTML。

## 接入你已有的 API key
1. 点击页面右上角 API settings，或打开终端显示的 /settings 地址。
2. 在 API key 输入框中粘贴你已有的 OpenAI secret key。
3. 确认 Model 是你项目可用的模型。默认沿用原版本的 gpt-6-luna，可自行修改。
4. 点击 Save & connect，再点击 Test connection。
5. 返回主页面后刷新，使用 Ending Studio 或 Script Workspace 的 AI 功能。

Key 仅保存在此项目本地的 .env，由 Node 服务调用；下载包不含真实密钥。
不要上传 .env，也不要把 key 填进前端代码。此本地设置页不用于公开服务器部署。
未填写 key 时仍可编辑故事、Playtest、导入导出及使用预写示例。

## 本次更新
- 明确显示结局生成中、已完成和失败状态。
- 结局卡片有标题和短述，支持自行编辑；新 AI 结果根据实际结局生成标题与短述。
- 去掉 Revised ending 的 Notes 和输入区域的 Story details to preserve。
- 自动依据故事路线保留之前的事件与选择，不再发送旧版本隐藏的自定义限制。
- 去掉 Story Map 右侧 Script 标签，保留左侧 Script Workspace。
- AI 剧本拆分提示更细；过长 Scene 再拆分，保留原文本与分支连接，不凭空添加选项。

## 迁移故事
旧网页先 Export JSON，再在新版本 Import JSON。Ending Studio 测试记录也要另外导出/导入。
新旧端口的浏览器自动保存不共享。请先备份重要内容。
如果旧本地项目已有 .env，可以将它复制到此项目根目录，避免重新填写。

## 主要文件
public/：网页界面与交互；server.mjs：AI 与导出接口；scripts/：本地服务与 API 设置。
