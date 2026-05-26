# AI Knowledge Hub

一个基于 `Next.js App Router` 与 `SQLite` 的企业知识库管理平台 Demo，覆盖知识的生产、治理、消费和沉淀闭环。

这个项目最初用于 `CIS 工程训练营` 课题实现，现在已经整理成一套可以本地直接运行、可离线演示、也可按需接入真实 LLM 的全栈样例。

## 项目亮点

- 离线可跑：不配置外部模型也能完成检索、问答、导入和管理演示
- 闭环完整：支持知识录入、文档导入、审核发布、问答消费、对话沉淀
- 结果可追溯：问答返回引用来源，使用行为会记录到热度与趋势统计
- 工程感足够：有 API、版本历史、审核流、测试和持久化数据库

## 功能概览

| 模块     | 当前能力                                          |
| -------- | ------------------------------------------------- |
| 知识生产 | 手动新建、编辑、复制草稿、粘贴文本提炼、文件导入  |
| 自动提炼 | 自动生成标题、摘要、标签、分类、质量分数          |
| 知识治理 | CRUD、状态管理、审核流、负责人/审核人、版本历史   |
| 检索能力 | 关键词检索 + 本地轻量向量检索混合排序             |
| 知识消费 | 专家 Agent 问答、`/api/skill/query` 复用接口      |
| 运营分析 | 总量、待审核、导入量、热度榜、趋势、标签/分类分布 |
| 对话沉淀 | Agent 问答后自动生成草稿知识，形成知识回流        |

## 页面与路由

应用首页会自动跳转到 `/dashboard`。

| 路由         | 说明                                            |
| ------------ | ----------------------------------------------- |
| `/dashboard` | 总览看板，查看治理指标、热度、趋势和待审核队列  |
| `/knowledge` | 知识管理，支持筛选、编辑、审核、版本追踪        |
| `/import`    | 文档导入，支持上传文件或粘贴文本后生成预览      |
| `/agent`     | 专家 Agent 工作区，支持问答、会话记录和自动沉淀 |

## 技术栈

| 层       | 方案                                                                   |
| -------- | ---------------------------------------------------------------------- |
| 前端     | `Next.js 16`、`React 19`                                               |
| 服务端   | `Next.js Route Handlers`                                               |
| 数据存储 | `SQLite`                                                               |
| 文档解析 | `JSZip` 解析 `.docx`，`pdf-parse + tesseract.js` 处理 `PDF / 图片 OCR` |
| 检索     | 关键词匹配 + 本地 96 维哈希向量检索                                    |
| AI 策略  | 默认 grounded answer，可选接入 OpenAI 兼容接口                         |
| 测试     | `node:test`                                                            |

## 快速开始

### 1. 环境要求

- `Node.js 20+`
- `npm`
- `sqlite3` 命令行工具，并确保它在 `PATH` 中可用
  如果本机没有 `sqlite3`，项目虽然能安装依赖，但在运行接口和测试时会失败。以 macOS 为例，可通过 `brew install sqlite` 安装。

### 2. 安装依赖

```bash
cd /Users/xiongyi/ByteDance/ai-knowledge-hub
npm install
```

### 3. 启动开发环境

```bash
npm run dev
```

