# DevRadar Office

Workspace 3D untuk memutar ulang audit repositori, pencocokan teknologi pada snapshot lowongan, dan satu misi pengembangan berbasis bukti. Frontend statis; backend Python dijalankan saat ingin menghasilkan replay baru.

## Jalankan frontend

```powershell
npm.cmd ci
npm.cmd run dev
```

Buka alamat lokal yang dicetak Vite. Pada PowerShell yang membatasi skrip, gunakan `npm.cmd`.

- Tiga demo tersedia: Python API, TypeScript service, dan Go service.
- Seluruh demo adalah **data sintetis/ilustratif**, bukan audit terhadap proyek nyata atau statistik pasar kerja aktual.
- Putar/jeda, ulangi, geser posisi event, dan ubah kecepatan replay.
- Klik kartu meja untuk memfokuskan kamera. Geser kantor untuk orbit, scroll untuk zoom, tombol rumah untuk reset.
- Tombol HD beralih antara otomatis, HD, dan hemat daya. Pengaturan menyediakan kamera mengikuti pipeline; perpindahan otomatis ini mati secara default.
- Impor `events.jsonl` lokal tanpa mengunggahnya ke server. Laporan dapat diunduh sebagai JSON setelah Meja 3 selesai.
- Jika WebGL tidak tersedia, replay dan hasil analisis tetap berfungsi.

Frontend memakai `src/main.js`. File Vue bawaan template belum digunakan oleh workspace ini.

## Jalankan backend

Python **3.11+** dan Git diperlukan. Versi dependensi dipin dari lingkungan yang diuji; tidak diperbarui secara massal tanpa verifikasi.

```powershell
py -m venv backend/venv
.\backend\venv\Scripts\python.exe -m pip install -r backend/requirements.txt
if (-not (Test-Path -LiteralPath 'backend/.env')) { Copy-Item backend/.env.example backend/.env }
```

Jika `.env` sudah ada, pertahankan isinya. Template tidak memerlukan API key.

Audit direktori yang sudah tersedia:

```powershell
.\backend\venv\Scripts\python.exe -B backend/pipeline.py --repo local/devradar --local-path . --output public/events.jsonl
```

Audit repositori publik GitHub:

```powershell
.\backend\venv\Scripts\python.exe -B backend/pipeline.py --repo psf/requests
```

Pilih **Hasil pipeline lokal** di frontend, atau impor berkas hasilnya. Repo publik diambil melalui shallow clone HTTPS, sehingga implementasi ini tidak memerlukan PyGithub atau token GitHub. Repo privat belum didukung. `generate.py` sekarang menjadi pintasan CLI pipeline; tidak lagi menimpa source atau `.env`.

Gemini hanya aktif bila **keduanya** dikonfigurasi di `backend/.env`:

```dotenv
GEMINI_API_KEY=
GEMINI_MODEL=
```

