# W4 · 既有 CI 脚本基线审计（Phase 1a）

日期：2026-12-31 · 运行环境：W4 worktree（refactor/w4-platform 分支）
结论速览：**7 项可运行脚本全部通过**（含 workaround 的环境补齐）；**1 项真实代码问题**（env-audit.py 引用不存在文件）；其余失败/受限均为环境缺件，已逐项记录。

## 0. 本机环境与补齐措施

| 项 | 本机事实 | CI 脚本要求 | 补齐措施 |
| --- | --- | --- | --- |
| Python | 系统 3.10.12；conda base 3.14.10；无 3.11/3.12/3.13 | 恰好 3.11（test-python/env-check/env-install 硬校验） | conda-forge 建 `sd311` = Python 3.11.18；`pip install --require-hashes -r apps/api/requirements-ci.lock` + `pip install --no-deps --no-build-isolation ./apps/api` 成功，`pip check` 无冲突 |
| Node | 系统 v24.15.0 | 恰好 22（runtime.cjs/build-web.cjs 硬校验） | conda node22 安装失败（pkgs 缓存 `.partial` rename 报错）→ 改用官方 tarball `node-v22.24.0-linux-x64` 解到 `~/.local/node22` |
| pnpm | 12.11.2（corepack shim） | 与 packageManager 一致 | 无需处理；node22 下 shim 正常 |
| PostgreSQL 16 | 隧道库 `joe@stockdepth_w4`（远端 PG 16.6）；Docker daemon 无权限（用户不在 docker 组、无免密 sudo） | test-integration 硬断言：用户 `stockdepth_ci`、库 `stockdepth_ci_admin`、PG≥16<17、显式非 5432 端口 | conda-forge `postgresql=16`（16.16）用户态 initdb，127.0.0.1:25432 启动，建角色/库；`CI_POSTGRES_URL=postgres://stockdepth_ci@127.0.0.1:25432/stockdepth_ci_admin` |
| Chromium 系统库 | 缺 libasound2/libnspr4/libnss3（ldd 仅缺这 5 个 so）；无 root apt（`--with-deps` 需 sudo） | playwright chromium 可启动 | `apt-get download` + `dpkg -x` 用户态解包到临时目录；经 `FRONTEND_CHROMIUM` 钩子注入 wrapper（runtime.cjs 的 environment() 白名单不传递 LD_LIBRARY_PATH，必须走 wrapper） |
| .env 门禁 | worktree 必须持有 .env（DB/凭据） | cleanCheckout 要求根/apps/web/apps/workers 无 `.env`/`.env.*`（.env.example 除外） | 运行期把 .env 移到仓库外（/tmp hold），trap 恢复；**注意 hold 文件不能放仓库内**（`.env.baseline-hold` 会命中 `.env.*` 检查——首次运行即因此失败） |
| 网络 | 代理 127.0.0.1:17890；pypi/npmjs/anaconda 可达 | – | – |

## 1. 逐项结果

| # | 脚本 | 结果 | 耗时 | 说明 |
| --- | --- | --- | --- | --- |
| 1 | `scripts/ci/env-audit.py` | ❌ **FAIL（真实代码问题）** | <1s | `FileNotFoundError: apps/web/pnpm-lock.yaml`——脚本清单引用了 git 从未跟踪的文件（仓库只有根 pnpm-lock.yaml）。属脚本腐化，非环境缺件。exit=1 |
| 2 | `scripts/ci/env-check.py` | ⚠️ 系统运行时 FAIL / 合规运行时 **PASS** | <1s | 系统（py3.10/node24）按设计抛 `CI requires Python 3.11`；sd311+node22 下输出 `{"node":"v22.24.0","packageManager":"pnpm@12.11.2","python":"3.11.18"}` |
| 3 | `scripts/ci/env-install.py` | ⛔ 未直接运行（门禁互斥）→ **手工复刻成功** | ~6min | 脚本要求无 .env 的干净克隆 + py3.11 + node22；其 Python 步骤已逐步手工复刻（venv→hash 安装→pip check）全绿。node 步骤等价于已完成的 `pnpm install --frozen-lockfile`（lockfile up to date） |
| 4 | `scripts/ci/test-python.py` | ✅ **PASS** | 16s（pytest 13.04s） | **360 passed, 1 deselected, 83 subtests passed, 10 warnings**；离线护栏生效无外联；warnings 为未知模型名 RuntimeWarning（测试夹具故意用未来模型名） |
| 5 | `scripts/ci/test-frontend.cjs --install-browser --with-deps` | ❌ FAIL（环境缺件） | 1s | `--with-deps` 需 sudo apt（无免密 sudo）。`--install-browser`（不带 deps）✅ exit 0（chromium 已缓存） |
| 6 | `scripts/ci/test-frontend.cjs`（13 套件） | ✅ **PASS** | 161s | `{"suite":"frontend","group":"all","count":13,"status":"passed"}`；需 node22 + .env 移开 + chrome wrapper（见 §0） |
| 7 | `scripts/ci/test-security.cjs` | ✅ **PASS** | 4s | 5 套件全过：model-key 加密/脱敏/读取器、admin 初始化（4 TAP 子测试）、worker 请求退避（变更不重放）、报告脱敏/租约清理；`{"suite":"security","count":5,"status":"passed"}` |
| 8 | `scripts/ci/test-integration.cjs` | ✅ **PASS** | 30s | 11 套件全过（database-v2、database-integrity、worker-stability stage1、report-sync stage2、crash-recovery、admission stage3、admin-concurrency、model-availability、resume-with-models、scheduled-analysis-retry、key-migration/retention）；`{"suite":"integration","count":11,"status":"passed"}` + 临时库全部 drop。**前提**：本地一次性 PG16（§0），脚本自身断言不满足工人 scratch 库（已上报待裁决 #1） |
| 9 | `scripts/ci/build-web.cjs` | 见 §2 补录 | – | node22 + .env 移开；生产构建 |
| 10 | `scripts/ci/test-all.py` | 见 §2 补录 | – | env-check + test-python + test-frontend 串联 |

