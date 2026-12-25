'use strict';
// Split from app.js (phase 2 god-file split). Load order matters: core, chat, project, system.
function renderProjectAudit() {
  const host = $('#developer-audit-list');
  if (!host) return;
  const events = Array.isArray(state.projectAuditEvents) ? state.projectAuditEvents : [];
  if (!events.length) {
    host.innerHTML = '<div class="muted-empty">No matching project activity was found.</div>';
    const exportButton = $('#developer-audit-export');
    if (exportButton) exportButton.disabled = true;
    return;
  }
  host.innerHTML = events.map((event) => {
    const when = event.at ? new Date(event.at).toLocaleString() : 'Unknown time';
    return `<article class="developer-audit-row"><div class="developer-audit-top"><b>${escapeHtml(event.action || 'project operation')}</b><time>${escapeHtml(when)}</time></div><div class="developer-audit-path">${escapeHtml(event.path || '(project root)')}</div>${event.summary ? `<small>${escapeHtml(event.summary)}</small>` : ''}</article>`;
  }).join('');
  const exportButton = $('#developer-audit-export');
  if (exportButton) exportButton.disabled = !events.length;
}

async function refreshProjectAudit() {
  if (!state.platform?.isDesktopOwner) return;
  const host = $('#developer-audit-list');
  if (host) host.innerHTML = '<div class="muted-empty">Loading privileged project activity…</div>';
  const query = String($('#developer-audit-search')?.value || '').trim();
  const action = String($('#developer-audit-action')?.value || '').trim();
  const params = new URLSearchParams({ limit: '200' });
  if (query) params.set('q', query);
  if (action) params.set('action', action);
  try {
    const result = await api(`/api/owner/project/audit?${params.toString()}`);
    state.projectAuditEvents = Array.isArray(result.events) ? result.events : [];
    state.projectAuditTruncated = Boolean(result.truncated);
    const status = $('#developer-audit-status');
    if (status) status.textContent = `${state.projectAuditEvents.length} event(s) loaded${result.totalMatched > state.projectAuditEvents.length ? ` · ${result.totalMatched} matched` : ''}${state.projectAuditTruncated ? ' · log scan capped for safety' : ''}.`;
    renderProjectAudit();
  } catch (error) {
    if (host) host.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`;
    const status = $('#developer-audit-status');
    if (status) status.textContent = 'Could not load project activity.';
    throw error;
  }
}

async function exportProjectAuditCsv() {
  if (!state.projectAuditEvents.length) { showToast('Load project activity before exporting.', true); return; }
  const params = new URLSearchParams({ limit: '200' });
  const query = String($('#developer-audit-search')?.value || '').trim();
  const action = String($('#developer-audit-action')?.value || '').trim();
  if (query) params.set('q', query);
  if (action) params.set('action', action);
  const button = $('#developer-audit-export');
  if (button) button.disabled = true;
  try {
    const response = await fetch(`${API_BASE}/api/owner/project/audit.csv?${params.toString()}`, {
      headers: { Authorization: `Bearer ${getApiToken()}` },
      cache: 'no-store',
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || `Audit export failed (${response.status}).`);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `accidentallysmart-project-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  } catch (error) { showToast(error.message); }
  finally { if (button) button.disabled = !state.projectAuditEvents.length; }
}

