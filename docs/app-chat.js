'use strict';
// Split from app.js (phase 2 god-file split). Load order matters: core, chat, project, system.
function activeConversation() {
  return state.activeChat || null;
}

function chatFileForId(id) {
  return state.activeChat?.files?.find((file) => file.id === id) || null;
}

function renderAiWorkspace() {
  renderChatApp();
}

function formatCommunityPresence(timestamp) {
  const elapsed = Math.max(0, Date.now() - Number(timestamp || 0));
  if (elapsed < 90_000) return 'Active now';
  if (elapsed < 60 * 60_000) return `Active ${Math.floor(elapsed / 60_000)}m ago`;
  if (elapsed < 24 * 60 * 60_000) return `Active ${Math.floor(elapsed / (60 * 60_000))}h ago`;
  return `Active ${Math.floor(elapsed / (24 * 60 * 60_000))}d ago`;
}

function communityAvatarMarkup(user, className = '') {
  const initial = escapeHtml(String(user?.displayName || user?.username || '?').slice(0, 1).toUpperCase());
  if (!user?.id) return `<span class="community-avatar ${className}">${initial}</span>`;
  const image = avatarUrl({ id: user.id, avatar: user.avatar || '' }, 96);
  return `<span class="community-avatar ${className}"><img draggable="false" src="${escapeHtml(image)}" alt="" loading="lazy">${initial}</span>`;
}

