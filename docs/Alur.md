# AGENTS.md — DevRadar Office

Panduan untuk AI coding agent (Claude Code, Codex, Cursor, Copilot, dan sejenisnya) serta kontributor manusia.
**Baca file ini sebelum mengubah apa pun.** Rincian lengkap ada di `docs/`. Jika file ini bertentangan dengan kode, laporkan pertentangannya, jangan menebak.

## 1. Ringkasan proyek

- **Nama proyek:** DevRadar Office (folder: `DevRadar`). Nama lain seperti "GitGuild" tidak dipakai.
- **Apa ini:** kantor 3D (Three.js) tempat lima "karyawan" boneka memeriksa satu repositori GitHub publik secara statis, lalu menyusun satu misi perbaikan nyata.
- **Dua lapisan yang terpisah total:**
  1. **Backend (Python)** menjalankan pipeline 5 agent dan menulis `events.jsonl` serta `MISSION_CHALLENGE.md`.
  2. **Frontend (Vite + Three.js)** hanya memutar ulang `events.jsonl`. Frontend tidak memanggil API apa pun selain mengambil berkas statis.
- **Hosting:** GitHub Pages (statis, tanpa server). Karena itu semua data yang ada di `public/` bersifat publik.

## 2. Status implementasi

Tag: `[IMPLEMENTED]` sudah ada dan dipakai, `[PLANNED]` belum ada, `[VERIFY]` ada tetapi harus dicek terhadap kontrak data sebelum diubah.

| Komponen | Lokasi | Status |
|---|---|---|
| Ruangan 3D, lantai, kamera orbit, tema gelap/terang | `src/scene.js` | [IMPLEMENTED] |
| Boneka, meja, layar dua sisi, animasi status | `src/desks.js` | [IMPLEMENTED] (baru 3 meja) |
| Tema UI dan animasi CSS | `src/theme.css`, `src/style.css` | [IMPLEMENTED] |
| Dashboard dan pemutar event | `index.html`, `src/main.js` | [VERIFY] harus mengikuti `docs/DATA_CONTRACT.md` (schema 2.0, 5 agent) |
| Backend pipeline 5 agent | `backend/` | [PLANNED] periksa isi folder dulu, jangan menimpa draf yang ada |
| Snapshot lowongan dan taksonomi skill | `backend/data/` | [PLANNED] |
| Tes otomatis dan repo uji | `backend/tests/` | [PLANNED] |
| Deploy GitHub Actions | `.github/workflows/deploy.yml` | [PLANNED] |

## 3. Kamus istilah (kunci tetap, jangan diganti tanpa memperbarui semua docs)

| `desk_id` | `agent_id` | `stage` | Nama tampilan | Warna meja |
|---|---|---|---|---|
| 1 | `profiler` | `STATIC_AUDIT` | Profiler | biru `#4493f8` |
| 2 | `security_sentry` | `SECRET_SCAN` | Security Sentry | merah `#f85149` |
| 3 | `market_radar` | `MARKET_MATCH` | Market Radar | kuning `#d29922` |
| 4 | `gap_analyst` | `SYNTHESIS` | Gap Analyst | hijau `#3fb950` |
| 5 | `mission_architect` | `MISSION_BUILD` | Mission Architect | ungu `#a371f7` |

- `agent_id` adalah kunci identitas. `desk_id` hanya posisi di 3D. Jangan pernah memakai `desk_id` sebagai kunci data.
- `status` hanya salah satu dari: `IDLE`, `WORKING`, `SUCCESS`, `ERROR`.
- Urutan agent tetap: profiler, security_sentry, market_radar, gap_analyst, mission_architect.
- Kode dan identifier memakai bahasa Inggris. Teks yang dilihat pengguna (`bubble_text`, UI, dokumen misi) memakai bahasa Indonesia.

## 4. Perintah

```powershell
# Frontend (dari root proyek)
npm install
npm run dev          # http://localhost:5173
npm run build        # hasil di dist/

# Backend (dari folder backend/)
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
python pipeline.py owner/repo            # [PLANNED] jalankan pipeline penuh
python pipeline.py owner/repo --no-llm   # [PLANNED] tanpa Gemini (mode aturan)
pytest                                   # [PLANNED] tes
```

## 5. Struktur target

