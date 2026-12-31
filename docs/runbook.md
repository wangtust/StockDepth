# StockDepth 运维 Runbook

适用：2026-12 商用化改造后的 StockDepth 部署与运维。架构背景见根目录
[ARCHITECTURE.md](../ARCHITECTURE.md)；决策依据见 [docs/adr/](adr/README.md)；
工程契约见 `docs/refactor/CONTRACTS.md`（监工维护）。

> 安全红线（任何时候）：不得向生产/共享集群（`stockdepth`、`stockdepth_dev`、
> `stockdepth_v3_*`）执行写操作；不得把 `.env`、keyring、模型 API key 提交或
> 打印到日志；不得 `git push` 工人分支。

## 1. 服务与端口速查

| 服务 | 进程 | 默认端口 | 日志（托管模式） |
| --- | --- | --- | --- |
| Web 前端 | `next start`（apps/web） | 3000（`BASE_URL`） | `var/web.log` |
| 后端 API | `tsx src/server.ts`（apps/backend） | 8009（`BACKEND_HOST/PORT`） | `var/backend.log` |
| 分析引擎 | `python -m stockdepth.api.server`（apps/api） | 8008（`STOCKDEPTH_WEB_HOST/PORT`） | `var/api.log` |
| 分析 worker | `tsx src/analysis-worker.ts` | – | `var/analysis.log` |
| 行情 worker | `tsx src/market-worker.ts` | – | `var/market.log` |
| 模拟交易 worker | `tsx src/paper-trader-worker.ts` | – | `var/paper.log` |
| PostgreSQL | 外部 | 5432（开发隧道见 §5） | – |
| CI 专用 PG16 | `scripts/ci/pg16-local.sh` | 25432（仅本机） | `~/.cache/stockdepth-ci-tools/pg.log` |

引擎监听默认**仅回环**（`127.0.0.1:8008`，W4 F11 起；空值同样回退 loopback）。
需要外暴的部署必须显式 `STOCKDEPTH_WEB_HOST=0.0.0.0`（Dockerfile 已显式设置）
并同时设置 `STOCKDEPTH_WEB_PASSWORD` + 反向代理 TLS。

并行开发端口分配（改造期，plan §6）：监工 3100/8100/8108；W1 3101/8101；
W2 8102（web 3102）；W4 3104/8104/8109。

## 2. 部署

### 2.1 前置条件

- Node 22、pnpm 12.11.2（`packageManager` 锁定）、Python 3.11（引擎与 CI）。
- 根目录 `.env`（参照 `.env.example`，`chmod 600`）：数据库、`AUTH_SECRET`、
  初始管理员、引擎凭据、`STOCKDEPTH_MODEL_KEYRING`、SMTP、Stripe（按需）。
- `STOCKDEPTH_RUNTIME_BIN` 指向包含 python/node/pnpm/tsx 的 bin 目录
  （conda 环境即 `$CONDA_PREFIX/bin`）。
- 数据库可创建/迁移应用表；迁移目录 `apps/web/lib/db/migrations`（Drizzle，
  基线 0000–0048，此后只增不减，从 0049 起）。

### 2.2 托管栈（单机标准路径）

```bash
./bin/stockdepth build                          # 前端生产构建（web 必装前置）
./bin/stockdepth start api backend web analysis market paper
./bin/stockdepth status api backend web analysis market paper
./bin/stockdepth restart <services...>          # 改配置后
./bin/stockdepth stop <services...>
tail -f var/api.log var/web.log var/analysis.log
```

`bin/stockdepth`（→ `scripts/manage.py`）行为要点：

- `start/restart` 前先以 advisory lock 运行 `scripts/initialize-database.cjs`：
  迁移 + 表清单校验（扫描 schema 源文件，见 ADR-005）+ 初始管理员创建。
  **启动被阻止时先看它的输出**（连接、权限、迁移、表缺失都会在此暴露）。
- 进程 PID 记录在 `var/`，日志追加到 `var/<service>.log`；api 启动后探测
  `:8008`（401 质询也算存活）。
- 旧库（无 `__drizzle_migrations` 台账）会被拒绝启动——这是刻意的防误判；
  需要人工基线化台账时由监工/DBA 处理，不要绕过。

### 2.3 开发模式

```bash
pnpm --dir apps/backend dev        # 后端 :8009
pnpm --dir apps/web dev            # 前端 :3000（/api/* 反代到后端）
tsx apps/workers/src/analysis-worker.ts   # 各 worker 单独起
```

开发机若跑 CI 脚本（test-frontend/security/integration/build），需 Node 22 +
Python 3.11 + 移开 `.env` 的干净克隆语义——见 §6 与 ADR-003。

### 2.4 systemd（生产模板）