function renderCommunityChat() {
  renderHome();
  const memberList = $('#community-member-list');
  const dmList = $('#community-dm-list');
  const feed = $('#community-thread-messages');
  if (!memberList || !dmList || !feed) return;
  const activeUserId = state.communityActiveType === 'dm' ? state.communityActiveUserId : '';
  const query = String($('#community-member-search')?.value || '').trim().toLowerCase();
  const members = (state.communityMembers || []).filter((member) => `${member.displayName || ''} ${member.username || ''}`.toLowerCase().includes(query));
  const dmScrollTop = dmList.scrollTop;
  const memberScrollTop = memberList.scrollTop;
  $('#community-member-count').textContent = `${state.communityMembers.length} member${state.communityMembers.length === 1 ? '' : 's'}`;
  $('#community-active-count').textContent = String(state.communityMembers.length);
  $('#community-dm-count').textContent = String(state.communityConversations.length);
  const unreadTotal = state.communityConversations.reduce((total, conversation) => total + Math.max(0, Number(conversation.unreadCount) || 0), Number(state.roomUnreadCount || 0));
  const navUnread = $('#community-nav-count');
  if (navUnread) { navUnread.textContent = unreadTotal > 99 ? '99+' : String(unreadTotal); navUnread.classList.toggle('hidden', unreadTotal === 0); }
  dmList.innerHTML = state.communityConversations.length ? state.communityConversations.map((conversation) => {
    const user = conversation.user || {};
    const selected = state.communityActiveType === 'dm' && user.id === activeUserId;
    const last = String(conversation.lastMessage?.content || 'Start a conversation').replace(/\s+/g, ' ').slice(0, 54);
    const unread = Math.max(0, Number(conversation.unreadCount) || 0);
    return `<button class="community-contact ${selected ? 'is-active' : ''}" type="button" data-community-dm="${escapeHtml(user.id)}" aria-current="${selected ? 'true' : 'false'}">${communityAvatarMarkup(user)}<span class="community-contact-copy"><b>${escapeHtml(user.displayName || user.username || 'Discord member')}</b><small>${escapeHtml(last)}</small></span>${unread ? `<span class="community-unread-pill">${unread > 99 ? '99+' : unread}</span>` : ''}</button>`;
  }).join('') : '<div class="community-empty-small">Your private chats will appear here.</div>';
  dmList.scrollTop = dmScrollTop;
  memberList.innerHTML = members.length ? members.map((user) => {
    const selected = state.communityActiveType === 'dm' && user.id === activeUserId;
    return `<button class="community-contact community-member-contact ${selected ? 'is-active' : ''}" type="button" data-community-dm="${escapeHtml(user.id)}" aria-current="${selected ? 'true' : 'false'}">${communityAvatarMarkup(user)}<span class="community-contact-copy"><b>${escapeHtml(user.displayName || user.username || 'Discord member')}</b><small>${escapeHtml(formatCommunityPresence(user.lastSeenAt))}</small></span><span class="community-contact-add" aria-hidden="true">＋</span></button>`;
  }).join('') : `<div class="community-empty-small">${query ? 'No matching members.' : 'No other members have opened Community Chat yet.'}</div>`;
  memberList.scrollTop = memberScrollTop;

  const isRoom = state.communityActiveType !== 'dm';
  const user = state.communityActiveUser || state.communityMembers.find((item) => item.id === activeUserId) || state.communityConversations.find((item) => item.user?.id === activeUserId)?.user || { id: activeUserId, displayName: 'Discord member' };
  $('[data-community-room]')?.classList.toggle('is-active', isRoom);
  $('#community-thread-avatar').innerHTML = isRoom ? '#' : communityAvatarMarkup(user);
  $('#community-thread-avatar').classList.toggle('is-user-avatar', !isRoom);
  $('#community-thread-kicker').textContent = isRoom ? 'SHARED CHANNEL' : 'PRIVATE CONVERSATION';
  $('#community-thread-title').textContent = isRoom ? 'Global room' : (user.displayName || user.username || 'Discord member');
  $('#community-thread-subtitle').textContent = isRoom ? 'Visible to all signed-in AccidentallySmart members' : 'Access is scoped to these two Discord accounts';
  $('#community-composer-hint').textContent = isRoom ? 'Messages are visible to signed-in AccidentallySmart members.' : 'Private between the two Discord accounts in this chat.';
  $('#community-chat-input').placeholder = isRoom ? 'Message the community…' : `Message ${user.displayName || 'this member'}…`;
  $('#community-chat-input').maxLength = isRoom ? 1000 : 2000;
  $('#community-send').disabled = state.communitySending;
  const wasAtBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 100;
  const messages = isRoom ? state.communityRoomMessages : state.communityMessages;
  if (!messages.length) {
    feed.innerHTML = `<div class="community-empty-state"><span>${isRoom ? '◎' : '✦'}</span><h3>${isRoom ? 'Welcome to the room' : `Start a private chat with ${escapeHtml(user.displayName || 'this member')}`}</h3><p>${isRoom ? 'Start a conversation with the AccidentallySmart community.' : 'This conversation is only visible to the two Discord accounts.'}</p></div>`;
  } else {
    feed.innerHTML = messages.map((message) => {
      const author = message.author || {};
      const mine = author.id === String(state.me?.user?.id || '');
      const timestamp = Number(message.createdAt) ? new Date(message.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
      return `<article class="community-message-row ${mine ? 'is-mine' : ''}">${communityAvatarMarkup(author)}<div class="community-message-bubble"><div class="community-message-meta"><b>${escapeHtml(mine ? 'You' : author.displayName || author.username || 'Discord member')}</b><time>${escapeHtml(timestamp)}</time></div><p>${escapeHtml(message.content)}</p></div></article>`;
    }).join('');
  }
  if (wasAtBottom) feed.scrollTop = feed.scrollHeight;
}

async function loadCommunityChat(quiet = false) {
  if (!getApiToken()) return;
  if (state.communityLoading) return state.communityLoading;
  state.communityLoading = (async () => {
    const data = await api('/api/community/chat', { signal: AbortSignal.timeout(10000) });
    state.communityMembers = Array.isArray(data.members) ? data.members : [];
    state.communityConversations = Array.isArray(data.conversations) ? data.conversations : [];
    state.communityRoomMessages = Array.isArray(data.roomMessages) ? data.roomMessages : [];
    state.roomUnreadCount = Number(data.roomUnreadCount || 0);
    const previousEvents = JSON.stringify(state.communityEvents);
    state.communityEvents = Array.isArray(data.events) ? data.events : [];
    if (previousEvents !== JSON.stringify(state.communityEvents)) renderEvents();
    if (state.view === 'community' && state.communityActiveType === 'dm' && state.communityActiveUserId) {
      const activeId = state.communityActiveUserId;
      const thread = await api(`/api/community/dms/${encodeURIComponent(activeId)}`);
      if (state.communityActiveType === 'dm' && state.communityActiveUserId === activeId) {
        state.communityActiveUser = thread.user;
        state.communityMessages = Array.isArray(thread.messages) ? thread.messages : [];
        state.communityConversations = state.communityConversations.map((conversation) => conversation.user?.id === activeId ? { ...conversation, unreadCount: 0 } : conversation);
      }
    }
    if (state.view === 'community' && state.communityActiveType === 'room' && state.roomUnreadCount && !document.hidden) {
      const last = state.communityRoomMessages.at(-1);
      if (last) {
        const read = await api('/api/community/room/read', { method: 'POST', body: JSON.stringify({ messageId: last.id }) });
        state.roomUnreadCount = read.roomUnreadCount;
      }
    }
    state.communityLoaded = true;
    state.communityError = false;
    renderCommunityChat();
  })();
  try { await state.communityLoading; }
  catch (error) {
    state.communityError = true;
    renderHome();
    if (!quiet) showFormMessage('#community-message', error.message, true);
    throw error;
  }
  finally {
    state.communityPollAt = Date.now();
    state.communityLoading = null;
  }
}

async function openCommunityDm(userId) {
  if (!/^(?:\d{17,20}|site_[a-f0-9]{32})$/.test(String(userId || ''))) return;
  state.communityActiveType = 'dm';
  state.communityActiveUserId = String(userId);
  state.communityMessages = [];
  state.communityActiveUser = state.communityMembers.find((member) => member.id === state.communityActiveUserId) || state.communityConversations.find((item) => item.user?.id === state.communityActiveUserId)?.user || null;
  renderCommunityChat();
  try {
    const result = await api(`/api/community/dms/${encodeURIComponent(state.communityActiveUserId)}`);
    if (state.communityActiveType !== 'dm' || state.communityActiveUserId !== String(userId)) return;
    state.communityActiveUser = result.user;
    state.communityMessages = Array.isArray(result.messages) ? result.messages : [];
    state.communityConversations = state.communityConversations.map((conversation) => conversation.user?.id === String(userId) ? { ...conversation, unreadCount: 0 } : conversation);
    renderCommunityChat();
    $('#community-chat-input')?.focus();
  } catch (error) { showFormMessage('#community-message', error.message, true); }
}

async function sendCommunityMessage(event) {
  event.preventDefault();
  const input = $('#community-chat-input');
  const content = String(input?.value || '').trim();
  if (!content || state.communitySending) return;
  const isRoom = state.communityActiveType !== 'dm';
  const target = isRoom ? '/api/community/room/messages' : `/api/community/dms/${encodeURIComponent(state.communityActiveUserId)}`;
  state.communitySending = true;
  renderCommunityChat();
  try {
    await api(target, { method: 'POST', body: JSON.stringify({ content }) });
    input.value = '';
    input.style.height = 'auto';
    await loadCommunityChat(true);
    showFormMessage('#community-message', 'Message sent.', false);
  } catch (error) { showFormMessage('#community-message', error.message, true); }
  finally { state.communitySending = false; renderCommunityChat(); }
}

let pendingChatTurn = null;

function renderChatApp() {
  const chat = state.activeChat;
  const favorite = $('#save-chat');
  favorite.disabled = !chat;
  favorite.textContent = chat?.favorite ? '★ Saved' : '☆ Save chat';
  favorite.setAttribute('aria-pressed', String(Boolean(chat?.favorite)));
  if (state.view === 'ai') renderAgentTasks();
  const list = $('#chat-list');
  const feed = $('#chat-message-feed');
  if (!list || !feed) return;
  const filter = String($('#chat-filter')?.value || '').trim().toLowerCase();
  const visibleChats = (state.chats || []).filter((item) => !filter || String(item.title || '').toLowerCase().includes(filter));
  list.innerHTML = visibleChats.length ? visibleChats.map((item) => `
    <div class="chat-list-row ${item.id === chat?.id ? 'selected' : ''}">
      <button class="chat-list-open" type="button" data-open-chat="${escapeHtml(item.id)}"><span class="chat-list-title">${escapeHtml(item.title || 'New chat')}</span><small>${Number(item.messageCount || 0)} messages</small></button>
      <button class="chat-list-delete" type="button" data-delete-chat="${escapeHtml(item.id)}" aria-label="Delete chat" title="Delete chat">×</button>
    </div>`).join('') : '<div class="chat-list-empty">No matching conversations.</div>';

  $('#chat-title').textContent = chat?.title || 'New chat';
  const linkedProject = chat?.projectId ? (state.workspace?.projects || []).find((project) => project.id === chat.projectId) : null;
  $('#chat-subtitle').textContent = chat ? `${chat.files?.length || 0} files · ${linkedProject ? `Project memory: ${linkedProject.title}` : 'Private chat workspace'}` : 'Create a chat to get started';
  const projectSelect = $('#chat-project-context');
  if (projectSelect) {
    const selectedProjectId = chat?.projectId || '';
    projectSelect.innerHTML = '<option value="">No project linked</option>' + (state.workspace?.projects || []).map((project) => `<option value="${escapeHtml(project.id)}">${escapeHtml(project.title)}</option>`).join('');
    projectSelect.value = selectedProjectId;
    projectSelect.disabled = !chat || state.chatSending;
  }
  $('#chat-export').disabled = !chat;
  $('#chat-mode-label').textContent = ({ chat: 'STEVE · AUTO', think: 'REASONING MODE', code: 'CODING MODE' })[state.chatMode] || 'CHAT';
  $$('[data-chat-mode]').forEach((button) => button.classList.toggle('selected', button.dataset.chatMode === state.chatMode));
  const modelName = state.chatModels?.models?.[state.chatMode] || (state.chatMode === 'chat' ? 'gemma4:12b' : state.chatMode === 'think' ? 'deepseek-r1:8b' : 'qwen2.5-coder:7b');
  const modelReady = state.chatModels?.ready?.[state.chatMode];
  $('#chat-model-label').textContent = state.chatMode==='chat' ? 'Automatic routing' : `${modelName}${modelReady === false ? ' · NOT INSTALLED' : ''}`;
  $('#chat-runtime-state').textContent = state.chatModels ? (state.chatModels.runtimeOnline ? 'HOST AI ONLINE' : 'HOST AI OFFLINE') : 'CHECKING AI';
  $('#chat-runtime-state').classList.toggle('is-online', Boolean(state.chatModels?.runtimeOnline));

  const pending = chat && pendingChatTurn?.id === chat.id ? pendingChatTurn : null;
  if (!chat || (!chat.messages?.length && !pending)) {
    feed.innerHTML = `<div class="chat-welcome-card"><img draggable="false" class="chat-welcome-mark" src="/art/mark.svg" width="46" height="46" alt=""><div class="chat-welcome-kicker">YOUR PRIVATE AI WORKSPACE</div><h2>What are we working on?</h2><p>STEVE chooses a specialist for each message. Ask a question, plan a project, or drop files into this chat. Your files stay in this chat's private workspace. The site owner can review workspaces for administration.</p><div class="chat-prompt-suggestions"><button type="button" data-chat-suggestion="Help me plan a new project from scratch.">Plan a project</button><button type="button" data-chat-suggestion="Review this code and help me improve it.">Review some code</button><button type="button" data-chat-suggestion="Explain this document in plain language.">Understand a document</button></div></div>`;
  } else {
    const messages = pending ? [...(chat.messages || []), pending.prompt] : chat.messages;
    feed.innerHTML = messages.map((message) => {
      const files = (message.fileIds || []).map((id) => chatFileForId(id)).filter(Boolean);
      const modelTag = message.role === 'assistant' && message.model ? `<small class="message-model">${escapeHtml(message.model)}</small>` : '';
      const attachmentMarkup = files.length ? `<div class="message-attachments">${files.map((file) => `<span class="message-attachment">▧ ${escapeHtml(file.name)}</span>`).join('')}</div>` : '';
        const links = (message.sources || []).map((source,i) => {
          if (!/^https:\/\/[^/]+/i.test(source.url)) return '';
          return `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer"><small>${escapeHtml(source.provider)}</small>[${i+1}] ${escapeHtml(source.title)} ↗</a>`;
        }).join('');
        return `<article class="chat-message ${message.role === 'assistant' ? 'assistant-message' : 'user-message'}"><div class="chat-message-meta"><b>${message.role === 'assistant' ? 'STEVE' : 'YOU'}</b>${modelTag}<small>${new Date(message.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div><p>${escapeHtml(message.content)}</p>${attachmentMarkup}${links ? '<div class="ai-references">'+links+'</div>' : ''}</article>`;
    }).join('');
    if (pending) {
      feed.insertAdjacentHTML('beforeend', '<article class="chat-message assistant-message" data-live-answer><div class="chat-message-meta"><b>STEVE</b></div><p></p><div class="chat-thinking"><span></span><span></span><span></span> Thinking…</div></article>');
      const activity = window.assistantActivity?.(pending.prompt.content);
      if (activity && !pending.prompt.fileIds?.length)
        feed.querySelector('[data-live-answer] .chat-thinking').textContent = activity;
      if (pending.text) {
        feed.querySelector('[data-live-answer] p').textContent = pending.text;
        feed.querySelector('.chat-thinking').remove();
      }
    }
  }
  feed.scrollTop = feed.scrollHeight;

  const pendingFiles = $('#chat-pending-files');
  if (pendingFiles) {
    const files = (state.pendingChatFileIds || []).map((id) => chatFileForId(id)).filter(Boolean);
    pendingFiles.innerHTML = files.map((file) => `<span class="pending-file-chip">${escapeHtml(file.name)}<button type="button" data-remove-pending-file="${escapeHtml(file.id)}" aria-label="Remove ${escapeHtml(file.name)}">×</button></span>`).join('');
  }
  const refs = $('#chat-approved-references');
  if (refs) {
    const references = chat?.references || [];
    refs.innerHTML = references.map((ref) => `<span class="reference-chip">↗ ${escapeHtml(ref.sourceTitle)}<button type="button" data-remove-chat-reference="${escapeHtml(ref.id)}" aria-label="Remove reference">×</button></span>`).join('');
  }
  const vault = $('#chat-file-vault');
  if (vault) {
    const files = chat?.files || [];
    vault.innerHTML = files.length ? `<div class="chat-file-vault-heading"><b>Workspace files</b><small>${files.length} file(s) · private to this chat</small></div><div class="chat-file-vault-list">${files.map((file) => `<div class="chat-file-vault-item"><button type="button" data-download-chat-file="${escapeHtml(file.id)}" title="Download ${escapeHtml(file.name)}">↧ ${escapeHtml(file.name)}</button><small>${Math.max(1, Math.round((Number(file.size) || 0) / 1024))} KB</small><button type="button" data-delete-chat-file="${escapeHtml(file.id)}" aria-label="Delete ${escapeHtml(file.name)}" title="Delete file">×</button></div>`).join('')}</div>` : '';
  }
}

async function loadChatModels() {
  try { state.chatModels = await api('/api/chat/models'); }
  catch { state.chatModels = null; }
  renderChatApp();
  renderHomeStatus();
  if (state.view === 'ai-tasks') renderAgentTasks();
}

async function loadChatSummaries() {
  const { chats } = await api('/api/chats');
  state.chats = chats || [];
  state.chatSummariesLoaded = true;
  renderHome();
  renderProjectChats();
  if (state.view === 'favorites') renderFavorites();
}

async function loadChats() {
  if (!getApiToken()) return;
  if (state.chatsLoading) return state.chatsLoading;
  state.chatsLoading = (async () => {
    await loadChatSummaries();
    if (!state.chats.length) {
      const created = await api('/api/chats', { method: 'POST', body: JSON.stringify({ title: 'New chat' }) });
      state.chats = [{ id: created.chat.id, title: created.chat.title, createdAt: created.chat.createdAt, updatedAt: created.chat.updatedAt, messageCount: 0, fileCount: 0, revision: 0 }];
      state.activeChat = created.chat;
    } else {
      const keepId = state.activeChat?.id || state.activeChatId;
      const selected = state.chats.find((item) => item.id === keepId) || state.chats[0];
      if (state.activeChat?.id !== selected.id) await openChat(selected.id, true);
    }
    state.chatsLoaded = true;
    renderChatApp();
    await loadChatModels();
  })();
  try { await state.chatsLoading; } finally { state.chatsLoading = null; }
}

async function openChat(id, quiet = false) {
  if (!id) return;
  try {
    const result = await api(`/api/chats/${encodeURIComponent(id)}`);
    state.activeChat = result.chat;
    state.activeChatId = result.chat.id;
    state.pendingChatFileIds = [];
    state.chatPendingSend = null;
    renderChatApp();
  } catch (error) { if (!quiet) showToast(error.message); throw error; }
}

async function createChat() {
  try {
    const result = await api('/api/chats', { method: 'POST', body: JSON.stringify({ title: 'New chat' }) });
    const chat = result.chat;
    state.chats.unshift({ id: chat.id, title: chat.title, createdAt: chat.createdAt, updatedAt: chat.updatedAt, messageCount: 0, fileCount: 0, revision: 0 });
    state.activeChat = chat;
    state.activeChatId = chat.id;
    state.pendingChatFileIds = [];
    state.chatPendingSend = null;
    renderChatApp();
    $('#chat-prompt')?.focus();
    return chat;
  } catch (error) { showToast(error.message); }
}

function updateChatSummary(chat) {
  const index = state.chats.findIndex((item) => item.id === chat.id);
  const summary = { id: chat.id, title: chat.title, projectId: chat.projectId || '', favorite: Boolean(chat.favorite), createdAt: chat.createdAt, updatedAt: chat.updatedAt, messageCount: chat.messages?.length || 0, fileCount: chat.files?.length || 0, fileNames: chat.files?.map(file => file.name) || [], revision: chat.revision || 0 };
  if (index >= 0) state.chats[index] = summary; else state.chats.unshift(summary);
  state.chats.sort((a, b) => b.updatedAt - a.updatedAt);
  renderProjectChats();
}

async function setChatFavorite(id, favorite) {
  const { chat } = await api(`/api/chats/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ favorite }) });
  if (state.activeChat?.id === id) state.activeChat = chat;
  updateChatSummary(chat);
  renderFavorites();
  renderChatApp();
}

async function uploadChatFiles(fileList) {
  if (!state.activeChat) await createChat();
  const files = [...(fileList || [])].slice(0, 12);
  if (!state.activeChat || !files.length) return;
  for (const file of files) {
    if (file.size > 8 * 1024 * 1024) { showToast(`${file.name} is larger than the 8 MB per-file limit.`); continue; }
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
    try {
      const result = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}/files`, { method: 'POST', body: JSON.stringify({ name: file.name, dataBase64: btoa(binary) }) });
      state.activeChat = result.chat;
      state.pendingChatFileIds.push(result.file.id);
      updateChatSummary(state.activeChat);
      renderChatApp();
    } catch (error) { showToast(`${file.name}: ${error.message}`); }
  }
  const input = $('#chat-file-input'); if (input) input.value = '';
}

