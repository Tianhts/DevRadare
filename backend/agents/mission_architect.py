"""Deterministic blueprint generation. Never writes inside the inspected repo."""

import stat
from pathlib import Path

from agents.security_sentry import redact_text
from schema import MissionBlueprint, MissionStep, PipelineState


def _candidate_status(root: Path, relative: str, inventory: set[str]) -> str | None:
    """Inspect metadata component by component; never traverse a symlink/junction."""
    current = root
    parts = Path(relative).parts
    for index, part in enumerate(parts):
        current = current / part
        try:
            metadata = current.lstat()
        except FileNotFoundError:
            return None if relative in inventory else "create"
        except OSError:
            return None
        if stat.S_ISLNK(metadata.st_mode) or (hasattr(current, "is_junction") and current.is_junction()):
            return None
        if index < len(parts) - 1 and not stat.S_ISDIR(metadata.st_mode):
            return None
        if index == len(parts) - 1:
            return "existing" if relative in inventory and stat.S_ISREG(metadata.st_mode) else None
    return None


def build_mission(state: PipelineState, root: Path, inventory: list[Path]) -> MissionBlueprint:
    if not all((state.metrics, state.security, state.market, state.synthesis)):
        raise ValueError("Architect requires all four previous stages.")
    existing = {path.relative_to(root).as_posix() for path in inventory}
    safe_existing = {name for name in existing if redact_text(name) == name and not any(ord(character) < 32 or character in "`<>" for character in name)}
    priority = state.synthesis.priority
    extension = {"Python": ".py", "Go": ".go", "JavaScript": ".js", "TypeScript": ".ts"}.get(state.metrics.primary_language)
    sources = sorted(name for name in safe_existing if extension and name.endswith(extension) and not any(part in {"tests", "test", "__tests__", "spec"} for part in name.split("/")[:-1]))
    source = sources[0] if sources else None
    test_path = {"Python": "tests/test_behavior.py", "Go": "behavior_test.go", "JavaScript": "tests/behavior.test.js", "TypeScript": "tests/behavior.test.ts"}.get(state.metrics.primary_language, "docs/TEST_PLAN.md")

    def step(title, instructions, path=None):
        status = _candidate_status(root, path, safe_existing) if path is not None else None
        if path is not None and status is None:
            instructions += f" Tinjau manual path usulan {path}: keberadaan/jenisnya tidak dapat dibuktikan dari inventori yang dipindai (misalnya berkas di luar batas atau link). Jangan membuat atau menimpa path ini secara otomatis."
            path = None
        return MissionStep(title=title, instructions=instructions, path=path, path_status=status or "not_applicable")

    if priority == "security":
        title = "Tinjau indikasi credential sebelum pengembangan fitur"
        findings = state.security.findings
        first = next((item.file for item in findings if item.file in safe_existing), None)
        steps = [
            step("Verifikasi dan batasi paparan", "Tinjau tipe, berkas, dan baris pada ringkasan Sentry. Jika indikasi merupakan credential yang valid dan terpapar, cabut atau rotasi lewat penyedia; jangan menyalin nilainya ke issue, log, atau PR.", first),
            step("Pisahkan konfigurasi lokal", "Pindahkan nilai lokal ke pengelola secret atau konfigurasi lokal yang tidak dilacak. Jika berkas sudah terlacak, aturan ignore saja tidak menghapus tracking atau riwayatnya."),
            step("Tinjau aturan ignore", "Sesuaikan aturan untuk konfigurasi lokal yang sensitif. Periksa hasil git check-ignore dan git ls-files secara lokal tanpa menampilkan isi credential.", ".gitignore"),
            step("Dokumentasikan dan verifikasi ulang", "Dokumentasikan nama variabel dengan nilai kosong/contoh aman, lalu ulangi pemeriksaan current files. Riwayat belum diperiksa; gunakan alat khusus history scanning secara lokal bila diperlukan.", ".env.example"),
        ]
        criteria = ["Setiap indikasi ditinjau: false positive didokumentasikan atau credential terpapar dicabut/dirotasi.", "Tidak ada nilai credential dalam dokumentasi, event, screenshot, atau artefak.", "Tracking konfigurasi lokal dan aturan ignore diverifikasi; keterbatasan pemeriksaan riwayat dicatat."]
    elif priority == "tests":
        title = "Bangun satu pengujian perilaku utama"
        steps = [step("Pilih perilaku yang dapat diamati", "Baca satu alur utama pada berkas yang tersedia. Tuliskan masukan, keluaran, dan satu kasus gagal sebelum mengubah implementasi.", source), step("Tambahkan pengujian pertama", "Gunakan runner yang sudah digunakan proyek. Tulis assertion terhadap perilaku nyata, satu kasus normal dan satu kasus gagal; jangan memasang dependency hanya untuk meluluskan contoh.", test_path), step("Catat cara menjalankan", "Dokumentasikan perintah runner yang benar-benar didukung proyek, hasil aktual, dan prasyarat konfigurasi. Pipeline audit ini tidak menjalankan test target.", "README.md")]
        criteria = ["Satu perilaku utama memiliki assertion untuk hasil normal dan kegagalan.", "Pengembang menjalankan test secara lokal dan mencatat hasil aktual."]
    elif priority == "complexity":
        title = "Kurangi percabangan setelah melindungi perilaku"
        steps = [step("Temukan fungsi kompleks", "Gunakan hasil Lizard untuk memilih fungsi dengan CCN di atas 15. Berkas ini hanya titik awal inspeksi; laporan agregat tidak menjamin fungsi kompleks berada di berkas pertama.", source), step("Lindungi perilaku dengan test", "Tambahkan kasus untuk cabang penting dan kegagalan sebelum refactor.", test_path), step("Refactor lalu ukur ulang", "Pisahkan tanggung jawab yang jelas, jalankan test sendiri, dan bandingkan CCN fungsi beserta NLOC. Jangan menurunkan angka dengan mengubah perilaku tanpa bukti.", source)]
        criteria = ["Perilaku sebelum dan sesudah refactor dijaga oleh pengujian.", "CCN fungsi target diukur ulang dan perubahan dijelaskan."]
    elif priority == "ci":
        title = "Otomatiskan pengujian yang sudah dapat dijalankan"
        steps = [step("Konfirmasi perintah test", "Jalankan runner yang sudah tersedia secara lokal dan catat runtime serta dependency yang benar-benar diperlukan.", "README.md"), step("Buat workflow CI", "Gunakan runtime sesuai manifes repo. Tambahkan checkout, instalasi dari lockfile bila ada, dan perintah test yang telah diverifikasi. Batasi permissions serta jangan menaruh secret inline.", ".github/workflows/ci.yml"), step("Verifikasi hasil workflow", "Jalankan workflow lewat mekanisme proyek dan baca lognya. Keberadaan YAML saja belum membuktikan CI sukses.")]
        criteria = ["Workflow menjalankan perintah test yang telah diverifikasi pengembang.", "Hasil eksekusi dicatat, dengan permissions minimum dan tanpa secret inline."]
    elif priority == "stack":
        skill = state.market.missing_market_skills[0] if state.market.missing_market_skills else "teknologi dari snapshot"
        title = f"Evaluasi relevansi {skill} pada satu alur nyata"
        steps = [step("Definisikan kebutuhan", f"Jelaskan masalah terukur yang mungkin diselesaikan {skill}. Ketidakcocokan snapshot bukan kewajiban menambah dependency.", source), step("Tulis keputusan desain", "Bandingkan pilihan paling sederhana, trade-off operasional, dan kondisi kapan prototipe diperlukan. Tuliskan keputusan menambah atau tidak menambah teknologi.", "docs/TECH_DECISION.md"), step("Uji prototipe bila relevan", "Jika keputusan mendukungnya, tentukan satu eksperimen terbatas dengan acceptance criteria, pengujian kegagalan, dan cara rollback. Tentukan path implementasi setelah meninjau arsitektur nyata.")]
        criteria = ["Keputusan teknologi mengacu kebutuhan nyata dan konteks snapshot.", "Prototipe opsional memiliki ukuran keberhasilan serta pengujian kegagalan."]
    else:
        title = "Perkuat dokumentasi batas desain"
        steps = [step("Tinjau satu alur utama", "Pilih perilaku penting dan dokumentasikan batas input serta kegagalannya.", source), step("Tambahkan kasus batas", "Periksa kasus gagal atau input batas yang belum tercakup dengan runner proyek.", test_path), step("Catat keputusan", "Dokumentasikan trade-off, prasyarat konfigurasi, dan cara menjalankan test yang telah diverifikasi.", "README.md")]
        criteria = ["Satu batas desain dan kasus kegagalan dijelaskan dengan bukti."]

    for item in steps:
        if item.path_status == "existing" and item.path not in existing:
            raise ValueError("Existing mission path was not found in the bounded inventory.")
        if item.path_status == "create" and item.path in existing:
            raise ValueError("New mission path already exists.")
    lines = ["# MISSION_CHALLENGE", "", f"Run ID: `{state.run_id}`", "", f"## {title}", "", f"Prioritas: **{priority}**", "", "Blueprint deterministik berdasarkan audit statis. Tidak ada kode, test, dependency, atau workflow target yang dijalankan oleh pipeline.", "", "## Langkah kerja", ""]
    for index, item in enumerate(steps, 1):
        path_label = f"`{item.path}` — {'sudah ada' if item.path_status == 'existing' else 'buat baru'}" if item.path else "Tidak menetapkan path"
        lines.extend([f"### {index}. {item.title}", "", path_label, "", item.instructions, ""])
    lines.extend(["## Kriteria penerimaan", "", *[f"- {value}" for value in criteria], "", "## Batas bukti", "", "- Path sudah ada diverifikasi pada inventori berkas yang dipindai; path buat baru adalah usulan.", "- Secret tidak disertakan. Riwayat Git belum dipindai; tidak ada jaminan repositori bebas credential.", "- Snapshot pasar terbatas dan dapat berupa data ilustratif.", "- Artefak ini ditulis ke direktori output; tidak ada penulisan ke repo target atau pembuatan PR.", ""])
    return MissionBlueprint(run_id=state.run_id, title=title, priority=priority, steps=steps, acceptance_criteria=criteria, markdown=redact_text("\n".join(lines)))
