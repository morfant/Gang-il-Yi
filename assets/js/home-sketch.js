/*
 * 홈 헤더 제너러티브 스케치 (p5.js instance mode)
 * ─ 교체 방법: drawWaves() 안의 내용을 원하는 스케치로 바꾸거나,
 *   OpenProcessing 스케치의 setup/draw 내용을 s.setup/s.draw로 옮기면 됩니다.
 *   캔버스는 #p5-header 크기에 맞춰 생성/리사이즈됩니다.
 * ─ 성능 장치(그대로 두세요): 탭 숨김/화면 밖 스크롤 시 정지,
 *   prefers-reduced-motion 시 정지 화면 1프레임만 렌더.
 */
(function () {
  var container = document.getElementById('p5-header');
  if (!container || typeof p5 === 'undefined') return;

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 바람: 다른 곳의 지금 날씨(아래 loadWeather)가 채운다. 못 받으면 처음 값(잔잔한 물결) 그대로.
     speed = m/s, dir = 화면 가로 흐름(-1 왼쪽 … 1 오른쪽: 서풍이면 동쪽=오른쪽으로 흐름) */
  var wind = { speed: 3, dir: 0 };
  var redraw = function () {};

  var sketch = function (s) {
    var t = 0, drift = 0;
    var cur = { speed: 3, dir: 0 };      // 화면에 쓰는 값. wind 로 천천히 따라간다

    /* 소리에 떨림 (소리를 듣는 동안만): 선마다 맡은 음역이 있다 — 아래 선은 낮은 소리, 위 선은 높은 소리.
       새 소리가 나면 한쪽 끝에서 잔떨림이 생겨 바람 방향으로 흘러가며 사라진다. 크고 느린 물결은 그대로 바람의 몫 */
    var LINES = 28, KEEP = 150;                       // 떨림을 기억하는 길이(그림 장수, 약 5초)
    var TREM = 5, FLOW = 8;                           // 떨림의 최대 높이(px), 흘러가는 속도(px/장)
    var trail = [], head = 0, quiet = KEEP;           // trail[선][지난 장] = 떨림 세기, quiet = 떨림이 없던 장수
    for (var l = 0; l < LINES; l++) trail.push(new Float32Array(KEEP));
    function hear() {
      var e = !reduceMotion && window.GYListen ? window.GYListen.stir(LINES) : null, any = false;
      head = (head + 1) % KEEP;
      for (var i = 0; i < LINES; i++) {
        var v = e ? e[LINES - 1 - i] : 0, before = trail[i][(head + KEEP - 1) % KEEP];
        trail[i][head] = v > before ? before + (v - before) * 0.6 : before * 0.86;
        if (trail[i][head] > 0.02) any = true;
      }
      quiet = any ? 0 : Math.min(KEEP, quiet + 1);
    }
    function tremble(i, x, w) {
      var from = cur.dir >= 0 ? x : w - x, ago = from / FLOW;
      if (ago >= KEEP - 2) return 0;
      var a = Math.floor(ago), f = ago - a, tr = trail[i];
      var v = tr[(head - a + KEEP) % KEEP] * (1 - f) + tr[(head - a - 1 + KEEP) % KEEP] * f;
      if (v < 0.01) return 0;
      var wave = 16 + i * 1.1;                        // 높은 소리일수록 촘촘하게
      return v * TREM * Math.exp(-ago / 55) * Math.sin((from - FLOW * 0.8 * s.frameCount) * 2 * Math.PI / wave);
    }

    function drawWaves() {
      hear();
      var k = reduceMotion ? 1 : 0.02;
      cur.speed += (wind.speed - cur.speed) * k;
      cur.dir += (wind.dir - cur.dir) * k;
      var sp = Math.min(cur.speed, 16);
      s.clear();
      var w = s.width, h = s.height;
      var lines = LINES, shaking = quiet < KEEP;
      var amp = h * (0.12 + sp * 0.075);           // 무풍이면 거의 평평, 3m/s ≈ 원래 물결
      s.noFill();
      for (var i = 0; i < lines; i++) {
        var yBase = (h / (lines + 1)) * (i + 1);
        var alpha = s.map(i, 0, lines - 1, 18, 90);
        s.stroke(232, 232, 234, alpha);
        s.strokeWeight(0.7);
        s.beginShape();
        var py = 0;
        for (var x = 0; x <= w + 5; x += 6) {
          var n = s.noise(5000 + x * (0.0014 + sp * 0.00013) - drift, i * 0.15, t);
          var y = yBase + (n - 0.5) * amp * (0.65 + 0.35 * s.sin(t * 0.5 + i * 0.2));
          if (shaking) {
            if (x) s.vertex(x - 3, (py + y) / 2 + tremble(i, x - 3, w));
            s.vertex(x, y + tremble(i, x, w));
            py = y;
          } else s.vertex(x, y);
        }
        s.endShape();
      }
      t += 0.002 + sp * 0.0016;
      drift += cur.dir * sp * 0.0014;
    }
    redraw = drawWaves;

    s.setup = function () {
      var c = s.createCanvas(container.offsetWidth, container.offsetHeight);
      c.parent(container);
      s.pixelDensity(Math.min(window.devicePixelRatio || 1, 1.5));
      s.frameRate(28);
      if (reduceMotion) {
        drawWaves();
        s.noLoop();
      }
    };

    s.draw = function () {
      if (!reduceMotion) drawWaves();
    };

    if (window.ResizeObserver) new ResizeObserver(function () { if (s.canvas) s.windowResized(); }).observe(container);   // 모바일에서 정보를 다 펼치면 높이가 늘어난다
    s.windowResized = function () {
      if (s.width === container.offsetWidth && s.height === container.offsetHeight) return;
      s.resizeCanvas(container.offsetWidth, container.offsetHeight);
      if (reduceMotion) drawWaves();
    };

    // 탭이 숨겨지면 정지
    document.addEventListener('visibilitychange', function () {
      if (reduceMotion) return;
      if (document.hidden) s.noLoop();
      else s.loop();
    });

    // 헤더가 화면 밖으로 스크롤되면 정지
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        if (reduceMotion) return;
        entries.forEach(function (e) {
          if (e.isIntersecting) s.loop();
          else s.noLoop();
        });
      }).observe(container);
    }
  };

  new p5(sketch);

  /* ── 다른 곳의 지금 날씨 ─────────────────────────────────────────
     〈또 다른 날씨〉에서 들은 곳들. 들어올 때마다 한 곳, 글자를 누르면 다른 곳.
     곳을 더하거나 빼려면 이 목록만 고치면 된다: [이름, 영어 이름, 위도, 경도, 실시간 소리 주소(MP3, https), 마이크를 올린 사람(사운드맵에 적힌 그대로)] */
  var PLACES = [
    ['후지산 기슭 야마나카 호수', 'Lake Yamanaka, Mt. Fuji', 35.4, 138.9, 'https://mp3s.nc.u-tokyo.ac.jp/Fuji_CyberForest.mp3', 'University of Tokyo Forests'],
    ['제주 거로 마을', 'Georo, Jeju', 33.5, 126.6, 'https://locus.creacast.com:9443/jeju_georo.mp3', 'culture_space_yang'],
    ['교토 숲', 'Forest in Kyoto', 35.3, 135.7, 'https://locus.creacast.com:9443/kyoto_cyberforesthydro.mp3'],
    ['오츠치 오토하마 해변', 'Otohama Beach, Otsuchi', 39.4, 141.9, 'https://mp3s.nc.u-tokyo.ac.jp/OTSUCHI_CyberForest.mp3', 'grant'],
    ['나가노 오타노모 숲', 'Otanomo Forest, Nagano', 36.7, 138.5, 'https://mp3s.nc.u-tokyo.ac.jp/OTANOMO_CyberForest.mp3', 'Shinsyu University Institute of Nature Education'],
    ['캘리포니아 재스퍼리지', 'Jasper Ridge, California', 37.4, -122.2, 'https://locus.creacast.com:9443/jasper_ridge_birdcast.mp3', 'Trevor Hebert'],
    ['뉴욕주 에이크라', 'Acra, New York', 42.3, -74.1, 'https://locus.creacast.com:9443/acra_wave_farm.mp3', 'grant'],
    ['런던 스테이브힐', 'Stave Hill, London', 51.5, 0.0, 'https://locus.creacast.com:9443/london_stave_hill.mp3', 'soundcamp'],
    ['암스테르담 운하', 'Canal in Amsterdam', 52.4, 4.9, 'https://locus.creacast.com:9443/amsterdam_hydrophile_1.mp3', 'lia mazzari'],
    ['오르틀러 빙하', 'Ortler Glacier', 46.5, 10.6, 'https://locus.creacast.com:9443/ortler_end_der_welt_ferner.mp3', 'lia'],
    ['넵 재야생화 숲', 'Knepp Wildland, Sussex', 51.0, -0.4, 'https://locus.creacast.com:9443/knepp_air.mp3'],
    ['발트해 코오스 섬', 'Koos Island, Baltic Sea', 54.2, 13.4, 'https://radio.aporee.org:8443/koosmic'],
    ['케랄라 코치', 'Kochi, Kerala', 10.1, 76.4, 'https://locus.creacast.com:9443/stream_083.mp3', 'grant'],
    ['크레타 하니아의 개울', 'Stream in Chania, Crete', 35.5, 24.1, 'https://locus.creacast.com:9443/chania_stream.mp3', 'Maria Papadomanolaki'],
    ['프리울 섬', 'Frioul Islands, Marseille', 43.3, 5.3, 'https://locus.creacast.com:9443/marseille_frioul.mp3', 'locus_Sonus'],
    ['빈 프라터슈테른', 'Praterstern, Vienna', 48.2, 16.4, 'https://locus.creacast.com:9443/flucc_wien.mp3', 'grant']
  ];
  var box = document.getElementById('hero-weather');
  if (!box || !window.fetch) return;
  var btn = box.querySelector('.hw-name').closest('button');
  var now = null, busy = false;

  /* 16곳을 섞어 한 바퀴 다 돈 뒤 다시 섞는다. 남은 순서는 다음 방문에도 이어진다 */
  var queue = [], last = -1;
  try { var saved = JSON.parse(localStorage.getItem('gy-places')); queue = saved.queue; last = saved.last; } catch (e) {}
  if (!Array.isArray(queue)) queue = [];
  queue = queue.filter(function (n, i) { return PLACES[n] && queue.indexOf(n) === i; });
  function pick() {
    if (!queue.length) {
      queue = PLACES.map(function (_, i) { return i; });
      for (var i = queue.length - 1; i > 0; i--) { var k = Math.floor(Math.random() * (i + 1)), t = queue[i]; queue[i] = queue[k]; queue[k] = t; }
      if (queue[0] === last) queue.push(queue.shift());       // 방금 본 곳이 바로 또 나오지 않게
    }
    return queue[0];
  }
  function seen(ok) {                                        // 화면에 나온 곳만 본 것으로 친다. 못 받은 곳은 맨 뒤로
    var n = queue.shift();
    if (ok) last = n; else queue.push(n);
    try { localStorage.setItem('gy-places', JSON.stringify({ queue: queue, last: last })); } catch (e) {}
  }
  function sky(c) {                                  // WMO 날씨 코드
    if (c === 0) return '맑음';
    if (c <= 2) return '구름 조금';
    if (c === 3) return '흐림';
    if (c === 45 || c === 48) return '안개';
    if (c >= 51 && c <= 57) return '이슬비';
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return '눈';
    if (c >= 95) return '뇌우';
    return '비';
  }
  function coord(v, p, m) { return Math.abs(v).toFixed(1) + '°' + (v < 0 ? m : p); }
  function show() {
    if (!now) return;
    var d = new Date(Date.now() + now.offset * 1000);   // 그곳의 시각
    var two = function (x) { return (x < 10 ? '0' : '') + x; };
    btn.querySelector('.hw-place').textContent = now.name;
    btn.querySelector('.hw-en').textContent = now.en;
    btn.querySelector('.hw-sky').textContent = sky(now.code) + ' ' + Math.round(now.temp) + '°C';
    btn.querySelector('.hw-wind').textContent = '바람 ' + now.wind.toFixed(1) + ' m/s';
    btn.querySelector('.hw-time').textContent = (d.getUTCHours() % 12 || 12) + ':' + two(d.getUTCMinutes()) + (d.getUTCHours() < 12 ? ' AM' : ' PM');
    box.querySelector('.hw-coord').textContent = coord(now.lat, 'N', 'S') + ' ' + coord(now.lon, 'E', 'W');
    var mic = box.querySelector('.hw-mic');
    mic.hidden = !now.mic;
    mic.querySelector('span').textContent = now.mic || '';
    box.hidden = false;
  }
  function loadWeather() {
    if (busy) return;
    busy = true;
    var p = PLACES[pick()];
    var stop = window.AbortController ? new AbortController() : null;      // 10초 안에 답이 없으면 그만
    var timer = setTimeout(function () { if (stop) stop.abort(); }, 10000);
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + p[2] + '&longitude=' + p[3] +
      '&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m&wind_speed_unit=ms&timezone=auto', stop ? { signal: stop.signal } : {})
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        var c = j.current;
        if (typeof c.wind_speed_10m !== 'number' || typeof c.temperature_2m !== 'number') throw new Error('no data');
        now = { name: p[0], en: p[1], lat: p[2], lon: p[3], url: p[4], mic: p[5], offset: j.utc_offset_seconds, temp: c.temperature_2m, code: c.weather_code, wind: c.wind_speed_10m };
        wind.speed = c.wind_speed_10m;
        wind.dir = -Math.sin(c.wind_direction_10m * Math.PI / 180);   // 풍향은 '불어오는' 쪽
        show();
        seen(true);
        if (listening) listen(); else label('off');
        if (reduceMotion) redraw();
      })
      .catch(function () { seen(false); })            // 못 받으면 글자 없이 물결만
      .then(function () { clearTimeout(timer); busy = false; });
  }
  /* 소리 듣기 (listen.js). 듣는 중에 다른 곳으로 넘기면 그곳 소리로 이어진다 */
  var ear = box.querySelector('.hw-listen'), listening = false;
  function label(st) {
    ear.dataset.state = st;      // 기호는 CSS 가 그린다. 말은 화면 낭독기와 마우스 설명용
    ear.title = { off: 'listen', connecting: 'connecting', playing: 'stop', error: 'offline' }[st];
    ear.setAttribute('aria-label', ear.title);
  }
  function listen() {
    var at = now;
    window.GYListen.play(now.url, function (st) { if (at === now && listening) label(st); });
  }
  if (window.GYListen) {
    ear.hidden = false;
    label('off');
    var hush = function () { if (listening) { listening = false; window.GYListen.stop(); label('off'); } };
    window.addEventListener('pagehide', hush);           // 다른 페이지로 가면 끈다 (뒤로 돌아와도 꺼진 채)
    document.addEventListener('click', function (e) { if (e.target.closest('.card')) hush(); });   // 작품을 새 탭으로 열 때도
    ear.addEventListener('click', function () {
      listening = !(listening && ear.dataset.state !== 'error');
      if (listening) listen();
      else { window.GYListen.stop(); label('off'); }
    });
  }

  /* 좁은 화면: 장소 이름과 버튼(▶ 소리, ▶| 다른 곳)만 보이고, 이름을 누르면 나머지가 펼쳐진다. 넓은 화면: 누르면 다른 곳으로 */
  var narrow = window.matchMedia('(max-width: 700px)');
  function fold(open) {
    box.classList.toggle('open', open);
    if (narrow.matches) { btn.setAttribute('aria-expanded', open); btn.title = ''; }
    else { btn.removeAttribute('aria-expanded'); btn.title = 'next place'; }
  }
  fold(false);
  if (narrow.addEventListener) narrow.addEventListener('change', function () { fold(false); });
  btn.addEventListener('click', function () { if (narrow.matches) fold(!box.classList.contains('open')); else loadWeather(); });
  box.querySelector('.hw-next').addEventListener('click', loadWeather);

  /* credit: 소리·마이크·날씨·시각화 출처를 펼치고 접기 */
  var cr = box.querySelector('.hw-cr'), credits = document.getElementById('hw-credits');
  cr.addEventListener('click', function () { credits.hidden = !credits.hidden; cr.setAttribute('aria-expanded', !credits.hidden); });

  /* 좁은 화면: 물결을 옆으로 밀거나 빈 곳을 톡 눌러도 다른 곳으로 (위아래로 밀면 평소처럼 스크롤) */
  var hero = box.closest('.hero'), from = null, swiped = 0;
  hero.addEventListener('touchstart', function (e) { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  hero.addEventListener('touchend', function (e) {
    if (!from || !narrow.matches) return;
    var dx = e.changedTouches[0].clientX - from.x, dy = e.changedTouches[0].clientY - from.y;
    from = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = Date.now(); loadWeather(); }
  }, { passive: true });
  hero.addEventListener('click', function (e) {
    if (narrow.matches && !box.hidden && Date.now() - swiped > 500 && !e.target.closest('a, button, .hero-weather')) loadWeather();
  });
  setInterval(show, 15000);
  loadWeather();
})();
