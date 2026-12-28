# Sistem Monitoring Mahasiswa TI UHO — Aplikasi V7.7 (model V7.2)
Kelompok 4 • Topik 2: Prediksi Lulus Tepat Waktu • Sistem Cerdas Akademik Prodi TI UHO.

## Status
Paket ini menggunakan frontend **React/Vite asli V7.1** dengan seluruh aset dan CSS asli dipertahankan byte-identik. Komponen motion, grafik, skeleton, sidebar, login visual, dan animasi asli dipertahankan. Komponen fitur baru mengikuti kelas dan elemen antarmuka yang sama. Build frontend telah disertakan; Node/npm tidak diperlukan untuk menjalankan aplikasi.

**Siap diuji/didemokan secara lokal, bukan produksi.** Akademik, status historis, durasi target, dan data prestasi awal adalah skenario simulasi; identitas dan PA mengikuti dataset revisi yang diberikan, termasuk identitas dummy bila sumber tidak tersedia. Jangan gunakan hasil untuk mengambil keputusan nyata terhadap mahasiswa. Paket memuat nama dan NIM mahasiswa sehingga harus tetap privat, tidak untuk repo/hosting publik.

## 1. Menjalankan di Windows
1. Ekstrak ZIP ke folder lokal baru (jangan menimpa instalasi sebelumnya).
2. Pastikan Python 3.12 64-bit beserta Python Launcher terinstal. Python 3.12.16 digunakan pada pengujian.
3. Klik dua kali JALANKAN_WINDOWS.bat. Pertama kali perlu akses internet untuk mengunduh paket Python. Jangan hapus terminal server.
4. Setelah startup selesai, buka http://127.0.0.1:8000 untuk Admin/Dosen/Mahasiswa, atau http://127.0.0.1:8000/kajur/login untuk Kajur.
5. Login memakai username dan password yang persis sama dengan daftar AKUN_LOGIN_V6.txt milik Anda (1 admin, 7 dosen, 27 mahasiswa). Dosen dapat memakai ID pendek asli atau NIP. Akun Kajur lokal: username kajur, password kajur. Total 41 akun (termasuk lima tambahan angkatan 2024). Sandi lama tidak ditulis ulang ke dalam ZIP; hash autentikasi V6 dipertahankan.
6. Admin dapat mendaftarkan akun mahasiswa atau dosen lain yang ada dalam daftar SK. Kajur mengelola seluruh portal dan memiliki kewenangan penetapan PA serta akun Admin. PA dan NIM akademik tidak boleh direka.
7. Hentikan server dengan Ctrl+C.

Alternatif manual (PowerShell/cmd):
    py -3.12 -m venv .venv
    .venv\Scripts\python.exe -m pip install --timeout 300 --retries 10 -r requirements.txt
    .venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8000

Linux/macOS:
    python3.12 -m venv .venv
    .venv/bin/python -m pip install --timeout 300 --retries 10 -r requirements.txt
    .venv/bin/python -m uvicorn app:app --host 127.0.0.1 --port 8000

Startup pertama memvalidasi SHA-256 model dan kedua dataset, membuat database baru dan menghitung prediksi awal untuk 874 mahasiswa. File database default instance/monitor_v72.db. Data bimbingan, profil, prestasi, pengajuan PA, penetapan PA, dan keputusan Kajur disimpan di database, bertahan setelah restart. Jangan menghapus folder instance jika ingin mempertahankannya. Tidak ada sandi plaintext atau session key di ZIP; hanya hash V6 dalam seed/akun_v6_hash.json.

Database V6 asli memiliki 874 mahasiswa, 35 akun, 33 alert lama dan 0 catatan bimbingan. V7.4.1 mengimpor hanya 35 akun lama beserta 7 alias NIP dari database yang Anda kirim; hash password asli dipertahankan. Seluruh 35 referensi cocok dengan dataset terbaru dan tujuh nama dosen cocok dengan katalog SK. PA 27 mahasiswa akun lama tetap sesuai SK. Prediksi, data mahasiswa dan relasi PA berasal dari dataset V7, bukan database lama. Alert, sesi dan data operasional V6 tidak diimpor. Kredensial lama bersifat simulasi, hanya untuk penggunaan lokal; jangan aktifkan demo online. Arsip asli tidak diubah.

