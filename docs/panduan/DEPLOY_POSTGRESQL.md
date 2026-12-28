# Panduan Persiapan Deploy Server & PostgreSQL

Panduan ini merangkum langkah deployment **Portal Akademik Terpadu TI UHO** pada server produksi berbasis PostgreSQL dan HTTPS.

---

## 1. Prasyarat Server
- Python 3.12+
- Node.js 20+ (untuk build aset React)
- PostgreSQL 14+
- Reverse proxy dengan TLS/HTTPS (Nginx, Caddy, atau Cloudflare Tunnel)

## 2. Instalasi Dependensi & Build Frontend
```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements-postgres.txt

cd frontend
npm ci
npm run check                    # Menjalankan check_frontend.mjs + vite build
cd ..
```

## 3. Persiapan Database PostgreSQL
Buat user dan database khusus aplikasi:
```sql
CREATE USER uho_app WITH PASSWORD 'ganti_password_kuat';
CREATE DATABASE monitoring_ti_uho OWNER uho_app;
```

## 4. Konfigurasi Environment (`.env`)
Salin `.env.example` menjadi `.env` dan sesuaikan nilainya:
- `DATABASE_URL=postgresql://uho_app:<password>@127.0.0.1:5432/monitoring_ti_uho`
- `MONITOR_PRODUCTION=1` — mengaktifkan mode produksi ketat:
  - Mengabaikan `MONITOR_DEMO_ONLINE=1` sehingga akun awal bawaan (`local_initial=1`) **tidak dapat dipakai** dari akses eksternal / balik reverse proxy (`X-Forwarded-For` / `X-Forwarded-Host`).
  - Menolak penyelesaian sesi bimbingan sebelum waktu jadwal berakhir (`early_demo` ditolak dengan HTTP `400`).
- `MONITOR_HTTPS=1` — menandai cookie sesi dengan flag `Secure` (wajib HTTPS).
- `MONITOR_SESSION_SECRET=<hex-64-karakter>` — kunci sesi persisten agar aman dijalankan multi-worker.

## 5. Inisialisasi & Verifikasi Akun Produksi
1. Saat aplikasi dijalankan pertama kali, `init()` dan `init_integration()` otomatis membuat seluruh tabel pada PostgreSQL serta memverifikasi SHA-256 dataset model.
2. **Wajib segera ubah kata sandi akun awal:**
   - Login **lokal** pertama kali sebagai `admin` dan `kajur` (di `/kajur/login`), lalu ubah kata sandi melalui menu **Kata Sandi & Tampilan** (`/pengaturan`). Perubahan sandi otomatis menandai `local_initial = 0` dan menaikkan `auth_version`.
   - Pastikan akun mahasiswa & dosen yang belum mengganti sandi awal dilakukan distribusi/reset kredensial secara privat lewat `/pengguna`.
   - Jangan pernah menyalin `AKUN_UJI_LOKAL.txt`, `instance/`, atau `session.key` ke server produksi publik.

## 6. Menjalankan Server Produksi
Gunakan reverse proxy HTTPS (Nginx/Caddy) yang meneruskan ke Uvicorn lokal:
```bash
uvicorn app:app --host 127.0.0.1 --port 8000 --workers 2
```
Pastikan reverse proxy meneruskan header `X-Forwarded-For` / `X-Forwarded-Host` agar gerbang keamanan akun awal tetap bekerja ketat.

## 7. Verifikasi Sebelum Go-Live
Jalankan seluruh suite uji pada environment lokal sebelum deploy:
- Windows: `UJI_WINDOWS.bat` (13 suite termasuk `test_production_postgres.py` dan `test_react_render.cjs`)
- Frontend check: `cd frontend && npm run check`
