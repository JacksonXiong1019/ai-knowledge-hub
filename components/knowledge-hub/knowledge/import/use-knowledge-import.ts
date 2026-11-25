import { useEffect, useRef, useState } from "react";
import {
  extractKnowledgePreview,
  requestJson,
  wait
} from "../../shared/client";
import type { ServerJob } from "../../../../lib/server/job-queue";
import { useHubToast } from "../../shell/knowledge-hub";

function toBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.split(",")[1] || "");
    };
    reader.onerror = () => reject(new Error("文件读取失败"));
    reader.readAsDataURL(file);
  });
}

/**
 * 为独立导入页和列表弹窗提供同一套入库流程。一个实例同时处理一项导入。
 * 组件卸载时中止客户端请求和后续轮询，已提交的后台任务仍可继续执行。
 *
 * @param onImported 确认入库后调用，列表用它刷新当前筛选结果。
 */
export function useKnowledgeImport(onImported?: () => void | Promise<void>) {
  const showToast = useHubToast();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importText, setImportText] = useState("");
  const [importJob, setImportJob] = useState<ServerJob | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeImport = useRef<AbortController | null>(null);

  useEffect(() => () => activeImport.current?.abort(), []);

  async function runImport(
    run: (signal: AbortSignal) => Promise<void>,
    successMessage: string
  ) {
    if (activeImport.current) return false;
    const controller = new AbortController();
    activeImport.current = controller;
    setImportBusy(true);

    try {
      await run(controller.signal);
      if (controller.signal.aborted) return false;
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      showToast(successMessage);
      await onImported?.();
      return true;
    } catch (error) {
      if (!controller.signal.aborted) throw error;
      return false;
    } finally {
      activeImport.current = null;
      if (!controller.signal.aborted) {
        setImportJob(null);
        setImportBusy(false);
      }
    }
  }

  async function parseSelectedFile() {
    if (!selectedFile) {
      showToast("先选择一个文件");
      return false;
    }
    return runImport(async (signal) => {
      const encodedContent = await toBase64(selectedFile);
      const response = await requestJson<{ async?: boolean; job?: ServerJob }>(
        "/api/knowledge/import",
        {
          method: "POST",
          body: JSON.stringify({
            file_name: selectedFile.name,
            encoded_content: encodedContent,
            commit: true,
            async: true
          }),
          signal
        }
      );
      if (!response.async || !response.job) return;

      const jobId = response.job.id;
      setImportJob(response.job);
      showToast("文件已提交解析，正在后台导入");
      for (let attempt = 0; attempt < 120; attempt += 1) {
        await wait(500);
        const { job } = await requestJson<{ job: ServerJob }>(
          `/api/jobs/${jobId}`,
          { signal }
        );
        setImportJob(job);
        if (job.status === "completed") return;
        if (job.status === "failed")
          throw new Error(job.error || "文件导入失败");
      }
      throw new Error("导入任务超时，请稍后查看任务状态");
    }, "文件已导入知识库");
  }

  async function extractFromPastedText() {
    if (!importText.trim()) {
      showToast("先粘贴文本内容");
      return false;
    }
    return runImport(async (signal) => {
      const { preview } = await extractKnowledgePreview(
        importText,
        "",
        "",
        signal
      );
      await requestJson("/api/knowledge", {
        method: "POST",
        body: JSON.stringify({
          ...preview,
          source_type: "manual",
          source_name: "pasted-text.txt"
        }),
        signal
      });
      if (!signal.aborted) setImportText("");
    }, "文本已导入知识库");
  }

  return {
    fileInputRef,
    selectedFile,
    setSelectedFile,
    parseSelectedFile,
    showToast,
    importText,
    setImportText,
    extractFromPastedText,
    importBusy,
    importJob
  };
}
