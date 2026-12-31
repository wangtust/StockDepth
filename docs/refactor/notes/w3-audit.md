# W3 审计报告：packages/core 与 apps/workers（Phase 1a）

日期：2026-12-31。审计人：W3。范围：`packages/core/**`、`apps/workers/**` 全部源码。
方法：逐文件阅读 + 下游引用扫描（web/backend/workers/scripts 的 `@core/*` 导入）+ drizzle-orm 0.45.2 源码验证（表定义/FK/relations 的求值时机）。

## 1. 模块清单

### 1.1 packages/core（共享域层，38 个源文件）

导出机制：`packages/core/package.json` `exports: { "./*": "./src/*.ts" }`，下游经 `@core/<path>` 导入；tsconfig paths 在三包中均映射 `@core/* → packages/core/src/*`。

#### db/
| 模块 | 职责 | 主要被引用方 | 导出面 |
| --- | --- | --- | --- |
| `db/schema.ts`（829 行） | 全部 32 表 Drizzle 定义 + 13 个 relations + 行类型 + `ActivityType` 枚举 + `cents` 自定义列（内部） | backend 全部 route/service、workers 全部、scripts/tests、drizzle.config.ts（apps/web）、`db/drizzle.ts` | 表常量、`*Relations`、`User/NewUser/...` 类型、`ActivityType` |
| `db/drizzle.ts` | postgres-js 连接池（globalThis 复用、pool size/prepare 可配、UTC）+ drizzle 实例；启动即校验 `POSTGRES_URL` | core 其余全部模块、workers | `client`、`db` |

表清单（32）：users、billing_accounts、activity_logs、instruments、instrument_sources、price_snapshots、daily_prices、market_sync_state、market_sync_runs、analysis_jobs、analysis_job_legacy_configs、analysis_worker_settings、llm_model_configs、llm_model_config_versions、analysis_reports、credit_transactions、analysis_pricing、watchlist_items、paper_portfolios、paper_positions、paper_trades、paper_trade_requests、paper_analysis_runs、paper_model_calls、paper_trade_decisions、admin_audit_logs、analysis_model_calls、analysis_decisions、signup_email_verifications、signup_email_limits、analysis_job_resumptions、analysis_retry_schedule。

跨域外键（拆分 schema 时必须保持）：
- analysis_jobs → users、instruments、llm_model_config_versions（quick/deep 双 pin）
- analysis_reports → (job_id,user_id) 复合 FK → analysis_jobs；credit_transactions → (job_id,user_id) 复合 FK + billing_accounts；analysis_model_calls/analysis_job_resumptions → 版本/属主复合 FK
- llm_model_configs ↔ llm_model_config_versions 复合 FK（current_version 归属校验）
- paper_* → portfolios/positions/decisions/runs/jobs/watchlist/price_snapshots/versions 的属主复合 FK 网络
- admin_audit_logs → users；activity_logs → users；users 自引用（推荐人）