## Pembaruan V7.4.1: login khusus Kajur dan pengajuan PA dua arah

- **Portal utama:** / atau /login. Hanya pilihan Admin, Dosen PA, dan Mahasiswa. Tombol/tautan kecil Portal Ketua Jurusan mengarah ke halaman terpisah.
- **Portal Kajur:** /kajur/login. Tidak ada dropdown peran; backend hanya memeriksa akun Kajur. Login Kajur melalui POST /login ditolak meski sandi benar. Logout Kajur kembali ke portal khusus.
- **Super Admin:** Kajur memiliki seluruh fungsi Admin (monitoring, laporan, prediksi ulang, verifikasi prestasi, akun, dan cakupan mahasiswa penuh), memutuskan bimbingan/konfirmasi, dan mengelola PA. Admin biasa tidak dapat menetapkan PA, membuat akun Kajur atau mereset sandi Kajur. Pengubahan sandi Kajur melalui menu Pengaturan dengan sandi sebelumnya. Hak akses setiap endpoint diperiksa server; bukan sekadar menyembunyikan menu.
- **Pengajuan mahasiswa:** mahasiswa aktif ber-PA kosong memilih dosen terdaftar pada SK yang sudah memiliki akun. PA menyetujui atau menolak dengan alasan. Pengirim bisa membatalkan. Data PA tetap NaN sebelum persetujuan.
- **Pengajuan dosen:** Dosen PA membuka Pengajuan PA, mencari nama/NIM mahasiswa aktif tanpa PA, mengirim undangan kepada mahasiswa yang memiliki akun. Mahasiswa menerima/menolak. Dosen tidak dapat menyetujui undangannya sendiri.
- Satu pengajuan menunggu per NIM (constraint database + transaksi). Pengajuan ganda, pengajuan mahasiswa yang sudah punya PA, identitas dosen rekaan, dan keputusan lintas pengguna ditolak. Penolakan/pembatalan memungkinkan pengajuan kembali. Admin membaca status permohonan saja.
- **Penetapan langsung:** menu Penetapan & Pengajuan PA pada Kajur: cari nama/NIM, pilih dosen dari katalog SK untuk menetapkan/mengganti PA atau kosongkan menjadi NaN. Alasan wajib. Kajur juga dapat menyetujui, menolak, atau membatalkan pengajuan yang menunggu tanpa menanti pihak tujuan. Penetapan melalui Kajur dicatat sebagai Penetapan Kajur, bukan SK baru. Katalog tetap tersimpan apabila seluruh mahasiswa dosen telah dipindahkan. Jika dosen belum mempunyai akun, Kajur dapat menetapkannya langsung dan Admin/Kajur dapat membuat akun dosen berdasarkan katalog.
- **Riwayat dan integritas:** perubahan relasi PA hanya pada database aplikasi; PA pada XLSX/data SK awal tetap utuh. Sumber PA disimpan untuk audit dan ekspor; label sumber tidak ditampilkan pada portal utama. PA bukan fitur model; model, notebook, dan dataset V7.2 tidak dilatih ulang atau ditimpa.
- Pada perubahan PA, jadwal Menunggu PA/Disetujui dari PA lama dibatalkan dan pengajuan PA terbuka lainnya ditutup. Sesi yang selesai, PDF konfirmasi historis dan catatan sebelumnya dipertahankan. Jadwal baru diajukan kepada PA baru. Daftar mahasiswa bimbingan, detail dan cakupan prediksi langsung mengikuti penetapan baru.
- Riwayat Perubahan hanya dapat dilihat Kajur. Audit mencatat aktor/peran, waktu WITA, tindakan, objek, nilai sebelum/sesudah dan alasan penetapan PA. Peristiwa penting lain (status jadwal, konfirmasi, verifikasi, unggah, pengelolaan akun, hitung ulang, impor) tercatat dengan metadata yang diperlukan, tanpa sandi atau isi berkas. Audit di tingkat aplikasi, bukan sistem audit eksternal anti-tamper.
- Hak Super Admin adalah seluruh fungsi administratif yang tersedia, bukan mengubah hasil prediksi secara manual atau mengubah dataset sumber akademik. Untuk koreksi dataset perlu sumber resmi, proses validasi dan versi data/model tersendiri. Pengajuan/penetapan di sini merupakan relasi simulasi aplikasi, bukan pengganti SK resmi.

