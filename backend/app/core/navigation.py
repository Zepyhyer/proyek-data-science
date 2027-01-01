"""Centralized role navigation configuration."""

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
        ("beasiswa", "Pendataan Beasiswa", "cap"),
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
        ("beasiswa-saya", "Beasiswa Saya", "file"),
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
NAV = {
    "admin": [
        ("dashboard", "Beranda Admin", "dashboard"),
        ("dosen", "Rekap Dosen PA", "user"),
        ("mahasiswa", "Data Mahasiswa", "users"),
        ("monitoring", "Perkembangan Studi", "chart"),
        ("prediksi", "Estimasi Kelulusan", "cap"),
        ("peringatan", "Pusat Peringatan", "bell"),
        ("bimbingan", "Pemantauan Bimbingan", "message"),
        ("prestasi", "Kegiatan & Prestasi", "cap"),
        ("konfirmasi", "Pantau Kartu Bimbingan", "check"),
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
        ("bimbingan", "Bimbingan & Kartu 4 Sesi", "message"),
        ("prestasi", "Prestasi Mahasiswa PA", "cap"),
        ("konfirmasi", "Status Kartu 4 Sesi", "check"),
        ("laporan", "Laporan", "file"),
    ]
    + COMMON,
    "mahasiswa": [
        ("dashboard", "Beranda", "dashboard"),
        ("profil", "Profil & Biodata", "user"),
        ("monitoring", "Perkembangan Studi", "chart"),
        ("prediksi", "Estimasi Studi Saya", "cap"),
        ("peringatan", "Peringatan Saya", "bell"),
        ("bimbingan", "Bimbingan Akademik", "message"),
        ("prestasi", "Kegiatan & Prestasi", "cap"),
        ("konfirmasi", "Kartu Bimbingan (4 Sesi)", "check"),
    ]
    + COMMON,
    "kajur": [],
}
NAV["admin"].insert(2, ("pa", "Pengajuan PA", "check"))
NAV["dosen"].insert(2, ("pa", "Persetujuan PA", "check"))
NAV["mahasiswa"].insert(2, ("pa", "Penasihat Akademik", "users"))

NAV["kajur"] = (
    [("dashboard", "Beranda Kajur", "dashboard")]
    + [
        (
            p,
            "Penetapan & Pengajuan PA" if p == "pa" else ("Pengesahan Kartu 4 Sesi" if p == "konfirmasi" else label),
            ic,
        )
        for p, label, ic in NAV["admin"]
        if p not in ("dashboard", "pengaturan", "panduan")
    ]
    + [
        ("audit", "Riwayat Audit Sistem", "database"),
        ("audit-model", "Audit Metodologi & Model", "database"),
    ]
    + COMMON
)

for role, items in INTEGRATED_NAV.items():
    NAV[role] += items
