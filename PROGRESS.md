# PROGRESS — W2 后端 API

> ## 🟢 状态：待集成 + 冻结（2026-12-31，监工第 13 轮）
> 分支 `refactor/w2-backend` **除监工指令外不再提交**。Phase 1+2+3 全部完成，最终门禁全绿（见日志第 15 段）。完成报告：`docs/refactor/notes/w2-completion-report.md`。监工集成预合并（W3 先合）可随时合入 W2。

分支：`refactor/w2-backend`。所有权：`apps/backend/**`、`docs/refactor/notes/w2-*.md`、本文件。
契约：`docs/refactor/2026-12-plan.md`、`docs/refactor/CONTRACTS.md`（只读）。

## 监工指导落实记录

- **第 10 轮（2026-12-31）**：集成预演通报——四分支 dry-run 合并代码零冲突，唯一冲突面为各分支根 PROGRESS.md（add/add，监工集成时归档至 docs/refactor/notes/wN-final-progress.md 机械解决）；W2 合并面验证畅通。paper 域验收通过（监工独立复跑 55/55 ✓，含 paper.test.ts + analysis-create.test.ts——后者即第 8 轮要求的扣积分 happy path model-fixture 覆盖，**提前完成获认可**）；P-09 closed 收悉；e647033 边界干净。**admin 域（最后最重）执行策略**：(1) 分子批——先只读数据端点（admin-data.ts 拆 services），再写操作端点（admin.ts + admin-actions.ts 按 model-configs/users/jobs/pricing/system 分组拆 services/admin-*），每子批 wire compare CLEAN + 域测试绿即提交；(2) 必修 dbErrorCode 日志修复（pgErrorCode）+ 角色守卫统一 guards（role 变更保持 super 级）；(3) admin 测试沿用 serviceStatuses 等机器派生字段的占位符归一化；(4) admin 后 Phase 3：additive 字段 + OpenAPI + docs/api.md + lint 10 条清零 + 最终门禁全量复跑 → 完成报告 → 宣布待集成+冻结。
- **第 8 轮（2026-12-31）**：market 验收通过（监工独立复跑 44/44 ✓，1e17dae 收悉）。paper 域要求：(1) characterization 先行——已建 paper.test.ts 并 **stash 验证对原始路由同样 11/11**（确证测试刻画原始行为而非重构结果）；(2) P-09 保守修复在 paper 域落地——**已落地并关闭**（已知业务错误 400+原文案、未知→500 泛化不泄漏、禁用用户竞态维持 400 `Unauthorized`）。admin 域为最后最重（admin-actions 510 行拆分 + dbErrorCode 日志修复），监工建议其前先做 Phase 3 model-fixture 种子测试（analysis 扣积分 happy path）避免收尾堆积——已采纳，admin 前先做 model-fixture 测试。
- **第 7 轮（2026-12-31）**：analysis/jobs 验收通过（监工独立复跑集成 38/38 ✓，事务边界与既有行为对照获认可）。裁决：(1) create-success 扣积分覆盖缺口→**批准 Phase 3 补 model-fixture 种子测试**（合成模型配置+mock 价格，不外呼）；(2) market 域继续按序，验收标准不变（wire CLEAN+域测试+security 全绿）；(3) Phase 3 清单明确：paper/admin 收尾 + model-fixture 测试 + lint 10 条清零 + OpenAPI + docs/api.md + additive 字段（已并入「待办」）。
- **第 2 轮（2026-12-31）**：
  - 监工复跑单测 28/28 ✓；test-security/integration 采信。
  - P-09 推迟到 paper 域迁移时保守落地：批准。
  - tsx 借用 workers 的 workaround：批准现状；集成阶段 W4 会在根 lockfile 给 backend 加 tsx devDependency（我不碰根文件）。
  - 域迁移验收标准（逐域执行）：路由薄（无 SQL/业务规则）、入参全 zod、错误走 AppError 层级、日志结构化、**迁移前后对同一端点做响应 diff 记入 PROGRESS**。每域迁移后跑 test-security.cjs + 单测 + 该域集成 characterization 测试。
  - lint：包内 10 条 backend 警告 Phase 3 清零（ratchet 防新增）。
  - additive 字段（accountCount、instruments 报价）保持 Phase 3。
