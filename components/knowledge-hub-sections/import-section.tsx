import type { Dispatch, RefObject, SetStateAction } from "react";

type ImportJobState = {
  status: string;
} | null;

type ImportFormContentProps = {
  fileInputRef: RefObject<HTMLInputElement | null>;
  selectedFile: File | null;
  setSelectedFile: Dispatch<SetStateAction<File | null>>;
  formatFileSize: (bytes?: number | null) => string;
  parseSelectedFile: () => Promise<unknown>;
  showToast: (message: string) => void;
  importText: string;
  setImportText: Dispatch<SetStateAction<string>>;
  extractFromPastedText: () => Promise<unknown>;
  importJob: ImportJobState;
};

export function ImportFormContent({
  fileInputRef,
  selectedFile,
  setSelectedFile,
  formatFileSize,
  parseSelectedFile,
  showToast,
  importText,
  setImportText,
  extractFromPastedText,
  importJob
}: ImportFormContentProps) {
  const hasSelectedFile = Boolean(selectedFile);
  const hasImportText = importText.trim().length > 0;
  const importBusy =
    importJob &&
    (importJob.status === "queued" || importJob.status === "running");

  return (
    <div className="import-source-stack">
      <section className="import-source-card">
        <div className="import-source-head">
          <div className="import-source-copy">
            <p className="card-label">文件导入</p>
            <strong>上传后直接解析</strong>
            <p className="recent-meta">
              适合 PDF、Word、图片附件，解析后会自动带出标签和分类建议。
            </p>
          </div>
          <span className="mode-chip light">PDF / OCR</span>
        </div>

        <div className="upload-box import-upload-box">
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx,.pdf,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp,.heic"
            onChange={(event) =>
              setSelectedFile(event.target.files?.[0] || null)
            }
          />
          <p>
            支持
            `.docx`、`.pdf`、`.png/.jpg/.jpeg/.webp/.heic`、`.txt`、`.md`、`.csv`、`.json`；
            PDF 会先走文本提取，图片会走
            OCR，再自动生成标题、摘要、标签与分类建议。
          </p>
        </div>

        <div className="meta-line import-inline-meta">
          <span className="meta-pill">
            当前文件：{selectedFile?.name || "待上传"}
          </span>
          <span className="meta-pill">
            文件大小：{formatFileSize(selectedFile?.size)}
          </span>
          {importJob ? (
            <span className="meta-pill">任务状态：{importJob.status}</span>
          ) : null}
        </div>

        <div className="action-row">
          <button
            type="button"
            className="primary-btn"
            disabled={!hasSelectedFile || importBusy}
            onClick={() =>
              parseSelectedFile().catch((error) => showToast(error.message))
            }
          >
            {importBusy ? "后台导入中..." : "解析并导入"}
          </button>
        </div>
      </section>

      <div className="import-divider">
        <span>或</span>
      </div>

      <section className="import-source-card import-source-card-secondary">
        <div className="import-source-head">
          <div className="import-source-copy">
            <p className="card-label">手动粘贴</p>
            <strong>把原文直接喂给提炼器</strong>
            <p className="recent-meta">
              适合制度、FAQ、会议纪要和复盘内容，省去先整理文件的步骤。
            </p>
          </div>
          <span className="mode-chip light">长文本</span>
        </div>

        <label className="import-text-label">
          <span>粘贴文档原文</span>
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
            disabled={!hasImportText}
            onClick={() =>
              extractFromPastedText().catch((error) => showToast(error.message))
            }
          >
            提炼并导入
          </button>
        </div>
      </section>
    </div>
  );
}

export default function ImportSection({
  sectionId,
  isActive,
  setPanelRef,
  ...importFormProps
}: {
  sectionId: string;
  isActive: boolean;
  setPanelRef: (node: HTMLElement | null) => void;
} & ImportFormContentProps) {
  return (
    <section
      id={sectionId}
      ref={setPanelRef}
      className={`panel ${isActive ? "active" : ""}`}
    >
      <article className="surface-card">
        <div className="card-head">
          <div>
            <h4>上传文件或粘贴原文</h4>
            <p className="recent-meta import-card-copy">
              先选输入方式，再直接导入到知识库。
            </p>
          </div>
        </div>

        <ImportFormContent {...importFormProps} />
      </article>
    </section>
  );
}
