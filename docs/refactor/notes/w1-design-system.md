# W1 设计系统基座文档（Phase 1b）

日期：2026-12-31 · 范围：`apps/web` 设计令牌、基础件、数据层约定。
配套：`w1-audit.md`（页面基线）、`PROGRESS.md`（看板）。

## 1. 设计令牌（app/globals.css）

### 1.1 语义色（CSS 变量 → Tailwind 工具类）

所有颜色只经 `globals.css` 的 `:root`/`.dark` 变量 + `@theme inline` 映射；组件内禁止任意 hex（CONTRACTS §5.3）。

| 令牌 | 工具类示例 | 用途 | light | dark |
| --- | --- | --- | --- | --- |
| `--background` / `--foreground` | `bg-background` `text-foreground` | 页面底色/主文字 | slate-50 系 | slate-950 系 |
| `--card` / `--card-foreground` | `bg-card` `text-card-foreground` | 卡片表面 | white | slate-900 系 |
| `--popover` | `bg-popover` | 浮层（dialog/toast 可选） | white | slate-900 系 |
| `--primary` / `--primary-foreground` | `bg-primary` | 主按钮（深色系） | slate-900 | slate-50 |
| `--secondary` / `--muted` / `--accent` | `bg-muted` 等 | 次级表面/悬停 | slate-100 系 | slate-800 系 |
| `--muted-foreground` | `text-muted-foreground` | 辅助文字 | slate-500 | slate-400 系 |
| `--destructive(-foreground)` | `bg-destructive` `text-destructive` | 危险操作/错误 | red-600 | red-900 系 |
| `--brand(-foreground)` `--brand-soft(-foreground)` | `bg-brand` `bg-brand-soft` | 品牌 emerald（主 CTA、激活态） | emerald-600/50 | emerald 系 |
| **`--success(-soft)(-foreground)`**（本轮新增） | `text-success` `bg-success-soft` | 成功/完成/买入 | emerald | emerald 亮色 |
| **`--warning(-soft)(-foreground)`**（本轮新增） | `text-warning` `bg-warning-soft` | 警告/排队/配额不足 | amber-600/100 | amber 暗底 |
| **`--info(-soft)(-foreground)`**（本轮新增） | `text-info` `bg-info-soft` | 信息/运行中/链接强调 | blue-600/100 | blue 暗底 |
| `--border` / `--input` / `--ring` | `border-border` `ring-ring` | 描边/输入框/焦点环 | slate-200 | slate-800 |
| `--chart-1..5` | `text-chart-1` 等 | 图表序列色 | — | — |
| `--sidebar-*` | `bg-sidebar` 等 | 侧边栏专用面 | — | — |

状态色使用约定（与既有 StatusBadge/StatusLabel 对齐）：
- complete/active/healthy → `success`；queued/warning/retrying → `warning`；
  running/info → `info`；failed/destructive → `destructive`；cancelled/disabled/unknown → `muted`。
- 状态徽章必须同时携带文字（颜色不是唯一载体，a11y）。

### 1.2 圆角 / 阴影 / 排版

- 圆角：`--radius: 0.625rem` → `rounded-xl`（卡片）/`rounded-lg`（按钮、输入）/`rounded-md`（小件）。
  禁止随意 `rounded-2xl+`（营销页除外）。
- 阴影：`shadow-soft`（卡片默认）、`shadow-raised`（浮层/强调卡），均为 CSS 变量，dark 自动加深。
- 字体：Manrope（根 layout 注入）；数字一律 `tabular` 工具类（font-variant-numeric）。
- 字号阶梯语义固定：`text-xs` 辅助标注 / `text-sm` 正文与表单 / `text-base` 卡片标题 /
  `text-xl~2xl` 页标题（PageHeader h1）/ `text-2xl~3xl` KPI 数值 / 营销页才用 `text-4xl+`。
- 间距：4px 网格（Tailwind 默认 0.25rem 步进）；页面容器 `p-4 sm:p-6 lg:p-8`，内容最大宽
  用户端 `max-w-5xl`（设置/列表）或全宽工作区（analysis/portfolio 用 `max-w-[2400px]` 壳）。
- 断点：sm 640 / md 768 / lg 1024 / xl 1280 / 2xl 1536（Tailwind 默认）；
  390 宽禁止页面级横向滚动；宽表格用 `overflow-x-auto` 容器局部横滚（admin-workspace 规则 + DataTable 内置）。

### 1.3 既有工具类

`.tabular` `.bg-grid` `.bg-glow`（营销深色面）`.scrollbar-slim`（面板内细滚动条）
`.shadow-soft` `.shadow-raised` `.admin-workspace`（管理端表格约束）。保留并推广。

