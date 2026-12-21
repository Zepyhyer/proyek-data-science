'use strict';
// V4 progressive enhancement. Existing forms, navigation and values are authoritative.
(()=>{
  const root=document.documentElement, media=matchMedia('(prefers-reduced-motion: reduce)');
  const all=(s,r=document)=>Array.from(r.querySelectorAll(s));
  const one=(s,r=document)=>r.querySelector(s);
  let preference=true;
  try{preference=localStorage.getItem('ti-uho-motion')!=='off';}catch(_){}
  const enabled=()=>preference&&!media.matches;
  let toggle;
  const activeCounters=new Map();
  function finishCounters(){for(const [el,stop] of activeCounters){stop();}activeCounters.clear();}
  function syncMotion(){
    root.classList.toggle('motion-on',enabled());
    if(!enabled())finishCounters();
    if(toggle){toggle.setAttribute('aria-pressed',String(enabled()));toggle.title=media.matches?'Animasi dinonaktifkan oleh pengaturan perangkat':enabled()?'Nonaktifkan animasi':'Aktifkan animasi';toggle.setAttribute('aria-label',toggle.title);one('.motion-label',toggle).textContent=enabled()?'Animasi aktif':'Animasi mati';toggle.disabled=media.matches;}
  }
  const mount=one('.top-actions')||one('.login-footer');
  if(mount){toggle=document.createElement('button');toggle.className='motion-toggle';toggle.type='button';toggle.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 12h4l3-7 4 14 3-7h4" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="motion-label"></span>';toggle.addEventListener('click',()=>{preference=!preference;try{localStorage.setItem('ti-uho-motion',preference?'on':'off');}catch(_){}syncMotion();});mount.prepend(toggle);}
  syncMotion();media.addEventListener?.('change',syncMotion);
  // Counter uses original server-rendered string on completion and in accessible text.
  function count(el){
    if(!enabled()||el.dataset.counted)return;
    const original=el.textContent.trim();const m=original.match(/^([0-9]+)([.,][0-9]+)?(\s*%)?$/);if(!m)return;
    const target=Number(m[1]+(m[2]?'.'+m[2].slice(1):''));if(!Number.isFinite(target)||target===0)return;
    el.dataset.counted='1';const precision=m[2]?m[2].length-1:0, separator=m[2]?.[0]||'.',suffix=m[3]||'';
    const visual=document.createElement('span'), accessible=document.createElement('span');
    visual.setAttribute('aria-hidden','true');accessible.textContent=original;accessible.style.cssText='position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
    el.replaceChildren(accessible,visual);let frame=0;const start=performance.now();
    const finish=()=>{cancelAnimationFrame(frame);el.textContent=original;activeCounters.delete(el);};activeCounters.set(el,finish);
    function step(t){if(!enabled()){finish();return;}const progress=Math.min(1,(t-start)/650),eased=1-Math.pow(1-progress,3);visual.textContent=(target*eased).toFixed(precision).replace('.',separator)+suffix;if(progress<1)frame=requestAnimationFrame(step);else finish();}
    frame=requestAnimationFrame(step);
  }
  all('.login-form>*,.login-form form>*').forEach((e,i)=>e.style.setProperty('--enter-delay',Math.min(i,7)*38+'ms'));
  const revealed=new WeakSet();
  function reveal(e){if(revealed.has(e))return;revealed.add(e);if(!enabled())return;
    if(e.matches('[data-chart]'))e.classList.add('chart-ready');
    else if(e.matches('.progress i,.rank-track i'))e.classList.add('motion-fill');
    else if(e.matches('.donut,.risk-gauge'))e.classList.add('motion-ring');
    else{e.classList.add('motion-enter');all('.stat-top strong,.rate-grid strong',e).forEach(count);if(e.matches('.rate-grid>div'))all('strong',e).forEach(count);}
  }
  const targets=all('.content .stat,.content .rate-grid>div,.content .card:not(.stat),[data-chart],.progress i,.rank-track i,.donut,.risk-gauge');
  targets.forEach((e,i)=>e.style.setProperty('--enter-delay',Math.min(i%4,3)*45+'ms'));
  if('IntersectionObserver' in window){const io=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){reveal(entry.target);io.unobserve(entry.target);}}),{threshold:.08});targets.forEach(e=>io.observe(e));}else targets.forEach(reveal);
  // Accessible local tooltip for chart points; native title remains as fallback.
  all('[data-chart]').forEach(chart=>{
    const tip=document.createElement('div');tip.className='chart-tooltip';tip.hidden=true;tip.setAttribute('aria-hidden','true');chart.append(tip);
    all('[data-chart-label]',chart).forEach(point=>{point.setAttribute('aria-label',point.dataset.chartLabel);
      function show(){tip.textContent=point.dataset.chartLabel;tip.hidden=false;const p=point.getBoundingClientRect(),b=chart.getBoundingClientRect(),half=tip.offsetWidth/2;tip.style.left=Math.min(b.width-half-3,Math.max(half+3,p.left-b.left+p.width/2))+'px';tip.style.top=Math.max(tip.offsetHeight+4,p.top-b.top-8)+'px';}
      function hide(){tip.hidden=true;}
      point.addEventListener('pointerenter',show);point.addEventListener('pointerleave',hide);point.addEventListener('focus',show);point.addEventListener('blur',hide);point.addEventListener('pointerdown',show);
    });
  });
  all('[data-tab]').forEach(b=>b.addEventListener('click',()=>{const panel=all('[data-panel]').find(p=>p.dataset.panel===b.dataset.tab);if(!panel)return;panel.classList.remove('panel-enter');if(enabled()){void panel.offsetWidth;panel.classList.add('panel-enter');}}));
  // Loading feedback only after a valid POST submit. Do not fake a percent or disable named submitters.
  let pendingForm=null,feedback=null,loading=null;
  function clearPending(){if(pendingForm){pendingForm.removeAttribute('data-submitting');pendingForm.removeAttribute('aria-busy');}feedback?.remove();loading?.remove();pendingForm=feedback=loading=null;}
  document.addEventListener('submit',e=>{
    const f=e.target;if(!(f instanceof HTMLFormElement)||f.method.toLowerCase()!=='post'||e.defaultPrevented)return;
    if(pendingForm){e.preventDefault();return;}
    pendingForm=f;f.dataset.submitting='true';f.setAttribute('aria-busy','true');
    const path=new URL(f.action,location.href).pathname;
    const label=path==='/predict'?'Menjalankan prediksi…':path==='/login'?'Memeriksa akun…':path==='/logout'?'Keluar dari sistem…':'Memproses permintaan…';
    feedback=document.createElement('div');feedback.className='submit-feedback';feedback.setAttribute('role','status');const spinner=document.createElement('span');spinner.className='spinner';spinner.setAttribute('aria-hidden','true');feedback.append(spinner,document.createTextNode(label));document.body.append(feedback);
    loading=document.createElement('div');loading.className='motion-loading';loading.setAttribute('aria-hidden','true');document.body.append(loading);
  });
  window.addEventListener('pageshow',clearPending);
  window.addEventListener('pagehide',finishCounters);
  // Keep menu state accessible and support Escape on mobile.
  const menu=one('#menu-toggle'),shell=one('.app-shell');
  if(menu&&shell){menu.setAttribute('aria-controls','sidebar');const update=()=>menu.setAttribute('aria-expanded',String(matchMedia('(max-width:820px)').matches?shell.classList.contains('mobile-open'):!shell.classList.contains('collapsed')));new MutationObserver(update).observe(shell,{attributes:true,attributeFilter:['class']});update();window.addEventListener('resize',update);document.addEventListener('keydown',e=>{if(e.key==='Escape'&&shell.classList.contains('mobile-open')){shell.classList.remove('mobile-open');menu.focus();}});}
})();
