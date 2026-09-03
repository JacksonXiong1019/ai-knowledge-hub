import { Buffer } from "node:buffer";
import { copyFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { PDFParse } from "pdf-parse";
import { createWorker } from "tesseract.js";
import { compactText } from "./knowledge-service-text";

const DATA_DIR = path.join(process.cwd(), "data");
const TESSDATA_VERSION = "4.0.0_best_int";
const LOCAL_TESSDATA_DIR = path.join(DATA_DIR, "tessdata", TESSDATA_VERSION);
const TESSDATA_SOURCES = [
  {
    fileName: "eng.traineddata.gz",
    sourcePath: path.join(
      process.cwd(),
      "node_modules",
      "@tesseract.js-data",
      "eng",
      TESSDATA_VERSION,
      "eng.traineddata.gz"
    )
  },
  {
    fileName: "chi_sim.traineddata.gz",
    sourcePath: path.join(
      process.cwd(),
      "node_modules",
      "@tesseract.js-data",
      "chi_sim",
      TESSDATA_VERSION,
      "chi_sim.traineddata.gz"
    )
  }
];

export const OCR_IMAGE_SUFFIXES = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".heic"
]);

let ocrWorkerPromise: ReturnType<typeof createWorker> | Promise<any> | null;

async function extractTextFromDocx(buffer: Buffer) {
  const archive = await JSZip.loadAsync(buffer);
  const documentXml = await archive.file("word/document.xml")?.async("string");
  if (!documentXml) {
    throw new Error("导入文件内容无法解析");
  }
  const rawXml = documentXml
    .replaceAll("</w:p>", "\n")
    .replaceAll("</w:tr>", "\n")
    .replace(/<w:tab[^>]*\/>/gu, "\t")
    .replace(/<[^>]+>/gu, "");
  return compactText(rawXml, true);
}

function multimodalStubResponse(fileName: string) {
  const stub = process.env.AI_KB_MULTIMODAL_STUB_JSON;
  if (!stub) return null;

  const suffix = path.extname(String(fileName || "")).toLowerCase();
  const kind =
    suffix === ".pdf" ? "pdf" : OCR_IMAGE_SUFFIXES.has(suffix) ? "image" : "";
  if (!kind) return null;

  const parsed = JSON.parse(stub);
  const payload = parsed[kind] || parsed.default;
  if (!payload) return null;

  return {
    text: compactText(payload.text || "", true),
    strategy: String(
      payload.strategy || (kind === "pdf" ? "pdf-text" : "image-ocr")
    ),
    ocr_used: Boolean(payload.ocr_used ?? kind === "image"),
    page_count: Number(payload.page_count || 1)
  };
}

function buildMultimodalFallbackText(fileName: string, strategy: string) {
  const baseName = path.parse(String(fileName || "")).name || "未命名文件";
  if (strategy.startsWith("image")) {
    return `图片文件《${baseName}》已进入 OCR 流程，但未提取到足够文字。请补充图片说明、关键结论和上下文信息后再入库。`;
  }
  return `PDF 文件《${baseName}》已进入解析流程，但未提取到足够文字。请补充文档摘要、关键结论或补传清晰版 PDF 后再入库。`;
}

async function ensureLocalTessdata() {
  await mkdir(LOCAL_TESSDATA_DIR, { recursive: true });

  await Promise.all(
    TESSDATA_SOURCES.map(async ({ fileName, sourcePath }) => {
      const targetPath = path.join(LOCAL_TESSDATA_DIR, fileName);
      const existsAlready = await stat(targetPath).catch(() => null);
      if (existsAlready) return;
      await copyFile(sourcePath, targetPath);
    })
  );

  return `${LOCAL_TESSDATA_DIR}${path.sep}`;
}

async function getOcrWorker() {
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = (async () => {
      const langPath = await ensureLocalTessdata();
      return createWorker(["eng", "chi_sim"], 1, { langPath });
    })().catch((error) => {
      ocrWorkerPromise = null;
      throw error;
    });
  }

  return ocrWorkerPromise;
}

async function recognizeTextWithTesseract(imagePath: Buffer) {
  const worker = await getOcrWorker();
  const result = await worker.recognize(imagePath, { rotateAuto: true });
  return compactText(result?.data?.text || "", true);
}

