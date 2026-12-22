// The page around the extension: a browser window with one tab, the extension
// icon and a side panel. It starts the extension's own code against shim.js.
import { startTutorial } from '/tutorial.js';

const $ = (id) => document.getElementById(id);
const core = window.__rc;

core.ui = {
  // The icon opens the panel (a real one would open the options page).
  showOptions: () => $('panel').classList.add('open'),
  showPanel: () => $('panel').classList.add('open'),
  badge(text, color) {
    const b = $('badge');
    b.textContent = text;
    b.hidden = !text;
    if (color) b.style.background = color;
  },
};

$('close').addEventListener('click', () => $('panel').classList.remove('open'));

// The welcome shows once per visit (Play again reloads without it), while the
// extension starts up behind it. Esc or a click outside also close it.
const welcome = $('welcome');
const welcomed = sessionStorage.getItem('welcomed')
  ? Promise.resolve()
  : new Promise((resolve) => {
      sessionStorage.setItem('welcomed', '1');
      welcome.addEventListener('close', resolve, { once: true });
      welcome.addEventListener('click', (e) => {
        if (e.target === welcome) welcome.close();
      });
      welcome.showModal();
    });
$('ext').addEventListener('click', () => core.fireAction());

// A ready-to-run cycle, with its dates moved to "now" so it never looks stale.
const seed = await (await fetch('/seed.json')).json();
const now = Date.now();
for (const [key, value] of Object.entries(seed)) {
  if (key.startsWith('cycle:')) {
    value.opensAt = new Date(now + 24 * 60 * 60 * 1000).toISOString();
    value.createdAt = now;
    value.updatedAt = now;
  }
}
core.areas.local = seed;

// The extension's background worker, as a script of this page.
await new Promise((resolve, reject) => {
  const s = document.createElement('script');
  s.src = '/background.js';
  s.onload = resolve;
  s.onerror = () => reject(new Error('background.js failed to load'));
  document.head.appendChild(s);
});

$('reg').src = '/registration.html';
$('side').src = '/sidepanel.html';

// Straight to registration day: the run is already going, panel open. This is
// the same startRun message the Start run button sends, from the panel's frame.
await new Promise((resolve) =>
  $('side').addEventListener('load', resolve, { once: true }),
);
$('side').contentWindow.chrome.runtime.sendMessage({
  id: 1,
  type: 'startRun',
  data: { cycleId: seed.index.cycleIds[0] },
  timestamp: Date.now(),
});
core.ui.showPanel();
await welcomed;
startTutorial(core);
