# W1 前端审计报告（Phase 1a）

日期：2026-12-31 · 作者：W1 前端体验工人 · 范围：`apps/web/**` 全部页面与组件
目的：重写前的功能基线清单。**验收规则：重写后功能只能多不能少**；本文件 + 13 个既有 CI 套件共同构成验收基线。

---

## 0. 方法

逐文件通读 `apps/web/app`、`components`、`lib`（约 9100 行），并逐个解析 `scripts/tests/frontend-*.cjs`
13 个套件的 esbuild 入口与断言，提取「冻结行为契约」。所有页面按
`信息区块 / 动作 / API 依赖 / 状态处理 / 问题` 五要素盘点。

## 1. 冻结测试契约（重写不可破坏的硬约束）

`scripts/ci/test-frontend.cjs` 跑 13 个套件（`scripts/tests/frontend-*.cjs`，`after` 模式）。
它们用 esbuild 直接打包**真实源码文件**，在 headless Chromium 里断言 DOM/行为。由于 `scripts/` 归 W4，
以下契约只能满足、不能修改：

### 1.1 固定导入路径（文件必须留在原位，导出名不变）

| 路径 | 导出 | 使用套件 |
| --- | --- | --- |
| `app/(dashboard)/dashboard/analysis/analysis-client.tsx` | default `AnalysisClient`（props: `initialPayload`） | experience ×3 |
| `app/(dashboard)/dashboard/portfolio/page.tsx` | default（无 props） | experience-pages |
| `app/(dashboard)/dashboard/stocks/stocks-client.tsx` | `StocksClient`、`StockDetailClient` | experience-pages |
| `app/(dashboard)/dashboard/layout.tsx` | default `DashboardLayout` | admin-navigation、coordinator |
| `components/markdown-renderer.tsx` | `MarkdownRenderer` | 多套件 |
| `components/error-presentation.tsx` | `ErrorPresentation` | 多套件 |
| `components/analysis-usage.tsx` | `AnalysisUsage`、`AnalysisTimer`、类型 `UsageJob/UsageCall` | experience ×3、admin SSR mock |
| `components/analysis-progress.tsx` | `AnalysisProgress` | experience ×3 |
| `components/recently-deleted-jobs.tsx` | `RecentlyDeletedJobs` | experience ×3 |
| `lib/analysis/progress-events.ts` | `parseProgress/toolLabel/resultSummary` | experience ×3 |
| `lib/analysis/error-presentation.ts` | `presentError`（11 个分类用例精确匹配） | experience ×3 |
| `lib/analysis/action-error.ts` | `presentActionError/AnalysisActionError` | experience-stage4 |
| `lib/http/json-fetcher.ts` | `jsonFetcher`（admin-race mock 此模块 → AdminReportViewer 必须经它取数） | admin-race |
| `app/admin/layout.tsx`、`app/admin/page.tsx`、`app/admin/jobs/page.tsx`、`app/admin/jobs/[id]/page.tsx`、`app/admin/models/page.tsx`、`app/admin/users/page.tsx`、`app/admin/accounts/page.tsx`、`app/admin/system/page.tsx`、`app/admin/pricing/page.tsx` | default（SSR 渲染） | admin-stage3、coordinator-admin-extra |
| `app/admin/actions.ts` | 11 个具名 action（含 `proxyToBackend` 字样、不得 import drizzle/@core/db） | 8 个套件静态断言 |
| `app/admin/_components/model-costs.tsx` | `ModelCosts` | admin-forms、model-save |
| `app/admin/models/model-{actions-menu,create-form,edit-form}.tsx` | `ModelActionsMenu/ModelCreateForm/ModelEditForm/ModelSaveButton` | admin-forms、model-save |
| `app/admin/jobs/[id]/admin-report-viewer.tsx` | `AdminReportViewer` | admin-interactions/race/report、coordinator ×2 |

**推论（重构策略）**：`app/` 下这些文件保留为薄壳/re-export，实现移入 `features/`；
`components/` 同名文件保留 re-export 壳。admin 页面 SSR 套件 mock 了
`@/lib/backend/server-api`、`@/lib/auth/admin`、`@/app/admin/actions`、`next/link`、`next/navigation`、
`next/dynamic`、`swr`、`@/components/analysis-usage`、`@/components/live-analysis-refresh`、
`@/app/admin/_components/model-costs`、`@/app/admin/jobs/[id]/admin-report-viewer`、`@/lib/db/*`、`drizzle-orm`——
**admin 页面的取数必须继续走 `backendJson`（同路径、同调用次序与次数）**，否则 fixture 行消费不齐即失败。

### 1.2 关键 DOM/行为断言（逐套件摘要）

