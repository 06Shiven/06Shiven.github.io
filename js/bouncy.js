/* Bouncy layer: magnetic buttons, press pops, tilting cards, boing letters, sliding tab ink.
   Does nothing at all for visitors who prefer reduced motion. */
(function () {
  "use strict";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const root = document.documentElement;
  root.classList.add("bouncy");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // ---------- Hero name: one span per letter ----------
  const h1 = document.querySelector(".hero-name");
  if (h1) {
    const label = [...h1.childNodes].map((n) => (n.nodeName === "BR" ? " " : n.textContent)).join("");
    h1.setAttribute("aria-label", label.replace(/\s+/g, " ").trim());
    let i = 0;
    const split = (node, isGrad) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const chars = [...n.textContent];
          const frag = document.createDocumentFragment();
          chars.forEach((c, k) => {
            if (!c.trim()) { frag.appendChild(document.createTextNode(c)); return; }
            const s = document.createElement("span");
            s.className = "ch";
            s.setAttribute("aria-hidden", "true");
            s.textContent = c;
            s.style.setProperty("--i", i++);
            if (isGrad) s.style.setProperty("--j", chars.length > 1 ? k / (chars.length - 1) : 0);
            frag.appendChild(s);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR") {
          split(n, isGrad || n.classList.contains("grad"));
        }
      });
    };
    split(h1, false);
    h1.querySelectorAll(".ch").forEach((ch) => {
      ch.addEventListener("animationend", (e) => {
        if (e.animationName === "drop") ch.classList.add("landed");
        if (e.animationName === "boing") ch.classList.remove("boing");
      });
      const boing = () => {
        if (!ch.classList.contains("landed")) return;
        ch.classList.remove("boing");
        void ch.offsetWidth; // restart the animation
        ch.classList.add("boing");
      };
      ch.addEventListener("pointerenter", boing);
      ch.addEventListener("pointerdown", boing);
    });
  }

  // ---------- Press pop on every button ----------
  document.addEventListener("pointerdown", (e) => {
    const btn = e.target.closest && e.target.closest(".btn");
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const dot = document.createElement("span");
    dot.className = "pop";
    dot.style.left = (e.clientX - r.left) + "px";
    dot.style.top = (e.clientY - r.top) + "px";
    btn.appendChild(dot);
    dot.addEventListener("animationend", () => dot.remove());
  });

  // ---------- Magnetic buttons (mouse only) ----------
  if (finePointer) {
    document.querySelectorAll(".hero-ctas .btn, .nav-cta, .logo").forEach((el) => {
      el.classList.add("magnet");
      const strength = el.classList.contains("logo") ? 6 : 10;
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
        const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        el.classList.add("pulling");
        el.style.setProperty("--tx", (dx * strength).toFixed(1) + "px");
        el.style.setProperty("--ty", (dy * strength * 0.6).toFixed(1) + "px");
      });
      el.addEventListener("pointerleave", () => {
        el.classList.remove("pulling");      // spring back with overshoot
        el.style.setProperty("--tx", "0px");
        el.style.setProperty("--ty", "0px");
      });
    });
  }

  // ---------- Cards tilt toward the cursor (mouse only) ----------
  if (finePointer) {
    document.querySelectorAll(".card").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        card.classList.add("tilting");
        card.style.setProperty("--ry", (px * 9).toFixed(2) + "deg");
        card.style.setProperty("--rx", (-py * 9).toFixed(2) + "deg");
      });
      card.addEventListener("pointerleave", () => {
        card.classList.remove("tilting");
        card.style.setProperty("--rx", "0deg");
        card.style.setProperty("--ry", "0deg");
      });
    });
  }

  // ---------- Lab tabs: a springy ink pill that slides to the selected tab ----------
  const strip = document.querySelector(".lab-tabs");
  if (strip) {
    const ink = document.createElement("span");
    ink.className = "tab-ink";
    ink.setAttribute("aria-hidden", "true");
    strip.prepend(ink);
    strip.classList.add("has-ink");
    const place = () => {
      const sel = strip.querySelector('[role="tab"][aria-selected="true"]');
      if (!sel) return;
      ink.style.width = sel.offsetWidth + "px";
      ink.style.transform = "translateX(" + sel.offsetLeft + "px)";
    };
    new MutationObserver(place).observe(strip, { attributes: true, subtree: true, attributeFilter: ["aria-selected"] });
    window.addEventListener("resize", place);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    place();
  }
})();
