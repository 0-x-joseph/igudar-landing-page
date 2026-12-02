/* Pricing view: the Individual plan card, the public fee grid and who bears each fee.
   Every number comes from the finance engine (IGF); every word from messages/<lang>/pricing.json. */
IGPAGES["pricing"] = (function () {
  var root = null;
  var G = IGF.FEE_GRID, T = IGF.TAX, L = IGF.LIMITS;
  /* The ticket the card and the "this means" column are worked out for: the minimum (lib/plans.ts, PricingTable.tsx). */
  var PLAN_TICKET = L.MIN_TICKET_MAD;

  function $(sel) { return root.querySelector(sel); }
  function set(id, html) { var el = $('[data-pr="' + id + '"]'); if (el) el.innerHTML = html; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* lib/finance/format.ts rateDecimals: write a grid rate exactly (1.5 % never becomes 2 %). */
  function rateDecimals(rate, max) {
    max = max == null ? 2 : max;
    for (var d = 0; d < max; d++) {
      var s = rate * 100 * Math.pow(10, d);
      if (Math.abs(s - Math.round(s)) < 1e-9) return d;
    }
    return max;
  }
  /* A grid rate with at most `dec` decimals and no trailing zero ("3 %", not "3.0 %"). */
  function rate(r, lang, dec) { return IG.pct(r, lang, rateDecimals(r, dec == null ? 2 : dec)); }

  /* PricingTable.tsx rateText */
  function rateText(line, lang) {
    var k = 'pricing.table.rate.' + line.code;
    switch (line.code) {
      case 'S1': return IG.t(lang, k, { rate: rate(line.rate, lang) });
      case 'D1': return IG.t(lang, k, { rate: rate(line.rate, lang, 1), tva: rate(T.TVA_ON_FEES, lang, 0) });
      case 'D2': return IG.t(lang, k, { rate: rate(line.rate, lang, 2), ttc: rate(line.rate * (1 + T.TVA_ON_FEES), lang, 2) });
      case 'D3': case 'D4': return IG.t(lang, k, { rate: rate(line.rate, lang) });
      case 'D5': return IG.t(lang, k, { rate: rate(line.rate, lang, 0), hurdle: rate(G.D5_HURDLE, lang, 0) });
      default: return IG.t(lang, 'pricing.table.rate.D6');
    }
  }

  /* PricingTable.tsx ticketMeaning */
  function meaning(line, lang, withAmounts) {
    var hit = withAmounts.filter(function (l) { return l.code === line.code; })[0];
    var amount = hit && hit.amountMad != null ? hit.amountMad : null;
    var k = 'pricing.table.meaning.';
    switch (line.code) {
      case 'S1': return IG.t(lang, k + 'notCharged');
      case 'D1': return IG.t(lang, k + 'D1', { amount: IG.mad(amount || 0, lang, 0) });
      case 'D2': var ht = amount || 0; return IG.t(lang, k + 'D2', { ht: IG.mad(ht, lang), ttc: IG.mad(ht * (1 + T.TVA_ON_FEES), lang) });
      case 'D3': return IG.t(lang, k + 'D3');
      case 'D4': return IG.t(lang, k + 'D4', { amount: IG.mad(IGF.earlyExitFeeMad(PLAN_TICKET), lang) });
      case 'D5': return IG.t(lang, k + 'D5');
      default: return IG.t(lang, k + 'D6');
    }
  }

  function render(lang) {
    if (!root) return;
    var base = IGF.simulate({ ticketMad: PLAN_TICKET, scenario: 'base' });
    var pess = IGF.simulate({ ticketMad: PLAN_TICKET, scenario: 'pessimistic' });
    var ticket = IG.mad(PLAN_TICKET, lang, 0);
    var fee0 = IG.mad(base.entryFeeMad, lang, 0);
    var years = IG.num(L.HOLD_YEARS, lang, 0);
    var tva = rate(T.TVA_ON_FEES, lang, 0);

    /* page head */
    set('lead', IG.t(lang, 'pricing.hero.lead', { rate: rate(G.D1_STRUCTURING_HT, lang, 1), fee: fee0, ticket: ticket }));

    /* plan card (PlanCards.tsx) */
    set('ticket', esc(ticket));
    set('cap', IG.t(lang, 'pricing.plans.notes.individual.cap', { amount: IG.mad(L.MAX_PER_PROJECT_MAD, lang, 0) }));
    var p = 'pricing.plans.fees.';
    var rows = [
      { id: 'entry', label: IG.t(lang, p + 'entry'), value: IG.t(lang, p + 'entryValue', { rate: rate(G.D1_STRUCTURING_HT, lang, 1), amount: fee0 }), you: true },
      { id: 'outlay', label: IG.t(lang, p + 'outlay'), value: IG.mad(base.outlayMad, lang, 0), you: true },
      { id: 'platform', label: IG.t(lang, p + 'platform'), value: IG.t(lang, p + 'platformValue', { rate: rate(G.D2_PLATFORM_HT, lang, 2) }) },
      { id: 'transfer', label: IG.t(lang, p + 'transfer'), value: rate(G.D4_TRANSFER_HT, lang) }
    ];
    set('feeRows', rows.map(function (r) {
      return '<div class="pr-row' + (r.id === 'outlay' ? ' is-total' : '') + '" data-row="' + r.id + '"><dt>' + r.label + '</dt><dd class="num">' + r.value + '</dd></div>';
    }).join(''));
    var na = IG.t(lang, 'pricing.plans.figures.notAvailable');
    var pLabel = IG.raw(lang, 'common.scenarios.pessimistic');
    set('irr', base.netIrr == null ? na : IG.pct(base.netIrr, lang));
    set('irrP', IG.t(lang, 'pricing.plans.figures.pessimistic', { scenario: pLabel, value: pess.netIrr == null ? na : IG.pct(pess.netIrr, lang) }));
    set('gainLabel', IG.t(lang, 'pricing.plans.figures.totalGain', { years: years }));
    set('gain', IG.mad(base.netProfitMad, lang, 0));
    set('gainP', IG.t(lang, 'pricing.plans.figures.pessimistic', { scenario: pLabel, value: IG.mad(pess.netProfitMad, lang, 0) }));
    set('plansFoot', IG.t(lang, 'pricing.plans.footnote', { years: years }));

    /* fee grid (PricingTable.tsx): one row per engine fee line; D1 is the only fee the investor pays directly */
    var withAmounts = IGF.feeLinesForTicket(PLAN_TICKET);
    var tk = 'pricing.table.lines.';
    var youTag = IG.t(lang, 'pricing.notPaid.items.entry.title');
    set('caption', IG.t(lang, 'pricing.table.caption', { ticket: ticket }));
    set('hMeans', IG.t(lang, 'pricing.table.headers.means', { ticket: ticket }));
    set('rows', IGF.FEE_LINES.map(function (line) {
      var you = line.code === 'D1';
      return '<tr data-testid="fee-row" data-code="' + line.code + '"' + (you ? ' class="is-you"' : '') + '>' +
        '<th scope="row"><span class="pr-fee"><span class="pr-code num">' + line.code + '</span><span>' + IG.t(lang, tk + line.code + '.label') + '</span></span>' +
        (you ? '<span class="pr-you">' + youTag + '</span>' : '') + '</th>' +
        '<td class="muted">' + IG.t(lang, tk + line.code + '.paidBy') + '</td>' +
        '<td class="num pr-strong">' + rateText(line, lang) + '</td>' +
        '<td class="muted">' + IG.t(lang, tk + line.code + '.when') + '</td>' +
        '<td class="num pr-strong">' + meaning(line, lang, withAmounts) + '</td></tr>';
    }).join(''));
    set('stack', IGF.FEE_LINES.map(function (line) {
      var you = line.code === 'D1';
      var who = IG.t(lang, tk + line.code + '.paidBy');
      /* Lower-case the first word only, so acronyms such as SAS stay as written. */
      if (!/^.[A-Z]/.test(who)) who = who.charAt(0).toLowerCase() + who.slice(1);
      return '<li data-testid="fee-row" data-code="' + line.code + '"' + (you ? ' class="is-you"' : '') + '>' +
        '<p class="pr-fee pr-stack-title"><span class="pr-code num">' + line.code + '</span><span>' + IG.t(lang, tk + line.code + '.label') + '</span></p>' +
        (you ? '<span class="pr-you">' + youTag + '</span>' : '') +
        '<p class="num pr-strong">' + rateText(line, lang) + '</p>' +
        '<p class="small muted">' + IG.t(lang, 'pricing.table.mobile.paidBy', { who: who, when: IG.t(lang, tk + line.code + '.when') }) + '</p>' +
        '<p class="num pr-means">' + IG.t(lang, 'pricing.table.mobile.means', { ticket: ticket, meaning: meaning(line, lang, withAmounts) }) + '</p></li>';
    }).join(''));
    set('note', IG.t(lang, 'pricing.table.note', { ticket: ticket, tva: tva }));

    /* who bears each fee (PricingPageContent.tsx NOT_PAID) */
    var npArgs = function (r, dec) {
      return {
        rate: rate(r, lang, dec), fee: fee0, ticket: ticket,
        exit: rate(G.D3_EXIT_HT, lang, 1), performance: rate(G.D5_PERFORMANCE, lang, 0),
        hurdle: rate(G.D5_HURDLE, lang, 0), tva: tva
      };
    };
    var n = 'pricing.notPaid.items.';
    set('np-entry', IG.t(lang, n + 'entry.text', npArgs(G.D1_STRUCTURING_HT, 1)));
    set('np-company', IG.t(lang, n + 'company.text', npArgs(G.D2_PLATFORM_HT, 2)));
    set('np-syndication', IG.t(lang, n + 'syndication.text', npArgs(G.S1_SYNDICATION, 1)));
    set('npFoot', IG.t(lang, 'pricing.notPaid.footnote', { transfer: rate(G.D4_TRANSFER_HT, lang, 0) }));
  }

  return {
    init: function (el) { root = el; },
    render: render
  };
})();
