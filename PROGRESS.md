# PROGRESS — W4 平台质量工人

分支：`refactor/w4-platform`（worktree：`~/.local/share/opencode/worktree/37c500/w4-platform`）
所有权：`apps/api/**`、`scripts/**`、`docs/**`（契约文档除外）、`deploy/**`、`.github/**`、根目录配置。
环境：DB `stockdepth_w4`@127.0.0.1:15432（PG 16.6，用户 joe，隧道正常）；端口 web 3104 / backend 8104 / api 8109；`ANALYSIS_WORKER_MOCK=true`。

## 看板

### 进行中
- [2026-12-31] Phase 3：Python 引擎保守加固（按 w4-python-audit.md §7 顺序，待基线提交后开工）
- [2026-12-31] Phase 4：ARCHITECTURE.md 重写 + ADR + runbook + E2E 冒烟

### 阻塞
（无）

### 已完成
- [2026-12-31] **Phase 1a CI 基线审计**：7 项脚本全过（含环境补齐），1 项真实代码问题（env-audit.py）。→ `docs/refactor/notes/w4-baseline.md`
- [2026-12-31] **Phase 1b Python 引擎审计**：模块结构/wire 协议清单/配置/错误/日志/HTTP 客户端 + 10 项发现（F1–F10）。→ `docs/refactor/notes/w4-python-audit.md`
- [2026-12-31] **Phase 1c Python 运行时**：conda-forge sd311（3.11.18）+ hash 锁安装成功；test-python.py 360+83 全过。3.14 未验证（无锁覆盖，不冒进）
- [2026-12-31] **Phase 2a lint 提案**：→ `docs/refactor/notes/w4-lint-proposal.md`（含附录 A 落地数字）
- [2026-12-31] **Phase 2b lint 落地**：根 eslint.config.mjs（flat，ratchet --max-warnings 48）+ 根 package.json 聚合脚本（lint/check:all/test:*）。**基线 B=48**（web 12/backend 10/workers 16/core 10）
- [2026-12-31] **Phase 2c CI**：ci.yml 新增 lint job 并纳入 required；既有 job 结构未动

### 待监工裁决
1. **test-integration.cjs 的 CI 库要求**：脚本硬断言 `CI_POSTGRES_URL` 必须为用户 `stockdepth_ci`、库 `stockdepth_ci_admin`、PG16、显式非 5432 端口。工人 scratch 库（`joe@stockdepth_w4`）天然不满足。本 worktree 处置：conda-forge PostgreSQL 16.16 用户态实例（127.0.0.1:25432，角色 stockdepth_ci）满足脚本自身契约，**未改脚本断言、未触碰远端**；11 套件全过。W2 跑同一脚本需要同样设施（或监工提供共享 CI PG 服务）。请确认此方案或给替代。
2. **CI 脚本的 Node22/无 .env 硬门禁 vs 本机 node v24 + 必配 .env**：基线运行采用「node22（官方 tarball ~/.local/node22）+ 运行期把 .env 移出仓库（trap 恢复）」按脚本原样运行。注意 hold 文件不能放仓库内（`.env.*` 命名会命中 cleanCheckout 检查）。是否长期保留该约束请裁决。
3. **env-audit.py 引用不存在的 `apps/web/pnpm-lock.yaml`**（git 从未跟踪该文件）：脚本腐化，phase0-audit workflow 当前必失败。最小修复在 scripts/** 所有权内，但涉及既有 CI 语义，先记录不改，请裁决修法（删该路径 vs 容忍缺失 vs 补文件）。
4. **lint 基线中 2 条可自动修复的 prefer-const 位于 apps/web**（progress-events.ts:21、middleware.ts:55）：W1 所有权，W4 不代改；W1 修复后基线可降 48→46。其余 46 条分布在四包，建议各包工人在自己域内消化（或监工统一排期）。
5. **Python 加固待裁决项**（w4-python-audit.md §9）：F8 Dockerfile 3.12→3.11 对齐（涉部署镜像）；F2 静态服务白名单化（或更保守的黑名单式收窄）请指示。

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