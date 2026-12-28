# Hasil revisi dan pengujian Topik 2

**Portal TI UHO · 29 Desember 2026**  
Acuan tampilan dan alur adalah V9, pratinjau revisi, SK PA, dua Excel identitas dan contoh kartu kontrol. Basis kode menggunakan struktur lima modul dari main. Pengujian menggunakan database terpisah, Python 3.12, FastAPI, SQLite, React/Vite dan Chromium di Linux.

## Matriks penerimaan

| No. | Perubahan | Pemeriksaan dan hasil |
|---|---|---|
| 1 | Menu prediksi khusus | Lulus. Ringkasan, Prediksi dan Mahasiswa Berisiko tersedia bagi petugas. Mahasiswa memperoleh halaman pribadi. |
| 2 | Data akademik terpisah | Lulus. Data Mahasiswa, Profil dan Perkembangan Studi tersedia sesuai peran di luar prediksi. |
| 3 | Monitoring bimbingan terpisah | Lulus. Navigasi bimbingan, rekap PA dan kartu mengikuti izin akun. Peringatan Dini meliputi lima topik. |
| 4 | Penetapan PA hanya oleh Kajur | Lulus. Tiga peran lain ditolak. Rute pengajuan lama tidak tersedia. Pelepasan, penetapan ulang dan perubahan akses dosen berhasil diuji. |
| 5 | Nama dosen PA dan sumber SK | Lulus dengan satu konflik data. Nama dan gelar mengikuti sumber. Katalog SK lokal berisi 21 dosen. Satu NIM dengan dua dosen ditandai untuk ditinjau. |
| 6 | Filter selalu terlihat | Lulus. Pilihan prediksi dan urutan muncul di Data Mahasiswa. Filter Tepat Waktu mengembalikan hasil sesuai pilihan. |
| 7 | Urutan mahasiswa per PA | Lulus. Pengurutan durasi menurun diterapkan sebelum paginasi. Estimasi di atas 48 bulan ditampilkan lebih dahulu. |
| 8 | Catatan dua arah | Lulus. Pesan sebelum konfirmasi ditolak. Dosen dan mahasiswa saling membalas setelah konfirmasi. Admin tidak dapat menulis pesan. |
| 9 | Pengesahan kartu massal | Lulus. Empat sesi membuat kartu otomatis. Uji 84 kartu mencakup persetujuan terpilih, duplikat, pembatalan transaksi saat status berubah dan persetujuan sisanya. |
| 10 | Unduh daftar peringatan Kajur | Lulus. File Excel dapat dibuka kembali. Jumlah baris cocok dengan ringkasan. Semua durasi di atas 48 bulan dan terurut. |
| 11 | Unggah dan unduh dosen | Lulus. Templat XLSX, CSV, NIM di luar cakupan, duplikat, perhitungan dan unduhan diuji. Berkas tidak menimpa data mahasiswa. |
| 12 | Kunci prediksi sampai KHS lengkap | Lulus. Beranda, monitoring, hasil model dan asisten diperiksa. Draf tetap tersimpan setelah muat ulang. Nilai kosong, tidak valid dan versi lama ditolak. |
| 13 | Wewenang Kajur | Lulus untuk skenario yang diuji. Koreksi KHS, akses detail, pengelolaan PA, konfirmasi kartu dan akses lintas modul berjalan. |
| 14 | Kontrak model baru | Lulus untuk integrasi sementara. Sembilan isian, total SKS dan hasil durasi diperiksa. Parameter lama tambahan tidak mengubah simulasi baru. |
| 15 | Identitas mahasiswa | Lulus. Seluruh 874 pasangan nama–NIM cocok dengan kedua Excel. Sebanyak 536 memiliki satu PA, 337 tidak tercantum di SK dan satu memiliki penetapan ganda. Tidak ada PA pengganti yang dikarang. |
| 16 | PDF kartu kontrol | Lulus untuk struktur dan isi. PDF satu halaman A4 berisi kop, identitas, empat sesi, tanggal, materi, kolom nama/paraf dan pejabat sesuai konfigurasi lokal. Kartu simulasi diberi penanda. |

## Bukti dan batas pengujian

- Build frontend dan pemeriksaan sumber berhasil. Pemeriksaan statis Ruff lulus pada dua modul Python baru serta dua skrip pengujian utama.
- Uji integrasi menerima respons sukses untuk seluruh entri navigasi dalam empat sesi. Mahasiswa 19, Dosen 23, Admin 31, Kajur 34. Jumlah 107 merupakan kombinasi menu dan peran, termasuk halaman yang sama di peran berbeda.
- Uji lintas topik mencakup akses dan pembatasan TA, simpan minat, cek kemiripan judul, pengisian EDOM, penolakan kiriman ganda dan agregasi setelah periode ditutup dengan lima respons. Uji juga memeriksa 82 akun mahasiswa angkatan 2024 dan kecocokan hash seed khusus. Daftar sandi lama tidak dijadikan syarat tes.
- Uji Topik 2 mencakup unggah foto dan pembacaan WebP, notifikasi dan tandai dibaca, TI Assistant lokal, pemisahan data, ekspor, persetujuan dan penolakan akses. Jalankan ulang dengan UJI_WINDOWS.bat.
- Empat login contoh diuji di Chromium. Halaman prediksi dan bimbingan diperiksa pada lebar 390, 768 dan 1440 piksel. Halaman Kajur tambahan meliputi ringkasan, risiko, penetapan PA, kartu dan data mahasiswa. Tidak terdeteksi luapan horizontal dokumen pada sampel. Tabel lebar tetap bisa digeser di dalam wadahnya.
- Uji klik terpisah berhasil untuk simpan draf di HP, muat ulang, kirim KHS, simulasi, unggah CSV, unduh Excel, pengesahan terpilih dan unduh PDF. Pengujian tidak mencakup setiap kombinasi tombol, browser atau perangkat fisik.
- Paket offline Windows diverifikasi pada tingkat metadata dependensi dan kelengkapan arsip. Launcher .bat belum dijalankan di Windows asli. PostgreSQL, model pengganti, Groq eksternal, akurasi prediktif dan deployment produksi tidak diuji.
- Tes lama yang mengharuskan pengajuan PA mandiri atau input prediktor versi lama sudah tidak sesuai dengan alur yang diminta. Dua tes yang dijalankan launcher adalah test_topik2.py dan test_integrasi_lima.py.

## Catatan penggunaan nyata

Model V9 masih bersifat sementara. Hasil arsip lama dan hasil hitung dari KHS memiliki asal berbeda. Lakukan validasi model, peninjauan SK ganda, pengetatan akses data, penggantian sandi contoh, pemeriksaan riwayat Git dan verifikasi pejabat penandatangan sebelum menggunakan sistem dengan data operasional. Tidak ada deployment ke situs aktif.