function renderProjectSyncIssues() {
  const host = $('#developer-sync-issues-list');
  if (!host) return;
  const issues = Array.isArray(state.projectSyncIssues) ? state.projectSyncIssues : [];
  if (!issues.length) { host.innerHTML = '<div class="muted-empty">No synchronization alerts match this filter.</div>'; return; }
  host.innerHTML = issues.map((issue) => {
    const kindLabel = issue.kind === 'conflict' ? 'SIMULTANEOUS EDIT' : issue.kind === 'local-deleted' ? 'LOCAL DELETION HELD' : 'REMOTE DELETION HELD';
    const statusLabel = issue.status === 'resolving' ? 'RESOLUTION QUEUED' : String(issue.status || 'active').toUpperCase();
    const seen = issue.firstSeenAt ? new Date(issue.firstSeenAt).toLocaleString() : 'Unknown';
    const hashes = [issue.baselineSha256 ? `base ${issue.baselineSha256.slice(0, 10)}` : '', issue.localSha256 ? `local ${issue.localSha256.slice(0, 10)}` : 'local absent', issue.remoteSha256 ? `remote ${issue.remoteSha256.slice(0, 10)}` : 'remote absent'].filter(Boolean).join(' · ');
    const resolution = issue.resolution;
    const resolving = issue.status === 'resolving' && resolution?.state === 'pending';
    const resolutionError = resolution?.state === 'failed' && resolution.error ? `<small class="sync-issue-error">Previous resolution failed: ${escapeHtml(resolution.error)}</small>` : '';
    let resolutionActions = '';
    if (issue.status === 'active') {
      if (issue.kind === 'conflict') {
        resolutionActions = `<button class="button button-primary button-small" type="button" data-sync-issue-resolve="keep-local" data-sync-issue-id="${escapeHtml(issue.id)}">Keep local copy</button><button class="button button-secondary button-small" type="button" data-sync-issue-resolve="keep-remote" data-sync-issue-id="${escapeHtml(issue.id)}">Keep host copy</button>`;
      } else if (issue.kind === 'local-deleted') {
        resolutionActions = `<button class="button button-danger button-small" type="button" data-sync-issue-resolve="propagate-local-delete" data-sync-issue-id="${escapeHtml(issue.id)}">Delete host copy · keep backup</button><button class="button button-secondary button-small" type="button" data-sync-issue-resolve="restore-from-remote" data-sync-issue-id="${escapeHtml(issue.id)}">Restore local copy</button>`;
      } else if (issue.kind === 'remote-deleted') {
        resolutionActions = `<button class="button button-danger button-small" type="button" data-sync-issue-resolve="propagate-remote-delete" data-sync-issue-id="${escapeHtml(issue.id)}">Delete local copy · keep backup</button><button class="button button-secondary button-small" type="button" data-sync-issue-resolve="restore-to-remote" data-sync-issue-id="${escapeHtml(issue.id)}">Restore host copy</button>`;
      }
    }
    const waiting = resolving ? `<small class="sync-issue-queued">${escapeHtml(resolution.choice || 'Resolution')} queued · waiting for the paired sync client to recheck file hashes and apply it on its next cycle.</small>` : '';
    return `<article class="sync-issue-row"><div class="sync-issue-top"><b>${escapeHtml(kindLabel)}</b><span class="sync-issue-state ${issue.status === 'active' ? 'active' : issue.status === 'resolving' ? 'resolving' : ''}">${escapeHtml(statusLabel)}</span></div><code>${escapeHtml(issue.path)}</code><small>First detected ${escapeHtml(seen)} · ${escapeHtml(issue.remoteRoot || 'project root')}</small>${hashes ? `<small>${escapeHtml(hashes)}</small>` : ''}${waiting}${resolutionError}<div class="sync-issue-actions"><button class="button button-secondary button-small" type="button" data-sync-issue-copy="${escapeHtml(issue.id)}">Copy path</button>${resolutionActions}${issue.status === 'active' ? `<button class="button button-secondary button-small" type="button" data-sync-issue-dismiss="${escapeHtml(issue.id)}">Dismiss alert</button>` : ''}</div></article>`;
  }).join('');
}

