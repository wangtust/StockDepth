# W2 后端审计报告（Phase 1a）

日期：2026-12-31。审计范围：`apps/backend/src/**` 全部 38 个 TS 文件（server/routes/services/auth/http/context/cookies/passwords）。
对照基线：`docs/refactor/CONTRACTS.md` §1（冻结路由表）、§1.1（错误响应）、§1.2（会话鉴权）、§6（后端工程标准）。
方法：逐文件通读 + 交叉核对 server.ts 路由表（58 条注册）与契约 58 行。

## 1. 结论摘要

- 契约 58 个端点 **全部存在**，路径/方法一一对应，无缺失、无越权端点；`/api/health/ready` 为 additive 新增（待建）。
- 分层现状：routes 直接持有 SQL（drizzle）与业务编排；`services/admin-actions.ts`（510 行）与 `routes/admin-data.ts`（359 行）是两大混杂点；`server.ts` 手写路由表无类型约束（handler 内 `params: Promise<any>`）。
- 横切缺失（契约 §6 要求、现状为零）：request-id、结构化日志、全局错误处理（未捕获异常落到 Hono 默认 500 纯文本，非 `{error}` JSON）、统一 zod 校验 helper、鉴权守卫统一（三种重复模式并存）、限流基座（仅公共端点有 core 实现）、body 大小限制、优雅停机、OpenAPI、backend 测试目录。
- **阻断性 bug**：`services/stripe.ts` 顶层 `new Stripe(process.env.STRIPE_SECRET_KEY!)` 在密钥缺失时构造即抛错 → **整个 backend 无法启动**（已实测复现）。本环境 `.env` 无 Stripe 密钥，属启动路径必修项（Phase 1b 修复：惰性初始化，未配置时行为退化为既有「Checkout is unavailable」语义）。
- 安全基线良好项：HS256 JWT + HttpOnly cookie、后端每请求 authoritative 用户状态校验（status/deletedAt）、模型 key AES-256-GCM 信封加密、admin 审计日志、报告读取全部属主校验 + ETag、公共端点白名单字段、signup 验证码预留 + 小时限频。

## 2. API 清单核对表（对照 CONTRACTS §1）

图例：鉴权＝现状实现；校验＝入参校验方式；错误＝失败响应形状/状态码；事务＝写路径事务使用。
「200+error」指 HTTP 200 但 body 为 `{error}`（表单式 API 的历史语义，前端 server action 依赖读取 body.error/.success，**冻结保留**）。

### 2.1 公共/认证/账户（契约 1–12 行）

| 端点 | 鉴权(现状) | 校验 | 错误形状 | 事务 | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET /api/health | public | — | — | — | server.ts 内联 `{ok:true}` |
| POST /api/auth/sign-in | public | zod signInSchema | 400 `{error}`；401 `{error,email}` | — | 有 ensureTrustedOrigin；**无登录限流**（问题 P-07） |
| POST /api/auth/sign-up | public | zod signUpSchema | 失败均 **200+`{error,email}`**（含验证码错误、用户已存在、邀请码无效、DB 异常）；400 仅 checkout 不可用 | ✓（consumeCode+建户+积分+活动同事务） | ensureTrustedOrigin ✓ |
| POST /api/auth/sign-out | session | — | 401 `{error}` | — | |
| GET /api/auth/session | public | — | 未登录 **200+`null`** | — | 有写副作用：ensureUserInviteCode 可能建邀请码 |
| POST /api/auth/signup-code | public | 严格 origin 校验 + 2048 字节上限 + zod email | 403/400/429/503（core issueSignupCode 结果映射） | — | 限频在 core（60s 预留+小时限） |
| GET /api/user | session | — | 未登录 **200+`null`** | — | 同 session 端点 |
| GET /api/account | session | — | 未登录 **200+`null`** | — | 返回去 passwordHash 的账户 |
| POST /api/account/update | session | zod(name,email) | 校验失败 **200+`{error}`**；409 邮箱重复（23505） | ✗ | update 与 logActivity Promise.all，失败也记活动（P-12） |
| POST /api/account/password | session | zod(3 字段) | 各类失败 **200+`{error}`** | ✗ | |
| POST /api/account/delete | session | zod(password) | 密码错误 **200+`{error}`** | ✗ | 软删+改邮箱+清 cookie |
| GET /api/account/activity | session | — | 401 `{error}` | — | **实现在 admin-data.ts**（错置，P-04） |

### 2.2 公共分析（13–14）

