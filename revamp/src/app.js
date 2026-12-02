(function () {
  var doc = document, root = doc.documentElement;
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || doc).querySelectorAll(s)); };
  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  var store = { get: function (k) { try { return localStorage.getItem(k); } catch { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch {} } };
  var VIEWS = ['home', 'simulator', 'calculator', 'pricing', 'faq', 'beta', 'terms', 'privacy', 'cookies'];
  var NATIVE = { en: 'English', fr: 'Français', ar: 'العربية', ary: 'الدارجة' };
  /* Live site: one page answers /, /simulator… and /fr, /ar, /ary + the same paths (proxy.ts). The path picks the
     language and the view; the prototype build keeps #view routing. */
  var LIVE = !!window.IG_LIVE;
  var PREFIX = { en: '', fr: '/fr', ar: '/ar', ary: '/ary' };
  function fromPath() {
    var m = location.pathname.match(/^\/(fr|ar|ary)(?=\/|$)/), rest = location.pathname.slice(m ? m[0].length : 0).replace(/^\/+|\/+$/g, '');
    return { lang: m ? m[1] : null, view: VIEWS.indexOf(rest) >= 0 ? rest : 'home' };
  }
  function browserLang() { var l = (navigator.languages || [navigator.language || '']).join(',').toLowerCase(); return /(^|,)fr/.test(l) ? 'fr' : /(^|,)ar/.test(l) ? 'ar' : 'en'; }
  var stored = IG.LANGS.indexOf(store.get('igudar-lang')) >= 0 ? store.get('igudar-lang') : null;
  var lang = LIVE ? (fromPath().lang || stored || browserLang()) : (stored || 'en');
  function viewPath(v) { return (PREFIX[lang] + (v === 'home' ? '' : '/' + v)) || '/'; }
  IG.bucket = function (v) { return window.IGA ? IGA.ticketBucket(v) : ''; };
  /* Visit measurement runs only after the visitor accepts it in the cookie card (Law 09-08). */
  function measuring() { return store.get('igudar-consent') === 'granted'; }
  IG.track = function (event, props) { if (LIVE && window.IGA && measuring()) { try { IGA.track(event, props || {}); } catch {} } };
  var theme = store.get('igudar-theme') === 'light' ? 'light' : 'dark';
  var current = null, heroGL = null, howGL = null, lenis = null, pendingScroll = null;
  IG.setLang(lang);

  /* ── toast ── */
  var toast = $('.toast'), toastT = 0;
  IG.toast = function (text) {
    toast.textContent = text; toast.classList.add('show'); clearTimeout(toastT);
    toastT = setTimeout(function () { toast.classList.remove('show'); }, 3400);
  };
  var NOTE = {
    en: function (l) { return 'Design prototype: on the live site this opens “' + l + '”.'; },
    fr: function (l) { return 'Prototype de design : sur le site en ligne, ce lien ouvre « ' + l + ' ».'; },
    ar: function (l) { return 'نموذج تصميم: في الموقع الفعلي يفتح هذا «' + l + '».'; }
  };
  NOTE.ary = NOTE.ar;
  IG.proto = LIVE ? function () {} : function (label) { IG.toast(NOTE[lang](String(label || '').replace(/\s+/g, ' ').replace(/\s*[→←]\s*$/, '').trim())); };

  /* ── theme ── */
  var themeBtn = $('#theme-btn');
  function applyTheme() {
    root.setAttribute('data-theme', theme);
    themeBtn.setAttribute('aria-pressed', String(theme === 'light'));
    if (window.IGGL && IGGL.setTheme) IGGL.setTheme(theme);
  }
  themeBtn.addEventListener('click', function () { theme = theme === 'light' ? 'dark' : 'light'; store.set('igudar-theme', theme); applyTheme(); });

  /* ── language ── */
  function fillI18n(scope) {
    $$('[data-i18n]', scope).forEach(function (el) { var h = IG.t(lang, el.getAttribute('data-i18n')); el.innerHTML = el.hasAttribute('data-lines') ? IG.lines(h) : h; });
    $$('[data-i18n-aria]', scope).forEach(function (el) { el.setAttribute('aria-label', IG.t(lang, el.getAttribute('data-i18n-aria'))); });
    $$('[data-i18n-ph]', scope).forEach(function (el) { el.setAttribute('placeholder', IG.t(lang, el.getAttribute('data-i18n-ph'))); });
    $$('[data-i18n-alt]', scope).forEach(function (el) { el.alt = IG.t(lang, el.getAttribute('data-i18n-alt')); });
    $$('[data-unit]', scope).forEach(function (el) { el.textContent = IG.unit(lang); });
  }
  function renderPage(id) { var p = window.IGPAGES && IGPAGES[id]; if (p && p.render) { try { p.render(lang); } catch (e) { console.error('page ' + id, e); } } }
  function applyLang() {
    IG.setLang(lang);
    root.lang = lang; root.dir = IG.isRtl(lang) ? 'rtl' : 'ltr';
    fillI18n(doc);
    var f = IG.facts(lang), a = IG.aria(lang);
    $$('[data-fact]').forEach(function (el) { el.textContent = f[el.getAttribute('data-fact')]; });
    $$('[data-aria]').forEach(function (el) { el.setAttribute('aria-label', a[el.getAttribute('data-aria')]); });
    $('.dd-cur').textContent = NATIVE[lang];
    $$('#lang-list [data-lang]').forEach(function (o) { o.setAttribute('aria-selected', String(o.getAttribute('data-lang') === lang)); });
    renderSim(false);
    VIEWS.forEach(renderPage);
    liveLinks(); setTitle();
  }
  /* Links to a view get the real path on the live site (so a new tab or a copied link works). */
  function liveLinks() {
    if (!LIVE) return;
    $$('a[href^="#"]').forEach(function (a) { var v = a.getAttribute('href').slice(1); if (VIEWS.indexOf(v) >= 0) a.setAttribute('data-v', v); });
    $$('a[data-v]').forEach(function (a) { a.setAttribute('href', viewPath(a.getAttribute('data-v'))); });
  }
  function setTitle() {
    if (!current) return;
    var ns = current === 'home' ? 'meta.home' : /^(terms|privacy|cookies)$/.test(current) ? 'legal.' + current + '.meta' : current + '.meta';
    doc.title = IG.t(lang, ns + '.title');
    var d = $('meta[name="description"]'); if (d) d.setAttribute('content', IG.t(lang, ns + '.description'));
  }
  var dd = $('#lang-dd'), ddBtn = $('.dd-btn', dd), ddList = $('.dd-list', dd);
  function ddOpen(open) { dd.classList.toggle('open', open); ddBtn.setAttribute('aria-expanded', String(open)); if (open) { var cur = $('[aria-selected="true"]', ddList); if (cur) cur.focus(); } }
  ddBtn.addEventListener('click', function () { ddOpen(!dd.classList.contains('open')); });
  function pickLang(o) {
    var from = lang; lang = o.getAttribute('data-lang'); store.set('igudar-lang', lang); applyLang(); ddOpen(false); ddBtn.focus(); onScroll();
    if (LIVE && from !== lang) { history.replaceState(null, '', viewPath(current) + location.hash); IG.track('language_change', { from: from, to: lang }); }
  }
  ddList.addEventListener('click', function (e) { var o = e.target.closest('[data-lang]'); if (o) pickLang(o); });
  ddList.addEventListener('keydown', function (e) {
    var items = $$('[data-lang]', ddList), i = items.indexOf(doc.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (i >= 0) pickLang(items[i]); }
    else if (e.key === 'Escape') { ddOpen(false); ddBtn.focus(); }
  });
  doc.addEventListener('click', function (e) { if (!e.target.closest('#lang-dd')) ddOpen(false); });

  /* ── home simulator: figures from the finance engine; the building lights one chamber per 25,000 MAD ── */
  var range = $('#amount');
  function renderSim(tick) {
    var ticket = IG.ticket(), s = IG.simulate(ticket), txt = IG.simText(lang, s);
    $$('[data-sim]').forEach(function (el) {
      var k = el.getAttribute('data-sim');
      if (el.innerHTML === txt[k]) return;
      el.innerHTML = txt[k];
      if (tick && /^(cash|irr|profit|outlay|amount)$/.test(k)) { el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); }
    });
    var max = Math.max(s.profit, s.profitP, s.bank, 1);
    $$('[data-bar]').forEach(function (el) { el.style.setProperty('--w', Math.max(0, s[el.getAttribute('data-bar')] / max).toFixed(4)); });
    range.value = ticket;
    range.setAttribute('aria-valuetext', IG.mad(ticket, lang, 0));
    range.style.setProperty('--fillp', ((ticket - range.min) / (range.max - range.min) * 100).toFixed(2) + '%');
    $$('#view-home [data-step]').forEach(function (b) {
      var dir = Number(b.getAttribute('data-step'));
      b.disabled = dir < 0 ? ticket <= IG.L.MIN_TICKET_MAD : ticket >= IG.L.MAX_PER_PROJECT_MAD;
      b.style.opacity = b.disabled ? .4 : '';
    });
    if (heroGL) heroGL.setLit(Math.round(ticket / IG.L.MIN_TICKET_MAD));
  }
  range.addEventListener('input', function () { IG.setTicket(Number(range.value)); });
  $$('#view-home [data-step]').forEach(function (b) {
    b.addEventListener('click', function () { IG.setTicket(IG.ticket() + Number(b.getAttribute('data-step')) * IG.L.TICKET_STEP_MAD); });
  });
  var amountT = 0;
  doc.addEventListener('ig:ticket', function () {
    renderSim(true);
    if (current === 'simulator') { clearTimeout(amountT); amountT = setTimeout(function () { IG.track('sim_amount_change', { bucket: IG.bucket(IG.ticket()) }); }, 600); }
  });

  /* ── how it works ── */
  var how = $('.how'), howSteps = $$('.how-step'), howNum = $('.how-num'), howDots = $$('.how-dots li'), stepNow = 0;
  function setStep(i) {
    if (i === stepNow) return; stepNow = i;
    how.setAttribute('data-step', i);
    howSteps.forEach(function (el, k) { el.classList.toggle('on', k === i); });
    howDots.forEach(function (el, k) { el.classList.toggle('on', k === i); });
    howNum.textContent = '0' + (i + 1);
    if (howGL) howGL.setStep(i);
  }

  /* ── scroll ── */
  var flowLine = $('.flow-line'), nodes = $$('.flow > .node'), stops = $$('.stop'), dock = $('.dock'), raf = 0;
  function onScroll() {
    raf = 0;
    var vh = window.innerHeight, max = Math.max(1, root.scrollHeight - vh);
    root.style.setProperty('--page', clamp(window.scrollY / max).toFixed(4));
    root.classList.toggle('scrolled', window.scrollY > 24);
    if (current === 'home') {
      var mid = vh * (window.innerWidth <= 900 ? .7 : .5), best = 0, bd = 1e9;
      howSteps.forEach(function (el, i) { var r = el.getBoundingClientRect(), d = Math.abs((r.top + r.bottom) / 2 - mid); if (d < bd) { bd = d; best = i; } });
      setStep(best);
      var fr = flowLine.getBoundingClientRect();
      if (fr.bottom > -200 && fr.top < vh + 200) {
        var p = reduce.matches ? 1 : clamp((vh * .55 - fr.top) / Math.max(1, fr.height));
        flowLine.style.setProperty('--lp', p.toFixed(4));
        flowLine.style.setProperty('--cy', (p * fr.height).toFixed(1) + 'px');
        var y = fr.top + p * fr.height + 8, on = 0;
        nodes.forEach(function (n, i) { var is = n.getBoundingClientRect().top + 30 <= y; n.classList.toggle('on', is); if (is) on = i + 1; });
        var stop = on <= 1 ? 0 : on <= 4 ? 1 : on <= 6 ? 2 : 3;
        stops.forEach(function (s, i) { s.classList.toggle('on', i <= stop); });
      }
    }
    dock.classList.toggle('show', window.scrollY > vh * .8 && window.scrollY < max - vh * .6);
  }
  function tick() { if (!raf) raf = requestAnimationFrame(onScroll); }
  function scrollToEl(el, instant) {
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: -96, immediate: !!instant, duration: 1.15 });
    else window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 96, behavior: instant || reduce.matches ? 'auto' : 'smooth' });
  }
  function scrollTop() { if (lenis) lenis.scrollTo(0, { immediate: true }); window.scrollTo(0, 0); }

  /* ── enter animations ── */
  var io = null;
  function countUp(el) {
    var end = el.textContent, target = el.getAttribute('data-fact') === 'fact.fee' ? IGF.FEE_GRID.D1_STRUCTURING_HT * 100 : IG.L.MIN_TICKET_MAD, dec = target < 100 ? 1 : 0, t0 = 0;
    function step(now) {
      if (!t0) t0 = now; var k = clamp((now - t0) / 900), e = 1 - Math.pow(1 - k, 3);
      el.textContent = k >= 1 ? end : IG.num(target * e, lang, dec);
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('in'); io.unobserve(e.target);
        if (!reduce.matches) $$('[data-count]', e.target).forEach(countUp);
      });
    }, { rootMargin: '0px 0px 8% 0px' });
  }
  function observe(scope) { if (io) $$('.rv', scope).forEach(function (el) { el.classList.remove('in'); io.observe(el); }); }

  /* ── views: one page at a time, the same violet wipe on every change ── */
  var wipe = $('.wipe'), navLinks = $$('.nav-links a'), swapT = 0;
  wipe.addEventListener('animationend', function () { wipe.classList.remove('run'); });
  function viewEl(id) { return $('#view-' + id); }
  function swap(id) {
    VIEWS.forEach(function (v) { var el = viewEl(v); if (el) el.hidden = v !== id; });
    current = id; root.setAttribute('data-view', id);
    navLinks.forEach(function (a) { var on = a.getAttribute('data-nav') === id; a.classList.toggle('is-here', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    scrollTop();
    var el = viewEl(id);
    observe(el); renderPage(id); liveLinks(); setTitle();
    IG.track('page_view'); if (id === 'simulator') IG.track('sim_view'); if (id === 'calculator') IG.track('calc_view');
    el.classList.remove('view-enter'); void el.offsetWidth; el.classList.add('view-enter');
    window.dispatchEvent(new Event('resize'));
    if (pendingScroll) { var sel = pendingScroll; pendingScroll = null; requestAnimationFrame(function () { scrollToEl($(sel), true); onScroll(); }); }
    onScroll();
  }
  function show(id) {
    if (id === current) { if (pendingScroll) { scrollToEl($(pendingScroll)); pendingScroll = null; } return; }
    clearTimeout(swapT);
    if (current === null || reduce.matches) { swap(id); return; }
    wipe.classList.remove('run'); void wipe.offsetWidth; wipe.classList.add('run');
    swapT = setTimeout(function () { swap(id); }, 330);
  }
  function route() {
    var h = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (!LIVE && VIEWS.indexOf(h) >= 0) { show(h); return; }
    if (h && doc.getElementById(h) && doc.getElementById(h).closest('#view-home')) pendingScroll = '#' + h;
    show(LIVE ? fromPath().view : 'home');
  }
  function go(view) { if (LIVE) { history.pushState(null, '', viewPath(view)); show(view); } else location.hash = view; }
  window.addEventListener(LIVE ? 'popstate' : 'hashchange', route);

  /* ── menu, links ── */
  var menuBtn = $('.menu-btn'), menu = $('#menu');
  function menuOpen(open) { menu.classList.toggle('open', open); menuBtn.setAttribute('aria-expanded', String(open)); }
  menuBtn.addEventListener('click', function () { menuOpen(!menu.classList.contains('open')); });
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') { menuOpen(false); ddOpen(false); } });
  doc.addEventListener('click', function (e) {
    var a = e.target.closest('a'); if (!a) return;
    if (a.closest('#menu')) menuOpen(false);
    if (a.hasAttribute('data-page')) { e.preventDefault(); if (a.getAttribute('data-page') === 'waitlist') IG.openWaitlist(); else IG.proto(a.textContent); return; }
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
    var href = a.getAttribute('href') || '';
    var view = a.getAttribute('data-v') || (href.charAt(0) === '#' && VIEWS.indexOf(href.slice(1)) >= 0 ? href.slice(1) : null);
    var sel = a.getAttribute('data-scroll');
    if (sel) {
      e.preventDefault();
      if (!view) view = current;
      if (view === current) scrollToEl($(sel));
      else { pendingScroll = sel; go(view); }
      return;
    }
    if (!view) return;
    e.preventDefault();
    if (view !== current) go(view);
    else if (lenis) lenis.scrollTo(0, { duration: 1 }); else window.scrollTo({ top: 0, behavior: reduce.matches ? 'auto' : 'smooth' });
  });
  doc.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-track]');
    if (t && /^[a-z0-9_]{1,40}$/.test(t.getAttribute('data-track'))) IG.track('cta_click', { cta: t.getAttribute('data-track') });
  }, true);

  /* ── forms: everything goes to the site's /api/waitlist, exactly like the previous components ── */
  var FORM_EVENT = { beta_application: 1, simulator_interest: 1, waitlist_modal: 1 };
  IG.trackForm = function (el, form) {
    if (!el || !FORM_EVENT[form]) return;
    var viewed = false, started = false;
    if (form !== 'waitlist_modal' && 'IntersectionObserver' in window) {
      var fio = new IntersectionObserver(function (es) { if (!viewed && es.some(function (x) { return x.isIntersecting; })) { viewed = true; IG.track('form_view', { form: form }); fio.disconnect(); } }, { threshold: .3 });
      fio.observe(el);
    }
    el.addEventListener('focusin', function () { if (!started) { started = true; IG.track('form_start', { form: form }); } });
  };
  IG.send = function (form, payload) {
    if (!LIVE) return new Promise(function (ok) { setTimeout(function () { IG.proto(''); ok({ ok: true }); }, 700); });
    var body = { locale: lang }, k, attr = {};
    try { attr = window.IGA && measuring() ? IGA.formAttribution() : { path: location.pathname }; } catch {}
    for (k in payload) body[k] = payload[k];
    for (k in attr) body[k] = attr[k];
    return fetch('/api/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (res) { return res.json().catch(function () { return {}; }).then(function (d) { return res.ok ? { ok: true } : { ok: false, error: d.error }; }); })
      .catch(function () { return { ok: false, error: 'network' }; })
      .then(function (r) {
        if (r.ok) IG.track('form_submit', { form: form });
        else IG.track('form_error', { form: form, code: r.error === 'network' || IG.raw('en', 'beta.errors.' + r.error) ? r.error : 'unknown' });
        return r;
      });
  };
  /* The words for a failed send: the API's code in the visitor's language, else the form's own generic line. */
  IG.errorText = function (generic, network, code) {
    if (code === 'network') return IG.t(lang, network);
    return code && IG.raw(lang, 'beta.errors.' + code) ? IG.t(lang, 'beta.errors.' + code) : IG.t(lang, generic);
  };

  /* ── waitlist dialog (the previous site's modal) ── */
  var wl = $('#waitlist'), wlForm = $('#wl-form'), wlMsg = $('#wl-msg'), wlBtn = $('#wl-submit'), wlLast = null;
  function wlEsc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  IG.openWaitlist = function () {
    wlLast = doc.activeElement; wlForm.hidden = false; $('#wl-done').hidden = true; wlMsg.textContent = ''; wlBtn.disabled = false;
    if (wl.showModal) wl.showModal(); else wl.setAttribute('open', '');
    if (lenis) lenis.stop();
    IG.track('form_view', { form: 'waitlist_modal' });
    $('#wl-email').focus();
  };
  function wlClose() { if (wl.close) wl.close(); else wl.removeAttribute('open'); }
  wl.addEventListener('close', function () { if (lenis) lenis.start(); if (wlLast && wlLast.focus) wlLast.focus(); });
  wl.addEventListener('click', function (e) { if (e.target === wl || e.target.closest('[data-wl-close]')) wlClose(); });
  IG.trackForm(wlForm, 'waitlist_modal');
  wlForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('#wl-email'), consent = $('#wl-consent');
    if (!email.value.trim() || !email.checkValidity()) { email.setAttribute('aria-invalid', 'true'); email.focus(); return; }
    email.removeAttribute('aria-invalid');
    if (!consent.checked) { wlMsg.textContent = IG.t(lang, 'beta.form.errors.consent'); consent.focus(); return; }
    wlBtn.disabled = true; wlBtn.textContent = IG.t(lang, 'beta.waitlist.joining'); wlMsg.textContent = '';
    IG.send('waitlist_modal', { email: email.value.trim(), honeypot: $('#wl-website').value, consentAt: new Date().toISOString() }).then(function (r) {
      wlBtn.disabled = false; wlBtn.textContent = IG.t(lang, 'beta.waitlist.modal.submit');
      if (!r.ok) { wlMsg.textContent = IG.errorText('beta.waitlist.genericError', 'beta.waitlist.networkError', r.error); return; }
      $('#wl-done-body').innerHTML = IG.t(lang, 'beta.waitlist.modal.successBody', { email: wlEsc(email.value.trim()) });
      wlForm.hidden = true; $('#wl-done').hidden = false; $('#wl-done').focus();
      email.value = ''; consent.checked = false;
    });
  });

  /* ── cookie consent: language, theme and this choice are necessary storage; measurement waits for "Accept" ── */
  var consentBox = $('#consent');
  function consentOpen(on) { consentBox.hidden = !on; root.classList.toggle('consent-open', on); }
  function consentSet(v) {
    var was = measuring(); store.set('igudar-consent', v); consentOpen(false);
    if (!LIVE || !window.IGA) return;
    if (v === 'granted' && !was) { try { IGA.startAnalytics(); } catch {} IG.track('page_view'); }
    if (v === 'denied' && was) { try { IGA.stopAnalytics(); IGA.forgetVisitor(); } catch {} }
  }
  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-consent], [data-consent-open]'); if (!b) return;
    if (b.hasAttribute('data-consent-open')) consentOpen(true); else consentSet(b.getAttribute('data-consent'));
  });

  /* ── beta line: closing it hides it on this browser ── */
  $('.topbar-x').addEventListener('click', function () { store.set('igudar-bar', 'off'); root.classList.add('no-bar'); });

  /* ── pointer ── */
  if (fine.matches) {
    window.addEventListener('pointermove', function (e) {
      if (reduce.matches) return;
      root.style.setProperty('--mx', (e.clientX / window.innerWidth * 2 - 1).toFixed(3));
      root.style.setProperty('--my', (e.clientY / window.innerHeight * 2 - 1).toFixed(3));
    }, { passive: true });
    doc.addEventListener('pointermove', function (e) {
      var el = e.target.closest && e.target.closest('[data-spot]');
      if (el) { var r = el.getBoundingClientRect(); el.style.setProperty('--sx', (e.clientX - r.left) + 'px'); el.style.setProperty('--sy', (e.clientY - r.top) + 'px'); }
      var t = !reduce.matches && e.target.closest && e.target.closest('[data-tilt]');
      if (t) { var q = t.getBoundingClientRect(); t.style.setProperty('--tx', ((e.clientX - q.left) / q.width * 2 - 1).toFixed(3)); t.style.setProperty('--ty', ((e.clientY - q.top) / q.height * 2 - 1).toFixed(3)); }
    }, { passive: true });
    $$('[data-tilt]').forEach(function (el) { el.addEventListener('pointerleave', function () { el.style.setProperty('--tx', 0); el.style.setProperty('--ty', 0); }); });
  }

  /* ── start ── */
  function setMotion() { root.classList.toggle('motion', !reduce.matches); }
  setMotion(); if (reduce.addEventListener) reduce.addEventListener('change', setMotion);
  applyTheme();
  if (LIVE && window.IGA && measuring()) { try { IGA.startAnalytics(); } catch {} }
  consentOpen(!store.get('igudar-consent'));
  if (LIVE && fromPath().lang !== (lang === 'en' ? null : lang)) history.replaceState(null, '', viewPath(fromPath().view) + location.hash);
  if (window.IGPAGES) VIEWS.forEach(function (id) { var p = IGPAGES[id]; if (p && p.init) { try { p.init(viewEl(id)); } catch (e) { console.error('init ' + id, e); } } });
  applyLang();
  window.addEventListener('scroll', tick, { passive: true });
  window.addEventListener('resize', tick);
  route();

  /* Smooth inertial scrolling for wheel and trackpad; touch keeps the native feel. */
  if (window.Lenis && !reduce.matches && fine.matches) {
    try {
      lenis = new Lenis({ lerp: .085, smoothWheel: true, wheelMultiplier: 1 });
      var loop = function (t) { lenis.raf(t); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    } catch { lenis = null; }
  }

  /* The 3D layer starts after first paint; the page is complete without it. */
  function startGL() {
    if (!window.IGGL || !IGGL.ok) return;
    try {
      IGGL.background($('#bg')); if (IGGL.setTheme) IGGL.setTheme(theme);
      heroGL = IGGL.granary($('#c-hero'), { view: 'hero' });
      if (heroGL) { $('.stage').classList.add('gl-on'); heroGL.setLit(Math.round(IG.ticket() / IG.L.MIN_TICKET_MAD)); }
      howGL = IGGL.granary($('#c-how'), { view: 0 });
      if (howGL) { $('.how-panel').classList.add('gl-on'); howGL.setStep(stepNow); }
    } catch { /* keep the static page */ }
  }
  if ('requestIdleCallback' in window) requestIdleCallback(startGL, { timeout: 1200 }); else setTimeout(startGL, 200);
})();
