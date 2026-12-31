# W2 后端 API 改造 — Phase 3 完成报告

分支：`refactor/w2-backend`。状态：**待集成 + 冻结**。日期：2026-12-31。
所有权：`apps/backend/**`、`docs/refactor/notes/w2-*.md`、`PROGRESS.md`。契约：`docs/refactor/2026-12-plan.md`、`docs/refactor/CONTRACTS.md`（只读，未改动）。

## 1. 范围与结果

| 维度 | 目标 | 结果 |
| --- | --- | --- |
| 分层 | routes 薄（HTTP 编解码/鉴权/状态码）→ services（业务/事务）→ @core | ✅ 14 个 service 文件；路由零 SQL/业务规则 |
| 统一错误 | AppError 层级 + 全局 handler → `{error}` | ✅ 含域错误/23505/ZodError 映射；未知→泛化 500 |
| 校验 | 入参全 zod | ✅ body/query/param helper + 表单式变体 |
| 可观测 | request-id + 结构化日志 | ✅ x-request-id 头；JSON 日志（敏感字段脱敏） |
| 鉴权 | 守卫统一（session/admin/super） | ✅ requireUser/optionalUser/requireAdmin/requireSuperAdmin |
| 限流 | 内存滑动窗口推广到敏感端点 | ✅ sign-in/sign-up + 既有公共端点 |
| 优雅停机 | SIGTERM 停在途≤10s + 关池 | ✅ |
| 健康端点 | /api/health/ready（additive） | ✅ DB ping，503 降级 |
| wire 冻结 | 路径/方法/字段/状态码零破坏 | ✅ 48 端点快照 diff 仅 +accountCount（批准的 additive） |
| 测试 | 单元 + 集成 characterization | ✅ 28 单测 + 80 集成（9 文件） |
| OpenAPI | 3.1 覆盖全部端点 | ✅ 52 paths / 59 ops（契约 58 + health/ready） |

## 2. 交付清单

**Phase 1a 审计** — `docs/refactor/notes/w2-audit.md`：58 端点逐一对照契约；P-01…P-18 问题清单；D-01…D-04 契约差异（全部经监工裁决关闭）。

**Phase 1b 基座**（`apps/backend/src/`）：
- `errors.ts`：AppError 层级 + `toErrorHttpResponse` 全局映射（AppError/ZodError/PaperTradeError/ModelSelectionError/AmountRangeError/23505）+ `pgErrorCode`（unwrap drizzle `.cause`）。
- `logger.ts`：结构化 JSON（ts/level/msg/requestId/method/path/status/durationMs/userId?），敏感字段脱敏、截断。
- `middleware.ts`：request-id（安全入站回显/UUID）、body 上限（413）、安全头、完成日志。
- `guards.ts`：requireUser(401)/optionalUser(200+null)/requireAdmin(403)/requireSuperAdmin(403)/ensureTrustedOriginOrThrow。
- `validate.ts`：parseBody/parseQuery/parseParams/parseWith/parseFormBody。
- `rate-limit.ts`：滑动窗口（每策略独立 per-key + 全局窗口），429+Retry-After。
- `server.ts`：全路由过中间件管线；`/api/health/ready`；JSON notFound/onError；SIGTERM/SIGINT 优雅停机；unhandled 兜底。
- 修复启动阻断：`services/stripe.ts` 惰性 `getStripe()`（无密钥可启动）；checkout/webhook 未配置→503 明确降级。

**集成测试基建** — `tests/integration/`：harness（共享 CI PG 25432 临时库 + 迁移 + 种子 + 真实后端子进程 + cookie 客户端 + 优雅 teardown）、wire 快照工具（capture/compare）、48 端点 pre-migration 基线。

**Phase 2 七域分层迁移**（routes 薄化 → services）：
- `services/authentication.ts`、`account.ts`、`analysis-jobs.ts`、`market.ts`、`paper.ts`、`admin-data.ts`、`admin-model-configs.ts`、`admin-users.ts`、`admin-jobs.ts`、`admin-pricing.ts`、`admin-system.ts`、`admin-shared.ts`、`dates.ts`。
- 事务边界保留：createAnalysisJob / enqueuePortfolioAnalysis（扣积分/锁账户/固定模型版本）、createPortfolio、syncInstrument。

