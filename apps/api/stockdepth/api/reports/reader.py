"""Read report metadata independently of the HTTP server."""
import json
from pathlib import Path

REPORT_ORDER = [
    ("progress", "Analysis progress", ["progress.md"]),
    ("market", "Market Analyst", ["market_report.md", "1_analysts/market.md"]),
    ("sentiment", "Sentiment Analyst", ["sentiment_report.md", "1_analysts/sentiment.md"]),
    ("news", "News Analyst", ["news_report.md", "1_analysts/news.md"]),
    ("fundamentals", "Fundamentals Analyst", ["fundamentals_report.md", "1_analysts/fundamentals.md"]),
    ("research_debate", "Research Debate", ["research_debate.md"]),
    ("bull", "Bull Researcher", ["bull_history.md", "2_research/bull.md"]),
    ("bear", "Bear Researcher", ["bear_history.md", "2_research/bear.md"]),
    ("research", "Research Manager", ["investment_plan.md", "2_research/manager.md"]),
    ("trader", "Trader", ["trader_investment_plan.md", "3_trading/trader.md"]),
    ("risk_debate", "Risk Debate", ["risk_debate.md"]),
    ("aggressive", "Aggressive Risk", ["aggressive_history.md", "4_risk/aggressive.md"]),
    ("conservative", "Conservative Risk", ["conservative_history.md", "4_risk/conservative.md"]),
    ("neutral", "Neutral Risk", ["neutral_history.md", "4_risk/neutral.md"]),
    ("decision", "Portfolio Decision", ["final_trade_decision.md", "5_portfolio/decision.md"]),
    ("complete", "Complete Report", ["complete_report.md"]),
    ("execution", "Execution Metrics", ["execution_summary.md"]),
]


def file_mtime(path: Path) -> float:
    try:
        return path.stat().st_mtime
    except FileNotFoundError:
        return 0


def report_dir_for(run_dir: Path) -> Path:
    return run_dir / "reports"


def read_report_files(run_dir: Path, include_content: bool = True) -> list[dict]:
    reports = []
    report_dir = report_dir_for(run_dir)
    for key, title, candidates in REPORT_ORDER:
        for rel in candidates:
            path = report_dir / rel
            if path.exists():
                stat = path.stat()
                reports.append(
                    {
                        "key": key,
                        "title": title,
                        "relative_path": str(path.relative_to(report_dir)),
                        "mtime": stat.st_mtime,
                        "size": stat.st_size,
                        "version": f"{rel}:{stat.st_mtime_ns}:{stat.st_size}",
                        **({"path": str(path), "content": path.read_text(encoding="utf-8", errors="replace")} if include_content else {}),
                    }
                )
                break
    return reports


def report_version(reports: list[dict]) -> str:
    # Metadata only: no report body reads or hashing on each poll.
    import hashlib
    return hashlib.sha256(json.dumps([(r['key'], r['version']) for r in reports], separators=(',', ':')).encode()).hexdigest()