function renderProjectBackups() {
  const list = $('#developer-backups-list');
  const summary = $('#developer-backups-summary');
  if (!list) return;
  if (!state.platform?.isDesktopOwner) { list.innerHTML = '<div class="muted-empty">Only the configured desktop owner can inspect project backups.</div>'; return; }
  const backups = Array.isArray(state.projectBackups) ? state.projectBackups : [];
  const totalBytes = backups.reduce((sum, item) => sum + Math.max(0, Number(item.size) || 0), 0);
  if (summary) summary.textContent = `${backups.length} recent backup(s) · ${formatBytes(totalBytes)} represented · list is limited to the 100 newest backups`;
  if (!backups.length) { list.innerHTML = '<div class="muted-empty">No project backups found yet. Saves, deletions and synchronization replacements create recoverable versions.</div>'; return; }
  list.innerHTML = backups.map(backup => {
    const result = state.projectBackupVerifications[backup.id];
    const modeLabel = backup.integrityMode === 'sha256-manifest' ? 'SHA-256 manifest' : backup.integrityMode === 'sha256-file' ? 'SHA-256 file checksum' : 'Legacy · no checksum manifest';
    const status = result ? (result.status === 'verified' ? 'VERIFIED' : result.status === 'corrupt' ? 'FAILED' : 'LEGACY · UNVERIFIED') : 'NOT CHECKED';
    const statusClass = result?.status === 'verified' ? 'backup-integrity-good' : result?.status === 'corrupt' ? 'backup-integrity-bad' : result?.status === 'legacy-unverified' ? 'backup-integrity-legacy' : '';
    const errorList = result?.errors?.length ? `<small class="backup-integrity-errors">${escapeHtml(result.errors.slice(0, 4).map(item => `${item.path || 'backup'}: ${item.issue}`).join(' · '))}</small>` : '';
    const legacyHint = result?.status === 'legacy-unverified' ? '<small class="backup-integrity-errors">This older backup has no original per-file hashes. Its structure and size were checked, but same-size content changes cannot be ruled out.</small>' : '';
    return `<article class="developer-backup-row" data-backup-id="${escapeHtml(backup.id)}"><div class="developer-backup-copy"><div class="developer-backup-heading"><b>${escapeHtml(backup.originalPath || '(project root)')}</b><span class="backup-integrity-state ${statusClass}">${status}</span></div><small>${escapeHtml(String(backup.kind || 'backup').replace(/-/g, ' '))} · ${escapeHtml(backup.entryType || 'file')} · ${formatBytes(backup.size)}${Number.isFinite(Number(backup.entryCount)) ? ` · ${formatNumber(backup.entryCount)} entries` : ''}</small><small>${escapeHtml(backup.createdAt ? new Date(backup.createdAt).toLocaleString() : 'Unknown date')} · ${escapeHtml(modeLabel)}</small>${result?.message ? `<small class="backup-integrity-message">${escapeHtml(result.message)}</small>` : ''}${errorList}${legacyHint}</div><div class="developer-backup-actions"><button type="button" class="button button-secondary button-small" data-backup-action="verify" data-backup-id="${escapeHtml(backup.id)}">Verify</button><button type="button" class="button button-secondary button-small" data-backup-action="restore" data-backup-id="${escapeHtml(backup.id)}" ${result?.status === 'corrupt' ? 'disabled title="Verification failed; restore is blocked"' : ''}>Restore</button></div></article>`;
  }).join('');
}

async function refreshProjectBackups() {
  if (!state.platform?.isDesktopOwner) return;
  const summary = $('#developer-backups-summary');
  state.projectBackupRetentionPlan = null;
  renderBackupRetentionPlan();
  if (summary) summary.textContent = 'Loading recoverable backups…';
  const result = await api('/api/owner/project/backups');
  state.projectBackups = Array.isArray(result.backups) ? result.backups : [];
  // Keep verification results only for backups that still exist in the listing.
  const ids = new Set(state.projectBackups.map(item => item.id));
  state.projectBackupVerifications = Object.fromEntries(Object.entries(state.projectBackupVerifications || {}).filter(([id]) => ids.has(id)));
  renderProjectBackups();
}

function renderBackupRetentionPlan() {
  const panel = $('#backup-retention-plan');
  const apply = $('#backup-retention-apply');
  const plan = state.projectBackupRetentionPlan;
  if (!panel) return;
  if (!plan) {
    panel.textContent = 'No cleanup preview created.';
    if (apply) apply.disabled = true;
    return;
  }
  const protectedCounts = plan.protectedCounts || {};
  const protectedSummary = [
    ['newest backups kept', protectedCounts.retainedRecent],
    ['too recent', protectedCounts.retainedYoung],
    ['deleted/conflict recovery copies', protectedCounts.retainedRecovery],
    ['legacy or unverified', protectedCounts.retainedUnverified],
  ].filter(([, count]) => Number(count) > 0).map(([label, count]) => `${formatNumber(count)} ${label}`).join(' · ');
  const examples = (plan.candidates || []).slice(0, 8).map(item => `<div class="backup-retention-candidate"><span>${escapeHtml(item.originalPath)}</span><small>${escapeHtml(`${item.ageDays} days · ${formatBytes(item.size)}`)}</small></div>`).join('');
  const batchNote = plan.hasMoreEligible
    ? `<small class="backup-retention-batch-note">This preview is one safe batch of up to 100 backups. ${formatNumber(plan.remainingEligibleCount || 0)} additional eligible backup(s) remain; create a fresh preview after applying this batch.</small>`
    : '<small class="backup-retention-batch-note">Cleanup is limited to 100 backups per apply.</small>';
  panel.innerHTML = `<div class="backup-retention-summary"><b>${formatNumber(plan.plannedCount || 0)} backup(s) in this cleanup batch</b><span>${formatBytes(plan.plannedBytes || 0)} estimated recoverable space</span><small>${formatNumber(plan.scanned || 0)} scanned · ${formatNumber(plan.eligibleCount || 0)} eligible across all candidates</small><small>Keep ${formatNumber(plan.policy?.keepPerPath || 0)} per path · older than ${formatNumber(plan.policy?.olderThanDays || 0)} days</small>${protectedSummary ? `<small>Protected: ${escapeHtml(protectedSummary)}</small>` : ''}${batchNote}<small>Preview expires ${escapeHtml(new Date(plan.planExpiresAt).toLocaleTimeString())}. A new preview is required after expiry.</small></div>${examples ? `<div class="backup-retention-candidates">${examples}</div>` : '<small>No eligible revision backups match this policy.</small>'}`;
  if (apply) apply.disabled = !plan.planId || !Number(plan.plannedCount);
}

