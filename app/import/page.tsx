import KnowledgeHub from "../../components/knowledge-hub/shell/knowledge-hub";
import ImportWorkspace from "../../components/knowledge-hub/knowledge/import/import-workspace";
import { Suspense } from "react";

export default function ImportPage() {
  return (
    <Suspense fallback={null}>
      <KnowledgeHub view="import">
        <ImportWorkspace />
      </KnowledgeHub>
    </Suspense>
  );
}