## 2. 基础件（components/ui）

| 组件 | 文件 | 说明 |
| --- | --- | --- |
| Button/Card/Input/Label/Select/DropdownMenu/Avatar/Badge/RadioGroup | 既有 | 不动；新增件与其风格一致（data-slot、cva、cn） |
| **Skeleton 套件** | `ui/skeleton.tsx` | `Skeleton/SkeletonText/SkeletonCard/SkeletonStats/SkeletonTable/SkeletonList`；motion-safe 动画 |
| **Tabs** | `ui/tabs.tsx` | radix Tabs；TabsList 横向可滚（移动端 tab 多时局部滚动） |
| **Dialog / ConfirmDialog** | `ui/dialog.tsx` | radix Dialog（焦点圈禁+ESC 原生）；ConfirmDialog 带 busy 锁（执行中禁 ESC/遮罩关闭） |
| **Toast** | `ui/toast.tsx` | `ToastProvider` + `useToast()`；success/error/info 三态，error 用 role=alert，自动消失（5s/8s），最多堆叠 4 条，portal 到 body |
| **StatCard / StatCardGrid** | `ui/stat-card.tsx` | KPI 卡：label/value/detail/icon/tone/loading；grid 1→2→4 列 |
| **DataTable** | `ui/data-table.tsx` | 语义表格：列定义（cell/sortValue/sortable/align）、受控或客户端排序（aria-sort）、loading 骨架行、empty 插槽、容器局部横滚、sr-only caption |
| **CursorPagination / NumberedPagination** | `ui/pagination.tsx` | 游标式（keyset 列表）与页码式（滑窗）两套 |
| PageHeader（升级） | `components/page-header.tsx` | 新增可选 `eyebrow`；结构不变（h1+描述+右侧操作区） |

## 3. 数据层约定（CONTRACTS §5.2 落地）

```
lib/api/client.ts        # 浏览器侧类型化客户端：ApiError 归一化（{error}+可选 code/details）、
                         # buildQuery、apiGet/Post/Patch/Put/Delete、Idempotency-Key 支持
lib/backend/server-api.ts# SSR 侧：backendFetch/backendJson/proxyToBackend（保留，测试 mock 锚点）
lib/http/polling.ts      # pollingDefaults + POLL_INTERVALS 命名间隔 + liveInterval(predicate)
lib/http/analysis-fetcher.ts # 分析读专用：ETag 报告缓存、瞬时错误有界重试（保留）
features/<domain>/
  types.ts   # 域类型（镜像冻结响应形状）
  api.ts     # SWR key 构造器 + 写端点函数（经 lib/api/client）
  hooks.ts   # SWR hooks（读）；key 与 api.ts 同源；变更成功后 mutate 对应 key
  components/ # 域内组件（仅本域使用）
```

规则：
1. 组件内禁止散落 `setInterval`/裸 `fetch('/api/...')` 写操作；读走 SWR hook，写走域 api 函数。
2. 轮询间隔只引用 `POLL_INTERVALS`；活体轮询用 `liveInterval`（非活体归 0）。
3. SSR 首屏：server component 经 `backendJson` 取 initialPayload → 客户端 hook `fallbackData` 衔接
   （analysis 页现有模式保留）。
4. 错误：客户端组件捕获 `ApiError`（status 语义化文案）；分析域写操作继续走
   `presentActionError` 分类文案（测试强制分类行为）；展示组件统一 `ErrorPresentation`。
5. 破坏性操作：`ConfirmDialog`（新）；例外——analysis 删除任务与 admin 模型废弃因冻结测试
   断言保留 `window.confirm`（见 audit §1.3，待监工裁决）。
6. 表单：提交中禁用 + 失败保留输入 + 成功 toast/内联确认；zod 校验在 server action（现状）
   与新客户端内联校验并行推进。

## 4. 测试运行方式（本环境）

```bash
# 13 个冻结套件（与 CI 包装器同参数；包装器本身要求 Node22+clean checkout，见 PROGRESS 待裁决 2）
node apps/web/tools/run-frontend-tests.cjs            # 全量
node apps/web/tools/run-frontend-tests.cjs experience # 子集（名称子串匹配）
# 依赖：chromium-1208（playwright install chromium）+ CHROME_LIB_DIR 指向解包的系统库
# （默认 /tmp/opencode/w4-setup/chrome-libs/root/usr/lib/x86_64-linux-gnu）
```

截图产物默认写 `/tmp/opencode/w1-frontend-test-output/<suite>/`；验收截图另行产出到
`docs/refactor/notes/w1-shots/`（Phase 3）。
