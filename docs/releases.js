'use strict';

async function readJSON(url) {
  const response = await fetch(url, { credentials:'omit', cache:'no-store', signal:AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error('Request failed');
  return response.json();
}

const repository = 'accidentallysmart/accidentallysmart.github.io';
function windowsAsset(release) {
  const assets = (release.assets || []).filter(asset =>
    asset.browser_download_url?.startsWith('https://github.com/' + repository + '/releases/download/') &&
    !/arm64|ia32|x86(?![_-]64)|symbols|debug/i.test(asset.name));
  return assets.find(asset => /\.msi$/i.test(asset.name))
    || assets.find(asset => /setup.*\.exe$/i.test(asset.name))
    || assets.find(asset => /(?:win|portable|x64).*\.zip$/i.test(asset.name));
}

function showDownload(url, version, size, sha256) {
  for (const link of document.querySelectorAll('[data-installer]')) link.href = url;
  document.querySelector('#version').textContent = version;
  const fileSize = document.querySelector('#file-size');
  if (fileSize) fileSize.textContent = size > 0 ? ' · ' + (size / 1e6).toFixed(1) + ' MB' : '';
  const checksum = document.querySelector('#checksum');
  if (checksum && /^[a-f0-9]{64}$/i.test(sha256)) {
    checksum.querySelector('code').textContent = sha256;
    checksum.hidden = false;
  }
}

function compareVersions(a,b) {
  const parts = v => /^v?\d+\.\d+\.\d+$/i.test(v) ? v.replace(/^v/i,'').split('.').map(Number) : [0,0,0];
  const x = parts(a), y = parts(b);
  return x[0]-y[0] || x[1]-y[1] || x[2]-y[2];
}

async function updateReleases() {
  // Prefer the verified Pages installer unless GitHub has a newer stable build.
  const [builds,data] = await Promise.all([
    readJSON('/downloads/builds.json').catch(() => []),
    window.ASS_CONFIG?.preview ? [] : readJSON('https://api.github.com/repos/' + repository + '/releases?per_page=30').catch(() => [])
  ]);
  const baseline = document.querySelector('#version').dataset.version;
  const build = (Array.isArray(builds) ? builds : []).find(item => item.file === 'AccidentallySmartConsumer-Setup-x64.msi' && compareVersions(item.version,baseline)>=0);
  const releases = (Array.isArray(data) ? data : []).filter(item => item.tag_name && !item.draft && !item.prerelease && windowsAsset(item))
    .sort((a,b)=>compareVersions(b.tag_name,a.tag_name));
  const latest = releases.find(item=>compareVersions(item.tag_name,build?.version || baseline)>0);
  const notes = document.querySelector('#notes');
  if (latest) {
    const asset = windowsAsset(latest);
    const format = asset.name.split('.').pop().toUpperCase();
    showDownload(asset.browser_download_url, latest.tag_name + ' · ' + format, asset.size, asset.digest?.replace(/^sha256:/i, ''));
    if (format === 'ZIP' && document.querySelector('#install-steps')) {
      document.querySelector('#setup-title').textContent = 'Extract the ZIP';
      document.querySelector('#setup-info').textContent = 'Close any running copy. Right-click the downloaded file and choose Extract All.';
      document.querySelector('#launch-info').textContent = 'Open the extracted folder and run AccidentallySmart.';
    }
    notes.replaceChildren();
  } else {
    if (build?.version) {
      showDownload('/downloads/' + build.file + '?v=' + encodeURIComponent(build.version),
        'v' + build.version + ' · x64 MSI', build.size, build.sha256);
      notes.querySelector('h3').textContent = 'Version ' + build.version;
      notes.querySelector('p').textContent = build.notes?.join('\n') || '';
    }
  }
  for (const release of releases.slice(0, 5)) {
    const title = document.createElement('h3');
    title.textContent = release.name || release.tag_name;
    const body = document.createElement('p');
    body.textContent = release.body?.trim().slice(0, 2400) || 'See GitHub Releases for package details.';
    notes.append(title, body);
  }
}

// The installer and changelog in the HTML stay available if both sources fail.
if (document.querySelector('#notes')) updateReleases().catch(() => {});
