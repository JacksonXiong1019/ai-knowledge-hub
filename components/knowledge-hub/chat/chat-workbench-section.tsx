// @ts-nocheck
"use client";

import { SECTION_IDS } from "../shared/routes";
import {
  IconArrowUp,
  IconCopyStroked,
  IconDislikeThumb,
  IconFilterStroked,
  IconLikeThumb,
  IconLink,
  IconMicrophoneStroked,
  IconPlus
} from "@douyinfe/semi-icons";
import { useEffect, useRef, useState } from "react";
import { VirtualList } from "./virtual-list";
import styles from "./chat-workbench-section.module.css";

export default function ChatWorkbenchSection({
  activeAgent,
  chatLog,
  chatQuestion,
  setChatQuestion,
  sendQuestion,
  agentBusy,
  chatInputRef,
  populateEditor,
  showToast,
  voteMessage
}) {
  const panelRef = useRef(null);
  const chatListRef = useRef(null);
  const previousChatLength = useRef(chatLog.length);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const voiceSeedRef = useRef("");
  const userScrolledUp = useRef(false);
  const [voiceMode, setVoiceMode] = useState("idle");

  const hasSpeechRecognitionSupport = () => {
    if (typeof window === "undefined") return false;
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  };

  const hasRecordedVoiceSupport = () => {
    if (typeof window === "undefined") return false;
    return (
      typeof window.MediaRecorder !== "undefined" &&
      Boolean(window.navigator?.mediaDevices?.getUserMedia)
    );
  };

  useEffect(() => {
    const previousLength = previousChatLength.current;
    previousChatLength.current = chatLog.length;

    if (!chatLog.length) return;
    if (
      chatLog.length < previousLength ||
      chatLog.slice(previousLength).some((message) => message.role === "user")
    ) {
      userScrolledUp.current = false;
    }
    if (userScrolledUp.current) return;

    const frameId = window.requestAnimationFrame(() => {
      const scrollElement = chatListRef.current?.getScrollElement();
      if (scrollElement) scrollElement.scrollTop = scrollElement.scrollHeight;
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [chatLog]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    return () => {
      recognitionRef.current?.abort?.();
      mediaRecorderRef.current?.stop?.();
      mediaStreamRef.current?.getTracks?.().forEach((track) => track.stop());
      recognitionRef.current = null;
      mediaRecorderRef.current = null;
      mediaStreamRef.current = null;
      audioChunksRef.current = [];
    };
  }, []);

  const hasConversation = chatLog.some((message, index) => {
    if (message.role === "user") return true;
    return message.role === "assistant" && index > 0;
  });

  useEffect(() => {
    if (!hasConversation) return undefined;
    const scrollElement = chatListRef.current?.getScrollElement();
    const content = scrollElement?.firstElementChild;
    if (!content) return undefined;
    const observer = new ResizeObserver(() => {
      if (!userScrolledUp.current) {
        scrollElement.scrollTop = scrollElement.scrollHeight;
      }
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [hasConversation]);

  useEffect(() => {
    if (!hasConversation) return undefined;
    const panel = panelRef.current;
    if (!panel) return undefined;

    const updateHeight = () => {
      const viewportHeight =
        window.visualViewport?.height || window.innerHeight;
      const main = panel.closest("main");
      const mainTop = Math.max(0, main?.getBoundingClientRect().top || 0);
      const top = Math.max(0, panel.getBoundingClientRect().top - mainTop);
      const bottomPadding = main
        ? parseFloat(window.getComputedStyle(main).paddingBottom) || 0
        : 24;
      panel.style.setProperty(
        "--conversation-height",
        `${Math.max(320, viewportHeight - top - bottomPadding)}px`
      );
    };

    updateHeight();
    const frameId = window.requestAnimationFrame(() => {
      (panel.closest("main") || panel).scrollIntoView({ block: "end" });
    });
    const observer = new ResizeObserver(updateHeight);
    observer.observe(panel.parentElement);
    const header = panel.closest("main")?.querySelector(".product-rail");
    if (header) observer.observe(header);
    window.addEventListener("resize", updateHeight);
    window.visualViewport?.addEventListener("resize", updateHeight);

    return () => {
      window.cancelAnimationFrame(frameId);
      observer.disconnect();
      window.removeEventListener("resize", updateHeight);
      window.visualViewport?.removeEventListener("resize", updateHeight);
      panel.style.removeProperty("--conversation-height");
    };
  }, [hasConversation]);

  const handleSend = () =>
    sendQuestion().catch((error) => showToast(error.message));

  const copyMessage = async (content) => {
    try {
      await navigator.clipboard.writeText(content);
      showToast("回复已复制");
    } catch {
      showToast("复制失败，请选中文字手动复制");
    }
  };

  const handleComposerKeyDown = (event) => {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent?.isComposing
    ) {
      return;
    }
    event.preventDefault();
    handleSend();
  };

  const mergeVoiceTranscript = (transcript) => {
    const seed = String(voiceSeedRef.current || "");
    const nextTranscript = String(transcript || "").trim();

    if (!nextTranscript) {
      setChatQuestion(seed);
      return;
    }

    const separator =
      seed && !/[\s\n，。！？,.!?、:：;；]$/.test(seed) ? " " : "";
    setChatQuestion(`${seed}${separator}${nextTranscript}`);
    window.requestAnimationFrame(() => {
      chatInputRef.current?.focus?.();
    });
  };

  const stopVoiceRecognition = (announce = false) => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    recognition.stop?.();
    setVoiceMode("idle");
    if (announce) {
      showToast("已停止语音转文字");
    }
  };

  const stopRecordedMediaStream = () => {
    mediaRecorderRef.current = null;
    mediaStreamRef.current?.getTracks?.().forEach((track) => track.stop());
    mediaStreamRef.current = null;
  };

  const buildVoiceErrorMessage = (errorCode) => {
    if (errorCode === "not-allowed") {
      return "未获得麦克风权限，请先允许浏览器访问麦克风";
    }
    if (errorCode === "service-not-allowed") {
      return "当前环境不支持浏览器实时识别，已切换为录音转写";
    }
    if (errorCode === "audio-capture") {
      return "没有检测到可用的麦克风设备";
    }
    if (errorCode === "network") {
      return "语音识别网络异常，请稍后重试";
    }
    if (errorCode === "aborted") {
      return "";
    }
    if (errorCode === "no-speech") {
      return "没有识别到语音，请再试一次";
    }
    return "语音转文字失败，请稍后重试";
  };

  const buildRecordingErrorMessage = (error) => {
    const errorName = String(error?.name || "");
    if (errorName === "NotAllowedError" || errorName === "SecurityError") {
      return "未获得麦克风权限，请先允许浏览器访问麦克风";
    }
    if (errorName === "NotFoundError" || errorName === "DevicesNotFoundError") {
      return "没有检测到可用的麦克风设备";
    }
    if (errorName === "NotReadableError" || errorName === "TrackStartError") {
      return "麦克风当前被其他应用占用，请稍后重试";
    }
    return "录音启动失败，请稍后重试";
  };

  const transcribeRecordedAudio = async (blob) => {
    setVoiceMode("transcribing");

    const mimeType = String(blob?.type || "").toLowerCase();
    const extension = mimeType.includes("ogg")
      ? "ogg"
      : mimeType.includes("mp4")
        ? "m4a"
        : "webm";
    const file = new File([blob], `speech.${extension}`, {
      type: blob.type || "audio/webm"
    });

    try {
      const formData = new FormData();
      formData.set("file", file);
      formData.set("language", navigator.language || "zh-CN");

      const response = await fetch("/api/speech/transcribe", {
        method: "POST",
        body: formData
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok || !payload?.ok) {
        throw new Error(payload?.error || "语音转文字失败，请稍后重试");
      }

      const transcript = String(payload?.text || "").trim();
      if (!transcript) {
        showToast("没有识别到语音，请再试一次");
        return;
      }

      mergeVoiceTranscript(transcript);
      showToast("语音已转成文字");
    } catch (error) {
      showToast(error.message || "语音转文字失败，请稍后重试");
    } finally {
      setVoiceMode("idle");
    }
  };

  const stopRecordedVoiceInput = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      setVoiceMode("idle");
      stopRecordedMediaStream();
      return;
    }

    setVoiceMode("transcribing");
    showToast("已结束录音，正在转写");
    recorder.stop();
  };

  const startRecordedVoiceInput = async () => {
    if (typeof window === "undefined") {
      showToast("当前环境暂时无法启动录音");
      return false;
    }

    if (
      typeof window.MediaRecorder === "undefined" ||
      !window.navigator?.mediaDevices?.getUserMedia
    ) {
      showToast("当前浏览器不支持录音，请使用 Chrome 或 Edge");
      return false;
    }

    try {
      const stream = await window.navigator.mediaDevices.getUserMedia({
        audio: true
      });
      const mimeCandidates = [
        "audio/webm;codecs=opus",
        "audio/ogg;codecs=opus",
        "audio/webm",
        "audio/mp4"
      ];
      const mimeType = mimeCandidates.find((candidate) =>
        typeof window.MediaRecorder?.isTypeSupported === "function"
          ? window.MediaRecorder.isTypeSupported(candidate)
          : false
      );
      const recorder = mimeType
        ? new window.MediaRecorder(stream, { mimeType })
        : new window.MediaRecorder(stream);

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.onstart = () => {
        setVoiceMode("recording");
        showToast("开始录音，再点一次麦克风结束");
      };

      recorder.ondataavailable = (event) => {
        if (event.data?.size) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        audioChunksRef.current = [];
        setVoiceMode("idle");
        stopRecordedMediaStream();
        showToast("录音失败，请稍后重试");
      };

      recorder.onstop = () => {
        const chunks = [...audioChunksRef.current];
        audioChunksRef.current = [];
        stopRecordedMediaStream();

        if (!chunks.length) {
          setVoiceMode("idle");
          showToast("没有录到有效语音，请再试一次");
          return;
        }

        const blob = new Blob(chunks, {
          type: mimeType || chunks[0]?.type || "audio/webm"
        });
        void transcribeRecordedAudio(blob);
      };

      recorder.start();
      return true;
    } catch (error) {
      setVoiceMode("idle");
      stopRecordedMediaStream();
      showToast(buildRecordingErrorMessage(error));
      return false;
    }
  };

  const ensureVoiceRecognition = () => {
    if (recognitionRef.current) {
      return recognitionRef.current;
    }

    if (typeof window === "undefined") return null;

    const Recognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) return null;

    const recognition = new Recognition();
    recognition.lang = navigator.language || "zh-CN";
    recognition.interimResults = true;
    recognition.continuous = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setVoiceMode("listening");
      showToast("开始语音转文字，请直接说话");
    };

    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = 0; index < event.results.length; index += 1) {
        transcript += event.results[index]?.[0]?.transcript || "";
      }
      mergeVoiceTranscript(transcript.replace(/\s+/g, " ").trim());
    };

    recognition.onerror = (event) => {
      setVoiceMode("idle");
      const message = buildVoiceErrorMessage(event.error);
      if (message) {
        showToast(message);
      }

      if (event.error === "network" || event.error === "service-not-allowed") {
        void startRecordedVoiceInput();
      }
    };

    recognition.onend = () => {
      setVoiceMode("idle");
    };

    recognitionRef.current = recognition;
    return recognition;
  };

  const handleVoiceInput = async () => {
    if (!hasSpeechRecognitionSupport() && !hasRecordedVoiceSupport()) {
      showToast("当前浏览器暂不支持语音转文字");
      return;
    }

    if (voiceMode === "listening") {
      stopVoiceRecognition(true);
      return;
    }

    if (voiceMode === "recording") {
      stopRecordedVoiceInput();
      return;
    }

    if (voiceMode === "transcribing") {
      showToast("正在转写，请稍候");
      return;
    }

    voiceSeedRef.current = String(chatQuestion || "");

    const recognition = ensureVoiceRecognition();
    if (recognition) {
      try {
        recognition.start();
        return;
      } catch {
        showToast("浏览器实时语音识别不可用，已切换为录音转写");
      }
    }

    await startRecordedVoiceInput();
  };

  const voiceButtonActive =
    voiceMode === "listening" ||
    voiceMode === "recording" ||
    voiceMode === "transcribing";
  const composerModeText =
    voiceMode === "transcribing"
      ? "转写中"
      : voiceMode === "listening" || voiceMode === "recording"
        ? "聆听中"
        : agentBusy
          ? "生成中"
          : "自动";
  const voiceButtonLabel =
    voiceMode === "listening"
      ? "停止语音输入"
      : voiceMode === "recording"
        ? "结束录音并转写"
        : voiceMode === "transcribing"
          ? "语音转写中"
          : "开始语音输入";

  return (
    <section
      id={SECTION_IDS.chat}
      ref={panelRef}
      className={`panel chat-route-panel route-mode active ${hasConversation ? styles.conversation : ""}`}
    >
      <div
        className={`chat-workbench chat-workbench-shell ${styles.workbench} ${
          hasConversation ? "has-conversation" : "is-welcome"
        } route-mode`}
      >
        <div
          className={`chat-stage ${styles.stage} ${hasConversation ? "has-conversation" : "is-welcome"}`}
        >
          <div className={`chat-stage-inner ${styles.stageInner}`}>
            {hasConversation ? (
              <article className={styles.thread} aria-label="对话内容">
                <VirtualList
                  ref={chatListRef}
                  items={chatLog}
                  estimateSize={(index, item) => {
                    const contentLength = String(item?.content || "").length;
                    const lineCount = String(item?.content || "").split(
                      "\n"
                    ).length;
                    const sourceCount = Array.isArray(item?.sources)
                      ? item.sources.length
                      : 0;
                    return (
                      108 +
                      Math.min(lineCount, 10) * 22 +
                      Math.min(Math.ceil(contentLength / 68), 12) * 8 +
                      sourceCount * 38
                    );
                  }}
                  overscan={4}
                  viewportClassName={styles.log}
                  getItemKey={(message, index) =>
                    message.id || `${message.role}-${index}`
                  }
                  onScrollStateChange={({ distanceFromBottom }) => {
                    userScrolledUp.current = distanceFromBottom > 96;
                  }}
                  renderItem={(message, index) => (
                    <div className={styles.messageSlot}>
                      <div
                        className={`${styles.message} ${
                          message.role === "user"
                            ? styles.user
                            : styles.assistant
                        }`}
                        aria-label={message.role === "user" ? "你" : "助手"}
                        aria-busy={Boolean(message.streaming)}
                      >
                        <p className={styles.content}>{message.content}</p>
                        {message.error ? (
                          <p className={styles.error} role="alert">
                            回答未完成：{message.error}
                          </p>
                        ) : null}
                        {message.sources?.length ? (
                          <div className={styles.sources}>
                            <span className={styles.sourcesLabel}>
                              参考来源
                            </span>
                            {message.sources.map((source) => (
                              <button
                                type="button"
                                className={styles.source}
                                key={`${index}-${source.id}`}
                                onClick={() => populateEditor(source)}
                              >
                                <IconLink aria-hidden="true" />
                                <span>{source.title}</span>
                              </button>
                            ))}
                          </div>
                        ) : null}
                        {message.role === "assistant" ? (
                          <div className={styles.messageFoot}>
                            {message.streaming ? (
                              <span className={styles.streaming} role="status">
                                正在生成
                              </span>
                            ) : (
                              <div className={styles.actions}>
                                <button
                                  type="button"
                                  className={styles.action}
                                  aria-label="复制回复"
                                  title="复制回复"
                                  onClick={() => copyMessage(message.content)}
                                >
                                  <IconCopyStroked aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  className={`${styles.action} ${
                                    message.feedback === "up"
                                      ? styles.active
                                      : ""
                                  }`}
                                  aria-label="点赞"
                                  aria-pressed={message.feedback === "up"}
                                  title="点赞"
                                  onClick={() => voteMessage(index, "up")}
                                >
                                  <IconLikeThumb aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  className={`${styles.action} ${
                                    message.feedback === "down"
                                      ? styles.active
                                      : ""
                                  }`}
                                  aria-label="点踩"
                                  aria-pressed={message.feedback === "down"}
                                  title="点踩"
                                  onClick={() => voteMessage(index, "down")}
                                >
                                  <IconDislikeThumb aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )}
                />
              </article>
            ) : null}

            <div
              className={`surface-card chat-composer-panel ${
                hasConversation ? "has-conversation" : "is-welcome"
              }`}
            >
              <label className="chat-composer-shell chat-composer-shell-modern">
                <textarea
                  ref={chatInputRef}
                  rows={hasConversation ? 3 : 3}
                  value={chatQuestion}
                  onChange={(event) => setChatQuestion(event.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  disabled={agentBusy}
                  placeholder="使用 AI 处理各种任务..."
                />
              </label>

              <div className="chat-composer-toolbar chat-composer-toolbar-minimal">
                <div className="composer-tool-strip">
                  <button
                    type="button"
                    className="composer-icon-btn"
                    aria-label="添加更多输入方式"
                    onClick={() => showToast("该入口暂未开放")}
                  >
                    <IconPlus />
                  </button>
                  <button
                    type="button"
                    className="composer-icon-btn"
                    aria-label="更多设置"
                    onClick={() => showToast("该入口暂未开放")}
                  >
                    <IconFilterStroked />
                  </button>
                </div>

                <div className="composer-submit-strip">
                  <span className="composer-mode-text">{composerModeText}</span>
                  <button
                    type="button"
                    className={`composer-icon-btn ghost ${
                      voiceButtonActive ? "is-listening" : ""
                    }`}
                    aria-label={voiceButtonLabel}
                    aria-pressed={voiceButtonActive}
                    onClick={handleVoiceInput}
                  >
                    <IconMicrophoneStroked />
                  </button>
                  <button
                    type="button"
                    className="composer-send-btn"
                    onClick={handleSend}
                    disabled={
                      agentBusy || !activeAgent || !chatQuestion.trim().length
                    }
                    aria-label="发送消息"
                  >
                    <IconArrowUp />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
