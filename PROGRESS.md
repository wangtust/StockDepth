# PROGRESS — W1 前端体验工人

分支：`refactor/w1-frontend` · worktree：`w1-frontend` · 所有权：`apps/web/**` + `docs/refactor/notes/w1-*.md`

## 看板

### 进行中
- （无 —— W1 改造完成，**待集成 + 冻结**；完成报告：`docs/refactor/notes/w1-completion-report.md`）

### 阻塞
- （无）

### 待监工裁决
- （无未决项——第 1 轮巡检 5 项已全部批复，见下「裁决记录」）

### 裁决记录（监工第 1 轮巡检，2026-12-31）
1. **window.confirm vs Dialog**：✅ 批准方案。两处冻结测试覆盖点（analysis 删除任务、admin 模型废弃）保留 `window.confirm`，**记为「测试契约债务」**，集成阶段由监工协调 W4 评估更新冻结测试，本轮不动；其余破坏性操作用新 Dialog。
2. **CI 包装器限制**：✅ 批准等效验证（直跑 13 个底层套件）。另 W2 备有 node22 工具链 `~/.cache/stockdepth-ci-tools/node22`，可用它跑包装器本体；两者结果都记 PROGRESS。
3. **admin Overview「Accounts」指标**：✅ additive 需求已转 W2（`/api/admin/overview` 可选 `accountCount` 字段，Phase 3 交付）。前端保持「有则用、无则回退 userCount」兼容实现，不阻塞。
4. **Landing 营销数据**：✅ 本轮不动（营销页不在核心改造范围），audit 已标注后续增强。
5. **stocks 列表报价列**：✅ additive 需求已转 W2（列表项可选 `latestQuote` 或 `?include=quote`，Phase 3 交付）。前端「有则显示」兼容，不阻塞。

**优先级指导**：Phase 1b 基座完成后，立即用 analysis 域做范式页跑通「薄壳保留 + features 迁移」全流程，产出可端到端演示的页面，再批量推进其余页面。每页重写前先跑对应冻结套件确认锚点未破。
**质量提醒**：新组件一律设计令牌禁任意 hex；DataTable 局部横滚 + 表头语义；toast 焦点管理；新文件提交前 tsc 绿。

### 测试契约债务（集成阶段处理）
- `frontend-experience-interactions-stage4.cjs` / `frontend-admin-forms-stage4.cjs` 断言 `window.confirm` 流程 → analysis 删除任务、admin 模型废弃暂不能迁移到 ConfirmDialog。待 W4 更新冻结测试后统一（监工协调）。

### 已完成
- **Phase 1a 审计**（2026-12-31）：`docs/refactor/notes/w1-audit.md` —— 13 个 CI 套件的冻结契约逐条提取（固定导入路径、DOM/行为断言、与 §5.3 冲突点）；20+ 页面/组件五要素盘点（区块/动作/API/状态/问题）；设计令牌现状与缺口；横断问题清单；重写策略（app/ 薄壳 + features/ 迁移，测试锚点文件留壳）。
  - 基线验证：`pnpm --dir apps/web exec tsc --noEmit --incremental false` → exit 0（改动前基线绿）。
  - **基线测试全绿**（2026-12-31）：13/13 套件通过（`node apps/web/tools/run-frontend-tests.cjs`，总计约 2.5 分钟）。环境修复：chromium-1208 安装 + Chromium 系统库经 `CHROME_LIB_DIR` 注入（无 sudo，复用 W4 解包库 `/tmp/opencode/w4-setup/chrome-libs`）。
- **Phase 1b 设计基座**（2026-12-31）：
  - `lib/api/client.ts`：浏览器侧类型化客户端（ApiError 归一化容错 `{error}`+可选 `code/details`、buildQuery、apiGet/Post/Patch/Put/Delete、Idempotency-Key）。
  - `lib/http/polling.ts`：保留 `pollingDefaults`，新增 `POLL_INTERVALS` 命名间隔 + `liveInterval` 活体轮询助手。
  - `components/ui/`：新增 `skeleton.tsx`（6 件骨架）、`tabs.tsx`（radix）、`dialog.tsx`（radix + ConfirmDialog busy 锁）、`toast.tsx`（Provider+useToast，error=role=alert）、`stat-card.tsx`（StatCard/Grid）、`data-table.tsx`（排序/aria-sort/骨架行/empty/局部横滚）、`pagination.tsx`（游标式+页码式）。
  - `components/page-header.tsx`：升级加 `eyebrow` 槽（additive）。
  - `app/globals.css`：新增 success/warning/info 语义令牌（light+dark，`@theme inline` 映射），additive 不改既有值。
  - 文档：`docs/refactor/notes/w1-design-system.md`（令牌表、组件约定、数据层规则、测试运行方式）。
