/* Full investment simulator view. Every figure comes from the finance engine (IGF); every word from the messages. */
IGPAGES["simulator"] = (function () {
  var root = null, scenario = "base", ready = false, doneShown = false;
  var L = IGF.LIMITS, G = IGF.FEE_GRID, TAX = IGF.TAX;
  var SEGMENTS = ["reserveVacancy", "platformFee", "is", "withholding", "investor"];
  var FEE_ROWS = ["entry", "outlay", "platform", "exit", "transfer"];
  var TICKS = [0, 25, 50, 75, 100];
  var LABEL_MIN_SHARE = 10;

  function $(s) { return root.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(root.querySelectorAll(s)); }

  /* Decimals needed to write a grid or benchmark rate exactly (lib/finance/format.ts rateDecimals). */
  function rateDecimals(rate, max) {
    max = max == null ? 2 : max;
    if (!isFinite(rate)) return 0;
    for (var d = 0; d < max; d++) {
      var scaled = rate * 100 * Math.pow(10, d);
      if (Math.abs(scaled - Math.round(scaled)) < 1e-9) return d;
    }
    return max;
  }
  function rate(r, lang) { return IG.pct(r, lang, rateDecimals(r)); }

  /* Typed amount in any of the site's notations ("25,000", "25 000", "٢٥٠٠٠"): digits only, a 1-2 digit decimal tail dropped. */
  function parseAmount(v) {
    var s = String(v || "").replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); });
    s = s.replace(/[.,٫]\d{1,2}\s*$/, "");
    s = s.replace(/\D/g, "");
    return s === "" ? NaN : Number(s);
  }

  function scenarioLabel(lang, key) { return IG.raw(lang, "common.scenarios." + key); }

  function describe(lang, key) {
    var a = IGF.MODEL_SCENARIOS[key], k = "simulator.scenario.";
    var parts = [
      IG.t(lang, k + "grossYield", { rate: IG.pct(a.grossYield, lang, 2) }),
      a.vacancy > 0 ? IG.t(lang, k + "vacancy", { rate: IG.pct(a.vacancy, lang, 0) }) : IG.t(lang, k + "noVacancy"),
      IG.t(lang, k + "rentReserve", { rate: IG.pct(a.rentReserve, lang, 0) }),
      a.priceGrowth > 0 ? IG.t(lang, k + "priceGrowth", { rate: rate(a.priceGrowth, lang) }) : IG.t(lang, k + "priceFlat")
    ];
    if (a.rentIndexation > 0) parts.push(IG.t(lang, k + "rentIndexed", { rate: IG.pct(a.rentIndexation, lang, 0) }));
    if (a.sellerCostsAtExit > 0) parts.push(IG.t(lang, k + "sellerCosts", { rate: IG.pct(a.sellerCostsAtExit, lang, 0) }));
    return parts.join(" · ");
  }

  /* "What you pay IGUDAR" (lib/simulator-fees.ts investorFeeSummary). */
  function feeSummary(result) {
    var lines = IGF.feeLinesForTicket(result.input.ticketMad, result.input.holdYears);
    var amount = function (code) { for (var i = 0; i < lines.length; i++) if (lines[i].code === code) return lines[i].amountMad || 0; return 0; };
    var platformHt = amount("D2");
    return {
      entryMad: amount("D1"),
      outlayMad: result.outlayMad,
      entryRate: G.D1_STRUCTURING_HT,
      platformPerYearHtMad: platformHt,
      platformPerYearTtcMad: platformHt * (1 + TAX.TVA_ON_FEES),
      exitFeeShareMad: result.share * result.exit.saleMad * G.D3_EXIT_HT * (1 + TAX.TVA_ON_FEES),
      transferRate: G.D4_TRANSFER_HT
    };
  }

  /* Write html into every [data-sv=key]; a changed figure gets a short tick. */
  function put(key, html, tick) {
    var els = root.querySelectorAll('[data-sv="' + key + '"]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.innerHTML === html) continue;
      el.innerHTML = html;
      if (tick && ready) { el.classList.remove("tick"); void el.offsetWidth; el.classList.add("tick"); }
    }
  }
  function aria(key, text) { $$('[data-sv-aria="' + key + '"]').forEach(function (el) { el.setAttribute("aria-label", text); }); }

  function buildLists() {
    var cmp = $('[data-sv-list="compare"]');
    cmp.innerHTML = IGF.SCENARIO_KEYS.map(function (k) {
      return '<li class="sv-cmp-i card" data-key="' + k + '">' +
        '<p class="sv-cmp-h"><span data-sv="cmp.' + k + '.name"></span><span class="tag sv-chosen" data-sv="cmp.' + k + '.chosen"></span></p>' +
        '<dl class="num">' +
        '<div><dt data-sv="cmp.' + k + '.cashL"></dt><dd data-sv="cmp.' + k + '.cash"></dd></div>' +
        '<div><dt data-sv="cmp.' + k + '.profitL"></dt><dd data-sv="cmp.' + k + '.profit"></dd></div>' +
        '<div><dt data-sv="cmp.' + k + '.irrL"></dt><dd data-sv="cmp.' + k + '.irr"></dd></div>' +
        '</dl>' +
        '<p class="sv-verdict"><svg aria-hidden="true"><use href="#i-check"/></svg><span data-sv="cmp.' + k + '.verdict"></span></p>' +
        '</li>';
    }).join("");

    $('[data-sv-list="bridge"]').innerHTML = SEGMENTS.map(function (id) {
      return '<li><i class="sw sg-' + id + '" aria-hidden="true"></i><div>' +
        '<p class="sv-lg-n" data-sv="br.' + id + '.name"></p>' +
        '<p class="sv-lg-v num" data-sv="br.' + id + '.value"></p>' +
        '<p class="tiny" data-sv="br.' + id + '.note"></p></div></li>';
    }).join("");

    $('[data-sv-list="fees"]').innerHTML = FEE_ROWS.map(function (id) {
      return '<div class="sv-fee' + (id === "outlay" ? " is-total" : "") + '">' +
        '<dt data-sv="fee.' + id + '.name"></dt>' +
        '<dd class="sv-fee-a num" data-sv="fee.' + id + '.amount"></dd>' +
        '<dd class="sv-fee-d tiny" data-sv="fee.' + id + '.detail"></dd></div>';
    }).join("");
  }

  function render(lang) {
    if (!root) return;
    lang = lang || IG.lang();
    var ticket = IG.ticket();
    var all = IGF.simulateAll(ticket), r = all[scenario];
    var name = scenarioLabel(lang, scenario);
    var years = r.input.holdYears;
    var suffix = IG.raw(lang, "common.notice.netIndicative");
    var mad = function (n, d) { return IG.mad(n, lang, d); };
    var na = IG.raw(lang, "simulator.na");
    var R = "simulator.results.";

    /* controls */
    var input = $("#simulator-amount");
    if (document.activeElement !== input) input.value = IG.num(ticket, lang, 0);
    put("unit", IG.unit(lang));
    var minS = mad(L.MIN_TICKET_MAD, 0), maxS = mad(L.MAX_PER_PROJECT_MAD, 0), stepS = mad(L.TICKET_STEP_MAD, 0);
    put("sliderLabel", IG.t(lang, "simulator.controls.sliderLabel", { min: minS, max: maxS }));
    put("min", minS); put("max", maxS);
    put("stepsNote", IG.t(lang, "simulator.controls.stepsNote", { step: stepS, max: maxS }));
    var slider = $("#simulator-slider");
    slider.value = Math.min(ticket, L.MAX_PER_PROJECT_MAD);
    slider.setAttribute("aria-valuetext", mad(ticket, 0));
    slider.style.setProperty("--fillp", ((ticket - L.MIN_TICKET_MAD) / (L.MAX_PER_PROJECT_MAD - L.MIN_TICKET_MAD) * 100).toFixed(2) + "%");
    $$("[data-sv-step]").forEach(function (b) {
      var dir = Number(b.getAttribute("data-sv-step"));
      b.disabled = dir < 0 ? ticket <= L.MIN_TICKET_MAD : ticket >= L.MAX_PER_PROJECT_MAD;
    });
    $$('input[name="simulator-scenario"]').forEach(function (el) { el.checked = el.value === scenario; });
    put("scenarioCurrent", IG.t(lang, "simulator.scenario.current", { label: name }));
    put("scenarioDesc", describe(lang, scenario));

    /* big numbers */
    put("resultsTitle", IG.t(lang, R + "title", { scenario: name }));
    var labels = {
      netCash: IG.t(lang, R + "netCash.label"),
      netProfit: IG.t(lang, R + "netProfit.label", { years: years }),
      netIrr: IG.t(lang, R + "netIrr.label"),
      moneyMultiple: IG.t(lang, R + "moneyMultiple.label")
    };
    Object.keys(labels).forEach(function (k) {
      put("label." + k, labels[k]);
      aria("x." + k, IG.t(lang, R + "explainerLabel", { label: labels[k] }));
    });
    put("v.netCash", mad(r.netCashYear1Mad), true);
    put("v.netProfit", mad(r.netProfitMad), true);
    put("v.netIrr", r.netIrr === null ? na : IG.pct(r.netIrr, lang, 2), true);
    put("v.moneyMultiple", isFinite(r.moneyMultiple) ? IG.num(r.moneyMultiple, lang, 2) + "×" : "—", true);
    put("cap.netCash", IG.t(lang, R + "netCash.caption", { rate: IG.pct(r.netCashYieldYear1, lang, 2), scenario: name }));
    put("cap.netProfit", IG.t(lang, R + "netProfit.caption", { suffix: suffix }));
    put("cap.netIrr", r.netIrr === null ? IG.t(lang, R + "netIrr.captionUnavailable", { scenario: name }) : IG.t(lang, R + "netIrr.caption", { rate: IG.pct(r.netIrr, lang, 2), scenario: name }));
    put("cap.moneyMultiple", IG.t(lang, R + "moneyMultiple.caption", { years: years, suffix: suffix }));
    put("x.netCash", IG.t(lang, R + "netCash.explainer", { withholding: IG.pct(TAX.WITHHOLDING_INDIVIDUAL, lang, 0) }));
    put("x.netProfit", IG.t(lang, R + "netProfit.explainer", { years: years }));
    put("x.netIrr", IG.t(lang, R + "netIrr.explainer", { acquisition: rate(L.ACQUISITION_COSTS, lang) }));
    put("x.moneyMultiple", IG.t(lang, R + "moneyMultiple.explainer"));

    /* sticky summary (mobile) */
    put("stickyFigures", IG.t(lang, "simulator.sticky.figures", { cash: mad(r.netCashYear1Mad), profit: mad(r.netProfitMad), years: years }), true);
    put("stickyScenario", IG.t(lang, "simulator.sticky.scenario", { scenario: name, suffix: suffix }));

    /* the same amount in each scenario, pessimistic first */
    var b = all.base;
    put("outlay", IG.t(lang, "simulator.compare.outlay", { ticket: mad(b.input.ticketMad, 0), fee: mad(b.entryFeeMad, 0), total: mad(b.outlayMad, 0) }), true);
    IGF.SCENARIO_KEYS.forEach(function (k) {
      var s = all[k], p = "cmp." + k + ".", sel = k === scenario;
      var li = root.querySelector('.sv-cmp-i[data-key="' + k + '"]');
      li.classList.toggle("is-sel", sel);
      li.classList.toggle("is-lose", !s.beatsBankDeposit);
      if (sel) li.setAttribute("aria-current", "true"); else li.removeAttribute("aria-current");
      li.querySelector(".sv-verdict use").setAttribute("href", s.beatsBankDeposit ? "#i-check" : "#i-minus");
      put(p + "name", scenarioLabel(lang, k));
      put(p + "chosen", sel ? IG.t(lang, "simulator.compare.chosen") : "");
      put(p + "cashL", IG.t(lang, "simulator.compare.netCash"));
      put(p + "profitL", IG.t(lang, "simulator.compare.netProfit", { years: s.input.holdYears }));
      put(p + "irrL", IG.t(lang, "simulator.compare.netIrr"));
      put(p + "cash", mad(s.netCashYear1Mad), true);
      put(p + "profit", mad(s.netProfitMad), true);
      put(p + "irr", s.netIrr === null ? na : IG.pct(s.netIrr, lang, 2), true);
      put(p + "verdict", IG.t(lang, s.beatsBankDeposit ? "simulator.compare.beats" : "simulator.compare.loses"));
    });

    /* versus a bank deposit */
    put("bankIntro", IG.t(lang, "simulator.bank.intro", { years: years, scenario: name }));
    put("bankYou", IG.t(lang, "simulator.bank.igudarRow", { scenario: name }));
    put("bankDep", IG.t(lang, "simulator.bank.depositRow", { rate: rate(L.BANK_DEPOSIT_RATE, lang) }));
    put("bankYouV", mad(r.netProfitMad), true);
    put("bankDepV", mad(r.bankDepositProfitMad), true);
    var max = Math.max(Math.max(r.netProfitMad, 0), Math.max(r.bankDepositProfitMad, 0), 1);
    $('[data-sv-bar="you"]').style.setProperty("--w", (Math.max(r.netProfitMad, 0) / max).toFixed(4));
    $('[data-sv-bar="dep"]').style.setProperty("--w", (Math.max(r.bankDepositProfitMad, 0) / max).toFixed(4));
    var winP = $('[data-sv="bankWins"]'), loseP = $('[data-sv-wrap="bankLoses"]');
    if (r.beatsBankDeposit) { put("bankWins", IG.t(lang, "simulator.bank.wins", { years: years })); winP.hidden = false; loseP.hidden = true; }
    else { winP.hidden = true; loseP.hidden = false; }

    /* where your rent goes: every 100 MAD of year-1 rent */
    var br = r.rentBridge, hundred = mad(100, 0);
    put("bridgeIntro", IG.t(lang, "simulator.bridge.intro", { hundred: hundred, scenario: name }));
    put("bridgeKeep", IG.t(lang, "simulator.bridge.keep", { hundred: hundred })
      .replace("<share></share>", '<span class="sv-share num">' + IG.num(br.investor, lang, 1) + "</span>"), true);
    var stackLabel = [];
    SEGMENTS.forEach(function (id) {
      var v = br[id], seg = $(".sv-stack .sg-" + id), nm = IG.t(lang, "simulator.bridge.segments." + id + ".name");
      seg.style.flexGrow = Math.max(v, 0).toFixed(4);
      seg.querySelector("b").textContent = v >= LABEL_MIN_SHARE ? IG.num(v, lang, 1) : "";
      stackLabel.push(nm + " " + mad(v, 1));
      put("br." + id + ".name", nm);
      put("br." + id + ".value", mad(v, 1), true);
      put("br." + id + ".note", IG.t(lang, "simulator.bridge.segments." + id + ".note", { rate: IG.pct(TAX.WITHHOLDING_INDIVIDUAL, lang, 0) }));
    });
    aria("bridge", stackLabel.join(", "));
    $$(".sv-ticks span").forEach(function (el, i) { el.textContent = IG.num(TICKS[i], lang, 0); });

    /* what you pay IGUDAR */
    var f = feeSummary(r), F = "simulator.fees.";
    put("feesIntro", IG.t(lang, F + "intro", { amount: mad(ticket, 0) }));
    var rows = {
      entry: [mad(f.entryMad), IG.t(lang, F + "entry.detail", { rate: IG.pct(f.entryRate, lang, 1), amount: mad(ticket, 0), tva: IG.pct(TAX.TVA_ON_FEES, lang, 0) })],
      outlay: [mad(f.outlayMad), IG.t(lang, F + "outlay.detail", { amount: mad(ticket, 0), fee: mad(f.entryMad) })],
      platform: [IG.t(lang, F + "platform.amount", { amount: mad(f.platformPerYearTtcMad) }), IG.t(lang, F + "platform.detail", { amount: mad(f.platformPerYearHtMad) })],
      exit: [mad(f.exitFeeShareMad), IG.t(lang, F + "exit.detail", { scenario: name })],
      transfer: [IG.t(lang, F + "transfer.amount", { rate: rate(f.transferRate, lang) }), IG.t(lang, F + "transfer.detail", { years: years })]
    };
    FEE_ROWS.forEach(function (id) {
      put("fee." + id + ".name", IG.t(lang, F + id + ".name"));
      put("fee." + id + ".amount", rows[id][0], true);
      put("fee." + id + ".detail", rows[id][1]);
    });

    /* non-binding interest */
    put("interestIntro", IG.t(lang, "simulator.interest.intro", { amount: mad(ticket, 0), scenario: name }));
    $('[data-sv-wrap="form"]').hidden = doneShown;
    $('[data-sv-wrap="done"]').hidden = !doneShown;
    syncSubmit();

    ready = true;
  }

  function syncSubmit() {
    var email = $("#simulator-email"), consent = $("#simulator-consent");
    $("#simulator-submit").disabled = !consent.checked || email.value.trim() === "";
  }

  function commitInput() {
    var input = $("#simulator-amount"), n = parseAmount(input.value);
    if (isFinite(n)) IG.setTicket(n);
    input.value = IG.num(IG.ticket(), IG.lang(), 0);
  }

  function init(el) {
    root = el;
    buildLists();

    var input = $("#simulator-amount");
    input.addEventListener("change", commitInput);
    input.addEventListener("blur", commitInput);
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); commitInput(); }
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        IG.setTicket(IG.ticket() + (e.key === "ArrowUp" ? 1 : -1) * L.TICKET_STEP_MAD);
        input.value = IG.num(IG.ticket(), IG.lang(), 0);
      }
    });
    $("#simulator-slider").addEventListener("input", function () { IG.setTicket(Number(this.value)); });
    $$("[data-sv-step]").forEach(function (b) {
      b.addEventListener("click", function () { IG.setTicket(IG.ticket() + Number(b.getAttribute("data-sv-step")) * L.TICKET_STEP_MAD); });
    });
    $$('input[name="simulator-scenario"]').forEach(function (r) {
      r.addEventListener("change", function () { if (r.checked) { scenario = r.value; render(IG.lang()); IG.track("sim_scenario_change", { scenario: scenario }); } });
    });
    document.addEventListener("ig:ticket", function () { render(IG.lang()); });

    /* explainer disclosures */
    $$(".sv-q").forEach(function (btn) {
      var panel = root.querySelector("#" + btn.getAttribute("aria-controls"));
      btn.addEventListener("click", function () {
        var open = btn.getAttribute("aria-expanded") !== "true";
        btn.setAttribute("aria-expanded", String(open));
        panel.hidden = !open;
      });
      btn.closest(".sv-stat").addEventListener("keydown", function (e) {
        if (e.key === "Escape" && btn.getAttribute("aria-expanded") === "true") {
          btn.setAttribute("aria-expanded", "false"); panel.hidden = true; btn.focus();
        }
      });
    });

    /* interest form: nothing is sent in the prototype */
    var form = $("#simulator-form");
    $("#simulator-email").addEventListener("input", syncSubmit);
    $("#simulator-consent").addEventListener("change", syncSubmit);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = $("#simulator-email");
      if (!$("#simulator-consent").checked || email.value.trim() === "") return;
      if (!email.checkValidity()) { email.focus(); email.setAttribute("aria-invalid", "true"); return; }
      email.removeAttribute("aria-invalid");
      var btn = $("#simulator-submit"), err = $("#simulator-err"), amount = IG.ticket();
      btn.disabled = true; btn.textContent = IG.t(IG.lang(), "simulator.interest.sending"); err.textContent = "";
      IG.send("simulator_interest", { email: email.value.trim(), honeypot: "", amountMad: amount, scenario: scenario, source: "simulator", consentAt: new Date().toISOString() }).then(function (r) {
        btn.textContent = IG.t(IG.lang(), "simulator.interest.submit"); syncSubmit();
        if (!r.ok) { err.textContent = IG.errorText("simulator.interest.errorGeneric", "simulator.interest.errorNetwork", r.error); return; }
        IG.track("interest_submit", { amount_bucket: IG.bucket(amount), scenario: scenario });
        doneShown = true;
        render(IG.lang());
        var d = $("#simulator-done"); if (d) d.focus({ preventScroll: true });
      });
    });
    IG.trackForm(form, "simulator_interest");

    /* the compact summary shows on small screens once the controls have scrolled away */
    var sticky = $(".sv-sticky"), ctl = $(".sv-ctl"), out = $(".sv-out"), ctlAbove = false, outIn = false;
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.target === ctl) ctlAbove = !en.isIntersecting && en.boundingClientRect.top < 0;
          else outIn = en.isIntersecting;
        });
        sticky.classList.toggle("on", ctlAbove && outIn);
      }, { threshold: 0, rootMargin: "-200px 0px -40% 0px" });
      io.observe(ctl); io.observe(out);
    }
  }

  return { init: init, render: render };
})();
