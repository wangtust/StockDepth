# PROGRESS — W4 平台质量工人

分支：`refactor/w4-platform`（worktree：`~/.local/share/opencode/worktree/37c500/w4-platform`）
所有权：`apps/api/**`、`scripts/**`、`docs/**`（契约文档除外）、`deploy/**`、`.github/**`、根目录配置。
环境：DB `stockdepth_w4`@127.0.0.1:15432（PG 16.6，用户 joe，隧道正常）；端口 web 3104 / backend 8104 / api 8109；`ANALYSIS_WORKER_MOCK=true`。

## 看板

### 进行中
- [2026-12-31] F11（监工第 4 轮已批准）：server.py 默认 bind 0.0.0.0→127.0.0.1 + 默认值单测 + runbook/ARCHITECTURE 记录
- [2026-12-31] Phase 4b：E2E 冒烟（stockdepth_w4，8104/3104，登录→建任务→看报告→组合交易；mock 引擎不外呼）

### 阻塞
（无）

### 已完成（监工第 5 轮指导后）
- [2026-12-31] **pg16-local.sh 自愈断言（第 5 轮待办 #1，优先项）**：start/status 均验证 `stockdepth_ci` 角色 + `stockdepth_ci_admin` 库 + 约定密码，缺失自动重建（库：CREATE DATABASE OWNER；密码：trust socket 重置；角色：单用户模式重建——纵深防御，实测 PostgreSQL 拒绝 DROP/REASSIGN 引导角色故误操作不可达）。实测：删库→自动重建 ✓、密码漂移→自动重置 ✓、自愈后 test-integration **11/11（29s）** ✓。w4-ci-pg.md §3/§5/§6 更新（含 LIKE 通配符清理禁令）。

