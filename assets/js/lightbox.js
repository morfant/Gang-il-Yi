/* 프로젝트 페이지 이미지 라이트박스 — 클릭하면 가운데에 크게, Esc·바깥 클릭으로 닫기.
   사진들이 가로로 늘어선 띠(.lb-track)를 브라우저 스크롤 스냅으로 넘긴다: 휴대폰은 손가락을 따라 밀리고, 좌우 키/버튼은 부드럽게 넘어간다 */
(function () {
  'use strict';
  const imgs = [...document.querySelectorAll('.project-body img')];
  if (!imgs.length) return;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const box = document.createElement('div');
  box.className = 'lightbox'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '이미지 크게 보기');
  box.innerHTML = '<div class="lb-track" tabindex="-1"></div><button class="lb-close" aria-label="닫기">×</button><button class="lb-prev" aria-label="이전">‹</button><button class="lb-next" aria-label="다음">›</button><div class="lb-count"></div>';
  box.classList.toggle('single', imgs.length < 2);
  document.body.appendChild(box);
  const track = box.querySelector('.lb-track'), count = box.querySelector('.lb-count');
  const slides = imgs.map(im => { const d = document.createElement('div'); d.className = 'lb-slide'; const b = document.createElement('img'); b.alt = im.alt || ''; d.appendChild(b); track.appendChild(d); return b; });
  let i = 0, goal = null, timer = 0, lastFocus = null;
  const load = n => { const b = slides[n]; if (b && !b.src) b.src = imgs[n].currentSrc || imgs[n].src; };
  const mark = n => { i = n; load(n); load(n - 1); load(n + 1); count.textContent = imgs.length > 1 ? `${n + 1} / ${imgs.length}` : ''; };
  const go = (n, smooth) => {
    const to = (n + imgs.length) % imgs.length;
    if (to !== n || calm.matches) smooth = false;      // 끝에서 처음으로 돌아갈 때는 바로
    mark(to); goal = to; clearTimeout(timer); timer = setTimeout(() => { goal = null; }, 900);
    track.scrollTo({ left: to * track.clientWidth, behavior: smooth ? 'smooth' : 'instant' });
  };
  track.addEventListener('scroll', () => {
    const n = Math.max(0, Math.min(imgs.length - 1, Math.round(track.scrollLeft / (track.clientWidth || 1))));
    if (goal !== null) { if (Math.abs(track.scrollLeft - goal * track.clientWidth) < 2) goal = null; return; }   // 버튼·키로 넘기는 중
    if (n !== i) mark(n);
  }, { passive: true });
  track.addEventListener('touchstart', () => { goal = null; }, { passive: true });
  window.addEventListener('resize', () => { if (!box.hidden) go(i, false); });
  const open = n => { lastFocus = document.activeElement; box.hidden = false; document.body.classList.add('lb-open'); go(n, false); box.querySelector('.lb-close').focus({ preventScroll: true }); };
  const close = () => { box.hidden = true; document.body.classList.remove('lb-open'); if (lastFocus) lastFocus.focus(); };
  imgs.forEach((im, n) => { im.style.cursor = 'zoom-in'; im.tabIndex = 0; im.addEventListener('click', () => open(n)); im.addEventListener('keydown', e => { if (e.key === 'Enter') open(n); }); });
  box.querySelector('.lb-close').addEventListener('click', close);
  box.querySelector('.lb-prev').addEventListener('click', () => go(i - 1, true));
  box.querySelector('.lb-next').addEventListener('click', () => go(i + 1, true));
  track.addEventListener('click', close);
  document.addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1, true); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1, true); }
  });
})();
