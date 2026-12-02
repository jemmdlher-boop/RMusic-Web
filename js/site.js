// Datos de la versión (version.json del propio sitio), enlaces de descarga y animaciones.
document.documentElement.classList.remove('no-js');

const $$ = (selector) => document.querySelectorAll(selector);
const setText = (selector, text) => $$(selector).forEach((node) => { node.textContent = text; });
const formatBytes = (bytes) => (bytes ? `${(bytes / 1048576).toFixed(1)} MB` : '—');
const formatDate = (iso) => (iso ? new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');

async function loadVersion() {
  try {
    const response = await fetch('version.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(String(response.status));
    const v = await response.json();
    if (typeof v.apkUrl === 'string' && v.apkUrl.startsWith('https://github.com/')) {
      $$('.js-apk').forEach((a) => { a.href = v.apkUrl; a.setAttribute('download', ''); });
    }
    setText('.js-version', v.versionName);
    setText('.js-size', formatBytes(v.sizeBytes));
    setText('.js-date', formatDate(v.publishedAt));
    setText('.js-notes', v.notes || 'Mejoras y correcciones.');
    setText('.js-sha', v.sha256 ? `SHA-256: ${v.sha256}` : '');
    setText('.js-meta', `Versión ${v.versionName} · ${formatBytes(v.sizeBytes)} · Android 8.0 o superior`);
  } catch {
    setText('.js-notes', 'Consulta las novedades en GitHub Releases.');
  }
}

function setupMotion() {
  const top = document.querySelector('.top');
  const onScroll = () => top.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  // La portada aparece siempre al cargar; el resto se anima al entrar en pantalla.
  requestAnimationFrame(() => requestAnimationFrame(() => $$('.hero .reveal').forEach((i) => i.classList.add('in'))));
  const items = document.querySelectorAll('.reveal:not(.hero .reveal)');
  if (!('IntersectionObserver' in window)) { items.forEach((i) => i.classList.add('in')); return; }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('in'); observer.unobserve(entry.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  items.forEach((item) => observer.observe(item));
}

document.getElementById('year').textContent = String(new Date().getFullYear());
setupMotion();
loadVersion();
