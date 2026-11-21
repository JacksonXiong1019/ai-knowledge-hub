import {
  IconArticle,
  IconBookOpenStroked,
  IconCommentStroked,
  IconHistogram,
  IconHomeStroked,
  IconSetting,
  IconTerminal,
  IconUserGroup
} from "@douyinfe/semi-icons";
import type { KnowledgeHubView } from "../shared/routes";

export const knowledgeHubNavGroups = [
  {
    title: "工作台",
    items: [
      {
        key: "dashboard",
        label: "工作台",
        icon: IconHomeStroked
      }
    ]
  },
  {
    title: "知识中心",
    items: [
      {
        key: "knowledge",
        label: "全部知识",
        icon: IconBookOpenStroked
      },
      {
        key: "editor",
        label: "知识库编辑",
        icon: IconArticle
      }
    ]
  },
  {
    title: "Agent 中心",
    items: [
      {
        key: "agents",
        label: "专家 Agent",
        icon: IconUserGroup
      },
      {
        key: "chat",
        label: "对话测试",
        icon: IconCommentStroked
      },
      {
        key: "skills",
        label: "Skill 管理",
        icon: IconTerminal
      }
    ]
  },
  {
    title: "数据与系统",
    items: [
      {
        key: "analytics",
        label: "数据分析",
        icon: IconHistogram
      },
      {
        key: "settings",
        label: "系统设置",
        icon: IconSetting
      }
    ]
  }
] as const;

export const knowledgeHubTitles: Record<KnowledgeHubView, string> = {
  dashboard: "工作台",
  knowledge: "知识库",
  editor: "知识编辑",
  import: "文档导入",
  agents: "专家 Agent",
  chat: "对话测试",
  skills: "Skill 管理",
  analytics: "数据分析",
  settings: "系统设置"
};