async function extractTextFromPdfBuffer(buffer: Buffer) {
  try {
    const parser = new PDFParse({ data: buffer });
    const result = await parser.getText();
    await parser.destroy();
    return {
      text: compactText(result.text || "", true),
      page_count: Number(result.total || result.pages?.length || 1)
    };
  } catch {
    return {
      text: "",
      page_count: 0
    };
  }
}

async function renderPdfPages(buffer: Buffer) {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getScreenshot({
      desiredWidth: 1800,
      imageBuffer: true,
      imageDataUrl: false
    });
    return {
      page_buffers: Array.isArray(result.pages)
        ? result.pages.map((page) => Buffer.from(page.data))
        : [],
      page_count: Number(result.total || result.pages?.length || 1)
    };
  } finally {
    await parser.destroy();
  }
}

async function runImageOcr(fileName: string, buffer: Buffer) {
  const extractedText = await recognizeTextWithTesseract(buffer);
  return {
    text: extractedText || buildMultimodalFallbackText(fileName, "image-ocr"),
    strategy: "image-ocr",
    ocr_used: true,
    page_count: 1,
    empty_text: !extractedText
  };
}

async function runPdfExtraction(fileName: string, buffer: Buffer) {
  const parsedPdf = await extractTextFromPdfBuffer(buffer);
  if (parsedPdf.text.length >= 24) {
    return {
      text: parsedPdf.text,
      strategy: "pdf-text",
      ocr_used: false,
      page_count: parsedPdf.page_count || 1,
      empty_text: false
    };
  }

  const rendered = await renderPdfPages(buffer);
  const pageTexts = [];
  for (const pageBuffer of rendered.page_buffers.slice(0, 8)) {
    const recognized = await recognizeTextWithTesseract(pageBuffer);
    if (recognized) {
      pageTexts.push(recognized);
    }
  }

  const extractedText = compactText(pageTexts.join("\n\n"), true);
  return {
    text: extractedText || buildMultimodalFallbackText(fileName, "pdf-ocr"),
    strategy: parsedPdf.text ? "pdf-mixed" : "pdf-ocr",
    ocr_used: true,
    page_count: rendered.page_count || parsedPdf.page_count || 1,
    empty_text: !extractedText
  };
}

async function runMultimodalExtraction(fileName: string, buffer: Buffer) {
  const stubbed = multimodalStubResponse(fileName);
  if (stubbed) {
    return stubbed;
  }

  const suffix = path.extname(String(fileName || "")).toLowerCase();
  if (suffix === ".pdf") {
    return runPdfExtraction(fileName, buffer);
  }

  return runImageOcr(fileName, buffer);
}

function decodeTextBuffer(buffer: Buffer) {
  for (const encoding of ["utf-8", "gb18030", "big5", "latin1"]) {
    try {
      const decoder = new TextDecoder(encoding);
      return decoder.decode(buffer);
    } catch {
      continue;
    }
  }
  return buffer.toString("utf8");
}

export async function extractContentFromUpload(
  fileName: string,
  encodedContent: string
) {
  const suffix = path.extname(String(fileName || "")).toLowerCase();
  const buffer = Buffer.from(String(encodedContent || ""), "base64");
  if (suffix === ".docx") {
    return extractTextFromDocx(buffer);
  }
  if (suffix === ".pdf" || OCR_IMAGE_SUFFIXES.has(suffix)) {
    const extracted = await runMultimodalExtraction(fileName, buffer);
    return extracted.text;
  }
  return compactText(decodeTextBuffer(buffer), true);
}

export async function extractUploadPreview(
  fileName: string,
  encodedContent: string
) {
  const suffix = path.extname(String(fileName || "")).toLowerCase();
  const buffer = Buffer.from(String(encodedContent || ""), "base64");

  if (suffix === ".pdf" || OCR_IMAGE_SUFFIXES.has(suffix)) {
    return runMultimodalExtraction(fileName, buffer);
  }

  return {
    text: await extractContentFromUpload(fileName, encodedContent),
    strategy: "plain-text",
    ocr_used: false,
    page_count: 1,
    empty_text: false
  };
}
