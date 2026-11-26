/* Fees and ownership calculator view (components/calculator/Calculator.tsx + lib/calculator.ts). */
IGPAGES["calculator"] = (function () {
  var root = null, ready = false, projectText = null;
  var L = IGF.LIMITS;
  var DEFAULT_PROJECT_MAD = L.MAX_RAISE_MAD;

  function $(s) { return root.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(root.querySelectorAll(s)); }

  /* lib/calculator.ts — clampProject: keeps the project between the ticket and the 5,000,000 raise cap. */
  function clampProject(projectMad, ticketMad) {
    if (!isFinite(projectMad)) return L.MAX_RAISE_MAD;
    return Math.min(L.MAX_RAISE_MAD, Math.max(ticketMad, Math.round(projectMad)));
  }
  /* lib/calculator.ts — calculateOwnership: the share comes from the engine. */
  function calculateOwnership(ticketMad, projectMad) {
    var share = IGF.simulate({ ticketMad: ticketMad, scenario: "base", raiseMad: projectMad }).share;
    return { share: share, investorsNeeded: Math.ceil(projectMad / L.MIN_TICKET_MAD) };
  }

  /* A typed amount in any of the site's notations; nothing or nonsense reads as 0 (Calculator.tsx numberFrom). */
  function parseAmount(v) {
    var s = String(v || "").replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); });
    s = s.replace(/[.,٫]\d{1,2}\s*$/, "").replace(/\D/g, "");
    return s === "" ? NaN : Number(s);
  }
  function numberFrom(v) { var n = parseAmount(v); return !isFinite(n) || n < 0 ? 0 : n; }

  function project() { return clampProject(numberFrom(projectText == null ? String(DEFAULT_PROJECT_MAD) : projectText), IG.ticket()); }

  function put(key, html, tick) {
    var els = root.querySelectorAll('[data-cv="' + key + '"]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.innerHTML === html) continue;
      el.innerHTML = html;
      if (tick && ready) { el.classList.remove("tick"); void el.offsetWidth; el.classList.add("tick"); }
    }
  }

  function richLinks(html) {
    return html
      .replace(/<pricing>([\s\S]*?)<\/pricing>/, '<a class="link" href="#pricing">$1</a>')
      .replace(/<simulator>([\s\S]*?)<\/simulator>/, '<a class="link" href="#simulator">$1</a>');
  }

  function render(lang) {
    if (!root) return;
    lang = lang || IG.lang();
    var ticket = IG.ticket(), p = project(), own = calculateOwnership(ticket, p);

    var amount = $("#calculator-amount"), proj = $("#calculator-project");
    if (document.activeElement !== amount) amount.value = IG.num(ticket, lang, 0);
    if (document.activeElement !== proj) proj.value = IG.num(p, lang, 0);
    $$("[data-cv-step]").forEach(function (b) {
      var dir = Number(b.getAttribute("data-cv-step"));
      b.disabled = dir < 0 ? ticket <= L.MIN_TICKET_MAD : ticket >= L.MAX_PER_PROJECT_MAD;
    });
    put("unit", IG.unit(lang));
    put("projectNote", IG.t(lang, "calculator.inputs.projectNote", { max: IG.mad(L.MAX_RAISE_MAD, lang, 0) }));

    put("share", IG.pct(own.share, lang, 3), true);
    put("investors", IG.num(Math.round(own.investorsNeeded), lang, 0), true);
    put("investorsNote", IG.t(lang, "calculator.ownership.investorsNote", { min: IG.mad(L.MIN_TICKET_MAD, lang, 0) }));
    $('[data-cv-bar="share"]').style.setProperty("--w", Math.min(1, own.share).toFixed(5));

    /* one seat per minimum ticket; yours are lit (decorative, the figures above carry the meaning) */
    var seats = $("[data-cv-seats]"), n = own.investorsNeeded, mine = Math.max(1, Math.min(n, Math.round(own.share * n)));
    if (seats.childElementCount !== n) {
      var h = ""; for (var i = 0; i < n; i++) h += "<i></i>";
      seats.innerHTML = h;
    }
    Array.prototype.forEach.call(seats.children, function (el, i) { el.classList.toggle("on", i < mine); });
    seats.classList.toggle("dense", n > 120);

    put("links", richLinks(IG.t(lang, "calculator.page.links")));
    ready = true;
  }

  function commitAmount() {
    var el = $("#calculator-amount"), n = parseAmount(el.value);
    if (isFinite(n)) IG.setTicket(n);
    el.value = IG.num(IG.ticket(), IG.lang(), 0);
    render(IG.lang());
  }

  function init(el) {
    root = el;
    var amount = $("#calculator-amount"), proj = $("#calculator-project");
    amount.addEventListener("change", commitAmount);
    amount.addEventListener("blur", commitAmount);
    amount.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); commitAmount(); }
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        IG.setTicket(IG.ticket() + (e.key === "ArrowUp" ? 1 : -1) * L.TICKET_STEP_MAD);
        amount.value = IG.num(IG.ticket(), IG.lang(), 0);
      }
    });
    $$("[data-cv-step]").forEach(function (b) {
      b.addEventListener("click", function () { IG.setTicket(IG.ticket() + Number(b.getAttribute("data-cv-step")) * L.TICKET_STEP_MAD); });
    });
    /* the project size updates the results as you type and is rewritten in the current notation on blur */
    proj.addEventListener("input", function () { projectText = proj.value; render(IG.lang()); });
    proj.addEventListener("blur", function () { projectText = String(project()); proj.value = IG.num(project(), IG.lang(), 0); });
    proj.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); proj.blur(); } });
    document.addEventListener("ig:ticket", function () { render(IG.lang()); });
  }

  return { init: init, render: render };
})();
