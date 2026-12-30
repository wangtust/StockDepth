# PROGRESS — W1 前端体验工人

分支：`refactor/w1-frontend` · worktree：`w1-frontend` · 所有权：`apps/web/**` + `docs/refactor/notes/w1-*.md`

## 看板

### 进行中
- Phase 2 · analysis 范式页重写（薄壳保留 + features 迁移全流程，监工第 1 轮指定优先）
- 已完成基座件接线中：StatusBadge、ToastProvider（根 layout 挂载）——随 analysis 范式页一并提交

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
