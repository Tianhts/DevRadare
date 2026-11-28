import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Dict, Any, List
import lizard
import numpy as np

# Daftar folder yang wajib diabaikan agar tidak lambat/meledak
IGNORE_DIRS = {
    ".git", "node_modules", "vendor", "dist", "build", 
    ".venv", "venv", "__pycache__", ".idea", ".vscode"
}

# Ekstensi file yang diaudit kompleksitasnya
TARGET_EXTENSIONS = {".py", ".go", ".js", ".ts", ".rs", ".java", ".cpp"}

def run_git_clone(repo_url: str, target_dir: str, timeout_seconds: int = 30) -> bool:
    """Melakukan shallow clone dengan batasan waktu."""
    cmd = [
        "git", "clone", 
        "--depth", "200", 
        "--single-branch", 
        "--no-tags", 
        repo_url, 
        target_dir
    ]
    try:
        subprocess.run(
            cmd, 
            stdout=subprocess.DEVNULL, 
            stderr=subprocess.DEVNULL, 
            timeout=timeout_seconds, 
            check=True
        )
        return True
    except (subprocess.TimeoutExpired, subprocess.CalledProcessError):
        return False

def extract_dependencies(repo_path: Path) -> List[str]:
    """Membaca dependensi faktual dari berkas manifes umum."""
    deps = []
    
    # 1. Python
    req_file = repo_path / "requirements.txt"
    if req_file.exists():
        try:
            with open(req_file, "r", encoding="utf-8", errors="ignore") as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#"):
                        deps.append(line.split("==")[0].split(">=")[0].strip().lower())
        except Exception:
            pass

    # 2. Node / JS / TS
    pkg_file = repo_path / "package.json"
    if pkg_file.exists():
        try:
            import json
            with open(pkg_file, "r", encoding="utf-8", errors="ignore") as f:
                data = json.load(f)
                deps.extend(list(data.get("dependencies", {}).keys()))
                deps.extend(list(data.get("devDependencies", {}).keys()))
        except Exception:
            pass

    # 3. Go
    gomod_file = repo_path / "go.mod"
    if gomod_file.exists():
        try:
            with open(gomod_file, "r", encoding="utf-8", errors="ignore") as f:
                for line in f:
                    parts = line.strip().split()
                    if len(parts) >= 2 and not parts[0].startswith("//"):
                        deps.append(parts[0].lower())
        except Exception:
            pass

    # 4. Docker Compose
    for dc_name in ["docker-compose.yml", "docker-compose.yaml", "compose.yml"]:
        if (repo_path / dc_name).exists():
            deps.append("docker-compose")
            break

    return sorted(list(set(deps)))

def analyze_git_discipline(repo_path: Path) -> Dict[str, Any]:
    """Menganalisis 50 commit terakhir untuk konvensi pesan commit."""
    try:
        cmd = ["git", "-C", str(repo_path), "log", "-n", "50", "--pretty=format:%s"]
        res = subprocess.run(cmd, capture_output=True, text=True, check=True)
        messages = res.stdout.strip().split("\n")
        
        if not messages or messages == ['']:
            return {"commit_count": 0, "conventional_ratio": 0.0}
            
        prefixes = ("feat", "fix", "refactor", "docs", "test", "chore", "perf", "ci")
        valid = sum(1 for m in messages if any(m.lower().startswith(p) for p in prefixes))
        
        return {
            "commit_count": len(messages),
            "conventional_ratio": round(valid / len(messages), 2)
        }
    except Exception:
        return {"commit_count": 0, "conventional_ratio": 0.0}

def audit_repository_safe(repo_full_name: str) -> Dict[str, Any]:
    """Entry point aman untuk Meja 1: Isolasi direktori temp & kalkulasi metrik."""
    repo_url = f"https://github.com/{repo_full_name}.git"
    
    with tempfile.TemporaryDirectory() as temp_dir:
        clone_path = Path(temp_dir) / "repo"
        
        # 1. Shallow Clone dengan batas waktu
        success = run_git_clone(repo_url, str(clone_path), timeout_seconds=30)
        if not success:
            return {
                "status": "ERROR", 
                "error_message": "Gagal clone repo (Timeout atau repo private/tidak ditemukan)"
            }

        # 2. Periksa CI/CD dan Folder Testing
        has_ci = False
        ci_patterns = [".github/workflows", ".gitlab-ci.yml", ".circleci"]
        for cip in ci_patterns:
            if (clone_path / cip).exists():
                has_ci = True
                break

        has_tests = False
        test_patterns = ["tests", "test", "__tests__", "spec"]
        for tp in test_patterns:
            if (clone_path / tp).exists() and (clone_path / tp).is_dir():
                has_tests = True
                break

        # 3. Traversal File untuk Lizard (Abaikan Symlink dan Ukuran > 500KB)
        files_to_scan = []
        total_size_bytes = 0

        for root, dirs, files in os.walk(clone_path):
            # Prune direktori terlarang langsung in-place
            dirs[:] = [d for d in dirs if d not in IGNORE_DIRS and not (Path(root) / d).is_symlink()]
            
            for file in files:
                file_path = Path(root) / file
                if file_path.is_symlink():
                    continue
                if file_path.suffix.lower() in TARGET_EXTENSIONS:
                    try:
                        size = file_path.stat().st_size
                        if size < 500 * 1024: # Abaikan file individual > 500KB (minified code)
                            files_to_scan.append(str(file_path))
                            total_size_bytes += size
                    except OSError:
                        continue

        # 4. Jalankan Lizard
        ccn_list = []
        total_nloc = 0
        high_ccn_count = 0

        if files_to_scan:
            schema_info = lizard.analyze(files_to_scan)
            for file_info in schema_info:
                total_nloc += file_info.nloc
                for func in file_info.function_list:
                    ccn = func.cyclomatic_complexity
                    ccn_list.append(ccn)
                    if ccn > 15:
                        high_ccn_count += 1

        # 5. Hitung Distribusi Metrik
        if ccn_list:
            avg_ccn = round(float(np.mean(ccn_list)), 2)
            p90_ccn = round(float(np.percentile(ccn_list, 90)), 2)
            max_ccn = int(np.max(ccn_list))
        else:
            avg_ccn, p90_ccn, max_ccn = 0.0, 0.0, 0

        # 6. Ekstrak Dependensi & Analisis Commit
        deps = extract_dependencies(clone_path)
        git_stats = analyze_git_discipline(clone_path)

        return {
            "status": "SUCCESS",
            "repo": repo_full_name,
            "metrics": {
                "nloc": total_nloc,
                "files_analyzed": len(files_to_scan),
                "avg_ccn": avg_ccn,
                "p90_ccn": p90_ccn,
                "max_ccn": max_ccn,
                "high_ccn_count": high_ccn_count,
                "has_ci": has_ci,
                "has_tests": has_tests,
                "conventional_ratio": git_stats["conventional_ratio"],
                "detected_deps": deps[:20] # Ambil 20 dependensi teratas
            }
        }