# PROGRESS — W3（域与任务：packages/core + apps/workers）

分支：`refactor/w3-core`。工人：W3。监工巡检请读本文件；「待监工裁决」清单见末节。

## 看板

### 进行中
- （无）——**W3 全阶段完成，进入待集成状态**（见 Phase 3 完成报告）。

### 阻塞
- （无）

### 已完成
- **Phase 1a 审计**：`docs/refactor/notes/w3-audit.md`（core 38 模块 + workers 14 文件清单、引用面、导出面、问题分级 P1–P3、claim/重试/模型固定机制正确性结论）。
- **Phase 1b schema 模块化**：`packages/core/src/db/schema.ts`（829 行）拆为 `db/schema/{users-billing,analysis,market,paper,platform,relations,cents}.ts`；barrel re-export，具名导出集合 74/74 不变；drizzle-kit 验证「No schema changes」（DDL 零变化）；web/backend/workers 三包 tsc 全绿；运行时冒烟（32 表/13 relations/跨域查询/关系 API）通过。
- **Phase 2a/2b/2c 完成：worker 共享运行时 + 三 worker 全部收敛**——runtime 原语六件（logger/backoff/heartbeat/shutdown/metrics/config）；market-worker、paper-trader-worker、analysis-worker 已收敛；每步四套件门禁全绿（stage1 16/16，最近一轮总耗时 ~14s）。详见日志。
- **本地 stage 套件执行器**：`apps/workers/tests/run-stage-suites.cjs`。用途：在 W3 重构循环里本地执行 `apps/workers/tests/` 下四个 stage 套件（stage1-stability/stage2-sync/ci-crash-recovery/stage3-admission）。与 `scripts/ci/test-integration.cjs`（W4 所有权、CI 权威门禁）的关系：同一套「唯一命名临时库 → drizzle migrate → tsx 执行 → finally drop」纪律与环境覆盖（STOCKDEPTH_API_URL=127.0.0.1:1、PAPER_TRADER_MODEL_TIMEOUT_MS=500、PAPER_TRADER_AUTO_EXECUTE=false、STOCKDEPTH_RUNTIME_BIN 符号链接 tsx/python）；差异仅在于本 runner 只跑 workers 套件、且管理连接优先用监工指定的本机共享 CI 设施 `CI_POSTGRES_URL`（默认 `postgres://stockdepth_ci@127.0.0.1:25432/stockdepth_ci_admin`，W4 在建；已实测 PG16.0.16、stockdepth_ci 可 CREATE/DROP DATABASE），不可达时回退 .env 隧道库并告警。
- **环境修复**：`.env` 的 `STOCKDEPTH_MODEL_KEYRING` 原为非法 JSON（`{id:key}` 无引号），已原地修复为严格 JSON（密钥材料未变，备份在 /tmp/opencode/w3-env-backup-*）。修复前 stage1/2/3 全部因 `encryptModelKey` 失败，仅 ci-crash-recovery 通过。

### 监工第 1 轮指导落实记录（2026-12-31）
1. PROGRESS.md 已建并提交（本文件，随 Phase 1 检查点提交）。
2. schema 拆分验收证据（四重）：
   - 静态导出名对比（git HEAD 旧 schema.ts vs 新 barrel 各域模块 export 集合）：74/74，missing=[]、extra=[]；
   - 运行时 `Object.keys` 对比（旧文件临时副本 vs barrel 同进程导入）：46/46 值导出（32 表 + 13 relations + ActivityType）完全一致；
   - `pnpm --dir apps/web db:generate` → 「No schema changes」（DDL 零变化）；
   - web/backend/workers 三包 `tsc --noEmit` 全绿。
   schema.ts 顶层只保留 barrel re-export + 说明注释（共享类型 cents 列在 schema/cents.ts，未入公共导出面）。
