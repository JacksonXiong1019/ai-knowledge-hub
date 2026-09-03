"use client";

import Image from "next/image";
import Link from "next/link";
import type {
  ComponentType,
  CSSProperties,
  FormEvent,
  KeyboardEvent,
  PointerEvent,
  ReactNode
} from "react";
import { Avatar, Button, Input } from "@douyinfe/semi-ui";
import {
  IconApps,
  IconBell,
  IconHelpCircle,
  IconMenu,
  IconSearch,
  IconSetting,
  IconUserGroup
} from "@douyinfe/semi-icons";
import { buildViewUrl, VIEW_PATHS } from "../lib/knowledge-hub-routing";

type ViewKey = keyof typeof VIEW_PATHS;

type NavItem = {
  key: ViewKey;
  label: string;
  icon: ComponentType<{ size?: string }>;
};

type NavGroup = {
  title: string;
  items: NavItem[];
};

type RouteAction =
  | {
      kind: "link";
      label: string;
      href: string;
    }
  | {
      kind: "button";
      label: string;
      onClick: () => void;
      tone?: string;
    };

type RouteHeader = {
  index: string;
  eyebrow: string;
  title: string;
  chips: string[];
  primary: RouteAction;
  secondary: RouteAction;
};

type ModuleCard = {
  key: ViewKey;
  eyebrow: string;
  title: string;
  stat: string;
  hint: string;
};

type KnowledgeHubShellProps = {
  view: string;
  routeMode: boolean;
  sidebarCollapsed: boolean;
  sidebarResizing: boolean;
  sidebarWidth: number;
  toggleSidebar: () => void;
  globalSearch: string;
  setGlobalSearch: (value: string) => void;
  submitGlobalSearch: (event: FormEvent<HTMLFormElement>) => void;
  navGroups: NavGroup[];
  focusSidebarSearch: () => void;
  openView: (nextView: ViewKey, params?: Record<string, string>) => void;
  currentRouteHeader: RouteHeader;
  useDocsChrome: boolean;
  showOverviewIntro: boolean;
  heroMetrics: Array<[string, number]>;
  moduleCards: ModuleCard[];
  startSidebarResize: (event: PointerEvent<HTMLDivElement>) => void;
  handleSidebarResizeKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  toast: string;
  children: ReactNode;
};

function renderRouteAction(action: RouteAction, className: string) {
  if (action.kind === "link") {
    return (
      <Link href={action.href} className={className}>
        {action.label}
      </Link>
    );
  }

  return (
    <button type="button" className={className} onClick={action.onClick}>
      {action.label}
    </button>
  );
}

