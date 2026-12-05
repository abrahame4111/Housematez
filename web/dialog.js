// A themed question box, in place of the browser's own "The page at file:// says" dialog.
//   if (await ask({ title: 'Delete this chore?', text: "It can't be undone.", ok: 'Delete', danger: true })) { ... }
// Resolves true for the main button, false for Cancel, a tap outside the box, or the Android Back button.
let dialogDone = null;

function ask({ title, text = '', ok = 'OK', cancel = 'Cancel', danger = false, emoji = '' }) {
  return new Promise(resolve => {
    const el = $('#dialog');
    if (dialogDone) dialogDone(false);                       // a new question replaces an unanswered one
    el.innerHTML = `<div class="dialog-card" role="alertdialog" aria-modal="true" aria-labelledby="dlgTitle">
      ${emoji ? `<div class="dialog-emoji">${emoji}</div>` : ''}
      <h3 id="dlgTitle">${esc(title)}</h3>
      ${text ? `<p>${esc(text)}</p>` : ''}
      <div class="dialog-actions">
        ${cancel ? `<button type="button" class="ghost" data-dlg="0">${esc(cancel)}</button>` : ''}
        <button type="button" class="${danger ? 'danger solid' : 'primary'}" data-dlg="1">${esc(ok)}</button>
      </div></div>`;
    el.hidden = false;
    const done = v => { el.hidden = true; el.innerHTML = ''; dialogDone = null; resolve(v); };
    dialogDone = done;
    el.onclick = e => {
      const b = e.target.closest('[data-dlg]');
      if (b) done(b.dataset.dlg === '1'); else if (e.target === el) done(false);
    };
    el.querySelector(danger && cancel ? '[data-dlg="0"]' : '[data-dlg="1"]')?.focus();   // a destructive box starts on the safe choice
  });
}
const dialogOpen = () => !$('#dialog').hidden;
function closeDialog() { dialogDone?.(false); }
