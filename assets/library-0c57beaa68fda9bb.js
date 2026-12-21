// Fetch the first frame only when a visitor asks for a preview.
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let active = null;
let hoverTimer;

function stopPreview() {
  clearTimeout(hoverTimer);
  if (!active) return;

  const { card, video, toggle } = active;
  active = null;
  card.classList.remove('previewing');
  toggle.setAttribute('aria-pressed', 'false');
  video.pause();
}

function startPreview(preview, { loop = false } = {}) {
  stopPreview();
  const { video } = preview;
  if (document.hidden || video.error || !navigator.onLine && location.protocol !== 'file:') return;

  active = preview;
  video.muted = true;
  video.loop = loop;
  if (!video.hasAttribute('src')) video.src = video.dataset.src;
  else video.currentTime = 0;
  video.play().catch(error => {
    // Moving across cards quickly can interrupt a pending play request.
    if (active !== preview || error.name === 'AbortError') return;
    if (error.name === 'NotAllowedError') preview.toggle.classList.add('manual');
    stopPreview();
  });
}

for (const video of document.querySelectorAll('.trailer')) {
  const card = video.closest('.game');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'preview-toggle';
  toggle.textContent = 'Trailer';
  toggle.setAttribute('aria-label', `Preview ${card.querySelector('h2').textContent} trailer`);
  toggle.setAttribute('aria-pressed', 'false');
  video.after(toggle);
  const preview = { card, video, toggle };

  card.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches || toggle.classList.contains('manual')) return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => startPreview(preview, { loop: true }), 120);
  });
  card.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(hoverTimer);
    if (active === preview) stopPreview();
  });
  toggle.addEventListener('click', () => {
    if (active === preview) stopPreview();
    else startPreview(preview);
  });
  video.addEventListener('playing', () => {
    if (active !== preview || video.paused) return;
    card.classList.add('previewing');
    toggle.setAttribute('aria-pressed', 'true');
  });
  video.addEventListener('ended', () => {
    if (active === preview) stopPreview();
  });
  video.addEventListener('error', () => {
    if (active === preview) stopPreview();
    toggle.hidden = true;
  });
}

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') stopPreview();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopPreview();
});
window.addEventListener('pagehide', stopPreview);
reducedMotion.addEventListener('change', stopPreview);

// The file library goes straight to the standalone copies. Downloads and
// installation only apply to the secure web origin that owns this library.
if (location.protocol !== 'file:') setupOffline();