async function submitChatMessage(content, mode, fileIds) {
  if (state.chatSending) return;
  if (!state.activeChat) await createChat();
  if (!state.activeChat) return;
  const id = state.activeChat.id;
  const turn = pendingChatTurn = { id, text: '', prompt: { role: 'user', content, fileIds, createdAt: Date.now() } };
  const onText = (delta) => {
    turn.text += delta;
    if (state.activeChat?.id !== id || pendingChatTurn !== turn) return;
    const feed = $('#chat-message-feed');
    const answer = feed?.querySelector('[data-live-answer]');
    if (!answer) return;
    const pinned = feed.scrollHeight - feed.clientHeight - feed.scrollTop < 64;
    answer.querySelector('.chat-thinking')?.remove();
    answer.querySelector('p').append(document.createTextNode(delta));
    if (pinned) feed.scrollTop = feed.scrollHeight;
  };
  state.chatSending = true;
  renderChatApp();
  $('#chat-send').disabled = true;
  try {
    const result = await api(`/api/chats/${encodeURIComponent(id)}/messages`, { method: 'POST', onText, body: JSON.stringify({ content, mode, fileIds }) });
    if (window.assistantActivity?.(content) && !fileIds?.length && !result.tool)
      showToast('The host needs the new tools update. This reply did not use a tool.');
    pendingChatTurn = null;
    if (state.activeChat?.id !== id) return;
    state.activeChat = result.chat;
    state.activeChatId = result.chat.id;
    state.pendingChatFileIds = state.pendingChatFileIds.filter((id) => !(fileIds || []).includes(id));
    updateChatSummary(state.activeChat);
    state.chatModels = state.chatModels || { models: {} };
    if (!result.tool) state.chatModels.models = { ...(state.chatModels.models || {}), [result.mode || mode]: result.model };
    renderChatApp();
  } catch (error) {
    showToast(error.message);
    // The API stores the user's message before invoking Ollama. Reload so a model
    // outage does not make the submitted prompt appear to disappear.
    try {
      const refreshed = await api(`/api/chats/${encodeURIComponent(id)}`);
      if (state.activeChat?.id !== id) return;
      state.activeChat = refreshed.chat;
      updateChatSummary(state.activeChat);
    } catch { /* Keep the local view if the refresh itself is unavailable. */ }
    state.chatSending = false;
    renderChatApp();
  } finally {
    pendingChatTurn = null;
    state.chatSending = false;
    $('#chat-send').disabled = false;
    $('#chat-send').textContent = 'Send ↗';
    renderChatApp();
  }
}

function renderCrossChatChoice(matches) {
  const box = $('#chat-reference-choice');
  if (!box) return;
  const cards = (matches || []).slice(0, 3).map((match) => {
    const count = (match.messages?.length || 0) + (match.files?.length || 0);
    const excerpts = (match.messages || []).slice(0, 2).map((message) => `<li>${escapeHtml(message.role)}: ${escapeHtml(message.excerpt)}</li>`).join('');
    const filenames = (match.files || []).map((file) => `<li>File: ${escapeHtml(file.name)}</li>`).join('');
    return `<article class="reference-match"><div><b>${escapeHtml(match.title || 'Previous chat')}</b><small>${count} matched item(s) · only your own chat history</small><ul>${excerpts}${filenames}</ul></div><button class="button button-primary button-small" type="button" data-use-chat-context="${escapeHtml(match.sourceChatId)}">Use this context</button></article>`;
  }).join('');
  box.innerHTML = `<div class="reference-question"><div><b>I found related material in your other chats.</b><small>Nothing is shared with this chat unless you approve one of these references.</small></div>${cards}<div class="reference-actions"><button class="button button-secondary button-small" type="button" data-skip-chat-context>Continue without it</button></div></div>`;
  box.classList.remove('hidden');
}