async function previewProjectBackupRetention() {
  if (!state.platform?.isDesktopOwner) return;
  const button = $('#backup-retention-preview');
  if (button) { button.disabled = true; button.textContent = 'Scanning…'; }
  try {
    const keepPerPath = Number($('#backup-retention-keep')?.value || 5);
    const olderThanDays = Number($('#backup-retention-age')?.value || 180);
    const plan = await api('/api/owner/project/backups/retention/preview', { method: 'POST', body: JSON.stringify({ keepPerPath, olderThanDays }) });
    state.projectBackupRetentionPlan = plan;
    renderBackupRetentionPlan();
    showToast(plan.plannedCount ? `Preview ready: ${plan.plannedCount} verified old revision backup(s) can be removed.` : 'No backups are eligible for cleanup.', false);
  } finally {
    if (button) { button.disabled = false; button.textContent = 'Preview cleanup'; }
  }
}

async function applyProjectBackupRetention() {
  const plan = state.projectBackupRetentionPlan;
  if (!plan?.planId || !state.platform?.isDesktopOwner) return;
  const count = Number(plan.plannedCount || 0);
  if (!count) return;
  const confirmed = window.confirm(`Permanently remove ${count} old, checksum-verified revision backup(s) in this batch (${formatBytes(plan.plannedBytes || 0)})?

The newest backups per path, deleted-item backups, synchronization-conflict backups, legacy backups and unverified/corrupt backups are protected. At most 100 backups are removed per apply. ${plan.hasMoreEligible ? `${plan.remainingEligibleCount} additional eligible backup(s) will remain for a later preview. ` : ''}This operation cannot be undone.`);
  if (!confirmed) return;
  const button = $('#backup-retention-apply');
  if (button) { button.disabled = true; button.textContent = 'Pruning…'; }
  try {
    const result = await api('/api/owner/project/backups/retention/apply', { method: 'POST', body: JSON.stringify({ planId: plan.planId, confirm: 'PRUNE_VERIFIED_REVISIONS' }) });
    state.projectBackupRetentionPlan = null;
    renderBackupRetentionPlan();
    await refreshProjectBackups();
    showToast(result.message || `Removed ${result.removed?.length || 0} backup(s).`, false);
  } finally {
    if (button) { button.disabled = true; button.textContent = 'Delete eligible backups'; }
  }
}

async function handleProjectBackupActionClick(event) {
  const button = event.target.closest('[data-backup-action]');
  if (!button) return;
  const id = String(button.dataset.backupId || '');
  const backup = state.projectBackups.find(item => item.id === id);
  if (!backup || !state.platform?.isDesktopOwner) return;
  const action = button.dataset.backupAction;
  if (action === 'verify') {
    button.disabled = true;
    button.textContent = 'Checking…';
    try {
      const result = await api(`/api/owner/project/backups/${encodeURIComponent(id)}/verify`, { method: 'POST', body: '{}' });
      state.projectBackupVerifications[id] = result;
      renderProjectBackups();
      showToast(result.message || 'Backup verification finished.', result.status === 'corrupt');
    } finally { button.disabled = false; }
    return;
  }
  if (action === 'restore') {
    const openTab = state.developerTabs.find(tab => tab.path === backup.originalPath);
    if (openTab?.dirty && !window.confirm(`This backup belongs to ${backup.originalPath}, which has unsaved editor changes. Discard them and restore the backup?`)) return;
    const previouslyVerified = state.projectBackupVerifications[id];
    const extraWarning = backup.integrityMode === 'legacy' && previouslyVerified?.status !== 'verified'
      ? '\n\nThis is an older backup without an original checksum manifest. Its structure/size can be checked, but same-size corruption cannot be ruled out.' : '';
    const replaceWarning = backup.kind === 'deleted' ? 'Restore the deleted item at its original path?' : 'Replace the current file with this saved version? A safety backup of the current version will be created first.';
    if (!window.confirm(`${replaceWarning}\n\n${backup.originalPath}${extraWarning}`)) return;
    button.disabled = true;
    try {
      const result = await api('/api/owner/project/restore', { method: 'POST', body: JSON.stringify({ backupId: id }) });
      showToast(result.integrityStatus === 'legacy-unverified' ? `${result.message} Warning: ${result.integrityMessage}` : (result.message || 'Backup restored.'), result.integrityStatus === 'corrupt');
      if (openTab) {
        openTab.dirty = false;
        await reloadDeveloperFile(backup.originalPath);
      }
      await Promise.all([refreshProjectBackups(), loadDeveloperFolder(state.developerPath)]);
    } finally { button.disabled = false; }
  }
}