- **第 1 轮（2026-12-31）**：
  - D-01~D-04 全部批准保留现状；CONTRACTS.md 已由监工在 main（be81a50）更新（sync=admin+super、checkout GET=public、403/200+error 入约）。本 worktree 契约副本为旧版，以监工消息为准；本工人代码均按「保留现状」实现，无需改动。审计文档 §2.8 差异表已全部关闭。
  - CI 设施：远端 stockdepth_ci 角色方案撤销（不执行，未创建任何角色/库）；改用本机共享 CI PG `127.0.0.1:25432`（stockdepth_ci/stockdepth_ci_admin，PG 16.16，已验证连通且满足 test-integration.cjs 全部断言）。运行方式：`apps/backend/tests/run-ci-suites.sh {security|integration|all}`（包装器：node22+py311 前置 PATH、临时移开根 .env 并 trap 恢复，满足 cleanCheckout 要求）。
  - **Stripe 启动阻断（最高优先）已修复**：`getStripe()` 惰性构造；backend 无 Stripe 配置可启动（实测）；`POST /api/stripe/checkout` 未配置→503 `Payments are not configured.`（登录用户实测）；`POST /api/stripe/webhook` 未配置/无 secret→503（实测）；`GET /api/stripe/checkout` 维持浏览器重定向降级（302→/pricing?checkout=error，实测不崩）；sign-in/sign-up 的 checkout 分支维持 400 `Checkout is unavailable.`（既有文案）。配置缺失路径单测：`tests/stripe-config.test.ts`（3 用例）。
  - P-12 已修复（account/update 成功才记活动日志）+ 说明见代码注释；行为级测试并入 Phase 3 集成套件。P-09 保留+记录：paper/portfolio catch-all 的保守修复（已知业务错误保持 400+原文案、未知错误→500 泛化、禁用用户竞态维持 400 `Unauthorized`）计划在 Phase 2 paper 域迁移时一并落地（需引入类型化业务错误，现在改影响面不清）。
  - 批准的 additive 需求（W1，Phase 3 交付，不阻塞主线）：① `/api/admin/overview` 加可选 `accountCount`；② `/api/market/instruments` 列表项加可选报价摘要（latestQuote 或 ?include=quote，注意列表性能）。已列入下方看板。
  - 迁移顺序采纳：基座 tsc 绿检查点（本提交）→ auth → account → analysis/jobs → market → paper → admin，每域迁移后跑 test-security.cjs。

## 看板

### 进行中
- **Phase 2 域迁移全部完成**（auth/account/analysis/jobs/market/paper/admin 七域）。admin 子批 2（写操作）已完成：admin.ts（97 行）+ admin-actions.ts（510 行）拆为 `services/admin-model-configs.ts`/`admin-users.ts`/`admin-jobs.ts`/`admin-pricing.ts`/`admin-system.ts`/`admin-shared.ts`；路由薄化（requireAdmin/requireSuperAdmin 守卫 + runAdmin 表单式包装）；**dbErrorCode 日志修复**（pgErrorCode unwrap .cause）；删除被取代的 admin-actions.ts + 旧 services/admin.ts（死代码）。admin 只读 7/7 + 写 12/12、wire diff CLEAN、集成 78/78。
- 下一步：Phase 3 收尾（additive 字段 + OpenAPI + docs/api.md + lint 10 条清零 + 最终门禁全量复跑 + 完成报告）。

### 域迁移进度（wire diff 对照 `tests/integration/__baseline__/pre-migration.json`）
- ✅ **auth**：业务入 `services/authentication.ts`，wire diff **CLEAN**，auth 11/11。
- ✅ **account**：业务入 `services/account.ts`；`/api/account/activity` 迁回 account 域（P-04）；account 测试 8/8；wire diff **CLEAN**；23505→409 修复（已裁决批准）。
- ✅ **analysis/jobs**：业务+事务入 `services/analysis-jobs.ts`；6 路由薄化；`dates.ts` 抽 today()。analysis 13/13；wire diff **CLEAN**；test-integration 11/11。监工独立复跑 38/38 ✓。
- ✅ **market**：业务+SQL 入 `services/market.ts`；4 路由薄化。market 6/6；wire diff **CLEAN（48）**；集成 44/44。监工独立复跑 44/44 ✓。
- ✅ **paper**：业务+事务入 `services/paper.ts`（createPortfolio 事务、enqueuePortfolioAnalysis 批量事务、watchlist、trade/decision 执行包装）；7 路由薄化。**P-09 保守修复已落地并关闭**（已知业务错误 400+原文案、未知→500 泛化、禁用用户竞态维持 400 `Unauthorized`）。paper 11/11（**stash 验证：对原始路由同样 11/11，确证 characterization 真实**）；wire diff **CLEAN（48）**；集成 55/55；单测 28/28；security 5/5。
- ✅ **admin**（分子批）：子批 1 只读（admin-data.ts 359 行→`services/admin-data.ts`，3 路由薄化）；子批 2 写操作（admin.ts+admin-actions.ts 510 行→`services/admin-{model-configs,users,jobs,pricing,system,shared}.ts`，路由薄化+runAdmin 表单式包装；dbErrorCode 日志修复 pgErrorCode；删死代码 admin-actions.ts+旧 services/admin.ts）。admin 只读 7/7+写 12/12、wire diff **CLEAN**、集成 78/78、单测 28/28、security 5/5。
- **Phase 2 七域全部完成。**

