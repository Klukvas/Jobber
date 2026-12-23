// Saved theme on <html> before first paint; providers.tsx keeps it in sync afterwards.
// A same-origin file, not an inline script: the production CSP has no 'unsafe-inline'
// for scripts, so an inline copy is blocked and dark-theme users get a light flash.
// It is cached for a year (nginx), so index.html pins it with `?v=<first 8 hex of
// its sha256>`; a unit test fails when the file changes without bumping that value.
(function () {
  var theme = "light";
  try {
    var saved = JSON.parse(localStorage.getItem("jobber-theme") || "null");
    if (saved && saved.state && saved.state.theme === "dark") theme = "dark";
  } catch (error) {
    // Storage blocked or corrupt: the default light theme is the intended fallback.
  }
  var root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(theme);
})();
