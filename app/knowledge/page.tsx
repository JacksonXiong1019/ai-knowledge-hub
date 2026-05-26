import { Suspense } from "react";
import KnowledgeHub from "../../components/knowledge-hub";
import { getKnowledgeHubBootstrapData } from "../../lib/knowledge-hub-bootstrap";

export default async function KnowledgePage() {
  const props = await getKnowledgeHubBootstrapData("knowledge");
  return (
    <Suspense fallback={null}>
      <KnowledgeHub {...props} initialView="knowledge" routeMode />
    </Suspense>
  );
}
