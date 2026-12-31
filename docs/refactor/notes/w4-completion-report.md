# W4 平台质量 · 全阶段完成报告

日期：2026-12-31 · 分支：`refactor/w4-platform`（**本报告提交后冻结，待集成**）
工人：W4 · 监工验收：第 9 轮 E2E 认可；本报告为第 9 轮收尾交付物 (2)。

## 1. Phase 1 — 审计与基座

| 交付 | 位置 | 要点 |
| --- | --- | --- |
| CI 基线审计 | `docs/refactor/notes/w4-baseline.md` | 7 项脚本全过（含环境补齐措施）；env-audit.py 真实代码问题（已修 a6afb51）；失败分类「环境缺件 vs 代码问题」 |
| Python 引擎审计 | `docs/refactor/notes/w4-python-audit.md` | 模块结构、**wire 协议清单（CONTRACTS §2 冻结参考）**、配置/错误/日志/HTTP 客户端盘点、F1–F11 发现与处置状态 |
| Python 运行时 | conda `sd311`（3.11.18） | requirements-ci.lock hash 安装 + pip check 全绿；3.14 不验证（无锁覆盖）并记录 |
| 环境事实 | 同上 | 系统 py3.10/node24、无 docker 权限、Chromium 缺库——全部用户态补齐并文档化 |

## 2. Phase 2 — 工程规范（lint/CI）

| 交付 | 提交 | 要点 |
| --- | --- | --- |
| lint 提案 | `docs/refactor/notes/w4-lint-proposal.md`（+附录 A 落地数字） | 规则集/ratchet/每包差异；供应链警示（非 scoped `eslint-plugin-next` 仅 0.0.0 占位，禁用） |
| ESLint flat 基线 | c9e9972 | 根 `eslint.config.mjs`：@eslint/js + typescript-eslint recommended + @next core-web-vitals；**ratchet `--max-warnings 48`**（web 12/backend 10/workers 16/core 10）；TS 文件关基础 no-undef/no-unused-vars（typescript-eslint 指引） |
| 根聚合脚本 | c9e9972 | `lint`、`check:all`（三包 tsc）、`test:python/frontend/security/integration/offline` |
| CI lint job | 4122e73 | ci.yml 新增 lint job 入 required；既有 job 结构未动；pnpm store 缓存复用 |

## 3. Phase 3 — Python 引擎保守加固（wire 零变更）+ 平台设施

| 项 | 提交 | 内容 |
| --- | --- | --- |
| F1 | 830d5cd | Alpha Vantage (5,30)s 超时 + 瞬时错误 1 次有界重试 |
| F4 | 93ea846 | 四家族 LLM 客户端 timeout=600 回退默认（alias 实证修正；caller 显式值优先） |
| F3 | 89b5fb5 | /api/start body 2MiB 上限（HTTP/1.0 关连语义安全） |
| F5 | db05f08 | `runtime_env.py` 集中校验 fail-fast（server/runner 启动点名报错） |
| F7 | 1812bed | 错误分类 quota/rate_limit/upstream/validation/internal；internal 泛化+服务日志；runner 日志 category 后缀（失败标记保留） |
| F6+F9 | 13add56 | 访问日志一行式（ISO 时间戳+状态+耗时，不记 body/凭据）；60s 请求超时 |
| F2 | bad9416 | 静态服务黑名单收窄（.py/__pycache__/隐藏文件；仅服务相对路径判定） |
| F8 | 15858b2 | Dockerfile python:3.11-slim 对齐 |
| F11 | f6c1f4e | 默认 bind 0.0.0.0→127.0.0.1（空值回退；Dockerfile 显式设置不受影响） |
| CI PG 设施 | 8fde119 + 059d1a5 | conda PG16.16 用户态实例（25432，stockdepth_ci/scram）+ `pg16-local.sh` 幂等管理 + **自愈断言**（角色/库/密码缺失自动重建，防 W3 式 LIKE 通配误删事故）；integration 11/11 实证 |
| schema 扫描器 | 296e116 | `scripts/lib/schema-tables.cjs` 双布局健壮扫描（W3 拆分支集成阻断项）；32 表集合一致；fixture 单测 6/6 |

