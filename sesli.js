/* Hemcan — Sesli kitap. Kaynak: LibriVox (kamu malı), ses dosyaları archive.org'da. Konum yalnızca bu telefonda ("one-audio") saklanır. */
(function () {
  'use strict';
  var WB = window.WB, $ = WB.$, t = WB.t, KEY = 'one-audio', API = '/api/audiobook';
  var S = WB.load(KEY, null); if (!S || typeof S !== 'object') S = { v: 1, pos: {}, last: null, rate: 1 };
  S.pos = S.pos || {}; if (!S.rate) S.rate = 1;
  function save() { WB.save(KEY, S); }
  var view = $('view'), aud = $('aud');
  var catalog = null, langFilter = 'all', cur = null, tracks = [], ci = 0, searchRes = null, searchTimer = null, lastSave = 0, loadErr = false;
  var RATES = [0.75, 1, 1.25, 1.5, 2];

  function jget(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); }); }
  function dur(s) { s = Math.max(0, Math.round(s)); var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? h + ' ' + t('seHr') + ' ' + m + ' ' + t('seMin') : m + ' ' + t('seMin'); }
  function btn(label, cls, fn) { var b = WB.el('button', cls, label); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function icon(name, cls) { var i = document.createElement('iconify-icon'); i.setAttribute('icon', 'lucide:' + name); i.className = cls || 'text-xl'; return i; }
  function iconBtn(name, label, fn, cls) {
    var b = WB.el('button', cls || 'flex h-12 w-12 items-center justify-center rounded-full border border-border bg-input text-card-foreground'); b.type = 'button'; b.setAttribute('aria-label', label); b.appendChild(icon(name)); b.addEventListener('click', fn); return b;
  }

  /* ---------- liste ---------- */
  function loadCatalog() {
    if (catalog) return Promise.resolve();
    loadErr = false;
    return jget(API + '?ids=' + (window.AUDIO_CATALOG || []).join(',')).then(function (j) { catalog = j.books || []; }).catch(function () { loadErr = true; catalog = []; });
  }
  function langLabel(l) { return l || '?'; }
  function bookRow(b) {
    var r = WB.el('button', 'flex w-full items-center gap-3 rounded-[20px] border border-border bg-card p-3 text-left'); r.type = 'button';
    var ic = WB.el('div', 'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-chart4/15 text-chart4'); ic.appendChild(icon('book-open')); r.appendChild(ic);
    var m = WB.el('div', 'min-w-0 flex-1');
    m.appendChild(WB.el('p', 'truncate text-sm font-bold', b.title));
    m.appendChild(WB.el('p', 'truncate text-[11px] text-muted-foreground', (b.author || t('seUnknown')) + ' · ' + langLabel(b.language) + (b.secs ? ' · ' + dur(b.secs) : '')));
    var p = S.pos[b.id]; if (p) m.appendChild(WB.el('p', 'text-[11px] font-semibold text-primary', t('seResume', { n: p.ch + 1 })));
    r.appendChild(m); r.addEventListener('click', function () { openBook(b); }); return r;
  }
  function renderList() {
    cur = null; view.innerHTML = '';
    if (S.last) {
      var lb = S.last, c = WB.el('button', 'mb-3 flex w-full items-center gap-3 rounded-[20px] border border-primary/40 bg-primary/10 p-3 text-left'); c.type = 'button';
      c.appendChild(icon('play-circle', 'text-3xl text-primary'));
      var m = WB.el('div', 'min-w-0 flex-1'); m.appendChild(WB.el('p', 'text-[11px] font-semibold text-primary', t('seContinue'))); m.appendChild(WB.el('p', 'truncate text-sm font-bold', lb.title)); c.appendChild(m);
      c.addEventListener('click', function () { openBook(lb); }); view.appendChild(c);
    }
    var inp = WB.el('input', 'h-12 w-full rounded-theme border border-border bg-input px-3 text-sm text-foreground outline-none'); inp.type = 'search'; inp.placeholder = t('seSearchPh'); inp.setAttribute('aria-label', t('seSearchPh'));
    inp.addEventListener('input', function () {
      clearTimeout(searchTimer); var q = inp.value.trim();
      if (q.length < 2) { searchRes = null; renderRows(); return; }
      searchTimer = setTimeout(function () {
        jget(API + '?q=' + encodeURIComponent(q)).then(function (j) { searchRes = { q: q, books: j.books || [] }; }).catch(function () { searchRes = { q: q, books: [], err: true }; }).then(function () { if (!cur) renderRows(); });
      }, 450);
    });
    view.appendChild(inp);
    var chips = WB.el('div', '-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1'); chips.id = 'chips'; view.appendChild(chips);
    var soon = WB.el('div', 'mt-3 flex items-center gap-3 rounded-[20px] border border-dashed border-chart5/50 bg-chart5/10 p-3');
    var sic = WB.el('div', 'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-chart5/20 text-chart5'); sic.appendChild(icon('hourglass')); soon.appendChild(sic);
    var sm = WB.el('div', 'min-w-0 flex-1'); sm.appendChild(WB.el('p', 'text-sm font-bold', t('seSoonTitle'))); sm.appendChild(WB.el('p', 'text-[11px] text-muted-foreground', t('seSoonText'))); soon.appendChild(sm);
    soon.appendChild(WB.el('span', 'shrink-0 rounded-full bg-chart5/20 px-2.5 py-1 text-[11px] font-bold text-chart5', t('seSoonBadge')));
    view.appendChild(soon);
    var rows = WB.el('div', 'mt-2 space-y-2'); rows.id = 'rows'; view.appendChild(rows);
    renderRows();
  }
  function renderRows() {
    var rows = $('rows'), chips = $('chips'); if (!rows) return; rows.innerHTML = ''; chips.innerHTML = '';
    var list = searchRes ? searchRes.books : (catalog || []);
    if (!searchRes) {
      var langs = ['all']; (catalog || []).forEach(function (b) { if (langs.indexOf(b.language) < 0) langs.push(b.language); });
      if (langs.indexOf(langFilter) < 0) langFilter = 'all';
      langs.forEach(function (l) {
        var on = l === langFilter, c = WB.el('button', 'shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ' + (on ? 'border-chart4 bg-chart4/20 text-chart4' : 'border-border bg-input text-card-foreground'), l === 'all' ? t('seAll') : l);
        c.type = 'button'; c.addEventListener('click', function () { langFilter = l; renderRows(); }); chips.appendChild(c);
      });
      if (langFilter !== 'all') list = list.filter(function (b) { return b.language === langFilter; });
    }
    if (catalog === null) { rows.appendChild(WB.el('p', 'py-6 text-center text-sm text-muted-foreground', t('seLoading'))); return; }
    if (!list.length) {
      var msg = searchRes ? (searchRes.err ? t('seNetErr') : t('seNoResult')) : (loadErr ? t('seNetErr') : t('seEmpty'));
      rows.appendChild(WB.el('p', 'py-6 text-center text-sm text-muted-foreground', msg));
      if (loadErr && !searchRes) rows.appendChild(btn(t('seRetry'), 'mx-auto mt-2 block h-11 rounded-theme border border-border bg-input px-5 text-sm font-bold', function () { catalog = null; renderRows(); loadCatalog().then(renderRows); }));
    }
    list.forEach(function (b) { rows.appendChild(bookRow(b)); });
    if (!searchRes && !loadErr) rows.appendChild(WB.el('p', 'pt-2 text-[11px] leading-5 text-muted-foreground', t('seTrNote')));
  }

  /* ---------- kitap + oynatıcı ---------- */
  function openBook(b) {
    cur = b; tracks = []; view.innerHTML = '';
    view.appendChild(btn('← ' + t('seBack'), 'mb-3 h-10 text-xs font-bold text-muted-foreground', function () { stopAudio(); renderList(); }));
    var hd = WB.el('section', 'rounded-[24px] border border-border bg-card p-4');
    hd.appendChild(WB.el('h2', 'font-heading text-lg font-bold', b.title));
    hd.appendChild(WB.el('p', 'mt-1 text-xs text-muted-foreground', (b.author || t('seUnknown')) + (b.language ? ' · ' + b.language : '')));
    var src = WB.el('a', 'mt-2 inline-block text-[11px] font-semibold text-primary underline', t('seSource')); src.href = b.page || 'https://librivox.org/'; src.target = '_blank'; src.rel = 'noopener noreferrer'; hd.appendChild(src);
    view.appendChild(hd);
    var box = WB.el('div', 'mt-3'); box.id = 'bookbox'; box.appendChild(WB.el('p', 'py-6 text-center text-sm text-muted-foreground', t('seLoading'))); view.appendChild(box);
    jget(API + '?id=' + b.id).then(function (j) {
      tracks = j.tracks || []; if (j.book && j.book.title) { cur = Object.assign({}, b, j.book); }
      var p = S.pos[b.id]; ci = p && p.ch < tracks.length ? p.ch : 0;
      renderPlayer(p && p.ch === ci ? p.t : 0);
    }).catch(function () {
      box.innerHTML = ''; box.appendChild(WB.el('p', 'py-6 text-center text-sm text-muted-foreground', t('seNetErr')));
      box.appendChild(btn(t('seRetry'), 'mx-auto block h-11 rounded-theme border border-border bg-input px-5 text-sm font-bold', function () { openBook(b); }));
    });
  }
  function renderPlayer(startAt) {
    var box = $('bookbox'); if (!box) return; box.innerHTML = '';
    var pl = WB.el('section', 'rounded-[24px] border border-chart4/30 bg-card p-4');
    var title = WB.el('p', 'text-center text-sm font-bold'); title.id = 'ptitle'; pl.appendChild(title);
    var seek = WB.el('input', 'mt-3 w-full accent-[#70a7ff]'); seek.type = 'range'; seek.min = '0'; seek.max = '1000'; seek.value = '0'; seek.id = 'seek'; seek.setAttribute('aria-label', t('seSeek')); pl.appendChild(seek);
    var times = WB.el('div', 'flex justify-between text-[11px] tabular-nums text-muted-foreground'); var tc = WB.el('span', '', '0:00'), td = WB.el('span', '', '0:00'); tc.id = 'tcur'; td.id = 'tdur'; times.appendChild(tc); times.appendChild(td); pl.appendChild(times);
    var ctl = WB.el('div', 'mt-3 flex items-center justify-center gap-3');
    ctl.appendChild(iconBtn('skip-back', t('sePrevCh'), function () { goCh(ci - 1, true); }));
    ctl.appendChild(iconBtn('rotate-ccw', t('seBack15'), function () { aud.currentTime = Math.max(0, aud.currentTime - 15); }));
    var pp = iconBtn('play', t('sePlay'), toggle, 'flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground'); pp.id = 'pp'; ctl.appendChild(pp);
    ctl.appendChild(iconBtn('rotate-cw', t('seFwd15'), function () { aud.currentTime = Math.min(aud.duration || 1e9, aud.currentTime + 15); }));
    ctl.appendChild(iconBtn('skip-forward', t('seNextCh'), function () { goCh(ci + 1, true); }));
    pl.appendChild(ctl);
    var rr = WB.el('div', 'mt-3 flex items-center justify-center gap-2');
    function drawRates() {
      rr.innerHTML = ''; rr.appendChild(WB.el('span', 'text-[11px] font-semibold text-muted-foreground', t('seSpeed')));
      RATES.forEach(function (r) {
        var b = WB.el('button', 'rounded-full border px-2.5 py-1 text-xs font-bold ' + (S.rate === r ? 'border-chart4 bg-chart4/20 text-chart4' : 'border-border bg-input text-card-foreground'), r + '\u00d7'); b.type = 'button';
        b.addEventListener('click', function () { S.rate = r; aud.playbackRate = r; save(); drawRates(); }); rr.appendChild(b);
      });
    }
    drawRates();
    pl.appendChild(rr); box.appendChild(pl);
    var lst = WB.el('div', 'mt-3 divide-y divide-border rounded-[20px] border border-border bg-card/70 px-3'); lst.id = 'chlist'; box.appendChild(lst);
    wireAudio(seek); drawList(); setCh(ci, startAt || 0, false);
  }
  var wasPlaying = false;
  function drawList() {
    var lst = $('chlist'); if (!lst) return; lst.innerHTML = '';
    tracks.forEach(function (tr, i) {
      var r = WB.el('button', 'flex w-full items-center justify-between gap-3 py-2.5 text-left text-sm ' + (i === ci ? 'font-bold text-chart4' : 'text-card-foreground')); r.type = 'button';
      r.appendChild(WB.el('span', 'truncate', (i + 1) + '. ' + (tr.title || t('seChapter'))));
      r.appendChild(WB.el('span', 'shrink-0 text-[11px] text-muted-foreground', tr.secs ? WB.fmtDur(tr.secs) : ''));
      r.addEventListener('click', function () { goCh(i, true); }); lst.appendChild(r);
    });
  }
  function setCh(i, at, play) {
    if (i < 0 || i >= tracks.length) return; ci = i; var tr = tracks[i];
    aud.src = tr.url; aud.playbackRate = S.rate; aud.preload = 'metadata';
    var go = function () { try { if (at) aud.currentTime = at; } catch (e) {} aud.removeEventListener('loadedmetadata', go); };
    aud.addEventListener('loadedmetadata', go);
    var pt = $('ptitle'); if (pt) pt.textContent = (i + 1) + '/' + tracks.length + ' · ' + (tr.title || t('seChapter'));
    drawList(); persist(true); setMedia();
    if (play) aud.play().catch(function () {});
  }
  function goCh(i, play) { if (i < 0 || i >= tracks.length) return; setCh(i, 0, play); }
  function toggle() { if (aud.paused) aud.play().catch(function () { WB.toast(t('seNetErr')); }); else aud.pause(); }
  function stopAudio() { try { aud.pause(); aud.removeAttribute('src'); aud.load(); } catch (e) {} wasPlaying = false; if ('mediaSession' in navigator) try { navigator.mediaSession.metadata = null; } catch (e) {} }
  function persist(force) {
    if (!cur) return; var now = Date.now(); if (!force && now - lastSave < 4000) return; lastSave = now;
    S.pos[cur.id] = { ch: ci, t: Math.floor(aud.currentTime || 0) };
    S.last = { id: cur.id, title: cur.title, author: cur.author || '', language: cur.language || '', page: cur.page || '' };
    var ks = Object.keys(S.pos); if (ks.length > 40) delete S.pos[ks[0]];
    save();
  }
  function setMedia() {
    if (!('mediaSession' in navigator) || !cur || !window.MediaMetadata) return;
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({ title: (tracks[ci] && tracks[ci].title) || cur.title, artist: cur.author || 'LibriVox', album: cur.title });
      navigator.mediaSession.setActionHandler('play', function () { aud.play(); });
      navigator.mediaSession.setActionHandler('pause', function () { aud.pause(); });
      navigator.mediaSession.setActionHandler('seekbackward', function () { aud.currentTime = Math.max(0, aud.currentTime - 15); });
      navigator.mediaSession.setActionHandler('seekforward', function () { aud.currentTime += 15; });
      navigator.mediaSession.setActionHandler('previoustrack', function () { goCh(ci - 1, true); });
      navigator.mediaSession.setActionHandler('nexttrack', function () { goCh(ci + 1, true); });
    } catch (e) {}
  }
  var wired = false;
  function wireAudio(seek) {
    seek.addEventListener('input', function () { if (aud.duration) { aud.currentTime = aud.duration * (seek.value / 1000); } });
    if (wired) return; wired = true;
    aud.addEventListener('timeupdate', function () {
      var s = $('seek'); if (!s) return;
      if (aud.duration && document.activeElement !== s) s.value = String(Math.round(1000 * aud.currentTime / aud.duration));
      $('tcur').textContent = WB.fmtDur(aud.currentTime); $('tdur').textContent = WB.fmtDur(aud.duration || 0); persist(false);
    });
    aud.addEventListener('loadedmetadata', function () { var d = $('tdur'); if (d) d.textContent = WB.fmtDur(aud.duration || 0); });
    function ppIcon(playing) { var b = $('pp'); if (!b) return; b.innerHTML = ''; b.appendChild(icon(playing ? 'pause' : 'play')); b.setAttribute('aria-label', playing ? t('sePause') : t('sePlay')); }
    aud.addEventListener('play', function () { wasPlaying = true; ppIcon(true); });
    aud.addEventListener('pause', function () { wasPlaying = false; ppIcon(false); persist(true); });
    aud.addEventListener('ended', function () { if (ci + 1 < tracks.length) goCh(ci + 1, true); else { wasPlaying = false; ppIcon(false); } });
    aud.addEventListener('error', function () { if (aud.getAttribute('src')) WB.toast(t('seNetErr')); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) persist(true); });
  }

  window.addEventListener('one-lang-changed', function () { if (!cur) renderList(); });
  renderList();
  loadCatalog().then(function () { if (!cur) renderRows(); });
})();
