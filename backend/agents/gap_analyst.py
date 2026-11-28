import os
from schema import RepoMetrics, MarketMatchResult, GapReport

def generate_gap_analysis(metrics: RepoMetrics, market: MarketMatchResult) -> GapReport:
    api_key = os.getenv("GEMINI_API_KEY")
    
    # Mode cadangan jika belum memasukkan API key
    if not api_key:
        return GapReport(
            strengths=[f"Kompleksitas CCN rendah ({metrics.avg_ccn}) - Kode bersih", "Struktur repo teratur"],
            observed_gaps=[f"Belum ada bukti implementasi: {', '.join(market.missing_market_skills[:2])}"],
            actionable_mission=f"Tambahkan modul {market.missing_market_skills[0]} di repo Anda."
        )
        
    from google import genai
    from google.genai import types
    client = genai.Client(api_key=api_key)
    
    prompt = f"""
    Bertindaklah sebagai Principal Engineer. Analisis bukti fisik repo berikut:
    - Bahasa: {metrics.primary_language}
    - Rata-rata CCN: {metrics.avg_ccn} (Max: {metrics.max_ccn})
    - CI/CD: {metrics.has_ci} | Unit Test: {metrics.has_tests}
    - Standar Pasar: {market.target_role}
    - Belum terdeteksi di kode: {market.missing_market_skills}
    Berikan observasi faktual dan 1 misi spesifik.
    """
    
    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=GapReport,
            temperature=0.2
        )
    )
    return GapReport.model_validate_json(response.text)
