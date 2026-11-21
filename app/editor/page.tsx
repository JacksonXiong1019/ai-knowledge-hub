import KnowledgeHub from "../../components/knowledge-hub/shell/knowledge-hub";
import KnowledgeEditor from "../../components/knowledge-hub/knowledge/editor/knowledge-editor";
import {
  readQueryParam,
  type HubSearchParams
} from "../../components/knowledge-hub/shared/routes";
import { getKnowledgeItem } from "../../lib/knowledge-service";

export default async function EditorPage({
  searchParams
}: {
  searchParams: Promise<HubSearchParams>;
}) {
  const editId = readQueryParam(await searchParams, "edit");
  const id = Number(editId);
  const item =
    Number.isSafeInteger(id) && id > 0 ? await getKnowledgeItem(id) : null;
  return (
    <KnowledgeHub view="editor">
      <KnowledgeEditor key={editId} initialItem={item} editId={editId} />
    </KnowledgeHub>
  );
}
