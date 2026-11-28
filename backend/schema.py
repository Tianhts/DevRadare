from pydantic import BaseModel, Field
from typing import List, Dict, Any

class RepoMetrics(BaseModel):
    repo_name: str
    primary_language: str
    total_files_analyzed: int
    avg_ccn: float = Field(description="Rata-rata Cyclomatic Complexity")
    max_ccn: int = Field(description="Nilai CCN tertinggi")
    high_complexity_funcs: int = Field(description="Fungsi kompleksitas tinggi > 15")
    has_ci: bool = Field(description="Status CI/CD")
    has_tests: bool = Field(description="Status Unit Test")
    conventional_commit_ratio: float = Field(description="Rasio commit rapi")

class MarketMatchResult(BaseModel):
    target_role: str
    benchmark_skills: List[str]
    detected_in_code: List[str]
    missing_market_skills: List[str]

class GapReport(BaseModel):
    strengths: List[str]
    observed_gaps: List[str]
    actionable_mission: str

class AgentEvent(BaseModel):
    event_id: str
    ts: int
    agent_id: str
    desk_id: int
    stage: str
    status: str
    bubble_text: str
    payload: Dict[str, Any]