- **Phase 1c 数据层范式（analysis 示例域）**（2026-12-31）：`features/analysis/{types,api,hooks,format}.ts` —— 域类型镜像冻结响应；SWR key 构造器集中；写端点经 lib/api/client；hooks 用 analysisFetcher+liveInterval 轮询约定。Phase 2 各页按此范式迁移。
  - 验证：`pnpm --dir apps/web exec tsc --noEmit --incremental false` → exit 0。

## 日志

### 2026-12-31
- **任务**：开工必读（plan/CONTRACTS/ARCHITECTURE/README）+ 全量代码审计 + CI 套件契约提取。
- **产出**：`docs/refactor/notes/w1-audit.md`（审计基线）。
- **验证**：`pnpm --dir apps/web exec tsc --noEmit --incremental false` → exit 0；`pnpm --dir apps/web exec playwright install chromium` → chromium-1208 + headless shell 安装成功。
- **风险**：13 个前端套件对源码路径/导出/DOM 断言强耦合（详见 audit §1.1/§1.2），重写必须走「薄壳保留 + features 迁移」路线；admin SSR 套件对 `backendJson` 调用次序/次数敏感，admin 页数据层不得改道。
- **环境事实**：Node 24（套件包装器要 22，直跑底层套件绕过，见待裁决 2）；数据库隧道未验证（Phase 1 前端基座不依赖 DB，Phase 2 联调时再验）。
- **Phase 1b/1c 补充**：
  - 首次全量套件运行挂起 → 定位：runner 只在 `LD_LIBRARY_PATH` 未设置时注入 Chromium 库路径，而宿主已有其它值（/opt/dtk…），导致 chrome 缺 libnspr4 静默退出、套件无超时死等。修复：runner 前置注入库路径 + 每套件独立输出目录（与 CI 包装器一致）。修复后 13/13 全绿。
  - 产出文件：`lib/api/client.ts`、`lib/http/polling.ts`（扩展）、`components/ui/{skeleton,tabs,dialog,toast,stat-card,data-table,pagination}.tsx`、`components/page-header.tsx`（升级）、`app/globals.css`（语义令牌）、`features/analysis/*`、`docs/refactor/notes/w1-design-system.md`。
  - 验证：tsc exit 0（两轮）；套件全绿在基线代码上取得，本轮 additive 改动（globals.css 新令牌、polling 新导出、page-header eyebrow）提交前复跑确认。
- **监工第 1 轮批复落实**（2026-12-31）：5 项裁决记录进 PROGRESS/audit；「测试契约债务」清单建立；Landing 标注后续增强；Accounts/报价按「有则用、无则回退/有则显示」兼容策略执行（W2 Phase 3 交付 additive 字段）。
- **包装器本体验证**（2026-12-31，监工批复 2 的第二路径）：`~/.local/node22/bin/node scripts/ci/test-frontend.cjs`（.env 临时移出+trap 还原，FRONTEND_CHROMIUM 指向 W4 的 lib 注入 wrapper）→ **13/13 passed，FRONTEND_EXIT=0，160s**。脚本：`/tmp/opencode/w1-run-frontend-wrapper.sh`。两条验证路径（直跑套件 node24 / 包装器本体 node22）均绿。
- **Phase 2 范式页：analysis 工作台重写完成**（2026-12-31，监工第 2 轮检查点三绿）：
  - `features/analysis/components/`：analysis-workspace（编排，default export `AnalysisClient`）+ analysis-composer + analysis-job-queue + analysis-report-panel（全屏/焦点/inert 契约原样移植），870 行单文件 → 4 个 ≤400 行组件。
  - `app/(dashboard)/dashboard/analysis/analysis-client.tsx` → 薄壳（re-export default + JobsPayload 类型）；page.tsx 不动。
  - 数据层接入 hooks（useJobsList/useJobDetail/useJobReport）+ features api（ApiError→AnalysisActionError 桥接保留错误分类文案）；StatusBadge 共享件；令牌化样式。
  - 调试记录：① 测试服务器列表端点 `models:[]` 经 revalidate 覆盖 SSR fallback → 我加的「模型 id 非空才提交」守卫拦掉了程序化 submit（原代码无此守卫）→ 移除；② 被锁拦下的第二次 dispatch 的 finally 清掉了在途提交的 `Queueing…` 态 → 改为同步 ref 锁（与原 actionLock 语义一致）。
  - 类型诚实性（监工第 2 轮 (b)）：对照后端 `routes/analysis/jobs/[id]/route.ts` 实际 select 列，新增 `JobDetailJob`（detail 内嵌 job 为部分列）与 `StatusJobSource`；`publicId` 放宽为 `string | null`；token 字段 `number | null`（missing usage ≠ 0）。
  - 验证（三绿）：`tsc --noEmit` exit 0；13/13 冻结套件绿；`next build` exit 0（/dashboard/analysis 20.1 kB）。
  - 已确认 9587c41 提交本身 tsc 绿（监工抽样为 WIP 中途态）。
