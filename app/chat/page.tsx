import { Suspense } from "react";
import KnowledgeHub from "../../components/knowledge-hub";
import { getKnowledgeHubBootstrapData } from "../../lib/knowledge-hub-bootstrap";

export default async function ChatPage() {
  const props = await getKnowledgeHubBootstrapData("chat");
  return (
    <Suspense fallback={null}>
      <KnowledgeHub {...props} initialView="chat" routeMode />
    </Suspense>
  );
}
