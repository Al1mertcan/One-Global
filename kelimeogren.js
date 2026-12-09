/* Hemcan — Kelime öğren. İlerleme yalnızca bu telefonda ("one-vocab") saklanır; hiçbir şey sunucuya gönderilmez.
   Yöntem: günlük yeni kelime hedefi (5/10/15/20) + aralıklı tekrar (Leitner kutuları) + çoktan seçmeli mini sınav. */
(function () {
  'use strict';
  var WB = window.WB, $ = WB.$, t = WB.t, KEY = 'one-vocab', DATA = window.VOCAB_DATA || [];
  var TARGETS = ['en', 'de', 'fr', 'es', 'it', 'ar'];
  var SOURCES = ['tr', 'en', 'de', 'fr', 'es', 'it', 'ar'];
  var GOALS = [5, 10, 15, 20];
  var INTERVALS = [1, 1, 3, 7, 14, 30, 60];
  var TTS = { en: 'en-US', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', ar: 'ar-SA', tr: 'tr-TR' };
  var CAT_KEYS = ['greet', 'num', 'fam', 'food', 'drink', 'body', 'home', 'animal', 'color', 'time', 'travel', 'place', 'verb', 'adj', 'nature', 'cloth', 'health', 'work', 'q'];

  var S = WB.load(KEY, null);
  if (!S || typeof S !== 'object' || !S.v) {
    var ui = WB.lang();
    S = { v: 1, lang: 'en', src: SOURCES.indexOf(ui) >= 0 ? ui : 'tr', goal: 10, prog: {}, today: null, days: {} };
    if (S.src === 'en') S.lang = 'de';
  }
  S.prog = S.prog || {}; S.days = S.days || {};
  if (S.lang === S.src) S.lang = S.src === 'en' ? 'de' : 'en';
  function save() { WB.save(KEY, S); }
  function P() { return (S.prog[S.lang] = S.prog[S.lang] || {}); }

  var mode = 'home', queue = [], qi = 0, flipped = false, score = 0, quizKind = 'new', answered = false;
  var view = $('view');
  var hasTts = 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';

  function word(c, lang) { return lang === 'ar' ? c.ar : c[lang]; }
  function translit(c, lang) { return lang === 'ar' ? c.arr : ''; }
  function langName(l) { return t('voL_' + l); }
  function speak(text, lang) {
    if (!hasTts) return;
    try {
      window.speechSynthesis.cancel();
      var u = new window.SpeechSynthesisUtterance(String(text).replace(/\s*\(.*?\)\s*/g, ' ').replace(/[\/…]/g, ' ').trim());
      u.lang = TTS[lang] || 'en-US'; u.rate = 0.9; window.speechSynthesis.speak(u);
    } catch (e) {}
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function byId(id) { return DATA[id]; }

  function dueIds() {
    var td = WB.today(), p = P();
    return Object.keys(p).filter(function (id) { return p[id].d <= td; }).map(Number).sort(function (a, b) { return p[a].d < p[b].d ? -1 : 1; }).slice(0, 20);
  }
  function learnedCount() { return Object.keys(P()).length; }
  function masteredCount() { var p = P(); return Object.keys(p).filter(function (k) { return p[k].b >= 5; }).length; }
  function planToday() {
    var td = WB.today(), p = P();
    var T = S.today;
    if (T && T.date === td && T.lang === S.lang && (T.seen || T.ids.length === S.goal)) return T;
    var ids = [];
    for (var i = 0; i < DATA.length && ids.length < S.goal; i++) if (!p[i]) ids.push(i);
    S.today = { date: td, lang: S.lang, ids: ids, seen: false, done: false };
    save(); return S.today;
  }
  function streak() { return WB.streak(function (k) { return !!S.days[k]; }); }
  function doneToday() { var T = S.today; return !!(T && T.date === WB.today() && T.lang === S.lang && T.done); }

  /* ---------- ortak parçalar ---------- */
  function card(extra) { return WB.el('section', 'rounded-[24px] border border-border bg-card p-4 ' + (extra || '')); }
  function btn(label, cls, fn) { var b = WB.el('button', 'h-12 w-full rounded-theme text-sm font-bold ' + cls, label); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function chip(label, on, fn, rtl) {
    var b = WB.el('button', 'shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ' + (on ? 'border-primary bg-primary/20 text-primary' : 'border-border bg-input text-card-foreground'), label);
    b.type = 'button'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.addEventListener('click', fn); return b;
  }
  function stat(label, val, cls) {
    var d = WB.el('div', 'rounded-[18px] border border-border bg-card p-3');
    d.appendChild(WB.el('p', 'text-[11px] font-semibold text-muted-foreground', label));
    d.appendChild(WB.el('p', 'mt-1 font-heading text-xl font-bold ' + (cls || ''), String(val)));
    return d;
  }
  function wordBlock(c, lang, big) {
    var box = WB.el('div', 'text-center');
    var w = WB.el('p', 'font-heading font-bold break-words ' + (big ? 'text-3xl' : 'text-xl'), word(c, lang));
    if (lang === 'ar') { w.setAttribute('dir', 'rtl'); w.setAttribute('lang', 'ar'); w.className += ' leading-[1.6]'; }
    box.appendChild(w);
    var tr = translit(c, lang);
    if (tr) box.appendChild(WB.el('p', 'mt-1 text-sm text-muted-foreground', tr));
    return box;
  }
  function speakBtn(c, lang) {
    if (!hasTts) return null;
    var b = WB.el('button', 'mx-auto mt-3 flex h-11 items-center gap-2 rounded-full border border-border bg-input px-4 text-xs font-bold text-card-foreground');
    b.type = 'button'; b.setAttribute('aria-label', t('voListen'));
    var ic = document.createElement('iconify-icon'); ic.setAttribute('icon', 'lucide:volume-2'); ic.className = 'text-base'; b.appendChild(ic);
    b.appendChild(document.createTextNode(t('voListen')));
    b.addEventListener('click', function (e) { e.stopPropagation(); speak(word(c, lang), lang); });
    return b;
  }

  /* ---------- ana ekran ---------- */
  function renderHome() {
    mode = 'home'; view.innerHTML = '';
    var T = planToday(), due = dueIds(), done = doneToday();

    var c1 = card();
    c1.appendChild(WB.el('p', 'text-[11px] font-semibold text-muted-foreground', t('voTarget')));
    var r1 = WB.el('div', '-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1');
    TARGETS.forEach(function (l) { r1.appendChild(chip(langName(l), S.lang === l, function () { if (S.src === l) S.src = S.lang; S.lang = l; save(); renderHome(); })); });
    c1.appendChild(r1);
    c1.appendChild(WB.el('p', 'mt-3 text-[11px] font-semibold text-muted-foreground', t('voSource')));
    var r2 = WB.el('div', '-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1');
    SOURCES.forEach(function (l) { r2.appendChild(chip(langName(l), S.src === l, function () { if (S.lang === l) S.lang = S.src; S.src = l; save(); renderHome(); })); });
    c1.appendChild(r2);
    c1.appendChild(WB.el('p', 'mt-3 text-[11px] font-semibold text-muted-foreground', t('voGoal')));
    var r3 = WB.el('div', 'mt-2 grid grid-cols-4 gap-2');
    GOALS.forEach(function (g) {
      var b = WB.el('button', 'h-11 rounded-theme border text-sm font-bold ' + (S.goal === g ? 'border-primary bg-primary/20 text-primary' : 'border-border bg-input text-card-foreground'), String(g));
      b.type = 'button'; b.setAttribute('aria-pressed', S.goal === g ? 'true' : 'false');
      b.addEventListener('click', function () { S.goal = g; if (S.today && !S.today.seen) S.today = null; save(); renderHome(); });
      r3.appendChild(b);
    });
    c1.appendChild(r3);
    if (S.today && S.today.seen) c1.appendChild(WB.el('p', 'mt-2 text-[11px] text-muted-foreground', t('voGoalNote')));
    view.appendChild(c1);

    var g = WB.el('div', 'mt-3 grid grid-cols-3 gap-2');
    g.appendChild(stat(t('voStatLearned'), learnedCount() + ' / ' + DATA.length, 'text-primary'));
    g.appendChild(stat(t('voStatDue'), due.length, due.length ? 'text-chart5' : ''));
    g.appendChild(stat(t('voStatStreak'), streak(), 'text-success'));
    view.appendChild(g);
    if (window.ONE_ENGAGE) window.ONE_ENGAGE.setShare(g, 'vocab', streak() >= 2 ? streak() : 0);

    var act = WB.el('div', 'mt-3 space-y-2');
    if (!T.ids.length && !done) {
      act.appendChild(WB.el('p', 'rounded-[18px] border border-success/30 bg-success/10 p-3 text-sm font-semibold text-success', t('voAllWords')));
    } else if (done) {
      act.appendChild(WB.el('p', 'rounded-[18px] border border-success/30 bg-success/10 p-3 text-sm font-semibold text-success', t('voDoneToday', { n: T.ids.length })));
    } else {
      act.appendChild(btn(t('voStartLearn', { n: T.ids.length }), 'bg-primary text-primary-foreground', startLearn));
    }
    if (due.length) act.appendChild(btn(t('voReview', { n: due.length }), 'border border-border bg-input text-card-foreground', startReview));
    else act.appendChild(WB.el('p', 'text-center text-[11px] text-muted-foreground', t('voNoReview')));
    view.appendChild(act);

    // Öğrendiklerim
    var ids = Object.keys(P()).map(Number).sort(function (a, b) { return a - b; });
    if (ids.length) {
      var det = WB.el('details', 'mt-4 rounded-[20px] border border-border bg-card/70 p-4');
      det.appendChild(WB.el('summary', 'cursor-pointer text-sm font-bold', t('voMyWords') + ' (' + ids.length + ')'));
      var ul = WB.el('div', 'mt-3 divide-y divide-border');
      ids.slice().reverse().forEach(function (id) {
        var c = byId(id), row = WB.el('div', 'flex items-center justify-between gap-3 py-2');
        var l = WB.el('div', 'min-w-0'); var w = WB.el('p', 'truncate text-sm font-bold', word(c, S.lang)); if (S.lang === 'ar') w.setAttribute('dir', 'rtl'); l.appendChild(w);
        l.appendChild(WB.el('p', 'truncate text-[11px] text-muted-foreground', word(c, S.src) + (translit(c, S.src) ? ' · ' + translit(c, S.src) : '')));
        row.appendChild(l);
        var lv = Math.min(5, P()[id].b);
        row.appendChild(WB.el('span', 'shrink-0 text-[11px] font-semibold text-chart5', '★'.repeat(lv) + '☆'.repeat(5 - lv)));
        ul.appendChild(row);
      });
      det.appendChild(ul); view.appendChild(det);
    }
  }

  /* ---------- öğrenme kartları ---------- */
  function startLearn() { var T = planToday(); queue = T.ids.slice(); qi = 0; flipped = false; T.seen = true; save(); renderCard(); }
  function renderCard() {
    mode = 'learn'; view.innerHTML = '';
    var id = queue[qi], c = byId(id);
    var top = WB.el('div', 'flex items-center justify-between');
    top.appendChild(WB.el('span', 'text-xs font-semibold text-muted-foreground', t('voCardOf', { i: qi + 1, n: queue.length })));
    var cat = WB.el('span', 'rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground', t('voCat_' + c.cat)); top.appendChild(cat);
    view.appendChild(top);
    var bar = WB.el('div', 'mt-2 h-1.5 overflow-hidden rounded-full bg-muted'); var fill = WB.el('div', 'h-full bg-primary'); fill.style.width = Math.round(100 * (qi + 1) / queue.length) + '%'; bar.appendChild(fill); view.appendChild(bar);

    var k = card('mt-3 cursor-pointer select-none py-8'); k.setAttribute('role', 'button'); k.setAttribute('tabindex', '0'); k.setAttribute('aria-label', t('voFlip'));
    k.appendChild(wordBlock(c, S.lang, true));
    var sp = speakBtn(c, S.lang); if (sp) k.appendChild(sp);
    var back = WB.el('div', 'mt-5 border-t border-border pt-4 ' + (flipped ? '' : 'hidden'));
    back.appendChild(WB.el('p', 'mb-1 text-center text-[11px] font-semibold text-muted-foreground', langName(S.src)));
    back.appendChild(wordBlock(c, S.src, false));
    k.appendChild(back);
    if (!flipped) k.appendChild(WB.el('p', 'mt-5 text-center text-xs font-semibold text-primary', t('voFlip')));
    function flip() { if (flipped) return; flipped = true; renderCard(); }
    k.addEventListener('click', flip); k.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
    view.appendChild(k);

    var nav = WB.el('div', 'mt-3 grid grid-cols-2 gap-2');
    var prev = btn(t('voPrev'), 'border border-border bg-input text-card-foreground', function () { if (qi > 0) { qi--; flipped = false; renderCard(); } });
    if (qi === 0) { prev.disabled = true; prev.className += ' opacity-40'; }
    var last = qi === queue.length - 1;
    var next = btn(last ? t('voStartQuiz') : t('voNext'), 'bg-primary text-primary-foreground', function () {
      if (last) startQuiz(queue.slice(), 'new'); else { qi++; flipped = false; renderCard(); }
    });
    nav.appendChild(prev); nav.appendChild(next); view.appendChild(nav);
    view.appendChild(btn(t('voBackHome'), 'mt-2 text-xs text-muted-foreground', renderHome));
  }

  /* ---------- sınav ---------- */
  function startReview() { startQuiz(dueIds(), 'review'); }
  function startQuiz(ids, kind) {
    quizKind = kind; queue = shuffle(ids.slice()); qi = 0; score = 0; answered = false; renderQuiz();
  }
  function renderQuiz() {
    mode = 'quiz'; view.innerHTML = '';
    if (qi >= queue.length) return finishQuiz();
    var id = queue[qi], c = byId(id), p = P()[id] || { b: 0 };
    // yön: yeni kelimede hedef→anlam; tekrarda kutu ≥2 ise anlam→hedef
    var rev = quizKind === 'review' && p.b >= 2 && qi % 2 === 1;
    var qLang = rev ? S.src : S.lang, aLang = rev ? S.lang : S.src;
    var correct = word(c, aLang), opts = [correct], seen = {}; seen[correct] = 1;
    var pool = shuffle(DATA.slice());
    for (var i = 0; i < pool.length && opts.length < 4; i++) { var w = word(pool[i], aLang); if (!seen[w]) { seen[w] = 1; opts.push(w); } }
    shuffle(opts);

    var top = WB.el('div', 'flex items-center justify-between');
    top.appendChild(WB.el('span', 'text-xs font-semibold text-muted-foreground', t('voCardOf', { i: qi + 1, n: queue.length })));
    top.appendChild(WB.el('span', 'text-xs font-semibold text-success', t('voScore', { n: score })));
    view.appendChild(top);
    var bar = WB.el('div', 'mt-2 h-1.5 overflow-hidden rounded-full bg-muted'); var fill = WB.el('div', 'h-full bg-chart2'); fill.style.width = Math.round(100 * qi / queue.length) + '%'; bar.appendChild(fill); view.appendChild(bar);

    var k = card('mt-3 py-6');
    k.appendChild(WB.el('p', 'mb-2 text-center text-[11px] font-semibold text-muted-foreground', t(rev ? 'voQuizQ2' : 'voQuizQ')));
    k.appendChild(wordBlock(c, qLang, true));
    var sp = speakBtn(c, S.lang); if (sp && !rev) k.appendChild(sp);
    view.appendChild(k);

    var list = WB.el('div', 'mt-3 space-y-2'); var fb = WB.el('p', 'mt-3 min-h-[1.5rem] text-center text-sm font-bold'); fb.setAttribute('aria-live', 'polite');
    answered = false;
    opts.forEach(function (o) {
      var b = WB.el('button', 'min-h-[3rem] w-full rounded-theme border border-border bg-input px-3 py-2 text-sm font-semibold text-card-foreground', o);
      if (aLang === 'ar') { b.setAttribute('dir', 'rtl'); b.setAttribute('lang', 'ar'); b.className += ' text-base'; }
      b.type = 'button';
      b.addEventListener('click', function () {
        if (answered) return; answered = true;
        var ok = o === correct;
        var kids = list.children;
        for (var j = 0; j < kids.length; j++) { kids[j].disabled = true; if (kids[j].textContent === correct) kids[j].className = kids[j].className.replace('border-border bg-input', 'border-success bg-success/20'); }
        if (!ok) b.className = b.className.replace('border-border bg-input', 'border-destructive bg-destructive/20');
        if (ok) { score++; fb.className += ' text-success'; fb.textContent = t('voCorrect'); WB.vibrate(10); } else { fb.className += ' text-destructive'; fb.textContent = t('voWrong', { a: correct }); WB.vibrate([30, 40, 30]); }
        grade(id, ok);
        var nx = btn(qi === queue.length - 1 ? t('voFinish') : t('voNext'), 'mt-3 bg-primary text-primary-foreground', function () { qi++; renderQuiz(); });
        view.appendChild(nx);
        try { nx.focus({ preventScroll: true }); } catch (e) {}
      });
      list.appendChild(b);
    });
    view.appendChild(list); view.appendChild(fb);
  }
  function grade(id, ok) {
    var p = P(), td = WB.today(), r = p[id];
    if (!r) r = p[id] = { b: 0, d: td };
    if (quizKind === 'new') { r.b = ok ? 1 : 0; r.d = WB.addDays(td, 1); }
    else if (ok) { r.b = Math.min(6, r.b + 1); r.d = WB.addDays(td, INTERVALS[r.b]); }
    else { r.b = 0; r.d = WB.addDays(td, 1); }
    save();
  }
  function finishQuiz() {
    var td = WB.today();
    if (quizKind === 'new') { if (S.today) S.today.done = true; S.days[td] = (S.days[td] || 0) + queue.length; var cut = WB.addDays(td, -400); Object.keys(S.days).forEach(function (k) { if (k < cut) delete S.days[k]; }); }
    save(); view.innerHTML = '';
    var k = card('py-8 text-center');
    k.appendChild(WB.el('p', 'font-heading text-4xl font-bold text-success', score + ' / ' + queue.length));
    k.appendChild(WB.el('p', 'mt-2 text-sm text-muted-foreground', t(quizKind === 'new' ? 'voResultNew' : 'voResultReview')));
    view.appendChild(k);
    view.appendChild(btn(t('voBackHome'), 'mt-3 bg-primary text-primary-foreground', renderHome));
    WB.vibrate([40, 40, 80]);
    if (window.ONE_ENGAGE && quizKind === 'new') window.ONE_ENGAGE.milestone('vocab');
  }

  window.addEventListener('one-lang-changed', function () { if (mode === 'home') renderHome(); else if (mode === 'learn') renderCard(); });
  renderHome();
})();
