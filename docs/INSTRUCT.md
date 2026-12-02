# INSTRUCTIONS — DevRadar Office

Panduan operasional: menyiapkan lingkungan, menjalankan, menguji, dan men-deploy. Perintah ditulis untuk **Windows PowerShell** dari `C:\PROYEK\DevRadar`.

Tag: `[IMPLEMENTED]` sudah bisa dijalankan sekarang, `[PLANNED]` belum ada kodenya dan panduan ini adalah target.

## 1. Prasyarat

| Alat | Versi | Cek |
|---|---|---|
| Node.js | LTS terbaru (20 atau lebih baru) | `node -v` |
| Python | 3.10 atau lebih baru | `python --version` |
| Git | 2.40 atau lebih baru | `git --version` |

## 2. Menyiapkan frontend [IMPLEMENTED]

```powershell
cd C:\PROYEK\DevRadar
npm install
npm run dev
```

Buka `http://localhost:5173`. Jangan membuka `index.html` langsung dengan `file://`; modul ES dan pengambilan berkas membutuhkan server.

Untuk versi terbaru dependensi utama: `npm install three gsap` dan `npm install -D vite`, lalu kunci versi lewat `package.json`.

## 3. Menyiapkan backend [PLANNED]

```powershell
cd C:\PROYEK\DevRadar\backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Jika PowerShell menolak mengaktifkan venv, jalankan sekali: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, lalu ulangi.

`backend/requirements.txt`:

```text
lizard
PyGithub
httpx
pydantic>=2
google-genai
python-dotenv
pytest
```

Setelah terpasang dan berjalan baik, kunci versi dengan `pip freeze > requirements.lock.txt`.

### Konfigurasi `backend/.env`

Salin contoh lalu isi:

```powershell
Copy-Item .env.example .env
```

| Variabel | Wajib | Keterangan |
|---|---|---|
| `GEMINI_API_KEY` | tidak | Kunci dari Google AI Studio. Kosong = agent 4 memakai mode aturan |
| `GEMINI_MODEL` | tidak | Nama model. Periksa model dan kuota gratis terbaru di AI Studio, karena bisa berubah |
| `GITHUB_TOKEN` | tidak | Token baca-saja untuk menaikkan batas API. Tanpa token, batasnya sangat rendah |
| `MAX_REPO_SIZE_MB` | tidak | Bawaan 100 |
| `CLONE_TIMEOUT_S` | tidak | Bawaan 60 |

`.env.example` hanya berisi nama variabel dengan nilai kosong. **Jangan pernah mengomit `.env`.**

## 4. Menjalankan pipeline [PLANNED]

```powershell
cd C:\PROYEK\DevRadar\backend
.\venv\Scripts\Activate.ps1

# Run penuh untuk satu repo (publik, milik Anda atau repo demo)
python pipeline.py username/nama-repo

# Tanpa LLM (hanya aturan)
python pipeline.py username/nama-repo --no-llm

# Simpan sebagai run demo bernama (untuk Demo Mode di situs)
python pipeline.py username/nama-repo --demo
```

Keluaran:

| Berkas | Keterangan |
|---|---|
| `public/events.jsonl` | Run terbaru (atau `public/demo/<owner>__<repo>/events.jsonl` dengan `--demo`) |
| `backend/output/<owner>__<repo>/MISSION_CHALLENGE.md` | Misi hasil agent 5 |
| `backend/output/<owner>__<repo>/state.json` | State akhir untuk debugging |

Setelah selesai, muat ulang `http://localhost:5173`; frontend memutar `events.jsonl` secara berurutan.

Aturan penggunaan: hanya repo publik milik Anda atau repo demo. Jangan memindai repo orang lain secara massal.

## 5. Menjalankan tes [PLANNED]

```powershell
cd C:\PROYEK\DevRadar\backend
.\venv\Scripts\Activate.ps1
pytest
```

Tes wajib lulus sebelum push. Tes kebocoran memastikan tidak ada pola secret di berkas keluaran.

## 6. Memperbarui data pasar [PLANNED]

1. Kurasi lowongan dari thread "Who is hiring" terbaru (Hacker News) secara manual atau semi-manual.
2. Ekstrak skill per lowongan memakai `data/taxonomy.json`. Simpan hanya hasil ekstraksi (`id`, `source_url`, `skills`), bukan teks lowongan penuh.
3. Perbarui `snapshot_date`, `source`, dan `job_count`.
4. Jalankan `pytest`, lalu buat ulang run demo.