### 已完成（Phase 4a，第 2 轮指导后）
- [2026-12-31] **Phase 4a 文档**：
  - **ARCHITECTURE.md 重写**：服务图（mermaid）、5 服务表、5 条请求路径（含引擎 wire 与 model_probe 子进程面）、鉴权模型、32 表按域数据模型概览（users-billing 4/analysis 11/market 6/paper 8/platform 3）、端口与环境矩阵（含并行开发端口分配）、部署（托管栈/开发/systemd/Docker/首次清单）、质量门禁表、故障排查（隧道/引擎就绪/任务卡住/schema 校验/keyring/限流）。
  - **docs/adr/**（ADR-001 起，含索引 README）：001 lint ratchet 基线策略；002 用户态 conda PG16 CI 设施；003 CI 脚本运行时门禁（Node22/干净克隆）与本地复现规程（裁决#2 收编）；004 Python 引擎保守加固政策（wire 冻结、additive-only、F6 缓行理由、F11/F2-白名单开放项）；005 schema 表清单布局健壮扫描。
  - **docs/runbook.md**：部署（前置/托管栈/开发/systemd/Docker/首次清单）、备份（DATABASE_SYNC 镜像/keyring/文件数据）、回滚（代码/单服务/DB 恢复）、隧道运维（15432+BLOCKED-db 规约+端口分配）、CI 设施运维（sd311/node22/chrome wrapper/.env hold/pg16-local）、事故速查表、例行巡检。

### 已完成（Phase 3 收尾，第 2 轮指导后）
- [2026-12-31] **Phase 3 Python 保守加固全部完成（F1–F9，wire 零变更）**：
  - F1 alpha-vantage 有界超时+瞬时重试（830d5cd）
  - F4 四家族 LLM 客户端 timeout 回退默认（93ea846，alias 实证修正）
  - F3 /api/start body 2MiB 上限（89b5fb5）
  - F5 runtime_env 集中校验 fail-fast（db05f08）
  - F7 错误分类+internal 泛化（1812bed）
  - F6 访问日志一行式 + F9 60s 请求超时（13add56）
  - F2 静态服务黑名单收窄（bad9416，监工批准）
  - F8 Dockerfile 3.11 对齐（15858b2，监工批准）
  - 门禁：test-python.py **399 passed**（360→399，+39 新单测），每步全绿；live 冒烟覆盖 fail-fast/body 上限/错误泛化/访问日志/超时/静态 404-200。仍开放：F10（文档化）、F11（WEB_HOST 默认值，待监工单独确认）、runner JSON lines（缓行）。

### 已完成（第 2 轮指导后新增）
- [2026-12-31] **schema 表清单扫描器（集成阻断项，监工置顶）**：W3 schema 拆分会使三处正则扫描（initialize-database.cjs:26、database-v2.ts:82、database-integrity.ts:29）退化为 0 表。新增 `scripts/lib/schema-tables.cjs`（合并扫描 schema.ts + schema/*.ts 递归、去重、零表即抛错防静默退化），三处调用点改用；fixture 单测 `scripts/tests/schema-tables.test.cjs` 6/6 过（旧单文件/barrel 混合/嵌套/去重/零表/缺源）。验证：(a) 单测过；(b) 本 worktree 旧布局 test-integration **11/11 过（29s）**；(c) `git show refactor/w3-core` 物化新布局 → 提取 **32 表、与旧布局集合一致**。
- [2026-12-31] **F6+F9**：server 访问日志一行式（ISO 时间戳+状态+耗时，不记 body/凭据）+ Handler 60s 请求超时（停滞客户端实测 2s 子类超时即断）。suite 376 过。提交 13add56。
- [2026-12-31] **F7**：错误分类（quota/rate_limit/upstream/validation/internal）；internal 错误响应泛化、细节进服务日志；runner 失败日志追加 category 后缀（保留 `Analysis failed:` 标记）；wire 形状/状态码不变。8 新单测，suite 376 过，live 冒烟过。提交 1812bed。

### 已完成（第 1 轮）
- [2026-12-31] **CI PG 设施（监工置顶）**：conda sdpg16 PG16.16 本机实例迁移至稳定目录 `~/.cache/stockdepth-ci-tools/pgdata`，scram-sha-256 + `stockdepth_ci`/`ci-disposable-password`/`stockdepth_ci_admin`@127.0.0.1:25432；幂等脚本 `scripts/ci/pg16-local.sh`（start/stop/status/restart/url，健康跳过，全新 initdb 路径已隔离验证）；文档 `docs/refactor/notes/w4-ci-pg.md`；**实跑 test-integration.cjs 11/11 通过（28s，exit 0）**。监工已广播 URL 给 W2（复跑验证 11/11 ✓）。
- [2026-12-31] **env-audit.py 最小修复（监工批准）**：移除不存在的 `apps/web/pnpm-lock.yaml` 引用，脚本恢复 exit 0（基线失败已先行记录于 w4-baseline.md）。提交 a6afb51。
- [2026-12-31] **Phase 1a CI 基线审计**：7 项脚本全过（含环境补齐），env-audit 原失败已修复。→ `docs/refactor/notes/w4-baseline.md`
- [2026-12-31] **Phase 1b Python 引擎审计**：模块结构/wire 协议清单/配置/错误/日志/HTTP 客户端 + 11 项发现（F1–F11）。→ `docs/refactor/notes/w4-python-audit.md`
- [2026-12-31] **Phase 1c Python 运行时**：conda-forge sd311（3.11.18）+ hash 锁安装成功；test-python.py 360+83 全过。3.14 未验证（无锁覆盖，不冒进）
- [2026-12-31] **Phase 2a lint 提案**：→ `docs/refactor/notes/w4-lint-proposal.md`（含附录 A 落地数字；监工复跑验证 48 warnings exit 0 ✓）
- [2026-12-31] **Phase 2b lint 落地（已提交 c9e9972）**：根 eslint.config.mjs（flat，ratchet --max-warnings 48）+ 根 package.json 聚合脚本（lint/check:all/test:*）。**基线 B=48**（web 12/backend 10/workers 16/core 10）
- [2026-12-31] **Phase 2c CI（已提交 4122e73）**：ci.yml 新增 lint job 并纳入 required；既有 job 结构未动
- [2026-12-31] **Phase 3 加固 F1/F4/F3/F5**：alpha-vantage 有界超时+瞬时重试（830d5cd）；四家族 LLM 客户端 timeout 回退默认（93ea846，alias 实证修正）；/api/start body 2MiB 上限（89b5fb5）；runtime_env 集中校验+default_config 报错点名（db05f08）。每步 test-python 全过（360→376）。

### 待监工裁决
1. ~~CI PG 设施~~ **已裁决并落地**（conda 本机 PG16，见 w4-ci-pg.md；脚本 scripts/ci/pg16-local.sh）。
2. ~~node22/无 .env 门禁修订~~ **已裁决**：不单独立卷，Phase 4 并入 runbook + 一条短 ADR（待办）。
3. ~~env-audit.py~~ **已裁决并修复**（a6afb51）。
4. ~~lint 基线消化~~ **已裁决**：apps/web 2 条 prefer-const 转 W1；其余 46 条按包消化（Phase 3 目标清零）；**集成时 W4 复跑 lint 并把 --max-warnings 下调至实际值**（待办，集成阶段）。
5. **Python 加固裁决#5 已批复**：F2 批准黑名单式收窄（拒绝 .py/__pycache__/隐藏文件，白名单暂不做）；F8 批准 Dockerfile 对齐 3.11；Phase 3 顺序批准。F2/F8 实施中。
6. **（新，低优先）schema-tables fixture 单测是否挂 CI**：目前独立运行（`node scripts/tests/schema-tables.test.cjs`），未挂任何 workflow；间接保障＝integration job 的 database-v2/integrity 套件已改用扫描器（坏扫描器会使其失败）。是否纳入 test-security 套件列表或 phase1 workflow 请指示。
7. **（第 5 轮新观察，请核实）本机 CI 实例（25432）上存在 stockdepth_w1..w4 四个已迁移库**（各 32 表+1 admin，疑似各工人 .env 初始化产物；正常应在远端隧道集群）。可能是事故窗口（隧道中断）应急指向所致。W4 未触碰；请核实归属与去留（清理时逐个点名 drop，勿用 LIKE 前缀通配）。详见 w4-ci-pg.md §6。

## 日志

### 2026-12-31
- 读完 plan/CONTRACTS/ARCHITECTURE/README；确认环境：python3=3.10.12（系统）、conda base=3.14.10、node v24.15.0、pnpm 12.11.2、docker CLI 在但 daemon 无权限、隧道 15432 通、远端 PG 16.6。
- 注意：曾有一次 shell 输出带出 .env 连接串（含密码），未写入任何文件/提交；后续 .env 只取变量名不打印值。
- 环境补齐：conda-forge `sd311`（Python 3.11.18，requirements-ci.lock hash 安装 + pip check 全绿）；官方 tarball node v22.24.0（conda node22 因 pkgs 缓存 .partial 错误失败）；conda-forge postgresql 16.16 用户态实例（docker 无权限的替代）；chromium 缺失系统库用 apt-get download + dpkg -x 用户态解包，经 FRONTEND_CHROMIUM wrapper 注入（runtime.cjs environment() 白名单不传 LD_LIBRARY_PATH）。
- **基线结果**（详见 w4-baseline.md）：test-python ✅ 360+83/13s；test-frontend ✅ 13 套件/161s；test-security ✅ 5 套件/4s；test-integration ✅ 11 套件/30s（本地 PG16）；build-web ✅ 43s；test-all ✅ 174s；env-check ✅（合规运行时）；env-audit ❌（真实代码问题）。
- **lint 落地**：eslint 9.39.5 + typescript-eslint 8.79.0 + @next/eslint-plugin-next 15.5.28（与 next 同版；registry 上非 scoped eslint-plugin-next 只有 0.0.0 占位版，已避开）+ globals + @eslint/js。全仓 lint ≈4s。ratchet 验证：48→exit 0，47→exit 1。
- **门禁自验**：`pnpm check:all`（web/workers/backend tsc）exit 0。
- 提交：docs 基线+审计笔记 / feat(lint) 配置+脚本+lockfile / ci lint job（三个提交，均核对 git status，无 .env、无越界文件）。
- 下一步：Phase 3 Python 保守加固（F1 alpha-vantage 超时 → F4 客户端超时默认对齐 → F3 body 上限 → F5 配置集中 → F7 错误分类 → F6 日志 → F9 请求超时；每步后跑 test-python.py）。

### 2026-12-31（监工第 1 轮指导后）
- 收到指导：CI PG 设施置顶（Docker 方案废弃，conda 本机 PG16）；env-audit 修复批准；eslint 基线数字随配置提交；E2E 不提前。
- **CI PG 设施落地**：确认 25432 上运行实例为本人所起（/tmp scratch + trust 认证，与监工验证的密码口径不符）→ 停机迁移数据目录至 `~/.cache/stockdepth-ci-tools/pgdata`（稳定、脱离会话 scratch、不在 conda env 内），pg_hba host 改 scram-sha-256，角色密码置 `ci-disposable-password`（错误密码拒连已验证），`stockdepth_ci_admin` 在位。
- 新增 `scripts/ci/pg16-local.sh`：幂等 start（健康跳过）/stop/status/restart/url；全新 initdb 路径用隔离目录+25433 端口实测通过；stop→start 循环实测通过。
- 新增 `docs/refactor/notes/w4-ci-pg.md`（设施契约/启动/使用/运维）。
- **端到端验证**：`CI_POSTGRES_URL=postgres://stockdepth_ci:ci-disposable-password@127.0.0.1:25432/stockdepth_ci_admin node scripts/ci/test-integration.cjs` → 11/11 passed，28s，exit 0，临时库全部清理。
- **env-audit.py 修复**：删除不存在的 `apps/web/pnpm-lock.yaml` 路径引用（单行 + 注释），`python3 scripts/ci/env-audit.py` exit 0 验证通过。单独提交。
- eslint.config.mjs 及基线 B=48 已于上一轮提交（c9e9972，feat(lint)），PROGRESS 与提案附录均含数字；监工可见时或为提交前快照。
- 下一步：继续 Phase 3（F1 验证提交 → F4 按实证修正：ChatOpenAI/Azure 用 request_timeout、ChatAnthropic timeout 为 alias、ChatGoogle timeout 为真实字段；现有 openai-compatible 分支的 setdefault("timeout") 对 langchain-openai 1.7.1 实为无效代码，需修正）。

### 2026-12-31（监工第 2 轮指导后）
- 收到指导：schema 扫描器修复置顶（先于 Phase 3 剩余项）；裁决#2/#4/#5 批复；集成预备记录（apps/backend tsx devDep，收尾时做，本轮不执行）。
- 先收尾在途的 F6/F9（访问日志+请求超时，13add56）保持树干净，再转 schema 任务。
- **schema 扫描器**：勘察三处扫描点（同一正则 `/pgTable\(\s*['"]([^'"]+)['"]/g`）；发现 grep 行计数（24）与 JS 正则（32）差异源于跨行 `pgTable(` 调用——用精确正则复核两种布局均 32 表且集合一致。新增 scripts/lib/schema-tables.cjs + 6 个 fixture 单测；三处调用点切换；零表/缺源抛错防静默退化。验证 (a)(b)(c) 全过（见看板）。注：database-v2/integrity 经 tsx 运行动态 import('../lib/schema-tables.cjs')，CJS 命名导出经 cjs-module-lexer 可用。
- **F7 错误分类**（1812bed）与 **F6/F9**（13add56）细节见看板；两者均 live 冒烟 + suite 376 过。
- Phase 3 剩余（已批准）：F2 黑名单式静态收窄、F8 Dockerfile 3.11 对齐——下一步实施。
- 待办（监工排期）：集成时复跑 lint 下调 --max-warnings（裁决#4）；Phase 4 runbook+ADR 收编 node22/.env 门禁说明（裁决#2）；收尾 apps/backend 加 tsx devDep（集成预备#5）。
- **Phase 3 收尾完成**：F2 黑名单收窄（bad9416）+ F8 Dockerfile 3.11（15858b2）。F2 首版 translate_path 漏了 path 参数（TypeError）且误伤 `~/.local` 祖先隐藏目录——修正为「仅对服务相对路径判定」并补 23 单测 + live 冒烟（源码/pycache/.env→404，viewer 资产/api→200，0 traceback）。审计文档 §7/§9 已回写实施状态与提交号。test-python **399 passed**。Phase 3（F1–F9）全部落地，wire 零变更。
- 下一步：Phase 4a 文档（ARCHITECTURE.md 重写、docs/adr/、runbook），随后 4b E2E 冒烟。
### 2026-12-31（监工第 5 轮指导后）
- 注：第 3/4 轮消息原文未送达本会话，第 5 轮已完整转述三项待办要求，按转述执行。
- **pg16-local.sh 自愈**（待办 #1）：重写脚本，start/status 统一走 ensure_facility（角色/库/密码三断言+自动重建，修复只碰 stockdepth_ci 角色与 stockdepth_ci_admin 库）。实测三路径（删库重建/密码重置/角色分支纵深防御）+ 自愈后集成 11/11。发现并记录：PostgreSQL 保护引导角色不被 DROP/REASSIGN（角色缺失误操作不可达）；本机实例存在 stockdepth_w1..w4 迁移库（非 W4 所为，未触碰，已上报待裁决 #7）。
- 下一步：F11（待办 #2，已批准）→ Phase 4b E2E（待办 #3）。
