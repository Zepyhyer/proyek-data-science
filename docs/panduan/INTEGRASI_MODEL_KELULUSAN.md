# Model V7.2 — siap uji integrasi prototipe dengan aplikasi

**Status:** notebook, artefak model, runtime Python, dan kontrak output JSON sudah diuji (33/33 acceptance test). Dataset tetap simulasi; keluaran belum tervalidasi pada mahasiswa nyata. Aplikasi FastAPI lama, profil, jadwal bimbingan, persetujuan Kajur, PDF, dan layanan Topik 3 belum diubah atau diintegrasikan.

## Isi paket

- model_lama_studi_siap_integrasi.joblib — Ridge Regression, 504 label historis sintetis non-DO.
- manifest_model_revisi.json — skema lama_studi_v7_revisi_2, SHA256 model/dataset, fitur, versi dependensi, metrik dan batas dukungan latih. Manifest wajib tersedia sebelah joblib.
- model_runtime_revisi.py — validasi data, agregator prestasi, inferensi, peringatan tenggat, serializer JSON.
- requirements_model.txt — versi dependensi lingkungan pelatihan/pengujian.
- uji_runtime.py dan laporan_uji_runtime.json — 33 pengujian mandiri, termasuk reproduksi seluruh 363 hasil.
- hasil_prediksi_2023_2026_revisi.csv — 160 estimasi, 203 ditunda; NIM adalah data internal, jangan dibagikan publik.
- ringkasan_prediksi.csv, validasi_temporal.csv, evaluasi_temporal_2022.csv.

Notebook Proyek_2_Final_SIAP_INTEGRASI.ipynb disediakan terpisah. Kedua dataset revisi Mandiri tidak diduplikasi dalam paket; letakkan di direktori kerja atau set DATA_DIR. Notebook menghasilkan artefak lokal di hasil_model_siap_integrasi. Tidak perlu MLflow atau koneksi eksternal.

## Uji instalasi/runtime

Gunakan Python 3.12.16 (versi uji) dan dependensi yang tercantum, terutama scikit-learn 1.8.0. Jangan memuat joblib tidak tepercaya. Runtime memeriksa hash dan skema manifest sebelum deserialisasi; ini memverifikasi integritas terhadap manifest tepercaya, bukan jaminan keamanan file dari pihak lain.

    python -m pip install -r requirements_model.txt
    python uji_runtime.py --data-dir /path/ke/dataset --laporan hasil_uji_lokal.json

## Kontrak backend

Sumber resmi yang dikelola admin/PA (bukan angka bebas dari formulir mahasiswa) menyediakan:
- nim: NIM sesuai pola E1E1 berikut lima digit. Jika angkatan diberikan, harus sama dengan dua digit tahun dari NIM. Batch tidak boleh memiliki NIM ganda.
- status_mahasiswa: aktif, lulus, atau do. Hanya aktif yang dipertimbangkan untuk peringatan tenggat.
- status_sem1 … status_sem4: aktif/cuti untuk semester yang sudah selesai. Semester mendatang kosong. Untuk model ini dibutuhkan empat semester selesai dengan minimal satu semester aktif.
- ipk_sem4: IPK kumulatif semester 4 pada skala 0–4; tidak boleh diisi dari IPK semester 2.
- sks_kumulatif_sem4: bilangan bulat 0–91, batas skenario V7.
- jml_mk_mengulang: bilangan bulat 0–33, batas skenario V7.
- jumlah_prestasi: bilangan bulat hasil agregasi, bukan bobot rekaan.
- prestasi_tercakup: boolean terkonfirmasi oleh backend sumber prestasi. Jika False/tidak ada, durasi ditunda.
- tanggal_masuk: opsional, ISO YYYY-MM-DD dari sumber akademik. Jika tidak ada, acuan Agustus angkatan dengan presisi bulan (indikasi, bukan tanggal resmi). Tahun harus sesuai angkatan.
- ips_sem1 … ips_sem4: opsional HANYA untuk validasi; tidak menjadi fitur. IPS saat cuti/status kosong, IPK di luar rentang IPS aktif, dan IPK4 berbeda dengan IPK terakhir semester4 menjadi temuan konsistensi. Jika ada kebijakan resmi penggantian nilai yang berbeda, selesaikan rekonsiliasi sebelum prediksi.
- tanggal_data: **wajib** diteruskan sebagai parameter inferensi (ISO YYYY-MM-DD), bukan tanggal lama yang dipakai otomatis.

