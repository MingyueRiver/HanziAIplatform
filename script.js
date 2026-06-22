const input = document.querySelector("#promptInput");
const promptForm = document.querySelector("#promptForm");
const submitButton = document.querySelector("#submitButton");
const sceneImage = document.querySelector("#sceneImage");
const emptyState = document.querySelector("#emptyState");
const loadingLayer = document.querySelector("#loadingLayer");
const modelStatus = document.querySelector("#modelStatus");
const modelName = document.querySelector("#modelName");
const promptLabel = document.querySelector("#promptLabel");
const sceneCaption = document.querySelector("#sceneCaption");
const quickPicks = document.querySelectorAll("[data-prompt]");
const evolutionCharacter = document.querySelector("#evolutionCharacter");
const glyphForms = document.querySelectorAll(".glyph-form");
const oracleGlyphForm = document.querySelector("#oracleGlyphForm");
const traditionalGlyphForm = document.querySelector("#traditionalGlyphForm");
const oracleSource = document.querySelector("#oracleSource");
const glyphStages = document.querySelectorAll(".glyph-stage");

let abortController = null;
let oracleAbortController = null;
let lastOracleCharacter = "";

const previews = new Map([
  ["山", "山有骨，云有气，将生成层峦、云岚与题诗。"],
  ["水", "水有势，墨有韵，将生成江河、烟波与行书题跋。"],
  ["月", "月有清辉，将生成夜色、桂影与古诗留白。"],
  ["松", "松有节操，将生成苍松、岩壑与朱印雅章。"],
  ["竹", "竹有风骨，将生成修竹、清风与淡墨诗意。"],
  ["雪", "雪有清寒，将生成寒林、飞雪与清雅诗句。"],
]);

const traditionalMap = new Map([
  ["云", "雲"],
  ["风", "風"],
  ["龙", "龍"],
  ["马", "馬"],
  ["鸟", "鳥"],
  ["鱼", "魚"],
  ["门", "門"],
  ["车", "車"],
  ["书", "書"],
  ["字", "字"],
  ["国", "國"],
  ["汉", "漢"],
  ["画", "畫"],
  ["诗", "詩"],
  ["学", "學"],
  ["乐", "樂"],
  ["万", "萬"],
  ["与", "與"],
  ["东", "東"],
  ["灯", "燈"],
  ["叶", "葉"],
  ["宝", "寶"],
  ["尘", "塵"],
  ["众", "眾"],
  ["无", "無"],
  ["开", "開"],
  ["来", "來"],
  ["见", "見"],
  ["贝", "貝"],
  ["长", "長"],
  ["飞", "飛"],
  ["声", "聲"],
  ["旧", "舊"],
  ["岁", "歲"],
  ["时", "時"],
  ["后", "後"],
  ["发", "發"],
  ["台", "臺"],
  ["体", "體"],
  ["礼", "禮"],
  ["气", "氣"],
  ["爱", "愛"],
  ["灵", "靈"],
  ["龟", "龜"],
]);

function toTraditional(character) {
  return traditionalMap.get(character) || character;
}

function previewCopy(prompt) {
  return previews.get(prompt) || `将围绕“${prompt}”生成一幅含诗词题跋的古风意象图。`;
}

function setLoading(active) {
  loadingLayer.classList.toggle("is-active", active);
  submitButton.disabled = active;
  submitButton.textContent = active ? "生成中" : "生成意象";
  if (active) modelStatus.textContent = "生成中";
}