- **analysis-client**（experience ×3）：
  - 初始渲染 failed 任务 → 恰好 2 个 `[role=alert]`、含 `Job #84`、无 Traceback/密钥/CJK 字符；
  - `button[aria-controls="new-analysis-form"]` 折叠开关（小屏默认折叠，测试会点开）；`#language` 默认 `English`，选项顺序 `Chinese,English`；depth 选项 1/3/5；
  - `#ticker` 收到 `invalid` 事件 → `aria-describedby="analysis-field-error"`；
  - 双击 submit → 只发 1 次 POST（锁），按钮 `Queueing…` → 成功 toast 文案 `Analysis queued.`；
  - 空队列 → `No jobs yet.`；
  - 任务切换竞态：旧任务延迟响应不得覆盖新任务内容（SWR key 按 job id 隔离 + `article` key 重挂载）；
  - 全屏读报：`[aria-label="Enter/Exit report fullscreen"]`、`role=dialog`+`aria-modal`、body overflow hidden、
    Tab 圈禁、ESC 退出、焦点还原、`[inert]` 清零、article scrollTop 还原；
  - 删除任务：`[aria-label="${ticker} job actions"]` 菜单 → Delete → **`window.confirm` 恰好调用 1 次**，
    返回 false 不删除（`deletes===0`）；
  - 响应式：390–2560 无页面横向溢出；报告列宽 ≤850；代码块局部横滚；2560 内容宽 >1800。
- **portfolio / stocks / stock-detail**（experience-pages）：
  - 渲染标题 `Paper Portfolio` / `Stock` / `Stock details`；五视口无溢出；表格局部横滚；
  - stocks 失败 → `Retry` 按钮、无原始错误泄漏；重试成功后不再显示 `Unable to Complete Request`；
  - 仅允许合成 GET（`/api/paper`、`/api/market/*`、`/api/analysis/jobs*`）。
- **DashboardLayout**（admin-navigation、coordinator）：
  - `#dashboard-sidebar`、`[aria-controls="dashboard-sidebar"]` 开关 + `aria-expanded`；
  - <1024：打开时 left=0；ESC/背景（`[aria-label="Close sidebar"]`）/点 nav 链接均关闭；
  - ≥1024：`[aria-label="Collapse sidebar"]` → 宽 72px；`[aria-label="Expand sidebar"]` → 256px；
  - `main` 元素存在；宽表格局部横滚；无 console error。
- **admin SSR 页**（admin-stage3、coordinator-admin-extra）：
  - `app/admin/**/*.tsx` 源文件不得含 CJK（U+3400–U+9FFF）；
  - overview/jobs/detail：错误分类标题（`Analysis Failed`/`Connection Timeout`/`Rate Limit Reached`/
    `Connection Failed`/`Provider Request Failed`）、每页恰好 1 个 `[role=alert]`、无原始错误、含 job id `84`；
  - jobs 页：`Deleted by user`、`Incomplete statistics`、`Retry`、`View Report`、表格局部横滚（<1024）、
    390 宽 admin 导航局部横滚；
  - detail 页：`fixture-provider` 诊断保留；models 页：`Test and add model`、`real test call`、
    `Quick / Deep`，且不得出现 `requests_per_minute/request_concurrency`；
  - users/accounts/system/pricing：`User Directory`/`Account Directory`/`Service Health`/`Save Pricing`；
    users/accounts/system 表格局部横滚；所有页面无 body 溢出；
  - **fixtureRows 消费必须精确清零**（每页 backendJson 调用路径/次数不变）。
- **AdminReportViewer**（4 套件）：
  - 经 `useSWR` + `@/lib/http/json-fetcher` 取数（race 套件 mock jsonFetcher 验证 85→86 竞态）；
  - loading → `Loading report`；error → `Retry`（点击 → `Retrying` 且 disabled）；empty → `This report has no content`；
  - 全屏交互同 analysis（`:not(.fixed)` 选择器要求背景按钮保留 `fixed` class）；
  - `article > div` 宽 <850、pre/table 局部横滚、Escape 后 article scrollTop 还原。
- **模型表单**（admin-forms、model-save）：
  - `ModelEditForm` 独立保存：保存后仅本表单 apiKey 清空、同伴表单未保存编辑保留、成功文案 `${name} saved.`；
  - 失败 → `The request could not be completed.`（无 CJK/Traceback）；
  - `ModelCreateForm`：重复 submit 被锁（creates 计数精确）、成功 `Model test succeeded. Configuration saved.`、
    `router.refresh()` 一次、form 带 `aria-busy`；
  - `ModelCosts` 明细：`Retry/fixture-provider/(#42)/Unknown/Missing price or usage/Paper Trader calls/Incomplete statistics`
    文案、错误态 `Unable to Complete Request`、`Loading call details`、`No recorded calls`；
  - `ModelActionsMenu`：`window.confirm` false → 不删；true → 删 + `Model configuration deprecated.`。
- **RecentlyDeletedJobs**：`Restore` → `Job restored.`；失败 → `Unable to Complete Request` + 无原始错误；界面英文。

