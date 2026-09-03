import { Suspense } from "react";
import KnowledgeHub from "../../components/knowledge-hub";
import { getKnowledgeHubBootstrapData } from "../../lib/knowledge-hub-bootstrap";

export default async function EditorPage() {
  const props = await getKnowledgeHubBootstrapData("editor");
  return (
    <Suspense fallback={null}>
      <KnowledgeHub {...props} initialView="editor" routeMode />
    </Suspense>
  );
}