Pemeriksaan integritas data dipisahkan dari dukungan model. Domain SKS per jumlah cuti ditentukan dari data historis: 0 cuti maks 91, 1 cuti maks 71, 2 cuti maks 44. Jumlah cuti 3–4 atau SKS di atas dukungan tersebut ditunda (bukan dinilai melanggar kebijakan resmi). Jumlah prestasi di atas 3 ditunda; tidak dipotong menjadi 3. IPK yang valid tetapi berada di luar rentang latih diberi peringatan ekstrapolasi. Dalam 160 hasil simulasi, satu IPK berada sedikit di bawah rentang pelatihan. Jangan abaikan peringatan ini dalam aplikasi.

## Contoh inferensi untuk kedua sheet simulasi

    import pandas as pd
    from model_runtime_revisi import (
        normalisasi_kolom, agregasi_prestasi, prediksi_dari_berkas, hasil_ke_json_records
    )
    f = 'data_ds_terisi_23-26_v7_7_prestasi.xlsx'
    mahasiswa = normalisasi_kolom(pd.read_excel(f, sheet_name='data_contoh'))
    prestasi = pd.read_excel(f, sheet_name='prestasi')
    # Khusus baseline simulasi: sheet ini dinyatakan mencakup daftar mahasiswa.
    jumlah, audit = agregasi_prestasi(prestasi, mahasiswa.nim, sumber_lengkap=True)
    mahasiswa['jumlah_prestasi'] = mahasiswa.nim.map(jumlah)
    mahasiswa['prestasi_tercakup'] = mahasiswa.jumlah_prestasi.notna()
    hasil = prediksi_dari_berkas(
        'model_lama_studi_siap_integrasi.joblib', mahasiswa, tanggal_data='2026-08-31'
    )
    payload = hasil_ke_json_records(hasil)  # list dict, JSON null untuk waktu belum tersedia

Untuk aplikasi nyata, ganti tanggal_data dengan tanggal observasi dari sumber akademik dan sumber prestasi dengan Topik 3 setelah pemetaan disepakati. Sebelum memakai joblib terlatih, cocokkan versi dependensi dan data. Jangan memprediksi ulang kohort dengan tanggal yang tidak cocok dengan snapshot fitur.

## Topik 3: kontrak cakupan dan identitas prestasi

Map tabel eksternal ke nim, id_prestasi, jenis_catatan (prestasi/kegiatan), jenis_prestasi, tingkat_prestasi, prestasi_diraih, semester_ke, terverifikasi (ya/tidak atau boolean). ID kejadian dan NIM stabil; duplikat identik dihitung sekali, konflik detail dengan ID sama ditolak. Kegiatan partisipasi tanpa capaian tidak dihitung sebagai prestasi, karena belum ada basis pelatihan yang sah untuk pengaruh kegiatan umum. Catatan semester >4 tidak dipakai pada model semester4.

    jumlah, audit = agregasi_prestasi(
        tabel_topik3, mahasiswa.nim,
        nim_tercakup=daftar_nim_dengan_sumber_lengkap,
        require_id=True
    )
    mahasiswa['jumlah_prestasi'] = mahasiswa.nim.map(jumlah)
    mahasiswa['prestasi_tercakup'] = mahasiswa.jumlah_prestasi.notna()

