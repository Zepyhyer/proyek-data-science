document.addEventListener('DOMContentLoaded', () => {
 const shell=document.querySelector('.app-shell');
 const toggle=document.getElementById('menu-toggle'),sidebar=document.getElementById('sidebar'),backdrop=document.getElementById('mobile-backdrop');
 function close(){shell?.classList.remove('mobile-open');}
 toggle?.addEventListener('click',()=>{if(window.innerWidth<=820)shell?.classList.toggle('mobile-open');else shell?.classList.toggle('collapsed');});
 backdrop?.addEventListener('click',close);
 document.querySelectorAll('[data-toggle-password]').forEach(b=>b.addEventListener('click',()=>{let x=document.getElementById(b.dataset.togglePassword);if(x)x.type=x.type==='password'?'text':'password';}));
 document.querySelectorAll('[data-modal]').forEach(b=>b.addEventListener('click',()=>document.getElementById(b.dataset.modal)?.showModal()));
 document.querySelectorAll('[data-close-modal]').forEach(b=>b.addEventListener('click',()=>b.closest('dialog')?.close()));
});
