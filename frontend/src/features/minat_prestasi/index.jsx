import React from 'react';
import './minat_prestasi.css';
import {
 MabaFormPage,
 Topic3KajurMinat,
 Topic3Simulasi,
 Topic3StudentMinat,
} from './MinatPortalView.jsx';
import {
 Topic3KajurPrestasi,
 Topic3StudentPrestasi,
} from './PrestasiView.jsx';
import {
 Topic3KajurBeasiswa,
 Topic3StudentBeasiswa,
} from './BeasiswaView.jsx';
import { MinatBimbinganView } from './MinatBimbinganView.jsx';

export {MabaFormPage, MinatBimbinganView};

export function Topic3Pages({app,d,ui}){
 const p=d.page,admin=['admin','kajur'].includes(d.u.role),student=d.u.role==='mahasiswa';
 const mAlumni=d.topic3?.view_mode==='alumni';
 const pAlumni=d.topic3_prestasi?.view_mode==='alumni';
 const mCnt=d.topic3?.alumni_total??0;
 const pCnt=d.topic3_prestasi?.alumni_total??0;
 if(admin&&p==='minat-bakat')return <><div className="v6-tabs v8-subtabs"><a className={'btn '+(mAlumni?'soft':'primary')} href="/minat-bakat">Data &amp; Tautan Minat</a><a className="btn soft" href="/minat-simulasi">Uji Pemetaan Minat</a><a className={'btn '+(mAlumni?'primary':'soft')} href="/minat-bakat?view=alumni">Arsip Alumni{mCnt?` (${mCnt})`:''}</a></div><Topic3KajurMinat app={app} d={d} ui={ui}/></>;
 if(admin&&p==='prestasi-detail')return <><div className="v6-tabs v8-subtabs"><a className={'btn '+(pAlumni?'soft':'primary')} href="/prestasi-detail">Verifikasi Prestasi Aktif</a><a className={'btn '+(pAlumni?'primary':'soft')} href="/prestasi-detail?view=alumni">Arsip Alumni{pCnt?` (${pCnt})`:''}</a></div><Topic3KajurPrestasi app={app} d={d} ui={ui}/></>;
 if(admin&&p==='beasiswa')return <Topic3KajurBeasiswa app={app} d={d} ui={ui}/>;
 if(admin&&p==='minat-simulasi')return <><div className="v6-tabs v8-subtabs"><a className="btn soft" href="/minat-bakat">Data &amp; Tautan Minat</a><a className="btn primary" href="/minat-simulasi">Uji Pemetaan Minat</a><a className="btn soft" href="/minat-bakat?view=alumni">Arsip Alumni</a></div><Topic3Simulasi app={app} d={d} ui={ui}/></>;
 if(student&&p==='minat-saya')return <Topic3StudentMinat app={app} d={d} ui={ui}/>;
 if(student&&p==='prestasi-saya')return <Topic3StudentPrestasi app={app} d={d} ui={ui}/>;
 if(student&&p==='beasiswa-saya')return <Topic3StudentBeasiswa app={app} d={d} ui={ui}/>;
 return null;
}