| 端点 | 鉴权 | 校验 | 错误 | 事务 | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET /api/public/jobs | public | zod(ticker/date/language/before/limit) + core 游标正则 | 429 `{error}`+Retry-After；400 `{error:'Invalid filters'}` | — | core publicRateLimited（60/min/client、600/min 全局）✓ |
| GET /api/public/jobs/:publicId | public | uuid 校验 | 429；404 `{error:'Not found'}` | — | 同上 |

### 2.3 分析任务（15–22）

| 端点 | 鉴权 | 校验 | 错误 | 事务 | 备注 |
| --- | --- | --- | --- | --- | --- |
| POST /api/analysis/jobs | session | zod createJobSchema | 401；400（校验/模型不可用/缺模型选择/ModelSelectionError）；**402** 积分不足 | ✓ lockBillingAccounts+pinModelVersions+建任务+扣积分 | 402 为既有语义（契约 §1.1「余额不足类按现状」） |
| GET /api/analysis/jobs | session | before 游标手工校验 | 401；400 Invalid cursor | — | RequestTiming 头 |
| GET /api/analysis/jobs/:id | session | id Number 校验；?report=key 80 字符 | 401；404（非整数 id/无任务/无报告）；400 Invalid report；304 ETag | — | 报告读取全属主校验 ✓ |
| DELETE /api/analysis/jobs/:id | session | id 校验 | 401；404 | ✗（单语句） | 软删 hiddenAt+转私有 |
| PATCH /api/analysis/jobs/:id/visibility | session | 内联 origin 校验 + body.visibility 枚举 | 401；403 Invalid origin；404；400 Invalid visibility；结果状态透传（404/409/200） | ✓（core setJobVisibility） | 未用 ensureTrustedOrigin，内联复制（P-05） |
| POST /api/analysis/jobs/:id/retry | session | 1024 字节上限 + zod strict body | 401；404；400；resumeAnalysisJob 状态透传（409/422/503/400）；异常→503 | ✓（core） | |
| POST /api/analysis/jobs/:id/restore | session | id 校验 | 401；404 | ✗（单语句） | |
| GET /api/analysis/jobs/deleted | session | — | 401 | — | |

### 2.4 行情（23–26）

| 端点 | 鉴权 | 校验 | 错误 | 事务 | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET /api/market/instruments | session | 手工正则（q≤80/before/limit≤100） | 401；400 Invalid query | — | |
| GET /api/market/instruments/:id | session | 手工正则（id/before 日期/limit≤370） | 401；400；404 | — | |
| GET /api/market/instruments/:id/decisions | session | basis 枚举 + 日期范围（≤10 年） | 401；400；404 | — | SQL 在路由内（P-04） |
| PATCH /api/market/instruments/:id/sync | **admin+super**（`['admin','super_admin']`） | zod strict body | 401；403；400；404 | ✓ FOR UPDATE | **契约标 `super`，现状 admin 也可 —— 差异 D-01，待裁决** |

### 2.5 组合模拟（27–34）

| 端点 | 鉴权 | 校验 | 错误 | 事务 | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET /api/paper | session | — | 401；422 AmountRangeError | — | |
| POST /api/paper/portfolio | session | zod(name,initialCash) | 401；400（校验）；**400（catch-all：事务内任何异常含 'Unauthorized' 也 400，P-09）** | ✓ FOR SHARE/UPDATE | |
| PATCH /api/paper/portfolio/settings | session | zod(portfolioId,autoTradeEnabled) | 401；400；404 | ✗（单语句） | |
| POST /api/paper/analyze | session | zod analyzeSchema | 401；400（校验/无模型/观察列表不符/ModelSelectionError）；404 portfolio；402 积分不足；422 金额越界 | ✓ 批量建任务+扣积分 | |
| POST /api/paper/trades | session | core manualTradeSchema + Idempotency-Key | 401；400；PaperTradeError→其 status | ✓（core） | |
| POST /api/paper/watchlist | session | zod(ticker,market,name) | 401；400 | ✗（upsert 单语句） | |
| DELETE /api/paper/watchlist | session | ?id 整数 | 401；400 Invalid watchlist item.；404 | ✗ | |
| POST /api/paper/decisions/:id/execute | session | id 范围 | 401；400 Invalid decision.；PaperTradeError→status；其他→400 Execution failed. | ✓（core） | |

### 2.6 Stripe（35–37）

| 端点 | 鉴权 | 校验 | 错误 | 事务 | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET /api/stripe/checkout | **无鉴权** | session_id 透传 Stripe | 失败→302 /pricing?checkout=error | ✓（core mutateCredits 幂等键） | **契约标 session，现状 public —— 差异 D-02**：这是 Stripe success_url 浏览器重定向落点，加鉴权有破坏风险，保留现状待裁决 |
| POST /api/stripe/checkout | session | body.packId 宽松字符串 | 401；400 Checkout is unavailable. | — | |
| POST /api/stripe/webhook | sig（stripe-signature） | constructEvent | 400 签名失败 | ✓（core） | 模块顶层 new Stripe —— 启动阻断（P-01） |

