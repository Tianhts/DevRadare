"""Run offline; publish only its generated JSONL to the static frontend."""

import argparse
import os
import tempfile
import time
from pathlib import Path
from uuid import uuid4

from dotenv import load_dotenv

from agents.gap_analyst import generate_gap_analysis
from agents.market_hunter import match_market_demand
from agents.profiler import audit_repository
from schema import AgentEvent

BACKEND_DIR = Path(__file__).resolve().parent
OUTPUT_FILE = BACKEND_DIR.parent / "public" / "events.jsonl"


def write_events_atomic(events: list[AgentEvent], output_file: Path) -> None:
    output_file = Path(output_file)
    output_file.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(prefix=f".{output_file.name}-", suffix=".tmp", dir=output_file.parent)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as handle:
            for event in events:
                handle.write(event.model_dump_json() + "\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, output_file)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def run_devradar(repo_name: str, output_file: Path = OUTPUT_FILE, local_path: Path | None = None) -> bool:
    events, run_id = [], str(uuid4())

    def emit(agent_id, desk_id, stage, status, bubble_text, payload=None, duration_ms=2200):
        event = AgentEvent(run_id=run_id, repo=repo_name, event_id=f"{run_id}:{len(events) + 1}", ts=int(time.time()), agent_id=agent_id, desk_id=desk_id, stage=stage, status=status, duration_ms=duration_ms, bubble_text=bubble_text, payload=payload or {})
        events.append(event)
        print(f"[{status}] Desk {desk_id}: {bubble_text}")

    agent_id, desk_id, stage = "profiler", 1, "STATIC_AUDIT"
    try:
        emit(agent_id, desk_id, stage, "WORKING", f"Memeriksa bukti statis {repo_name}...")
        start = time.perf_counter()
        metrics = audit_repository(repo_name, local_path=local_path)
        emit(agent_id, desk_id, stage, "SUCCESS", f"{metrics.total_files_analyzed} berkas, {metrics.total_functions} fungsi; CCN p90 {metrics.p90_ccn}.", {**metrics.model_dump(), "audit_duration_ms": round((time.perf_counter() - start) * 1000)})

        agent_id, desk_id, stage = "market_hunter", 2, "MARKET_MATCH"
        emit(agent_id, desk_id, stage, "WORKING", "Menghitung kata kunci pada snapshot bertanggal...")
        market = match_market_demand(metrics)
        label = "ilustratif" if market.snapshot_kind == "illustrative" else "terkurasi"
        emit(agent_id, desk_id, stage, "SUCCESS", f"{market.sample_size} lowongan {label}; {len(market.missing_market_skills)} skill belum ditemukan di berkas analisis.", market.model_dump())

        agent_id, desk_id, stage = "gap_analyst", 3, "SYNTHESIS"
        emit(agent_id, desk_id, stage, "WORKING", "Menyusun kekuatan, bukti yang belum ditemukan, dan satu misi...")
        gap = generate_gap_analysis(metrics, market)
        emit(agent_id, desk_id, stage, "SUCCESS", gap.actionable_mission, gap.model_dump(), duration_ms=3200)
        write_events_atomic(events, output_file)
        print(f"Replay written to {output_file}")
        return True
    except Exception as error:
        # Never copy an SDK response or credential-bearing subprocess output into public data.
        emit(agent_id, desk_id, stage, "ERROR", f"Tahap gagal ({type(error).__name__}). Periksa input, batas ukuran, dan koneksi lokal.", {"error_type": type(error).__name__}, duration_ms=3500)
        write_events_atomic(events, output_file)
        return False


def main() -> int:
    load_dotenv(BACKEND_DIR / ".env", override=False)
    parser = argparse.ArgumentParser(description="Static, offline DevRadar analysis; never executes repository code.")
    parser.add_argument("--repo", default="psf/requests", help="Public GitHub owner/name or a label for --local-path.")
    parser.add_argument("--output", type=Path, default=OUTPUT_FILE)
    parser.add_argument("--local-path", type=Path, help="Inspect an existing local directory without cloning.")
    args = parser.parse_args()
    return 0 if run_devradar(args.repo, args.output, args.local_path) else 1


if __name__ == "__main__":
    raise SystemExit(main())
