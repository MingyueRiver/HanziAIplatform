# 字生万象：汉字意象生成网站

这是一个围绕“汉字与中华传统文化”制作的本地交互网站。用户输入一个汉字后，网页会调用 OpenAI-compatible 图像接口生成一张古风意象图，并展示该字的甲骨文、繁体字和简体字。

## 功能亮点

- 输入一个汉字，点击按钮后生成对应古风意象图
- 图像 prompt 强调水墨、宣纸、诗词题跋、传统设色与东方意境
- 甲骨文图片优先从 `guziti.cn` 按 `alt` 精确匹配，找不到时再使用拼音图片直链
- 字形演化展示：甲骨文、繁体字、简体字
- API Key 只通过本地环境变量配置，仓库中不包含任何真实密钥

## 运行环境

- Node.js 18 或更高版本
- 一个 OpenAI-compatible 图像生成 API Key

## 快速启动

在项目目录中打开 PowerShell，设置环境变量：

```powershell
$env:OPENAI_API_KEY="你的 API Key"
$env:OPENAI_BASE_URL="你的 API Base URL，例如 https://api.sailapi.top"
$env:OPENAI_IMAGE_MODEL="gpt-image-2"
$env:MODEL_PROVIDER="OpenAI"
$env:DISABLE_RESPONSE_STORAGE="true"
$env:PORT="1641"
node .\server.mjs
```

然后在浏览器打开：

```text
http://127.0.0.1:1641/index.html
```

也可以使用 npm 脚本启动：

```powershell
npm start
```

## 可选环境变量

```text
OPENAI_API_KEY             图像生成接口密钥，必填
OPENAI_BASE_URL            OpenAI-compatible API 地址，默认 https://api.sailapi.top
OPENAI_IMAGE_MODEL         图像生成模型，默认 gpt-image-2
ORACLE_OPENAI_API_KEY      备用甲骨文 SVG 生成接口密钥，可选
ORACLE_OPENAI_BASE_URL     备用文字模型 API 地址，默认 https://api.sailapi.top
ORACLE_OPENAI_MODEL        备用文字模型，默认 gpt-5.5
PORT                       本地端口，默认 1641
```

## 文件说明

- `index.html`：网页结构
- `styles.css`：页面视觉样式
- `script.js`：前端交互逻辑
- `server.mjs`：本地后端服务、AI 图像生成接口、甲骨文图片检索

## 作品说明

这个作品尝试把一个汉字变成文化体验入口：AI 负责生成视觉意象，古字形网站提供甲骨文字形资料，前端界面把字义、诗词、图像和字形演化组织成一个完整展示。它不是单纯的 AI 生图页面，而是一次用网页交互重新呈现汉字文化的尝试。
