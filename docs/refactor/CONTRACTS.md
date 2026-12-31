# 工程契约与标准（2026-12-31，监工维护）

本文件与 `2026-12-plan.md` 配套，是 W1–W4 的强制约束。契约变更只能由监工修改本文件并下发通知；工人不得单方面突破。

## 1. HTTP API 契约（冻结基线）

后端 `apps/backend` 对前端暴露的全部端点如下。**路径、方法、鉴权级别、成功响应字段名冻结**；允许的新增只能是「 additive 字段」（新增可选字段、新增端点需监工批准）。删除/改名/改变语义 = 违约。

鉴权级别：`public`（无需登录）/ `session`（登录用户，必要时资源属主校验）/ `admin`（admin/super_admin）/ `super`（仅 super_admin）/ `sig`（Stripe 签名）。

| 方法 | 路径 | 鉴权 | 用途 |
| --- | --- | --- | --- |
| GET | /api/health | public | 存活探针 |
| POST | /api/auth/sign-in | public | 登录（发 session cookie） |
| POST | /api/auth/sign-up | public | 注册（邮箱验证码流程） |
| POST | /api/auth/sign-out | session | 登出 |
| GET | /api/auth/session | public | 当前会话用户（cookie） |
| POST | /api/auth/signup-code | public | 发送注册验证码（限流） |
| GET | /api/user | session | 当前用户公开信息 |
| GET | /api/account | session | 当前账户（积分余额等） |
| POST | /api/account/update | session | 更新资料 |
| POST | /api/account/password | session | 改密码 |
| POST | /api/account/delete | session | 注销账户 |
| GET | /api/account/activity | session | 我的活动日志 |
| GET | /api/public/jobs | public | 公共分析列表（限流 60/min/client） |
| GET | /api/public/jobs/:publicId | public | 公共分析详情（限流） |
| POST | /api/analysis/jobs | session | 创建分析任务（扣积分） |
| GET | /api/analysis/jobs | session | 我的任务列表（before 游标分页） |
| GET | /api/analysis/jobs/:id | session | 任务详情（含报告/用量；?report=key 取单报告） |
| DELETE | /api/analysis/jobs/:id | session | 删除任务（属主） |
| PATCH | /api/analysis/jobs/:id/visibility | session | 公开/私有切换（属主，仅 complete 可公开） |
| POST | /api/analysis/jobs/:id/retry | session | 重试失败任务（属主） |
| POST | /api/analysis/jobs/:id/restore | session | 恢复已删任务（属主） |
| GET | /api/analysis/jobs/deleted | session | 最近删除列表 |
| GET | /api/market/instruments | session | 标的目录搜索/列表 |
| GET | /api/market/instruments/:id | session | 标的详情（报价/日线） |
| GET | /api/market/instruments/:id/decisions | session | 标的历史决策 |
| PATCH | /api/market/instruments/:id/sync | admin+super | 手动同步标的（裁决 D-01：保留现状宽于原表） |
| GET | /api/paper | session | 组合全量（组合/观察/持仓/成交/分析运行） |
| POST | /api/paper/portfolio | session | 创建组合 |
| PATCH | /api/paper/portfolio/settings | session | 组合设置 |
| POST | /api/paper/analyze | session | 组合 AI 分析运行 |
| POST | /api/paper/trades | session | 手动模拟交易 |
| POST | /api/paper/watchlist | session | 加观察 |
| DELETE | /api/paper/watchlist | session | 删观察 |
| POST | /api/paper/decisions/:id/execute | session | 执行交易建议 |
| GET | /api/stripe/checkout | public | 结账页信息（裁决 D-02：Stripe success_url 浏览器重定向落点，保留现状公开） |
| POST | /api/stripe/checkout | session | 创建 checkout session |
| POST | /api/stripe/webhook | sig | Stripe webhook |
| GET | /api/admin/overview | admin | 后台总览 |
| GET | /api/admin/users | admin | 用户列表 |
| GET | /api/admin/accounts | admin | 账户/积分列表 |
| GET | /api/admin/jobs | admin | 任务列表 |
| GET | /api/admin/jobs/:id | admin | 任务详情 |
| GET | /api/admin/jobs/:id/details | admin | 任务执行明细 |
| GET | /api/admin/jobs/activity | admin | 任务活动流 |
| POST | /api/admin/jobs/retry | admin | 重试任务 |
| POST | /api/admin/jobs/cancel | admin | 取消任务 |
| GET | /api/admin/models | admin | 模型配置列表 |
| POST | /api/admin/model-configs | admin | 建模型配置 |
| PATCH | /api/admin/model-configs | admin | 改模型配置 |
| DELETE | /api/admin/model-configs | admin | 删模型配置 |
| PATCH | /api/admin/model-configs/availability | admin | 恢复模型可用性 |
| PUT | /api/admin/pricing | admin | 改分析定价 |
| GET | /api/admin/pricing | admin | 定价列表 |
| PUT | /api/admin/system/concurrency | admin | 并发设置 |
| GET | /api/admin/system | admin | 系统信息 |
| PATCH | /api/admin/users/status | admin | 启用/禁用用户 |
| PATCH | /api/admin/users/role | super | 改角色 |
| POST | /api/admin/accounts/credits | admin | 调整积分 |

