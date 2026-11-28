"""Deterministic checks: no cloned code, network calls, or live API keys."""

import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pydantic import ValidationError

from agents import profiler
from agents.gap_analyst import generate_gap_analysis
from agents.market_hunter import match_market_demand
from pipeline import run_devradar
from schema import AgentEvent, RepoMetrics


class StaticPipelineTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix="devradar-test-")
        self.root = Path(self.temporary.name)
        self.output_temporary = tempfile.TemporaryDirectory(prefix="devradar-output-")
        self.output_root = Path(self.output_temporary.name)
        self.environ = patch.dict(os.environ, {"GEMINI_API_KEY": "", "GEMINI_MODEL": ""})
        self.environ.start()

    def tearDown(self):
        self.environ.stop()
        self.temporary.cleanup()
        self.output_temporary.cleanup()

    def write(self, name, text):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return path

    def fixture(self):
        self.write("src/app.py", "raise RuntimeError('TARGET CODE MUST NEVER RUN')\n\ndef select(value):\n    if value:\n        return 1\n    return 0\n")
        self.write("tests/test_app.py", "def test_example():\n    assert True\n")
        self.write(".github/workflows/test.yml", "name: tests\n")
        self.write("services/api/package.json", '{"dependencies":{"ioredis":"1","pg":"1","@grpc/grpc-js":"1"}}')
        self.write("compose.yml", "services:\n  cache:\n    image: redis:7\n")

    def test_metrics_are_distribution_with_manifest_evidence(self):
        self.fixture()
        metrics = profiler.audit_repository("demo/example", local_path=self.root)
        self.assertEqual(metrics.total_files_analyzed, 2)
        self.assertEqual(metrics.total_functions, 2)
        self.assertGreater(metrics.total_nloc, 0)
        self.assertEqual(metrics.max_ccn, 2)
        self.assertEqual(metrics.p90_ccn, 1.9)
        self.assertTrue(metrics.has_ci)
        self.assertTrue(metrics.has_tests)
        self.assertEqual(metrics.commits_sampled, 0)
        self.assertTrue({"Redis", "Docker", "PostgreSQL", "gRPC"}.issubset(metrics.detected_skills))
        self.assertIn("services/api/package.json", metrics.evidence["Redis"])

    def test_ignored_generated_large_and_symlink_files(self):
        self.fixture()
        self.write("node_modules/ignore.py", "def invisible(): pass\n")
        self.write("src/skip.generated.py", "def invisible(): pass\n")
        self.write("src/oversized.py", "#" * (profiler.MAX_FILE_BYTES + 1))
        try:
            (self.root / "linked.py").symlink_to(self.root / "src/app.py")
        except OSError:
            pass  # Windows may require Developer Mode for symlink creation.
        metrics = profiler.audit_repository("demo/example", local_path=self.root)
        self.assertEqual(metrics.total_files_analyzed, 2)
        self.assertGreaterEqual(metrics.skipped_files, 2)

    def test_exceeding_budget_fails_instead_of_claiming_complete_scan(self):
        self.fixture()
        with patch.object(profiler, "MAX_FILES", 1):
            with self.assertRaises(profiler.AuditLimitError):
                profiler.audit_repository("demo/example", local_path=self.root)
        with patch.object(profiler, "MAX_SCAN_BYTES", 1):
            with self.assertRaises(profiler.AuditLimitError):
                profiler.audit_repository("demo/example", local_path=self.root)

    def test_repo_name_and_git_transport_are_restricted(self):
        for name in ["../repo", "owner/../repo", "--upload-pack=x", "owner/name;whoami"]:
            with self.assertRaises(ValueError):
                profiler.audit_repository(name, local_path=self.root)
        with self.assertRaises(ValueError):
            profiler.run_git_clone("file:///tmp/target", "unused")
        with patch.dict(os.environ, {"GIT_CONFIG_COUNT": "1", "GIT_CONFIG_KEY_0": "core.sshCommand"}):
            self.assertNotIn("GIT_CONFIG_COUNT", profiler._git_env())

    def test_commit_matching_does_not_accept_prefix_only(self):
        self.assertTrue(profiler.CONVENTIONAL.match("feat(api)!: add route"))
        self.assertFalse(profiler.CONVENTIONAL.match("fixed a bug"))
        self.assertFalse(profiler.CONVENTIONAL.match("feature work"))

    def test_clone_timeout_stops_process_without_network(self):
        with patch.object(profiler.subprocess, "Popen") as start, patch.object(profiler.time, "monotonic", side_effect=[0, 61]), patch.object(profiler, "_stop_process") as stop:
            start.return_value.poll.return_value = None
            with self.assertRaises(TimeoutError):
                profiler.run_git_clone("https://github.com/demo/example.git", str(self.root / "clone"))
            stop.assert_called_once_with(start.return_value)
            self.assertIn("--no-recurse-submodules", start.call_args.args[0])
            self.assertIn("200", start.call_args.args[0])

    def test_posix_clone_owns_session_for_timeout_cleanup(self):
        with patch.object(profiler.os, "name", "posix"), patch.object(profiler.subprocess, "Popen") as start, patch.object(profiler.time, "monotonic", side_effect=[0, 61]), patch.object(profiler, "_stop_process"):
            start.return_value.poll.return_value = None
            with self.assertRaises(TimeoutError):
                profiler.run_git_clone("https://github.com/demo/example.git", "unused")
            self.assertTrue(start.call_args.kwargs["start_new_session"])

    def test_posix_cleanup_kills_group_including_clone_helpers(self):
        process = Mock(pid=12345)
        with patch.object(profiler.os, "name", "posix"), patch.object(profiler.os, "killpg", create=True) as kill_group, patch.object(profiler.signal, "SIGKILL", 9, create=True):
            profiler._stop_process(process)
            kill_group.assert_called_once_with(12345, 9)
            process.kill.assert_not_called()
            process.wait.assert_called_once_with(timeout=10)

    def test_posix_cleanup_handles_group_that_already_exited(self):
        process = Mock(pid=12345)
        with patch.object(profiler.os, "name", "posix"), patch.object(profiler.os, "killpg", create=True, side_effect=ProcessLookupError), patch.object(profiler.signal, "SIGKILL", 9, create=True):
            profiler._stop_process(process)
            process.wait.assert_called_once_with(timeout=10)

    def test_windows_cleanup_still_terminates_process_tree(self):
        process = Mock(pid=12345)
        with patch.object(profiler.os, "name", "nt"), patch.object(profiler.subprocess, "run") as taskkill:
            profiler._stop_process(process)
            self.assertEqual(taskkill.call_args.args[0], ["taskkill", "/F", "/T", "/PID", "12345"])
            process.wait.assert_called_once_with(timeout=10)

    def test_market_counts_once_per_job_and_labels_synthetic_snapshot(self):
        metrics = RepoMetrics(repo_name="demo/example", detected_skills=["Redis"])
        market = match_market_demand(metrics)
        demand = {item.skill: item for item in market.skill_demand}
        self.assertEqual(market.snapshot_kind, "illustrative")
        self.assertEqual(market.sample_size, 8)
        self.assertEqual(demand["Redis"].count, 4)
        self.assertEqual(demand["Redis"].percentage, 50)
        self.assertNotIn("Redis", market.missing_market_skills)
        snapshot = {"snapshot_date": "2026-11-28", "snapshot_kind": "illustrative", "sample_size": 2, "source": "test fixture", "jobs": [{"text": "Redis redis redis"}, {"text": "rediscovery"}]}
        custom = self.write("snapshot.json", json.dumps(snapshot))
        self.assertEqual(match_market_demand(metrics, custom).skill_demand[0].percentage, 50)

    def test_snapshot_size_mismatch_is_rejected(self):
        path = self.write("snapshot.json", json.dumps({"jobs": [{"text": "Redis"}], "sample_size": 4}))
        with self.assertRaises(ValueError):
            match_market_demand(RepoMetrics(repo_name="demo/example"), path)

    def test_empty_missing_skills_never_crashes_and_no_unearned_claims(self):
        metrics = RepoMetrics(repo_name="demo/example", has_ci=True, has_tests=True, detected_skills=["Docker", "Redis", "PostgreSQL", "gRPC", "CI/CD", "Unit Testing"])
        report = generate_gap_analysis(metrics, match_market_demand(metrics))
        self.assertEqual(report.generation_mode, "template")
        self.assertTrue(report.actionable_mission)
        self.assertFalse(any("Kode bersih" in item for item in report.strengths))
        self.assertIn("Tidak ada fungsi", report.observed_gaps[0])

    def test_llm_failure_uses_rules_without_network(self):
        from google import genai

        metrics = RepoMetrics(repo_name="demo/example", total_functions=1)
        with patch.dict(os.environ, {"GEMINI_API_KEY": "fake-test-key", "GEMINI_MODEL": "test-model"}), patch("agents.gap_analyst.CACHE_DIR", self.root / "cache"), patch.object(genai, "Client", side_effect=RuntimeError("quota")):
            report = generate_gap_analysis(metrics, match_market_demand(metrics))
        self.assertEqual(report.fallback_reason, "llm_unavailable")
        self.assertEqual(report.generation_mode, "template")
        self.assertIn("pengujian", report.actionable_mission)

    def test_llm_only_phrases_mission_and_caches_by_repository(self):
        from google import genai

        metrics = RepoMetrics(repo_name="private-name/never-in-prompt", total_functions=1)
        market = match_market_demand(metrics)
        with patch.dict(os.environ, {"GEMINI_API_KEY": "fake-test-key", "GEMINI_MODEL": "test-model"}), patch("agents.gap_analyst.CACHE_DIR", self.root / "cache"), patch.object(genai, "Client") as client:
            generate = client.return_value.__enter__.return_value.models.generate_content
            generate.return_value.text = '{"actionable_mission":"Tambahkan satu test untuk alur utama."}'
            first = generate_gap_analysis(metrics, market)
            second = generate_gap_analysis(metrics, market)
            self.assertEqual(first.generation_mode, "gemini")
            self.assertEqual(second.generation_mode, "cache")
            self.assertEqual(first.strengths, second.strengths)
            generate.assert_called_once()
            self.assertNotIn(metrics.repo_name, generate.call_args.kwargs["contents"])
            self.assertNotIn("fake-test-key", generate.call_args.kwargs["contents"])

    def test_demo_fixtures_follow_the_shared_contract(self):
        fixtures = Path(__file__).resolve().parents[2] / "public" / "demo"
        for path in fixtures.glob("*.jsonl"):
            events = [AgentEvent.model_validate_json(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
            self.assertEqual(len(events), 10)
            self.assertEqual(events[-1].status, "SUCCESS")
            self.assertEqual(len({event.run_id for event in events}), 1)
            for event in events:
                if event.stage == "STATIC_AUDIT" and event.status == "SUCCESS":
                    metrics = RepoMetrics.model_validate(event.payload)
                    self.assertGreater(metrics.total_functions, 0)

    def test_pipeline_writes_versioned_success_and_error_atomically(self):
        self.fixture()
        destination = self.output_root / "events.jsonl"
        self.assertTrue(run_devradar("demo/example", destination, self.root))
        events = [AgentEvent.model_validate_json(line) for line in destination.read_text(encoding="utf-8").splitlines()]
        self.assertEqual(len(events), 10)
        self.assertEqual(len({event.run_id for event in events}), 1)
        self.assertEqual(len({event.event_id for event in events}), 10)
        self.assertEqual(events[-1].status, "SUCCESS")
        self.assertFalse(run_devradar("demo/example", destination, self.root / "missing"))
        failed = [AgentEvent.model_validate_json(line) for line in destination.read_text(encoding="utf-8").splitlines()]
        self.assertEqual(len(failed), 2)
        self.assertEqual(failed[-1].status, "ERROR")
        self.assertEqual(list(destination.parent.glob("*.tmp")), [])

    def test_contract_rejects_unknown_status(self):
        with self.assertRaises(ValidationError):
            AgentEvent(run_id="test", repo="demo/example", event_id="1", ts=1, agent_id="profiler", desk_id=1, stage="STATIC_AUDIT", status="MAYBE", bubble_text="invalid")


if __name__ == "__main__":
    unittest.main()
