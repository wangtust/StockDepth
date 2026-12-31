# W1 范式页设计：analysis 工作台重写（薄壳保留 + features 迁移）

日期：2026-12-31 · 监工第 1 轮指定：以 analysis 域跑通全流程范式。

## 目标结构

```
app/(dashboard)/dashboard/analysis/
  page.tsx              # 不动：会话检查 + backendJson initialPayload + 渲染
  loading.tsx           # 不动
  analysis-client.tsx   # 薄壳：export { default } from features 实现；re-export JobsPayload 类型
features/analysis/
  types.ts / api.ts / hooks.ts / format.ts   # Phase 1c 已建
  components/
    analysis-workspace.tsx   # 编排：状态、数据 hook、变更处理、布局（≤400 行）
    analysis-composer.tsx    # 新建任务表单卡（≤400 行）
    analysis-job-queue.tsx   # 队列卡：列表/分页/下拉菜单（≤400 行）
    analysis-report-panel.tsx# 报告卡：分节/全屏/Run details（≤400 行）
```

原 870 行单文件 → 4 个 ≤400 行组件 + 既有 hooks。

## 冻结契约映射（逐项 → 落点）

| 契约（套件断言） | 落点 |
| --- | --- |
| `initialPayload` props + default export | 薄壳 re-export |
| `button[aria-controls="new-analysis-form"]` + `#language`(Chinese,English 顺序) + `#ticker` invalid→aria-describedby | analysis-composer（id/事件逻辑原样移植） |
| 双击 submit 锁 + `Queueing…` + `Analysis queued.` | workspace handleSubmit（actionLock ref 原样） |
| 恰好 2 个 role=alert（failed fixture） | job-queue 卡内 ErrorPresentation + report-panel 头部 ErrorPresentation；不新增第三个 alert |
| `No jobs yet.` 空态 | job-queue |
| `Refresh`/`Refreshing…`/`Retry` 按钮链 | workspace handleRefresh（refreshLock）+ ErrorPresentation onRetry |
| 删除：`[aria-label="${ticker} job actions"]` → menuitem 'Delete' → window.confirm×1 → false 不删 | job-queue（confirm 保留＝测试契约债务） |
| 全屏：Enter/Exit aria-label、role=dialog+aria-modal、overflow hidden、Tab 圈禁、ESC、焦点还原、inert 清零、article scrollTop 还原 | analysis-report-panel（effect 原样移植，refs 自持） |
| 竞态：85→86 旧响应不覆盖 | SWR key 按 job id 隔离（hooks）+ article key 重挂载（panel） |
| Usage 表头 7 列英文 | components/analysis-usage.tsx 原样（不动） |
| 390–2560 无溢出、报告列 ≤850、pre 局滚、2560 内容 >1800 | 布局骨架保留（xl 网格 + max-w-[80ch] + max-w-[2400px] 壳） |
| 无 CJK UI 文案 | 所有文案英文（现状已满足，新增文案保持） |

## 改进点（不破坏契约）

1. hooks 化：useJobsList/useJobDetail/useJobReport/useDeletedJobs（POLL_INTERVALS 命名间隔）。
2. StatusLabel → 共享 StatusBadge（dot 仅 running/queued）。
3. 写操作走 features/analysis/api.ts（ApiError）；错误经 `AnalysisActionError(err.status, err.message)` 桥接进 presentActionError，保留 401/402/409/429 分类文案。
4. 队列加载态：SkeletonList（原文字态 `Loading jobs…` 无测试覆盖，可替换）；报告区文字态保留（`Loading report…` 等）。
5. 乐观可见性切换（mutate revalidate:false）保留。

## 已知偏离（记录）

- **URL 状态（?job=/?report=）本轮不加**：冻结套件以无 router 上下文直接挂载 AnalysisClient，
  `useSearchParams` 在套件 bundle 中会抛错 → 破坏冻结测试。记入测试契约债务候选，
  待 W4 更新套件后补（其余无套件覆盖页面正常引入 URL 状态）。
- window.confirm 保留（测试契约债务，监工已批复）。

## 验证清单

1. `tsc --noEmit` 绿。
2. `node apps/web/tools/run-frontend-tests.cjs experience` 三套件绿（重写前已基线绿）。
3. 全量 13 套件绿（提交前）。
4. E2E 演示：backend(8101)+web(3101)+mock analysis worker → 建任务→排队→完成→读报告（若隧道/DB 可用）。
