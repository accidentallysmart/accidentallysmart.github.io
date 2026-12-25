'use strict';
(() => {
  const el = id => document.getElementById(id);
  if (!new URLSearchParams(location.search).has('pair')) return;
  el('encrypted').hidden = false;
  const encoder = new TextEncoder();
  const b64 = bytes => btoa(String.fromCharCode(...bytes));
  const decode = text => Uint8Array.from(atob(text), ch => ch.charCodeAt(0));
  const ec = {name:'ECDH', namedCurve:'P-256'};
  const messageLimit = 32768;
  let active;

  function show(id) {
    for (const name of ['pair','waiting','verify','desk']) el(name).hidden = id !== name;
    el('intro').hidden = id !== 'pair';
    el('end').hidden = id === 'pair';
  }

  async function api(action, payload) {
    const response = await fetch(window.ASS_CONFIG.apiBase + '/api/clipboard', {
      method:'POST', headers:{'Content-Type':'application/json'}, credentials:'omit',
      cache:'no-store', redirect:'error', referrerPolicy:'no-referrer',
      body:JSON.stringify({action,...payload}), keepalive:action === 'end',
      signal:AbortSignal.timeout(9000)
    });
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error || 'Clipboard unavailable.');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function clearInbox() {
    el('inbox').replaceChildren();
    el('clear').hidden = true;
    el('empty').hidden = false;
  }

  function close(message, notify = true) {
    const s = active;
    active = null;
    clearTimeout(s?.timer);
    if (notify && s?.token) api('end', {token:s.token}).catch(()=>{});
    clearInbox();
    el('pin').value = el('draft').value = '';
    el('code').textContent = el('match').textContent = el('error').textContent = '';
    el('create').disabled = el('connect').disabled = el('confirm').disabled = false;
    el('confirm').textContent = 'Numbers match';
    el('status').textContent = message;
    show('pair');
  }

  // The key pair is generated separately in each tab and lives only for this pair.
  async function begin(code) {
    if (active) return;
    const s = active = {seen:0, sent:0, retries:0, owner:!code};
    el('error').textContent = '';
    el('create').disabled = el('connect').disabled = true;
    el('status').textContent = 'Connecting…';
    try {
      const pair = await crypto.subtle.generateKey(ec, false, ['deriveKey']);
      s.privateKey = pair.privateKey;
      s.key = b64(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
      const result = await api(code ? 'join' : 'create', {key:s.key,code});
      if (active !== s) return;
      s.token = result.token;
      if (s.owner) {
        el('code').textContent = result.code.slice(0,4)+' '+result.code.slice(4);
        el('status').textContent = '';
        show('waiting');
      }
      poll(s);
    } catch (error) {
      if (active !== s) return;
      close('');
      el('error').textContent = error.status ? error.message :
        'Could not reach the clipboard. Check that the website host is online. On Tailscale, Chrome may also need Local network access for this site. Check Site settings beside the address bar, then retry.';
    }
  }

  async function pairWith(s, key) {
    const peer = await crypto.subtle.importKey('raw', decode(key), ec, false, []);
    s.cipher = await crypto.subtle.deriveKey({name:ec.name,public:peer}, s.privateKey,
      {name:'AES-GCM',length:256}, false, ['encrypt','decrypt']);
    s.privateKey = null;
    s.peer = key;
    const ordered = s.owner ? s.key+key : key+s.key;
    const hash = await crypto.subtle.digest('SHA-256',encoder.encode(ordered));
    if (active !== s) return;
    const digits = String(new DataView(hash).getUint32(0) % 1000000).padStart(6,'0');
    el('match').textContent = digits.slice(0,3)+' '+digits.slice(3);
    el('pin').value = el('code').textContent = el('status').textContent = '';
    show('verify');
  }

  function envelope(iv, sender, seq) {
    return {name:'AES-GCM', iv, additionalData:encoder.encode(sender+'#'+seq)};
  }

  async function poll(s) {
    if (s !== active) return;
    let result;
    try {
      result = await api('poll', {token:s.token,seen:s.seen});
    } catch (error) {
      if (s !== active) return;
      if (error.status === 410) return close(error.message, false);
      if (++s.retries >= 6) return close('Connection lost. Pair again to continue.');
      el('status').textContent = 'Connection interrupted. Retrying…';
      s.timer = setTimeout(()=>poll(s), 4000);
      return;
    }
    if (s !== active) return;
    if (s.retries) el('status').textContent = 'Reconnected.';
    s.retries = 0;
    try {
      if (result.key && !s.peer) await pairWith(s, result.key);
      if (s !== active) return;
      if (result.ready && s.confirmed && s.peer === result.key) {
        s.sent = Math.max(s.sent, result.accepted);
        if (!s.ready) {
          s.ready = true;
          el('status').textContent = '';
          show('desk');
          updateDraft();
        }
        el('presence').textContent = result.online ? 'Paired' : 'Waiting for the other tab';
        el('timer').textContent = Math.max(1,Math.ceil(result.remaining/60000))+' min remaining';
        for (const {seq,data} of result.messages) {
          if (seq !== s.seen+1) throw new Error('Unexpected sequence');
          const bytes = decode(data);
          const message = await crypto.subtle.decrypt(envelope(bytes.subarray(0,12),s.peer,seq), s.cipher, bytes.subarray(12));
          if (s !== active) return;
          received(new TextDecoder().decode(message));
          s.seen = seq;
        }
      }
    } catch {
      if (s === active) close('Could not verify this connection or its text. Start a new pair.');
      return;
    }
    s.timer = setTimeout(()=>poll(s), 1400);
  }

  function received(text) {
    const article = document.createElement('article');
    const row = document.createElement('div');
    const label = document.createElement('small');
    const button = document.createElement('button');
    const pre = document.createElement('pre');
    row.className = 'row';
    const lines = text.split('\n').length;
    label.textContent = new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+' · '+lines+(lines===1?' line':' lines');
    pre.textContent = text;
    button.type = 'button';
    button.textContent = 'Copy';
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = 'Copied';
        setTimeout(()=>button.textContent = 'Copy', 1800);
      } catch {
        window.getSelection().selectAllChildren(pre);
        el('status').textContent = 'Text selected. Press Ctrl+C to copy.';
      }
    };
    row.append(label, button);
    article.append(row, pre);
    el('inbox').prepend(article);
    if (el('inbox').childElementCount > 12) el('inbox').lastElementChild.remove();
    el('clear').hidden = false;
    el('empty').hidden = true;
  }

  function updateDraft() {
    const count = encoder.encode(el('draft').value).length;
    el('count').textContent = count > messageLimit ? 'Over 32 KB. Split this text.' : count.toLocaleString()+' / 32,768 bytes';
    el('send').disabled = !active?.ready || active.sending || !count || count>messageLimit;
  }

  el('compose').onsubmit = async event => {
    event.preventDefault();
    const s = active;
    if (!s?.ready || el('send').disabled) return;
    s.sending = true;
    updateDraft();
    const text = el('draft').value;
    el('error').textContent = '';
    el('status').textContent = 'Sending…';
    try {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const seq = s.sent+1;
      const encrypted = await crypto.subtle.encrypt(envelope(iv, s.key, seq), s.cipher, encoder.encode(text));
      if (active !== s) return;
      await api('send',{token:s.token,seq,data:b64([...iv,...new Uint8Array(encrypted)])});
      if (active !== s) return;
      s.sent = seq;
      if (el('draft').value === text) el('draft').value = '';
      el('status').textContent = 'Sent. Check Received on the other device.';
    } catch (error) {
      if (s !== active) return;
      el('status').textContent = '';
      el('error').textContent = error.status ? error.message : 'Delivery uncertain. Check the other device before retrying.';
    } finally {
      s.sending = false;
      updateDraft();
    }
  };

  el('confirm').onclick = async () => {
    const s = active;
    el('confirm').disabled = true;
    try {
      await api('confirm', {token:s.token});
      if (s !== active) return;
      s.confirmed = true;
      el('confirm').textContent = 'Waiting for both devices…';
    } catch {
      if (s === active) close('Could not confirm the pairing. Try again.');
    }
  };
  el('create').onclick = ()=>begin();
  el('join').onsubmit = event => {
    event.preventDefault();
    const code = el('pin').value.replace(/[\s-]/g,'');
    if (!/^\d{8}$/.test(code)) {
      el('error').textContent = 'Enter the eight digits from the other screen.';
      return;
    }
    begin(code);
  };
  el('paste').hidden = !navigator.clipboard?.readText;
  el('paste').onclick = async () => {
    const s = active;
    const draft = el('draft');
    try {
      const text = await navigator.clipboard.readText();
      if (s !== active) return;
      draft.setRangeText(text, draft.selectionStart, draft.selectionEnd, 'end');
      updateDraft();
    } catch {
      el('status').textContent = 'Paste into the text box with Ctrl+V.';
    }
    draft.focus();
  };
  el('draft').oninput = updateDraft;
  el('draft').onkeydown = event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      el('compose').requestSubmit();
    }
  };
  el('clear').onclick = clearInbox;
  el('end').onclick = ()=>close('Session ended. This tab has been cleared.');
  window.addEventListener('pagehide', ()=>close(''));
  if (!window.isSecureContext || !crypto.subtle || !window.ASS_CONFIG?.apiBase) {
    el('create').disabled = el('connect').disabled = true;
    el('error').textContent = 'Open the HTTPS website in a current browser and reload to pair.';
  }
})();
