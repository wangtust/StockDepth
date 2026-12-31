# W4 · ESLint/Lint 基线提案（Phase 2a，CONTRACTS §8）

日期：2026-12-31 · 状态：**提案（默认方向已获监工预批准）** · 落地后基线数字回写 PROGRESS.md

## 1. 目标

- 为 monorepo 建立可运行的 lint 基线：先报告现状，再对**新增违规**即时失败（ratchet），避免一次性全仓格式化巨 diff。
- 不改变任何运行时代码行为；lint 只读。
- 与既有 CI 结构兼容：新增独立 lint job，不动既有 job。

## 2. 依赖选择（根 devDependencies，`pnpm add -Dw`）

| 包 | 版本 | 理由 |
| --- | --- | --- |
| `eslint` | `9.39.5`（maintenance 线） | flat config 成熟稳定线。**不用 10.17.0**：新大版本、插件兼容面未经本仓库验证；typescript-eslint 官方 peer 同时支持 9/10，后续升级零配置成本 |
| `typescript-eslint` | `8.79.0` | 提供 parser + plugin + `recommended` 配置；peer 支持 eslint ^9、TS >=4.8.4 <6.1.0（本仓库 TS 5.9.3 ✓） |
| `@next/eslint-plugin-next` | `15.5.28`（与 `next` 精确同版） | 提供 core-web-vitals 规则。**供应链警示**：非 scoped 的 `eslint-plugin-next` 在本 registry 只有 `0.0.0` 占位版本（疑似抢注/未同步），**禁止安装**；Next 官方已迁移到 `@next/` scope（eslint-config-next@16 亦依赖它） |
| `globals` | `17.x` | 浏览器/Node 全局变量定义 |
| `@eslint/js` | `9.39.5` | JS recommended 基础规则 |

不引入：Prettier（CONTRACTS §8：由监工裁决，默认不引入以避免全仓格式化）、type-checked lint（`projectService`，慢；留作后续选项）、eslint-plugin-import/react-hooks 等（首批最小化，见 §6 扩展路径）。

## 3. 配置布局

单一根 `eslint.config.mjs`（flat config），按包 `files` 分段：

```
eslint.config.mjs            # 根：全局 ignores + 基础规则 + 每包覆盖
  ├─ 基础（所有 TS/TSX）：@eslint/js recommended + tseslint recommended，全部 severity=warn
  ├─ apps/web/**：+ @next/next core-web-vitals 规则子集（warn），browser+node globals
  ├─ apps/backend/**、apps/workers/**、packages/core/**：node globals（workers 另加 tsx 运行特征无特殊规则）
  └─ 忽略：node_modules、.next*、dist、var、coverage、**/migrations/**（生成 SQL 无关）、
            apps/web/public、静态资源、*.d.ts 生成物
```

**范围决策（保守）**：首批只 lint 四个 TS 包的 `.ts/.tsx`；`scripts/**`（CJS Node 脚本，含 CI 测试器）与 `apps/api`（Python）不在首批。理由：CJS 脚本风格历史包袱大，首批纳入会制造大量噪音违规、污染基线；Python 侧工具链（ruff 等）另案。`scripts/**` 纳入作为 §6 扩展项。

**severity 全部 warn 的原因**：ratchet 依赖 `--max-warnings=N` 计数；若设 error 则单条违规即失败、无法表达「基线 N 条」语义。

## 4. ratchet 策略

1. 首次落地运行 `eslint . --format json` 统计当前违规总数 = **基线 B**（分全局与分包记录）。
2. 根 `package.json`：
   - `"lint": "eslint . --max-warnings <B>"` —— 新增违规 ⇒ 总数 > B ⇒ 退出非零 ⇒ CI 失败。
   - `"lint:count": "eslint . --format json --output-file ... "` 辅助脚本（或文档化一行命令）供重算基线。
3. **只降不升**：修复违规后把 `<B>` 调低（提交中体现）；任何人不得调高基线数字（监工巡检项）。
4. CI：`.github/workflows/ci.yml` 新增 `lint` job（setup-ci 复用 pnpm store 缓存），`required` job 的 needs 列表加入 lint。
5. 升级路径：当 B 降到 0 时，把规则 severity 批量升为 error 并移除 `--max-warnings`（一次性 chore 提交）。

## 5. 每包差异与预期噪音源

| 包 | 规则集 | 已知预期违规类型（落地时实测校准） |
| --- | --- | --- |
| apps/web（91 文件） | ts recommended + next core-web-vitals 子集 | `<img>`（next/no-img-element）、`<a>` 非 Link、exhaustive-deps 类（若纳入）、any 使用 |
| apps/backend（36） | ts recommended | 少量 any/未用变量 |
| apps/workers（15） | ts recommended | 同上 |
| packages/core（44） | ts recommended | schema 文件历史 any/未用导出 |

core-web-vitals 子集（首批，全部 warn）：`@next/next/no-img-element`、`no-html-element-for-link`（如插件提供）、`no-sync-scripts`、`no-title-in-document-head`、`no-unmedia-media`（按插件 15.5.28 实际导出裁剪，落地时以能加载为准）。**不纳入**需要类型信息或争议较大的规则。

## 6. 扩展路径（首批之后，需监工点头）

1. `scripts/**` CJS 纳入（js recommended + 少量自定义）。
2. type-checked 规则（`no-floating-promises` 等）单独 job，允许更慢。
3. eslint-plugin-react-hooks（registry 最新 7.1.1；与 React 19 兼容性先验证）。
4. Python 侧：ruff（独立提案，不与本 ESLint 基线耦合）。

## 7. 验证与回写

- 落地后运行：`pnpm lint`（含 --max-warnings）、CI lint job 本地等价命令。
- 基线数字（全局 + 分包 + Top 规则）写入 PROGRESS.md 与本文件附录。
- 既有门禁不受影响：lint job 独立，失败不阻塞其它 job 的本地复跑。

## 附录 A · 落地结果与基线数字（2026-12-31）

- 依赖已按 §2 安装（根 devDependencies；lockfile 同步更新）。
- 配置微调（相对提案的实测修正）：
  1. TS 文件关闭基础 `no-undef`（typescript-eslint 官方指引：对类型空间标识符误报，tsc 已检查）；
  2. TS 文件关闭基础 `no-unused-vars`（与 `@typescript-eslint/no-unused-vars` 重复计分 25 处，且对类型用法误判）；
  3. apps/web 关闭 `@next/next/no-html-link-for-pages`（规则假设 pages/ 目录，本项目为 app router）。
- **基线 B = 48**（`eslint . --max-warnings 48`，exit 0；47 时 exit 1，ratchet 生效验证）。
- 分包：apps/web 12 · apps/backend 10 · apps/workers 16 · packages/core 10。
- 分规则：`@typescript-eslint/no-unused-vars` 25 · `@typescript-eslint/no-explicit-any` 14 · `no-empty` 4 · `prefer-const` 2 · `no-case-declarations` 1 · `no-control-regex` 1 · `no-useless-escape` 1。
- 其中 2 条 `prefer-const` 可 `--fix` 自动修复，位于 `apps/web/lib/analysis/progress-events.ts:21`、`apps/web/middleware.ts:55` —— 属 W1 所有权，W4 不越界代改；W1 修复后可将基线降至 46。
- 运行耗时：全仓 lint ≈ 4s（node22）。CI lint job 已加入 `.github/workflows/ci.yml`（setup-ci 复用 pnpm store 缓存）。