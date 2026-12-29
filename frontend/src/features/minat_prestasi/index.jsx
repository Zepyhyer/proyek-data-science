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
import { MinatBimbinganView } from './MinatBimbinganView.jsx';

export {MabaFormPage, MinatBimbinganView};

export function Topic3Pages({app,d,ui}){
 const p=d.page,admin=['admin','kajur'].includes(d.u.role),student=d.u.role==='mahasiswa';
 if(admin&&p==='minat-bakat')return <><div className="v6-tabs v8-subtabs"><a className="btn primary" href="/minat-bakat">Data &amp; Tautan Minat</a><a className="btn soft" href="/minat-simulasi">Uji Pemetaan Minat</a></div><Topic3KajurMinat app={app} d={d} ui={ui}/></>;
 if(admin&&p==='prestasi-detail')return <Topic3KajurPrestasi app={app} d={d} ui={ui}/>;
 if(admin&&p==='minat-simulasi')return <><div className="v6-tabs v8-subtabs"><a className="btn soft" href="/minat-bakat">Data &amp; Tautan Minat</a><a className="btn primary" href="/minat-simulasi">Uji Pemetaan Minat</a></div><Topic3Simulasi app={app} d={d} ui={ui}/></>;
 if(student&&p==='minat-saya')return <Topic3StudentMinat app={app} d={d} ui={ui}/>;
 if(student&&p==='prestasi-saya')return <Topic3StudentPrestasi app={app} d={d} ui={ui}/>;
 return null;
}