3. run-stage-suites.cjs 用途与 CI harness 关系：见上「已完成」；25432 共享设施已探测可用并设为默认管理连接。
4. worker 运行时提取的共性/差异分析：见 `docs/refactor/notes/w3-runtime-design.md`（Phase 2 开工前产出，行为语义不变清单在内）。
5. 跨域需求已在「待监工裁决」上报（scripts 文本扫描、.env keyring 预置缺陷）。

### 监工第 2 轮指导落实记录（2026-12-31）
1. 待裁决 1（scripts 文本扫描）：监工批准修复并转 W4 执行；W3 无动作，等集成验证。
2. 待裁决 2（.env keyring）：监工确认系生成脚本缺陷并已修复全部 worktree；本 worktree 修复经监工确认正确；事项关闭。
3. lint（workers 16 + core 10 警告）：记入 Phase 3 清零清单。注：本 worktree 无 eslint 配置（W4 尚未落地），无法本地复现警告清单；已自查 workers/src 的 `any` 使用（paper-trader-worker.ts 3 处：L208 两处 `(item: any)`、L215 `usage: any`），paper worker 收敛时一并消除。若监工/W4 能提供警告清单或 eslint 配置，请下发。
4. Phase 2 按 w3-runtime-design.md 继续；每个 worker 收敛后跑四套件。

### Phase 2 进展：market/paper 收敛完成，门禁全绿（2026-12-31）
- **runtime 原语**（apps/workers/src/runtime/）：logger（JSON 行）、backoff/sleep/sleepInterruptible（与 request.ts 时序同式）、heartbeat（lease/3 重入保护）、shutdown（SIGTERM 停领新任务 + grace 10s + 二次信号强退 + 租约过期恢复）、metrics（claimed/completed/failed/retried/skipped）、config（positiveIntegerFromEnv/boundedFromEnv/booleanFlagFromEnv/leaseMsFromEnv 与既有钳制语义逐值一致 + assertStartupEnv）。`loop.ts` 移除（死代码：三 worker sleep 节奏各异，统一循环必改节奏；设计笔记已记录该裁决）。
- **market-worker 收敛**：stopping 标志 → shutdown 协调器（批完成后退出，语义不变；二次信号强退为 additive 增强）；bounded → boundedFromEnv（同语义）；日志 → logger（worker:'market' 保留，事件 additive：market_batch 增加 cumulative 指标快照）。--once/--initialize-catalog/mock 身份断言零改动。冒烟：--once 正常、SIGTERM → shutdown_requested → exit 0（~1s）。
- **paper-trader-worker 收敛**：心跳 → startHeartbeat（renewPaper，静默围栏语义保留）；主循环加 shutdown（SIGTERM 停领新 run、在途 run 完成后退出、finally client.end()）；日志 → logger（paper_worker_started/paper_decision_created/paper_decision_failed 等）；metrics（claimed/completed/skipped/failed）；`processRun` 增加返回值 DecisionOutcome（additive，stage1 调用忽略返回值兼容）；消除全部 3 处 `any`（ProviderResponse/DecisionUsage 类型化）；paperCost 增加显式 null 守卫（行为等价：null 从来不可能 isSafeInteger）。claim/pin/成本/decision 状态机/超时/脱敏零改动。
- **门禁（四套件，收敛后）**：`node apps/workers/tests/run-stage-suites.cjs` → worker-stability **passed**（16/16 检查组，含此前延迟敏感的 two-paper-worker-processes-make-one-request）、worker-report-sync **passed**、worker-crash-recovery **passed**、worker-admission **passed**；总耗时 ~13s。
- **隧道延迟更正**：早前实测 RTT 253ms 系隧道劣化时段；现恢复 0–15ms。A/B 结论（L237 失败为延迟所致、非拆分回归）机制成立；隧道健康后 stage1 全绿，无需替代门禁。此前「stage1 时序窗口环境限制」条目降级为历史记录（保留 A/B 证据备查）。
- **runner 加固**：管理连接断线重连（withAdmin 单次重试）+ 全局 watchdog（40min 强制失败，防「连接死→事件循环空→静默 exit 0」）+ 套件过滤参数 + idle_timeout:0。此前一次门禁运行因隧道中断崩在 stage1 中途并暴露该静默退出缺陷，已修复。

