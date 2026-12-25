'use strict';
// Split from app.js (phase 2 god-file split). Load order matters: core, chat, project, system.
async function runDeveloperDiagnostic(action) {
  if (!state.platform?.isDesktopOwner) return;
  const button = document.querySelector(`[data-dev-diagnostic="${action}"]`);
  if (button) button.disabled = true;
  state.developerDiagnosticStatus = `Running ${action} diagnostics…`;
  state.developerDiagnosticOutput = '';
  renderDeveloperStudio();
  try {
    const result = await api('/api/owner/developer/diagnostics', { method: 'POST', body: JSON.stringify({ action }) });
    state.developerDiagnosticStatus = `${result.ok ? 'PASSED' : 'FAILED'} · ${(result.durationMs / 1000).toFixed(1)} seconds`;
    state.developerDiagnosticOutput = result.output || (result.ok ? 'All checks passed.' : 'The diagnostic returned no output.');
    if (!result.ok) showToast('One or more diagnostics failed. See the output panel.');
  } catch (error) {
    state.developerDiagnosticStatus = 'Could not run diagnostics';
    state.developerDiagnosticOutput = error.message;
    showToast(error.message);
  } finally {
    if (button) button.disabled = false;
    renderDeveloperStudio();
  }
}

function renderDesktopStatus(errorMessage = '') {
  const platform = state.platform;
  const online = Boolean(platform?.desktopOnline && platform?.isDesktopOwner);
  $('#desktop-status-value').textContent = platform?.desktopOnline ? 'ONLINE' : 'OFFLINE';
  $('#desktop-status-detail').textContent = errorMessage || (platform?.isDesktopOwner ? 'Connected to your Windows app' : platform?.ownerConfigured ? 'Host reachable; owner access required' : 'Configure discord_owner_id first');
  $('#desktop-job-count').textContent = state.desktopStatus ? formatNumber(state.desktopStatus.jobCount) : '—';
  $('#desktop-model').textContent = state.desktopStatus?.model || '—';
  const hardware = state.desktopStatus?.hardware || {};
  const gpu = state.desktopStatus?.gpuTelemetry || {};
  const cpuPercent = Number(hardware.cpuPercent);
  const memoryPercent = Number(hardware.memoryPercent);
  const ramUsed = Number(hardware.memoryUsedGb);
  const ramTotal = Number(hardware.memoryTotalGb);
  $('#desktop-cpu-value').textContent = Number.isFinite(cpuPercent) ? `${cpuPercent.toFixed(1)}%` : '—';
  $('#desktop-cpu-detail').textContent = hardware.logicalProcessors ? `${hardware.logicalProcessors} logical processors` : 'Host processor usage';
  $('#desktop-ram-value').textContent = Number.isFinite(memoryPercent) ? `${memoryPercent.toFixed(1)}%` : '—';
  $('#desktop-ram-detail').textContent = Number.isFinite(ramUsed) && Number.isFinite(ramTotal) ? `${ramUsed.toFixed(1)} / ${ramTotal.toFixed(1)} GB used` : 'System RAM usage';
  $('#desktop-gpu-util-value').textContent = gpu.available && gpu.utilizationPercent != null && Number.isFinite(Number(gpu.utilizationPercent)) ? `${Number(gpu.utilizationPercent).toFixed(0)}%` : 'N/A';
  $('#desktop-gpu-util-detail').textContent = gpu.available ? `${escapeHtml(gpu.name || 'NVIDIA GPU')}${gpu.temperatureC == null ? '' : ` · ${Number(gpu.temperatureC).toFixed(0)}°C`}` : 'NVIDIA telemetry unavailable';
  const warning = $('#desktop-owner-warning');
  warning.classList.toggle('hidden', Boolean(platform?.isDesktopOwner));
  renderOwnerWorkspaces();
  if (!platform?.isDesktopOwner) warning.textContent = platform?.ownerConfigured
    ? 'This Discord account is not configured as the AccidentallySmart desktop owner. Local computer and AI controls are restricted to the owner account.'
    : 'Desktop controls are locked until you set discord_owner_id in %APPDATA%\\.ASS\\web-backend\\settings.json to your Discord user ID.';
  const detail = $('#desktop-detail-list');
  if (detail) detail.innerHTML = state.desktopStatus ? `
    <div class="detail-row"><span>Factory</span><b>${state.desktopStatus.factoryRunning ? 'Running' : 'Idle'}</b></div>
    <div class="detail-row"><span>Game Mode</span><b>${state.desktopStatus.gameMode ? 'Enabled' : 'Disabled'}</b></div>
    <div class="detail-row"><span>CPU</span><b>${Number.isFinite(Number(hardware.cpuPercent)) ? `${Number(hardware.cpuPercent).toFixed(1)}%` : 'Unavailable'}</b></div>
    <div class="detail-row"><span>Memory</span><b>${Number.isFinite(Number(hardware.memoryUsedGb)) ? `${Number(hardware.memoryUsedGb).toFixed(1)} / ${Number(hardware.memoryTotalGb).toFixed(1)} GB` : 'Unavailable'}</b></div>
    <div class="detail-row"><span>GPU</span><b>${escapeHtml(gpu.name || 'Not detected')}</b></div>
    <div class="detail-row"><span>GPU utilization</span><b>${gpu.utilizationPercent == null ? 'Unavailable' : `${Number(gpu.utilizationPercent).toFixed(0)}%`}</b></div>
    <div class="detail-row"><span>GPU memory</span><b>${gpu.memoryUsedMb == null || gpu.memoryTotalMb == null ? 'Unavailable' : `${Number(gpu.memoryUsedMb).toLocaleString()} / ${Number(gpu.memoryTotalMb).toLocaleString()} MB`}</b></div>
    <div class="detail-row"><span>GPU temperature</span><b>${gpu.temperatureC == null ? 'Unavailable' : `${Number(gpu.temperatureC).toFixed(0)}°C`}</b></div>
    <div class="detail-row"><span>Free disk</span><b>${formatNumber(state.desktopStatus.diskFreeGb)} GB</b></div>
    <div class="detail-row"><span>Jobs storage</span><b>${formatNumber(state.desktopStatus.diskJobsGb)} GB</b></div>
    <div class="detail-row"><span>Model</span><b>${escapeHtml(state.desktopStatus.model || 'Not reported')}</b></div>` : `<div class="muted-empty">${escapeHtml(errorMessage || (platform?.desktopOnline ? 'Owner access is required for device details.' : 'Open AccidentallySmart on the host PC to connect.'))}</div>`;
  const gameToggle = $('#game-mode-toggle');
  if (gameToggle) {
    gameToggle.disabled = !online || !state.desktopStatus;
    gameToggle.textContent = state.desktopStatus ? (state.desktopStatus.gameMode ? 'Turn OFF' : 'Turn ON') : 'Unavailable';
  }
  const systemGameToggle = $('#system-game-mode-toggle');
  if (systemGameToggle) {
    systemGameToggle.disabled = !online || !state.desktopStatus;
    systemGameToggle.textContent = state.desktopStatus ? (state.desktopStatus.gameMode ? 'Disable Game Mode' : 'Enable Game Mode') : 'Unavailable';
  }
  $$('[data-factory-action], [data-system-action]').forEach((button) => button.disabled = !online || !state.desktopStatus);
  renderJobs(errorMessage && !platform?.desktopOnline ? errorMessage : '');
}

