# SYSTEM_DESIGN — DevRadar Office

Spesifikasi teknis sistem. Format data ada di `docs/DATA_CONTRACT.md`, aturan kerja untuk AI agent di `AGENTS.md`, cara menjalankan di `docs/INSTRUCTIONS.md`.

Tag status: `[IMPLEMENTED]` sudah ada, `[PLANNED]` belum dibuat.

## 1. Tujuan dan masalah

Developer sering tidak tahu apa yang sebenarnya terlihat dari repositori publiknya. Tiga masalah yang dijawab proyek ini:

1. **Kualitas kode tidak terukur.** Fungsi terlalu kompleks, tidak ada tes, tidak ada CI.
2. **Kebersihan repo.** File `.env`, kunci, atau token ikut ter-commit; `.gitignore` atau lisensi tidak ada.
3. **Jarak ke kebutuhan pasar.** Skill yang sering diminta lowongan (misalnya Redis, Docker) tidak terbukti di kode publik.

Keluaran akhir: satu berkas `MISSION_CHALLENGE.md` berisi langkah nyata untuk menutup celah terpenting, ditambah visualisasi kantor 3D yang memperlihatkan proses pemeriksaannya.

### Bukan tujuan (non-goals)

- Menilai atau melabeli level developer.
- Menjalankan, membangun, atau menguji kode repo yang dianalisis.
- Mengubah repo target (tidak ada commit, tidak ada PR).
- Memindai repo orang lain secara massal.
- Menjadi layanan multi-pengguna dengan akun dan database.

## 2. Prinsip rekayasa

1. **Empiris.** Semua pernyataan merujuk bukti terukur di state (lihat `evidence`).
2. **Zero code execution.** Hanya membaca file.
3. **Deterministik dulu.** Aturan menghitung temuan; LLM hanya merangkai bahasa.
4. **Terdegradasi dengan anggun.** Tanpa LLM, tanpa snapshot, atau saat satu agent gagal, pipeline tetap menghasilkan keluaran yang jujur.
5. **Terpisah total.** Backend menulis berkas; frontend hanya membaca berkas.
6. **Jujur soal batas.** Setiap hasil menyebut apa yang belum diperiksa.
7. **Murah.** Biaya nol, berjalan di laptop biasa, hosting statis.

## 3. Arsitektur

```mermaid
graph TD
    A[Input: owner/repo] --> B[1 Profiler]
    B -->|metrics, stack, tree| C[2 Security Sentry]
    C -->|security| D[3 Market Radar]
    D -->|market| E[4 Gap Analyst]
    E -->|synthesis| F[5 Mission Architect]
    F --> G[events.jsonl]
    F --> H[MISSION_CHALLENGE.md]
    G --> I[Frontend 3D: pemutar ulang]
    H --> I
```

| Lapisan | Teknologi | Tanggung jawab |
|---|---|---|
| Pengambilan repo | `git` (clone dangkal), GitHub REST API via `httpx` | Metadata dan salinan file untuk dibaca |
| Agent 1–3, 5 | Python murni (`lizard`, regex, pencocok snapshot, template) | Hitung dan tulis fakta |
| Agent 4 | Aturan + Gemini (opsional) via `google-genai` | Susun temuan, tentukan prioritas, rangkai kalimat |
| Kontrak | Pydantic v2 + JSON Schema | Validasi state dan event |
| Frontend | Vite, Three.js, GSAP, CSS2DRenderer | Memutar ulang event dalam kantor 3D |
| Hosting | GitHub Pages (GitHub Actions) | Menyajikan berkas statis |

### Orkestrasi

Pipeline berurutan, bukan paralel, sehingga tidak ada race condition. Yang perlu dijaga adalah kontrak data, bukan sinkronisasi.

```text
state = PipelineState(repo=..., run_id=...)
for agent in [profiler, security_sentry, market_radar, gap_analyst, mission_architect]:
    emit(WORKING)
    try:    state = agent.run(state, ctx)      # mengembalikan salinan baru
    except: emit(ERROR); if fatal: break
    emit(SUCCESS)
```

`ctx` membawa konteks runtime yang tidak diserialisasi (jalur clone sementara, klien HTTP, konfigurasi). Clone sementara selalu dihapus di akhir run, termasuk saat gagal.

## 4. Spesifikasi agent

### 4.1 Meja 1 — `profiler` (`STATIC_AUDIT`) [PLANNED]

**Tujuan:** mengukur fakta teknis repo tanpa menjalankan apa pun.

**Masukan:** `owner/repo`.

