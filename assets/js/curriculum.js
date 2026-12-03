/* Curriculum explorer: filter by part, search, module detail sheet, deep links (#module-12) */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const root = $("#curriculum"), tabs = $("#part-tabs"), q = $("#q"), sheet = $("#module-sheet"), body = $("#sheet-body");
  let data, part = "all", lastFocus;

  const weeksBefore = (n) => data.parts.slice(0, n - 1).reduce((a, p) => a + p.weeks, 0);

  function render() {
    const term = q.value.trim().toLowerCase();
    const match = (m) => !term || [m.title, ...m.objectives, ...m.sessions, ...m.exercises].join(" ").toLowerCase().includes(term);
    const html = data.parts.filter(p => part === "all" || String(p.n) === part).map(p => {
      const mods = data.modules.filter(m => m.part === p.n && match(m));
      if (!mods.length) return "";
      const start = weeksBefore(p.n) + 1;
      return `<section class="part-block" aria-labelledby="part-${p.n}">
        <header><span class="pn">${["I", "II", "III", "IV", "V"][p.n - 1]}</span>
          <div><h2 id="part-${p.n}">${esc(p.name)}</h2><p class="pt">${esc(p.tagline)}</p></div>
          <span class="pw">Weeks ${start}–${start + p.weeks - 1}</span></header>
        <ul class="mod-list">${mods.map(m => `<li class="${m.capstone ? "is-cap" : ""}">
          <button type="button" data-n="${m.n}" id="module-${m.n}">
            <span class="mn">${String(m.n).padStart(2, "0")}</span>
            <span class="mt">${esc(m.title)}<span class="mo">${esc(m.objectives[0] || "")}</span></span>
            <span class="md">${m.days} days</span>
          </button></li>`).join("")}</ul>
      </section>`;
    }).join("");
    root.innerHTML = html || `<p class="empty">No modules match "${esc(term)}". Try a broader word such as "data" or "leadership".</p>`;
  }

  function open(n, push = true) {
    const m = data.modules.find(x => x.n === Number(n)); if (!m) return;
    const p = data.parts[m.part - 1];
    body.innerHTML = `
      <div class="facts"><span class="chip">Module ${m.n}</span><span class="chip">${esc(p.name)}</span><span class="chip ${m.capstone ? "sun" : ""}">${m.days} days${m.capstone ? ", integration project" : ""}</span></div>
      <h2 id="sheet-title">${esc(m.title)}</h2>
      <h3>You'll be able to</h3><ul>${m.objectives.map(o => `<li>${esc(o)}</li>`).join("")}</ul>
      ${m.schedule.length ? `<h3>Day by day</h3><ol>${m.schedule.map(d => `<li>${esc(d.replace(/^Day [\d-]+: /, ""))}</li>`).join("")}</ol>` : ""}
      ${m.exercises.length ? `<h3>Exercises</h3><ul>${m.exercises.map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
      <h3>How it's assessed</h3><ul>${m.assessment.map(a => `<li>${esc(a)}</li>`).join("")}</ul>
      <p class="mt-2"><a class="btn btn-primary" href="app.html#/learn/${m.n}">Preview it in the learner app</a></p>`;
    lastFocus = document.activeElement;
    if (!sheet.open) sheet.showModal();
    if (push) history.replaceState(null, "", `#module-${m.n}`);
  }

  function close() { sheet.close(); }
  sheet.addEventListener("close", () => { history.replaceState(null, "", location.pathname); lastFocus?.focus?.(); });
  sheet.addEventListener("click", (e) => { if (e.target === sheet || e.target.closest("[data-close]")) close(); });

  root.addEventListener("click", (e) => { const b = e.target.closest("button[data-n]"); if (b) open(b.dataset.n); });
  tabs.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-part]"); if (!b) return;
    part = b.dataset.part;
    tabs.querySelectorAll("button").forEach(t => t.setAttribute("aria-pressed", String(t === b)));
    render();
  });
  let t; q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(render, 120); });

  AIA.curriculum().then(d => {
    data = d;
    d.parts.forEach(p => tabs.insertAdjacentHTML("beforeend", `<button class="tab" type="button" aria-pressed="false" data-part="${p.n}">${esc(p.name)}</button>`));
    render();
    const m = location.hash.match(/^#module-(\d+)$/); if (m) open(m[1], false);
  });
})();
