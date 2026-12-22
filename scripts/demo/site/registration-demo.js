// Checks a CRN as soon as all five digits are in, so there is no Submit step.
// Rows are added as they fill up, so a few mistakes never run the table out.
{
  const body = document.getElementById('rows');

  body.addEventListener('input', (e) => {
    if (e.target.value.trim().length === 5) {
      document.getElementById('submit').click();
    }
    const inputs = [...body.querySelectorAll('input')];
    if (inputs.every((input) => input.value.trim())) {
      const n = inputs.length + 1;
      body.insertAdjacentHTML(
        'beforeend',
        `<tr><td class="n">${n}</td><td><input inputmode="numeric" maxlength="5" aria-label="CRN ${n}" /></td><td><span class="st"></span></td></tr>`,
      );
    }
  });
}