测试增长：360 → **403 passed** + 83 subtests（runtime_env +8、错误分类 +8、静态收窄 +23、bind 默认 +4），每步 test-python 全绿。

## 4. Phase 4 — 文档与 E2E

| 交付 | 提交 | 内容 |
| --- | --- | --- |
| ARCHITECTURE.md 重写 | 5a46b8f（+F10 补注） | 服务图/请求路径/鉴权/32 表分域/端口环境矩阵/部署/门禁/故障排查（含隧道） |
| ADR ×5 + 索引 | 5a46b8f | 001 lint ratchet · 002 用户态 CI PG16 · 003 CI 运行时门禁与本地复现 · 004 Python 加固政策 · 005 布局健壮 schema 清单 |
| runbook | 5a46b8f | 部署/备份/回滚/隧道/CI 设施/E2E/事故速查/巡检 |
| E2E 冒烟 | f05c908 + 2d2c47c | 单命令 `node scripts/ci/e2e-smoke.cjs`；10 步浏览器流；**run 6/7 两次 18/18 全绿**；证据 `w4-e2e-smoke.md` + `w4-shots/` 7 图；DB 纪律（精确库名守卫、无 LIKE/DROP） |

## 5. 最终门禁证据汇总（2026-12-31 终验）

| 门禁 | 结果 | 证据 |
| --- | --- | --- |
| `pnpm check:all`（web/workers/backend tsc） | ✅ exit 0 | 终验复跑 |
| `pnpm lint`（ratchet） | ✅ **48 warnings = 基线**，exit 0 | 终验复跑；基线 48 → 当前 48（apps/web 2 条 prefer-const 待 W1 消化后可降 46） |
| `scripts/ci/test-python.py` | ✅ **403 passed + 83 subtests**（12.3s） | 终验复跑；历程 360→368→376→399→403 |
| `test-integration.cjs` | ✅ **11/11**（29s，本机 PG16 设施；自愈修复后复跑） | w4-baseline.md / PROGRESS |
| E2E 冒烟 | ✅ **run 6 + run 7 均 18/18**，status: passed | w4-e2e-smoke.md §3/§6 |
| 前端 13 套件 / security 5 套件 / build-web / test-all / env-check | ✅ 全过 | w4-baseline.md |
| env-audit.py | ✅（修复后 exit 0） | a6afb51 |

## 6. 留给团队的环境资产（均文档化）

- conda `sd311`（py3.11.18 + hash 锁依赖）、`~/.local/node22`（v22.24.0）、conda `sdpg16` + `scripts/ci/pg16-local.sh`（CI PG16 设施，自愈）。
- Chromium 缺库宿主：deb 用户态解包 + `FRONTEND_CHROMIUM` wrapper（w4-baseline.md §0/§4）。
- CI 脚本本地复现规程（ADR-003）：node22 + .env 移出仓库（hold 文件不得在仓库内）。

## 7. 开放事项（移交/待集成期）

1. **lint 48 条按包消化**（W1 web 12 / W2 backend 10 / W3 workers 16 + core 10；Phase 3 目标清零）→ 集成时 W4 复跑并下调 `--max-warnings` 至实际值。
2. **apps/backend 加 tsx devDependency**（根 lockfile；第 2 轮承诺，集成期做）。
3. **全量门禁矩阵**（集成期）：typecheck×3 / 前端 13 / security / integration / build-web / test-python / E2E / lint。
4. 待裁决 #6：schema-tables fixture 单测是否挂 CI（现独立可跑；integration 套件已间接覆盖扫描器）。
5. 备忘 #8：工人 .env 需补 STRIPE 占位符（backend 模块加载依赖；W4 已补自己的）。
6. F2 白名单化、runner JSON lines：如需要另出 ADR（当前保守方案已获批）。

## 8. 冻结声明

本报告随附提交完成后，**分支 `refactor/w4-platform` 冻结待集成**；后续仅响应监工集成指令（合并冲突解决、集成期任务 §7.1–7.3）。W1–W3 集成顺序按 plan：W3 → W2 → W4 → W1；W4 集成点负责复跑 lint 下调 ratchet 与全量门禁矩阵。