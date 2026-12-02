/* Closed beta: page head, details, application form (prototype: nothing is sent), direct access. */
IGPAGES["beta"] = (function () {
  var REGISTER_URL = 'https://app.igudar.tech/auth/register';
  var FIELD_ORDER = ['firstName', 'email', 'location', 'ticketBucket', 'experience', 'consent'];
  var TEXT_FIELDS = ['firstName', 'email', 'location'];
  /* Value ids of the source form (lib/waitlist-validation BETA_TICKET_BUCKETS / BETA_EXPERIENCE_LEVELS). */
  var BUCKETS = ['25-50k', '50-100k', '100-250k', '250k-plus', 'not-sure'];
  var LEVELS = ['new', 'some', 'experienced'];
  var TOP_BUCKET_FLOOR_MAD = 250000;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  var root, form, done, submitBtn, submitLabel, live;
  var state = { ticketBucket: '', experience: '', status: 'idle', errors: {}, timer: 0 };

  function $(id) { return document.getElementById('beta-' + id); }
  function lang() { return IG.lang(); }

  /* Bucket boundaries in MAD; the first starts at the minimum ticket, read from the engine. */
  function bounds(b) {
    var min = IG.L.MIN_TICKET_MAD;
    return { '25-50k': [min, 50000], '50-100k': [50000, 100000], '100-250k': [100000, 250000] }[b];
  }
  function bucketLabel(l, b) {
    if (b === 'not-sure') return IG.t(l, 'beta.form.buckets.not-sure');
    if (b === '250k-plus') return IG.t(l, 'beta.form.buckets.250k-plus', { amount: IG.mad(TOP_BUCKET_FLOOR_MAD, l, 0) });
    var r = bounds(b);
    // The first bucket spells the currency twice, because the minimum ticket stands on its own (as the source does).
    var from = b === '25-50k' ? IG.mad(r[0], l, 0) : IG.num(r[0], l, 0);
    return IG.t(l, 'beta.form.buckets.' + b, { from: from, to: IG.mad(r[1], l, 0) });
  }

  /* Radio cards, rebuilt for the language; the chosen value survives. */
  function buildOptions(l) {
    fillGroup('ticketBucket', BUCKETS, function (b) { return bucketLabel(l, b); });
    fillGroup('experience', LEVELS, function (x) { return IG.t(l, 'beta.form.experience.' + x); });
  }
  function fillGroup(field, ids, label) {
    var box = $(field + '-opts'), hadFocus = box.contains(document.activeElement) ? document.activeElement.value : null;
    box.textContent = '';
    ids.forEach(function (v, i) {
      var id = 'beta-' + field + '-' + v;
      var lab = document.createElement('label');
      lab.className = 'bopt';
      lab.setAttribute('for', id);
      var inp = document.createElement('input');
      inp.type = 'radio'; inp.name = field; inp.value = v; inp.id = id; inp.className = 'bopt-in';
      if (i === 0) inp.setAttribute('data-first', '');
      if (state[field] === v) inp.checked = true;
      inp.required = true;
      var dot = document.createElement('span'); dot.className = 'bopt-dot'; dot.setAttribute('aria-hidden', 'true');
      var txt = document.createElement('span'); txt.className = 'bopt-t'; txt.textContent = label(v);
      lab.appendChild(inp); lab.appendChild(dot); lab.appendChild(txt);
      box.appendChild(lab);
    });
    syncInvalid(field);
    if (hadFocus) { var f = box.querySelector('input[value="' + hadFocus + '"]'); if (f) f.focus(); }
  }

  function value(f) {
    if (f === 'consent') return $('consent').checked;
    if (f === 'ticketBucket' || f === 'experience') return state[f];
    return $(f).value;
  }
  function check(f) {
    var v = value(f);
    switch (f) {
      case 'email': return EMAIL_RE.test(String(v).trim());
      case 'consent': return v === true;
      default: return String(v).trim() !== '';
    }
  }

  /* Field -> its focus target and the element(s) that carry aria-invalid. */
  function focusTarget(f) {
    if (f === 'ticketBucket' || f === 'experience') {
      var box = $(f + '-opts');
      return box.querySelector('input:checked') || box.querySelector('input[data-first]');
    }
    return $(f);
  }
  function describedBy(f) {
    var base = { ticketBucket: 'beta-ticketBucket-ph beta-amount-hint', experience: 'beta-experience-ph' }[f] || '';
    return ((state.errors[f] ? 'beta-' + f + '-error ' : '') + base).trim();
  }
  function syncInvalid(f) {
    var bad = !!state.errors[f];
    var wrap = root.querySelector('[data-field="' + f + '"]');
    if (wrap) wrap.classList.toggle('is-invalid', bad);
    var targets = (f === 'ticketBucket' || f === 'experience') ? [$(f + '-group')].concat([].slice.call($(f + '-opts').querySelectorAll('input'))) : [$(f)];
    targets.forEach(function (el) {
      if (bad) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    });
    var d = describedBy(f);
    var main = (f === 'ticketBucket' || f === 'experience') ? $(f + '-group') : $(f);
    if (d) main.setAttribute('aria-describedby', d); else main.removeAttribute('aria-describedby');
    var err = $(f + '-error');
    if (bad) {
      err.innerHTML = '<svg aria-hidden="true"><use href="#i-info"/></svg><span></span>';
      err.lastChild.textContent = IG.t(lang(), 'beta.form.errors.' + f);
      err.hidden = false;
    } else { err.textContent = ''; err.hidden = true; }
  }
  function setError(f, bad) {
    if (bad) state.errors[f] = true; else delete state.errors[f];
    syncInvalid(f);
  }
  /* Re-check a field that already shows an error, so the message leaves as soon as it is fixed. */
  function recheck(f) { if (state.errors[f] && check(f)) setError(f, false); }

  function setStatus(s) {
    state.status = s;
    var sending = s === 'sending';
    submitBtn.disabled = sending;
    submitBtn.classList.toggle('is-sending', sending);
    form.setAttribute('aria-busy', sending ? 'true' : 'false');
    submitLabel.textContent = IG.t(lang(), sending ? 'beta.form.sending' : 'beta.form.submit');
    live.textContent = sending ? IG.t(lang(), 'beta.form.sending') : '';
    var isDone = s === 'done';
    form.hidden = isDone;
    done.hidden = !isDone;
    root.querySelector('.bform-card').classList.toggle('is-done', isDone);
  }

  function onSubmit(e) {
    e.preventDefault();
    if (state.status === 'sending') return;
    var first = null;
    FIELD_ORDER.forEach(function (f) {
      var ok = check(f);
      setError(f, !ok);
      if (!ok && !first) first = f;
    });
    if (first) {
      var t = focusTarget(first);
      if (t) t.focus();
      return;
    }
    setStatus('sending');
    $('form-error').textContent = '';
    IG.send('beta_application', {
      email: $('email').value.trim(), honeypot: $('website').value, source: 'beta',
      firstName: $('firstName').value.trim(), location: $('location').value.trim(),
      ticketBucket: state.ticketBucket, experience: state.experience, consentAt: new Date().toISOString()
    }).then(function (r) {
      if (!r.ok) { setStatus('idle'); $('form-error').textContent = IG.errorText('beta.form.genericError', 'beta.form.networkError', r.error); return; }
      IG.track('beta_apply', { ticket_bucket: state.ticketBucket, experience: state.experience });
      setStatus('done');
      // Focus moves to the confirmation, which also brings it into view (the form above it is gone).
      root.querySelector('.bform-card').scrollIntoView({ block: 'start' });
      done.focus({ preventScroll: true });
    });
  }

  function init(r) {
    root = r;
    form = $('form'); done = $('done'); submitBtn = $('submit'); submitLabel = $('submit-label'); live = $('live');
    form.addEventListener('submit', onSubmit);
    IG.trackForm(form, 'beta_application');

    TEXT_FIELDS.forEach(function (f) {
      var el = $(f);
      el.addEventListener('input', function () { recheck(f); });
      // Inline check on leaving a field the visitor has typed in (an empty, untouched field is only flagged on submit).
      el.addEventListener('blur', function () {
        if (el.value.trim() !== '' || state.errors[f]) setError(f, !check(f));
      });
    });
    $('consent').addEventListener('change', function () { recheck('consent'); });
    ['ticketBucket', 'experience'].forEach(function (f) {
      $(f + '-opts').addEventListener('change', function (e) {
        if (e.target && e.target.name === f) { state[f] = e.target.value; recheck(f); }
      });
    });
  }

  function render(l) {
    buildOptions(l);
    FIELD_ORDER.forEach(syncInvalid);
    submitLabel.textContent = IG.t(l, state.status === 'sending' ? 'beta.form.sending' : 'beta.form.submit');
    done.querySelector('a').href = REGISTER_URL;
  }

  return { init: init, render: render };
})();