### 阻塞
- （无）

### 已完成
- 2026-12-31 Phase 1a：全量审计 → `docs/refactor/notes/w2-audit.md`（58 端点核对、P-01…P-18、D-01…D-04 已全部关闭）。
- 2026-12-31 Phase 1b 基座（本提交）：
  - 新模块：`errors.ts`（AppError 层级+全局映射）、`logger.ts`（结构化 JSON，敏感字段脱敏）、`middleware.ts`（request-id/body 限制/完成日志）、`guards.ts`（requireUser/optionalUser/requireAdmin/requireSuperAdmin/origin 守卫）、`validate.ts`（zod body/query/param helper）、`rate-limit.ts`（滑动窗口，每策略独立 per-key+全局窗口）、`ip.ts`、`context.ts` 扩展。
  - `server.ts`：全路由过中间件管线；全局错误→`{error}` JSON；`/api/health/ready`（DB ping，2s 超时，503）；notFound/onError JSON 化；SIGTERM/SIGINT 优雅停机（在途≤10s→关池）；unhandledRejection/uncaughtException 兜底；bind 失败 exit(1)。
  - 限流推广：sign-in 60/min/IP+600 全局；sign-up 30/min/IP+300 全局（实测 429+Retry-After+frozen body）。
  - Stripe 惰性化+降级 503（见上）；P-12 修复；console.* 全部替换为结构化日志。
  - 测试基建：`apps/backend/tests/`（node:test+tsx），`tsconfig include` 纳入 tests（门禁 tsc 同时类型检查测试），`package.json` 加 `test` 脚本，`run-ci-suites.sh` CI 包装器。
  - 验证：`tsc --noEmit` 绿（含 tests）；单测 28/28 绿；实测 health/ready/request-id 透传/413/429/304 路径/优雅停机/登录全流程（admin sign-in→session→account/jobs/paper/admin overview 200）。
  - `scripts/ci/test-security.cjs` 全绿（5/5 套件，node22+.env 移开模式）。
- 2026-12-31 环境：CI 工具链 `~/.cache/stockdepth-ci-tools/{node22,py311}`（v22.24.0 / 3.11.18）；共享 CI PG 25432 连通验证。

### 待办（Phase 3，监工第 7/10/11 轮明确清单）
1. ~~model-fixture 种子测试~~ ✅ **已完成**（analysis-create.test.ts 4/4）。
2. ~~additive 字段~~ ✅ **已完成**：`/api/admin/overview` + `accountCount`（billing_accounts 计数）；`/api/market/instruments` + **opt-in** `?include=quote` → 每 item `latestQuote`（core `marketRecords` 批量查询，无 N+1；默认 wire 不变）。集成断言各补（market 8/8 含 2 新、admin overview accountCount）。wire diff 仅 +accountCount（approved additive），latestQuote opt-in 不改默认捕获。集成 80/80。
3. admin 域迁移 ✅ **已完成**（子批 1+2，见域迁移进度）。
4. ~~OpenAPI 3.1 spec + docs/api.md~~ ✅ **已完成**：`apps/backend/openapi.yaml`（OpenAPI 3.1，52 paths/59 ops = 契约 58 端点全覆盖 + additive health/ready；YAML 校验通过、无 dangling $ref；文档化 D-01~D-04、`{error}` 形状、429/Retry-After、x-request-id、表单式语义、additive 字段）。人类可读参考 → `docs/refactor/notes/w2-api.md`（docs/ 属 W4，待监工归档为 docs/api.md）。
5. ~~backend 包 lint 10 条清零~~ ✅ **自查完成**（worktree 无 eslint 配置/W4-lint-proposal——属 W4 未落地）。按规则类自查：`console.*` 0（Phase 1b 已全部换结构化日志）、`@ts-ignore`/`eslint-disable` 0、未使用符号——**修复我范围内 3 处**（market 两路由未用 `user` 变量、admin-data.ts 未用 `isNull` 导入；`tsc --noUnusedLocals --noUnusedParameters` 验证我的文件已清）。**残差（留集成期随 W4 eslint ratchet 统一清）**：① `server.ts` Handler 的 `Promise<any>`（异构 handler 签名所致，收窄需改约 10 处 handler ctx 注解，已注释说明）；② `packages/core/src/analysis/model-availability.ts` 两处未用导入（**W3 所有权，越界禁改**）。确切「10 条」基线需 W4 eslint 落地后比对。
6. ~~最终门禁全量复跑 + 完成报告 + 冻结~~ ✅ **已完成**：tsc 0 / 单测 28/28 / 集成 80/80 / wire diff 仅 +accountCount / security 5/5 / integration 11/11；`docs/refactor/notes/w2-completion-report.md`；PROGRESS 头部已声明**待集成+冻结**。