### Cara demo pengajuan PA
1. Login admin menggunakan akun lama. Cari mahasiswa aktif dengan PA NaN melalui filter daftar mahasiswa, catat NIM dan buat akun mahasiswa dari Manajemen Pengguna. Sandi baru diberikan saat akun dibuat. Login mahasiswa itu, buka Pengajuan PA dan pilih dosen dari tujuh akun V6 yang sudah terdaftar.
2. Logout; login dosen tujuan memakai ID pendek atau NIP dan password V6. Buka Pengajuan PA dan setujui. Login mahasiswa kembali untuk melihat PA tercatat, lalu ajukan bimbingan.
3. Untuk arah sebaliknya, buat akun mahasiswa aktif tanpa PA melalui Admin, lalu masuk sebagai dosen lama. Buka Pengajuan PA, cari NIM mahasiswa tersebut dan kirim undangan. Login mahasiswa untuk menerima atau menolak.
4. Buka /kajur/login, masuk kajur/kajur; pilih Penetapan & Pengajuan PA untuk melihat semua pengajuan, cari mahasiswa dan setel perubahan. Lihat Riwayat Perubahan untuk jejak keputusan.

### Migrasi dari V7.2
Untuk instalasi V7.4 yang sudah digunakan, startup V7.4.1 tidak mengganti akun atau sandi pada database yang telah ada, demi menjaga data dan akun aktif. Agar 35 akun V6 tersedia otomatis, jalankan ZIP ini di folder baru (jangan salin instance V7.4 lama). Jika telah memiliki data bimbingan, profil atau prestasi pada V7.4 lama, jangan hapus atau timpa database tersebut; migrasi akun saja perlu dilakukan terpisah dengan backup dan verifikasi konflik. Jangan menyalin monitor_v6.db ke nama database baru.

## Revisi A–G V7.7 — 23 Desember 2026