export default function KnowledgeHubShell({
  view,
  routeMode,
  sidebarCollapsed,
  sidebarResizing,
  sidebarWidth,
  toggleSidebar,
  globalSearch,
  setGlobalSearch,
  submitGlobalSearch,
  navGroups,
  focusSidebarSearch,
  openView,
  currentRouteHeader,
  useDocsChrome,
  showOverviewIntro,
  heroMetrics,
  moduleCards,
  startSidebarResize,
  handleSidebarResizeKeyDown,
  toast,
  children
}: KnowledgeHubShellProps) {
  return (
    <div
      className="app-shell"
      data-view={view}
      data-sidebar-collapsed={sidebarCollapsed ? "true" : "false"}
      data-sidebar-resizing={sidebarResizing ? "true" : "false"}
      style={{ "--sidebar-width": `${sidebarWidth}px` } as CSSProperties}
    >
      <div className="ambient ambient-left" />
      <div className="ambient ambient-right" />
      <Button
        aria-label={sidebarCollapsed ? "展开导航" : "收起导航"}
        aria-controls="app-sidebar"
        aria-expanded={!sidebarCollapsed}
        icon={<IconMenu />}
        noHorizontalPadding
        theme="borderless"
        type="tertiary"
        className="shell-menu-btn"
        onClick={toggleSidebar}
      />

      <aside
        id="app-sidebar"
        className="sidebar"
        aria-hidden={sidebarCollapsed}
      >
        <div className="sidebar-toolbar">
          <div className="brand">
            <div className="brand-badge">
              <Image
                src="/brand-mark.svg"
                alt="AI Knowledge Hub"
                className="brand-mark"
                width={28}
                height={28}
              />
            </div>
            <div className="brand-copy">
              <p className="brand-meta">AI Knowledge Hub</p>
              <h1>知识库管理平台</h1>
            </div>
          </div>
        </div>

        <form className="sidebar-search-form" onSubmit={submitGlobalSearch}>
          <Input
            size="small"
            showClear
            className="sidebar-search"
            prefix={<IconSearch />}
            value={globalSearch}
            placeholder="搜索知识、制度或 FAQ"
            onChange={setGlobalSearch}
          />
        </form>

        <nav className="nav">
          {navGroups.map((group) => (
            <div className="nav-group" key={group.title}>
              <p className="nav-group-title">{group.title}</p>
              <div className="nav-group-list">
                {group.items.map((item) => (
                  <Link
                    key={item.key}
                    href={buildViewUrl(item.key)}
                    className={`nav-link ${view === item.key ? "active" : ""}`}
                  >
                    <span className="nav-icon">
                      <item.icon size="large" />
                    </span>
                    <span className="nav-link-copy">
                      <strong className="nav-title">{item.label}</strong>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <Button
            aria-label="帮助"
            icon={<IconHelpCircle />}
            noHorizontalPadding
            theme="borderless"
            type="tertiary"
            className="sidebar-utility-btn"
          />
          <Button
            aria-label="设置"
            icon={<IconSetting />}
            noHorizontalPadding
            theme="borderless"
            type="tertiary"
            className="sidebar-utility-btn"
          />
        </div>
      </aside>
      <div
        role="separator"
        aria-label="调整导航宽度"
        aria-orientation="vertical"
        aria-valuemin={240}
        aria-valuemax={420}
        aria-valuenow={sidebarWidth}
        tabIndex={sidebarCollapsed ? -1 : 0}
        className="sidebar-resizer"
        onPointerDown={startSidebarResize}
        onKeyDown={handleSidebarResizeKeyDown}
      />

      <main className="main">
        <section className="product-rail">
          <div className="rail-heading">
            <div className="rail-copy-block">
              <h2 className="rail-title">
                {routeMode ? currentRouteHeader.title : "AI Knowledge Hub"}
              </h2>
            </div>
          </div>
          <div className="rail-tools">
            <div className="utility-strip" aria-label="workspace tools">
              <Button
                aria-label="搜索"
                icon={<IconSearch />}
                noHorizontalPadding
                theme="borderless"
                type="tertiary"
                className="utility-btn"
                onClick={focusSidebarSearch}
              />
              <Button
                aria-label="Agent 中心"
                icon={<IconUserGroup />}
                noHorizontalPadding
                theme="borderless"
                type="tertiary"
                className="utility-btn"
                onClick={() => openView("agents")}
              />
              <Button
                aria-label="数据分析"
                icon={<IconBell />}
                noHorizontalPadding
                theme="borderless"
                type="tertiary"
                className="utility-btn"
                onClick={() => openView("analytics")}
              />
              <Button
                aria-label="应用入口"
                icon={<IconApps />}
                noHorizontalPadding
                theme="borderless"
                type="tertiary"
                className="utility-btn"
                onClick={() => openView("dashboard")}
              />
              <Avatar
                size="small"
                color="orange"
                className="utility-avatar"
                onClick={() => openView("settings")}
              >
                AI
              </Avatar>
            </div>
          </div>
        </section>

        <div className="main-scroll-region">
          {!useDocsChrome ? (
            <section className="workspace-header">
              <div className="workspace-copy">
                <div className="workspace-topline">
                  <span className="workspace-index">
                    {currentRouteHeader.index}
                  </span>
                  <p className="workspace-breadcrumb">
                    AI 知识运营台 / {currentRouteHeader.title}
                  </p>
                </div>
                <p className="eyebrow">{currentRouteHeader.eyebrow}</p>
                <h2 className="workspace-title">{currentRouteHeader.title}</h2>
              </div>
              <div className="workspace-side">
                <div className="workspace-chip-group">
                  {currentRouteHeader.chips.map((chip) => (
                    <span className="workspace-chip" key={chip}>
                      {chip}
                    </span>
                  ))}
                </div>
                <div className="workspace-actions">
                  {renderRouteAction(currentRouteHeader.primary, "primary-btn")}
                  {renderRouteAction(currentRouteHeader.secondary, "ghost-btn")}
                </div>
              </div>
            </section>
          ) : null}

          {showOverviewIntro ? (
            <>
              <header className="hero">
                <div>
                  <div className="hero-eyebrow-row">
                    <p className="eyebrow">知识管理工作台</p>
                  </div>
                  <h2>统一管理知识、导入和问答</h2>
                  <p className="hero-copy">
                    在同一界面完成录入、审核、导入和消费，信息尽量清楚，操作尽量直接。
                  </p>
                </div>
                <div className="hero-side">
                  <div className="hero-actions">
                    <Link href={buildViewUrl("editor")} className="primary-btn">
                      新建知识
                    </Link>
                    <Link href={buildViewUrl("chat")} className="ghost-btn">
                      打开问答端
                    </Link>
                  </div>
                  <div className="hero-metrics">
                    {heroMetrics.map(([label, value]) => (
                      <article className="hero-metric-card" key={label}>
                        <p className="card-label">{label}</p>
                        <strong>{value}</strong>
                        <span className="hero-metric-meta">
                          Live workspace signal
                        </span>
                      </article>
                    ))}
                  </div>
                </div>
              </header>

              <section className="module-grid">
                {moduleCards.map((item) => (
                  <Link
                    key={item.key}
                    href={buildViewUrl(item.key)}
                    className={`module-card ${view === item.key ? "active" : ""}`}
                  >
                    <div className="module-topline">
                      <span className="card-label">{item.eyebrow}</span>
                    </div>
                    <h3>{item.title}</h3>
                    <p className="module-stat">{item.stat}</p>
                    <div className="module-foot">
                      <p className="module-hint">{item.hint}</p>
                    </div>
                  </Link>
                ))}
              </section>
            </>
          ) : null}

          {children}
        </div>
      </main>

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