### 待监工裁决
1. ~~**23505 重复邮箱 409 修复**~~ **已裁决批准（第 6 轮）**：契约 §1.1 本就规定 409 冲突语义，500 是 drizzle `.cause` 包装导致的死分支 bug；修复属契约合规而非 wire 破坏。`pgErrorCode()` 已落地（updateProfile + 全局 handler）。`admin-actions.ts` dbErrorCode 日志修复留待 admin 域（已批准）。serviceStatuses 快照归一化已批准——范围严格限于机器派生非确定字段（ps 扫描/TCP 探活），不扩大到业务字段。

## 日志

### 2026-12-31（第 15 段 — 最终门禁全量复跑 + 冻结）
- **任务**：Phase 3 项 4/5——最终门禁全量复跑 + 完成报告 + 冻结。
- **最终门禁证据（全绿）**：
  - `pnpm --dir apps/backend exec tsc --noEmit` → **exit 0**。
  - `pnpm --dir apps/backend test` → **28/28 pass**。
  - 集成 characterization（9 文件）→ **80/80 pass**（core6+auth11+account8+analysis13+analysis-create4+market8+paper11+admin7+admin-mutations12）。
  - wire snapshot compare vs pre-migration 基线 → **仅 1 处差异 = admin-overview +accountCount**（批准 additive）；latestQuote opt-in（默认捕获不变）；其余 47 端点 byte-identical。
  - `tests/run-ci-suites.sh security` → **`{"suite":"security","count":5,"status":"passed"}`**。
  - `tests/run-ci-suites.sh integration`（CI_POSTGRES_URL=25432 共享设施）→ **`{"suite":"integration","count":11,"status":"passed"}`**，临时库清理确认。
- **产出**：`docs/refactor/notes/w2-completion-report.md`（范围与结果表、交付清单、门禁总览、遗留项 7 条、冻结声明）。
- **冻结**：PROGRESS 头部声明待集成+冻结；本提交为 W2 最终提交（除监工指令外不再提交）。
- **基础设施备注**：生产参考库主机迁移 44.192.108.178→120.76.53.3（强制 SSL）——W2 工作库不变（本机 25432 stockdepth_w2 + 共享 CI PG 25432），未受影响。

### 2026-12-31（第 14 段）
- **任务**：Phase 3 项 3——backend 包 lint 自查（worktree 无 eslint，按规则类自查）。
- **产出/发现**：
  - `console.*` 残留 0（Phase 1b 已全量替换为结构化 logger）；`@ts-ignore`/`@ts-expect-error`/`eslint-disable` 残留 0。
  - 未使用符号（`tsc --noUnusedLocals --noUnusedParameters` 自查）：**修复我范围内 3 处**——`routes/market/instruments/route.ts` 与 `[id]/route.ts` 的未用 `user` 变量（改 `await requireUser();`，守卫+日志副作用保留）、`services/admin-data.ts` 未用 `isNull` 导入（移除）。我的 `apps/backend/src/**` 现已零未用符号。
  - **残差（记录，留集成期）**：① `server.ts` Handler `Promise<any>`（收窄需同步改约 10 处 handler ctx 注解，已试——`Record<string,string>` 不可赋给 `{id:string}`，故保留 + 注释说明）；② `packages/core/src/analysis/model-availability.ts` 两处未用导入（`isNull`/`analysisJobs`，**W3 所有权，禁改**）。
- **验证**：`tsc --noEmit` 绿；market 8/8（requireUser 改动无回归）；noUnusedLocals 自查我的文件清零。
- **备注**：确切「10 条 backend 警告」基线需 W4 eslint 配置落地后比对；本轮按规则类（any/console/未用符号/抑制注释）自查并清理我范围内项。

### 2026-12-31（第 13 段）
- **任务**：Phase 3 项 2——OpenAPI 3.1 spec + API 文档。
- **产出**：`apps/backend/openapi.yaml`（OpenAPI 3.1.0；52 paths / 59 operations = 契约 §1 全部 58 端点 + additive `/api/health/ready`；components 复用 Error/SessionUser schema + 401/403/404/429/FormError/ServerError responses + x-request-id/Retry-After headers；info.description 记录冻结 wire 约定 + D-01~D-04 裁决语义）。`docs/refactor/notes/w2-api.md`（人类可读 API 参考：约定、裁决语义表、按域端点映射、additive 字段、错误/可观测内部机制；docs/ 属 W4，待监工归档为 docs/api.md）。
- **校验**：PyYAML safe_load 通过；程序化核对契约 58 端点 ↔ spec 59 ops——`in contract but MISSING from spec: []`、`additive: [(GET, /api/health/ready)]`；无 dangling `$ref`；所有 op 有 responses。
- **修复过程**：初版有两处 YAML 缺陷（anyOf 行 `$ref` 值缺右引号；若干 description 以反引号/单引号开头破坏 plain scalar）——以脚本将 97 个未加引号 description/summary/title 值统一双引号包裹 + 手工修正 1 处未闭合单引号（line 487），最终校验通过。
- **备注**：openapi.yaml 在 apps/backend/（我所有权内）；docs/api.md 因 docs/ 属 W4，写入我的 notes 区待归档。