function updatePreview() {
  const prompt = input.value.trim() || "空";
  const character = prompt.slice(0, 1);
  promptLabel.textContent = prompt;
  emptyState.querySelector("strong").textContent = character;
  emptyState.querySelector("span").textContent = previewCopy(prompt);
  evolutionCharacter.textContent = character;
  glyphForms.forEach((glyph) => {
    glyph.textContent = character;
    glyph.hidden = false;
  });
  if (traditionalGlyphForm) {
    traditionalGlyphForm.textContent = toTraditional(character);
  }
  glyphStages.forEach((stage) => {
    stage.classList.remove("has-source-image");
    const image = stage.querySelector(".glyph-image");
    if (image) image.remove();
  });
  oracleGlyphForm.classList.remove("has-svg", "is-loading");
  if (!sceneImage.classList.contains("has-image")) {
    sceneCaption.textContent = "等待提交生成。";
  }
}

async function generateOracleGlyph(character) {
  if (!character || character === lastOracleCharacter) return;
  lastOracleCharacter = character;
  if (oracleAbortController) oracleAbortController.abort();
  oracleAbortController = new AbortController();
  oracleGlyphForm.classList.add("is-loading");
  oracleSource.textContent = "甲骨文图片：正在搜索 guziti.cn";

  try {
    const response = await fetch("/api/oracle-glyph-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: character }),
      signal: oracleAbortController.signal,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "字形图片检索失败");
    if (Array.isArray(data.images) && data.images.length) {
      renderEvolutionImages(data.images, data.detailUrl);
      oracleSource.textContent = data.source || "字形演化图片：来自 guziti.cn";
    } else if (data.imageUrl) {
      renderStageImage(0, data.imageUrl, `${character} 的甲骨文字形图片`);
      oracleSource.textContent = data.source || "甲骨文图片：来自 guziti.cn";
    } else {
      throw new Error(data.message || "未检索到字形图片");
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      oracleGlyphForm.textContent = character;
      oracleGlyphForm.classList.remove("has-svg");
      oracleSource.textContent = `字形图片：${error.message}，暂用书体示意`;
    }
  } finally {
    oracleGlyphForm.classList.remove("is-loading");
  }
}

function renderEvolutionImages(images, detailUrl) {
  images.slice(0, glyphStages.length).forEach((image, index) => {
    renderStageImage(index, image.src, image.alt || "字形演化图片");
  });
  if (detailUrl) {
    oracleSource.textContent = `字形演化图片：来自 guziti.cn，详情 ${detailUrl}`;
  }
}

function renderStageImage(index, src, alt) {
  const stage = glyphStages[index];
  if (!stage || !src) return;
  const glyph = stage.querySelector(".glyph-form");
  if (glyph) glyph.hidden = true;
  const image = document.createElement("img");
  image.className = "glyph-image";
  image.src = src;
  image.alt = alt;
  stage.insertBefore(image, stage.querySelector(".glyph-name"));
  stage.classList.add("has-source-image");
}

async function generate(prompt) {
  if (abortController) abortController.abort();
  abortController = new AbortController();
  setLoading(true);
  sceneCaption.textContent = `正在为“${prompt}”生成古风意象图。`;

  try {
    const response = await fetch("/api/generate-scene", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
      signal: abortController.signal,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "意象生成失败");

    sceneImage.onload = () => {
      sceneImage.classList.add("has-image");
      emptyState.classList.add("is-hidden");
    };
    sceneImage.src = data.dataUrl || data.url;
    sceneImage.alt = `${prompt} 的汉字古风意象图`;
    modelName.textContent = data.model || "gpt-image-2";
    modelStatus.textContent = "生成完成";
    sceneCaption.textContent = `“${prompt}”的古风意象图已生成。`;
  } catch (error) {
    if (error.name !== "AbortError") {
      modelStatus.textContent = "生成失败";
      sceneCaption.textContent = error.message;
    }
  } finally {
    setLoading(false);
  }
}

input.addEventListener("input", updatePreview);

promptForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const prompt = input.value.trim() || "空";
  updatePreview();
  generateOracleGlyph(prompt.slice(0, 1));
  generate(prompt);
});

quickPicks.forEach((button) => {
  button.addEventListener("click", () => {
    input.value = button.dataset.prompt;
    input.focus();
    updatePreview();
  });
});

updatePreview();