#### analysis/（17 文件）
| 模块 | 职责 | 被引用方 | 纯/DB |
| --- | --- | --- | --- |
| `pricing.ts` | depth(1/3/5)→credits 常量、normalize、label | pricing-server、backend | 纯 |
| `pricing-server.ts` | analysis_pricing 行读写、缺行自修复 | backend、paper/read-query | DB |
| `concurrency-settings.ts` | analysis_worker_settings 读取/归一/写（默认 200/5） | analysis-worker、backend admin | DB+纯归一 |
| `date-validation.ts` | `isAnalysisDate`、`analysisDateSchema`(zod) | backend | 纯 |
| `decision-extraction.ts` | `extractDecision`：中英 Rating/最终评级/Proposal 行 → buy/sell/hold + summary | analysis-worker、scripts/backfill | 纯 |
| `job-models.ts` | 任务列表模型名投影 SQL（version 优先、legacy evidence 兜底） | backend | SQL 构造 |
| `jobs-page-query.ts` | `jobsPageQuery(userId,before)` 单轮 SQL + `JOB_PAGE_SIZE=20` | jobs-page、backend | SQL 构造 |
| `jobs-page.ts` | `getJobsPage`：执行上述 SQL、切片、nextCursor | backend | DB |
| `model-availability.ts` | `isQuotaExhausted` 正则、`markModelQuotaUnavailable`（advisory 739421:3、版本一致性校验、默认迁移）、`recordQuotaFailures`、`unavailableJobModels` | analysis-worker、paper-trader、backend admin | DB+纯 |
| `model-snapshot.ts` | `immutableModelSnapshot`/`encryptedHistoricalSnapshot`（sdkey 封装、request_concurrency 校验） | resume-job、backend | 纯（依赖 keyring env） |
| `model-versions.ts` | `loadModelConfigs`/`readCurrentModelConfig`/`ensureModelVersion`/`saveModelVersion`/`pinModelVersions`/`readModelVersion`/`configFromVersion`/`ModelSelectionError` | workers、backend、scripts fixtures | DB |
| `public-job.ts` | `publicAnalysisJob` 投影（剔除快照/owner/lease） | backend、stage1 | 纯 |
| `resume-job.ts` | `resumeAnalysisJob(InTransaction)`：failed/running-owner 续跑、自动换模（预算 3 次）、scheduled 模式 | analysis-worker、analysis-retry、backend | DB |
| `resumption-history.ts` | 续跑历史公共投影 SQL | backend | SQL 构造 |
| `runner-process.ts` | `isAnalysisRunner(pid,runId)`（/proc 或 ps，--run-id 匹配） | analysis-worker、stage1 | 纯系统 |
| `shared-jobs.ts` | 公共分析：`setJobVisibility`、`listSharedJobs`（游标）、`getSharedJob`、`sanitizeSharedReport`、`sharedReportKeys` | backend public 路由 | DB+纯 |

#### market/（7 文件）
| 模块 | 职责 | 被引用方 |
| --- | --- | --- |
| `catalogue.ts` | `ensureInstrument`（advisory hashtext 锁、yahoo source、三类别 sync state） | sync、trading、backend |
| `contracts.ts` | InstrumentDTO/QuoteDTO/ValuationStatus 类型 | service、paper |
| `policy.ts` | MARKETS 会话表、`localClock`(Intl)、`sessionOpen`、`quoteFreshness`、`nextQuoteAt`/`nextDailyCloseAt`、`isUSMarket`、`decimalCents` | sync、service、paper、provider |
| `provider.ts` | `providerSchema`(zod)、`validateProvider`、`yahooProvider`（python 子进程 40s） | market-worker、sync |
| `service.ts` | DTO、`listInstruments`、`marketRecords`、`verifiedInstrumentForTicker`、`valuationStatus`、`enrichPositions`、`executionQuote`、`instrumentDetail` | backend、paper execution/market-context |
| `sync.ts` | `queueMarketScope`、`claimMarketBatch`（skip locked + 租约）、`linkVerifiedInstrument`、`synchronizeClaim`（租约围栏）、`runMarketBatch`（心跳 25s） | market-worker |
| `tickers.ts` | `normalizeTicker`（.SH→.SS、HK 前导零） | catalogue、sync、service、trading |

#### paper/（6 文件）
| 模块 | 职责 | 被引用方 |
| --- | --- | --- |
| `amount.ts` | `AmountRangeError`、`MAX_CENTS`、`safeCents`、`centsFromDecimal`（BigInt 精确、四舍五入） | schema(cents)、trading、paper-trader、backend |
| `execution.ts` | `executePaperDecision(ForUser)`：锁序 user→portfolio→decision→positions，BigInt 估值，风险限额 | paper-trader、backend |
| `market-context.ts` | `paperMarketContext`：持仓估值上下文（缺失≠0） | paper-trader |
| `portfolio-context.ts` | `buildPortfolioContext`：入队分析任务时的组合快照 JSON | backend |
| `read-query.ts` | `/api/paper` 全量聚合查询 | backend |
| `trading.ts` | `PaperTradeError`、`integerAmount`、`manualTradeSchema`(zod)、`parseIdempotencyKey`、`lockPortfolio`、`lockPositions`、`applyTrade` | execution、backend |

