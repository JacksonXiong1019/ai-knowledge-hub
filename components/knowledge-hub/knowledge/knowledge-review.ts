import { requestJson } from "../shared/client";
import type { KnowledgeItem } from "../../../lib/knowledge-types";

export type ReviewDecision = "submit" | "approve" | "reject";
type ReviewFields = Pick<
  KnowledgeItem,
  "id" | "owner" | "reviewer" | "review_note"
>;

const reviewMessages = {
  submit: "知识已提交审核",
  approve: "知识已审核通过并发布",
  reject: "知识已驳回，已退回草稿"
};

/**
 * 提交知识条目的审核操作。列表入口可弹窗补齐人员和说明，编辑器直接使用表单字段。
 *
 * @returns 更新后的条目。取消弹窗或缺少必填人员时返回 `undefined`。
 */
export async function reviewKnowledge(
  fields: ReviewFields,
  decision: ReviewDecision,
  showToast: (message: string) => void,
  promptForDetails = false
) {
  let owner = fields.owner?.trim() || "";
  let reviewer = fields.reviewer?.trim() || "";
  let note = fields.review_note?.trim() || "";
  const submitting = decision === "submit";

  if (promptForDetails) {
    const role = submitting ? "知识负责人" : "审核人";
    const actor = window.prompt(
      `请输入${role}`,
      (submitting ? owner : reviewer) || role
    );
    if (actor === null) return;
    const explanation = window.prompt("请输入审核说明（可选）", note);
    if (explanation === null) return;
    if (submitting) owner = actor.trim();
    else reviewer = actor.trim();
    note = explanation.trim();
  }

  if (submitting ? !owner : !reviewer) {
    showToast(submitting ? "提交审核前先填写知识负责人" : "审核前先填写审核人");
    return;
  }
  const { item } = await requestJson<{ item: KnowledgeItem }>(
    `/api/knowledge/${fields.id}/review`,
    {
      method: "POST",
      body: JSON.stringify({ decision, owner, reviewer, review_note: note })
    }
  );
  showToast(reviewMessages[decision]);
  return item;
}