### 1.3 与 CONTRACTS §5.3 的冲突点（待监工裁决）

1. CONTRACTS 要求破坏性操作用新 Dialog、`不得仅靠 window.confirm`；但冻结套件
   （experience-interactions、admin-forms）**断言 `window.confirm` 被调用且返回值决定删除**。
   → 本轮：analysis 删除任务、admin 模型废弃保留 `window.confirm`（测试强制）；
   其余破坏性操作（账户注销、admin 取消任务等无测试覆盖处）用新 Dialog。待 W4 更新套件后可统一。
2. `scripts/ci/test-frontend.cjs` 包装器要求 Node 22 + 无 `.env` 的 clean checkout；本环境 Node 24 且有 `.env`。
   → 验证方式：直接以相同参数运行 13 个底层套件（`node scripts/tests/frontend-*.cjs after`），
   与包装器内部行为一致；已在 PROGRESS.md 记录，待监工确认。

## 2. 页面与组件盘点

图例：区块=信息层级；动作=用户操作；API=依赖端点；态=加载/空/错/成功处理现状。

### 2.1 公共表面

#### L1 Landing `/`（`app/(dashboard)/page.tsx`，589 行，静态）
- 区块：Hero（品牌语+CTA×2+3 指标）/ 模拟 Live run 卡片（agent 流+报告分节）/ 市场示例条 / 6 特性卡 / 3 步管线 / 报告预览卡 / 定价 CTA / 页脚（4 列链接）。
- 动作：导航链接（Start analysis、View plans、Public analyses、Sign in/up）。
- API：无（纯静态）。态：无数据依赖。
- 问题：① 营销数据为硬编码假数据（`markets`、`agentFlow`），商用化需注明或接真实数据；② 大量 slate/emerald 任意值与 globals.css 令牌脱节；③ 深色区块用 `bg-slate-950` 而非令牌；④ 无 OG/metadata（根 layout 仅有 title/description）；⑤ 页脚链接指向 `/dashboard/*` 未登录会 302 到 sign-in（可接受但可优化）。

#### L2 Sign-in / Sign-up（`app/(login)/`，login.tsx 295 行 + actions.ts 139 行）
- 区块：左侧品牌 panel（3 卖点，lg+ 可见）/ 右侧表单卡（email/password；signup 追加验证码+60s 冷却+邀请码）/ 切换链接。
- 动作：signIn/signUp server action（zod 校验→proxyToBackend）；sendCode（`POST /api/auth/signup-code`，客户端 fetch）；redirect/priceId/credits/packId/inviteCode 查询参数透传。
- API：`/api/auth/sign-in|sign-up|signup-code`。
- 态：action state error 内联红条；pending 按钮禁用；验证码消息 `role=status`。
- 问题：① 验证码按钮直接读 DOM form（`event.currentTarget.form`）而非受控；② 错误/成功样式各页重复手写；③ 无「忘记密码」（后端无此端点，记录为产品缺口）；④ signup 成功后的 redirect 逻辑在后端，前端仅透传。

#### L3 Pricing `/pricing`（129 行 + submit-button.tsx）
- 区块：标题区 / 3 积分包卡（`CREDIT_PACKS`，featured=credits_50）/ 信任条（永不过期/无订阅）。
- 动作：`checkoutAction` server action → `POST /api/stripe/checkout` → Stripe URL 或 401→sign-in。
- API：`/api/stripe/checkout`（经 action）。态：useFormStatus pending。
- 问题：① 无登录态差异（已登录/未登录同一页，可接受）；② 卡片视觉与令牌部分脱节；③ 无当前余额显示（已登录用户看不到自己余额，体验缺口）。

#### L4 Public jobs 列表（`app/(dashboard)/public/jobs/page.tsx`，71 行，SSR）
- 区块：PageHeader / 过滤表单（ticker/date/language，GET form）/ 任务卡列表（匿名、publishedAt）/ Next page。
- API：`GET /api/public/jobs`（backendJson，searchParams 透传，cursor 用 `sharedCursorPattern` 校验）。
- 态：空态一行文字；无骨架（SSR force-dynamic）；无错误态（backendJson 返回 null → 空列表）。
- 问题：① 代码密度极高（单行多语句）可读性差；② 无上一页（只有 Next）；③ 错误与空不可区分；④ 过滤表单整页提交（可接受但可改 URL 状态驱动）；⑤ 卡片信息少（无 depth 语言徽章层次）。

#### L5 Public job 详情（`[publicId]/page.tsx`，38 行，SSR）
- 区块：返回链接 / 头部卡（ticker、tradeDate、language、depth、Anonymous、免责声明）/ 报告分节（MarkdownRenderer）/ 空态。
- API：`GET /api/public/jobs/:publicId`；404 → notFound()；`robots: noindex`。
- 态：无报告 → 空文案。
- 问题：① 多报告无目录/锚点导航（长报告体验差）；② 无「报告语言」标识层次；③ 移动端表格/代码横滚依赖 MarkdownRenderer 内部。

