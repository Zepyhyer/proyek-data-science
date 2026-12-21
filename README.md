# Update V7.1 — Professional Academic Experience

Lihat [PANDUAN_UPDATE_V7_1.md](PANDUAN_UPDATE_V7_1.md) untuk 15 revisi, instalasi dan status pengujian.

# Sistem Monitoring Mahasiswa Teknik Informatika UHO — V7.0 (UI Refresh)

**Edisi simulasi penelitian** · React + FastAPI + PostgreSQL · Model final Colab, 15 Desember 2026

Portal untuk administrator, dosen PA, dan mahasiswa. V6 memakai dataset final 874 mahasiswa dan model Logistic Regression terkalibrasi sigmoid dari artefak penelitian kelompok. Ini bukan sistem akademik resmi UHO; jangan memasukkan data aktual atau menggunakan skor untuk keputusan akademik tanpa validasi pada data nyata.

## 1. Teknologi dan struktur

```text
monitoring-ti-uho/
├── frontend/                  # React 18 + Vite, komponen UI & navigasi klien
│   ├── src/main.jsx
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── app.py                     # FastAPI, endpoint HTML klasik & JSON /api/*
├── db.py                      # skema, impor, prediksi & akun
├── storage.py                 # SQLAlchemy + psycopg untuk PostgreSQL
├── model_runtime.py           # inferensi dari parameter terlatih model final
├── export_final.py            # ekstraksi parameter dari joblib tepercaya
├── academic_assistant.py      # intent parser lokal, sesuai cakupan akun
├── demo_accounts.py           # akun demo dan alias NIP
├── migrate_v5.py              # migrasi aman dari SQLite V5.4
├── model/                     # artefak asli (paket lengkap), manifest, parameter
├── data/                      # dua CSV final (paket lengkap)
├── static/                    # logo, CSS, animasi, ilustrasi dan JS klasik
├── templates/                 # portal Jinja2 cadangan, memakai backend V6 yang sama
├── instance/                  # konfigurasi privat lokal, DB demo, session key
├── compose.yaml               # PostgreSQL 16 dengan volume persisten
├── tests/                     # pengujian regresi lokal
└── JALANKAN_V6_POSTGRES.bat
```

React adalah frontend utama setelah `npm run build`. API JSON menggunakan prefix `/api/`, misalnya `/api/dashboard`, `/api/detail/<nim>`, `/api/predict`, `/api/assistant/query`. FastAPI melayani hasil build React dan API dari origin yang sama; Cloudflare cukup meneruskan satu port. Navigasi klien menggunakan History API, styling memakai CSS V5.4, grafik memakai SVG React, animasi memakai CSS. Tidak menggunakan Streamlit. SQLAlchemy digunakan untuk koneksi dan transaksi PostgreSQL, bukan ORM deklaratif; migrasi data menggunakan skrip eksplisit, bukan Alembic. React Router, Tailwind, Recharts, Motion belum dipakai pada paket ini agar kompatibilitas desain lama terjaga. Portal Jinja2 cadangan tetap tersedia jika Node.js/build tidak tersedia.

## Pembaruan desain V7.0

Lihat [PANDUAN_UPDATE_V7.md](PANDUAN_UPDATE_V7.md). V7 memperbarui tampilan React tanpa mengganti backend, model, data, akun atau volume PostgreSQL. Portal klasik Jinja2 tetap menggunakan desain lama.

## Riwayat pembaruan animasi V6.1

Untuk instalasi V6 yang sudah berjalan, ikuti [PANDUAN_UPDATE_V6_1.md](PANDUAN_UPDATE_V6_1.md). Setelah menimpa file patch, **wajib membangun ulang frontend** dengan `UPDATE_V6_1_FRONTEND.bat`. Database, model dan akun tetap sama.

## 2. Instalasi utama (React + PostgreSQL)

**Jangan timpa folder V5.4.** Ekstrak ZIP V6 lengkap ke folder baru. Pastikan website dan tunnel lama sudah dihentikan.

Prasyarat Windows: Python 3, Node.js LTS dengan npm, Docker Desktop (Docker Compose v2; untuk opsi PostgreSQL otomatis) serta internet untuk unduh dependensi saat pertama kali. Alternatif Docker: PostgreSQL lokal/remote yang sudah dikonfigurasi.

