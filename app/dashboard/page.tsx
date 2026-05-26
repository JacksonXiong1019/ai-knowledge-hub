import { Suspense } from "react";
import KnowledgeHub from "../../components/knowledge-hub";
import { getKnowledgeHubBootstrapData } from "../../lib/knowledge-hub-bootstrap";

export default async function DashboardPage() {
  const props = await getKnowledgeHubBootstrapData("dashboard");
  return (
    <Suspense fallback={null}>
      <KnowledgeHub {...props} initialView="dashboard" routeMode />
    </Suspense>
  );
}
