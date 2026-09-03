import { Suspense } from "react";
import KnowledgeHub from "../../components/knowledge-hub";
import { getKnowledgeHubBootstrapData } from "../../lib/knowledge-hub-bootstrap";

export default async function AgentsPage() {
  const props = await getKnowledgeHubBootstrapData("agents");
  return (
    <Suspense fallback={null}>
      <KnowledgeHub {...props} initialView="agents" routeMode />
    </Suspense>
  );
}
