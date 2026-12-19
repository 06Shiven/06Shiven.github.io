/* Wire up Lab tabs, deep links from project cards, and off-screen pausing. */
(function () {
  "use strict";
  const tabs = [...document.querySelectorAll('.lab-tabs [role="tab"]')];
  const lab = document.getElementById("lab");

  function select(tab, focus) {
    // Never leave focus on a control inside a panel that's about to be hidden (Safari/macOS Firefox
    // don't move focus to a clicked button, so a hidden slider could keep receiving key presses).
    const ae = document.activeElement;
    if (ae && ae !== tab && ae.closest && ae.closest(".lab-panel")) tab.focus({ preventScroll: true });
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    });
    if (focus) tab.focus();
    // keep the selected tab visible in the (horizontally scrolling) tab strip without scrolling the page
    const strip = tab.parentElement;
    const l = tab.offsetLeft - strip.offsetLeft, r = l + tab.offsetWidth;
    if (l < strip.scrollLeft) strip.scrollTo({ left: l - 8, behavior: "smooth" });
    else if (r > strip.scrollLeft + strip.clientWidth) strip.scrollTo({ left: r - strip.clientWidth + 8, behavior: "smooth" });
    Lab.activate(tab.dataset.demo);
  }

  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t));
    t.addEventListener("keydown", (e) => {
      let j = null;
      if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
      else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") j = 0;
      else if (e.key === "End") j = tabs.length - 1;
      if (j !== null) { e.preventDefault(); select(tabs[j], true); }
    });
  });

  // Project cards -> open a demo
  document.querySelectorAll("[data-open-demo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = tabs.find((t) => t.dataset.demo === btn.dataset.openDemo);
      if (!tab) return;
      lab.scrollIntoView({ behavior: "smooth" });
      select(tab);
    });
  });

  // Only run the active demo while the Lab is on screen
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([en]) => Lab.setInView(en.isIntersecting), { rootMargin: "100px 0px" }).observe(lab);
  } else Lab.setInView(true);

  // Lazy init: the first demo is built only once the Lab approaches the viewport
  let booted = false;
  const boot = () => { if (!booted) { booted = true; select(tabs.find((t) => t.getAttribute("aria-selected") === "true") || tabs[0]); } };
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { boot(); io.disconnect(); } }, { rootMargin: "400px 0px" });
    io.observe(lab);
  } else boot();
  // tab clicks before boot also boot
  tabs.forEach((t) => t.addEventListener("click", () => { booted = true; }, { once: true }));
})();