```text
DevRadar/
├─ AGENTS.md  README.md  CLAUDE.md
├─ docs/  SYSTEM_DESIGN.md  DATA_CONTRACT.md  INSTRUCTIONS.md
├─ index.html  package.json  vite.config.js
├─ src/  main.js  scene.js  desks.js  style.css  theme.css
├─ public/  events.jsonl  demo/<owner>__<repo>/events.jsonl  demo/index.json
└─ backend/
   ├─ pipeline.py  requirements.txt  .env.example   (.env tidak boleh ada di git)
   ├─ devradar/  config.py  state.py  events.py  repo_fetch.py  agents/
   │             └─ profiler.py security_sentry.py market_radar.py gap_analyst.py mission_architect.py
   ├─ data/  snapshots/hn_remote_jobs.json  taxonomy.json
   ├─ output/  (diabaikan git; berisi MISSION_CHALLENGE.md hasil run)
   └─ tests/  fixtures/clean_repo  fixtures/leaky_repo  fixtures/no_gitignore_repo
```

## 6. Aturan yang tidak boleh dilanggar

1. **Tidak pernah menjalankan kode dari repo yang dianalisis.** Hanya baca file. Tidak ada `pip install`, `npm install`, `make`, atau skrip dari repo target.
2. **Tidak pernah menulis nilai secret ke mana pun.** Saat Security Sentry menemukan secret, simpan hanya tipe, file, nomor baris, dan prefiks maksimal 4 karakter + `****`. Ini berlaku untuk `events.jsonl`, state, log, `bubble_text`, dan dokumen misi.
3. **Tidak ada kata "aman" sebagai kesimpulan.** Tulis apa yang diperiksa dan apa yang belum (misalnya "riwayat git belum dipindai").
4. **Tidak ada vonis level** seperti "Junior", "Mid", atau "Senior". Hanya bukti terukur (CCN p90, ada/tidaknya tes, dan seterusnya).
5. **Tidak menulis ke repo target** dan tidak membuat PR. `MISSION_CHALLENGE.md` hanya ditulis ke `backend/output/`.
6. **Aturan dulu, LLM belakangan.** Temuan dan celah dihitung oleh kode deterministik. LLM hanya merangkai kalimat dan memilih dari daftar yang sudah disediakan, dengan output divalidasi Pydantic. Pipeline harus tetap jalan tanpa LLM.
7. **Tidak mengirim isi kode ke LLM.** Hanya metrik dan daftar temuan terstruktur.
8. **Tidak ada kunci API di frontend atau di berkas yang masuk git.** Kunci hanya di `backend/.env`.
9. **State tidak berubah setelah ditulis.** Tiap agent hanya menulis kunci miliknya (lihat tabel kepemilikan di `docs/DATA_CONTRACT.md`).
10. **Hanya repo publik** milik pengguna atau repo demo yang ada di `public/demo/index.json`. Jangan memindai repo orang lain secara massal atau memajang temuan keamanan repo pihak ketiga.

## 7. Cara menambah atau mengubah agent (checklist)

1. Tambahkan baris di kamus istilah (bagian 3 file ini) dan di `docs/DATA_CONTRACT.md` (enum, kepemilikan kunci state).
2. Buat `backend/devradar/agents/<agent_id>.py` dengan tanda tangan `run(state, emit) -> PipelineState`.
3. Kirim event `WORKING` di awal dan `SUCCESS` atau `ERROR` di akhir, sesuai kontrak.
4. Tambahkan konfigurasi meja di `src/desks.js` (`DESK_CONFIG`) dengan `id` dan `name` yang cocok, serta penempatan di ruangan.
5. Perbarui kartu agent di UI dan pemetaan `agent_id` di `src/main.js`.
6. Tambahkan tes dan fixture, lalu perbarui `docs/SYSTEM_DESIGN.md`.
7. Jika skema event berubah: naikkan `schema_version` sesuai aturan di `docs/DATA_CONTRACT.md`.

## 8. Konvensi kode

- **Python:** 3.10+, type hint wajib, Pydantic v2 untuk semua model, `ruff` bila tersedia. Tidak ada `print` untuk log; pakai modul `logging`.
- **JavaScript:** ES modules, tanpa framework, `three` dan `gsap` saja. Jaga antarmuka `createScene()` dan `buildDesks()` (kunci registri: `setStatus`, `update`, `bubbleDiv`, `group`, `position`).
- **Commit:** Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`).
- **Teks pengguna:** bahasa Indonesia, kalimat aktif, kalimat tunggal untuk `bubble_text` (maksimal 90 karakter).
- **Berkas:** UTF-8, akhir baris LF.

## 9. Definisi selesai

Sebuah perubahan dianggap selesai jika: tes lulus, `events.jsonl` hasil run lolos validasi skema, tidak ada pola secret di berkas keluaran (ada tesnya), UI bisa memutar run penuh tanpa galat konsol, dan docs yang terdampak sudah diperbarui.

## 10. Jika ragu

Tanyakan kepada pemilik proyek sebelum: mengubah kontrak data, menambah dependensi besar, mengubah aturan keamanan di bagian 6, atau menghapus berkas yang tidak Anda buat.