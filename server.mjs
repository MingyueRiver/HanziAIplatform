import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT || 1641);
const providerName = process.env.MODEL_PROVIDER || "OpenAI";
const imageModel = process.env.OPENAI_IMAGE_MODEL || process.env.IMAGE_MODEL || "gpt-image-2";
const apiKey = process.env.OPENAI_API_KEY || "";
const endpoint = imagesEndpoint(process.env.OPENAI_BASE_URL || "https://api.sailapi.top");
const oracleModel = process.env.ORACLE_OPENAI_MODEL || "gpt-5.5";
const oracleApiKey = process.env.ORACLE_OPENAI_API_KEY || "";
const oracleEndpoint = responsesEndpoint(process.env.ORACLE_OPENAI_BASE_URL || "https://api.sailapi.top");
const disableStorage = process.env.DISABLE_RESPONSE_STORAGE !== "false";
const imageTimeoutMs = Number(process.env.IMAGE_TIMEOUT_MS || 120_000);
const oracleTimeoutMs = Number(process.env.ORACLE_TIMEOUT_MS || 60_000);
const guzitiHome = "https://www.guziti.cn/";
const guzitiTimeoutMs = Number(process.env.GUZITI_TIMEOUT_MS || 15_000);

const mime = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".ico", "image/x-icon"],
]);

const pinyinByCharacter = new Map([
  ["山", "shan"],
  ["水", "shui"],
  ["月", "yue"],
  ["松", "song"],
  ["竹", "zhu"],
  ["雪", "xue"],
  ["草", "cao"],
  ["海", "hai"],
  ["风", "feng"],
  ["雨", "yu"],
  ["日", "ri"],
  ["火", "huo"],
  ["云", "yun"],
  ["梅", "mei"],
  ["莲", "lian"],
  ["花", "hua"],
  ["木", "mu"],
  ["林", "lin"],
  ["森", "sen"],
  ["石", "shi"],
  ["玉", "yu"],
  ["金", "jin"],
  ["土", "tu"],
  ["田", "tian"],
  ["禾", "he"],
  ["鸟", "niao"],
  ["鱼", "yu"],
  ["马", "ma"],
  ["牛", "niu"],
  ["羊", "yang"],
  ["龙", "long"],
  ["人", "ren"],
  ["心", "xin"],
  ["手", "shou"],
  ["目", "mu"],
  ["口", "kou"],
  ["门", "men"],
  ["车", "che"],
  ["舟", "zhou"],
  ["酒", "jiu"],
  ["茶", "cha"],
  ["书", "shu"],
  ["文", "wen"],
  ["字", "zi"],
  ["中", "zhong"],
  ["天", "tian"],
  ["地", "di"],
  ["春", "chun"],
  ["夏", "xia"],
  ["秋", "qiu"],
  ["冬", "dong"],
  ["光", "guang"],
  ["明", "ming"],
  ["夜", "ye"],
  ["星", "xing"],
  ["江", "jiang"],
  ["河", "he"],
  ["湖", "hu"],
  ["泉", "quan"],
  ["才", "cai"],
  ["任", "ren"],
]);

function imagesEndpoint(rawBase) {
  let base = String(rawBase || "").trim();
  if (!/^https?:\/\//i.test(base)) base = `https://${base}`;
  base = base.replace(/\/+$/, "");
  if (base.endsWith("/images/generations")) return base;
  if (base.endsWith("/v1")) return `${base}/images/generations`;
  return `${base}/v1/images/generations`;
}

function responsesEndpoint(rawBase) {
  let base = String(rawBase || "").trim();
  if (!/^https?:\/\//i.test(base)) base = `https://${base}`;
  base = base.replace(/\/+$/, "");
  if (base.endsWith("/responses")) return base;
  if (base.endsWith("/v1")) return `${base}/responses`;
  return `${base}/v1/responses`;
}

function send(res, status, body, contentType = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
  });
  if (typeof body === "string" || body instanceof Uint8Array) {
    res.end(body);
    return;
  }
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 16_384) throw new Error("请求太长");
  }
  return raw ? JSON.parse(raw) : {};
}

function clampPrompt(prompt) {
  return String(prompt || "").trim().slice(0, 12) || "空";
}

function literalScene(prompt) {
  if (prompt.includes("山")) return "层峦叠嶂、云岚缭绕、远峰如黛，可联想到“会当凌绝顶，一览众山小”";
  if (prompt.includes("水")) return "江河烟波、浅滩芦苇、墨色涟漪，可联想到“山随平野尽，江入大荒流”";
  if (prompt.includes("月")) return "清辉照水、桂影疏窗、夜色含霜，可联想到“明月松间照，清泉石上流”";
  if (prompt.includes("松")) return "苍松立岩、风骨凛然、寒翠不改，可联想到“大雪压青松，青松挺且直”";
  if (prompt.includes("竹")) return "修竹临风、虚心有节、清影摇窗，可联想到“咬定青山不放松，立根原在破岩中”";
  if (prompt.includes("雪")) return "寒林飞雪、孤舟远山、天地清寂，可联想到“孤舟蓑笠翁，独钓寒江雪”";
  if (prompt.includes("梅")) return "疏影横斜、暗香浮动、雪中一点红，可联想到“墙角数枝梅，凌寒独自开”";
  if (prompt.includes("莲")) return "清池莲叶、出淤不染、淡香含露，可联想到“出淤泥而不染，濯清涟而不妖”";
  return `由汉字“${prompt}”联想出的中华传统意象、诗词意境与文人画气韵`;
}

