/* Hemcan — paylaşım kartı + nazik puan isteği.
 *
 * ONE_ENGAGE.setShare(anchorEl, kind, n)  -> anchorEl'in yanına "Paylaş" düğmesi koyar (kind: water | vocab | steps)
 * ONE_ENGAGE.share(kind, n)               -> kartı çizip önizleme penceresini açar
 * ONE_ENGAGE.milestone(name)              -> bir başarıdan sonra (uygun ise) puan isteği gösterir
 *
 * Paylaşım: kart tarayıcıda canvas ile çizilir (sunucuya bir şey gitmez). Cihaz dosya paylaşımını
 * destekliyorsa (navigator.share) sistem paylaşım menüsü açılır; desteklemiyorsa kart resim olarak
 * gösterilir (uzun basıp kaydet) ve metin kopyalanır.
 *
 * Puan isteği: yalnızca Android uygulamasında, ilk açılıştan en az 3 gün sonra, bir başarıdan sonra,
 * en çok 2 kez ve iki istek arası en az 60 gün. Herkese aynı soru sorulur (sadece memnun olanlar elenmez);
 * karşılık verilmez, ödül yoktur. "Puan ver" Google Play sayfasını açar.
 */
(function () {
  'use strict';
  var SITE = 'httphemcan.app';
  var PLAY_URL = 'https://play.google.com/store/apps/details?id=app.hemcan.mobile';
  var REVIEW_KEY = 'one-review';

  var STR = {
    tr: {
      share: 'Paylaş', close: 'Kapat', copy: 'Metni kopyala', copied: 'Kopyalandı', hold: 'Resmi basılı tutup kaydedebilirsin.',
      water1: 'gün üst üste su hedefi', vocab1: 'gün kelime serisi', steps1: 'adım',
      waterSub: 'Su içmeyi alışkanlık yaptım', vocabSub: 'Her gün yeni kelimeler öğreniyorum', stepsSub: 'Bugünün adım hedefi tamam',
      tagline: 'Tek uygulamada günlük hayatın',
      txtWater: '{n} gündür su hedefimi tutturuyorum 💧', txtVocab: '{n} gündür her gün kelime öğreniyorum 📚', txtSteps: 'Bugün {n} adım attım 👟',
      rateTitle: 'Hemcan\'ı beğendiysen puan verir misin?', rateBody: 'Küçük bir ekip olarak her puan bize çok yardımcı oluyor.', rateYes: 'Puan ver', rateLater: 'Şimdi değil'
    },
    en: {
      share: 'Share', close: 'Close', copy: 'Copy text', copied: 'Copied', hold: 'Press and hold the image to save it.',
      water1: 'day water goal streak', vocab1: 'day vocabulary streak', steps1: 'steps',
      waterSub: 'Making hydration a habit', vocabSub: 'Learning new words every day', stepsSub: "Today's step goal done",
      tagline: 'Your daily life in one app',
      txtWater: "I've hit my water goal {n} days in a row 💧", txtVocab: "I've learned words {n} days in a row 📚", txtSteps: 'I walked {n} steps today 👟',
      rateTitle: 'Enjoying Hemcan? Would you rate it?', rateBody: "We're a small team and every rating helps a lot.", rateYes: 'Rate', rateLater: 'Not now'
    }
  };

  function lang() {
    try { if (window.ONE_I18N && window.ONE_I18N.getLang) return String(window.ONE_I18N.getLang()); } catch (e) {}
    return (navigator.language || 'en');
  }
  function T(k) {
    var l = lang().toLowerCase();
    var d = l.indexOf('tr') === 0 ? STR.tr : STR.en;
    return d[k] != null ? d[k] : STR.en[k];
  }
  function fmt(n) { try { return Number(n).toLocaleString(lang()); } catch (e) { return String(n); } }

  var KINDS = {
    water: { emoji: '💧', unit: 'water1', sub: 'waterSub', txt: 'txtWater', c1: '#0b3a5c', c2: '#38d6ff' },
    vocab: { emoji: '📚', unit: 'vocab1', sub: 'vocabSub', txt: 'txtVocab', c1: '#17304f', c2: '#7c9bff' },
    steps: { emoji: '👟', unit: 'steps1', sub: 'stepsSub', txt: 'txtSteps', c1: '#0e3b36', c2: '#3de0b0' }
  };

  function drawCard(kind, n) {
    var K = KINDS[kind], W = 1080, H = 1350;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d');
    var bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#07111F'); bg.addColorStop(1, K.c1);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    var glow = g.createRadialGradient(W / 2, 560, 40, W / 2, 560, 620);
    glow.addColorStop(0, K.c2 + '55'); glow.addColorStop(1, K.c2 + '00');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    var sans = '"Space Grotesk","Manrope",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
    g.font = '200px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.fillStyle = '#fff'; g.fillText(K.emoji, W / 2, 400);
    var num = fmt(n);
    g.fillStyle = '#ffffff';
    var size = 360; g.font = '800 ' + size + 'px ' + sans;
    while (g.measureText(num).width > W - 160 && size > 120) { size -= 20; g.font = '800 ' + size + 'px ' + sans; }
    g.fillText(num, W / 2, 740);
    g.fillStyle = K.c2; g.font = '700 54px ' + sans;
    wrap(g, T(K.unit), W / 2, 830, W - 200, 66);
    g.fillStyle = '#c5d3e6'; g.font = '500 42px ' + sans;
    wrap(g, T(K.sub), W / 2, 960, W - 240, 56);
    g.fillStyle = 'rgba(255,255,255,0.08)'; roundRect(g, 140, 1130, W - 280, 110, 55); g.fill();
    g.fillStyle = '#ffffff'; g.font = '700 46px ' + sans;
    g.fillText('Hemcan · ' + SITE, W / 2, 1200);
    g.fillStyle = '#8fa3bf'; g.font = '500 30px ' + sans;
    g.fillText(T('tagline'), W / 2, 1290);
    return c;
  }
  function wrap(g, text, x, y, maxW, lh) {
    var words = String(text).split(' '), line = '', yy = y;
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (g.measureText(test).width > maxW && line) { g.fillText(line, x, yy); line = words[i]; yy += lh; } else line = test;
    }
    if (line) g.fillText(line, x, yy);
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  function el(tag, css, text) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; }
  var BTN = 'height:48px;border-radius:14px;border:0;font-weight:700;font-size:14px;padding:0 18px;cursor:pointer;font-family:inherit;';

  function share(kind, n) {
    if (!KINDS[kind]) return;
    var canvas = drawCard(kind, n), text = T(KINDS[kind].txt).replace('{n}', fmt(n)) + ' — ' + 'https://' + SITE;
    var ov = el('div', 'position:fixed;inset:0;z-index:99999;background:rgba(3,8,16,.82);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:12px;overflow:auto;');
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    var img = el('img', 'width:min(78vw,340px);max-height:58vh;object-fit:contain;border-radius:20px;box-shadow:0 20px 60px rgba(0,0,0,.5);');
    img.alt = ''; img.src = canvas.toDataURL('image/png');
    var row = el('div', 'display:flex;gap:10px;flex-wrap:wrap;justify-content:center;');
    var note = el('p', 'color:#8fa3bf;font-size:11px;text-align:center;margin:0;min-height:14px;');
    var bShare = el('button', BTN + 'background:#38d6ff;color:#05111f;', T('share')); bShare.type = 'button';
    var bCopy = el('button', BTN + 'background:rgba(255,255,255,.12);color:#fff;', T('copy')); bCopy.type = 'button';
    var bClose = el('button', BTN + 'background:rgba(255,255,255,.12);color:#fff;', T('close')); bClose.type = 'button';
    function close() { try { document.body.removeChild(ov); } catch (e) {} document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    bClose.addEventListener('click', close);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    bCopy.addEventListener('click', function () {
      var done = function () { note.textContent = T('copied'); };
      try { navigator.clipboard.writeText(text).then(done, function () { note.textContent = text; }); } catch (e) { note.textContent = text; }
    });
    bShare.addEventListener('click', function () {
      canvas.toBlob(function (blob) {
        var file = null;
        try { file = blob ? new File([blob], 'hemcan.png', { type: 'image/png' }) : null; } catch (e) {}
        if (file && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
          navigator.share({ files: [file], text: text }).catch(function () {});
        } else if (navigator.share) {
          navigator.share({ text: text }).catch(function () {});
          note.textContent = T('hold');
        } else {
          note.textContent = T('hold');
          bCopy.click();
        }
      }, 'image/png');
    });
    row.appendChild(bShare); row.appendChild(bCopy); row.appendChild(bClose);
    ov.appendChild(img); ov.appendChild(row); ov.appendChild(note);
    document.body.appendChild(ov);
    try { bShare.focus(); } catch (e) {}
  }

  // anchorEl'in hemen ardına (tek bir) paylaş düğmesi koyar/günceller. n <= 0 ise düğmeyi kaldırır.
  function setShare(anchor, kind, n) {
    if (!anchor || !anchor.parentNode) return;
    var id = 'one-share-' + kind, btn = document.getElementById(id);
    if (!(n > 0)) { if (btn && btn.parentNode) btn.parentNode.removeChild(btn); return; }
    if (!btn) {
      btn = el('button', 'margin-top:8px;display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:12px;border:1px solid rgba(93,227,255,.35);background:rgba(93,227,255,.08);color:inherit;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;');
      btn.id = id; btn.type = 'button';
      anchor.parentNode.insertBefore(btn, anchor.nextSibling);
      btn.addEventListener('click', function () { share(kind, Number(btn.getAttribute('data-n')) || 0); });
    }
    btn.setAttribute('data-n', String(n));
    btn.textContent = '↗ ' + T('share');
  }

  // ---- Puan isteği ----
  function rv() { try { return JSON.parse(localStorage.getItem(REVIEW_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function rvSave(o) { try { localStorage.setItem(REVIEW_KEY, JSON.stringify(o)); } catch (e) {} }
  (function init() { var o = rv(); if (!o.first) { o.first = Date.now(); rvSave(o); } })();

  function canAskReview() {
    var N = window.ONE_NATIVE;
    if (!N || !N.isNative || N.platform !== 'android') return false;
    var o = rv(), now = Date.now(), DAY = 86400000;
    if (o.done) return false;
    if (now - (o.first || now) < 3 * DAY) return false;
    if ((o.asked || 0) >= 2) return false;
    if (o.last && now - o.last < 60 * DAY) return false;
    return true;
  }
  function milestone() {
    if (!canAskReview()) return;
    setTimeout(function () {
      if (document.visibilityState === 'hidden' || document.getElementById('one-rate-sheet')) return;
      if (!canAskReview()) return;
      var o = rv(); o.asked = (o.asked || 0) + 1; o.last = Date.now(); rvSave(o);
      var sh = el('div', 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99998;background:#0d1b2e;color:#fff;border:1px solid rgba(93,227,255,.3);border-radius:20px;padding:16px;box-shadow:0 20px 60px rgba(0,0,0,.55);max-width:460px;margin:0 auto;');
      sh.id = 'one-rate-sheet'; sh.setAttribute('role', 'dialog');
      sh.appendChild(el('p', 'margin:0;font-weight:700;font-size:15px;', '⭐ ' + T('rateTitle')));
      sh.appendChild(el('p', 'margin:6px 0 12px;font-size:12px;color:#9fb2cc;line-height:1.5;', T('rateBody')));
      var r = el('div', 'display:flex;gap:10px;');
      var y = el('button', BTN + 'flex:1;background:#38d6ff;color:#05111f;', T('rateYes')); y.type = 'button';
      var l = el('button', BTN + 'flex:1;background:rgba(255,255,255,.1);color:#fff;', T('rateLater')); l.type = 'button';
      function gone() { try { document.body.removeChild(sh); } catch (e) {} }
      y.addEventListener('click', function () { var s = rv(); s.done = true; rvSave(s); gone(); try { window.open(PLAY_URL, '_blank'); } catch (e) { location.href = PLAY_URL; } });
      l.addEventListener('click', gone);
      r.appendChild(y); r.appendChild(l); sh.appendChild(r);
      document.body.appendChild(sh);
    }, 1500);
  }

  window.ONE_ENGAGE = { share: share, setShare: setShare, milestone: milestone };
})();
