"""Deterministic keyword counts on a dated, explicitly labelled snapshot."""

import json
import re
from pathlib import Path

from schema import MarketMatchResult, RepoMetrics, SkillDemand

SNAPSHOT_PATH = Path(__file__).resolve().parent.parent / "data" / "hn_jobs_snapshot.json"
SKILL_PATTERNS = {
    "Redis": r"\bredis\b",
    "Docker": r"\b(?:docker|containers?|containerization)\b",
    "PostgreSQL": r"\b(?:postgresql|postgres)\b",
    "gRPC": r"\bgrpc\b",
    "CI/CD": r"\b(?:ci/cd|continuous integration|github actions)\b",
    "Unit Testing": r"\b(?:unit tests?|unit testing|automated testing|pytest)\b",
}


def match_market_demand(metrics: RepoMetrics, snapshot_path: Path | None = None) -> MarketMatchResult:
    snapshot = json.loads((snapshot_path or SNAPSHOT_PATH).read_text(encoding="utf-8"))
    jobs = snapshot["jobs"]
    if not isinstance(jobs, list) or not jobs or any(not isinstance(job, dict) or not isinstance(job.get("text"), str) for job in jobs):
        raise ValueError("Snapshot needs at least one job with plain text.")
    if snapshot.get("sample_size") != len(jobs):
        raise ValueError("Snapshot sample_size must match its job count.")
    if snapshot.get("snapshot_kind") == "curated" and any(not job.get("source_url", "").startswith("https://") for job in jobs):
        raise ValueError("Curated jobs need individual HTTPS source URLs.")
    counts = {skill: sum(bool(re.search(pattern, job["text"], re.I)) for job in jobs) for skill, pattern in SKILL_PATTERNS.items()}
    demand = [SkillDemand(skill=skill, count=count, percentage=round(count / len(jobs) * 100, 1)) for skill, count in sorted(counts.items(), key=lambda item: (-item[1], item[0])) if count]
    benchmark = [item.skill for item in demand]
    detected = sorted(set(metrics.detected_skills) | ({"CI/CD"} if metrics.has_ci else set()) | ({"Unit Testing"} if metrics.has_tests else set()))
    return MarketMatchResult(target_role=f"{metrics.primary_language} engineering sample", benchmark_skills=benchmark, detected_in_code=detected, missing_market_skills=[skill for skill in benchmark if skill not in detected], skill_demand=demand, snapshot_date=snapshot["snapshot_date"], snapshot_kind=snapshot["snapshot_kind"], sample_size=len(jobs), source=snapshot["source"])
