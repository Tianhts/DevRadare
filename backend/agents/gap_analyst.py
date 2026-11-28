"""Rules own the evidence. An optional LLM only phrases one suggested mission."""

import hashlib
import json
import os
from pathlib import Path

from pydantic import BaseModel, Field

from schema import GapReport, MarketMatchResult, RepoMetrics, SecurityReport

CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache" / "missions"


class Mission(BaseModel):
    actionable_mission: str = Field(min_length=12, max_length=600)


def choose_priority(metrics: RepoMetrics, market: MarketMatchResult, security: SecurityReport | None = None) -> str:
    if security and security.findings:
        return "security"
    if not metrics.has_tests:
        return "tests"
    if metrics.high_complexity_funcs:
        return "complexity"
    if not metrics.has_ci:
        return "ci"
    return "stack" if market.missing_market_skills else "maintenance"


def _rule_report(metrics: RepoMetrics, market: MarketMatchResult, security: SecurityReport | None = None) -> GapReport:
    strengths = []
    if metrics.total_functions:
        strengths.append(f"{metrics.total_functions} fungsi dianalisis: CCN rata-rata {metrics.avg_ccn}, p90 {metrics.p90_ccn}, maksimum {metrics.max_ccn}; {metrics.total_nloc} NLOC.")
    if metrics.has_tests:
        strengths.append("Berkas atau folder test ditemukan; kelulusan test belum diverifikasi.")
    if metrics.has_ci:
        strengths.append("Konfigurasi CI ditemukan; status eksekusinya belum diverifikasi.")
    if metrics.commits_sampled:
        strengths.append(f"{metrics.conventional_commit_ratio:.0%} dari {metrics.commits_sampled} pesan commit cocok dengan Conventional Commits.")
    gaps = [f"Bukti {skill} belum ditemukan pada berkas yang dianalisis." for skill in market.missing_market_skills]
    if metrics.high_complexity_funcs:
        gaps.insert(0, f"{metrics.high_complexity_funcs} fungsi memiliki CCN di atas 15.")
    if not metrics.total_functions:
        gaps.insert(0, "Tidak ada fungsi dari bahasa yang didukung untuk menilai kompleksitas.")
    priority = choose_priority(metrics, market, security)
    if security and security.findings:
        count = max(security.total_findings, len(security.findings))
        gaps.insert(0, f"{count} indikasi pola credential/berkas sensitif perlu ditinjau; nilai tidak disertakan dan riwayat belum dipindai.")
    if priority == "security":
        mission = "Tinjau indikasi credential pada ringkasan Sentry; jika terbukti terpapar, cabut atau rotasi kunci terlebih dahulu, lalu perbaiki penyimpanan konfigurasi dan aturan ignore."
    elif priority == "tests":
        mission = "Tambahkan satu pengujian untuk alur utama repositori dan dokumentasikan cara menjalankannya."
    elif priority == "complexity":
        mission = "Tinjau satu fungsi dengan CCN di atas 15, pecah percabangannya, lalu tambahkan pengujian untuk perilakunya."
    elif priority == "ci":
        mission = "Tambahkan workflow CI untuk menjalankan test repositori pada setiap pull request."
    elif market.missing_market_skills:
        mission = f"Evaluasi kebutuhan {market.missing_market_skills[0]} untuk satu alur nyata; dokumentasikan keputusan dan buat prototipe kecil jika relevan."
    else:
        mission = "Pilih satu alur utama, tambahkan pengujian kegagalan, dan dokumentasikan batasan desainnya."
    return GapReport(strengths=strengths, observed_gaps=gaps, actionable_mission=mission, priority=priority)


def generate_gap_analysis(metrics: RepoMetrics, market: MarketMatchResult, security: SecurityReport | None = None) -> GapReport:
    report = _rule_report(metrics, market, security)
    if report.priority == "security":
        return report.model_copy(update={"fallback_reason": "security_priority_template"})
    api_key, model = os.getenv("GEMINI_API_KEY"), os.getenv("GEMINI_MODEL")
    if not api_key or not model:
        return report.model_copy(update={"fallback_reason": "llm_not_configured"})
    # No source, manifest contents, repo identity, paths, or commit messages leave the machine.
    summary = {
        "functions": metrics.total_functions, "nloc": metrics.total_nloc,
        "avg_ccn": metrics.avg_ccn, "p90_ccn": metrics.p90_ccn,
        "max_ccn": metrics.max_ccn, "high_ccn_functions": metrics.high_complexity_funcs,
        "has_test_evidence": metrics.has_tests, "has_ci_evidence": metrics.has_ci,
        "conventional_ratio": metrics.conventional_commit_ratio,
        "missing_taxonomy_skills": market.missing_market_skills,
        "selected_priority": report.priority,
    }
    cache_key = hashlib.sha256(json.dumps({"version": 1, "repo": metrics.repo_name, "model": model, "summary": summary}, sort_keys=True).encode()).hexdigest()
    cache_file = CACHE_DIR / f"{cache_key}.json"
    try:
        if cache_file.is_file():
            mission = Mission.model_validate_json(cache_file.read_text(encoding="utf-8"))
            return report.model_copy(update={"actionable_mission": mission.actionable_mission, "generation_mode": "cache"})
    except (OSError, ValueError):
        pass
    try:
        from google import genai
        from google.genai import types

        with genai.Client(api_key=api_key, vertexai=False, http_options=types.HttpOptions(timeout=15000, retry_options=types.HttpRetryOptions(attempts=1))) as client:
            response = client.models.generate_content(model=model, contents="Tulis tepat satu misi teknis dalam Bahasa Indonesia, paling banyak dua kalimat. Ini audit statis: jangan mengklaim test lulus, skill tidak dimiliki, atau teknologi wajib ditambahkan. Prioritaskan test jika belum ada buktinya, lalu fungsi CCN tinggi, lalu CI, lalu evaluasi satu teknologi jika relevan. Data agregat: " + json.dumps(summary), config=types.GenerateContentConfig(response_mime_type="application/json", response_schema=Mission, temperature=0.1))
        mission = Mission.model_validate_json(response.text)
        report = report.model_copy(update={"actionable_mission": mission.actionable_mission, "generation_mode": "gemini"})
        try:
            CACHE_DIR.mkdir(parents=True, exist_ok=True)
            cache_file.write_text(mission.model_dump_json(), encoding="utf-8")
        except OSError:
            pass
    except Exception:
        # Quota, network, invalid output, absent SDK: all preserve deterministic evidence.
        report = report.model_copy(update={"fallback_reason": "llm_unavailable"})
    return report