注：admin 写操作当前多经 server action 薄代理（`apps/web/app/admin/actions.ts` 等）转发 FormData；该模式保留，但业务逻辑必须在 backend。

### 1.1 错误响应

- 形状：`{ "error": string }` + 相应 HTTP 状态码（现状冻结）。允许新增可选字段 `code`（机器可读错误码）、`details`；前端必须容忍二者缺失。
- 状态码语义：400 输入无效 / 401 未认证 / 403 无权 / 404 不存在 / 409 冲突（如重复领取、余额不足类业务冲突按现状）/ 429 限流 / 5xx 内部错误。
- 错误文案不得泄漏堆栈、路径、SQL、密钥（既有安全回归 `scripts/ci/test-security.cjs` 为准）。
- 成功响应 `Cache-Control: private, no-store`（用户数据）；公共端点 `no-store` + 限流头，保持现状。
- 裁决 D-03：管理端点匿名（无会话）访问保留现状 403（前端 server action 依赖），不统一为 401。
- 裁决 D-04：表单式端点（sign-up/account/admin mutations）失败保留现状 200+`{error}`（server action 读取 body）；JSON 端点失败用真实状态码。

### 1.2 会话与鉴权

- HS256 JWT `session` HttpOnly cookie，`AUTH_SECRET` 前后端共享；middleware 本地验签 + role claim，后端对每次 API 调用 authoritative 校验用户状态。此模型冻结。
- CSRF：`ensureTrustedOrigin` 模式保留并推广到所有变更类端点。

## 2. Python 分析引擎 wire 协议（冻结）

`apps/api`（:8008，STOCKDEPTH_API_URL）对 workers 的 HTTP 接口（任务提交、状态、报告/检查点同步、用量回传）形状冻结。W4 只允许内部结构重构、加固（超时/重试/日志/错误分类），不允许改请求/响应字段语义。`ANALYSIS_WORKER_MOCK=true` 时 workers 不得真实外呼。

## 3. packages/core 导出稳定性

- 现有 `@core/*` 全部导出（`packages/core/package.json` exports `./*` → `./src/*.ts`）签名冻结：只增不改不删。
- `db/schema.ts` 允许拆分为 `db/schema/<domain>.ts` 模块，但 `@core/db/schema` 的具名导出集合（表常量、类型）必须保持不变（re-export）。
- W3 每轮结束必须在自己的 worktree 跑 web + backend + workers 三个 tsc 证明未破坏下游。
- `cents` 自定义列类型、bigint 安全整数规则、金额 BigInt 中间计算规则（见 docs/design/database-v2.md 全局约定）继续遵守。

## 4. 数据库规则

