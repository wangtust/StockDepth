# StockDepth 维护指南

## 先按改动找目录

| 要改的功能 | 从这里开始 | 职责 |
| --- | --- | --- |
| 页面 URL、布局、登录重定向 | `apps/web/app/` | Next.js 路由和服务端页面组装 |
| 股票分析界面 | `apps/web/features/analysis/` | `use-analysis.ts` 管理请求、轮询和交互，`components/` 负责表单、任务列表、报告 |
| 模拟交易界面 | `apps/web/features/portfolio/` | `use-portfolio.ts` 管理组合状态和提交，`components/` 负责自选股、持仓、下单和历史记录 |
| 行情展示、通用控件 | `apps/web/features/market/`、`apps/web/components/` | 行情展示和跨功能复用的 UI |
| 浏览器请求入口 | `apps/web/app/api/` | 认证、参数解析、调用业务函数、返回 HTTP 响应 |
| 管理后台、分析和组合读取 | `apps/web/server/{admin,analysis,paper}/` | 仅供 Next.js 服务端调用的查询和适配代码 |
| 会话、支付、邀请、请求工具 | `apps/web/lib/` | 与 Web 应用绑定的基础功能 |
| 分析任务、模型、报告、运行设置 | `packages/core/src/analysis/{jobs,models,reports,runtime}/` | 建单、恢复、版本锁定、决策提取、并发设置 |
| 模拟交易、行情、积分、密钥 | `packages/core/src/{paper,market,credits,security}/` | 与界面和任务调度无关的业务规则 |
| 浏览器与服务端共用的计算 | `packages/core/src/shared/` | 价格、金额、交易时段、代码规范化与数据类型 |
| 数据库连接和表定义 | `packages/core/src/db/` | Drizzle 连接池与 schema |
| 数据库迁移 | `apps/web/lib/db/migrations/` | 保留原迁移历史，配置在 `apps/web/drizzle.config.ts` |
| 任务调度 | `apps/workers/src/` | 三个 worker 入口，`analysis/` 和 `paper/` 管理任务，`shared/` 提供网络和资源工具 |
| Python 服务 | `apps/api/stockdepth/api/` | HTTP、子进程和执行器，`reports/` 读写报告，`static/` 存放内置调试界面 |
| AI 分析逻辑 | `apps/api/stockdepth/{agents,workflows,providers,data}/` | 智能体、流程编排、模型接入、金融数据源 |

## 一次分析如何执行

1. 分析表单提交到 `POST /api/analysis/jobs`。模拟交易批量分析使用 `POST /api/paper/analyze`，并通过 `paper/analysis-targets.ts` 核对组合归属、自选股及持仓上下文。
2. 两个入口都调用 `analysis/jobs/enqueue.ts`。同一事务锁定积分账户和模型版本，创建任务，记录扣费，并在需要时关联模拟组合。批量操作中任一项失败都会回滚。
3. `apps/workers/src/analysis-worker.ts` 从 PostgreSQL 领取任务，通过 HTTP 调用 Python 服务。任务租约、轮询和恢复逻辑在 `analysis/`。
4. Python 的 `api/analysis_runner.py` 创建 `workflows/trading_graph.py` 中的分析图，将报告写入运行目录。Worker 通过 `analysis/results.ts` 保存报告、决策和模型用量。
5. Web 从数据库读取结果。任务响应通过 `analysis/jobs/public-job.ts` 过滤内部配置及租约字段。

## 依赖约定

- Next.js 同时承载页面和 HTTP 入口。浏览器通过 HTTP 或 Server Actions 调用服务端。Python 分析服务和 Worker 独立运行。
- Web 和 Worker 使用 `@stockdepth/core/...`。Worker 不引用 Web，核心包不引用应用、React 或 Next.js。
- 浏览器代码只从 `@stockdepth/core/shared/...` 引入运行时代码。仅需类型时使用 `import type`。服务端查询放在 `server/` 并引入 `server-only`。
- 新增功能时，先在功能目录内实现界面与交互。跨入口复用的业务规则进入核心包。管理页面在调用管理查询前执行权限检查。
- 项目根目录运行 `pnpm install --frozen-lockfile`。部署要包含 `packages/core` 与工作区清单。使用现有启动脚本以保留各应用的工作目录。

## 验证

在仓库根目录使用 Node 22 和仓库指定的 pnpm 版本。

```sh
pnpm check:architecture
pnpm check:core
pnpm check:web
pnpm check:workers
```

架构检查扫描直接导入。修改业务逻辑还要跑对应测试。CI 使用无真实配置的工作副本，数据库套件使用独立 PostgreSQL 16 实例。建单回归测试在 `scripts/tests/analysis-enqueue.ts`，由 `scripts/ci/test-integration.cjs` 提供一次性数据库。浏览器、Python 和生产构建入口见 [CI 配置](../../.github/workflows/ci.yml)。
