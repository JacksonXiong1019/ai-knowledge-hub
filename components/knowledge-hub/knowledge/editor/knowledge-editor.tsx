"use client";

import Link from "next/link";
import type { KnowledgeItem } from "../../../../lib/knowledge-types";
import { buildViewUrl } from "../../shared/routes";
import KnowledgeEditorSection from "./knowledge-editor-section";
import { useKnowledgeEditor } from "./use-knowledge-editor";

export default function KnowledgeEditor({
  initialItem,
  editId
}: {
  initialItem: KnowledgeItem | null;
  editId: string;
}) {
  const editor = useKnowledgeEditor(initialItem);
  if (editId && !initialItem) {
    return (
      <section className="panel active" role="alert">
        <h3>找不到这篇知识</h3>
        <p>条目可能已被删除，请返回知识库选择其他文档。</p>
        <Link className="ghost-btn" href={buildViewUrl("knowledge")}>
          返回知识库
        </Link>
      </section>
    );
  }
  return <KnowledgeEditorSection editor={editor} />;
}