1. Jalankan Docker Desktop. Pastikan Docker engine aktif.
2. Klik dua kali `JALANKAN_V6_POSTGRES.bat`. Skrip membuat `.env` lokal berisi password database acak jika belum ada, menjalankan PostgreSQL pada `127.0.0.1:55432`, memasang dependensi frontend & backend jika diperlukan, dan menjalankan FastAPI.
3. Buka http://127.0.0.1:8000.
4. Login sesuai tabel akun di bawah.

Jika PostgreSQL sudah tersedia, buat database baru khusus V6 dan set `DATABASE_URL` pada CMD. Ganti contoh berikut dengan konfigurasi sendiri (URL-encode karakter khusus password):

```cmd
set "DATABASE_URL=postgresql+psycopg://USER:PASSWORD@127.0.0.1:5432/monitor_v6"
JALANKAN_V6_POSTGRES.bat
```

Launcher PostgreSQL tidak beralih diam-diam ke SQLite jika PostgreSQL atau build gagal. Database Docker memakai volume `monitor_v6_pg`; jangan gunakan `docker compose down -v` kecuali memang ingin menghapus data. Untuk menghentikan server, tekan Ctrl+C; untuk menghentikan database Docker gunakan `docker compose stop` dari folder V6.

### Alternatif untuk demo lokal tanpa Docker

Klik `JALANKAN_WINDOWS.bat`. Backend memakai `instance/monitor_v6.db` jika `DATABASE_URL` tidak disetel. Jika Node/npm tersedia, launcher mencoba membangun React. Jika gagal atau Node tidak tersedia, portal klasik tetap berjalan dengan model final dan semua fitur backend V6. Jangan menyebut mode ini sebagai PostgreSQL. Database SQLite dan PostgreSQL **terpisah**, jadi gunakan satu mode secara konsisten agar akun/perubahan tidak terpecah.

### Perintah manual

```cmd
cd frontend
npm install
npm run build
cd ..
py -3 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe app.py
```

Untuk PostgreSQL set `DATABASE_URL` dahulu. Untuk pengembangan frontend saja: backend berjalan di 8000, lalu `cd frontend && npm run dev`; Vite meneruskan `/api` dan `/static` ke backend. Setelah perubahan frontend, jalankan `npm run build` dan restart backend jika folder hasil build baru dibuat.

## 3. Akun demo

Instalasi baru dengan konfigurasi privat paket lengkap membuat tepat 35 akun (1 admin, 7 dosen, 27 mahasiswa). Kelima PA awal masing-masing memiliki 3 akun mahasiswa angkatan 2024 dan 2 akun 2023. Dua PA tambahan memiliki akun mahasiswa pilihan, dengan PA asal tetap. Seluruh 874 mahasiswa dapat dimonitor oleh admin; dosen hanya melihat bimbingannya.

| Peran | Username | Password awal |
|---|---|---|
| Admin | `admin` | `admin` |
| Dosen | `ISNA`, `ADHA`, `RIZAL`, `ASA`, `FID`, `IHSAN`, `STATIS` | `12345` |
| Mahasiswa | NIM | NIM yang sama |

Dosen dapat menggunakan NIP alternatif yang sudah disiapkan di `instance/demo_accounts.local.json`. Daftar login demo ditulis di `instance/AKUN_LOGIN_V6.txt`. Jangan unggah kedua berkas tersebut. Password awal hanya untuk data simulasi, dapat diganti melalui Pengaturan kapan saja, tidak wajib saat login lokal. Admin dapat mereset password dosen/mahasiswa. Password yang telah diubah tidak direset saat startup.

## 4. Migrasi riwayat V5.4 (opsional)

Jika ingin menggunakan password yang sudah diganti dan riwayat bimbingan sebelumnya, **jangan sekadar menyalin monitor.db V5.4 menjadi monitor_v6.db**. Dataset dan struktur prediksi berbeda.

1. Hentikan V5.4 dan V6. Cadangkan folder `instance` V5.4, termasuk `monitor.db`.
2. Pastikan V6 baru dapat berjalan dan dependency telah terpasang. Hentikan server FastAPI V6 setelah instalasi; PostgreSQL boleh tetap berjalan.
3. Jalankan `MIGRASI_V5_POSTGRES.bat` (mode Docker PostgreSQL) atau `MIGRASI_V5_SQLITE.bat` (SQLite). Masukkan path lengkap file `monitor.db` lama tanpa tanda kutip. Untuk PostgreSQL eksternal gunakan CMD dengan `DATABASE_URL` yang benar.
4. Periksa `instance/LAPORAN_MIGRASI_V6.local.json`, lalu jalankan ulang V6 dengan database yang sama.