Dengan cakupan terkonfirmasi dan nol catatan valid, fitur = 0. Jika cakupan tidak terkonfirmasi atau layanan belum tersedia, fitur = NaN; API mengembalikan waktu null, bukan kalkulasi dengan nol. Apabila data Topik 3 sudah memiliki cakupan prestasi lebih banyak dari skenario (misalnya jumlah >3), model perlu pelatihan ulang dan validasi dengan data yang sesuai. Jangan memberi bobot kegiatan secara manual untuk mengakali model. Integrasi aktual belum diuji karena sumber Topik 3 belum tersedia.

## Output API dan tindakan

- status_kelayakan = Layak diprediksi | Belum layak diprediksi | Data tidak valid; alasan menjelaskan masalah. Pada status selain layak, estimasi dan klasifikasi prediksi null.
- lama_studi_perkiraan_bulan (integer), lama_studi_perkiraan_teks (tahun dan bulan), lama_studi_perkiraan_semester, perkiraan_bulan_lulus YYYY-MM, rentang dan sisa studi merupakan prediksi simulasi. Tidak ada persentase peluang.
- prediksi_ketepatan_waktu / melewati_ambang berasal dari bulan bulat estimasi: ≤48 bulan tepat waktu; >48 bulan terlambat. Tidak ada kuota top 20%.
- masa_studi_berjalan_bulan, sumber_tanggal_masuk, status_tenggat_berjalan, melewati_batas_berjalan dihitung independen. Jika tanggal masuk diberikan, lewat tenggat berarti tanggal data > tanggal masuk +48 bulan, bukan hari tepat 48 bulan. Jika hanya asumsi angkatan, lewat berarti indeks bulan >48 dan ditampilkan sebagai indikasi.
- perlu_tindak_lanjut_pa = true bila estimasi melewati 48 bulan, atau mahasiswa aktif melewati tenggat berjalan, atau estimasi sebelumnya sudah tercapai tetapi mahasiswa masih aktif. Alasan tindak lanjut menyertai. Mahasiswa aktif yang sudah melewati batas tetap mendapat peringatan walaupun IPK/fitur belum lengkap atau termasuk kohort historis; estimasi baru tidak direkayasa. Nilai null berarti belum diketahui, bukan false.
- peringatan_domain memberi catatan tentang ekstrapolasi yang masih memiliki keluaran; tampilkan dalam UI dan minta tinjauan jika diperlukan.
- hasil_ke_json_records menghasilkan list objek JSON dengan null/boolean valid untuk FastAPI. Batch identitas tidak sah diberi status data tidak valid; manifest, skema file, batch kosong, atau tanggal data tidak sah memunculkan ValueError agar API mengembalikan HTTP 400 (error paket/dependensi adalah kesalahan server, bukan mahasiswa).

Gunakan identifier mahasiswa dari sistem akun sendiri untuk membatasi akses, bukan mempercayai NIM/angka yang dikirim frontend. PA yang tidak ada tetap null; sistem tidak menyimpulkan lulus dari PA kosong.

## Migrasi aplikasi dan sembilan revisi dosen
Runtime lama berbasis LogisticRegression/probabilitas/kuota 20%. **Jangan sekadar menimpa joblib lama**. Ganti backend inferensi ke runtime V7.2, map kolom database ke kontrak ini, pasang dependensi, ubah UI ke waktu dan status, uji akses dan seluruh jalur.

Pengingat permintaan bimbingan setiap 4 bulan, unggah profil mahasiswa, dan empat bimbingan selesai yang memicu konfirmasi Kajur/PDF bukan fitur regresi. Aplikasi perlu menyimpan riwayat bimbingan yang benar-benar disahkan, status pengajuan, persetujuan Kajur, dan menghasilkan PDF dari data persetujuan. Peringatan tenggat model tidak boleh menggantikan pengingat bimbingan periodik. Tidak ada tanggal bimbingan atau konfirmasi yang dibuat-buat. Integrasi aktual dan pengujian aplikasi masih langkah berikutnya. Hasil model tetap prototipe; data aktual serta kebijakan akademik resmi diperlukan sebelum pemakaian nyata.
