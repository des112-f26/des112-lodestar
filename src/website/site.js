(function () {
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // the night sky behind everything: drawn once, and again if the window changes size
  var sky = document.getElementById('sky');
  function stars() {
    var d = Math.min(2, window.devicePixelRatio || 1), w = window.innerWidth, h = window.innerHeight;
    sky.width = w * d; sky.height = h * d;
    var c = sky.getContext('2d'); if (!c) return;
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    var seed = 7, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    var n = Math.round((w * h) / 4200);
    for (var i = 0; i < n; i++) {
      var x = rnd() * w, y = rnd() * h, r = rnd() < 0.86 ? 0.5 + rnd() * 0.6 : 1 + rnd() * 0.9, a = 0.25 + rnd() * 0.6;
      c.fillStyle = (rnd() < 0.2 ? 'rgba(190,180,255,' : 'rgba(225,230,255,') + a.toFixed(2) + ')';
      c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
    }
    // a few four-pointed ones
    for (var j = 0; j < Math.max(6, n / 40); j++) {
      var sx = rnd() * w, sy = rnd() * h, R = 3 + rnd() * 4, k = R * 0.16;
      c.fillStyle = 'rgba(240,242,255,' + (0.35 + rnd() * 0.4).toFixed(2) + ')';
      c.beginPath(); c.moveTo(sx, sy - R);
      c.quadraticCurveTo(sx + k, sy - k, sx + R, sy); c.quadraticCurveTo(sx + k, sy + k, sx, sy + R);
      c.quadraticCurveTo(sx - k, sy + k, sx - R, sy); c.quadraticCurveTo(sx - k, sy - k, sx, sy - R); c.fill();
    }
  }
  var rt; stars();
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(stars, 180); });

  // the thread along the top bar, and which star of the page's constellation is lit
  var fill = document.querySelector('.prog i'), tip = document.querySelector('.prog .s4');
  var secs = [].slice.call(document.querySelectorAll('main section[id]'));
  var links = [].slice.call(document.querySelectorAll('.rail a, .bar nav a'));
  var ticking = false;
  function travel() {
    ticking = false;
    var max = document.documentElement.scrollHeight - window.innerHeight, p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
    fill.style.width = (p * 100).toFixed(2) + '%'; tip.style.left = (p * 100).toFixed(2) + '%';
    var cur = secs[0].id, line = window.innerHeight * 0.42;
    secs.forEach(function (s) { if (s.getBoundingClientRect().top <= line) cur = s.id; });
    links.forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + cur); });
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(travel); } }, { passive: true });
  travel();

  // things arrive as you reach them
  var rv = [].slice.call(document.querySelectorAll('.rv'));
  if (calm || !('IntersectionObserver' in window)) rv.forEach(function (el) { el.classList.add('in'); });
  else {
    var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }); }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    rv.forEach(function (el) { io.observe(el); });
  }

  // press a picture to see it larger
  var dlg = document.querySelector('dialog.zoom');
  if (dlg && dlg.showModal) {
    var big = dlg.querySelector('img'), cap = dlg.querySelector('.zc');
    [].slice.call(document.querySelectorAll('.flow img, .hand img, .explore img')).forEach(function (im) {
      var li = im.closest('li, article') || im.closest('figure'), h = li && li.querySelector('h3'), fc = li && li.querySelector('figcaption b');
      var title = h ? h.textContent : fc ? fc.textContent : '';
      im.classList.add('zoomable'); im.tabIndex = 0; im.setAttribute('role', 'button'); im.setAttribute('aria-label', 'See larger: ' + (title || im.alt));
      function open() { big.src = im.currentSrc || im.src; big.alt = im.alt; cap.innerHTML = ''; if (title) { var b = document.createElement('b'); b.textContent = title; cap.appendChild(b); } dlg.showModal(); }
      im.addEventListener('click', open);
      im.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    });
    dlg.querySelector('.zx').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  }

  // chronos: the clock that counts, and how much of today is left
  var clock = document.getElementById('clock'), pct = document.getElementById('pct');
  function two(v) { return (v < 10 ? '0' : '') + v; }
  function tick() {
    var t = new Date(), s = t.getHours() * 3600 + t.getMinutes() * 60 + t.getSeconds();
    if (clock) clock.textContent = two(t.getHours()) + ':' + two(t.getMinutes()) + ':' + two(t.getSeconds());
    if (pct) pct.textContent = Math.max(1, Math.round((1 - s / 86400) * 100)) + '%';
  }
  tick(); setInterval(tick, 1000);
})();