A. Instalasi baru memiliki distribusi 0–4 sesi demonstrasi pada setiap angkatan 2022–2026; hanya mahasiswa aktif dengan PA terdata mendapat sesi. Empat sesi membentuk konfirmasi Menunggu Kajur, bukan persetujuan otomatis. Akun demo lama tetap 41. Contoh NIM yang sudah memiliki empat sesi dan dapat login dengan kredensial lama: E1E123006, E1E123061, E1E123066, E1E124020, E1E124058. Angkatan lain sudah memiliki sesi demonstrasi, tetapi akun mahasiswa perlu dibuat oleh admin jika belum tersedia.
B. PA dapat menyelesaikan bimbingan yang sudah dikonfirmasi tanpa menunggu 30 menit. Penyelesaian sebelum waktu sesi berakhir ditandai sebagai simulasi. Tanggal selesai dicatat sesuai tanggal tindakan; slot internal 30 menit masih digunakan untuk mencegah bentrok saat konfirmasi. Mahasiswa tidak boleh membatalkan. Empat sesi tetap memerlukan persetujuan Kajur sebelum PDF tersedia.
C. Menu mahasiswa menjadi Prediksi Saya. Mahasiswa hanya dapat melihat dan menyimulasikan prediksinya sendiri; pembatasan juga diterapkan di backend (bukan sekadar menyembunyikan pilihan). Admin/Kajur dapat memprediksi semua mahasiswa; dosen hanya lingkup bimbingannya. Simulasi tidak menulis data akademik.
D. Dataset terbaru di folder data berisi tiga kolom tambahan pada tab prestasi: nama_kegiatan, tahun_kegiatan, sumber_nama_kegiatan. Capaian asli tetap pada prestasi_diraih. Ada 215 baris (214 ID unik setelah deduplikasi asli); semua identitas, akademik, capaian dan status verifikasi asli dipertahankan. Nama dan tahun yang tidak dicatat sumber awal adalah ilustrasi penelitian, bukan bukti capaian mahasiswa. Model joblib, fitur, bobot, dan 874 hasil prediksi awal sama. Manifest menyimpan hash dataset aplikasi baru dan sumber pelatihan asli.
E. Profil mahasiswa menampilkan kegiatan/prestasi terverifikasi miliknya, termasuk capaian, tingkat, semester dan periode. Usulan belum terverifikasi tetap berada pada riwayat prestasi.
F. Kartu kontrol satu halaman A4 menggunakan posisi kop, tabel empat baris, logo dari PDF referensi, dan font serif kompatibel. PA aktual pada setiap sesi, Ketua Program Studi Rizal Adi Saputra, S.T., M.Kom. dan NIP, QR internal terikat keputusan, ruang paraf basah. Tidak ada tanda tangan rekaan. Dokumen bertanda simulasi; QR bukan TTE tersertifikasi.
G. Tombol Reset Password menjelaskan bahwa akun tidak terhapus. Username dan password sementara baru muncul setelah reset dan dapat disalin; password lama dan sesi sebelumnya tidak berlaku. Riwayat dan data profil dipertahankan. Password sementara harus disampaikan secara privat.

### Migrasi V7.6.1 (opsional)
Untuk mempertahankan hasil uji dari V7.6.1, hentikan server lama, buat backup folder instance, lalu salin folder instance ke folder V7.7 yang baru sebelum menjalankan. Startup migrasi metadata nama lomba dan menambahkan sesi demonstrasi 2022–2024 hanya kepada mahasiswa aktif ber-PA yang tidak memiliki riwayat bimbingan. Sesi 2025–2026 yang sudah ada dan semua keputusan, akun, password, catatan, profil serta prediksi lama dipertahankan. Migrasi berjalan sekali. Untuk demo sebaran baru yang utuh, gunakan folder V7.7 baru tanpa instance. Jangan menimpa database lama tanpa backup.

### Pengujian V7.7
Lihat LAPORAN_UJI.txt. Semua skrip pengujian lokal disertakan. Paket siap untuk uji pada PC dengan dependensi dari requirements.txt. Topik 3 tidak diintegrasikan.

## V7.6.1 — Penambahan akun mahasiswa angkatan 2024

Lima akun baru otomatis ditambahkan (E1E124019, E1E124021, E1E124037, E1E124003, E1E124022); username dan password awal menggunakan NIM. Akun Awaliyah, Nikmal, Frisilia, dan semua akun lama tetap identik. Pada database V7.6 yang telah digunakan, startup menambah hanya akun yang belum tersedia, tanpa reset password atau perubahan data akademik, profil maupun bimbingan. Pastikan backup folder instance sebelum migrasi. Password awal lima akun hanya dapat digunakan dari localhost, termasuk jika mode demo online diaktifkan. Ganti password sebelum penggunaan di luar lokal. Tampilan, animasi, dataset, model dan hasil build React tetap identik.

## Revisi A–M (V7.6, 22 Desember 2026)

