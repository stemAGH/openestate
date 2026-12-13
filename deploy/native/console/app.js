'use strict';
const field = (id) => document.getElementById(id);
let credential = '';
let pending = false;

function closeReview() {
  field('confirm').hidden = true;
  field('phrase').value = '';
  field('restore').disabled = true;
}

async function submit(data) {
  if (pending) return;
  pending = true;
  closeReview();
  field('controls').hidden = true;
  field('unlock').hidden = true;
  field('status').textContent = 'Checking the server. Keep this page open.';
  try {
    const res = await fetch('/operation', {
      method: 'POST', credentials: 'omit', redirect: 'error',
      headers: { Authorization: 'Bearer ' + credential, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      field('status').textContent = res.status === 403
        ? 'Invalid or expired code. Check the server terminal.'
        : 'Operation could not be verified. Check the terminal, backup and service status before retrying.';
      credential = '';
      field('unlock').hidden = false;
      return;
    }
    const result = await res.json();
    field('copies').replaceChildren(...result.copies.map(id => new Option(
      id.replace(/^(....)(..)(..)-(..)(..)(..)$/, '$1-$2-$3 · $4:$5:$6 UTC'), id,
    )));
    field('status').textContent = result.message || 'Connected to the local OpenEstate installation.';
    field('review').disabled = !result.copies.length;
    field('controls').hidden = false;
  } catch {
    field('status').textContent = 'Connection lost. Check the host before repeating any operation.';
  } finally {
    pending = false;
  }
}

field('open').onclick = () => {
  credential = field('code').value.trim();
  field('code').value = '';
  submit({ action: 'list' });
};
field('backup').onclick = () => submit({ action: 'backup' });
field('copies').onchange = closeReview;
field('cancel').onclick = closeReview;
field('review').onclick = () => {
  field('expected').textContent = 'RESTORE openestate ' + field('copies').value;
  field('confirm').hidden = false;
  field('phrase').focus();
};
field('phrase').oninput = () => {
  field('restore').disabled = field('phrase').value !== field('expected').textContent;
};
field('restore').onclick = () => submit({
  action: 'restore', stamp: field('copies').value, confirmation: field('phrase').value,
});
field('close').onclick = () => location.reload();
