"""Centralized role navigation configuration."""

T1_NAV = [
    ("ta-beranda", "Ringkasan Tugas Akhir", "dashboard"),
    ("ta-rekomendasi", "Seleksi Judul & Pembimbing", "users"),
    ("ta-monitoring", "Monitoring Tugas Akhir", "chart"),
    ("ta-jadwal", "Jadwal Ujian", "file"),
    ("ta-beban", "Kuota & Beban Dosen", "users"),
]
T4_NAV = [
    ("tren-topik", "Tren Topik TA", "chart"),
    ("cek-kemiripan", "Cek Kemiripan Judul", "file"),
    ("keselarasan-roadmap", "Roadmap Penelitian", "book"),
    ("dosen-penguji", "Dosen & Penguji", "users"),
    ("arsip-ta", "Arsip Tugas Akhir", "book"),
]
STAFF_NAV = (
    T1_NAV
    + [
        ("minat-bakat", "Pemetaan Minat Bakat", "chart"),
        ("minat-simulasi", "Uji Pemetaan Minat", "book"),
        ("optimasi-pa", "Rekomendasi PA", "users"),
        ("prestasi-detail", "Verifikasi Berkas Prestasi", "file"),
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
        ("minat-bimbingan", "Minat Mahasiswa Bimbingan", "users"),
    ]
    + T4_NAV
    + [("edom-saya", "Hasil EDOM Saya", "chart")],
    "mahasiswa": [
        ("ta-status", "Status Tugas Akhir", "book"),
        ("ta-pengajuan", "Pengajuan Judul TA", "file"),
        T1_NAV[3],
        ("minat-saya", "Minat & Bakat Saya", "chart"),
        ("prestasi-saya", "Laporan Bukti Prestasi", "file"),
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
COMMON = [("pengaturan", "Pengaturan", "settings"), ("panduan", "Panduan", "info")]
NAV = {
    "admin": [
        ("dashboard", "Beranda Admin", "dashboard"),
        ("dosen", "Rekap Dosen PA", "users"),
        ("mahasiswa", "Data Mahasiswa", "users"),
        ("monitoring", "Perkembangan Studi", "chart"),
        ("prediksi", "Estimasi Kelulusan", "cap"),
        ("peringatan", "Pusat Peringatan", "bell"),
        ("bimbingan", "Pemantauan Bimbingan", "message"),
        ("prestasi", "Kegiatan & Prestasi", "book"),
        ("konfirmasi", "Pantau Kartu Bimbingan", "file"),
        ("laporan", "Laporan Prodi", "file"),
        ("pengguna", "Manajemen Pengguna", "users"),
    ]
    + COMMON,
    "dosen": [
        ("dashboard", "Beranda", "dashboard"),
        ("mahasiswa", "Mahasiswa Bimbingan", "users"),
        ("monitoring", "Perkembangan Studi", "chart"),
        ("prediksi", "Estimasi Kelulusan", "cap"),
        ("peringatan", "Peringatan Mahasiswa", "bell"),
        ("bimbingan", "Bimbingan Akademik", "message"),
        ("prestasi", "Prestasi Mahasiswa PA", "book"),
        ("konfirmasi", "Status Kartu 4 Sesi", "file"),
        ("laporan", "Laporan", "file"),
    ]
    + COMMON,
    "mahasiswa": [
        ("dashboard", "Beranda", "dashboard"),
        ("profil", "Profil Saya", "user"),
        ("monitoring", "Perkembangan Studi", "chart"),
        ("prediksi", "Estimasi Studi Saya", "cap"),
        ("peringatan", "Peringatan Saya", "bell"),
        ("bimbingan", "Bimbingan Akademik", "message"),
        ("prestasi", "Kegiatan & Prestasi", "book"),
        ("konfirmasi", "Kartu Bimbingan", "file"),
    ]
    + COMMON,
    "kajur": [],
}
NAV["admin"].insert(2, ("pa", "Pengajuan PA", "users"))
NAV["dosen"].insert(2, ("pa", "Persetujuan PA", "users"))
NAV["mahasiswa"].insert(2, ("pa", "Penasihat Akademik", "users"))

NAV["kajur"] = (
    [("dashboard", "Beranda Kajur", "dashboard")]
    + [
        (p, "Penetapan & Pengajuan PA" if p == "pa" else label, ic)
        for p, label, ic in NAV["admin"]
        if p not in ("dashboard", "pengaturan", "panduan")
    ]
    + [
        ("audit", "Riwayat Audit Sistem", "file"),
        ("audit-model", "Audit Metodologi & Model", "database"),
    ]
    + COMMON
)

for role, items in INTEGRATED_NAV.items():
    NAV[role] += items
