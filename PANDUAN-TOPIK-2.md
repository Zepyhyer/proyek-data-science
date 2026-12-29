# Prediksi Kelulusan TI UHO

## Menjalankan versi publik

Gunakan Python 3.12 64-bit dan Node.js 22 dengan npm dan jalankan JALANKAN_WINDOWS.bat dari Windows. Koneksi internet diperlukan saat pemasangan dependensi pertama. Buka alamat lokal yang dicetak, lalu gunakan akun awal dari instance/demo/AKUN_LOKAL.txt. Jaga folder instance tetap privat. Untuk memeriksa tanpa membuka browser gunakan JALANKAN_WINDOWS.bat --cek.

Launcher membuat build lokal di frontend/dist-topik2 tanpa mengganti bundle bawaan tim. Backend memakai build ini jika tersedia. Untuk membangun ulang secara manual dari root proyek, jalankan perintah berikut.

    cd frontend
    npm ci
    npm run lint
    npm run build -- --outDir dist-topik2
    cd ..

## Alur menurut peran

- Mahasiswa mengisi IPS dan SKS tiap semester. Simpan draf bila belum lengkap. Setelah semester 4 selesai, centang konfirmasi KHS lalu simpan. Server menghitung jumlah SKS dan IPK berbobot tanpa persetujuan dosen.
- Kajur dan Dosen PA dapat mencari mahasiswa, memilih lebih dari satu mahasiswa, memilih satu angkatan, atau mengunggah daftar NIM dalam CSV atau XLSX. Lihat hasil pemeriksaan dahulu, lalu jalankan prediksi. Dosen PA hanya dapat memproses mahasiswa bimbingannya.
- Unggahan berisi daftar NIM, maksimal 5 MB dan 1.000 NIM. Gunakan template yang tersedia. Nilai diambil dari data akademik tersimpan. Fitur ini tidak mengganti nilai mahasiswa dari Excel.
- Coba nilai lain digunakan untuk membandingkan skenario tanpa menyimpan perubahan ke profil.
- Admin dapat melihat rekap serta status sesuai izin. Input prediksi dan nilai individual dibatasi.
- Ringkasan menyajikan mahasiswa aktif sesuai filter dan rekap per angkatan. Gunakan ekspor hasil pada halaman Prediksi Kelulusan untuk daftar per mahasiswa.
- Mahasiswa Berisiko hanya memuat mahasiswa aktif dengan prediksi lebih dari 48 bulan. Keterlambatan 1–6 bulan berprioritas rendah, 7–12 sedang, di atas 12 tinggi. Prioritas ini membantu pendampingan dan tidak mengukur probabilitas.

## Data dan model

Paket publik hanya membawa contoh sintetis untuk Topik 2. Angka dan nama contoh tidak menyatakan kondisi mahasiswa UHO. Jangan mengganti berkas demo dengan data pribadi. Simpan data operasional, kredensial dan model final di luar kontrol versi. Model demonstrasi tidak dipakai untuk keputusan akademik.

Rumus IPK menggunakan jumlah IPS dikalikan SKS tiap semester, dibagi jumlah SKS keseluruhan dan dibulatkan dua desimal. IPS yang sudah dibulatkan dapat menghasilkan sedikit perbedaan dari IPK resmi berbasis nilai tiap mata kuliah. Cocokkan kebijakan kampus sebelum pemakaian operasional.

Kontrak model terdapat di backend/app/core/model6.py. Gunakan JSON dengan kind bernilai final, unit months, version unik, intercept dan enam nilai untuk masing-masing means serta coefficients. Urutan features wajib ips_sem1, ips_sem2, ips_sem3, ips_sem4, ipk_sem4, sks_kumulatif_sem4. Prediksi dihitung dari intercept ditambah jumlah hasil kali koefisien dengan nilai yang telah dikurangi rata-rata. Pastikan koefisien sesuai skala ini. Uji kesetaraan hasil sebelum mengatur TI_MODEL_FINAL ke jalur JSON privat. Tanpa model final, mode operasional menunggu model. Konfigurasi data privat tidak disertakan.