**Phase 3**：
- model-fixture 种子测试（analysis create-success 扣积分 happy path：100→99→98、402 不扣、400 模型不可用）。
- additive 字段：`/api/admin/overview` + `accountCount`；`/api/market/instruments?include=quote` + `latestQuote`（core `marketRecords` 批量，无 N+1；默认 wire 不变）。
- `apps/backend/openapi.yaml`（OpenAPI 3.1，52 paths/59 ops，契约 58 端点全覆盖 + health/ready；文档化冻结约定 + D-01~D-04 + 表单式语义 + 限流 + request-id）。
- `docs/refactor/notes/w2-api.md`（人类可读 API 参考，待归档为 docs/api.md）。
- lint 自查（修复 3 处未用符号；残差记录）。

**修复的既有 bug**：Stripe 启动崩溃；23505→409 死分支（drizzle `.cause` 包装）；dbErrorCode 日志恒 'unknown'；P-09（paper catch-all 泄漏）；P-12（失败仍记活动）；P-04（myActivity 错置）。

## 3. 门禁总览（最终全量复跑）

| 门禁 | 命令 | 结果 |
| --- | --- | --- |
| 类型检查 | `pnpm --dir apps/backend exec tsc --noEmit` | ✅ exit 0 |
| 单元测试 | `pnpm --dir apps/backend test` | ✅ 28/28 |
| 集成 characterization | `tsx --test tests/integration/*.test.ts`（9 文件） | ✅ 80/80 |
| wire 保真 | snapshot compare vs pre-migration 基线 | ✅ 仅 +accountCount（批准 additive）；latestQuote opt-in 默认不变 |
| 安全回归 | `tests/run-ci-suites.sh security` | ✅ 5/5 |
| 数据库集成 | `tests/run-ci-suites.sh integration`（CI_POSTGRES_URL=25432） | ✅ 11/11 |

集成 80 = core 6 + auth 11 + account 8 + analysis 13 + analysis-create 4 + market 8 + paper 11 + admin 7 + admin-mutations 12。

## 4. 遗留项

1. **w2-api.md → docs/api.md 归档**：docs/ 属 W4，本工人写入 notes 区，待监工/W4 归档。
2. **openapi.yaml CI 校验**：建议 W4 在 CI 加一步 spec 校验（如 swagger-cli/redocly lint）；当前仅 PyYAML 解析 + 契约端点交叉核对通过。
3. **lint 残差**（留集成期随 W4 eslint ratchet 统一清）：
   - `server.ts` Handler `Promise<any>`（异构 handler 签名；收窄需同步改约 10 处 handler ctx 注解）。
   - `packages/core/src/analysis/model-availability.ts` 两处未用导入（**W3 所有权，禁改**）。
   - 确切「10 条 backend 警告」基线需 W4 eslint 配置落地后比对（本 worktree 无 eslint）。
4. **P-11**：admin pricing 三条 upsert 无事务（保守保留原样，代码注释标记；非 wire 变更）。
5. **§1.2 CSRF 推广到 admin mutation 端点**：现状 admin.ts 无 origin 校验；推广属行为变更，未在本轮做，待监工明确指示。
6. **backend tsx devDependency**：当前借用 `apps/workers/node_modules/.bin/tsx` + `TSX_TSCONFIG_PATH`；集成阶段 W4 在根 lockfile 给 backend 加 tsx（监工已批准，本工人未碰根文件）。
7. **集成冲突面**：各分支根 PROGRESS.md（add/add）——监工归档至 `docs/refactor/notes/wN-final-progress.md` 后机械解决。

## 5. 冻结声明

`refactor/w2-backend` 分支 **待集成 + 冻结**：除监工指令外不再提交。全部代码已提交（最新 `b8395cb` + 本报告/PROGRESS 冻结提交）。监工集成预合并（W3 已冻结先合）可随时合入 W2；若最终扫描发现问题，修复后再冻结（以绿为准）。