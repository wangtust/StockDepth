# PROGRESS — W1 前端体验工人

分支：`refactor/w1-frontend` · worktree：`w1-frontend` · 所有权：`apps/web/**` + `docs/refactor/notes/w1-*.md`

## 看板

### 进行中
- （无）

### 阻塞
- （无）

### 待监工裁决
1. **window.confirm vs Dialog**：冻结测试套件（`frontend-experience-interactions-stage4.cjs`、`frontend-admin-forms-stage4.cjs`）断言 analysis 删除任务与 admin 模型废弃必须调用 `window.confirm` 且以其返回值决定删除；与 CONTRACTS §5.3「破坏性操作不得仅靠 window.confirm」冲突。本轮处理：这两处保留 `window.confirm`（保测试绿），其余无测试覆盖的破坏性操作（注销账户、admin 取消任务等）用新 Dialog 组件。详情见 `docs/refactor/notes/w1-audit.md` §1.3。
2. **前端 CI 包装器环境限制**：`scripts/ci/test-frontend.cjs` 内部 `cleanCheckout()` 要求 Node 22 且根目录无 `.env`；本环境为 Node 24 且 `.env` 为工作必需（scripts/ 归 W4，我不能改）。等效验证：直接以包装器相同参数运行 13 个底层套件 `node scripts/tests/frontend-<suite>.cjs after`（包装器内部正是这么做的，仅多两道环境断言）。Chromium 已按 playwright 1.58.2 要求装好（chromium-1208）。
3. **admin Overview「Accounts」指标**：现状复用 userCount（`/api/admin/overview` 无独立账户计数字段）。如需真实值需 W2 加 additive 字段。
4. **Landing 页营销数据**：现为硬编码示例（markets/agentFlow）。商用化建议接真实公共分析数据或标注为示例；涉及新端点需裁决。
5. **stocks 列表报价列**：plan 要求列表带报价；`/api/market/instruments` 列表响应现状无报价字段（仅详情有 latestQuote）。前端按「有则显示」兼容实现，真实字段需 W2 确认 additive。

### 已完成
- **Phase 1a 审计**（2026-12-31）：`docs/refactor/notes/w1-audit.md` —— 13 个 CI 套件的冻结契约逐条提取（固定导入路径、DOM/行为断言、与 §5.3 冲突点）；20+ 页面/组件五要素盘点（区块/动作/API/状态/问题）；设计令牌现状与缺口；横断问题清单；重写策略（app/ 薄壳 + features/ 迁移，测试锚点文件留壳）。
  - 基线验证：`pnpm --dir apps/web exec tsc --noEmit --incremental false` → exit 0（改动前基线绿）。

## 日志

### 2026-12-31
- **任务**：开工必读（plan/CONTRACTS/ARCHITECTURE/README）+ 全量代码审计 + CI 套件契约提取。
- **产出**：`docs/refactor/notes/w1-audit.md`（审计基线）。
- **验证**：`pnpm --dir apps/web exec tsc --noEmit --incremental false` → exit 0；`pnpm --dir apps/web exec playwright install chromium` → chromium-1208 + headless shell 安装成功。
- **风险**：13 个前端套件对源码路径/导出/DOM 断言强耦合（详见 audit §1.1/§1.2），重写必须走「薄壳保留 + features 迁移」路线；admin SSR 套件对 `backendJson` 调用次序/次数敏感，admin 页数据层不得改道。
- **环境事实**：Node 24（套件包装器要 22，直跑底层套件绕过，见待裁决 2）；数据库隧道未验证（Phase 1 前端基座不依赖 DB，Phase 2 联调时再验）。