- **W4 lint 转办修复**（2026-12-31）：`lib/analysis/progress-events.ts:21`、`middleware.ts:55` prefer-const → `const`。Phase 3 目标：包内 12 条 web lint 警告清零。
- **监工第 2 轮处理**（2026-12-31）：(a) 确认 9587c41 本身 tsc 绿（stash 验证），抽样报错为 WIP 中途态；(b) features/analysis 镜像类型按后端实际响应修正（JobDetailJob/StatusJobSource/publicId 可空/token 可空）；(c) 本轮起每次提交前 tsc+相关套件；W4 两处 prefer-const 已修；范式页三绿后提交检查点。
- **范式页端到端演示**（2026-12-31）：本地栈 backend:8101（tsx，STRIPE_SECRET_KEY 本地 dummy）+ web:3101（next dev）+ mock analysis worker。scratch 库 stockdepth_w1 种入带加密演示密钥的 model config（versions 行触发器不可变 → 密钥必须在 INSERT 时写入；监工的旧 config id=1 为 is_active=false，未动它）。E2E 驱动：登录→建任务（扣积分 10→9）→mock worker 完成→报告（market/news/decision）可读取 → **E2E OK**。浏览器冒烟：真实页面渲染 DEMO 任务与报告，390 宽横向溢出 0 px；after 截图存 `docs/refactor/notes/w1-shots/analysis-after-{1440,390}.png`。
  - 截图注意：左下角 "N" 圆泡为 **Next.js dev-mode 指示器**（仅 `next dev` 存在，生产构建无），非产品缺陷；Phase 3 截图需知悉。
- **Phase 2 · dashboard 总览重写**（2026-12-31）：`features/account/components/dashboard-overview.tsx`（KPI：积分余额/活跃/失败/完成 + 最近分析列表 + 快捷入口 + 邀请码 + RecentlyDeletedJobs）+ `invite-code-card.tsx`（copy 失败 toast）；`app/(dashboard)/dashboard/page.tsx` 改 server 壳（会话门禁 + SSR initialJobs）；侧边栏 "Account"→"Overview"（LayoutDashboard 图标）；StatCard detail 换行修复。浏览器验证：1440/390 横向溢出 0；after 截图入 w1-shots。验证：tsc 0；13/13 套件绿。
- **Phase 2 · portfolio 拆分**（2026-12-31，监工第 6/7/8 轮指导）：1275 行单页 → `features/portfolio/`（types/api/hooks/valuation + 8 组件）+ page 薄壳：
  - 五件齐备：估值摘要头（4 StatCard + 自动交易开关 + 披露文案）/持仓表（DataTable：排序列 + 共享报价问题列 + 局滚）/成交表/观察列表（勾选→分析、行点→交易 ticker、删除）/AI 运行（决策卡 + Confirm Paper Trade）；动作栏（创建组合/观察/分析/模拟交易，幂等键+不确定交易重试原样保留）。
  - URL 状态：tab 用 `lib/url-state.ts`（post-mount replaceState，冻结套件无 router 上下文不能走 useSearchParams）。
  - `market-display` 迁至 `features/common/`（监工确认无冻结引用）；stocks-client 与旧 page 引用同步更新。
  - 修复：`useToast` 无 provider 时降级 no-op（冻结套件独立挂载组件会崩）；PaperPayload.defaultModel 改必填可空。
  - 截图纪律：portfolio before（基线）+ after（含演示数据：组合/观察/成交种子）390+1440 入 w1-shots；溢出 0。
  - 验证：tsc 0；experience-pages 绿；13/13 全绿；dev server 浏览器冒烟（数据态渲染正确，Incomplete 估值语义保留）。
- **Phase 2 · stocks 列表+详情合批**（2026-12-31，监工第 9 轮报备合批）：`features/stocks/`（types/hooks + stocks-list/stock-detail/decision-history 三组件）+ stocks-client 薄壳（冻结具名导出）；旧 `components/stock-decision-history.tsx` 删除（功能迁入 features，决策弹窗升级 radix Dialog＝焦点圈禁+ESC，图表改 fill-/stroke- 令牌色，决策表改 DataTable）。
  - 冻结锚点保留：标题文案 `Stock`/`Stock details`、`Refresh stocks`/`Refresh details` 按钮、`Retry` 链、列表/详情 API 路径与 limit=30、30s 轮询（POLL_INTERVALS.marketDetail）。
  - 新增：列表 `?q=` URL 状态（post-mount 同步）；详情无效 ID 警示、同步 retrying 提示保留。
  - 截图纪律：before（基线 archive 法）+ after（scratch 库 AAPL/DEMO 仪器）列表+详情 390+1440 入 w1-shots；溢出 0。
  - 验证：tsc 0；13/13 套件绿。