**Proses:**
1. Ambil metadata lewat API: repo publik, ukuran, cabang bawaan, fork/arsip. Tolak jika privat atau lebih dari batas ukuran (bawaan 100 MB; ubah di `config.py`).
2. Clone dangkal: `git clone --depth 200 --single-branch`, tanpa submodul, tanpa LFS (`GIT_LFS_SKIP_SMUDGE=1`), tanpa prompt (`GIT_TERMINAL_PROMPT=0`). Batas waktu 60 detik.
3. Bangun daftar file (`tree`, maksimal 2000 jalur). Abaikan symlink, `.git`, `node_modules`, `vendor`, `dist`, `build`, file minified/generated, dan file di atas 1 MB.
4. Jalankan `lizard` pada file sumber yang tersisa (batas waktu 60 detik).
5. Deteksi tes (`tests/`, `test/`, `*_test.go`, `test_*.py`, `*.spec.*`) dan CI (`.github/workflows/*`, `.gitlab-ci.yml`, dan sejenisnya).
6. Analisis pesan commit (rasio format Conventional Commits, tanggal commit terakhir).
7. Deteksi `stack` dari manifes: `requirements.txt`, `pyproject.toml`, `package.json`, `go.mod`, `Cargo.toml`, `pom.xml`, `Dockerfile`, `docker-compose.yml`. Normalisasi nama lewat `data/taxonomy.json`.

**Keluaran state:** `metrics`, `stack`, `tree`.

**Catatan penting:**
- Laporkan distribusi, bukan hanya rata-rata: `avg_ccn`, `p90_ccn`, `max_ccn`, `functions_over_ccn_15`, plus `nloc` dan `function_count` sebagai konteks. Rata-rata rendah pada repo kecil menyesatkan.
- Tes dan CI hanya dideteksi keberadaannya, bukan dijalankan.

**Galat:** `REPO_NOT_FOUND`, `REPO_NOT_PUBLIC`, `REPO_TOO_LARGE`, `CLONE_TIMEOUT`, `RATE_LIMITED` (semuanya fatal).

### 4.2 Meja 2 — `security_sentry` (`SECRET_SCAN`) [PLANNED]

**Tujuan:** menemukan kebocoran kredensial dan kebersihan dasar repo.

**Masukan:** salinan file hasil Meja 1.

**Pemeriksaan:**
1. **Nama file sensitif:** `.env`, `.env.*` (kecuali `.env.example` dan `.env.sample`), `id_rsa`, `id_ed25519`, `*.pem`, `*.p12`, `*.pfx`, `credentials.json`, `serviceAccountKey.json`, `*.keystore`.
2. **Pola isi** (regex statis, tipe yang dilaporkan di `findings[].type`):

| `type` | Ciri |
|---|---|
| `github_token` | Prefiks `ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_`, `github_pat_` |
| `aws_access_key` | `AKIA` atau `ASIA` diikuti 16 karakter huruf besar/angka |
| `google_api_key` | `AIza` diikuti 35 karakter |
| `slack_token` | `xoxb-`, `xoxp-`, `xoxa-`, `xoxs-` |
| `private_key_block` | Baris `-----BEGIN ... PRIVATE KEY-----` |
| `generic_api_key` | Variabel bernama `*_API_KEY`, `*_SECRET`, `*_TOKEN`, `PASSWORD` yang diisi string panjang berentropi tinggi |
| `llm_api_key` | Prefiks umum kunci penyedia LLM (misalnya `sk-`) dengan panjang wajar |

3. **Kebersihan:** `.gitignore` ada dan mencakup `.env`; `LICENSE` ada (tebak jenis SPDX sederhana dari teks).

**Aturan pemindaian:** lewati file biner, file di atas 1 MB, dan berkas kunci dependensi. Abaikan nilai placeholder (`your_api_key_here`, `changeme`, `example`, `xxxx`, `<...>`) dan berkas `.env.example`.

**Penyamaran (wajib):** `masked` = prefiks maksimal 4 karakter + `****`. Jangan simpan panjang, akhiran, atau konteks baris. Nilai asli tidak boleh keluar dari fungsi pemindai.

**Tingkat risiko (`risk_level`):**

| Tingkat | Kondisi |
|---|---|
| `HIGH` | Ada `private_key_block`, atau token berpola penyedia yang dikenal |
| `MEDIUM` | `.env` atau berkas kunci ter-commit tanpa pola yang cocok, atau `.gitignore` tidak mencakup `.env` |
| `LOW` | Tidak ada `LICENSE`, atau temuan `generic_api_key` berkeyakinan rendah |
| `NONE` | Tidak ada temuan pada file saat ini |

