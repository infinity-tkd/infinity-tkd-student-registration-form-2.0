// GitHub Pages cannot send frame-ancestors, so hide the form inside other sites.
if (window.top !== window.self) document.documentElement.hidden = true;
try {
  const theme = localStorage.getItem("theme") === "dark" ? "dark" : "light";
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme;
  if (theme === "dark")
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", "#151615");
} catch {
  /* The default is light when preferences are unavailable. */
}
