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
  if (document.hidden || video.error) return;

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