### 2026-12-31（第 12 段）
- **任务**：Phase 3 项 1——additive 字段（W1 等待，最高优先）。
- **产出**：
  - `/api/admin/overview` + `accountCount`（billing_accounts 计数，additive；services/admin-data.ts getOverview 增一路 count 查询）。
  - `/api/market/instruments` + **opt-in** `?include=quote` → 每 item `latestQuote`（services/market.ts listInstruments 增 includeQuote 选项，core `marketRecords(ids)` **单次批量**取 instruments+latest quotes（selectDistinctOn per instrument），`quoteDTO` 构建；无 N+1）。默认（无 include）wire 不变。routes/market/instruments 解析 include 参数（非 'quote' 值忽略，沿用宽松 query 语义）。
  - harness 增 `seedPriceSnapshot`（满足 price_snapshots 约束：regular_unadjusted/regular/price>0）。
  - 集成断言：market.test.ts +2（include=quote 附 latestQuote / 无报价→null / 默认无 latestQuote）；admin.test.ts overview +accountCount 断言。
- **验证**：`tsc --noEmit` 绿；market 8/8 + admin 7/7；集成全量 **80/80**；单测 28/28；wire diff 对照 pre-migration 基线**仅 +admin-overview.accountCount**（approved additive；latestQuote opt-in 不改默认捕获，market-instruments 仍 CLEAN）。
- **备注**：accountCount 为 overview 常驻 additive 字段，故基线 diff 出现该新增（预期、已批准）；pre-migration.json 保持为 Phase 2 历史参照不改写。

### 2026-12-31（第 11 段）
- **任务**：Phase 2 admin 域子批 2——写操作端点迁移（最重子批）。
- **产出**：admin-actions.ts（510 行）+ routes/admin.ts（97 行）拆分为 `services/admin-model-configs.ts`（create/update/delete/restoreModelAvailability + modelConfigSchema/prices 校验/clearOtherDefaults）、`admin-users.ts`（setUserStatus/setUserRole/adjustUserCredits）、`admin-jobs.ts`（retry/cancelAnalysisJob）、`admin-pricing.ts`（updateAnalysisPricing）、`admin-system.ts`（updateAnalysisConcurrencySettings）、`admin-shared.ts`（userIdSchema）；routes/admin.ts 薄化（requireAdmin/requireSuperAdmin 守卫 + `runAdmin` 表单式包装：service 返回 {success|error}→200，意外抛出→冻结 500 'The request could not be completed.'）。删除被取代的 admin-actions.ts + 旧 services/admin.ts（死代码，tsc 确认零引用）。
- **必修项落地**：dbErrorCode 日志修复——createModelConfig 持久化失败日志改用 `pgErrorCode(error)`（unwrap drizzle `.cause`，此前恒为 'unknown'）。角色守卫统一走 guards；setUserRole 保持 super 级（requireSuperAdmin）。
- **保留的既有行为**：表单式 200+{success|error} wire（前端 server action 依赖）；createModelConfig 校验失败 safeParse→200+{error}（带字段标签文案），其余 mutation 校验失败 .parse→ZodError→500（不一致系既有，冻结保留）；admin 匿名/非admin→403、role 变更非 super→403；cancelAnalysisJob 的 process.kill 前置探测；adjustUserCredits 的 core 委托 + catch→{error}。
- **characterization**：admin-mutations.test.ts 12/12（匿名 403×8、member 403×8、非super admin role 403、createModelConfig 校验 200+error、setUserStatus 缺参 500、pricing/concurrency success、setUserStatus 自改 error+他人 success、setUserRole success、adjustUserCredits success+余额变动、retry failed/non-failed、cancel queued/complete、deleteModelConfig retire）；模型配置 create/update happy path 因 testModelConnection 需 Python 探针不在 HTTP 测试内（仅测其前置校验）。
- **验证**：`tsc --noEmit` 绿；admin 写 12/12；集成全量 78/78；wire diff **CLEAN（48）**；单测 28/28；`test-security.cjs` 5/5；`test-integration.cjs` **11/11**（admin-concurrency/model-availability 等核心套件无回归）。
- **遗留（未在本子批改动，保守）**：P-11（pricing 三条 upsert 无事务）保持原样并注释标记；§1.2 CSRF（ensureTrustedOrigin）尚未推广到 admin mutation 端点——现状 admin.ts 无 origin 校验，推广属行为变更，待监工明确指示。

