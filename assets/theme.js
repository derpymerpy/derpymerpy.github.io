(() => {
  const key = 'portfolio-theme';
  const root = document.documentElement;

  function applyTheme(value) {
    const light = value === 'light';
    root.dataset.theme = light ? 'light' : 'dark';
    document.querySelector('meta[name="theme-color"]').content = light ? '#252421' : '#161615';
    const toggle = document.querySelector('.theme-toggle');
    if (toggle) {
      toggle.title = light ? 'Switch to dark mode' : 'Switch to light mode';
      toggle.setAttribute('aria-label', toggle.title);
    }
  }

  // Restore the palette before the stylesheet paints.
  try {
    applyTheme(localStorage.getItem(key));
  } catch {
    applyTheme('dark');
  }
  document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.querySelector('.theme-toggle');
    if (!toggle) return;
    applyTheme(root.dataset.theme);
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
      try {
        localStorage.setItem(key, root.dataset.theme);
      } catch {
        // The choice still applies to this page when storage is unavailable.
      }
    });
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) applyTheme(event.newValue);
  });
})();