A. Prediksi pribadi: tanggal snapshot disembunyikan dari kartu ringkasan, gauge dan teks diperjelas.
B. Dokumen profil dihapus dari formulir dan tampilan; pasfoto, email dan kontak tetap ada. Endpoint historis dokumen masih tersedia untuk kompatibilitas data lama, tidak ditampilkan pada portal, dan hak akses lama tetap berlaku.
C. Jumlah prestasi di simulasi manual menerima bilangan bulat nonnegatif tanpa batas tiga. Jika fitur melewati batas pelatihan, hasil hanya berupa ilustrasi ekstrapolasi Ridge, tanpa rentang estimasi tervalidasi. Prediksi operasional, model, dan data sumber tidak berubah.
D. Label Jenis, Kategori, Peran dan formulir lain ditempatkan di atas input, dengan jarak yang konsisten.
E. Mahasiswa mengajukan bimbingan, tidak dapat membatalkan atau mengubah status. Hanya dosen PA yang dapat membatalkan; hak supervisi Kajur untuk persetujuan/penolakan/penyelesaian tetap dengan alasan audit. Perubahan PA tetap dapat menutup jadwal lama sesuai aturan sebelumnya.
F. Dosen tidak diminta alasan ketika mengonfirmasi/menyelesaikan. Alasan penolakan opsional. Status tersinkron di portal mahasiswa.
G. Nama kegiatan pada data penelitian tanpa detail ditampilkan menggunakan ilustrasi kompetisi yang spesifik sesuai jenis, tingkat, semester dan angkatan. Nama ilustrasi bukan bukti capaian orang tersebut; status, hasil dan hitungan data asli dipertahankan. Riwayat dapat dilengkapi mahasiswa dengan detail dan bukti sebenarnya. Referensi jenis kompetisi: portal Pusat Prestasi Nasional dan Direktorat Pembelajaran dan Kemahasiswaan Kemendiktisaintek (GEMASTIK, PIMNAS, ONMIPA-PT, KDMI, NUDC, PILMAPRES).
H. Kata “(contoh)” tidak diulang di setiap sesi. Riwayat demonstrasi tetap ditandai internal dan ada keterangan singkat tingkat halaman/dokumen.
I. Kartu kontrol PDF mengikuti susunan referensi: kop, identitas, empat tanggal dan topik, PA aktual per sesi, bidang kosong untuk paraf basah, dan blok Kajur Rizal Adi Saputra, S.T., M.Kom. (NIP 199104062019031021, sesuai profil TI UHO). QR memverifikasi keputusan internal serta terikat pada isi data kartu menggunakan HMAC; bukan tanda tangan elektronik tersertifikasi. Tidak ada tanda tangan PA rekaan. Kop dan dokumen diberi keterangan simulasi. QR mengarah ke server yang digunakan ketika mencetak; alamat localhost tidak dapat dipindai dari HP lain tanpa konfigurasi server yang dapat dijangkau. Penetapan beliau sebagai Kajur adalah konfigurasi simulasi pengguna, bukan klaim jabatan resmi.
J. Kartu statistik Compact Professional: putih, aksen tepi kiri merah/biru/hijau, ukuran angka dan label konsisten, bold selektif, progress bar; gauge rata-rata dan animasi asli dipertahankan. CSS revisi terpisah.
K. Simulasi berdasarkan angkatan atau nama/NIM; hanya mahasiswa aktif pada cakupan akun yang tersedia. Fitur mahasiswa terpilih dimuat otomatis jika tersedia dan dapat diubah untuk skenario tanpa menulis data akademik.
L. Akun Kajur lokal kajur/kajur, portal /kajur/login. Seluruh 35 akun lama identik. Migrasi hanya pada akun KAJUR-DEMO awal yang belum diubah, tidak mereset password pribadi yang sudah diubah. Kredensial ini khusus localhost, tidak boleh dipublikasikan.
M. Layout responsif: menu drawer pada tablet dan HP, grid menyesuaikan layar, tabel dapat digeser mendatar, ukuran kontrol sentuh, panel asisten menyesuaikan viewport. Tema, aset, font, model dan file animasi asli tidak ditimpa. Mode reduced motion tetap berlaku.

Pengujian: 83 integrasi, 101 PA/Kajur, 173 API React, 89 akun lama, 38 revisi V7.5, 32 revisi V7.6, 186 payload render React, serta pemeriksaan migrasi akun dan PDF. Pengujian berlangsung pada SQLite/Linux; preview PDF A4 diperiksa, tetapi browser nyata pada HP/tablet/Windows belum dapat dijalankan di lingkungan pengujian. Frontend React production sudah dibangun. PostgreSQL opsional dari versi sebelumnya tidak diuji pada server PostgreSQL dan Topik 3 tidak ditambahkan.

