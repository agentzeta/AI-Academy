/* Marketing pages: header, mobile nav, curriculum map, apply form */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // Header border on scroll
  const header = $(".site-header");
  if (header) {
    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 8);
    onScroll(); window.addEventListener("scroll", onScroll, { passive: true });
  }

  // Mobile nav
  const toggle = $(".nav-toggle"), nav = $("#nav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    $$("a", nav).forEach(a => a.addEventListener("click", () => { nav.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); }));
  }

  $$("[data-year]").forEach(el => el.textContent = new Date().getFullYear());
  const cfg = window.AIA_CONFIG || {};
  $$("[data-cfg]").forEach(el => { const v = cfg[el.dataset.cfg]; if (v != null) el.textContent = v; });

  // ---------- Hero: 50-module map ----------
  const map = $("#module-map");
  if (map && window.AIA) {
    AIA.curriculum().then(({ parts, modules }) => {
      const rows = $(".map-rows", map);
      const cap = { num: $(".map-caption .num", map), title: $(".map-caption .title", map), meta: $(".map-caption .meta", map) };
      const show = (m) => {
        const part = parts[m.part - 1];
        cap.num.textContent = String(m.n).padStart(2, "0");
        cap.title.textContent = m.title;
        cap.meta.textContent = `${part.name}, ${m.days} days${m.capstone ? ", integration project" : ""}`;
        $$(".tile", map).forEach(t => t.classList.toggle("is-active", Number(t.dataset.n) === m.n));
      };
      parts.forEach(p => {
        const row = document.createElement("div");
        row.className = "map-row"; row.setAttribute("role", "group"); row.setAttribute("aria-label", `Part ${p.n}: ${p.name}`);
        row.innerHTML = `<div class="part"><b>${p.name}</b>${p.weeks} weeks</div>`;
        modules.filter(m => m.part === p.n).forEach(m => {
          const b = document.createElement("button");
          b.className = "tile" + (m.capstone ? " capstone" : "");
          b.type = "button"; b.dataset.n = m.n; b.style.setProperty("--i", m.n);
          b.textContent = m.n;
          b.setAttribute("aria-label", `Module ${m.n}: ${m.title}`);
          b.addEventListener("mouseenter", () => show(m));
          b.addEventListener("focus", () => show(m));
          b.addEventListener("click", () => { location.href = `curriculum.html#module-${m.n}`; });
          row.appendChild(b);
        });
        rows.appendChild(row);
      });
      map.classList.add("intro");
      show(modules[4]);
    });
  }

  // ---------- Apply form ----------
  const form = $("#apply-form");
  if (form) {
    const status = $(".form-status", form);
    const rules = {
      name: v => v.trim().length >= 2 || "Enter your full name.",
      email: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || "Enter an email address like name@example.com.",
      phone: v => !v || /^[+\d][\d\s-]{7,16}$/.test(v) || "Enter a phone number with country code, e.g. +91 98765 43210.",
      program: v => !!v || "Choose a program.",
      background: v => v.trim().length >= 20 || "Tell us a little more — at least 20 characters."
    };
    const check = (field) => {
      const rule = rules[field.name]; if (!rule) return true;
      const r = rule(field.value); const ok = r === true;
      field.setAttribute("aria-invalid", String(!ok));
      const err = $(`#${field.id}-err`); if (err) err.textContent = ok ? "" : r;
      return ok;
    };
    $$("input, select, textarea", form).forEach(f => f.addEventListener("blur", () => check(f)));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      status.className = "form-status";
      const fields = $$("input, select, textarea", form).filter(f => rules[f.name]);
      const firstBad = fields.find(f => !check(f));
      const consent = $("#consent", form);
      if (firstBad) { firstBad.focus(); return; }
      if (!consent.checked) { status.className = "form-status bad"; status.textContent = "Tick the consent box so we can contact you about your application."; consent.focus(); return; }
      if ($("#website", form).value) return; // honeypot
      const btn = $("button[type=submit]", form); const label = btn.textContent; btn.disabled = true; btn.textContent = "Sending…";
      const data = Object.fromEntries(new FormData(form)); delete data.website;
      data.source = "website"; data.utm = Object.fromEntries(new URLSearchParams(location.search));
      try {
        const res = await AIA.apply(data);
        status.className = "form-status ok";
        status.textContent = res.demo
          ? `Application saved on this device (demo mode). To send it now, email ${cfg.contactEmail}.`
          : "Application received. We'll email you within 3 working days with next steps.";
        form.reset();
      } catch (err) {
        status.className = "form-status bad";
        status.textContent = `${err.message} You can also apply by emailing ${cfg.contactEmail}.`;
      } finally { btn.disabled = false; btn.textContent = label; }
    });
  }
})();
