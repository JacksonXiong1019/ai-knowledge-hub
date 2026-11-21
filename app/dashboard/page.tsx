import { connection } from "next/server";
import KnowledgeHub from "../../components/knowledge-hub/shell/knowledge-hub";
import DashboardSection from "../../components/knowledge-hub/platform/dashboard-section";
import { buildDashboardData } from "../../lib/knowledge-service";

export default async function DashboardPage() {
  await connection();
  const dashboard = await buildDashboardData();
  return (
    <KnowledgeHub view="dashboard">
      <DashboardSection dashboard={dashboard} />
    </KnowledgeHub>
  );
}
