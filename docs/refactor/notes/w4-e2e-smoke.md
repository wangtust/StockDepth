# W4 · E2E 冒烟测试：设计、运行与证据（Phase 4b）

日期：2026-12-31 · 状态：**通过**（run 6 全绿；run 7 默认单命令复跑验证见 §6）
验收映射：监工第 6 轮标准 —— 可重复单命令 ✓ / 六步路径 ✓ / stockdepth_w4+8104/3104 真实进程 ✓ / 证据归档（本文+截图）✓ / 无外呼 ✓

## 1. 组成（单命令入口）

```bash
# 前置：Node 22 在 PATH；宿主缺 Chromium 系统库时设 FRONTEND_CHROMIUM wrapper（见 w4-baseline.md §0）
node scripts/ci/e2e-smoke.cjs            # 完整流程（含 next build，约 2 分钟）
node scripts/ci/e2e-smoke.cjs --reuse-build   # 跳过构建（迭代用，约 1 分钟）
```

| 文件 | 职责 |
| --- | --- |
| `scripts/ci/e2e-smoke.cjs` | 编排：initialize-database → seed → backend(:8104) → web build+start(:3104) → mock 分析 worker → 浏览器流程 → 只杀自己起的进程 |
| `scripts/ci/e2e-seed.ts` | 幂等种子：管理员存在性（复用 initialize-admin）+ 管理员积分补足至 1000（账本一致）+ mock 模型配置（identity+version+合成密钥加密）。**精确库名守卫**：仅 `/^stockdepth_w\d+$/`，其他库名拒绝运行 |
| `scripts/ci/e2e-playwright.cjs` | 浏览器流程（10 步，见 §3）；截图写入 `docs/refactor/notes/w4-shots/` |

## 2. 设计决策

1. **变更走冻结 API，UI 负责登录与校验面**：建任务/组合/交易/观察列表的新增经页面上下文的同源 `fetch('/api/*')`（携带会话 cookie，走 Next rewrite → backend 真实链路；契约冻结于 CONTRACTS §1，前端重写不影响本冒烟）；登录、任务列表/详情报告、组合指标卡、持仓行、观察列表行均为真实 UI 断言。观察列表**删除**特意走 UI 按钮（`aria-label="Remove MSFT"`）验证前端交互路径。
2. **mock 引擎**：分析 worker 以 `ANALYSIS_WORKER_MOCK=true` 运行——领任务→直接写入 mock 报告→complete，**不启动 Python 引擎、不外呼任何模型**（CONTRACTS 红线）。任务从创建到 complete 实测 ~1s。
3. **无 SMTP**：登录用种子管理员（.env 凭据，仅经子进程 env 传递，不落日志/文档）；注册邮件流程不在冒烟范围（需真实 SMTP，红线）。
4. **数据库纪律（第 7 轮要求）**：seed 仅精确库名守卫；全部脚本**无 LIKE 模式、无 DROP/DELETE/TRUNCATE**（唯一删除是观察列表条目的业务 API 调用——功能路径本身）。
5. **端口/库隔离**：仅 127.0.0.1:8104/3104 + .env 指向的 stockdepth_w4；启动前端口占用检查（被占即报错退出，绝不杀外来进程）；teardown 只 SIGTERM 自己 spawn 的子进程。
6. **失败即截图**：任一步失败保存 `failure.png` 并输出 JSON（含每步耗时），退出非零。

## 3. 浏览器流程（10 步）与 run 6 实测耗时

