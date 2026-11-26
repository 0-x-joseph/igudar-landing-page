/* FAQ view: three highlights, a category rail, live search with highlighted matches and an accordion.
   Built in render(lang) from messages/<lang>/faq.json; figures inside answers come from the engine (IGF). */
IGPAGES["faq"] = (function () {
  var root = null, lang = 'en';
  var G = IGF.FEE_GRID, L = IGF.LIMITS;
  var ALL = 'all';
  /* FaqPageContent.tsx: category ids in rail order, question ids in page order. */
  var CATEGORY_IDS = ['returns', 'money', 'platform', 'rules'];
  var FAQ_ITEMS = [
    { id: 'promise', category: 'returns' },
    { id: 'earlyExit', category: 'money' },
    { id: 'raiseFails', category: 'money' },
    { id: 'irrVsYield', category: 'returns' },
    { id: 'howItWorks', category: 'platform' },
    { id: 'ownership', category: 'platform' },
    { id: 'participatory', category: 'rules' },
    { id: 'sellers', category: 'platform' },
    { id: 'audience', category: 'platform' },
    { id: 'licence', category: 'rules' },
    { id: 'realMoney', category: 'rules' },
    { id: 'risks', category: 'returns' },
    { id: 'payment', category: 'money' }
  ];
  var state = { category: ALL, query: '', open: {} };
  var faqs = [], els = {};

  function $(sel) { return root.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function rateDecimals(rate, max) {
    max = max == null ? 2 : max;
    for (var d = 0; d < max; d++) { var s = rate * 100 * Math.pow(10, d); if (Math.abs(s - Math.round(s)) < 1e-9) return d; }
    return max;
  }
  function rate(r, l, dec) { return IG.pct(r, l, rateDecimals(r, dec == null ? 2 : dec)); }
  /* Message tags (<brand>, <accent>) become the shared display accent. */
  function tags(html) { return html.replace(/<(brand|accent)>/g, '<em>').replace(/<\/(brand|accent)>/g, '</em>'); }
  /* Plain text with every match of q wrapped in <mark>. */
  function highlight(text, q) {
    if (!q) return esc(text);
    return text.split(new RegExp('(' + escRe(q) + ')', 'gi')).map(function (part, i) {
      return i % 2 === 1 ? '<mark>' + esc(part) + '</mark>' : esc(part);
    }).join('');
  }
  /* Answers are plain text in the messages; read them as text so search and highlight see what is shown. */
  function plain(html) { var d = document.createElement('div'); d.innerHTML = html; return d.textContent; }

  function values(l) {
    var model = IGF.simulateAll(L.MIN_TICKET_MAD);
    var min = IG.mad(L.MIN_TICKET_MAD, l, 0), years = IG.num(L.HOLD_YEARS, l, 0);
    return {
      promise: {
        min: min, years: years,
        pessimisticProfit: IG.mad(model.pessimistic.netProfitMad, l),
        comparison: IG.t(l, model.pessimistic.beatsBankDeposit ? 'faq.items.promise.more' : 'faq.items.promise.less'),
        bankProfit: IG.mad(model.pessimistic.bankDepositProfitMad, l)
      },
      earlyExit: { years: years, months: IG.num(L.EXIT_WINDOW_MONTHS, l, 0), transferFee: rate(G.D4_TRANSFER_HT, l) },
      irrVsYield: {
        cashYield: IG.pct(model.base.netCashYieldYear1, l),
        acquisition: rate(L.ACQUISITION_COSTS, l),
        irr: model.base.netIrr == null ? IG.t(l, 'faq.items.irrVsYield.notAvailable') : IG.pct(model.base.netIrr, l)
      },
      howItWorks: {
        min: min, platformFee: rate(G.D2_PLATFORM_HT, l, 2), entryFee: rate(G.D1_STRUCTURING_HT, l, 1),
        entryAmount: IG.mad(model.base.entryFeeMad, l, 0)
      },
      sellers: { syndication: rate(G.S1_SYNDICATION, l) },
      audience: { min: min }
    };
  }

  function build(l) {
    var v = values(l);
    faqs = FAQ_ITEMS.map(function (it) {
      return {
        id: it.id, category: it.category,
        q: plain(IG.t(l, 'faq.items.' + it.id + '.q')),
        a: plain(IG.t(l, 'faq.items.' + it.id + '.a', v[it.id] || {}))
      };
    });
    var cats = [{ id: ALL, label: IG.t(l, 'faq.explorer.all') }].concat(CATEGORY_IDS.map(function (id) {
      return { id: id, label: IG.t(l, 'faq.categories.' + id) };
    }));
    els.cats.innerHTML = cats.map(function (c) {
      return '<li><button class="fq-cat" type="button" data-cat="' + c.id + '" aria-pressed="false"><span>' + esc(c.label) +
        '</span><span class="fq-count num" data-count></span></button></li>';
    }).join('');
    els.list.innerHTML = faqs.map(function (f) {
      var qid = 'faq-q-' + f.id, pid = 'faq-a-' + f.id;
      return '<li class="fq-item" data-id="' + f.id + '" data-cat="' + f.category + '">' +
        '<h3 class="fq-h"><button class="fq-q" type="button" id="' + qid + '" aria-expanded="false" aria-controls="' + pid + '">' +
        '<span class="fq-q-text"></span><span class="fq-chev" aria-hidden="true"><svg><use href="#i-chev"/></svg></span></button></h3>' +
        '<div class="fq-panel" id="' + pid + '" role="region" aria-labelledby="' + qid + '"><div class="fq-panel-in"><div class="fq-panel-body">' +
        '<p class="fq-a"></p><p class="fq-tag">' + esc(IG.t(l, 'faq.categories.' + f.category)) + '</p></div></div></div></li>';
    }).join('');
  }

  function isExpanded(f, m) { return state.open.hasOwnProperty(f.id) ? state.open[f.id] : m.inAnswer; }

  /* Filter, count, highlight and open: FaqExplorer.tsx, applied to the existing nodes so focus is never lost. */
  function apply() {
    var q = state.query.trim(), needle = q.toLowerCase();
    var counts = {}; counts[ALL] = 0; CATEGORY_IDS.forEach(function (c) { counts[c] = 0; });
    var shown = 0;
    faqs.forEach(function (f) {
      var m = { inQuestion: !needle || f.q.toLowerCase().indexOf(needle) > -1, inAnswer: !!needle && f.a.toLowerCase().indexOf(needle) > -1 };
      var hit = !needle || m.inQuestion || m.inAnswer;
      if (hit) { counts[ALL]++; counts[f.category]++; }
      var visible = hit && (state.category === ALL || f.category === state.category);
      var li = els.list.querySelector('[data-id="' + f.id + '"]');
      li.hidden = !visible;
      if (visible) shown++;
      li.querySelector('.fq-q-text').innerHTML = highlight(f.q, q);
      li.querySelector('.fq-a').innerHTML = highlight(f.a, q);
      setOpen(li, isExpanded(f, m));
    });
    $$('.fq-cat').forEach(function (b) {
      var id = b.getAttribute('data-cat');
      b.setAttribute('aria-pressed', String(id === state.category));
      b.querySelector('[data-count]').textContent = IG.num(counts[id] || 0, lang, 0);
    });
    els.status.textContent = shown === 0
      ? IG.t(lang, 'faq.explorer.noMatch', { query: q })
      : IG.t(lang, 'faq.explorer.count', { shown: IG.num(shown, lang, 0), total: IG.num(faqs.length, lang, 0) });
    els.list.classList.toggle('is-empty', shown === 0);
    els.status.classList.toggle('is-empty', shown === 0);
    els.clear.hidden = !state.query;
  }

  function setOpen(li, on) {
    li.classList.toggle('is-open', on);
    li.querySelector('.fq-q').setAttribute('aria-expanded', String(on));
  }

  function visibleButtons() { return $$('.fq-item:not([hidden]) .fq-q'); }

  function init(el) {
    root = el;
    els.cats = $('[data-fq="cats"]'); els.list = $('[data-fq="list"]'); els.status = $('[data-fq="status"]');
    els.input = $('#faq-search'); els.clear = $('.fq-clear');

    els.input.addEventListener('input', function () { state.query = els.input.value; state.open = {}; apply(); });
    els.clear.addEventListener('click', function () { els.input.value = ''; state.query = ''; state.open = {}; apply(); els.input.focus(); });
    els.cats.addEventListener('click', function (e) {
      var b = e.target.closest('.fq-cat'); if (!b) return;
      state.category = b.getAttribute('data-cat'); apply();
    });
    els.list.addEventListener('click', function (e) {
      var b = e.target.closest('.fq-q'); if (!b) return;
      var li = b.closest('.fq-item'), id = li.getAttribute('data-id');
      var on = !li.classList.contains('is-open');
      state.open[id] = on; setOpen(li, on);
    });
    /* Arrow keys move between questions; Home / End jump to the first / last one. */
    els.list.addEventListener('keydown', function (e) {
      if (!e.target.classList || !e.target.classList.contains('fq-q')) return;
      var bs = visibleButtons(), i = bs.indexOf(e.target), n = -1;
      if (e.key === 'ArrowDown') n = Math.min(bs.length - 1, i + 1);
      else if (e.key === 'ArrowUp') n = Math.max(0, i - 1);
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = bs.length - 1;
      if (n < 0) return;
      e.preventDefault(); bs[n].focus();
    });
    var wait = $('[data-fq="waitlist"]');
    wait.addEventListener('click', function () { IG.openWaitlist(); });
  }

  function render(l) {
    if (!root) return;
    lang = l;
    $('[data-fq="title"]').innerHTML = tags(IG.t(l, 'faq.hero.title'));
    $('[data-fq="sectionTitle"]').innerHTML = tags(IG.t(l, 'faq.section.title'));
    var min = IG.mad(L.MIN_TICKET_MAD, l, 0);
    ['participatory', 'minimum', 'licence'].forEach(function (id) {
      $('[data-fq="pillar-' + id + '"]').innerHTML = IG.t(l, 'faq.pillars.' + id + '.desc', { min: min });
    });
    var focused = document.activeElement && root.contains(document.activeElement) && document.activeElement.closest('.fq-item');
    var focusId = focused ? focused.getAttribute('data-id') : null;
    build(l);
    apply();
    if (focusId) { var b = $('#faq-q-' + focusId); if (b) b.focus(); }
  }

  return { init: init, render: render };
})();
