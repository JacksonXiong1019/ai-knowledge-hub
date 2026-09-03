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
import { buildViewUrl } from "./knowledge-hub-routing";

export const knowledgeHubNavGroups = [
  {
    title: "工作台",
    items: [
      {
        key: "dashboard",
        index: "01",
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
        index: "02",
        label: "全部知识",
        icon: IconBookOpenStroked
      },
      {
        key: "editor",
        index: "03",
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
        index: "05",
        label: "专家 Agent",
        icon: IconUserGroup
      },
      {
        key: "chat",
        index: "06",
        label: "对话测试",
        icon: IconCommentStroked
      },
      {
        key: "skills",
        index: "07",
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
        index: "08",
        label: "数据分析",
        icon: IconHistogram
      },
      {
        key: "settings",
        index: "09",
        label: "系统设置",
        icon: IconSetting
      }
    ]
  }
];

export function buildKnowledgeHubModuleCards({
  stats,
  form,
  selectedFile,
  importText,
  expertAgentsCount,
  activeAgent,
  latestAnswerSourcesCount,
  usageTrendTotal,
  staleKnowledgeCount
}: {
  stats: any;
  form: any;
  selectedFile: File | null;
  importText: string;
  expertAgentsCount: number;
  activeAgent: any;
  latestAnswerSourcesCount: number;
  usageTrendTotal: number;
  staleKnowledgeCount: number;
}) {
  return [
    {
      key: "knowledge",
      eyebrow: "Knowledge Ops",
      title: "知识治理工作台",
      stat: `${stats?.total ?? 0} 条知识`,
      hint: `${stats?.pending_review ?? 0} 条待审核`
    },
    {
      key: "editor",
      eyebrow: "Knowledge Studio",
      title: "知识编辑页",
      stat: form.id ? `正在编辑 ${form.title || "当前知识"}` : "独立编辑工作台",
      hint: form.id ? "支持 AI 提炼与版本轨迹" : "适合新建或细化知识内容"
    },
    {
      key: "import",
      eyebrow: "Knowledge Intake",
      title: "文档导入流水线",
      stat: selectedFile
        ? "待导入文件"
        : importText.trim()
          ? "待导入文本"
          : `${stats?.imported ?? 0} 条已导入`,
      hint:
        selectedFile?.name ||
        (importText.trim() ? "已粘贴待导入文本" : "支持文档和图片导入")
    },
    {
      key: "agents",
      eyebrow: "Agent Center",
      title: "专家 Agent 管理",
      stat: `${expertAgentsCount} 个 Agent`,
      hint: activeAgent?.name || "支持配置知识范围与提示词"
    },
    {
      key: "chat",
      eyebrow: "Chat Workbench",
      title: "对话测试台",
      stat: activeAgent ? activeAgent.name : "待选择 Agent",
      hint: `${latestAnswerSourcesCount} 条最近引用`
    },
    {
      key: "analytics",
      eyebrow: "Analytics",
      title: "数据分析页",
      stat: `${usageTrendTotal} 次近 7 日交互`,
      hint: `${staleKnowledgeCount} 条知识待优化`
    }
  ];
}