function setupOffline() {
  const byId = id => document.getElementById(id);
  const dialog = byId('downloads'), status = byId('offlineStatus');
  const manage = byId('manageDownloads');
  const rows = new Map();
  let activeWorker, currentJob, promptEvent, ready = false;
  const unavailable = new URLSearchParams(location.search).get('offline');

  function installOptions() {
    const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    byId('installHelp').hidden = !!installed;
    byId('installHelp').querySelector('span').hidden = !!promptEvent;
    byId('install').hidden = byId('dialogInstall').hidden = !promptEvent || !!installed;
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    installOptions();
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    installOptions();
    byId('installHelp').hidden = true;
  });
  byId('install').onclick = byId('dialogInstall').onclick = async () => {
    const pending = promptEvent;
    if (!pending) return;
    promptEvent = null;
    installOptions();
    try { await pending.prompt(); } catch { manage.focus(); }
  };
  installOptions();

  function showDownloads() {
    stopPreview();
    if (!dialog.open) dialog.showModal();
    if (ready && !currentJob) refresh();
  }
  manage.hidden = false;
  manage.onclick = showDownloads;
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  if (!window.isSecureContext || !('serviceWorker' in navigator)) {
    status.textContent = 'Offline play needs HTTPS and service worker support. You can still play online.';
    return;
  }
  function button(action, id, label) {
    const control = document.createElement('button');
    control.dataset[action] = id;
    control.textContent = label;
    control.onclick = () => change(action, id);
    return control;
  }
  for (const card of document.querySelectorAll('[data-game]')) {
    const {game: id, size} = card.dataset;
    const name = card.querySelector('h2').textContent;
    const row = document.createElement('div');
    row.className = 'downloadRow';
    const info = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = name;
    const details = document.createElement('span');
    const meter = document.createElement('progress');
    meter.setAttribute('aria-label', name + ' download');
    meter.hidden = true;
    info.append(heading, details, meter);
    const get = button('download', id, 'Download'), remove = button('remove', id, 'Remove');
    const cancel = button('cancel', id, 'Cancel');
    for (const control of [get, remove, cancel]) control.setAttribute('aria-label', control.textContent + ' ' + name);
    row.append(info, get, remove, cancel);
    byId('downloadRows').append(row);
    const label = card.querySelector('[data-build]');
    rows.set(id, {card, label, info, name, size: (size / 1000000).toFixed(1) + ' MB', details, meter, get, remove, cancel});
    card.querySelector('.play').addEventListener('click', event => {
      if (!navigator.onLine && ready && !rows.get(id).installed) {
        event.preventDefault();
        showDownloads();
        status.textContent = name + ' needs a connection until you download it.';
      }
    });
  }

  function paint() {
    for (const [id, row] of rows) {
      const busy = currentJob?.id === id;
      const downloading = busy && currentJob.action === 'download';
      row.card.classList.toggle('savedOffline', !!row.installed);
      row.card.classList.toggle('hasUpdate', !!row.update);
      row.card.classList.toggle('needsNetwork', !navigator.onLine && !row.installed);
      row.meter.hidden = row.cancel.hidden = !downloading;
      row.get.hidden = busy || (row.installed && !row.update);
      row.get.disabled = !ready || !!currentJob || !navigator.onLine;
      row.get.textContent = row.update ? 'Update' : 'Download';
      row.get.setAttribute('aria-label', row.get.textContent + ' ' + row.name);
      row.remove.hidden = busy || !row.installed;
      row.remove.disabled = !!currentJob;
      row.info.classList.toggle('stored', !!row.installed);
      const build = row.label.dataset.build;
      const versions = row.update && row.installedBuild && row.installedBuild !== build
        ? 'Installed ' + row.installedBuild + ' → ' + build
        : (row.update ? 'Available build ' : 'Build ') + build;
      row.details.textContent = downloading ? 'Downloading…' : busy ? 'Removing…' :
        versions + ' · ' + row.size + (row.installed && !row.update ? ' · Available offline' : '');
    }
    manage.classList.toggle('receiving', currentJob?.action === 'download');
  }

  function request(type, id, progress) {
    return new Promise((resolve, reject) => {
      const {port1, port2} = new MessageChannel();
      let timeout;
      const close = () => { clearTimeout(timeout); port1.close(); };
      function watch() {
        clearTimeout(timeout);
        timeout = setTimeout(() => {
          close();
          reject(new Error('The download manager stopped responding. Reload the library and try again.'));
        }, 90000);
      }
      watch();
      port1.onmessage = ({data}) => {
        if (data.type === 'progress') { watch(); progress?.(data); return; }
        close();
        if (data.type === 'done') resolve(data.games);
        else reject(Object.assign(new Error(data.message), {code: data.code}));
      };
      try { activeWorker.postMessage({type, id}, [port2]); }
      catch (error) { close(); reject(error); }
    });
  }
  function apply(games) {
    for (const game of games) {
      const row = rows.get(game.id);
      if (!row) continue;
      Object.assign(row, {installed: game.installed, update: game.update, installedBuild: game.installedBuild});
      // The new worker can take over while the old library page is still open.
      if (game.build && row.label.dataset.build !== game.build) {
        row.label.dataset.build = game.build;
        row.label.querySelector('b').textContent = game.build;
      }
    }
    ready = true;
    paint();
  }
  async function refresh() {
    if (!activeWorker || currentJob) return;
    try {
      const games = await request('status');
      if (!currentJob) apply(games);
    } catch { status.textContent = 'Unable to check downloads. Reload to try again.'; }
  }
  async function change(action, id) {
    const row = rows.get(id);
    if (action === 'cancel') {
      row.cancel.disabled = true;
      try { await request(action, id); } catch { status.textContent = 'Couldn’t cancel. Check the download status.'; }
      return;
    }
    if (currentJob || !ready) return;
    if (action === 'remove' && !confirm('Remove the offline copy of ' + row.name + '? Saved games will stay on this device.')) return;
    currentJob = {action, id};
    row.meter.value = 0;
    row.cancel.disabled = false;
    status.textContent = action === 'download' ? 'Keep the library open while the game downloads.' : '';
    paint();
    try {
      apply(await request(action, id, ({loaded, total}) => {
        row.meter.max = total;
        row.meter.value = loaded;
        row.details.textContent = 'Downloading · ' + Math.floor(100 * loaded / total) + '%';
      }));
      status.textContent = action === 'download' ? row.name + ' is ready offline.' : 'Removed the offline copy of ' + row.name + '.';
    } catch (error) {
      const reason = {cancelled: 'Download cancelled.', quota: 'Storage is full. Free up space and try again.',
        busy: 'Another download is in progress.'};
      status.textContent = reason[error.code] || 'Unable to finish. Check your connection and try again.';
    } finally {
      currentJob = null;
      paint();
      if (dialog.open) (row.installed ? row.remove : row.get).focus({preventScroll:true});
    }
  }

  window.addEventListener('offline', () => { stopPreview(); paint(); status.textContent = 'Offline · You can play downloaded games.'; });
  window.addEventListener('online', () => { status.textContent = ''; paint(); refresh(); });
  window.addEventListener('pageshow', () => { paint(); refresh(); });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    activeWorker = navigator.serviceWorker.controller;
    refresh();
  });
  paint();
  if (rows.has(unavailable) || location.hash === '#downloads') {
    showDownloads();
    history.replaceState(null, '', location.pathname);
  }
  navigator.serviceWorker.register('./sw.js', {scope:'./', updateViaCache:'none'}).then(async registration => {
    if (!registration.active) {
      const worker = registration.installing || registration.waiting;
      await new Promise((resolve, reject) => {
        const check = () => {
          if (worker.state === 'activated') resolve();
          if (worker.state === 'redundant') reject(new Error('Install failed'));
        };
        worker.addEventListener('statechange', check);
        check();
      });
    }
    activeWorker = (await navigator.serviceWorker.ready).active;
    await refresh();
    if (ready && !currentJob) status.textContent = rows.has(unavailable) ? rows.get(unavailable).name + ' needs a connection until you download it.' :
      navigator.onLine ? '' : 'Offline · You can play downloaded games.';
  }).catch(() => {
    status.textContent = 'Couldn’t set up offline play. Check your connection and browser storage, then reload.';
  });
}