async function requestChatSend() {
  const content = $('#chat-prompt').value.trim();
  const fileIds = [...state.pendingChatFileIds];
  if (!content && !fileIds.length) return;
  const selection = window.assistantRoute?.(content);
  const tool = selection && selection.key !== 'local' && (selection.manual || !fileIds.length);
  if (tool && fileIds.length) return showToast('Send tools separately from attachments. Only enter public search topics.');
  const pending = { content, mode: state.chatMode, fileIds };
  $('#chat-prompt').value = '';
  window.syncAssistantTools?.();
  const referenceBox = $('#chat-reference-choice');
  if (referenceBox) { referenceBox.classList.add('hidden'); referenceBox.innerHTML = ''; }
  if (!tool && content.length >= 4 && state.activeChat) {
    try {
      const result = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}/search-context`, { method: 'POST', body: JSON.stringify({ query: content }) });
      if (result.matches?.length) {
        state.chatPendingSend = pending;
        renderCrossChatChoice(result.matches);
        return;
      }
    } catch { /* A history-search failure must not block a normal chat request. */ }
  }
  await submitChatMessage(pending.content, pending.mode, pending.fileIds);
}

async function resolveChatContext(sourceChatId) {
  const pending = state.chatPendingSend;
  const matchResult = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}/search-context`, { method: 'POST', body: JSON.stringify({ query: pending?.content || '' }) });
  const match = (matchResult.matches || []).find((item) => item.sourceChatId === sourceChatId);
  if (!match) throw new Error('That matching chat is no longer available.');
  const result = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}/references`, { method: 'POST', body: JSON.stringify({ sourceChatId, messageIds: (match.messages || []).map((item) => item.messageId), fileIds: (match.files || []).map((item) => item.fileId) }) });
  state.activeChat = result.chat;
  updateChatSummary(state.activeChat);
  state.chatPendingSend = null;
  $('#chat-reference-choice').classList.add('hidden');
  await submitChatMessage(pending.content, pending.mode, pending.fileIds);
}

async function downloadChatFile(fileId) {
  if (!state.activeChat || !fileId) return;
  const response = await fetch(`${API_BASE}/api/chats/${encodeURIComponent(state.activeChat.id)}/files/${encodeURIComponent(fileId)}`, { headers: { Authorization: `Bearer ${getApiToken()}` }, mode: 'cors', cache: 'no-store' });
  if (!response.ok) { const payload = await response.json().catch(() => ({})); throw new Error(payload.error || `File download failed (${response.status}).`); }
  const blob = await response.blob();
  const file = chatFileForId(fileId);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = file?.name || 'workspace-file'; document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function downloadChatExport() {
  if (!state.activeChat) return;
  const response = await fetch(`${API_BASE}/api/chats/${encodeURIComponent(state.activeChat.id)}/export.zip`, { headers: { Authorization: `Bearer ${getApiToken()}` }, mode: 'cors', cache: 'no-store' });
  if (!response.ok) { const payload = await response.json().catch(() => ({})); throw new Error(payload.error || `ZIP export failed (${response.status}).`); }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = `A-S-S-${(state.activeChat.title || 'chat').replace(/[^a-z0-9-_]+/gi, '-').slice(0, 40)}.zip`; document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function renderOwnerWorkspaces() {
  const panel = $('#owner-workspace-admin');
  if (!panel) return;
  const isOwner = Boolean(state.platform?.isDesktopOwner);
  panel.classList.toggle('hidden', !isOwner);
  if (!isOwner) return;
  const list = $('#owner-workspace-list');
  const users = state.ownerWorkspaces || [];
  if (!users.length) { list.innerHTML = '<div class="muted-empty">No user chat workspaces have been created yet.</div>'; return; }
  list.innerHTML = users.map((user) => `<section class="owner-user-group"><header><b>Discord user ${escapeHtml(user.userId)}</b><small>${user.chatCount} chat(s)</small></header>${(user.chats || []).map((chat) => `<div class="owner-chat-row"><div><b>${escapeHtml(chat.title || 'New chat')}</b><small>${chat.messageCount} messages · ${chat.fileCount} files · ${new Date(chat.updatedAt).toLocaleString()}</small></div><div class="owner-chat-actions"><button type="button" class="button button-secondary button-small" data-owner-view="${escapeHtml(user.userId)}" data-owner-chat="${escapeHtml(chat.id)}">View</button><button type="button" class="button button-secondary button-small" data-owner-export="${escapeHtml(user.userId)}" data-owner-chat="${escapeHtml(chat.id)}">ZIP</button><button type="button" class="button button-danger button-small" data-owner-delete="${escapeHtml(user.userId)}" data-owner-chat="${escapeHtml(chat.id)}">Delete</button></div></div>`).join('')}</section>`).join('');
}

async function loadOwnerWorkspaces() {
  if (!state.platform?.isDesktopOwner) return;
  try {
    const result = await api('/api/owner/workspaces');
    state.ownerWorkspaces = result.users || [];
    renderOwnerWorkspaces();
  } catch (error) {
    const list = $('#owner-workspace-list');
    if (list) list.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`;
  }
}

async function viewOwnerWorkspace(userId, chatId) {
  const result = await api(`/api/owner/workspaces/${encodeURIComponent(userId)}/${encodeURIComponent(chatId)}`);
  state.ownerWorkspaceDetail = { userId, chat: result.chat };
  const detail = $('#owner-workspace-detail');
  if (!detail) return;
  const chat = result.chat;
  detail.innerHTML = `<div class="panel-heading"><div><div class="section-kicker">OWNER READ-ONLY VIEW · ${escapeHtml(userId)}</div><h3>${escapeHtml(chat.title || 'Untitled chat')}</h3><p>${chat.messages.length} messages · ${chat.files.length} files · Chat ID ${escapeHtml(chat.id)}</p></div><button type="button" class="button button-secondary button-small" data-owner-close-detail>Close</button></div><div class="owner-detail-files"><b>Workspace files</b><span>${chat.files.length ? chat.files.map((file) => escapeHtml(file.name)).join(' · ') : 'No files'}</span></div><div class="owner-detail-messages">${chat.messages.map((message) => `<article><b>${message.role === 'assistant' ? 'STEVE' : 'USER'}</b><p>${escapeHtml(message.content)}</p></article>`).join('') || '<div class="muted-empty">No messages in this chat yet.</div>'}</div>`;
  detail.classList.remove('hidden');
}

