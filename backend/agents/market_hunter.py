import json
from pathlib import Path
from schema import RepoMetrics, MarketMatchResult

def match_market_demand(metrics: RepoMetrics) -> MarketMatchResult:
    snapshot_path = Path(__file__).parent.parent / "data" / "hn_jobs_snapshot.json"
    with open(snapshot_path, "r", encoding="utf-8") as f:
        benchmarks = json.load(f)
        
    lang_data = benchmarks.get(metrics.primary_language, benchmarks["Python"])
    benchmark_skills = lang_data["benchmark_skills"]
    
    detected = []
    if metrics.has_ci:
        detected.append("CI/CD Actions")
    if metrics.has_tests:
        detected.append("Pytest" if metrics.primary_language == "Python" else "Unit Testing")
        
    missing = [skill for skill in benchmark_skills if skill not in detected]
    
    return MarketMatchResult(
        target_role=f"Remote {metrics.primary_language} Engineer",
        benchmark_skills=benchmark_skills,
        detected_in_code=detected,
        missing_market_skills=missing
    )
