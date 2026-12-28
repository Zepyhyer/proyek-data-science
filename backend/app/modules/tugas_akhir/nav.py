"""Menu sidebar Topik 1 per role.

- Mahasiswa: status TA sendiri, pengajuan judul TA (otomatis keluar P1, P2, Penguji), jadwal ujian.
- Dosen: melihat jumlah & daftar TA yang dibimbing/diuji (menu Tugas Akhir), monitoring TA, jadwal ujian, profil dosen.
- Admin: seluruh 6 menu Ruang TA UHO termasuk Rekomendasi Dosen & penetapan/pengubahan pembimbing dan penguji.
"""

GROUP_LABEL = {
    "mahasiswa": "Tugas Akhir",
    "dosen": "Monitoring Tugas Akhir",
    "admin": "Tugas Akhir",
}

TOPIK1_NAV_M = [
    ("ta-status", "Status TA Saya", "book"),
    ("ta-pengajuan", "Pengajuan Judul TA", "file"),
    ("ta-jadwal", "Jadwal Ujian", "clock"),
]

TOPIK1_NAV_D = [
    ("ta-tugas-akhir", "Tugas Akhir", "book"),
    ("ta-jadwal", "Jadwal Ujian", "clock"),
    ("ta-beban", "Profil Dosen", "users"),
]

TOPIK1_NAV_A = [
    ("ta-beranda", "Beranda TA", "dashboard"),
    ("ta-rekomendasi", "Rekomendasi Dosen", "target"),
    ("ta-monitoring", "Monitoring TA", "chart"),
    ("ta-jadwal", "Jadwal Ujian", "clock"),
    ("ta-beban", "Profil Dosen", "users"),
]
