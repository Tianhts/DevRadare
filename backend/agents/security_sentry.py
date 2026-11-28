"""Bounded current-file checks. Findings never retain credential values."""

import re
import subprocess
from bisect import bisect_right
from pathlib import Path
from typing import Any

from agents.profiler import _git_command, _git_env, _is_link, _scan_files
from schema import SecurityFinding, SecurityReport

SECRET_PATTERNS = {
    "github_token": re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b"),
    "openai_token": re.compile(r"\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}\b"),
    "aws_access_key_id": re.compile(r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"),
    "google_api_key": re.compile(r"(?<![A-Za-z0-9_-])AIza[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])"),
    "private_key": re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----"),
}
PRIVATE_BLOCK = re.compile(r"-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----.*?-----END (?:[A-Z ]+ )?PRIVATE KEY-----", re.S)
ENV_TEMPLATE_NAMES = {".env.example", ".env.sample", ".env.template", ".env.defaults"}
SENSITIVE_KEY_NAMES = {"id_rsa", "id_dsa", "id_ecdsa", "id_ed25519"}
MAX_FINDINGS = 200


def redact_text(value: str) -> str:
    value = PRIVATE_BLOCK.sub("[REDACTED]", value)
    for pattern in SECRET_PATTERNS.values():
        value = pattern.sub("[REDACTED]", value)
    return value


def sanitize_public(value: Any) -> Any:
    """Apply to all public strings, including hostile paths and dependency names."""
    if isinstance(value, str):
        return redact_text(value)
    if isinstance(value, dict):
        return {redact_text(str(key)): sanitize_public(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [sanitize_public(item) for item in value]
    return value


def tracked_inventory(root: Path, files: list[Path]) -> tuple[list[Path], str]:
    """A local Git index defines scope; untracked .env files are not inspected."""
    if not (root / ".git").exists():
        return files, "local_files_tracking_unavailable"
    result = subprocess.run(
        _git_command("-C", str(root), "ls-files", "--cached", "-z", "--"),
        env=_git_env(), capture_output=True, check=True, timeout=10,
    )
    names = set(result.stdout.decode("utf-8", errors="replace").split("\0"))
    return [path for path in files if path.relative_to(root).as_posix() in names], "current_tracked_files"


def _license(root: Path, files: list[Path], warnings: list[str]) -> str | None:
    for path in files:
        if path.parent != root or path.name.lower() not in {"license", "license.md", "license.txt", "copying", "copying.txt"}:
            continue
        try:
            text = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            warnings.append("Berkas lisensi pada root tidak dapat dibaca untuk klasifikasi; tipe lisensi belum diverifikasi.")
            continue
        if "MIT License" in text or "SPDX-License-Identifier: MIT" in text:
            return "MIT"
        if "Apache License" in text and "Version 2.0" in text:
            return "Apache-2.0"
        if "GNU GENERAL PUBLIC LICENSE" in text:
            return "GPL (version not verified)"
        if "BSD" in text and "Redistribution and use" in text:
            return "BSD (variant not verified)"
        return "License file found; type unverified"
    return None


def scan_repository(root: Path, files: list[Path] | None = None, skipped_files: int = 0) -> SecurityReport:
    root = Path(root).resolve(strict=True)
    if files is None:
        files, skipped_files = _scan_files(root)
    selected, scope = tracked_inventory(root, files)
    findings, warnings, scanned, unreadable, total_findings = [], [], 0, 0, 0

    def add_finding(kind, filename, line, severity="high"):
        nonlocal total_findings
        total_findings += 1
        if len(findings) < MAX_FINDINGS:
            findings.append(SecurityFinding(type=kind, file=filename, line=line, severity=severity))
    if scope == "local_files_tracking_unavailable":
        warnings.append("Git tracking tidak tersedia; hanya berkas lokal dalam batas inspeksi yang diperiksa.")
    warnings.append("Riwayat Git belum dipindai; regex hanya mengenali pola tertentu dan dapat menghasilkan false positive/negative.")
    for path in selected:
        if _is_link(path) or not path.is_file():
            unreadable += 1
            continue
        relative = path.relative_to(root).as_posix()
        public_path = redact_text(relative)
        try:
            raw = path.read_bytes()
            if b"\0" in raw[:8192]:
                unreadable += 1
                continue
            text = raw.decode("utf-8", errors="replace")
        except OSError:
            unreadable += 1
            continue
        scanned += 1
        newline_offsets = [index for index, character in enumerate(text) if character == "\n"]
        filename = path.name.lower()
        sensitive_env = (filename == ".env" or filename.startswith(".env.")) and filename not in ENV_TEMPLATE_NAMES
        if sensitive_env or filename in SENSITIVE_KEY_NAMES:
            add_finding("credential_file", public_path, 1, "review")
        for kind, pattern in SECRET_PATTERNS.items():
            for match in pattern.finditer(text):
                # Do not retain match.group(), fingerprints, prefixes, or suffixes.
                add_finding(kind, public_path, bisect_right(newline_offsets, match.start()) + 1, "review" if kind == "google_api_key" else "high")
    skipped = skipped_files + unreadable
    if skipped:
        warnings.append(f"{skipped} berkas di luar batas, generated, symlink, biner, atau tidak terbaca tidak dipindai.")
    if total_findings > MAX_FINDINGS:
        warnings.append(f"Detail temuan dibatasi {MAX_FINDINGS}; {total_findings} indikasi total dihitung pada lingkup pemeriksaan.")
    if any(item.type == "google_api_key" for item in findings):
        warnings.append("Google/Firebase Web API key dapat merupakan pengenal publik; periksa konteks layanan dan pembatasan API. Pola ini bukan bukti credential valid atau kompromi.")
    has_ignore = any(path.relative_to(root).as_posix() == ".gitignore" for path in selected)
    if not has_ignore:
        warnings.append(".gitignore belum ditemukan dalam lingkup pemeriksaan.")
    else:
        warnings.append("Keberadaan .gitignore ditemukan; efektivitas aturan ignore belum diverifikasi.")
    license_name = _license(root, selected, warnings)
    return SecurityReport(findings=findings, has_gitignore=has_ignore, license=license_name, scan_scope=scope, tracked_files_only=scope == "current_tracked_files", scanned_files=scanned, skipped_files=skipped, warnings=warnings, total_findings=total_findings, findings_truncated=total_findings > MAX_FINDINGS)