**Batas yang wajib diakui di pesan:** riwayat git belum dipindai (`history_scanned = false`). Secret yang pernah di-commit lalu dihapus tetap ada di riwayat; jika ditemukan, saran yang benar adalah **memutar ulang (rotate) kunci**, bukan sekadar menghapus file. Pemindaian riwayat ditunda ke fase lanjut dengan alat yang sudah ada (misalnya gitleaks), bukan regex buatan sendiri.

**Keluaran state:** `security`.

### 4.3 Meja 3 — `market_radar` (`MARKET_MATCH`) [PLANNED]

**Tujuan:** menunjukkan skill yang sering diminta lowongan tetapi tidak terbukti di repo.

**Masukan:** `stack`, `tree`, dan snapshot lokal `data/snapshots/hn_remote_jobs.json`.

**Snapshot:**
- Dikurasi manual atau semi-manual dari thread "Who is hiring" Hacker News; tidak ada scraping saat runtime.
- Menyimpan hanya hasil ekstraksi per lowongan: `id`, `source_url`, `skills` (hasil pencocokan taksonomi). **Tidak menyimpan teks lowongan penuh.**
- Metadata wajib: `snapshot_date`, `source`, `job_count`. Tanggal snapshot selalu ditampilkan di UI.

**Proses:**
1. Tentukan `cohort` dari bahasa utama repo (misalnya `backend-python`, `backend-go`, `frontend-js`) dan filter lowongan yang relevan.
2. Hitung `demand_pct` tiap skill = lowongan yang menyebutnya ÷ jumlah lowongan cohort.
3. `matched_skills` = skill permintaan tinggi yang terbukti di repo (ada di `stack` atau jalur file).
4. `market_gaps` = skill dengan `demand_pct >= 25` yang tidak ditemukan di `stack`, di `tree`, maupun di manifes dependensi. Urutkan menurun menurut `demand_pct`, maksimal 5.

**Catatan jujur:** data HN condong ke stack tertentu dan perusahaan startup. Jangan menyebutnya "pasar global" atau "Tier-1"; sebut "snapshot lowongan Hacker News".

**Keluaran state:** `market`.

### 4.4 Meja 4 — `gap_analyst` (`SYNTHESIS`) [PLANNED]

**Tujuan:** menyusun daftar kekuatan dan celah, menentukan prioritas, dan menuliskannya dalam bahasa yang jelas.

**Dua tahap:**
1. **Mesin aturan (selalu jalan).** Mengubah state menjadi daftar `strengths` dan `gaps`, masing-masing dengan `id`, `priority`, `text`, dan `evidence` (jalur kunci state). Contoh aturan:

| Kondisi | Hasil |
|---|---|
| `security.findings` tidak kosong | gap `secret_exposure` (priority 0) |
| `security.gitignore_covers_env = false` | gap `gitignore_missing` (priority 0 bila ada `.env` ter-commit, selain itu 5) |
| `has_tests = false` | gap `no_tests` (priority 1) |
| `has_ci = false` | gap `no_ci` (priority 2) |
| `market_gaps` tidak kosong | gap `market_<skill>` (priority 3) |
| `functions_over_ccn_15 > 0` | gap `complex_functions` (priority 4) |
| `p90_ccn <= 10` | strength `complexity_low` |
| `has_ci = true` | strength `ci_present` |

2. **Perangkai bahasa (opsional, Gemini).** Diberi hanya daftar aturan di atas dalam bentuk JSON, lalu mengembalikan `summary` dan `priority_gap_id` yang dipilih dari daftar itu. Output divalidasi skema Pydantic. Jika kunci kosong, kuota habis, jawaban tidak valid, atau `priority_gap_id` bukan anggota daftar: pakai ringkasan template (`synthesis.source = "rules"`).

**Kebijakan LLM:**
- Model dan kunci dari `backend/.env`. Nama model tidak ditulis keras di kode.
- Suhu rendah, keluaran JSON terstruktur, satu percobaan ulang.
- Tidak mengirim isi kode, hanya angka dan temuan terstruktur (tanpa nilai secret).
- Sebelum mengandalkan paket gratis, periksa batas dan ketentuan data penggunaan terbaru di dokumentasi penyedia.

**Keluaran state:** `synthesis`.

### 4.5 Meja 5 — `mission_architect` (`MISSION_BUILD`) [PLANNED]

**Tujuan:** mengubah celah prioritas menjadi panduan kerja yang bisa langsung dikerjakan.

**Prinsip:** konten langkah berasal dari **pustaka template deterministik**, bukan karangan bebas.