async function refreshProjectSyncIssues() {
  if (!state.platform?.isDesktopOwner) return;
  const status = String($('#developer-sync-issues-status')?.value || 'active');
  const list = $('#developer-sync-issues-list');
  if (list) list.innerHTML = '<div class="muted-empty">Loading synchronization alerts…</div>';
  const result = await api(`/api/owner/project/sync/issues?status=${encodeURIComponent(status)}`);
  state.projectSyncIssues = Array.isArray(result.issues) ? result.issues : [];
  const label = $('#developer-sync-issues-status-text');
  if (label) label.textContent = `${state.projectSyncIssues.length} ${status === 'active' ? 'active or queued' : status} synchronization alert(s). Choose a copy to resolve an edit conflict, or explicitly confirm a deletion action. Every destructive choice requires a matching SHA-256 snapshot and creates a recovery backup.`;
  renderProjectSyncIssues();
}

async function dismissProjectSyncIssue(issueId) {
  if (!state.platform?.isDesktopOwner || !issueId) return;
  if (!window.confirm('Dismiss this synchronization alert? This does not change or delete either file.')) return;
  await api(`/api/owner/project/sync/issues/${encodeURIComponent(issueId)}/dismiss`, { method: 'POST', body: '{}' });
  await refreshProjectSyncIssues();
  showToast('Synchronization alert dismissed. The files were not changed.', false);
}

async function requestProjectSyncResolution(issueId, choice) {
  if (!state.platform?.isDesktopOwner || !issueId || !choice) return;
  const issue = state.projectSyncIssues.find(item => item.id === issueId);
  if (!issue || issue.status !== 'active') return;
  const descriptions = {
    'keep-local': 'Keep the local copy and upload it to the host. The host revision must still match the reviewed hash.',
    'keep-remote': 'Keep the host copy and download it to this paired client. The local revision must still match the reviewed hash.',
    'propagate-local-delete': 'Delete the host copy. A SHA-256-verified recovery backup will be created on the host first.',
    'restore-from-remote': 'Restore the host copy to the local folder. The download will be published only if the local path is still absent.',
    'propagate-remote-delete': 'Delete the local copy. A local recovery backup will be created and verified before deletion.',
    'restore-to-remote': 'Restore the local copy to the host. The host path must still be absent.'
  };
  const description = descriptions[choice];
  if (!description) return;
  if (!window.confirm(`${description}

File: ${issue.path}

The paired sync client must be online. If either file changed since this alert was generated, the operation will be rejected.`)) return;
  const buttons = hostButtons(issueId);
  buttons.forEach(button => { button.disabled = true; });
  try {
    await api(`/api/owner/project/sync/issues/${encodeURIComponent(issueId)}/resolve`, {
      method: 'POST', body: JSON.stringify({ choice })
    });
    await refreshProjectSyncIssues();
    showToast('Resolution queued. The paired client will apply it after checking the latest file hashes.', false);
  } finally { buttons.forEach(button => { button.disabled = false; }); }
}

function hostButtons(issueId) {
  return [...document.querySelectorAll(`[data-sync-issue-id="${CSS.escape(issueId)}"]`)];
}