async function downloadOwnerWorkspace(userId, chatId) {
  const response = await fetch(`${API_BASE}/api/owner/workspaces/${encodeURIComponent(userId)}/${encodeURIComponent(chatId)}/export.zip`, { headers: { Authorization: `Bearer ${getApiToken()}` }, mode: 'cors', cache: 'no-store' });
  if (!response.ok) { const payload = await response.json().catch(() => ({})); throw new Error(payload.error || `Owner ZIP export failed (${response.status}).`); }
  const blob = await response.blob(); const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = `A-S-S-owner-${userId}-${chatId.slice(0, 8)}.zip`; document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function renderTalkSessions(errorMessage = '') {
  const list = $('#talk-session-list');
  if (!list) return;
  if (errorMessage) { list.innerHTML = `<div class="muted-empty">${escapeHtml(errorMessage)}</div>`; return; }
  if (!state.platform?.isDesktopOwner) { list.innerHTML = '<div class="muted-empty">Desktop chat history is available to the configured desktop owner.</div>'; return; }
  if (!state.platform?.desktopOnline) { list.innerHTML = '<div class="muted-empty">Open AccidentallySmart on the host PC to load desktop chats.</div>'; return; }
  if (!state.talkSessions.length) { list.innerHTML = '<div class="muted-empty">No saved desktop chats were found.</div>'; return; }
  list.innerHTML = state.talkSessions.map((session) => {
    const imported = state.workspace.conversations?.some((chat) => chat.sourceSessionId === session.id);
    return `<article class="talk-session-item"><span class="talk-session-copy"><b>${escapeHtml(session.title || 'Desktop chat')}</b><small>${session.messages?.length || 0} messages · ${session.updatedAt ? escapeHtml(new Date(session.updatedAt).toLocaleString()) : 'Saved on desktop'}</small></span><button type="button" class="button button-secondary button-small" data-import-talk-session="${escapeHtml(session.id)}">${imported ? 'Import again' : 'Import'}</button></article>`;
  }).join('');
}

async function refreshTalkSessions() {
  if (!state.platform) {
    try { state.platform = await api('/api/platform/status'); }
    catch (error) { renderTalkSessions(error.message); return; }
  }
  if (!state.platform.isDesktopOwner || !state.platform.desktopOnline) { renderTalkSessions(); return; }
  try {
    const result = await api('/api/desktop/talk/sessions');
    state.talkSessions = result.sessions || [];
    renderTalkSessions();
  } catch (error) { renderTalkSessions(error.message); }
}

async function refreshDesktopData() {
  if (!state.platform) {
    try { state.platform = await api('/api/platform/status'); }
    catch (error) { renderDesktopStatus(error.message); renderSystemControlCenter(error.message); return; }
  }
  if (!state.platform?.isDesktopOwner) {
    state.desktopStatus = null;
    state.desktopJobs = [];
    state.agentStatus = null;
    state.hardwareHistory = null;
    renderHardwareHistory(null);
    renderDesktopStatus();
    renderSystemControlCenter();
    return;
  }
  if (!state.platform.desktopOnline) {
    state.desktopStatus = null;
    state.desktopJobs = [];
    if (state.view === 'system') await refreshHardwareHistory().catch(() => {});
    renderDesktopStatus();
    renderJobs();
    renderSystemControlCenter();
    return;
  }
  try {
    const [status, jobs, agents] = await Promise.all([
      api('/api/desktop/status'), api('/api/desktop/jobs'), api('/api/desktop/agents'),
    ]);
    state.desktopStatus = status;
    state.desktopJobs = jobs.jobs || [];
    state.agentStatus = agents;
    if (state.view === 'system') await refreshHardwareHistory().catch(() => {});
    renderDesktopStatus();
    renderJobs();
    renderSystemControlCenter();
  } catch (error) {
    state.desktopStatus = null;
    state.desktopJobs = [];
    state.agentStatus = null;
    renderDesktopStatus(error.message);
    renderJobs(error.message);
    renderSystemControlCenter(error.message);
  }
}

async function refreshDesktopJobs() {
  if (!state.platform) {
    try { state.platform = await api('/api/platform/status'); } catch (error) { renderJobs(error.message); return; }
  }
  if (!state.platform.isDesktopOwner) { renderJobs('Only the configured desktop owner can view local generation jobs.'); return; }
  if (!state.platform.desktopOnline) { renderJobs('The AccidentallySmart desktop app is offline.'); return; }
  try {
    const result = await api('/api/desktop/jobs');
    state.desktopJobs = result.jobs || [];
    renderJobs();
  } catch (error) { renderJobs(error.message); }
}

function renderJobs(errorMessage = '') {
  const list = $('#studio-jobs-list');
  if (!list) return;
  const completed = state.desktopJobs.filter((job) => job.hasVideo).length;
  $('#studio-job-count').textContent = state.desktopJobs.length ? String(state.desktopJobs.length) : (errorMessage ? '—' : '0');
  $('#studio-completed-count').textContent = state.desktopJobs.length ? String(completed) : (errorMessage ? '—' : '0');
  $('#studio-desktop-status').textContent = state.platform?.desktopOnline ? 'ONLINE' : 'OFFLINE';
  $('#studio-jobs-updated').textContent = errorMessage || `Updated ${new Date().toLocaleTimeString()}`;
  if (errorMessage) { list.innerHTML = `<div class="muted-empty">${escapeHtml(errorMessage)}</div>`; return; }
  if (!state.desktopJobs.length) { list.innerHTML = '<div class="muted-empty">No generation jobs found on the desktop host.</div>'; return; }
  list.innerHTML = state.desktopJobs.map((job) => `
    <article class="job-card"><div class="job-status ${job.hasVideo ? 'job-complete' : 'job-pending'}">${job.hasVideo ? '✓' : '◷'}</div><div class="job-copy"><b>${escapeHtml(job.title || job.jobId)}</b><small>${escapeHtml(job.jobId)} · ${escapeHtml(job.status || 'unknown')}</small>${job.factCheck ? `<p>${escapeHtml(job.factCheck)}</p>` : ''}</div><div class="job-actions"><button type="button" class="button button-secondary" data-job-action="resume" data-job-id="${escapeHtml(job.jobId)}">Resume</button>${job.hasVideo ? `<button type="button" class="button button-primary" data-job-action="keep" data-job-id="${escapeHtml(job.jobId)}">Approve</button>` : ''}<button type="button" class="icon-action" data-job-action="trash" data-job-id="${escapeHtml(job.jobId)}" aria-label="Reject job">×</button></div></article>`).join('');
}

function renderDeveloperStudio() {
  const owner = Boolean(state.platform?.isDesktopOwner);
  const warning = $('#developer-owner-warning');
  const workspace = $('#developer-workspace');
  if (warning) warning.classList.toggle('hidden', owner);
  if (workspace) workspace.classList.toggle('hidden', !owner);
  const list = $('#developer-file-list');
  $('#developer-audit-panel')?.classList.toggle('hidden', !owner);
  $('#developer-sync-issues-panel')?.classList.toggle('hidden', !owner);
  $('#developer-backups-panel')?.classList.toggle('hidden', !owner);
  renderProjectBackups();
  if (!owner) {
    if (list) list.innerHTML = '<div class="muted-empty">Only the configured desktop owner can browse or edit the host project.</div>';
    return;
  }
  if ($('#developer-current-path')) $('#developer-current-path').textContent = '/' + (state.developerPath || '');
  if ($('#developer-up')) $('#developer-up').disabled = !state.developerPath;
  renderDeveloperTabs();
  if (list) {
    list.innerHTML = (state.developerEntries || []).map(entry => {
      const label = escapeHtml(entry.name);
      const size = entry.isDirectory ? '' : `<small class="developer-file-size">${formatBytes(entry.size || 0)}</small>`;
      const icon = entry.isDirectory ? '▸' : (entry.editable ? '⌘' : '·');
      const disabled = !entry.isDirectory && !entry.editable ? 'disabled title="This file type is not available in the text editor"' : '';
      const current = !entry.isDirectory && entry.path === state.developerFile;
      return `<div class="developer-file-row ${entry.isDirectory ? 'directory' : ''}" data-developer-path="${escapeHtml(entry.path)}"><button type="button" class="developer-file-open" data-developer-open="${escapeHtml(entry.path)}" data-developer-directory="${entry.isDirectory ? '1' : '0'}" ${current ? 'aria-current="true"' : ''} ${disabled}><span class="developer-file-icon">${icon}</span><span class="developer-file-name">${label}</span>${size}</button><div class="developer-file-actions"><button type="button" class="developer-file-action" data-developer-rename="${escapeHtml(entry.path)}" aria-label="Rename ${label}" title="Rename">✎</button><button type="button" class="developer-file-action is-danger" data-developer-delete="${escapeHtml(entry.path)}" aria-label="Delete ${label}" title="Delete">×</button></div></div>`;
    }).join('') || '<div class="muted-empty">This folder is empty.</div>';
    applyDeveloperFileFilter();
  }
  if ($('#developer-file-title')) $('#developer-file-title').textContent = state.developerFile ? state.developerFile.split('/').pop() : 'Select a text file';
  if ($('#developer-file-meta')) $('#developer-file-meta').textContent = state.developerFile ? `${state.developerFile} · revision ${state.developerRevision.slice(0, 12)} · saves create a recoverable backup` : 'Unsaved buffers recover locally in this browser. Host saves create backups and reject conflicting revisions.';
  const editor = $('#developer-editor-content');
  if (editor) { editor.disabled = !state.developerFile || !owner; if (editor.value !== state.developerContent) editor.value = state.developerContent; }
  const save = $('#developer-save');
  if (save) save.disabled = !owner || !state.developerFile || !state.developerDirty;
  const dirtyCount = state.developerTabs.filter(tab => tab.dirty).length;
  const saveAll = $('#developer-save-all');
  if (saveAll) {
    saveAll.disabled = !owner || dirtyCount === 0 || state.developerSaveAllInFlight;
    saveAll.textContent = state.developerSaveAllInFlight ? 'Saving all…' : (dirtyCount ? `Save all (${dirtyCount})` : 'Save all');
  }
  const reload = $('#developer-reload-file');
  if (reload) reload.disabled = !owner || !state.developerFile;
  const review = $('#developer-review-diff');
  if (review) { review.disabled = !owner || !state.developerFile || !state.developerDirty; review.textContent = state.developerDiffVisible ? 'Refresh diff' : 'Review diff'; }
  const diffPanel = $('#developer-diff-panel');
  if (diffPanel) diffPanel.classList.toggle('hidden', !state.developerDiffVisible);
  if ($('#developer-editor-state')) $('#developer-editor-state').textContent = state.developerFile ? (state.developerDirty ? 'UNSAVED CHANGES' : 'SAVED · REVISION PROTECTED') : 'No file open';
  if ($('#developer-diagnostic-status')) $('#developer-diagnostic-status').textContent = state.developerDiagnosticStatus;
  if ($('#developer-diagnostic-output')) $('#developer-diagnostic-output').textContent = state.developerDiagnosticOutput || 'Diagnostic output will appear here.';
}

function getActiveDeveloperTab() {
  return state.developerTabs.find(tab => tab.path === state.activeDeveloperTab) || null;
}

function hasDirtyDeveloperTabs() {
  return state.developerTabs.some(tab => tab.dirty);
}

let developerDraftDatabasePromise = null;
const pendingDeveloperDraftWrites = new Map();
function openDeveloperDraftDatabase() {
  if (!window.indexedDB) return Promise.reject(new Error('This browser does not support local draft recovery.'));
  if (!developerDraftDatabasePromise) {
    developerDraftDatabasePromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open('accidentally-smart-developer-drafts', 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('drafts')) request.result.createObjectStore('drafts', { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open local draft storage.'));
      request.onblocked = () => reject(new Error('Local draft storage is busy in another browser tab.'));
    }).catch(error => { developerDraftDatabasePromise = null; throw error; });
  }
  return developerDraftDatabasePromise;
}

function developerDraftId(userId, filePath) { return `${userId}:${filePath}`; }

async function writeDeveloperDraft(userId, tab) {
  const database = await openDeveloperDraftDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('drafts', 'readwrite');
    transaction.objectStore('drafts').put({
      id: developerDraftId(userId, tab.path),
      userId,
      path: tab.path,
      content: tab.content,
      savedContent: tab.savedContent,
      revision: tab.revision,
      updatedAt: Date.now(),
    });
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not save the local editor draft.'));
    transaction.onabort = () => reject(transaction.error || new Error('Local editor draft save was interrupted.'));
  });
}

