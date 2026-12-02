# DATA_CONTRACT — DevRadar Office

Sumber kebenaran untuk format data antara backend (Python) dan frontend (Three.js). Jika kode dan dokumen ini berbeda, perbarui salah satunya dalam commit yang sama.

- **Versi kontrak:** `schema_version = "2.0"`
- **Format:** `events.jsonl` (satu objek JSON per baris, UTF-8, LF) dan `PipelineState` (satu objek JSON).

## 1. Enum tetap

| Enum | Nilai |
|---|---|
| `agent_id` | `profiler`, `security_sentry`, `market_radar`, `gap_analyst`, `mission_architect` |
| `desk_id` | 1, 2, 3, 4, 5 (urut sama dengan `agent_id` di atas) |
| `stage` | `STATIC_AUDIT`, `SECRET_SCAN`, `MARKET_MATCH`, `SYNTHESIS`, `MISSION_BUILD` |
| `status` | `IDLE`, `WORKING`, `SUCCESS`, `ERROR` |
| `risk_level` | `NONE`, `LOW`, `MEDIUM`, `HIGH` |
| `error_code` | `REPO_NOT_FOUND`, `REPO_NOT_PUBLIC`, `REPO_TOO_LARGE`, `CLONE_TIMEOUT`, `RATE_LIMITED`, `LLM_UNAVAILABLE`, `SCHEMA_INVALID`, `INTERNAL` |

Catatan: `desk_id` hanya untuk posisi 3D. Kunci identitas adalah `agent_id`.

## 2. Event

Satu event = satu perubahan status satu agent. Setiap agent mengirim minimal dua event per run: `WORKING` lalu `SUCCESS` atau `ERROR`.

| Field | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `schema_version` | string | ya | Selalu `"2.0"` |
| `run_id` | string | ya | Unik per run, contoh `run-20261202-001` |
| `repo` | string | ya | `owner/name` |
| `seq` | integer | ya | Nomor urut mulai dari 1, tanpa celah. Frontend memutar berdasarkan `seq` |
| `event_id` | string | ya | `evt-` + `seq` dua digit atau lebih |
| `ts` | integer | ya | Unix time (detik) |
| `duration_ms` | integer atau null | ya | Lama kerja nyata untuk event `SUCCESS` dan `ERROR`; `null` untuk `WORKING` |
| `agent_id` | enum | ya | Lihat bagian 1 |
| `desk_id` | integer | ya | Lihat bagian 1 |
| `stage` | enum | ya | Lihat bagian 1 |
| `status` | enum | ya | Lihat bagian 1 |
| `bubble_text` | string | ya | Teks di gelembung 3D. Aturan di bagian 4 |
| `payload` | object | ya | Data terstruktur khusus agent. Kosong `{}` untuk `WORKING` |
| `error` | object atau null | ya | `null` kecuali `status = ERROR` atau hasil terdegradasi (bagian 5) |

Objek `error`: `{ "code": "<error_code>", "message": "<kalimat Indonesia>", "fatal": true|false }`.

