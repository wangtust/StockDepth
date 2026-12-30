# W4 · Python 分析引擎审计（Phase 1b）

日期：2026-12-31 · 审计人：W4 · 范围：`apps/api/**`（只读审计 + 后续保守加固依据）
关联契约：CONTRACTS §2（wire 协议冻结）。本文是 §2 冻结的参考清单与加固依据。

## 1. 模块结构

```
apps/api/
  pyproject.toml            # name=stockdepth 0.2.5, requires-python>=3.10, console script stockdepth=cli.main:app
  requirements-ci.lock      # uv 编译，--python-version 3.11，hash 锁定（CI 安装唯一来源）
  Dockerfile                # python:3.12-slim（与 CI 3.11 不一致，见发现 F8）
  cli/                      # 交互式 CLI（typer+rich+questionary，main.py 1289 行；非服务路径）
  scripts/smoke_structured_output.py
  stockdepth/
    default_config.py       # DEFAULT_CONFIG dict + _ENV_OVERRIDES（11 个 STOCKDEPTH_* → config 键）
    api/                    # 服务层（:8008）
      server.py             #   ThreadingHTTPServer：/api/options /api/runs /api/run /api/run/status /api/start + 静态 web viewer
      analysis_runner.py    #   子进程入口：跑 LangGraph 工作流、落盘报告/检查点/用量/计时
      processes.py          #   RunnerRegistry：spawn/去重/租约标记 runner_exit.json/reaper/shutdown
      usage.py              #   UsageRecorder（langchain callback）：调用元数据落盘 usage.json；is_quota_exhausted 分类
      timing.py             #   TimingRecorder（可选，STOCKDEPTH_TIMING_ENABLED）
      costs.py              #   token 成本估算（cached_tokens/estimate_cost）
      execution_metrics.py  #   execution_summary.md
      model_probe.py        #   管理员连通性探针（stdin JSON → stdout STOCKDEPTH_PROBE_RESULT=...）
      report_persistence.py #   原子写 + 去重缓存（tempfile+replace）
      index.html/app.js/style.css  # web viewer 静态资源（与 .py 同目录，见 F2）
    agents/                 # 分析师/研究员/风控/交易员 agent 与工具（langchain）
    workflows/              # LangGraph 图、检查点、执行冻结 execution_config、并行分析师、反思层
    data/                   # 数据源适配：yfinance/alpha_vantage/chinese_market(东财+巨潮)/reddit/stocktwits
    providers/              # LLM 客户端工厂：openai 兼容/anthropic/google/azure + 限流 + 请求闸门
  tests/                    # 46 个测试文件；conftest 离线护栏（STOCKDEPTH_TEST_OFFLINE=1 禁外联、只允许回环）
```

依赖重量级：langchain-core/openai/anthropic/google-genai/experimental、langgraph(+sqlite checkpoint)、
pandas、yfinance、requests、typer/rich/questionary、backtrader、redis（声明但服务路径未直接使用）。

## 2. wire 协议清单（CONTRACTS §2 冻结参考）

### 2.1 鉴权

- HTTP Basic：`STOCKDEPTH_WEB_USERNAME`（默认 admin）/ `STOCKDEPTH_WEB_PASSWORD`。
  **密码为空 ⇒ 完全关闭鉴权**（`authenticated()` 直接 True）。生产必须设置（.env.example 有要求）。
- workers 侧凭据：`STOCKDEPTH_API_USERNAME/PASSWORD`（回退 `STOCKDEPTH_WEB_*`），无密码时不发 Authorization 头。

### 2.2 HTTP 端点（`server.py`）

| 方法 | 路径 | 请求 | 成功响应（冻结字段） | 备注 |
| --- | --- | --- | --- | --- |
| GET | `/api/options` | – | `{languages[],depths[],analysts[],providers[]{label,value,base_url,quick_models[],deep_models[]}}` | web viewer 配置目录；providers 表在 server.py 硬编码（16 家） |
| GET | `/api/runs` | – | `{runs[]{ticker,date,updated_at,status,report_count}}` | 扫描 LOGS_DIR |
| GET | `/api/run` | query: `run_id` 或 `ticker`+`date` | `{ticker,date,run_id,status,updated_at,reports[]{key,title,relative_path,mtime,size,version,path,content},report_version,message_log,runner_log,usage{calls[],history_complete}}` | 全量（含报告正文） |
| GET | `/api/run/status` | 同上 | 同上去掉 `path/content`；仅 failed 时附 `runner_log` 尾 4000 字符 | 轻量轮询；workers 先打它、version 变化再打全量 |
| POST | `/api/start` | JSON body（见 2.3） | `{ticker,date,run_id,realtime_data,status,pid}`，status ∈ `started`/`already-running`/`complete` | 幂等：同 key 运行中去重；完成且报告齐 ⇒ complete 不再启动 |
| GET | 其他 | – | 静态文件（WEB_DIR=stockdepth/api 目录） | ⚠ 见 F2 |

