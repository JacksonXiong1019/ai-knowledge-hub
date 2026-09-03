// @ts-nocheck
"use client";

export default function KnowledgeEditorSection({
  sectionId,
  isActive,
  setPanelRef,
  form,
  titleInputRef,
  updateForm,
  saveKnowledge,
  showToast,
  extractEditorFields,
  resetEditor,
  duplicateCurrentAsDraft,
  canSubmitCurrent,
  canApproveCurrent,
  handleReviewAction,
  statusLabel,
  reviewStatusLabel,
  knowledge,
  populateEditor,
  optimizeEditorContent,
  generateEditorFaqs,
  publishForQa
}) {
  const currentItem = {
    id: Number(form.id),
    owner: form.owner,
    reviewer: form.reviewer,
    review_note: form.review_note
  };
  const pageDirectory = knowledge
    .slice()
    .sort(
      (left, right) =>
        Date.parse(String(right.updated_at || "")) -
        Date.parse(String(left.updated_at || ""))
    )
    .slice(0, 8);

  return (
    <section
      id={sectionId}
      ref={setPanelRef}
      className={`panel ${isActive ? "active" : ""}`}
    >
      {/* <div className="section-heading">
        <div>
          <p className="eyebrow">Knowledge Studio</p>
          <h3>知识详情与编辑</h3>
        </div>
      </div> */}

      <form
        className="editor-workbench"
        onSubmit={(event) =>
          saveKnowledge(event).catch((error) => showToast(error.message))
        }
      >
        <aside className="editor-rail editor-rail-plain">
          <div className="card-head">
            <div>
              {/* <p className="card-label">Page Directory</p> */}
              <h4>页面目录</h4>
            </div>
          </div>

          <div className="editor-directory-list">
            <button
              type="button"
              className={`editor-directory-item ${form.id ? "" : "active"}`}
              onClick={resetEditor}
            >
              <strong>新建知识条目</strong>
              <span>打开空白编辑器</span>
            </button>
            {pageDirectory.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`editor-directory-item ${
                  String(form.id) === String(item.id) ? "active" : ""
                }`}
                onClick={() => populateEditor(item)}
              >
                <strong>{item.title}</strong>
                <span>{item.category || "未分类"}</span>
              </button>
            ))}
          </div>

          <article className="inline-insight-card">
            <p className="card-label">Entry Meta</p>
            <div className="badge-stack">
              <span className={`status-badge status-${form.status}`}>
                {statusLabel(form.status)}
              </span>
              <span
                className={`status-badge review-badge review-${form.review_status || "none"}`}
              >
                {reviewStatusLabel(form.review_status)}
              </span>
            </div>
            <div className="bullet-list compact">
              <p>分类：{form.category || "待填写"}</p>
              <p>来源：{form.source_type || "manual"}</p>
              <p>负责人：{form.owner || "待填写"}</p>
            </div>
          </article>
        </aside>

        <article className="surface-card editor-core">
          <div className="card-head">
            <div>
              {/* <p className="card-label">Document Editor</p> */}
              <h4>{form.id ? `编辑：${form.title}` : "新建知识条目"}</h4>
            </div>
            <div className="action-row">
              <button type="submit" className="primary-btn">
                保存
              </button>
              <button
                type="button"
                className="ghost-btn"
                onClick={publishForQa}
              >
                转为可问答知识
              </button>
            </div>
          </div>

          <label>
            <span>知识标题</span>
            <input
              ref={titleInputRef}
              value={form.title}
              onChange={(event) => updateForm("title", event.target.value)}
              required
              placeholder="例如：实习生报销流程"
            />
          </label>

          <div className="split-grid">
            <label>
              <span>所属知识库 / 分类</span>
              <input
                value={form.category}
                onChange={(event) => updateForm("category", event.target.value)}
                placeholder="例如：研发部门"
              />
            </label>
            <label>
              <span>标签</span>
              <input
                value={form.tags}
                onChange={(event) => updateForm("tags", event.target.value)}
                placeholder="使用逗号分隔"
              />
            </label>
          </div>

          <div className="split-grid">
            <label>
              <span>状态</span>
              <select
                value={form.status}
                onChange={(event) => updateForm("status", event.target.value)}
              >
                <option value="available">可用</option>
                <option value="draft">草稿</option>
                <option value="unavailable">不可用</option>
              </select>
            </label>
            <label>
              <span>来源类型</span>
              <select
                value={form.source_type}
                onChange={(event) =>
                  updateForm("source_type", event.target.value)
                }
              >
                <option value="manual">手动录入</option>
                <option value="document">文档导入</option>
                <option value="insight">AI 提炼</option>
              </select>
            </label>
          </div>

          <div className="split-grid">
            <label>
              <span>知识负责人</span>
              <input
                value={form.owner}
                onChange={(event) => updateForm("owner", event.target.value)}
                placeholder="例如：张三"
              />
            </label>
            <label>
              <span>审核人</span>
              <input
                value={form.reviewer}
                onChange={(event) => updateForm("reviewer", event.target.value)}
                placeholder="例如：李四"
              />
            </label>
          </div>

          <label>
            <span>摘要</span>
            <textarea
              value={form.summary}
              onChange={(event) => updateForm("summary", event.target.value)}
              rows={4}
              placeholder="这里可以手动维护摘要，也可以交给 AI 提炼"
            />
          </label>

          <label>
            <span>知识正文</span>
            <textarea
              value={form.content}
              onChange={(event) => updateForm("content", event.target.value)}
              rows={22}
              required
              placeholder="像编辑 Notion 文档一样维护正文、FAQ、SOP 或制度内容"
            />
          </label>

          <article className="inline-insight-card editor-inline-assistant">
            <div className="card-head">
              <div>
                <h4>AI 辅助生产</h4>
              </div>
            </div>
            <div className="action-row">
              <button
                type="button"
                className="ghost-btn"
                onClick={() =>
                  extractEditorFields().catch((error) =>
                    showToast(error.message)
                  )
                }
              >
                生成摘要与标签
              </button>
              <button
                type="button"
                className="ghost-btn"
                onClick={() => generateEditorFaqs(true)}
              >
                写入 FAQ 正文
              </button>
              <button
                type="button"
                className="ghost-btn"
                onClick={optimizeEditorContent}
              >
                优化表达
              </button>
            </div>
          </article>

          <label>
            <span>审核说明</span>
            <textarea
              value={form.review_note}
              onChange={(event) =>
                updateForm("review_note", event.target.value)
              }
              rows={4}
              placeholder="记录本次变更原因、审核意见或补充说明"
            />
          </label>

          <div className="action-row">
            <button
              type="button"
              className="ghost-btn"
              onClick={duplicateCurrentAsDraft}
            >
              复制为草稿
            </button>
            <button type="button" className="ghost-btn" onClick={resetEditor}>
              清空当前内容
            </button>
          </div>

          {form.id ? (
            <div className="action-row">
              {canSubmitCurrent ? (
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() =>
                    handleReviewAction(currentItem, "submit").catch((error) =>
                      showToast(error.message)
                    )
                  }
                >
                  提交审核
                </button>
              ) : null}
              {canApproveCurrent ? (
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() =>
                    handleReviewAction(currentItem, "approve").catch((error) =>
                      showToast(error.message)
                    )
                  }
                >
                  审核通过
                </button>
              ) : null}
              {canApproveCurrent ? (
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() =>
                    handleReviewAction(currentItem, "reject").catch((error) =>
                      showToast(error.message)
                    )
                  }
                >
                  驳回退回
                </button>
              ) : null}
            </div>
          ) : null}
        </article>
      </form>
    </section>
  );
}