## Riwayat revisi A–M (V7.5)
- Tema, aset visual, font, komponen grafik dan animasi dari aplikasi asli tetap dipakai. Perubahan CSS ditambahkan terpisah di static/revisi-v75.css. Akun V6 dan model V7.2 tetap identik.
- Status antarmuka: Lulus (hijau, berdasarkan status dataset), DO, Tepat Waktu (estimasi <= 48 bulan), Telat Lulus (estimasi > 48 bulan atau tenggat sudah lewat), Belum Diprediksi. Status data historis tidak berubah. Faktor estimasi terlambat merupakan kontribusi model relatif terhadap rerata data latih, bukan alasan kausal yang telah dibuktikan.
- Kartu estimasi lebih ringkas; rincian dan rentang tetap tersedia. Simulasi mandiri memakai Ridge asli dengan skenario akhir semester 4; tidak menyimpan atau mengubah prediksi resmi pada database. Data tidak lengkap dan domain model tetap divalidasi.
- Pasfoto formal latar merah/biru dipotong otomatis menjadi 450 × 600 piksel (3:4) saat unggah. Tidak mengganti warna latar atau melakukan deteksi wajah. Biodata dan menu Riwayat Nilai tidak lagi ditampilkan; perkembangan akademik tetap tersedia. Menu Pengajuan PA hanya untuk mahasiswa aktif tanpa PA.
- Kegiatan/prestasi mencatat nama, capaian/jabatan, tingkat, semester, periode opsional dan bukti. Nama lomba dari data lama yang tidak tersedia tidak dikarang; mahasiswa bisa mengajukan detailnya untuk verifikasi. Kegiatan/organisasi tidak dihitung sebagai prestasi lomba. Tidak ada integrasi Topik 3.
- Jadwal bimbingan dimulai mahasiswa: tanggal, waktu WITA dan topik, tanpa kolom selesai. Sistem memakai slot internal 30 menit untuk mencegah bentrok (sejak V7.7 tidak membatasi penyelesaian simulasi). Mahasiswa melihat Telah Diajukan, Dikonfirmasi, Selesai; jadwal terkonfirmasi tidak otomatis dihitung selesai. Data halaman terkait diperbarui setiap 15 detik ketika tab aktif. Empat sesi selesai diteruskan ke Kajur dan PDF hanya tersedia setelah konfirmasi.
- Instalasi baru memiliki contoh 0–4 bimbingan bagi mahasiswa aktif dengan PA angkatan 2025 dan 2026. Riwayat contoh ditandai jelas, tidak dianggap bukti sebenarnya, dan tidak ada persetujuan Kajur palsu. Database yang sudah ada tidak ditimpa atau disisipi contoh baru. Data contoh mengikuti tanggal demonstrasi 22 Desember 2026 (atau waktu instalasi bila lebih awal). PDF yang memuat sesi contoh selalu berlabel simulasi.
- Peringatan awal untuk mahasiswa tanpa sesi, pengingat berkala empat bulan, notifikasi permintaan bimbingan kepada dosen dan perubahan jadwal; status serta audit terlihat dalam bahasa biasa, tanpa JSON mentah di antarmuka React.
- Pengujian lokal SQLite/Linux: 83 integrasi, 101 PA/Kajur, 173 API React, 89 akun lama, 38 revisi V7.5, 186 payload render React. Browser Windows tidak diuji langsung. Frontend sudah dibangun dan Node tidak diperlukan untuk menjalankan aplikasi.

