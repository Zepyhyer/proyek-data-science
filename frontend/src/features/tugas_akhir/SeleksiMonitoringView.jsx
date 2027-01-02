import React from 'react';
import { createPortal } from 'react-dom';
import {
  ColumnFilter,
  ColumnSort,
  ColumnSortMultiFilter,
  Empty,
  KBK_LABEL,
  KbkBadge,
  KomisiDocsChecklist,
  Loader,
  Loader3D,
  NoteStrip,
  PAGE,
  Pagination,
  PengujiEyeButton,
  Person,
  Pill,
  ProposalDocsChecklist,
  ROLES_LABEL,
  RiwayatPerubahan,
  SkripsiDocsChecklist,
  StyledSelect,
  SuratBadges,
  TimDosenGrid,
  YudisiumDocsChecklist,
  dash,
  dateTimeId,
  downloadCsv,
  initials,
  isRestrictedKetuaPenguji,
  kategoriKind,
  matchPhoneQuery,
  notifySuccess,
  num,
  unique,
  useSection,
} from './TugasAkhirShared.jsx';

const TITLE_PREVIEW_MAX = 56;
function trimTitle(text, max = TITLE_PREVIEW_MAX) {
  const s = String(text || '').trim();
  if (s.length <= max) return {text: s, long: false};
  const cut = s.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  const clean = lastSpace > max * 0.55 ? cut.slice(0, lastSpace) : cut;
  return {text: clean.replace(/[,.;:-]+$/, ''), long: true};
}

