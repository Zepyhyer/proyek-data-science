import React from 'react';
import { fNum } from './EdomUI.jsx';
import { EdomKelolaView } from './EdomKelolaView.jsx';

export function EdomGroups({ d, ui }) {
  const { Card, Table } = ui;
  return (
    <Card title="Hasil Pengisian Kuesioner Portal">
      <p>Hasil tersedia setelah periode ditutup dan minimal lima responden pada mata kuliah yang sama.</p>
      {!d.edom_aggregates?.length ? (
        <p>Belum ada kelompok evaluasi yang memenuhi minimal 5 responden.</p>
      ) : (
        d.edom_aggregates.map((r, i) => (
          <details key={i} className="integrated-detail">
            <summary>
              {r.course} · {r.lecturer} · {r.code} — <b>{r.mean}/5</b> ({r.predikat || '—'}) · {r.n} responden
              {r.mean_non_uniform != null ? ` · Tanpa seragam: ${r.mean_non_uniform}/5` : ''}
            </summary>
            {!!r.dimensions?.length && (
              <>
                <b>Ringkasan 5 Dimensi Pembelajaran</b>
                <Table
                  head={['Dimensi', 'Butir', 'Rata-rata', 'Predikat']}
                  rows={r.dimensions.map((dm) => [dm.dimensi, dm.butir, dm.rata_rata, dm.predikat])}
                />
              </>
            )}
            <b>Rincian 15 Butir (Q1–Q15)</b>
            <Table
              head={['No', 'Aspek', 'Rata-rata']}
              rows={d.questions.map((q, j) => ['Q' + (j + 1), q, r.aspects[j]])}
            />
            {!!Object.keys(r.themes || {}).length && (
              <>
                <b>Tema Saran Mahasiswa</b>
                <Table head={['Tema', 'Jumlah']} rows={Object.entries(r.themes)} />
              </>
            )}
            {!!r.comments?.length && (
              <>
                <b>Saran Mahasiswa (Anonim)</b>
                <ul>
                  {r.comments.map((cm, k) => (
                    <li key={k}>{cm}</li>
                  ))}
                </ul>
              </>
            )}
          </details>
        ))
      )}
    </Card>
  );
}

