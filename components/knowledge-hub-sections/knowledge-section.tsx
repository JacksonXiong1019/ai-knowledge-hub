// @ts-nocheck
"use client";

import { VirtualList } from "./virtual-list";

export default function KnowledgeSection({
  sectionId,
  isActive,
  setPanelRef,
  filteredDraftCount,
  filteredPendingCount,
  filteredRiskCount,
  filters,
  setFilters,
  applyFilters,
  resetFilters,
  categoryOptions,
  hasActiveQuery,
  knowledge,
  statusLabel,
  reviewStatusLabel,
  handleKnowledgeAction,
  handleReviewAction,
  showToast,
  populateEditor,
  form,
  titleInputRef,
  currentGovernanceTips,
  duplicateCurrentAsDraft,
  updateForm,
  saveKnowledge,
  extractEditorFields,
  resetEditor,
  canSubmitCurrent,
  canApproveCurrent,
  versionLoading,
  versionHistory,
  versionActionLabel,
  formatDate
}) {
  return (
    <section
      id={sectionId}
      ref={setPanelRef}
      className={`panel ${isActive ? "active" : ""}`}
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">Knowledge Ops</p>
          <h3>知识管理</h3>
        </div>
      </div>

      <article className="surface-card ops-summary-card">
        <div className="mini-stat-grid">
          <div className="info-mini-card">
            <p className="card-label">当前结果</p>
            <strong>{knowledge.length} 条</strong>
          </div>
          <div className="info-mini-card">
            <p className="card-label">草稿占比</p>
            <strong>{filteredDraftCount} 条待完善</strong>
          </div>
          <div className="info-mini-card">
            <p className="card-label">待审核</p>
            <strong>{filteredPendingCount} 条</strong>
          </div>
          <div className="info-mini-card">
            <p className="card-label">治理风险</p>
            <strong>{filteredRiskCount} 条需补字段</strong>
          </div>
        </div>
        <div className="meta-line">
          <span className="meta-pill">
            筛选关键词：{filters.query || "全部"}
          </span>
          <span className="meta-pill">
            当前分类：{filters.category || "全部分类"}
          </span>
          <span className="meta-pill">
            当前状态：{filters.status || "全部状态"}
          </span>
        </div>
      </article>

      <article className="surface-card filter-card">
        <div className="filter-grid">
          <label>
            <span>关键词检索</span>
            <input
              value={filters.query}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  query: event.target.value
                }))
              }
              type="text"
              placeholder="搜索标题、摘要、标签或正文"
            />
          </label>
          <label>
            <span>状态</span>
            <select
              value={filters.status}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  status: event.target.value
                }))
              }
            >
              <option value="">全部状态</option>
              <option value="available">可用</option>
              <option value="draft">草稿</option>
              <option value="unavailable">不可用</option>
            </select>
          </label>
          <label>
            <span>分类</span>
            <select
              value={filters.category}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  category: event.target.value
                }))
              }
            >
              <option value="">全部分类</option>
              {categoryOptions.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>标签</span>
            <input
              value={filters.tag}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  tag: event.target.value
                }))
              }
              type="text"
              placeholder="例如：Agent / 合规"
            />
          </label>
        </div>
        <div className="action-row">
          <button
            type="button"
            className="primary-btn"
            onClick={() =>
              applyFilters().catch((error) => showToast(error.message))
            }
          >
            应用筛选
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() =>
              resetFilters().catch((error) => showToast(error.message))
            }
          >
            重置
          </button>
        </div>
      </article>

      <div className="knowledge-layout">
        <article className="surface-card">
          <div className="card-head">
            <div>
              <p className="card-label">Knowledge List</p>
              <h4>知识条目列表</h4>
              {hasActiveQuery ? (
                <p className="inline-note">
                  结果按关键词命中和向量相似度混合排序，方便解释为什么这条结果更靠前。
                </p>
              ) : null}
            </div>
          </div>
          <VirtualList
            items={knowledge}
            estimateSize={(index, item) => {
              const tagCount = Array.isArray(item?.tags) ? item.tags.length : 0;
              const actionRows = item?.review_status === "pending" ? 2 : 1;
              return 220 + Math.min(tagCount, 6) * 12 + actionRows * 28;
            }}
            overscan={5}
            viewportClassName="knowledge-list knowledge-list-scroll"
            emptyState={
              <div className="preview-empty">
                没有符合条件的知识条目，试试调整筛选条件或新建一条知识。
              </div>
            }
            getItemKey={(item) => item.id}
            renderItem={(item) => {
              const canSubmit =
                item.status !== "available" &&
                item.review_status !== "pending";
              const canApproveReject = item.review_status === "pending";

              return (
                <div className="virtual-item-slot">
                  <article className="knowledge-card">
                    <div className="knowledge-card-head">
                      <div>
                        <h5>{item.title}</h5>
                        <p className="knowledge-meta">
                          {item.summary || "暂无摘要"}
                        </p>
                      </div>
                      <div className="badge-stack">
                        <span className={`status-badge status-${item.status}`}>
                          {statusLabel(item.status)}
                        </span>
                        <span
                          className={`status-badge review-badge review-${item.review_status || "none"}`}
                        >
                          {reviewStatusLabel(item.review_status)}
                        </span>
                      </div>
                    </div>

                    <div className="meta-line">
                      <span className="meta-pill">分类：{item.category}</span>
                      <span className="meta-pill">来源：{item.source_type}</span>
                      <span className="meta-pill">热度：{item.usage_count}</span>
                      <span className="meta-pill">
                        质量分：{item.quality_score}
                      </span>
                      {item.owner ? (
                        <span className="meta-pill">负责人：{item.owner}</span>
                      ) : null}
                      {item.reviewer ? (
                        <span className="meta-pill">审核人：{item.reviewer}</span>
                      ) : null}
                    </div>

                    {hasActiveQuery ? (
                      <div className="score-strip">
                        <span className="score-pill">
                          混合分 {Number(item.match_score || 0).toFixed(2)}
                        </span>
                        <span className="score-pill">
                          关键词 {Number(item.lexical_score || 0).toFixed(2)}
                        </span>
                        <span className="score-pill">
                          语义 {Number(item.semantic_score || 0).toFixed(2)}
                        </span>
                      </div>
                    ) : null}

                    <div className="chip-cloud">
                      {(item.tags || []).map((tag) => (
                        <span className="chip" key={`${item.id}-${tag}`}>
                          {tag}
                        </span>
                      ))}
                    </div>

                    {item.review_note ? (
                      <p className="review-note">审核说明：{item.review_note}</p>
                    ) : null}

                    <div className="knowledge-actions">
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() =>
                          handleKnowledgeAction("edit", item).catch((error) =>
                            showToast(error.message)
                          )
                        }
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() =>
                          handleKnowledgeAction("use", item).catch((error) =>
                            showToast(error.message)
                          )
                        }
                      >
                        用于问答
                      </button>
                      {canSubmit ? (
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() =>
                            handleReviewAction(item, "submit").catch((error) =>
                              showToast(error.message)
                            )
                          }
                        >
                          提交审核
                        </button>
                      ) : null}
                      {canApproveReject ? (
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() =>
                            handleReviewAction(item, "approve").catch((error) =>
                              showToast(error.message)
                            )
                          }
                        >
                          通过
                        </button>
                      ) : null}
                      {canApproveReject ? (
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() =>
                            handleReviewAction(item, "reject").catch((error) =>
                              showToast(error.message)
                            )
                          }
                        >
                          驳回
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="mini-btn danger-btn"
                        onClick={() =>
                          handleKnowledgeAction("delete", item).catch((error) =>
                            showToast(error.message)
                          )
                        }
                      >
                        删除
                      </button>
                    </div>
                  </article>
                </div>
              );
            }}
          />
        </article>

        <article className="surface-card">
          <div className="card-head">
            <div>
              <p className="card-label">Editor</p>
              <h4>{form.id ? `编辑：${form.title}` : "新建知识条目"}</h4>
              {form.id ? (
                <div className="meta-line">
                  <span className={`status-badge status-${form.status}`}>
                    {statusLabel(form.status)}
                  </span>
                  <span
                    className={`status-badge review-badge review-${form.review_status || "none"}`}
                  >
                    {reviewStatusLabel(form.review_status)}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          {form.id ? (
            <article className="inline-insight-card">
              <div className="card-head compact">
                <div>
                  <p className="card-label">Governance Tips</p>
                  <h4>治理提醒</h4>
                </div>
                <button
                  type="button"
                  className="mini-btn"
                  onClick={duplicateCurrentAsDraft}
                >
                  复制为草稿
                </button>
              </div>
              {currentGovernanceTips.length ? (
                <div className="bullet-list">
                  {currentGovernanceTips.map((item) => (
                    <p key={item}>{item}</p>
                  ))}
                </div>
              ) : (
                <p className="inline-note">
                  当前条目的摘要、标签、负责人和审核状态都比较完整，可以直接推进发布或复用。
                </p>
              )}
            </article>
          ) : (
            <article className="inline-insight-card">
              <p className="card-label">Editor Guide</p>
              <p className="inline-note">
                建议优先录入摘要、标签、责任人和审核信息，这样后续治理和 Agent
                调用体验会更完整。
              </p>
            </article>
          )}

          <form
            className="editor-form"
            onSubmit={(event) =>
              saveKnowledge(event).catch((error) => showToast(error.message))
            }
          >
            <label>
              <span>标题</span>
              <input
                ref={titleInputRef}
                value={form.title}
                onChange={(event) => updateForm("title", event.target.value)}
                required
                placeholder="例如：审批制度 FAQ"
              />
            </label>

            <div className="split-grid">
              <label>
                <span>分类</span>
                <input
                  value={form.category}
                  onChange={(event) => updateForm("category", event.target.value)}
                  placeholder="例如：业务流程"
                />
              </label>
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
            </div>

            <div className="split-grid">
              <label>
                <span>标签</span>
                <input
                  value={form.tags}
                  onChange={(event) => updateForm("tags", event.target.value)}
                  placeholder="使用逗号分隔多个标签"
                />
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
                  <option value="insight">对话沉淀</option>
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
                  onChange={(event) =>
                    updateForm("reviewer", event.target.value)
                  }
                  placeholder="例如：李四"
                />
              </label>
            </div>

            <label>
              <span>审核状态</span>
              <select
                value={form.review_status}
                onChange={(event) =>
                  updateForm("review_status", event.target.value)
                }
              >
                <option value="approved">已通过</option>
                <option value="pending">待审核</option>
                <option value="rejected">已驳回</option>
                <option value="none">未设置</option>
              </select>
            </label>
            <p className="form-hint">
              条目标记为“可用”时，系统会自动将审核状态归为“已通过”。
            </p>

            <label>
              <span>摘要</span>
              <textarea
                value={form.summary}
                onChange={(event) => updateForm("summary", event.target.value)}
                rows={3}
                placeholder="可手动写摘要，也可以交给 AI 自动提炼"
              />
            </label>

            <label>
              <span>正文</span>
              <textarea
                value={form.content}
                onChange={(event) => updateForm("content", event.target.value)}
                rows={10}
                required
                placeholder="输入知识正文、SOP、制度说明或复盘结论"
              />
            </label>

            <div className="split-grid">
              <label>
                <span>来源名称</span>
                <input
                  value={form.source_name}
                  onChange={(event) =>
                    updateForm("source_name", event.target.value)
                  }
                  placeholder="例如：采购制度 V3.docx"
                />
              </label>
              <label>
                <span>附件链接（选填）</span>
                <input
                  value={form.attachment_url}
                  onChange={(event) =>
                    updateForm("attachment_url", event.target.value)
                  }
                  type="url"
                  placeholder="可放图片或外部资源链接"
                />
              </label>
            </div>

            <label>
              <span>审核说明</span>
              <textarea
                value={form.review_note}
                onChange={(event) =>
                  updateForm("review_note", event.target.value)
                }
                rows={3}
                placeholder="记录提交说明、审核意见或驳回原因"
              />
            </label>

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
                AI 提炼字段
              </button>
              <button type="submit" className="primary-btn">
                保存知识
              </button>
              <button type="button" className="ghost-btn" onClick={resetEditor}>
                清空编辑器
              </button>
            </div>

            {form.id ? (
              <div className="action-row">
                {canSubmitCurrent ? (
                  <button
                    type="button"
                    className="mini-btn"
                    onClick={() =>
                      handleReviewAction(
                        {
                          id: Number(form.id),
                          owner: form.owner,
                          reviewer: form.reviewer,
                          review_note: form.review_note
                        },
                        "submit"
                      ).catch((error) => showToast(error.message))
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
                      handleReviewAction(
                        {
                          id: Number(form.id),
                          owner: form.owner,
                          reviewer: form.reviewer,
                          review_note: form.review_note
                        },
                        "approve"
                      ).catch((error) => showToast(error.message))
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
                      handleReviewAction(
                        {
                          id: Number(form.id),
                          owner: form.owner,
                          reviewer: form.reviewer,
                          review_note: form.review_note
                        },
                        "reject"
                      ).catch((error) => showToast(error.message))
                    }
                  >
                    驳回退回
                  </button>
                ) : null}
              </div>
            ) : null}
          </form>

          <div className="editor-divider" />
          <div className="card-head">
            <div>
              <p className="card-label">Version History</p>
              <h4>版本与审核轨迹</h4>
            </div>
          </div>
          {form.id ? (
            versionLoading ? (
              <div className="preview-empty">版本记录加载中...</div>
            ) : versionHistory.length ? (
              <div className="version-list">
                {versionHistory.map((item) => (
                  <article className="version-item" key={item.id}>
                    <div className="version-top">
                      <div>
                        <p className="version-title">
                          {versionActionLabel(item.action_type)}
                        </p>
                        <p className="recent-meta">
                          时间：{formatDate(item.snapshot_at)}
                        </p>
                      </div>
                      <div className="badge-stack">
                        <span className={`status-badge status-${item.status}`}>
                          {statusLabel(item.status)}
                        </span>
                        <span
                          className={`status-badge review-badge review-${item.review_status || "none"}`}
                        >
                          {reviewStatusLabel(item.review_status)}
                        </span>
                      </div>
                    </div>
                    <div className="meta-line">
                      <span className="meta-pill">标题：{item.title}</span>
                      <span className="meta-pill">分类：{item.category}</span>
                      {item.owner ? (
                        <span className="meta-pill">
                          负责人：{item.owner}
                        </span>
                      ) : null}
                      {item.reviewer ? (
                        <span className="meta-pill">
                          审核人：{item.reviewer}
                        </span>
                      ) : null}
                    </div>
                    {item.review_note ? (
                      <p className="review-note">说明：{item.review_note}</p>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : (
              <div className="preview-empty">当前条目还没有历史版本。</div>
            )
          ) : (
            <div className="preview-empty">
              先选择或创建一个知识条目，这里会展示完整版本和审核轨迹。
            </div>
          )}
        </article>
      </div>
    </section>
  );
}