#### 其余
| 模块 | 职责 | 被引用方 |
| --- | --- | --- |
| `payments/credit-packs.ts` | CREDIT_PACKS、getCreditPack | backend stripe |
| `referrals/invite-codes.ts` | 邀请码生成/确保（26 字母、唯一性重试） | backend |
| `security/model-key.ts` | `encryptModelKey`/`decryptModelKey`（AES-256-GCM sdkey:v1 信封、AAD 绑定、legacy 双读）、`readModelConfig`、`modelConfigWrite`、`maskedModelKey` | 几乎全部 |
| `server/admin.ts` | `isPlatformAdmin`/`isSuperAdmin`/`writeAdminAuditLog`/`PLATFORM_ADMIN_ROLES` | backend |
| `server/admin-adjustment.ts` | `adjustCreditBalance`（±100000 界、审计） | backend |
| `server/credits-initial-grant.ts` | `recordInitialCreditGrant`（10 积分） | backend |
| `server/credits-ledger.ts` | `lockBillingAccounts`（排序防死锁）、`mutateCredits`（operationKey 幂等、余额/序列界）、`InsufficientCreditsError` | backend、workers fixtures |
| `server/model-configs-server.ts` | 模型配置读取/掩码 | backend |
| `server/service-health.ts` | `managedWorkerStatus`（ps/var/processes.json 探测） | backend |
| `server/signup-email.ts` | 注册验证码：HMAC、三层限流（email/ip/global）、消费 | backend |
| `server/test-model-server.ts` | `testModelConnection`（python probe 子进程、35s 超时、剥离 keyring env） | backend |
| `http/public-rate-limit.ts` | `publicRateLimited`（全局 600/min + 每 IP 60/min） | backend |
| `http/request-timing.ts` | `RequestTiming`（Server-Timing 头） | backend |

### 1.2 apps/workers（10 源文件 + 4 测试）

| 模块 | 职责 | 关键点 |
| --- | --- | --- |
| `env.ts` | 仅 `dotenv.config({path:'../../.env'})`（相对 cwd） | 无类型化、无校验 |
| `analysis-worker.ts`（617） | 主循环：60s 排程重试检查、30s 并发配置缓存、30s 指标日志、内存门禁（ANALYSIS_WORKER_MIN_AVAILABLE_MB）、claim（恢复优先）→ 并发上限内并发处理 | mock 模式（ANALYSIS_WORKER_MOCK）、超时（run/stall/hard）、恢复监控（startRun:false） |
| `analysis-ownership.ts` | `claimAnalysis`（advisory 739421:2 串行准入、queued/running 双态、容量/用户限额、skip locked）、`ownedAnalysis`/`assertAnalysisOwner`/`renewAnalysis`、`LostOwnershipError`、租约默认 90s（min 3s） | SKIP LOCKED 语义核心 |
| `analysis-polling.ts` | `RunPoller`：/api/run/status 轻轮询 + report_version 一致性校验 + 404/405 legacy 全量兜底；`reportValues`/`reportMatches`（NUL 清洗、变更检测） | 与 Python wire 协议耦合（冻结） |
| `analysis-retry.ts` | `nextRetryTime`（UTC 8h 边界）、`retryRecentFailedAnalysisJobs`（advisory 739421:4、PG 时钟、24h 窗口、scheduled resume、预算不消耗） | |
| `market-worker.ts`（33） | 批处理循环（MARKET_WORKER_POLL_MS 默认 60s）、`--once`、`--initialize-catalog`、MARKET_MOCK_FILE 私有库身份断言、SIGTERM/SIGINT stopping 标志 | 唯一有停止标志的 worker |
| `paper-ownership.ts` | `claimPaperRun`（queued 或 过期未提交 claimed、无既有 decision、分析 complete/timeout+报告）、`ownedPaper`/`assertPaperOwner`/`renewPaper`、`expireSubmittedRuns`（submitted 过期→unknown+interrupted+failed decision，不自动重扣费） | |
| `paper-trader-worker.ts`（508） | 单并发循环：expire→claim→模型 pin（claim 边界事务内固化版本）→prompt→callDecisionModel（openai/anthropic/google 三形态、30s→env 超时）→paperCost（BigInt 微分计价）→parseDecision→saveDecision（onConflictDoNothing 幂等）→auto-execute | PAPER_TRADER_* env 群 |
| `request.ts` | `fetchWithBackoff`：GET 4 次/变更 1 次、Retry-After、30s AbortSignal、抖动退避封顶 15s | |
| `resources.ts` | `ResourceMonitor`：/proc 扫描（30s 缓存）、ps/vm_stat 兜底、runner RSS 汇总、MemAvailable | |
| `worker-resilience.ts` | `postgresText`（NUL 剔除）、`workerErrorMessage`（cause 链展开、2000 字截断）、`runIsolatedTask`（run/onError/cleanup 三段隔离） | |

