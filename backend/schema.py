"""Shared, versioned contracts for the offline pipeline and browser replay."""

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class FrozenModel(BaseModel):
    model_config = ConfigDict(frozen=True, validate_default=True)


class FrozenDict(dict):
    """JSON-serializable mapping whose values are immutable tuples."""
    def _deny(self, *args, **kwargs):
        raise TypeError("Stage evidence is immutable.")

    __setitem__ = __delitem__ = clear = pop = popitem = setdefault = update = __ior__ = _deny

    def __deepcopy__(self, memo):
        return self


class RepoMetrics(FrozenModel):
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
    detected_dependencies: tuple[str, ...] = ()
    detected_skills: tuple[str, ...] = ()
    evidence: dict[str, tuple[str, ...]] = Field(default_factory=dict)
    skipped_files: int = Field(default=0, ge=0)
    analysis_scope: str = "Static evidence in scanned files; no repository code executed."

    @field_validator("evidence")
    @classmethod
    def freeze_evidence(cls, value):
        return FrozenDict(value)


class SkillDemand(FrozenModel):
    skill: str
    count: int = Field(ge=0)
    percentage: float = Field(ge=0, le=100)


class MarketMatchResult(FrozenModel):
    target_role: str
    benchmark_skills: tuple[str, ...]
    detected_in_code: tuple[str, ...]
    missing_market_skills: tuple[str, ...]
    skill_demand: tuple[SkillDemand, ...] = ()
    snapshot_date: str
    snapshot_kind: Literal["illustrative", "curated"]
    sample_size: int = Field(ge=1)
    source: str


Priority = Literal["security", "tests", "complexity", "ci", "stack", "maintenance"]


class GapReport(FrozenModel):
    strengths: tuple[str, ...]
    observed_gaps: tuple[str, ...]
    actionable_mission: str
    generation_mode: Literal["template", "gemini", "cache"] = "template"
    fallback_reason: str | None = None
    priority: Priority = "maintenance"


class SecurityFinding(FrozenModel):
    type: str
    file: str
    line: int = Field(ge=1)
    masked: Literal["[REDACTED]"] = "[REDACTED]"
    severity: Literal["high", "review"] = "high"


class SecurityReport(FrozenModel):
    findings: tuple[SecurityFinding, ...] = ()
    has_gitignore: bool
    gitignore_effectiveness_verified: Literal[False] = False
    license: str | None = None
    license_verified: Literal[False] = False
    history_scanned: Literal[False] = False
    scan_scope: Literal["current_tracked_files", "local_files_tracking_unavailable"]
    tracked_files_only: bool
    scanned: bool = True
    scanned_files: int = Field(ge=0)
    skipped_files: int = Field(ge=0)
    warnings: tuple[str, ...] = ()
    total_findings: int = Field(default=0, ge=0)
    findings_truncated: bool = False


class MissionStep(FrozenModel):
    title: str
    instructions: str
    path: str | None = None
    path_status: Literal["existing", "create", "not_applicable"]

    @model_validator(mode="after")
    def path_matches_status(self):
        if (self.path is None) != (self.path_status == "not_applicable"):
            raise ValueError("A concrete path needs existing/create status.")
        if self.path is not None and (self.path.startswith(("/", "\\")) or ".." in self.path.replace("\\", "/").split("/") or ":" in self.path or any(ord(character) < 32 for character in self.path)):
            raise ValueError("Mission paths must be relative and contained in the repository.")
        return self


class MissionBlueprint(FrozenModel):
    filename: Literal["MISSION_CHALLENGE.md"] = "MISSION_CHALLENGE.md"
    run_id: str | None = None
    title: str
    priority: Priority
    steps: tuple[MissionStep, ...]
    acceptance_criteria: tuple[str, ...]
    markdown: str


class PipelineState(FrozenModel):
    schema_version: Literal["2.0"] = "2.0"
    run_id: str
    repo: str
    metrics: RepoMetrics | None = None
    stack: tuple[str, ...] = ()
    security: SecurityReport | None = None
    market: MarketMatchResult | None = None
    synthesis: GapReport | None = None
    mission: MissionBlueprint | None = None

    @model_validator(mode="after")
    def require_prior_stage(self):
        values = (self.metrics, self.security, self.market, self.synthesis, self.mission)
        for earlier, later in zip(values, values[1:]):
            if later is not None and earlier is None:
                raise ValueError("Pipeline stages must be written in order.")
        return self

    def advance(self, **updates):
        allowed = {"metrics", "stack", "security", "market", "synthesis", "mission"}
        if set(updates) - allowed:
            raise ValueError("A stage cannot replace pipeline identity.")
        for key in updates:
            if key != "stack" and getattr(self, key) is not None:
                raise ValueError("An existing stage cannot be overwritten.")
        if "stack" in updates and self.metrics is not None:
            raise ValueError("Only the Profiler writes stack evidence.")
        return type(self).model_validate({**self.model_dump(), **updates})


class AgentEvent(BaseModel):
    schema_version: Literal["1.0", "2.0"] = "2.0"
    run_id: str
    repo: str
    event_id: str
    ts: int
    agent_id: Literal["profiler", "security_sentry", "market_hunter", "gap_analyst", "mission_architect"]
    desk_id: int = Field(ge=1, le=5)
    stage: Literal["STATIC_AUDIT", "SECURITY_SCAN", "MARKET_MATCH", "SYNTHESIS", "MISSION_BLUEPRINT"]
    status: Literal["WORKING", "SUCCESS", "ERROR"]
    duration_ms: int = Field(default=2200, ge=0, le=60000)
    bubble_text: str
    payload: dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def identity_matches_version(self):
        roles = {
            "profiler": (1, "STATIC_AUDIT"),
            "security_sentry": (2, "SECURITY_SCAN"),
            "market_hunter": (3, "MARKET_MATCH"),
            "gap_analyst": (4, "SYNTHESIS"),
            "mission_architect": (5, "MISSION_BLUEPRINT"),
        }
        if self.schema_version == "1.0":
            roles = {"profiler": (1, "STATIC_AUDIT"), "market_hunter": (2, "MARKET_MATCH"), "gap_analyst": (3, "SYNTHESIS")}
        expected = roles.get(self.agent_id)
        if expected is None or expected[1] != self.stage or (self.schema_version == "1.0" and expected[0] != self.desk_id):
            raise ValueError("Agent identity does not match event contract version.")
        return self