打开 [http://127.0.0.1:3000/dashboard](http://127.0.0.1:3000/dashboard)。

首次启动时，系统会自动：

- 创建 `data/knowledge.db`
- 检查并补齐表结构
- 优先尝试从 `data/knowledge-store.json` 迁移历史数据
- 如果没有历史数据，则写入一批内置示例知识

### 4. 生产模式

```bash
npm run build
npm run start
```

## 环境变量

| 变量名          | 说明                     | 默认值              |
| --------------- | ------------------------ | ------------------- |
| `AI_KB_DB_PATH` | 自定义 SQLite 数据库路径 | `data/knowledge.db` |
| `AI_BASE_URL`   | OpenAI 兼容接口根地址    | 空                  |
| `AI_API_KEY`    | 接口密钥                 | 空                  |
| `AI_MODEL`      | 调用模型名               | `gpt-4.1-mini`      |

当 `AI_BASE_URL` 和 `AI_API_KEY` 都存在时，平台会从默认的 `hybrid-retrieval` 模式切换为 `llm+grounded` 模式。

示例：

```bash
export AI_BASE_URL="https://your-openai-compatible-endpoint/v1"
export AI_API_KEY="your-api-key"
export AI_MODEL="gpt-4.1-mini"
npm run dev
```

说明：

- `AI_BASE_URL` 建议传入以 `/v1` 结尾的兼容根路径
- 服务端实际会请求 `${AI_BASE_URL}/chat/completions`
- 即使外部模型不可用，系统仍会回退到基于知识库的模板化回答

## 使用流程

### 1. 知识生产

- 在 `/knowledge` 里手动创建知识条目
- 在 `/import` 中上传 `.docx`、`.pdf`、图片、`.txt`、`.md`、`.csv`、`.json`
- 或直接粘贴文本，让系统自动提炼标题、摘要、标签和分类

### 2. 知识治理

- 条目支持 `available`、`draft`、`unavailable` 三种状态
- 审核状态支持 `pending`、`approved`、`rejected`
- 每次创建、编辑、提交审核、通过、驳回都会保留版本记录

### 3. 知识消费

- 在 `/agent` 中基于知识库生成专家 Agent
- 提问后系统会检索相关知识，并返回答案与引用来源
- 使用事件会写入热度统计和 7 天趋势

### 4. 对话沉淀

- Agent 回答后会自动生成一条草稿知识
- 草稿会带上来源、标签和审核状态，方便后续人工确认

## 检索与回答机制

默认模式下，项目不会依赖外部 LLM，而是走一条可离线演示的路径：

1. 对问题做关键词切分和本地向量编码
2. 在已发布知识中执行关键词分数 + 语义分数混合排序
3. 选出最相关的若干条知识作为证据
4. 生成带引用的 grounded answer
5. 记录使用日志，并在 Agent 场景中自动沉淀草稿知识

这意味着它不是“只有前端页面的静态作业”，而是具备完整服务逻辑和数据反馈链路的 Demo。

## API 概览

### 系统接口

| 方法  | 路径             | 说明                       |
| ----- | ---------------- | -------------------------- |
| `GET` | `/api/health`    | 健康检查                   |
| `GET` | `/api/config`    | 返回当前 AI 模式与模型配置 |
| `GET` | `/api/dashboard` | 返回看板统计与分布数据     |

### 知识管理接口

| 方法     | 路径                          | 说明                                                |
| -------- | ----------------------------- | --------------------------------------------------- |
| `GET`    | `/api/knowledge`              | 获取知识列表，支持 `query/status/category/tag` 筛选 |
| `POST`   | `/api/knowledge`              | 创建知识条目                                        |
| `GET`    | `/api/knowledge/:id`          | 获取单条知识                                        |
| `PUT`    | `/api/knowledge/:id`          | 更新知识条目                                        |
| `DELETE` | `/api/knowledge/:id`          | 删除知识条目                                        |
| `POST`   | `/api/knowledge/extract`      | 基于正文提炼结构化字段                              |
| `POST`   | `/api/knowledge/import`       | 导入文件并生成预览，可选择直接落库                  |
| `POST`   | `/api/knowledge/:id/review`   | 提交审核、通过或驳回                                |
| `POST`   | `/api/knowledge/:id/track`    | 记录查看、搜索或使用事件                            |
| `GET`    | `/api/knowledge/:id/versions` | 获取版本历史                                        |

### Agent 与消费接口

| 方法   | 路径               | 说明                                |
| ------ | ------------------ | ----------------------------------- |
| `GET`  | `/api/agents`      | 获取专家 Agent、会话与自动沉淀结果  |
| `POST` | `/api/agents`      | 基于现有知识生成专家 Agent          |
| `POST` | `/api/chat`        | 通过专家 Agent 发起问答             |
| `POST` | `/api/skill/query` | 给其他 Agent 复用的轻量知识问答接口 |
| `POST` | `/api/insights`    | 手动将对话结果沉淀为知识条目        |

### 调用示例

```bash
curl -X POST http://127.0.0.1:3000/api/skill/query \
  -H "Content-Type: application/json" \
  -d '{
    "question": "如何设计企业知识库治理规范？",
    "agent_id": 1
  }'
```

```bash
curl "http://127.0.0.1:3000/api/knowledge?query=%E7%9F%A5%E8%AF%86%E6%B2%BB%E7%90%86&status=available"
```

## 数据存储设计

运行时数据默认保存在 `data/knowledge.db`，核心表包括：

- `knowledge`：知识主表
- `knowledge_versions`：版本快照与审核轨迹
- `usage_events`：查看、搜索、问答使用日志
- `expert_agents`：专家 Agent 定义
- `agent_sessions`：Agent 会话与最近证据记录

其中知识条目额外会保存：

- `owner` / `reviewer` / `review_note`
- `review_status`
- `quality_score`
- `embedding`

`data/knowledge-store.json` 仅作为历史迁移来源保留，不再是主存储。

## 项目结构

```text
ai-knowledge-hub/
├── app/
│   ├── agent/                     # 专家 Agent 页面
│   ├── dashboard/                 # 总览看板
│   ├── import/                    # 文档导入
│   ├── knowledge/                 # 知识管理
│   ├── api/                       # Route Handlers
│   ├── globals.css                # 全局样式
│   ├── layout.tsx                 # 根布局
│   ├── not-found.tsx              # 404 页面
│   └── page.tsx                   # 首页，重定向到 /dashboard
├── components/
│   └── knowledge-hub.tsx          # 核心控制台组件
├── lib/
│   ├── knowledge-service.ts       # 知识、检索、问答、审核、Agent 核心逻辑
│   ├── knowledge-hub-bootstrap.ts # 页面启动时的服务端预取
│   └── knowledge-service.test.mjs # 核心测试
├── data/
│   ├── knowledge.db               # 运行时 SQLite 数据库
│   └── knowledge-store.json       # 历史 JSON 数据源
├── docs/
│   └── architecture.md            # 架构说明
├── legacy-static/                 # 迁移前静态实现，保留作参考
├── next-env.d.ts                  # Next.js TypeScript 类型入口
├── tsconfig.json                  # TypeScript 编译配置
└── package.json
```

## 测试

```bash
npm test
npm run lint
npm run format:check
```

当前测试覆盖了几条关键链路：

- 字段提炼
- 知识创建与检索
- grounded answer 返回来源
- 审核流与版本历史
- PDF / 图片 OCR 导入预览元数据
- 专家 Agent 生成、问答与自动沉淀

## 已知边界

- 当前更适合作为单机 Demo 或课程项目，不是直接可上线的生产系统
- 检索采用本地轻量向量方案，便于演示，但不等价于真实 Embedding 服务
- 图片 OCR 当前使用本地语言包，适合演示和轻量资料识别，但复杂版式与扫描件准确率仍有上限
- 还没有权限体系、多用户协作、审计后台和外部对象存储

## 后续演进建议

- 将 SQLite 升级为 PostgreSQL，并补充 ORM / migration 方案
- 将本地哈希向量检索升级为真实 Embedding + Hybrid Search
- 增加登录、角色、审核权限与操作审计
- 为表格、扫描件补充分块、结构化抽取与跨平台 OCR
- 接入企业可用的 MaaS 平台，统一模型路由和成本控制

## 补充文档

- [架构说明](./docs/architecture.md)