### JSON Schema (draft 2020-12)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "DevRadarEvent",
  "type": "object",
  "additionalProperties": false,
  "required": ["schema_version", "run_id", "repo", "seq", "event_id", "ts", "duration_ms", "agent_id", "desk_id", "stage", "status", "bubble_text", "payload", "error"],
  "properties": {
    "schema_version": { "const": "2.0" },
    "run_id": { "type": "string", "minLength": 3 },
    "repo": { "type": "string", "pattern": "^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$" },
    "seq": { "type": "integer", "minimum": 1 },
    "event_id": { "type": "string" },
    "ts": { "type": "integer", "minimum": 0 },
    "duration_ms": { "type": ["integer", "null"], "minimum": 0 },
    "agent_id": { "enum": ["profiler", "security_sentry", "market_radar", "gap_analyst", "mission_architect"] },
    "desk_id": { "type": "integer", "minimum": 1, "maximum": 5 },
    "stage": { "enum": ["STATIC_AUDIT", "SECRET_SCAN", "MARKET_MATCH", "SYNTHESIS", "MISSION_BUILD"] },
    "status": { "enum": ["IDLE", "WORKING", "SUCCESS", "ERROR"] },
    "bubble_text": { "type": "string", "maxLength": 90 },
    "payload": { "type": "object" },
    "error": {
      "type": ["object", "null"],
      "required": ["code", "message", "fatal"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "fatal": { "type": "boolean" }
      }
    }
  }
}
```

### Aturan pasangan agent dan desk

`profiler`=1, `security_sentry`=2, `market_radar`=3, `gap_analyst`=4, `mission_architect`=5. Validator wajib menolak pasangan yang tidak cocok.

## 3. PipelineState

State diestafetkan antar agent. Setiap agent **hanya menulis kunci miliknya** dan tidak mengubah kunci lain. Model Pydantic dibuat tidak berubah (`frozen`); agent mengembalikan salinan baru lewat `model_copy(update=...)`.

### Kepemilikan kunci

| Kunci | Ditulis oleh | Dibaca oleh |
|---|---|---|
| `schema_version`, `run_id`, `repo`, `started_at` | pipeline | semua |
| `metrics` | `profiler` | `gap_analyst`, `mission_architect` |
| `stack` | `profiler` | `market_radar`, `gap_analyst` |
| `tree` | `profiler` | `security_sentry`, `mission_architect` |
| `security` | `security_sentry` | `gap_analyst`, `mission_architect` |
| `market` | `market_radar` | `gap_analyst`, `mission_architect` |
| `synthesis` | `gap_analyst` | `mission_architect` |
| `mission` | `mission_architect` | pipeline |
| `errors` | pipeline | semua |

Konteks runtime internal (misalnya jalur folder clone sementara) tidak termasuk state dan tidak pernah diserialisasi ke berkas.

### Bentuk state lengkap (contoh)

```json
{
  "schema_version": "2.0",
  "run_id": "run-20261202-001",
  "repo": "owner/name",
  "started_at": 1796169601,
  "metrics": {
    "commits_analyzed": 187,
    "conventional_commit_ratio": 0.62,
    "last_commit_date": "2026-11-20",
    "languages": { "Python": 41, "JavaScript": 6 },
    "nloc": 14210,
    "function_count": 612,
    "avg_ccn": 3.8,
    "p90_ccn": 7,
    "max_ccn": 24,
    "functions_over_ccn_15": 3,
    "has_tests": true,
    "test_paths_sample": ["tests/test_api.py"],
    "has_ci": true,
    "ci_files": [".github/workflows/ci.yml"]
  },
  "stack": ["python", "fastapi", "postgresql"],
  "tree": ["README.md", "app/main.py", "tests/test_api.py"],
  "security": {
    "status": "completed",
    "risk_level": "HIGH",
    "files_scanned": 94,
    "findings": [
      { "type": "github_token", "file": ".env", "line": 3, "masked": "ghp_****" }
    ],
    "has_gitignore": false,
    "gitignore_covers_env": false,
    "license": "MIT",
    "history_scanned": false
  },
  "market": {
    "snapshot_date": "2026-11-15",
    "source": "hn_who_is_hiring",
    "job_count": 84,
    "cohort": "backend-python",
    "matched_skills": ["python", "postgresql"],
    "market_gaps": [
      { "skill": "redis", "demand_pct": 52, "found_in_repo": false },
      { "skill": "docker", "demand_pct": 71, "found_in_repo": false }
    ]
  },
  "synthesis": {
    "source": "llm",
    "model": "gemini-2.5-flash",
    "strengths": [
      { "id": "complexity_low", "text": "Kompleksitas fungsi rendah (CCN p90 = 7).", "evidence": ["metrics.p90_ccn"] }
    ],
    "gaps": [
      { "id": "secret_exposure", "priority": 0, "text": "Ditemukan token GitHub di .env baris 3.", "evidence": ["security.findings[0]"] },
      { "id": "market_docker", "priority": 3, "text": "Docker tidak ditemukan di repo; muncul di 71% lowongan snapshot.", "evidence": ["market.market_gaps[1]"] }
    ],
    "priority_gap_id": "secret_exposure",
    "summary": "Perbaiki kebocoran token lebih dulu, lalu tambahkan Dockerfile."
  },
  "mission": {
    "file": "backend/output/owner__name/MISSION_CHALLENGE.md",
    "primary_gap_id": "secret_exposure",
    "step_count": 5,
    "files_to_create": [".gitignore"],
    "files_to_modify": [],
    "secondary_gap_ids": ["market_docker"]
  },
  "errors": []
}
```

### Aturan isi state

- `security.findings[].masked` berisi prefiks maksimal 4 karakter + `****`. Nilai asli tidak boleh ada di mana pun.
- `security.history_scanned` bernilai `false` pada MVP. Pesan pengguna tidak boleh menyiratkan riwayat sudah bersih.
- `synthesis.gaps[].priority` angka kecil = lebih penting. Urutan dasar: kebocoran secret (0), tes (1), CI (2), celah pasar (3), kompleksitas (4), kebersihan repo (5).
- `synthesis.priority_gap_id` harus salah satu `id` di `synthesis.gaps`. Pydantic menolak nilai lain.
- Setiap `evidence` menunjuk jalur kunci di state yang benar-benar ada.
- `mission.files_to_modify` hanya boleh berisi jalur yang ada di `tree`. Jalur baru masuk `files_to_create`.
- `errors` berisi objek yang sama dengan `error` pada event.

## 4. Aturan `bubble_text`

- Maksimal 90 karakter, satu kalimat atau frasa dipisah ` | `, bahasa Indonesia.
- Tidak berisi nilai secret, token, atau potongan kode.
- Tidak berisi kata "aman" sebagai kesimpulan, dan tidak memberi label level (Junior/Mid/Senior).
- Jelaskan apa yang diperiksa dan, bila relevan, apa yang belum.

Contoh per agent:

| Agent | Status | Contoh |
|---|---|---|
| `profiler` | WORKING | `Membedah repo dengan clone dangkal dan Lizard...` |
| `profiler` | SUCCESS | `CCN p90: 7 | CI terdeteksi | Folder tes terdeteksi` |
| `security_sentry` | WORKING | `Memindai pola secret di file saat ini...` |
| `security_sentry` | SUCCESS (bersih) | `Tidak ada pola secret dikenal | .gitignore ada | Riwayat belum dipindai` |
| `security_sentry` | SUCCESS (temuan) | `1 temuan: token GitHub di .env:3 | Putar ulang kunci` |
| `market_radar` | SUCCESS | `Docker muncul di 71% dari 84 lowongan, belum ada di repo` |
| `gap_analyst` | SUCCESS | `Prioritas: bersihkan secret, lalu tambah Dockerfile` |
| `mission_architect` | SUCCESS | `MISSION_CHALLENGE.md siap dengan 5 langkah` |

## 5. Hasil terdegradasi dan error

| Situasi | Status event | `error.fatal` | Perilaku pipeline |
|---|---|---|---|
| Repo tidak ada, privat, atau terlalu besar | `ERROR` pada `profiler` | true | Hentikan run. Agent berikutnya tidak dijalankan |
| Clone melewati batas waktu | `ERROR` pada `profiler` | true | Hentikan run |
| Rate limit GitHub | `ERROR` pada `profiler` | true | Hentikan run, sarankan token GitHub |
| `security_sentry` gagal | `ERROR` | false | Lanjut. `security.status = "unknown"`; `gap_analyst` menandai celah keamanan sebagai "belum bisa diperiksa" |
| `market_radar` gagal atau snapshot hilang | `ERROR` | false | Lanjut tanpa celah pasar |
| Gemini tidak tersedia atau kuota habis | `SUCCESS` pada `gap_analyst` | false | Pakai ringkasan template. `synthesis.source = "rules"` dan `error.code = "LLM_UNAVAILABLE"` |
| Output LLM gagal validasi | `SUCCESS` pada `gap_analyst` | false | Ulang satu kali, lalu pakai template |
| `mission_architect` gagal validasi jalur | `ERROR` | false | Tulis misi minimal tanpa langkah yang menyebut jalur berkas |

Frontend menampilkan `ERROR` dengan `setStatus('ERROR')`. Event `SUCCESS` yang membawa `error` non-null ditampilkan sukses dengan catatan kecil di panel.

## 6. Kontrak frontend (pemutar)

1. Ambil `events.jsonl` (default `/events.jsonl`, atau `/demo/<owner>__<repo>/events.jsonl` dari menu repo).
2. Validasi tiap baris. Tolak jika `schema_version` mayor-nya tidak dikenal, dan tampilkan pesan yang jelas.
3. Urutkan berdasarkan `seq`, lalu putar satu per satu.
4. Untuk tiap event: `registry[desk_id].setStatus(status)`, isi `registry[desk_id].bubbleDiv.textContent = bubble_text` lalu tampilkan (hapus atribut `hidden`), panggil `scene.focusDesk(desk_id)`, dan perbarui panel UI dari `payload`.
5. Jeda replay: `WORKING` = 700 ms; `SUCCESS` dan `ERROR` = `clamp(duration_ms, 900, 2600)` ms; dibagi kecepatan pemutaran (1x, 2x, dan seterusnya). Jangan memakai selisih `ts` asli karena run nyata hanya beberapa detik.
6. Frontend tidak boleh menebak data yang tidak ada di event. Kolom yang hilang ditampilkan sebagai strip "belum tersedia".

## 7. Contoh run (`events.jsonl`)

Setiap baris adalah satu objek JSON. Dipecah dengan baris kosong di sini hanya supaya terbaca; berkas asli tanpa baris kosong.

```jsonl
{"schema_version":"2.0","run_id":"run-20261202-001","repo":"owner/name","seq":1,"event_id":"evt-01","ts":1796169601,"duration_ms":null,"agent_id":"profiler","desk_id":1,"stage":"STATIC_AUDIT","status":"WORKING","bubble_text":"Membedah repo dengan clone dangkal dan Lizard...","payload":{},"error":null}
{"schema_version":"2.0","run_id":"run-20261202-001","repo":"owner/name","seq":2,"event_id":"evt-02","ts":1796169605,"duration_ms":3920,"agent_id":"profiler","desk_id":1,"stage":"STATIC_AUDIT","status":"SUCCESS","bubble_text":"CCN p90: 7 | CI terdeteksi | Folder tes terdeteksi","payload":{"nloc":14210,"p90_ccn":7,"has_ci":true,"has_tests":true,"stack":["python","fastapi","postgresql"]},"error":null}
{"schema_version":"2.0","run_id":"run-20261202-001","repo":"owner/name","seq":3,"event_id":"evt-03","ts":1796169605,"duration_ms":null,"agent_id":"security_sentry","desk_id":2,"stage":"SECRET_SCAN","status":"WORKING","bubble_text":"Memindai pola secret di file saat ini...","payload":{},"error":null}
{"schema_version":"2.0","run_id":"run-20261202-001","repo":"owner/name","seq":4,"event_id":"evt-04","ts":1796169606,"duration_ms":410,"agent_id":"security_sentry","desk_id":2,"stage":"SECRET_SCAN","status":"SUCCESS","bubble_text":"1 temuan: token GitHub di .env:3 | Putar ulang kunci","payload":{"risk_level":"HIGH","finding_count":1,"has_gitignore":false,"license":"MIT","history_scanned":false},"error":null}
```

## 8. Versi skema

- Perubahan yang menambah field opsional: naikkan minor (`2.1`). Frontend lama tetap bisa memutar.
- Perubahan yang mengubah arti, nama, atau enum yang sudah ada: naikkan mayor (`3.0`) dan perbarui frontend dalam commit yang sama.
- Pipeline menolak menulis event yang gagal validasi JSON Schema di atas (`SCHEMA_INVALID`).

## 9. Berkas keluaran

| Berkas | Lokasi | Publik? | Keterangan |
|---|---|---|---|
| `events.jsonl` run terbaru | `public/events.jsonl` | ya | Diputar frontend. Tidak boleh berisi secret |
| Run demo | `public/demo/<owner>__<repo>/events.jsonl` | ya | Daftar di `public/demo/index.json` |
| `MISSION_CHALLENGE.md` | `backend/output/<owner>__<repo>/` | tidak | Diunduh pengguna lewat tombol di UI (salin ke `public/demo/...` hanya untuk repo demo) |
| State penuh | `backend/output/<owner>__<repo>/state.json` | tidak | Untuk debugging |

### Struktur `MISSION_CHALLENGE.md`

1. Judul, repo, `run_id`, tanggal snapshot pasar.
2. **Ringkasan bukti**: daftar temuan dengan rujukan ke kunci state (tanpa nilai secret).
3. **Misi utama**: tujuan, alasan (bukti), prasyarat, langkah bernomor (tiap langkah menyebut jalur berkas dengan label `[ada]` atau `[baru]`, dan contoh kode pendek bila perlu), cara verifikasi, perkiraan waktu.
4. **Misi tambahan** (maksimal 2) dalam format lebih ringkas.
5. **Batas analisis**: yang tidak diperiksa (riwayat git, kode privat, perilaku saat dijalankan).