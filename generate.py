import os

# Struktur file dan isinya
FILES = {
    # 1. DEPENDENCIES BACKEND
    "backend/requirements.txt": """lizard>=1.17.10
PyGithub>=2.2.0
httpx>=0.27.0
pydantic>=2.7.0
google-genai>=0.1.0
python-dotenv>=1.0.0
""",

    # 2. FILE ENV
    "backend/.env": """# Masukkan API Key Google Gemini (Gratis dari Google AI Studio) jika ada
GEMINI_API_KEY=
# Token GitHub publik (opsional)
GITHUB_TOKEN=
""",

    # 3. SCHEMA DATA
    "backend/schema.py": """from pydantic import BaseModel, Field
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
""",

    # 4. DATA SNAPSHOT LOWONGAN
    "backend/data/hn_jobs_snapshot.json": """{
  "Python": {
    "benchmark_skills": ["Docker", "Redis", "PostgreSQL", "FastAPI", "CI/CD Actions", "Pytest"],
    "critical_threshold": ["CI/CD Actions", "Redis", "Docker"]
  },
  "Go": {
    "benchmark_skills": ["gRPC", "Docker", "PostgreSQL", "Redis", "Kafka", "Unit Testing"],
    "critical_threshold": ["gRPC", "Docker", "Redis"]
  },
  "JavaScript": {
    "benchmark_skills": ["TypeScript", "Docker", "Jest", "Tailwind", "Next.js", "Redis"],
    "critical_threshold": ["TypeScript", "Docker", "Jest"]
  }
}
""",

    # 5. AGENTS INIT
    "backend/agents/__init__.py": "",

    # 6. MEJA 1: PROFILER (LIZARD + GITHUB)
    "backend/agents/profiler.py": """import os
import lizard
from github import Github, Auth
from schema import RepoMetrics

def audit_repository(repo_full_name: str, github_token: str = None) -> RepoMetrics:
    auth = Auth.Token(github_token) if github_token else None
    gh = Github(auth=auth)
    repo = gh.get_repo(repo_full_name)
    
    tree = repo.get_git_tree(repo.default_branch, recursive=True).tree
    paths = [item.path.lower() for item in tree]
    
    has_ci = any(".github/workflows" in p or ".gitlab-ci" in p for p in paths)
    has_tests = any("test" in p or "spec" in p for p in paths)
    
    target_extensions = ('.py', '.go', '.js', '.ts')
    source_files = [item for item in tree if item.path.endswith(target_extensions)][:5]
    
    total_ccn, max_ccn, high_complexity, count = 0, 0, 0, 0
    for file_item in source_files:
        try:
            content = repo.get_contents(file_item.path).decoded_content.decode('utf-8')
            analysis = lizard.analyze_file.analyze_source_code(file_item.path, content)
            for func in analysis.function_list:
                total_ccn += func.cyclomatic_complexity
                if func.cyclomatic_complexity > max_ccn:
                    max_ccn = func.cyclomatic_complexity
                if func.cyclomatic_complexity > 15:
                    high_complexity += 1
                count += 1
        except Exception:
            continue
            
    avg_ccn = round(total_ccn / count, 2) if count > 0 else 1.0

    commits = list(repo.get_commits()[:20])
    prefixes = ("feat:", "fix:", "refactor:", "docs:", "test:", "chore:")
    conv_commits = sum(1 for c in commits if c.commit.message.lower().startswith(prefixes))
    conv_ratio = round(conv_commits / len(commits), 2) if commits else 0.0

    return RepoMetrics(
        repo_name=repo.name,
        primary_language=repo.language or "Python",
        total_files_analyzed=len(source_files),
        avg_ccn=avg_ccn,
        max_ccn=max_ccn,
        high_complexity_funcs=high_complexity,
        has_ci=has_ci,
        has_tests=has_tests,
        conventional_commit_ratio=conv_ratio
    )
""",

    # 7. MEJA 2: MARKET HUNTER
    "backend/agents/market_hunter.py": """import json
from pathlib import Path
from schema import RepoMetrics, MarketMatchResult

def match_market_demand(metrics: RepoMetrics) -> MarketMatchResult:
    snapshot_path = Path(__file__).parent.parent / "data" / "hn_jobs_snapshot.json"
    with open(snapshot_path, "r", encoding="utf-8") as f:
        benchmarks = json.load(f)
        
    lang_data = benchmarks.get(metrics.primary_language, benchmarks["Python"])
    benchmark_skills = lang_data["benchmark_skills"]
    
    detected = []
    if metrics.has_ci:
        detected.append("CI/CD Actions")
    if metrics.has_tests:
        detected.append("Pytest" if metrics.primary_language == "Python" else "Unit Testing")
        
    missing = [skill for skill in benchmark_skills if skill not in detected]
    
    return MarketMatchResult(
        target_role=f"Remote {metrics.primary_language} Engineer",
        benchmark_skills=benchmark_skills,
        detected_in_code=detected,
        missing_market_skills=missing
    )
""",

    # 8. MEJA 3: GAP ANALYST (GEMINI)
    "backend/agents/gap_analyst.py": """import os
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
    
    prompt = f\"\"\"
    Bertindaklah sebagai Principal Engineer. Analisis bukti fisik repo berikut:
    - Bahasa: {metrics.primary_language}
    - Rata-rata CCN: {metrics.avg_ccn} (Max: {metrics.max_ccn})
    - CI/CD: {metrics.has_ci} | Unit Test: {metrics.has_tests}
    - Standar Pasar: {market.target_role}
    - Belum terdeteksi di kode: {market.missing_market_skills}
    Berikan observasi faktual dan 1 misi spesifik.
    \"\"\"
    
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
""",

    # 9. PIPELINE BACKEND RUNNER
    "backend/pipeline.py": """import os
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
        f.write(event.model_dump_json() + "\\n")
    print(f"[{status}] Meja {desk_id} ({agent_id}): {bubble_text}")
    time.sleep(1)

def run_devradar(repo_name: str):
    if os.path.exists(OUTPUT_FILE):
        os.remove(OUTPUT_FILE)
        
    print(f"🚀 Memulai DevRadar Pipeline untuk repo: {repo_name}\\n")
    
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
    
    print(f"\\n✅ Pipeline selesai! Berkas events.jsonl berhasil dibuat di folder frontend.")

if __name__ == "__main__":
    run_devradar("psf/requests")
""",

    # 10. FRONTEND THREE.JS (VISUALISASI KANTOR 3D LENGKAP)
    "frontend/index.html": """<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>DevRadar Office — Kantor 3D AI Agent</title>
    <style>
        body { margin: 0; overflow: hidden; background: #0f172a; font-family: sans-serif; }
        #canvas-container { width: 100vw; height: 100vh; }
        #hud {
            position: absolute; top: 16px; left: 50%; transform: translateX(-50%);
            background: rgba(30, 41, 59, 0.9); border: 1px solid rgba(255, 255, 255, 0.15);
            border-radius: 9999px; padding: 10px 24px; display: flex; gap: 24px;
            color: #fff; font-size: 14px; z-index: 10;
        }
        #hud span { color: #38bdf8; font-weight: bold; }
        .bubble {
            background: #ffffff; color: #0f172a; padding: 8px 12px; border-radius: 8px;
            font-size: 12px; font-weight: bold; max-width: 200px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3); border-left: 4px solid #38bdf8;
            pointer-events: none; transform: translateY(-40px);
        }
        .bubble.WORKING { border-left-color: #f59e0b; }
        .bubble.SUCCESS { border-left-color: #10b981; }
        #board {
            position: absolute; bottom: 20px; right: 20px; width: 320px;
            background: rgba(15, 23, 42, 0.95); border: 1px solid rgba(56, 189, 248, 0.4);
            border-radius: 12px; padding: 16px; color: #fff; font-size: 13px; z-index: 10;
        }
        #board h4 { margin: 0 0 8px 0; color: #38bdf8; }
    </style>
    <!-- Three.js Engine & Tools Resmi -->
    <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/renderers/CSS2DRenderer.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.2/gsap.min.js"></script>
</head>
<body>
    <div id="hud">
        <div>Agent Office: <span>DevRadar</span></div>
        <div>Aktif: <span id="hud-desk">Meja 1</span></div>
        <div>Status: <span id="hud-status">Standby</span></div>
    </div>

    <div id="board">
        <h4>📊 Papan Rekapitulasi Agen</h4>
        <div id="board-content">Menunggu pipeline dijalankan...</div>
    </div>

    <div id="canvas-container"></div>

    <script>
        // THREE.JS SCENE SETUP
        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#0f172a');

        const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
        camera.position.set(12, 10, 14);

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        document.getElementById('canvas-container').appendChild(renderer.domElement);

        const labelRenderer = new THREE.CSS2DRenderer();
        labelRenderer.setSize(window.innerWidth, window.innerHeight);
        labelRenderer.domElement.style.position = 'absolute';
        labelRenderer.domElement.style.top = '0px';
        labelRenderer.domElement.style.pointerEvents = 'none';
        document.body.appendChild(labelRenderer.domElement);

        const controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;

        // PENCAHAYAAN KANTOR
        scene.add(new THREE.AmbientLight(0xffffff, 0.6));
        const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
        dirLight.position.set(10, 20, 10);
        scene.add(dirLight);

        // LANTAI KANTOR 3D
        const floorGeo = new THREE.PlaneGeometry(16, 12);
        const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });
        const floor = new THREE.Mesh(floorGeo, floorMat);
        floor.rotation.x = -Math.PI / 2;
        scene.add(floor);

        // MEJA 1, 2, 3
        const desks = [
            { id: 1, name: "Profiler", x: -4, z: 0, color: 0x38bdf8 },
            { id: 2, name: "Market Hunter", x: 0, z: 0, color: 0xf59e0b },
            { id: 3, name: "Gap Analyst", x: 4, z: 0, color: 0x10b981 }
        ];

        const deskObjects = {};

        desks.forEach(d => {
            const group = new THREE.Group();
            
            // Model Meja
            const table = new THREE.Mesh(
                new THREE.BoxGeometry(2, 0.8, 1.2),
                new THREE.MeshStandardMaterial({ color: 0x334155 })
            );
            table.position.y = 0.4;
            group.add(table);

            // Laptop di Meja
            const laptop = new THREE.Mesh(
                new THREE.BoxGeometry(0.5, 0.05, 0.4),
                new THREE.MeshStandardMaterial({ color: d.color })
            );
            laptop.position.set(0, 0.82, 0);
            group.add(laptop);

            // Avatar Karyawan
            const char = new THREE.Mesh(
                new THREE.CylinderGeometry(0.25, 0.25, 1.2, 16),
                new THREE.MeshStandardMaterial({ color: 0x94a3b8 })
            );
            char.position.set(0, 0.6, -0.9);
            group.add(char);

            // Balon Percakapan Teks (CSS2D)
            const bubbleDiv = document.createElement('div');
            bubbleDiv.className = 'bubble';
            bubbleDiv.textContent = `${d.name} Siap`;
            const label = new THREE.CSS2DObject(bubbleDiv);
            label.position.set(0, 1.8, -0.9);
            group.add(label);

            group.position.set(d.x, 0, d.z);
            scene.add(group);

            deskObjects[d.id] = { group, bubbleDiv, targetX: d.x, targetZ: d.z };
        });

        // REPLAY ENGINE
        let events = [];
        let currentStep = 0;

        async function loadAndPlayEvents() {
            try {
                const res = await fetch('events.jsonl');
                const text = await res.text();
                events = text.trim().split('\\n').map(line => JSON.parse(line));
                playNextEvent();
            } catch (err) {
                document.getElementById('board-content').textContent = 
                    "Jalankan 'python pipeline.py' di terminal backend terlebih dahulu!";
            }
        }

        function playNextEvent() {
            if (currentStep >= events.length) {
                document.getElementById('hud-status').textContent = "Selesai ✓";
                return;
            }

            const evt = events[currentStep];
            const desk = deskObjects[evt.desk_id];

            document.getElementById('hud-desk').textContent = `Meja ${evt.desk_id} (${evt.agent_id})`;
            document.getElementById('hud-status').textContent = evt.status;

            // Kamera GSAP bergerak ke meja aktif
            gsap.to(camera.position, {
                x: desk.targetX + 3,
                y: 5,
                z: desk.targetZ + 5,
                duration: 1.2,
                onUpdate: () => controls.target.set(desk.targetX, 0.5, desk.targetZ)
            });

            // Update Dialog Balon
            desk.bubbleDiv.textContent = evt.bubble_text;
            desk.bubbleDiv.className = `bubble ${evt.status}`;

            // Update Papan Monitor Akhir
            if (evt.stage === "SYNTHESIS" && evt.status === "SUCCESS") {
                const p = evt.payload;
                document.getElementById('board-content').innerHTML = `
                    <p style="color:#10b981; margin:4px 0;"><strong>Kekuatan:</strong> ${p.strengths?.[0] || '-'}</p>
                    <p style="color:#f59e0b; margin:4px 0;"><strong>Gap Pasar:</strong> ${p.observed_gaps?.[0] || '-'}</p>
                    <p style="color:#38bdf8; margin:4px 0;"><strong>Misi:</strong> ${p.actionable_mission || '-'}</p>
                `;
            }

            currentStep++;
            setTimeout(playNextEvent, 3000);
        }

        function animate() {
            requestAnimationFrame(animate);
            controls.update();
            renderer.render(scene, camera);
            labelRenderer.render(scene, camera);
        }
        animate();

        window.onload = loadAndPlayEvents;
        window.addEventListener('resize', () => {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
            labelRenderer.setSize(window.innerWidth, window.innerHeight);
        });
    </script>
</body>
</html>
"""
}

# Membuat folder dan menulis setiap file
print("🛠️ Memulai pembuatan seluruh struktur file DevRadar...")
for path, content in FILES.items():
    folder = os.path.dirname(path)
    if folder and not os.path.exists(folder):
        os.makedirs(folder, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    print(f"  [✓] Berhasil dibuat: {path}")

print("\n🎉 SEMUA FILE TELAH LENGKAP DAN SIAP DIJALANKAN!")