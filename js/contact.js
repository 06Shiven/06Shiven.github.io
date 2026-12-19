/* Contact form: Formspree AJAX submit, with a mailto fallback until a real form ID is set. */
(function () {
  "use strict";

  // ======================================================================
  //  SET THIS: your Formspree form ID (the part after /f/ in the endpoint,
  //  e.g. "xyzabcde"). See README → "Contact form".
  // ======================================================================
  const FORMSPREE_ID = "YOUR_FORM_ID";

  // Fallback recipient for the mailto: link (only used while the ID above is unset).
  // Assembled at runtime so the address never appears in the page text.
  const FALLBACK_TO = ["shivenjaiswal02", "gmail.com"].join("@");

  const PLACEHOLDER = "YOUR_FORM_ID";
  const configured = FORMSPREE_ID && FORMSPREE_ID !== PLACEHOLDER;

  const form = document.getElementById("contact-form");
  if (!form) return;
  const btn = document.getElementById("cf-send");
  const statusEl = document.getElementById("cf-status");
  const note = document.getElementById("cf-note");
  const fields = {
    name: document.getElementById("cf-name"),
    email: document.getElementById("cf-email"),
    subject: document.getElementById("cf-subject"),
    message: document.getElementById("cf-message"),
  };
  const btnLabel = btn.textContent;

  form.action = "https://formspree.io/f/" + FORMSPREE_ID;
  if (!configured) {
    btn.textContent = "Open email app";
    note.hidden = false;
  }

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function setError(key, msg) {
    const input = fields[key];
    const err = document.getElementById("cf-" + key + "-err");
    input.closest(".field").classList.toggle("invalid", !!msg);
    input.setAttribute("aria-invalid", msg ? "true" : "false");
    if (err) err.textContent = msg || "";
  }

  function validate() {
    const errs = {};
    if (!fields.name.value.trim()) errs.name = "Please enter your name.";
    const em = fields.email.value.trim();
    if (!em) errs.email = "Please enter your email.";
    else if (!EMAIL_RE.test(em)) errs.email = "That email doesn't look right.";
    if (!fields.message.value.trim()) errs.message = "Please write a message.";
    ["name", "email", "message"].forEach((k) => setError(k, errs[k]));
    return errs;
  }

  // clear a field's error as soon as the user fixes it
  ["name", "email", "message"].forEach((k) => {
    fields[k].addEventListener("input", () => {
      if (fields[k].closest(".field").classList.contains("invalid")) validate();
    });
  });

  function setStatus(msg, cls) {
    statusEl.textContent = msg;
    statusEl.className = "form-status" + (cls ? " " + cls : "");
  }
  function setSending(on) {
    btn.disabled = on;
    btn.innerHTML = on ? '<span class="spinner" aria-hidden="true"></span> Sending…' : btnLabel;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    setStatus("");
    const errs = validate();
    const firstBad = ["name", "email", "message"].find((k) => errs[k]);
    if (firstBad) { fields[firstBad].focus(); setStatus("Please fix the highlighted fields.", "err"); return; }

    // spam bot filled the honeypot: pretend success, send nothing
    if (form.elements._gotcha.value) { form.reset(); setStatus("Thanks! Your message was sent.", "ok"); return; }

    const name = fields.name.value.trim();
    const email = fields.email.value.trim();
    const subject = fields.subject.value.trim() || "Portfolio contact from " + name;
    const message = fields.message.value.trim();

    if (!configured) {
      const body = message + "\n\n— " + name + " (" + email + ")";
      const href = "mailto:" + FALLBACK_TO + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
      window.location.href = href;
      setStatus("Opening your email app with the message filled in…", "ok");
      return;
    }

    setSending(true);
    try {
      const data = new FormData(form);
      data.set("_subject", subject);
      const res = await fetch(form.action, { method: "POST", body: data, headers: { Accept: "application/json" } });
      if (res.ok) {
        form.reset();
        setStatus("Thanks! Your message was sent. I'll get back to you soon.", "ok");
      } else {
        let msg = "Something went wrong sending your message.";
        try {
          const j = await res.json();
          if (j && j.errors && j.errors.length) msg = j.errors.map((x) => x.message).join(" ");
        } catch (_) { /* non-JSON response */ }
        setStatus(msg + " Please try again, or reach me on LinkedIn.", "err");
      }
    } catch (_) {
      setStatus("Network error, so the message wasn't sent. Please try again, or reach me on LinkedIn.", "err");
    } finally {
      setSending(false);
    }
  });
})();