### 2.2 工作区（`app/(dashboard)/dashboard/`）

#### D0 Dashboard 壳（`dashboard/layout.tsx`，242 行，client）
- 区块：移动端顶栏（Workspace+菜单钮）/ 侧边栏（Research 组：Analysis/Public/Stock/Portfolio；Account 组：Account/General/Activity/Security）/ 积分提示卡（Buy credits）/ 折叠按钮。
- 动作：侧边栏开关（移动抽屉+ESC+背景）、桌面折叠（256↔72）、导航高亮（aria-current）。
- 态：无数据依赖（credits 提示为静态文案）。
- 问题：① 侧边栏「Research credits」卡为静态文案，不显示真实余额（与 /api/account 脱节）；② 导航标签 "Stock" 单复数/语义弱（应为 Markets/Stocks）；③ 折叠状态不持久化（刷新丢失，localStorage 可加）；④ 激活态判定对 `/dashboard`（Account）用全等，`/dashboard/stocks/[id]` 特判——新页面需沿用同规则。

#### D1 账户总览 `/dashboard`（`dashboard/page.tsx`，176 行，client）
- 区块：PageHeader / 积分余额卡（`/api/account`，Buy Credits CTA）/ 邀请码卡（`/api/user`，复制邀请链接，+5 credits 说明）/ RecentlyDeletedJobs。
- 动作：复制邀请链接（clipboard，1.8s Copied 态）；Restore（见 2.4 组件）。
- API：`/api/account`、`/api/user`、`/api/analysis/jobs/deleted`、`/api/analysis/jobs/:id/restore`。
- 态：两卡各自骨架（Suspense+手写 skeleton）；无错误态（SWR 无 error 处理——余额加载失败显示 0，**缺陷**）。
- 问题：① 页面单薄：无任务统计（排队/运行/完成）、无最近活动、无快捷入口——正是 plan 要求重做的「真实 KPI 总览」；② 余额错误被静默为 0（误导）；③ 邀请码卡与余额卡骨架高度拍脑袋（190/220px）；④ 复制失败无 toast（clipboard 异常未捕获）。

#### D2 Analysis 工作台 `/dashboard/analysis`（page.tsx 13 行 SSR 壳 + analysis-client.tsx 870 行）
- 区块：PageHeader（credits 徽章+Refresh）/ notice 条 / ErrorPresentation / 左栏：New Analysis 表单卡（可折叠）+ Jobs 队列卡（游标分页 First/Next、任务卡列表）/ 右栏：Report 卡（标题+Run details 折叠（AnalysisUsage+模型替换史）+状态文案+失败错误+ResumeWithModels+分节按钮条+全文区）/ 全屏遮罩。
- 动作：创建任务（ticker/date/realtime/language/depth/quick+deep 模型；成本预估+余额校验+不足禁用）；选择任务（hover 预热 preload）；切换报告分节；公开/私密切换（乐观更新 mutate）；复制公开链接；删除任务（window.confirm）；失败任务 Continue（原样或换模型 ResumeWithModels）；Restore（RecentlyDeleted 在 D1）；全屏读报；手动 Refresh（锁）。
- API：`GET/POST /api/analysis/jobs`、`GET /api/analysis/jobs/:id(?report=)`、`PATCH .../visibility`、`DELETE .../:id`、`POST .../retry`、`GET /api/analysis/jobs/deleted`（经组件）。
- 态：轮询（列表 7s 仅当有 queued/running；详情 5s；报告 5s）；ETag 报告缓存（analysisFetcher，16 条/2MB 上限）；错误分 requestError（读）与 action error（写，presentActionError 分类文案）；空态 `No jobs yet.`；加载态文字（非骨架）。
- 问题：① 870 行巨型组件，状态 20+ 个 useState/useRef 混杂；② 无 URL 状态（选中任务/报告分节/分页不可分享）；③ 加载态是文字不是骨架（违反 §5.3）；④ 删除用 window.confirm（契约冲突点 1.3-1）；⑤ 表单校验仅 HTML required+invalid 事件，无 zod 内联；⑥ 队列卡 max-h-420 内滚，任务多时体验一般；⑦ 模型选择无「不可用原因」提示（仅空模型警告）；⑧ 移动端表单折叠逻辑用 matchMedia（SSR 水合风险已规避但脆弱）。