### 2026-12-31（第 10 段）
- **任务**：Phase 2 admin 域子批 1——只读数据端点迁移。
- **产出**：新增 `services/admin-data.ts`（getOverview/listUsers/listAccounts/listJobs/getJobDetail/listModels/getSystem/listPricing/getJobsActivity/getJobCallDetails/getJobReport + tcpStatus 私有助手；SQL 逐字自 routes/admin-data.ts 移入，清理 `void os` 死代码）；重写 `routes/admin-data.ts`（8 只读端点薄化：requireAdmin 守卫 + zod query 解析 + 响应 shaping）、`routes/admin/jobs/activity/route.ts`、`routes/admin/jobs/[id]/details/route.ts`（后两者保留 RequestTiming——冻结 200 带 Cache-Control）。
- **保留的既有行为**：admin 匿名/非admin→403（D-03）；jobsList status 白名单回退 'all'、before 游标非法→undefined（均非 400，业务回退留 service）；jobDetail/details 的 id→404（冻结 404 语义，非 zod 400，故保留手工检查）；details ?report 无属主过滤（admin 越权读任意报告，既有）；system 的 TCP 探活 + managedWorkerStatus + 动态 import concurrency-settings。
- **验证**：`tsc --noEmit` 绿；admin 只读 7/7；集成全量 66/66；wire diff **CLEAN（48）**；单测 28/28；`test-security.cjs` 5/5。

### 2026-12-31（第 9 段）
- **任务**：Phase 3 model-fixture 种子测试（监工第 8 轮建议、第 10 轮认可）——analysis create-success 扣积分 happy path。
- **产出**：harness 增 `seedModelConfig`（合成 active quick+deep 模型配置+可执行版本）；`startTestBackend` 生成共享 keyring 并设于 process.env（seedModelConfig 用 encryptModelKey 加密合成 key，满足 `encrypted_api_key LIKE 'sdkey:%'` 约束）+ 传入后端子进程（create 流程 ensureModelVersion 解密）；新增 `analysis-create.test.ts`（4 用例）。
- **覆盖**：建任务 201+扣积分（100→99）+列表可见+credits 同步；二次建任务再扣（99→98，固定同一模型版本）；积分不足 402 且不扣（poor 用户 0 积分）；模型不可用 400。全程合成 key、无外呼。
- **验证**：`tsc --noEmit` 绿；analysis-create 4/4；集成全量 **59/59**（core6+auth11+account8+analysis13+market6+paper11+analysis-create4）；wire diff **CLEAN（48）**；单测 28/28；`test-security.cjs` 5/5。

### 2026-12-31（第 8 段）
- **任务**：Phase 2 paper 域迁移（第 5 个域）+ P-09 保守修复落地。
- **产出**：新增 `services/paper.ts`（readOverview/readDetails 包装 core；createPortfolio 事务[share user→FOR UPDATE existing→usage check→reset/insert]；updatePortfolioSettings；addWatchlistItem[upsert]/removeWatchlistItem；enqueuePortfolioAnalysis 批量事务[lockBilling→pinModel→per-item ensureInstrument+insert job+mutateCredits+insert run]；executeTrade 直通；executeDecision 错误映射）；重写 7 个 paper 路由为薄层。harness 无新增（复用 seedInstrument 等）。
- **P-09 关闭**：createPortfolio 不再 catch-all→400+原始消息（泄漏）。已知业务错误（金额校验、'Unauthorized' 禁用竞态、'An active paper portfolio with trading history already exists.'）→ AppError.badRequest 400+原文案；未知 DB 错误→传播至全局 handler→500 泛化（不泄漏）。analyze 的 ModelSelectionError→400 / AmountRangeError→422 在 service 内映射。
- **保留的既有行为**：paper GET 的 timing.headers()（401/422/200 均带 Cache-Control: private, no-store——故该路由保留显式 getUser+timing，特殊场景）；trades 整体 try/catch（malformed body→400 'Trade failed.' 而非 500）；portfolio/analyze/watchlist 的 `safeParse(await request.json())`（malformed→500）；execute 的 id 校验→400 'Invalid decision.'。
- **characterization 验证**：paper.test.ts 11/11 对**重构后**代码绿；**git stash 还原原始路由后同样 11/11 绿**（确证测试刻画原始 wire 行为，重构未改变被测行为）。
- **验证**：`tsc --noEmit` 绿；paper 11/11（双验证）；集成全量 55/55（core6+auth11+account8+analysis13+market6+paper11）；wire diff **CLEAN（48）**；单测 28/28；`test-security.cjs` 5/5。
- **备注**：trade/decision 执行 happy path（扣现金/持仓变动）在 @core，由核心集成套件覆盖；本域 HTTP 层 pin 住验证/错误映射/401/404/表单式 quirk。

