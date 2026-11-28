"""Shared, versioned contracts for the offline pipeline and browser replay."""

from typing import Any, Literal

from pydantic import BaseModel, Field


class RepoMetrics(BaseModel):
    repo_name: str
    primary_language: str = "Unknown"
    total_files_analyzed: int = Field(default=0, ge=0)
    total_functions: int = Field(default=0, ge=0)
    total_nloc: int = Field(default=0, ge=0)
    avg_ccn: float = Field(default=0, ge=0)
    p90_ccn: float = Field(default=0, ge=0)
    max_ccn: int = Field(default=0, ge=0)
    high_complexity_funcs: int = Field(default=0, ge=0)
    has_ci: bool = False
    has_tests: bool = False
    conventional_commit_ratio: float = Field(default=0, ge=0, le=1)
    commits_sampled: int = Field(default=0, ge=0)
    detected_dependencies: list[str] = Field(default_factory=list)
    detected_skills: list[str] = Field(default_factory=list)
    evidence: dict[str, list[str]] = Field(default_factory=dict)
    skipped_files: int = Field(default=0, ge=0)
    analysis_scope: str = "Static evidence in scanned files; no repository code executed."


class SkillDemand(BaseModel):
    skill: str
    count: int = Field(ge=0)
    percentage: float = Field(ge=0, le=100)


class MarketMatchResult(BaseModel):
    target_role: str
    benchmark_skills: list[str]
    detected_in_code: list[str]
    missing_market_skills: list[str]
    skill_demand: list[SkillDemand] = Field(default_factory=list)
    snapshot_date: str
    snapshot_kind: Literal["illustrative", "curated"]
    sample_size: int = Field(ge=1)
    source: str


class GapReport(BaseModel):
    strengths: list[str]
    observed_gaps: list[str]
    actionable_mission: str
    generation_mode: Literal["template", "gemini", "cache"] = "template"
    fallback_reason: str | None = None


class AgentEvent(BaseModel):
    schema_version: Literal["1.0"] = "1.0"
    run_id: str
    repo: str
    event_id: str
    ts: int
    agent_id: Literal["profiler", "market_hunter", "gap_analyst"]
    desk_id: int = Field(ge=1, le=3)
    stage: Literal["STATIC_AUDIT", "MARKET_MATCH", "SYNTHESIS"]
    status: Literal["WORKING", "SUCCESS", "ERROR"]
    duration_ms: int = Field(default=2200, ge=0, le=60000)
    bubble_text: str
    payload: dict[str, Any] = Field(default_factory=dict)
