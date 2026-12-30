# PROGRESS — W2 后端 API

分支：`refactor/w2-backend`。所有权：`apps/backend/**`、`docs/refactor/notes/w2-*.md`、本文件。
契约：`docs/refactor/2026-12-plan.md`、`docs/refactor/CONTRACTS.md`（只读）。

## 看板

### 进行中
- （无）

### 阻塞
- （无）

### 已完成
- 2026-12-31 Phase 1a：全量审计（38 个后端文件 × 契约 58 端点核对）→ `docs/refactor/notes/w2-audit.md`。结论：端点全覆盖无缺失；18 项问题（P-01…P-18）；4 项契约差异（D-01…D-04）待裁决；1 个启动阻断 bug（无 Stripe 密钥时 backend 无法启动，实测复现）。
- 2026-12-31 环境准备：CI 工具链就位（node v22.24.0 → `~/.cache/stockdepth-ci-tools/node22`；python 3.11.18 → `~/.cache/stockdepth-ci-tools/py311`，均在工作区外，不入 git）。DB 连通确认：PostgreSQL 16.16 @ 127.0.0.1:15432/stockdepth_w2，用户 joe（superuser），32 表，1 管理员。

### 待监工裁决
1. **D-01** `PATCH /api/market/instruments/:id/sync` 契约标 `super`，现状 admin+super 均可。保留现状（功能完备优先）。请裁决是否收窄。
2. **D-02** `GET /api/stripe/checkout` 契约标 `session`，现状 public（Stripe success_url 浏览器重定向落点，无 cookie 也能完成积分入账+发 session）。保留现状。请裁决。
3. **D-03** 管理端匿名访问现状返回 403（契约 §1.1 语义上应 401）。保留现状（前端依赖）。请裁决是否统一。
4. **D-04** 表单式端点（sign-up/account/admin mutations）失败返回 200+`{error}`，前端 server action 依赖读取 body。按 §1.1「现状冻结」保留。
5. **CI 兼容操作报备**：`scripts/ci/test-integration.cjs` 硬断言 `CI_POSTGRES_URL` 用户=`stockdepth_ci`、库=`stockdepth_ci_admin`、PG16。为按任务要求跑通该门禁，计划在隧道集群上**新增**角色 `stockdepth_ci`（CREATEDB）与库 `stockdepth_ci_admin`——不触碰任何既有库，纯 additive，集群级副作用在此报备。如不认可请叫停（影响：无法以原样运行 test-integration.cjs，只能降级为直接跑其内部套件并记录）。
6. **P-09/P-12**（paper/portfolio catch-all 400、account/update 失败仍记活动）属既有小 bug，按保守原则保留现状，是否修复请裁决。

## 日志

### 2026-12-31
- **任务**：Phase 1a 审计。
- **产出**：`docs/refactor/notes/w2-audit.md`（端点核对表 + 问题清单 P-01…P-18 + 契约差异 D-01…D-04 + 冻结红线自查）。
- **验证**：`pnpm --dir apps/backend exec tsc --noEmit` → exit 0（改造前基线）。DB 连通与版本核实（select version() → PostgreSQL 16.16）。Stripe 启动阻断实测复现（`new Stripe(undefined)` throws，backend tsx 启动即崩）。
- **风险**：隧道断连需重试策略；CI 脚本 cleanCheckout 要求 node22 且目录无 .env——运行既有 CI 套件时需临时移开 .env 并用 node22 执行（已备好工具链）。