async function readDeveloperDrafts(userId) {
  const database = await openDeveloperDraftDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('drafts', 'readonly');
    const request = transaction.objectStore('drafts').getAll();
    let records = [];
    request.onsuccess = () => { records = (request.result || []).filter(record => record.userId === userId); };
    transaction.oncomplete = () => resolve(records);
    transaction.onerror = () => reject(transaction.error || new Error('Could not read local editor drafts.'));
  });
}

async function removeDeveloperDraft(userId, filePath) {
  const database = await openDeveloperDraftDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('drafts', 'readwrite');
    transaction.objectStore('drafts').delete(developerDraftId(userId, filePath));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not remove the local editor draft.'));
  });
}

async function removeAllDeveloperDrafts(userId) {
  const database = await openDeveloperDraftDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('drafts', 'readwrite');
    const store = transaction.objectStore('drafts');
    const request = store.getAll();
    request.onsuccess = () => (request.result || []).filter(record => record.userId === userId).forEach(record => store.delete(record.id));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not clear local editor drafts.'));
  });
}

async function removeDeveloperDraftsExcept(userId) {
  const database = await openDeveloperDraftDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('drafts', 'readwrite');
    const store = transaction.objectStore('drafts');
    const request = store.getAll();
    request.onsuccess = () => (request.result || []).filter(record => record.userId !== userId).forEach(record => store.delete(record.id));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not clear drafts from other browser accounts.'));
  });
}

function cancelDeveloperDraftWrites(userId, filePath = '') {
  const prefix = `${userId}:`;
  const target = filePath ? developerDraftId(userId, filePath) : prefix;
  for (const [key, timer] of pendingDeveloperDraftWrites) {
    if (key === target || (!filePath && key.startsWith(prefix))) {
      window.clearTimeout(timer);
      pendingDeveloperDraftWrites.delete(key);
    }
  }
}

function queueDeveloperDraftWrite(tab) {
  const userId = String(state.me?.user?.id || '');
  if (!userId || !tab?.path) return;
  const id = developerDraftId(userId, tab.path);
  const previousTimer = pendingDeveloperDraftWrites.get(id);
  if (previousTimer) window.clearTimeout(previousTimer);
  if (!tab.dirty) {
    pendingDeveloperDraftWrites.delete(id);
    removeDeveloperDraft(userId, tab.path).catch(() => {});
    return;
  }
  const snapshot = { path: tab.path, content: tab.content, savedContent: tab.savedContent, revision: tab.revision };
  const timer = window.setTimeout(() => {
    pendingDeveloperDraftWrites.delete(id);
    if (String(state.me?.user?.id || '') !== userId) return;
    writeDeveloperDraft(userId, snapshot).catch(error => {
      if (state.developerDraftWarningShown) return;
      state.developerDraftWarningShown = true;
      showToast(`Local draft recovery could not save changes: ${error.message}`);
    });
  }, 350);
  pendingDeveloperDraftWrites.set(id, timer);
}

function persistDeveloperDraftsBeforeClose() {
  const userId = String(state.me?.user?.id || '');
  if (!userId) return;
  for (const tab of state.developerTabs) {
    if (!tab.dirty) continue;
    cancelDeveloperDraftWrites(userId, tab.path);
    writeDeveloperDraft(userId, { path: tab.path, content: tab.content, savedContent: tab.savedContent, revision: tab.revision }).catch(() => {});
  }
}

async function restoreDeveloperDrafts() {
  const userId = String(state.me?.user?.id || '');
  if (!userId || !state.platform?.isDesktopOwner || state.developerDraftRestoreUserId === userId) return;
  state.developerDraftRestoreUserId = userId;
  try {
    const records = (await readDeveloperDrafts(userId))
      .filter(record => typeof record.path === 'string' && typeof record.content === 'string' && typeof record.savedContent === 'string' && record.content !== record.savedContent)
      .sort((left, right) => Number(right.updatedAt || 0) - Number(left.updatedAt || 0));
    if (String(state.me?.user?.id || '') !== userId || !state.platform?.isDesktopOwner || !getApiToken() || state.developerDraftRestoreUserId !== userId) return;
    let restored = 0;
    let restoredActivePath = '';
    for (const record of records) {
      if (restored >= 15) break;
      const contentSize = new TextEncoder().encode(record.content).length;
      const savedSize = new TextEncoder().encode(record.savedContent).length;
      if (contentSize > 1024 * 1024 || savedSize > 1024 * 1024 || record.path.split('/').some(part => !part || part === '.' || part === '..')) continue;
      const existingTab = state.developerTabs.find(tab => tab.path === record.path);
      if (existingTab) {
        if (existingTab.dirty) continue;
        existingTab.content = record.content;
        existingTab.savedContent = record.savedContent;
        existingTab.revision = String(record.revision || '');
        existingTab.dirty = true;
        if (state.activeDeveloperTab === existingTab.path) restoredActivePath = existingTab.path;
      } else {
        state.developerTabs.push({ path: record.path, content: record.content, savedContent: record.savedContent, revision: String(record.revision || ''), dirty: true });
      }
      restored++;
    }
    if (!restored) return;
    if (restoredActivePath) activateDeveloperTab(restoredActivePath);
    else if (!state.activeDeveloperTab) activateDeveloperTab(state.developerTabs[0].path);
    else renderDeveloperStudio();
    showToast(`Recovered ${restored} unsaved project file${restored === 1 ? '' : 's'} from this browser. Review each tab before saving.`, false);
  } catch (error) {
    if (state.developerDraftWarningShown) return;
    state.developerDraftWarningShown = true;
    showToast(`Local draft recovery is unavailable: ${error.message}`);
  }
}

function renderDeveloperTabs() {
  const host = $('#developer-editor-tabs');
  if (!host) return;
  host.innerHTML = state.developerTabs.length ? state.developerTabs.map(tab => `
    <div class="developer-tab ${tab.path === state.activeDeveloperTab ? 'is-active' : ''} ${tab.dirty ? 'is-dirty' : ''}" role="tab" aria-selected="${tab.path === state.activeDeveloperTab}" data-developer-tab="${escapeHtml(tab.path)}">
      <button type="button" class="developer-tab-open" data-developer-activate-tab="${escapeHtml(tab.path)}" title="${escapeHtml(tab.path)}"><span>${tab.dirty ? '●' : '⌘'}</span><code>${escapeHtml(tab.path.split('/').pop())}</code></button>
      <button type="button" class="developer-tab-close" data-developer-close-tab="${escapeHtml(tab.path)}" aria-label="Close ${escapeHtml(tab.path)}" ${tab.saving ? 'disabled title="Save is in progress"' : ''}>×</button>
    </div>`).join('') : '<div class="developer-tabs-empty">Open a project file to start editing</div>';
}

function activateDeveloperTab(filePath) {
  const tab = state.developerTabs.find(item => item.path === filePath);
  if (!tab) return;
  state.activeDeveloperTab = tab.path;
  state.developerFile = tab.path;
  state.developerContent = tab.content;
  state.developerSavedContent = tab.savedContent;
  state.developerRevision = tab.revision;
  state.developerDirty = tab.dirty;
  state.developerDiffVisible = false;
  renderDeveloperStudio();
}

function closeDeveloperTab(filePath) {
  const tab = state.developerTabs.find(item => item.path === filePath);
  if (!tab) return;
  if (tab.saving) { showToast('Wait for the current save to finish before closing this tab.'); return; }
  if (tab.dirty && !window.confirm(`Close ${tab.path.split('/').pop()} and discard its unsaved changes?`)) return;
  const userId = String(state.me?.user?.id || '');
  if (userId) { cancelDeveloperDraftWrites(userId, tab.path); removeDeveloperDraft(userId, tab.path).catch(() => {}); }
  const oldIndex = state.developerTabs.indexOf(tab);
  state.developerTabs.splice(oldIndex, 1);
  if (state.activeDeveloperTab !== filePath) { renderDeveloperStudio(); return; }
  const next = state.developerTabs[Math.min(oldIndex, state.developerTabs.length - 1)];
  if (next) activateDeveloperTab(next.path);
  else {
    state.activeDeveloperTab = '';
    state.developerFile = '';
    state.developerContent = '';
    state.developerSavedContent = '';
    state.developerRevision = '';
    state.developerDirty = false;
    state.developerDiffVisible = false;
    renderDeveloperStudio();
  }
}

