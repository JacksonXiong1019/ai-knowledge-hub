# 架构说明

## 1. 设计目标

这个版本已经收敛为 `Next.js App Router` 全栈实现，目标不是只做一个静态展示页，而是把以下三件事串成完整闭环：

- 知识如何被生产
- 知识如何被管理
- 知识如何被消费，并继续沉淀为新知识

## 2. 总体架构

```text
Next.js App Router
  ├── 页面层（Dashboard / 管理 / 导入 / Agent）
  ├── API 层（Route Handlers）
  ├── 领域逻辑层（knowledge-service）
  ├── 数据访问层（sqlite-repository）
  ├── 后台任务层（job-queue）
  └── 数据层（knowledge.db）
```

## 3. 模块拆分

### 3.1 页面层

各个 `app/*/page.tsx` 负责读取路由参数、加载该页面需要的初始数据，并组装工作台。浏览器中的交互状态由对应业务模块持有。一个功能的界面、状态逻辑和样式放在同一目录。

| 目录（位于 `components/knowledge-hub/`） | 职责 |
| --- | --- |
| `shell/` | 公共导航、搜索、侧栏与消息提示 |
| `knowledge/` | `/knowledge`、`/editor` 与 `/import`，共用审核及导入流程 |
| `agents/` | `/agents` 和 `/skills`，共用 Agent 信息与会话统计 |
| `chat/` | `/chat`，负责发送、会话和答案展示 |
| `platform/` | `/dashboard`、`/analytics` 和 `/settings` |
| `shared/` | URL、请求与展示工具，以及共用组件 |

跨页交互通过 URL 传递上下文。例如知识列表通过 `/editor?edit=<id>` 打开条目，编辑路由读取 ID 后交给编辑模块。写操作通过现有 `/api/*` 进入服务层，响应由发起操作的模块消费。

### 3.2 API 层

接口由 `Route Handlers` 提供，例如：

- `/api/dashboard`
- `/api/knowledge`
- `/api/knowledge/import`
- `/api/chat`
- `/api/skill/query`

这样前端页面和服务端逻辑都在同一套 Next.js 工程里，开发和部署都更统一。

### 3.3 领域逻辑层

核心逻辑集中在：

- [knowledge-service.ts](/Users/xiongyi/ByteDance/ai-knowledge-hub/lib/knowledge-service.ts)
- [sqlite-repository.ts](/Users/xiongyi/ByteDance/ai-knowledge-hub/lib/server/sqlite-repository.ts)

负责：

- 文本清洗
- 标签提取
- 分类推断
- 质量评分
- 文档导入
- PDF 文本提取与图片 OCR 编排
- 检索排序
- 问答编排
- 使用热度统计
- 对话沉淀

其中：

- `knowledge-service`
  负责领域编排与规则策略
- `sqlite-repository`
  负责 Node 进程内 SQLite 访问与文件持久化。同一进程中的页面渲染和 API 按数据库路径共用 SQLite 实例、初始化状态和写入队列。
- `job-queue`
  负责导入类重任务的异步执行状态

### 3.4 数据层

当前使用：

- `data/knowledge.db`

数据结构分为两部分：

- `knowledge`
  - 知识条目
- `usageEvents`
  - 使用日志

这样能满足本地演示、持久化和热度统计；后续也容易继续升级到 PostgreSQL。

当前版本不再依赖系统 `sqlite3` 命令，而是通过 Node 进程内 `SQL.js` 访问数据库文件，减少了不同机器上的环境差异。

其中 `knowledge` 表额外包含：

- `embedding`
  - 存储本地生成的轻量向量，用于混合检索

## 4. 核心流程

### 4.1 知识生产

知识生产支持三种路径：

1. 手动录入
2. 文档导入
3. 对话沉淀

导入和沉淀时会触发自动提炼：

- 标题识别
- 摘要生成
- 标签提取
- 分类推断

文档导入目前支持：

- `.docx` 结构化文本抽取
- `.pdf` 文本层抽取，必要时回退页级 OCR
- `png/jpg/jpeg/webp/heic` 图片 OCR

对于 OCR / PDF 这类更重的导入流程，接口层已经支持异步 job 模式，避免把重任务完全塞在一次同步请求里。

### 4.2 知识管理

知识管理强调“可组织、可筛选、可维护”：

- 基础 CRUD
- 状态区分：`available / draft / unavailable`
- 检索方式：关键词 + 标签 + 分类 + 状态

### 4.3 知识消费

知识消费提供两种形式：

1. `POST /api/chat`
   - 面向页面用户的专家 Agent 问答
2. `POST /api/skill/query`
   - 面向其他 Agent 的轻量 Skill API

消费链路：

1. 接收问题
2. 检索可用知识
3. 组织回答
4. 返回引用来源
5. 记录使用热度
6. 生成对话沉淀候选知识

## 5. AI 策略

### 默认策略

为了保证 Demo 离线可跑，默认使用：

- 规则化字段提炼
- SQLite 持久化
- 关键词检索 + 轻量向量检索混合排序
- 模板化 grounded answer

优势：

- 无需联网即可演示
- 回答可追溯
- 不依赖外部模型稳定性

### 可扩展策略

如果配置了以下环境变量：

- `AI_BASE_URL`
- `AI_API_KEY`
- `AI_MODEL`

系统会在检索后调用 OpenAI 兼容接口，让回答更自然。

## 6. 为什么这样选型

### 选 Next.js

因为你明确希望项目使用 `Next.js`，同时这个题目很适合做成“前后端一体”的 Demo：

- 页面和 API 在同仓
- 演示路径更清晰
- 后续容易继续升级为正式工程

### 选 SQLite

当前阶段优先级是：

- 快速交付可运行 Demo
- 保留稳定持久化能力
- 避免额外部署数据库服务
- 让后续迁移正式数据库更顺滑

SQLite 在这个阶段兼顾了演示友好性和真实工程感。

## 7. 后续演进方向

如果继续迭代到更正式的工程版本，建议：

1. 将存储从 SQLite 升级为 PostgreSQL
2. 将当前轻量向量检索升级为真实 Embedding + Hybrid Search
3. 增加用户权限、审核流、版本管理
4. 增加 OCR、表格结构化解析、多模态理解
5. 接入企业统一身份、日志和监控体系