### 2.7 管理端（38–58）

| 端点 | 鉴权 | 校验 | 错误 | 事务 | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET /api/admin/overview | admin | — | **匿名也 403**（requirePlatformAdmin 对 null 用户抛 403，P-06） | — | 6 路并发聚合 SQL |
| GET /api/admin/users | admin | ?q 手工 trim | 403 | — | limit 100 |
| GET /api/admin/accounts | admin | ?q 手工 trim | 403 | — | limit 100 |
| GET /api/admin/jobs | admin | status 枚举白名单 + before 游标 + q | 403 | — | pageSize 50，lateral 成本聚合 |
| GET /api/admin/jobs/:id | admin | id 整数 | 403；404 | — | reports.content 以 `sql''` 占位（P-10） |
| GET /api/admin/jobs/:id/details | admin | id 整数；?report=key | 403；404 | — | |
| GET /api/admin/jobs/activity | admin | — | 403 | — | 返回聚合单行 |
| GET /api/admin/models | admin | — | 403 | — | apiKey 以 undefined+apiKeyMasked 输出 |
| GET /api/admin/pricing | admin | — | 403 | — | |
| GET /api/admin/system | admin | — | 403 | — | TCP 探活 + worker 状态 + 动态 import |
| POST/PATCH/DELETE /api/admin/model-configs（含 availability） | admin | zod modelConfigSchema（FormData→字段映射） | 403；业务失败 **200+`{error}`**；ZodError→**500**（run() 兜底，P-08）；加密失败 200+error | ✓ 部分 | 测试模型连接在事务外 |
| PUT /api/admin/pricing | admin | zod 三档积分 | 403；200 | ✗ 三条独立 upsert（P-11） | |
| PUT /api/admin/system/concurrency | admin | zod 范围 | 403；200 | — | core upsert |
| PATCH /api/admin/users/status | admin | zod userId/status | 403；200+error（自改/不存在/动 super） | ✗ | |
| PATCH /api/admin/users/role | **super** | zod userId/role | 403；200+error（最后一个 super 保护） | ✗ | |
| POST /api/admin/accounts/credits | admin | zod userId/amount/note | 403；200+error（core adjustCreditBalance） | ✓（core） | |
| POST /api/admin/jobs/retry | admin | zod jobId | 403；200+error（仅 failed 可重试） | ✗（单语句条件更新） | |
| POST /api/admin/jobs/cancel | admin | zod jobId | 403；200+error | ✗ | process.kill 在 DB 更新前（P-13：kill 失败仍标记取消） |

### 2.8 契约差异汇总（待监工裁决，均不阻塞）

| 编号 | 差异 | 现状 | 契约 | 处理 |
| --- | --- | --- | --- | --- |
| D-01 | /api/market/instruments/:id/sync 鉴权 | admin+super 可 | `super` | 保留现状（功能完备优先：收窄会废掉现有 admin 同步功能），请裁决 |
| D-02 | GET /api/stripe/checkout 鉴权 | public（Stripe 重定向落点） | `session` | 保留现状（加鉴权可能破坏支付回跳），请裁决 |
| D-03 | 管理端匿名访问状态码 | 403 | §1.1 语义应 401 | 保留现状（前端依赖），请裁决是否统一为 401 |
| D-04 | 表单式 200+`{error}`（sign-up/account/admin mutations） | 200 | §1.1「{error}+相应状态码（现状冻结）」 | 按「现状冻结」保留 |

## 3. 问题清单（按严重度）

### P-01 阻断：Stripe 顶层构造导致无密钥环境无法启动（实测复现）
`services/stripe.ts:17` `new Stripe(process.env.STRIPE_SECRET_KEY!, …)` 在构造时校验密钥。修复：惰性 getter + `isStripeConfigured()` 已有判断前置；webhook 无密钥时维持 400 签名失败语义。

### P-02 无全局错误处理
handler 抛错（如 analysis/jobs POST 重抛、stripe POST 外呼失败）落到 Hono 默认 500 **纯文本**，违反 §1.1 `{error}` 形状；且无日志。修复：全局 onError → JSON `{error}` + 服务端结构化日志（不泄漏堆栈/SQL）。