## 2. Pemetaan sembilan arahan dosen
| Arahan | Implementasi |
|---|---|
| Nilai ambang | ≤48 bulan / 8 semester = dalam ambang, >48 bulan = melebihi ambang; peringatan tenggat berjalan terpisah. |
| PA kosong | NULL dalam SQLite/JSON (ditampilkan NaN). 338 PA tidak diisi sembarang, tidak disimpulkan lulus. Status lulus berasal dari dataset simulasi. |
| IPK, bukan nilai | Lima fitur Ridge V7.2: IPK kumulatif semester 4, SKS kumulatif semester 4, jumlah MK mengulang, jumlah cuti, jumlah prestasi terverifikasi s.d. semester 4. Tidak menggunakan nilai mata kuliah/IPS sebagai fitur. IPS tersedia hanya untuk informasi monitoring dan validasi. |
| Rentang waktu + peringatan 4 bulan | Mahasiswa meminta tanggal/waktu WITA, PA menyetujui/menolak, PA menandai selesai langsung setelah konfirmasi dalam mode simulasi. Bentrok ditolak. Pengingat di portal tiap 4 bulan kalender dari aktivasi akun pertama/permintaan pertama (asumsi karena tidak ada riwayat sebelumnya) atau akhir jadwal sesi selesai terakhir. Mahasiswa tanpa riwayat diminta menjadwalkan sesi pertama. Tidak ada pengiriman email/WhatsApp otomatis. |
| Upload profil | Mahasiswa memperbarui email, kontak, biodata serta unggah foto JPG/PNG dan dokumen PDF. NIM/PA/data akademik tidak dapat diedit bebas. Foto diproses ulang jadi JPEG; file privat via role authorization. |
| 4 bimbingan -> Kajur + PDF | Tiap empat sesi unik selesai otomatis membentuk satu pengajuan Kajur. Kajur dapat memeriksa empat jadwal, menyetujui atau menolak dengan alasan; PA dapat mengirim ulang. PDF tersedia setelah disetujui. File simulasi, bukan surat resmi atau tanda tangan digital tersertifikasi. |
| Prediksi berupa waktu | Durasi bulan, tahun/bulan, estimasi bulan lulus, semester, rentang indikatif dan sisa studi snapshot; tidak tampil probabilitas risiko atau ranking 20%. |
| Kegiatan/lomba | Mahasiswa memasukkan kegiatan atau capaian lomba dan referensi bukti. PA/admin memverifikasi. Hanya prestasi terverifikasi semester 1–4 dihitung; inferensi langsung diperbarui. Partisipasi saja/semester setelah 4 dicatat tanpa bobot rekaan. |
| Topik 3 | Ditunda sesuai instruksi pengguna; tidak ada menu, impor JSON, atau koneksi eksternal. |

## 3. Hasil awal data dan model
- Dua dataset V7 terbaru: 511 mahasiswa angkatan 2018–22 dan 363 mahasiswa angkatan 2023–26.
- 874 mahasiswa; 536 PA tersedia dari SK dan 338 PA kosong.
- Posisi data akademik 31 Agustus 2026, digunakan eksplisit pada seluruh inferensi. Jangan menggantinya dengan tanggal saat server dijalankan tanpa data akademik terkini.
- 160 mahasiswa aktif angkatan 2023–24 memenuhi syarat estimasi: 132 dalam ambang, 28 melebihi ambang.
- 203 mahasiswa 2025–26 belum cukup semester untuk prediksi; tidak mengisi semester masa depan maupun IPK4 secara rekaan.
- Terdapat 7 mahasiswa aktif kohort historis dengan indikasi melewati tenggat berdasarkan asumsi waktu masuk. Tidak diberikan estimasi operasional baru. 30 mahasiswa aktif angkatan 2022 mencapai 48 bulan, tetapi bukan kohort inferensi.
- Ridge V7.2, trained 504 target historis non-DO sintetis, MAE 2,44 bulan pada 149 data uji temporal sintetis. Tidak ada bukti validasi terhadap data kelulusan nyata.
- Artefak joblib identik dengan paket model siap integrasi, bukan dilatih ulang. Domain model dan alasan penundaan disampaikan dari runtime; >3 prestasi atau data di luar dukungan tertentu menunda estimasi. Peringatan ekstrapolasi tetap tampil.
- Data target lama studi simulasi tidak dimasukkan ke input portal atau model. Status mahasiswa aktif/lulus/DO tetap merupakan status skenario data.

