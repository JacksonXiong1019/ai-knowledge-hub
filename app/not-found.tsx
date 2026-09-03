import Link from "next/link";

const quickLinks = [
  {
    href: "/dashboard",
    title: "总览看板",
    description: "回到平台首页，查看治理指标、模块入口和最近动态。"
  },
  {
    href: "/knowledge",
    title: "知识管理",
    description: "查看知识条目、搜索筛选、处理审核和热度治理。"
  },
  {
    href: "/editor",
    title: "知识编辑",
    description: "进入独立知识编辑工作台，维护正文、摘要和审核信息。"
  },
  {
    href: "/import",
    title: "文档导入",
    description: "上传文件或粘贴文本，自动提炼标题、摘要和标签。"
  },
  {
    href: "/agents",
    title: "Agent 管理",
    description: "创建专家 Agent、绑定知识范围并配置提示词。"
  },
  {
    href: "/chat",
    title: "对话测试",
    description: "基于知识库发起问答，查看引用来源和沉淀知识。"
  },
  {
    href: "/skills",
    title: "Skill 管理",
    description: "复制专家 Agent 的 Skill 调用方式，展示平台可复用能力。"
  }
];

export default function NotFound() {
  return (
    <main className="not-found-shell">
      <div className="ambient ambient-left" />
      <div className="ambient ambient-right" />
      <section className="not-found-card surface-card">
        <span className="mode-chip">404 · 页面未找到</span>
        <div className="not-found-copy">
          <p className="eyebrow">AI Knowledge Hub</p>
          <h1>当前地址没有对应页面</h1>
          <p className="workspace-description">
            这通常是因为打开了旧链接、旧端口，或者本地 `Next.js`
            服务还没有重启到最新版本。你可以直接回到下面任一工作区继续使用。
          </p>
        </div>
        <div className="not-found-actions">
          <Link className="primary-btn" href="/dashboard">
            返回总览看板
          </Link>
          <Link className="ghost-btn" href="/chat">
            打开对话测试
          </Link>
        </div>
        <div className="not-found-grid">
          {quickLinks.map((item) => (
            <Link
              className="not-found-link-card"
              href={item.href}
              key={item.href}
            >
              <strong>{item.title}</strong>
              <p>{item.description}</p>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