- `status` 取值（run_status）：`running`/`failed`/`complete`/`partial`/`empty`；failed 判定含 runner_exit.json 非零码 + web_runner.log 尾部失败标记（`Traceback (most recent call last)`、`Analysis failed:`、`Error code: 402/429`、`RateLimitError`、`insufficient_balance`、`Too many requests`）。**⚠ 这些标记字符串是 workers/状态机依赖的事实协议，日志格式改造必须保留（见 F6）。**
- 错误响应：`{"error": "<str(exc)>"}`，状态码 400（校验/启动失败）、401（未认证）、404（未知路径）。POST 错误消息会对 `models.*.api_key` 与 legacy `api_key` 做 `[redacted]` 替换（server.py:470-481）。
- 路径安全：`safe_run_dir` 强制 run 目录位于 LOGS_DIR 内；`safe_ticker_component` 拒绝路径穿越字符（data/utils.py）。

### 2.3 POST /api/start 请求体（workers `analysis-worker.ts` 发送，冻结）

```jsonc
{
  "run_id": "…",                  // 必填语义：job.runId 或 legacy-job-<id>
  "job_id": 123,                  // 可选，注入 STOCKDEPTH_JOB_ID
  "memory_owner": 7,              // 可选正整数，用户 ID
  "analyst_concurrency": 4,       // 可选，1|2|4（默认 env STOCKDEPTH_ANALYST_CONCURRENCY 或 4）
  "max_tool_rounds": 5,           // 可选 1..20（默认 env STOCKDEPTH_MAX_TOOL_ROUNDS 或 5）
  "ticker": "NVDA", "date": "2026-12-31",   // date 必须 YYYY-MM-DD
  "realtime_data": false, "language": "English", "depth": 1|3|5,
  "analysts": ["market","news","fundamentals"],
  "models": {                     // 新式：双模型配置（与 legacy 二选一）
    "quick": { "id", "model_version_id", "provider", "base_url"?, "model",
               "options"?, "api_key", "prices"?{currency,unit,unit_tokens,input,cache,output} },
    "deep":  { …同上 }
  },
  // legacy 分支（无 models 时）：provider/quick_model/deep_model[/base_url][/api_key]
  "model_prices": {},             // 可选，旧式按模型名计价
  "portfolio": { … }              // 可选，PortfolioContext（pydantic 校验）
}
```

server 侧校验全部 fail-fast 为 400 `{error}`：date 格式、depth∈{1,3,5}、analysts 非空列表、
analyst_concurrency∈{1,2,4}、max_tool_rounds 1..20、memory_owner 正整数、models.quick/deep 各需 id/provider/model、
需要 key 的 provider 缺 api_key ⇒ 报错。

### 2.4 非 HTTP 集成面

| 面 | 调用方 | 契约 |
| --- | --- | --- |
| `python -m stockdepth.api.model_probe` | backend `@core/server/test-model-server.ts` 子进程 | stdin JSON `{provider,modelName,baseUrl,apiKey(明文)}`；stdout 末行 `STOCKDEPTH_PROBE_RESULT={"success":true}` 或 `{"error":"…"}`；调用方 35s SIGKILL，探针内 timeout=25/max_retries=0 |
| `python -m stockdepth.api.server` | `scripts/manage.py`（bin/stockdepth） | env：STOCKDEPTH_WEB_HOST/PORT、STOCKDEPTH_RESULTS_DIR、凭据等 |
| `analysis_runner.py` 子进程 | server.py spawn | CLI 参数（--ticker/--date/--language/--depth/--analysts/--checkpoint/--run-id/--realtime-data/--analyst-concurrency/--max-tool-rounds/--memory-owner/--provider/--base-url/--quick-model/--deep-model/--asset-type/--portfolio-file）+ env 注入（STOCKDEPTH_MODEL_CONFIGS/STOCKDEPTH_MODEL_PRICES/STOCKDEPTH_JOB_ID/STOCKDEPTH_PORTFOLIO_CONTEXT/<provider key env>）；退出码 0/1，`runner_exit.json` 持久化 returncode |
| 报告/用量文件 | workers 经 HTTP 读取后入库 | `reports/*.md`、`usage.json`、`execution.json`、`latest_state.json`、`progress.json`（原子写：tempfile+replace） |