测试：`stage1-stability.ts`（274 行，12 断言组：准入原子性、租约围栏、用量不可变、paper pin/恢复、超时/脱敏、双进程单请求）、`stage2-sync.ts`（129，报告同步幂等、usage 终态、processJob 三终态、恢复预算）、`stage3-admission.ts`（67，异构共享端点、并发 claim、监控准入）、`ci-crash-recovery.ts`（61，真进程 SIGKILL→租约过期→重启恢复）。四者都断言库名前缀（stage1/stage2_worker/stage3_worker/ci_crash），经 `POSTGRES_URL` 连库。新增本地执行器 `apps/workers/tests/run-stage-suites.cjs`（建临时库→drizzle migrate→tsx 跑→finally drop；仅用 .env 的隧道连接）。

## 2. 问题清单

### P1（本轮修复）
1. **schema.ts 829 行单文件**：32 表 + relations + 类型混杂；按域拆分（CONTRACTS §3 允许，导出 re-export 不变）。
2. **三个 worker 各自实现循环/租约/心跳/退避**，无共享运行时（CONTRACTS §7 要求）；日志混排人类文本与 JSON，无 worker/jobId/attempt 字段；无指标计数（claimed/completed/failed/retried/skipped）。
3. **env 配置散落**：`positiveIntegerFromEnv` 在 analysis-worker 与 paper-trader-worker 重复实现；market-worker 又一个 `bounded()`；无集中类型化校验（fail-fast 缺失，非法值静默回退）。
4. **graceful shutdown 缺失**：analysis/paper worker 无 SIGTERM 处理（进程直接退出，在途任务靠租约过期恢复）；market-worker 有 stopping 标志但不释放租约。CONTRACTS §7 要求 SIGTERM 完成在途或让租约过期。

