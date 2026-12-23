(function () {
  try {
    var key = "safari-homepage-theme";
    var stored = localStorage.getItem(key) || "system";
    var isDark =
      stored === "dark" ||
      (stored === "system" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    var root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(isDark ? "dark" : "light");

    var style = "solid";
    var bgRaw = localStorage.getItem("safari-homepage-bg-config-v2");
    if (bgRaw) {
      var parsed = JSON.parse(bgRaw);
      if (parsed && parsed.surfaceStyle) style = parsed.surfaceStyle;
    }
    var chromeColor = isDark
      ? style === "solid"
        ? "#12192a"
        : "#0e172a"
      : style === "solid"
        ? "#f5f7fb"
        : "#edf2fb";
    root.style.backgroundColor = chromeColor;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", chromeColor);
  } catch (e) {}
})();
