import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { chatPayloadSchema } from "../../../lib/api-schemas";
import { answerQuestion } from "../../../lib/knowledge-service";
import type { ChatStreamEvent } from "../../../lib/knowledge-types";

export const runtime = "nodejs";

/**
 * 按 `Accept` 返回 JSON 或 SSE。SSE 响应开始后，问答失败通过 `error` 事件通知客户端。
 */
export async function POST(request: NextRequest) {
  try {
    const payload = chatPayloadSchema.parse(await request.json());
    if (request.headers.get("accept")?.includes("text/event-stream")) {
      const cancellation = new AbortController();
      const signal = AbortSignal.any([request.signal, cancellation.signal]);
      const encoder = new TextEncoder();
      let closed = false;
      let heartbeat: ReturnType<typeof setInterval>;

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          const send = ({ event, data }: ChatStreamEvent) => {
            signal.throwIfAborted();
            if (!closed) {
              controller.enqueue(
                encoder.encode(
                  `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
                )
              );
            }
          };
          const close = () => {
            clearInterval(heartbeat);
            if (!closed) {
              closed = true;
              controller.close();
            }
          };
          signal.addEventListener("abort", close, { once: true });
          heartbeat = setInterval(() => {
            if (!closed && !signal.aborted) {
              controller.enqueue(encoder.encode(": keepalive\n\n"));
            }
          }, 15_000);

          void (async () => {
            try {
              send({ event: "status", data: { phase: "answering" } });
              const data = await answerQuestion(payload.question, {
                agent_id: payload.agent_id,
                session_id: payload.session_id,
                signal,
                onDelta: (text: string) =>
                  send({ event: "delta", data: { text } })
              });
              send({ event: "done", data: { data } });
            } catch (error) {
              if (!signal.aborted) {
                send({
                  event: "error",
                  data: {
                    error: error instanceof Error ? error.message : "问答失败"
                  }
                });
              }
            } finally {
              signal.removeEventListener("abort", close);
              close();
            }
          })();
        },
        cancel() {
          closed = true;
          clearInterval(heartbeat);
          cancellation.abort();
        }
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          "X-Accel-Buffering": "no"
        }
      });
    }
    const data = await answerQuestion(payload.question || "", {
      agent_id: payload.agent_id || "",
      session_id: payload.session_id || ""
    });
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "问答失败";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