/* ------------------------------------------- 3. rekomendasi dosen (admin) */
export function Rekomendasi({d, ui}) {
  const opsi = useSection('opsi');

  // Daftar judul mahasiswa & editor edit pembimbing/penguji
  const [liveSubs, setLiveSubs] = React.useState(null);
  const [liveDosen, setLiveDosen] = React.useState(null);
  const [qSub, setQSub] = React.useState('');
  const [subFilter, setSubFilter] = React.useState('Semua');
  const [kbkSub, setKbkSub] = React.useState('');
  const [subPage, setSubPage] = React.useState(1);

  const [editing, setEditing] = React.useState(null);
  const [editForm, setEditForm] = React.useState({p1: '', p2: '', penguji: [], catatan: ''});
  const [editTab, setEditTab] = React.useState('P1'); // saran rekomendasi untuk editor
  const [editRec, setEditRec] = React.useState({busy: false, error: '', data: null});
  const [saving, setSaving] = React.useState(false);
  const [quickBusyId, setQuickBusyId] = React.useState(null);
  const [saveMsg, setSaveMsg] = React.useState('');
  const [saveErr, setSaveErr] = React.useState('');
  const [tableMsg, setTableMsg] = React.useState('');
  const [copied, setCopied] = React.useState(false);
  const [rejectModalItem, setRejectModalItem] = React.useState(null);
  const [rejectReason, setRejectReason] = React.useState('');
  const [rejectErr, setRejectErr] = React.useState('');
  const [rejecting, setRejecting] = React.useState(false);
  const [judulModalItem, setJudulModalItem] = React.useState(null);

  React.useEffect(() => {
    if (!judulModalItem) return;
    const onKey = e => {
      if (e.key === 'Escape') setJudulModalItem(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [judulModalItem]);

  React.useEffect(() => {
    if (opsi.data?.pengajuan) setLiveSubs(opsi.data.pengajuan);
    if (opsi.data?.dosen) setLiveDosen(opsi.data.dosen);
  }, [opsi.data]);

  React.useEffect(() => {
    if (!rejectModalItem) return;
    const onKey = e => {
      if (e.key === 'Escape' && !rejecting) setRejectModalItem(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [rejectModalItem, rejecting]);

  async function fetchRecommend(payload) {
    const r = await fetch('/api/topik1/rekomendasi', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d.csrf},
      body: JSON.stringify(payload),
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(out.detail || out.error || 'Gagal memproses rekomendasi.');
    return out;
  }

  async function runEditSuggestion(item, roleKind, curForm) {
    setEditTab(roleKind);
    setEditRec({busy: true, error: '', data: null});
    const body = {
      title: item.judul,
      abstract: item.abstrak || '',
      role: roleKind,
      kbk: roleKind === 'P1' ? item.kbk_pilihan || '' : '',
      top_k: 6,
      filter_quota: false,
      balance: 0.25,
      prioritize_homebase: true,
    };
    if (roleKind !== 'P1') body.p1 = curForm.p1;
    if (roleKind === 'Penguji') body.p2 = curForm.p2;
    try {
      const out = await fetchRecommend(body);
      setEditRec({busy: false, error: '', data: out});
    } catch (err) {
      setEditRec({busy: false, error: err.message, data: null});
    }
  }

  function openRejectModal(item, prefill = '') {
    const initialNote =
      prefill && prefill.trim()
        ? prefill
        : item.status === 'Ditolak'
          ? item.catatan || ''
          : '';
    setRejectModalItem(item);
    setRejectReason(initialNote);
    setRejectErr('');
    setTimeout(() => {
      document.getElementById('t1-reject-modal-input')?.focus();
    }, 50);
  }

  function openEditor(item) {
    const initForm = {
      p1: item.p1_key || '',
      p2: item.p2_key || '',
      penguji: (item.penguji_keys_list || []).slice(0, 3),
      catatan: item.status === 'Ditolak' ? '' : item.catatan || '',
    };
    setEditing(item);
    setEditForm(initForm);
    setSaveMsg('');
    setSaveErr('');
    setTableMsg('');
    setCopied(false);
    runEditSuggestion(item, 'P1', initForm);
    setTimeout(() => {
      document.getElementById('t1-editor-panel')?.scrollIntoView({behavior: 'smooth', block: 'start'});
    }, 60);
  }

  function pickFromSuggestion(key) {
    setSaveMsg('');
    setSaveErr('');
    if (editTab === 'P1') {
      const next = {
        ...editForm,
        p1: key,
        p2: editForm.p2 === key ? '' : editForm.p2,
        penguji: editForm.penguji.filter(k => k !== key),
      };
      setEditForm(next);
      if (editing) runEditSuggestion(editing, 'P2', next);
    } else if (editTab === 'P2') {
      const next = {
        ...editForm,
        p2: key,
        penguji: editForm.penguji.filter(k => k !== key),
      };
      setEditForm(next);
    } else if (editTab === 'Penguji') {
      if (isRestrictedKetuaPenguji(key) && editForm.penguji.length === 0) {
        setSaveErr('Dosen ini hanya dapat bertugas sebagai Anggota Penguji — pilih Ketua Penguji terlebih dahulu.');
        return;
      }
      setEditForm(prev => {
        if (prev.penguji.includes(key)) {
          const rest = prev.penguji.filter(k => k !== key);
          if (rest.length > 0 && isRestrictedKetuaPenguji(rest[0])) {
            const eligIdx = rest.findIndex(k => !isRestrictedKetuaPenguji(k));
            if (eligIdx > 0) {
              const promoted = rest.splice(eligIdx, 1)[0];
              rest.unshift(promoted);
            }
          }
          return {...prev, penguji: rest};
        }
        if (prev.penguji.length >= 3) return {...prev, penguji: [...prev.penguji.slice(0, 2), key]};
        return {...prev, penguji: [...prev.penguji, key]};
      });
    }
  }

  async function quickApprovePembimbing(item) {
    if (!item?.p1_key || !item?.p2_key) {
      openEditor(item);
      return;
    }
    setQuickBusyId(item.id);
    setSaveMsg('');
    setSaveErr('');
    setTableMsg('');
    try {
      const r = await fetch('/api/topik1/pengajuan/' + item.id + '/tetapkan', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d.csrf},
        body: JSON.stringify({p1: item.p1_key, p2: item.p2_key, penguji: [], catatan: ''}),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal menetapkan pembimbing.');
      setLiveSubs(out.items || []);
      if (out.dosen) setLiveDosen(out.dosen);
      if (editing?.id === item.id) {
        setEditing(null);
      }
      const msg =
        'Pembimbing 1 (' +
        item.p1_nama +
        ') & Pembimbing 2 (' +
        item.p2_nama +
        ') untuk ' +
        item.nama +
        ' berhasil ditetapkan dan kini tampil di akun mahasiswa.';
      setTableMsg(msg);
      notifySuccess('Pembimbing Berhasil Ditetapkan', msg);
    } catch (err) {
      setSaveErr(err.message);
      setTableMsg('');
    } finally {
      setQuickBusyId(null);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setSaving(true);
    setSaveMsg('');
    setSaveErr('');
    try {
      const isStage2 = editing.status === 'Ditetapkan';
      const cleanPenguji = isStage2
        ? editForm.penguji.filter(k => k && k !== editForm.p1 && k !== editForm.p2).slice(0, 3)
        : [];
      const payload = {p1: editForm.p1, p2: editForm.p2, penguji: cleanPenguji, catatan: editForm.catatan};
      const r = await fetch('/api/topik1/pengajuan/' + editing.id + '/tetapkan', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d.csrf},
        body: JSON.stringify(payload),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal menyimpan perubahan.');
      const wasRejected = editing.status === 'Ditolak';
      const targetNama = editing.nama;
      setLiveSubs(out.items || []);
      if (out.dosen) setLiveDosen(out.dosen);
      setEditing(null);
      setSaveMsg('');
      setSaveErr('');
      const msg = wasRejected
        ? 'Pengajuan judul ' + targetNama + ' diterima kembali dan Pembimbing 1 & 2 berhasil ditetapkan.'
        : cleanPenguji.length > 0
          ? 'Tim Penguji untuk ' + targetNama + ' berhasil disimpan.'
          : 'Pembimbing 1 & 2 untuk ' + targetNama + ' berhasil ditetapkan dan langsung tampil di akun mahasiswa.';
      setTableMsg(msg);
      notifySuccess(cleanPenguji.length > 0 ? 'Tim Penguji Disimpan' : 'Pembimbing Ditetapkan', msg);
      setRejectModalItem(null);
    } catch (err) {
      setSaveErr(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function confirmReject(e) {
    if (e) e.preventDefault();
    const target = rejectModalItem;
    if (!target) return;
    if (rejectReason.trim().length < 3) {
      setRejectErr('Catatan penolakan wajib diisi minimal 3 karakter agar mahasiswa mengetahui perbaikan yang diperlukan.');
      return;
    }
    setRejecting(true);
    setRejectErr('');
    setSaveMsg('');
    setSaveErr('');
    setTableMsg('');
    try {
      const r = await fetch('/api/topik1/pengajuan/' + target.id + '/tolak', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d.csrf},
        body: JSON.stringify({alasan: rejectReason.trim()}),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal menolak pengajuan judul.');
      setLiveSubs(out.items || []);
      if (out.dosen) setLiveDosen(out.dosen);
      if (out.item && editing?.id === target.id) {
        setEditing(out.item);
      }
      const msg =
        target.status === 'Ditolak'
          ? 'Catatan penolakan untuk ' + target.nama + ' berhasil diperbarui.'
          : 'Pengajuan judul ' + target.nama + ' telah ditolak beserta catatan perbaikan. Mahasiswa dapat langsung merevisi melalui Status Tugas Akhir.';
      setRejectModalItem(null);
      setRejectReason('');
      if (editing?.id === target.id) {
        setSaveMsg(msg);
      } else {
        setTableMsg(msg);
      }
      notifySuccess(target.status === 'Ditolak' ? 'Catatan Penolakan Diperbarui' : 'Pengajuan Ditolak', msg);
    } catch (err) {
      setRejectErr(err.message);
    } finally {
      setRejecting(false);
    }
  }

  async function quickMarkLulus(item) {
    if (!item || !item.bisa_tandai_lulus) return;
    setQuickBusyId(item.id);
    setSaveErr('');
    setSaveMsg('');
    setTableMsg('');
    try {
      const r = await fetch('/api/topik1/monitoring/' + encodeURIComponent(item.nim) + '/lulus', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d.csrf},
        body: '{}',
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal menandai mahasiswa lulus.');
      const rOpsi = await fetch('/api/topik1/opsi', {credentials: 'same-origin', headers: {Accept: 'application/json'}});
      const oData = await rOpsi.json().catch(() => ({}));
      if (oData.pengajuan) {
        setLiveSubs(oData.pengajuan);
        if (editing?.id === item.id) {
          const fresh = oData.pengajuan.find(x => x.id === item.id);
          if (fresh) setEditing(fresh);
        }
      }
      if (oData.dosen) setLiveDosen(oData.dosen);
      const msg = item.nama + ' (' + item.nim + ') telah disahkan Lulus / Wisuda. Seluruh progres tahapan kini 100% selesai.';
      setTableMsg(msg);
      notifySuccess('Mahasiswa Disahkan Lulus / Wisuda', msg);
    } catch (err) {
      setSaveErr(err.message);
    } finally {
      setQuickBusyId(null);
    }
  }

  const roleList = [
    ['P1', 'Pembimbing 1'],
    ['P2', 'Pembimbing 2'],
    ['Penguji', 'Penguji'],
  ];

  return (
    <Loader state={opsi}>
      {o => {
        const subs = liveSubs ?? o.pengajuan ?? [];
        const profiles = liveDosen ?? o.dosen ?? [];
        const nameOf = key => profiles.find(p => p.key === key)?.Dosen || key;
        const autoCount = subs.filter(x => x.status === 'Otomatis' || x.status === 'Menunggu').length;
        const doneCount = subs.filter(x => x.status === 'Ditetapkan').length;
        const rejectCount = subs.filter(x => x.status === 'Ditolak').length;

        const filteredSubs = subs.filter(item => {
          if (subFilter === 'Otomatis' && item.status !== 'Otomatis' && item.status !== 'Menunggu') return false;
          if (subFilter === 'Ditetapkan' && item.status !== 'Ditetapkan') return false;
          if (subFilter === 'Ditolak' && item.status !== 'Ditolak') return false;
          if (kbkSub && (item.kbk_pilihan || item.kbk_prediksi) !== kbkSub) return false;
          if (!qSub.trim()) return true;
          const ql = qSub.trim().toLowerCase();
          return (
            [item.nama, item.nim, item.hp, item.judul, item.p1_nama, item.p2_nama, item.penguji_nama, item.catatan].some(v =>
              String(v ?? '')
                .toLowerCase()
                .includes(ql)
            ) || matchPhoneQuery(item.hp, qSub)
          );
        });
        const hasSubFilter = !!(qSub || kbkSub || subFilter !== 'Semua');
        const subPages = Math.max(1, Math.ceil(filteredSubs.length / PAGE));
        const sp = Math.min(subPage, subPages);

        const setEditPengujiSlot = (idx, val) => {
          setEditForm(prev => {
            const arr = [prev.penguji[0] || '', prev.penguji[1] || '', prev.penguji[2] || ''];
            arr[idx] = val;
            return {...prev, penguji: arr.filter(Boolean)};
          });
          setSaveMsg('');
          setSaveErr('');
        };

        const dosenOptLabel = (p, roleKey) => {
          const cap =
            roleKey === 'P1'
              ? (p.Kapasitas_P1 ?? 8)
              : roleKey === 'P2'
                ? (p.Kapasitas_P2 ?? 8)
                : roleKey === 'Ketua_Penguji'
                  ? (p.Kapasitas_Ketua_Penguji ?? 8)
                  : (p.Kapasitas_Anggota_Penguji ?? p.Kapasitas_Penguji ?? 8);
          const used =
            roleKey === 'P1'
              ? (p.P1 || 0)
              : roleKey === 'P2'
                ? (p.P2 || 0)
                : roleKey === 'Ketua_Penguji'
                  ? (p.Ketua_Penguji || 0)
                  : (p.Anggota_Penguji ?? ((p.Anggota_Penguji_1 || 0) + (p.Anggota_Penguji_2 || 0)));
          const over = Math.max(0, used - cap);
          const sisa = Math.max(0, cap - used);
          const suffix =
            over > 0
              ? used + '/' + cap + ' · OVER +' + over
              : used >= cap
                ? used + '/' + cap + ' · PENUH (jadi OVER jika ditambah)'
                : used + '/' + cap + ' · sisa ' + sisa;
          return p.Dosen + ' · ' + (p.Homebase ? 'TI' : 'Nonbase') + ' (' + suffix + ')';
        };

        const editorOverWarnings = (() => {
          if (!editing) return [];
          const warns = [];
          const check = (key, roleKey, label, prevAssigned) => {
            if (!key) return;
            const prof = profiles.find(p => p.key === key);
            if (!prof) return;
            const cap =
              roleKey === 'P1'
                ? (prof.Kapasitas_P1 ?? 8)
                : roleKey === 'P2'
                  ? (prof.Kapasitas_P2 ?? 8)
                  : roleKey === 'Ketua_Penguji'
                    ? (prof.Kapasitas_Ketua_Penguji ?? 8)
                    : (prof.Kapasitas_Anggota_Penguji ?? prof.Kapasitas_Penguji ?? 8);
            const used =
              roleKey === 'P1'
                ? (prof.P1 || 0)
                : roleKey === 'P2'
                  ? (prof.P2 || 0)
                  : roleKey === 'Ketua_Penguji'
                    ? (prof.Ketua_Penguji || 0)
                    : (prof.Anggota_Penguji ?? ((prof.Anggota_Penguji_1 || 0) + (prof.Anggota_Penguji_2 || 0)));
            const nextUsed = prevAssigned && editing.status !== 'Ditolak' ? used : used + 1;
            if (nextUsed > cap) {
              warns.push(label + ': ' + prof.Dosen + ' (' + nextUsed + '/' + cap + ' · OVER +' + (nextUsed - cap) + ')');
            }
          };
          check(editForm.p1, 'P1', 'Pembimbing 1', editForm.p1 === editing.p1_key);
          check(editForm.p2, 'P2', 'Pembimbing 2', editForm.p2 === editing.p2_key);
          const prevList = editing.penguji_keys_list || [];
          editForm.penguji
            .filter(k => k && k !== editForm.p1 && k !== editForm.p2)
            .forEach((k, i) => {
              const rKey = i === 0 ? 'Ketua_Penguji' : 'Anggota_Penguji';
              const rLbl = i === 0 ? 'Ketua Penguji' : 'Anggota Penguji ' + i;
              const prevSame = i === 0 ? prevList[0] === k : prevList.slice(1).includes(k);
              check(k, rKey, rLbl, prevSame);
            });
          return warns;
        })();

        function copyText(titleText, studentInfo, p1k, p2k, pList) {
          const names = pList.filter(k => k && k !== p1k && k !== p2k).map(nameOf);
          const text =
            'Penetapan Pembimbing & Penguji TA TI UHO\n' +
            (studentInfo ? 'Mahasiswa: ' + studentInfo + '\n' : '') +
            'Judul: ' + (titleText || '-') + '\n' +
            'Pembimbing 1: ' + nameOf(p1k) + '\n' +
            'Pembimbing 2 (Pendamping): ' + nameOf(p2k) + '\n' +
            (names.length ? 'Penguji: ' + names.join(' / ') : '');
          navigator.clipboard?.writeText(text);
          setCopied(true);
        }

        return (
          <>
            <div className="stats">
              <ui.Stat name="Total judul masuk" v={num(subs.length)} icon="file" color="blue" sub="Diajukan mahasiswa" />
              <ui.Stat name="Menunggu Pengesahan" v={num(autoCount)} icon="target" color="gold" sub="Menunggu penetapan pembimbing" />
              <ui.Stat name="Sudah Ditetapkan" v={num(doneCount)} icon="check" color="green" sub="Pembimbing disahkan Prodi" />
              <ui.Stat name="Ditolak Prodi" v={num(rejectCount)} icon="alert" color="red" sub="Perlu revisi / ajukan ulang" />
            </div>

            {editing && (
              <div id="t1-editor-panel" className="t1-recomm-grid">
                <ui.Card
                  title={<><ui.Icon name="settings" /> Kelola Pengajuan, Pembimbing &amp; Penguji</>}
                  sub={editing.nama + ' (' + editing.nim + (editing.angkatan ? ' · Angkatan ' + editing.angkatan : '') + ')'}
                  action={
                    <button
                      type="button"
                      className="btn soft small"
                      onClick={() => {
                        setEditing(null);
                      }}
                    >
                      Tutup Editor
                    </button>
                  }
                >
                  <div className="t1-active-sub t1-mb">
                    <div>
                      <small>Judul Tugas Akhir Mahasiswa</small>
                      <b>{editing.judul}</b>
                      {editing.abstrak && <small className="t1-mt-sm">{editing.abstrak}</small>}
                      <SuratBadges item={editing} ui={ui} />
                    </div>
                    <KbkBadge value={editing.kbk_pilihan || editing.kbk_prediksi} />
                  </div>

                  {editing.status === 'Ditolak' && (
                    <div className="t1-reject-notice t1-mb" role="status">
                      <ui.Icon name="alert" />
                      <div>
                        <b>Status saat ini: Ditolak {editing.ditetapkan_oleh || 'Prodi'}</b>
                        <p>
                          Catatan penolakan: {editing.catatan || '—'}. Anda dapat memperbarui catatan penolakan, atau pilih Pembimbing &amp; Penguji lalu klik{' '}
                          <b>Terima Kembali &amp; Simpan</b> untuk mengaktifkannya kembali.
                        </p>
                      </div>
                    </div>
                  )}

                  {editing.status !== 'Ditolak' && editing.direvisi && editing.catatan_penolakan_terakhir && (
                    <div className="t1-note-strip t1-mb" role="status">
                      <ui.Icon name="info" />
                      <span>
                        <b>Revisi ke-{editing.jumlah_revisi} dari mahasiswa.</b> Catatan penolakan sebelumnya ({editing.ditolak_terakhir_oleh || 'Prodi'}):{' '}
                        {editing.catatan_penolakan_terakhir}
                      </span>
                    </div>
                  )}

                  <div className="t1-form-stack">
                    <TimDosenGrid
                      p1={nameOf(editForm.p1)}
                      p2={nameOf(editForm.p2)}
                      pengujiList={editForm.penguji.filter(k => k && k !== editForm.p1 && k !== editForm.p2).map(nameOf)}
                    />

                    {editing.status === 'Ditetapkan' ? (
                      <div className="t1-locked-box" role="status">
                        <div className="t1-locked-head">
                          <span className="t1-locked-badge">Pembimbing Terkunci</span>
                          <small>Pembimbing 1 &amp; 2 sudah ditetapkan dan tidak dapat diubah lagi.</small>
                        </div>
                        <div className="t1-locked-pair">
                          <div>
                            <small>Pembimbing 1 (Utama)</small>
                            <b>{nameOf(editForm.p1) || editing.p1_nama || '—'}</b>
                          </div>
                          <div>
                            <small>Pembimbing 2 (Pendamping)</small>
                            <b>{nameOf(editForm.p2) || editing.p2_nama || '—'}</b>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="t1-edit-grid">
                        <div className="t1-field">
                          <span className="t1-field-label">Pembimbing 1 (Utama)</span>
                          <StyledSelect
                            variant="form"
                            searchable
                            wide
                            ariaLabel="Pembimbing 1 (Utama)"
                            menuTitle="Pilih Pembimbing 1"
                            searchPlaceholder="Cari nama dosen…"
                            value={editForm.p1}
                            options={[
                              {value: '', label: 'Pilih Pembimbing 1'},
                              ...profiles.map(p => ({value: p.key, label: dosenOptLabel(p, 'P1')})),
                            ]}
                            onChange={v => {
                              setEditForm(x => ({
                                ...x,
                                p1: v,
                                p2: x.p2 === v ? '' : x.p2,
                                penguji: x.penguji.filter(k => k !== v),
                              }));
                              setSaveMsg('');
                              setSaveErr('');
                            }}
                          />
                        </div>

                        <div className="t1-field">
                          <span className="t1-field-label">Pembimbing 2 (Pendamping)</span>
                          <StyledSelect
                            variant="form"
                            searchable
                            wide
                            ariaLabel="Pembimbing 2 (Pendamping)"
                            menuTitle="Pilih Pembimbing 2"
                            searchPlaceholder="Cari nama dosen…"
                            value={editForm.p2}
                            options={[
                              {value: '', label: 'Pilih Pembimbing 2'},
                              ...profiles
                                .filter(p => p.key !== editForm.p1)
                                .map(p => ({value: p.key, label: dosenOptLabel(p, 'P2')})),
                            ]}
                            onChange={v => {
                              setEditForm(x => ({...x, p2: v, penguji: x.penguji.filter(k => k !== v)}));
                              setSaveMsg('');
                              setSaveErr('');
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {editing.status === 'Ditetapkan' ? (
                      <>
                        <small className="muted">
                          Tahap 2 — Tim Penguji (1 Ketua Penguji + hingga 2 Anggota Penguji; Ketua Penguji dipilih otomatis berdasarkan skor kecocokan tertinggi dan beban menguji paling sedikit, dapat disesuaikan oleh Kajur).
                        </small>
                        <div className="t1-penguji-selects">
                          {[0, 1, 2].map(idx => {
                            const curVal = editForm.penguji[idx] || '';
                            const slotLabel = idx === 0 ? 'Ketua Penguji' : 'Anggota Penguji ' + idx;
                            const taken = new Set([editForm.p1, editForm.p2, ...editForm.penguji.filter((_, j) => j !== idx)]);
                            return (
                              <div className="t1-field" key={idx}>
                                <span className="t1-field-label">{slotLabel}</span>
                                <StyledSelect
                                  variant="form"
                                  searchable
                                  wide
                                  ariaLabel={slotLabel}
                                  menuTitle={'Pilih ' + slotLabel}
                                  searchPlaceholder="Cari nama dosen…"
                                  value={curVal}
                                  options={[
                                    {value: '', label: '(Kosongkan)'},
                                    ...profiles
                                      .filter(p => !taken.has(p.key) && (idx !== 0 || (p.bisa_ketua_penguji !== false && !isRestrictedKetuaPenguji(p.key || p.Dosen))))
                                      .map(p => ({value: p.key, label: dosenOptLabel(p, idx === 0 ? 'Ketua_Penguji' : 'Anggota_Penguji')})),
                                  ]}
                                  onChange={v => setEditPengujiSlot(idx, v)}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <div className="t1-note-strip" role="status">
                        <ui.Icon name="info" />
                        <span>
                          <b>Tahap 1 — Penetapan Pembimbing:</b> Tim Penguji belum ditetapkan pada tahap ini dan baru dapat ditambahkan setelah Pembimbing 1 &amp; 2 disahkan.
                        </span>
                      </div>
                    )}

                    <ProposalDocsChecklist item={editing} ui={ui} defaultOpen={(editing.berkas_proposal_count || 0) > 0} />
                    <KomisiDocsChecklist item={editing} ui={ui} defaultOpen={(editing.berkas_komisi_count || 0) > 0} />
                    <SkripsiDocsChecklist item={editing} ui={ui} defaultOpen={(editing.berkas_skripsi_count || 0) > 0} />
                    <YudisiumDocsChecklist item={editing} ui={ui} defaultOpen={(editing.berkas_yudisium_count || 0) > 0} />

                    {editing.sudah_lulus ? (
                      <div className="flash" role="status">
                        <b>Mahasiswa sudah berstatus Lulus / Wisuda ✓</b>
                        {editing.lulus_oleh ? ' (disahkan oleh ' + editing.lulus_oleh + ').' : '.'}
                      </div>
                    ) : editing.status === 'Ditetapkan' && editing.tahap_pengajuan === 'Yudisium / Kelulusan' ? (
                      <div className={editing.bisa_tandai_lulus ? 'flash' : 't1-stage-lock-hint'} role="status">
                        <span>
                          {editing.bisa_tandai_lulus
                            ? 'Ujian Skripsi sudah selesai & seluruh berkas Yudisium lengkap (5/5). Mahasiswa siap ditandai Lulus / Wisuda.'
                            : editing.alasan_belum_lulus}
                        </span>
                        {editing.bisa_tandai_lulus && (
                          <button
                            type="button"
                            className="btn t1-btn-fix small"
                            style={{marginLeft: 'auto'}}
                            disabled={quickBusyId === editing.id || saving}
                            onClick={() => quickMarkLulus(editing)}
                          >
                            {quickBusyId === editing.id ? 'Menyimpan…' : 'Tandai Lulus / Wisuda'}
                          </button>
                        )}
                      </div>
                    ) : null}

                    <label className="t1-field">
                      <span>
                        Catatan untuk mahasiswa <span className="muted">(opsional)</span>
                      </span>
                      <input
                        name="edit_catatan"
                        type="text"
                        maxLength={1000}
                        value={editForm.catatan}
                        onChange={e => {
                          setEditForm(x => ({...x, catatan: e.target.value}));
                          setSaveMsg('');
                          setSaveErr('');
                        }}
                        placeholder="Contoh: Pembimbing 2 disesuaikan dengan bidang keahlian dan kuota."
                      />
                    </label>

                    {editorOverWarnings.length > 0 && (
                      <div className="t1-over-notice" role="status">
                        <ui.Icon name="alert" />
                        <div>
                          <b>Peringatan Kuota Semester (Soft Limit · Tetap Bisa Disimpan)</b>
                          <p>
                            Dosen berikut melebihi batas kuota dan akan diberi tanda <b>OVER</b>: {editorOverWarnings.join(' · ')}.
                          </p>
                        </div>
                      </div>
                    )}

                    {saveErr && <div className="error" role="alert">{saveErr}</div>}
                    {saveMsg && <div className="flash" role="status">{saveMsg}</div>}

                    <div className="t1-actions">
                      <button
                        type="button"
                        className="btn primary"
                        disabled={saving || rejecting || !editForm.p1 || !editForm.p2}
                        onClick={saveEdit}
                      >
                        <ui.Icon name="check" />{' '}
                        {saving
                          ? 'Menyimpan…'
                          : editing.status === 'Ditolak'
                            ? 'Terima Kembali & Tetapkan Pembimbing'
                            : editing.status === 'Ditetapkan'
                              ? 'Simpan Tim Penguji'
                              : 'Tetapkan Pembimbing'}
                      </button>
                      {editing.status !== 'Ditolak' && (
                        <button
                          type="button"
                          className="btn soft"
                          onClick={() =>
                            copyText(editing.judul, editing.nama + ' (' + editing.nim + ')', editForm.p1, editForm.p2, editForm.penguji)
                          }
                        >
                          <ui.Icon name="file" /> {copied ? 'Ringkasan disalin' : 'Salin ringkasan'}
                        </button>
                      )}
                      {editing.status !== 'Ditetapkan' && (
                        <button
                          type="button"
                          className="btn t1-btn-danger"
                          disabled={saving || rejecting}
                          onClick={() => openRejectModal(editing, editing.status === 'Ditolak' ? editing.catatan || '' : editForm.catatan)}
                        >
                          <ui.Icon name="alert" /> {editing.status === 'Ditolak' ? 'Ubah Catatan Penolakan' : 'Tolak & Beri Catatan'}
                        </button>
                      )}
                    </div>

                    <RiwayatPerubahan items={editing.riwayat} />
                  </div>
                </ui.Card>

                <aside className="t1-recomm-aside" aria-live="polite">
                  <div className="v6-tabs" role="tablist" aria-label="Saran rekomendasi untuk judul mahasiswa">
                    {roleList
                      .filter(([rk]) => rk !== 'Penguji' || editing.status === 'Ditetapkan')
                      .map(([rk, rl]) => (
                        <button
                          key={rk}
                          type="button"
                          role="tab"
                          aria-selected={editTab === rk}
                          className={'btn ' + (editTab === rk ? 'primary' : 'soft')}
                          disabled={(rk !== 'P1' && !editForm.p1) || (rk === 'Penguji' && !editForm.p2)}
                          onClick={() => runEditSuggestion(editing, rk, editForm)}
                        >
                          Saran {rl}
                        </button>
                      ))}
                  </div>

                  {editRec.busy ? (
                    <Loader3D compact />
                  ) : editRec.error ? (
                    <div className="error" role="alert">{editRec.error}</div>
                  ) : editRec.data ? (
                    <HasilRekomendasi
                      r={editRec.data}
                      ui={ui}
                      selectedKeys={editTab === 'P1' ? [editForm.p1] : editTab === 'P2' ? [editForm.p2] : editForm.penguji}
                      onSelect={pickFromSuggestion}
                    />
                  ) : null}
                </aside>
              </div>
            )}

            <ui.Card
              title={<><ui.Icon name="file" /> Daftar Judul TA Mahasiswa</>}
              sub={'Menampilkan ' + num(filteredSubs.length) + ' dari ' + num(subs.length) + ' judul mahasiswa. Kajur / Admin dapat menetapkan pembimbing, menolak pengajuan, dan menulis catatan perbaikan.'}
            >
              {tableMsg && <div className="flash t1-mb" role="status">{tableMsg}</div>}
              {!editing && saveErr && <div className="error t1-mb" role="alert">{saveErr}</div>}
              <div className="filterbar v71-filters">
                <label className="v71-search-field">
                  <span>Pencarian judul / mahasiswa</span>
                  <div className="v71-search-input">
                    <ui.Icon name="search" />
                    <input
                      name="sub_q"
                      value={qSub}
                      onChange={e => {
                        setQSub(e.target.value);
                        setSubPage(1);
                      }}
                      placeholder="Cari nama, NIM, No. HP, judul, atau dosen…"
                      aria-label="Cari pengajuan judul"
                    />
                  </div>
                </label>
                <StyledSelect
                  variant="filter"
                  ariaLabel="Status penetapan"
                  menuTitle="Filter Status Penetapan"
                  value={subFilter}
                  options={[
                    {value: 'Semua', label: 'Semua status (' + subs.length + ')'},
                    {value: 'Otomatis', label: 'Menunggu seleksi (' + autoCount + ')'},
                    {value: 'Ditetapkan', label: 'Sudah ditetapkan (' + doneCount + ')'},
                    {value: 'Ditolak', label: 'Ditolak Prodi (' + rejectCount + ')'},
                  ]}
                  onChange={v => {
                    setSubFilter(v);
                    setSubPage(1);
                  }}
                />
                <StyledSelect
                  variant="filter"
                  ariaLabel="KBK"
                  menuTitle="Filter KBK"
                  value={kbkSub}
                  options={[
                    {value: '', label: 'Semua KBK'},
                    ...(o.kbk || []).map(k => ({value: k, label: KBK_LABEL[k] || k})),
                  ]}
                  onChange={v => {
                    setKbkSub(v);
                    setSubPage(1);
                  }}
                />
                {hasSubFilter && (
                  <button
                    type="button"
                    className="btn soft"
                    onClick={() => {
                      setQSub('');
                      setSubFilter('Semua');
                      setKbkSub('');
                      setSubPage(1);
                    }}
                  >
                    Reset filter
                  </button>
                )}
              </div>

              {filteredSubs.length === 0 ? (
                <Empty ui={ui} icon="file" title="Belum ada judul mahasiswa yang sesuai">
                  {subs.length === 0
                    ? 'Belum ada mahasiswa yang mengajukan judul TA. Saat mahasiswa mengajukan judul, daftarnya otomatis muncul di sini.'
                    : 'Ubah kata kunci atau reset filter untuk melihat semua judul.'}
                </Empty>
              ) : (
                <>
                  <ui.Table
                    head={['Mahasiswa', 'NIM', 'Judul Tugas Akhir', 'KBK', 'Pembimbing 1', 'Pendamping (P2)', 'Tim Penguji', 'Status', 'Aksi']}
                    rows={filteredSubs.slice((sp - 1) * PAGE, sp * PAGE).map(item => {
                      const rejected = item.status === 'Ditolak';
                      const pengujiList =
                        item.penguji_list && item.penguji_list.length
                          ? item.penguji_list
                          : String(item.penguji_nama || '')
                              .split('/')
                              .map(s => s.trim())
                              .filter(Boolean);
                      const editLabel =
                        editing?.id === item.id
                          ? 'Sedang Dibuka di Editor'
                          : item.status === 'Ditetapkan'
                            ? pengujiList.length > 0
                              ? 'Detail & Ubah Tim Penguji'
                              : 'Atur Tim Penguji'
                            : rejected
                              ? 'Tinjau Ulang Pengajuan'
                              : 'Ubah Pembimbing';
                      const statusMeta = (() => {
                        if (rejected) {
                          return {
                            kind: 'danger',
                            label: item.ditetapkan_oleh === 'Ketua Jurusan' ? 'Ditolak Kajur' : 'Ditolak Prodi',
                          };
                        }
                        if (item.status !== 'Ditetapkan') {
                          return {
                            kind: 'pending',
                            label: item.direvisi ? 'Revisi ke-' + item.jumlah_revisi : 'Menunggu Seleksi',
                          };
                        }
                        if (item.sudah_lulus) {
                          return {kind: 'success', label: 'Lulus / Wisuda ✓'};
                        }
                        const tp = item.tahap_pengajuan || 'Pengajuan Judul';
                        if (tp === 'Yudisium / Kelulusan') {
                          return {
                            kind: item.bisa_tandai_lulus ? 'success' : 'pending',
                            label: item.bisa_tandai_lulus
                              ? 'Siap Lulus (' + (item.berkas_yudisium_count || 0) + '/' + (item.berkas_yudisium_total || 5) + ')'
                              : 'Yudisium (' + (item.berkas_yudisium_count || 0) + '/' + (item.berkas_yudisium_total || 5) + ')',
                          };
                        }
                        if (tp === 'Ujian Skripsi') return {kind: 'success', label: 'Ujian Skripsi'};
                        if (tp === 'Sidang Komisi') return {kind: 'success', label: 'Sidang Komisi'};
                        if (tp === 'Pengajuan Proposal') return {kind: 'success', label: 'Pengajuan Proposal'};
                        return {kind: 'success', label: 'Disahkan Prodi'};
                      })();
                      const statusTipParts = [];
                      if (!rejected && item.status === 'Ditetapkan') {
                        const tp = item.tahap_pengajuan || 'Pengajuan Judul';
                        if (item.sudah_lulus) {
                          statusTipParts.push('Lulus / Wisuda' + (item.lulus_oleh ? ' (' + item.lulus_oleh + ')' : ''));
                        } else if (tp === 'Pengajuan Proposal') {
                          statusTipParts.push(
                            'Berkas Proposal: ' + (item.berkas_proposal_count || 0) + '/' + (item.berkas_proposal_total || 12)
                          );
                        } else if (tp === 'Sidang Komisi') {
                          statusTipParts.push(
                            'Berkas Sidang Komisi: ' + (item.berkas_komisi_count || 0) + '/' + (item.berkas_komisi_total || 6)
                          );
                        } else if (tp === 'Ujian Skripsi') {
                          statusTipParts.push(
                            'Berkas Ujian Skripsi: ' + (item.berkas_skripsi_count || 0) + '/' + (item.berkas_skripsi_total || 14)
                          );
                        } else if (tp === 'Yudisium / Kelulusan') {
                          statusTipParts.push(
                            'Berkas Yudisium: ' + (item.berkas_yudisium_count || 0) + '/' + (item.berkas_yudisium_total || 5)
                          );
                        }
                        if (item.jadwal_ujian) {
                          statusTipParts.push(
                            'Jadwal ' + item.jadwal_ujian.Jenis + ': ' + item.jadwal_ujian.Tanggal + (item.jadwal_ujian.is_fix ? ' (Fix)' : '')
                          );
                        }
                      }
                      const titleInfo = trimTitle(item.judul);
                      return [
                        <Person name={item.nama} nim={item.nim} sub={item.angkatan ? 'Angkatan ' + item.angkatan : ''} />,
                        <code className="t1-nim-code">{item.nim}</code>,
                        <div className="t1-title-cell">
                          <div className="t1-title-line">
                            <b>{titleInfo.text}</b>
                            {titleInfo.long && (
                              <button
                                type="button"
                                className="t1-title-more-btn"
                                title="Lihat judul lengkap"
                                aria-label={'Lihat judul lengkap ' + item.nama}
                                onClick={() => setJudulModalItem(item)}
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                  <circle cx="5" cy="12" r="2.2" />
                                  <circle cx="12" cy="12" r="2.2" />
                                  <circle cx="19" cy="12" r="2.2" />
                                </svg>
                              </button>
                            )}
                          </div>
                          <small>{dateTimeId(item.updated_at || item.created_at)}</small>
                          {rejected && item.catatan && (
                            <small className="red-text t1-reject-snippet">Catatan penolakan: {item.catatan}</small>
                          )}
                        </div>,
                        <KbkBadge value={item.kbk_pilihan || item.kbk_prediksi} />,
                        rejected ? <span className="muted">—</span> : <b>{dash(item.p1_nama)}</b>,
                        rejected ? <span className="muted">—</span> : dash(item.p2_nama),
                        rejected ? (
                          <span className="muted">—</span>
                        ) : (
                          <PengujiEyeButton
                            pengujiList={pengujiList}
                            nama={item.nama}
                            nim={item.nim}
                            angkatan={item.angkatan}
                            judul={item.judul}
                            emptyText="Belum"
                            canReorder={item.status === 'Ditetapkan'}
                            csrf={d?.csrf || ''}
                            onReordered={out => {
                              setLiveSubs(prev =>
                                (prev ?? o.pengajuan ?? []).map(s =>
                                  s.nim === out.nim
                                    ? {
                                        ...s,
                                        penguji_nama: out.penguji,
                                        penguji_list: out.penguji_list,
                                        penguji_keys_list: out.penguji_keys,
                                        ketua_penguji_nama: out.ketua_penguji,
                                        anggota_penguji_list: out.anggota_penguji,
                                      }
                                    : s
                                )
                              );
                              if (editing?.nim === out.nim) {
                                setEditing(cur =>
                                  cur
                                    ? {
                                        ...cur,
                                        penguji_nama: out.penguji,
                                        penguji_list: out.penguji_list,
                                        penguji_keys_list: out.penguji_keys,
                                      }
                                    : cur
                                );
                                setEditForm(ef => ({...ef, penguji: [out.penguji_keys[0] || '', out.penguji_keys[1] || '', out.penguji_keys[2] || '']}));
                              }
                            }}
                            onEdit={item.status === 'Ditetapkan' ? () => openEditor(item) : undefined}
                          />
                        ),
                        <span
                          style={{whiteSpace: 'nowrap'}}
                          title={statusTipParts.length ? statusTipParts.join(' · ') : statusMeta.label}
                        >
                          <Pill kind={statusMeta.kind}>{statusMeta.label}</Pill>
                        </span>,
                        <div className="t1-icon-actions">
                          {!rejected && item.status !== 'Ditetapkan' && item.p1_key && item.p2_key && (
                            <button
                              type="button"
                              className="t1-icon-btn is-success"
                              disabled={quickBusyId === item.id || saving || rejecting}
                              title={quickBusyId === item.id ? 'Menetapkan Pembimbing…' : 'Tetapkan Pembimbing 1 & 2'}
                              aria-label={'Tetapkan Pembimbing ' + item.nama}
                              onClick={() => quickApprovePembimbing(item)}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            </button>
                          )}
                          <button
                            type="button"
                            className={'t1-icon-btn is-edit' + (editing?.id === item.id ? ' is-active' : '')}
                            title={editLabel}
                            aria-label={editLabel + ' ' + item.nama}
                            onClick={() => openEditor(item)}
                          >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                            </svg>
                          </button>
                          {item.status === 'Ditetapkan' &&
                            !item.sudah_lulus &&
                            (item.tahap_pengajuan === 'Ujian Skripsi' || item.tahap_pengajuan === 'Yudisium / Kelulusan') && (
                              <button
                                type="button"
                                className="t1-icon-btn is-success"
                                disabled={!item.bisa_tandai_lulus || quickBusyId === item.id || saving || rejecting}
                                title={
                                  quickBusyId === item.id
                                    ? 'Menyimpan…'
                                    : item.bisa_tandai_lulus
                                      ? 'Berkas Yudisium lengkap & Ujian Skripsi selesai — Klik untuk Tandai Lulus / Wisuda'
                                      : item.alasan_belum_lulus || 'Belum memenuhi syarat kelulusan'
                                }
                                aria-label={'Tandai lulus ' + item.nama}
                                onClick={() => quickMarkLulus(item)}
                              >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <path d="m2 9 10-5 10 5-10 5L2 9Z" />
                                  <path d="M6 12v5c3 2.5 9 2.5 12 0v-5" />
                                  <path d="M22 9v6" />
                                </svg>
                              </button>
                            )}
                          {item.status === 'Ditetapkan' && item.jadwal_ujian && (
                            <a
                              className={'t1-icon-btn ' + (item.jadwal_ujian.is_fix ? 'is-success' : 'is-warn')}
                              href="/ta-jadwal"
                              title={item.jadwal_ujian.is_fix ? 'Lihat Jadwal Ujian (Fix)' : 'Edit / Fix-kan Jadwal Ujian'}
                              aria-label={(item.jadwal_ujian.is_fix ? 'Lihat jadwal ujian ' : 'Edit atau fix-kan jadwal ujian ') + item.nama}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                <line x1="16" y1="2" x2="16" y2="6" />
                                <line x1="8" y1="2" x2="8" y2="6" />
                                <line x1="3" y1="10" x2="21" y2="10" />
                              </svg>
                            </a>
                          )}
                          {item.status !== 'Ditetapkan' && (
                            <button
                              type="button"
                              className="t1-icon-btn is-danger"
                              title={rejected ? 'Ubah Catatan Penolakan' : 'Tolak Pengajuan Judul'}
                              aria-label={(rejected ? 'Ubah catatan penolakan ' : 'Tolak pengajuan ') + item.nama}
                              onClick={() => openRejectModal(item)}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <circle cx="12" cy="12" r="9" />
                                <line x1="15" y1="9" x2="9" y2="15" />
                                <line x1="9" y1="9" x2="15" y2="15" />
                              </svg>
                            </button>
                          )}
                        </div>,
                      ];
                    })}
                  />
                  <Pagination page={sp} pages={subPages} onChange={setSubPage} />
                </>
              )}
            </ui.Card>

            {judulModalItem &&
              createPortal(
                <div
                  className="t1-modal-bg"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="t1-judul-modal-title"
                  onClick={e => {
                    if (e.target === e.currentTarget) setJudulModalItem(null);
                  }}
                >
                  <div className="t1-modal t1-penguji-modal">
                    <div className="t1-modal-head">
                      <div>
                        <span className="t1-prop-eyebrow">JUDUL TUGAS AKHIR LENGKAP</span>
                        <h3 id="t1-judul-modal-title">{judulModalItem.nama}</h3>
                        <p className="t1-prop-sub">
                          <code className="t1-nim-code">{judulModalItem.nim}</code>
                          {judulModalItem.angkatan ? ' · Angkatan ' + judulModalItem.angkatan : ''}
                          {' · '}
                          {dateTimeId(judulModalItem.updated_at || judulModalItem.created_at)}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="t1-modal-close"
                        aria-label="Tutup pop-up Judul Lengkap"
                        onClick={() => setJudulModalItem(null)}
                      >
                        ×
                      </button>
                    </div>

                    <div className="t1-penguji-title-box">
                      <small>Judul Tugas Akhir</small>
                      <b className="t1-full-title-text">{judulModalItem.judul}</b>
                    </div>

                    {judulModalItem.abstrak && (
                      <div className="t1-full-abstract-box">
                        <small>Ringkasan / Abstrak</small>
                        <p>{judulModalItem.abstrak}</p>
                      </div>
                    )}

                    <div className="t1-modal-foot">
                      <button type="button" className="btn primary" onClick={() => setJudulModalItem(null)}>
                        Tutup
                      </button>
                    </div>
                  </div>
                </div>,
                document.body
              )}

            {rejectModalItem && (
              <div
                className="t1-modal-bg"
                role="dialog"
                aria-modal="true"
                aria-labelledby="t1-reject-modal-title"
                onClick={e => {
                  if (e.target === e.currentTarget && !rejecting) setRejectModalItem(null);
                }}
              >
                <form className="t1-modal" onSubmit={confirmReject}>
                  <div className="t1-modal-head">
                    <div>
                      <h3 id="t1-reject-modal-title">
                        {rejectModalItem.status === 'Ditolak' ? 'Ubah Catatan Penolakan' : 'Tolak Pengajuan Judul TA'}
                      </h3>
                      <p>Berikan catatan perbaikan yang jelas agar mahasiswa dapat langsung merevisi pengajuannya di halaman Status Tugas Akhir.</p>
                    </div>
                    <button
                      type="button"
                      className="t1-modal-close"
                      aria-label="Tutup dialog"
                      disabled={rejecting}
                      onClick={() => setRejectModalItem(null)}
                    >
                      ×
                    </button>
                  </div>

                  <div className="t1-modal-meta">
                    <small>{rejectModalItem.nama} · {rejectModalItem.nim}</small>
                    <b>{rejectModalItem.judul}</b>
                  </div>

                  <div className="t1-form-stack">
                    <label className="t1-field">
                      <div className="t1-label-row">
                        <span>
                          Catatan / alasan penolakan untuk mahasiswa <span className="red-text">*</span>
                        </span>
                        <small className="t1-char-count">{rejectReason.length}/1000</small>
                      </div>
                      <textarea
                        id="t1-reject-modal-input"
                        rows={4}
                        maxLength={1000}
                        required
                        value={rejectReason}
                        onChange={e => {
                          setRejectReason(e.target.value);
                          setRejectErr('');
                        }}
                        placeholder="Contoh: Judul terlalu umum / metode penelitian belum spesifik. Mohon persempit objek studi kasus dan lengkapi dokumen matriks TA."
                      />
                    </label>

                    {rejectErr && <div className="error" role="alert">{rejectErr}</div>}

                    <div className="t1-actions">
                      <button
                        type="submit"
                        className="btn t1-btn-danger-solid"
                        disabled={rejecting || rejectReason.trim().length < 3}
                      >
                        <ui.Icon name="alert" />{' '}
                        {rejecting
                          ? 'Menyimpan penolakan…'
                          : rejectModalItem.status === 'Ditolak'
                            ? 'Simpan Catatan Penolakan'
                            : 'Konfirmasi Tolak & Kirim Catatan'}
                      </button>
                      <button
                        type="button"
                        className="btn soft"
                        disabled={rejecting}
                        onClick={() => setRejectModalItem(null)}
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            )}
          </>
        );
      }}
    </Loader>
  );
}

function HasilRekomendasi({r, ui, selectedKeys = [], onSelect}) {
  const csvRows = r.rows.map(({key, Homebase_TI, ...row}, i) => ({Peringkat: i + 1, ...row}));
  return (
    <ui.Card
      title={<><ui.Icon name="check" /> Hasil Rekomendasi</>}
      sub={
        (ROLES_LABEL[r.role] || r.role) +
        ' · Prediksi KBK ' +
        r.predicted +
        (r.group && r.group !== r.predicted ? ' · Filter ' + r.group : '') +
        ' · ' +
        num(r.elapsed_ms, 1) +
        ' ms'
      }
      action={
        <button
          type="button"
          className="btn soft small"
          disabled={!csvRows.length}
          onClick={() => downloadCsv(csvRows, 'rekomendasi_' + r.role.toLowerCase())}
        >
          <ui.Icon name="download" /> Unduh CSV
        </button>
      }
    >
      {r.role === 'P1' && (
        <p className="muted t1-mb">
          Klik <b>Pilih sebagai P1</b> pada dosen yang dipilih untuk langsung mencari Pembimbing 2.
        </p>
      )}
      {r.role === 'Penguji' && (
        <p className="muted t1-mb">
          Urutan mengutamakan bidang keahlian (KBK) yang sama, skor kecocokan tertinggi, dan beban menguji paling sedikit. Peringkat #1 direkomendasikan sebagai <b>Ketua Penguji</b> dan lainnya sebagai <b>Anggota Penguji</b>.
        </p>
      )}
      {r.weak && <div className="flash t1-mb">Topik belum banyak cocok dengan indeks riset. Tambahkan abstrak atau kata kunci.</div>}
      {r.rows.length === 0 ? (
        <Empty ui={ui} icon="search" title="Tidak ada kandidat yang memenuhi filter">
          Coba nonaktifkan filter kuota penuh pada Pengaturan rekomendasi.
        </Empty>
      ) : (
        <div className="t1-candidates">
          {r.rows.map((x, i) => {
            const picked = selectedKeys.includes(x.key);
            const cap = x.Kapasitas || r.capacity;
            const pengujiPeran = r.role === 'Penguji' ? x.Peran_Penguji || (i === 0 ? 'Ketua Penguji' : 'Anggota Penguji') : '';
            const roleBtnText = r.role === 'Penguji' ? pengujiPeran : r.role;
            return (
              <div className={'t1-candidate' + (i === 0 ? ' top1' : '')} key={x.key}>
                <span className="t1-rank">{i + 1}</span>
                <div className="t1-cand-body">
                  <b>{x.Dosen}</b>
                  <div className="t1-cand-meta">
                    {pengujiPeran && (
                      <span className={'pill ' + (pengujiPeran === 'Ketua Penguji' ? 'success' : 'pending')}>
                        {pengujiPeran}
                      </span>
                    )}
                    <KbkBadge value={x.KBK} />
                    <span className={'pill ' + (x.Homebase_TI ? 'success' : 'pending')}>
                      {x.Homebase_TI ? 'Homebase TI' : 'Nonbase'}
                    </span>
                    {x.Over > 0 ? (
                      <span className="t1-over-pill">OVER +{x.Over}</span>
                    ) : x.Terpakai >= cap ? (
                      <span className="pill pending">Penuh ({x.Terpakai}/{cap})</span>
                    ) : null}
                    <small className="t1-inline-small">
                      Aktif {x.Terpakai}/{cap}
                      {x.Over > 0 ? ' · Melebihi batas' : ' · Tersisa ' + x.Sisa}
                    </small>
                  </div>
                  <small>
                    Relevansi {num(x.Relevansi, 3)}
                    {x.Irisan ? ' · Kata cocok: ' + x.Irisan : ''}
                  </small>
                  <div className="t1-cand-act">
                    <button
                      type="button"
                      className={'btn small ' + (picked ? 'primary' : 'soft')}
                      onClick={() => onSelect(x.key)}
                    >
                      {picked ? 'Terpilih sebagai ' + roleBtnText : 'Pilih sebagai ' + roleBtnText}
                    </button>
                  </div>
                </div>
                <div className="t1-score">
                  <strong>{num(x.Skor, 3)}</strong>
                  <small>Skor</small>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="subtle">
        Urutan kandidat disusun berdasarkan kesesuaian bidang keahlian dan ketersediaan kuota dosen.
      </p>
    </ui.Card>
  );
}

const EMPTY_MHS_FORM = {
  nim: '',
  nama: '',
  hp: '',
  pa: '',
  angkatan: '',
  tahap: 'Belum Proposal',
  tgl_mulai: '',
  p1: '',
  p2: '',
  ketua_penguji: '',
  anggota_penguji_1: '',
  anggota_penguji_2: '',
};
const isBlockedKetuaPenguji = name => {
  const n = normDosenMatch(name);
  return n.includes('muhammad irwan syahib') || n.includes('ryan rinaldi hadistio');
};
const MHS_TAHAP = ['Belum Proposal', 'Proposal', 'Sidang Komisi', 'Skripsi'];
const MHS_TAHAP_EDIT = ['Belum Proposal', 'Proposal', 'Sidang Komisi', 'Skripsi', 'Wisuda'];
const MHS_TAHAP_DOTS = {
  'Belum Proposal': '#d69213',
  Proposal: '#2563eb',
  'Sidang Komisi': '#6d28d9',
  Skripsi: '#7c3aed',
  Wisuda: '#12a775',
};

function angkatanFromNim(nim) {
  const clean = String(nim || '').trim().toUpperCase().replace(/^EIE/, 'E1E');
  const m = clean.match(/^E1E1(\d{2})/);
  return m ? '20' + m[1] : '';
}

const TAHAP_ORDER = {'Belum Proposal': 1, Proposal: 2, 'Sidang Komisi': 3, Skripsi: 4, Wisuda: 5, DO: 6};

function readInitialMonQuery(d) {
  const q = d?.query || {};
  const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const pick = k => String(q[k] ?? sp?.get(k) ?? '');
  return {
    q: pick('q'),
    kategori: pick('kategori'),
    tahap: pick('tahap'),
    angkatan: pick('angkatan'),
    fokus: pick('fokus'),
    tahun_lulus: pick('tahun_lulus'),
    dosen: pick('dosen'),
    peran_dosen: pick('peran_dosen'),
    pa: pick('pa'),
    p1: pick('p1'),
    p2: pick('p2'),
    penguji: pick('penguji'),
  };
}

function normDosenMatch(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[.,;:/()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitPengujiList(raw) {
  return String(raw || '')
    .split('/')
    .map(x => x.trim())
    .filter(x => x && x !== '—' && x !== '-');
}

function sortMonitorRows(list, sortKey, sortDir) {
  if (!sortKey || !sortDir) return list;
  const mul = sortDir === 'desc' ? -1 : 1;
  const tieByNim = (a, b) =>
    String(a.nim ?? '').localeCompare(String(b.nim ?? ''), 'id', {numeric: true, sensitivity: 'base'});
  return [...list].sort((a, b) => {
    let cmp = 0;
    if (sortKey === 'hari_n') {
      const av = a.hari_n == null ? null : Number(a.hari_n);
      const bv = b.hari_n == null ? null : Number(b.hari_n);
      if (av == null && bv == null) cmp = 0;
      else if (av == null) return 1;
      else if (bv == null) return -1;
      else cmp = (av - bv) * mul;
    } else if (sortKey === 'angkatan') {
      cmp = ((Number(a.angkatan) || 0) - (Number(b.angkatan) || 0)) * mul;
    } else if (sortKey === 'tahap') {
      cmp = ((TAHAP_ORDER[a.tahap] || 99) - (TAHAP_ORDER[b.tahap] || 99)) * mul;
    } else {
      const as = String(a[sortKey] ?? '').trim();
      const bs = String(b[sortKey] ?? '').trim();
      if (!as && !bs) cmp = 0;
      else if (!as) return 1;
      else if (!bs) return -1;
      else cmp = as.localeCompare(bs, 'id', {numeric: true, sensitivity: 'base'}) * mul;
    }
    return cmp !== 0 ? cmp : sortKey === 'nim' ? 0 : tieByNim(a, b);
  });
}

/* ----------------------------------------------------- 4. monitoring ta */
export function Monitoring({app, d, ui, role}) {
  const state = useSection('monitoring');
  const currentYear = String(new Date().getFullYear());
  const [f, setF] = React.useState(() => readInitialMonQuery(d));
  const [sortBy, setSortBy] = React.useState('');
  const [sortDir, setSortDir] = React.useState('');
  const [animTick, setAnimTick] = React.useState(0);
  const [sumFilter, setSumFilter] = React.useState('Semua');
  const [page, setPage] = React.useState(1);
  const [liveRows, setLiveRows] = React.useState(null);
  const [liveStats, setLiveStats] = React.useState(null);
  const [liveSummary, setLiveSummary] = React.useState(null);
  const [liveQ75, setLiveQ75] = React.useState(null);
  const [busyNim, setBusyNim] = React.useState('');
  const [lulusMsg, setLulusMsg] = React.useState('');
  const [lulusErr, setLulusErr] = React.useState('');
  const [formOpen, setFormOpen] = React.useState(false);
  const [formMode, setFormMode] = React.useState('single');
  const [editNim, setEditNim] = React.useState('');
  const [form, setForm] = React.useState(EMPTY_MHS_FORM);
  const [formBusy, setFormBusy] = React.useState(false);
  const [formErr, setFormErr] = React.useState('');
  const [uploadFile, setUploadFile] = React.useState(null);
  const [uploadUpdateExisting, setUploadUpdateExisting] = React.useState(false);
  const [uploadBusy, setUploadBusy] = React.useState(false);
  const [uploadErr, setUploadErr] = React.useState('');
  const [uploadResult, setUploadResult] = React.useState(null);
  const [dragOver, setDragOver] = React.useState(false);
  const fileInputRef = React.useRef(null);
  const [delNim, setDelNim] = React.useState('');
  const [liveAngkatan, setLiveAngkatan] = React.useState(null);
  const [rekapModal, setRekapModal] = React.useState(null);

  React.useEffect(() => {
    if (!rekapModal) return;
    const onKey = e => {
      if (e.key === 'Escape') setRekapModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rekapModal]);

  const querySig = JSON.stringify(d?.query || {});
  React.useEffect(() => {
    const next = readInitialMonQuery(d);
    if (next.kategori === 'Lulus') next.kategori = '';
    if (next.tahap === 'Wisuda') next.tahap = '';
    if (next.tahun_lulus) next.tahun_lulus = '';
    setF(next);
    setPage(1);
  }, [querySig]);

  React.useEffect(() => {
    if (state.data) {
      setLiveRows(state.data.rows || []);
      setLiveStats(state.data.stats || null);
      setLiveSummary(state.data.ringkasan_dosen || []);
      setLiveQ75(state.data.q75 ?? null);
    }
  }, [state.data]);

  const syncUrl = nextF => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams();
    ['q', 'kategori', 'tahap', 'angkatan', 'fokus', 'tahun_lulus', 'dosen', 'peran_dosen', 'pa', 'p1', 'p2', 'penguji'].forEach(k => {
      if (nextF[k]) sp.set(k, nextF[k]);
    });
    const qs = sp.toString();
    window.history.replaceState(null, '', '/ta-monitoring' + (qs ? '?' + qs : ''));
  };

  const set = (k, v) => {
    setF(x => {
      const next = {...x, [k]: v};
      if (k === 'kategori' || k === 'tahap') next.fokus = '';
      if (k === 'tahun_lulus' && v) {
        next.kategori = 'Lulus';
        next.fokus = '';
      }
      if (k === 'kategori' && v !== 'Lulus') {
        next.tahun_lulus = '';
      }
      syncUrl(next);
      return next;
    });
    if (k !== 'q') setAnimTick(n => n + 1);
    setPage(1);
  };

  const applyCardFilter = patch => {
    setF(x => {
      const next = {...x, ...patch};
      syncUrl(next);
      return next;
    });
    setAnimTick(n => n + 1);
    setPage(1);
    setTimeout(() => document.getElementById('t1-monitoring-card')?.scrollIntoView({behavior: 'smooth', block: 'start'}), 40);
  };

  const onSort = (key, dir) => {
    setSortBy(key);
    setSortDir(dir);
    setAnimTick(n => n + 1);
    setPage(1);
  };

  const reset = () => {
    const clean = {q: '', kategori: '', tahap: '', angkatan: '', fokus: '', tahun_lulus: '', dosen: '', peran_dosen: '', pa: '', p1: '', p2: '', penguji: ''};
    setF(clean);
    setSortBy('');
    setSortDir('');
    setAnimTick(n => n + 1);
    syncUrl(clean);
    setPage(1);
  };

  function openForm(row, initialMode = 'single') {
    setFormErr('');
    setUploadErr('');
    setUploadResult(null);
    setLulusMsg('');
    setLulusErr('');
    setDelNim('');
    if (row) {
      const normalizedTahap = MHS_TAHAP_EDIT.includes(row.tahap)
        ? row.tahap
        : row.tahap_dasar || 'Proposal';
      let tglInit = row.tgl_mulai || '';
      if (!tglInit && row.hari_n != null && ['Belum Proposal', 'Proposal', 'Sidang Komisi', 'Skripsi'].includes(normalizedTahap)) {
        const dBase = new Date(Date.now() - Number(row.hari_n) * 86400000);
        if (!Number.isNaN(dBase.getTime())) tglInit = dBase.toISOString().slice(0, 10);
      }
      const uParts = splitPengujiList(row.penguji);
      setEditNim(row.nim);
      setFormMode('single');
      setForm({
        nim: row.nim,
        nama: row.nama || '',
        hp: row.hp || '',
        pa: row.pa || '',
        angkatan: row.angkatan || '',
        tahap: normalizedTahap,
        tgl_mulai: tglInit,
        p1: row.P1 || '',
        p2: row.P2 || '',
        ketua_penguji: uParts[0] || '',
        anggota_penguji_1: uParts[1] || '',
        anggota_penguji_2: uParts[2] || '',
      });
    } else {
      setEditNim('');
      setFormMode(initialMode === 'upload' ? 'upload' : 'single');
      setForm(EMPTY_MHS_FORM);
      setUploadFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
    setFormOpen(true);
    setTimeout(() => document.getElementById('t1-mhs-form')?.scrollIntoView({behavior: 'smooth', block: 'center'}), 60);
  }

  function closeForm() {
    setFormOpen(false);
    setFormErr('');
    setUploadErr('');
    setUploadFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function pickUploadFile(file) {
    setUploadErr('');
    setUploadResult(null);
    if (!file) {
      setUploadFile(null);
      return;
    }
    const lower = String(file.name || '').toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx')) {
      setUploadErr('Format berkas hanya mendukung CSV (.csv) atau Excel (.xlsx).');
      setUploadFile(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadErr('Ukuran berkas maksimal 5 MB.');
      setUploadFile(null);
      return;
    }
    setUploadFile(file);
  }

  async function submitUpload(e) {
    e.preventDefault();
    if (!uploadFile) {
      setUploadErr('Pilih berkas CSV atau Excel (.xlsx) terlebih dahulu.');
      return;
    }
    setUploadBusy(true);
    setUploadErr('');
    setUploadResult(null);
    setLulusMsg('');
    setLulusErr('');
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('update_existing', uploadUpdateExisting ? '1' : '0');
      fd.append('csrf', d?.csrf || '');
      const r = await fetch('/api/topik1/monitoring/import', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
        body: fd,
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Impor berkas gagal diproses.');
      if (out.rows) setLiveRows(out.rows);
      if (out.stats) setLiveStats(out.stats);
      if (out.angkatan) setLiveAngkatan(out.angkatan);
      if (out.ringkasan_dosen) setLiveSummary(out.ringkasan_dosen);
      if (out.q75 !== undefined) setLiveQ75(out.q75);
      const res = out.result || {};
      setUploadResult(res);
      setUploadFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      const parts = [];
      if (res.added) parts.push(res.added + ' ditambahkan');
      if (res.updated) parts.push(res.updated + ' diperbarui');
      if (res.skipped) parts.push(res.skipped + ' dilewati');
      if (res.failed) parts.push(res.failed + ' gagal');
      const summaryTxt = parts.length ? parts.join(' · ') : 'Tidak ada perubahan data.';
      setLulusMsg('Impor file selesai: ' + summaryTxt + '.');
      if (res.added || res.updated) {
        notifySuccess('Impor Mahasiswa TA Selesai', summaryTxt);
      }
    } catch (err) {
      setUploadErr(err.message);
    } finally {
      setUploadBusy(false);
    }
  }

  const setField = (k, v) => {
    setForm(x => {
      if (k === 'nim') {
        const clean = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        return {...x, nim: clean, angkatan: angkatanFromNim(clean)};
      }
      const next = {...x, [k]: v};
      if (k === 'p1' && v) {
        if (next.p2 === v) next.p2 = '';
        if (next.ketua_penguji === v) next.ketua_penguji = '';
        if (next.anggota_penguji_1 === v) next.anggota_penguji_1 = '';
        if (next.anggota_penguji_2 === v) next.anggota_penguji_2 = '';
      } else if (k === 'p2' && v) {
        if (next.ketua_penguji === v) next.ketua_penguji = '';
        if (next.anggota_penguji_1 === v) next.anggota_penguji_1 = '';
        if (next.anggota_penguji_2 === v) next.anggota_penguji_2 = '';
      } else if (k === 'ketua_penguji' && v) {
        if (next.anggota_penguji_1 === v) next.anggota_penguji_1 = '';
        if (next.anggota_penguji_2 === v) next.anggota_penguji_2 = '';
      } else if (k === 'anggota_penguji_1' && v) {
        if (next.anggota_penguji_2 === v) next.anggota_penguji_2 = '';
      } else if (k === 'anggota_penguji_2' && v) {
        if (next.anggota_penguji_1 === v) next.anggota_penguji_1 = '';
      }
      return next;
    });
    setFormErr('');
  };

  async function mhsRequest(path, body) {
    const r = await fetch('/api/topik1/monitoring' + path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
      body: JSON.stringify(body),
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(out.detail || out.error || 'Permintaan gagal diproses.');
    if (out.rows) setLiveRows(out.rows);
    if (out.stats) setLiveStats(out.stats);
    if (out.angkatan) setLiveAngkatan(out.angkatan);
    if (out.ringkasan_dosen) setLiveSummary(out.ringkasan_dosen);
    if (out.q75 !== undefined) setLiveQ75(out.q75);
    return out;
  }

  async function submitForm(e) {
    e.preventDefault();
    const editing = !!editNim;
    setFormBusy(true);
    setFormErr('');
    setLulusMsg('');
    setLulusErr('');
    try {
      const out = await mhsRequest(editing ? '/' + encodeURIComponent(editNim) + '/ubah' : '', form);
      setFormOpen(false);
      if (!editing) {
        setF({q: '', kategori: '', tahap: '', angkatan: ''});
        setPage(1);
      }
      const msg =
        out.result.nama +
        ' (' +
        out.result.nim +
        (editing ? ') berhasil diperbarui.' : ') berhasil ditambahkan ke Monitoring TA.');
      setLulusMsg(msg);
      notifySuccess(editing ? 'Data Mahasiswa Diperbarui' : 'Mahasiswa TA Ditambahkan', msg);
    } catch (err) {
      setFormErr(err.message);
    } finally {
      setFormBusy(false);
    }
  }

  function confirmAction(message, onConfirm, opts = {}) {
    if (app?.askConfirm) {
      app.askConfirm(message, onConfirm, opts);
      return;
    }
    if (typeof window !== 'undefined' && window.confirm(message)) {
      onConfirm();
    }
  }

  function confirmRemoveMhs(row) {
    confirmAction(
      `Yakin ingin menghapus data Tugas Akhir ${row.nama} (${row.nim}) dari tabel Monitoring TA? Tindakan ini tidak dapat dibatalkan.`,
      () => removeMhs(row),
      { title: 'Konfirmasi Hapus Data TA', confirmLabel: 'Ya, Hapus Data', danger: true }
    );
  }

  function confirmToggleLulus(row, undo = false) {
    if (undo) {
      confirmAction(
        `Kembalikan status kelulusan ${row.nama} (${row.nim}) menjadi belum lulus? Beban aktif pembimbing akan dikembalikan.`,
        () => toggleLulus(row, true),
        { title: 'Konfirmasi Kembalikan Lulus', confirmLabel: 'Ya, Kembalikan Lulus' }
      );
      return;
    }
    confirmAction(
      `Tandai ${row.nama} (${row.nim}) sebagai Lulus / Wisuda? Beban aktif pembimbing akan otomatis berkurang 1.`,
      () => toggleLulus(row, false),
      { title: 'Konfirmasi Tandai Lulus', confirmLabel: 'Ya, Tandai Lulus' }
    );
  }

  function requestChangeTahap(row, nextTahap) {
    if (!nextTahap || nextTahap === row.tahap) return;
    if (nextTahap === 'Wisuda') {
      confirmAction(
        `Ubah tahap ${row.nama} (${row.nim}) menjadi Wisuda (Lulus)? Beban aktif pembimbing akan otomatis berkurang 1.`,
        () => changeTahap(row, nextTahap),
        { title: 'Konfirmasi Tandai Lulus', confirmLabel: 'Ya, Tandai Lulus' }
      );
      return;
    }
    if (row.tahap === 'Wisuda') {
      confirmAction(
        `Kembalikan status kelulusan ${row.nama} (${row.nim}) dari Wisuda ke tahap ${nextTahap}? Beban aktif pembimbing akan dikembalikan.`,
        () => changeTahap(row, nextTahap),
        { title: 'Konfirmasi Kembalikan Lulus', confirmLabel: 'Ya, Kembalikan Lulus' }
      );
      return;
    }
    changeTahap(row, nextTahap);
  }

  async function removeMhs(row) {
    setBusyNim(row.nim);
    setLulusMsg('');
    setLulusErr('');
    try {
      const out = await mhsRequest('/' + encodeURIComponent(row.nim) + '/hapus', {});
      const msg = out.result.nama + ' (' + out.result.nim + ') dihapus dari Monitoring TA.';
      setLulusMsg(msg);
      notifySuccess('Data TA Dihapus', msg);
    } catch (err) {
      setLulusErr(err.message);
    } finally {
      setDelNim('');
      setBusyNim('');
    }
  }

  async function changeTahap(row, nextTahap) {
    if (!nextTahap || nextTahap === row.tahap) return;
    setBusyNim(row.nim);
    setLulusMsg('');
    setLulusErr('');
    try {
      const r = await fetch('/api/topik1/monitoring/' + encodeURIComponent(row.nim) + '/tahap', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
        body: JSON.stringify({tahap: nextTahap}),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal memperbarui tahap TA.');
      if (out.rows) setLiveRows(out.rows);
      if (out.stats) setLiveStats(out.stats);
      if (out.ringkasan_dosen) setLiveSummary(out.ringkasan_dosen);
      if (out.q75 !== undefined) setLiveQ75(out.q75);
      const aff = out.result?.affected || [];
      const msg =
        nextTahap === 'Wisuda'
          ? row.nama +
            ' (' +
            row.nim +
            ') diperbarui ke Wisuda (Lulus).' +
            (aff.length ? ' Beban aktif ' + aff.join(' & ') + ' otomatis berkurang 1.' : '')
          : 'Tahap tugas akhir ' + row.nama + ' (' + row.nim + ') diperbarui ke ' + nextTahap + '.';
      setLulusMsg(msg);
      notifySuccess(nextTahap === 'Wisuda' ? 'Mahasiswa Ditandai Lulus' : 'Tahap TA Diperbarui', msg);
    } catch (err) {
      setLulusErr(err.message);
    } finally {
      setBusyNim('');
    }
  }

  async function toggleLulus(row, undo = false) {
    setBusyNim(row.nim);
    setLulusMsg('');
    setLulusErr('');
    try {
      const endpoint = undo
        ? '/api/topik1/monitoring/' + encodeURIComponent(row.nim) + '/batal-lulus'
        : '/api/topik1/monitoring/' + encodeURIComponent(row.nim) + '/lulus';
      const r = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
        body: '{}',
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal memperbarui status kelulusan.');
      if (out.rows) setLiveRows(out.rows);
      if (out.stats) setLiveStats(out.stats);
      if (out.ringkasan_dosen) setLiveSummary(out.ringkasan_dosen);
      if (out.q75 !== undefined) setLiveQ75(out.q75);
      if (undo) {
        const msg = 'Status lulus untuk ' + row.nama + ' (' + row.nim + ') dibatalkan. Beban aktif pembimbing dikembalikan.';
        setLulusMsg(msg);
        notifySuccess('Status Lulus Dibatalkan', msg);
      } else {
        const aff = out.result?.affected || [];
        const msg =
          row.nama +
          ' (' +
          row.nim +
          ') ditandai Lulus / Wisuda.' +
          (aff.length ? ' Beban aktif ' + aff.join(' & ') + ' otomatis berkurang 1.' : '');
        setLulusMsg(msg);
        notifySuccess('Mahasiswa Ditandai Lulus', msg);
      }
    } catch (err) {
      setLulusErr(err.message);
    } finally {
      setBusyNim('');
    }
  }

  return (
    <Loader state={state}>
      {data => {
        const allRows = liveRows ?? data.rows ?? [];
        const tableBaseRows = allRows.filter(r => r.tahap !== 'Wisuda' && r.kategori !== 'Lulus');
        const taDosenOptions = Array.from(
          new Set([
            ...(data.dosen_options || []),
            ...tableBaseRows.flatMap(r => [r.P1, r.P2, ...splitPengujiList(r.penguji)]).filter(Boolean),
          ])
        ).sort((a, b) => a.localeCompare(b, 'id'));

        const matchesRoleField = (r, targetText, roleCode) => {
          const t = normDosenMatch(targetText);
          if (!t) return true;
          const uParts = splitPengujiList(r.penguji);
          const ketua = uParts[0] || '';
          const anggota = uParts.slice(1);
          const hit = val => {
            const v = normDosenMatch(val);
            return Boolean(v && (v.includes(t) || t.includes(v)));
          };
          if (roleCode === 'pembimbing') return hit(r.P1) || hit(r.P2);
          if (roleCode === 'p1') return hit(r.P1);
          if (roleCode === 'p2') return hit(r.P2);
          if (roleCode === 'penguji') return uParts.some(hit);
          if (roleCode === 'ketua_penguji') return hit(ketua);
          if (roleCode === 'anggota_penguji') return anggota.some(hit);
          return hit(r.P1) || hit(r.P2) || uParts.some(hit);
        };

        const matchesQuery = r => {
          if (!f.q.trim()) return true;
          const uParts = splitPengujiList(r.penguji);
          const ql = f.q.trim().toLowerCase();
          // Pencarian HANYA mencocokkan data TA (bukan Dosen PA)
          const roleFields =
            f.peran_dosen === 'pembimbing'
              ? [r.P1, r.P2]
              : f.peran_dosen === 'p1'
                ? [r.P1]
                : f.peran_dosen === 'p2'
                  ? [r.P2]
                  : f.peran_dosen === 'penguji'
                    ? uParts
                    : f.peran_dosen === 'ketua_penguji'
                      ? [uParts[0]]
                      : f.peran_dosen === 'anggota_penguji'
                        ? uParts.slice(1)
                        : [r.P1, r.P2, r.penguji];
          return (
            [r.nama, r.nim, r.hp, r.judul, ...roleFields, r.tahap, r.kategori, r.tahun_lulus].some(v =>
              String(v ?? '')
                .toLowerCase()
                .includes(ql)
            ) || matchPhoneQuery(r.hp, f.q)
          );
        };

        const selectedAngkatan = String(f.angkatan || '')
          .split(',')
          .map(x => x.trim())
          .filter(Boolean);

        const filteredRows = tableBaseRows.filter(r => {
          if (f.fokus === 'aktif' && !['Belum Proposal', 'Proposal', 'Sidang Komisi', 'Skripsi'].includes(r.tahap)) return false;
          if (f.kategori && f.kategori !== 'Lulus' && r.kategori !== f.kategori) return false;
          if (f.tahap && f.tahap !== 'Wisuda' && r.tahap !== f.tahap) return false;
          if (selectedAngkatan.length && !selectedAngkatan.includes(String(r.angkatan || '').trim())) return false;
          if (f.pa && r.pa !== f.pa) return false;
          if (f.p1 && r.P1 !== f.p1) return false;
          if (f.p2 && r.P2 !== f.p2) return false;
          const uParts = splitPengujiList(r.penguji);
          if (f.penguji && !uParts.includes(f.penguji)) return false;
          if (f.dosen) {
            if (!matchesRoleField(r, f.dosen, f.peran_dosen)) return false;
          } else if (f.peran_dosen) {
            if (f.peran_dosen === 'pembimbing' && !r.P1 && !r.P2) return false;
            if (f.peran_dosen === 'p1' && !r.P1) return false;
            if (f.peran_dosen === 'p2' && !r.P2) return false;
            if (f.peran_dosen === 'penguji' && !uParts.length) return false;
            if (f.peran_dosen === 'ketua_penguji' && !uParts[0]) return false;
            if (f.peran_dosen === 'anggota_penguji' && uParts.length < 2) return false;
          }
          return matchesQuery(r);
        });
        const hasScopeFilter = !!(
          f.kategori ||
          f.tahap ||
          f.angkatan ||
          (f.fokus && f.fokus !== 'semua') ||
          f.dosen ||
          f.peran_dosen ||
          f.pa ||
          f.p1 ||
          f.p2 ||
          f.penguji
        );
        const unscopedMatches =
          filteredRows.length === 0 && f.q.trim() && hasScopeFilter ? tableBaseRows.filter(matchesQuery).length : 0;
        const rows = sortMonitorRows(filteredRows, sortBy, sortDir);
        const aktifBreakdown =
          f.fokus === 'aktif'
            ? Object.entries(
                rows.reduce((acc, r) => {
                  const k = r.tahap || 'Lainnya';
                  acc[k] = (acc[k] || 0) + 1;
                  return acc;
                }, {})
              )
                .sort((a, b) => (TAHAP_ORDER[a[0]] || 99) - (TAHAP_ORDER[b[0]] || 99))
                .map(([k, v]) => num(v) + ' ' + k)
                .join(' · ')
            : '';
        const st = liveStats ?? data.stats;
        const lulusPerTahun = st?.lulus_per_tahun || {};
        const tahunLulusList = Object.keys(lulusPerTahun).sort((a, b) => b.localeCompare(a));
        const pages = Math.max(1, Math.ceil(rows.length / PAGE));
        const p = Math.min(page, pages);
        const hasFilter = !!(f.q || f.kategori || f.tahap || f.angkatan || f.fokus || f.dosen || f.peran_dosen || f.pa || f.p1 || f.p2 || f.penguji || sortBy);
        const paColOptions = unique(tableBaseRows, 'pa')
          .filter(x => x && x !== '-' && x !== '—')
          .sort((a, b) => a.localeCompare(b, 'id'))
          .map(x => [x, x, tableBaseRows.filter(r => r.pa === x).length]);
        const angkatanColOptions = unique(tableBaseRows, 'angkatan')
          .filter(Boolean)
          .sort((a, b) => Number(b) - Number(a))
          .map(x => [String(x), 'Angkatan ' + x, tableBaseRows.filter(r => String(r.angkatan || '').trim() === String(x)).length]);
        const tahapColOptions = unique(tableBaseRows, 'tahap')
          .sort((a, b) => (TAHAP_ORDER[a] || 99) - (TAHAP_ORDER[b] || 99))
          .map(x => [x, x, tableBaseRows.filter(r => r.tahap === x).length]);
        const kategoriColOptions = unique(tableBaseRows, 'kategori').map(x => [x, x, tableBaseRows.filter(r => r.kategori === x).length]);
        const p1ColOptions = unique(tableBaseRows, 'P1')
          .filter(x => x && x !== '-' && x !== '—')
          .sort((a, b) => a.localeCompare(b, 'id'))
          .map(x => [x, x, tableBaseRows.filter(r => r.P1 === x).length]);
        const p2ColOptions = unique(tableBaseRows, 'P2')
          .filter(x => x && x !== '-' && x !== '—')
          .sort((a, b) => a.localeCompare(b, 'id'))
          .map(x => [x, x, tableBaseRows.filter(r => r.P2 === x).length]);
        const pengujiColOptions = Array.from(
          new Set(tableBaseRows.flatMap(r => splitPengujiList(r.penguji)))
        )
          .sort((a, b) => a.localeCompare(b, 'id'))
          .map(x => [x, x, tableBaseRows.filter(r => splitPengujiList(r.penguji).includes(x)).length]);
        const allSummary = liveSummary ?? data.ringkasan_dosen ?? [];
        const q75Val = liveQ75 ?? data.q75;
        const summaryRows = allSummary.filter(r => sumFilter === 'Semua' || r.Status === sumFilter);

        const activeCard =
          f.fokus === 'semua'
            ? 'total'
            : f.fokus === 'aktif'
              ? 'aktif'
              : f.kategori === 'Melewati Batas'
                ? 'lewat'
                : '';

        if (!tableBaseRows.length) {
          return (
            <ui.Card title={<><ui.Icon name="chart" /> Monitoring TA</>}>
              <Empty ui={ui} icon="users" title="Belum ada mahasiswa aktif TA tercatat">
                Belum ada mahasiswa tugas akhir yang sedang berjalan pada cakupan akun Anda. Mahasiswa yang sudah selesai/lulus tidak ditampilkan di tabel ini.
              </Empty>
            </ui.Card>
          );
        }

        const exportRows = rows.map(r => {
          const uParts = splitPengujiList(r.penguji);
          return {
            NIM: r.nim,
            Nama: r.nama,
            No_HP: r.hp,
            PA: r.pa,
            Angkatan: r.angkatan,
            Tahap: r.tahap,
            Hari: r.hari,
            Status_Durasi: r.kategori,
            Tahun_Lulus: r.tahun_lulus || '',
            P1: r.P1,
            P2: r.P2,
            Ketua_Penguji: uParts[0] || '',
            Anggota_Penguji: uParts.slice(1).join(' / '),
          };
        });

        const lulusTahunIni = Number(lulusPerTahun[currentYear] || 0);
        const sortColIndexMap = {
          nama: 1,
          nim: 2,
          pa: 4,
          angkatan: 5,
          tahap: 6,
          hari_n: 7,
          kategori: 8,
          P1: 9,
          P2: 10,
        };
        const activeSortCol = sortBy ? sortColIndexMap[sortBy] || '' : '';
        const pulseCls = animTick > 0 ? (animTick % 2 === 1 ? ' pulse-a' : ' pulse-b') : '';

        return (
          <>
            <div className="stats">
              <button
                type="button"
                className={'t1-stat-trigger' + (activeCard === 'total' ? ' is-active-card' : '')}
                aria-label="Tampilkan seluruh mahasiswa monitoring TA"
                onClick={() =>
                  applyCardFilter({
                    fokus: activeCard === 'total' ? '' : 'semua',
                    kategori: '',
                    tahap: '',
                    tahun_lulus: '',
                  })
                }
              >
                <ui.Stat
                  name={role === 'dosen' ? 'Mahasiswa terkait' : 'Total mahasiswa'}
                  v={num(st.total)}
                  icon="users"
                  color="blue"
                />
              </button>
              <button
                type="button"
                className={'t1-stat-trigger' + (activeCard === 'aktif' ? ' is-active-card' : '')}
                aria-label="Tampilkan mahasiswa sedang mengerjakan TA"
                onClick={() =>
                  applyCardFilter({
                    fokus: activeCard === 'aktif' ? '' : 'aktif',
                    kategori: '',
                    tahap: '',
                    tahun_lulus: '',
                  })
                }
              >
                <ui.Stat
                  name="Sedang mengerjakan TA"
                  v={num(st.aktif)}
                  icon="book"
                  color="gold"
                  sub="Mahasiswa aktif menyusun TA"
                />
              </button>
              <button
                type="button"
                className={'t1-stat-trigger' + (activeCard === 'lewat' ? ' is-active-card' : '')}
                aria-label="Tampilkan mahasiswa melewati batas ujian"
                onClick={() =>
                  applyCardFilter({
                    fokus: '',
                    kategori: activeCard === 'lewat' ? '' : 'Melewati Batas',
                    tahap: '',
                    tahun_lulus: '',
                  })
                }
              >
                <ui.Stat
                  name="Melewati batas ujian"
                  v={num(st.periksa)}
                  icon="alert"
                  color="red"
                  sub="Lewat batas waktu pengerjaan"
                />
              </button>
              <div className="t1-stat-trigger" aria-label={'Ringkasan mahasiswa lulus tahun ' + currentYear}>
                <ui.Stat
                  name={'Total Mahasiswa Lulus Tahun ' + currentYear}
                  v={num(lulusTahunIni)}
                  icon="cap"
                  color="green"
                />
              </div>
            </div>

            <div id="t1-monitoring-card">
            <ui.Card
              title={<><ui.Icon name="users" /> Daftar Monitoring Tugas Akhir</>}
              sub={
                'Menampilkan ' +
                num(rows.length) +
                ' dari ' +
                num(tableBaseRows.length) +
                ' mahasiswa aktif TA' +
                (f.fokus === 'aktif' && aktifBreakdown ? ' (' + aktifBreakdown + ')' : '') +
                ' · Mahasiswa yang sudah selesai/lulus tidak ditampilkan di tabel.'
              }
              action={
                <div className="t1-row-actions">
                  {role === 'admin' && (
                    <>
                      <button className="btn primary small" type="button" onClick={() => openForm(null, 'single')}>
                        <ui.Icon name="users" /> Tambah Mahasiswa TA
                      </button>
                      <button className="btn soft small" type="button" onClick={() => openForm(null, 'upload')}>
                        <ui.Icon name="file" /> Upload CSV / Excel
                      </button>
                    </>
                  )}
                  <button className="btn soft small" type="button" onClick={() => downloadCsv(exportRows, 'monitoring_ta')}>
                    <ui.Icon name="download" /> Unduh CSV
                  </button>
                </div>
              }
            >
              {lulusErr && <div className="error t1-mb" role="alert">{lulusErr}</div>}
              {lulusMsg && <div className="flash t1-mb" role="status">{lulusMsg}</div>}
              {formOpen && role === 'admin' && (
                <div id="t1-mhs-form" className="t1-add-panel t1-form-stack">
                  <div className="t1-add-head-row">
                    <div className="t1-add-head">
                      <b>
                        {editNim
                          ? 'Ubah Data Mahasiswa TA'
                          : formMode === 'upload'
                            ? 'Upload File Mahasiswa TA (CSV / XLSX)'
                            : 'Tambah Mahasiswa TA'}
                      </b>
                      <small>
                        {editNim
                          ? 'NIM tidak dapat diubah. Perubahan Pembimbing dan Penguji langsung memperbarui beban dosen.'
                          : formMode === 'upload'
                            ? 'Unggah berkas CSV atau Excel (.xlsx) untuk menambahkan banyak mahasiswa TA sekaligus. Kolom wajib hanya NIM (nama, HP, dan PA terisi otomatis jika NIM sudah terdaftar di portal).'
                            : 'Isi NIM dan nama mahasiswa yang akan mengerjakan TA. Jika NIM sudah terdaftar di portal, nama, No. HP, Dosen PA, dan angkatan terisi otomatis.'}
                      </small>
                    </div>
                    {!editNim && (
                      <div className="t1-add-mode-tabs" role="tablist" aria-label="Mode tambah mahasiswa TA">
                        <button
                          type="button"
                          role="tab"
                          aria-selected={formMode === 'single'}
                          className={'t1-mode-pill' + (formMode === 'single' ? ' active' : '')}
                          onClick={() => {
                            setFormMode('single');
                            setUploadErr('');
                          }}
                        >
                          Input Satu
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={formMode === 'upload'}
                          className={'t1-mode-pill' + (formMode === 'upload' ? ' active' : '')}
                          onClick={() => {
                            setFormMode('upload');
                            setFormErr('');
                          }}
                        >
                          Upload CSV / XLSX
                        </button>
                      </div>
                    )}
                  </div>

                  {!editNim && formMode === 'upload' ? (
                    <form className="t1-form-stack" onSubmit={submitUpload} noValidate>
                      {uploadErr && <div className="error" role="alert">{uploadErr}</div>}
                      <div className="t1-template-bar">
                        <span>Belum punya format filenya? Unduh template siap isi:</span>
                        <div className="t1-row-actions">
                          <a className="btn soft small" href="/api/topik1/monitoring/template?fmt=xlsx" download>
                            <ui.Icon name="download" /> Template Excel (.xlsx)
                          </a>
                          <a className="btn soft small" href="/api/topik1/monitoring/template?fmt=csv" download>
                            <ui.Icon name="download" /> Template CSV (.csv)
                          </a>
                        </div>
                      </div>
                      <label
                        className={'t1-dropzone' + (dragOver ? ' is-dragover' : '') + (uploadFile ? ' has-file' : '')}
                        onDragOver={e => {
                          e.preventDefault();
                          setDragOver(true);
                        }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={e => {
                          e.preventDefault();
                          setDragOver(false);
                          const f0 = e.dataTransfer?.files?.[0];
                          if (f0) pickUploadFile(f0);
                        }}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                          onChange={e => pickUploadFile(e.target.files?.[0] || null)}
                        />
                        <div className="t1-dropzone-icon">
                          <ui.Icon name="file" />
                        </div>
                        {uploadFile ? (
                          <div className="t1-dropzone-body">
                            <b>{uploadFile.name}</b>
                            <small>{Math.max(1, Math.round(uploadFile.size / 1024))} KB · Klik untuk mengganti file</small>
                          </div>
                        ) : (
                          <div className="t1-dropzone-body">
                            <b>Klik untuk memilih file atau tarik &amp; lepas di sini</b>
                            <small>Mendukung format .xlsx (Excel) dan .csv · Maksimal 5 MB</small>
                          </div>
                        )}
                      </label>
                      <label className="t1-upload-check">
                        <input
                          type="checkbox"
                          checked={uploadUpdateExisting}
                          onChange={e => setUploadUpdateExisting(e.target.checked)}
                        />
                        <span>Perbarui data jika NIM sudah ada di tabel Monitoring TA (jika tidak dicentang, NIM yang sudah ada akan dilewati)</span>
                      </label>
                      <small className="muted">
                        Kolom didukung: <b>NIM</b> (wajib), <b>Nama</b>, <b>No HP</b>, <b>Dosen PA</b>, <b>Tahap</b>, <b>Tanggal Mulai</b>, <b>Pembimbing 1</b>, <b>Pembimbing 2</b>, <b>Ketua Penguji</b>, <b>Anggota Penguji 1</b>, <b>Anggota Penguji 2</b>.
                      </small>
                      <div className="t1-actions">
                        <button type="submit" className="btn primary" disabled={uploadBusy || !uploadFile}>
                          <ui.Icon name="check" /> {uploadBusy ? 'Mengimpor…' : 'Impor Data Mahasiswa'}
                        </button>
                        <button type="button" className="btn soft" onClick={closeForm} disabled={uploadBusy}>
                          Tutup
                        </button>
                      </div>
                      {uploadResult && (
                        <div className="t1-import-summary">
                          <div className="t1-import-badges">
                            <span className="t1-imp-pill is-ok">Ditambahkan: <b>{num(uploadResult.added)}</b></span>
                            {uploadResult.updated > 0 && (
                              <span className="t1-imp-pill is-info">Diperbarui: <b>{num(uploadResult.updated)}</b></span>
                            )}
                            <span className="t1-imp-pill is-muted">Dilewati: <b>{num(uploadResult.skipped)}</b></span>
                            {uploadResult.failed > 0 && (
                              <span className="t1-imp-pill is-err">Gagal: <b>{num(uploadResult.failed)}</b></span>
                            )}
                          </div>
                          {Array.isArray(uploadResult.errors) && uploadResult.errors.length > 0 && (
                            <div className="t1-import-errors">
                              <b>Rincian baris yang gagal ({num(uploadResult.failed)}):</b>
                              <ul>
                                {uploadResult.errors.map((er, idx) => (
                                  <li key={idx}>
                                    <b>Baris {er.baris}</b> ({er.nim || '—'}{er.nama ? ' · ' + er.nama : ''}): {er.pesan}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </form>
                  ) : (
                  <form className="t1-form-stack" onSubmit={submitForm} noValidate>
                  {formErr && <div className="error" role="alert">{formErr}</div>}
                  <div className="t1-mhs-grid">
                    <label className="t1-field">
                      <span>
                        NIM <em className="red-text">*</em>
                      </span>
                      <input
                        name="mhs_nim"
                        value={form.nim}
                        onChange={e => setField('nim', e.target.value)}
                        disabled={!!editNim}
                        maxLength={15}
                        placeholder="Contoh: E1E124001"
                        autoComplete="off"
                      />
                    </label>
                    <label className="t1-field">
                      <span>
                        Nama mahasiswa <em className="red-text">*</em>
                      </span>
                      <input
                        name="mhs_nama"
                        value={form.nama}
                        onChange={e => setField('nama', e.target.value)}
                        maxLength={120}
                        placeholder="Nama lengkap"
                        autoComplete="off"
                      />
                    </label>
                    <label className="t1-field">
                      <span>No. HP</span>
                      <input
                        name="mhs_hp"
                        value={form.hp}
                        onChange={e => setField('hp', e.target.value)}
                        maxLength={20}
                        inputMode="tel"
                        placeholder="08xxxxxxxxxx"
                        autoComplete="off"
                      />
                    </label>
                    <div className="t1-field">
                      <span className="t1-field-label">Dosen PA</span>
                      <StyledSelect
                        variant="form"
                        searchable
                        wide
                        ariaLabel="Dosen PA"
                        menuTitle="Pilih Dosen PA (IT)"
                        searchPlaceholder="Cari nama dosen PA…"
                        value={form.pa}
                        options={[
                          {value: '', label: 'Belum ditentukan'},
                          ...Array.from(new Set([...(data.pa_options || unique(allRows, 'pa')), ...(form.pa ? [form.pa] : [])])).map(x => ({
                            value: x,
                            label: x,
                          })),
                        ]}
                        onChange={v => setField('pa', v)}
                      />
                    </div>
                    <label className="t1-field">
                      <span>Angkatan</span>
                      <input
                        name="mhs_angkatan"
                        value={form.angkatan}
                        readOnly
                        maxLength={4}
                        placeholder="Otomatis dari NIM (E1E1xx…)"
                        autoComplete="off"
                      />
                    </label>
                    <div className="t1-field">
                      <span className="t1-field-label">Tahap TA</span>
                      <StyledSelect
                        variant="form"
                        ariaLabel="Tahap TA"
                        menuTitle="Pilih Tahap TA"
                        value={form.tahap}
                        options={editNim ? MHS_TAHAP_EDIT : MHS_TAHAP}
                        dotColors={MHS_TAHAP_DOTS}
                        onChange={v => setField('tahap', v)}
                      />
                    </div>
                    <label className="t1-field">
                      <span>Tanggal mulai tahap</span>
                      <input
                        name="mhs_tgl_mulai"
                        type="date"
                        value={form.tgl_mulai}
                        onChange={e => setField('tgl_mulai', e.target.value)}
                        disabled={form.tahap === 'Wisuda'}
                      />
                      <small className="muted">
                        {form.tahap === 'Wisuda'
                          ? 'Tidak diperlukan pada tahap Wisuda.'
                          : form.tahap === 'Belum Proposal'
                            ? 'Tanggal penetapan pembimbing (batas 90 hari, peringatan oranye jika lewat). Kosong = belum dihitung.'
                            : 'Dipakai menghitung jumlah hari (batas 180 hari). Kosong = hari ini.'}
                      </small>
                    </label>
                    <div className="t1-field">
                      <span className="t1-field-label">Pembimbing 1</span>
                      <StyledSelect
                        variant="form"
                        searchable
                        wide
                        ariaLabel="Pembimbing 1"
                        menuTitle="Pilih Pembimbing 1"
                        searchPlaceholder="Cari nama dosen…"
                        value={form.p1}
                        options={[
                          {value: '', label: 'Belum ditentukan'},
                          ...Array.from(new Set([...(data.dosen_options || []), ...(form.p1 ? [form.p1] : [])])).map(x => ({
                            value: x,
                            label: x,
                          })),
                        ]}
                        onChange={v => setField('p1', v)}
                      />
                    </div>
                    <div className="t1-field">
                      <span className="t1-field-label">Pembimbing 2</span>
                      <StyledSelect
                        variant="form"
                        searchable
                        wide
                        ariaLabel="Pembimbing 2"
                        menuTitle="Pilih Pembimbing 2"
                        searchPlaceholder="Cari nama dosen…"
                        value={form.p2}
                        options={[
                          {value: '', label: 'Belum ditentukan'},
                          ...Array.from(new Set([...(data.dosen_options || []), ...(form.p2 ? [form.p2] : [])]))
                            .filter(x => x !== form.p1)
                            .map(x => ({value: x, label: x})),
                        ]}
                        onChange={v => setField('p2', v)}
                      />
                    </div>
                    {(() => {
                      const allPengujiPool = Array.from(
                        new Set([
                          ...(data.dosen_options || []),
                          ...(form.ketua_penguji ? [form.ketua_penguji] : []),
                          ...(form.anggota_penguji_1 ? [form.anggota_penguji_1] : []),
                          ...(form.anggota_penguji_2 ? [form.anggota_penguji_2] : []),
                        ])
                      ).sort((a, b) => a.localeCompare(b, 'id'));
                      const blockedBimb = new Set([form.p1, form.p2].filter(Boolean));
                      const ketuaOpts = allPengujiPool.filter(
                        x =>
                          !blockedBimb.has(x) &&
                          x !== form.anggota_penguji_1 &&
                          x !== form.anggota_penguji_2 &&
                          !isBlockedKetuaPenguji(x)
                      );
                      const ang1Opts = allPengujiPool.filter(
                        x => !blockedBimb.has(x) && x !== form.ketua_penguji && x !== form.anggota_penguji_2
                      );
                      const ang2Opts = allPengujiPool.filter(
                        x => !blockedBimb.has(x) && x !== form.ketua_penguji && x !== form.anggota_penguji_1
                      );
                      return (
                        <>
                          <div className="t1-field">
                            <span className="t1-field-label">Ketua Penguji</span>
                            <StyledSelect
                              variant="form"
                              searchable
                              wide
                              ariaLabel="Ketua Penguji"
                              menuTitle="Pilih Ketua Penguji"
                              searchPlaceholder="Cari nama ketua penguji…"
                              value={form.ketua_penguji}
                              options={[
                                {value: '', label: 'Belum ditentukan'},
                                ...ketuaOpts.map(x => ({value: x, label: x})),
                              ]}
                              onChange={v => setField('ketua_penguji', v)}
                            />
                          </div>
                          <div className="t1-field">
                            <span className="t1-field-label">Anggota Penguji 1</span>
                            <StyledSelect
                              variant="form"
                              searchable
                              wide
                              ariaLabel="Anggota Penguji 1"
                              menuTitle="Pilih Anggota Penguji 1"
                              searchPlaceholder="Cari nama anggota penguji 1…"
                              value={form.anggota_penguji_1}
                              options={[
                                {value: '', label: 'Belum ditentukan'},
                                ...ang1Opts.map(x => ({value: x, label: x})),
                              ]}
                              onChange={v => setField('anggota_penguji_1', v)}
                            />
                          </div>
                          <div className="t1-field">
                            <span className="t1-field-label">Anggota Penguji 2</span>
                            <StyledSelect
                              variant="form"
                              searchable
                              wide
                              ariaLabel="Anggota Penguji 2"
                              menuTitle="Pilih Anggota Penguji 2"
                              searchPlaceholder="Cari nama anggota penguji 2…"
                              value={form.anggota_penguji_2}
                              options={[
                                {value: '', label: 'Belum ditentukan'},
                                ...ang2Opts.map(x => ({value: x, label: x})),
                              ]}
                              onChange={v => setField('anggota_penguji_2', v)}
                            />
                          </div>
                        </>
                      );
                    })()}
                  </div>
                  <div className="t1-actions">
                    <button type="submit" className="btn primary" disabled={formBusy}>
                      <ui.Icon name="check" /> {formBusy ? 'Menyimpan…' : editNim ? 'Simpan Perubahan' : 'Tambah Mahasiswa'}
                    </button>
                    <button type="button" className="btn soft" onClick={closeForm} disabled={formBusy}>
                      Batal
                    </button>
                  </div>
                  </form>
                  )}
                </div>
              )}
              <div className="filterbar v71-filters">
                <label className="v71-search-field">
                  <span>Pencarian mahasiswa</span>
                  <div className="v71-search-input">
                    <ui.Icon name="search" />
                    <input
                      name="mon_q"
                      value={f.q}
                      onChange={e => set('q', e.target.value)}
                      placeholder="Nama, NIM, HP, judul, pembimbing, atau penguji…"
                      aria-label="Cari mahasiswa TA"
                    />
                  </div>
                </label>
                {f.fokus === 'aktif' && (
                  <button
                    type="button"
                    className="t1-focus-chip"
                    onClick={() => applyCardFilter({fokus: ''})}
                    title="Hapus filter Sedang mengerjakan TA"
                  >
                    <span>Sedang TA</span>
                    <span aria-hidden="true">×</span>
                  </button>
                )}
                {selectedAngkatan.length > 0 && (
                  <button
                    type="button"
                    className="t1-focus-chip"
                    onClick={() => set('angkatan', '')}
                    title="Hapus filter angkatan"
                  >
                    <span>Angkatan {selectedAngkatan.join(', ')}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                )}
                {f.dosen && (
                  <button
                    type="button"
                    className="t1-focus-chip"
                    onClick={() => applyCardFilter({dosen: '', peran_dosen: ''})}
                    title="Hapus filter dosen"
                  >
                    <span>
                      {(f.peran_dosen === 'pembimbing'
                        ? 'Pembimbing'
                        : f.peran_dosen === 'penguji'
                          ? 'Penguji'
                          : 'Dosen') +
                        ': ' +
                        f.dosen}
                    </span>
                    <span aria-hidden="true">×</span>
                  </button>
                )}
                {f.tahun_lulus && (
                  <button
                    type="button"
                    className="t1-focus-chip"
                    onClick={() => set('tahun_lulus', '')}
                    title="Hapus filter tahun lulus"
                  >
                    <span>Lulus {f.tahun_lulus}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                )}
                {hasFilter && (
                  <button type="button" className="btn soft" onClick={reset}>
                    Reset filter
                  </button>
                )}
              </div>

              {rows.length === 0 && f.q.trim() && unscopedMatches > 0 && (
                <div
                  className="flash t1-mb"
                  role="status"
                  style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap'}}
                >
                  <span>
                    Tidak ditemukan pada filter aktif, namun ditemukan <b>{num(unscopedMatches)}</b> mahasiswa dengan
                    pencarian &ldquo;{f.q.trim()}&rdquo; di seluruh data Monitoring TA.
                  </span>
                  <button
                    type="button"
                    className="btn primary small"
                    onClick={() => {
                      const next = {
                        q: f.q,
                        kategori: '',
                        tahap: '',
                        angkatan: '',
                        fokus: '',
                        tahun_lulus: '',
                        dosen: '',
                        peran_dosen: '',
                        pa: '',
                        p1: '',
                        p2: '',
                        penguji: '',
                      };
                      setF(next);
                      syncUrl(next);
                      setPage(1);
                    }}
                  >
                    Tampilkan dari semua data
                  </button>
                </div>
              )}

              <div
                className={'t1-mon-table-wrap' + (sortBy ? ' is-sorted' : '') + (sortDir ? ' dir-' + sortDir : '') + pulseCls}
                data-sort-col={activeSortCol}
              >
                <ui.Table
                  head={[
                      <ColumnSort label="Mahasiswa" sortKey="nama" sortBy={sortBy} sortDir={sortDir} onSort={onSort} />,
                      <ColumnSort label="NIM" sortKey="nim" sortBy={sortBy} sortDir={sortDir} onSort={onSort} />,
                      'No. HP',
                      ...(role === 'admin'
                        ? [
                            <ColumnFilter
                              label="PA"
                              value={f.pa}
                              onChange={v => set('pa', v)}
                              options={paColOptions}
                              allLabel="Semua Dosen PA"
                              menuTitle="Filter Dosen PA"
                              searchable
                              wide
                              searchPlaceholder="Cari nama Dosen PA…"
                            />,
                          ]
                        : ['Peran']),
                      <ColumnSortMultiFilter
                        label="Angkatan"
                        sortKey="angkatan"
                        sortBy={sortBy}
                        sortDir={sortDir}
                        onSort={onSort}
                        selected={selectedAngkatan}
                        onChange={vals => set('angkatan', vals.join(','))}
                        options={angkatanColOptions}
                        allLabel="Semua angkatan"
                        menuTitle="Urutkan & Filter Angkatan"
                      />,
                      <ColumnFilter
                        label="Tahap"
                        value={f.tahap}
                        onChange={v => set('tahap', v)}
                        options={tahapColOptions}
                        allLabel="Semua tahap"
                        menuTitle="Filter Tahap TA"
                      />,
                      <ColumnSort label="Hari" sortKey="hari_n" sortBy={sortBy} sortDir={sortDir} onSort={onSort} />,
                      <ColumnFilter
                        label="Status Durasi"
                        value={f.kategori}
                        onChange={v => set('kategori', v)}
                        options={kategoriColOptions}
                        allLabel="Semua status durasi"
                        menuTitle="Filter Status Durasi"
                      />,
                      <ColumnFilter
                        label="Pembimbing 1"
                        value={f.p1}
                        onChange={v => set('p1', v)}
                        options={p1ColOptions}
                        allLabel="Semua Pembimbing 1"
                        menuTitle="Filter Pembimbing 1"
                        searchable
                        wide
                        searchPlaceholder="Cari nama Pembimbing 1…"
                      />,
                      <ColumnFilter
                        label="Pembimbing 2"
                        value={f.p2}
                        onChange={v => set('p2', v)}
                        options={p2ColOptions}
                        allLabel="Semua Pembimbing 2"
                        menuTitle="Filter Pembimbing 2"
                        searchable
                        wide
                        searchPlaceholder="Cari nama Pembimbing 2…"
                      />,
                      <ColumnFilter
                        label="Penguji"
                        value={f.penguji}
                        onChange={v => set('penguji', v)}
                        options={pengujiColOptions}
                        allLabel="Semua Penguji"
                        menuTitle="Filter Dosen Penguji"
                        searchable
                        wide
                        searchPlaceholder="Cari nama dosen penguji…"
                      />,
                      ...(role === 'admin' ? ['Aksi'] : []),
                    ]}
                rows={rows.slice((p - 1) * PAGE, p * PAGE).map(r => [
                  <Person name={r.nama} nim={r.nim} />,
                  <code className="t1-nim-code">{r.nim}</code>,
                  dash(r.hp),
                  role === 'admin' ? dash(r.pa) : <Pill kind="pending">{r.peran.join(', ') || '—'}</Pill>,
                  r.angkatan,
                  role === 'admin' && r.tahap !== 'DO' ? (
                    <StyledSelect
                      ariaLabel={'Ubah tahap ' + r.nim}
                      menuTitle="Ubah Tahap TA"
                      value={MHS_TAHAP_EDIT.includes(r.tahap) ? r.tahap : 'Proposal'}
                      options={MHS_TAHAP_EDIT}
                      dotColors={MHS_TAHAP_DOTS}
                      disabled={busyNim === r.nim}
                      onChange={v => requestChangeTahap(r, v)}
                    />
                  ) : (
                    r.tahap
                  ),
                  r.hari_n == null ? (
                    '—'
                  ) : (
                    <span
                      className={
                        r.lewat_batas
                          ? r.lewat_batas_tone === 'warning' || r.tahap === 'Belum Proposal'
                            ? 't1-orange-text t1-strong'
                            : 'red-text t1-strong'
                          : ''
                      }
                    >
                      {num(r.hari_n)}
                    </span>
                  ),
                  <div className="t1-status-cell">
                    <Pill kind={kategoriKind(r.kategori, r.lewat_batas, r.tahap, r.lewat_batas_tone)}>
                      {r.kategori}
                    </Pill>
                    {r.kategori === 'Lulus' && r.tahun_lulus && <small className="t1-year-sub">Tahun {r.tahun_lulus}</small>}
                  </div>,
                  dash(r.P1),
                  dash(r.P2),
                  <PengujiEyeButton
                    pengujiText={r.penguji}
                    nama={r.nama}
                    nim={r.nim}
                    angkatan={r.angkatan}
                    judul={r.judul}
                    emptyText="—"
                    canReorder={role === 'admin'}
                    csrf={d?.csrf || ''}
                    onReordered={out => {
                      setLiveRows(prev =>
                        (prev ?? data.rows ?? []).map(row =>
                          row.nim === out.nim
                            ? {
                                ...row,
                                penguji: out.penguji,
                                ketua_penguji: out.ketua_penguji,
                                anggota_penguji: out.anggota_penguji,
                              }
                            : row
                        )
                      );
                    }}
                  />,
                  ...(role === 'admin'
                    ? [
                        <div className="t1-icon-actions">
                          {r.lulus_manual ? (
                            <button
                              type="button"
                              className="t1-icon-btn is-warn"
                              disabled={busyNim === r.nim}
                              title={busyNim === r.nim ? 'Memproses…' : 'Kembalikan Lulus'}
                              aria-label={'Kembalikan lulus ' + r.nim}
                              onClick={() => confirmToggleLulus(r, true)}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M3 7v6h6" />
                                <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
                              </svg>
                            </button>
                          ) : r.tahap === 'Wisuda' ? (
                            <span
                              className="t1-icon-badge is-done"
                              title="Sudah Wisuda / Lulus"
                              aria-label="Sudah Wisuda"
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            </span>
                          ) : (
                            (() => {
                              const lockedByPortal = Boolean(r.has_portal_pengajuan && !r.bisa_tandai_lulus);
                              const titleText =
                                busyNim === r.nim
                                  ? 'Memproses…'
                                  : lockedByPortal
                                    ? r.alasan_belum_lulus || 'Belum memenuhi syarat kelulusan (Ujian Skripsi & Berkas Yudisium).'
                                    : r.tahap === 'Belum Proposal'
                                      ? 'Mahasiswa masih tahap Belum Proposal'
                                      : (data.min_selesai_hari ?? 0) > 0 && r.hari_n != null && r.hari_n < data.min_selesai_hari
                                        ? 'Tandai Lulus (minimal ' + data.min_selesai_hari + ' hari setelah Proposal/Skripsi)'
                                        : r.has_portal_pengajuan
                                          ? 'Berkas Yudisium lengkap (' +
                                            (r.berkas_yudisium_count || 0) +
                                            '/' +
                                            (r.berkas_yudisium_total || 5) +
                                            ') & Ujian Skripsi selesai — Klik untuk Tandai Lulus / Wisuda'
                                          : 'Tandai Lulus / Wisuda';
                              return (
                                <button
                                  type="button"
                                  className="t1-icon-btn is-success"
                                  disabled={busyNim === r.nim || lockedByPortal}
                                  title={titleText}
                                  aria-label={'Tandai lulus ' + r.nim}
                                  onClick={() => confirmToggleLulus(r, false)}
                                >
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="m2 9 10-5 10 5-10 5L2 9Z" />
                                    <path d="M6 12v5c3 2.5 9 2.5 12 0v-5" />
                                    <path d="M22 9v6" />
                                  </svg>
                                </button>
                              );
                            })()
                          )}
                          <button
                            type="button"
                            className="t1-icon-btn is-edit"
                            disabled={busyNim === r.nim}
                            title="Ubah Data Mahasiswa TA"
                            aria-label={'Ubah data ' + r.nim}
                            onClick={() => openForm(r)}
                          >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className="t1-icon-btn is-danger"
                            disabled={busyNim === r.nim}
                            title="Hapus Data TA"
                            aria-label={'Hapus ' + r.nim}
                            onClick={() => confirmRemoveMhs(r)}
                          >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                              <path d="M10 11v6" />
                              <path d="M14 11v6" />
                              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                            </svg>
                          </button>
                        </div>,
                      ]
                    : []),
                ])}
                />
              </div>
              <Pagination page={p} pages={pages} onChange={setPage} />
            </ui.Card>
            </div>

            {role !== 'admin' && (
              <NoteStrip ui={ui}>
                Kolom PA dan No. HP dilengkapi dari dataset mahasiswa PA berdasarkan NIM. Tanda “—” berarti NIM belum ditemukan atau nilainya kosong pada sumber. Data tanggal ujian angkatan 2023 belum tersedia pada berkas monitoring.
              </NoteStrip>
            )}

            {role === 'admin' && allSummary.length > 0 && (
              <ui.Card
                title={<><ui.Icon name="chart" /> Rekap Pembimbing per Dosen</>}
                sub="Rekap mahasiswa bimbingan aktif (Pembimbing 1 & 2), tidak termasuk Penguji. Klik nama dosen untuk melihat daftarnya di tabel atas."
                action={
                  <div className="t1-mini-tabs" role="tablist" aria-label="Filter status homebase dosen">
                    {['Semua', 'Homebase TI', 'Nonbase'].map(stName => (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={sumFilter === stName}
                        className={'btn small ' + (sumFilter === stName ? 'primary' : 'soft')}
                        key={stName}
                        onClick={() => setSumFilter(stName)}
                      >
                        {stName}
                      </button>
                    ))}
                  </div>
                }
              >
                <ui.Table
                  head={[
                    'Dosen Pembimbing',
                    'Status',
                    'Melewati Batas (90/180 hr)',
                    'Terlama (hr)',
                  ]}
                  rows={summaryRows.map(s => {
                    const lewatTotal = Number(s.melewati_batas || 0);
                    const onlyOrange = lewatTotal > 0 && Number(s.melewati_batas_red || 0) === 0 && Number(s.melewati_batas_orange || 0) > 0;
                    return [
                      <button
                        type="button"
                        className="t1-rekap-dosen-btn"
                        title={'Filter tabel Monitoring TA ke mahasiswa bimbingan (P1 & P2) ' + s.Dosen}
                        onClick={() =>
                          applyCardFilter({
                            q: '',
                            fokus: '',
                            kategori: '',
                            tahap: '',
                            angkatan: '',
                            pa: '',
                            p1: '',
                            p2: '',
                            penguji: '',
                            dosen: s.Dosen,
                            peran_dosen: 'pembimbing',
                          })
                        }
                      >
                        {s.Dosen}
                      </button>,
                      s.Status,
                      lewatTotal > 0 ? (
                        <button
                          type="button"
                          className={'t1-rekap-over-btn' + (onlyOrange ? ' is-orange' : ' is-danger')}
                          title={'Klik untuk melihat ' + lewatTotal + ' mahasiswa melewati batas bimbingan ' + s.Dosen}
                          aria-label={'Lihat ' + lewatTotal + ' mahasiswa melewati batas bimbingan ' + s.Dosen}
                          onClick={() => setRekapModal(s)}
                        >
                          <span>{s.melewati_batas}</span>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <polyline points="9 18 15 12 9 6" />
                          </svg>
                        </button>
                      ) : (
                        <span className="muted">0</span>
                      ),
                      s.terlama !== '' && s.terlama != null ? num(s.terlama) : <span className="muted">—</span>,
                    ];
                  })}
                />
              </ui.Card>
            )}

            {rekapModal &&
              typeof document !== 'undefined' &&
              createPortal(
                <div
                  className="t1-modal-bg t1-bimb-backdrop"
                  role="dialog"
                  aria-modal="true"
                  aria-label={'Mahasiswa melewati batas bimbingan ' + rekapModal.Dosen}
                  onClick={e => {
                    if (e.target === e.currentTarget) setRekapModal(null);
                  }}
                >
                  <div className="t1-modal t1-rekap-modal">
                    <div className="t1-modal-head">
                      <div>
                        <h3>{rekapModal.Dosen}</h3>
                        <p className="t1-prop-sub">
                          {num((rekapModal.melewati_batas_students || []).length)} mahasiswa melewati batas
                        </p>
                      </div>
                      <button
                        type="button"
                        className="t1-modal-close"
                        onClick={() => setRekapModal(null)}
                        aria-label="Tutup daftar mahasiswa melewati batas"
                      >
                        ×
                      </button>
                    </div>
                    <div className="t1-rekap-list-wrap">
                      {(rekapModal.melewati_batas_students || []).length ? (
                        <ul className="t1-rekap-list">
                          {(rekapModal.melewati_batas_students || []).map((m, idx) => {
                            const isOrange = m.lewat_batas_tone === 'warning' || m.tahap === 'Belum Proposal';
                            return (
                              <li
                                key={(m.nim || m.nama) + idx}
                                className="t1-rekap-row"
                                style={{animationDelay: Math.min(idx, 10) * 35 + 'ms'}}
                              >
                                <div className="t1-rekap-main">
                                  {m.nim ? (
                                    <a className="t1-rekap-name" href={'/detail/' + encodeURIComponent(m.nim)}>
                                      {m.nama}
                                    </a>
                                  ) : (
                                    <span className="t1-rekap-name">{m.nama}</span>
                                  )}
                                  {m.nim && <span className="t1-rekap-nim">{m.nim}</span>}
                                </div>
                                <div className={'t1-rekap-days' + (isOrange ? ' is-orange' : ' is-danger')}>
                                  {num(m.hari_n)} hari
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <div className="t1-bimb-empty">Tidak ada mahasiswa yang melewati batas.</div>
                      )}
                    </div>
                  </div>
                </div>,
                document.body
              )}
          </>
        );
      }}
    </Loader>
  );
}