Migrasi membaca database lama secara read-only. Hanya akun mahasiswa dengan NIM dan nama yang cocok, dosen yang terdaftar, dan akun admin dipindahkan. Hash password serta alias login dipertahankan untuk akun yang cocok. Catatan bimbingan dipindah jika mahasiswa dan PA masih cocok; yang tidak cocok tetap tersimpan di database lama untuk pemeriksaan, bukan dikaitkan secara paksa ke identitas berbeda. Peringatan lama tidak dipindahkan sebagai peringatan aktif; skor dan prioritas dihitung ulang oleh model V6. Jangan jalankan migrasi berulang; ada penanda satu kali.

Uji migrasi dilakukan pada database V5.4 baru yang dibuat dari paket sebelumnya (35 akun dan catatan uji). Database asli di laptop pengguna belum diperiksa, sehingga hasilnya bisa berbeda. Jangan menghapus backup V5.4 atau menganggap akun yang tidak cocok sudah dipindah.

## 5. Model final dan data

Sumber: `Proyek_2_Final_NotebookCollab.ipynb` dan artefak `model_lulus_tepat_waktu.joblib` dari Colab, dengan manifest 15 Desember 2026. Model memakai 12 fitur D_inti, 3 estimator Logistic Regression terkalibrasi sigmoid; 511 data historis 2018–2022 untuk model akhir. Tidak ada training ulang dalam aplikasi.

Artefak asli menggunakan scikit-learn 1.6.1. Lingkungan pembuatan paket ini memiliki scikit-learn 1.8.0, yang tidak dapat langsung membuka kelas internal lama `_RemainderColsList`. Karena itu runtime mengeksekusi formula persis dari parameter terlatih ketiga estimator: imputasi, StandardScaler, koefisien LR, sigmoid calibration, dan rata-rata tiga fold. Parameter diekstrak secara baca-saja dari artefak yang SHA-256-nya cocok dengan manifest; penyesuaian kompatibilitas saat ekstraksi hanya untuk membuka kelas internal, tidak melakukan fitting atau mengubah parameter. `model/final_parameters.json` menjadi runtime portabel. `export_final.py` dapat dijalankan dengan environment asli untuk mengulang ekspor, **hanya terhadap joblib tepercaya**. Dependensi asli tersedia di `model/requirements_model.txt`, tidak diperlukan untuk menjalankan runtime portabel. Uji kesamaan langsung seluruh output sklearn 1.6.1 belum dilakukan, tetapi output 20 baris notebook (probabilitas dibulatkan enam desimal dan faktor) dan ringkasan per angkatan telah cocok.

Dataset final (paket lengkap):
- `data/data_ds_terisi_18-22_v3.csv` (511 historis, 408 LULUS dan 103 TIDAK).
- `data/data_ds_terisi_23-26_v3.csv` (363 tanpa label; 160 layak prediksi 2023–2024, 203 hanya monitoring 2025–2026).

Seluruh 874 PA terisi (20 dosen). Penugasan tambahan bersifat simulasi. IPK dan SKS semester 1–3 serta kelas tidak tersedia dalam file terbaru; aplikasi menampilkan kosong, bukan nilai buatan. Pembelajaran Mesin menggantikan Jaringan Komputer sesuai kolom terbaru. Status cuti menyebabkan IPS dan nilai MK semester terkait dikosongkan seperti preprocessing notebook. SKS maksimum semester 4 = 91, gagal MK <55. Fitur mengulang berasal dari CSV final; penyuntingan manual input model di portal dinonaktifkan agar peringkat seluruh angkatan tetap konsisten.

### Hasil reproduksi

| Angkatan | Layak | Top 20% (ceil) | Rata-rata probabilitas risiko |
|---|---:|---:|---:|
| 2023 | 78 | 16 | 21,3298% |
| 2024 | 82 | 17 | 20,2335% |
| Total | 160 | 33 | 20,7679% |