### 2.5 workers 侧调用策略（只读记录，属 W3 域）

`fetchWithBackoff`：GET 4 次指数退避（500ms·2^n+抖动，≤15s，尊重 Retry-After），**变更类（POST /api/start）只发 1 次不重放**（注释明确：避免重复启动）；30s AbortSignal。`RunPoller` 先 /api/run/status 比对 `report_version`，变化才拉全量 /api/run；对 404/405 降级 legacy 全量轮询。

## 3. 配置管理现状

- **集中点 1**：`default_config.py` —— DEFAULT_CONFIG dict（结果/缓存/内存目录、LLM、辩论轮次、数据 vendor、基准映射）+ `_ENV_OVERRIDES` 表（11 个 `STOCKDEPTH_*` 环境变量按默认值类型强制转换）。注释明确「新增覆盖只加一行」。
- **集中点 2**：`data/config.py` —— 全局单例 `_config`（deepcopy 读写），`set_config` 一层深合并。
- **分散点**：server.py 直接读 `STOCKDEPTH_WEB_HOST/PORT`、`STOCKDEPTH_RESULTS_DIR`、凭据、`STOCKDEPTH_ANALYST_CONCURRENCY`、`STOCKDEPTH_MAX_TOOL_ROUNDS`、`OLLAMA_BASE_URL`；providers/rate_limit.py 读 `STOCKDEPTH_PROVIDER_<X>_RPM`、`STOCKDEPTH_PROVIDER_RPM`、`STOCKDEPTH_MODEL_MAX_RETRIES`、`STOCKDEPTH_RATE_LIMIT_DIR`；trading_graph 读 `STOCKDEPTH_MODEL_MAX_RETRIES`；analysis_runner 读 `STOCKDEPTH_TIMING_ENABLED`、`STOCKDEPTH_JOB_ID`、`STOCKDEPTH_MODEL_CONFIGS`、`STOCKDEPTH_PORTFOLIO_CONTEXT`。
- **问题**：无统一启动校验/fail-fast 汇总；类型强制只在 _ENV_OVERRIDES 与个别校验点（timeout/retries 在 trading_graph 校验）；无效值多数在首次使用时才炸。

## 4. 错误处理现状

- server.py：do_POST 全局 `except Exception` → 400 `{error}` + 密钥脱敏；do_GET 的校验错误同样 400。无异常分类层级；`str(exc)` 可能带内部路径（如 OSError）。
- analysis_runner：顶层 `except Exception` → 脱敏 → `logging.error("Analysis failed: %s")` → `SystemExit(1)`；finally 链保证报告/指标落盘。
- 分类仅两处成熟：`usage.is_quota_exhausted`（正则，中英文余额/配额/401008 等）与 `model_probe.probe`（HTTP 状态码 → 用户文案映射）。
- 数据层：各 fetch 函数普遍 `except Exception: return 空/降级`（chinese_market、reddit、stocktwits），alpha_vantage 有 `AlphaVantageRateLimitError`（唯一自定义异常）。
- 31 处 `except Exception`/bare except（grep 计数）；多数为有意的数据降级，但无统一日志记录降级原因。

## 5. 日志现状

- 仅 `analysis_runner.main()` 配置 logging（root WARNING + stockdepth INFO，文本格式）；输出重定向到 `web_runner.log`（server spawn 时 stdout/stderr 合并）。
- 其余模块 `getLogger(__name__)` 但无人配置（依赖 runner 的 basicConfig）；server.py 用 `sys.stderr.write` 手写访问日志（`[HH:MM:SS] …`）+ 启动 print。
- 无结构化日志、无 request-id、无级别约定。
- **隐私基线良好**：usage.py 文档明确「不存 prompt/响应/凭据」；progress.json 只存公开回复与工具结果、排除模型推理；report_version 只哈希元数据不读正文；错误消息脱敏 api_key。
- **约束**：web_runner.log 的失败标记字符串被 run_status 消费（见 2.2），结构化改造必须保留这些标记或同步改 server.py 判定（两者都在 apps/api 内，可同改，但属行为敏感区）。