| `gap_id` | Template misi |
|---|---|
| `secret_exposure` | Putar ulang kunci, hapus file dari pelacakan, tambah `.gitignore`, opsional bersihkan riwayat |
| `gitignore_missing` | Buat `.gitignore` sesuai bahasa, pastikan `.env` tercakup |
| `no_tests` | Tambah kerangka tes dan satu tes pertama |
| `no_ci` | Tambah alur kerja GitHub Actions dasar |
| `market_docker` | Tambah `Dockerfile` dan `.dockerignore` |
| `market_redis` | Tambah lapisan cache (modul, konfigurasi, satu tes) |
| `complex_functions` | Pecah fungsi dengan CCN tertinggi, tambah tes pembatas |

**Proses:**
1. Ambil `synthesis.priority_gap_id` sebagai misi utama dan maksimal dua gap berikutnya sebagai misi tambahan.
2. Isi template dengan fakta dari `tree` dan `stack` (nama modul, folder tes yang ada, bahasa).
3. Validasi: setiap jalur yang disebut sebagai "ubah" harus ada di `tree` (label `[ada]`), selain itu masuk label `[baru]`.
4. Tulis `MISSION_CHALLENGE.md` ke `backend/output/<owner>__<repo>/` (struktur di `docs/DATA_CONTRACT.md`, bagian 9).

**Batas:** tidak menulis ke repo target, tidak membuat PR, tidak memakai token tulis. Pengguna menyalin atau mengunduh sendiri lewat UI.

**Keluaran state:** `mission`.

## 5. Keamanan dan privasi

| Risiko | Penanggulangan |
|---|---|
| Kode jahat di repo yang dianalisis | Tidak pernah dieksekusi; clone tanpa submodul/LFS; batas ukuran dan waktu; abaikan symlink |
| Secret bocor lewat keluaran kita | Penyamaran wajib; tes otomatis memindai `events.jsonl`, `state.json`, dan `MISSION_CHALLENGE.md` terhadap pola secret |
| Kunci API ter-commit | `backend/.env` ada di `.gitignore`; hanya `.env.example` yang dilacak; jalankan Sentry pada repo DevRadar sendiri sebelum push |
| Penyalahgunaan sebagai alat pemindai massal | Hanya repo milik pengguna atau repo demo; tanpa antrean, tanpa pemindaian berulang otomatis |
| Data pribadi dikirim ke LLM | Hanya metrik dan temuan terstruktur yang dikirim |
| Frontend publik membaca data sensitif | Hanya `public/` yang dipublikasikan; `backend/output/` tidak |
| Klaim keamanan berlebihan | Aturan "tanpa kata aman"; selalu sebut `history_scanned = false` |

## 6. Frontend 3D

### 6.1 Yang sudah ada [IMPLEMENTED]

- `src/scene.js`: ruangan 24 x 16 satuan, ubin porselen dengan pantulan lingkungan, dinding belakang dengan jendela kota dan papan DevRadar, dinding kaca kiri, rak server, area santai, pencahayaan dan bayangan, tema gelap (bawaan) dan terang, kamera orbit bebas (tidak bisa dari bawah lantai), geser terbatas.
- `src/desks.js`: `DESK_CONFIG`, boneka (bukan robot) dengan kepala bulat, tangan dua ruas, aksesori, animasi mengetik, napas, kedip, lompat dan lambai saat sukses, geleng saat gagal; layar dua sisi; cincin status di lantai; label CSS2D dengan gelembung.
- Antarmuka publik yang harus dipertahankan: `createScene(container)` mengembalikan `{ scene, camera, renderer, labelRenderer, controls, update, setQuality, resetView, focusDesk, dispose }`; `buildDesks(scene)` mengembalikan registri per `desk_id` berisi `{ group, bubbleDiv, targetX, targetZ, position, setStatus, update }`.

### 6.2 Yang harus diubah ke 5 meja [PLANNED]

Saat ini ada 3 meja dengan nama lama ("Market Hunter" di meja 2 dan "Gap Analyst" di meja 3). Penyesuaian:

1. Ganti `DESK_CONFIG` menjadi lima entri sesuai kamus di `AGENTS.md`. Penempatan zig-zag yang disarankan: `x = [-9.2, -4.6, 0, 4.6, 9.2]`, `z = [-1.7, 0.3, -1.7, 0.3, -1.7]`.
2. Buat karakter dan aksesori yang berbeda untuk meja 2 (Sentry, misalnya topi/lencana keamanan) dan meja 5 (Architect, misalnya gulungan cetak biru).
3. Perbarui tekstur layar tiap meja (`screenTexture`): Sentry menampilkan daftar pemeriksaan, Architect menampilkan kerangka dokumen.
4. Sesuaikan `PAN_LIMIT` dan jangkauan kamera di `scene.js` bila meja terluar terpotong.
5. Perbarui `src/main.js`: grid kartu agent dari 3 menjadi 5 kolom/baris, pemetaan `agent_id` ke `desk_id`, dan pemutar event sesuai `docs/DATA_CONTRACT.md` bagian 6.
6. Papan dinding menampilkan ringkasan `synthesis.summary` dan tombol unduh `MISSION_CHALLENGE.md`.

