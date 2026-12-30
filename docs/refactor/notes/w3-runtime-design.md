# W3 Phase 2 设计笔记：worker 共享运行时（共性/差异分析 → 运行时 API）

日期：2026-12-31。前置：w3-audit.md。约束：行为语义不变是硬约束（CONTRACTS §7 + plan §4）；stage1–3 + ci-crash-recovery 为验收。

## 1. 三个 worker 现有实现：共性

| 机制 | analysis-worker | paper-trader-worker | market-worker |
| --- | --- | --- | --- |
| 主循环形态 | `while(true)`：排程重试 tick(60s) + 配置缓存(30s) + 指标 tick(30s) + 内存门禁 + 并发 claim 循环 | `while(true)`：expireSubmittedRuns → claim 1 个 → 处理 → sleep | `do...while(!stopping)`：runMarketBatch → sleep(轮询间隔) |
| 轮询间隔 | ANALYSIS_WORKER_POLL_MS 默认 5000 | PAPER_TRADER_WORKER_POLL_MS 默认 10000 | MARKET_WORKER_POLL_MS 默认 60000（bounded ≤300000） |
| 租约 | analysis_jobs.worker_lease_until，默认 90s（ANALYSIS_WORKER_LEASE_MS，min 3000），心跳 lease/3 | paper_analysis_runs.worker_lease_until，默认 90s（PAPER_TRADER_LEASE_MS，min 3000），心跳 lease/3 | market_sync_state.lease_until 90s，runMarketBatch 内 25s 心跳 |
| claim 语义 | SKIP LOCKED + advisory 739421:2 串行准入 + 容量/用户限额（DB 读取） | SKIP LOCKED + 前置条件（无 decision、分析 complete/timeout+报告） | SKIP LOCKED（for update of i）+ 租约占位（任一类别活跃租约即跳过） |
| 所有权围栏 | ownedAnalysis：status='running' + owner + lease>now()；写路径 assertAnalysisOwner/where 围栏 | ownedPaper：state in (claimed,submitted) + owner + lease>now() | synchronizeClaim 内 owner+lease 复核（lostLease 分支） |
| 失败隔离 | runIsolatedTask（run/onError/cleanup 三段） | try/catch + fallbackDecision | 批内 per-claim try/catch（计数 failed） |
| 停机 | **无**（SIGTERM 直接退出，靠租约过期恢复） | **无** | stopping 标志（SIGTERM/SIGINT）：完成当前批后退出；不释放租约 |
| 退避 | request.ts fetchWithBackoff（GET 4 次、抖动、Retry-After、封顶 15s）；主循环错误后 sleep(poll) | 同左（无 HTTP 退避需求：模型调用 AbortSignal.timeout） | 无（批失败记 attempts，nextRunAt 指数退避在 core/sync） |
| 日志 | 人类文本 + 局部 JSON（mock_execution_*、worker_metrics、scheduled retry） | 人类文本 | JSON 行（worker:market 前缀） |
| 指标 | worker_metrics JSON（active/concurrency/内存/队列深度/最老等待） | 无 | 批结果 JSON（claimed/succeeded/failed） |

## 2. 差异点（运行时不得抹平的行为）

1. **并发模型**：analysis = 多任务并发（上限来自 DB analysis_worker_settings，30s 缓存）；paper = 严格单并发（串行 claim）；market = 批内并发（MARKET_PROVIDER_CONCURRENCY ≤4）+ 批间串行。
2. **claim 恢复语义**：analysis 有「恢复优先」双通道 claim（recovered || fresh）+ shouldRestartRecoveredJob（监控 vs 重启）；paper 的恢复在 SQL 内（过期 claimed 且未提交才可重领）+ submitted 过期 → unknown（不重扣费）；market 无恢复 claim（租约过期自然到期）。
3. **任务粒度**：analysis job（分钟–小时级，心跳+进度签名+超时三分支 run/stall/hard）；paper run（秒级模型调用，submitted 状态机）；market 批（秒–分级 provider 子进程）。
4. **额外职责**：analysis 有 8h 排程重试（PG 时钟）+ 内存门禁 + 指标；paper 有模型 pin 事务 + 成本计算；market 有 catalog 初始化模式 + mock 文件身份断言。
5. **wire 协议**：analysis 的 /api/run、/api/run/status、report_version 一致性（冻结）；paper 的三 provider HTTP 形态；market 的 python 子进程。全部不动。

## 3. 运行时 API 设计（apps/workers/src/runtime/）

原则：**共享的是骨架，不是业务**。claim SQL、租约列、状态机留在各域模块（analysis-ownership/paper-ownership/core-market）；runtime 提供正交构件，三个 worker 的主循环改为组装这些构件。行为参数（轮询间隔、超时、租约、并发来源）一律保持现状默认值与读取路径。