## 4. Simulasi alur empat sesi
Login menggunakan salah satu akun mahasiswa V6 yang PA-nya terdaftar, unggah profil, pilih Bimbingan Akademik dan ajukan tanggal dan waktu di masa depan. Keluar, login dengan akun dosen V6 yang sesuai PA mahasiswa untuk menyetujui. PA dapat langsung menandai selesai setelah konfirmasi untuk simulasi. Empat sesi selesai akan membentuk pengajuan di portal Kajur di /kajur/login. Kajur membaca empat sesi, memberi keputusan, lalu mahasiswa mengunduh PDF pada menu Konfirmasi & PDF. Pengujian otomatis menggunakan jam terkontrol di database temporer sehingga tidak perlu menunggu dan tidak membuat catatan fiktif di database pengguna.

## 5. Data dan API
API internal React: GET /api/prediksi (payload halaman), GET /api/model-results (hasil runtime terotorisasi). Tidak ada impor atau koneksi Topik 3. Prestasi lokal semester 1–4 yang diverifikasi dan memenuhi cakupan data mengubah input model; partisipasi tanpa capaian dan kegiatan semester lanjut dicatat saja. 

## 6. Pengujian dan batasan
Jalankan UJI_WINDOWS.bat atau:
    python -m pip install -r requirements-test.txt
    python tests/test_integration.py
    python tests/test_pa_superadmin.py
    python tests/test_react_portal.py
    python tests/test_legacy_login.py "path/to/AKUN_LOGIN_V6.txt"

Suite backend dan API React menggunakan SQLite temporer. Lihat LAPORAN_UJI.txt untuk jumlah pemeriksaan dan batasan. Untuk uji render React, setelah npm ci di frontend:
    REACT_TEST_PAYLOADS=/tmp/payloads.json python tests/test_react_portal.py
    node tests/test_react_render.cjs /tmp/payloads.json
Payload uji berisi data pribadi dan jangan dibagikan. Pengujian dilakukan lokal Linux; uji visual browser aktual belum dapat dilakukan karena Chromium tidak tersedia dan pengunduhan dibatasi. Uji tampilan manual Windows/Chrome tetap diperlukan.

Aplikasi lokal SQLite teruji. Adapter PostgreSQL dari sumber asli dipertahankan secara opsional (requirements-postgres.txt, DATABASE_URL), namun server PostgreSQL tidak diuji end-to-end; gunakan database kosong khusus V7.7, jangan database V6, dan lakukan audit sebelum deploy. Windows batch disediakan tetapi dijalankan nantinya pada PC Windows pengguna (pengujian saat ini Linux). File profil PDF diunduh sebagai lampiran, bukan dianggap dokumen terpercaya. Tidak ada layanan pemindaian malware khusus, tanda tangan elektronik resmi, pemberitahuan eksternal atau integrasi live Topik 3. Untuk produksi diperlukan data riil yang terotorisasi, validasi model, deployment TLS/HTTPS, backup, audit keamanan, dan prosedur akses/retensi data. Data snapshot tidak diedit bebas oleh pengguna.

## 7. Struktur
- app.py: FastAPI, autentikasi, menu empat peran dan workflow.
- db.py: seed kedua xlsx, agregasi prestasi, prediksi, pengingat, pengajuan otomatis Kajur, katalog PA, penetapan dan audit.
- tests/test_pa_superadmin.py: pengujian portal Kajur, pengajuan dua arah dan migrasi.
- storage.py: penyimpanan SQLite/adapter PostgreSQL.
- frontend/: sumber React asli yang direvisi, dan dist hasil build. static/: semua aset/CSS asli tanpa perubahan byte; template klasik hanya untuk regresi internal.
- data/: dua dataset final V7 dengan jalur masuk Mandiri.
- model/: model, runtime, manifest, notebook dan laporan pengujian model asli.
- tests/: pengujian integrasi prototipe.