- **Phase 2 · 账户三页合批**（2026-12-31，监工第 10 轮排期 1）：`features/account/components/` general-settings（/api/user 预填 + 成功 toast 按 state 对象去重）/ security-settings（密码表单 + **注销账户 ConfirmDialog**——无冻结覆盖的破坏性操作按 §5.3 用 Dialog，描述后果；失败 toast+内联）/ activity-log（server 组件；`logs===null` 与空列表区分 → ActivityError 客户端重试）+ activity-error。三页 page.tsx 变薄壳。
  - 截图纪律：before（基线 archive）+ after 390/1440 ×3 页入 w1-shots；溢出 0。public jobs 两页 before 同批拍好待用。
  - 验证：tsc 0；13/13 套件绿；浏览器冒烟 6 图溢出 0。
- **Phase 2 · public jobs 列表+详情**（2026-12-31，监工第 10 轮排期 2）：`features/public/`（types + public-jobs-list + public-job-detail）+ 两页薄壳。
  - 语义保持：匿名可访问、no-store（backendJson 既有）、详情页 robots noindex、cursor 冻结校验（sharedCursorPattern + 日期规范化）、GET 过滤表单可分享。
  - 改进：列表失败与空列表区分（RetryError）+ Clear 过滤 + 徽章化 meta；详情区分 404（notFound）与后端故障（retry），新增 Contents 锚点导航（长报告）+ scroll-mt；`components/retry-error.tsx` 泛化（activity-error 并入并删除）。
  - 截图纪律：before 基线已拍（含已发布演示 job publicId）+ after 390/1440 ×2 页；溢出 0。
  - 验证：tsc 0；13/13 套件绿（runner_exit=0，0 FAIL）。
- **before 截图基线法**（2026-12-31，监工第 6 轮截图纪律）：`git archive 9587c41 | tar -x -C /tmp/opencode/w1-baseline` + 软链 node_modules + 复制 .env → 在 3101 起基线 dev server 补拍 analysis/dashboard before（390/1440）；portfolio before 直接由当前服务器旧页补拍。基线 worktree 已清理。注意：截图中左下 "N" 圆泡为 next dev 指示器，非产品 UI。
- **Phase 3 · 管理端 7 页批量**（2026-12-31，监工第 10 轮排期 3）：展示层重组、数据层不改道（backendJson 路径/次序/次数逐页保持＝SSR fixture 消费精确）：
  - overview：6 指标改 StatCardGrid（Accounts 用 `accountCount ?? userCount` 兼容，监工批复 3）；Recent Failures/Audit Log 令牌化；role=alert 计数不变（fixture 1 失败=1 alert）。
  - jobs/users/accounts/system：表格改 DataTable（排序列 + aria-sort + 局滚 + sr-only caption + 空态插槽）；system 资源卡/队列快照改 StatCard；Running Jobs 改 DataTable。
  - jobs/[id]/models/pricing/detail：类名令牌化（结构/表单字段名/诊断文本不变）。
  - 冻结文本锚点全保留：User/Account Directory、Service Health、Save Pricing、Deleted by user、Incomplete statistics、Retry、View Report、Test and add model、real test call、Quick / Deep；admin .tsx 无 CJK。
  - 截图纪律：before（基线）+ after 390/1440 ×8 路径（含 jobs detail）；溢出全 0。
  - 验证：tsc 0；admin-stage3 绿；coordinator-admin-extra 绿；13/13 全绿（runner=0，0 FAIL）。
- **Phase 3 收尾**（2026-12-31）：
  - lint 清零（`816c2d6`）：W4 基线 web 12 条中本包 10 条修复（unused/prefer-const/any/no-empty；UsageJob token 可空加宽对齐 API）；W4 沙箱 eslint config 的 files glob 相对 basePath 无法指向本树 → 集成时请 W4 复跑 ratchet。
  - 响应式终检：非锚定页 768/1024 溢出全 0（锚定页由套件五档覆盖）。
  - dark mode 核对（`8c970ed`）：工作区壳（顶栏+侧边栏）令牌化，.dark 全壳一致；light 无回归；截图 dark-{dashboard,analysis,admin-overview}-1440 入库。
  - 终验：tsc 0；13/13 直跑绿；next build 0；包装器本体 node22 13/13（此前）；E2E 绿。
  - 完成报告：`docs/refactor/notes/w1-completion-report.md`（含提交索引、契约债务清单、门禁证据表）。