#### D3 Portfolio `/dashboard/portfolio`（page.tsx 1217 行，client）
- 区块：PageHeader+Refresh / 错误条 / 4 指标卡（Total Value/Cash/Positions/Paper P&L，BigInt 精确计算+不完整态）/ 估值说明文案 / 自动交易开关卡 / 左栏：Create Portfolio（无名时）+Watchlist（加/删/勾选）+AI Analysis（深度/成本/realtime/默认模型）+Simulated Trade（ticker/side/qty/price/note+持仓提示+不确定交易重试卡）/ 右栏：Positions 表 + AI Analysis Runs 卡（状态+决策卡+Confirm Paper Trade）+ Trade Log 卡。
- 动作：创建组合；加/删观察；勾选观察→批量 AI 分析（积分校验）；手动交易（幂等键+不确定态管理：`Idempotency-Key`、`isDefinitiveTradeRejection`、uncertainTrades 重试原请求）；执行 AI 决策（Confirm Paper Trade）；自动交易开关；Refresh（显式 mutate 防竞态）。
- API：`GET /api/paper`、`POST /api/paper/portfolio|watchlist|analyze|trades|decisions/:id/execute`、`PATCH /api/paper/portfolio/settings`、`DELETE /api/paper/watchlist?id=`。
- 态：轮询（有活动 run 10s；有持仓 30s）；错误集中一条红条；空态虚线框文案；不确定交易 amber 卡。
- 问题：① 1217 行巨型组件；② 左栏 4 卡纵向堆叠过长（创建组合/观察/分析/交易同权重，信息层级平）；③ 无 tab 化（plan 要求 持仓/成交/观察/AI 运行 tab 化+估值摘要头）；④ 无 URL 状态；⑤ 无骨架（整页 `Loading portfolio…` 文字）；⑥ 交易表单与 AI 分析表单并列但视觉权重相同，误操作风险（卖出不需确认——无确认对话框）；⑦ 决策卡 line-clamp-3 截断理由无展开。

#### D4 Stocks 列表 `/dashboard/stocks`（stocks-client.tsx `StocksClient`，142 行内）
- 区块：PageHeader / 搜索框（300ms 防抖，80 字上限）+Refresh / 列表（Monogram+symbol+exchange+name+currency）/ 游标分页（cursors 栈，上限 100 页）。
- API：`GET /api/market/instruments?q=&limit=25(&before=)`。
- 态：加载文字、错误 ErrorPresentation+Retry、空态一行、`changing`（输入未提交）态。
- 问题：① 无报价列（列表不显示最新价/涨跌，信息密度低——plan 要求列表搜索+报价）；② 分页是「页码栈」非标准 Pagination；③ 搜索无结果建议/无市场过滤；④ 无骨架。

#### D5 Stock 详情 `/dashboard/stocks/[id]`（`StockDetailClient`）
- 区块：返回链接 / PageHeader / 无效 ID 警示 / Refresh / 仪器卡（Monogram+symbol+exchange+name+currency 徽章 / 最新收盘价+交易日+更新时间 / 市场同步时区说明 / retrying 提示）/ StockDecisionHistory。
- API：`GET /api/market/instruments/:id?limit=30`（30s 轮询）、`GET .../decisions`、`GET /api/analysis/jobs/:id?report=decision`（决策报告弹窗）。
- 态：加载/错误/空齐（文字态）；dailyPrices[0] 为最新收盘。
- 问题：① 无 OHLCV 图表（仅决策历史 SVG）；② `limit=30` 日线无分页/范围；③ 决策历史弹窗（StockDecisionHistory 内）焦点管理弱（无焦点圈禁/ESC 全局，仅按钮 onKeyDown）；④ 同步状态（sync 数组）展示薄。

#### D6 General `/dashboard/general`（131 行，client+server action）
- 区块：PageHeader / Account Information 卡（name/email 表单，SWR `/api/user` 回填）。
- API：`POST /api/account/update`（经 `updateAccount` action，zod）。
- 态：error/success 内联条；pending 禁用。
- 问题：① 回填依赖客户端 SWR（首屏空值闪烁）；② 无 zod 客户端内联校验（仅提交后）；③ 成功无 toast（内联条可接受但不一致）。

#### D7 Security `/dashboard/security`（195 行）
- 区块：Password 卡（current/new/confirm，autoComplete 正确）/ Delete Account 卡（红色警示+密码确认）。
- API：`POST /api/account/password|delete`（actions，zod）。
- 态：内联 error/success；pending。
- 问题：① 删除账户仅密码输入+直接提交，**无确认对话框**（契约要求破坏性操作确认——此处无测试覆盖，可用新 Dialog）；② 密码规则（8–100）仅 minLength/maxLength 属性，无内联提示；③ 两表单同页无分组导航（可接受）。

#### D8 Activity `/dashboard/activity`（141 行，SSR）+ loading.tsx 骨架
- 区块：PageHeader / Recent Activity 卡（图标+动作文案+IP+相对时间）。
- API：`GET /api/account/activity`（backendJson；null → 空列表）。
- 态：空态完整（图标+引导文案）；有专属骨架 loading.tsx；**无错误态**（backendJson 吞错）。
- 问题：① 无分页（后端一次性返回）；② 错误与空不可区分；③ 相对时间无 title 绝对时间。

