"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, use, useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  buildViewUrl,
  type KnowledgeHubView
} from "../shared/routes";
import KnowledgeHubShell from "./knowledge-hub-shell";

const ToastContext = createContext<(message: string) => void>(() => {});

export function useHubToast() {
  return use(ToastContext);
}

/** 提供全局导航、搜索和提示。业务状态由各路由传入的页面组件管理。 */
export default function KnowledgeHub({
  view,
  children
}: {
  view: KnowledgeHubView;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [toast, showToast] = useState("");

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => showToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const searchValue = params.get(view === "chat" ? "question" : "query") || "";

  function submitSearch(value: string) {
    const query = value.trim();
    if (view === "chat" && !query) {
      showToast("先输入一个问题");
      return;
    }
    const target =
      view === "chat"
        ? buildViewUrl("chat", {
            question: query,
            agent_id: params.get("agent_id")
          })
        : buildViewUrl("knowledge", { query });
    const current = params.size ? `${pathname}?${params}` : pathname;
    if (target !== current) router.push(target);
  }

  return (
    <ToastContext value={showToast}>
      <KnowledgeHubShell
        view={view}
        searchValue={searchValue}
        onSearch={submitSearch}
        navigate={(nextView) => router.push(buildViewUrl(nextView))}
        toast={toast}
      >
        {children}
      </KnowledgeHubShell>
    </ToastContext>
  );
}