- Di luar prioritas: 127 mahasiswa. Ini **bukan berarti pasti lulus tepat waktu**.
- Estimasi rata-rata peluang tepat waktu = mean(1 − p_risiko), sekitar 79,2321% untuk 160 prediksi. Ini bukan tingkat kelulusan aktual.
- Cakupan: 160/874 (18,31%). Sebanyak 511 data historis dan 203 data monitoring tidak diberi prediksi baru.
- Peringkat dihitung terhadap seluruh angkatan, termasuk bila dosen hanya menjalankan prediksi bimbingannya atau admin memproses satu mahasiswa. Hanya cakupan yang diizinkan yang dapat dipersistenkan oleh aksi tersebut.
- Faktor risiko: maksimal 3 kelompok yang menurunkan log-odds ≥0,25 jika diganti nilai acuan, seperti notebook. Faktor bukan bukti sebab-akibat.
- Keterbatasan: data historis simulasi memiliki korelasi sempurna antara cuti dan label risiko. Hasil model perlu diuji pada data aktual sebelum digunakan dalam keputusan. Detail evaluasi penelitian tetap di notebook dan manifest, tidak memenuhi dashboard dengan metrik teknis.

## 6. Fitur portal

Admin: seluruh data, daftar PA, ranking prioritas, prediksi massal, monitoring, peringatan, agregat bimbingan (tidak membaca catatan privat), ekspor CSV, manajemen akun. Dosen: bimbingannya saja, grafik, detail akademik, probabilitas dan faktor, prediksi, catatan privat/bersama, jadwal, status tindak lanjut, laporan. Mahasiswa: data sendiri, nilai, prediksi, catatan bersama dan pengaturan akun.

Smart Search dan TI Academic Assistant memakai parser lokal Python (bukan LLM otonom). Contoh: `Dosen PA dengan mahasiswa berisiko terbanyak`, `Tingkat prediksi kelulusan angkatan 2024`, `Mahasiswa dengan IPK di bawah 3.0`, `Jalankan prediksi angkatan 2024`. Asisten hanya melihat cakupan akun; tindakan prediksi memerlukan konfirmasi.

## 7. Cloudflare Tunnel

Setelah uji lokal berhasil, hentikan server lokal dan jalankan `JALANKAN_DEMO_ONLINE_POSTGRES.bat` untuk PostgreSQL, atau `JALANKAN_DEMO_ONLINE.bat` untuk SQLite. Mode demo online mengizinkan sandi awal dan mengaktifkan cookie HTTPS; gunakan alamat HTTPS Cloudflare untuk login, bukan HTTP localhost pada proses tersebut.

Di CMD lain:

```cmd
cloudflared tunnel --url http://127.0.0.1:8000
```

Bagikan link `https://...trycloudflare.com` hanya untuk peserta yang diizinkan. **Mode ini tidak aman untuk akses publik terbuka atau data nyata** karena password awal mudah ditebak. Untuk penggunaan selain demo, nonaktifkan mode demo, ubah password, gunakan kontrol akses tambahan, HTTPS, audit keamanan dan backup. Hentikan Cloudflare dan Python dengan Ctrl+C setelah selesai; link berubah ketika Quick Tunnel dibuat ulang. Jangan membagikan port PostgreSQL.

## 8. GitHub

Gunakan ZIP GitHub Ready, bukan ZIP lengkap. Repository tetap private. CSV, NIP lokal, password, database, file `.env`, artefak joblib asli, dan node_modules tidak termasuk. File parameter model dan manifest tetap ada; salin CSV dan konfigurasi akun dari paket lengkap secara lokal. Lihat `PANDUAN_GITHUB.md`. Repository belum diperbarui secara otomatis.

## 9. Pengujian dan batasan

`python -m unittest discover -s tests -v` (setelah memasang `requirements-test.txt` dan melengkapi data/config lokal). Lihat `TEST_REPORT.md`.

Pengujian backend dan portal HTML klasik menggunakan SQLite lulus. Source JSX React lolos transpile sintaks, tetapi instalasi npm gagal karena lingkungan tidak bisa mengakses registry. Server PostgreSQL dan driver psycopg juga tidak tersedia di lingkungan pengujian, sehingga integrasi PostgreSQL nyata dan build React/Vite **belum tervalidasi end-to-end**. Gunakan mode SQLite lokal untuk memeriksa model dahulu jika prasyarat PostgreSQL/React belum tersedia. Jangan menyatakan sudah siap produksi; lakukan pengujian pada laptop target sebelum demo online.
