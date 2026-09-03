import { Suspense } from "react";
import KnowledgeHub from "../../components/knowledge-hub";
import { getKnowledgeHubBootstrapData } from "../../lib/knowledge-hub-bootstrap";

export default async function AnalyticsPage() {
  const props = await getKnowledgeHubBootstrapData("analytics");
  return (
    <Suspense fallback={null}>
      <KnowledgeHub {...props} initialView="analytics" routeMode />
    </Suspense>
  );
}