### Phase 2c：analysis-worker 收敛完成，门禁全绿（2026-12-31）
- **收敛面**（行为语义不变清单逐项对照）：
  - 心跳：内联 `setInterval`（lease/3、重入保护、catch→lost）→ `startHeartbeat`+`leaseHeartbeatIntervalMs`（逐值等价；unref 不影响存活——主循环 sleep 计时器保持事件循环）。
  - 停机：主循环 `while(true)` → `while(!isShuttingDown())`；claim 内层循环加停机门；循环退出后 `exitWhenIdle(在途任务)`——SIGTERM 停领新任务、在途任务心跳续租至完成或 grace(10s) 到期退出、租约过期走既有恢复路径（与崩溃恢复同一通道）。ci-crash-recovery 的 SIGKILL（绕过处理器）与末尾 SIGTERM（空闲即退）均验证通过。
  - 日志：全部 console.* → logger（事件名保留：worker_metrics、scheduled_analysis_retry、mock_execution_start/end；新增 analysis_job_* 系列）。`scheduled_analysis_retry` 事件字段与原先完全一致（queued/skipped 仍在日志，另计入 metrics）。
  - 指标：worker_metrics 事件 additive 增加 `metrics` 快照（claimed/completed/failed/retried/skipped）；claimed 按领取计、completed/failed 按 finishJob 实际应用转移计（加 `.returning()` 围栏感知，防失主计数虚增）、retried/skipped 按排程扫描结果计。
  - 配置：positiveIntegerFromEnv/sleep 去重 → runtime/config、runtime/backoff（实现逐字符一致）；request.ts 的退避公式 → backoffDelay（同式；`retryMs || 0` NaN 守卫保留在调用侧）。
  - fail-fast：assertStartupEnv（POSTGRES_URL、租约 ≥3000ms 不变量）。
  - 死代码：移除未用导入 llmModelConfigs；workers/src 现无 console.*、无 any。
- **零改动确认**：claim SQL（advisory 739421:2、SKIP LOCKED、恢复双通道、started_at coalesce）、8h 重试排程（analysis-retry.ts 未触碰）、超时三分支、RunPoller/wire 协议、saveReports/syncUsage/finishJob 语义、内存门禁、30s 配置缓存、mock 模式。
- **门禁（四套件，收敛后）**：worker-stability **passed**（16/16）、worker-report-sync **passed**、worker-crash-recovery **passed**、worker-admission **passed**；`tsc --noEmit` 绿。

### Phase 3 完成报告 + 最终门禁证据汇总（2026-12-31）——**W3 全阶段完成，待集成**

**领域单测（8 套件 62 用例，全过；`apps/workers/tests/unit/`，node:test + tsx，纯逻辑不连库；运行命令：`cd apps/workers && TSX_TSCONFIG_PATH=tsconfig.json ./node_modules/.bin/tsx --test "tests/unit/**/*.test.ts"`）**
| 套件 | 覆盖 |
| --- | --- |
| pricing.test.ts（5） | depth→credits 映射、未知 depth 回退、部分管理员定价归一、tier 标签 |
| amount.test.ts（8） | MAX_CENTS 精确边界（±1 越界 AmountRangeError + 标签）、十进制精确解析、半分进位、科学计数、畸形输入、|power|>800 指数守卫 |
| date-validation.test.ts（4） | 真实日历日期、零年/不可能日期/畸形形态拒绝、zod trim 与可读消息 |
| decision-extraction.test.ts（12） | 中英评级行、标题下评级、markdown 剥除、underweight 系映射、proposal 兜底、冲突/不可映射降级、执行摘要提取与 1200 上限 |
| model-versions-snapshot.test.ts（8） | configFromVersion 映射、快照加密（sdkey 信封）、已有信封透传、request_concurrency 校验、无密钥 fail-closed、历史快照再加密、model-key 往返/legacy 双读/篡改防护（合成进程内 keyring） |
| credits-ledger.test.ts（10） | 事务桩：金额校验先于 DB、缺账户、余额不足、扣费/充值应用（序列/余额/更新）、operationKey 与 Stripe 会话幂等重放、经济条款冲突、2147483647 上限边界 |
| public-job.test.ts（3） | 快照/owner/lease 剥离、无关字段透传、序列化无密钥泄漏 |
| jobs-page-query.test.ts（5） | drizzle 0.45 SQL chunk 渲染（无驱动）：page+1 探测、四处属主过滤绑定、游标仅 before 时出现且恒参数化、投影禁项（正文/日志/owner/密钥） |
| market-pure.test.ts（7） | normalizeTicker 沪/港规则、sanitizeSharedReport 五类脱敏与散文保留、sharedReportKeys 白名单形态、isQuotaExhausted 显式计费证据匹配/噪声拒绝 |

