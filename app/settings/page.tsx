import { Suspense } from "react";
import KnowledgeHub from "../../components/knowledge-hub";
import { getKnowledgeHubBootstrapData } from "../../lib/knowledge-hub-bootstrap";

export default async function SettingsPage() {
  const props = await getKnowledgeHubBootstrapData("settings");
  return (
    <Suspense fallback={null}>
      <KnowledgeHub {...props} initialView="settings" routeMode />
    </Suspense>
  );
}
