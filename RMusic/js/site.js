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
    renderNotes(v.notes || 'Mejoras y correcciones.');
    setText('.js-sha', v.sha256 ? `SHA-256: ${v.sha256}` : '');
    setText('.js-meta', `Versión ${v.versionName} · ${formatBytes(v.sizeBytes)} · Android 8.0 o superior`);
  } catch {
    renderNotes('Consulta las novedades en GitHub Releases.');
  }
}

// Cada línea de las notas («• …») se muestra como un punto de la lista.
function renderNotes(text) {
  const lines = text.split('\n').map((line) => line.replace(/^\s*[•\-*]\s*/, '').trim()).filter(Boolean);
  $$('.js-notes').forEach((list) => {
    list.replaceChildren(...lines.map((line) => {
      const item = document.createElement('li');
      item.textContent = line;
      return item;
    }));
  });
}

function setupMotion() {
  const top = document.querySelector('.top');
  const onScroll = () => top.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  // La portada se ve desde el primer momento; el resto se anima al entrar en pantalla.
  const items = $$('.reveal');
  if (!('IntersectionObserver' in window)) { items.forEach((i) => i.classList.add('in')); return; }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('in'); observer.unobserve(entry.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  items.forEach((item) => observer.observe(item));
}

document.getElementById('year').textContent = String(new Date().getFullYear());
setupMotion();
loadVersion();
