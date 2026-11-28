"""Bounded static repository inspection. Never imports or runs target code."""

import json
import math
import os
import re
import signal
import subprocess
import tempfile
import time
import tomllib
from contextlib import contextmanager
from collections import Counter, defaultdict
from pathlib import Path

import lizard

from schema import RepoMetrics

IGNORE_DIRS = {".git", "node_modules", "vendor", "dist", "build", "coverage", "target", ".venv", "venv", "__pycache__", ".idea", ".vscode", ".next", ".nuxt", ".qa", ".cache"}
LANGUAGES = {".py": "Python", ".go": "Go", ".js": "JavaScript", ".jsx": "JavaScript", ".ts": "TypeScript", ".tsx": "TypeScript", ".rs": "Rust", ".java": "Java", ".c": "C", ".h": "C", ".cpp": "C++", ".cs": "C#"}
MAX_FILE_BYTES = 500 * 1024
MAX_SCAN_BYTES = 25 * 1024 * 1024
MAX_REPO_BYTES = 100 * 1024 * 1024
MAX_FILES = 5000
REPO_PATTERN = re.compile(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+\Z")
CONVENTIONAL = re.compile(r"^(?:feat|fix|refactor|docs|test|chore|perf|ci|build|style|revert)(?:\([^\r\n)]+\))?!?:\s+\S", re.I)
DEPENDENCY_PATTERNS = {
    "Redis": re.compile(r"(?:^|[/@_-])(?:redis|ioredis|go-redis|redisson)(?:$|[/@_.-])", re.I),
    "PostgreSQL": re.compile(r"(?:^|[/@_-])(?:pg|postgres|postgresql|psycopg\d*|asyncpg|pgx|libpq)(?:$|[/@_.-])", re.I),
    "gRPC": re.compile(r"(?:^|[/@_-])(?:grpc|grpcio|grpc-js|grpc-go)(?:$|[/@_.-])", re.I),
}


class AuditLimitError(ValueError):
    pass


def _is_link(path: Path) -> bool:
    return path.is_symlink() or (hasattr(path, "is_junction") and path.is_junction())


def _git_env() -> dict[str, str]:
    # Do not inherit injected Git config, credentials, hooks, or smudge filters.
    env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
    env.update(GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull, GIT_TERMINAL_PROMPT="0", GIT_LFS_SKIP_SMUDGE="1")
    return env


def _git_command(*args: str) -> list[str]:
    return ["git", "-c", f"core.hooksPath={os.devnull}", "-c", "core.fsmonitor=false", "-c", "protocol.file.allow=never", *args]


def _directory_size(root: Path, limit: int) -> int:
    size = 0
    for parent, dirs, files in os.walk(root, followlinks=False):
        dirs[:] = [name for name in dirs if not _is_link(Path(parent) / name)]
        for name in files:
            path = Path(parent) / name
            if not _is_link(path):
                try:
                    size += path.stat().st_size
                except OSError:
                    continue
            if size > limit:
                return size
    return size


def _stop_process(process: subprocess.Popen) -> None:
    if os.name == "nt":
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(process.pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    else:
        try:
            # The clone owns a session, so HTTPS helpers and index-pack stop too.
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass  # The process group exited between poll() and the signal.
    process.wait(timeout=10)


def run_git_clone(repo_url: str, target_dir: str, timeout_seconds: int = 60) -> None:
    """Public HTTPS GitHub only, shallow history, no submodules, bounded disk/time."""
    if not re.fullmatch(r"https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+\.git", repo_url):
        raise ValueError("Only a public GitHub owner/repository is supported.")
    process_options = {"start_new_session": True} if os.name != "nt" else {}
    process = subprocess.Popen(_git_command("clone", "--depth", "200", "--single-branch", "--no-tags", "--no-recurse-submodules", "--", repo_url, target_dir), env=_git_env(), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **process_options)
    deadline = time.monotonic() + timeout_seconds
    try:
        while process.poll() is None:
            if time.monotonic() >= deadline:
                raise TimeoutError("Repository clone exceeded its time limit.")
            if _directory_size(Path(target_dir), MAX_REPO_BYTES) > MAX_REPO_BYTES:
                raise AuditLimitError("Repository exceeds the 100 MiB clone budget.")
            time.sleep(0.1)
        if process.returncode:
            raise ValueError("Clone failed; check the public repository name and network access.")
        if _directory_size(Path(target_dir), MAX_REPO_BYTES) > MAX_REPO_BYTES:
            raise AuditLimitError("Repository exceeds the 100 MiB clone budget.")
    finally:
        if process.poll() is None:
            _stop_process(process)


def _scan_files(root: Path) -> tuple[list[Path], int]:
    files, total_bytes, visited, skipped = [], 0, 0, 0
    for parent, dirs, names in os.walk(root, followlinks=False):
        dirs[:] = sorted(name for name in dirs if name not in IGNORE_DIRS and not _is_link(Path(parent) / name))
        for name in sorted(names):
            path = Path(parent) / name
            visited += 1
            if visited > MAX_FILES:
                raise AuditLimitError("Repository exceeds the 5,000-file inspection budget.")
            if _is_link(path) or not path.is_file():
                skipped += 1
                continue
            size = path.stat().st_size
            if size > MAX_FILE_BYTES or re.search(r"(?:\.min\.|\.generated\.|\.g\.cs$|\.pb\.go$|\.d\.ts$)", name):
                skipped += 1
                continue
            total_bytes += size
            if total_bytes > MAX_SCAN_BYTES:
                raise AuditLimitError("Repository exceeds the 25 MiB inspection budget.")
            files.append(path)
    return files, skipped


def _manifest_dependencies(path: Path) -> list[str]:
    text = path.read_text(encoding="utf-8", errors="replace")
    if path.name == "package.json":
        data = json.loads(text)
        return list(data.get("dependencies", {})) + list(data.get("devDependencies", {})) + list(data.get("peerDependencies", {}))
    if path.name == "pyproject.toml":
        data = tomllib.loads(text)
        project = data.get("project", {})
        values = list(project.get("dependencies", []))
        values.extend(item for group in project.get("optional-dependencies", {}).values() for item in group)
        values.extend(data.get("tool", {}).get("poetry", {}).get("dependencies", {}).keys())
        return [re.split(r"[\s\[<>=!~;]", item)[0] for item in values]
    if path.name.startswith("requirements") and path.suffix == ".txt":
        return [re.split(r"[\s\[<>=!~;]", line.strip())[0] for line in text.splitlines() if line.strip() and not line.lstrip().startswith(("#", "-"))]
    if path.name == "go.mod":
        return re.findall(r"^\s*(?:require\s+)?([\w.-]+\.[\w.-]+/[\w./-]+)\s+v[\w.+-]+", text, re.M)
    if path.name in {"compose.yml", "compose.yaml", "docker-compose.yml", "docker-compose.yaml"}:
        return re.findall(r"^\s*image:\s*['\"]?([\w./-]+)", text, re.M)
    return []


def extract_dependencies(repo_path: Path, files: list[Path] | None = None) -> tuple[list[str], dict[str, list[str]]]:
    files = files if files is not None else _scan_files(repo_path)[0]
    dependencies, evidence = set(), defaultdict(list)
    for path in files:
        relative = path.relative_to(repo_path).as_posix()
        if path.name in {"Dockerfile", "compose.yml", "compose.yaml", "docker-compose.yml", "docker-compose.yaml"}:
            evidence["Docker"].append(relative)
        if path.name not in {"package.json", "go.mod", "pyproject.toml", "compose.yml", "compose.yaml", "docker-compose.yml", "docker-compose.yaml"} and not (path.name.startswith("requirements") and path.suffix == ".txt"):
            continue
        try:
            names = [str(name).lower() for name in _manifest_dependencies(path)]
        except (OSError, ValueError, TypeError, AttributeError):
            continue
        dependencies.update(names)
        for skill, pattern in DEPENDENCY_PATTERNS.items():
            if any(pattern.search(name) for name in names):
                evidence[skill].append(relative)
    return sorted(dependencies), dict(evidence)


def analyze_git_discipline(repo_path: Path) -> dict:
    # A local fixture need not be a Git checkout. Never discover a parent repository.
    if not (repo_path / ".git").exists():
        return {"commit_count": 0, "conventional_ratio": 0.0}
    try:
        result = subprocess.run(_git_command("-C", str(repo_path), "log", "-n", "200", "--pretty=format:%s", "--no-show-signature"), env=_git_env(), capture_output=True, text=True, encoding="utf-8", errors="replace", check=True, timeout=10)
        messages = result.stdout.splitlines()
        return {"commit_count": len(messages), "conventional_ratio": round(sum(bool(CONVENTIONAL.match(message)) for message in messages) / len(messages), 3) if messages else 0}
    except (OSError, subprocess.SubprocessError):
        return {"commit_count": 0, "conventional_ratio": 0.0}


def _percentile90(values: list[int]) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    index = (len(ordered) - 1) * 0.9
    lower, upper = math.floor(index), math.ceil(index)
    return round(ordered[lower] + (ordered[upper] - ordered[lower]) * (index - lower), 2)


def _audit_path(repo_name: str, repo_path: Path, inventory: list[Path] | None = None, skipped_files: int = 0) -> RepoMetrics:
    root = repo_path.resolve(strict=True)
    if not root.is_dir():
        raise ValueError("Local analysis path must be a directory.")
    files, skipped = (inventory, skipped_files) if inventory is not None else _scan_files(root)
    sources = [path for path in files if path.suffix.lower() in LANGUAGES]
    languages = Counter()
    ccns, total_nloc = [], 0
    for path in sources:
        # lizard parses source as text; it never imports or executes it.
        info = lizard.analyze_file(str(path))
        total_nloc += info.nloc
        languages[LANGUAGES[path.suffix.lower()]] += info.nloc
        ccns.extend(function.cyclomatic_complexity for function in info.function_list)
    dependencies, evidence = extract_dependencies(root, files)
    for path in files:
        relative = path.relative_to(root).as_posix()
        parts = path.relative_to(root).parts
        if (".github" in parts and "workflows" in parts and path.suffix in {".yml", ".yaml"}) or path.name == ".gitlab-ci.yml" or (".circleci" in parts and path.name == "config.yml"):
            evidence.setdefault("CI/CD", []).append(relative)
        if any(part in {"tests", "test", "__tests__", "spec"} for part in parts[:-1]) or re.search(r"(?:^test_.*\.py$|_test\.go$|\.(?:test|spec)\.[jt]sx?$|_spec\.rb$)", path.name):
            evidence.setdefault("Unit Testing", []).append(relative)
    commits = analyze_git_discipline(root)
    return RepoMetrics(repo_name=repo_name, primary_language=languages.most_common(1)[0][0] if languages else "Unknown", total_files_analyzed=len(sources), total_functions=len(ccns), total_nloc=total_nloc, avg_ccn=round(sum(ccns) / len(ccns), 2) if ccns else 0, p90_ccn=_percentile90(ccns), max_ccn=max(ccns, default=0), high_complexity_funcs=sum(ccn > 15 for ccn in ccns), has_ci=bool(evidence.get("CI/CD")), has_tests=bool(evidence.get("Unit Testing")), conventional_commit_ratio=commits["conventional_ratio"], commits_sampled=commits["commit_count"], detected_dependencies=dependencies, detected_skills=sorted(evidence), evidence={key: sorted(set(value)) for key, value in evidence.items()}, skipped_files=skipped)


@contextmanager
def repository_checkout(repo_full_name: str, local_path: str | Path | None = None):
    """Acquire exactly one bounded checkout shared by all pipeline stages."""
    if not REPO_PATTERN.fullmatch(repo_full_name) or any(part in {".", ".."} for part in repo_full_name.split("/")):
        raise ValueError("Repository must use owner/name format.")
    if local_path is not None:
        root = Path(local_path).resolve(strict=True)
        if not root.is_dir():
            raise ValueError("Local analysis path must be a directory.")
        yield root
        return
    with tempfile.TemporaryDirectory(prefix="devradar-") as temporary:
        clone_path = Path(temporary) / "repo"
        run_git_clone(f"https://github.com/{repo_full_name}.git", str(clone_path))
        yield clone_path


def audit_repository(repo_full_name: str, github_token: str | None = None, local_path: str | Path | None = None) -> RepoMetrics:
    """Inspect public GitHub or an explicitly selected local checkout.

    GitHub API is unnecessary for this MVP, so tokens are never placed in Git URLs.
    github_token is retained for compatibility and is intentionally unused.
    """
    with repository_checkout(repo_full_name, local_path) as root:
        return _audit_path(repo_full_name, root)


def audit_repository_safe(repo_full_name: str) -> dict:
    """Compatibility adapter for older callers; the pipeline uses typed metrics."""
    try:
        return {"status": "SUCCESS", "repo": repo_full_name, "metrics": audit_repository(repo_full_name).model_dump()}
    except (OSError, ValueError, TimeoutError, subprocess.SubprocessError) as error:
        return {"status": "ERROR", "error_message": str(error)}
