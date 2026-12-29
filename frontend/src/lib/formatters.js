export const TOPIC1_PAGES = ['ta-status', 'ta-pengajuan', 'ta-tugas-akhir', 'ta-beranda', 'ta-rekomendasi', 'ta-monitoring', 'ta-jadwal', 'ta-beban'];
export const TOPIC4_PAGES = ['tren-topik', 'cek-kemiripan', 'keselarasan-roadmap', 'dosen-penguji', 'arsip-ta'];

export const RISK = 'Melebihi ambang';
export const LOW = 'Dalam ambang';
export const OVERDUE = 'Lewat tenggat berjalan';
export const PENDING = 'Belum diprediksi';

export const STATES = ['Belum ditindaklanjuti', 'Dalam pendampingan', 'Sudah ditindaklanjuti'];
export const ROLE = { admin: 'Admin', dosen: 'Dosen PA', mahasiswa: 'Mahasiswa', kajur: 'Ketua Jurusan' };

export const fmt = (v, d = 2) => v == null ? '—' : Number(v).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = v => v == null ? '—' : fmt(v * 100, 1) + '%';
export const url = (path, params = {}) => path + '?' + new URLSearchParams(params).toString();
export const val = (x) => x == null || x === '' ? '—' : x;

export function monthName(v) {
  if (!v) return '—';
  const [y, m] = v.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export function dateTime(v) {
  if (!v) return '—';
  const [a, b] = v.split('T');
  const [y, m, d] = a.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d))) + (b ? ' · ' + b.slice(0, 5) + ' WITA' : '');
}

