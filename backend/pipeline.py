"""Sequential, immutable five-worker analysis with sanitized public artifacts."""

import argparse
import json
import os
import tempfile
import time
from pathlib import Path
from uuid import uuid4

from dotenv import load_dotenv

from agents.gap_analyst import generate_gap_analysis
from agents.market_hunter import match_market_demand
from agents.mission_architect import build_mission
from agents.profiler import _audit_path, _scan_files, repository_checkout
from agents.security_sentry import redact_text, sanitize_public, scan_repository
from schema import AgentEvent, GapReport, PipelineState, RepoMetrics

BACKEND_DIR = Path(__file__).resolve().parent
OUTPUT_FILE = BACKEND_DIR.parent / "public" / "events.jsonl"
ROLES = {
    "profiler": (1, "STATIC_AUDIT"),
    "security_sentry": (2, "SECURITY_SCAN"),
    "market_hunter": (3, "MARKET_MATCH"),
    "gap_analyst": (4, "SYNTHESIS"),
    "mission_architect": (5, "MISSION_BLUEPRINT"),
}


def write_text_atomic(content: str, output_file: Path) -> None:
    output_file = Path(output_file)
    output_file.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(prefix=f".{output_file.name}-", suffix=".tmp", dir=output_file.parent)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(redact_text(content))
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, output_file)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def write_events_atomic(events: list[AgentEvent], output_file: Path) -> None:
    write_text_atomic("".join(event.model_dump_json() + "\n" for event in events), output_file)


def _inside(path: Path, root: Path) -> bool:
    return path == root or root in path.parents


def run_devradar(repo_name: str, output_file: Path = OUTPUT_FILE, local_path: Path | None = None, *, confirm_ownership: bool = False) -> bool:
    output_file = Path(output_file).resolve()
    if output_file.name.casefold() in {"mission_challenge.md", "analysis_state.json"}:
        print("[ERROR] Nama output JSONL berbenturan dengan nama artefak; tidak ada file ditulis.")
        return False
    # Do not even write an ERROR artifact into a directory being inspected.
    if local_path is not None and _inside(output_file.parent, Path(local_path).resolve()):
        print("[ERROR] Pilih direktori output di luar repo target; tidak ada file target yang ditulis.")
        return False
    events, run_id = [], str(uuid4())
    state = PipelineState(run_id=run_id, repo=redact_text(repo_name))

    def emit(agent, status, bubble, payload=None, duration_ms=2200):
        desk, stage = ROLES[agent]
        event = AgentEvent(run_id=run_id, repo=state.repo, event_id=f"{run_id}:{len(events) + 1}", ts=int(time.time()), agent_id=agent, desk_id=desk, stage=stage, status=status, duration_ms=duration_ms, bubble_text=redact_text(bubble), payload=sanitize_public(payload or {}))
        events.append(event)
        print(f"[{status}] Desk {desk}: {event.bubble_text}")

    agent = "profiler"
    try:
        emit(agent, "WORKING", "Memeriksa bukti statis repositori yang dipilih...")
        if local_path is None and not confirm_ownership:
            raise PermissionError("Confirm ownership before remote security analysis.")
        with repository_checkout(repo_name, local_path) as root:
            if _inside(output_file.parent, root.resolve()):
                raise ValueError("Output must be outside the inspected repository.")
            start = time.perf_counter()
            inventory, skipped = _scan_files(root)
            metrics = RepoMetrics.model_validate(sanitize_public(_audit_path(repo_name, root, inventory, skipped).model_dump()))
            stack = tuple(sorted({metrics.primary_language.lower(), *metrics.detected_dependencies, *metrics.detected_skills}))
            state = state.advance(metrics=metrics, stack=stack)
            emit(agent, "SUCCESS", f"{metrics.total_files_analyzed} berkas, {metrics.total_functions} fungsi; CCN p90 {metrics.p90_ccn}.", {**metrics.model_dump(), "stack": list(state.stack), "audit_duration_ms": round((time.perf_counter() - start) * 1000)})

            agent = "security_sentry"
            emit(agent, "WORKING", "Memeriksa pola credential pada current files; nilai tidak dipublikasikan...")
            security = scan_repository(root, inventory, skipped)
            state = state.advance(security=security)
            summary = f"{security.total_findings} indikasi perlu ditinjau; nilai disamarkan. Riwayat belum dipindai." if security.findings else "Tidak ditemukan pola secret yang dikenal pada file yang dipindai; riwayat belum dipindai."
            emit(agent, "SUCCESS", summary, security.model_dump())

            agent = "market_hunter"
            emit(agent, "WORKING", "Menghitung kata kunci pada snapshot bertanggal...")
            market = match_market_demand(metrics)
            state = state.advance(market=market)
            label = "ilustratif" if market.snapshot_kind == "illustrative" else "terkurasi"
            emit(agent, "SUCCESS", f"{market.sample_size} lowongan {label}; {len(market.missing_market_skills)} sinyal belum ditemukan dalam bukti stack.", market.model_dump())

            agent = "gap_analyst"
            emit(agent, "WORKING", "Menyusun prioritas dari bukti audit, Sentry, dan snapshot...")
            gap = GapReport.model_validate(sanitize_public(generate_gap_analysis(metrics, market, security).model_dump()))
            state = state.advance(synthesis=gap)
            emit(agent, "SUCCESS", gap.actionable_mission, gap.model_dump(), duration_ms=2800)

            agent = "mission_architect"
            emit(agent, "WORKING", "Menyusun blueprint dengan path terverifikasi dan usulan berkas baru...")
            mission = build_mission(state, root, inventory)
            state = state.advance(mission=mission)
            write_text_atomic(mission.markdown, output_file.parent / mission.filename)
            write_text_atomic(json.dumps(sanitize_public(state.model_dump()), ensure_ascii=False, indent=2) + "\n", output_file.parent / "analysis_state.json")
            emit(agent, "SUCCESS", "MISSION_CHALLENGE.md tersedia di direktori output; repo target tidak diubah.", mission.model_dump(), duration_ms=3200)
        write_events_atomic(events, output_file)
        print("Replay, state, dan blueprint selesai ditulis ke direktori output.")
        return True
    except Exception as error:
        # Credential-bearing exception messages, local paths, and remote output stay private.
        hint = "Repo publik memerlukan --confirm-ownership untuk repo milik sendiri atau yang diizinkan." if isinstance(error, PermissionError) else "Periksa input, batas ukuran, izin berkas, dan koneksi lokal."
        emit(agent, "ERROR", f"Tahap gagal ({type(error).__name__}). {hint}", {"error_type": type(error).__name__}, duration_ms=3500)
        write_events_atomic(events, output_file)
        return False


def main() -> int:
    load_dotenv(BACKEND_DIR / ".env", override=False)
    parser = argparse.ArgumentParser(description="Five-worker static analysis of an owned/authorized repository; never executes target code.")
    parser.add_argument("--repo", required=True, help="Public GitHub owner/name or a label for --local-path.")
    parser.add_argument("--output", type=Path, default=OUTPUT_FILE, help="Output JSONL path, outside the inspected repository.")
    parser.add_argument("--local-path", type=Path, help="Inspect an explicitly selected local directory without cloning.")
    parser.add_argument("--confirm-ownership", action="store_true", help="Confirm the public repository is yours or you have permission to inspect it.")
    args = parser.parse_args()
    return 0 if run_devradar(args.repo, args.output, args.local_path, confirm_ownership=args.confirm_ownership) else 1


if __name__ == "__main__":
    raise SystemExit(main())