async function handleProjectSyncIssueClick(event) {
  const resolve = event.target.closest('[data-sync-issue-resolve]');
  if (resolve) { await requestProjectSyncResolution(resolve.dataset.syncIssueId, resolve.dataset.syncIssueResolve); return; }
  const dismiss = event.target.closest('[data-sync-issue-dismiss]');
  if (dismiss) { await dismissProjectSyncIssue(dismiss.dataset.syncIssueDismiss); return; }
  const copy = event.target.closest('[data-sync-issue-copy]');
  if (copy) {
    const issue = state.projectSyncIssues.find((item) => item.id === copy.dataset.syncIssueCopy);
    if (!issue) return;
    try { await navigator.clipboard.writeText(issue.path); showToast('Path copied.', false); }
    catch { showToast(`Path: ${issue.path}`, false); }
  }
}

async function refreshModelProfiles() {
  const result = await api('/api/chat/models');
  state.chatModels = result;
  const installed = Array.isArray(result.installedModels) ? result.installedModels : [];
  for (const mode of ['chat', 'think', 'code']) {
    const select = $(`#model-profile-${mode}`);
    if (!select) continue;
    const selected = result.models?.[mode] || '';
    const models = [...new Set([selected, ...installed].filter(Boolean))];
    select.innerHTML = models.length ? models.map((model) => `<option value="${escapeHtml(model)}">${escapeHtml(model)}</option>`).join('') : '<option value="">No installed models found</option>';
    select.value = selected;
    select.disabled = !installed.length;
  }
  const stateLabel = $('#model-profile-runtime-state');
  if (stateLabel) stateLabel.textContent = result.runtimeOnline ? `${installed.length} installed Ollama model(s) available · ${result.profileCustomized ? 'custom account profile' : 'using host defaults'}` : 'Ollama is offline. Start the host runtime to configure models.';
  const save = $('#model-profile-save'); if (save) save.disabled = !result.runtimeOnline || !installed.length;
  renderChatApp();
}

async function saveModelProfiles() {
  const save = $('#model-profile-save');
  if (save) save.disabled = true;
  try {
    const profile = {
      chat: $('#model-profile-chat')?.value || '',
      think: $('#model-profile-think')?.value || '',
      code: $('#model-profile-code')?.value || '',
    };
    const result = await api('/api/chat/model-profile', { method: 'PUT', body: JSON.stringify(profile) });
    await refreshModelProfiles();
    showFormMessage('#model-profile-message', 'Your account model profiles were saved. New chat and background tasks will use them.', false);
  } catch (error) {
    showFormMessage('#model-profile-message', error.message, true);
  } finally { if (save) save.disabled = !state.chatModels?.runtimeOnline; }
}

function renderModelUsage(data) {
  const totals = data?.totals || {};
  $('#analytics-usage-request-count').textContent = `${formatNumber(totals.requests)} requests`;
  $('#analytics-usage-prompt-tokens').textContent = formatNumber(totals.promptTokens);
  $('#analytics-usage-completion-tokens').textContent = formatNumber(totals.completionTokens);
  const milliseconds = Number(totals.durationMs) || 0;
  $('#analytics-usage-runtime').textContent = milliseconds >= 3600000 ? `${(milliseconds / 3600000).toFixed(1)} h` : milliseconds >= 60000 ? `${(milliseconds / 60000).toFixed(1)} min` : `${(milliseconds / 1000).toFixed(1)} s`;
  $('#analytics-usage-note').textContent = `${formatNumber(totals.tokenReportedRequests)} request(s) included token counts · ${formatNumber(totals.unreportedTokenRequests)} request(s) had no token metadata. ${data?.note || ''}`;
  const models = Array.isArray(data?.models) ? data.models : [];
  $('#analytics-usage-model-list').innerHTML = models.length ? models.map((item) => `<div class="analytics-model-row"><div><b>${escapeHtml(item.model)}</b><small>${formatNumber(item.requests)} requests · ${formatNumber(item.promptTokens + item.completionTokens)} reported tokens · ${(Number(item.durationMs || 0) / 1000).toFixed(1)} s</small></div></div>`).join('') : '<div class="muted-empty">No Ollama runtime calls recorded for this period yet.</div>';
}

async function refreshModelUsage(days = Number($('#analytics-period')?.value || 30)) {
  const safeDays = [7, 30, 90, 180, 365].includes(Number(days)) ? Number(days) : 30;
  state.modelUsage = await api(`/api/analytics/model-usage?days=${safeDays}`);
  renderModelUsage(state.modelUsage);
}