### 6.3 Perilaku animasi per status

| Status | Boneka | Cincin lantai | Layar | Label |
|---|---|---|---|---|
| `IDLE` | Menoleh santai, bernapas | Redup | Statis | "Siap" |
| `WORKING` | Menoleh ke layar, mengetik | Berdenyut warna meja | Garis pindai bergerak | "Bekerja", tepi menyala |
| `SUCCESS` | Melompat kecil, melambai | Hijau stabil | Statis | "Selesai" |
| `ERROR` | Menggeleng | Merah | Statis | "Gagal" |

Preferensi `prefers-reduced-motion` mematikan gerak dekoratif.

### 6.4 Tema

Gelap bawaan saat pertama dibuka (palet bergaya GitHub), tombol di pojok adegan 3D beralih ke terang, pilihan disimpan di `localStorage` (`devradar-theme`). Atribut `data-theme` pada `<html>` dipantau oleh adegan 3D dan CSS.

## 7. Strategi pengujian [PLANNED]

| Tes | Tujuan |
|---|---|
| Unit Profiler | Metrik benar pada fixture kecil dengan nilai yang diketahui |
| Unit Sentry | Mendeteksi setiap `type`; mengabaikan placeholder; **tidak pernah mengeluarkan nilai asli** |
| Unit Market Radar | `demand_pct` dan `market_gaps` benar untuk snapshot mini |
| Unit Gap Analyst | Aturan menghasilkan gap dan prioritas yang benar; `priority_gap_id` selalu anggota daftar; fallback jalan tanpa kunci |
| Unit Mission Architect | Semua jalur berlabel `[ada]` benar-benar ada di `tree` |
| Kontrak | Setiap event lolos JSON Schema; `seq` tanpa celah; pasangan `agent_id` dan `desk_id` benar |
| Kebocoran | Pindai semua berkas keluaran terhadap pola secret; harus nol temuan |
| Integrasi | Run penuh pada tiga fixture: `clean_repo`, `leaky_repo` (secret palsu), `no_gitignore_repo` |
| Frontend | Memutar run contoh tanpa galat konsol; tangani `ERROR` dan baris tidak valid |

Fixture `leaky_repo` hanya berisi secret **palsu** berpola valid, dibuat saat tes berjalan dan tidak dikomit sebagai nilai utuh (hindari pemicu pemindai secret milik GitHub).

## 8. Pencatatan dan observasi

- Backend memakai `logging` dengan level `INFO` bawaan; tidak mencatat nilai secret dan tidak mencatat isi kode.
- Setiap run menyimpan `state.json` (tanpa secret) di `backend/output/` untuk debugging.
- Durasi tiap agent dicatat di `duration_ms` pada event.

## 9. Batasan dan risiko

- Regex hanya menemukan pola yang dikenal; hasil "tidak ada temuan" bukan jaminan.
- Metrik statis tidak menangkap kualitas desain, performa, atau perilaku saat dijalankan.
- Snapshot lowongan bisa usang dan bias; tanggalnya selalu ditampilkan.
- Kuota gratis LLM bisa berubah; fallback aturan wajib tetap berfungsi.
- Satu repo per run; tidak ada penjadwalan.

## 10. Peta jalan

| Fase | Isi | Status |
|---|---|---|
| 0 | Adegan 3D, boneka, tema | [IMPLEMENTED] |
| 1 | Kontrak data, `state.py`, `events.py`, validasi | [PLANNED] |
| 2 | Profiler dan Security Sentry + tes | [PLANNED] |
| 3 | Market Radar dengan snapshot dan taksonomi | [PLANNED] |
| 4 | Gap Analyst (aturan, lalu Gemini) | [PLANNED] |
| 5 | Mission Architect dan pustaka template | [PLANNED] |
| 6 | Frontend 5 meja dan pemutar event | [PLANNED] |
| 7 | Deploy GitHub Actions, 3 repo demo, README final | [PLANNED] |
| 8 | Lanjutan: pemindaian riwayat dengan alat eksternal, mode live via WebSocket | ide |