**最终门禁证据（2026-12-31，环境重建后本地 25432 库）**
- 四套件：`node apps/workers/tests/run-stage-suites.cjs` exit 0 —— worker-stability **passed**（16/16 检查组）、worker-report-sync **passed**、worker-crash-recovery **passed**、worker-admission **passed**（总 ~13.5s）。
- 三包 tsc：`pnpm --dir apps/workers exec tsc --noEmit --incremental false` exit 0；`pnpm --dir apps/backend exec tsc --noEmit` exit 0；`pnpm --dir apps/web exec tsc --noEmit --incremental false` exit 0（均在 model-availability 死导入修复之后复跑）。
- 单测：62/62 pass。
- lint（16+10 警告清零尝试）：本 worktree 无 eslint 配置（W4 未落地），无法逐条复现清单；改为按常见警告类自查并清零——`any` 0（workers src 原 3 处已随 paper 收敛消除）、未用导入/局部变量 0（core 2 处死导入已修：model-availability 的 isNull/analysisJobs，commit 349e8c3；tsc --noUnusedLocals --noUnusedParameters 双包复跑干净）、空 catch 0、console.* 0、TODO/FIXME 0、非空断言 0。**若 W4 lint 落地后仍有残差，请下发清单，W3 即时清零。**
- schema 完整性：拆分后未再变更 schema；drizzle-kit「No schema changes」结论仍有效（无新迁移，符合 CONTRACTS §4「没有强需求就不加迁移」）。

**W3 交付面汇总**：schema 域模块化（导出面冻结验证 74/74+46/46+DDL 零变化）、worker 共享运行时六原语、三 worker 全收敛（行为语义不变清单逐项对照，见 Phase 2 各节）、graceful shutdown/结构化日志/指标计数/fail-fast 配置落地、8 套件 62 领域单测、stage runner（CI 纪律对齐 + 事故纠偏后的精确库名清理）、PROGRESS 全程留痕（含事故取证与监工 6 轮指导落实记录）。


- **事件**：stage 套件崩溃后，W3 用 `datname like 'stockdepth_stage%' or datname like 'stockdepth_ci_%'` 模式清理残留库，误中非 W3 创建的 `stockdepth_ci_admin` 并 drop。W3 主动上报、未擅自重建。
- **监工裁定规则（立即生效，永久遵守）**：
  1. 清理只允许 drop 本进程当次创建的精确库名（内存 created 集合跟踪，finally 逐个 drop）；**禁止任何 LIKE/模式匹配清理**——25432 本机实例是 W2 harness/W4 设施/W3 runner 共享设施。
  2. runner 清理路径必须带防御断言：drop 前校验库名 ∈ 本次运行 created 集合且以前缀开头，否则拒绝并告警。