### 2.3 管理端（`app/admin/`，全部 SSR + server action 薄代理）

#### A0 Admin 壳（layout.tsx 42 行 + admin-nav.tsx 64 行 + admin-ui.tsx 89 行）
- 区块：顶栏（Admin 品牌+返回股票分析+admin email+role 徽章）/ 侧导航（7 项，移动端局部横滚）/ main。
- 守卫：`requirePlatformAdmin`（backend 角色）。`admin-workspace` class 控制表格局部横滚（globals.css）。
- 问题：① 导航与用户端 sidebar 视觉体系不同（深色激活块 vs 用户端 emerald 激活）——Phase 3 统一设计系统；② StatusBadge/formatAdmin* 在 `_components/admin-ui.tsx`（非 features）。

#### A1 Overview `/admin`（129 行）
- 区块：6 指标卡（Users/Accounts/Queued/Running/Failed/Credits）/ Recent Failures 卡（ErrorPresentation 分类）/ Audit Log 卡。
- API：`GET /api/admin/overview`（backendJson，fixture 6 段消费）。
- 态：空态虚线框；无骨架。问题：Accounts 卡 value=userCount（与 Users 重复，后端无独立账户数——additive 需求记入待裁决）。

#### A2 Users `/admin/users`（150 行）
- 区块：PageHeader+搜索 form（GET q）/ User Directory 表（User/Role/Status/Credits/Invite/Joined/Actions）。
- 动作：super_admin 改角色（Select+Save）；禁用/恢复；当前 admin 行保护。
- API：`GET /api/admin/users?q=`、`PATCH /api/admin/users/role|status`（actions）。
- 态：无空态文案（空表仅表头）；无错误态（backendJson null → 空）。问题：角色/状态变更无确认、无成功反馈（revalidate 后静默）。

#### A3 Accounts `/admin/accounts`（116 行）
- 区块：搜索 / Account Directory 表（Account/Credits/Joined/Invite/Jobs/Adjust Credits 表单：amount+note）。
- API：`GET /api/admin/accounts?q=`、`POST /api/admin/accounts/credits`。
- 问题：积分调整无确认对话框（破坏性：可扣负？后端裁决）；无成功/错误反馈；amount 无正负说明。

#### A4 Jobs `/admin/jobs`（184 行）
- 区块：LiveAnalysisRefresh（5s activity 轮询→router.refresh）/ PageHeader+过滤（status/q/before）/ Newest/Older 按钮 / Jobs 表（Job/Owner/Status+external/Timing+Usage+Cost/Error/Actions）。
- 动作：View Report 链接；Retry（failed）；Cancel（queued/running，**无确认**）。
- API：`GET /api/admin/jobs`、`POST /api/admin/jobs/retry|cancel`。
- 态：空表无文案。问题：Cancel 无确认（契约要求）；Timing 列信息密集；cost 显示 `¥` 硬编码（后端返回字符串）。

#### A5 Job 详情 `/admin/jobs/[id]`（153 行）+ admin-report-viewer.tsx（229 行）+ model-costs（48+89 行）
- 区块：返回/标题+StatusBadge+hiddenAt 提示/Retry/Cancel/ModelCosts（管理员诊断）/AnalysisUsage（showDiagnostics）/AdminReportViewer（facts 网格+分节按钮+全文+全屏）/错误。
- API：`GET /api/admin/jobs/:id`（job/cost/paperCost/reports）、`GET .../details?report=&v=`（viewer 内 SWR）、retry/cancel actions。
- 态：viewer 四态完整（测试强制）；reports 空态。
- 问题：viewer 与 analysis 全屏逻辑重复实现（应抽公共 hook/组件，但注意 mock 路径）。

#### A6 Models `/admin/models`（219 行 + 4 子组件）
- 区块：saved/created 成功条 / Add Model Config 卡（ModelCreateForm：name/provider/baseUrl/apiKey/modelName/modelOptions JSON/价格 fieldset/Quick/Deep/Default/Active + 「Test and add model」真实测试调用警告）/ 配置卡列表（ModelConfigCard 折叠+ModelActionsMenu 废弃+quota_exhausted 时 ModelAvailabilityButton「Test and restore」+ModelEditForm）。
- API：`GET /api/admin/models`、`POST|PATCH|DELETE /api/admin/model-configs`、`PATCH .../availability`。
- 态：表单 pending 字段集禁用；错误安全文案（presentError）；成功条。
- 问题：① provider 列表与 modelOptions 支持键为硬编码常量（可提取）；② 废弃用 window.confirm（测试强制，1.3-1）；③ 表单字段 20+ 无分区小标题（Name/Connection/Pricing/Behavior 可分组）；④ 价格 fieldset 与主表单平级视觉弱。