Pilih model yang tersedia pada akun Anda dan periksa [kuota aktif AI Studio](https://aistudio.google.com/rate-limit). Tidak ada jaminan semua model memiliki kuota gratis; batas berlaku per proyek dan model. Ketentuan data berbeda menurut tier; periksa [harga dan penggunaan data Gemini](https://ai.google.dev/gemini-api/docs/pricing). Jangan menaruh key dalam variabel `VITE_*` atau folder `public/`.

**Catatan repo saat audit:** `backend/.env` sudah terlacak oleh Git. Penambahan `.gitignore` tidak menghapus tracking yang sudah ada. Sebelum publikasi, keluarkan dari index dengan `git rm --cached -- backend/.env` agar file lokal tetap ada. Jika kredensial pernah dipublikasikan, rotasi kredensial tersebut. Sesi ini tidak mengubah `.env` atau index Git.

LLM hanya menerima metrik agregat dan nama skill dari taksonomi; isi source, manifes, nama repo, path, serta pesan commit tidak dikirim. Kekuatan dan gap tetap berasal dari aturan. Jika SDK, koneksi, kuota, model, atau validasi output gagal, template menghasilkan misi. Cache misi disimpan lokal di `backend/.cache/missions/`.

## Alur dan kontrak

```text
Repo publik / direktori lokal
  → Meja 1: Lizard + bukti test/CI/dependensi + pola commit
  → Meja 2: pencocokan kata kunci pada snapshot lokal
  → Meja 3: aturan → misi template / Gemini opsional
  → public/events.jsonl
  → ReplayEngine → callback → UI dan Three.js
```

`ReplayEngine` tidak mengimpor Three.js, GSAP, atau DOM. Sumber event bisa diganti dengan adapter lain tanpa mengubah scene.

Contoh satu baris event versi 1.0:

```json
{"schema_version":"1.0","run_id":"run-unique","repo":"owner/name","event_id":"run-unique:1","ts":1795827600,"agent_id":"profiler","desk_id":1,"stage":"STATIC_AUDIT","status":"WORKING","duration_ms":2200,"bubble_text":"Memeriksa bukti statis...","payload":{}}
```

- Status: `WORKING`, `SUCCESS`, `ERROR`.
- Meja/stage: `1/STATIC_AUDIT`, `2/MARKET_MATCH`, `3/SYNTHESIS`.
- `run_id` dan `repo` konsisten dalam satu replay; `event_id` unik.
- `duration_ms` mengatur durasi presentasi replay, bukan selisih timestamp. Frontend membatasinya ke 600–8.000 ms per event. `audit_duration_ms` pada payload menyimpan waktu audit sesungguhnya.
- Backend memvalidasi event dengan Pydantic lalu mengganti output secara atomik. Error menghasilkan event `ERROR` dengan informasi aman untuk ditampilkan.
- UI mengisi teks hasil melalui `textContent`, bukan menyisipkan payload sebagai HTML.

## Apa yang benar-benar diukur

Meja 1 menyimpan rata-rata CCN, p90, maksimum, jumlah fungsi CCN >15, jumlah fungsi, NLOC, dan jumlah file. CCN rendah pada sampel kecil tidak otomatis berarti kualitas kode tinggi.

Test/CI berarti **bukti berkas ditemukan**, bukan test lulus atau CI sukses. Teknologi yang belum ditemukan berarti tidak ada bukti yang cocok pada berkas analisis, bukan bukti bahwa developer tidak menguasainya. Dependensi belum membuktikan teknologi digunakan dengan benar.

Audit tidak mengimpor atau menjalankan kode target, tidak memasang dependensi target, dan tidak menjalankan hook/submodule. Batas implementasi:

| Batas | Nilai |
| --- | --- |
| Riwayat clone | 200 commit, satu branch, tanpa tag/submodule |
| Timeout clone | 60 detik |
| Budget clone terpantau | 100 MiB; pemantauan berkala, bukan kuota filesystem keras |
| File yang diperiksa | Maks. 5.000 |
| Ukuran satu berkas | Maks. 500 KiB |
| Total ukuran inspeksi | Maks. 25 MiB |
| Pengecualian | Symlink/junction, vendor, node_modules, build, generated/minified, virtualenv |

Ini pembatasan audit MVP, bukan isolasi OS untuk input yang sepenuhnya bermusuhan. Konsumsi RAM/FPS bergantung ukuran input, GPU, browser, dan kualitas render; belum ada klaim batas RAM universal.

## Snapshot pasar

`backend/data/hn_jobs_snapshot.json` berisi **8 deskripsi sintetis** bertanggal 2026-11-28. Demo browser mempunyai angka contoh sendiri, juga diberi label ilustratif. Angka keduanya tidak boleh dipresentasikan sebagai temuan HN aktual.

Untuk beralih ke data nyata, ganti snapshot dengan entri terkurasi:

```json
{
  "snapshot_date": "2026-11-28",
  "snapshot_kind": "curated",
  "sample_size": 1,
  "source": "Deskripsi sumber dan cara memilih lowongan",
  "jobs": [
    {"text": "Teks lowongan yang diizinkan untuk digunakan", "source_url": "https://example.com/job/123"}
  ]
}
```

Jumlah sampel harus sesuai jumlah entri. Setiap entri `curated` wajib memiliki URL sumber HTTPS. Matcher menghitung jumlah deskripsi yang cocok per skill, maksimal sekali per deskripsi. Persentase berarti proporsi dalam snapshot, bukan proporsi seluruh pasar atau jaminan persyaratan wajib.

## Tools: sudah cukup dan masih kurang

| Tool/kebutuhan | Status dan kegunaan |
| --- | --- |
| Three.js, OrbitControls, CSS2DRenderer | Tersedia; kantor 3D dan label tajam |
| GSAP | Tersedia; transisi kamera |
| Vite + lockfile npm | Tersedia; build statis, dependensi dipin |
| Python, Git, Lizard, Pydantic, dotenv | Pipeline MVP; Git/Python perlu tersedia di mesin penghasil event |
| Snapshot lowongan asli + URL + tanggal + metodologi | **Masih perlu dikurasi** sebelum membuat klaim pasar |
| Pengukuran di laptop/perangkat target | Perlu untuk menetapkan target FPS/RAM yang dapat dipertanggungjawabkan |
| Blender + GLB/glTF | Opsional untuk furnitur/karakter yang lebih realistis; scene saat ini dibuat dari geometri lokal |
| [Kenney Furniture Kit](https://kenney.nl/assets/furniture-kit) | Opsional; aset 3D berlisensi CC0, belum digunakan oleh scene ini |
| `google-genai` + akun AI Studio | Opsional; bukan syarat menjalankan demo/pipeline |
| Redis, database, WebSocket, VPS | Belum diperlukan untuk replay statis MVP |
| Akses repo privat/API metadata GitHub | Fitur berikutnya jika dibutuhkan; jangan menaruh token di browser |

Peningkatan visual saat ini mencakup tone mapping ACES, output sRGB, antialiasing, DPR dibatasi, shadow lembut, jendela, papan misi, server rack, tekstur monitor lokal, kursi, robot, tanaman, dan detail meja. Kualitas HD membatasi DPR hingga 2 dengan shadow map 2048; otomatis menggunakan shadow map 1024; mode hemat daya menggunakan DPR 1 dan menonaktifkan shadow. Lihat [dokumentasi renderer Three.js](https://threejs.org/docs/pages/WebGLRenderer) untuk pengaturan render.

## Verifikasi dan build

```powershell
npm.cmd test
npm.cmd run build
.\backend\venv\Scripts\python.exe -B -m unittest discover -s backend/tests -v
```

Tes mencakup validasi JSONL, timer replay/pause/speed/seek, pergantian sumber, fixtures, perhitungan metrik, taksonomi, batas inspeksi, error pipeline, fallback, dan privasi input LLM. Pemeriksaan browser dilakukan pada desktop, tablet, dan ponsel memakai WebGL headless; ini tidak menggantikan benchmark GPU perangkat nyata.

Output frontend ada di `dist/`, dengan path relatif agar dapat disajikan dari subpath GitHub Pages. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) menyajikan situs statis; backend Python tetap dijalankan terpisah. Tidak ada publikasi otomatis dari sesi ini.
