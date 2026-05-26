// @ts-nocheck

export default function ImportSection({
  sectionId,
  isActive,
  setPanelRef,
  importSteps,
  importStage,
  fileInputRef,
  selectedFile,
  setSelectedFile,
  formatFileSize,
  parseSelectedFile,
  showToast,
  importText,
  setImportText,
  extractFromPastedText,
  preview,
  savePreview,
  statusLabel,
  previewIngestMeta,
  previewQualityScore,
  qualityLabel,
  updatePreview,
  commitPreview
}) {
  return (
    <section
      id={sectionId}
      ref={setPanelRef}
      className={`panel ${isActive ? "active" : ""}`}
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">Knowledge Production</p>
          <h3>文档导入与自动提炼</h3>
        </div>
      </div>

      <article className="surface-card import-flow-card">
        <div className="stepper-grid">
          {importSteps.map(([index, label], position) => {
            const active = importStage === position + 1;
            const completed = importStage > position + 1;
            return (
              <div
                className={`stepper-item ${active ? "active" : ""} ${completed ? "completed" : ""}`}
                key={label}
              >
                <span className="stepper-index">{index}</span>
                <div>
                  <p className="card-label">阶段 {index}</p>
                  <strong>{label}</strong>
                </div>
              </div>
            );
          })}
        </div>
      </article>

      <div className="two-column">
        <article className="surface-card">
          <div className="card-head">
            <div>
              <p className="card-label">Upload</p>
              <h4>上传文件或粘贴原文</h4>
            </div>
          </div>

          <div className="import-info-grid">
            <div className="info-mini-card">
              <p className="card-label">支持格式</p>
              <strong>.docx / .pdf / 图片 / .txt / .md</strong>
            </div>
            <div className="info-mini-card">
              <p className="card-label">自动提炼</p>
              <strong>标题 · 摘要 · 标签 · 分类</strong>
            </div>
            <div className="info-mini-card">
              <p className="card-label">多模态能力</p>
              <strong>PDF 解析 · 图片 OCR</strong>
            </div>
          </div>

          <div className="upload-box">
            <input
              ref={fileInputRef}
              type="file"
              accept=".docx,.pdf,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp,.heic"
              onChange={(event) =>
                setSelectedFile(event.target.files?.[0] || null)
              }
            />
            <p>
              支持 `.docx`、`.pdf`、`.png/.jpg/.jpeg/.webp/.heic`、`.txt`、`.md`、`.csv`、`.json`；
              PDF 会先走文本提取，图片会走 OCR，再自动生成标题、摘要、标签与分类建议。
            </p>
          </div>
          <div className="meta-line">
            <span className="meta-pill">
              当前文件：{selectedFile?.name || "未选择"}
            </span>
            <span className="meta-pill">
              来源模式：{selectedFile ? "文档导入" : "手动粘贴"}
            </span>
            <span className="meta-pill">
              文件大小：{formatFileSize(selectedFile?.size)}
            </span>
          </div>

          <div className="action-row">
            <button
              type="button"
              className="primary-btn"
              onClick={() =>
                parseSelectedFile().catch((error) => showToast(error.message))
              }
            >
              解析文件
            </button>
          </div>

          <label>
            <span>或直接粘贴文档原文</span>
            <textarea
              rows={12}
              value={importText}
              onChange={(event) => setImportText(event.target.value)}
              placeholder="把制度、FAQ、会议纪要、复盘内容粘贴到这里"
            />
          </label>

          <div className="action-row">
            <button
              type="button"
              className="ghost-btn"
              onClick={() =>
                extractFromPastedText().catch((error) =>
                  showToast(error.message)
                )
              }
            >
              提炼文本为知识
            </button>
          </div>
        </article>

        <article className="surface-card">
          <div className="card-head">
            <div>
              <p className="card-label">Preview</p>
              <h4>导入预览</h4>
            </div>
          </div>

          {preview ? (
            <form
              className="editor-form"
              onSubmit={(event) =>
                savePreview(event).catch((error) => showToast(error.message))
              }
            >
              <div className="preview-summary">
                <p>
                  <strong>{preview.title}</strong>
                </p>
                <p className="recent-meta">{preview.summary || "暂无摘要"}</p>
              </div>
              <div className="meta-line">
                <span className="score-pill">
                  分类：{preview.category || "待识别"}
                </span>
                <span className="score-pill">
                  状态：{statusLabel(preview.status || "available")}
                </span>
                <span className="score-pill">
                  标签数：
                  {Array.isArray(preview.tags) ? preview.tags.length : 0}
                </span>
                {previewIngestMeta?.extraction_strategy ? (
                  <span className="score-pill">
                    解析策略：{previewIngestMeta.extraction_strategy}
                  </span>
                ) : null}
              </div>
              <div className="mini-stat-grid compact">
                <div className="info-mini-card">
                  <p className="card-label">质量评分</p>
                  <strong>{previewQualityScore.toFixed(1)}</strong>
                  <p className="recent-meta">
                    {qualityLabel(previewQualityScore)}
                  </p>
                </div>
                <div className="info-mini-card">
                  <p className="card-label">媒体类型</p>
                  <strong>{preview.media_type || "text"}</strong>
                  <p className="recent-meta">决定后续展示方式</p>
                </div>
                {previewIngestMeta ? (
                  <div className="info-mini-card">
                    <p className="card-label">OCR / 页数</p>
                    <strong>
                      {previewIngestMeta.ocr_used ? "已启用 OCR" : "文本提取"} ·{" "}
                      {previewIngestMeta.page_count || 1} 页
                    </strong>
                    <p className="recent-meta">
                      {previewIngestMeta.empty_text
                        ? "文字较少，建议补充人工说明"
                        : "识别结果可继续人工校对"}
                    </p>
                  </div>
                ) : null}
              </div>
              {previewIngestMeta?.empty_text ? (
                <p className="form-hint">
                  当前文件已完成解析，但机器识别到的文字较少。建议补充摘要、正文说明或上传更清晰的 PDF / 图片。
                </p>
              ) : null}

              <label>
                <span>标题</span>
                <input
                  value={preview.title || ""}
                  onChange={(event) => updatePreview("title", event.target.value)}
                />
              </label>
              <div className="split-grid">
                <label>
                  <span>分类</span>
                  <input
                    value={preview.category || ""}
                    onChange={(event) =>
                      updatePreview("category", event.target.value)
                    }
                  />
                </label>
                <label>
                  <span>状态</span>
                  <select
                    value={preview.status || "available"}
                    onChange={(event) =>
                      updatePreview("status", event.target.value)
                    }
                  >
                    <option value="available">可用</option>
                    <option value="draft">草稿</option>
                    <option value="unavailable">不可用</option>
                  </select>
                </label>
              </div>
              <label>
                <span>标签</span>
                <input
                  value={
                    Array.isArray(preview.tags)
                      ? preview.tags.join(", ")
                      : preview.tags || ""
                  }
                  onChange={(event) =>
                    updatePreview(
                      "tags",
                      event.target.value
                        .split(/[，,、;/\s]+/u)
                        .filter(Boolean)
                    )
                  }
                />
              </label>
              <label>
                <span>摘要</span>
                <textarea
                  value={preview.summary || ""}
                  onChange={(event) =>
                    updatePreview("summary", event.target.value)
                  }
                  rows={4}
                />
              </label>
              <label>
                <span>正文</span>
                <textarea
                  value={preview.content || ""}
                  onChange={(event) =>
                    updatePreview("content", event.target.value)
                  }
                  rows={10}
                />
              </label>
              <div className="action-row">
                <button type="submit" className="primary-btn">
                  保存为可用知识
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() =>
                    commitPreview("draft").catch((error) =>
                      showToast(error.message)
                    )
                  }
                >
                  保存为草稿
                </button>
              </div>
            </form>
          ) : (
            <div className="preview-empty">
              解析完成后，这里会展示 AI 生成的标题、摘要、分类和标签建议。
            </div>
          )}
        </article>
      </div>
    </section>
  );
}