- `runtime/logger.ts` — `createLogger(worker)`：JSON 行输出（ts/level/worker/event/msg/jobId?/attempt?/…），info→stdout、warn/error→stderr；保留既有 JSON 事件名（worker_metrics、scheduled_analysis_retry、mock_execution_*）以兼容现有日志消费方；人类可读行降级为 logger.info 的 msg 字段。**不记录**密钥/报告正文/连接串（workerErrorMessage 已有 cause 链脱敏，继续复用）。
- `runtime/backoff.ts` — `backoffDelay(attempt, {baseMs=500, capMs=15000, factor=2, jitter=0.5})`：与 request.ts 现有 `delay()` 同式（500*2^n + 抖动，封顶 15s）；request.ts 改为复用（行为不变）；worker 主循环错误退避可复用（现状是固定 sleep(poll)——**保持不变**，仅在引入时不改变既有节奏）。
- `runtime/heartbeat.ts` — `startHeartbeat({intervalMs, renew, onLost?, logger, jobId?})`：封装现有 `setInterval(async()=>{if(renewing)return;...}, lease/3)` 模式（重入保护 + LostOwnershipError→onLost）；三个 worker 的租约心跳统一走它。intervalMs 计算（lease/3 向下取整）不变。
- `runtime/shutdown.ts` — `createShutdownCoordinator({graceMs, logger})`：SIGTERM/SIGINT → `isShuttingDown()` 置位、停止领取新任务、`whenShutdown()` 供主循环等待在途任务（上限 graceMs，之后让租约自然过期退出）；`onSignal` 注册表供 market-worker 的 stopping 标志等价迁移。**语义**：analysis/paper 现状无优雅停机（进程即死、租约过期恢复）——新增 SIGTERM 处理是 CONTRACTS §7 明确要求的增强：收到信号后停止 claim、在途任务继续（其心跳继续续租）直到 graceMs 或任务自然结束，然后退出；grace 内未结束的任务租约过期由其他/重启进程恢复（与现状崩溃恢复同一路径，不新增状态）。
- `runtime/metrics.ts` — `createMetrics()`：计数器 claimed/completed/failed/retried/skipped + `snapshot()`；analysis 的 worker_metrics 事件扩展计入这些字段（既有字段全保留，additive）；paper/market 周期性输出同构事件。
- `runtime/poll-loop.ts` — **决定移除（死代码）**：三个 worker 的 sleep 位置/节奏各不相同（analysis：满并发时 `Promise.race(jobs, sleep)`、内存门禁 sleep、空闲 sleep；paper：仅 claim 为空时 sleep，有任务时连续处理不 sleep；market：批间 500ms 分块等待）。任何统一循环形状都必然改变至少一个 worker 的既有节奏（违反「行为语义不变」硬约束）。收敛方式调整为：worker 保留各自循环形状，统一组装 runtime 原语（logger/heartbeat/shutdown/metrics/config/backoff）；claim/租约 SQL 留在域模块。此解释为最保守方案，已记录。

## 4. 收敛方案（每 worker 的改动面）

- **analysis-worker**：保留并发编排循环形状（sleep 位置不变）；心跳 → runtime/heartbeat；新增 shutdown 协调（停止 claim、等待在途 ≤graceMs）；日志 → logger（事件名保留）；指标 → metrics（worker_metrics 字段 additive 扩展）。claim SQL/恢复双通道/重试排程/内存门禁/超时三分支：**零改动**。
- **paper-trader-worker**：保留「claim 空则 sleep、有任务连续处理」循环形状 + shutdown；心跳 → heartbeat；日志/指标同上。claim/pin/成本/decision 状态机：**零改动**；`processRun` 增加返回值（decision 状态，additive，既有调用方忽略）。
- **market-worker**：stopping 标志 → shutdown 协调（等价语义：当前批完成后退出）；日志已是 JSON → logger 统一（字段 additive）；批内心跳在 core/sync（不动 core 行为，仅 market-worker 侧包装）。--once/--initialize-catalog/mock 身份断言：**零改动**。
- **env**：`apps/workers/env.ts` 保持 dotenv 副作用加载（stage 测试在 import 前改 process.env 的时序依赖它）；新增 `apps/workers/src/runtime/config.ts`：`positiveIntegerFromEnv` 统一实现（替换两处重复 + market bounded 的等价物）、类型化 per-worker 配置读取、启动校验 fail-fast（仅对「非法即危险」的键：租约 <3000 现状是静默回退 90000——**保持回退语义**，fail-fast 只用于新增的显式校验项，如非法 URL/负并发来源；避免改变既有容错行为）。

## 5. 行为语义不变清单（验收对照）

- 轮询间隔默认值与 env 键名：5000/10000/60000 不变。
- 租约默认 90s、min 3000、心跳 lease/3：不变。
- 并发：analysis 从 DB analysis_worker_settings 读（30s 缓存）；paper 单并发；market 批并发 env：不变。
- 8h 重试排程（PG 时钟、advisory 739421:4、24h 窗口）：零改动。
- 超时三分支（run 45min/stall 20min/hard max(2×run, run+stall)）：零改动。
- claim SQL（SKIP LOCKED、advisory 739421:2、恢复双通道、started_at coalesce）：零改动。
- 模型 pin（claim 边界事务、恢复复用 pin、identity 可用性 for share）：零改动。
- 失败终态语义（paper submitted 过期→unknown 不重扣费；analysis 终态用量不可变）：零改动。
- 日志事件名（worker_metrics/scheduled_analysis_retry/mock_execution_*）：保留，字段只增不改。

## 6. 风险

- stage1 的「双 paper 进程单请求」测试对 6s 窗口敏感（本机负载下曾超时）：属测试时序敏感性，非行为变化；复跑验证。
- shutdown 新增 SIGTERM 处理不得影响 ci-crash-recovery 的 SIGKILL 路径（该测试用 SIGKILL，绕过信号处理）与其末尾 SIGTERM 停止（grace 内退出即可）。
- 日志改 JSON 不得破坏 stage 测试（测试不解析 worker stdout，已确认）。