### P-03 无可观测性基座
无 request-id、无结构化日志、无 durationMs。仅 3 处 console.error、1 处 console.log。修复：request-id 中间件（x-request-id 响应头，透传合法入站值）+ JSON logger（ts/level/msg/requestId/method/path/status/durationMs/userId?；禁记 cookie/token/密钥/报告正文）。

### P-04 分层违反（§6）
- routes 内 SQL：admin-data.ts 全部、market decisions、analysis jobs 详情/列表/删除/恢复、paper portfolio/settings/watchlist、admin/jobs/activity、admin/jobs/details。
- 业务编排在 route：paper/analyze、analysis/jobs POST、admin-data system()。
- `myActivity`（session 端点）错置于 admin-data.ts。
- `services/admin-actions.ts` 510 行：FormData 解析+zod+SQL+审计混杂；`routes/admin-data.ts` 359 行同类。
修复（Phase 2）：routes 只做编解码/鉴权/状态码；业务入 services；数据访问经 @core 或 service 内 drizzle（service 不触碰 Request/Response）。

### P-05 鉴权/CSRF 模式重复且不一致
三种守卫并存：`getUser()+instanceof NextResponse`（jobs/paper/market）、`guard()` try/catch（admin-data）、`requirePlatformAdminForApi()` 返回 User|Response 联合（admin.ts）。ensureTrustedOrigin 仅 sign-in/sign-up 使用；visibility 路由内联复制了一份 origin 逻辑；signup-code 又一份更严的。§1.2 要求推广到所有变更类端点。修复：统一守卫 helper（requireSession/requireAdmin/requireSuper/optionalUser，保留各端点现状状态码语义）+ 变更类端点统一 origin 校验中间件（SSR 代理无 Origin 放行、webhook 放行，集成测试验证）。

### P-06 校验不统一
zod 与手工正则/Number 混用；400 文案有的取 zod 首条 message、有的泛化；id 参数非法时 404/400 语义逐端点不同（见核对表，**冻结保留各自语义**，但统一走 zod param schema 表达）。admin 表单 ZodError 漏到 500（P-08）。修复：zod 校验 helper（json/query/param 三入口，400 带首条可读信息）。

### P-07 限流覆盖不足
仅公共 jobs（core 滑动窗口）与 signup-code（core 预留）。sign-in 无暴力破解防护；其余敏感端点（retry、credits 调整、admin 变更）无。修复：backend 内实现可复用滑动窗口限流基座（不动 core，core 属 W3），推广到 sign-in 等敏感端点；429 + Retry-After。

### P-08 admin-actions 错误处理粗
`run()` 把 ZodError/未知异常一律 500+泛化文案；业务错误走 200+`{error}`（前端依赖，保留）。修复：解析错误映射 400（保留泛化文案防泄漏），业务错误维持 200+error 形状；错误分类进 service 层。

### P-09 paper/portfolio catch-all 400
事务内 `throw new Error('Unauthorized')`（用户被禁用）被 catch-all 映射 400。保留现状语义，service 化时以注释固化，裁决前不改状态码。

### P-10 admin jobDetail `content: sql''` 占位
为凑 reports 形状查询空字符串列。保留输出形状，service 化时显式常量化。

### P-11 admin 定价三条 upsert 无事务
中途失败会留下部分新价格。修复：包事务（additive 加固，不改 wire）。

### P-12 account/update 失败仍记活动日志
Promise.all 并发，23505 失败时活动已写。保留现状（裁决前不动），记入风险。

### P-13 admin cancel 先 kill 后落库
kill 成功但 DB 更新失败时状态不一致；且 `isAnalysisRunner` 探测失败静默。保留语义，service 化时加日志。

### P-14 无 body 大小限制
除 signup-code(2048)/retry(1024) 外无上限。修复：全局 body 上限中间件（默认 1MB，超限 413 `{error}`；admin 表单含 key/JSON 选项，1MB 充裕）。

### P-15 无优雅停机
SIGTERM 直接断连，DB 池不关。修复：停止接收→等在途≤10s→`client.end()`（core drizzle 导出 `client`）。

### P-16 无健康就绪端点
修复：additive `/api/health/ready`（DB `select 1`，失败 503）。

### P-17 无测试、无 OpenAPI、无 CI 覆盖 backend 路由
修复（Phase 3）：node:test 单测（apps/backend/tests/）+ 真实后端集成测试（临时库模式）+ OpenAPI 3.1 + docs/api.md。

### P-18 运行工具链
`apps/backend` 无 tsx 依赖（dev 脚本依赖外部解析）；本 worktree 用 `apps/workers/node_modules/.bin/tsx` + `TSX_TSCONFIG_PATH=apps/backend/tsconfig.json` 运行（node_modules 不入 git，不改根 lockfile——根配置属 W4）。记录为环境事实。

