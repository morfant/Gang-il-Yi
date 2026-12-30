/*
 * 먼 곳의 실시간 소리 듣기 — 홈 헤더의 '소리 듣기' 버튼이 쓴다 (home-sketch.js)
 * 〈또 다른 날씨〉 폰 페이지의 스트림 재생을 줄여 옮긴 것.
 * iOS 는 <audio> 라이브 스트림을 Web Audio 로 넘기지 않아 음량을 키울 수 없다 → fetch 로 받아 MP3 프레임을 ~1초씩 해독해 이어 붙인다.
 * 곳마다 크기가 크게 달라(−55 ~ −12 dB) 들리는 크기를 천천히 맞춘다.
 *   GYListen.stir(n)  음역별로 갑자기 커진 정도 — 물결이 떨리는 데 쓴다
 *   GYListen.play(url, onState) · GYListen.stop()   상태: 'connecting' | 'playing' | 'off' | 'error'
 */
window.GYListen = (function () {
  'use strict';
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx || !window.fetch || !window.ReadableStream || !window.AbortController) return null;

  const N = 38, PRE = 2, POST = 2, LEAD = 1.5, XF = 0.006;      // 조각 = 38프레임(~1초), 앞뒤 2프레임은 해독만 하고 버림
  const TARGET = -30, GAIN_MIN = -14, GAIN_MAX = 24;            // 맞출 크기(dBFS), 줄이고 키우는 한계(dB)
  const BR1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], BR2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
  let ac = null, limiter = null, ear = null, current = null;

  function head(b, i) {                                         // MPEG Layer III 프레임 헤더 → {len, sr, spf} | null
    if (b[i] !== 0xFF || (b[i + 1] & 0xE0) !== 0xE0) return null;
    const ver = (b[i + 1] >> 3) & 3, layer = (b[i + 1] >> 1) & 3, bri = b[i + 2] >> 4, sri = (b[i + 2] >> 2) & 3, pad = (b[i + 2] >> 1) & 1;
    if (ver === 1 || layer !== 1 || bri === 0 || bri === 15 || sri === 3) return null;
    const sr = SR[ver][sri], br = (ver === 3 ? BR1 : BR2)[bri];
    return ver === 3 ? { len: Math.floor(144000 * br / sr) + pad, sr, spf: 1152 } : { len: Math.floor(72000 * br / sr) + pad, sr, spf: 576 };
  }

  function wake() {                                             // 반드시 누른 순간에 불러야 소리가 허락된다
    if (!ac) {
      ac = new AudioCtx();
      limiter = ac.createDynamicsCompressor();
      limiter.threshold.value = -6; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.003; limiter.release.value = 0.25;
      ear = ac.createAnalyser(); ear.fftSize = 4096; ear.smoothingTimeConstant = 0;     // 물결이 읽는 귀 (stir)
      limiter.connect(ear); ear.connect(ac.destination);
    }
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}   // 아이폰 무음 스위치
    if (ac.state !== 'running') ac.resume();
  }

  function run(url, onState) {
    const abort = new AbortController(), level = ac.createGain(), out = ac.createGain(), g = { dead: false };
    out.gain.value = 0; level.connect(out); out.connect(limiter);
    let pend = new Uint8Array(0), frames = [], base = 0, cur = 0, info = null, t0 = null, q = Promise.resolve(), tries = 0, db = null, state = '';
    const say = s => { if (!g.dead && s !== state) { state = s; onState(s); } };
    const wait = setTimeout(() => { if (t0 === null) fail(); }, 12000);

    g.stop = fade => {
      if (g.dead) return;
      g.dead = true; clearTimeout(wait); abort.abort();
      out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(0, ac.currentTime, fade / 3);
      setTimeout(() => out.disconnect(), fade * 1000 + 500);
    };
    function fail() { say('error'); g.stop(0.1); if (current === g) current = null; }

    function match(a, from, len) {                              // 이 조각의 크기를 재어 배율을 천천히 옮긴다 (처음 한 번은 바로)
      const d = a.getChannelData(0), s = Math.floor(from * a.sampleRate), e = Math.min(d.length, s + Math.floor(len * a.sampleRate));
      let p = 0, n = 0; for (let i = s; i < e; i += 4) { p += d[i] * d[i]; n++; }
      const now = 10 * Math.log10(p / Math.max(1, n) + 1e-9), first = db === null;
      const want = Math.max(GAIN_MIN, Math.min(GAIN_MAX, TARGET - now));
      db = first ? want : db + (want - db) * (want < db ? 0.35 : 0.08);
      return { gain: Math.pow(10, db / 20), first };
    }
    async function decode(buf, c0, c) {
      const a = await ac.decodeAudioData(buf);
      if (g.dead) return;
      const f = info.spf / info.sr, pos = c * f, off = (c - c0) * f, dur = N * f, now = ac.currentTime;
      if (off + dur + XF > a.duration) return;
      if (t0 === null || t0 + pos < now + 0.05) t0 = now + (t0 === null ? LEAD : 0.6) - pos;     // 처음이거나 늦게 도착 → 다시 닻
      const at = t0 + pos, m = match(a, off, dur), src = ac.createBufferSource(), e = ac.createGain();
      if (m.first) { g.at = at; level.gain.setValueAtTime(m.gain, now); out.gain.setValueAtTime(0, at); out.gain.linearRampToValueAtTime(1, at + 2.5); setTimeout(() => say('playing'), (at - now) * 1000); }
      else level.gain.setTargetAtTime(m.gain, at, 0.4);
      src.buffer = a; src.connect(e); e.connect(level);
      e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(1, at + XF); e.gain.setValueAtTime(1, at + dur); e.gain.linearRampToValueAtTime(0, at + dur + XF);
      src.start(at, off, dur + XF);
    }
    function feed(v) {
      const b = new Uint8Array(pend.length + v.length); b.set(pend); b.set(v, pend.length);
      let i = 0;
      while (i + 4 <= b.length) {
        const h = head(b, i);
        if (!h) { i++; continue; }
        if (i + h.len + 4 > b.length) break;                    // 다음 헤더까지 와야 확정
        if (!head(b, i + h.len)) { i++; continue; }
        info = info || h; frames.push(b.slice(i, i + h.len)); i += h.len;
      }
      pend = b.slice(i);
      while (frames.length - cur >= N + POST) {
        const c0 = Math.max(0, cur - PRE), part = frames.slice(c0, cur + N + POST), ab = new Uint8Array(part.reduce((n, f) => n + f.length, 0));
        let o = 0; for (const f of part) { ab.set(f, o); o += f.length; }
        const g0 = base + c0, gc = base + cur; cur += N;
        q = q.then(() => decode(ab.buffer, g0, gc)).catch(() => {});
      }
      if (cur > 200) { const k = cur - PRE; frames = frames.slice(k); base += k; cur -= k; }
    }
    async function connect() {
      try {
        const res = await fetch(url + '?nocache=' + Date.now(), { cache: 'no-store', signal: abort.signal });
        if (!res.ok || !res.body) return fail();                // 404 = 지금 꺼져 있는 곳
        const rd = res.body.getReader();
        for (;;) { const r = await rd.read(); if (r.done || g.dead) break; tries = 0; feed(r.value); }
      } catch (e) {}
      if (g.dead) return;
      if (++tries > 3) return fail();                           // 끊김 → 잠깐 뒤 다시
      pend = new Uint8Array(0); setTimeout(() => { if (!g.dead) connect(); }, 1500);
    }
    say('connecting'); connect();
    return g;
  }

  /* 음역별로 '방금 전보다 달라진 만큼'(0~1)을 낮은 소리부터 n 칸으로. 그림 한 장마다 한 번 부른다. 소리가 없으면 null
     늘 나는 소리(바람·물·차 소리)는 바탕으로 익혀 두고, 그 위로 튀어나온 소리만 센다 → 조용한 곳의 잡음에는 가만히 있다 */
  let st = null, spec = null;
  function stir(n) {
    const g = current;
    if (!g || g.dead || !g.at || ac.currentTime < g.at) { st = null; return null; }
    if (!st || st.g !== g || st.n !== n) {
      const lo = 90, hi = 9000, bin = ac.sampleRate / ear.fftSize;                    // 90Hz ~ 9kHz 를 로그 간격으로
      st = { g, n, fast: new Float32Array(n), base: new Float32Array(n), dev: new Float32Array(n).fill(3), out: new Float32Array(n), from: [], to: [], first: true };
      for (let i = 0; i < n; i++) {
        const a = Math.floor(lo * Math.pow(hi / lo, i / n) / bin), b = Math.ceil(lo * Math.pow(hi / lo, (i + 1) / n) / bin);
        st.from.push(a); st.to.push(Math.max(b, a + 4));
      }
    }
    if (!spec) spec = new Float32Array(ear.frequencyBinCount);
    ear.getFloatFrequencyData(spec);
    const learning = ac.currentTime < g.at + 5;                                       // 소리가 커지며 들어오는 동안은 바탕만 익힌다
    for (let i = 0; i < n; i++) {
      let p = 0; for (let k = st.from[i]; k < st.to[i]; k++) p += Math.pow(10, Math.max(-140, spec[k]) / 10);
      const db = 10 * Math.log10(p / (st.to[i] - st.from[i]) + 1e-13);
      st.fast[i] = st.first ? db : st.fast[i] + (db - st.fast[i]) * 0.4;
      if (st.first) st.base[i] = db;
      const d = st.fast[i] - st.base[i];
      st.base[i] += d * (learning ? 0.15 : 0.012);
      st.dev[i] += (Math.min(Math.abs(d), 8) - st.dev[i]) * (learning ? 0.05 : 0.01);
      st.out[i] = learning ? 0 : Math.max(0, Math.min(1, (d - Math.max(3, st.dev[i] * 1.6)) / 11));
    }
    st.first = false;
    return st.out;
  }

  return {
    stir,
    play(url, onState) { wake(); if (current) current.stop(1.5); current = run(url, onState); },
    stop() { if (current) { current.stop(0.6); current = null; } }
  };
})();
