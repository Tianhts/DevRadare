import os
import json
import time
from pathlib import Path
from dotenv import load_dotenv

from agents.profiler import audit_repository
from agents.market_hunter import match_market_demand
from agents.gap_analyst import generate_gap_analysis
from schema import AgentEvent

load_dotenv()

OUTPUT_FILE = Path(__file__).parent.parent / "frontend" / "events.jsonl"
OUTPUT_FILE.parent.mkdir(exist_ok=True)

def emit(agent_id: str, desk_id: int, stage: str, status: str, bubble_text: str, payload: dict):
    event = AgentEvent(
        event_id=f"evt-{int(time.time() * 1000)}",
        ts=int(time.time()),
        agent_id=agent_id,
        desk_id=desk_id,
        stage=stage,
        status=status,
        bubble_text=bubble_text,
        payload=payload
    )
    with open(OUTPUT_FILE, "a", encoding="utf-8") as f:
        f.write(event.model_dump_json() + "\n")
    print(f"[{status}] Meja {desk_id} ({agent_id}): {bubble_text}")
    time.sleep(1)

def run_devradar(repo_name: str):
    if os.path.exists(OUTPUT_FILE):
        os.remove(OUTPUT_FILE)
        
    print(f"🚀 Memulai DevRadar Pipeline untuk repo: {repo_name}\n")
    
    # MEJA 1
    emit("profiler", 1, "STATIC_AUDIT", "WORKING", f"Membedah repo {repo_name}...", {})
    metrics = audit_repository(repo_name, github_token=os.getenv("GITHUB_TOKEN"))
    emit("profiler", 1, "STATIC_AUDIT", "SUCCESS", 
         f"CCN: {metrics.avg_ccn} | Tests: {'Ada ✓' if metrics.has_tests else 'Nol ✗'} | CI: {'Aktif ✓' if metrics.has_ci else 'Nol ✗'}", 
         metrics.model_dump())

    # MEJA 2
    emit("market_hunter", 2, "MARKET_MATCH", "WORKING", f"Mencocokkan ke tren lowongan remote...", {})
    market = match_market_demand(metrics)
    emit("market_hunter", 2, "MARKET_MATCH", "SUCCESS", 
         f"Kebutuhan pasar: {', '.join(market.missing_market_skills[:3])}", 
         market.model_dump())

    # MEJA 3
    emit("gap_analyst", 3, "SYNTHESIS", "WORKING", "Menyusun evaluasi gap dan rekomendasi...", {})
    gap = generate_gap_analysis(metrics, market)
    emit("gap_analyst", 3, "SYNTHESIS", "SUCCESS", f"Misi: {gap.actionable_mission}", gap.model_dump())
    
    print(f"\n✅ Pipeline selesai! Berkas events.jsonl berhasil dibuat di folder frontend.")

if __name__ == "__main__":
    run_devradar("psf/requests")