function buildImagePrompt(prompt) {
  return `生成一张古风图片，以汉字“${prompt}”为主题，创作一张中华传统文化意象图。

画面需要描绘这个汉字的意境：${literalScene(prompt)}。

要求：
- 整体为中国古风审美，水墨、绢本、宣纸、淡彩、留白、诗意构图
- 画面要体现汉字本身的文化意象，可结合字形联想、象形意味、文人画、诗词、节气、山水花鸟等传统元素
- 画面意象需要和甲骨文文化有关，可使用龟甲、青铜器、拓片质感、古代刻痕、占卜纹理、残片边缘等元素营造古文字源流感，但不要出现任何甲骨文字形或仿甲骨文字
- 必须在画面中包含一两句和“${prompt}”主题相关的中文诗词，诗词应自然融入画面，可像题诗、卷轴、印章旁题字或画面留白处的墨字
- 画面内容要和诗词内容有关，景物、色彩、季节、情绪和构图都要与诗词表达相互呼应，不要只是把诗词贴在无关画面上
- 诗词文字要尽量清晰、优雅、有书法感，避免乱码、错字和无意义符号
- 可加入小型朱印、闲章、题跋，但不要出现现代 logo 或水印
- 不要出现现代物品、现代建筑、真实人物肖像、水印、logo
- 构图干净，适合作为前端生成结果展示
- 高清，细节丰富，古雅、含蓄、有东方诗意
- 色彩参考传统设色：墨黑、宣纸米白、朱砂、石青、石绿、赭石、月白等，整体克制而有韵味
- 所有画面内的汉字必须：笔画正确、字形规范、结构完整，不得出现错字、乱码、多余笔画、字母混入或无意义符号
- 诗句必须与输入完全一致，逐字核对`;
}

function extractImage(data) {
  const item = data.data?.[0] || data.output?.[0] || {};
  const b64 = item.b64_json || item.image_base64 || item.base64;
  const url = item.url;
  if (b64) return { dataUrl: `data:image/png;base64,${b64}` };
  if (url) return { url };
  throw new Error("图像接口没有返回图片数据");
}

function extractText(data) {
  if (typeof data.output_text === "string") return data.output_text;
  if (Array.isArray(data.output)) {
    const chunks = [];
    for (const item of data.output) {
      if (Array.isArray(item.content)) {
        for (const block of item.content) {
          if (typeof block.text === "string") chunks.push(block.text);
          if (typeof block.output_text === "string") chunks.push(block.output_text);
        }
      }
      if (typeof item.content === "string") chunks.push(item.content);
    }
    if (chunks.length) return chunks.join("\n");
  }
  return data.choices?.[0]?.message?.content || "";
}

function sanitizeSvg(text) {
  const match = text.match(/<svg[\s\S]*<\/svg>/i);
  const svg = (match ? match[0] : text).trim();
  if (!/^<svg[\s\S]*<\/svg>$/i.test(svg)) {
    throw new Error("甲骨文接口没有返回 SVG");
  }
  if (/<script|<foreignObject|on\w+=|https?:\/\//i.test(svg)) {
    throw new Error("甲骨文 SVG 包含不允许的内容");
  }
  return svg;
}

function buildOraclePrompt(character) {
  return `请为汉字“${character}”生成一个甲骨文风格的 SVG 字形示意。

要求：
- 只输出 SVG，不要 Markdown，不要解释文字
- SVG 尺寸 viewBox="0 0 100 100"
- 使用黑褐色线条，透明背景
- 线条像刻在龟甲兽骨上的刀刻痕，古朴、粗细略有变化
- 字形应尽量体现该汉字的古文字象形含义，而不是直接照搬现代字体
- 只能使用 <svg>、<path>、<line>、<circle>、<ellipse>、<polyline>、<g> 等基础 SVG 元素
- 不要外链，不要脚本，不要文字节点`;
}

function absolutizeUrl(url, base = "") {
  if (!url) return "";
  if (url.startsWith("//")) return `https:${url}`;
  if (url.startsWith("http://")) return url.replace(/^http:\/\//i, "https://");
  if (url.startsWith("https://")) return url;
  if (base) return new URL(url, base).toString();
  return url;
}

function readAttr(tag, name) {
  const match = tag.match(new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, "i"));
  return match?.[1]?.trim() || "";
}

