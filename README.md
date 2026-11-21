# AI Knowledge Hub

一个基于 `Next.js App Router`、`TypeScript`、`Semi UI` 和 `SQLite` 的企业知识库管理平台。

这是一个可本地直接运行、可离线演示、也可按需接入真实 LLM 的全栈样例。当前版本已经从“知识录入 + 问答”的单页样例演进成多工作区知识运营台，支持知识生产、审核治理、文档导入、专家 Agent 配置、类 ChatGPT 对话测试、Skill 复用、数据分析和系统能力展示。

## 这版解决什么问题

- 把制度、SOP、FAQ、会议纪要、图片截图等内容沉淀成可管理的知识条目
- 让知识不只“存进去”，还能被搜索、审核、追踪热度、参与问答
- 把专家 Agent 从“单次问答”升级成“可配置、可复用、可沉淀”的知识能力
- 在答辩或演示场景下，提供更完整的页面分工、接口能力和分析视图

## 核心能力

### 1. 知识生产与治理

- 手动新建、编辑、复制草稿、删除知识条目
- 自动提炼标题、摘要、标签、分类和质量分数
- 审核流：`draft / available / unavailable` + `pending / approved / rejected`
- 版本历史：创建、编辑、提交审核、通过、驳回都会保留轨迹
- 命中热度统计：记录查看、搜索、问答使用行为

### 2. 文档导入与多模态解析

- 支持上传 `.docx`、`.pdf`、`.txt`、`.md`、`.csv`、`.json`
- 支持图片 OCR：`.png`、`.jpg`、`.jpeg`、`.webp`、`.heic`
- PDF 优先走文本提取，文本不足时自动回退到页级 OCR
- 粘贴长文本也可以直接生成预览并入库
- 导入预览会返回 `ingest_meta`，包含提取策略、是否使用 OCR、页数等信息

### 3. 专家 Agent 与对话消费

- 基于知识库一键生成专家 Agent
- 可为 Agent 配置：
  - 名称、描述
  - 绑定知识库分类
  - 模型名、温度
  - 系统提示词
  - 是否返回引用来源
  - 是否自动沉淀新知识
- 问答支持最近会话上下文延续
- 对话区采用类 ChatGPT 工作台布局，支持引用来源跳转到知识编辑页
- 浏览器支持时可使用语音转文字输入

### 4. Skill 复用与数据分析

- 通过 `POST /api/skill/query` 将专家 Agent 暴露为可复用 Skill
- 自动统计热门知识、7 日趋势、分类/来源/标签分布
- 记录无命中问题列表，反推该补哪些 FAQ 或制度切片
- 展示最近导入文档、待审核队列和 Agent 活跃度

## 页面地图

首页会自动跳转到 `/dashboard`。

| 路由         | 作用                                               |
| ------------ | -------------------------------------------------- |
| `/dashboard` | 总览看板，展示关键指标、热点、待办和最近动态       |
| `/knowledge` | 知识列表页，负责搜索、筛选、治理动作和热度查看     |
| `/editor`    | 独立知识编辑工作台，维护正文、摘要、标签、审核信息 |
| `/import`    | 导入工作区，处理文件上传、OCR 解析和文本提炼       |
| `/agents`    | Agent 管理中心，创建与配置专家 Agent               |
| `/chat`      | 对话测试工作台，验证问答、引用来源和自动沉淀       |
| `/skills`    | Skill 管理页，展示专家 Agent 的复用方式与调用示例  |
| `/analytics` | 数据分析页，查看趋势、排行、导入记录和治理待办     |
| `/settings`  | 系统设置页，展示运行模式、支持格式和开放接口       |
| `/agent`     | 旧地址兼容路由，自动重定向到 `/agents`             |

## 典型工作流

1. 在 `/import` 上传 Word、PDF、图片或粘贴文本，生成知识预览。
2. 在 `/editor` 或 `/knowledge` 补充摘要、标签、负责人，并进入审核流。
3. 在 `/agents` 创建一个绑定知识范围的专家 Agent，配置提示词与引用策略。
4. 在 `/chat` 发起问题，查看回答、引用来源和自动沉淀出的草稿知识。
5. 在 `/skills` 复制 Skill 接口示例，展示平台能力可被其他系统复用。
6. 在 `/analytics` 看趋势、热点、无命中问题和治理待办。

