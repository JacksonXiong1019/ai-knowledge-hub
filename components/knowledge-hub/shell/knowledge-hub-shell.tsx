"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { CSSProperties, ReactNode, RefObject } from "react";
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
import {
  buildViewUrl,
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
  type KnowledgeHubView
} from "../shared/routes";
import {
  knowledgeHubNavGroups,
  knowledgeHubTitles
} from "./view-config";
import { useKnowledgeHubSidebar } from "./use-sidebar";

function SidebarSearch({
  formRef,
  initialValue,
  onSearch
}: {
  formRef: RefObject<HTMLFormElement | null>;
  initialValue: string;
  onSearch: (value: string) => void;
}) {
  const [value, setValue] = useState(initialValue);
  return (
    <form
      ref={formRef}
      className="sidebar-search-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(value);
      }}
    >
      <Input
        size="small"
        showClear
        className="sidebar-search"
        prefix={<IconSearch />}
        value={value}
        placeholder="搜索知识、制度或 FAQ"
        onChange={setValue}
      />
    </form>
  );
}

export default function KnowledgeHubShell({
  view,
  searchValue,
  onSearch,
  navigate,
  toast,
  children
}: {
  view: KnowledgeHubView;
  searchValue: string;
  onSearch: (value: string) => void;
  navigate: (view: KnowledgeHubView) => void;
  toast: string;
  children: ReactNode;
}) {
  const sidebar = useKnowledgeHubSidebar();

  return (
    <div
      className="app-shell"
      data-view={view}
      data-sidebar-collapsed={sidebar.collapsed ? "true" : "false"}
      data-sidebar-resizing={sidebar.resizing ? "true" : "false"}
      style={{ "--sidebar-width": `${sidebar.width}px` } as CSSProperties}
    >
      <div className="ambient ambient-left" />
      <div className="ambient ambient-right" />
      <Button
        aria-label={sidebar.collapsed ? "展开导航" : "收起导航"}
        aria-controls="app-sidebar"
        aria-expanded={!sidebar.collapsed}
        icon={<IconMenu />}
        noHorizontalPadding
        theme="borderless"
        type="tertiary"
        className="shell-menu-btn"
        onClick={sidebar.toggle}
      />

      <aside
        id="app-sidebar"
        className="sidebar"
        aria-hidden={sidebar.collapsed}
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

        <SidebarSearch
          key={`${view}:${searchValue}`}
          formRef={sidebar.searchFormRef}
          initialValue={searchValue}
          onSearch={onSearch}
        />

        <nav className="nav">
          {knowledgeHubNavGroups.map((group) => (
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
        aria-valuemin={MIN_SIDEBAR_WIDTH}
        aria-valuemax={MAX_SIDEBAR_WIDTH}
        aria-valuenow={sidebar.width}
        tabIndex={sidebar.collapsed ? -1 : 0}
        className="sidebar-resizer"
        onPointerDown={sidebar.startResize}
        onKeyDown={sidebar.resizeWithKeyboard}
      />

      <main className="main">
        <section className="product-rail">
          <div className="rail-heading">
            <div className="rail-copy-block">
              <h2 className="rail-title">{knowledgeHubTitles[view]}</h2>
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
                onClick={sidebar.focusSearch}
              />
              <Button
                aria-label="Agent 中心"
                icon={<IconUserGroup />}
                noHorizontalPadding
                theme="borderless"
                type="tertiary"
                className="utility-btn"
                onClick={() => navigate("agents")}
              />
              <Button
                aria-label="数据分析"
                icon={<IconBell />}
                noHorizontalPadding
                theme="borderless"
                type="tertiary"
                className="utility-btn"
                onClick={() => navigate("analytics")}
              />
              <Button
                aria-label="应用入口"
                icon={<IconApps />}
                noHorizontalPadding
                theme="borderless"
                type="tertiary"
                className="utility-btn"
                onClick={() => navigate("dashboard")}
              />
              <Avatar
                size="small"
                color="orange"
                className="utility-avatar"
                onClick={() => navigate("settings")}
              >
                AI
              </Avatar>
            </div>
          </div>
        </section>

        <div className="main-scroll-region">{children}</div>
      </main>

      {toast ? (
        <div className="toast" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