- **端点取证结论（回应监工时间线澄清）**：
  - W3 清理命令只连接了当时 .env 的 `POSTGRES_URL = joe@127.0.0.1:15432`（旧 .env）；从未连接 25432（对 25432 仅有只读无密码探测，认证失败，无写入可能）。
  - **本地 25432 实例不存在 `joe` 角色**（实测 pg_roles 仅 stockdepth_ci + 系统角色）→ 清理时的 joe 认证只可能落在远端（44.192.108.178，joe 为其超级用户，W3 开工首日实测 rolsuper=true）→ **被 drop 的是远端服务器上的 stockdepth_ci_admin（旧 CI 引导库），W3 首份报告的「隧道服务器（远端）」定位准确**。
  - 时间线证据链：旧 .env 为 joe@15432（备份 /tmp/opencode/w3-env-backup-1798652004 证实）；监工于 19:41:11 UTC（本地 03:41:11）重生成 .env 为 `stockdepth_ci@127.0.0.1:25432/stockdepth_w3`（.env mtime 证实）；W3 清理发生在其之前（gate-market.log mtime 本地 03:23）；当前 15432 代理进程 pg-tunnel.mjs（pid 1508042）启动于本地 03:25:38（清理之后），现指向不可达远端（握手超时）；本地 postgres（pid 1392305）02:10:56 启动至今。
  - **本地 25432 的 stockdepth_ci_admin 在 03:39–04:08 消失**：该窗口与监工第 4 轮本地重建活动重合（.env 重生成 03:41、重建本地库、验证五库健康——现实例恰为 stockdepth_ci_admin + stockdepth_w1..w4 五库）。W3 命令未触及 25432，该消失与 W3 操作无因果；如需归因请查监工/W4 侧重建日志。
  - 远端生产库（stockdepth/stockdepth_dev）不匹配 W3 的 LIKE 模式，未受波及（监工已确认）。
  - 保留不确定性声明：清理时刻旧 15432 代理的转发目标已不可直接验证（进程已被 03:25:38 的新代理替换）；上述结论基于 joe 角色仅存在于远端、253ms 远端级 RTT、CONNECTION_CLOSED 隧道中断、代理启动时间四重证据，为唯一自洽解释。
- **runner 审计与加固（已落实）**：run-stage-suites.cjs 全部清理路径审计——仅 1 处 drop database 调用点，位于 dropCreated()，受「∈ createdDatabases 集合 + 套件前缀」双重断言保护，违反即拒绝并告警；created 集合在 create 成功后立即登记；外层 finally 对集合内遗留库逐个重试 drop（精确库名）；全文件无 LIKE/模式清理。语法校验通过。
- **后续清理纪律**：W3 任何 ad-hoc 数据库检查/清理一律只使用本次运行登记的精确库名；跨运行残留库只上报监工，不自行清理。

### stage1 时序窗口环境限制（A/B 已证明，待监工知悉）
- 现象：stage1-stability 第 237 行 `assert(complete, 'Competing workers must complete the fixture')` 失败——两个子 paper-worker 进程须在 6s 内完成 fixture run。
- 根因：本环境 DB 经隧道至远端，实测 RTT ≈ 253ms（`select 1` 中位数 253.4ms）；该路径含 ~30 次 DB 往返 + tsx 冷启动，物理上 >6s。测试为低延迟 CI 库设计（25432 同机设施为亚毫秒）。
- **A/B 证明**：拆分前 schema（git a4a78c9 的 829 行单文件）与拆分后 schema 各跑一次 stage1——失败点完全相同（均为 L237，前 13 组功能断言全过）。结论：环境限制，非 W3 改动引入的回归。
- 处置：runner 已默认优先 25432（当前该设施已改密码认证、凭据未下发，自动回退隧道并告警）。**请求**：W4 设施就绪后由监工下发 stockdepth_ci 凭据（或设 CI_POSTGRES_URL），stage1 即可在低延迟库验证全绿；在此之前，W3 提交门禁采用「stage2/ci-crash/stage3 全绿 + stage1 前 13 组功能断言全绿 + 无新增失败点」并在每条日志注明 L237 为已知环境限制。如监工要求严格四套件全绿方可提交，请下发凭据或替代方案。

