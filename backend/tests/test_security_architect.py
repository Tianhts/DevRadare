"""Offline adversarial fixtures: only synthetic credential-shaped strings are used."""

import contextlib
import io
import json
import os
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pydantic import ValidationError

from agents.gap_analyst import generate_gap_analysis
from agents.market_hunter import match_market_demand
from agents.mission_architect import build_mission
from agents.profiler import _scan_files, audit_repository
from agents.security_sentry import SECRET_PATTERNS, redact_text, sanitize_public, scan_repository
from pipeline import run_devradar
from schema import AgentEvent, PipelineState, RepoMetrics


class SecurityArchitectTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix="devradar-sentry-")
        self.root = Path(self.temporary.name) / "target"
        self.root.mkdir()
        self.output = Path(self.temporary.name) / "output" / "events.jsonl"
        self.environment = patch.dict(os.environ, {"GEMINI_API_KEY": "", "GEMINI_MODEL": ""})
        self.environment.start()
        self.github = "ghp_" + "A" * 36
        self.openai = "sk-proj-" + "b" * 48
        self.aws = "AKIA" + "C" * 16

    def tearDown(self):
        self.environment.stop()
        self.temporary.cleanup()

    def write(self, name, content):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        return path

    def fixture(self):
        self.write("src/app.py", "def choose(value):\n    return bool(value)\n")
        self.write(".gitignore", ".env\n")
        self.write("LICENSE", "MIT License\nCopyright (c) Example\n")

    def state(self):
        inventory, skipped = _scan_files(self.root)
        metrics = audit_repository("demo/fixture", local_path=self.root)
        security = scan_repository(self.root, inventory, skipped)
        market = match_market_demand(metrics)
        report = generate_gap_analysis(metrics, market, security)
        state = PipelineState(repo="demo/fixture", run_id="test")
        return state.advance(metrics=metrics, stack=metrics.detected_skills).advance(security=security).advance(market=market).advance(synthesis=report), inventory

    def test_known_patterns_return_only_fixed_redaction_and_locations(self):
        self.fixture()
        self.write("config.py", f"github = '{self.github}'\nopenai = '{self.openai}'\naws = '{self.aws}'\n")
        report = scan_repository(self.root)
        self.assertEqual([item.line for item in report.findings], [1, 2, 3])
        self.assertEqual({item.type for item in report.findings}, {"github_token", "openai_token", "aws_access_key_id"})
        serialized = report.model_dump_json()
        for secret in [self.github, self.openai, self.aws]:
            self.assertNotIn(secret, serialized)
        self.assertTrue(all(item.masked == "[REDACTED]" for item in report.findings))
        self.assertFalse(report.history_scanned)

    def test_placeholder_templates_do_not_imply_live_keys(self):
        self.fixture()
        self.write(".env.example", "GITHUB_TOKEN=ghp_example\nGEMINI_API_KEY=\nOPENAI_API_KEY=YOUR_KEY_HERE\n")
        report = scan_repository(self.root)
        self.assertEqual(report.findings, ())
        self.assertTrue(report.has_gitignore)
        self.assertFalse(report.gitignore_effectiveness_verified)
        self.assertEqual(report.license, "MIT")
        self.assertFalse(report.license_verified)

    def test_tracked_sensitive_filename_is_review_not_claim_of_valid_key(self):
        self.fixture()
        self.write(".env", "GEMINI_API_KEY=\n")
        report = scan_repository(self.root)
        self.assertEqual(report.findings[0].type, "credential_file")
        self.assertEqual(report.findings[0].severity, "review")

    def test_git_scope_excludes_untracked_sensitive_files(self):
        self.fixture()
        self.write(".env", self.github)
        (self.root / ".git").mkdir()
        result = subprocess.CompletedProcess([], 0, stdout=b"src/app.py\0.gitignore\0LICENSE\0")
        with patch("agents.security_sentry.subprocess.run", return_value=result) as run:
            report = scan_repository(self.root)
        self.assertEqual(report.findings, ())
        self.assertEqual(report.scan_scope, "current_tracked_files")
        self.assertTrue(report.tracked_files_only)
        self.assertIn("ls-files", run.call_args.args[0])

    def test_non_git_scope_discloses_tracking_unavailable(self):
        self.fixture()
        report = scan_repository(self.root)
        self.assertEqual(report.scan_scope, "local_files_tracking_unavailable")
        self.assertFalse(report.tracked_files_only)
        self.assertTrue(any("tracking" in warning for warning in report.warnings))

    def test_large_binary_generated_and_unreadable_scope_is_disclosed(self):
        self.fixture()
        self.write("large.txt", "x" * (500 * 1024 + 1) + self.github)
        self.write("sample.generated.py", self.github)
        (self.root / "binary.dat").write_bytes(b"\0" + self.github.encode())
        report = scan_repository(self.root)
        self.assertEqual(report.findings, ())
        self.assertEqual(report.skipped_files, 3)
        self.assertTrue(any("tidak dipindai" in warning for warning in report.warnings))

    def test_security_priority_beats_tests_complexity_ci_and_market(self):
        self.fixture()
        self.write("config.py", self.github)
        state, inventory = self.state()
        self.assertEqual(state.synthesis.priority, "security")
        self.assertEqual(state.synthesis.generation_mode, "template")
        mission = build_mission(state, self.root, inventory)
        self.assertEqual(mission.priority, "security")
        self.assertIn("rotasi", mission.markdown)
        self.assertNotIn("Install Redis", mission.markdown)

    def test_security_priority_never_calls_llm_even_if_configured(self):
        self.fixture()
        self.write("config.py", self.github)
        state, _ = self.state()
        with patch.dict(os.environ, {"GEMINI_API_KEY": "fake-test-key", "GEMINI_MODEL": "test-model"}), patch("google.genai.Client", side_effect=AssertionError("LLM must not run")):
            result = generate_gap_analysis(state.metrics, state.market, state.security)
        self.assertEqual(result.priority, "security")
        self.assertEqual(result.fallback_reason, "security_priority_template")

    def test_blueprint_existing_and_create_paths_are_inventory_verified(self):
        self.fixture()
        state, inventory = self.state()
        mission = build_mission(state, self.root, inventory)
        existing = {path.relative_to(self.root).as_posix() for path in inventory}
        self.assertEqual(mission.priority, "tests")
        self.assertTrue(any(item.path_status == "create" for item in mission.steps))
        for item in mission.steps:
            if item.path_status == "existing":
                self.assertIn(item.path, existing)
            if item.path_status == "create":
                self.assertNotIn(item.path, existing)

    def test_state_is_frozen_and_prevents_stage_overwrite_or_reordering(self):
        initial = PipelineState(repo="demo/fixture", run_id="test")
        metrics = RepoMetrics(repo_name="demo/fixture", evidence={"Redis": ["requirements.txt"]})
        next_state = initial.advance(metrics=metrics, stack=["Python"])
        self.assertIsNone(initial.metrics)
        with self.assertRaises(ValidationError):
            next_state.repo = "changed/name"
        with self.assertRaises(TypeError):
            next_state.metrics.evidence["Redis"] = ("untrue",)
        with self.assertRaises(ValueError):
            next_state.advance(metrics=metrics)
        with self.assertRaises(ValueError):
            next_state.advance(stack=["changed"])
        with self.assertRaises(ValidationError):
            initial.advance(market=match_market_demand(metrics))

    def test_whole_pipeline_artifacts_and_stdout_never_contain_synthetic_secrets(self):
        self.fixture()
        self.write("config.py", f"a='{self.github}'\nb='{self.openai}'\nc='{self.aws}'\n")
        before = {path.relative_to(self.root).as_posix(): path.read_bytes() for path in self.root.rglob("*") if path.is_file()}
        stdout = io.StringIO()
        with contextlib.redirect_stdout(stdout):
            self.assertTrue(run_devradar("demo/fixture", self.output, self.root))
        output = stdout.getvalue() + "".join(path.read_text(encoding="utf-8") for path in self.output.parent.iterdir())
        for secret in [self.github, self.openai, self.aws]:
            self.assertNotIn(secret, output)
        for pattern in SECRET_PATTERNS.values():
            self.assertIsNone(pattern.search(output))
        after = {path.relative_to(self.root).as_posix(): path.read_bytes() for path in self.root.rglob("*") if path.is_file()}
        self.assertEqual(before, after)
        self.assertTrue((self.output.parent / "MISSION_CHALLENGE.md").is_file())
        state = json.loads((self.output.parent / "analysis_state.json").read_text(encoding="utf-8"))
        self.assertEqual(state["schema_version"], "2.0")
        self.assertEqual(state["mission"]["priority"], "security")
        events = [AgentEvent.model_validate_json(line) for line in self.output.read_text().splitlines()]
        self.assertEqual(len(events), 10)
        self.assertEqual([event.agent_id for event in events[::2]], ["profiler", "security_sentry", "market_hunter", "gap_analyst", "mission_architect"])

    def test_secret_in_filename_or_repo_label_is_redacted_in_every_output(self):
        self.fixture()
        self.write(self.github + ".py", "def f(): return 1\n")
        self.write("package.json", json.dumps({"dependencies": {self.openai: "1"}}))
        stdout = io.StringIO()
        with contextlib.redirect_stdout(stdout):
            self.assertTrue(run_devradar("demo/" + self.github, self.output, self.root))
        output = stdout.getvalue() + "".join(path.read_text(encoding="utf-8") for path in self.output.parent.iterdir())
        self.assertNotIn(self.github, output)
        self.assertNotIn(self.openai, output)

    def test_output_inside_target_is_rejected_without_modifying_target(self):
        self.fixture()
        destination = self.root / "output/events.jsonl"
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertFalse(run_devradar("demo/fixture", destination, self.root))
        self.assertFalse(destination.parent.exists())

    def test_public_scan_requires_ownership_confirmation_before_clone(self):
        with patch("pipeline.repository_checkout") as checkout, contextlib.redirect_stdout(io.StringIO()):
            self.assertFalse(run_devradar("demo/public", self.output))
        checkout.assert_not_called()
        events = [AgentEvent.model_validate_json(line) for line in self.output.read_text().splitlines()]
        self.assertEqual(events[-1].status, "ERROR")
        self.assertIn("--confirm-ownership", events[-1].bubble_text)

    def test_private_key_blocks_and_nested_output_fields_are_sanitized(self):
        block = "-----BEGIN " + "PRIVATE KEY-----\n" + "sensitive-body\n-----END PRIVATE KEY-----"
        value = sanitize_public({self.github: [{"value": block}, self.openai]})
        text = json.dumps(value)
        self.assertNotIn("sensitive-body", text)
        self.assertNotIn(self.github, text)
        self.assertNotIn(self.openai, text)
        self.assertIn("[REDACTED]", text)

    def test_repeated_findings_are_bounded_and_truncation_is_explicit(self):
        self.fixture()
        self.write("config.py", (self.github + "\n") * 300)
        report = scan_repository(self.root)
        self.assertEqual(report.total_findings, 300)
        self.assertEqual(len(report.findings), 200)
        self.assertTrue(report.findings_truncated)
        self.assertTrue(any("dibatasi" in warning for warning in report.warnings))
        metrics = audit_repository("demo/fixture", local_path=self.root)
        gap = generate_gap_analysis(metrics, match_market_demand(metrics), report)
        self.assertTrue(gap.observed_gaps[0].startswith("300 indikasi"))

    def test_architect_does_not_call_an_oversized_existing_readme_new(self):
        self.fixture()
        self.write("README.md", "x" * (500 * 1024 + 1))
        state, inventory = self.state()
        self.assertNotIn("README.md", {path.relative_to(self.root).as_posix() for path in inventory})
        mission = build_mission(state, self.root, inventory)
        documentation = next(item for item in mission.steps if item.title == "Catat cara menjalankan")
        self.assertIsNone(documentation.path)
        self.assertEqual(documentation.path_status, "not_applicable")
        self.assertIn("Tinjau manual", documentation.instructions)

    def test_architect_does_not_follow_or_relabel_symlink_gitignore(self):
        self.fixture()
        self.write("config.py", self.github)
        state, inventory = self.state()
        original_lstat = Path.lstat

        def metadata(path, *args, **kwargs):
            if path == self.root / ".gitignore":
                return Mock(st_mode=stat.S_IFLNK)
            return original_lstat(path, *args, **kwargs)

        with patch.object(Path, "lstat", metadata):
            mission = build_mission(state, self.root, inventory)
        ignore = next(item for item in mission.steps if item.title == "Tinjau aturan ignore")
        self.assertIsNone(ignore.path)
        self.assertEqual(ignore.path_status, "not_applicable")
        self.assertIn("Tinjau manual", ignore.instructions)

    def test_architect_handles_directory_collision_as_manual_review(self):
        self.fixture()
        (self.root / "README.md").mkdir()
        state, inventory = self.state()
        mission = build_mission(state, self.root, inventory)
        documentation = next(item for item in mission.steps if item.title == "Catat cara menjalankan")
        self.assertIsNone(documentation.path)
        self.assertEqual(documentation.path_status, "not_applicable")

    def test_unreadable_license_classification_warns_instead_of_aborting(self):
        self.fixture()
        with patch.object(Path, "read_text", side_effect=PermissionError("unreadable")):
            report = scan_repository(self.root)
        self.assertIsNone(report.license)
        self.assertTrue(any("lisensi pada root tidak dapat dibaca" in warning for warning in report.warnings))
        self.assertTrue(report.scanned)

    def test_nested_dependency_license_does_not_claim_project_license(self):
        self.write("nested/library/LICENSE", "MIT License\n")
        report = scan_repository(self.root)
        self.assertIsNone(report.license)
        self.write("LICENSE", "Apache License\nVersion 2.0\n")
        self.assertEqual(scan_repository(self.root).license, "Apache-2.0")

    def test_google_web_key_ending_dash_is_review_and_fully_redacted(self):
        self.fixture()
        key = "AIza" + "d" * 34 + "-"
        self.write("firebase-config.js", f"const apiKey = '{key}';\n")
        report = scan_repository(self.root)
        finding = next(item for item in report.findings if item.type == "google_api_key")
        self.assertEqual(finding.severity, "review")
        self.assertEqual(finding.masked, "[REDACTED]")
        self.assertNotIn(key, redact_text(key))
        self.assertNotIn(key, report.model_dump_json())
        self.assertTrue(any("pengenal publik" in warning for warning in report.warnings))

    def test_reserved_output_filenames_never_overwrite_existing_artifacts(self):
        self.fixture()
        self.output.parent.mkdir()
        for name in ["MISSION_CHALLENGE.md", "analysis_state.json"]:
            destination = self.output.parent / name
            destination.write_text("keep existing", encoding="utf-8")
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertFalse(run_devradar("demo/fixture", destination, self.root))
            self.assertEqual(destination.read_text(), "keep existing")

    def test_v2_desk_id_is_a_position_while_agent_stage_is_stable(self):
        event = AgentEvent(run_id="test", repo="demo/fixture", event_id="test:1", ts=1, agent_id="security_sentry", desk_id=5, stage="SECURITY_SCAN", status="WORKING", bubble_text="Scan")
        self.assertEqual(event.agent_id, "security_sentry")
        with self.assertRaises(ValidationError):
            AgentEvent(run_id="test", repo="demo/fixture", event_id="test:1", ts=1, agent_id="security_sentry", desk_id=5, stage="SYNTHESIS", status="WORKING", bubble_text="Scan")

    def test_failed_run_keeps_old_artifacts_identifiable_by_old_run_id(self):
        self.fixture()
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertTrue(run_devradar("demo/fixture", self.output, self.root))
        old_state = json.loads((self.output.parent / "analysis_state.json").read_text(encoding="utf-8"))
        markdown = (self.output.parent / "MISSION_CHALLENGE.md").read_text(encoding="utf-8")
        self.assertIn(old_state["run_id"], markdown)
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertFalse(run_devradar("demo/fixture", self.output, self.root / "missing"))
        failed = [json.loads(line) for line in self.output.read_text().splitlines()]
        self.assertNotEqual(failed[0]["run_id"], old_state["run_id"])
        self.assertFalse(any(event["agent_id"] == "mission_architect" and event["status"] == "SUCCESS" for event in failed))
        self.assertEqual((self.output.parent / "MISSION_CHALLENGE.md").read_text(encoding="utf-8"), markdown)


if __name__ == "__main__":
    unittest.main()