## 技术栈

| 层       | 方案                                         |
| -------- | -------------------------------------------- |
| 前端     | `Next.js 16`、`React 19`、`TypeScript`       |
| UI       | `@douyinfe/semi-ui`、`@douyinfe/semi-icons`  |
| 服务端   | `Next.js Route Handlers`                     |
| 数据存储 | `SQLite`                                     |
| 文档解析 | `JSZip` 解析 `.docx`                         |
| PDF 处理 | `pdf-parse`                                  |
| OCR      | `tesseract.js` + 中英文字库                  |
| 检索     | 关键词匹配 + 本地 96 维哈希向量混合检索      |
| AI 策略  | 默认 grounded answer，可选接 OpenAI 兼容接口 |
| 测试     | `node:test` + `tsx`                          |
| 代码质量 | `ESLint`、`Prettier`                         |

## 本地启动

### 环境要求

- `Node.js 20+`
- `npm`

### 安装依赖

```bash
cd /Users/xiongyi/ByteDance/ai-knowledge-hub
npm install
```

### 启动开发环境

```bash
npm run dev
```

打开 [http://127.0.0.1:3000/dashboard](http://127.0.0.1:3000/dashboard)。

### 构建生产版本

```bash
npm run build
npm run start
```

### 常用脚本

```bash
npm run dev
npm run build
npm run start
npm test
npm run lint
npm run format:check
```

`npm test` 当前覆盖三层验证：

- `knowledge-service` 领域逻辑测试
- Route Handler 集成测试
- “提炼 -> 入库 -> 创建 Agent -> 问答” 主链路 E2E 测试

## 首次启动会发生什么

服务第一次启动时会自动：

- 创建 `data/knowledge.db`
- 初始化并补齐数据库表结构
- 优先尝试从 `data/knowledge-store.json` 迁移旧数据
- 如果没有历史数据，则写入一批内置示例知识
- 在首次 OCR 时把中英文识别模型复制到 `data/tessdata/`

这意味着项目开箱即用，不需要额外搭建数据库或手动下载 OCR 字库。

## 后端工程化改进

当前版本相比早期 Demo 又补了几层正式工程能力：

- 数据访问不再依赖系统 `sqlite3` 命令，而是改成 Node 进程内的 `SQL.js`
- API 层补了 `zod` schema，核心入参会先校验再进入 service
- 文档导入支持异步 job 模式，OCR / PDF 解析不必强耦合在单次请求里
- 增加了 Route Handler 集成测试和主链路 E2E 测试
- 旧 Python 版本已移入 `legacy-python/` 目录归档

## 环境变量

| 变量名          | 说明                     | 默认值              |
| --------------- | ------------------------ | ------------------- |
| `AI_KB_DB_PATH` | 自定义 SQLite 数据库路径 | `data/knowledge.db` |
| `AI_BASE_URL`   | OpenAI 兼容接口根地址    | 空                  |
| `AI_API_KEY`    | 外部模型接口密钥         | 空                  |
| `AI_MODEL`      | 默认模型名               | `gpt-4.1-mini`      |

当 `AI_BASE_URL` 和 `AI_API_KEY` 同时存在时，平台会从默认的 `hybrid-retrieval` 模式切换为 `llm+grounded` 模式。

示例：

```bash
export AI_BASE_URL="https://your-openai-compatible-endpoint/v1"
export AI_API_KEY="your-api-key"
export AI_MODEL="gpt-4.1-mini"
npm run dev
```

说明：

- 服务端会请求 `${AI_BASE_URL}/chat/completions`
- 即使外部模型不可用，系统仍会回退到本地 grounded answer

## 导入与解析能力

| 格式                          | 处理方式                             |
| ----------------------------- | ------------------------------------ |
| `.docx`                       | 解析 `word/document.xml` 并抽取文本  |
| `.pdf`                        | 优先提取文本层，必要时回退到页级 OCR |
| `.png/.jpg/.jpeg/.webp/.heic` | OCR 识别                             |
| `.txt/.md/.csv/.json`         | 按文本解码并清洗                     |

多模态导入的预览结果会附带：

- `extraction_strategy`
- `ocr_used`
- `page_count`
- `empty_text`

这让你在演示时可以明确说明当前导入结果到底来自 PDF 文本层还是 OCR。

## 知识编辑工作台

`/editor` 不只是“填一个表单”，它更像一个轻量知识生产 Studio：

- 一键生成摘要与标签
- 一键提炼 FAQ，并可直接写回正文
- 一键优化正文表达
- 一键转为可问答知识
- 支持复制为草稿继续加工

这部分很适合在 README 里强调，因为它体现了这个项目已经从“知识库管理”延伸到了“知识生产辅助”。

## Agent 工作台

`/agents` + `/chat` 组合起来，构成了完整的 Agent 生命周期：

- 在 `/agents` 里定义 Agent 角色、作用域和回答策略
- 在 `/chat` 中验证它是否真的能基于知识库回答问题
- 回答后自动生成草稿知识，形成对话沉淀
- 可通过 `citations_enabled` 控制是否暴露引用
- 可通过 `auto_extract_enabled` 控制是否自动落草稿

对话页通过 `POST /api/chat` 和 `Accept: text/event-stream` 接收 SSE，依次处理 `status`、`delta`、`done` 或 `error` 事件。配置支持流式输出的 OpenAI 兼容模型后，模型增量会直接显示；未配置模型或模型在首段输出前不可用时，继续使用本地检索答案，不添加模拟打字延迟。引用来源和会话信息随 `done` 返回，回答完整生成后才保存会话与沉淀知识。未声明 SSE 的调用仍返回原有 JSON 格式。

如果你在做课程答辩，这一块通常是最容易拉开“工程完整度”差距的部分。

## 数据分析能力

`/analytics` 目前会展示这些信息：

- 今日问答数
- 累计知识命中量
- 可用知识数量
- 已创建 Agent 数量
- 7 日问答趋势
- 热门知识 Top 10
- 分类、来源、标签分布
- 待审核与治理待办
- 无命中问题列表
- 最近导入文档
- Agent 活跃概览

相比早期版本，这里已经不只是“看板”，而是把知识治理和问答运营结果真正可视化了。

## API 概览

### 系统接口

| 方法  | 路径             | 说明                                     |
| ----- | ---------------- | ---------------------------------------- |
| `GET` | `/api/health`    | 健康检查                                 |
| `GET` | `/api/config`    | 返回当前 AI 模式与模型配置               |
| `GET` | `/api/dashboard` | 返回统计、分布、待审核、无命中问题等数据 |

### 知识接口

| 方法     | 路径                          | 说明                                                |
| -------- | ----------------------------- | --------------------------------------------------- |
| `GET`    | `/api/knowledge`              | 获取知识列表，支持 `query/status/category/tag` 筛选 |
| `POST`   | `/api/knowledge`              | 创建知识条目                                        |
| `GET`    | `/api/knowledge/:id`          | 获取单条知识                                        |
| `PUT`    | `/api/knowledge/:id`          | 更新知识条目                                        |
| `DELETE` | `/api/knowledge/:id`          | 删除知识条目                                        |
| `POST`   | `/api/knowledge/extract`      | 从正文生成标题/摘要/标签/分类建议                   |
| `POST`   | `/api/knowledge/import`       | 导入文件并生成预览，可选直接落库                    |
| `POST`   | `/api/knowledge/:id/review`   | 提交审核、审核通过或驳回                            |
| `POST`   | `/api/knowledge/:id/track`    | 记录 `view/search/chat/miss` 等事件                 |
| `GET`    | `/api/knowledge/:id/versions` | 获取版本历史                                        |

### Agent 与 Skill 接口

| 方法   | 路径               | 说明                                            |
| ------ | ------------------ | ----------------------------------------------- |
| `GET`  | `/api/agents`      | 获取 Agent、会话和自动沉淀结果，可传 `agent_id` |
| `POST` | `/api/agents`      | 创建或更新专家 Agent                            |
| `POST` | `/api/chat`        | 发起问答，返回答案、来源、会话编号与沉淀结果    |
| `POST` | `/api/skill/query` | 供其他 Agent 或系统复用的知识 Skill             |
| `POST` | `/api/insights`    | 手动将洞察沉淀为知识条目                        |

### Skill 调用示例

```bash
curl -X POST http://127.0.0.1:3000/api/skill/query \
  -H "Content-Type: application/json" \
  -d '{
    "question": "如何设计企业知识库治理规范？",
    "agent_id": 1
  }'
```

### Agent 创建示例

```bash
curl -X POST http://127.0.0.1:3000/api/agents \
  -H "Content-Type: application/json" \
  -d '{
    "name": "财务报销专家",
    "category": "业务流程",
    "description": "负责回答报销、预算、发票和审批问题",
    "model_name": "gpt-4.1-mini",
    "temperature": 0.2,
    "citations_enabled": true,
    "auto_extract_enabled": true
  }'
```

## 数据存储设计

运行时数据默认保存在 `data/knowledge.db`，核心表包括：

- `knowledge`：知识主表
- `knowledge_versions`：版本快照与审核轨迹
- `usage_events`：查看、搜索、问答和 miss 日志
- `expert_agents`：专家 Agent 定义与配置
- `agent_sessions`：Agent 会话和最近引用证据

知识条目额外维护的典型字段包括：

- `owner`
- `reviewer`
- `review_note`
- `review_status`
- `quality_score`
- `embedding`
- `media_type`
- `attachment_url`

专家 Agent 当前支持的核心字段包括：

- `model_name`
- `temperature`
- `scope_category`
- `system_prompt`
- `citations_enabled`
- `auto_extract_enabled`

## 项目结构

```text
ai-knowledge-hub/
├── app/
│   ├── dashboard/                 # 总览看板
│   ├── knowledge/                 # 知识列表
│   ├── editor/                    # 知识编辑工作台
│   ├── import/                    # 导入工作区
│   ├── agents/                    # Agent 管理中心
│   ├── chat/                      # 对话测试工作台
│   ├── skills/                    # Skill 管理
│   ├── analytics/                 # 数据分析
│   ├── settings/                  # 系统设置
│   ├── agent/                     # 旧路由兼容，重定向到 /agents
│   ├── api/                       # Route Handlers
│   ├── layout.tsx                 # 根布局
│   ├── not-found.tsx              # 404 页面
│   ├── globals.css                # 全局样式
│   ├── icon.svg                   # 应用图标
│   └── page.tsx                   # 首页，重定向到 /dashboard
├── components/
│   └── knowledge-hub/
│       ├── shell/                 # 导航、搜索、侧栏与提示
│       ├── knowledge/             # 知识列表、编辑审核、文档导入
│       ├── agents/                # Agent 与 Skill 管理
│       ├── chat/                  # 对话与会话状态
│       ├── platform/              # 工作台、数据分析、系统设置
│       └── shared/                # 公共路由、界面工具与组件
├── lib/
│   ├── knowledge-service.ts       # 知识、导入、检索、问答、Agent 核心逻辑
│   └── knowledge-service.test.mjs # 核心测试
├── data/
│   ├── knowledge.db               # SQLite 数据库
│   ├── knowledge-store.json       # 历史 JSON 数据源
│   ├── tessdata/                  # OCR 语言模型缓存
│   └── bin/                       # 预留的多模态处理目录
├── public/
│   └── brand-mark.svg             # 品牌图形
├── docs/
│   └── architecture.md            # 架构说明
├── legacy-static/                 # 旧静态实现参考
├── package.json
├── tsconfig.json
└── next-env.d.ts
```

## 测试

```bash
npm test
```

当前测试已经覆盖这些关键链路：

- 基础字段提炼
- PDF 导入预览元数据
- 图片 OCR 预览元数据
- 知识创建与混合检索
- grounded answer 返回来源
- 审核流与版本历史
- 专家 Agent 生成、问答与自动沉淀

## 当前边界

- 更适合单机 Demo、课程项目和能力展示，距离生产系统还有距离
- OCR 和 PDF 解析可以跑通演示链路，但复杂版式文档仍可能需要人工补充
- 检索使用本地轻量哈希向量，不等价于真实 Embedding 服务
- 暂无登录、权限、多租户、审计后台和对象存储
- 语音输入依赖浏览器的 `SpeechRecognition`，推荐在 Chrome / Edge 中演示

## 后续可演进方向

- 将存储升级为 PostgreSQL，并引入 migration / ORM
- 将本地向量检索升级为真实 Embedding + Hybrid Search
- 增加用户体系、角色权限、审核台和操作审计
- 为表格、扫描件、图片增加更稳健的多模态解析
- 将 Agent 配置、Skill 发布和指标分析继续标准化

## 补充文档

- [架构说明](./docs/architecture.md)