function applyDeveloperFileFilter() {
  const list = $('#developer-file-list');
  if (!list) return;
  const query = ($('#developer-file-filter')?.value || '').trim().toLocaleLowerCase();
  const rows = $$('.developer-file-row', list);
  let visible = 0;
  for (const row of rows) {
    const match = !query || (row.dataset.developerPath || '').toLocaleLowerCase().includes(query);
    row.hidden = !match;
    if (match) visible++;
  }
  let empty = $('.developer-filter-empty', list);
  if (query && rows.length && !visible) {
    if (!empty) { empty = document.createElement('div'); empty.className = 'muted-empty developer-filter-empty'; list.append(empty); }
    empty.textContent = 'No files match this filter.';
  } else empty?.remove();
}

async function loadDeveloperFolder(folderPath = '') {
  if (!state.platform?.isDesktopOwner) return;
  const pathValue = String(folderPath || '').replace(/^\/+|\/+$/g, '');
  const result = await api(`/api/owner/project/files?path=${encodeURIComponent(pathValue)}`);
  state.developerPath = result.path || '';
  state.developerEntries = result.entries || [];
  renderDeveloperStudio();
}

async function createDeveloperEntry(kind) {
  if (!state.platform?.isDesktopOwner) return;
  const isFolder = kind === 'create-folder';
  const label = isFolder ? 'folder' : 'file';
  const name = window.prompt(`New project ${label} name${isFolder ? '' : ' (include extension, e.g. NewClass.cs)'}:`);
  if (name == null) return;
  const cleanName = name.trim();
  if (!cleanName) { showToast('Enter a name first.'); return; }
  if (!isFolder) {
    const allowed = /\.(txt|md|json|js|cjs|mjs|ts|tsx|jsx|html|css|cs|csproj|props|targets|xml|yml|yaml|toml|ini|bat|cmd|ps1|py|sql|sh)$/i;
    if (!allowed.test(cleanName)) { showToast('Use a supported editable text-file extension.'); return; }
  }
  const result = await api('/api/owner/project/entry', {
    method: 'POST',
    body: JSON.stringify({ action: kind, name: cleanName, parentPath: state.developerPath }),
  });
  await loadDeveloperFolder(state.developerPath);
  if (!isFolder && result.path) await openDeveloperFile(result.path);
  showToast(isFolder ? 'Project folder created.' : 'Project file created.', false);
}

function isDeveloperPathWithin(candidate, root) {
  return candidate === root || candidate.startsWith(`${root}/`);
}

async function renameDeveloperEntry(filePath) {
  if (!state.platform?.isDesktopOwner) return;
  const entry = state.developerEntries.find(item => item.path === filePath);
  if (!entry) return;
  const affectedTabs = state.developerTabs.filter(tab => isDeveloperPathWithin(tab.path, filePath));
  if (affectedTabs.some(tab => tab.saving)) { showToast('Wait for the current file save to finish before renaming this item.'); return; }
  const name = window.prompt(`Rename ${entry.isDirectory ? 'folder' : 'file'}:`, entry.name);
  if (name == null) return;
  const cleanName = name.trim();
  if (!cleanName) { showToast('Enter a name first.'); return; }
  if (cleanName === entry.name) return;
  const result = await api('/api/owner/project/entry', {
    method: 'POST',
    body: JSON.stringify({ action: 'rename', path: filePath, name: cleanName }),
  });
  const newPath = result.path;
  const userId = String(state.me?.user?.id || '');
  for (const tab of affectedTabs) {
    const oldTabPath = tab.path;
    cancelDeveloperDraftWrites(userId, oldTabPath);
    if (userId) removeDeveloperDraft(userId, oldTabPath).catch(() => {});
    tab.path = `${newPath}${oldTabPath.slice(filePath.length)}`;
    if (tab.dirty) queueDeveloperDraftWrite(tab);
  }
  if (state.activeDeveloperTab && isDeveloperPathWithin(state.activeDeveloperTab, filePath)) state.activeDeveloperTab = `${newPath}${state.activeDeveloperTab.slice(filePath.length)}`;
  if (state.developerPath && isDeveloperPathWithin(state.developerPath, filePath)) state.developerPath = `${newPath}${state.developerPath.slice(filePath.length)}`;
  try {
    const recent = getRecentDeveloperFiles().map(path => isDeveloperPathWithin(path, filePath) ? `${newPath}${path.slice(filePath.length)}` : path);
    localStorage.setItem('ass.developer.recentFiles', JSON.stringify([...new Set(recent)].slice(0, 30)));
  } catch { /* Recent-file convenience is optional. */ }
  if (state.activeDeveloperTab) activateDeveloperTab(state.activeDeveloperTab);
  else renderDeveloperStudio();
  await loadDeveloperFolder(state.developerPath).catch(error => showToast(`Item renamed, but the folder list could not refresh: ${error.message}`));
  showToast(result.message || 'Project item renamed.', false);
}

async function deleteDeveloperEntry(filePath) {
  if (!state.platform?.isDesktopOwner) return;
  const entry = state.developerEntries.find(item => item.path === filePath);
  if (!entry) return;
  const affectedTabs = state.developerTabs.filter(tab => isDeveloperPathWithin(tab.path, filePath));
  if (affectedTabs.some(tab => tab.saving)) { showToast('Wait for the current file save to finish before deleting this item.'); return; }
  if (affectedTabs.some(tab => tab.dirty)) { showToast('Save or close the unsaved files inside this item before deleting it.'); return; }
  const kind = entry.isDirectory ? 'folder and everything inside it' : 'file';
  if (!window.confirm(`Delete ${entry.name} and its ${kind}? A recoverable project backup will be created first.`)) return;
  const result = await api(`/api/owner/project/entry?path=${encodeURIComponent(filePath)}`, { method: 'DELETE' });
  const removedTabs = affectedTabs.map(tab => tab.path);
  const activeWasRemoved = removedTabs.includes(state.activeDeveloperTab);
  const activeIndex = Math.max(0, state.developerTabs.findIndex(tab => tab.path === state.activeDeveloperTab));
  const userId = String(state.me?.user?.id || '');
  if (userId) for (const path of removedTabs) { cancelDeveloperDraftWrites(userId, path); removeDeveloperDraft(userId, path).catch(() => {}); }
  state.developerTabs = state.developerTabs.filter(tab => !isDeveloperPathWithin(tab.path, filePath));
  if (activeWasRemoved) {
    const next = state.developerTabs[Math.min(activeIndex, state.developerTabs.length - 1)];
    if (next) activateDeveloperTab(next.path);
    else {
      state.activeDeveloperTab = '';
      state.developerFile = '';
      state.developerContent = '';
      state.developerSavedContent = '';
      state.developerRevision = '';
      state.developerDirty = false;
      state.developerDiffVisible = false;
      renderDeveloperStudio();
    }
  }
  if (isDeveloperPathWithin(state.developerPath, filePath)) state.developerPath = filePath.includes('/') ? filePath.slice(0, filePath.lastIndexOf('/')) : '';
  await loadDeveloperFolder(state.developerPath).catch(error => showToast(`Item deleted, but the folder list could not refresh: ${error.message}`));
  showToast(result.message || 'Project item deleted and backed up.', false);
}

async function openDeveloperFile(filePath, lineNumber = 0) {
  let tab = state.developerTabs.find(item => item.path === filePath);
  if (!tab) {
    if (state.developerTabs.length >= 15) { showToast('Close an open tab before opening another file. The editor keeps at most 15 buffers in memory.'); return; }
    const result = await api(`/api/owner/project/file?path=${encodeURIComponent(filePath)}`);
    tab = { path: result.path, content: result.content || '', savedContent: result.content || '', revision: result.sha256 || '', dirty: false };
    state.developerTabs.push(tab);
    const recent = getRecentDeveloperFiles().filter(path => path !== result.path);
    try { localStorage.setItem('ass.developer.recentFiles', JSON.stringify([result.path, ...recent].slice(0, 30))); } catch { /* Recent-file convenience is optional when browser storage is unavailable. */ }
  }
  activateDeveloperTab(tab.path);
  if (Number(lineNumber) > 0) {
    const editor = $('#developer-editor-content');
    if (editor) {
      const lines = state.developerContent.split(/\r?\n/);
      const target = Math.max(0, Math.min(lines.length - 1, Number(lineNumber) - 1));
      const start = lines.slice(0, target).reduce((sum, line) => sum + line.length + 1, 0);
      editor.focus();
      editor.setSelectionRange(start, start + (lines[target] || '').length);
    }
  }
}

async function reloadDeveloperFile(filePath = state.developerFile) {
  const tab = state.developerTabs.find(item => item.path === filePath);
  if (!tab) return;
  if (tab.dirty && !window.confirm(`Discard unsaved changes in ${tab.path.split('/').pop()} and reload the current host version?`)) return;
  const result = await api(`/api/owner/project/file?path=${encodeURIComponent(tab.path)}`);
  tab.content = result.content || '';
  tab.savedContent = tab.content;
  tab.revision = result.sha256 || '';
  tab.dirty = false;
  const userId = String(state.me?.user?.id || '');
  if (userId) { cancelDeveloperDraftWrites(userId, tab.path); removeDeveloperDraft(userId, tab.path).catch(() => {}); }
  if (state.activeDeveloperTab === tab.path) activateDeveloperTab(tab.path);
  else renderDeveloperTabs();
  showToast(`Reloaded ${tab.path.split('/').pop()} from the host.`, false);
}