async function fetchGuzitiHome() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), guzitiTimeoutMs);
  try {
    const response = await fetch(guzitiHome, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Referer: guzitiHome,
      },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`guziti.cn 返回 HTTP ${response.status}`);
    return await response.text();
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(`guziti.cn 检索超时：${Math.round(guzitiTimeoutMs / 1000)} 秒内没有返回`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function searchGuzitiGlyphImage(character) {
  try {
    const html = await fetchGuzitiHome();
    for (const match of html.matchAll(/<img\b[^>]*src=["']([^"']+)["'][^>]*alt=["']([^"']+)["'][^>]*\/?>/gi)) {
      const src = match[1]?.trim();
      const alt = match[2]?.trim();
      if (alt === character && src) {
        return {
          imageUrl: absolutizeUrl(src, guzitiHome),
          source: `甲骨文图片：匹配 guziti.cn 的 alt="${character}"`,
        };
      }
    }
  } catch {}

  const pinyin = pinyinByCharacter.get(character);
  if (!pinyin) {
    throw new Error("未找到这个字的拼音映射，无法生成 guziti.cn 图片直链");
  }

  return {
    imageUrl: `https://www.guziti.cn/images/${pinyin}.png`,
    source: "甲骨文图片：guziti.cn 拼音直链",
  };
}

async function callOracleModel(character) {
  if (!oracleApiKey) throw new Error("后端没有配置 ORACLE_OPENAI_API_KEY");

  const body = {
    model: oracleModel,
    input: [
      {
        role: "system",
        content: "你是古文字视觉设计师。只输出安全的 SVG 代码，用甲骨文风格表达汉字。",
      },
      { role: "user", content: buildOraclePrompt(character) },
    ],
    store: false,
    max_output_tokens: 1600,
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), oracleTimeoutMs);
  let response;
  try {
    response = await fetch(oracleEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${oracleApiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(`甲骨文生成超时：${Math.round(oracleTimeoutMs / 1000)} 秒内没有返回`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.error?.message || data.message || `甲骨文生成失败：HTTP ${response.status}`;
    throw new Error(message);
  }

  return { svg: sanitizeSvg(extractText(data)), model: oracleModel };
}

async function callImageModel(prompt) {
  if (!apiKey) throw new Error("后端没有配置 OPENAI_API_KEY");

  const visualPrompt = buildImagePrompt(prompt);
  const body = {
    model: imageModel,
    prompt: visualPrompt,
    size: "1024x1024",
    n: 1,
  };
  if (disableStorage) body.store = false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), imageTimeoutMs);
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(`图像生成超时：${Math.round(imageTimeoutMs / 1000)} 秒内没有返回`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.error?.message || data.message || `图像生成失败：HTTP ${response.status}`;
    throw new Error(message);
  }

  return {
    ...extractImage(data),
    model: imageModel,
    provider: providerName,
  };
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const file = normalize(join(root, pathname));
  if (!file.startsWith(normalize(root))) {
    send(res, 403, "Forbidden", "text/plain; charset=utf-8");
    return;
  }
  try {
    const data = await readFile(file);
    send(res, 200, data, mime.get(extname(file)) || "application/octet-stream");
  } catch {
    send(res, 404, "Not found", "text/plain; charset=utf-8");
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/api/generate-scene") {
    try {
      const body = await readJson(req);
      const prompt = clampPrompt(body.prompt);
      send(res, 200, await callImageModel(prompt));
    } catch (error) {
      send(res, 500, { error: error.message || "空间生成服务异常" });
    }
    return;
  }

  if (req.method === "POST" && req.url === "/api/oracle-glyph") {
    try {
      const body = await readJson(req);
      const prompt = clampPrompt(body.prompt).slice(0, 1);
      send(res, 200, await callOracleModel(prompt));
    } catch (error) {
      send(res, 500, { error: error.message || "甲骨文生成服务异常" });
    }
    return;
  }

  if (req.method === "POST" && req.url === "/api/oracle-glyph-image") {
    try {
      const body = await readJson(req);
      const prompt = clampPrompt(body.prompt).slice(0, 1);
      send(res, 200, await searchGuzitiGlyphImage(prompt));
    } catch (error) {
      send(res, 500, { error: error.message || "guziti.cn 甲骨文图片获取失败" });
    }
    return;
  }

  if (req.method === "GET" && req.url === "/api/config") {
    send(res, 200, {
      provider: providerName,
      model: imageModel,
      endpointHost: new URL(endpoint).host,
      endpointPath: new URL(endpoint).pathname,
      hasApiKey: Boolean(apiKey),
      oracleModel,
      oracleEndpointHost: new URL(oracleEndpoint).host,
      hasOracleApiKey: Boolean(oracleApiKey),
      disableStorage,
    });
    return;
  }

  if (req.method === "GET") {
    await serveStatic(req, res);
    return;
  }

  send(res, 405, "Method not allowed", "text/plain; charset=utf-8");
});

server.listen(port, "127.0.0.1", () => {
  console.log(`汉字意境空间生成器运行于 http://127.0.0.1:${port}/`);
  console.log(`Provider: ${providerName}, model: ${imageModel}, endpoint: ${endpoint}`);
});
