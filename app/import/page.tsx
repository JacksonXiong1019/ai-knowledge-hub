import { Suspense } from "react";
import KnowledgeHub from "../../components/knowledge-hub";
import { getKnowledgeHubBootstrapData } from "../../lib/knowledge-hub-bootstrap";

export default async function ImportPage() {
  const props = await getKnowledgeHubBootstrapData("import");
  return (
    <Suspense fallback={null}>
      <KnowledgeHub {...props} initialView="import" routeMode />
    </Suspense>
  );
}
