import { Suspense } from "react";
import KnowledgeHub from "../../components/knowledge-hub";
import { getKnowledgeHubBootstrapData } from "../../lib/knowledge-hub-bootstrap";

export default async function SkillsPage() {
  const props = await getKnowledgeHubBootstrapData("skills");
  return (
    <Suspense fallback={null}>
      <KnowledgeHub {...props} initialView="skills" routeMode />
    </Suspense>
  );
}
