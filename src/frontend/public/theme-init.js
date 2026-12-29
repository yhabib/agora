// Selects the view and the theme before first paint (external file: the CSP forbids inline scripts).
(function () {
  var root = document.documentElement;
  var path = location.pathname.replace(/\/+$/, "") || "/";
  var returning = false;
  try {
    // This device signed in before (`src/lib/boot.ts`), so `/` is the inbox.
    returning = localStorage.getItem("agora.session") === "1";
  } catch (e) {}
  root.dataset.view = path === "/about" || (path === "/" && !returning) ? "landing" : "app";

  try {
    // `?theme=light` or `?theme=dark` applies to this page load only.
    var forced = /[?&]theme=(light|dark)(?:&|$)/.exec(location.search);
    var t = forced ? forced[1] : localStorage.getItem("agora.theme") || "system";
    var dark = t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    root.classList.toggle("dark", dark);
  } catch (e) {}
})();