`deploy/systemd/` 提供分析 worker 与每日数据库同步的 service/timer 模板。
安装前：改运行用户与路径（模板用 `%h/StockDepth`）、确认 runtime bin、
先手动跑通一次同步（§3.1）。

### 2.5 引擎容器（可选）

`apps/api/Dockerfile`（python:3.11-slim，与 CI/锁文件一致）。容器内
`STOCKDEPTH_WEB_HOST=0.0.0.0` 已显式设置；对外暴露时务必设置
`STOCKDEPTH_WEB_PASSWORD` 并由反向代理加 TLS。

### 2.6 首次部署清单

1. `.env` 全量配置（含 keyring：`{"v1":"<随机32字节base64url>"}`）。
2. `./bin/stockdepth start ...` 成功（initialize-database 通过）。
3. 登录初始管理员 → Admin → Models 添加并**测试**模型配置（会产生真实
   模型调用，可能计费——测试前确认账号余额）。
4. Admin → System 设置全局/用户并发。
5. 跑一次分析任务验证全链路（worker → 引擎 → 报告入库）。
6. E2E 冒烟（§6.3）在预发库跑通。

## 3. 备份

### 3.1 数据库镜像（DATABASE_SYNC）

可选的每日镜像到**专用备份库**（同步会覆盖目标库应用数据，目标必须是专用库）：

```bash
./bin/sync-database --check    # 先体检：连通性、版本、工具链
./bin/sync-database            # 手动执行一次
```

- 直连模式必须 `DATABASE_SYNC_SSLROOTCERT` 且校验服务端证书；或走已验证
  主机密钥的 SSH 隧道（`DATABASE_SYNC_SSH_*`）。
- 目标库主版本 ≥ 源库；`pg_dump/pg_restore/psql` 版本需匹配源库。
- 替换前目标库会先备份；恢复在事务内执行；备份落在 gitignore 的
  `var/database-sync/`。
- systemd timer 模板：`deploy/systemd/stockdepth-database-sync.{service,timer}`
  （每日 03:00 Asia/Shanghai，Persistent）。装 timer 前先手动完成一次同步。
- 保留期 `DATABASE_SYNC_RETENTION_DAYS`（默认 14）。

### 3.2 密钥环（keyring）

- `STOCKDEPTH_MODEL_KEYRING` 与数据库备份**分开存放**（同介质即无意义）。
- 轮换：先向所有服务分发含新旧 key 的 keyring → 切换写入 key ID → 保留旧
  key 直至历史数据全部可解密/迁移。
- 迁移明文模型配置：`tsx scripts/model-key-migrate.ts`（默认 dry-run），
  所有 reader 就绪后 `STOCKDEPTH_MODEL_READERS_READY=true tsx scripts/model-key-migrate.ts --apply`。

### 3.3 引擎文件数据

`~/.stockdepth`（results/cache/memory）是运行产物与检查点：报告内容入库后
以数据库为准；文件丢失最坏情况是重跑分析（消耗模型额度）。检查点丢失影响
断点续跑，不影响已完成任务。

## 4. 回滚

### 4.1 代码回滚

- 迁移策略为**只增不减**（CONTRACTS §4：删列/删表/改类型属另一项目），
  因此**回滚代码通常不需要回滚数据库**——旧版本代码面对新 schema 仍可运行
  （新增表/列对旧代码透明）。
- 步骤：`git revert`/检出旧版本 → `./bin/stockdepth build`（前端有变时）→
  `./bin/stockdepth restart <services>` → 验证 health 与一条分析任务。
- 若新版本引入过 0049+ 迁移且迁移本身有问题：这是事故，按 §4.3 从镜像恢复，
  并通报监工（迁移缺陷需修，不得手改生产 DDL）。

### 4.2 单服务回滚

托管栈按服务独立重启：`./bin/stockdepth stop <svc> && <部署旧版> &&
./bin/stockdepth start <svc>`。worker 重启只会恢复对既有租约任务的监控
（见 systemd 模板注释），在途任务由租约过期机制兜底。

### 4.3 数据库恢复（从镜像）

1. 确认镜像库与时间点（`var/database-sync/` 或远端备份库）。
2. 停写服务（backend/worker/api）。
3. 用匹配版本的 `pg_restore` 恢复到目标库（恢复脚本在事务内执行、目标先备份）。
4. 起服务 → initialize-database 校验 → 冒烟。
5. 记录事故时间线；核对 `credit_transactions` 等流水表与账实。

## 5. 开发隧道运维（127.0.0.1:15432）

改造期开发库经监工维护的本地隧道访问：`127.0.0.1:15432 → 44.192.108.178:5432`，
带看门狗自动重启。工人侧规约：

