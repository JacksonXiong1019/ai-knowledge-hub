import { connection } from "next/server";
import KnowledgeHub from "../../components/knowledge-hub/shell/knowledge-hub";
import SettingsSection from "../../components/knowledge-hub/platform/settings-section";
import { buildDashboardData, getAiConfig } from "../../lib/knowledge-service";

export default async function SettingsPage() {
  await connection();
  const dashboard = await buildDashboardData();
  return (
    <KnowledgeHub view="settings">
      <SettingsSection config={getAiConfig()} stats={dashboard.stats} />
    </KnowledgeHub>
  );
}
