/* 작품 카드: 마우스를 올리고 있으면 작품 안의 사진들이 옆으로 하나씩 넘어간다. 떼면 표지로 돌아온다.
   사진 목록은 project-card.html 의 data-slides, 살짝 커지는 효과는 CSS. 사진은 그때그때 한 장씩만 받는다.
   휴대폰(한 줄에 하나씩 보이는 화면)에서는 스크롤을 멈춰 화면 가운데에 온 작품 하나가 '올려 둔' 것이 된다 */
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches, single = window.matchMedia('(max-width: 600px)');
  if (!mouse && navigator.connection && navigator.connection.saveData) return;      // 데이터 절약 모드
  var FIRST = 900, EVERY = 1900, MOVE = 600;      // 첫 넘김까지, 넘기는 간격, 넘어가는 시간(ms)

  function slides(card) {
    var thumb = card.querySelector('.card-thumb'), cover = thumb.firstElementChild;
    var list = card.dataset.slides.split('|').filter(Boolean);
    var timer = 0, run = 0, shown = cover, k = 0;

    function next(my) {
      if (my !== run) return;
      var i = k++ % (list.length + 1), im;
      if (i === list.length) { im = cover.cloneNode(true); im.removeAttribute('loading'); }     // 한 바퀴 돌면 표지
      else { im = new Image(); im.alt = ''; im.src = list[i]; }
      var ready = im.decode ? im.decode() : Promise.resolve();
      if (i === list.length && im.tagName !== 'IMG') ready = Promise.resolve();
      ready.then(function () {
        if (my !== run) return;
        var old = shown, ease = { duration: MOVE, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' };
        im.classList.add('slide');
        thumb.appendChild(im);
        im.animate([{ translate: '100% 0' }, { translate: '0 0' }], ease);
        old.animate([{ translate: '0 0' }, { translate: '-100% 0' }], ease).onfinish = function () { if (old !== cover) old.remove(); };
        shown = im;
        timer = setTimeout(function () { next(my); }, EVERY);
      }, function () { if (my === run && k < 30) next(my); });                                  // 못 읽는 사진은 건너뜀
    }
    return { start: function () { var my = ++run; k = 0; card.classList.add('looking'); timer = setTimeout(function () { next(my); }, FIRST); }, stop: function () {
      card.classList.remove('looking');
      run++; clearTimeout(timer);
      cover.getAnimations().forEach(function (a) { a.cancel(); });
      thumb.querySelectorAll('.slide').forEach(function (im) {
        im.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).onfinish = function () { im.remove(); };
      });
      shown = cover;
    } };
  }

  var cards = [].map.call(document.querySelectorAll('.card'), function (c) { return { el: c, thumb: c.querySelector('.card-thumb'), s: c.dataset.slides ? slides(c) : null }; });
  if (mouse) {
    cards.forEach(function (c) { if (c.s) { c.el.addEventListener('mouseenter', c.s.start); c.el.addEventListener('mouseleave', c.s.stop); } });
    return;
  }

  var on = null, still = 0;
  function centred(c) { var b = c.thumb.getBoundingClientRect(), m = window.innerHeight / 2; return b.height > 0 && b.top <= m && b.bottom >= m; }
  function leave() { if (on) { on.s.stop(); on = null; } }
  function settle() {                                       // 멈춰 섰을 때: 가운데에 있는 작품 하나
    if (document.hidden || !single.matches) return leave();
    if (on && centred(on)) return;
    leave();
    on = cards.filter(function (c) { return c.s && centred(c); })[0] || null;
    if (on) on.s.start();
  }
  function moved() { if (on && !centred(on)) leave(); clearTimeout(still); still = setTimeout(settle, 250); }
  window.addEventListener('scroll', moved, { passive: true });
  window.addEventListener('resize', moved);
  document.addEventListener('visibilitychange', settle);
  document.addEventListener('click', moved);                // 유형 필터로 목록이 바뀔 때
  window.addEventListener('pageshow', moved);
})();
