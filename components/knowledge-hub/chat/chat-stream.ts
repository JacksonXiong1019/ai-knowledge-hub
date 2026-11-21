import type {
  ChatStreamResult,
  ChatStreamEvent
} from "../../../lib/knowledge-types";
import { readServerSentEvents } from "../../../lib/server-sent-events";

export async function requestChatStream(
  payload: {
    question: string;
    agent_id?: number | string;
    session_id?: number | string;
  },
  options: { signal: AbortSignal; onDelta: (text: string) => void }
): Promise<ChatStreamResult> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream"
    },
    body: JSON.stringify(payload),
    signal: options.signal
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error || "问答请求失败");
  }
  if (
    !response.body ||
    !response.headers.get("content-type")?.includes("text/event-stream")
  ) {
    throw new Error("问答服务未返回 SSE 流，请刷新后重试");
  }

  for await (const event of readServerSentEvents(
    response.body,
    options.signal
  )) {
    const data = JSON.parse(event.data);
    const message = { event: event.event, data } as ChatStreamEvent;
    if (message.event === "error") throw new Error(message.data.error);
    if (message.event === "delta") {
      if (typeof message.data.text !== "string")
        throw new Error("问答流数据异常");
      options.onDelta(message.data.text);
    }
    if (message.event === "done") {
      if (typeof message.data.data?.answer !== "string")
        throw new Error("问答结果异常");
      return message.data.data;
    }
  }
  throw new Error("回答连接已中断，请重试");
}