- 迁移只增不减：新迁移从 0049 起，用 `pnpm --dir apps/web db:generate`（drizzle-kit）生成，禁止手写破坏性 DDL；删列/删表/改类型属另一个项目，本轮禁止。
- 每个工人只连自己的库（`.env` POSTGRES_URL → `stockdepth_wN`@127.0.0.1:15432）。集成测试用唯一命名临时库并在 finally 删除（既有模式）。
- `scripts/ci/test-integration.cjs` 的共享 CI 设施（裁决 2026-12-31）：远端集群 pg_hba 仅允许 joe 外部连接，**不在远端建 CI 角色**；统一用本机 conda PG16 实例 `127.0.0.1:25432`（角色 `stockdepth_ci`、密码 `ci-disposable-password`、库 `stockdepth_ci_admin`、PG16，与仓库 CI workflow 参数一致）。设施属主 W4，就绪命令与状态记录在 `docs/refactor/notes/w4-ci-pg.md`；W2/W3 等待或复用，临时自建需用 25433+ 端口并在 PROGRESS 报备。运行该脚本需 `python3.11` 与 node22 在 PATH（工具链：`~/.cache/stockdepth-ci-tools/{node22,py311}/bin`）。
- 生产 `stockdepth`、`stockdepth_dev`、`stockdepth_v3_*`：绝对禁止写操作（含 DDL）。只读参考也仅限监工。
- 触发器/函数（updated_at 维护、correct_model_call_usage 等）语义不变。

## 5. 前端工程标准（W1 执行，全员知悉）

### 5.1 目录与文件

```
apps/web/
  app/            # 仅路由：page/layout/loading/error/not-found，薄壳（取 initial data + 渲染 feature 组件）
  features/<domain>/   # 按业务域：analysis/ portfolio/ stocks/ account/ admin/ public/ common/
                      #   每域内：components/ hooks/ api.ts types.ts（域内私有）
  components/ui/  # 设计系统基础件（跨域复用）
  components/     # 跨域共享业务组件（迁移进 features 后只留壳或移除）
  lib/            # 基础设施：api client、http、auth、utils
```

- 单文件 ≤ 400 行（组件/页面）；超限必须拆分。页面文件 ≤ 200 行为目标。
- 新代码禁止 `any`（用 `unknown` + 收窄或具体类型）；禁止内联魔法数字（提取常量）。

### 5.2 数据层

- 统一类型化 API 客户端：`lib/api/client.ts`（封装 fetch、错误归一化、query 序列化）；每资源一个 hook 模块（`features/<domain>/hooks.ts`），基于 SWR。
- 轮询策略集中在 `lib/http/polling.ts`（已有）；组件内不得散落 setInterval。
- 变更操作后必须 `mutate` 相关 key 或依赖 SWR 约定刷新；乐观更新仅限低风险操作（如可见性切换），失败回滚 + toast。
- SSR 首屏数据（initialPayload）模式保留：server component 经 `backendFetch` 取数注入，客户端 SWR 以 `fallbackData` 衔接，避免白闪。

### 5.3 交互与视觉

- 四态完整：loading（骨架，禁止整页 spinner 取代骨架）、empty（EmptyState + 引导动作）、error（安全文案 + 重试按钮，沿用 ErrorPresentation 模式）、success（toast/内联确认）。
- 破坏性操作（删除任务、注销、取消任务、删除组合）必须确认对话框（新 Dialog 基础件），文案说明后果；不得仅靠 window.confirm。
- 表单：内联 zod 校验 + 提交中禁用 + 失败保留输入；成功 toast。
- URL 状态优先：筛选、分页、选中标的、tab 用 searchParams 可分享可刷新恢复。
- 设计令牌：颜色/圆角/阴影只用 `globals.css` 主题变量与 Tailwind theme 映射；禁止任意 hex；间距遵循 4px 网格；字号阶梯统一（text-xs…text-3xl 语义固定）。
- 信息层级：页面 = PageHeader（标题+一句描述+主操作）→ 摘要指标区（StatCard）→ 主内容区 → 次要信息折叠区。同屏主要动作 ≤ 2 个强调级。
- 响应式断点：sm 640 / md 768 / lg 1024 / xl 1280 / 2xl 1536；390 宽不得出现横向滚动（管理端表格用局部横向滚动容器）。
- 无障碍：交互元素可聚焦、可见焦点环、dialog 焦点圈禁与 ESC、表格表头语义、图标按钮 aria-label、颜色不是唯一信息载体。
- 文案：界面英文（现状），报告语言用户可选；错误文案面向用户、不暴露内部标识。

