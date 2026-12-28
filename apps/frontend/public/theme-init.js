(() => {
  try {
    const saved = localStorage.getItem('pokedex_theme_mode');
    const pref = saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
    const effective =
      pref === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : pref;
    const root = document.documentElement;
    root.setAttribute('data-theme', effective);
    root.setAttribute('data-theme-preference', pref);
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', pref === 'system' ? 'light dark' : pref);
  } catch {
    // Degradar silenciosamente si localStorage o matchMedia no están disponibles
  }
})();