| # | 步骤 | 断言 | run 6 |
| --- | --- | --- | --- |
| 1 | login | /sign-in 填表提交 → 落地 /dashboard 或 /admin（管理员重定向 /admin） | 818ms ✓ |
| 2 | session | GET /api/auth/session = 200 | 34ms ✓ |
| 3 | create-analysis-job | POST /api/analysis/jobs（AAPL，depth 1，种子模型配置）→ 201 + jobId | 52ms ✓ |
| 4 | wait-mock-completion | 轮询任务详情 → status=complete（mock worker） | 1022ms ✓ |
| 5 | ui-analysis-list | /dashboard/analysis 出现 AAPL 任务卡（button[aria-pressed]） | 547ms ✓ |
| 6 | ui-analysis-detail-report | 点击任务卡 → 报告正文含 "Mock report for AAPL" | 103ms ✓ |
| 7 | create-portfolio | POST /api/paper/portfolio → 201；已存在则复用（GET /api/paper） | 15ms ✓ |
| 8 | ui-portfolio | /dashboard/portfolio 加载态指标卡 Total Value + Cash 可见 | 231ms ✓ |
| 9 | manual-trade | POST /api/paper/trades（buy 10@100）→ 201；重载后持仓行 AAPL 可见 | 253ms ✓ |
| 10 | watchlist-add / remove | POST 观察列表 MSFT → 行可见；**UI 按钮删除** → 行消失 | 234ms / 614ms ✓ |

服务管线（run 6）：initialize-database 783ms（**32 表扫描校验过**）→ seed 292ms → backend-ready 1525ms → web-ready 1281ms → worker-ready 357ms → browser-flow 总计 4715ms。**status: passed**。

## 4. 证据

- 截图（run 6，`docs/refactor/notes/w4-shots/`）：
  - `01-login-landing.png` 登录落地（/admin）
  - `02-analysis-list.png` 任务列表含 AAPL 完成态
  - `03-analysis-report.png` 任务详情 mock 报告正文
  - `04-portfolio.png` 组合加载态（Total Value/Cash 指标卡）
  - `05-portfolio-trade.png` 手动交易后持仓 AAPL
  - `06-watchlist-added.png` 观察列表 MSFT
  - `07-watchlist-removed.png` UI 删除后 MSFT 消失
- JSON 结果：`/tmp/opencode/w4-setup/e2e-run6.out`（会话产物）与本文 §3 表格；run 7 结果见 §6。
- 运行期服务日志：编排器子进程输出随运行终端；失败时 failure.png + JSON 步骤表。

## 5. 调试史（runs 1–5，均已修复）

| run | 失败点 | 根因 | 修复 |
| --- | --- | --- | --- |
| 1 | seed 解析 | 编排器找 `E2E_SEED_RESULT=` 而 seed 输出 JSON 键值 | 改为解析 JSON 行 |
| 2 | backend 启动 | .env 缺 STRIPE_SECRET_KEY，backend 模块加载即 `new Stripe()` 崩溃 | .env 补占位符（待裁决 #8 已报监工） |
| 3 | login | 管理员登录后重定向 /admin，断言只等 /dashboard | waitForURL 放宽为 dashboard\|admin |
| 4/5 | ui-portfolio | 组合名仅存在于「无组合时」的创建表单 input；加载态渲染指标卡 | 改断言 Total Value/Cash |

## 6. 可重复性验证

**run 7（默认单命令 `node scripts/ci/e2e-smoke.cjs`，含全新 `next build` 29.8s）：18/18 步全绿，`status: passed`**，browser-flow 总计 4594ms。与 run 6（--reuse-build）结果一致——单命令从零可重复。

复跑安全性（幂等）：seed 为 upsert/补足语义；组合已存在时走复用；观察列表重复添加走 on-conflict 更新、删除后下次再添加；分析任务每次新建（不冲突）。连续多次运行无状态残留问题。

## 7. 已知限制

- 需要宿主 Chromium 系统库齐备（或 FRONTEND_CHROMIUM wrapper）；CI 容器内 `--with-deps` 路径无此问题。
- 组合「创建」在已有带历史活动的组合时走复用路径（API 语义：单活跃组合）；首次运行才真正新建。
- 不覆盖：Stripe 支付、SMTP 注册邮件、真实模型调用、并发压力——分别属单元/集成/安全套件与人工验收。