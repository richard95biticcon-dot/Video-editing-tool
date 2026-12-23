// Runs before the app bundle so the first paint already has the right theme.
// Mirrors src/lib/theme.tsx: preference is "system" | "light" | "dark" under the key "guild.theme".
(function () {
  var preference = 'system';
  try {
    var stored = JSON.parse(localStorage.getItem('guild.theme') || 'null');
    if (stored === 'light' || stored === 'dark' || stored === 'system') preference = stored;
  } catch (_) {
    /* storage unavailable: fall back to the system preference */
  }
  var dark =
    preference === 'dark' ||
    (preference === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  var root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.style.colorScheme = dark ? 'dark' : 'light';
})();