## 6. HTTP 客户端超时/重试清单

| 客户端 | 超时 | 重试/退避 | 备注 |
| --- | --- | --- | --- |
| LLM·OpenAI 兼容（openai_client） | `timeout=600` setdefault（仅 openai-compatible 分支显式；其余依赖 kwargs/SDK 默认） | `max_retries` 默认 2（rate_limit.provider_runtime_options，0..5 校验）+ ProviderRateLimiter（RPM，文件锁）+ RequestGate（并发闸，wait_timeout=timeout） | trading_graph 统一校验 timeout∈(0,3600]、retries∈[0,5] |
| LLM·Anthropic/Google/Azure | 直接构造无回退默认（显式 None 禁用 SDK 默认）；runner 路径经 trading_graph timeout=600 生效 | 同上运行时选项 | F4 已补 setdefault 回退（2026-12-31） |
| Alpha Vantage（alpha_vantage_common） | ~~无超时~~ **已修（F1，2026-12-31）**：(5, 30)s 有界超时 | 瞬时网络错误 1 次有界重试（0.5s 退避）；HTTP 状态/限流不重试 | 响应内 "Information" 字段判限流 → AlphaVantageRateLimitError |
| 东财/巨潮（chinese_market） | 8–12s | 无 | 异常吞掉返回空 |
| reddit / stocktwits（urllib） | 10s | 无 | 优雅降级 |
| yfinance（market_adapter） | 15s | 无 | |
| cli/utils、cli/announcements | 10s/可配 | 无 | CLI 路径 |
| model_probe | 25s | max_retries=0 | 调用方再包 35s SIGKILL |

## 7. 发现与 Phase 3 保守加固提案（全部不改 wire）

