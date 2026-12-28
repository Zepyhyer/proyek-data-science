-- Skema Database PostgreSQL - Proyek 4 Data Science (Revisi Dosen)
-- Mendukung Neon Cloud PostgreSQL dan PostgreSQL Lokal

CREATE TABLE IF NOT EXISTS real_dosen (
    id SERIAL PRIMARY KEY,
    nip VARCHAR(40) UNIQUE,
    nama_key VARCHAR(180) UNIQUE NOT NULL,
    nama_dosen VARCHAR(255) NOT NULL,
    status_aktif VARCHAR(40) DEFAULT 'aktif',
    asal_prodi VARCHAR(160) DEFAULT 'Teknik Informatika UHO',
    bidang_keilmuan TEXT,
    kelompok_keahlian VARCHAR(180),
    kode_kk VARCHAR(20),
    is_internal BOOLEAN DEFAULT TRUE,
    is_penguji BOOLEAN DEFAULT FALSE,
    frekuensi_menguji INTEGER DEFAULT 0,
    frekuensi_membimbing INTEGER DEFAULT 0,
    tahun_menguji_min INTEGER,
    tahun_menguji_max INTEGER,
    jumlah_publikasi INTEGER DEFAULT 0,
    sinta_id VARCHAR(40),
    sinta_score_3yr INTEGER,
    google_scholar_url TEXT,
    sinta_url TEXT,
    catatan_verifikasi TEXT,
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS real_roadmap (
    id SERIAL PRIMARY KEY,
    nomor_urut INTEGER NOT NULL,
    id_tema VARCHAR(40) UNIQUE NOT NULL,
    kelompok_keahlian VARCHAR(180) NOT NULL,
    kode_kk VARCHAR(20) NOT NULL,
    tema_prioritas TEXT NOT NULL,
    deskripsi_tema TEXT,
    kata_kunci TEXT,
    periode_roadmap VARCHAR(40),
    sumber_dokumen VARCHAR(255),
    status_data VARCHAR(50) DEFAULT 'Asli'
);

CREATE TABLE IF NOT EXISTS real_riwayat_ta (
    id SERIAL PRIMARY KEY,
    id_ta VARCHAR(40) UNIQUE NOT NULL,
    nim VARCHAR(40),
    tahun_angkatan INTEGER,
    nama_mahasiswa VARCHAR(255),
    judul_asli TEXT NOT NULL,
    judul_bersih TEXT,
    objek_terdeteksi TEXT,
    metode_terdeteksi TEXT,
    platform_terdeteksi TEXT,
    pembimbing_raw TEXT,
    pembimbing_1 VARCHAR(255),
    pembimbing_2 VARCHAR(255),
    penguji_raw TEXT,
    penguji_1 VARCHAR(255),
    penguji_2 VARCHAR(255),
    penguji_3 VARCHAR(255),
    status_ta VARCHAR(60),
    tanggal_proposal VARCHAR(60),
    tanggal_skripsi VARCHAR(60),
    tanggal_ujian VARCHAR(60),
    tahun_lulus INTEGER,
    tahun_ujian INTEGER,
    sumber_tahun VARCHAR(60)
);

CREATE TABLE IF NOT EXISTS real_riwayat_publikasi (
    id SERIAL PRIMARY KEY,
    id_publikasi VARCHAR(40) UNIQUE NOT NULL,
    nip VARCHAR(40),
    nama_key VARCHAR(180),
    nama_dosen VARCHAR(255) NOT NULL,
    judul TEXT NOT NULL,
    abstrak TEXT,
    kata_kunci TEXT,
    tahun INTEGER,
    jurnal VARCHAR(255),
    id_tema_roadmap VARCHAR(40),
    skor_roadmap DOUBLE PRECISION DEFAULT 0
);

CREATE TABLE IF NOT EXISTS real_riwayat_pengajaran (
    id SERIAL PRIMARY KEY,
    nip VARCHAR(40),
    nama_key VARCHAR(180),
    nama_dosen VARCHAR(255),
    kode_mk VARCHAR(40),
    nama_mk VARCHAR(255),
    semester INTEGER,
    tahun_akademik VARCHAR(30),
    kelas VARCHAR(80)
);

CREATE TABLE IF NOT EXISTS real_riwayat_penguji (
    id SERIAL PRIMARY KEY,
    id_ta VARCHAR(40) NOT NULL,
    nim VARCHAR(40),
    nama_mahasiswa VARCHAR(255),
    judul_ta TEXT,
    nip_dosen VARCHAR(40),
    nama_key VARCHAR(180) NOT NULL,
    nama_dosen_asli VARCHAR(255) NOT NULL,
    peran VARCHAR(40) DEFAULT 'Penguji',
    tahun_ujian INTEGER,
    tahun_lulus INTEGER,
    tahun_angkatan INTEGER
);

CREATE TABLE IF NOT EXISTS ml_hasil_ta (
    id SERIAL PRIMARY KEY,
    id_ta VARCHAR(40) UNIQUE NOT NULL,
    cluster_id INTEGER,
    nama_topik VARCHAR(255),
    kode_kk VARCHAR(20),
    x2d DOUBLE PRECISION,
    y2d DOUBLE PRECISION,
    id_tema_roadmap VARCHAR(40),
    nomor_roadmap INTEGER,
    skor_roadmap DOUBLE PRECISION DEFAULT 0,
    is_selaras_roadmap BOOLEAN DEFAULT FALSE,
    is_selaras_pembimbing BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS ml_status_tren_topik (
    id SERIAL PRIMARY KEY,
    cluster_id INTEGER UNIQUE,
    kode_topik VARCHAR(20),
    nama_topik VARCHAR(255) NOT NULL,
    kode_kk VARCHAR(20),
    kata_kunci TEXT,
    jumlah_ta INTEGER DEFAULT 0,
    proporsi_lama DOUBLE PRECISION DEFAULT 0,
    proporsi_baru DOUBLE PRECISION DEFAULT 0,
    selisih_poin DOUBLE PRECISION DEFAULT 0,
    p_value DOUBLE PRECISION,
    status_tren VARCHAR(60),
    catatan TEXT
);

CREATE TABLE IF NOT EXISTS ml_topik_peluang (
    id SERIAL PRIMARY KEY,
    nomor_urut INTEGER,
    id_tema VARCHAR(40) UNIQUE NOT NULL,
    kelompok_keahlian VARCHAR(180),
    kode_kk VARCHAR(20),
    tema_prioritas TEXT,
    deskripsi_tema TEXT,
    kata_kunci TEXT,
    jumlah_ta INTEGER DEFAULT 0,
    jumlah_publikasi INTEGER DEFAULT 0,
    status_peluang VARCHAR(80),
    skor_peluang DOUBLE PRECISION DEFAULT 0,
    dosen_selaras_json TEXT
);

CREATE TABLE IF NOT EXISTS ml_evaluasi_model (
    id SERIAL PRIMARY KEY,
    metode VARCHAR(180) UNIQUE NOT NULL,
    roc_auc VARCHAR(60),
    pr_auc VARCHAR(60),
    f1_cv VARCHAR(60),
    precision_cv DOUBLE PRECISION,
    recall_cv DOUBLE PRECISION,
    f1_30 DOUBLE PRECISION,
    precision_30 DOUBLE PRECISION,
    recall_30 DOUBLE PRECISION,
    is_utama BOOLEAN DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_ta_nim ON real_riwayat_ta (nim);
CREATE INDEX IF NOT EXISTS idx_ta_angkatan ON real_riwayat_ta (tahun_angkatan);
CREATE INDEX IF NOT EXISTS idx_ta_tahun_lulus ON real_riwayat_ta (tahun_lulus);
CREATE INDEX IF NOT EXISTS idx_pub_nama_key ON real_riwayat_publikasi (nama_key);
CREATE INDEX IF NOT EXISTS idx_pub_nip ON real_riwayat_publikasi (nip);
CREATE INDEX IF NOT EXISTS idx_penguji_nama_key ON real_riwayat_penguji (nama_key);
CREATE INDEX IF NOT EXISTS idx_dosen_nama_key ON real_dosen (nama_key);