function renderHardwareHistory(data = state.hardwareHistory) {
  const host = $('#hardware-history-chart');
  const summary = $('#hardware-history-summary');
  if (!host) return;
  renderHardwareAlerts(data?.alerts);
  const samples = Array.isArray(data?.samples) ? data.samples : [];
  if (!samples.length) {
    host.innerHTML = '<div class="muted-empty">No hardware samples are available for this time range yet. Keep System Control Center open while the host is online.</div>';
    if (summary) summary.textContent = data?.desktopOnline === false ? 'Host is offline · showing retained history when available.' : 'Waiting for the first valid host telemetry sample.';
    return;
  }
  const width = 900; const height = 220; const left = 42; const right = 16; const top = 12; const bottom = 28;
  const chartWidth = width - left - right; const chartHeight = height - top - bottom;
  const series = [
    { key: 'cpuPercent', color: '#ff536b', label: 'CPU' },
    { key: 'memoryPercent', color: '#a88aff', label: 'Memory' },
    { key: 'gpuUtilizationPercent', color: '#e4bd70', label: 'GPU' },
  ];
  const range = Number(data.hours || 24);
  const spanMs = range * 60 * 60 * 1000;
  const chartEnd = Date.now();
  const chartStart = chartEnd - spanMs;
  const xForSample = sample => left + Math.max(0, Math.min(1, (Number(sample.at) - chartStart) / spanMs)) * chartWidth;
  const paths = series.map(item => {
    const segments = [];
    let current = [];
    for (const sample of samples) {
      const raw = sample?.[item.key];
      const value = raw === null || raw === undefined ? NaN : Number(raw);
      if (!Number.isFinite(value) || value < 0 || value > 100 || !Number.isFinite(Number(sample.at))) {
        if (current.length) segments.push(current);
        current = [];
        continue;
      }
      const x = xForSample(sample);
      const y = top + (100 - value) / 100 * chartHeight;
      current.push({ x, y });
    }
    if (current.length) segments.push(current);
    return segments.map(points => {
      if (points.length >= 2) {
        const coordinates = points.map(point => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
        return `<polyline points="${coordinates}" fill="none" stroke="${item.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
      }
      if (points.length === 1) return `<circle cx="${points[0].x.toFixed(1)}" cy="${points[0].y.toFixed(1)}" r="3.5" fill="${item.color}"/>`;
      return '';
    }).join('');
  }).join('');
  const grid = [0, 25, 50, 75, 100].map(value => {
    const y = top + (100 - value) / 100 * chartHeight;
    return `<line x1="${left}" y1="${y.toFixed(1)}" x2="${width - right}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,.10)" stroke-width="1"/><text x="${left - 9}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#8f8998" font-size="10">${value}%</text>`;
  }).join('');
  const xLabels = [0, 0.5, 1].map(fraction => {
    const at = chartStart + spanMs * fraction;
    const label = new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const x = left + chartWidth * fraction;
    return `<text x="${x.toFixed(1)}" y="${height - 6}" text-anchor="${fraction === 0 ? 'start' : fraction === 1 ? 'end' : 'middle'}" fill="#8f8998" font-size="10">${escapeHtml(label)}</text>`;
  }).join('');
  const latest = samples[samples.length - 1];
  const latestAt = latest.at ? new Date(latest.at).toLocaleTimeString() : 'unknown time';
  host.innerHTML = `<svg class="hardware-history-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="CPU, memory and GPU utilization history over the last ${range} hours">${grid}${paths}${xLabels}</svg>`;
  if (summary) summary.textContent = `${formatNumber(samples.length)} samples · last sample ${latestAt} · up to 7 days retained${data.desktopOnline ? ' · host connected' : ' · host currently offline'} · gaps indicate periods without a sample`;
}

async function refreshHardwareHistory() {
  if (!state.platform?.isDesktopOwner) return;
  const hours = Number($('#hardware-history-hours')?.value || 24);
  const result = await api(`/api/desktop/hardware-history?hours=${encodeURIComponent(hours)}`);
  state.hardwareHistory = result;
  renderHardwareHistory(result);
}

function formatHardwareAlertValue(metric, value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 'unavailable';
  if (metric === 'gpuTemperatureC') return `${number.toFixed(0)}°C`;
  if (metric === 'diskFreeGb') return `${number.toFixed(1)} GB`;
  return `${number.toFixed(1)}%`;
}

function renderHardwareAlerts(alerts) {
  const form = $('#hardware-alert-form');
  const stateNode = $('#hardware-alert-state');
  const eventsNode = $('#hardware-alert-events');
  if (!alerts) return;
  const thresholds = alerts.thresholds || {};
  if (form && form.dataset.initialized !== 'true') {
    $$('[data-hardware-threshold]', form).forEach(input => {
      const value = thresholds[input.dataset.hardwareThreshold];
      input.value = value == null ? '' : String(value);
    });
    form.dataset.initialized = 'true';
  }
  const active = Array.isArray(alerts.active) ? alerts.active : [];
  const events = Array.isArray(alerts.events) ? alerts.events : [];
  if (stateNode) stateNode.textContent = active.length
    ? `${active.length} active hardware alert${active.length === 1 ? '' : 's'} · alerts are recorded here while this dashboard is connected.`
    : 'No active hardware alerts.';
  if (!eventsNode) return;
  if (!events.length) {
    eventsNode.innerHTML = '<div class="muted-empty">No threshold breaches recorded.</div>';
    return;
  }
  eventsNode.innerHTML = events.map(event => {
    const activeEvent = event.state === 'active';
    const direction = event.direction === 'below' ? 'fell below' : 'rose above';
    const when = new Date(Number(activeEvent ? event.at : event.recoveredAt || event.at)).toLocaleString();
    const value = formatHardwareAlertValue(event.metric, activeEvent ? event.value : event.recoveredValue ?? event.value);
    const threshold = formatHardwareAlertValue(event.metric, event.threshold);
    const headline = `${event.label || event.metric} ${direction} ${threshold}`;
    return `<article class="hardware-alert-event ${activeEvent ? 'is-active' : 'is-recovered'}"><div><b>${activeEvent ? 'ACTIVE' : 'RECOVERED'} · ${escapeHtml(headline)}</b><small>${escapeHtml(when)} · reading ${escapeHtml(value)}</small></div></article>`;
  }).join('');
}

function renderSystemControlCenter(errorMessage = '') {
  const status = state.desktopStatus || {};
  const platform = state.platform || {};
  const hardware = status.hardware || {};
  const gpu = status.gpuTelemetry || {};
  const online = Boolean(platform.desktopOnline && platform.isDesktopOwner && state.desktopStatus);
  const warning = $('#system-control-warning');
  if (warning) {
    warning.classList.toggle('hidden', online);
    warning.textContent = errorMessage || (!platform.isDesktopOwner ? 'System controls and host telemetry are available only to the configured desktop owner.' : !platform.desktopOnline ? 'The Windows desktop host is offline. Start AccidentallySmart on the host PC to reconnect.' : 'Waiting for the desktop host to report telemetry.');
  }
  const setValue = (id, value) => { const node = $(id); if (node) node.textContent = value; };
  const setMeter = (id, value) => { const node = $(id); if (!node) return; const number = Number(value); node.style.width = Number.isFinite(number) ? `${Math.max(0, Math.min(100, number))}%` : '0%'; };
  setValue('#system-host-state', online ? 'ONLINE' : (platform.desktopOnline ? 'OWNER ONLY' : 'OFFLINE'));
  setValue('#system-host-detail', online ? 'Authenticated connection to your Windows host' : errorMessage || 'Host telemetry unavailable');
  const cpu = Number(hardware.cpuPercent); const memory = Number(hardware.memoryPercent); const gpuPercent = Number(gpu.utilizationPercent);
  setValue('#system-cpu-value', online && Number.isFinite(cpu) ? `${cpu.toFixed(1)}%` : '—');
  setValue('#system-cpu-detail', hardware.logicalProcessors ? `${hardware.logicalProcessors} logical processors` : 'Processor telemetry unavailable'); setMeter('#system-cpu-meter', cpu);
  setValue('#system-memory-value', online && Number.isFinite(memory) ? `${memory.toFixed(1)}%` : '—');
  setValue('#system-memory-detail', Number.isFinite(Number(hardware.memoryUsedGb)) && Number.isFinite(Number(hardware.memoryTotalGb)) ? `${Number(hardware.memoryUsedGb).toFixed(1)} / ${Number(hardware.memoryTotalGb).toFixed(1)} GB used` : 'Physical memory telemetry unavailable'); setMeter('#system-memory-meter', memory);
  setValue('#system-gpu-value', online && gpu.available && Number.isFinite(gpuPercent) ? `${gpuPercent.toFixed(0)}%` : 'N/A');
  setValue('#system-gpu-detail', gpu.available ? `${gpu.name || 'GPU'}${gpu.temperatureC == null ? '' : ` · ${Number(gpu.temperatureC).toFixed(0)}°C`}` : 'GPU-specific telemetry unavailable'); setMeter('#system-gpu-meter', gpuPercent);
  const details = $('#system-control-details');
  if (details) details.innerHTML = online ? [
    ['Factory pipeline', status.factoryRunning ? 'Running' : 'Idle'],
    ['Game Mode', status.gameMode ? 'Enabled' : 'Disabled'],
    ['Logical processors', hardware.logicalProcessors ?? 'Unavailable'],
    ['Installed RAM', Number.isFinite(Number(hardware.memoryTotalGb)) ? `${Number(hardware.memoryTotalGb).toFixed(1)} GB` : 'Unavailable'],
    ['GPU', gpu.name || 'Not detected'],
    ['GPU memory', gpu.memoryUsedMb == null || gpu.memoryTotalMb == null ? 'Unavailable' : `${Number(gpu.memoryUsedMb).toLocaleString()} / ${Number(gpu.memoryTotalMb).toLocaleString()} MB`],
    ['GPU temperature', gpu.temperatureC == null ? 'Unavailable' : `${Number(gpu.temperatureC).toFixed(0)}°C`],
    ['Free disk', Number.isFinite(Number(status.diskFreeGb)) ? `${Number(status.diskFreeGb).toFixed(1)} GB` : 'Unavailable'],
    ['Pipeline storage', Number.isFinite(Number(status.diskJobsGb)) ? `${Number(status.diskJobsGb).toFixed(1)} GB` : 'Unavailable'],
    ['Configured model', status.model || 'Not reported'],
  ].map(([label, value]) => `<div class="detail-row"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join('') : `<div class="muted-empty">${escapeHtml(errorMessage || 'Host status is not available.')}</div>`;
  const agents = $('#system-control-agents');
  if (agents) agents.innerHTML = online && state.agentStatus ? [
    ['Discord bot', state.agentStatus.discordConnected ? 'Connected' : 'Not connected'],
    ['Configured agent profiles', state.agentStatus.agentProfiles ?? 0],
    ['Enabled agents', state.agentStatus.enabledAgents ?? 0],
    ['Connected channel', state.agentStatus.channelId || 'Not configured'],
  ].map(([label, value]) => `<div class="detail-row"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join('') : '<div class="muted-empty">Agent service status unavailable.</div>';
  const jobs = $('#system-control-jobs');
  const latestJobs = (state.desktopJobs || []).slice(0, 8);
  const updated = $('#system-jobs-updated');
  if (updated) updated.textContent = online ? `Updated ${new Date().toLocaleTimeString()}` : 'Not connected';
  if (jobs) jobs.innerHTML = !online ? '<div class="muted-empty">Connect the owner desktop to list host jobs.</div>' : latestJobs.length ? latestJobs.map((job) => `<article class="job-card"><div class="job-status ${job.hasVideo ? 'job-complete' : 'job-pending'}">${job.hasVideo ? '✓' : '◷'}</div><div class="job-copy"><b>${escapeHtml(job.title || job.jobId || 'Generation job')}</b><small>${escapeHtml(job.jobId || '')} · ${escapeHtml(job.status || 'unknown')}</small></div><div class="job-actions"><button type="button" class="button button-secondary" data-job-action="resume" data-job-id="${escapeHtml(job.jobId || '')}">Resume</button></div></article>`).join('') : '<div class="muted-empty">No recent host jobs.</div>';
  renderHardwareHistory(state.hardwareHistory);
}


function formatBytesCompact(value) {
  const bytes = Math.max(0, Number(value) || 0);
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let amount = bytes / 1024;
  let index = 0;
  while (amount >= 1024 && index < units.length - 1) { amount /= 1024; index++; }
  return `${amount.toFixed(amount >= 100 ? 0 : 1)} ${units[index]}`;
}

function renderAnalytics(data) {
  const exportButton = $('#analytics-export'); if (exportButton) exportButton.disabled = !data;
  const overview = data?.overview || {};
  const taskInfo = data?.backgroundTasks || {};
  $('#analytics-conversations').textContent = formatNumber(overview.conversations);
  $('#analytics-message-count').textContent = `${formatNumber(overview.recentMessages)} user messages in the selected period · ${formatNumber(overview.messages)} total messages`;
  $('#analytics-agent-tasks').textContent = formatNumber(taskInfo.recent);
  $('#analytics-agent-success').textContent = taskInfo.successRatePercent == null ? 'No completed or failed tasks in this period' : `${taskInfo.successRatePercent}% completed successfully · ${formatNumber(taskInfo.recentFailed)} failed`;
  $('#analytics-projects').textContent = formatNumber(overview.projects);
  $('#analytics-project-detail').textContent = `${formatNumber(overview.activeProjects)} active · ${formatNumber(overview.tasks)} tasks in workspace`;
  $('#analytics-workflows').textContent = formatNumber(overview.workflowRuns);
  $('#analytics-workflow-detail').textContent = `${formatNumber(overview.workflowLastRunsInPeriod)} workflows with a run in this period`;
  $('#analytics-active-days').textContent = `${formatNumber(overview.activeDays)} active days`;
  const comparison = data?.comparison;
  const comparisonHost = $('#analytics-comparison');
  if (comparisonHost && comparison) {
    const diff = (current, previous) => {
      const amount = Number(current || 0) - Number(previous || 0);
      return `${amount > 0 ? '+' : ''}${formatNumber(amount)} (${formatNumber(previous)} → ${formatNumber(current)})`;
    };
    comparisonHost.textContent = `Compared with the previous ${comparison.previousPeriodDays}-day period · User messages ${diff(comparison.currentUserMessages, comparison.previousUserMessages)} · Background tasks ${diff(comparison.currentBackgroundTasks, comparison.previousBackgroundTasks)} · Completed tasks ${diff(comparison.currentCompletedBackgroundTasks, comparison.previousCompletedBackgroundTasks)} · Failed tasks ${diff(comparison.currentFailedBackgroundTasks, comparison.previousFailedBackgroundTasks)}.`;
  }

  const daily = Array.isArray(data.daily) ? data.daily : [];
  const max = Math.max(1, ...daily.flatMap((item) => [Number(item.messages) || 0, Number(item.backgroundTasks) || 0, Number(item.workflowRuns) || 0]));
  $('#analytics-activity-chart').innerHTML = daily.length ? daily.map((item, index) => {
    const messages = Math.max(0, Number(item.messages) || 0);
    const tasks = Math.max(0, Number(item.backgroundTasks) || 0);
    const workflows = Math.max(0, Number(item.workflowRuns) || 0);
    const day = new Date(`${item.date}T12:00:00`);
    const label = Number.isNaN(day.getTime()) ? item.date : day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const showLabel = daily.length <= 14 || index % Math.ceil(daily.length / 12) === 0 || index === daily.length - 1;
    const height = (value) => `${Math.max(value > 0 ? 4 : 0, Math.round(value / max * 100))}%`;
    return `<div class="analytics-day" title="${escapeHtml(item.date)} · ${messages} messages · ${tasks} background tasks · ${workflows} workflow runs"><div class="analytics-bars"><i class="analytics-bar messages" style="height:${height(messages)}"></i><i class="analytics-bar agent" style="height:${height(tasks)}"></i><i class="analytics-bar workflows" style="height:${height(workflows)}"></i></div><small>${showLabel ? escapeHtml(label) : ''}</small></div>`;
  }).join('') : '<div class="muted-empty">No activity in this period yet.</div>';

  const models = Array.isArray(data.models) ? data.models : [];
  const modelMax = Math.max(1, ...models.map((item) => Number(item.count) || 0));
  $('#analytics-model-list').innerHTML = models.length ? models.map((item) => `<div class="analytics-model-row"><div><b>${escapeHtml(item.model)}</b><small>${formatNumber(item.count)} recorded responses</small></div><span class="analytics-model-track"><i style="width:${Math.min(100, Math.max(0, Number(item.count) || 0) / modelMax * 100)}%"></i></span></div>`).join('') : '<div class="muted-empty">No model usage recorded yet.</div>';
  const modes = Array.isArray(data.modes) ? data.modes : [];
  $('#analytics-mode-list').innerHTML = modes.length ? `<div class="section-kicker">ROUTED MODES</div>${modes.map((item) => `<div class="analytics-mode-row"><span>${escapeHtml(item.mode.toUpperCase())}</span><b>${formatNumber(item.count)}</b></div>`).join('')}` : '<div class="muted-empty">No mode usage recorded yet.</div>';

  $('#analytics-inventory').innerHTML = [
    ['Projects', overview.projects], ['Projects with memory', overview.projectsWithMemory], ['Stored project memory', `${formatNumber(overview.projectMemoryCharacters)} characters`], ['Chats linked to projects', overview.projectLinkedChats], ['Open tasks', overview.openTasks], ['Completed tasks', overview.completedTasks], ['Notes', overview.notes], ['Files', overview.files], ['Stored attachment size', formatBytesCompact(overview.fileBytes)], ['Unread notifications', overview.unreadNotifications], ['Last activity', overview.lastActivityAt ? new Date(overview.lastActivityAt).toLocaleString() : 'No activity recorded']
  ].map(([label, value]) => `<div class="detail-row"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join('');
  const statuses = taskInfo.statuses || {};
  $('#analytics-task-health').innerHTML = ['queued', 'running', 'completed', 'failed', 'cancelled', 'interrupted'].map((status) => `<div class="detail-row"><span>${escapeHtml(status.charAt(0).toUpperCase() + status.slice(1))}</span><b>${formatNumber(statuses[status])}</b></div>`).join('');
}

async function refreshAnalytics() {
  const host = $('#analytics-activity-chart');
  if (!host) return;
  host.innerHTML = '<div class="muted-empty">Loading private usage metrics…</div>';
  $('#analytics-message')?.classList.add('hidden');
  try {
    const days = Number($('#analytics-period')?.value || 30);
    state.analytics = await api(`/api/analytics/summary?days=${[7, 30, 90, 180, 365].includes(days) ? days : 30}`);
    renderAnalytics(state.analytics);
    try { await refreshModelUsage(days); } catch (usageError) { const note = $('#analytics-usage-note'); if (note) note.textContent = `Runtime usage is unavailable: ${usageError.message}`; }
  } catch (error) {
    host.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`;
    showFormMessage('#analytics-message', error.message, true);
  }
}

function exportAnalyticsCsv() {
  const data = state.analytics;
  if (!data) { showToast('Load analytics before exporting.', true); return; }
  const rows = [['Section', 'Metric', 'Value']];
  for (const [key, value] of Object.entries(data.overview || {})) rows.push(['Overview', key, value == null ? '' : value]);
  for (const [key, value] of Object.entries(data.backgroundTasks?.statuses || {})) rows.push(['Background task status', key, value]);
  for (const item of data.models || []) rows.push(['Model usage', item.model, item.count]);
  for (const item of data.modes || []) rows.push(['Mode usage', item.mode, item.count]);
  for (const item of state.modelUsage?.models || []) { rows.push(['Ollama usage', `${item.model} prompt tokens`, item.promptTokens]); rows.push(['Ollama usage', `${item.model} completion tokens`, item.completionTokens]); rows.push(['Ollama usage', `${item.model} requests`, item.requests]); }
  for (const item of data.daily || []) { rows.push(['Daily activity', `${item.date} user messages`, item.messages]); rows.push(['Daily activity', `${item.date} background tasks`, item.backgroundTasks]); rows.push(['Daily activity', `${item.date} workflow last-run markers`, item.workflowRuns]); }
  const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = `accidentallysmart-analytics-${data.periodDays || 30}-days-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function renderDevices() {
  const host = $('#device-session-list');
  if (!host) return;
  const devices = Array.isArray(state.devices) ? state.devices : [];
  const otherCount = devices.reduce((total, item) => total + Math.max(0, Number(item.sessionCount || 1) - (item.current ? 1 : 0)), 0);
  $('#revoke-other-devices').disabled = otherCount === 0;
  if (!devices.length) {
    host.innerHTML = '<div class="muted-empty">No active sessions were returned.</div>';
    return;
  }
  host.innerHTML = devices.map((device) => {
    const sessionCount = Math.max(1, Number(device.sessionCount || 1));
    const canRevoke = !device.current || sessionCount > 1;
    const revokeLabel = device.current ? 'Revoke other sessions' : 'Revoke device';
    const presence = device.presence || null;
    const presenceState = ['online', 'recent', 'offline'].includes(presence?.state) ? presence.state : 'unknown';
    const presenceLabel = presenceState === 'online' ? 'DESKTOP ONLINE' : presenceState === 'recent' ? 'RECENTLY SEEN' : presenceState === 'offline' ? 'DESKTOP OFFLINE' : (device.current ? 'THIS SESSION' : 'SESSION ACTIVE');
    const presenceDetails = presence ? ` · App ${presence.appVersion || 'unknown'} · ${presence.platform || 'Unknown OS'} · ${presence.architecture || 'Unknown architecture'} · Sync ${String(presence.syncState || 'stopped').toUpperCase()}${presence.lastHeartbeatAt ? ` · Heartbeat ${new Date(presence.lastHeartbeatAt).toLocaleString()}` : ''}${presence.lastSyncAt ? ` · Last sync ${new Date(presence.lastSyncAt).toLocaleString()}` : ''}` : '';
    const healthClass = presenceState === 'online' ? 'online' : presenceState === 'recent' ? 'recent' : presenceState === 'offline' ? 'offline' : '';
    return `<article class="device-session-row"><div class="device-session-icon">${device.current ? '◉' : '▣'}</div><div class="device-session-copy"><b>${escapeHtml(device.name || 'Unknown device')}</b><small>${sessionCount} active session(s) · First signed in ${device.createdAt ? escapeHtml(new Date(device.createdAt).toLocaleString()) : 'at an unknown time'} · Last active ${device.lastSeenAt ? escapeHtml(new Date(device.lastSeenAt).toLocaleString()) : 'unknown'}${escapeHtml(presenceDetails)}</small>${presence?.syncMessage ? `<small class="device-session-health-detail">${escapeHtml(presence.syncMessage)}</small>` : ''}</div><span class="device-session-state ${healthClass || (device.current ? 'current' : '')}">${presenceLabel}</span><button class="button button-secondary button-small" type="button" data-rename-device="${escapeHtml(device.id)}">Rename</button>${canRevoke ? `<button class="button button-danger button-small" type="button" data-revoke-device="${escapeHtml(device.id)}">${revokeLabel}</button>` : ''}</article>`;
  }).join('');
}

async function refreshDevices() {
  const host = $('#device-session-list');
  if (!host) return;
  host.innerHTML = '<div class="muted-empty">Loading signed-in devices…</div>';
  try {
    const result = await api('/api/devices');
    state.devices = result.devices || [];
    renderDevices();
    $('#device-session-message')?.classList.add('hidden');
  } catch (error) {
    host.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`;
  }
}

async function renameDeviceSession(deviceId) {
  const device = state.devices.find(item => item.id === deviceId);
  if (!deviceId || !device) return;
  const entered = window.prompt('Choose a name for this device. This updates all active sessions registered to the same device.', device.name || 'My device');
  if (entered === null) return;
  const name = entered.trim();
  if (!name) { showFormMessage('#device-session-message', 'Enter a device name.', true); return; }
  try {
    const result = await api(`/api/devices/${encodeURIComponent(deviceId)}/name`, { method: 'PATCH', body: JSON.stringify({ name }) });
    showFormMessage('#device-session-message', `Renamed device to “${result.name}”. Updated ${formatNumber(result.updatedSessions)} session(s).`, false);
    await refreshDevices();
  } catch (error) { showFormMessage('#device-session-message', error.message, true); }
}

async function revokeDeviceSession(deviceId) {
  if (!deviceId || !window.confirm('Revoke the other active sessions associated with this device? The current session will be preserved.')) return;
  try {
    const result = await api(`/api/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
    showFormMessage('#device-session-message', `Revoked ${formatNumber(result.revoked)} session(s).`, false);
    await refreshDevices();
  } catch (error) { showFormMessage('#device-session-message', error.message, true); }
}

async function revokeOtherDevices() {
  const count = state.devices.reduce((total, item) => total + Math.max(0, Number(item.sessionCount || 1) - (item.current ? 1 : 0)), 0);
  if (!count || !window.confirm(`Sign out ${count} other session(s) across your devices? This will preserve the browser session you are using now.`)) return;
  try {
    const result = await api('/api/devices/other', { method: 'DELETE' });
    showFormMessage('#device-session-message', `Signed out ${formatNumber(result.revoked)} other session(s). Your current session is still active.`, false);
    await refreshDevices();
  } catch (error) { showFormMessage('#device-session-message', error.message, true); }
}

function renderSettingsServices(errorMessage = '') {
  const host = $('#settings-services');
  if (!host) return;
  host.innerHTML = `
    <div class="detail-row"><span>AccidentallySmart API</span><b class="${errorMessage ? 'state-bad' : 'state-good'}">${errorMessage ? 'Unavailable' : 'Connected'}</b></div>
    ${state.ownerVerified ? '<div class="detail-row"><span>Desktop host</span><b>' + (state.platform?.desktopOnline ? 'Online' : 'Offline') + '</b></div>' : ''}
    <div class="detail-row"><span>Workspace sync</span><b class="state-good">Server-backed</b></div>
    ${errorMessage ? `<small class="settings-security-note">${escapeHtml(errorMessage)}</small>` : ''}`;
}

async function refreshMinecraft() {
  const list = $('#minecraft-server-list');
  if (!list) return;
  if (!state.platform) {
    try { state.platform = await api('/api/platform/status'); }
    catch (error) { list.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`; return; }
  }
  if (!state.platform.isDesktopOwner) {
    list.innerHTML = '<div class="muted-empty">Only the configured desktop owner can manage local game servers.</div>';
    $('#mc-create-button').disabled = true;
    return;
  }
  if (!state.platform.desktopOnline) {
    list.innerHTML = '<div class="muted-empty">The AccidentallySmart desktop app is offline. Open it on the host PC to connect.</div>';
    $('#mc-create-button').disabled = true;
    return;
  }
  $('#mc-create-button').disabled = false;
  try {
    const result = await api('/api/desktop/minecraft');
    state.minecraftServers = result.servers || [];
    renderMinecraftServers();
    if (!state.minecraftVersions.length) await loadMinecraftCatalog();
  } catch (error) {
    list.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`;
  }
}

function renderMinecraftServers() {
  const list = $('#minecraft-server-list');
  if (!list) return;
  if (!state.minecraftServers.length) {
    list.innerHTML = '<div class="muted-empty">No Minecraft servers yet. Create one using the form.</div>';
    return;
  }
  list.innerHTML = state.minecraftServers.map((server) => `
    <article class="minecraft-card"><div class="minecraft-card-top"><div><b>${escapeHtml(server.name || server.id)}</b><small>${escapeHtml(server.minecraftVersion || 'Unknown version')} · ${escapeHtml(server.loader || 'Vanilla')} · ${formatNumber(server.ramMb || 0)} MB</small></div><span class="minecraft-state ${server.running ? 'state-good' : 'state-idle'}">${server.running ? 'RUNNING' : 'STOPPED'}</span></div>
    <div class="minecraft-actions"><button type="button" class="button button-secondary" data-mc-action="${server.running ? 'stop' : 'start'}" data-mc-id="${escapeHtml(server.id)}">${server.running ? 'Stop server' : 'Start server'}</button><button type="button" class="button button-secondary" data-mc-action="backup" data-mc-id="${escapeHtml(server.id)}" ${server.running ? 'disabled title="Stop the server before backing up"' : ''}>Create backup</button></div>
    ${server.running ? `<form class="minecraft-console-form" data-mc-console="${escapeHtml(server.id)}"><input name="command" maxlength="300" placeholder="Minecraft console command (e.g. list)" required><button class="button button-secondary" type="submit">Send</button></form>` : '<small class="minecraft-hint">Stop the server before creating a backup.</small>'}</article>`).join('');
}

async function loadMinecraftCatalog() {
  const versionSelect = $('#mc-version');
  versionSelect.innerHTML = '<option value="">Loading versions…</option>';
  try {
    const result = await api('/api/desktop/minecraft/catalog');
    state.minecraftVersions = result.versions || [];
    versionSelect.innerHTML = state.minecraftVersions.map((version) => `<option value="${escapeHtml(version.id)}">${escapeHtml(version.id)} · ${escapeHtml(version.type || '')}</option>`).join('') || '<option value="">No versions available</option>';
    if (state.minecraftVersions.length) await loadMinecraftLoaders(versionSelect.value);
  } catch (error) {
    versionSelect.innerHTML = '<option value="">Could not load versions</option>';
    showFormMessage('#minecraft-message', error.message, true);
  }
}

async function loadMinecraftLoaders(version) {
  const select = $('#mc-loader');
  select.innerHTML = '<option value="">Checking compatible loaders…</option>';
  try {
    const result = await api('/api/desktop/minecraft/loaders', { method: 'POST', body: JSON.stringify({ version }) });
    state.minecraftLoaders = result.loaders || [];
    select.innerHTML = state.minecraftLoaders.map((loader) => `<option value="${escapeHtml(loader.name)}|${escapeHtml(loader.version || '')}">${escapeHtml(loader.name)}${loader.version ? ` · ${escapeHtml(loader.version)}` : ''}</option>`).join('') || '<option value="">No compatible server builds found</option>';
  } catch (error) { select.innerHTML = '<option value="">Loader check failed</option>'; showFormMessage('#minecraft-message', error.message, true); }
}

async function runMinecraftAction(id, action, command = '') {
  if (action === 'stop' && !window.confirm('Stop this Minecraft server?')) return;
  if (action === 'backup' && !window.confirm('Create a backup archive? The server must be stopped.')) return;
  try {
    const result = await api('/api/desktop/minecraft/action', { method: 'POST', body: JSON.stringify({ id, action, command }) });
    showFormMessage('#minecraft-message', result.message || 'Minecraft action completed.', false);
    if (result.servers?.servers) state.minecraftServers = result.servers.servers;
    else await refreshMinecraft();
    renderMinecraftServers();
  } catch (error) { showFormMessage('#minecraft-message', error.message, true); }
}

async function runDesktopAction(action, extra = {}, messageSelector = '#desktop-action-message') {
  try {
    const result = await api('/api/desktop/factory', { method: 'POST', body: JSON.stringify({ action, ...extra }) });
    showFormMessage(messageSelector, result.message || 'Desktop action completed.', false);
    await refreshDesktopData();
  } catch (error) {
    showFormMessage(messageSelector, error.message, true);
  }
}

async function handleJobAction(jobId, action) {
  const confirmation = action === 'trash' ? 'Reject this job? This may permanently delete its files depending on your desktop settings.' : action === 'keep' ? 'Approve and export this finished job?' : 'Resume this generation job?';
  if (!window.confirm(confirmation)) return;
  try {
    await api('/api/desktop/jobs/action', { method: 'POST', body: JSON.stringify({ jobId, action }) });
    showToast(`Job action '${action}' submitted.`, false);
    await refreshDesktopJobs();
  } catch (error) { showToast(error.message); }
}


function bindEvents() {
  window.addEventListener('pagehide', persistDeveloperDraftsBeforeClose);
  window.addEventListener('beforeunload', event => {
    if (!hasDirtyDeveloperTabs()) return;
    event.preventDefault();
    event.returnValue = '';
  });
  $('#menu-toggle').addEventListener('click', event => {
    const button = event.currentTarget;
    button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'));
  });
  bindPastebin();
  $('#global-search-input')?.addEventListener('input', () => {
    globalSearchSequence++;
    window.clearTimeout(globalSearchTimer);
    const query = $('#global-search-input').value;
    if (query.trim().length < 2) {
      $('#global-search-results')?.classList.add('hidden');
      if ($('#global-search-results')) $('#global-search-results').innerHTML = '';
      state.globalSearchResults = [];
      return;
    }
    globalSearchTimer = window.setTimeout(() => runWorkspaceSearch(query), 240);
  });
  $('#global-search-input')?.addEventListener('keydown', (event) => { if (event.key === 'Escape') $('#global-search-results')?.classList.add('hidden'); });
  document.addEventListener('click', (event) => { if (!event.target.closest('#global-search')) $('#global-search-results')?.classList.add('hidden'); });
  $('#notifications-mark-all')?.addEventListener('click', async () => {
    try { const result = await api('/api/notifications/read', { method: 'POST', body: JSON.stringify({ all: true }) }); state.notifications = result.notifications || []; renderNotifications(); showToast('All notifications marked as read.', false); }
    catch (error) { showToast(error.message); }
  });
  $('#notifications-clear-read')?.addEventListener('click', clearReadNotifications);
  $('#notifications-filter')?.addEventListener('change', event => { state.notificationFilter = event.target.value; renderNotifications(); });
  const profileToggle = $('#profile-toggle');
  const profileOptions = $('#profile-options');
  const showProfile = open => {
    profileOptions.hidden = !open;
    profileToggle.setAttribute('aria-expanded', String(open));
  };
  profileToggle.addEventListener('click', () => showProfile(profileOptions.hidden));
  document.addEventListener('click', event => {
    if (!event.target.closest('.profile-menu') || event.target.closest('#profile-options')) showProfile(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !profileOptions.hidden) { showProfile(false); profileToggle.focus(); }
  });
  $('#agent-chat-only').addEventListener('change', () => { state.highlightTask = ''; renderAgentTasks(); });
  $('#chat-tasks').addEventListener('click', () => {
    state.highlightTask = '';
    $('#agent-chat-only').checked = true;
    $('#agent-task-link').checked = true;
    setView('ai-tasks');
  });
  $('#event-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $('button[type="submit"]', form);
    button.disabled = true;
    try {
      const startsAt = new Date($('#event-time').value).getTime();
      await api('/api/community/events', { method: 'POST', body: JSON.stringify({
        name: $('#event-name').value, description: $('#event-description').value, startsAt
      }) });
      form.reset();
      if (state.communityLoading) await state.communityLoading.catch(() => {});
      await loadCommunityChat();
      showToast('Community event created.', false);
    } catch (error) { showToast(error.message); }
    finally { button.disabled = false; }
  });
  document.addEventListener('click', async event => {
    const inbox = event.target.closest('[data-open-inbox]');
    const task = event.target.closest('[data-open-task]');
    const draft = event.target.closest('[data-draft-event]');
    const minecraft = event.target.closest('[data-open-minecraft]');
    if (task) {
      state.highlightTask = task.dataset.openTask;
      $('#agent-chat-only').checked = false;
      setView('ai-tasks');
    }
    if (inbox) {
      state.communityActiveType = 'room';
      state.communityActiveUserId = '';
      if (inbox.dataset.openInbox === 'room') setView('community');
      else {
        const opening = openCommunityDm(inbox.dataset.openInbox);
        setView('community');
        await opening;
      }
    }
    if (minecraft) {
      state.focusMinecraft = minecraft.dataset.openMinecraft;
      setView('minecraft');
    }
    if (draft) {
      const item = state.communityEvents.find(entry => entry.id === draft.dataset.draftEvent);
      if (!item) return;
      const format = draft.closest('article').querySelector('select').value;
      draft.disabled = true;
      try {
        if (state.chatsLoading) await state.chatsLoading;
        const chat = await createChat();
        if (!chat) return;
        state.chatsLoaded = true;
        setView('ai');
        const prompt = $('#chat-prompt');
        prompt.value = `Draft a ${format} for our game night, “${item.name}”, on ${new Date(item.startsAt).toLocaleString()}. ${item.description}`.trim();
        prompt.dispatchEvent(new Event('input'));
        prompt.focus();
      } catch (error) { showToast(error.message); }
      finally { draft.disabled = false; }
    }
  });
  $('#minecraft-dashboard-refresh').addEventListener('click', loadConsumerMinecraft);
  minecraftTools.bind();
  $('#minecraft-hosts').addEventListener('click', async event => {
    const tools = event.target.closest('[data-minecraft-tools]');
    if (tools) {
      const row = tools.closest('[data-host-id][data-server-id]');
      minecraftTools.open(row.dataset.hostId, row.dataset.serverId);
      return;
    }
    const button = event.target.closest('[data-host-action]');
    if (!button || minecraftActionSubmitting) return;
    const row = button.closest('[data-host-id][data-server-id]');
    const action = button.dataset.hostAction;
    const backup = action === 'restore' ? $('[data-host-backup]', row)?.value : undefined;
    if (action === 'restore' && !window.confirm(`Restore this world from ${backup}? The host will back up the current world first.`)) return;
    minecraftActionSubmitting = true;
    button.disabled = true;
    try {
      const { command } = await api(`/api/minecraft/hosts/${encodeURIComponent(row.dataset.hostId)}/actions`, {
        method: 'POST', body: JSON.stringify({ action, server: row.dataset.serverId, backup })
      });
      if (minecraftHostRequest) await minecraftHostRequest.catch(() => {});
      const host = state.consumerMinecraftHosts.find(item => item.id === row.dataset.hostId);
      if (host) host.command = command;
      renderConsumerMinecraft();
      loadConsumerMinecraft();
    } catch (error) { showToast(error.message); }
    finally { minecraftActionSubmitting = false; if (button.isConnected) button.disabled = false; }
  });
  $('#developer-refresh')?.addEventListener('click', () => loadDeveloperFolder(state.developerPath).catch(error => showToast(error.message)));
  $('#developer-new-file')?.addEventListener('click', () => createDeveloperEntry('create-file').catch(error => showToast(error.message)));
  $('#developer-new-folder')?.addEventListener('click', () => createDeveloperEntry('create-folder').catch(error => showToast(error.message)));
  $('#developer-up')?.addEventListener('click', () => loadDeveloperFolder(state.developerPath.split('/').slice(0, -1).join('/')).catch(error => showToast(error.message)));
  $('#developer-quick-open-button')?.addEventListener('click', openDeveloperQuickOpen);
  $('#developer-file-filter')?.addEventListener('input', applyDeveloperFileFilter);
  $('#developer-quick-open-search')?.addEventListener('input', queueDeveloperQuickOpenSearch);
  $('#developer-quick-open-mode')?.addEventListener('change', queueDeveloperQuickOpenSearch);
  $('#developer-quick-open-search')?.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); $('.developer-quick-open-row:not(:disabled)')?.focus(); }
    else if (event.key === 'Enter') {
      event.preventDefault();
      const first = $('.developer-quick-open-row:not(:disabled)');
      if (first) first.click();
    }
  });
  $('#developer-quick-open-results')?.addEventListener('keydown', event => {
    if (event.key === 'ArrowUp' && event.target === $('.developer-quick-open-row:not(:disabled)')) { event.preventDefault(); $('#developer-quick-open-search')?.focus(); }
  });
  $('#developer-quick-open-results')?.addEventListener('click', event => {
    const button = event.target.closest('[data-quick-open-file]');
    if (!button) return;
    $('#developer-quick-open')?.close();
    openDeveloperFile(button.dataset.quickOpenFile || '', Number(button.dataset.quickOpenLine || 0)).catch(error => showToast(error.message));
  });
  $('#developer-save')?.addEventListener('click', () => saveDeveloperFile().catch(error => showToast(error.message)));
  $('#developer-save-all')?.addEventListener('click', () => saveAllDeveloperFiles().catch(error => showToast(error.message)));
  $('#developer-reload-file')?.addEventListener('click', () => reloadDeveloperFile().catch(error => showToast(error.message)));
  $('#developer-review-diff')?.addEventListener('click', reviewDeveloperDiff);
  $('#developer-close-diff')?.addEventListener('click', () => { state.developerDiffVisible = false; $('#developer-diff-panel')?.classList.add('hidden'); });
  $('#developer-file-list')?.addEventListener('click', event => {
    const rename = event.target.closest('[data-developer-rename]');
    if (rename) { renameDeveloperEntry(rename.dataset.developerRename || '').catch(error => showToast(error.message)); return; }
    const remove = event.target.closest('[data-developer-delete]');
    if (remove) { deleteDeveloperEntry(remove.dataset.developerDelete || '').catch(error => showToast(error.message)); return; }
    const button = event.target.closest('[data-developer-open]'); if (!button) return;
    const targetPath = button.dataset.developerOpen || '';
    if (button.dataset.developerDirectory === '1') loadDeveloperFolder(targetPath).catch(error => showToast(error.message));
    else openDeveloperFile(targetPath).catch(error => showToast(error.message));
  });
  $('#developer-editor-tabs')?.addEventListener('click', event => {
    const close = event.target.closest('[data-developer-close-tab]');
    if (close) { event.stopPropagation(); closeDeveloperTab(close.dataset.developerCloseTab || ''); return; }
    const activate = event.target.closest('[data-developer-activate-tab]');
    if (activate) activateDeveloperTab(activate.dataset.developerActivateTab || '');
  });
  $('#developer-editor-content')?.addEventListener('input', event => {
    state.developerContent = event.currentTarget.value;
    state.developerDirty = state.developerContent !== state.developerSavedContent;
    const activeTab = getActiveDeveloperTab();
    if (activeTab) { activeTab.content = state.developerContent; activeTab.dirty = state.developerDirty; queueDeveloperDraftWrite(activeTab); }
    renderDeveloperTabs();
    if ($('#developer-editor-state')) $('#developer-editor-state').textContent = state.developerDirty ? 'UNSAVED CHANGES' : 'SAVED';
    if ($('#developer-save')) $('#developer-save').disabled = !state.developerDirty;
    const dirtyCount = state.developerTabs.filter(tab => tab.dirty).length;
    if ($('#developer-save-all')) {
      $('#developer-save-all').disabled = dirtyCount === 0 || state.developerSaveAllInFlight;
      $('#developer-save-all').textContent = state.developerSaveAllInFlight ? 'Saving all…' : (dirtyCount ? `Save all (${dirtyCount})` : 'Save all');
    }
    if ($('#developer-review-diff')) $('#developer-review-diff').disabled = !state.developerDirty;
    if (state.developerDiffVisible) reviewDeveloperDiff();
  });
  document.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || state.view !== 'developer') return;
    if (event.key.toLowerCase() === 'p') { event.preventDefault(); openDeveloperQuickOpen(); }
    else if (event.key.toLowerCase() === 's' && event.shiftKey) { event.preventDefault(); saveAllDeveloperFiles().catch(error => showToast(error.message)); }
    else if (event.key.toLowerCase() === 's') { event.preventDefault(); saveDeveloperFile().catch(error => showToast(error.message)); }
  });
  $$('[data-dev-diagnostic]').forEach(button => button.addEventListener('click', () => runDeveloperDiagnostic(button.dataset.devDiagnostic)));
  $('#developer-audit-refresh')?.addEventListener('click', () => refreshProjectAudit().catch(error => showToast(error.message)));
  $('#developer-sync-issues-refresh')?.addEventListener('click', () => refreshProjectSyncIssues().catch(error => showToast(error.message)));
  $('#developer-backups-refresh')?.addEventListener('click', () => refreshProjectBackups().catch(error => showToast(error.message)));
  $('#developer-backups-list')?.addEventListener('click', event => handleProjectBackupActionClick(event).catch(error => showToast(error.message)));
  $('#backup-retention-preview')?.addEventListener('click', () => previewProjectBackupRetention().catch(error => showToast(error.message)));
  $('#backup-retention-apply')?.addEventListener('click', () => applyProjectBackupRetention().catch(error => showToast(error.message)));
  $('#developer-sync-issues-status')?.addEventListener('change', () => refreshProjectSyncIssues().catch(error => showToast(error.message)));
  $('#developer-sync-issues-list')?.addEventListener('click', (event) => handleProjectSyncIssueClick(event).catch(error => showToast(error.message)));
  $('#model-profile-save')?.addEventListener('click', saveModelProfiles);
  $('#developer-audit-action')?.addEventListener('change', () => refreshProjectAudit().catch(error => showToast(error.message)));
  $('#developer-audit-search')?.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); refreshProjectAudit().catch(error => showToast(error.message)); } });
  $('#developer-audit-export')?.addEventListener('click', () => exportProjectAuditCsv());
  $('#analytics-refresh')?.addEventListener('click', refreshAnalytics);
  $('#analytics-period')?.addEventListener('change', refreshAnalytics);
  $('#analytics-export')?.addEventListener('click', exportAnalyticsCsv);
  $('#refresh-system-control')?.addEventListener('click', async () => { try { state.platform = await api('/api/platform/status'); await refreshDesktopData(); } catch (error) { renderSystemControlCenter(error.message); } });
  $('#hardware-history-refresh')?.addEventListener('click', () => refreshHardwareHistory().catch(error => showToast(error.message)));
  $('#hardware-history-hours')?.addEventListener('change', () => refreshHardwareHistory().catch(error => showToast(error.message)));
  $('#hardware-alert-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = $('button[type="submit"]', form);
    if (submit) submit.disabled = true;
    try {
      const thresholds = Object.fromEntries($$('[data-hardware-threshold]', form).map(input => [input.dataset.hardwareThreshold, input.value.trim() || null]));
      const result = await api('/api/desktop/hardware-alerts', { method: 'POST', body: JSON.stringify({ thresholds }) });
      state.hardwareHistory = { ...(state.hardwareHistory || {}), alerts: result.alerts };
      renderHardwareAlerts(result.alerts);
      showToast('Hardware alert thresholds saved.', false);
    } catch (error) { showToast(error.message); }
    finally { if (submit) submit.disabled = false; }
  });
  $$('[data-system-action]').forEach((button) => button.addEventListener('click', () => runDesktopAction(button.dataset.systemAction, {}, '#system-control-message')));
  $('#system-game-mode-toggle')?.addEventListener('click', () => { if (state.desktopStatus) runDesktopAction('game-mode', { enabled: !state.desktopStatus.gameMode }, '#system-control-message'); });
  $('#devices-refresh')?.addEventListener('click', refreshDevices);
  $('#revoke-other-devices')?.addEventListener('click', revokeOtherDevices);
  $$('[data-open-view]').forEach((button) => button.addEventListener('click', () => setView(button.dataset.openView)));
  document.addEventListener('click', (event) => {
    const card = event.target.closest('[data-select-guild]');
    if (!card || !state.ownerVerified) return;
    const guildId = card.dataset.selectGuild;
    if (!state.guilds.some(guild => guild.id === guildId && guild.moderationReady)) return;
    const loading = loadGuild(guildId);
    setView('moderation', { skipGuildLoad: true });
    void loading;
  });
  $('#guild-picker-button').addEventListener('click', () => {
    const menu = $('#guild-picker-menu');
    const open = menu.classList.contains('hidden');
    menu.classList.toggle('hidden', !open);
    $('#guild-picker-button').setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', (event) => {
    if (event.target.closest('#guild-picker')) return;
    $('#guild-picker-menu').classList.add('hidden');
    $('#guild-picker-button').setAttribute('aria-expanded', 'false');
  });
  $('#mod-action').addEventListener('change', (event) => $('#duration-field').classList.toggle('hidden', event.target.value !== 'timeout'));
  $('#load-warnings').addEventListener('click', loadWarnings);
  $('#warning-lookup-id').addEventListener('keydown', (event) => { if (event.key === 'Enter') loadWarnings(); });

  $('#moderation-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!state.selectedGuildId) return showFormMessage('#moderation-message', 'Choose a server first.', true);
    const action = $('#mod-action').value;
    const targetUserId = $('#target-id').value.trim();
    const reason = $('#mod-reason').value.trim();
    if (['ban', 'kick'].includes(action) && !window.confirm(`Are you sure you want to ${action} this member?`)) return;
    const button = $('#moderation-submit');
    button.disabled = true;
    button.textContent = 'Submitting…';
    try {
      const result = await api(`/api/guilds/${state.selectedGuildId}/moderation`, {
        method: 'POST',
        body: JSON.stringify({ action, targetUserId, reason, durationMinutes: Number($('#duration-minutes').value) }),
      });
      showFormMessage('#moderation-message', result.message, false);
      $('#warning-lookup-id').value = targetUserId;
      if (action === 'warn') loadWarnings();
    } catch (error) {
      showFormMessage('#moderation-message', error.message, true);
    } finally {
      button.disabled = false;
      button.innerHTML = 'Submit action <span>→</span>';
    }
  });

  $('#save-settings').addEventListener('click', async () => {
    if (!state.selectedGuildId || !state.guildData) return;
    const button = $('#save-settings');
    button.disabled = true;
    button.textContent = 'Saving…';
    const payload = {
      modRoleIds: selectedRoleIds('mod-role-options'),
      adminRoleIds: selectedRoleIds('admin-role-options'),
      modLogChannelId: $('#mod-log-channel').value || null,
      economyEnabled: $('#economy-enabled').checked,
    };
    try {
      const result = await api(`/api/guilds/${state.selectedGuildId}/settings`, { method: 'PATCH', body: JSON.stringify(payload) });
      state.guildData.config = result.config;
      showFormMessage('#settings-message', 'Server settings saved.', false);
    } catch (error) {
      showFormMessage('#settings-message', error.message, true);
    } finally {
      button.disabled = false;
      button.innerHTML = 'Save server settings <span>→</span>';
    }
  });

  $('#task-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const title = $('#task-title').value.trim();
    if (!title) return;
    const now = Date.now();
    mutateWorkspace((workspace) => workspace.tasks.unshift({ id: newLocalId(), title, description: $('#task-description').value.trim(), done: false, createdAt: now }));
    $('#task-form').reset();
  });
  $('#project-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const title = $('#project-title').value.trim();
    if (!title) return;
    const now = Date.now();
    mutateWorkspace((workspace) => workspace.projects.unshift({ id: newLocalId(), title, description: $('#project-description').value.trim(), status: 'active', createdAt: now }));
    $('#project-form').reset();
  });
  $('#note-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const title = $('#note-title').value.trim();
    if (!title) return;
    const now = Date.now();
    mutateWorkspace((workspace) => workspace.notes.unshift({ id: newLocalId(), title, body: $('#note-body').value.trim(), createdAt: now }));
    $('#note-form').reset();
  });
  $('#automation-trigger')?.addEventListener('change', () => {
    const enableLabel = $('.automation-enable-label');
    const trigger = $('#automation-trigger').value;
    if (enableLabel) enableLabel.classList.toggle('hidden', trigger === 'manual');
    const copy = $('#automation-enable-copy');
    if (copy) copy.textContent = trigger === 'task-due' ? 'Enable when a task becomes due' : trigger === 'job-failed' ? 'Enable when a background task fails' : 'Enable when a hardware alert fires';
  });
  $('#automation-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const title = $('#automation-name').value.trim();
    if (!title) return;
    const now = Date.now();
    const trigger = $('#automation-trigger').value;
    const enabled = trigger !== 'manual' && Boolean($('#automation-enabled')?.checked);
    const description = $('#automation-description').value.trim();
    const action = $('#automation-action').value;
    const form = $('#automation-form');
    const editingId = form.dataset.editingId;
    const submit = $('#automation-submit');
    submit.disabled = true;
    let saved = false;
    if (editingId) {
      saved = await mutateWorkspace((workspace) => {
        const workflow = workspace.automations.find((item) => item.id === editingId);
        if (!workflow) return;
        workflow.versions = [...(workflow.versions || []), workflowConfigurationSnapshot(workflow, now)].slice(-20);
        Object.assign(workflow, { title, description, trigger, action, enabled, status: enabled ? 'ready' : 'draft', updatedAt: now });
      });
    } else {
      saved = await mutateWorkspace((workspace) => workspace.automations.unshift({ id: newLocalId(), title, description, trigger, action, enabled, status: enabled ? 'ready' : 'draft', createdAt: now, runCount: 0, triggeredTaskIds: [], triggeredEventIds: [], versions: [] }));
    }
    if (saved) resetWorkflowEditor();
    submit.disabled = false;
  });
  $('#automation-cancel-edit')?.addEventListener('click', resetWorkflowEditor);

  $('#notification-preferences-save')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const preferences = Object.fromEntries($$('[data-notification-preference]').map((input) => [input.dataset.notificationPreference, input.checked]));
    button.disabled = true;
    const saved = await mutateWorkspace((workspace) => { workspace.notificationPreferences = { ...workspace.notificationPreferences, ...preferences }; });
    const status = $('#notification-preferences-status');
    if (status) status.textContent = saved ? 'Delivery preferences saved to your account.' : 'Save failed. Your previous preferences are still active.';
    button.disabled = false;
  });
  $$('[data-notification-preference]').forEach((input) => input.addEventListener('change', () => {
    const status = $('#notification-preferences-status');
    if (status) status.textContent = 'Unsaved changes';
  }));

  $('#agent-task-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const prompt = $('#agent-task-prompt').value.trim();
    if (!prompt) return;
    const button = $('#agent-task-submit');
    button.disabled = true; button.textContent = 'Queueing…';
    try {
      const chatId = $('#agent-task-link').checked ? state.activeChat?.id : '';
      await api('/api/agent/tasks', { method: 'POST', body: JSON.stringify({ title: $('#agent-task-title').value.trim(), prompt, mode: $('#agent-task-mode').value, chatId }) });
      $('#agent-task-form').reset();
      await Promise.allSettled([loadAgentTasks(), loadNotifications()]);
      showToast('Background task queued. It will continue on the host while you use other pages.', false);
    } catch (error) { showToast(error.message); }
    finally { button.disabled = false; button.textContent = 'Queue task →'; }
  });

  $('#workspace-file-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = $('#workspace-file-input');
    const file = input.files?.[0];
    if (!file) return;
    const button = $('#workspace-file-submit');
    button.disabled = true; button.textContent = 'Uploading…';
    showFormMessage('#workspace-file-message', 'Uploading your file securely…', false);
    try {
      await uploadWorkspaceFile(file);
      input.value = '';
      showFormMessage('#workspace-file-message', 'File uploaded and synchronized.', false);
    } catch (error) { showFormMessage('#workspace-file-message', error.message, true); }
    finally { button.disabled = false; button.textContent = 'Upload file'; }
  });

  $('#chat-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    await requestChatSend();
  });
  $('#community-chat-form')?.addEventListener('submit', sendCommunityMessage);
  $('#community-refresh')?.addEventListener('click', () => loadCommunityChat().catch(() => {}));
  $('#community-member-search')?.addEventListener('input', renderCommunityChat);
  $('#community-chat-input')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); $('#community-chat-form')?.requestSubmit(); }
  });
  $('#community-chat-input')?.addEventListener('input', () => {
    const input = $('#community-chat-input'); input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 150)}px`;
  });
  $('[data-community-room]')?.addEventListener('click', () => {
    state.communityActiveType = 'room'; state.communityActiveUserId = ''; state.communityActiveUser = null; state.communityMessages = [];
    renderCommunityChat();
    loadCommunityChat().catch(() => {});
  });
  document.addEventListener('click', (event) => {
    const contact = event.target.closest('[data-community-dm]');
    if (contact) openCommunityDm(contact.dataset.communityDm);
  });
  $('#new-chat').addEventListener('click', createChat);
  $('#save-chat').addEventListener('click', async event => {
    const chat = state.activeChat;
    if (!chat) return;
    const button = event.currentTarget;
    button.disabled = true;
    try { await setChatFavorite(chat.id, !chat.favorite); }
    catch (error) { showToast(error.message); }
    finally { button.disabled = !state.activeChat; }
  });
  $('#chat-plus-button').addEventListener('click', () => $('#chat-file-input').click());
  $('#chat-file-input').addEventListener('change', (event) => uploadChatFiles(event.target.files));
  $('#chat-filter').addEventListener('input', renderChatApp);
  $('#chat-export').addEventListener('click', async () => {
    const button = $('#chat-export'); button.disabled = true;
    try { await downloadChatExport(); } catch (error) { showToast(error.message); }
    finally { button.disabled = false; }
  });
  $('#chat-prompt').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); $('#chat-form').requestSubmit(); }
  });
  $('#chat-prompt').addEventListener('input', () => {
    const input = $('#chat-prompt'); input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
  });
  $$('[data-chat-mode]').forEach((button) => button.addEventListener('click', () => { state.chatMode = button.dataset.chatMode; renderChatApp(); }));
  $('#chat-project-context')?.addEventListener('change', async (event) => {
    if (!state.activeChat) return;
    const select = event.currentTarget; select.disabled = true;
    try { const result = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}`, { method: 'PATCH', body: JSON.stringify({ projectId: select.value }) }); state.activeChat = result.chat; updateChatSummary(state.activeChat); renderChatApp(); showToast(select.value ? 'Project memory linked to this chat.' : 'Project context removed from this chat.', false); }
    catch (error) { showToast(error.message); renderChatApp(); }
  });
  const chatDropZone = $('#chat-main');
  chatDropZone.addEventListener('dragover', (event) => { event.preventDefault(); chatDropZone.classList.add('is-dragging'); });
  chatDropZone.addEventListener('dragleave', (event) => { if (!chatDropZone.contains(event.relatedTarget)) chatDropZone.classList.remove('is-dragging'); });
  chatDropZone.addEventListener('drop', (event) => { event.preventDefault(); chatDropZone.classList.remove('is-dragging'); uploadChatFiles(event.dataTransfer?.files); });

  $('#refresh-desktop').addEventListener('click', async () => {
    try { state.platform = await api('/api/platform/status'); await refreshDesktopData(); renderDesktopStatus(); }
    catch (error) { showFormMessage('#desktop-action-message', error.message, true); }
  });
  $('#owner-workspaces-refresh').addEventListener('click', loadOwnerWorkspaces);
  $('#refresh-jobs').addEventListener('click', refreshDesktopJobs);
  $('#refresh-minecraft').addEventListener('click', refreshMinecraft);
  $('#mc-version').addEventListener('change', (event) => loadMinecraftLoaders(event.target.value));
  $('#minecraft-create-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const [loader, loaderVersion = ''] = $('#mc-loader').value.split('|');
    const button = $('#mc-create-button');
    button.disabled = true;
    button.textContent = 'Creating…';
    try {
      const result = await api('/api/desktop/minecraft/create', { method: 'POST', body: JSON.stringify({ name: $('#mc-name').value.trim(), version: $('#mc-version').value, loader, loaderVersion, ramMb: Number($('#mc-ram').value) }) });
      showFormMessage('#minecraft-message', result.message || 'Minecraft server created.', false);
      $('#mc-name').value = '';
      await refreshMinecraft();
    } catch (error) { showFormMessage('#minecraft-message', error.message, true); }
    finally { button.disabled = false; button.textContent = 'Create server →'; }
  });
  document.addEventListener('submit', async (event) => {
    const form = event.target.closest('[data-mc-console]');
    if (!form) return;
    event.preventDefault();
    const id = form.dataset.mcConsole;
    const command = new FormData(form).get('command')?.toString() || '';
    await runMinecraftAction(id, 'command', command);
    form.reset();
  });
  document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-mc-action]');
    if (button) await runMinecraftAction(button.dataset.mcId, button.dataset.mcAction);
  });
  $$('[data-factory-action]').forEach((button) => button.addEventListener('click', () => runDesktopAction(button.dataset.factoryAction)));
  $('#game-mode-toggle').addEventListener('click', () => {
    if (!state.desktopStatus) return;
    runDesktopAction('game-mode', { enabled: !state.desktopStatus.gameMode });
  });
  $('#settings-logout').addEventListener('click', () => $('#logout-button').click());

  document.addEventListener('click', async (event) => {
    const ownerViewButton = event.target.closest('[data-owner-view]');
    if (ownerViewButton) { try { await viewOwnerWorkspace(ownerViewButton.dataset.ownerView, ownerViewButton.dataset.ownerChat); } catch (error) { showToast(error.message); } return; }
    const ownerExportButton = event.target.closest('[data-owner-export]');
    if (ownerExportButton) { try { await downloadOwnerWorkspace(ownerExportButton.dataset.ownerExport, ownerExportButton.dataset.ownerChat); } catch (error) { showToast(error.message); } return; }
    const ownerDeleteButton = event.target.closest('[data-owner-delete]');
    if (ownerDeleteButton) {
      if (!window.confirm(`Permanently delete this chat workspace for Discord user ${ownerDeleteButton.dataset.ownerDelete}? This cannot be undone.`)) return;
      try { await api(`/api/owner/workspaces/${encodeURIComponent(ownerDeleteButton.dataset.ownerDelete)}/${encodeURIComponent(ownerDeleteButton.dataset.ownerChat)}`, { method: 'DELETE' }); state.ownerWorkspaceDetail = null; $('#owner-workspace-detail').classList.add('hidden'); await loadOwnerWorkspaces(); showToast('Workspace deleted.', false); }
      catch (error) { showToast(error.message); }
      return;
    }
    if (event.target.closest('[data-owner-close-detail]')) { state.ownerWorkspaceDetail = null; $('#owner-workspace-detail').classList.add('hidden'); return; }
    const openChatButton = event.target.closest('[data-open-chat]');
    if (openChatButton) {
      try {
        if (state.chatsLoading) await state.chatsLoading;
        await openChat(openChatButton.dataset.openChat, true);
        state.chatsLoaded = true;
        setView('ai');
      } catch (error) { showToast(error.message); }
      return;
    }
    const deleteChatButton = event.target.closest('[data-delete-chat]');
    if (deleteChatButton) {
      if (!window.confirm('Delete this chat and all files in its private workspace? This cannot be undone.')) return;
      try {
        await api(`/api/chats/${encodeURIComponent(deleteChatButton.dataset.deleteChat)}`, { method: 'DELETE' });
        state.chats = state.chats.filter((item) => item.id !== deleteChatButton.dataset.deleteChat);
        if (state.activeChat?.id === deleteChatButton.dataset.deleteChat) state.activeChat = null;
        if (!state.chats.length) await createChat();
        else if (!state.activeChat) await openChat(state.chats[0].id);
        renderChatApp();
      } catch (error) { showToast(error.message); }
      return;
    }
    const useContext = event.target.closest('[data-use-chat-context]');
    if (useContext) {
      useContext.disabled = true;
      try { await resolveChatContext(useContext.dataset.useChatContext); }
      catch (error) { showToast(error.message); }
      return;
    }
    if (event.target.closest('[data-skip-chat-context]')) {
      const pending = state.chatPendingSend;
      state.chatPendingSend = null;
      $('#chat-reference-choice').classList.add('hidden');
      if (pending) await submitChatMessage(pending.content, pending.mode, pending.fileIds);
      return;
    }
    const downloadChatFileButton = event.target.closest('[data-download-chat-file]');
    if (downloadChatFileButton) { try { await downloadChatFile(downloadChatFileButton.dataset.downloadChatFile); } catch (error) { showToast(error.message); } return; }
    const deleteChatFileButton = event.target.closest('[data-delete-chat-file]');
    if (deleteChatFileButton) {
      if (!window.confirm('Delete this file from this chat workspace?')) return;
      try {
        const result = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}/files/${encodeURIComponent(deleteChatFileButton.dataset.deleteChatFile)}`, { method: 'DELETE' });
        state.activeChat = result.chat;
        state.pendingChatFileIds = state.pendingChatFileIds.filter((id) => id !== deleteChatFileButton.dataset.deleteChatFile);
        updateChatSummary(state.activeChat); renderChatApp();
      } catch (error) { showToast(error.message); }
      return;
    }
    const memoryHistoryButton = event.target.closest('[data-project-memory-history]');
    if (memoryHistoryButton) { await loadProjectMemoryHistory(memoryHistoryButton.dataset.projectMemoryHistory); return; }
    const restoreMemoryButton = event.target.closest('[data-restore-project-memory]');
    if (restoreMemoryButton) { await restoreProjectMemory(restoreMemoryButton.dataset.restoreProjectMemory, restoreMemoryButton.dataset.memoryVersion, restoreMemoryButton); return; }
    const workflowHistoryButton = event.target.closest('[data-workflow-history]');
    if (workflowHistoryButton) { await loadWorkflowRunHistory(workflowHistoryButton.dataset.workflowHistory); return; }
    const editWorkflowButton = event.target.closest('[data-edit-workflow]');
    if (editWorkflowButton) { editWorkflow(editWorkflowButton.dataset.editWorkflow); return; }
    const restoreWorkflowButton = event.target.closest('[data-restore-workflow-version]');
    if (restoreWorkflowButton) { restoreWorkflowVersion(restoreWorkflowButton.dataset.restoreWorkflowVersion, restoreWorkflowButton.dataset.versionId); return; }
    const saveProjectMemoryButton = event.target.closest('[data-save-project-memory]');
    if (saveProjectMemoryButton) {
      const projectId = saveProjectMemoryButton.dataset.saveProjectMemory;
      const editor = saveProjectMemoryButton.closest('.project-memory-editor');
      const memory = editor?.querySelector('textarea[data-project-memory]')?.value || '';
      saveProjectMemoryButton.disabled = true;
      await mutateWorkspace((workspace) => { const project = workspace.projects.find((item) => item.id === projectId); if (project) project.memory = memory; });
      return;
    }
    const removePending = event.target.closest('[data-remove-pending-file]');
    if (removePending) { state.pendingChatFileIds = state.pendingChatFileIds.filter((id) => id !== removePending.dataset.removePendingFile); renderChatApp(); return; }
    const removeReference = event.target.closest('[data-remove-chat-reference]');
    if (removeReference) {
      try { const result = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}/references/${encodeURIComponent(removeReference.dataset.removeChatReference)}`, { method: 'DELETE' }); state.activeChat = result.chat; renderChatApp(); }
      catch (error) { showToast(error.message); }
      return;
    }
    const suggestion = event.target.closest('[data-chat-suggestion]');
    if (suggestion) { $('#chat-prompt').value = suggestion.dataset.chatSuggestion; $('#chat-prompt').focus(); return; }
    const toggleTask = event.target.closest('[data-toggle-task]');
    if (toggleTask) {
      const task = state.workspace.tasks.find((item) => item.id === toggleTask.dataset.toggleTask);
      if (task) mutateWorkspace((workspace) => { const found = workspace.tasks.find((item) => item.id === task.id); if (found) found.done = !found.done; });
      return;
    }
    const deleteMap = [
      ['[data-delete-task]', 'tasks'], ['[data-delete-project]', 'projects'],
      ['[data-delete-note]', 'notes'], ['[data-delete-automation]', 'automations'],
    ];
    for (const [selector, key] of deleteMap) {
      const button = event.target.closest(selector);
      if (button) {
        const keyName = selector.match(/data-delete-([a-z]+)/)[1];
        const id = button.getAttribute(`data-delete-${keyName}`);
        mutateWorkspace((workspace) => { workspace[key] = workspace[key].filter((item) => item.id !== id); });
        return;
      }
    }
    const downloadButton = event.target.closest('[data-download-file]');
    if (downloadButton) {
      downloadButton.disabled = true;
      try { await downloadWorkspaceFile(downloadButton.dataset.downloadFile); }
      catch (error) { showToast(error.message); }
      finally { downloadButton.disabled = false; }
      return;
    }
    const deleteFileButton = event.target.closest('[data-delete-file]');
    if (deleteFileButton) {
      if (!window.confirm('Delete this file from your AccidentallySmart workspace?')) return;
      deleteFileButton.disabled = true;
      try {
        const result = await api(`/api/workspace/files/${encodeURIComponent(deleteFileButton.dataset.deleteFile)}`, { method: 'DELETE' });
        state.workspace = result.workspace || state.workspace;
        renderWorkspace();
        showToast('File deleted.', false);
      } catch (error) { showToast(error.message); deleteFileButton.disabled = false; }
      return;
    }
    const jobButton = event.target.closest('[data-job-action]');
    if (jobButton) { await handleJobAction(jobButton.dataset.jobId, jobButton.dataset.jobAction); return; }
  });

  document.addEventListener('click', async (event) => {
    const runWorkflowButton = event.target.closest('[data-run-workflow]');
    if (runWorkflowButton) {
      runWorkflowButton.disabled = true;
      try {
        const result = await api(`/api/workflows/${encodeURIComponent(runWorkflowButton.dataset.runWorkflow)}/run`, { method: 'POST', body: JSON.stringify({}) });
        if (result.workspace) { state.workspace = result.workspace; renderWorkspace(); }
        await Promise.allSettled([loadAgentTasks(), loadNotifications()]);
        showToast(result.message || 'Workflow executed.', false);
      } catch (error) { showToast(error.message); }
      finally { runWorkflowButton.disabled = false; }
      return;
    }
    const cancelTaskButton = event.target.closest('[data-cancel-agent-task]');
    if (cancelTaskButton) {
      cancelTaskButton.disabled = true;
      try { await api(`/api/agent/tasks/${encodeURIComponent(cancelTaskButton.dataset.cancelAgentTask)}/cancel`, { method: 'POST', body: JSON.stringify({}) }); await loadAgentTasks(); showToast('Cancellation requested.', false); }
      catch (error) { showToast(error.message); }
      finally { cancelTaskButton.disabled = false; }
      return;
    }

    const retryTaskButton = event.target.closest('[data-retry-agent-task]');
    if (retryTaskButton) {
      retryTaskButton.disabled = true;
      try { await api(`/api/agent/tasks/${encodeURIComponent(retryTaskButton.dataset.retryAgentTask)}/retry`, { method: 'POST', body: JSON.stringify({}) }); await loadAgentTasks(); await loadNotifications(); showToast('A retry has been queued.', false); }
      catch (error) { showToast(error.message); }
      finally { retryTaskButton.disabled = false; }
      return;
    }
    const favoriteButton = event.target.closest('[data-favorite-kind][data-favorite-id]');
    if (favoriteButton) {
      const key = favoriteButton.dataset.favoriteKind;
      const id = favoriteButton.dataset.favoriteId;
      if (key === 'chats') {
        try { await setChatFavorite(id, false); }
        catch (error) { showToast(error.message); }
        return;
      }
      if (!['tasks', 'projects', 'notes', 'automations'].includes(key)) return;
      mutateWorkspace((workspace) => { const item = workspace[key].find((entry) => entry.id === id); if (item) item.favorite = !item.favorite; });
      return;
    }
    const toggleWorkflowButton = event.target.closest('[data-toggle-workflow]');
    if (toggleWorkflowButton) {
      const id = toggleWorkflowButton.dataset.toggleWorkflow;
      mutateWorkspace((workspace) => {
        const workflow = workspace.automations.find((item) => item.id === id && item.trigger !== 'manual');
        if (workflow) { workflow.versions = [...(workflow.versions || []), workflowConfigurationSnapshot(workflow)].slice(-20); workflow.enabled = !workflow.enabled; workflow.status = workflow.enabled ? 'ready' : 'draft'; }
      });
      return;
    }
    const readNotificationButton = event.target.closest('[data-read-notification]');
    if (readNotificationButton) {
      readNotificationButton.disabled = true;
      try { const result = await api('/api/notifications/read', { method: 'POST', body: JSON.stringify({ id: readNotificationButton.dataset.readNotification }) }); state.notifications = result.notifications || []; renderNotifications(); }
      catch (error) { showToast(error.message); }
      finally { readNotificationButton.disabled = false; }
      return;
    }
    const deleteNotificationButton = event.target.closest('[data-delete-notification]');
    if (deleteNotificationButton) {
      deleteNotificationButton.disabled = true;
      await deleteNotification(deleteNotificationButton.dataset.deleteNotification);
      return;
    }
    const searchResultButton = event.target.closest('[data-search-result]');
    if (searchResultButton) {
      const item = state.globalSearchResults[Number(searchResultButton.dataset.searchResult)];
      $('#global-search-results')?.classList.add('hidden');
      if (!item) return;
      setView(item.targetView || 'projects');
      if (item.chatId) await openChat(item.chatId).catch((error) => showToast(error.message));
      return;
    }
    const openFavoriteButton = event.target.closest('[data-open-favorite]');
    if (openFavoriteButton) { setView(openFavoriteButton.dataset.openFavorite || 'projects'); return; }
  });

  document.addEventListener('click', async (event) => {
    const renameButton = event.target.closest('[data-rename-device]');
    if (renameButton) {
      renameButton.disabled = true;
      await renameDeviceSession(renameButton.dataset.renameDevice);
      renameButton.disabled = false;
      return;
    }
    const revokeButton = event.target.closest('[data-revoke-device]');
    if (revokeButton) {
      revokeButton.disabled = true;
      await revokeDeviceSession(revokeButton.dataset.revokeDevice);
      revokeButton.disabled = false;
    }
  });

  $('#logout-button').addEventListener('click', async () => {
    if (state.developerTabs.some(tab => tab.saving)) { showToast('Wait for the current host file save to finish before signing out.'); return; }
    if (hasDirtyDeveloperTabs() && !window.confirm('You have unsaved project files. Sign out and discard those unsaved editor buffers?')) return;
    const userId = String(state.me?.user?.id || '');
    if (userId) {
      cancelDeveloperDraftWrites(userId);
      try { await removeAllDeveloperDrafts(userId); }
      catch (error) { showToast(`The browser could not clear local recovery drafts: ${error.message}`); }
    }
    clearDeveloperBuffers();
    try { await api('/auth/logout', { method: 'POST', body: JSON.stringify({}) }); }
    catch { /* clear the browser token locally even if the backend is offline */ }
    setApiToken('');
    localStorage.removeItem(ME_CACHE_KEY);
    localStorage.removeItem('ass_last_view');
    showSignIn();
    window.location.replace(FRONTEND_ORIGIN + '/');
  });
}

function cacheMe(data) {
  try { localStorage.setItem(ME_CACHE_KEY, JSON.stringify({ token: getApiToken(), data, savedAt: Date.now() })); } catch { /* Cache is optional. */ }
}

function restoreCachedMe() {
  try {
    const cached = JSON.parse(localStorage.getItem(ME_CACHE_KEY) || 'null');
    if (cached && cached.token && cached.token === getApiToken() && cached.data?.user?.id) return cached.data;
  } catch { /* Ignore damaged cache. */ }
  return null;
}

function setConnectionState(online, label) {
  const element = $('#connection-state');
  if (!element) return;
  state.backendOnline = online;
  element.classList.toggle('offline', !online);
  element.innerHTML = `<i></i> ${escapeHtml(label || (online ? 'CONNECTED' : 'OFFLINE'))}`;
  const sync = $('#sync-state');
  if (sync) {
    sync.textContent = online ? 'SYNCED' : 'OFFLINE CACHE';
    sync.classList.toggle('offline', !online);
  }
  renderHomeStatus();
  renderHome();
}

function renderHomeStatus() {
  const status = $('#home-status');
  const backend = state.backendOnline === undefined ? 'checking' : state.backendOnline ? 'online' : 'offline';
  const ai = !state.backendOnline ? 'unreachable' : state.chatModels ? state.chatModels.runtimeOnline ? 'online' : 'offline' : 'checking';
  status.textContent = `Backend ${backend} · AI host ${ai}`;
}

function loadMeIntoDashboard(data, offline = false) {
  state.me = data;
  // Cached profiles are for offline use only. Only a live /api/me can grant owner navigation.
  state.ownerVerified = !offline && Boolean(data.user?.id) && data.isDesktopOwner === true;
  if (!state.ownerVerified) {
    state.platform = null;
    clearDeveloperBuffers();
  }
  renderNavigation();
  state.guilds = data.guilds || [];
  renderProfile();
  renderGuildCards();
  $('#sign-in').classList.add('hidden');
  $('#dashboard').classList.remove('hidden');
  setConnectionState(!offline, offline ? 'BACKEND OFFLINE' : 'API CONNECTED');
  setView(location.hash==='#domains' ? 'domains' : location.hash==='#plugins' ? 'plugins' : /^#paste=[a-f0-9]{64}$/.test(location.hash) ? 'pastebin' : state.ownerVerified ? 'overview' : 'ai');
  $('#settings-account').innerHTML = `
    <div class="detail-row"><span>Sign-in methods</span><a href="/account/">Manage connected accounts ↗</a></div>
    <div class="detail-row"><span>Account</span><b>${escapeHtml(data.user.global_name || data.user.username || 'Discord user')}</b></div>
    <div class="detail-row"><span>User ID</span><b>${escapeHtml(data.user.id)}</b></div>
    <div class="detail-row"><span>Session expires</span><b>${data.sessionExpiresAt ? escapeHtml(new Date(data.sessionExpiresAt).toLocaleString()) : 'Managed by server'}</b></div>
    <div class="detail-row"><span>Browser login</span><b>Persistent until sign-out / expiry</b></div>`;
}

async function loadWorkspace() {
  const result = await api('/api/workspace');
  state.workspace = result.workspace || state.workspace;
  state.notifications = state.workspace.notifications || [];
  renderWorkspace();
  await Promise.allSettled([loadAgentTasks(), loadNotifications()]);
}

async function refreshWorkspaceFromServer() {
  if (!getApiToken() || document.hidden || workspaceSyncBusy) return;
  workspaceSyncBusy = true;
  try {
    const result = await api('/api/workspace');
    const incoming = result.workspace;
    if (incoming && Number(incoming.revision || 0) > Number(state.workspace?.revision || 0)) {
      const activeId = state.activeChatId;
      state.workspace = incoming;
      state.activeChatId = activeId;
      renderWorkspace();
      showToast('Your workspace was updated from another device.', false);
    }
    const wasOffline = state.backendOnline === false;
    setConnectionState(true, 'API CONNECTED');
    if (wasOffline) {
      const profile = await api('/api/me');
      cacheMe(profile);
      if ((profile.isDesktopOwner === true) !== state.ownerVerified) loadMeIntoDashboard(profile);
      refreshPlatformStatus();
      if (state.view === 'overview') refreshHome();
    }
  } catch (error) {
    if (error.networkError || error.status >= 500) setConnectionState(false, 'BACKEND OFFLINE');
  } finally { workspaceSyncBusy = false; }
}

function startWorkspaceSync() {
  if (workspaceSyncTimer) return;
  workspaceSyncTimer = window.setInterval(refreshWorkspaceFromServer, 20000);
  if (!backgroundRefreshTimer) backgroundRefreshTimer = window.setInterval(() => {
    if (document.hidden || !getApiToken()) return;
    loadAgentTasks().catch(() => {});
    loadNotifications().catch(() => {});
    if (Date.now() - state.communityPollAt >= (state.view === 'community' ? 4000 : 12000))
      loadCommunityChat(true).catch(() => {});
    if (state.view === 'minecraft') loadConsumerMinecraft();
  }, 5000);
  window.setInterval(() => {
    if (document.hidden || !getApiToken()) return;
    if (state.view === 'overview') refreshHome();
    else if (state.view === 'ai' || state.view === 'ai-tasks') loadChatModels();
  }, 20000);
  window.addEventListener('focus', refreshWorkspaceFromServer);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshWorkspaceFromServer(); if (state.view === 'community') loadCommunityChat(true).catch(() => {}); } });
}

async function refreshPlatformStatus() {
  if (!state.ownerVerified) {
    renderSettingsServices();
    return;
  }
  try {
    state.platform = await api('/api/platform/status');
    const userId = String(state.me?.user?.id || '');
    if (userId) {
      try { await removeDeveloperDraftsExcept(state.platform.isDesktopOwner ? userId : ''); }
      catch { /* Draft recovery is optional; keep the host status available. */ }
    }
    if (!state.platform.isDesktopOwner) {
      state.ownerVerified = false;
      clearDeveloperBuffers();
      renderNavigation();
      renderGuildCards();
      setView('ai');
      return;
    }
    await restoreDeveloperDrafts();

    if (state.view === 'developer') renderDeveloperStudio();
    const online = Boolean(state.platform.desktopOnline);
    setConnectionState(true, 'API CONNECTED');
    if ($('#ai-connection-label')) { $('#ai-connection-label').textContent = online ? (state.platform.isDesktopOwner ? 'DESKTOP ONLINE' : 'HOST ONLINE') : 'DESKTOP OFFLINE'; $('#ai-connection-label').classList.toggle('connected-chip', online); }
    if (state.platform.isDesktopOwner && online) await refreshDesktopData();
    renderDesktopStatus();
    renderSettingsServices();
    if (state.platform.isDesktopOwner) await loadOwnerWorkspaces();
  } catch (error) {
    if (error.networkError || error.status >= 500) setConnectionState(false, 'BACKEND OFFLINE');
    if ($('#ai-connection-label')) $('#ai-connection-label').textContent = 'CONNECTION UNAVAILABLE';
    renderSettingsServices(error.message);
  }
}

async function initialize() {
  bindEvents();
  window.addEventListener('storage', event => {
    if (event.key === TOKEN_KEY || event.key === null) location.reload();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
  });

  const params = new URLSearchParams(window.location.search);
  let desktopIntent = null;
  try { desktopIntent = readDesktopLoginIntent(params); }
  catch (error) { showSignIn(); showToast(error.message || 'Invalid desktop sign-in request.'); return; }
  configureLoginLinks(desktopIntent);
  if (getApiToken() || location.hash.includes('oauth_code=')) {
    $('#sign-in-status').textContent = 'Checking your sign-in…';
    $('[data-discord-login]').classList.add('hidden');
  }

  if (desktopIntent) {
    if (getApiToken()) {
      try {
        await handoffExistingWebsiteSession(desktopIntent);
        return; // navigation to the desktop callback has started
      } catch (error) {
        if (error.status !== 401) {
          showSignIn();
          showToast(error.networkError
            ? 'Your website login is saved, but the AccidentallySmart host is offline. Reopen the desktop login when the host is available.'
            : (error.message || 'Could not reuse your website login for this desktop.'));
          return;
        }
        // A stale website token is cleared by api(); let the user sign in again below.
      }
    }
    showSignIn();
    showToast('Sign in with Discord on this website to finish connecting the desktop app.', false);
    return;
  }

  const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  if (params.get('login') === 'failed') showToast('Discord sign-in did not complete. Please try again.');
  if (params.get('login') === 'rate-limited') showToast('Discord is temporarily rate limiting sign-in. Wait a moment before trying again.');
  if (params.get('login') === 'not-configured') showToast('Discord login is not configured on the AccidentallySmart host yet. Try again when the host is available.');
  if (params.get('setup') === 'discord') showToast('Discord login is not configured on the AccidentallySmart host yet.');

  const handoffCode = fragment.get('oauth_code');
  const handoffState = fragment.get('oauth_state');
  if (handoffCode) {
    window.history.replaceState({}, document.title, window.location.pathname);
    try {
      await exchangeOAuthCode(handoffCode, handoffState);
      localStorage.removeItem(ME_CACHE_KEY);
      if (sessionStorage.getItem('arcade-login-state') === handoffState) {
        const game = sessionStorage.getItem('arcade-selection');
        sessionStorage.removeItem('arcade-login-state');
        sessionStorage.removeItem('arcade-selection');
        location.replace(['space','asteroid'].includes(game) ? '/games/asteroid/' : '/games/twisters/');
        return;
      }
      if (sessionStorage.getItem('account-login-state') === handoffState) {
        sessionStorage.removeItem('account-login-state');
        location.replace('/account/?discord');
        return;
      }
      if (sessionStorage.getItem('clip-login-state') === handoffState) {
        sessionStorage.removeItem('clip-login-state');
        location.replace('/clip/?mine');
        return;
      }
      const paste = sessionStorage.getItem('paste-return');
      sessionStorage.removeItem('paste-return');
      if (paste==='#domains'||/^#paste=[a-f0-9]{64}$/.test(paste)) history.replaceState({}, '', paste);
      showToast('Discord account connected. Your login will persist between refreshes.', false);
    } catch (error) {
      sessionStorage.removeItem(BROWSER_STATE_KEY);
      showSignIn();
      showToast(error.message || 'Could not finish Discord sign-in. Please try again.');
      return;
    }
  } else if (params.has('login') || params.has('setup')) {
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  if (!getApiToken()) {
    showSignIn();
    return;
  }

  try {
    const data = await api('/api/me', { signal: AbortSignal.timeout(12000) });
    if (!data.user?.id) throw new Error('Could not verify this account.');
    cacheMe(data);
    loadMeIntoDashboard(data, false);
    try { await loadWorkspace(); startWorkspaceSync(); } catch (error) { showToast(`Workspace sync is temporarily unavailable: ${error.message}`); startWorkspaceSync(); }
    await refreshPlatformStatus();
  } catch (error) {
    const cached = restoreCachedMe();
    if (getApiToken() && cached && error.status !== 401) {
      loadMeIntoDashboard(cached, true);
      showToast('Your session is saved. The AccidentallySmart host is unreachable, so this view is read-only until it reconnects.');
      state.workspace = { revision: 0, projects: [], tasks: [], notes: [], automations: [], conversations: [], files: [], notifications: [] };
      renderWorkspace();
      startWorkspaceSync();
      return;
    }
    showSignIn();
    if (error.status === 401 || !getApiToken()) return;
    if (error.networkError) showToast('The AccidentallySmart host is temporarily offline. Your login was kept; refresh when the host reconnects.');
    else showToast(error.message || 'Could not load your AccidentallySmart workspace. Your login was kept.');
  }
}

document.addEventListener('DOMContentLoaded', initialize);

// Keep device presence current while the account security screen is open. Desktop
// heartbeats arrive independently; this refresh only reloads their server-side status.
window.setInterval(() => {
  if (state.view === 'settings' && !document.hidden && getApiToken()) refreshDevices().catch(() => {});
}, 45_000);


// Collect one hardware sample per minute while the owner actively views the System Control Center.
window.setInterval(() => {
  if (state.view === 'system' && state.ownerVerified && !document.hidden && getApiToken() && state.platform?.isDesktopOwner) {
    refreshHardwareHistory().catch(() => {});
  }
}, 60_000);