### P2（记录，暂不改动——行为语义保留）
5. `paper-trader-worker.ts` `status` 三元：`forceAutoExecute || portfolio.autoTradeEnabled ? 'proposed' : 'proposed'` 两分支同值（死代码，无行为影响）。保留语义：auto-execute 与否只影响是否执行交易，不影响 decision 状态。
6. `resumeAnalysisJobInTransaction` 对 409 的统一处理：`retryUnavailableModels` 把所有 409 视为 LostOwnershipError。保守（停止监控、租约到期后由恢复路径重准入），不产生错误扣费。保留。
7. `analysis-retry` scheduled 模式对「模型不可用」的任务返回 409 skip（不自动换模）——产品决策：自动换模仅限 quota 失败（autoOwner）与用户显式操作。保留。
8. `market-worker` 的 `MARKET_MOCK_FILE` 分支硬编码 port 55483 与 `stockdepth_round4_backend_*` 库名（历史测试钩子）。W3 环境不会触发；不改动（避免破坏既有 CI 用法），仅记录。
9. `syncUsage` 的 `previousCalls` 缓存按 JSON 串比较，`setWhere status='running'` 保证终态用量不可变（stage2 已验证）；`recordQuotaFailures` 在事务外执行（失败不影响任务终态）。合理，保留。
10. `analysis-worker` 指标日志的 `oldest_wait_seconds` 用 `extract(epoch ...)` 取整——仅观测用途，保留。

### P3（审计确认无缺陷的关键机制，Phase 2c 结论）
- **claim SQL 正确性**：advisory 739421:2 串行化准入（跨进程原子）；`for update skip locked` 防重复领取；恢复态（running+过期租约）经 `monitor OR available` 双通道重准入——即使 external_pid/external_status 均为 NULL 的孤儿 running 任务也能在容量允许时被恢复（ci-crash-recovery 依赖此路径）；`started_at=coalesce(started_at,now())` 保证重启不重置执行预算（stage2/ci-crash 断言）。
- **重试/恢复**：8h 排程以 PG 时钟为准（无宿主时区/进程本地状态）；`pg_try_advisory_xact_lock` 保证单扫；24h 失败窗口 + active 用户过滤；scheduled resume 不消耗 3 次自动换模预算；`next_run_at` 以 `for update` 读取后推进。无发现缺陷。
- **模型版本固定**：analysis 任务在创建时 pin quick/deep 双版本（configurationState versioned 约束）；worker 执行前 `readModelVersion` 校验可解密；paper run 在 claim 边界事务内固化 `traderModelVersionId`（`for update` + identity `for share` 可用性校验），恢复路径复用既有 pin（stage1 `paper-pinned-recovery` 验证）；`saveModelVersion` 的 canonical 比较避免无变更时产生新版本。无发现缺陷。
- **幂等**：claim/完成/报告同步均可重入——`saveReports` 按 report_version/内容签名去重；`syncUsage` 终态围栏；`saveDecision` onConflictDoNothing；`expireSubmittedRuns` 对 submitted 过期只标记 unknown 不重扣费。

## 3. 拆分方案（Phase 1b）

- 新目录 `packages/core/src/db/schema/`：`users-billing.ts`（users、billing_accounts、activity_logs、credit_transactions、ActivityType）、`analysis.ts`（analysis_*、llm_*、analysis_pricing、analysis_worker_settings、analysis_retry_schedule）、`market.ts`（instruments、instrument_sources、price_snapshots、daily_prices、market_sync_*）、`paper.ts`（watchlist、paper_*）、`platform.ts`（admin_audit_logs、signup_email_*）、`cents.ts`（内部 cents 列类型，非公共导出面）、`relations.ts`（全部 13 个 *Relations）。
- `schema.ts` 保留为 barrel：`export * from './schema/<domain>'`，`@core/db/schema` 具名导出集合不变（CONTRACTS §3）。
- 可行性依据（drizzle-orm 0.45.2 源码验证）：`.references()` 的 ref 函数、extraConfig 回调、relations 回调全部惰性求值（查询/迁移生成时），模块求值期不解引用其它表 → 跨模块/循环导入安全；`relations()` 回调在 `drizzle()`/drizzle-kit 的 `extractTablesRelationalConfig` 时才执行。
- 表定义逐字迁移（列、约束、索引、check、复合 FK 一字不改），DDL 零变化；不生成新迁移。
- 验证：web/backend/workers 三包 `tsc --noEmit` + stage 套件 + drizzle-kit 快照对比（`db:generate` 应产出空迁移）。