### 5.4 禁止项

- 禁止前端直连数据库（现状架构：只经 /api/* 与 server actions）。
- 禁止在客户端组件读取密钥/内部配置 ID 并展示给普通用户（沿用既有隐私规则：provider 实现标识、configId、requestKind 等仅管理员诊断可见）。
- 禁止引入新大型依赖（状态管理库、UI 库、图表库需监工批准；轻量工具函数可以）。

## 6. 后端工程标准（W2 执行）

- 分层：`routes/`（HTTP 编解码、鉴权调用、状态码）→ `services/`（业务编排、事务边界）→ `@core`（领域与数据）。路由内禁止 SQL 与业务规则；service 不触碰 Request/Response 对象。
- 统一错误：定义 `AppError` 层级（badRequest/unauthorized/forbidden/notFound/conflict/rateLimited/internal），全局错误处理中间件转 `{error}` 响应；handler 不再手写 try/catch+json（除流式等特殊场景）。
- 校验：所有入参 zod schema（query/body/param），400 响应带首条可读信息；schema 与 core 共享的（如 analysisDateSchema）继续复用。
- 可观测：每请求 request-id（响应头 `x-request-id`）；结构化日志（JSON：ts、level、msg、requestId、method、path、status、durationMs、userId?）；禁止记录 cookie/token/密钥/报告正文。
- 中间件基座：鉴权（session/admin/super 守卫 helper 统一）、限流（内存滑动窗口起步，公共端点已有实现可推广）、安全头、body 大小限制。
- 优雅停机：SIGTERM 停止接受新请求、等待在途请求（≤10s）、关闭 DB 池。
- 健康端点：`/api/health` 保持轻量 200；新增 `/api/health/ready`（DB ping）供部署用（additive，需保持既有 health 行为）。

## 7. Worker/领域标准（W3 执行）

- 共享运行时 `apps/workers/src/runtime/`：claim（SKIP LOCKED 语义）、租约续期、心跳、graceful shutdown（SIGTERM 完成在途或让租约过期）、指数退避 + 抖动、结构化日志、指标计数（claimed/completed/failed/retried）。三个 worker 必须收敛到该运行时。
- 配置：`env.ts` 集中、类型化、启动时校验并 fail-fast。
- 幂等：任务领取/完成/报告同步可重入；重复消费不产生副作用（既有稳定性测试为验收）。
- 领域单测：pricing、amount（cents 边界）、date-validation、decision-extraction、model-versions/snapshot、credits-ledger 纯逻辑部分。

## 8. 平台标准（W4 执行）

- lint：ESLint flat config + typescript-eslint；分阶段 ratchet（先 baseline 报告，后对新增/改动文件强制）。规则集提案写入 `docs/refactor/notes/w4-lint-proposal.md` 待监工批准后落地。Prettier 是否引入由监工裁决（避免全仓格式化巨 diff）。
- CI：保持既有 workflow 结构，新增 lint job 与分组测试 job；所有 job 超时与缓存合理设置。
- Python：只做保守加固（配置集中、错误分类、超时/重试、日志）；不改 wire；venv 用项目文档方式创建，若 3.14 不兼容则记录受限项。
- 文档：`ARCHITECTURE.md` 重写（服务图、请求路径、数据模型概览、部署、故障排查）；`docs/adr/` 记录本轮关键决策；runbook 覆盖部署/备份/回滚/隧道。
- E2E 冒烟：`scripts/ci/` 新增或扩展（web+backend+seed+playwright 关键路径），可在监工环境重复执行。

## 9. 提交与汇报

- Conventional commits：`feat|fix|refactor|test|docs|chore(scope): ...`；一个提交一个逻辑单元；禁止 whole-tree 提交（`git add -A` 前先核对 `git status`）。
- `PROGRESS.md`（worktree 根）：看板 + 日志（日期、任务、产出、验证命令与结果、风险、待裁决）。每完成一个阶段必须更新并提交。
- 禁止事项汇总：git push、改主工作区、写生产库、外呼付费模型/SMTP、改契约文档、越权改其它工人目录、提交 .env/密钥。