export function buildKnowledgeHubRouteHeaders({
  stats,
  heroMetrics,
  knowledgeCount,
  filteredPendingCount,
  filteredRiskCount,
  form,
  statusLabel,
  reviewStatusLabel,
  selectedFile,
  importText,
  expertAgentsCount,
  activeAgent,
  activeAgentId,
  currentAgentInsightsCount,
  config,
  usageTrendSummary,
  staleKnowledgeCount,
  startNewKnowledge,
  focusEditorTitle,
  triggerFilePicker,
  startNewAgent,
  focusChatComposer,
  generateAgentNow,
  showToast,
  resetAgentSession
}: {
  stats: any;
  heroMetrics: Array<[string, number]>;
  knowledgeCount: number;
  filteredPendingCount: number;
  filteredRiskCount: number;
  form: any;
  statusLabel: (status: string) => string;
  reviewStatusLabel: (status: string) => string;
  selectedFile: File | null;
  importText: string;
  expertAgentsCount: number;
  activeAgent: any;
  activeAgentId: string;
  currentAgentInsightsCount: number;
  config: any;
  usageTrendSummary: { peakValue: number };
  staleKnowledgeCount: number;
  startNewKnowledge: () => void;
  focusEditorTitle: () => void;
  triggerFilePicker: () => void;
  startNewAgent: () => void;
  focusChatComposer: () => void;
  generateAgentNow: () => Promise<unknown>;
  showToast: (message: string) => void;
  resetAgentSession: () => void;
}) {
  return {
    dashboard: {
      index: "01",
      cluster: "Observe / Signal / Prioritize",
      eyebrow: "总览",
      title: "工作台",
      chips: [
        `总知识 ${stats?.total ?? 0}`,
        `草稿 ${stats?.draft ?? 0}`,
        `7日交互 ${heroMetrics[3][1]}`
      ],
      primary: {
        kind: "link",
        label: "进入知识管理",
        href: buildViewUrl("knowledge")
      },
      secondary: {
        kind: "link",
        label: "打开文档导入",
        href: buildViewUrl("import")
      }
    },
    knowledge: {
      index: "02",
      cluster: "Govern / Structure / Publish",
      eyebrow: "知识列表",
      title: "知识库",
      chips: [
        `当前结果 ${knowledgeCount}`,
        `待审核 ${filteredPendingCount}`,
        `治理风险 ${filteredRiskCount}`
      ],
      primary: {
        kind: "button",
        label: "新建知识条目",
        onClick: startNewKnowledge,
        tone: "primary"
      },
      secondary: {
        kind: "link",
        label: "打开数据分析",
        href: buildViewUrl("analytics")
      }
    },
    editor: {
      index: "03",
      cluster: "Author / Refine / Review",
      eyebrow: "知识编辑",
      title: "知识编辑",
      chips: [
        form.id ? `编辑中 ${form.title || "当前条目"}` : "新建条目",
        `状态 ${statusLabel(form.status)}`,
        `审核 ${reviewStatusLabel(form.review_status)}`
      ],
      primary: {
        kind: "button",
        label: "聚焦标题输入",
        onClick: focusEditorTitle,
        tone: "primary"
      },
      secondary: {
        kind: "link",
        label: "返回知识列表",
        href: buildViewUrl("knowledge")
      }
    },
    import: {
      index: "04",
      cluster: "Ingest / Extract / Refine",
      eyebrow: "文档导入",
      title: "文档导入",
      chips: [
        `累计导入 ${stats?.imported ?? 0}`,
        `当前文件 ${selectedFile?.name || "未选择"}`,
        `模式 ${selectedFile ? "文件导入" : importText.trim() ? "文本粘贴" : "待选择"}`
      ],
      primary: {
        kind: "button",
        label: "选择导入文件",
        onClick: triggerFilePicker,
        tone: "primary"
      },
      secondary: {
        kind: "link",
        label: "查看知识列表",
        href: buildViewUrl("knowledge")
      }
    },
    agents: {
      index: "05",
      cluster: "Configure / Bind / Launch",
      eyebrow: "Agent 管理",
      title: "专家 Agent",
      chips: [
        `已创建 ${expertAgentsCount}`,
        activeAgent ? `当前 ${activeAgent.name}` : "待激活 Agent",
        `${stats?.available ?? 0} 条可用知识`
      ],
      primary: {
        kind: "button",
        label: "创建 Agent",
        onClick: startNewAgent,
        tone: "primary"
      },
      secondary: {
        kind: "link",
        label: "打开对话测试",
        href: buildViewUrl("chat", {
          agent_id: activeAgentId || undefined
        })
      }
    },
    chat: {
      index: "06",
      cluster: "Retrieve / Answer / Distill",
      eyebrow: "对话测试",
      title: "对话测试",
      description:
        "在类 ChatGPT 的界面中测试专家 Agent 问答，并查看引用来源和知识沉淀结果。",
      chips: [
        `可消费知识 ${stats?.available ?? 0}`,
        `已生成 Agent ${expertAgentsCount}`,
        `自动沉淀 ${currentAgentInsightsCount}`
      ],
      primary: {
        kind: "button",
        label: activeAgent ? "聚焦提问框" : "一键生成 Agent",
        onClick: activeAgent
          ? focusChatComposer
          : () => generateAgentNow().catch((error) => showToast(error.message)),
        tone: "primary"
      },
      secondary: activeAgent
        ? { kind: "button", label: "开始新会话", onClick: resetAgentSession }
        : {
            kind: "link",
            label: "前往 Agent 管理",
            href: buildViewUrl("agents")
          }
    },
    skills: {
      index: "07",
      cluster: "Package / Reuse / Invoke",
      eyebrow: "Skill 管理",
      title: "Skill 管理",
      description:
        "把专家 Agent 暴露为可复用 Skill 接口，方便其他系统或 Agent 直接调用。",
      chips: [
        `Skill 接口 /api/skill/query`,
        `可复用 Agent ${expertAgentsCount}`,
        `默认模型 ${config?.model || "local"}`
      ],
      primary: {
        kind: "link",
        label: "查看 Agent 中心",
        href: buildViewUrl("agents")
      },
      secondary: {
        kind: "link",
        label: "打开对话测试",
        href: buildViewUrl("chat", {
          agent_id: activeAgentId || undefined
        })
      }
    },
    analytics: {
      index: "08",
      cluster: "Measure / Compare / Improve",
      eyebrow: "数据分析",
      title: "数据分析",
      description:
        "关注问答趋势、热门知识、导入记录和治理待办，方便答辩时展示可视化成果。",
      chips: [
        `总命中 ${stats?.total_usage ?? 0}`,
        `峰值 ${usageTrendSummary.peakValue}`,
        `待优化 ${staleKnowledgeCount}`
      ],
      primary: {
        kind: "link",
        label: "返回总览看板",
        href: buildViewUrl("dashboard")
      },
      secondary: {
        kind: "link",
        label: "打开知识管理",
        href: buildViewUrl("knowledge")
      }
    },
    settings: {
      index: "09",
      cluster: "Inspect / Operate / Extend",
      eyebrow: "系统设置",
      title: "系统设置",
      description:
        "查看平台当前运行模式、导入格式和开放接口，作为交付说明与工程能力展示。",
      chips: [
        config?.enabled ? `模型 ${config.model}` : "本地混合检索",
        `知识 ${stats?.total ?? 0}`,
        `Agent ${expertAgentsCount}`
      ],
      primary: {
        kind: "link",
        label: "查看数据分析",
        href: buildViewUrl("analytics")
      },
      secondary: {
        kind: "link",
        label: "回到首页",
        href: buildViewUrl("dashboard")
      }
    }
  };
}
