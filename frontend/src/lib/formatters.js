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
  const p = d.page;
  const student = d.u.role === 'mahasiswa';
  if (p.startsWith('ta-')) return ['Bagaimana status tugas akhir?', 'Jadwal ujian tugas akhir'];
  if (p.startsWith('minat-') || p === 'optimasi-pa' || p.startsWith('prestasi-')) return ['Ringkasan pemetaan minat', 'Bukti prestasi menunggu verifikasi'];
  if (['tren-topik', 'cek-kemiripan', 'keselarasan-roadmap', 'dosen-penguji', 'arsip-ta'].includes(p)) return ['Ringkasan arsip TA dan kemiripan', 'Tren topik dan roadmap'];
  if (p.startsWith('edom')) return [student ? 'Status pengisian EDOM saya' : 'Ringkasan hasil EDOM', 'Peringatan EDOM'];
  if (p === 'prediksi') return student ? ['Estimasi saya', 'IPK saya'] : ['Estimasi lama studi angkatan 2024', 'Mahasiswa berisiko'];
  return ['Ringkasan peringatan seluruh layanan', student ? 'Status tugas akhir saya' : 'Ringkasan pemetaan minat', 'Hasil EDOM', 'Kemiripan judul TA', 'Estimasi kelulusan'];
}
