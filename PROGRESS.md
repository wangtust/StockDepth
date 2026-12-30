# PROGRESS — W4 平台质量工人

分支：`refactor/w4-platform`（worktree：`~/.local/share/opencode/worktree/37c500/w4-platform`）
所有权：`apps/api/**`、`scripts/**`、`docs/**`（契约文档除外）、`deploy/**`、`.github/**`、根目录配置。
环境：DB `stockdepth_w4`@127.0.0.1:15432（PG 16.6，用户 joe，隧道正常）；端口 web 3104 / backend 8104 / api 8109；`ANALYSIS_WORKER_MOCK=true`。

## 看板

### 进行中
- [2026-12-31] Phase 3：Python 引擎保守加固（F1 alpha-vantage 超时已改待验证提交；F4 客户端超时实证修正进行中）
- [2026-12-31] Phase 4：ARCHITECTURE.md 重写 + ADR + runbook + E2E 冒烟（E2E 按监工指示不提前）

### 阻塞
（无）

### 已完成
- [2026-12-31] **CI PG 设施（监工置顶）**：conda sdpg16 PG16.16 本机实例迁移至稳定目录 `~/.cache/stockdepth-ci-tools/pgdata`，scram-sha-256 + `stockdepth_ci`/`ci-disposable-password`/`stockdepth_ci_admin`@127.0.0.1:25432；幂等脚本 `scripts/ci/pg16-local.sh`（start/stop/status/restart/url，健康跳过，全新 initdb 路径已隔离验证）；文档 `docs/refactor/notes/w4-ci-pg.md`；**实跑 test-integration.cjs 11/11 通过（28s，exit 0）**。监工已广播 URL 给 W2。
- [2026-12-31] **env-audit.py 最小修复（监工批准）**：移除不存在的 `apps/web/pnpm-lock.yaml` 引用，脚本恢复 exit 0（基线失败已先行记录于 w4-baseline.md）。
- [2026-12-31] **Phase 1a CI 基线审计**：7 项脚本全过（含环境补齐），env-audit 原失败已修复。→ `docs/refactor/notes/w4-baseline.md`
- [2026-12-31] **Phase 1b Python 引擎审计**：模块结构/wire 协议清单/配置/错误/日志/HTTP 客户端 + 10 项发现（F1–F10）。→ `docs/refactor/notes/w4-python-audit.md`
- [2026-12-31] **Phase 1c Python 运行时**：conda-forge sd311（3.11.18）+ hash 锁安装成功；test-python.py 360+83 全过。3.14 未验证（无锁覆盖，不冒进）
- [2026-12-31] **Phase 2a lint 提案**：→ `docs/refactor/notes/w4-lint-proposal.md`（含附录 A 落地数字）
- [2026-12-31] **Phase 2b lint 落地（已提交 c9e9972）**：根 eslint.config.mjs（flat，ratchet --max-warnings 48）+ 根 package.json 聚合脚本（lint/check:all/test:*）。**基线 B=48**（web 12/backend 10/workers 16/core 10）
- [2026-12-31] **Phase 2c CI（已提交 4122e73）**：ci.yml 新增 lint job 并纳入 required；既有 job 结构未动

### 待监工裁决
1. ~~CI PG 设施~~ **已裁决并落地**（2026-12-31 第 1 轮指导）：conda 本机 PG16 方案，见「已完成」与 w4-ci-pg.md。
2. **CI 脚本的 Node22/无 .env 硬门禁 vs 本机 node v24 + 必配 .env**：基线已按「node22 tarball + trap 移开 .env」原样运行（监工批准）；长期约束修订提案按要求 Phase 2 文档出——**lint 提案已含此节，其余 CI 门禁修订提案待办**，请指示是否单独立卷。
3. ~~env-audit.py~~ **已裁决并修复**（单独 commit，见「已完成」）。
4. **lint 基线中 2 条可自动修复的 prefer-const 位于 apps/web**（progress-events.ts:21、middleware.ts:55）：W1 所有权，W4 不代改；W1 修复后基线可降 48→46。其余 46 条分布在四包，建议各包工人在自己域内消化（或监工统一排期）。
5. **Python 加固待裁决项**（w4-python-audit.md §9）：F8 Dockerfile 3.12→3.11 对齐（涉部署镜像）；F2 静态服务白名单化（或更保守的黑名单式收窄）请指示。F1/F4 属 apps/api 内保守加固，按已批准方向继续（见日志）。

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