#### A7 Pricing `/admin/pricing`（100 行）
- 区块：saved 成功条 / 3 深度卡（label+描述+credits 输入+updatedAt）/ Save Pricing。
- API：`GET /api/admin/pricing`、`PUT /api/admin/pricing`（actions）。
- 问题：无变更对比（改前值不可见）；无确认。

#### A8 System `/admin/system`（409 行）
- 区块：saved 条 / Concurrency Limits 表单（system/user，说明文案）/ 4 资源卡（Uptime/CPU/Memory/Swap，读 /proc+os）/ Service Health 4 卡（web/analysis worker/api/paper worker，backend 探测）/ Worker Configuration 表（env 值）/ Queue Snapshot 4 格 / Running Jobs 表。
- API：`GET /api/admin/system`、`PUT /api/admin/system/concurrency`。
- 问题：① env 值直接展示（API URL 等内部信息——admin 可见可接受，契约 §5.4 仅禁普通用户）；② 页面 409 行需拆分；③ 资源卡无阈值/告警色。

### 2.4 共享组件与 lib 清单

| 文件 | 行数 | 角色 | 重写处置 |
| --- | --- | --- | --- |
| `components/ui/*`（button/card/input/label/select/dropdown-menu/avatar/badge/radio-group） | 61–257 | radix 基础件 | 保留+补齐（缺 Dialog/Tabs/Toast/DataTable/Skeleton/StatCard/Pagination） |
| `components/page-header.tsx` | 39 | 页头 | 升级（加 eyebrow/描述槽/操作区规范） |
| `components/error-presentation.tsx` | 61 | 错误展示（title/description/nextStep+Retry/Dismiss） | 保留（测试强制路径），内部令牌化 |
| `components/empty-state.tsx` | 47 | 空态 | 保留并推广使用 |
| `components/route-loading.tsx` | 27 | 路由骨架 | 保留并扩展为骨架套件 |
| `components/analysis-usage.tsx` | 74 | 用量/计时 | 保留（测试强制表头） |
| `components/analysis-progress.tsx` | 63 | 交互流水 | 保留（测试强制） |
| `components/recently-deleted-jobs.tsx` | 76 | 最近删除 | 保留（测试强制），迁移实现到 features 后留壳 |
| `components/resume-with-models.tsx` | 29 | 换模型续跑 | 保留 |
| `components/markdown-renderer.tsx` | 387 | 自研 markdown 渲染（无第三方依赖） | 保留（测试强制），样式令牌化 |
| `components/stock-decision-history.tsx` | 83 | 决策历史 SVG 图+表+弹窗 | 保留功能，弹窗升级 Dialog 语义 |
| `components/live-analysis-refresh.tsx` | 26 | admin 5s 轮询→refresh | 保留 |
| `components/data-cache.tsx` | 16 | SWR provider+fallback | 保留 |
| `components/deferred-details.tsx` | 15 | 延迟挂载 details | 保留 |
| `components/navigation-link.tsx` | 27 | Link+pending 指示 | 保留 |
| `components/brand.tsx` | 52 | 品牌标识 | 保留 |
| `lib/backend/server-api.ts` | 114 | backendFetch/backendJson/proxyToBackend/cookies/admin 守卫 | 保留（SSR 与测试 mock 锚点），扩展类型化客户端 |
| `lib/http/{polling,json-fetcher,safe-json,analysis-fetcher}.ts` | 9/7/15/65 | 轮询默认/取数/安全 JSON/分析取数（ETag 缓存+重试） | 保留；轮询策略集中化 |
| `lib/analysis/*`（action-error/client-status-message/error-presentation/progress-events） | 20/6/37/57 | 错误分类/状态文案/进度解析 | 保留（测试强制分类行为） |
| `lib/paper/manual-trade-client.ts` | 25 | 幂等键+确定性拒绝判定 | 保留 |
| `lib/payments/actions.ts` | 16 | checkout action | 保留 |
| `lib/auth/*`（action-state/admin/session） | 8/17/3 | action 状态/admin 守卫/cookie | 保留；`action-state.ts` 含 `any`（新代码禁止——迁移时消除） |
| `lib/utils.ts` | 5 | cn() | 保留 |
| `middleware.ts` | 117 | 会话验证+路由守卫+cookie 续期 | 保留（不动） |
| `app/layout.tsx` | 58 | 根布局（Manrope 字体+DataCache fallback 注入 /api/user+/api/account） | 保留模式 |

### 2.5 设计令牌现状（globals.css）