## 2. 补录（build-web / test-all）

| # | 脚本 | 结果 | 耗时 | 说明 |
| --- | --- | --- | --- | --- |
| 9 | `scripts/ci/build-web.cjs` | ✅ **PASS** | 43s | node22 + .env 移开；`next build` 生产构建成功（exit 0，`ƒ (Dynamic) server-rendered on demand`） |
| 10 | `scripts/ci/test-all.py` | ✅ **PASS** | 174s | env-check（py3.11.18/node22/pnpm12.11.2）→ test-python（360+83）→ test-frontend（13 套件）串联全绿 |

> 注：test-all 与 build-web 均需在「.env 移出仓库 + node22 在 PATH」下运行（同 §0/§4）。build-web 的 43s 为有构建缓存的暖启动；CI 冷克隆会更长（workflow 给 15min 上限）。

## 3. 失败分类汇总

**真实代码问题（1）**
- `env-audit.py` 引用不存在的 `apps/web/pnpm-lock.yaml`（git ls-files 证实从未跟踪）。phase0-audit.yml 的 workflow_dispatch 任务在当前仓库状态下必然失败。最小修复属 scripts/** 所有权，但涉及既有 CI 语义 → 已列「待监工裁决 #3」，先记录不改。

**环境缺件（本机，非代码）**
- 无 Python 3.11（已建 sd311）；无 Node 22（已装官方 tarball）；无 root（`--with-deps`、docker、系统库安装均受限，已用户态绕过）；Docker daemon 无权限（PG16 用 conda 用户态实例替代）。

**设计性门禁（按现状保留）**
- runtime.cjs 的 Node22 硬校验与无 .env 干净克隆要求；test-integration 的 `stockdepth_ci` 专属角色断言；test-python 的 3.11 精确匹配。这些使 CI 脚本无法直接在工人 worktree 原样运行，需要上述 workaround 或监工提供专用 CI 设施。

## 4. 复现要点（给监工/后续工人）

```bash
# 1) 运行时候补（一次性）
#    - conda-forge: python=3.11 → ~/miniconda3/envs/sd311（含 requirements-ci.lock hash 安装）
#    - 官方 tarball: node v22 → ~/.local/node22
#    - conda-forge: postgresql=16 → ~/miniconda3/envs/sdpg16，initdb 后 127.0.0.1:25432 起库
#      （角色 stockdepth_ci / 库 stockdepth_ci_admin，pg_hba host trust，仅本机一次性）
# 2) 环境变量
export PATH=~/miniconda3/envs/sd311/bin:$HOME/.local/node22/bin:$PATH
export FRONTEND_CHROMIUM=<wrapper 脚本：注入 LD_LIBRARY_PATH 后 exec chrome>
# 3) .env 必须移到仓库外（含 .env.* 命名都不行），运行完恢复
# 4) 依次：
node scripts/ci/test-frontend.cjs          # 需 wrapper；首次先 --install-browser
node scripts/ci/test-security.cjs
CI_POSTGRES_URL=postgres://stockdepth_ci@127.0.0.1:25432/stockdepth_ci_admin node scripts/ci/test-integration.cjs
node scripts/ci/build-web.cjs
~/miniconda3/envs/sd311/bin/python scripts/ci/test-python.py
```