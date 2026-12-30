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

## 3. 启动/停止（幂等 + 自愈）

```bash
scripts/ci/pg16-local.sh start     # 健康则跳过修复检查；否则 initdb（首次）+ 启动 + 自愈
scripts/ci/pg16-local.sh status    # 健康检查 + 自愈（发现缺失即修复并报告 repaired: ...）
scripts/ci/pg16-local.sh stop      # pg_ctl stop -m fast
scripts/ci/pg16-local.sh restart   # stop + start
scripts/ci/pg16-local.sh url       # 打印 CI_POSTGRES_URL
```

**自愈断言（2026-12-31 监工第 5 轮要求，起因为 W3 清理事故，见 §6）**：`start` 与 `status` 都会验证

1. **角色 `stockdepth_ci` 存在**——缺失时以单用户模式（`postgres --single`）重建（LOGIN + SUPERUSER + 约定密码）；
2. **库 `stockdepth_ci_admin` 存在**——缺失时自动重建（`OWNER stockdepth_ci`）；
3. **约定密码可用**——TCP 探测失败时经本机 trust socket 重置为 `ci-disposable-password`。

修复动作只涉及上述角色与库；实例上**其他任何数据库一律不动**。全部路径均实测：
删库→status 自动重建 ✓；密码漂移→status 自动重置 ✓；角色缺失→单用户重建分支在位
（实测发现 PostgreSQL 拒绝 DROP/REASSIGN 该引导角色「required by the database system」，
角色缺失在误操作下实际不可达，此分支属纵深防御）。自愈后复跑 test-integration **11/11 通过**。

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
- **清理临时库时严禁使用 `LIKE 'stockdepth_ci_%'` 之类前缀模式**：LIKE 中 `_` 是单字符通配符，该模式会匹配 `stockdepth_ci_admin` 引导库本身（2026-12-31 W3 清理事故即此成因，见 §6）。按套件创建时记录的库名逐个 drop。
- 机器重启后需重新 `start`（无系统级自启；如需常驻由监工决定）。
- 日志：`~/.cache/stockdepth-ci-tools/pg.log`。

## 6. 事故记录与观察（2026-12-31）

- **03:39–04:08 引导库被误删**（W3 上报的清理事故）：清理模式 `LIKE 'stockdepth_ci_%'` 因 `_` 通配符命中 `stockdepth_ci_admin`。本机设施随即受影响；`pg16-local.sh` 的自愈断言（§3）即为对该类事故的防御——删库后任意一次 `start`/`status` 即自动重建。W4 已按监工要求加固并实测。
- **W4 观察（未处置，报监工）**：本机 25432 实例上存在 `stockdepth_w1`、`stockdepth_w2`、`stockdepth_w3`、`stockdepth_w4` 四个**已完整迁移**的库（各 32 表 + 1 用户，疑似各工人 .env 的 admin 初始化产物）。这些库名属于各工人 scratch 库命名（正常应在远端隧道集群），出现在本机 CI 实例上原因不明——可能是事故窗口（隧道不可用）期间某处应急把工具指向了 25432。**W4 未触碰这些库**（自愈逻辑只管理 `stockdepth_ci` 角色与 `stockdepth_ci_admin` 库）。请监工核实归属并决定去留；若确认为残留，清理时逐个点名 drop（勿用前缀通配）。