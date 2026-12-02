/* Shared by the build script (prefills the English text) and by the page (language switch, live simulator).
   Pure functions: no DOM. Expects globals IGF (finance engine bundle) and I18N (messages, en + fr). */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- global read by the other bundled scripts
var IG = (function () {
  var NB = ' ';
  var LOCALE = { en: 'en-US', fr: 'fr-MA', ar: 'ar-MA', ary: 'ar-MA' };
  var RTL = { ar: 1, ary: 1 };
  var state = { lang: 'en', ticket: null };
  var L = IGF.LIMITS, G = IGF.FEE_GRID;

  function num(n, lang, dec) {
    return new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n);
  }
  function unit(lang) { return raw(lang, 'simulator.ticket.currency') || 'MAD'; }
  function mad(n, lang, dec) { return num(n, lang, dec == null ? 2 : dec) + NB + unit(lang); }
  function pct(r, lang, dec) { return num(r * 100, lang, dec == null ? 2 : dec) + NB + '%'; }

  function get(lang, key) {
    var o = I18N[lang] || I18N.en, parts = key.split('.');
    for (var i = 0; i < parts.length; i++) { if (o == null) return null; o = o[parts[i]]; }
    return o == null ? null : o;
  }
  function raw(lang, key) { var o = get(lang, key); return typeof o === 'string' ? o : null; }

  /* The few keys whose {years} is not the 5-year holding period. */
  var OVERRIDES = {
    'home.facts.items.exit.note': { years: L.EXIT_LOCK_YEARS },
    'sections.moneyMoves.timeline.windows.when': { years: L.EXIT_LOCK_YEARS }
  };

  function baseArgs(lang) {
    return {
      min: mad(L.MIN_TICKET_MAD, lang, 0),
      step: mad(L.TICKET_STEP_MAD, lang, 0),
      amount: mad(L.MIN_TICKET_MAD, lang, 0),
      months: L.EXIT_WINDOW_MONTHS,
      days: L.COOLING_OFF_DAYS,
      years: L.HOLD_YEARS,
      lockYears: L.EXIT_LOCK_YEARS,
      holdYears: L.HOLD_YEARS,
      scenario: raw(lang, 'common.scenarios.base'),
      notice: raw(lang, 'common.notice.netIndicative'),
      suffix: raw(lang, 'common.notice.netIndicative')
    };
  }

  function fill(str, args, lang) {
    // ICU plural with any branches ({n, plural, =1 {..} =2 {..} few {# ..} other {# ..}}): exact =N first, then the language's plural category
    str = str.replace(/\{(\w+), plural,((?:\s*(?:=\d+|zero|one|two|few|many|other)\s*\{[^{}]*\})+)\s*\}/g, function (_, k, body) {
      var v = Number(args[k]), map = {}, cat = 'other';
      body.replace(/(=\d+|\w+)\s*\{([^{}]*)\}/g, function (_, sel, txt) { map[sel] = txt; });
      try { cat = new Intl.PluralRules(lang === 'ary' ? 'ar' : lang).select(v); } catch (e) {}
      var pick = map['=' + v] != null ? map['=' + v] : map[cat] != null ? map[cat] : map.other;
      return pick.replace(/#/g, args[k]);
    });
    return str.replace(/\{(\w+)\}/g, function (m, k) { return args[k] != null ? args[k] : m; }).replace(/\n/g, ' ');
  }

  function t(lang, key, extra) {
    var s = raw(lang, key);
    if (s == null) return '[' + key + ']';
    var args = baseArgs(lang), o = OVERRIDES[key], k;
    if (o) for (k in o) args[k] = o[k];
    if (extra) for (k in extra) args[k] = extra[k];
    return fill(s, args, lang);
  }

  /* One sentence per line, for display headings marked data-lines. Presentation only: the words are untouched. */
  function lines(html) {
    return html.split(/(?<=[.!?])\s+(?=<em>|[A-ZÀ-Ý])/).map(function (p) { return '<span class="ln">' + p + '</span>'; }).join(' ');
  }

  function clampTicket(v) {
    if (!isFinite(v)) return L.MIN_TICKET_MAD;
    var s = Math.round(v / L.TICKET_STEP_MAD) * L.TICKET_STEP_MAD;
    return Math.min(L.MAX_PER_PROJECT_MAD, Math.max(L.MIN_TICKET_MAD, s));
  }

  /* Every figure the page shows for a ticket, straight from the engine. Numbers only; text is built in simText. */
  function simulate(ticket) {
    var all = IGF.simulateAll(ticket), b = all.base, p = all.pessimistic;
    return {
      ticket: ticket,
      cash: b.netCashYear1Mad, cashP: p.netCashYear1Mad,
      profit: b.netProfitMad, profitP: p.netProfitMad,
      irr: b.netIrr, irrP: p.netIrr,
      outlay: b.outlayMad, fee: b.entryFeeMad,
      bank: b.bankDepositProfitMad,
      pBeats: p.beatsBankDeposit,
      cashYield: b.netCashYieldYear1
    };
  }

  /* id -> html for every [data-sim] element. */
  function simText(lang, s) {
    var na = raw(lang, 'simulator.na');
    var irr = function (v) { return v == null ? na : pct(v, lang, 2); };
    var pess = raw(lang, 'simulator.hero.pessimistic');
    return {
      amount: num(s.ticket, lang, 0),
      cash: mad(s.cash, lang), cashPv: mad(s.cashP, lang), cashP: pess + ' <b>' + mad(s.cashP, lang) + '</b>',
      profit: mad(s.profit, lang), profitP: mad(s.profitP, lang),
      irr: irr(s.irr), irrP: pess + ' <b>' + irr(s.irrP) + '</b>',
      outlay: mad(s.outlay, lang),
      entryFee: t(lang, 'simulator.hero.entryFee', { ticket: mad(s.ticket, lang, 0), fee: mad(s.fee, lang, 0), rate: pct(G.D1_STRUCTURING_HT, lang, 1) }),
      bank: mad(s.bank, lang),
      badCase: '<strong>' + raw(lang, 'simulator.hero.badCaseLead') + '</strong> ' +
        t(lang, s.pBeats ? 'simulator.hero.badCaseBeats' : 'simulator.hero.badCaseLoses', { profit: mad(s.profitP, lang), years: L.HOLD_YEARS })
    };
  }

  /* Fixed figures used outside the simulator (facts, wallet, dossier), all from the engine at the minimum ticket. */
  function facts(lang) {
    var s = simulate(L.MIN_TICKET_MAD), base = IGF.MODEL_SCENARIOS.base;
    return {
      'fact.ticket': num(L.MIN_TICKET_MAD, lang, 0),
      'fact.fee': num(G.D1_STRUCTURING_HT * 100, lang, 1),
      'fact.exit': t(lang, 'home.facts.items.exit.figure'),
      'wallet.committed': mad(L.MIN_TICKET_MAD, lang),
      'wallet.escrow': mad(0, lang),
      'wallet.invested': mad(L.MIN_TICKET_MAD, lang),
      'wallet.received': mad(s.cash, lang),
      'dossier.ticket': mad(L.MIN_TICKET_MAD, lang, 0),
      'dossier.yield': pct(s.cashYield, lang, 1),
      'dossier.irr': s.irr == null ? raw(lang, 'simulator.na') : pct(s.irr, lang, 1),
      'bar.property': pct(base.grossYield, lang, 1),
      'bar.district': pct(0.071, lang, 1),
      'bar.deposit': pct(L.BANK_DEPOSIT_RATE, lang, 1)
    };
  }

  function aria(lang) {
    var f = facts(lang), b = 'sections.dossier.chart.bars.';
    var bars = [raw(lang, b + 'property') + ' ' + f['bar.property'], raw(lang, b + 'district') + ' ' + f['bar.district'], raw(lang, b + 'deposit') + ' ' + f['bar.deposit']].join(', ');
    return {
      chart: t(lang, 'sections.dossier.chart.label', { bars: bars }),
      meter: raw(lang, 'sections.dossier.meter.label') + ': ' + t(lang, 'sections.dossier.meter.valueText', { filled: 4, of: 5 })
    };
  }

  function ticket() { return state.ticket == null ? L.MIN_TICKET_MAD : state.ticket; }
  function setTicket(v) {
    var n = clampTicket(Number(v)); if (n === ticket()) return n;
    state.ticket = n;
    if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('ig:ticket', { detail: n }));
    return n;
  }
  return {
    lines: lines, aria: aria, t: t, raw: raw, get: get, mad: mad, pct: pct, num: num, unit: unit, clampTicket: clampTicket, simulate: simulate, simText: simText, facts: facts, L: L,
    LANGS: ['en', 'fr', 'ar', 'ary'], lang: function () { return state.lang; }, setLang: function (l) { state.lang = l; }, isRtl: function (l) { return !!RTL[l || state.lang]; },
    ticket: ticket, setTicket: setTicket, toast: function () {}, proto: function () {}
  };
})();
