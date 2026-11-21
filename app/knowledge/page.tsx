import KnowledgeHub from "../../components/knowledge-hub/shell/knowledge-hub";
import KnowledgeCatalog from "../../components/knowledge-hub/knowledge/catalog/knowledge-catalog";
import {
  readQueryParam,
  type HubSearchParams
} from "../../components/knowledge-hub/shared/routes";
import { listKnowledge } from "../../lib/knowledge-service";

export default async function KnowledgePage({
  searchParams
}: {
  searchParams: Promise<HubSearchParams>;
}) {
  const params = await searchParams;
  const filters = {
    query: readQueryParam(params, "query"),
    status: readQueryParam(params, "status"),
    category: readQueryParam(params, "category"),
    tag: readQueryParam(params, "tag")
  };
  const items = await listKnowledge(filters);
  return (
    <KnowledgeHub view="knowledge">
      <KnowledgeCatalog
        key={JSON.stringify(filters)}
        initialItems={items}
        initialFilters={filters}
      />
    </KnowledgeHub>
  );
}
