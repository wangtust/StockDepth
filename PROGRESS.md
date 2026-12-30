# PROGRESS — W3（域与任务：packages/core + apps/workers）

分支：`refactor/w3-core`。工人：W3。监工巡检请读本文件；「待监工裁决」清单见末节。

## 看板

### 进行中
- （无）

### 阻塞
- （无）

### 已完成
- **Phase 1a 审计**：`docs/refactor/notes/w3-audit.md`（core 38 模块 + workers 14 文件清单、引用面、导出面、问题分级 P1–P3、claim/重试/模型固定机制正确性结论）。
- **Phase 1b schema 模块化**：`packages/core/src/db/schema.ts`（829 行）拆为 `db/schema/{users-billing,analysis,market,paper,platform,relations,cents}.ts`；barrel re-export，具名导出集合 74/74 不变；drizzle-kit 验证「No schema changes」（DDL 零变化）；web/backend/workers 三包 tsc 全绿；运行时冒烟（32 表/13 relations/跨域查询/关系 API）通过。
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

### stage1 时序窗口环境限制（A/B 已证明，待监工知悉）
- 现象：stage1-stability 第 237 行 `assert(complete, 'Competing workers must complete the fixture')` 失败——两个子 paper-worker 进程须在 6s 内完成 fixture run。
- 根因：本环境 DB 经隧道至远端，实测 RTT ≈ 253ms（`select 1` 中位数 253.4ms）；该路径含 ~30 次 DB 往返 + tsx 冷启动，物理上 >6s。测试为低延迟 CI 库设计（25432 同机设施为亚毫秒）。
- **A/B 证明**：拆分前 schema（git a4a78c9 的 829 行单文件）与拆分后 schema 各跑一次 stage1——失败点完全相同（均为 L237，前 13 组功能断言全过）。结论：环境限制，非 W3 改动引入的回归。
- 处置：runner 已默认优先 25432（当前该设施已改密码认证、凭据未下发，自动回退隧道并告警）。**请求**：W4 设施就绪后由监工下发 stockdepth_ci 凭据（或设 CI_POSTGRES_URL），stage1 即可在低延迟库验证全绿；在此之前，W3 提交门禁采用「stage2/ci-crash/stage3 全绿 + stage1 前 13 组功能断言全绿 + 无新增失败点」并在每条日志注明 L237 为已知环境限制。如监工要求严格四套件全绿方可提交，请下发凭据或替代方案。

### 待监工裁决
1. **跨域脚本依赖 schema.ts 文本**：`scripts/initialize-database.cjs:26`、`scripts/tests/database-v2.ts:82`、`scripts/tests/database-integrity.ts:29` 用正则 `pgTable\(\s*['"]([^'"]+)['"]` 扫描 `packages/core/src/db/schema.ts` 文本提取表清单。拆分后该文件不再含 `pgTable(` 调用 → initialize-database 退化为「验证 0 张表」（不报错但失去校验意义），database-v2/database-integrity 两个 CI 套件会因 `expectedTables=[]` 而失败。建议修复（一行）：扫描 `packages/core/src/db/schema/*.ts` 全部文件合并提取（barrel 保留不变）。这三文件属 W4/脚本所有权，W3 未越界改动。**【第2轮已裁决：批准修复，转 W4 执行；W3 等集成验证】**
2. **`.env` 预置缺陷**：`STOCKDEPTH_MODEL_KEYRING` 非严格 JSON（见已完成第 4 条）。W3 已修自己 worktree；请监工检查其它工人 worktree 的同类问题（W1/W2 的 backend/workers 也依赖 keyring）。**【第2轮已裁决：监工生成脚本缺陷，已修复全部 worktree；关闭】**
3. **stage1 时序窗口的低延迟库凭据**：见下方「stage1 时序窗口环境限制」——请求 25432 设施凭据（或 CI_POSTGRES_URL）以完成 stage1 全绿验收；在此之前采用替代门禁（13 组功能断言 + 其余三套件全绿）。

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
