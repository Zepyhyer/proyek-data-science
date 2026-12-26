import React from 'react';
import {
  Empty,
  KBK_LABEL,
  KbkBadge,
  Loader,
  NoteStrip,
  PAGE,
  Pagination,
  Person,
  Pill,
  ROLES_LABEL,
  RiwayatPerubahan,
  StyledSelect,
  SuratBadges,
  TimDosenGrid,
  dash,
  dateTimeId,
  downloadCsv,
  kategoriKind,
  matchPhoneQuery,
  num,
  unique,
  useSection,
} from './TugasAkhirShared.jsx';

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
      setEditForm(prev => {
        if (prev.penguji.includes(key)) return {...prev, penguji: prev.penguji.filter(k => k !== key)};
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
      if (out.item && editing?.id === item.id) {
        setEditing(out.item);
        setEditForm({
          p1: out.item.p1_key || '',
          p2: out.item.p2_key || '',
          penguji: (out.item.penguji_keys_list || []).slice(0, 3),
          catatan: out.item.catatan || '',
        });
      }
      setTableMsg(
        'Pembimbing 1 (' +
          item.p1_nama +
          ') & Pembimbing 2 (' +
          item.p2_nama +
          ') untuk ' +
          item.nama +
          ' berhasil ditetapkan dan kini tampil di akun mahasiswa. Tim Penguji menyusul pada tahap berikutnya.'
      );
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
      setLiveSubs(out.items || []);
      if (out.dosen) setLiveDosen(out.dosen);
      if (out.item) {
        setEditing(out.item);
        setEditForm({
          p1: out.item.p1_key || '',
          p2: out.item.p2_key || '',
          penguji: (out.item.penguji_keys_list || []).slice(0, 3),
          catatan: out.item.catatan || '',
        });
      }
      setSaveMsg(
        editing.status === 'Ditolak'
          ? 'Pengajuan judul diterima kembali dan Pembimbing 1 & 2 berhasil ditetapkan (Tim Penguji menyusul menjelang ujian).'
          : cleanPenguji.length > 0
            ? 'Penetapan Pembimbing & Tim Penguji berhasil disimpan. Mahasiswa siap masuk penjadwalan ujian.'
            : 'Pembimbing 1 & 2 berhasil ditetapkan dan langsung tampil di akun mahasiswa. Tim Penguji dapat ditambahkan pada tahap berikutnya.'
      );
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
    } catch (err) {
      setRejectErr(err.message);
    } finally {
      setRejecting(false);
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
          return [item.nama, item.nim, item.judul, item.p1_nama, item.p2_nama, item.penguji_nama, item.catatan].some(v =>
            String(v ?? '')
              .toLowerCase()
              .includes(ql)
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
          const cap = roleKey === 'P1' ? p.Kapasitas_P1 : roleKey === 'P2' ? p.Kapasitas_P2 : p.Kapasitas_Penguji;
          const used = roleKey === 'P1' ? p.P1 : roleKey === 'P2' ? p.P2 : p.Penguji;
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
            const cap = roleKey === 'P1' ? prof.Kapasitas_P1 : roleKey === 'P2' ? prof.Kapasitas_P2 : prof.Kapasitas_Penguji;
            const used = roleKey === 'P1' ? prof.P1 : roleKey === 'P2' ? prof.P2 : prof.Penguji;
            const nextUsed = prevAssigned && editing.status !== 'Ditolak' ? used : used + 1;
            if (nextUsed > cap) {
              warns.push(label + ': ' + prof.Dosen + ' (' + nextUsed + '/' + cap + ' · OVER +' + (nextUsed - cap) + ')');
            }
          };
          check(editForm.p1, 'P1', 'Pembimbing 1', editForm.p1 === editing.p1_key);
          check(editForm.p2, 'P2', 'Pembimbing 2', editForm.p2 === editing.p2_key);
          editForm.penguji
            .filter(k => k && k !== editForm.p1 && k !== editForm.p2)
            .forEach((k, i) => check(k, 'Penguji', 'Penguji ' + (i + 1), (editing.penguji_keys_list || []).includes(k)));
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
              <ui.Stat name="Menunggu Pengesahan" v={num(autoCount)} icon="target" color="gold" sub="Rekomendasi otomatis pembimbing" />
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

                    {editing.status === 'Ditetapkan' ? (
                      <>
                        <small className="muted">
                          Tahap 2 — Tim Penguji (isi 1–3 dosen penguji setelah pembimbing menyetujui kelayakan ujian agar mahasiswa siap dijadwalkan).
                        </small>
                        <div className="t1-penguji-selects">
                          {[0, 1, 2].map(idx => {
                            const curVal = editForm.penguji[idx] || '';
                            const taken = new Set([editForm.p1, editForm.p2, ...editForm.penguji.filter((_, j) => j !== idx)]);
                            return (
                              <div className="t1-field" key={idx}>
                                <span className="t1-field-label">Penguji {idx + 1}</span>
                                <StyledSelect
                                  variant="form"
                                  searchable
                                  wide
                                  ariaLabel={'Penguji ' + (idx + 1)}
                                  menuTitle={'Pilih Penguji ' + (idx + 1)}
                                  searchPlaceholder="Cari nama dosen…"
                                  value={curVal}
                                  options={[
                                    {value: '', label: '(Kosongkan)'},
                                    ...profiles
                                      .filter(p => !taken.has(p.key))
                                      .map(p => ({value: p.key, label: dosenOptLabel(p, 'Penguji')})),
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
                              ? 'Simpan Pembimbing & Penguji'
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
                      <button
                        type="button"
                        className="btn t1-btn-danger"
                        disabled={saving || rejecting}
                        onClick={() => openRejectModal(editing, editing.status === 'Ditolak' ? editing.catatan || '' : editForm.catatan)}
                      >
                        <ui.Icon name="alert" /> {editing.status === 'Ditolak' ? 'Ubah Catatan Penolakan' : 'Tolak & Beri Catatan'}
                      </button>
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
                    <div className="v61-skeleton" role="status">
                      <b>Menghitung saran rekomendasi…</b>
                    </div>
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
                      placeholder="Cari nama mahasiswa, NIM, judul, atau dosen…"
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
                    head={['Mahasiswa / NIM', 'Judul Tugas Akhir', 'KBK', 'Pembimbing 1', 'Pendamping (P2)', 'Tim Penguji', 'Status', 'Aksi']}
                    rows={filteredSubs.slice((sp - 1) * PAGE, sp * PAGE).map(item => {
                      const rejected = item.status === 'Ditolak';
                      return [
                        <Person name={item.nama} nim={item.nim} sub={item.nim + (item.angkatan ? ' · ' + item.angkatan : '')} />,
                        <div>
                          <b>{item.judul}</b>
                          <small>{dateTimeId(item.updated_at || item.created_at)}</small>
                          {item.kemiripan_skor != null && (
                            <small className={item.kemiripan_skor >= 60 ? 'red-text' : ''}>
                              Kemiripan judul: {num(item.kemiripan_skor, 1)}% ({item.kemiripan_status || 'Terukur'})
                            </small>
                          )}
                          {rejected && item.catatan && (
                            <small className="red-text t1-reject-snippet">Catatan penolakan: {item.catatan}</small>
                          )}
                          <SuratBadges item={item} ui={ui} />
                        </div>,
                        <KbkBadge value={item.kbk_pilihan || item.kbk_prediksi} />,
                        rejected ? <span className="muted">—</span> : <b>{dash(item.p1_nama)}</b>,
                        rejected ? <span className="muted">—</span> : dash(item.p2_nama),
                        rejected ? <span className="muted">—</span> : dash(item.penguji_nama),
                        <div>
                          <Pill kind={rejected ? 'danger' : item.status === 'Ditetapkan' ? 'success' : 'pending'}>
                            {rejected
                              ? item.ditetapkan_oleh === 'Ketua Jurusan'
                                ? 'Ditolak Ketua Jurusan'
                                : 'Ditolak Prodi'
                              : item.status === 'Ditetapkan'
                                ? 'Disahkan Prodi'
                                : item.status === 'Otomatis'
                                  ? 'Rekomendasi Otomatis'
                                  : 'Menunggu Seleksi'}
                          </Pill>
                          {!rejected && item.direvisi && (
                            <small style={{color:'#b45309',fontWeight:600}}>Revisi ke-{item.jumlah_revisi} mahasiswa</small>
                          )}
                          {!rejected && item.tahap_pengajuan && (
                            <small style={{color:'#1d4ed8',fontWeight:600}}>{item.tahap_pengajuan}</small>
                          )}
                          {item.acc_pembimbing && <small style={{color:'#0c947c',fontWeight:600}}>ACC Pembimbing ✓</small>}
                          {!rejected && item.diubah && <small>Update {item.jumlah_perubahan}x</small>}
                        </div>,
                        <div className="t1-row-actions">
                          {!rejected && item.status !== 'Ditetapkan' && item.p1_key && item.p2_key && (
                            <button
                              type="button"
                              className="btn small primary"
                              disabled={quickBusyId === item.id || saving || rejecting}
                              onClick={() => quickApprovePembimbing(item)}
                            >
                              {quickBusyId === item.id ? 'Menetapkan…' : 'Tetapkan Pembimbing'}
                            </button>
                          )}
                          <button
                            type="button"
                            className={'btn small ' + (editing?.id === item.id ? 'primary' : 'soft')}
                            onClick={() => openEditor(item)}
                          >
                            {editing?.id === item.id
                              ? 'Sedang Diedit'
                              : rejected
                                ? 'Tinjau Ulang'
                                : item.status === 'Ditetapkan'
                                  ? 'Atur Pembimbing / Penguji'
                                  : 'Ubah Pembimbing'}
                          </button>
                          <button
                            type="button"
                            className="btn small t1-btn-danger"
                            onClick={() => openRejectModal(item)}
                          >
                            {rejected ? 'Ubah Catatan' : 'Tolak'}
                          </button>
                        </div>,
                      ];
                    })}
                  />
                  <Pagination page={sp} pages={subPages} onChange={setSubPage} />
                </>
              )}
            </ui.Card>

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
        <p className="muted t1-mb">Penguji dari bidang keahlian (KBK) yang sama diutamakan. Pilih hingga 3 penguji.</p>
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
            return (
              <div className={'t1-candidate' + (i === 0 ? ' top1' : '')} key={x.key}>
                <span className="t1-rank">{i + 1}</span>
                <div className="t1-cand-body">
                  <b>{x.Dosen}</b>
                  <div className="t1-cand-meta">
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
                      {picked ? 'Terpilih sebagai ' + r.role : 'Pilih sebagai ' + r.role}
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
        Metode: {r.method}. Skor dipakai untuk mengurutkan kandidat dan tidak otomatis mengubah kuota dosen.
      </p>
    </ui.Card>
  );
}

const EMPTY_MHS_FORM = {nim: '', nama: '', hp: '', pa: '', angkatan: '', tahap: 'Belum Proposal', tgl_mulai: '', p1: '', p2: ''};
const MHS_TAHAP = ['Belum Proposal', 'Proposal', 'Skripsi'];
const MHS_TAHAP_DOTS = {'Belum Proposal': '#d69213', Proposal: '#2563eb', Skripsi: '#7c3aed'};

function angkatanFromNim(nim) {
  const clean = String(nim || '').trim().toUpperCase().replace(/^EIE/, 'E1E');
  const m = clean.match(/^E1E1(\d{2})/);
  return m ? '20' + m[1] : '';
}

/* ----------------------------------------------------- 4. monitoring ta */
export function Monitoring({d, ui, role}) {
  const state = useSection('monitoring');
  const [f, setF] = React.useState({q: '', kategori: '', tahap: '', angkatan: ''});
  const [sumFilter, setSumFilter] = React.useState('Semua');
  const [page, setPage] = React.useState(1);
  const [liveRows, setLiveRows] = React.useState(null);
  const [liveStats, setLiveStats] = React.useState(null);
  const [busyNim, setBusyNim] = React.useState('');
  const [lulusMsg, setLulusMsg] = React.useState('');
  const [lulusErr, setLulusErr] = React.useState('');
  const [formOpen, setFormOpen] = React.useState(false);
  const [editNim, setEditNim] = React.useState('');
  const [form, setForm] = React.useState(EMPTY_MHS_FORM);
  const [formBusy, setFormBusy] = React.useState(false);
  const [formErr, setFormErr] = React.useState('');
  const [delNim, setDelNim] = React.useState('');
  const [liveAngkatan, setLiveAngkatan] = React.useState(null);

  React.useEffect(() => {
    if (state.data) {
      setLiveRows(state.data.rows || []);
      setLiveStats(state.data.stats || null);
    }
  }, [state.data]);

  const set = (k, v) => {
    setF(x => ({...x, [k]: v}));
    setPage(1);
  };
  const reset = () => {
    setF({q: '', kategori: '', tahap: '', angkatan: ''});
    setPage(1);
  };

  function openForm(row) {
    setFormErr('');
    setLulusMsg('');
    setLulusErr('');
    setDelNim('');
    if (row) {
      setEditNim(row.nim);
      setForm({
        nim: row.nim,
        nama: row.nama || '',
        hp: row.hp || '',
        pa: row.pa || '',
        angkatan: row.angkatan || '',
        tahap: row.tahap_dasar || 'Proposal',
        tgl_mulai: row.tgl_mulai || '',
        p1: row.P1 || '',
        p2: row.P2 || '',
      });
    } else {
      setEditNim('');
      setForm(EMPTY_MHS_FORM);
    }
    setFormOpen(true);
    setTimeout(() => document.getElementById('t1-mhs-form')?.scrollIntoView({behavior: 'smooth', block: 'center'}), 60);
  }

  function closeForm() {
    setFormOpen(false);
    setFormErr('');
  }

  const setField = (k, v) => {
    setForm(x => {
      if (k === 'nim') {
        const clean = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        return {...x, nim: clean, angkatan: angkatanFromNim(clean)};
      }
      if (k === 'p1') {
        return {...x, p1: v, p2: x.p2 === v ? '' : x.p2};
      }
      return {...x, [k]: v};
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
      setLulusMsg(
        out.result.nama +
          ' (' +
          out.result.nim +
          (editing ? ') berhasil diperbarui.' : ') berhasil ditambahkan ke Monitoring TA.')
      );
    } catch (err) {
      setFormErr(err.message);
    } finally {
      setFormBusy(false);
    }
  }

  async function removeMhs(row) {
    setBusyNim(row.nim);
    setLulusMsg('');
    setLulusErr('');
    try {
      const out = await mhsRequest('/' + encodeURIComponent(row.nim) + '/hapus', {});
      setLulusMsg(out.result.nama + ' (' + out.result.nim + ') dihapus dari Monitoring TA.');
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
      const aff = out.result?.affected || [];
      setLulusMsg(
        nextTahap === 'Wisuda'
          ? row.nama +
              ' (' +
              row.nim +
              ') diperbarui ke Wisuda (Lulus).' +
              (aff.length ? ' Beban aktif ' + aff.join(' & ') + ' otomatis berkurang 1.' : '')
          : 'Tahap tugas akhir ' + row.nama + ' (' + row.nim + ') diperbarui ke ' + nextTahap + '.'
      );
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
      if (undo) {
        setLulusMsg('Status lulus untuk ' + row.nama + ' (' + row.nim + ') dibatalkan. Beban aktif pembimbing dikembalikan.');
      } else {
        const aff = out.result?.affected || [];
        setLulusMsg(
          row.nama +
            ' (' +
            row.nim +
            ') ditandai Lulus / Wisuda.' +
            (aff.length ? ' Beban aktif ' + aff.join(' & ') + ' otomatis berkurang 1.' : '')
        );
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
        const rows = allRows.filter(r => {
          if (f.kategori && r.kategori !== f.kategori) return false;
          if (f.tahap && r.tahap !== f.tahap) return false;
          if (f.angkatan && r.angkatan !== f.angkatan) return false;
          if (!f.q.trim()) return true;
          const ql = f.q.trim().toLowerCase();
          return (
            [r.nama, r.nim, r.hp, r.pa, r.P1, r.P2, r.tahap, r.kategori].some(v =>
              String(v ?? '')
                .toLowerCase()
                .includes(ql)
            ) || matchPhoneQuery(r.hp, f.q)
          );
        });
        const st = liveStats ?? data.stats;
        const pages = Math.max(1, Math.ceil(rows.length / PAGE));
        const p = Math.min(page, pages);
        const hasFilter = !!(f.q || f.kategori || f.tahap || f.angkatan);
        const summaryRows = data.ringkasan_dosen.filter(r => sumFilter === 'Semua' || r.Status === sumFilter);

        if (!allRows.length) {
          return (
            <ui.Card title={<><ui.Icon name="chart" /> Monitoring TA</>}>
              <Empty ui={ui} icon="users" title="Belum ada mahasiswa tercatat">
                Belum ada mahasiswa tugas akhir yang terkait dengan akun Anda sebagai PA, Pembimbing 1, maupun Pembimbing 2.
              </Empty>
            </ui.Card>
          );
        }

        const exportRows = rows.map(r => ({
          NIM: r.nim,
          Nama: r.nama,
          No_HP: r.hp,
          PA: r.pa,
          Angkatan: r.angkatan,
          Tahap: r.tahap,
          Hari: r.hari,
          Status_Durasi: r.kategori,
          P1: r.P1,
          P2: r.P2,
        }));

        return (
          <>
            <div className="stats">
              <ui.Stat name={role === 'dosen' ? 'Mahasiswa terkait' : 'Total mahasiswa'} v={num(st.total)} icon="users" color="blue" />
              <ui.Stat name="Sedang mengerjakan TA" v={num(st.aktif)} icon="book" color="gold" sub="Proposal, skripsi, atau TA" />
              <ui.Stat
                name="Melewati batas ujian"
                v={num(st.periksa)}
                icon="alert"
                color="red"
                sub={'Proposal >' + data.batas.Proposal + ' hr · Skripsi >' + data.batas.Skripsi + ' hr'}
              />
              <ui.Stat name="Lulus / Wisuda" v={num(st.lulus)} icon="cap" color="green" />
            </div>

            <ui.Card
              title={<><ui.Icon name="users" /> Daftar Monitoring Tugas Akhir</>}
              sub={
                'Menampilkan ' +
                num(rows.length) +
                ' dari ' +
                num(allRows.length) +
                ' mahasiswa' +
                (role === 'admin' ? ' · Klik Tandai Lulus untuk memperbarui kelulusan dan mengurangi beban pembimbing secara langsung.' : '')
              }
              action={
                <div className="t1-row-actions">
                  {role === 'admin' && (
                    <button className="btn primary small" type="button" onClick={() => openForm(null)}>
                      <ui.Icon name="users" /> Tambah Mahasiswa TA
                    </button>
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
                <form id="t1-mhs-form" className="t1-add-panel t1-form-stack" onSubmit={submitForm} noValidate>
                  <div className="t1-add-head">
                    <b>{editNim ? 'Ubah Data Mahasiswa TA' : 'Tambah Mahasiswa TA'}</b>
                    <small>
                      {editNim
                        ? 'NIM tidak dapat diubah. Perubahan Pembimbing langsung memperbarui beban bimbingan dosen.'
                        : 'Isi NIM dan nama mahasiswa yang akan mengerjakan TA. Jika NIM sudah terdaftar di portal, nama, No. HP, Dosen PA, dan angkatan terisi otomatis.'}
                    </small>
                  </div>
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
                        options={MHS_TAHAP}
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
                        disabled={form.tahap === 'Belum Proposal'}
                      />
                      <small className="muted">
                        {form.tahap === 'Belum Proposal' ? 'Tidak diperlukan pada tahap Belum Proposal.' : 'Dipakai menghitung jumlah hari. Kosong = hari ini.'}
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
                          ...(data.dosen_options || []).map(x => ({value: x, label: x})),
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
                          ...(data.dosen_options || [])
                            .filter(x => x !== form.p1)
                            .map(x => ({value: x, label: x})),
                        ]}
                        onChange={v => setField('p2', v)}
                      />
                    </div>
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
              <div className="filterbar v71-filters">
                <label className="v71-search-field">
                  <span>Pencarian mahasiswa</span>
                  <div className="v71-search-input">
                    <ui.Icon name="search" />
                    <input
                      name="mon_q"
                      value={f.q}
                      onChange={e => set('q', e.target.value)}
                      placeholder="Nama, NIM, nomor HP, atau pembimbing…"
                      aria-label="Cari mahasiswa"
                    />
                  </div>
                </label>
                <StyledSelect
                  variant="filter"
                  ariaLabel="Status durasi"
                  menuTitle="Filter Status Durasi"
                  value={f.kategori}
                  options={[
                    {value: '', label: 'Semua status durasi'},
                    ...unique(allRows, 'kategori').map(x => ({value: x, label: x})),
                  ]}
                  onChange={v => set('kategori', v)}
                />
                <StyledSelect
                  variant="filter"
                  ariaLabel="Tahap"
                  menuTitle="Filter Tahap TA"
                  value={f.tahap}
                  options={[
                    {value: '', label: 'Semua tahap'},
                    ...unique(allRows, 'tahap').map(x => ({value: x, label: x})),
                  ]}
                  dotColors={{'Belum Proposal': '#d69213', Proposal: '#2563eb', Skripsi: '#7c3aed', Wisuda: '#12a775'}}
                  onChange={v => set('tahap', v)}
                />
                <StyledSelect
                  variant="filter"
                  ariaLabel="Angkatan"
                  menuTitle="Filter Angkatan"
                  value={f.angkatan}
                  options={[
                    {value: '', label: 'Semua angkatan'},
                    ...(liveAngkatan ?? data.angkatan).map(a => ({value: a, label: 'Angkatan ' + a})),
                  ]}
                  onChange={v => set('angkatan', v)}
                />
                {hasFilter && (
                  <button type="button" className="btn soft" onClick={reset}>
                    Reset filter
                  </button>
                )}
              </div>

              <ui.Table
                head={[
                  'Mahasiswa / NIM',
                  'No. HP',
                  ...(role === 'admin' ? ['PA'] : ['Peran']),
                  'Angkatan',
                  'Tahap',
                  'Hari',
                  'Status Durasi',
                  'Pembimbing 1',
                  'Pembimbing 2',
                  ...(role === 'admin' ? ['Aksi'] : []),
                ]}
                rows={rows.slice((p - 1) * PAGE, p * PAGE).map(r => [
                  r.manual ? (
                    <div className="t1-person-manual">
                      <Person name={r.nama} nim={r.nim} sub={r.nim} />
                      <Pill kind="success">Ditambah manual</Pill>
                    </div>
                  ) : (
                    <Person name={r.nama} nim={r.nim} sub={r.nim} />
                  ),
                  dash(r.hp),
                  role === 'admin' ? dash(r.pa) : <Pill kind="pending">{r.peran.join(', ') || '—'}</Pill>,
                  r.angkatan,
                  role === 'admin' && r.tahap !== 'DO' && (r.tahap !== 'Wisuda' || r.lulus_manual) ? (
                    <StyledSelect
                      ariaLabel={'Ubah tahap ' + r.nim}
                      menuTitle="Ubah Tahap TA"
                      value={['Belum Proposal', 'Proposal', 'Skripsi', 'Wisuda'].includes(r.tahap) ? r.tahap : 'Proposal'}
                      options={['Belum Proposal', 'Proposal', 'Skripsi', 'Wisuda']}
                      dotColors={{
                        'Belum Proposal': '#d69213',
                        Proposal: '#2563eb',
                        Skripsi: '#7c3aed',
                        Wisuda: '#12a775',
                      }}
                      disabled={busyNim === r.nim}
                      onChange={v => changeTahap(r, v)}
                    />
                  ) : (
                    r.tahap
                  ),
                  r.hari_n == null ? '—' : <span className={r.lewat_batas ? 'red-text t1-strong' : ''}>{num(r.hari_n)}</span>,
                  <Pill kind={kategoriKind(r.kategori, r.lewat_batas)}>{r.kategori}</Pill>,
                  dash(r.P1),
                  dash(r.P2),
                  ...(role === 'admin'
                    ? [
                        <div className="t1-row-actions">
                          {delNim === r.nim ? (
                            <>
                              <button
                                type="button"
                                className="btn small t1-btn-danger-solid"
                                disabled={busyNim === r.nim}
                                onClick={() => removeMhs(r)}
                              >
                                {busyNim === r.nim ? 'Menghapus…' : 'Ya, Hapus'}
                              </button>
                              <button type="button" className="btn soft small" disabled={busyNim === r.nim} onClick={() => setDelNim('')}>
                                Batal
                              </button>
                            </>
                          ) : (
                            <>
                              {r.lulus_manual ? (
                                <button
                                  type="button"
                                  className="btn soft small"
                                  disabled={busyNim === r.nim}
                                  onClick={() => toggleLulus(r, true)}
                                >
                                  {busyNim === r.nim ? 'Memproses…' : 'Batalkan Lulus'}
                                </button>
                              ) : r.tahap === 'Wisuda' ? (
                                <span className="muted">Sudah Wisuda</span>
                              ) : (
                                <button
                                  type="button"
                                  className="btn soft small"
                                  disabled={busyNim === r.nim}
                                  title={
                                    r.tahap === 'Belum Proposal' || (r.hari_n != null && r.hari_n < (data.min_selesai_hari || 30))
                                      ? 'Minimal ' + (data.min_selesai_hari || 30) + ' hari pengerjaan setelah Proposal/Skripsi untuk menyelesaikan TA'
                                      : 'Tandai mahasiswa lulus / wisuda'
                                  }
                                  onClick={() => toggleLulus(r, false)}
                                >
                                  {busyNim === r.nim ? 'Memproses…' : 'Tandai Lulus'}
                                </button>
                              )}
                              {r.manual && (
                                <button type="button" className="btn soft small" disabled={busyNim === r.nim} onClick={() => openForm(r)}>
                                  Ubah
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn small t1-btn-danger"
                                disabled={busyNim === r.nim}
                                onClick={() => setDelNim(r.nim)}
                              >
                                Hapus
                              </button>
                            </>
                          )}
                        </div>,
                      ]
                    : []),
                ])}
              />
              <Pagination page={p} pages={pages} onChange={setPage} />
            </ui.Card>

            <NoteStrip ui={ui}>
              Kolom PA dan No. HP dilengkapi dari dataset mahasiswa PA berdasarkan NIM. Tanda “—” berarti NIM belum ditemukan atau nilainya kosong pada sumber. Data tanggal ujian angkatan 2023 belum tersedia pada berkas monitoring.
            </NoteStrip>

            {role === 'admin' && data.ringkasan_dosen.length > 0 && (
              <ui.Card
                title={<><ui.Icon name="chart" /> Rekap per Dosen · Semua Pembimbing Terukur</>}
                sub={'Memisahkan Homebase TI dan Nonbase · Batas kuartil atas Q75: ' + num(data.q75, 0) + ' hari'}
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
                    'Dosen',
                    'Status',
                    'Terukur',
                    'Melewati Batas (90/180 hr)',
                    'Di Atas Q75',
                    'Terlama (hr)',
                    'Persen Q75',
                    'CI 95%',
                    'Sampel Kecil',
                  ]}
                  rows={summaryRows.map(s => [
                    <b>{s.Dosen}</b>,
                    s.Status,
                    s.terukur,
                    <b className={Number(s.melewati_batas) > 0 ? 'red-text' : ''}>{s.melewati_batas}</b>,
                    s.di_atas_Q75,
                    num(s.terlama),
                    num(s.persen_Q75, 1) + '%',
                    num(s.lo95, 1) + '% – ' + num(s.hi95, 1) + '%',
                    s.sampel_kecil === 'True' ? <Pill kind="pending">Ya</Pill> : <Pill kind="success">Tidak</Pill>,
                  ])}
                />
              </ui.Card>
            )}
          </>
        );
      }}
    </Loader>
  );
}
