'use strict';

const minecraftTools = (() => {
  const maxFileSize = 32 * 1024 * 1024;
  const maxEditorSize = 512 * 1024;
  let selected;
  let tab = 'console';
  let polling;
  let editing;

  const pathFor = (context, name) => context.directory ? context.directory + '/' + name : name;
  const endpoint = context => '/api/minecraft/hosts/' + encodeURIComponent(context.hostId);
  const findHost = context => state.consumerMinecraftHosts?.find(host => host.id === context.hostId);
  const findServer = (context, host) => host?.servers.find(server => server.id === context.serverId);

  function sync() {
    if (!selected) return;
    const host = findHost(selected);
    const server = findServer(selected, host);
    $('#minecraft-tools-status').textContent = host?.online
      ? (server?.running ? 'Server running' : 'Server stopped')
      : 'Host offline. Open AccidentallySmart on its Windows PC.';
    $('button', $('#minecraft-console-form')).disabled = !host?.online || !server?.running || Boolean(selected.sending);
    const panel = $('#minecraft-files-panel');
    for (const button of $$('[data-minecraft-read]', panel)) button.disabled = !host?.online || Boolean(selected.fileBusy);
    for (const button of $$('[data-minecraft-write]', panel)) button.disabled = !host?.online || Boolean(server?.running) || Boolean(selected.fileBusy);
    $('#minecraft-files-up').disabled = !host?.online || Boolean(selected.fileBusy) || !selected.directory;
    $('#minecraft-files-refresh').disabled = !host?.online || Boolean(selected.fileBusy);
    $('#minecraft-console-input').disabled = !host?.online;
    if (editing) $('#minecraft-editor-form button[type=submit]').disabled = Boolean(editing.saving) || !host?.online || Boolean(server?.running);
  }

  async function waitForAction(context, id) {
    const ends = Date.now() + 150_000;
    while (Date.now() < ends) {
      const { command } = await api(endpoint(context) + '/actions/' + id, { signal: AbortSignal.timeout(10000) });
      if (command.status === 'completed') return command;
      if (command.status === 'failed') throw new Error(command.message || 'The Windows host could not complete this action.');
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    throw new Error('The Windows host did not respond in time.');
  }

  async function runAction(context, action, parameters, file) {
    const { command } = await api(endpoint(context) + '/actions', {
      method: 'POST', body: JSON.stringify({ server: context.serverId, action, ...parameters })
    });
    if (file) {
      try {
        await api(endpoint(context) + '/transfers/' + command.id, {
          method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: file,
          signal: AbortSignal.timeout(120000)
        });
      } catch (error) {
        await api(endpoint(context) + '/actions/' + command.id, {
          method: 'DELETE', signal: AbortSignal.timeout(5000)
        }).catch(() => {});
        throw error;
      }
    }
    return waitForAction(context, command.id);
  }

  async function refreshConsole() {
    if (!selected || polling || tab !== 'console' || document.hidden || state.view !== 'minecraft' ||
        $('#dashboard').classList.contains('hidden') || !findHost(selected)?.online) return;
    const context = selected;
    const log = $('#minecraft-console-lines');
    polling = context;
    try {
      const { lines, updatedAt } = await api(endpoint(context) + '/console?server=' + encodeURIComponent(context.serverId),
        { signal: AbortSignal.timeout(9000) });
      if (context !== selected) return;
      const text = lines.join('\n') || (updatedAt ? 'No console output yet.' : 'Connecting to the host console…');
      if (log.textContent !== text) {
        const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 28;
        const offset = log.scrollTop;
        log.textContent = text;
        log.scrollTop = atEnd ? log.scrollHeight : offset;
      }
      if (context.consoleReadError && !context.sending) {
        context.consoleReadError = false;
        $('#minecraft-console-status').textContent = '';
      }
    } catch (error) {
      if (context === selected && !context.sending) {
        context.consoleReadError = true;
        $('#minecraft-console-status').textContent = error.message;
      }
    } finally { polling = null; }
  }

  function renderFiles(context, listing) {
    context.loaded = true;
    $('#minecraft-file-path').textContent = '/' + context.directory;
    const entries = listing.entries || [];
    $('#minecraft-file-list').innerHTML = entries.length ? entries.map((entry, index) => {
      const control = (action, label, attribute) =>
        '<button type="button" class="button button-secondary button-small" data-minecraft-file="' + action + '" ' + attribute + '>' + label + '</button>';
      const name = escapeHtml(entry.name);
      const label = entry.directory ? control('open', name + '/', 'data-minecraft-read') :
        '<span>' + name + '<small>' + formatBytes(entry.size) + '</small></span>';
      const read = entry.directory ? '' : control('download', 'Download', 'data-minecraft-read');
      const edit = entry.text && entry.writable && entry.size <= maxEditorSize ? control('edit', 'Edit', 'data-minecraft-read') : '';
      const manage = entry.writable ? control('rename', 'Rename', 'data-minecraft-write') + control('delete', 'Delete', 'data-minecraft-write') : '';
      return '<div class="minecraft-file-row" data-entry-index="' + index + '">' + label +
        '<div class="minecraft-tool-actions">' + read + edit + manage + '</div></div>';
    }).join('') : '<p>This folder is empty.</p>';
    $('#minecraft-files-status').textContent = listing.truncated ? 'Showing the first 400 entries in this folder.' : '';
    context.entries = entries;
    sync();
  }

  async function showFolder(context, directory) {
    $('#minecraft-files-status').textContent = 'Loading folder…';
    const listing = await runAction(context, 'files', { path: directory });
    if (context !== selected) return;
    context.directory = directory;
    renderFiles(context, listing);
  }

  async function withFiles(work) {
    const context = selected;
    if (!context || context.fileBusy) return;
    context.fileBusy = true;
    sync();
    try { await work(context); }
    catch (error) { if (context === selected) $('#minecraft-files-status').textContent = error.message; }
    finally { context.fileBusy = false; sync(); }
  }

  async function getFile(context, entry) {
    if (entry.size > maxFileSize) throw new Error('Download files over 32 MB from the Windows host.');
    $('#minecraft-files-status').textContent = 'Preparing download…';
    const { id } = await runAction(context, 'download', { path: pathFor(context, entry.name) });
    return api(endpoint(context) + '/transfers/' + id, { asBlob: true, signal: AbortSignal.timeout(120000) });
  }

  function showTab(next) {
    tab = next;
    for (const button of $$('[data-minecraft-tab]')) button.setAttribute('aria-pressed', String(button.dataset.minecraftTab === tab));
    $('#minecraft-console-panel').hidden = tab !== 'console';
    $('#minecraft-files-panel').hidden = tab !== 'files';
    if (tab === 'console') refreshConsole();
    if (tab === 'files' && selected && !selected.loaded && findHost(selected)?.online)
      withFiles(context => showFolder(context, context.directory));
  }

  function open(hostId, serverId) {
    const host = state.consumerMinecraftHosts?.find(item => item.id === hostId);
    const server = host?.servers.find(item => item.id === serverId);
    if (!server) return;
    selected = { hostId, serverId, directory: '', entries: [] };
    $('#minecraft-tools-title').textContent = server.name + ' · ' + host.name;
    $('#minecraft-tools').hidden = false;
    $('#minecraft-console-lines').textContent = host.online ? 'Connecting to the host console…' : 'The host is offline.';
    $('#minecraft-console-status').textContent = '';
    $('#minecraft-files-status').textContent = '';
    $('#minecraft-file-list').replaceChildren();
    $('#minecraft-console-form').reset();
    $('#minecraft-file-path').textContent = '/';
    showTab('console');
    sync();
    $('#minecraft-tools').scrollIntoView({ block: 'start' });
  }

  function bind() {
    for (const button of $$('[data-minecraft-tab]')) button.onclick = () => showTab(button.dataset.minecraftTab);
    $('#minecraft-tools-close').onclick = () => {
      selected = null;
      $('#minecraft-tools').hidden = true;
    };
    $('#minecraft-console-form').onsubmit = async event => {
      event.preventDefault();
      const context = selected;
      const input = $('#minecraft-console-input');
      const command = input.value.trim().replace(/^\//, '');
      if (!context || context.sending || !command) return;
      context.sending = true;
      sync();
      const status = $('#minecraft-console-status');
      status.textContent = 'Sending command…';
      try {
        await runAction(context, 'console', { command });
        if (selected !== context) return;
        if (input.value.trim().replace(/^\//, '') === command) input.value = '';
        context.consoleReadError = false;
        status.textContent = 'Command sent.';
        refreshConsole();
      } catch (error) { if (selected === context) status.textContent = error.message; }
      finally { context.sending = false; sync(); }
    };
    $('#minecraft-files-refresh').onclick = () => withFiles(context => showFolder(context, context.directory));
    $('#minecraft-files-up').onclick = () => withFiles(context => showFolder(context, context.directory.split('/').slice(0, -1).join('/')));
    $('#minecraft-new-folder').onclick = () => {
      const name = window.prompt('New folder name')?.trim();
      if (!name || /[/\\]/.test(name)) return;
      withFiles(async context => {
        await runAction(context, 'mkdir', { path: pathFor(context, name) });
        if (selected === context) await showFolder(context, context.directory);
      });
    };
    $('#minecraft-file-upload').onclick = () => $('#minecraft-file-input').click();
    $('#minecraft-file-input').onchange = event => {
      const uploads = [...event.target.files];
      event.target.value = '';
      if (!uploads.length) return;
      withFiles(async context => {
        if (uploads.some(file => file.size > maxFileSize)) throw new Error('Files can be up to 32 MB per transfer.');
        for (const file of uploads) {
          if (context !== selected) return;
          const existing = context.entries.find(entry => entry.name.toLowerCase() === file.name.toLowerCase());
          if (existing && !window.confirm('Replace ' + file.name + '?')) continue;
          $('#minecraft-files-status').textContent = 'Uploading ' + file.name + '…';
          await runAction(context, 'upload', {
            path: pathFor(context, file.name), size: file.size, replace: Boolean(existing), revision: existing?.revision
          }, file);
        }
        if (selected === context) await showFolder(context, context.directory);
      });
    };
    $('#minecraft-file-list').onclick = event => {
      const button = event.target.closest('[data-minecraft-file]');
      if (!button) return;
      withFiles(async context => {
        const entry = context.entries[Number(button.closest('[data-entry-index]').dataset.entryIndex)];
        if (!entry) return;
        const path = pathFor(context, entry.name);
        switch (button.dataset.minecraftFile) {
          case 'open':
            await showFolder(context, path);
            return;
          case 'download': {
            const file = await getFile(context, entry);
            const url = URL.createObjectURL(file);
            const link = document.createElement('a');
            link.href = url;
            link.download = entry.name;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            if (context === selected) $('#minecraft-files-status').textContent = '';
            return;
          }
          case 'edit': {
            const file = await getFile(context, entry);
            const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
            if (context !== selected) return;
            editing = { context, path, entry, revision: entry.revision, crlf: text.includes('\r\n') };
            $('#minecraft-files-status').textContent = '';
            $('#minecraft-editor-title').textContent = entry.name;
            $('#minecraft-editor-content').value = text;
            $('#minecraft-editor-status').textContent = '';
            $('#minecraft-file-editor').showModal();
            sync();
            return;
          }
          case 'rename': {
            const name = window.prompt('New name', entry.name)?.trim();
            if (!name || name === entry.name) return;
            await runAction(context, 'rename', { path, name });
            break;
          }
          case 'delete':
            if (!window.confirm('Delete ' + entry.name + '?')) return;
            await runAction(context, 'delete', { path });
            break;
        }
        if (selected === context) await showFolder(context, context.directory);
      });
    };
    const editor = $('#minecraft-file-editor');
    $('#minecraft-editor-close').onclick = () => editor.close();
    editor.onclose = () => { editing = null; $('#minecraft-editor-content').value = ''; };
    $('#minecraft-editor-form').onsubmit = async event => {
      event.preventDefault();
      const item = editing;
      if (!item || item.saving) return;
      const text = $('#minecraft-editor-content').value;
      const file = new Blob([item.crlf ? text.replace(/\n/g, '\r\n') : text]);
      const status = $('#minecraft-editor-status');
      if (file.size > maxEditorSize) { status.textContent = 'The editor supports files up to 512 KB.'; return; }
      item.saving = true;
      status.textContent = 'Saving…';
      sync();
      try {
        const result = await runAction(item.context, 'upload', {
          path: item.path, size: file.size, replace: true, revision: item.revision
        }, file);
        item.revision = result.revision;
        item.entry.revision = result.revision;
        item.entry.size = file.size;
        if (item === editing) status.textContent = 'Saved to the Windows host.';
      } catch (error) { if (item === editing) status.textContent = error.message; }
      finally { item.saving = false; sync(); }
    };
    setInterval(refreshConsole, 2200);
  }

  return { bind, open, sync };
})();
