import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

const DEFAULT_TRANSCRIPTION_MODEL = "gpt-4o-mini-transcribe";

function getTranscriptionConfig() {
  const baseUrl = String(process.env.AI_BASE_URL || "").trim();
  const apiKey = String(process.env.AI_API_KEY || "").trim();
  const explicitUrl = String(process.env.AI_TRANSCRIPTION_URL || "").trim();
  const model =
    String(process.env.AI_TRANSCRIPTION_MODEL || "").trim() ||
    DEFAULT_TRANSCRIPTION_MODEL;

  return {
    enabled: Boolean(apiKey && (explicitUrl || baseUrl)),
    url:
      explicitUrl ||
      (baseUrl ? `${baseUrl.replace(/\/$/, "")}/audio/transcriptions` : ""),
    apiKey,
    model
  };
}

function normalizeLanguage(value: FormDataEntryValue | null) {
  const language = String(value || "").trim();
  if (!language) return "";
  return language.toLowerCase().startsWith("zh")
    ? "zh"
    : language.split("-")[0] || language;
}

export async function POST(request: NextRequest) {
  try {
    const config = getTranscriptionConfig();
    if (!config.enabled) {
      throw new Error(
        "当前未配置语音转写服务，请补充 AI_TRANSCRIPTION_URL 或可用的 AI_BASE_URL / AI_API_KEY"
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || typeof file !== "object" || !("arrayBuffer" in file)) {
      throw new Error("未收到可用的音频文件");
    }

    if (!("size" in file) || !file.size) {
      throw new Error("录音内容为空，请重新说话后再试");
    }

    const audioFile = file as File;

    const upstreamFormData = new FormData();
    upstreamFormData.set("file", audioFile, audioFile.name || "speech.webm");
    upstreamFormData.set("model", config.model);

    const language = normalizeLanguage(formData.get("language"));
    if (language) {
      upstreamFormData.set("language", language);
    }

    const upstreamResponse = await fetch(config.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`
      },
      body: upstreamFormData
    });
    const rawText = await upstreamResponse.text();

    let payload = null;
    try {
      payload = rawText ? JSON.parse(rawText) : null;
    } catch {
      payload = null;
    }

    if (!upstreamResponse.ok) {
      throw new Error(
        payload?.error?.message || payload?.error || rawText || "语音转写失败"
      );
    }

    const text = String(payload?.text || payload?.data?.text || "").trim();
    if (!text) {
      throw new Error("语音转写服务未返回文本");
    }

    return NextResponse.json({ ok: true, text });
  } catch (error) {
    const message = error instanceof Error ? error.message : "语音转写失败";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
