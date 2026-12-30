# PROGRESS — W4 平台质量工人

分支：`refactor/w4-platform`（worktree：`~/.local/share/opencode/worktree/37c500/w4-platform`）
所有权：`apps/api/**`、`scripts/**`、`docs/**`（契约文档除外）、`deploy/**`、`.github/**`、根目录配置。
环境：DB `stockdepth_w4`@127.0.0.1:15432（PG 16.6，用户 joe，隧道正常）；端口 web 3104 / backend 8104 / api 8109；`ANALYSIS_WORKER_MOCK=true`。

## 看板

### 进行中
- [2026-12-31] Phase 1a：既有 CI 脚本基线审计（逐项运行记录）
- [2026-12-31] Phase 1b：Python 引擎静态审计（wire 协议清单）
- [2026-12-31] Phase 1c：本机 Python 3.11 运行时搭建（conda）

### 阻塞
（无）

### 已完成
（暂无）

### 待监工裁决
1. **test-integration.cjs 的 CI 库要求**：脚本硬断言 `CI_POSTGRES_URL` 必须为用户 `stockdepth_ci`、库 `stockdepth_ci_admin`、PG16、显式非 5432 端口。工人 scratch 库（`joe@stockdepth_w4`）天然不满足。本 worktree 的处置：用本地 Docker 起一次性 `postgres:16` 容器（127.0.0.1:25432，容器内建 `stockdepth_ci` 角色）满足脚本自身契约，不改动脚本断言、不触碰远端。W2 跑同一脚本时同样需要此设施（或监工提供共享 CI PG 服务）。请确认此方案或给出替代。
2. **CI 脚本的 Node22/无 .env 硬门禁 vs 本机 node v24 + 必配 .env**：基线运行采用「conda node22 + 临时移开 .env（trap 恢复）」方式按脚本原样运行；是否长期保留该约束请裁决（影响 phase1-reproducibility workflow 的可复现性）。
3. **env-audit.py 引用不存在的 `apps/web/pnpm-lock.yaml`**（git 未跟踪该文件）：疑似脚本腐化，将先记录基线失败再提出最小修复（属 scripts/** 所有权，但涉及既有 CI 语义，报备裁决）。

## 日志

### 2026-12-31
- 读完 plan/CONTRACTS/ARCHITECTURE/README；确认环境：python3=3.10.12（系统）、conda base=3.14.10、node v24.15.0、pnpm 12.11.2、docker 29.1.4、隧道 15432 通、远端 PG 16.6。
- 注意：曾有一次 shell 输出带出 .env 连接串（含密码），未写入任何文件/提交；后续 .env 只取变量名不打印值。
- 下一步：建 PROGRESS 骨架并提交；后台创建 conda py3.11 + node22 环境、拉取 postgres:16 镜像；开始 apps/api 静态审计。