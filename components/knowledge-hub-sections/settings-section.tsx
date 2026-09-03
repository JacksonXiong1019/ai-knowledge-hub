"use client";

import type {
  AiConfig,
  DashboardData,
  ExpertAgent
} from "../../lib/knowledge-types";

export default function SettingsSection({
  sectionId,
  isActive,
  setPanelRef,
  config,
  stats,
  expertAgents
}: {
  sectionId: string;
  isActive: boolean;
  setPanelRef: (node: HTMLElement | null) => void;
  config: AiConfig | null;
  stats: DashboardData["stats"] | null | undefined;
  expertAgents: ExpertAgent[];
}) {
  return (
    <section
      id={sectionId}
      ref={setPanelRef}
      className={`panel ${isActive ? "active" : ""}`}
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">System Settings</p>
          <h3>系统设置与运行信息</h3>
        </div>
      </div>

      <div className="two-column">
        <article className="surface-card">
          <div className="card-head">
            <div>
              <p className="card-label">Runtime</p>
              <h4>当前运行模式</h4>
            </div>
          </div>
          <div className="mini-stat-grid compact">
            <div className="info-mini-card">
              <p className="card-label">AI 模式</p>
              <strong>
                {config?.enabled ? "LLM + Grounded" : "Hybrid Retrieval"}
              </strong>
            </div>
            <div className="info-mini-card">
              <p className="card-label">模型</p>
              <strong>{config?.model || "gpt-4.1-mini"}</strong>
            </div>
            <div className="info-mini-card">
              <p className="card-label">知识规模</p>
              <strong>{stats?.total ?? 0} 条</strong>
            </div>
            <div className="info-mini-card">
              <p className="card-label">Agent 数量</p>
              <strong>{expertAgents.length} 个</strong>
            </div>
          </div>
        </article>

        <article className="surface-card">
          <div className="card-head">
            <div>
              <p className="card-label">Capability</p>
              <h4>平台能力清单</h4>
            </div>
          </div>
          <div className="bullet-list">
            <p>知识管理：创建、编辑、删除、检索、审核、版本追踪。</p>
            <p>多模态导入：支持 PDF、Word、Markdown、图片 OCR。</p>
            <p>知识消费：专家 Agent 问答、Skill API、会话沉淀。</p>
            <p>数据分析：热度排行、趋势、来源与分类分布。</p>
          </div>
        </article>
      </div>

      <div className="two-column">
        <article className="surface-card">
          <div className="card-head">
            <div>
              <p className="card-label">Supported Formats</p>
              <h4>支持导入格式</h4>
            </div>
          </div>
          <pre className="code-block">{`.docx
.pdf
.txt
.md
.csv
.json
.png / .jpg / .jpeg / .webp / .heic`}</pre>
        </article>

        <article className="surface-card">
          <div className="card-head">
            <div>
              <p className="card-label">Open APIs</p>
              <h4>系统接口</h4>
            </div>
          </div>
          <pre className="code-block">{`GET  /api/dashboard
GET  /api/knowledge
POST /api/knowledge/import
POST /api/agents
POST /api/chat
POST /api/skill/query`}</pre>
        </article>
      </div>
    </section>
  );
}