```bash
# 连通性（不打印任何凭据）
(exec 3<>/dev/tcp/127.0.0.1/15432) && echo tunnel-open
node -e "/* 用 packages/core 的 postgres 驱动做 select 1 探活，凭据只从 .env 读 */"
```

- 连不上：重试数次；仍失败 → 在 PROGRESS.md 记 **BLOCKED-db**，继续做不依赖
  DB 的任务；**不要**自建隧道抢占 15432 端口。
- 隧道由监工维护；工人不碰远端集群凭据。
- CI 集成测试**不走**这条隧道，走本机 25432 专用设施（§6.2）。

## 6. CI 与本地质量设施运维

### 6.1 运行时（见 ADR-003 / w4-baseline.md）

- Python 3.11：conda env `sd311`（`requirements-ci.lock` hash 安装）。
- Node 22：`~/.local/node22`（官方 tarball）。
- Chromium 系统库缺失时：deb 用户态解包 + `FRONTEND_CHROMIUM` wrapper。
- CI 脚本要求干净克隆：运行期把根 `.env` 移出仓库（trap 恢复），hold 文件
  **不得**放在仓库内（`.env.*` 会命中检查）。

### 6.2 CI PostgreSQL 设施（见 ADR-002 / w4-ci-pg.md）

```bash
scripts/ci/pg16-local.sh start     # 幂等：健康则跳过
scripts/ci/pg16-local.sh status|stop|restart|url
# CI_POSTGRES_URL=postgres://stockdepth_ci:ci-disposable-password@127.0.0.1:25432/stockdepth_ci_admin
```

- 数据目录 `~/.cache/stockdepth-ci-tools/pgdata`；机器重启后需重新 start。
- 仅供 CI 集成测试；应用库严禁指向它。

### 6.3 E2E 冒烟（单命令）

```bash
node scripts/ci/e2e-smoke.cjs              # 完整流程：init→seed→backend:8104→web:3104→mock worker→playwright
node scripts/ci/e2e-smoke.cjs --reuse-build  # 跳过前端构建（迭代用）
```

对 `.env` 指向的 stockdepth_wN 库起真实 backend+web 进程，管理员登录→创建分析任务
（mock 引擎，不外呼模型/SMTP）→任务列表/详情报告→组合创建→手动交易→观察列表增删。
设计与证据：`docs/refactor/notes/w4-e2e-smoke.md`；截图 `docs/refactor/notes/w4-shots/`。
宿主缺 Chromium 系统库时按 `w4-baseline.md` §0 设 `FRONTEND_CHROMIUM` wrapper。

### 6.4 质量门禁

```bash
pnpm check:all        # 三包 tsc
pnpm lint             # ESLint ratchet（--max-warnings 基线，ADR-001）
pnpm test:python      # 引擎离线套件（需 python3.11 在 PATH）
pnpm test:security    # 安全回归
node scripts/ci/test-integration.cjs   # 需 CI_POSTGRES_URL（§6.2）
```

## 7. 事故速查

| 症状 | 先查 | 常见原因/处置 |
| --- | --- | --- |
| 服务起不来 | `var/<svc>.log`、initialize-database 输出 | DB 不可达（§5）、迁移失败、表清单校验失败（ADR-005：检查 schema 源是否完整） |
| api 就绪探测失败 | `var/api.log` | 端口被占、env 校验 fail-fast（错误会点名变量）、凭据未配 |
| 分析任务卡住 | `analysis_jobs.external_status/external_pid`、`var/analysis.log`、引擎 `web_runner.log`（失败时经 `/api/run/status` 尾部可见，含 category） | 模型配额/限流（引擎已分类 quota/rate_limit）、租约过期自动恢复 |
| 模型全部不可用 | Admin → Models 可用性、keyring 配置 | 配额耗尽（充值后 Test and restore）、keyring 缺失阻断加密读 |
| 注册收不到验证码 | SMTP 配置（QQ 邮箱授权码，非密码）、`var/backend.log` | 授权码过期/限流 |
| 前端 5xx/白屏 | `var/web.log`、`STOCKDEPTH_BACKEND_URL` | 后端未起/代理目标错误 |
| 集成测试库残留 | `psql -h 127.0.0.1 -p 25432 ... \dt` | 套件异常中断；drop 残留 `stockdepth_*` 临时库或整目录重建（§6.2） |

## 8. 例行巡检（建议每日/每周）

- 每日：镜像同步结果（§3.1）、`var/*.log` 错误扫描、分析任务失败率。
- 每周：磁盘（`~/.stockdepth`、`var/database-sync/`）、证书/隧道稳定性、
  CI 全绿（`phase1-reproducibility` workflow 可手动触发）、lint 基线未回升。
- 每次发布：§2.6 清单第 3–6 步 + 门禁全绿（plan §5）。