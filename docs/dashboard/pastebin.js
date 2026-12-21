'use strict';

function pasteCard(paste, mine) {
  const card = document.createElement('details');
  card.className = 'paste-card';
  card.open = !mine;
  const title = document.createElement('summary');
  title.textContent = paste.title + (paste.shared ? ' · Shared' : ' · Private');
  const body = document.createElement('pre');
  body.textContent = paste.text;
  card.append(title, body);

  function action(label, callback) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button button-small button-secondary';
    button.textContent = label;
    button.onclick = async () => {
      button.disabled = true;
      try { await callback(); }
      catch (error) { showToast(error.message); }
      finally { button.disabled = false; }
    };
    card.append(button);
  }

  async function copy(value) {
    await navigator.clipboard.writeText(value);
    showToast('Copied to clipboard.', false);
  }
  action('Copy text', () => copy(paste.text));
  if (paste.shared) action('Copy link', () => copy(location.origin + '/dashboard/#paste=' + paste.id));
  if (mine) action('Delete', async () => {
    if (!confirm('Delete this paste and disable its link?')) return;
    await api('/api/pastes/' + paste.id, { method: 'DELETE' });
    if (location.hash === '#paste=' + paste.id) history.replaceState({}, '', location.pathname);
    await loadPastes();
  });
  return card;
}

let pasteRequest = 0;
async function loadPastes() {
  const request = ++pasteRequest;
  const list = $('#paste-list');
  list.textContent = 'Opening saved pastes…';
  const id = /^#paste=([a-f0-9]{64})$/.exec(location.hash)?.[1];
  try {
    const { pastes } = await api('/api/pastes');
    if (request !== pasteRequest) return;
    list.replaceChildren(...pastes.map(item => pasteCard(item, true)));
    if (!pastes.length) list.textContent = 'No saved pastes yet.';
    if (!id) return;
    const index = pastes.findIndex(item => item.id === id);
    if (index >= 0) {
      const selected = list.children[index];
      selected.open = true;
      list.prepend(selected);
    } else {
      const { paste } = await api('/api/pastes/' + id);
      if (request === pasteRequest) list.prepend(pasteCard(paste, false));
    }
  } catch (error) {
    if (request !== pasteRequest) return;
    if (!list.children.length) list.textContent = error.message;
    else showToast(error.message);
  }
}

function bindPastebin() {
  window.addEventListener('hashchange', () => {
    if (state.me && location.hash.startsWith('#paste=')) setView('pastebin');
  });
  $('#paste-form').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const { paste } = await api('/api/pastes', { method: 'POST', body: JSON.stringify({
        title: $('#paste-title').value, text: $('#paste-text').value, shared: $('#paste-share').checked
      }) });
      form.reset();
      history.replaceState({}, '', location.pathname + '#paste=' + paste.id);
      await loadPastes();
      showToast(paste.shared ? 'Saved. Copy the link to share with a member.' : 'Private paste saved.', false);
    } catch (error) { showToast(error.message); }
    finally { button.disabled = false; }
  };
}
