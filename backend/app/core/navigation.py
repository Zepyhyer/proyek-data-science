"""Centralized role navigation configuration (Revisi Topik-2: 4-grup sidebar & 3 submenu Topik 2)."""

T1_NAV = [
    ("ta-beranda", "Ringkasan Tugas Akhir", "dashboard"),
    ("ta-rekomendasi", "Seleksi Judul & Pembimbing", "users"),
    ("ta-monitoring", "Monitoring Tugas Akhir", "chart"),
    ("ta-jadwal", "Jadwal Ujian", "clock"),
    ("ta-beban", "Kuota & Beban Dosen", "bars"),
]
T4_NAV = [
    ("tren-topik", "Tren Topik TA", "chart"),
    ("cek-kemiripan", "Cek Kemiripan Judul", "search"),
    ("keselarasan-roadmap", "Roadmap Penelitian", "book"),
    ("dosen-penguji", "Dosen & Penguji", "users"),
    ("arsip-ta", "Arsip Tugas Akhir", "book"),
]
STAFF_NAV = (
    T1_NAV
    + [
        ("minat-bakat", "Pemetaan Minat Bakat", "target"),
        ("minat-simulasi", "Uji Pemetaan Minat", "book"),
        ("optimasi-pa", "Rekomendasi PA", "users"),
        ("prestasi-detail", "Verifikasi Berkas Prestasi", "check"),
    ]
    + T4_NAV
    + [
        ("edom", "Rekap Mutu EDOM", "chart"),
        ("edom-kelola", "Kelola & Rekap EDOM", "settings"),
    ]
)
INTEGRATED_NAV = {
    "admin": STAFF_NAV,
    "kajur": STAFF_NAV,
    "dosen": [
        ("ta-tugas-akhir", "Tugas Akhir Bimbingan", "book"),
        T1_NAV[3],
        T1_NAV[4],
        ("minat-bimbingan", "Minat Mahasiswa Bimbingan", "target"),
    ]
    + T4_NAV
    + [("edom-saya", "Hasil EDOM Saya", "chart")],
    "mahasiswa": [
        ("ta-status", "Status Tugas Akhir", "book"),
        ("ta-pengajuan", "Pengajuan Judul TA", "file"),
        T1_NAV[3],
        ("minat-saya", "Minat & Bakat Saya", "target"),
        ("prestasi-saya", "Laporan Bukti Prestasi", "cap"),
    ]
    + T4_NAV[:3]
    + [("edom-isi", "Isi Kuesioner EDOM", "file")],
}
INTEGRATED_PAGES = {p for nav in INTEGRATED_NAV.values() for p, _, _ in nav}

ROLES = {
    "admin": "Administrator",
    "dosen": "Dosen PA",
    "mahasiswa": "Mahasiswa",
    "kajur": "Ketua Jurusan · Super Admin",
}
COMMON = [("pengaturan", "Kata Sandi & Tampilan", "lock"), ("panduan", "Panduan", "info")]

# Revisi #1, #2, #3, #4, #13:
# - Utama: Beranda, Data Akademik Mahasiswa (Data Akademik Saya / Mahasiswa Bimbingan), Peringatan Dini
# - Topik 2: Ringkasan Prediksi, Prediksi Kelulusan (Prediksi Saya u/ mhs), Mahasiswa Berisiko
# - Bimbingan Akademik: Rekap Dosen PA, Penetapan Dosen PA (khusus Kajur), Monitoring Bimbingan, Pengesahan Kartu / Kartu Bimbingan
# - Administrasi: Laporan Prodi, Manajemen Pengguna, Riwayat Audit (Kajur), Kata Sandi & Tampilan
NAV = {
    "admin": [
        ("dashboard", "Beranda", "dashboard"),
        ("mahasiswa", "Data Akademik Mahasiswa", "users"),
        ("peringatan", "Peringatan Dini", "bell"),
        ("ringkasan-prediksi", "Ringkasan Prediksi", "chart"),
        ("prediksi", "Prediksi Kelulusan", "cap"),
        ("mahasiswa-berisiko", "Mahasiswa Berisiko", "alert"),
        ("dosen", "Rekap Dosen PA", "user"),
        ("bimbingan", "Monitoring Bimbingan", "message"),
        ("konfirmasi", "Kartu Bimbingan", "check"),
        ("laporan", "Laporan Prodi", "file"),
        ("pengguna", "Manajemen Pengguna", "users"),
    ]
    + COMMON,
    "dosen": [
        ("dashboard", "Beranda", "dashboard"),
        ("mahasiswa", "Mahasiswa Bimbingan", "users"),
        ("peringatan", "Peringatan Dini", "bell"),
        ("ringkasan-prediksi", "Ringkasan Prediksi", "chart"),
        ("prediksi", "Prediksi Kelulusan", "cap"),
        ("mahasiswa-berisiko", "Mahasiswa Berisiko", "alert"),
        ("bimbingan", "Monitoring Bimbingan", "message"),
        ("konfirmasi", "Kartu Bimbingan", "check"),
        ("laporan", "Laporan", "file"),
    ]
    + COMMON,
    "mahasiswa": [
        ("dashboard", "Beranda", "dashboard"),
        ("profil", "Data Akademik Saya", "user"),
        ("peringatan", "Peringatan Dini", "bell"),
        ("prediksi", "Prediksi Saya", "cap"),
        ("bimbingan", "Bimbingan Saya", "message"),
        ("konfirmasi", "Kartu Bimbingan", "check"),
    ]
    + COMMON,
    "kajur": [
        ("dashboard", "Beranda Kajur", "dashboard"),
        ("mahasiswa", "Data Akademik Mahasiswa", "users"),
        ("peringatan", "Peringatan Dini", "bell"),
        ("ringkasan-prediksi", "Ringkasan Prediksi", "chart"),
        ("prediksi", "Prediksi Kelulusan", "cap"),
        ("mahasiswa-berisiko", "Mahasiswa Berisiko", "alert"),
        ("dosen", "Rekap Dosen PA", "user"),
        ("pa", "Penetapan Dosen PA", "check"),
        ("bimbingan", "Monitoring Bimbingan", "message"),
        ("konfirmasi", "Pengesahan Kartu Bimbingan", "check"),
        ("laporan", "Laporan Prodi", "file"),
        ("pengguna", "Manajemen Pengguna", "users"),
        ("audit", "Riwayat Audit", "database"),
        ("audit-model", "Audit Metodologi & Model", "database"),
    ]
    + COMMON,
}

# Pages retained for direct/backward-compatible URLs without duplicating sidebar menus.
EXTRA_ALLOWED_PAGES = {
    "admin": {"monitoring": "Perkembangan Studi", "prestasi": "Kegiatan & Prestasi"},
    "kajur": {"monitoring": "Perkembangan Studi", "prestasi": "Kegiatan & Prestasi"},
    "dosen": {"monitoring": "Perkembangan Studi", "prestasi": "Kegiatan & Prestasi"},
    "mahasiswa": {"monitoring": "Perkembangan Studi", "prestasi": "Kegiatan & Prestasi"},
}

for role, items in INTEGRATED_NAV.items():
    NAV[role] += items
    if role != "mahasiswa":
        NAV[role].append(("prestasi","Kegiatan & Prestasi","cap"))