### 2026-12-31（第 7 段）
- **任务**：Phase 2 market 域迁移（第 4 个域）。
- **产出**：新增 `services/market.ts`（listInstruments/getInstrumentDetail 委托 core；getInstrumentDecisions 图表查询[单一未复权源序列]、syncInstrument 事务[FOR UPDATE→update syncEnabled]）；重写 4 个 market 路由为薄层（zod 校验 list/detail query + decisions 两级校验[enum→'Invalid date basis'、id/日期/范围→'Invalid range (maximum 10 years)']、sync 保留 401-匿名/403-非admin 两级语义 + zod body）。harness 增 `seedInstrument`。
- **保留的既有行为**：'Invalid query'/'Invalid date basis'/'Invalid range' 冻结文案；detail id 校验→400（非 404）；sync 的 401-匿名（区别于 /api/admin/* 的 403-匿名）；decisions 的 Cache-Control、adjusted:false、source 选取。
- **验证**：`tsc --noEmit` 绿；market 6/6；集成全量 44/44（core6+auth11+account8+analysis13+market6）；wire diff **CLEAN（48）**；单测 28/28；`test-security.cjs` 5/5。
- **捕获 bug**：重构中 detail 路由误用 `parseParams(字符串schema, {id})`（schema 是 string 却传对象）→ 999999 误判 400；market 集成测试先行捕获，改用 `parseWith(schema, id)` 修复。印证「先 characterization 后重构」价值。

### 2026-12-31（第 6 段）
- **任务**：Phase 2 analysis/jobs 域迁移（第 3 个域，最复杂）。
- **产出**：新增 `services/analysis-jobs.ts`（createAnalysisJob 事务[lockBillingAccounts→pinModelVersions→ensureInstrument→insert→mutateCredits]、listJobs、findJobDetail[json_agg reports/calls + resumptionHistory]、findJobReport、deleteJob、restoreJob、listDeletedJobs、setVisibility、retryJob）；`dates.ts#todayInTradeZone`（抽公共 Asia/Hong_Kong today）；重写 6 个路由文件为薄 HTTP 层。
- **保留的既有行为**：create 的 malformed-JSON→500（safeParse(await request.json()) 不 catch）、402 积分不足、ModelSelectionError→400（service 内捕获）；detail 的 RequestTiming/ETag/304/属主隔离；visibility 内联 origin 检查→等价 ensureTrustedOriginOrThrow；retry 的 1024 字节上限/strict body/503 兜底；delete/restore 的 404 语义；deleted 列表。
- **验证**：`tsc --noEmit` 绿；analysis 13/13；集成全量 38/38（core6+auth11+account8+analysis13）；wire diff **CLEAN（48）**；单测 28/28；`test-security.cjs` 5/5；`test-integration.cjs` **11/11**（resume-with-models/analysis-retry/model-availability/admin-concurrency 等核心套件，证明扣积分/模型固定/续跑逻辑无回归）。
- **备注**：create-success（带模型配置）路径未在本域集成测试覆盖（需模型配置 provisioning）；由 test-integration 核心套件 + wire 快照 create-invalid/nomodel + 逐字迁移保证。后续如需可加 model-fixture 种子测试。

### 2026-12-31（第 5 段）
- **任务**：Phase 2 account 域迁移（第 2 个域）。
- **产出**：新增 `services/account.ts`（updateProfile/changePassword/deleteAccount/listActivity/publicAccount）；重写 `routes/account.ts` 为薄路由；`/api/account/activity` 从 `routes/admin-data.ts` 迁回 account 域（server.ts 路由改指向 `accountRoutes.myActivity`，admin-data.ts 移除 myActivity 及不再使用的 activityLogs/getUser 导入）；`validate.ts` 增 `parseFormBody`（表单式 200+error 非抛变体）。
- **既有 bug 修复（报备）**：drizzle 包装 Postgres 错误（真实 code 在 `.cause`），`23505→409` 死分支 → 重复邮箱实际 500。新增 `errors.ts#pgErrorCode()`（unwrap `.cause`）并用于 `updateProfile` + 全局 `toErrorHttpResponse`。重复邮箱更新恢复为契约 §1.1 的 409。详见「待监工裁决 #1」。
- **测试工具**：snapshot compare 将 `admin/system.serviceStatuses` 归一化为占位符——该字段经机器级 `ps` 扫描 + TCP 探活派生，受同机 W1 worktree 运行的 analysis-worker 影响，非确定性 wire（已确认非本次改动引入；W1 worker 未动）。
- **验证**：`tsc --noEmit` 绿；account 域测试 8/8（匿名 401 / activity / update 成功+持久化 / 重复邮箱 409 / update 表单 200+error / 改密错误+成功+新密可登录 / 删除错误密码+成功 tombstone+session 清除）；core+auth+account 集成 25/25；wire diff **CLEAN（48）**；单测 28/28；`test-security.cjs` 5/5。

### 2026-12-31（第 4 段）
- **任务**：Phase 2 auth 域迁移（第 1 个域）。
- **产出**：新增 `services/authentication.ts`（authenticate/findActiveUserByEmail/verifyPassword/signUpAccount 事务/publicUser）；重写 `routes/auth.ts` 为薄路由（origin 守卫、限流、zod 解析、调用 service、映射冻结响应形状；checkout 分支抽公共 helper）。SQL/业务全部移出路由。
- **wire 保真**：signIn 401 `{error,email}`、signUp 200+`{error,email}` 表单式、signupCode 严格 origin、session/user/account 200+null —— 逐一保留。
- **验证**：`tsc --noEmit` 绿；auth characterization 11/11；snapshot wire diff **CLEAN（48 端点，updatedAt 等易变字段已占位符化）**；单测 28/28；`test-security.cjs` 5/5。
- **备注**：signUp 校验失败保持 200+error（非 400），故该路由显式 safeParse 而非 parseBody（冻结 wire 优先于 helper 统一）；publicUser 经 routes/auth.ts 再导出，account.ts 导入暂不动（下一域处理）。

### 2026-12-31（第 3 段）
- **任务**：Phase 2 前置——集成 characterization 套件 + wire 基线。
- **产出**：`tests/integration/harness.ts`（临时库创建/迁移/种子/真实后端子进程/cookie 客户端/优雅 teardown）、`core.test.ts`（6）、`auth.test.ts`（11）、`snapshot.ts`（capture/compare wire 快照工具）、`__baseline__/pre-migration.json`（48 端点基线，已扫描无敏感物）。
- **验证**：`tsx --test tests/integration/core.test.ts tests/integration/auth.test.ts` → 17 pass / 0 fail（~2.7s，含两次后端冷启动）；snapshot capture → 48 端点（24×200/1×303/7×400/6×401/3×403/5×404/2×503）；compare 自校验 → CLEAN。
- **风险/备注**：集成测试依赖共享 CI PG（25432）；不可用时应跳过而非失败（harness 现有 connectWithRetry，后续加 skip 守卫）。种子邮箱固定合成值，每轮独立临时库无冲突。

### 2026-12-31（第 2 段）
- **任务**：Phase 1b 基座 + 监工第 1 轮指导落实。
- **产出**：`apps/backend/src/{errors,logger,middleware,guards,validate,rate-limit,ip}.ts`（新）、`server.ts`（重写管线）、`services/stripe.ts`（惰性化）、`routes/stripe/*`（503 降级）、`routes/account.ts`（P-12）、`routes/auth.ts`（限流+clientIp 收敛）、`routes/admin.ts`/`services/admin-actions.ts`（日志化）、`tests/*`（6 文件 28 用例+CI 包装器）、`tsconfig.json`/`package.json`。
- **验证**：
  - `pnpm --dir apps/backend exec tsc --noEmit` → exit 0（含 tests）。
  - `pnpm --dir apps/backend test` → 28 pass / 0 fail。
  - `tests/run-ci-suites.sh security` → `{"suite":"security","count":5,"status":"passed"}`。
  - `tests/run-ci-suites.sh integration` → `{"suite":"integration","count":11,"status":"passed"}`（10 套件+security-db；临时库创建/清理确认；CI_POSTGRES_URL=共享设施 25432）。
  - 实测：无 Stripe 配置启动成功；webhook/checkout POST 503；GET checkout 302 降级；sign-in 62 连发→60×400+2×429（Retry-After:60）；SIGTERM→shutdown_complete→端口释放；EADDRINUSE→exit(1)。
- **风险**：限流按 clientIp 键控依赖反代透传 x-real-ip/x-forwarded-for（与 core publicRateLimited 同模式）；未透传部署下 sign-in 共享桶 60/min 需调高。已记录审计 §5。
- **环境事实**：测试/运行 tsx 用 `apps/workers/node_modules/.bin/tsx` + `TSX_TSCONFIG_PATH`（backend 无 tsx 依赖，根 lockfile 属 W4 不动）；CI 套件须 node22+无 .env（包装器已处理）。

### 2026-12-31（第 1 段）
- **任务**：Phase 1a 审计。
- **产出**：`docs/refactor/notes/w2-audit.md`。
- **验证**：tsc 基线绿；DB 连通（PostgreSQL 16.16，32 表）；Stripe 启动阻断复现。
- **风险**：隧道断连需重试；CI 套件运行约束（已解决，见包装器）。