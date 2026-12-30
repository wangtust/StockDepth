# W4 · 本机 PostgreSQL 16 CI 设施（CONTRACTS §4，main be81a50）

日期：2026-12-31 · 属主：W4 · 状态：**已就绪并广播**（监工已把 CI_POSTGRES_URL 转给 W2/W3）

## 1. 设施契约

| 项 | 值 |
| --- | --- |
| 用途 | `scripts/ci/test-integration.cjs`（及其 stage1–3 套件）的专用 CI 数据库服务器 |
| 地址 | `127.0.0.1:25432`（仅回环；绝不暴露外网） |
| 角色 | `stockdepth_ci`（本地一次性实例，superuser；与仓库 CI 容器同名） |
| 密码 | `ci-disposable-password`（与 `.github/workflows/integration.yml` 容器一致的一次性口令，非机密） |
| 数据库 | `stockdepth_ci_admin`（脚本入口库；套件自建 `stockdepth_ci_v2_*` 等临时库并在 finally drop） |
| 版本 | PostgreSQL 16.16（满足脚本 `>=160000 <170000` 断言） |
| CI_POSTGRES_URL | `postgres://stockdepth_ci:ci-disposable-password@127.0.0.1:25432/stockdepth_ci_admin` |

## 2. 运行时与数据目录

- 二进制：conda env `sdpg16`（`conda create -y -n sdpg16 --override-channels -c conda-forge postgresql=16`）。**Docker 方案已废弃**（本机 docker.sock 无权限，监工 2026-12-31 裁决）。
- 数据/日志/socket：`~/.cache/stockdepth-ci-tools/`（`pgdata/`、`pg.log`、socket 目录）。不在 conda env 内，env 升级/重建不影响数据。
- 认证：host 连接 `scram-sha-256`（对齐官方 postgres:16 容器行为）；本机 unix socket `trust`（管理便利）。已验证错误密码被拒。
- 迁移记录：最初临时集群位于会话 scratch（/tmp/opencode/w4-setup/pgdata，trust 认证），2026-12-31 已停机迁移至上述稳定目录并改为 scram + 约定密码。

## 3. 启动/停止（幂等）

```bash
scripts/ci/pg16-local.sh start     # 健康则跳过；否则 initdb（首次）+ 启动 + 置密码/建库
scripts/ci/pg16-local.sh status    # 健康检查（TCP + scram 登录 + 入口库）
scripts/ci/pg16-local.sh stop      # pg_ctl stop -m fast
scripts/ci/pg16-local.sh restart   # stop + start
scripts/ci/pg16-local.sh url       # 打印 CI_POSTGRES_URL
```

可用环境变量覆盖：`SD_CI_PG_PORT`（默认 25432）、`SD_CI_PG_BASE`（默认 `~/.cache/stockdepth-ci-tools`）、`SD_CI_PG_USER`/`SD_CI_PG_PASSWORD`/`SD_CI_PG_DB`、`SD_CI_PGBIN`（sdpg16 bin 目录）。脚本可在任何 worktree 运行（路径均基于 `$HOME`）。

## 4. 使用方式（W2/W3）

```bash
# 前置：node22 与 python3.11 在 PATH（CI 脚本硬校验），根 .env 临时移出仓库（cleanCheckout 要求）
export PATH=~/miniconda3/envs/sd311/bin:$HOME/.local/node22/bin:$PATH
mv .env /tmp/hold/.env   # 运行完移回；注意 hold 文件不可放仓库内（.env.* 会命中检查）
CI_POSTGRES_URL=postgres://stockdepth_ci:ci-disposable-password@127.0.0.1:25432/stockdepth_ci_admin \
  node scripts/ci/test-integration.cjs
```

脚本自身断言（用户/库名/PG16/显式端口）由本设施原生满足，**无需修改任何 CI 脚本**。

## 5. 运维注意

- 该实例仅供 CI 集成测试；**禁止**把应用库（stockdepth_wN/生产）指向它，也禁止从它向任何远端集群转发。
- 套件运行会在实例上创建/删除临时库（`stockdepth_ci_v2_*`、`stockdepth_stage1_*` 等），结束后自动 drop；异常残留可用 `psql ... -c 'drop database ...'` 清理或整目录重建（`stop` 后删 `pgdata/` 再 `start`）。
- 机器重启后需重新 `start`（无系统级自启；如需常驻由监工决定）。
- 日志：`~/.cache/stockdepth-ci-tools/pg.log`。