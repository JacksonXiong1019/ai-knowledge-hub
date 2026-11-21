# AI Knowledge Hub

面向企业知识管理与 Agent 问答的全栈工作台，覆盖资料导入、知识编辑、审核发布、检索问答和对话沉淀。

基于 `Next.js 16`、`React 19`、`TypeScript`、`Semi UI` 和 `SQLite / SQL.js`。安装依赖后，无需配置外部模型即可使用知识管理与本地检索问答；配置 OpenAI 兼容接口后，可接收模型的 SSE 实时输出。

[快速开始](#快速开始) · [功能与页面](#功能与页面) · [运行配置](#运行配置) · [流式问答](#流式问答) · [API](#api) · [开发与验证](#开发与验证)

## 快速开始

### 环境要求

- Node.js 22.3.0+，或 20.16.0–20.x；不支持 21.x。版本要求同时受 Next.js 与 PDF 解析依赖约束。
- npm。
- 可写的本地数据目录，无需单独安装 SQLite 服务或系统 `sqlite3` 命令。

在项目根目录执行：

```bash
npm ci
npm run dev
```

打开 [http://localhost:3000/dashboard](http://localhost:3000/dashboard)。首页 `/` 也会跳转到该页面。

首次访问需要数据的页面或接口时，服务会初始化 `data/knowledge.db`。空库优先尝试迁移 `data/knowledge-store.json`，没有可用的历史数据时写入内置示例知识。首次执行 OCR 时，会从已安装的依赖中复制中英文识别模型到 `data/tessdata/`。

构建并运行生产版本：

```bash
npm run build
npm run start
```

### 走通一次知识问答

1. 在 **导入工作区** 上传文档或粘贴文本，检查解析预览。
2. 在 **知识编辑** 中补充正文、摘要、标签和负责人，保存并提交审核；审核通过后纳入可用知识。
3. 在 **专家 Agent** 中选择知识分类，配置模型、提示词、引用和自动沉淀策略。
4. 在 **对话测试** 中提问，查看回答及引用来源。开启自动沉淀时，完整回答会形成待审核的知识草稿。
5. 在 **数据分析** 中查看使用趋势、热门知识和无命中问题，继续补充或修订知识。

## 功能与页面

| 页面       | 路由         | 主要用途                                   |
| ---------- | ------------ | ------------------------------------------ |
| 工作台     | `/dashboard` | 知识指标、待办、热门条目和最近动态         |
| 全部知识   | `/knowledge` | 搜索、分类与状态筛选、审核和使用记录       |
| 知识编辑   | `/editor`    | 正文与文档属性编辑、保存、审核和复制草稿   |
| 导入工作区 | `/import`    | 文件上传、文本粘贴、解析预览与入库         |
| 专家 Agent | `/agents`    | 生成 Agent，维护知识范围、模型和回答策略   |
| 对话测试   | `/chat`      | SSE 问答、会话上下文、引用跳转和反馈       |
| Skill 管理 | `/skills`    | 查看 Agent 的接口复用方式和调用示例        |
| 数据分析   | `/analytics` | 使用趋势、排行、分布、无命中问题与治理待办 |
| 系统设置   | `/settings`  | 查看运行模式、支持格式和接口能力           |

旧路由 `/agent` 会重定向到 `/agents`。跨页操作通过 URL 传递上下文，例如 `/editor?edit=123` 打开指定知识条目，`/chat?agent_id=123` 选择 Agent。

### 知识编辑与治理

- 支持新建、编辑、复制为草稿和删除；创建、修改与审核操作会保存版本，可通过版本接口查询。
- 使用 `draft / available / unavailable` 管理知识状态，使用 `none / pending / approved / rejected` 记录审核状态。
- 编辑器提供摘要与标签提炼、空行与行尾空格整理、FAQ 草稿生成，以及辅助操作撤销。
- 提交审核需要负责人，通过或驳回需要审核人；未保存内容离开页面前会提示确认。
- 当前字段提炼与 FAQ 草稿采用本地规则，配置外部模型不会自动将这些操作切换为 LLM 推理。

### 资料导入

| 格式                                  | 处理方式                                     |
| ------------------------------------- | -------------------------------------------- |
| `.docx`                               | 解析 Word 文档中的文本                       |
| `.pdf`                                | 优先提取文本层，文本不足时渲染页面并执行 OCR |
| `.png / .jpg / .jpeg / .webp / .heic` | 进入图片 OCR 流程，解码能力取决于运行环境    |
| `.txt / .md / .csv / .json`           | 作为文本解码、清洗并提炼字段                 |
| 粘贴文本                              | 生成知识预览，确认后入库                     |

PDF 的 OCR 回退目前最多处理前 8 页；CSV 和 JSON 按文本导入，不提供结构化表格或对象映射。PDF 和图片预览中的 `ingest_meta` 包含 `extraction_strategy`、`ocr_used`、`page_count` 和可选的 `empty_text`，用于核对提取方式和空文本情况。

导入接口支持异步任务：传入 `async: true` 后返回任务 ID，再通过 `GET /api/jobs/:id` 查询 `queued / running / completed / failed` 状态。

### 专家 Agent 与 Skill

Agent 可配置名称、描述、知识分类、模型名、温度、系统提示词，以及：

| 配置                   | 行为                               |
| ---------------------- | ---------------------------------- |
| `citations_enabled`    | 是否在回答结果中暴露引用来源       |
| `auto_extract_enabled` | 是否将完整问答自动沉淀为待审核草稿 |

这两项默认开启。Agent 生成或更新时绑定当时范围内的知识条目；新增知识后，可重新生成或更新 Agent 刷新范围。问答会使用当前会话最近的消息作为上下文。

`POST /api/skill/query` 提供 JSON 形式的问答接口，可供其他 Agent 或业务系统调用。

## 运行配置

### 问答模型与数据存储

| 环境变量        | 用途                            | 默认值              |
| --------------- | ------------------------------- | ------------------- |
| `AI_KB_DB_PATH` | SQLite 文件路径                 | `data/knowledge.db` |
| `AI_BASE_URL`   | OpenAI 兼容接口根地址           | 未配置              |
| `AI_API_KEY`    | 模型及录音转写服务使用的密钥    | 未配置              |
| `AI_MODEL`      | 默认问答模型，新建 Agent 时使用 | `gpt-4.1-mini`      |

只有同时配置 `AI_BASE_URL` 和 `AI_API_KEY`，才会启用外部问答模型。未配置时使用 `hybrid-retrieval` 模式：关键词匹配结合本地 96 维哈希向量检索，按命中的知识生成可追溯回答。

在启动服务的终端中设置变量，以下地址和密钥需替换为服务提供方的配置：

```bash
export AI_BASE_URL="https://your-model-service.example/v1"
export AI_API_KEY="your-api-key"
export AI_MODEL="gpt-4.1-mini"
npm run dev
```

服务端请求 `${AI_BASE_URL}/chat/completions`，SSE 调用会设置 `stream: true`。已有 Agent 的 `model_name` 和温度优先于默认模型配置；修改环境变量后需要重启服务。

### 语音输入

浏览器支持时优先使用 `SpeechRecognition`。不支持实时识别，或发生网络、识别服务错误时，可切换为 `MediaRecorder` 录音，再通过服务端转写。

| 环境变量                 | 用途                   | 默认值                                |
| ------------------------ | ---------------------- | ------------------------------------- |
| `AI_TRANSCRIPTION_URL`   | 完整的录音转写接口地址 | `${AI_BASE_URL}/audio/transcriptions` |
| `AI_TRANSCRIPTION_MODEL` | 录音转写模型           | `gpt-4o-mini-transcribe`              |

录音转写需要 `AI_API_KEY`，并配置 `AI_BASE_URL` 或完整的 `AI_TRANSCRIPTION_URL`。浏览器识别、麦克风权限和音频格式支持取决于运行环境，语音输入不保证离线可用。

## 流式问答

对话页使用 `POST /api/chat`，通过 `Accept: text/event-stream` 请求 SSE。模型增量到达后直接显示，不再由前端定时拆分完整答案。

| 事件     | 载荷                    | 含义                                             |
| -------- | ----------------------- | ------------------------------------------------ |
| `status` | `{"phase":"answering"}` | 问答请求已开始处理                               |
| `delta`  | `{"text":"新增文本"}`   | 追加一段回答内容                                 |
| `done`   | `{"data":{...}}`        | 完整结果，包含答案、引用及适用的 Agent、会话信息 |
| `error`  | `{"error":"错误信息"}`  | 请求失败或输出中断，不再发送 `done`              |

流式调用示例：

```bash
curl -N http://localhost:3000/api/chat \
  -H 'Content-Type: application/json' \
  -H 'Accept: text/event-stream' \
  -d '{"question":"如何设计企业知识库治理规范？"}'
```

需要指定 Agent 时，在请求体中增加 `agent_id`；后续提问携带 `done` 事件载荷中 `data.session_id` 的值，可延续该会话。

当前行为：

- 未配置模型，或模型在首段输出前不可用时，使用本地检索答案，通过 SSE 一次发送正文。
- 模型忽略 `stream: true` 并返回完整 JSON 时，正文会一次显示；逐段到达需要上游模型支持 SSE。
- 已有模型文本输出后发生断流，会保留已显示内容并提示失败，不混入本地回退答案，也不会把半截回答保存为完整会话。
- 完整回答生成后执行使用记录、会话保存与可选的知识沉淀，再发送 `done`。带 Agent 的问答才会保存 Agent 会话。
- 消息区独立滚动，输入框保留在底部；上翻查看历史时暂停跟随新内容。
- 离开对话页会取消前端读取并向上游传播取消信号。
- 未声明 SSE 的调用继续返回 `{"ok":true,"data":{...}}` 格式的 JSON。

## API

接口由 Next.js Route Handlers 提供。JSON 接口通常以 `ok` 标识结果；非法问答参数会在建立 SSE 前返回 HTTP 400 和 JSON 错误。

| 方法                 | 路径                          | 用途                                          |
| -------------------- | ----------------------------- | --------------------------------------------- |
| `GET`                | `/api/health`                 | 进程健康检查                                  |
| `GET`                | `/api/config`                 | 问答模式与默认模型配置                        |
| `GET`                | `/api/dashboard`              | 指标、分布与治理待办                          |
| `GET / POST`         | `/api/knowledge`              | 搜索知识 / 创建知识                           |
| `GET / PUT / DELETE` | `/api/knowledge/:id`          | 读取、更新或删除条目                          |
| `POST`               | `/api/knowledge/extract`      | 从正文提炼知识字段                            |
| `POST`               | `/api/knowledge/import`       | 文件解析预览，可选直接入库或异步处理          |
| `POST`               | `/api/knowledge/:id/review`   | 提交审核、通过或驳回                          |
| `POST`               | `/api/knowledge/:id/track`    | 记录查看、搜索、问答等使用事件                |
| `GET`                | `/api/knowledge/:id/versions` | 版本历史                                      |
| `GET / POST`         | `/api/agents`                 | 读取 Agent、会话、沉淀结果 / 生成或更新 Agent |
| `POST`               | `/api/chat`                   | JSON 或 SSE 问答                              |
| `POST`               | `/api/skill/query`            | Skill JSON 问答                               |
| `POST`               | `/api/insights`               | 手动创建沉淀知识                              |
| `GET`                | `/api/jobs/:id`               | 查询异步导入任务                              |
| `POST`               | `/api/speech/transcribe`      | 音频转写，使用 multipart 表单                 |

`GET /api/knowledge` 支持 `query`、`status`、`category`、`tag` 筛选；`GET /api/agents` 可传 `agent_id` 筛选会话与沉淀结果。`POST /api/agents` 按名称与分类匹配现有 Agent：匹配时更新配置，否则新建。

Skill 调用示例：

```bash
curl http://localhost:3000/api/skill/query \
  -H 'Content-Type: application/json' \
  -d '{"question":"知识条目应该包含哪些信息？"}'
```

问答会记录知识使用情况；指定 Agent 时还会保存会话，并根据 `auto_extract_enabled` 决定是否创建或更新知识草稿。

## 项目结构

```text
ai-knowledge-hub/
├── app/                         # 页面路由、布局及 /api/* 接口
├── components/knowledge-hub/
│   ├── shell/                   # 导航、侧栏、搜索与提示
│   ├── knowledge/               # 知识列表、编辑审核和文档导入
│   ├── agents/                  # 专家 Agent 与 Skill 管理
│   ├── chat/                    # 会话、SSE 读取、消息展示与虚拟列表
│   ├── platform/                # 工作台、数据分析和系统设置
│   └── shared/                  # 路由、请求与展示工具
├── lib/
│   ├── knowledge-service.ts     # 知识与 Agent 领域编排
│   ├── knowledge-service-*.ts   # 模型调用、导入、检索、文本与序列化
│   ├── server-sent-events.ts    # 服务端与浏览器共用的 SSE 解码
│   ├── knowledge-types.ts      # 数据与流式事件类型
│   └── server/                 # SQLite 仓储、初始化、运行时与任务队列
├── data/                        # SQLite 文件与 OCR 模型缓存
├── public/                      # 静态资源
├── tests/                       # API 集成与工作流测试
├── docs/architecture.md         # 架构说明
├── legacy-static/              # 早期静态实现
└── legacy-python/              # 早期 Python 实现
```

页面路由加载初始数据，业务模块持有交互状态，API 调用领域服务并通过仓储访问数据库。更多设计说明见 [架构说明](docs/architecture.md)。

### 数据与运行方式

核心表包括 `knowledge`、`knowledge_versions`、`usage_events`、`expert_agents` 和 `agent_sessions`。

SQLite 通过 SQL.js 在 Node.js 进程中运行并回写文件。同一进程的页面和 API 按数据库路径共享实例、初始化状态与写入队列，适合单进程、可持久化磁盘的运行环境。多进程共享同一文件的写入一致性尚未提供保障。异步任务状态保存在进程内存中，重启后不保留。

## 开发与验证

| 命令                   | 用途                           |
| ---------------------- | ------------------------------ |
| `npm run dev`          | 启动开发服务                   |
| `npm run build`        | 构建生产版本                   |
| `npm run start`        | 运行已构建的版本               |
| `npx tsc --noEmit`     | TypeScript 检查                |
| `npm run lint`         | ESLint 检查                    |
| `npm run format:check` | Prettier 格式检查              |
| `npm run format`       | 格式化文件，会修改源码         |
| `npm test`             | 运行领域、API 集成和工作流测试 |

仓库测试覆盖字段提炼、文档解析元数据、检索问答、审核与版本、Agent 创建和自动沉淀。

当前 `tests/api-routes.test.mjs` 与 `tests/workflow.e2e.test.mjs` 的 `projectRoot` 仍写死旧检出路径。在其他目录运行 `npm test` 前，需要先调整这两个路径；可先独立运行不依赖该固定路径的领域测试：

```bash
node --import tsx --test lib/knowledge-service.test.mjs
```

## 常见问题与边界

- **配置了模型但仍收到本地答案**：检查 `AI_BASE_URL`、`AI_API_KEY` 是否同时生效，接口地址是否为兼容服务的根地址，以及 Agent 的模型名。模型在首段输出前不可用时会回退到本地答案。
- **回答仍一次出现**：本地检索答案会即时返回；外部模型需要支持 `stream: true` 和 SSE，部署代理也需要允许增量传输。
- **语音无法识别**：检查浏览器能力、麦克风权限，以及录音转写服务配置。问答接口可用不代表同一服务一定支持音频转写。
- **PDF 或图片结果不完整**：检查导入预览的 `ingest_meta`；扫描质量、复杂排版、图片解码和 PDF OCR 的前 8 页限制都会影响结果。
- **数据保留**：部署时为数据库配置可持久化的路径。SQL.js 文件持久化和内存任务队列适合当前单进程方案。
- **产品边界**：当前未实现登录、权限、多租户、集中审计或对象存储；本地哈希向量也不能替代专用 Embedding 服务。作为内部验证和原型使用时，应按实际部署需求补齐这些能力。
