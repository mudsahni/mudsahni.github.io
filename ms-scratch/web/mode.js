// Set Sand's colours before the first paint. A preview link never changes a
// reader's saved preference. Only pressing the button stores a choice.
(() => {
  const key = 'scratchpad.sand.mode';
  const dark = document.getElementById('sand-dark');
  const isMode = value => value === 'dark' || value === 'light';
  const preview = new URLSearchParams(location.search).get('mode');

  function apply(mode) {
    dark.media = isMode(mode)
      ? (mode === 'dark' ? 'screen' : 'not all')
      : 'screen and (prefers-color-scheme: dark)';
  }

  let saved;
  try { saved = localStorage.getItem(key) } catch { /* Storage may be blocked. */ }
  apply(isMode(preview) ? preview : saved);

  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('mode');
    if (!button) return;
    button.hidden = false;
    button.addEventListener('click', () => {
      const mode = matchMedia(dark.media).matches ? 'light' : 'dark';
      apply(mode);
      try { localStorage.setItem(key, mode) } catch { /* Keep the change for this page. */ }

      const url = new URL(location.href);
      if (url.searchParams.has('mode')) {
        url.searchParams.delete('mode');
        try { history.replaceState(history.state, '', url) } catch { /* Local file. */ }
      }
    });
  });
})();