function getRecentDeveloperFiles() {
  try { const saved = JSON.parse(localStorage.getItem('ass.developer.recentFiles') || '[]'); return Array.isArray(saved) ? saved.filter(item => typeof item === 'string').slice(0, 30) : []; }
  catch { return []; }
}

let developerQuickOpenSearchRequest = 0;
let developerQuickOpenSearchTimer = 0;
function queueDeveloperQuickOpenSearch() {
  window.clearTimeout(developerQuickOpenSearchTimer);
  developerQuickOpenSearchRequest++;
  const query = ($('#developer-quick-open-search')?.value || '').trim();
  if (query.length < 2) { renderDeveloperQuickOpen(); return; }
  developerQuickOpenSearchTimer = window.setTimeout(renderDeveloperQuickOpen, 180);
}

function renderDeveloperQuickOpen() {
  const host = $('#developer-quick-open-results');
  if (!host) return;
  const query = ($('#developer-quick-open-search')?.value || '').trim().toLocaleLowerCase();
  const mode = $('#developer-quick-open-mode')?.value || 'name';
  const requestId = ++developerQuickOpenSearchRequest;
  const recent = getRecentDeveloperFiles().filter(file => !query || file.toLocaleLowerCase().includes(query));
  const renderRecent = () => recent.map(file => `<button type="button" class="developer-quick-open-row" data-quick-open-file="${escapeHtml(file)}"><span>↻</span><code>${escapeHtml(file)}</code><small>recent</small></button>`).join('');
  if (query.length < 2) {
    host.innerHTML = renderRecent() || '<div class="muted-empty">Type at least two characters to search the host project. Recently opened files will appear here.</div>';
    return;
  }
  host.innerHTML = `${mode === 'name' ? renderRecent() : ''}<div class="developer-quick-open-progress">${mode === 'content' ? 'Searching source text within the scan budget…' : 'Searching permitted project filenames…'}</div>`;
  api(`/api/owner/project/search?q=${encodeURIComponent(query)}&mode=${encodeURIComponent(mode)}`).then(result => {
    if (requestId !== developerQuickOpenSearchRequest || ($('#developer-quick-open-search')?.value || '').trim().toLocaleLowerCase() !== query) return;
    const recentPaths = new Set(mode === 'name' ? recent.map(file => file.toLocaleLowerCase()) : []);
    const results = (result.results || []).filter(item => !recentPaths.has(String(item.path || '').toLocaleLowerCase()));
    const rows = results.map(item => `<button type="button" class="developer-quick-open-row ${item.snippet ? 'has-snippet' : ''}" data-quick-open-file="${escapeHtml(item.path)}" data-quick-open-line="${Number(item.line) || 0}" ${item.editable ? '' : 'disabled title="This file exceeds the 1 MB editor limit"'}><span>${item.editable ? '⌘' : '·'}</span><code>${escapeHtml(item.path)}${item.line ? `:${Number(item.line)}` : ''}</code>${item.snippet ? `<small class="developer-quick-open-snippet">${escapeHtml(item.snippet)}</small>` : `<small>${escapeHtml(formatBytes(item.size || 0))}</small>`}</button>`).join('');
    const note = result.truncated ? '<div class="developer-quick-open-progress">Search stopped at its safety limit. Narrow the query to see more matches.</div>' : '';
    const recentRows = mode === 'name' ? renderRecent() : '';
    host.innerHTML = `${recentRows}${rows}${note}` || '<div class="muted-empty">No files found.</div>';
    if (!recentRows && !rows) host.innerHTML = `<div class="muted-empty">No permitted files match “${escapeHtml(query)}”.</div>${note}`;
  }).catch(error => {
    if (requestId !== developerQuickOpenSearchRequest) return;
    host.innerHTML = `${renderRecent()}<div class="muted-empty">Project search failed: ${escapeHtml(error.message)}</div>`;
  });
}

function openDeveloperQuickOpen() {
  if (!state.platform?.isDesktopOwner) return;
  const dialog = $('#developer-quick-open');
  if (!dialog) return;
  const search = $('#developer-quick-open-search');
  if (search) search.value = '';
  renderDeveloperQuickOpen();
  if (!dialog.open) dialog.showModal();
  search?.focus();
}

function reviewDeveloperDiff() {
  if (!state.platform?.isDesktopOwner || !state.developerFile || !state.developerDirty) return;
  const helper = window.ASSDeveloperDiff;
  if (!helper || typeof helper.buildLineDiff !== 'function') { showToast('The Developer Studio diff helper did not load.'); return; }
  const result = helper.buildLineDiff(state.developerSavedContent, $('#developer-editor-content')?.value ?? state.developerContent);
  state.developerDiffVisible = true;
  const panel = $('#developer-diff-panel');
  const output = $('#developer-diff-output');
  const summary = $('#developer-diff-summary');
  if (summary) summary.textContent = result.ok ? `+${result.added} additions · −${result.removed} removals` : 'Diff unavailable';
  if (output) {
    output.innerHTML = result.ok ? result.lines.map(line => {
      const prefix = line.kind === 'add' ? '+' : line.kind === 'remove' ? '−' : ' ';
      const css = line.kind === 'add' ? 'diff-add' : line.kind === 'remove' ? 'diff-remove' : 'diff-context';
      return `<span class="${css}">${prefix} ${escapeHtml(line.text || ' ')}</span>`;
    }).join('\n') : escapeHtml(result.reason);
  }
  if (panel) panel.classList.remove('hidden');
}

async function saveDeveloperFile(filePath = state.developerFile) {
  if (!state.platform?.isDesktopOwner || !filePath) return;
  const pendingTab = state.developerTabs.find(tab => tab.path === filePath);
  if (!pendingTab?.dirty) return;
  if (pendingTab?.saving) return;
  const savingPath = pendingTab.path;
  const expectedSha256 = pendingTab.revision;
  const editor = $('#developer-editor-content');
  const content = state.activeDeveloperTab === savingPath ? (editor?.value ?? pendingTab.content) : pendingTab.content;
  if (new TextEncoder().encode(content).length > 1024 * 1024) { showToast('The remote editor supports files up to 1 MB.'); return; }
  if (pendingTab) { pendingTab.saving = true; renderDeveloperTabs(); }
  const save = $('#developer-save'); if (save) save.disabled = true;
  try {
    const result = await api('/api/owner/project/file', { method: 'PUT', body: JSON.stringify({ path: savingPath, content, expectedSha256 }) });
    const tab = state.developerTabs.find(item => item.path === savingPath);
    if (tab) {
      tab.saving = false;
      tab.savedContent = content;
      tab.revision = result.sha256;
      tab.dirty = tab.content !== tab.savedContent;
      queueDeveloperDraftWrite(tab);
    }
    if (state.activeDeveloperTab === savingPath) {
      state.developerSavedContent = content;
      state.developerRevision = result.sha256;
      state.developerDirty = tab?.dirty ?? false;
      state.developerDiffVisible = false;
      state.developerDiagnosticStatus = `Saved ${savingPath}. A recoverable revision backup was created.`;
      renderDeveloperStudio();
    } else renderDeveloperStudio();
    showToast(`Saved ${savingPath.split('/').pop()} with revision protection.`, false);
    await loadDeveloperFolder(state.developerPath).catch(error => showToast(`File saved, but the folder list could not refresh: ${error.message}`));
  } catch (error) {
    const tab = state.developerTabs.find(item => item.path === savingPath);
    if (tab) { tab.saving = false; renderDeveloperTabs(); }
    if (error.status === 409) state.developerDiagnosticStatus = `Save blocked for ${savingPath}: the host file changed. Review or reload the latest host version before trying again.`;
    renderDeveloperStudio();
    throw error;
  }
}

async function saveAllDeveloperFiles() {
  if (!state.platform?.isDesktopOwner || state.developerSaveAllInFlight) return;
  const dirtyPaths = state.developerTabs.filter(tab => tab.dirty).map(tab => tab.path);
  if (!dirtyPaths.length) return;
  if (state.developerTabs.some(tab => tab.saving)) { showToast('Wait for the current file save to finish first.'); return; }
  state.developerSaveAllInFlight = true;
  renderDeveloperStudio();
  let saved = 0;
  let currentPath = dirtyPaths[0];
  try {
    for (const filePath of dirtyPaths) {
      currentPath = filePath;
      const tab = state.developerTabs.find(item => item.path === filePath);
      if (!tab?.dirty) continue;
      await saveDeveloperFile(filePath);
      saved++;
    }
    const remaining = dirtyPaths.filter(filePath => state.developerTabs.some(tab => tab.path === filePath && tab.dirty)).length;
    showToast(remaining
      ? `Saved ${saved}; ${remaining} file${remaining === 1 ? '' : 's'} still have newer unsaved edits.`
      : `Saved ${saved} changed file${saved === 1 ? '' : 's'} to the host with revision protection.`, !remaining);
  } catch (error) {
    showToast(`${saved} file${saved === 1 ? '' : 's'} saved; stopped at ${currentPath.split('/').pop() || 'the current file'}: ${error.message}`);
  } finally {
    state.developerSaveAllInFlight = false;
    renderDeveloperStudio();
  }
}