Lakukan kira-kira tiap bulan agar data tidak usang.

## 7. Daftar repo demo [PLANNED]

`public/demo/index.json` berisi repo yang boleh dipilih pengunjung:

```json
{
  "schema_version": "2.0",
  "demos": [
    { "repo": "owner/name", "label": "Contoh bersih", "path": "demo/owner__name/events.jsonl" }
  ]
}
```

Siapkan minimal tiga: satu repo bersih, satu dengan temuan kebocoran (gunakan fixture dengan secret palsu, bukan repo orang lain), dan satu tanpa `.gitignore`.

## 8. Deploy ke GitHub Pages [PLANNED]

### 8.1 Atur base path di `vite.config.js`

```js
import { defineConfig } from 'vite';

export default defineConfig({
  // Situs proyek: https://USER.github.io/NAMA-REPO/  -> base '/NAMA-REPO/'
  // Situs pengguna: https://USER.github.io/          -> base '/'
  base: '/NAMA-REPO/',
});
```

### 8.2 Alur kerja `.github/workflows/deploy.yml`

```yaml
name: Deploy
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

Periksa versi terbaru tiap action di halaman resminya sebelum dipakai.

### 8.3 Aktifkan di GitHub

Settings, lalu Pages, lalu Build and deployment, lalu Source: **GitHub Actions**. Setiap push ke `main` akan membangun dan menerbitkan ulang situs.

### 8.4 Daftar periksa sebelum push

- [ ] `git status` tidak menunjukkan `backend/.env`, `backend/venv`, `backend/output`, atau `node_modules`.
- [ ] `pytest` lulus, termasuk tes kebocoran.
- [ ] `public/events.jsonl` dan `public/demo/**` tidak berisi secret (jalankan pipeline pada repo DevRadar sendiri).
- [ ] Hanya repo yang Anda miliki atau repo demo yang muncul di `public/`.

## 9. `.gitignore` yang dianjurkan

```text
node_modules/
dist/
.env
.env.*
!.env.example
backend/venv/
backend/output/
__pycache__/
*.pyc
.DS_Store
```

## 10. Pemecahan masalah

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| Layar kosong, galat modul di konsol | Dibuka lewat `file://` atau `npm install` belum dijalankan | Jalankan `npm run dev` dan buka alamat localhost |
| Adegan 3D tidak muncul atau lambat | WebGL nonaktif atau GPU lemah | Aktifkan akselerasi perangkat keras; pilih kualitas Rendah di toolbar adegan |
| `events.jsonl` 404 | Pipeline belum dijalankan atau berkas tidak di `public/` | Jalankan pipeline, periksa jalur keluaran |
| Pemutar menolak berkas | `schema_version` tidak cocok | Samakan versi sesuai `docs/DATA_CONTRACT.md` |
| `RATE_LIMITED` | Batas API GitHub tanpa token | Isi `GITHUB_TOKEN` (token baca-saja) |
| `REPO_NOT_PUBLIC` | Repo privat atau salah ketik | Periksa nama `owner/repo` |
| `REPO_TOO_LARGE` atau `CLONE_TIMEOUT` | Repo besar atau koneksi lambat | Naikkan batas di `.env` hanya bila perlu, atau pilih repo lain |
| `LLM_UNAVAILABLE` | Kunci kosong, kuota habis, atau nama model usang | Tidak fatal: ringkasan memakai aturan. Perbarui `GEMINI_MODEL` setelah mengecek AI Studio |
| `lizard` tidak ditemukan | venv belum aktif | Aktifkan venv, `pip install -r requirements.txt` |
| PowerShell menolak `Activate.ps1` | Kebijakan eksekusi | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| Situs terbit tapi aset 404 | `base` di `vite.config.js` salah | Samakan dengan nama repo atau `/` untuk situs pengguna |

## 11. Membuat ulang dokumen ini

Berkas dokumentasi dibuat oleh `setup_docs.py` di root proyek.

```powershell
python setup_docs.py          # buat berkas yang belum ada, lewati yang sudah ada
python setup_docs.py --force  # timpa semua (berkas lama dicadangkan ke .bak)
```