export function assistantSuggestions(d) {
  const p = d.page || 'dashboard';
  const role = d.u?.role || 'mahasiswa';
  const student = role === 'mahasiswa';
  const dosen = role === 'dosen';

  if (p.startsWith('ta-')) {
    if (student) {
      return [
        'Status tugas akhir & tahap saya saat ini',
        'Alur 5 tahap TA & syarat berkas Proposal sampai Wisuda',
        'Jadwal ujian tugas akhir saya',
        'Siapa pembimbing & tim penguji saya?',
        'Aturan batas durasi 90 & 180 hari serta jeda 30 hari',
        'Kenapa tombol lanjut tahap masih terkunci?',
      ];
    }
    if (dosen) {
      return [
        'Daftar mahasiswa TA bimbingan & pengujian saya',
        'Jadwal ujian tugas akhir terdekat',
        'Mahasiswa TA bimbingan saya yang melewati batas waktu',
        'Sisa kuota & beban bimbingan/penguji saya saat ini',
        'Alur penetapan pembimbing & susunan Ketua Penguji',
        'Rekap lulusan bimbingan per semester',
      ];
    }
    return [
      'Ringkasan status tugas akhir seluruh prodi',
      'Mahasiswa TA yang melewati batas waktu',
      'Pengajuan judul TA yang menunggu keputusan',
      'Jadwal ujian tugas akhir hari Jumat',
      'Dosen dengan beban bimbingan/penguji over kuota',
      'Cara atur Ketua & Anggota Penguji dan arti skor model (%)',
      'Rekap mahasiswa lulus tahun ini & per semester',
    ];
  }

  if (p.startsWith('minat-') || p === 'optimasi-pa' || p.startsWith('prestasi')) {
    if (student) {
      return [
        'Status pemetaan minat & bakat saya',
        'Status verifikasi laporan prestasi saya',
        'Cara mengisi profil minat & melapor bukti prestasi',
        'Bagaimana minat bakat terhubung dengan rekomendasi KBK/TA?',
        'Ringkasan peringatan akun saya',
        'Cek perkembangan IPK & estimasi masa studi saya',
      ];
    }
    return [
      'Ringkasan pemetaan minat & kategori KBK terbanyak',
      'Bukti prestasi mahasiswa yang menunggu verifikasi',
      'Berapa mahasiswa aktif yang belum mengisi profil minat?',
      'Cara kerja Rekomendasi Optimasi PA',
      'Daftar laporan prestasi yang sudah terverifikasi',
      'Ringkasan peringatan seluruh layanan',
    ];
  }

  if (['tren-topik', 'cek-kemiripan', 'keselarasan-roadmap', 'dosen-penguji', 'arsip-ta'].includes(p)) {
    return [
      'Ringkasan arsip TA dan kelompok tren topik riset',
      'Topik penelitian apa yang paling banyak di TI UHO?',
      'Bagaimana cara kerja Cek Kemiripan Judul TA?',
      'Riwayat pemeriksaan kemiripan judul akun saya',
      'Apakah skor kemiripan tinggi berarti plagiarisme?',
      'Panduan keselarasan roadmap penelitian KBK',
    ];
  }

  if (p.startsWith('edom')) {
    if (student) {
      return [
        'Status pengisian kuesioner EDOM saya',
        'Mata kuliah EDOM mana yang belum saya isi?',
        'Apakah pengisian EDOM bersifat anonim?',
        'Panduan skala penilaian 1 sampai 5 di EDOM',
        'Ringkasan peringatan akun saya',
        'Status tugas akhir & estimasi studi saya',
      ];
    }
    return [
      'Ringkasan hasil EDOM periode tertutup',
      'Berapa periode EDOM yang sedang terbuka saat ini?',
      'Mata kuliah dengan rata-rata skor EDOM di bawah 3,0',
      'Apa syarat minimal 5 respons & aturan anonimitas EDOM?',
      'Status partisipasi pengisian EDOM mahasiswa',
      'Ringkasan peringatan seluruh layanan',
    ];
  }

  if (['prediksi', 'monitoring', 'mahasiswa', 'bimbingan', 'pa', 'konfirmasi', 'detail', 'profil'].includes(p)) {
    if (student) {
      return [
        'Bagaimana IPK, IPS, dan SKS saya saat ini?',
        'Estimasi masa studi & perkiraan kelulusan saya',
        'Berapa sisa SKS saya untuk target 144 SKS?',
        'Jadwal & catatan bimbingan PA saya',
        'Status Kartu Bimbingan 4 Sesi saya',
        'Saran agar dapat lulus tepat waktu (<= 48 bulan)',
      ];
    }
    if (dosen) {
      return [
        'Mahasiswa bimbingan saya yang berisiko telat lulus',
        'Mahasiswa bimbingan dengan IPK di bawah 3,0',
        'Mahasiswa bimbingan yang belum pernah bimbingan PA',
        'Ringkasan estimasi lama studi mahasiswa bimbingan saya',
        'Status jadwal & Kartu Bimbingan 4 Sesi bimbingan saya',
        'Peringatan aktif mahasiswa bimbingan saya',
      ];
    }
    return [
      'Ringkasan estimasi lama studi seluruh angkatan',
      'Daftar mahasiswa berisiko telat lulus (> 48 bulan)',
      'Mahasiswa dengan IPK di bawah 3,0',
      'Estimasi lama studi angkatan 2024',
      'Perbandingan kebutuhan pendampingan per dosen PA',
      'Status Kartu Bimbingan 4 Sesi & jadwal bimbingan mendatang',
    ];
  }

  if (student) {
    return [
      'Ringkasan IPK, SKS, dan estimasi kelulusan saya',
      'Status tugas akhir & tahapan saya saat ini',
      'Peringatan & hal penting yang perlu saya tindaklanjuti',
      'Alur 5 tahap Tugas Akhir & syarat berkas',
      'Status pengisian EDOM & profil minat saya',
      'Jadwal ujian TA & bimbingan PA saya',
      'Apa saja menu & fitur yang tersedia di sini?',
    ];
  }
  if (dosen) {
    return [
      'Ringkasan peringatan mahasiswa bimbingan saya',
      'Mahasiswa bimbingan yang berisiko telat lulus',
      'Daftar mahasiswa TA bimbingan & pengujian saya',
      'Jadwal ujian tugas akhir terdekat',
      'Sisa kuota bimbingan & penguji saya saat ini',
      'Ringkasan hasil EDOM saya',
    ];
  }
  return [
    'Ringkasan peringatan aktif seluruh 5 layanan',
    'Mahasiswa TA yang melewati batas waktu',
    'Pengajuan judul TA menunggu keputusan',
    'Daftar mahasiswa berisiko telat lulus (> 48 bulan)',
    'Dosen dengan beban bimbingan/penguji over kuota',
    'Ringkasan hasil EDOM & pemetaan minat prodi',
    'Jelaskan fitur & alur kerja sistem akademik TI UHO',
  ];
}