export function EdomIsiView({ app, d, ui }) {
  const { Card, Form } = ui;
  const list = d.edom_assignments || [];
  const done = list.filter((a) => a.submitted).length;
  const pct = list.length ? Math.round((done / list.length) * 100) : 0;
  const labels = ['Sangat kurang', 'Kurang', 'Cukup', 'Baik', 'Sangat baik'];
  return (
    <>
      <Card
        title="Evaluasi Dosen oleh Mahasiswa (EDOM)"
        sub="Isi secara objektif dan mandiri. Seluruh jawaban bersifat anonim dan tidak ditautkan dengan identitas NIM Anda."
      >
        {list.length > 0 && (
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <b>
                Progres pengisian Anda: {done} dari {list.length} mata kuliah selesai
              </b>
              <span className={'pill ' + (done === list.length ? 'success' : 'pending')}>{pct}%</span>
            </div>
            <div className="progress" style={{ margin: 0 }}>
              <i style={{ width: pct + '%' }} />
            </div>
          </div>
        )}
      </Card>
      <div className="integrated-grid">
        {list.map((a) => (
          <Card key={a.id} title={a.course} sub={a.label + ' · ' + a.lecturer}>
            {a.submitted ? (
              <p>
                <span className="pill success">Telah diisi</span>
              </p>
            ) : !a.is_open ? (
              <p>
                <span className="pill pending">Periode ditutup</span>
              </p>
            ) : (
              <details open={list.length <= 2}>
                <summary className="btn primary">Isi evaluasi</summary>
                <Form app={app} d={d} action="/edom/submit" cls="form-stack">
                  <input type="hidden" name="assignment" value={a.id} />
                  {d.questions.map((q, i) => (
                    <div key={i} className="v71-edom-q">
                      <b>
                        {i + 1}. {q}
                      </b>
                      <div className="v71-scale-row">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <label key={n} className="v71-scale-opt" title={labels[n - 1]}>
                            <input type="radio" name={'q' + i} value={n} required />
                            <span>
                              <b>{n}</b>
                              <small>{labels[n - 1]}</small>
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                  <label>
                    Saran (opsional; jangan tulis identitas pribadi)
                    <textarea name="comment" maxLength={1500} placeholder="Tuliskan masukan yang membangun untuk perkuliahan..." />
                  </label>
                  <button className="btn primary">Kirim evaluasi</button>
                </Form>
              </details>
            )}
          </Card>
        ))}
      </div>
      {!list.length && <Card title="Belum ada evaluasi yang ditugaskan" />}
    </>
  );
}

export function EdomSayaView({ app, d, ui }) {
  const { Card, Form, Table, Select, Stat } = ui;
  const own = d.edom_own || [];
  const perkOwn = d.edom_perkuliahan_own || [];
  const mkRows = own.flatMap((r) => r.daftar_mk || []);
  const kelasPerk = perkOwn.flatMap((r) => r.daftar_kelas || []);
  return (
    <>
      <Card
        title="Hasil EDOM saya"
        sub="Hanya menampilkan hasil milik dosen yang sedang login; kelompok dengan kurang dari 5 responden disembunyikan demi privasi."
      >
        <Form app={app} d={d} action="/edom-saya" method="get">
          <Select
            name="semester"
            options={(d.edom_semesters || []).map((x) => [x.code, x.label])}
            value={d.query?.semester || '2025.2'}
            autoSubmit
          />
          <button className="btn primary">Tampilkan</button>
        </Form>
        {own.length ? (
          <>
            <div className="stats" style={{ marginTop: 14 }}>
              {own.map((r, i) => (
                <React.Fragment key={i}>
                  <Stat name="Responden" v={`${r.n_mahasiswa} mhs (${r.n_isian} isian)`} icon="users" />
                  <Stat name="Mata Kuliah" v={`${r.jumlah_mk} MK`} icon="book" />
                  <Stat name="Rata-rata Skor" v={`${fNum(r.rata_rata, 2)} / 5`} icon="chart" color="green" />
                  <Stat name="Tanpa Isian Seragam" v={r.rata_rata_tanpa_seragam != null ? fNum(r.rata_rata_tanpa_seragam, 2) : '—'} icon="check" />
                  <Stat name="Predikat" v={r.predikat} icon="cap" />
                </React.Fragment>
              ))}
            </div>
            {mkRows.length > 0 && (
              <>
                <h4 style={{ marginTop: 16, marginBottom: 8 }}>Rincian Evaluasi per Mata Kuliah yang Diampu</h4>
                <Table
                  head={['Mata Kuliah', 'Isian', 'Mahasiswa', 'Rata-rata', 'Tanpa Seragam', 'Nilai 1–3', 'Aspek Terendah', 'Status Data', 'Predikat']}
                  rows={mkRows.map((mk) => [
                    <b>{mk.mata_kuliah}</b>,
                    mk.n_isian,
                    mk.n_mahasiswa,
                    <b>{fNum(mk.rata_rata, 2)}</b>,
                    mk.rata_rata_tanpa_seragam != null ? fNum(mk.rata_rata_tanpa_seragam, 2) : '—',
                    `${fNum(mk.persen_nilai_1_3 ?? 0, 1)}%`,
                    mk.aspek_terendah || '—',
                    mk.status_data,
                    <span className="pill success">{mk.predikat}</span>,
                  ])}
                />
              </>
            )}
          </>
        ) : (
          <p className="muted" style={{ marginTop: 10 }}>
            Belum ada hasil historis yang memenuhi ambang minimal 5 responden pada semester ini.
          </p>
        )}
      </Card>
      {perkOwn.length > 0 && (
        <Card
          title="Progres Pertemuan & Ujian Kelas yang Diampu"
          sub={`Periode ${d.edom_perkuliahan_semester || d.query?.semester || '2026.1'} — Rekapitulasi tatap muka offline/online serta status UTS/UAS untuk kelas Anda.`}
        >
          <div className="stats">
            {perkOwn.map((r, i) => (
              <React.Fragment key={i}>
                <Stat name="Total Pertemuan" v={r.total_pertemuan} icon="clock" />
                <Stat name="Offline / Online" v={`${r.total_offline} / ${r.total_online}`} icon="users" color="green" />
                <Stat name="Sudah UTS" v={`${r.kelas_sudah_uts} / ${r.jumlah_kelas} kelas`} icon="check" />
                <Stat name="Sudah UAS" v={`${r.kelas_sudah_uas} / ${r.jumlah_kelas} kelas`} icon="file" />
              </React.Fragment>
            ))}
          </div>
          {kelasPerk.length > 0 && (
            <Table
              head={['Mata Kuliah', 'Kelas', 'Offline', 'Online', 'Total Pertemuan', 'UTS', 'UAS', 'Metode Ujian']}
              rows={kelasPerk.map((k) => [
                <b>{k.nama_mk}</b>,
                k.kelas,
                k.offline,
                k.online,
                <b>{k.total_pertemuan}</b>,
                k.sudah_uts ? <span className="pill success">Sudah</span> : <span className="pill pending">Belum</span>,
                k.sudah_uas ? <span className="pill success">Sudah</span> : <span className="pill pending">Belum</span>,
                k.metode_ujian || 'Belum Diisi',
              ])}
            />
          )}
        </Card>
      )}
      <EdomGroups d={d} ui={ui} />
    </>
  );
}


export function EdomPortalPages({ app, d, ui }) {
  const p = d.page;
  if (p === 'edom-isi') return <EdomIsiView app={app} d={d} ui={ui} />;
  if (p === 'edom-saya') return <EdomSayaView app={app} d={d} ui={ui} />;
  if (p === 'edom-kelola') return <EdomKelolaView app={app} d={d} ui={ui} />;
  return null;
}
