"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { requestJson } from "../shared/client";
import { buildViewUrl } from "../shared/routes";
import type { ExpertAgent, KnowledgeItem } from "../../../lib/knowledge-types";
import { useHubToast } from "../shell/knowledge-hub";
import ChatWorkbenchSection from "./chat-workbench-section";
import { requestChatStream } from "./chat-stream";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: KnowledgeItem[];
  streaming?: boolean;
  feedback?: string;
  error?: string;
};

const welcomeMessages: ChatMessage[] = [
  {
    id: "assistant-welcome",
    role: "assistant",
    content:
      "欢迎使用专家 Agent。你可以直接询问制度、流程、SOP、导入策略或平台设计问题。",
    sources: [],
    streaming: false,
    feedback: ""
  }
];

export default function ChatWorkspace({
  agent,
  initialSessionId,
  routeQuestion
}: {
  agent?: ExpertAgent;
  initialSessionId?: number;
  routeQuestion: string;
}) {
  const router = useRouter();
  const showToast = useHubToast();
  const [chatLog, setChatLog] = useState(welcomeMessages);
  const [chatQuestion, setChatQuestion] = useState("");
  const [agentBusy, setAgentBusy] = useState(false);
  const [activeAgent, setActiveAgent] = useState(agent);
  const agentId = useRef(agent?.id);
  const sessionId = useRef<number | string>(initialSessionId);
  const sending = useRef(false);
  const lastAutoQuestion = useRef("");
  const chatInputRef = useRef<HTMLTextAreaElement>(null);
  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => () => requestRef.current?.abort(), []);

  /**
   * 一次只发送一轮问答。增量文本写入同一条助手消息，收到完整结果后再更新会话 ID，
   * 供下一轮问答延续上下文。
   */
  async function sendQuestion(input = chatQuestion) {
    const question = input.trim();
    if (!question) {
      showToast("先输入一个问题");
      return;
    }
    if (sending.current) return;
    sending.current = true;
    setAgentBusy(true);
    setChatQuestion("");
    const controller = new AbortController();
    requestRef.current = controller;
    const assistantId = `assistant-${Date.now()}-${Math.random()}`;
    let assistantStarted = false;

    try {
      if (!agentId.current) {
        const { agent: created } = await requestJson<{ agent: ExpertAgent }>(
          "/api/agents",
          {
            method: "POST",
            signal: controller.signal,
            body: JSON.stringify({})
          }
        );
        agentId.current = created.id;
        setActiveAgent(created);
        showToast("已根据知识库生成专家 Agent");
      }
      setChatLog((current) => [
        ...current,
        {
          id: `user-${Date.now()}`,
          role: "user",
          content: question,
          sources: []
        },
        {
          id: assistantId,
          role: "assistant",
          content: "",
          sources: [],
          streaming: true
        }
      ]);
      assistantStarted = true;
      const data = await requestChatStream(
        {
          question,
          agent_id: agentId.current,
          session_id: sessionId.current
        },
        {
          signal: controller.signal,
          onDelta: (text) => {
            setChatLog((current) =>
              current.map((item) =>
                item.id === assistantId
                  ? { ...item, content: item.content + text }
                  : item
              )
            );
          }
        }
      );
      agentId.current = data.agent?.id ?? agentId.current;
      sessionId.current = data.session_id ?? sessionId.current;
      setChatLog((current) =>
        current.map((item) =>
          item.id === assistantId
            ? {
                ...item,
                content: data.answer,
                sources: data.sources || [],
                streaming: false
              }
            : item
        )
      );
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = error instanceof Error ? error.message : "问答失败";
        if (assistantStarted) {
          setChatLog((current) =>
            current.map((item) =>
              item.id === assistantId
                ? { ...item, streaming: false, error: message }
                : item
            )
          );
        } else {
          showToast(message);
        }
      }
    } finally {
      sending.current = false;
      if (requestRef.current === controller) {
        requestRef.current = null;
        if (controller.signal.aborted) lastAutoQuestion.current = "";
        setAgentBusy(false);
      }
    }
  }

  const sendRouteQuestion = useEffectEvent((question: string) => {
    void sendQuestion(question);
  });

  useEffect(() => {
    const question = routeQuestion.trim();
    if (!question) {
      lastAutoQuestion.current = "";
    } else if (!agentBusy && lastAutoQuestion.current !== question) {
      // Let Strict Mode cancel its first effect before starting a request.
      const timer = window.setTimeout(() => {
        lastAutoQuestion.current = question;
        sendRouteQuestion(question);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [routeQuestion, agentBusy]);

  function voteMessage(index: number, feedback: "up" | "down") {
    setChatLog((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, feedback: item.feedback === feedback ? "" : feedback }
          : item
      )
    );
    showToast(feedback === "up" ? "已记录正向反馈" : "已记录改进反馈");
  }

  return (
    <ChatWorkbenchSection
      activeAgent={activeAgent}
      chatLog={chatLog}
      chatQuestion={chatQuestion}
      setChatQuestion={setChatQuestion}
      sendQuestion={sendQuestion}
      agentBusy={agentBusy}
      chatInputRef={chatInputRef}
      populateEditor={(item: KnowledgeItem) =>
        router.push(buildViewUrl("editor", { edit: item.id }))
      }
      showToast={showToast}
      voteMessage={voteMessage}
    />
  );
}
