"use client";

import ImportSection from "./import-section";
import { useKnowledgeImport } from "./use-knowledge-import";

export default function ImportWorkspace() {
  const importForm = useKnowledgeImport();
  return <ImportSection {...importForm} />;
}
