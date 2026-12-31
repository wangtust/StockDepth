# W1 完成报告（前端体验改造 · 2026-12-31）

分支 `refactor/w1-frontend` · 所有权 `apps/web/**` + `docs/refactor/notes/w1-*.md` · 状态：**待集成 + 冻结**

## 1. 范围与结果

按 plan §3/§4/§5 与 CONTRACTS §5 完成三阶段改造；**功能零删减**（Phase 1a 审计清单为基线，逐页核对）。

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| Phase 1a | 全页面审计 + 13 冻结套件契约提取（`w1-audit.md`） | ✅ |
| Phase 1b | 设计基座：令牌补全（success/warning/info）、Skeleton/Tabs/Dialog+ConfirmDialog/Toast/StatCard/DataTable/Pagination/StatusBadge/RetryError、PageHeader 升级、`lib/api/client.ts`、轮询集中化 | ✅ |
| Phase 1c | `features/analysis` 范式域（types/api/hooks/format） | ✅ |
| Phase 2 | 8 页组重写：analysis 工作台 / dashboard 总览 / portfolio / stocks 列表+详情 / 账户三页 / public jobs 列表+详情（均「薄壳保留 + features 迁移」） | ✅ |
| Phase 3 | 管理端 7 页统一设计系统；响应式终检；dark mode 核对；lint 清零；before/after 截图；全量门禁 | ✅ |

## 2. 页面清单（重写后）

- 用户端：`/dashboard`（真实 KPI 总览）、`/dashboard/analysis`（composer/队列/报告 master-detail + 全屏读报）、`/dashboard/portfolio`（估值头 + Positions/Trades/AI runs tab + 动作栏）、`/dashboard/stocks`、`/dashboard/stocks/[id]`（决策历史 Dialog 化）、`/dashboard/general|security|activity`、`/public/jobs`、`/public/jobs/[publicId]`（Contents 锚点 + noindex 保留）。
- 管理端：`/admin` 及 users/accounts/jobs/jobs/[id]/models/pricing/system —— 展示层重组（StatCard/DataTable/令牌），**backendJson 调用路径/次序/次数逐页不变**（SSR fixture 消费精确）。
- 未动（裁决/范围）：landing 营销页（裁决 4）、pricing 用户页（非核心改造范围，仅随壳令牌化受益）。

## 3. 工程结果

- 目录：`app/` 薄壳 + `features/<domain>/{types,api,hooks,components}` + `components/ui` 设计系统 + `lib/{api,http}`（CONTRACTS §5.1/§5.2）。
- 数据层：SWR hook 约定、key 集中、轮询 `POLL_INTERVALS` + `liveInterval`、SSR initialPayload → fallbackData 衔接、变更 mutate/乐观更新（可见性切换）、幂等键手动交易与不确定交易重试原样保留。
- 四态：骨架/空态（EmptyState+引导）/错误（ErrorPresentation 安全文案+Retry）/成功（toast+内联）全覆盖；破坏性操作 ConfirmDialog（注销账户等）；冻结测试覆盖的 window.confirm 两点保留（测试契约债务）。
- a11y：dialog 焦点圈禁+ESC、表格 aria-sort/scope/sr-only caption、图标按钮 aria-label、状态徽章文字+颜色双载体、焦点环统一 ring token。
- 响应式：390 无横向滚动（用户端全页、管理端局滚）；套件五档（390/768/1440/1920/2560）+ 非锚定页 768/1024 补测溢出全 0。
- dark mode：语义令牌 light/dark 双套；工作区壳令牌化后 .dark 全壳一致（产品暂无切换器，属产品决策，未新增）。

## 4. 门禁证据（最终）

| 门禁 | 结果 |
| --- | --- |
| `pnpm --dir apps/web exec tsc --noEmit --incremental false` | exit 0 |
| `node apps/web/tools/run-frontend-tests.cjs`（13 套件直跑，与 CI 包装器同参数） | 13/13 PASS，runner=0 |
| 包装器本体（node22 + clean-checkout hold，监工批复 2 第二路径） | 13/13 PASS，FRONTEND_EXIT=0（160s） |
| `pnpm --dir apps/web exec next build` | exit 0 |
| E2E（backend:8101 + web:3101 + mock worker + seed 数据） | 登录→建任务→扣积分→完成→报告可读 ✅ |
| 截图 | `docs/refactor/notes/w1-shots/`：每页 before/after ×390/1440 + dark 核对图 |

## 5. 测试契约债务 / 已知偏离（集成后跟进）

1. `window.confirm`：analysis 删除任务、admin 模型废弃（冻结套件断言）；待 W4 更新套件后迁移 ConfirmDialog。
2. URL 状态：analysis 选中任务/报告分节、portfolio 决策历史过滤器未入 URL（冻结套件无 router 上下文挂载组件，`useSearchParams` 会抛）；stocks `?q=` 与 portfolio `?tab=` 已实现（post-mount 同步模式）。
3. lint ratchet：W4 基线 web 12 条中本包 10 条已清（另 2 条 prefer-const 先行）；W4 沙箱 config 无法指向本树（files glob 相对 basePath），集成时请 W4 复跑 ratchet 归零并提级 error。
4. 等 W2 additive 字段：`/api/admin/overview.accountCount`（前端已回退 userCount）、`/api/market/instruments` 列表报价（前端有则显示）。
5. 营销页（landing）硬编码示例数据：裁决本轮不动，后续增强。

## 6. 提交索引（本分支）

审计/基线：`54c8cf3` · 基座：`73f7df6` · StatusBadge/裁决：`9587c41` · lint 先行：`0fa5da1` · 范式页：`22f68cf` · E2E 证据：`a80b388` · dashboard：`7eb29a2` · portfolio：`57cb889` · stocks：`ef57203` · 账户：`f878061` · public jobs：`bd9be4a` · 管理端：`436a3ad` · lint 清零：`816c2d6` · dark 壳：`8c970ed`

**宣布：W1 前端改造完成，待集成 + 冻结。** 集成顺序按 plan：W3 → W2 → W4 → W1。
