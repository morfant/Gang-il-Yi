/* 작품 카드: 마우스를 올리고 있으면 작품 안의 사진들이 옆으로 하나씩 넘어간다. 떼면 표지로 돌아온다.
   사진 목록은 project-card.html 의 data-slides, 살짝 커지는 효과는 CSS. 마우스가 있는 기기에서만, 사진은 올렸을 때만 받는다 */
(function () {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var FIRST = 900, EVERY = 1900, MOVE = 600;      // 첫 넘김까지, 넘기는 간격, 넘어가는 시간(ms)

  document.querySelectorAll('.card[data-slides]').forEach(function (card) {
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
    card.addEventListener('mouseenter', function () { var my = ++run; k = 0; timer = setTimeout(function () { next(my); }, FIRST); });
    card.addEventListener('mouseleave', function () {
      run++; clearTimeout(timer);
      cover.getAnimations().forEach(function (a) { a.cancel(); });
      thumb.querySelectorAll('.slide').forEach(function (im) {
        im.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).onfinish = function () { im.remove(); };
      });
      shown = cover;
    });
  });
})();
