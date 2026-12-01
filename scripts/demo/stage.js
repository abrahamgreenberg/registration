const $ = (id) => document.getElementById(id);
const urls = {
  options: 'Registration Copilot · options',
  reg: 'registration.stateu.edu/student/add-drop',
};
window.stage = {
  caption(text) {
    const c = $('caption');
    if (text) {
      c.textContent = text;
      c.classList.add('show');
    } else c.classList.remove('show');
  },
  tab(name) {
    for (const n of ['options', 'reg']) {
      $(n).classList.toggle('on', n === name);
      $(`tab-${n}`).classList.toggle('active', n === name);
    }
    $('url').textContent = urls[name];
  },
  panel(open) {
    $('panel').classList.toggle('open', open);
  },
  card(show, h = '', p = '') {
    $('card-h').textContent = h;
    $('card-p').textContent = p;
    $('card').classList.toggle('show', show);
  },
  /** Shows a key combination, e.g. ['Alt','Shift','R']; null hides it. */
  keys(list, hit = false) {
    const el = $('keys');
    if (!list) {
      el.classList.remove('show');
      return;
    }
    el.innerHTML = list
      .map(
        (k, i) =>
          `<kbd class="${hit && i === list.length - 1 ? 'hit' : ''}">${k}</kbd>`,
      )
      .join('');
    el.classList.add('show');
  },
  /** Mirrors the extension icon's badge. */
  badge(text, color) {
    const b = $('badge');
    b.textContent = text;
    b.style.display = text ? 'block' : 'none';
    if (color) b.style.background = color;
  },
  cursorTo(x, y, ms) {
    const c = $('cursor');
    c.style.transition = `transform ${ms}ms cubic-bezier(.45,.05,.2,1)`;
    c.style.transform = `translate(${x}px, ${y}px)`;
  },
  ripple(x, y) {
    const r = document.createElement('div');
    r.className = 'ripple';
    r.style.left = `${x}px`;
    r.style.top = `${y}px`;
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 700);
  },
};
if (new URLSearchParams(location.search).get('card') === '0') {
  $('card').style.transition = 'none';
  $('card').classList.remove('show');
}
$('options').src = 'options.html';
// The real side panel opens from a browser API; here it slides open instead.
$('options').addEventListener('load', () => {
  try {
    $('options').contentWindow.chrome.sidePanel.open = async () =>
      stage.panel(true);
  } catch {}
});
stage.tab('options');