### 待监工裁决
1. **跨域脚本依赖 schema.ts 文本**：`scripts/initialize-database.cjs:26`、`scripts/tests/database-v2.ts:82`、`scripts/tests/database-integrity.ts:29` 用正则 `pgTable\(\s*['"]([^'"]+)['"]` 扫描 `packages/core/src/db/schema.ts` 文本提取表清单。拆分后该文件不再含 `pgTable(` 调用 → initialize-database 退化为「验证 0 张表」（不报错但失去校验意义），database-v2/database-integrity 两个 CI 套件会因 `expectedTables=[]` 而失败。建议修复（一行）：扫描 `packages/core/src/db/schema/*.ts` 全部文件合并提取（barrel 保留不变）。这三文件属 W4/脚本所有权，W3 未越界改动。**【第2轮已裁决：批准修复，转 W4 执行；W3 等集成验证】**
2. **`.env` 预置缺陷**：`STOCKDEPTH_MODEL_KEYRING` 非严格 JSON（见已完成第 4 条）。W3 已修自己 worktree；请监工检查其它工人 worktree 的同类问题（W1/W2 的 backend/workers 也依赖 keyring）。**【第2轮已裁决：监工生成脚本缺陷，已修复全部 worktree；关闭】**
3. **stage1 时序窗口的低延迟库凭据**：~~请求 25432 设施凭据~~。**【第5/6轮环境重建后关闭：.env 已直连本机 25432 共享设施（stockdepth_ci），stage1 在低延迟库全绿（16/16），无需替代门禁】**

## 日志

### 2026-12-31
- **任务**：开工必读（plan/CONTRACTS/ARCHITECTURE/README + 所有权代码全量阅读）；建立基线。
  - 验证：`pnpm --dir apps/{web,backend,workers} exec tsc --noEmit [--incremental false]` 全绿（改造前基线）。
  - 验证：`node apps/workers/tests/run-stage-suites.cjs` 首跑——stage1/2/3 失败（keyring 非法 JSON）、ci-crash-recovery 通过；修复 .env 后 stage2/ci-crash/stage3 通过，stage1 因 harness 缺 `PAPER_TRADER_MODEL_TIMEOUT_MS=500`（CI 有设）在 hang 超时断言失败；harness 已对齐 CI 环境，复跑中。
- **任务**：Phase 1a 审计。产出：`docs/refactor/notes/w3-audit.md`。
- **任务**：Phase 1b schema 拆分。
  - 产出：`packages/core/src/db/schema/{cents,users-billing,analysis,market,paper,platform,relations}.ts`；`schema.ts` 改为 barrel。
  - 验证 1：导出面对比（旧 74 个具名导出 vs 新 barrel 经 export * 的集合）——missing=[]、extra=[]。
  - 验证 2：`pnpm --dir apps/web db:generate` → 「No schema changes, nothing to migrate」（DDL 零变化；首跑曾生成 0049，系 W3 转录漏 `withTimezone:true`，已修正后复验通过；生成物已回滚，未污染 apps/web）。
  - 验证 3：三包 tsc 全绿（workers/backend/web）。
  - 验证 4：运行时冒烟（tsx）：32 表导出、13 relations、跨域查询 SQL 构建、`db.query.users.findMany({with:{analysisJobs,paperPortfolios}})` 关系 API、库连接 stockdepth_w3 —— 全过；users-billing↔analysis 循环导入在运行时安全（drizzle FK/extraConfig/relations 回调全部惰性求值，已核 drizzle-orm 0.45.2 源码）。
  - 风险：scripts 三处文本扫描依赖（见待裁决 1）。
- **任务**（第5-6轮）：事故纠偏（端点取证：清理命令实际连接 joe@15432 旧隧道，远端；本地 25432 无 joe 角色，不可能被触及；runner 加精确库名清理断言，commit 01b2e2b）；Phase 3 单测 8 套件 62 用例（commit 178b16d…6279f61 逐模块提交）；core 死导入清理（349e8c3）；最终门禁全绿（证据汇总见「Phase 3 完成报告」节）。W3 进入待集成状态。