- 已有：semantic 色板（background/foreground/card/popover/primary/secondary/muted/accent/destructive/border/input/ring）+ brand 系（brand/brand-soft）+ chart-1..5 + sidebar 系 + radius 阶梯 + shadow-soft/raised 变量 + 工具类（tabular/bg-grid/bg-glow/scrollbar-slim）+ dark 模式变量 + admin-workspace 局部横滚规则。
- 缺口（Phase 1b 补）：状态色语义（success/warning/info 及其 soft 背景——现在页面各处手写 emerald/amber/red/sky 50-100/600-800 组合）；`@theme` 未映射 shadow/状态色到 Tailwind 工具类；字号语义未文档化；焦点环样式不统一（emerald-500/60、emerald-500/40、ring-offset 混用）。
- 约束：Tailwind 4（CSS 配置，`@theme inline`）；禁止任意 hex（§5.3）——现存页面大量 `slate-*`/`emerald-*` 原子类属于 Tailwind 调色板（非任意 hex），重写时逐步映射到语义令牌但**不强制一次性全换**（避免与测试截图/断言冲突；测试编译真实 globals.css）。

## 3. 横断问题清单（重写驱动）

1. **数据层**：无类型化客户端；fetcher 三套并存（jsonFetcher/safeJson/analysisFetcher）+ 页面内联 readJson×2；SWR 配置散落；轮询间隔硬编码各页。
2. **状态处理**：骨架覆盖不全（仅 activity/路由级）；大量「文字加载态」；空态文案不统一；错误态 admin SSR 页缺失（backendJson 吞错）。
3. **URL 状态**：几乎为零（analysis 选中任务/portfolio tab/stocks 搜索/分页均不可分享）。admin 页已有 searchParams（q/status/before/saved）——保留。
4. **巨型组件**：portfolio 1217、analysis-client 870、system 409、markdown-renderer 387（渲染器可接受）、login 295。
5. **一致性**：用户端/管理端视觉双轨；卡片内边距/圆角/徽章样式各自为政；按钮圆角 `rounded-lg` 与令牌 `radius` 脱节。
6. **a11y**：焦点环不统一；决策历史弹窗无焦点圈禁；表格无 caption/排序语义；图标按钮多数有 aria-label（好）；颜色承载状态（状态徽章同时有文字，好）。
7. **响应式**：390 无横向滚动是测试强制项（用户端全页、admin 局域）；现有布局基本达标，重写不得回退。
8. **i18n**：界面英文强制（测试断言无 CJK）；报告语言用户可选（已实现）。
9. **安全展示**：错误分类文案机制成熟（presentError/presentActionError），必须保留并复用；provider/configId/requestKind 仅 admin 诊断可见（showDiagnostics 门控）——保留。

## 4. 重写策略（受 1.1 约束）

- `app/**/page.tsx` 与 1.1 表中文件 → 薄壳（≤30 行）：取 initialPayload/鉴权 + re-export/渲染 feature 组件。
- 实现迁移：`features/analysis|portfolio|stocks|account|admin|public|common/`（components/hooks/api.ts/types.ts）。
- 新增基座：`lib/api/client.ts`（类型化 fetch+错误归一化+query 序列化，客户端侧）；`components/ui/{dialog,tabs,toast,data-table,skeleton,stat-card,pagination}.tsx`；PageHeader 升级。
- 数据层：SWR hooks 按域组织（`features/<domain>/hooks.ts`），key 常量集中；轮询走 `lib/http/polling.ts` 扩展。
- 不动：middleware、server-api 的 mock 锚点导出、13 套件锁定的全部路径/导出/行为。

## 5. 待监工裁决

> **2026-12-31 第 1 轮批复**：1（confirm/Dialog 冲突）✅ 批准「两处保留 confirm + 记测试契约债务」；2（CI 包装器）✅ 批准等效验证，另 W2 备 node22 工具链可跑包装器本体；3（Accounts 指标）✅ 已转 W2 加 additive `accountCount`，前端做「有则用、无则回退」兼容；4（Landing 数据）✅ 本轮不动，标注后续增强；5（stocks 报价）✅ 已转 W2 加 additive 报价字段，前端「有则显示」兼容。
> 优先级指导：analysis 域先做范式页跑通全流程，再批量推进；每页重写前先跑对应冻结套件。

1. **window.confirm vs Dialog**（§1.3-1）：冻结套件强制 analysis 删除任务与 admin 模型废弃使用 `window.confirm`；与 CONTRACTS §5.3「不得仅靠 window.confirm」冲突。本轮保留 confirm（测试绿优先），其余破坏性操作用 Dialog。【已批复】
2. **CI 包装器环境**（§1.3-2）：`test-frontend.cjs` 要求 Node 22 + clean checkout，本环境 Node 24 + 有 `.env`。等效验证：直跑 13 个底层套件。【已批复】
3. **admin Overview「Accounts」指标**：当前复用 userCount。W2 将加可选 `accountCount`（Phase 3）；前端实现为 `accountCount ?? userCount`。【已批复】
4. **Landing 假数据**：营销区硬编码示例（markets/agentFlow）。本轮不动；后续增强：接真实公共分析数据或明确标注示例。【已批复】
5. **stocks 列表报价**：W2 将加 additive 报价字段（`latestQuote` 或 `?include=quote`，Phase 3）；前端「有则显示」兼容实现。【已批复】
