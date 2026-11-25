export type ServerSentEvent = {
  event: string;
  data: string;
};

/**
 * 从任意字节分块中解析以空行结尾的 SSE 事件，保留跨块的 UTF-8 字符和事件字段。
 * 调用方提前结束迭代或中止请求时，取消读取并释放 reader。
 */
export async function* readServerSentEvents(
  stream: ReadableStream<Uint8Array>,
  signal?: AbortSignal
): AsyncGenerator<ServerSentEvent> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let event = "message";
  let data: string[] = [];
  let pendingCarriageReturn = false;
  const abort = () => {
    void reader.cancel(signal?.reason).catch(() => {});
  };
  signal?.addEventListener("abort", abort, { once: true });

  try {
    while (true) {
      signal?.throwIfAborted();
      const { value, done } = await reader.read();
      signal?.throwIfAborted();
      let chunk = done
        ? decoder.decode()
        : decoder.decode(value, { stream: true });
      if (chunk.length) {
        if (pendingCarriageReturn && chunk.startsWith("\n")) {
          chunk = chunk.slice(1);
        }
        pendingCarriageReturn = chunk.endsWith("\r");
        buffer += chunk.replace(/\r\n?/g, "\n");
      }

      let lineEnd: number;
      while ((lineEnd = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 1);
        if (!line) {
          if (data.length) yield { event, data: data.join("\n") };
          event = "message";
          data = [];
          continue;
        }
        if (line.startsWith(":")) continue;
        const separator = line.indexOf(":");
        const field = separator < 0 ? line : line.slice(0, separator);
        const rawValue = separator < 0 ? "" : line.slice(separator + 1);
        const fieldValue = rawValue.startsWith(" ")
          ? rawValue.slice(1)
          : rawValue;
        if (field === "event") event = fieldValue || "message";
        if (field === "data") data.push(fieldValue);
      }
      if (done) break;
    }
  } finally {
    signal?.removeEventListener("abort", abort);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
