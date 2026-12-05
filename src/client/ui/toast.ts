// A small banner that slides in at the top of the screen, then leaves by itself.
// Used for "your bar grew" moments. Text is escaped.
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function showToast(title: string, line: string, seconds = 3.2): void {
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<b>${esc(title)}</b><span>${esc(line)}</span>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('toast--in'));
  window.setTimeout(() => {
    el.classList.remove('toast--in');
    window.setTimeout(() => el.remove(), 400);
  }, seconds * 1000);
}