## 4. 冻结红线自查（本轮改造承诺）

- 路径/方法/成功响应字段名：零删改；新增仅 additive（/api/health/ready、x-request-id 头、限流 429 仅在滥用时出现）。
- 错误 body 保持 `{error: string}`；新增可选 `code` 字段仅在不破坏现有前端解析（只读 error）前提下引入——**本轮默认不加 code，除非监工批准**（保守）。
- 各端点现状状态码语义（402/422/200+error/403-vs-401/404-vs-400）逐一保留，见 §2 表。
- core 导出只 import 不修改；Python :8008 接口不触碰。

## 5. Phase 1b 基座落地（2026-12-31）

新增模块（均在 `apps/backend/src/`，未越界）：

| 模块 | 职责 | 对应问题 |
| --- | --- | --- |
| `errors.ts` | `AppError` 层级（badRequest/unauthorized/forbidden/notFound/conflict/paymentRequired/unprocessable/rateLimited/unavailable/internal）+ `toErrorHttpResponse` 全局映射（识别 AppError/ZodError/@core 域错误 PaperTradeError·ModelSelectionError·AmountRangeError/23505，未知→泛化 500）。`ApiError` 保留为别名兼容旧导入。 | P-02 |
| `logger.ts` | 结构化 JSON 日志（ts/level/msg/requestId/method/path/status/durationMs/userId?）；`SENSITIVE_KEY` 正则丢弃 cookie/token/secret/password/api_key/keyring/session/report/content/body/payload 字段；字符串截断 500；Error→{name,message,stack}（仅服务端）。级别由 `STOCKDEPTH_LOG_LEVEL` 控制，默认 info。 | P-03 |
| `middleware.ts` | `resolveRequestId`（透传合法入站 `x-request-id`，否则 UUID）、`enforceBodyLimit`（Content-Length>1MB→413）、`baseResponseHeaders`（x-request-id + nosniff）、`logCompletion`（每请求一行，仅 pathname 不含 query）。 | P-03/P-14 |
| `guards.ts` | 统一鉴权守卫：`requireUser`(401)/`optionalUser`(200+null)/`requireAdmin`(403，匿名亦 403，固化 D-03)/`requireSuperAdmin`(403)/`ensureTrustedOriginOrThrow`；成功后 `setRequestUserId` 供日志。 | P-05 |
| `validate.ts` | zod 校验 helper：`parseBody`/`parseQuery`/`parseParams`/`parseWith`，400 带首条可读信息，支持各端点冻结的自定义文案。 | P-06 |
| `rate-limit.ts` | 内存滑动窗口限流基座：每策略独立 per-key 窗口 + 独立全局 cap（避免跨端点预算串扰、支持不同窗口）；429+Retry-After；60s 清扫器（按各窗口裁剪，unref）；`resetRateLimits` 供停机/测试。 | P-07 |
| `context.ts` | 扩展 `RequestContext`：requestId/startedAt/userId + `setRequestUserId`。 | P-03 |
| `ip.ts` | `clientIp` 单一实现（x-real-ip → x-forwarded-for 首段，截断 80）。 | — |

`server.ts` 改造：路由表统一经过中间件管线（request-id→body 限制→handler→全局错误映射→完成日志）；新增 `/api/health/ready`（DB `select 1`，2s 超时，失败 503）；`app.notFound`/`app.onError` 输出 `{error}` JSON；SIGTERM/SIGINT 优雅停机（停接收→等在途≤10s→`client.end()`）；unhandledRejection/uncaughtException→日志+停机；`server.on('error')`→exit(1)。

限流推广（Phase 1b 先行两处敏感端点， foundation 可复用）：
- `POST /api/auth/sign-in`：60/min/IP + 600/min 全局（暴力破解）。
- `POST /api/auth/sign-up`：30/min/IP + 300/min 全局（批量建户；邮箱验证码已有 core 级限频，此为 IP 级叠加防御）。

**调优备注（待监工知悉）**：限流按 `clientIp` 键控，依赖反代透传 `x-real-ip`/`x-forwarded-for`（与既有 core `publicRateLimited` 同一键控模式，契约已认可）。若部署未透传，所有请求落入 `unknown` 共享桶——sign-in 60/min 为共享上限，繁忙站点需调高或确保透传。Phase 2 将按路由重构逐步把守卫/校验/限流推广到其余敏感端点。

P-01 修复：`services/stripe.ts` 改惰性 `getStripe()`（未配置时抛错，但所有调用点已被 `isStripeConfigured()` 门控或处于降级错误路径），backend 无 Stripe 密钥可正常启动（实测）。