| # | 发现 | 严重度 | 提案（最小改动） |
| --- | --- | --- | --- |
| F1 | `alpha_vantage_common._make_api_request` 的 `requests.get` 无 timeout | 高（可挂死分析线程） | **已实施（830d5cd）**：(5, 30)s 有界超时 + 瞬时网络错误 1 次有界重试（0.5s 退避）；HTTP 状态/限流不重试，异常类型兼容 |
| F2 | 静态服务暴露 `stockdepth/api` 全部文件（含 .py 源码、__pycache__）；且无密码时鉴权全开 | 中（内网服务，Basic 已配时仅认证用户可见） | **已实施（bad9416，监工批准黑名单式）**：translate_path 拒绝 .py/.pyc/.pyo/.pyd、__pycache__、隐藏条目（仅对服务相对路径判定，~/.local 祖先不误伤）；/api/* 不变；白名单化留作后续 ADR |
| F3 | `read_json_body` 无 Content-Length 上限 | 低 | **已实施（89b5fb5）**：2 MiB 上限，超限 400 {error}；HTTP/1.0 关连语义下未读残 body 安全 |
| F4 | ~~Anthropic/Google/Azure 客户端无 timeout 默认值~~ **实证修正（2026-12-31）**：langchain 各客户端的 `timeout` kwarg 经字段 alias/真实字段生效（ChatOpenAI/Azure→`request_timeout` alias=timeout；ChatAnthropic→`default_request_timeout` alias=timeout；ChatGoogle→真实 `timeout` 字段），trading_graph 的 600s 预算在 SaaS 路径**有效**；显式 `None` 才会禁用 SDK 默认。真实缺口＝**直接构造（CLI 等）无 timeout 回退默认**（openai-compatible 分支原有 setdefault 即此模式） | 中 | 四家客户端 get_llm 统一 `setdefault("timeout", 600)` 回退（caller 显式值优先；SaaS 路径 no-op）——**已实施** |
| F5 | 配置分散、无启动 fail-fast 汇总 | 中 | **已实施（db05f08）**：`stockdepth/runtime_env.py` 表驱动校验（端口/并发/轮次/重试/JOB_ID/目录/RPM），server.main 与 analysis_runner.main 启动即验、错误点名汇总；default_config 强制转换报错点名变量；未知变量不拒（前向兼容） |
| F6 | 无结构化日志；server 访问日志手写 | 低 | **已实施（13add56，保守范围）**：server 访问日志一行式（ISO 时间戳+请求行+状态+字节+耗时；不记 body/头/凭据）。runner JSON lines 开关**缓行**：web_runner.log 是消费件（失败标记+管理员展示），JSON 化属 wire 相邻行为变更且无当前消费方——「不记密钥/提示词正文」要求已由既有脱敏+usage.py 设计满足；理由记录于此，如需再议 |
| F7 | 错误无分类层级，`str(exc)` 直出可能带路径 | 低-中 | **已实施（1812bed）**：`api/errors.py` 分类 quota→rate_limit→upstream→validation→internal；internal 响应泛化+细节进服务日志；validation/provider 文案原样；runner 失败日志追加 (category=…) 后缀（`Analysis failed:` 标记保留）；{error} 形状与 400 状态码不变；可选 `code` 字段留待有消费方时再加 |
| F8 | Dockerfile `python:3.12-slim` vs CI/lock 3.11 | 低 | **已实施（15858b2，监工批准）**：python:3.11-slim，与 lock/CI/sd311 实测一致 |
| F9 | ThreadingHTTPServer 无请求读超时（慢速客户端占线程） | 低 | **已实施（13add56）**：Handler timeout=60（worker 客户端 30s abort 之上留裕量）；停滞客户端实测到点断开并记一行日志 |
| F11 | server.py 代码默认 `STOCKDEPTH_WEB_HOST=0.0.0.0`，README 宣称默认 127.0.0.1（文档与代码不一致；Dockerfile 已显式 0.0.0.0 不受影响） | 中 | **已实施（监工第 4 轮批准）**：默认改 127.0.0.1（`resolve_bind_host`，空值也回退 loopback 防 INADDR_ANY 误绑）；Dockerfile 显式设置不受影响；默认值行为单测 4 条；ARCHITECTURE/runbook 已记录 |
| F10 | `usage.json`/报告写入无文件锁；同 run 并发写依赖单 runner 假设 | 低 | RunnerRegistry 已保证同 key 单进程；文档化该不变量即可，不加锁（避免过度工程） |

**不做**：不重构 agents/workflows 业务逻辑；不改任何端点路径/字段语义；不动 REPORT_ORDER/REPORT_MAP（workers 按 key 消费）；不改 `usage.json` 结构（backend 消费）；不改 execution.json 冻结语义。

## 8. 测试与运行时基线（Phase 1c 结论）

- 本机运行时事实：系统 `python3`=3.10.12（Ubuntu jammy）；conda base=3.14.10；**无系统 3.11/3.12/3.13**。任务书所述「系统 python3.14」实际对应 conda base 3.14.10。
- 已建 `~/miniconda3/envs/sd311`（conda-forge，Python 3.11.18）：`pip install --require-hashes -r apps/api/requirements-ci.lock` + `pip install --no-deps --no-build-isolation ./apps/api` 全部成功，`pip check` 无冲突。**3.14 未用于验证**（CI 锁定 3.11，3.14 无锁文件覆盖，不冒进）。
- `scripts/ci/test-python.py` 基线：**通过**——360 passed, 1 deselected, 83 subtests passed, 13.04s（解释器 sd311，离线护栏生效，无外联）。详见 w4-baseline.md。
- 测试质量：conftest 提供离线网络护栏（非回环连接直接 AssertionError）、占位 API key、mock_llm_client fixture；测试覆盖 provider 能力表、限流、结构化输出、检查点恢复、成本、进度报告、stage2–4 等。

## 9. 裁决记录与 Phase 3 完成状态（2026-12-31）

- 监工第 2 轮批复：F2 黑名单式收窄批准（白名单暂不做，如需再出 ADR）；F8 Dockerfile 3.11 对齐批准；Phase 3 顺序 F1→F4→F3→F5→F7→F6→F9 批准，每步后 test-python.py。
- **Phase 3 全部完成**：F1(830d5cd) F4(93ea846) F3(89b5fb5) F5(db05f08) F7(1812bed) F6+F9(13add56) F2(bad9416) F8(15858b2)。测试 360→399 passed（+39：runtime_env 8、错误分类 8、静态收窄 23），每步 test-python.py 全绿，关键路径 live 冒烟（fail-fast/body 上限/错误泛化/访问日志/超时/静态 404-200）。
- 仍开放：F10（单 runner 不变量文档化，随 Phase 4 架构文档）；F11（WEB_HOST 默认值 0.0.0.0→127.0.0.1，涉部署行为，待监工单独确认）；runner JSON lines（缓行，见 F6 行）。