// Made-up outcomes, so the demo can show every kind of result.
const RESULTS = {
  21001: ['ok', 'Registered'],
  21002: ['wl', 'Waitlisted · position 3'],
  21003: ['ok', 'Registered'],
  21004: ['err', 'Closed section: no seats'],
  21005: ['ok', 'Registered'],
  21006: ['err', 'Closed section: no seats'],
  21007: ['ok', 'Registered'],
  21008: ['err', 'Closed section: no seats'],
  21009: ['ok', 'Registered'],
};
// 21001 is full on the first try and has a seat when tried again.
const tried = {};
const rows = document.getElementById('rows');
for (let i = 1; i <= 10; i++) {
  rows.insertAdjacentHTML(
    'beforeend',
    `<tr><td class="n">${i}</td><td><input inputmode="numeric" maxlength="5" aria-label="CRN ${i}" /></td><td><span class="st"></span></td></tr>`,
  );
}
const submit = () => {
  for (const tr of rows.children) {
    const crn = tr.querySelector('input').value.trim();
    const st = tr.querySelector('.st');
    if (!crn || st.dataset.done) continue;
    st.dataset.done = '1';
    const retry = tried[crn];
    tried[crn] = true;
    st.className = 'st wait';
    st.innerHTML = '<span class="spin"></span>Checking…';
    setTimeout(() => {
      const [cls, text] =
        crn === '21001'
          ? retry
            ? ['ok', 'Registered']
            : ['err', 'Closed section: no seats']
          : (RESULTS[crn] ?? ['err', 'Invalid CRN']);
      st.className = `st ${cls}`;
      st.textContent =
        (cls === 'ok' ? '✓ ' : cls === 'wl' ? '◔ ' : '✕ ') + text;
      // Ready for the next CRN: focus moves to the first empty row.
      for (const input of rows.querySelectorAll('input')) {
        if (!input.value) {
          input.focus();
          break;
        }
      }
    }, 350);
  }
};
document.getElementById('submit').addEventListener('click', submit);
rows.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') submit();
});
