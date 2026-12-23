"""Centralized role navigation configuration."""
from integration import NAV as INTEGRATED_NAV, PAGES as INTEGRATED_PAGES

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
