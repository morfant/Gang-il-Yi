/* 관리 페이지 — 크롬 File System Access API로 사이트 폴더에 직접 파일을 씁니다. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  let root = null; // DirectoryHandle
  try { localStorage.setItem('gy-admin', '1'); } catch (e) {} // 이 브라우저를 관리자용으로 표시 → 작업 페이지에 'edit' 링크와 'e' 단축키가 생김

  // ── 폴더 연결 (핸들은 IndexedDB에 저장해 다음에도 재사용) ─────────────
  const DB = 'gangilyi-admin', STORE = 'handles';
  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const saveHandle = async h => { const db = await idb(); const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(h, 'root'); };
  const loadHandle = async () => { const db = await idb(); return new Promise(res => { const q = db.transaction(STORE).objectStore(STORE).get('root'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); };

  async function verify(h) {
    try { await h.getDirectoryHandle('_projects'); await h.getDirectoryHandle('img'); await h.getDirectoryHandle('_data'); return true; }
    catch { return false; }
  }
  function setStatus(ok, msg) {
    $('#connect-status').textContent = msg;
    $('#connect-status').className = ok ? 'ok' : 'dim';
    $('#btn-connect').textContent = ok ? '다른 폴더 연결' : '사이트 폴더 연결';
    document.body.classList.toggle('connected', ok);
  }
  async function connect(pick) {
    if (!window.showDirectoryPicker) { setStatus(false, '이 브라우저는 폴더 접근을 지원하지 않습니다. 크롬을 사용하세요.'); return; }
    let h = pick ? null : await loadHandle();
    if (h && (await h.queryPermission({ mode: 'readwrite' })) !== 'granted') {
      if (!pick) { setStatus(false, `이전에 연결한 폴더(${h.name})가 있습니다. 버튼을 눌러 다시 허용하세요.`); $('#btn-connect').textContent = `${h.name} 다시 연결`; return; }
    }
    if (!h) { try { h = await window.showDirectoryPicker({ mode: 'readwrite' }); } catch { return; } }
    if ((await h.requestPermission({ mode: 'readwrite' })) !== 'granted') { setStatus(false, '쓰기 권한이 필요합니다.'); return; }
    if (!(await verify(h))) { setStatus(false, `${h.name} 안에 _projects / img / _data 폴더가 없습니다. 사이트 폴더(Gang-il-Yi)를 선택하세요.`); return; }
    root = h; await saveHandle(h);
    setStatus(true, `연결됨: ${h.name}`);
    if (window.__pendingEdit) { const slug = window.__pendingEdit; window.__pendingEdit = null; if (pf.load.querySelector(`option[value="${slug}"]`)) { pf.load.value = slug; pf.load.dispatchEvent(new Event('change')); } }
  }
  $('#btn-connect').addEventListener('click', async () => {
    const prev = await loadHandle();
    if (prev && !root) { await connect(false); if (root) return; }
    await connect(true);
  });
  // 새로고침 뒤 복원: 마지막 저장 상태 표시 + 편집 중이던 작업 다시 불러오기
  let lastSaved = null; try { lastSaved = JSON.parse(sessionStorage.getItem('gy-last-saved') || 'null'); } catch (e) {}
  if (lastSaved && Date.now() - lastSaved.ts < 10 * 60 * 1000) {
    const st = $('#project-status'); st.textContent = lastSaved.text; st.className = 'ok';
    const openBtn = $('#project-open'); openBtn.href = `/projects/${lastSaved.slug.replace(/_/g, '-')}/`; openBtn.hidden = false;
    if (lastSaved.reopen && !new URLSearchParams(location.search).get('edit')) window.__pendingEdit = lastSaved.slug;
  }
  const editParam = new URLSearchParams(location.search).get('edit');
  if (editParam) { window.__pendingEdit = editParam; $('#connect-status').textContent = `'${editParam}' 을(를) 불러오려면 폴더 연결이 필요합니다.`; }
  // 폴더 접근이 안 되는 브라우저(휴대폰 등)는 GitHub 모드: 글 탭만 쓰고 GitHub API로 바로 커밋
  const store = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const ghMode = !window.showDirectoryPicker || store('gy-gh-mode') === '1';
  if (!ghMode) connect(false);

  // ── 파일 유틸 ─────────────────────────────────────────────────────
  async function dir(path) { let d = root; for (const p of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(p); return d; }
  async function exists(dirPath, name) { try { await (await dir(dirPath)).getFileHandle(name); return true; } catch { return false; } }
  async function writeText(dirPath, name, text) { const fh = await (await dir(dirPath)).getFileHandle(name, { create: true }); const w = await fh.createWritable(); await w.write(text); await w.close(); }
  async function writeBlob(dirPath, name, blob) { const fh = await (await dir(dirPath)).getFileHandle(name, { create: true }); const w = await fh.createWritable(); await w.write(blob); await w.close(); }
  async function readText(dirPath, name) { const fh = await (await dir(dirPath)).getFileHandle(name); return (await fh.getFile()).text(); }
  const need = () => { if (!root) throw new Error('먼저 사이트 폴더를 연결하세요.'); };

  // ── 탭 ─────────────────────────────────────────────────────────────
  $$('.admin-tabs button').forEach(b => b.addEventListener('click', () => {
    $$('.admin-tabs button').forEach(x => x.classList.toggle('on', x === b));
    $$('.admin-tab').forEach(t => t.classList.toggle('on', t.id === 'tab-' + b.dataset.tab));
  }));

  // ── 반복 행 (미디어 / 링크) ─────────────────────────────────────────
  const rowTpl = {
    media: () => `<select name="mkind"><option value="youtube">YouTube</option><option value="soundcloud">SoundCloud</option><option value="bandcamp_album">Bandcamp album</option><option value="bandcamp_track">Bandcamp track</option><option value="vimeo">Vimeo</option></select><input name="mval" placeholder="주소 또는 ID"><button type="button" class="x" title="삭제">×</button>`,
    link: () => `<input name="llabel" placeholder="버튼 이름 (예: 전시 정보)"><input name="lurl" placeholder="https://…"><button type="button" class="x" title="삭제">×</button>`
  };
  function addRow(kind) { const d = document.createElement('div'); d.className = 'row ' + kind; d.innerHTML = rowTpl[kind](); d.querySelector('.x').onclick = () => d.remove(); $(`#${kind}-rows`).appendChild(d); }
  $$('[data-add]').forEach(b => b.addEventListener('click', () => addRow(b.dataset.add)));

  // ── 헬퍼 ────────────────────────────────────────────────────────────
  // 프로그램으로 값을 바꿔도 ⌘Z 되돌리기가 되도록 (execCommand 는 구식이지만 크롬에서 undo 스택을 유지하는 유일한 방법)
  // 브라우저 되돌리기가 안 되는 경우를 위해 자체 기록도 둠: 프로그램이 바꾼 값은 ⌘Z/Ctrl+Z 로 바로 직전 값으로 복구
  const undoLog = new WeakMap(); // el → [{before, after}]
  function setUndoable(el, text) {
    if (el.value === text) return;
    const before = el.value;
    el.focus(); el.select();
    let ok = false; try { ok = document.execCommand('insertText', false, text); } catch (e) {}
    if (!ok || el.value !== text) el.value = text;
    const log = undoLog.get(el) || []; log.push({ before, after: text }); undoLog.set(el, log);
    if (!el.dataset.undoHooked) {
      el.dataset.undoHooked = '1';
      el.addEventListener('keydown', e => {
        if (!(e.key === 'z' || e.key === 'Z') || !(e.metaKey || e.ctrlKey) || e.shiftKey) return;
        const l = undoLog.get(el) || []; const top = l[l.length - 1];
        if (top && el.value === top.after) { e.preventDefault(); l.pop(); el.value = top.before; el.dispatchEvent(new Event('input')); }
      });
    }
    el.dispatchEvent(new Event('input'));
  }
  const q = s => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  const slugify = s => s.toLowerCase().normalize('NFKD').replace(/[^\x00-\x7F]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const ext = f => (f.name.match(/\.[a-z0-9]+$/i) || ['.jpg'])[0].toLowerCase().replace('jpeg', 'jpg');
  function ytId(v) { const m = v.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/); return m ? m[1] : v.trim(); }
  function vimeoId(v) { const m = v.match(/vimeo\.com\/(?:video\/)?(\d+)/); return m ? m[1] : v.trim(); }
  function bcId(v) { const m = v.match(/(?:album|track)=(\d+)/); return m ? m[1] : v.replace(/\D/g, ''); }


  // ── 프로젝트 파일 읽기/쓰기 (front matter 부분집합) ────────────────
  const SCALARS = ['title', 'title_en', 'year', 'type', 'cover', 'medium', 'medium_en', 'featured', 'cv', 'period', 'event', 'event_en', 'venue', 'venue_en', 'role', 'role_en'];
  const unq = v => { v = v.trim(); const m = v.match(/^"((?:[^"\\]|\\.)*)"\s*(?:#.*)?$/) || v.match(/^'([^']*)'\s*(?:#.*)?$/); if (m) return m[1].replace(/\\(["\\])/g, '$1'); return v.replace(/\s+#.*$/, '').trim(); };
  function parseProject(text) {
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/); if (!m) throw new Error('front matter(---)를 찾을 수 없습니다.');
    const fm = m[1].split(/\r?\n/), body = m[2].replace(/^\n+/, '');
    const out = { scalars: {}, tags: [], media: [], links: [], extra: [] };
    let mode = null, cur = null;
    for (const raw of fm) {
      if (!raw.trim() || /^\s*#/.test(raw)) continue;
      if (/^\S/.test(raw)) { // 최상위 키
        mode = null; cur = null;
        const k = raw.match(/^([\w-]+):\s*(.*)$/); if (!k) { out.extra.push(raw); continue; }
        const key = k[1], val = k[2];
        if (key === 'tags') { const l = val.match(/^\[(.*)\]/); out.tags = l ? l[1].split(',').map(x => unq(x)).filter(Boolean) : []; if (!l && val.trim() === '') mode = 'tags'; }
        else if (key === 'media') mode = 'media';
        else if (key === 'links') mode = 'links';
        else if (SCALARS.includes(key)) out.scalars[key] = unq(val);
        else out.extra.push(raw);
        continue;
      }
      const t = raw.trim();
      if (mode === 'tags' && t.startsWith('- ')) out.tags.push(unq(t.slice(2)));
      else if (mode === 'media' && t.startsWith('- ')) {
        const mm = t.slice(2).match(/^(\w+):\s*(.*)$/); if (!mm) continue;
        if (mm[1] === 'bandcamp') { const b = mm[2].match(/(album|track):\s*"?(\d+)"?/); if (b) out.media.push({ kind: 'bandcamp_' + b[1], val: b[2] }); }
        else out.media.push({ kind: mm[1], val: unq(mm[2]) });
      }
      else if (mode === 'links') {
        if (t.startsWith('- ')) { cur = {}; out.links.push(cur); const mm = t.slice(2).match(/^(\w+):\s*(.*)$/); if (mm) cur[mm[1]] = unq(mm[2]); }
        else if (cur) { const mm = t.match(/^(\w+):\s*(.*)$/); if (mm) cur[mm[1]] = unq(mm[2]); }
      }
    }
    return { ...out, body };
  }
  function mediaLine(kind, val) {
    if (kind === 'youtube') return `  - youtube: ${q(ytId(val))}`;
    if (kind === 'vimeo') return `  - vimeo: ${q(vimeoId(val))}`;
    if (kind === 'soundcloud') return `  - soundcloud: ${q(val)}`;
    if (kind === 'bandcamp_album') return `  - bandcamp: { album: ${q(bcId(val))} }`;
    if (kind === 'bandcamp_track') return `  - bandcamp: { track: ${q(bcId(val))} }`;
    return `  - ${kind}: ${q(val)}`;
  }
  function serializeProject(d) {
    const s = d.scalars, fm = [`title: ${q(s.title)}`];
    if (s.title_en) fm.push(`title_en: ${q(s.title_en)}`);
    if (s.year) fm.push(`year: ${s.year}`);
    if (s.type) fm.push(`type: ${s.type}`);
    fm.push(`tags: [${d.tags.join(', ')}]`);
    if (s.cover) fm.push(`cover: ${s.cover}`);
    if (s.medium) fm.push(`medium: ${q(s.medium)}`);
    if (s.medium_en) fm.push(`medium_en: ${q(s.medium_en)}`);
    if (s.featured === true || s.featured === 'true') fm.push('featured: true');
    if (d.media.length) fm.push('media:', ...d.media.map(m => mediaLine(m.kind, m.val)));
    if (d.links.length) fm.push('links:', ...d.links.map(l => `  - label: ${q(l.label || l.url)}\n    url: ${q(l.url)}`));
    fm.push(...d.extra);
    fm.push('# CV 항목 (cv: exhibition|performance|dance|workshop|research|false)', `cv: ${s.cv || 'false'}`);
    if (s.cv && s.cv !== 'false') { fm.push(`period: ${q(s.period || s.year)}`); for (const k of ['event', 'event_en', 'venue', 'venue_en', 'role', 'role_en']) if (s[k]) fm.push(`${k}: ${q(s[k])}`); }
    return `---\n${fm.join('\n')}\n---\n\n${d.body.replace(/\s+$/, '')}\n`;
  }
  window.__adminParse = parseProject; window.__adminSerialize = serializeProject; // 테스트용

  // ── 프로젝트 폼 ─────────────────────────────────────────────────────
  const pf = $('#tab-project');
  pf.title_en.addEventListener('input', () => { if (!pf.slug.dataset.manual && !editing) pf.slug.value = slugify(pf.title_en.value); });
  pf.slug.addEventListener('input', () => { pf.slug.dataset.manual = pf.slug.value ? '1' : ''; });
  // 연도를 넣으면 기간(period)이 비어 있을 때 자동으로 채움 — 월까지 적고 싶으면 뒤에 .08 처럼 덧붙이기
  pf.year.addEventListener('input', () => { if (!pf.period.dataset.manual) pf.period.value = pf.year.value; });
  pf.period.addEventListener('input', () => { pf.period.dataset.manual = pf.period.value && pf.period.value !== pf.year.value ? '1' : ''; });

  let editing = null; // { slug, data } 편집 중인 기존 작업

  function nextImageIndex(slug, text) { let n = -1; for (const m of text.matchAll(new RegExp(`/img/${slug}_(\\d+)\\.`, 'g'))) n = Math.max(n, +m[1]); return n + 1; }

  function collectProject() {
    const v = n => pf[n].value.trim();
    const slug = v('slug');
    if (!slug) throw new Error('파일 이름(slug)을 입력하세요. 영어 제목이 없으면 직접 영문으로 적어 주세요.');
    const d = editing ? editing.data : { scalars: {}, tags: [], media: [], links: [], extra: [], body: '' };
    const s = d.scalars;
    for (const k of ['title', 'title_en', 'year', 'type', 'medium', 'medium_en', 'cv', 'period', 'event', 'event_en', 'venue', 'venue_en', 'role', 'role_en']) s[k] = v(k);
    s.featured = pf.featured.checked;
    d.tags = v('tags').split(/[,，]/).map(t => t.trim()).filter(Boolean);
    d.media = $$('.row.media', pf).map(r => ({ kind: r.querySelector('[name=mkind]').value, val: r.querySelector('[name=mval]').value.trim() })).filter(m => m.val);
    d.links = $$('.row.link', pf).map(r => ({ label: r.querySelector('[name=llabel]').value.trim(), url: r.querySelector('[name=lurl]').value.trim() })).filter(l => l.url);

    // 본문
    let body = editing ? pf.body_raw.value : [v('body_ko'), v('body_en')].filter(Boolean).join('\n\n');
    // 이미지: 기존 번호 다음부터
    const files = []; let n = nextImageIndex(slug, (s.cover || '') + ' ' + body);
    const cover = pf.cover.files[0] || null, images = [...pf.images.files];
    if (cover) { const name = `${slug}_${n++}${ext(cover)}`; files.push({ name, file: cover }); s.cover = `/img/${name}`; }
    const added = images.map(f => { const name = `${slug}_${n++}${ext(f)}`; files.push({ name, file: f }); return `![](/img/${name})`; });
    const sep = pf.img_layout.value === 'single' ? '\n\n' : '\n';
    if (added.length) body = (body.replace(/\s+$/, '') + '\n\n' + added.join(sep)).trim();
    d.body = body;
    return { slug, md: serializeProject(d), files };
  }

  // ── 기존 작업 불러오기 ────────────────────────────────────────────
  function setEditMode(on) {
    $('#body-new').hidden = on; $('#body-edit').hidden = !on; $('#btn-new').hidden = !on; $('#img-reflow').hidden = !on;
    pf.slug.readOnly = on; pf.title.required = true;
    if (!on) { editing = null; pf.reset(); $('#media-rows').innerHTML = ''; $('#link-rows').innerHTML = ''; $('#cover-current').textContent = ''; $('#edit-status').textContent = ''; $('#project-preview').hidden = true; pf.slug.dataset.manual = ''; pf.period.dataset.manual = ''; $('#project-open').hidden = true; try { sessionStorage.removeItem('gy-last-saved'); } catch (e) {} }
  }
  $('#btn-new').addEventListener('click', () => setEditMode(false));
  // 본문의 이미지 줄 배치 바꾸기: 격자(연속) ↔ 단독(빈 줄로 분리)
  const IMG = '!\\[[^\\]]*\\]\\([^)]+\\)';
  const toGrid = t => { let prev; do { prev = t; t = t.replace(new RegExp(`(${IMG})[ \\t]*\\n[ \\t]*\\n+(?=${IMG})`, 'g'), '$1\n'); } while (t !== prev); return t; };
  const toSingle = t => t.replace(new RegExp(`(${IMG})[ \\t]*\\n(?=${IMG})`, 'g'), '$1\n\n');
  $('#btn-img-grid').addEventListener('click', () => setUndoable(pf.body_raw, toGrid(pf.body_raw.value)));
  $('#btn-img-single').addEventListener('click', () => setUndoable(pf.body_raw, toSingle(pf.body_raw.value)));
  // 불러온(또는 마지막 저장한) 원본으로 본문 되돌리기
  $('#btn-body-revert').addEventListener('click', () => { if (editing) setUndoable(pf.body_raw, editing.data.body); });
  pf.load.addEventListener('change', async () => {
    const slug = pf.load.value; if (!slug) return;
    try {
      need();
      const text = await readText('_projects', slug + '.md');
      const d = parseProject(text);
      setEditMode(true); editing = { slug, data: d }; pf.load.value = slug;
      const s = d.scalars;
      pf.slug.value = slug; pf.slug.dataset.manual = '1';
      for (const k of ['title', 'title_en', 'year', 'type', 'medium', 'medium_en', 'cv', 'period', 'event', 'event_en', 'venue', 'venue_en', 'role', 'role_en']) if (pf[k]) pf[k].value = s[k] || '';
      if (!s.cv) pf.cv.value = 'false';
      pf.period.dataset.manual = '1';
      pf.featured.checked = s.featured === 'true';
      pf.tags.value = d.tags.join(', ');
      $('#cover-current').textContent = s.cover ? `현재: ${s.cover} (새 파일을 고르면 교체)` : '커버 없음 (글자 타일로 표시)';
      $('#media-rows').innerHTML = ''; d.media.forEach(m => { addRow('media'); const r = $('#media-rows').lastElementChild; r.querySelector('[name=mkind]').value = m.kind; r.querySelector('[name=mval]').value = m.val; });
      $('#link-rows').innerHTML = ''; d.links.forEach(l => { addRow('link'); const r = $('#link-rows').lastElementChild; r.querySelector('[name=llabel]').value = l.label || ''; r.querySelector('[name=lurl]').value = l.url || ''; });
      pf.body_raw.value = d.body;
      $('#edit-status').textContent = `편집 중: _projects/${slug}.md` + (d.extra.length ? ` (기타 항목 ${d.extra.length}개는 그대로 유지)` : '');
      $('#edit-status').className = 'ok';
    } catch (err) { $('#edit-status').textContent = '오류: ' + err.message; $('#edit-status').className = 'err'; }
  });

  $('#btn-preview').addEventListener('click', () => {
    try { const { md } = collectProject(); const pre = $('#project-preview'); pre.textContent = md; pre.hidden = false; }
    catch (e) { $('#project-status').textContent = e.message; }
  });

  pf.addEventListener('submit', async e => {
    e.preventDefault(); const st = $('#project-status');
    try {
      need();
      const { slug, md, files } = collectProject();
      const fname = slug + '.md';
      if (!editing && await exists('_projects', fname) && !confirm(`_projects/${fname} 가 이미 있습니다. 덮어쓸까요?`)) return;
      for (const f of files) if (await exists('img', f.name) && !confirm(`img/${f.name} 가 이미 있습니다. 덮어쓸까요?`)) return;
      st.textContent = '저장 중…';
      for (const f of files) await writeBlob('img', f.name, f.file);
      await writeText('_projects', fname, md);
      st.textContent = `${editing ? '수정 저장됨' : '저장됨'}: _projects/${fname}` + (files.length ? ` + 이미지 ${files.length}개` : '') + '. 미리보기 서버가 2~3초 뒤 반영합니다.';
      const openBtn = $('#project-open'); openBtn.href = `/projects/${slug.replace(/_/g, '-')}/`; openBtn.hidden = false;
      // 저장 → 사이트 재생성 → 미리보기가 이 페이지를 새로고침하므로, 상태를 기억해 두고 새로고침 뒤 복원
      try { sessionStorage.setItem('gy-last-saved', JSON.stringify({ slug, ts: Date.now(), text: st.textContent, reopen: !!editing })); } catch (e) {}
      if (editing) editing.data = parseProject(md);
      st.className = 'ok';
    } catch (err) { st.textContent = '오류: ' + err.message; st.className = 'err'; }
  });

  // ── CV 항목 (cv.yml) ───────────────────────────────────────────────
  $('#tab-cvitem').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, st = $('#cvitem-status');
    try {
      need();
      const sec = f.section.value, v = n => f[n].value.trim();
      let yml = await readText('_data', 'cv.yml');
      const item = [`      - period: ${q(v('period'))}`, `        ko: ${q(v('ko'))}`, `        en: ${q(v('en'))}`];
      if (v('url')) item.push(`        url: ${v('url')}`);
      const block = item.join('\n') + '\n';
      // 해당 섹션 블록 찾기
      const start = yml.indexOf(`  - id: ${sec}\n`);
      if (start < 0) throw new Error(`cv.yml에 섹션 ${sec} 이 없습니다.`);
      const nextSec = yml.indexOf('\n  - id: ', start + 1);
      const end = nextSec < 0 ? yml.length : nextSec + 1;
      let section = yml.slice(start, end);
      const itemsIdx = section.indexOf('    items:\n');
      if (itemsIdx >= 0) section = section.slice(0, itemsIdx + 11) + block + section.slice(itemsIdx + 11);
      else section = section.replace(/\n*$/, '\n') + '    items:\n' + block + '\n';
      yml = yml.slice(0, start) + section + yml.slice(end);
      await writeText('_data', 'cv.yml', yml);
      st.textContent = `추가됨 (${sec}). /cv/ 에서 확인하세요.`; st.className = 'ok'; f.reset();
    } catch (err) { st.textContent = '오류: ' + err.message; st.className = 'err'; }
  });

  // ── 소개글 (bio.yml) ───────────────────────────────────────────────
  const bf = $('#tab-bio');
  function parseBio(yml) {
    const out = {};
    for (const k of ['ko', 'en']) {
      const m = yml.match(new RegExp(`^${k}: >-\\n((?:  .*\\n?)+)`, 'm'));
      out[k] = m ? m[1].split('\n').map(l => l.replace(/^  /, '')).join(' ').replace(/\s+/g, ' ').trim() : '';
    }
    return out;
  }
  const fold = s => s.trim().split(/(?<=[.!?。])\s+/).map(l => '  ' + l).join('\n');
  $('#btn-bio-load').addEventListener('click', async () => {
    const st = $('#bio-status');
    try { need(); const b = parseBio(await readText('_data', 'bio.yml')); bf.ko.value = b.ko; bf.en.value = b.en; st.textContent = '불러왔습니다.'; st.className = 'ok'; }
    catch (err) { st.textContent = '오류: ' + err.message; st.className = 'err'; }
  });
  bf.addEventListener('submit', async e => {
    e.preventDefault(); const st = $('#bio-status');
    try {
      need();
      const yml = `# 작가 소개글 — CV 페이지와 PDF 상단에 들어갑니다. 여기 한 곳만 고치면 됩니다.\nko: >-\n${fold(bf.ko.value)}\nen: >-\n${fold(bf.en.value)}\n`;
      await writeText('_data', 'bio.yml', yml);
      st.textContent = '저장됨. /cv/ 에서 확인하세요.'; st.className = 'ok';
    } catch (err) { st.textContent = '오류: ' + err.message; st.className = 'err'; }
  });

  // ── 한→영 자동 번역 (크롬 내장 온디바이스 Translator API, 키·비용 없음) ────
  const PAIRS = [['title', 'title_en'], ['medium', 'medium_en'], ['venue', 'venue_en'], ['event', 'event_en'], ['role', 'role_en']];
  let translator = null;
  async function getTranslator(onProgress) {
    if (translator) return translator;
    if (!('Translator' in self)) throw new Error('이 크롬에는 내장 번역기가 없습니다 (크롬 138 이상 필요).');
    const avail = await Translator.availability({ sourceLanguage: 'ko', targetLanguage: 'en' });
    if (avail === 'unavailable') throw new Error('한→영 번역 모델을 쓸 수 없습니다.');
    translator = await Translator.create({ sourceLanguage: 'ko', targetLanguage: 'en', monitor(m) { m.addEventListener('downloadprogress', e => onProgress && onProgress(e.loaded)); } });
    return translator;
  }
  async function translateInto(koEl, enEl, statusEl) {
    const src = koEl.value.trim(); if (!src) { statusEl.textContent = '한국어 칸이 비어 있습니다.'; return; }
    try {
      statusEl.textContent = '번역 중…'; statusEl.className = 'dim';
      const t = await getTranslator(p => { statusEl.textContent = `번역 모델 내려받는 중 ${Math.round(p * 100)}%`; });
      setUndoable(enEl, (await t.translate(src)).trim());
      statusEl.textContent = '번역했습니다. 표현을 확인·수정하세요 (⌘Z로 되돌릴 수 있음).'; statusEl.className = 'ok';
    } catch (e) { statusEl.textContent = '번역 실패: ' + e.message; statusEl.className = 'err'; }
  }
  function addTranslateButton(koEl, enEl) {
    const label = enEl.closest('label'); if (!label) return;
    const wrap = document.createElement('div'); wrap.className = 'tr-row';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small'; b.textContent = '← 한국어에서 번역';
    const st = document.createElement('span'); st.className = 'dim';
    b.addEventListener('click', () => translateInto(koEl, enEl, st));
    wrap.append(b, st); label.appendChild(wrap); // 영어 칸 바로 아래 (grid 셀 안)
  }
  if ('Translator' in self) {
    PAIRS.forEach(([ko, en]) => addTranslateButton(pf[ko], pf[en]));
    const cf = $('#tab-cvitem'); addTranslateButton(cf.ko, cf.en);
    // 프로젝트 폼: 비어 있는 영어 칸 한 번에 채우기
    const all = document.createElement('button'); all.type = 'button'; all.className = 'btn small'; all.textContent = '비어 있는 영어 칸 모두 번역';
    const allSt = document.createElement('span'); allSt.className = 'dim';
    all.addEventListener('click', async () => { for (const [ko, en] of PAIRS) if (pf[ko].value.trim() && !pf[en].value.trim()) await translateInto(pf[ko], pf[en], allSt); if (!allSt.textContent) allSt.textContent = '채울 칸이 없습니다.'; });
    const row = document.createElement('div'); row.className = 'actions tr-all'; row.append(all, allSt);
    $('#btn-preview').closest('.actions').before(row);
  }

  // ── 사이트에 올리기 (로컬 도우미 127.0.0.1:4001 → ./publish.sh) ──────
  const HELPER = 'http://127.0.0.1:4001';
  const pubReady = $('#publish-ready'), pubFallback = $('#publish-fallback'), pubChanges = $('#publish-changes'), pubLog = $('#publish-log');
  if (!/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) {   // 도우미는 로컬 주소에서 온 요청만 받는다
    pubFallback.innerHTML = $('#psync-fallback').innerHTML = '여기(gangilyi.xyz)에서는 이 버튼을 쓸 수 없습니다. 위의 <b>GitHub로 글쓰기</b>로 쓰거나, 이 컴퓨터의 <a href="http://127.0.0.1:4000/admin/">127.0.0.1:4000/admin/</a> 에서 올리세요. 폴더에 저장한 내용은 그대로 있습니다.';
  }
  async function refreshStatus() {
    try {
      const r = await fetch(HELPER + '/status', { cache: 'no-store' }); if (!r.ok) throw 0;
      const t = (await r.text()).trim(); const n = t ? t.split('\n').length : 0;
      pubReady.hidden = false; pubFallback.hidden = true;
      pubChanges.textContent = n ? `올릴 변경 사항 ${n}개 파일:` : '올릴 변경 사항이 없습니다.';
      if (n) { const ul = document.createElement('ul'); ul.className = 'dim'; t.split('\n').forEach(l => { const li = document.createElement('li'); li.textContent = l.trim(); ul.appendChild(li); }); pubChanges.appendChild(ul); }
      $('#btn-publish').disabled = !n;
      // 배포 중 PDF가 다시 생성되면 미리보기가 페이지를 새로고침하므로, 마지막 결과를 도우미에서 다시 받아 보여 줍니다
      const last = await (await fetch(HELPER + '/last', { cache: 'no-store' })).json();
      const b = $('#btn-publish');
      if (last.state === 'running') { b.disabled = true; b.textContent = '올리는 중… (PDF 생성 포함, 30초쯤)'; pubLog.hidden = false; pubLog.textContent = '진행 중입니다…'; pubLog.className = 'preview'; }
      else if (b.textContent !== '사이트에 올리기') { b.textContent = '사이트에 올리기'; }
      if (last.state !== 'running' && last.output && Date.now() / 1000 - last.ts < 600) { pubLog.hidden = false; pubLog.textContent = last.output; pubLog.className = 'preview ' + (last.state === 'ok' ? 'ok' : 'err'); }
    } catch { pubReady.hidden = true; pubFallback.hidden = false; }
  }
  if (!ghMode) { refreshStatus(); setInterval(refreshStatus, 4000); }
  $('#btn-publish').addEventListener('click', async () => {
    const b = $('#btn-publish'); b.disabled = true; b.textContent = '올리는 중… (PDF 생성 포함, 30초쯤)';
    pubLog.hidden = false; pubLog.textContent = '';
    try {
      const r = await fetch(HELPER + '/publish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: $('#publish-message').value }) });
      pubLog.textContent = await r.text(); pubLog.className = 'preview ' + (r.ok ? 'ok' : 'err');
      if (r.ok) $('#publish-message').value = '';
    } catch (e) { pubLog.textContent = '도우미 서버에 연결할 수 없습니다: ' + e.message; pubLog.className = 'preview err'; }
    b.textContent = '사이트에 올리기'; refreshStatus();
  });
  // ── 글 (공개: _writing/ · 비공개: _writing/private/ = 별도 비공개 저장소) ──────
  const wf = $('#tab-writing');
  const WKEYS = ['title', 'title_en', 'subtitle', 'date', 'status', 'text_style'];
  const PRIV = '_writing/private', PUB = '_writing';
  const wDir = priv => priv ? PRIV : PUB;
  const isPriv = () => wf.vis.value === 'private';

  // 저장소 두 가지: 폴더(File System Access) / GitHub(Contents API)
  const fsStore = {
    async check(priv) { need(); if (priv) { try { await dir(PRIV); } catch { throw new Error('_writing/private 폴더가 없습니다. 먼저 터미널에서 git clone git@github.com:morfant/gangilyi-writing.git _writing/private 를 실행하세요.'); } } },
    read: (priv, slug) => readText(wDir(priv), slug + '.md'),
    exists: (priv, slug) => exists(wDir(priv), slug + '.md'),
    write: (priv, slug, md) => writeText(wDir(priv), slug + '.md', md),
    async remove(priv, slug) { await (await dir(wDir(priv))).removeEntry(slug + '.md'); }
  };
  const GH = { pub: { repo: 'morfant/Gang-il-Yi', branch: 'master', dir: '_writing' }, priv: { repo: 'morfant/gangilyi-writing', branch: 'main', dir: '' } };
  const TOKEN = 'gy-gh-token';
  const ghRepo = priv => priv ? GH.priv : GH.pub;
  const ghPath = (priv, slug) => (ghRepo(priv).dir ? ghRepo(priv).dir + '/' : '') + slug + '.md';
  const b64enc = t => { let b = ''; for (const c of new TextEncoder().encode(t)) b += String.fromCharCode(c); return btoa(b); };
  const b64dec = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0)));
  async function gh(method, url, body) {
    const token = store(TOKEN); if (!token) throw new Error('먼저 위에서 GitHub 토큰을 연결하세요.');
    const r = await fetch('https://api.github.com' + url, { method, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 404 && method === 'GET') return null;
    if (!r.ok) {
      if (r.status === 401) throw new Error('토큰이 틀렸거나 만료됐습니다.');
      if (r.status === 403 || r.status === 404) throw new Error('권한이 없습니다. 토큰의 저장소 선택과 Contents: Read and write 를 확인하세요.');
      if (r.status === 409 || r.status === 422) throw new Error('다른 기기에서 먼저 고친 글입니다. 쓰던 본문을 복사해 두고, 글을 다시 불러온 뒤 붙여 넣으세요.');
      throw new Error('GitHub 오류 ' + r.status);
    }
    return r.json();
  }
  const ghShas = {}; // 불러온 시점의 버전 — 저장할 때 같이 보내 다른 기기의 수정을 덮어쓰지 않게 함
  const ghKey = (priv, slug) => ghRepo(priv).repo + ':' + slug;
  const ghGet = (priv, path) => { const c = ghRepo(priv); return gh('GET', `/repos/${c.repo}/contents/${path}?ref=${c.branch}`); };
  const ghStore = {
    async check() { if (!store(TOKEN)) throw new Error('먼저 위에서 GitHub 토큰을 연결하세요.'); },
    async read(priv, slug) {
      const f = await ghGet(priv, ghPath(priv, slug)); if (!f) throw new Error('글을 찾을 수 없습니다.');
      ghShas[ghKey(priv, slug)] = f.sha; return b64dec(f.content);
    },
    exists: async (priv, slug) => !!(await ghGet(priv, ghPath(priv, slug))),
    async write(priv, slug, md) {
      const c = ghRepo(priv), sha = ghShas[ghKey(priv, slug)];
      const r = await gh('PUT', `/repos/${c.repo}/contents/${ghPath(priv, slug)}`, { message: `글: ${slug}`, content: b64enc(md), branch: c.branch, ...(sha ? { sha } : {}) });
      ghShas[ghKey(priv, slug)] = r.content.sha;
    },
    async remove(priv, slug) {
      const c = ghRepo(priv);
      await gh('DELETE', `/repos/${c.repo}/contents/${ghPath(priv, slug)}`, { message: `글 이동: ${slug}`, sha: ghShas[ghKey(priv, slug)], branch: c.branch });
      delete ghShas[ghKey(priv, slug)];
    },
    async list() {
      const out = [];
      for (const priv of [true, false]) {
        const files = (await ghGet(priv, ghRepo(priv).dir) || []).filter(f => f.type === 'file' && /\.md$/.test(f.name) && f.name !== 'README.md');
        out.push(...await Promise.all(files.map(async f => {
          const slug = f.name.replace(/\.md$/, ''); let s = {};
          try { s = parseWriting(b64dec((await ghGet(priv, ghPath(priv, slug))).content)).scalars; } catch (e) {}
          return { slug, priv, title: s.title || slug, date: (s.date || '').slice(0, 10) };
        })));
      }
      return out.sort((a, b) => b.date.localeCompare(a.date));
    }
  };
  const ws = ghMode ? ghStore : fsStore;
  let wediting = null; // { slug, priv, data }
  const splitTags = t => [...new Set(t.split(/[,，]/).map(x => x.trim()).filter(Boolean))];
  function parseWriting(text) {
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/); if (!m) throw new Error('front matter(---)를 찾을 수 없습니다.');
    const scalars = {}, extra = []; let tags = [], inTags = false;
    for (const raw of m[1].split(/\r?\n/)) {
      const k = /^\S/.test(raw) && raw.match(/^([\w-]+):\s*(.*)$/);
      if (inTags && /^\s*- /.test(raw)) { tags.push(unq(raw.replace(/^\s*- /, ''))); continue; }
      inTags = false;
      if (k && k[1] === 'tags') { const l = k[2].match(/^\[(.*)\]/); tags = splitTags(l ? l[1] : unq(k[2])).map(unq); inTags = !tags.length; continue; }
      if (k && WKEYS.includes(k[1])) scalars[k[1]] = unq(k[2]); else extra.push(raw);
    }
    return { scalars, tags, extra, body: m[2].replace(/^\n+/, '') };
  }
  function serializeWriting(d) {
    const s = d.scalars, fm = [`title: ${q(s.title)}`];
    if (s.title_en) fm.push(`title_en: ${q(s.title_en)}`);
    fm.push(`date: ${s.date}`);
    if (s.subtitle) fm.push(`subtitle: ${q(s.subtitle)}`);
    if (s.status) fm.push(`status: ${s.status}`);
    if (s.text_style && s.text_style !== 'serif') fm.push(`text_style: ${s.text_style}`);
    if (d.tags && d.tags.length) fm.push(`tags: [${d.tags.map(q).join(', ')}]`);
    const extra = d.extra.filter(l => l.trim() !== ''); fm.push(...extra);
    return `---\n${fm.join('\n')}\n---\n${d.body.replace(/^\n+/, '').replace(/\s+$/, '')}\n`;
  }
  const today = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
  wf.date.value = today();
  wf.title_en.addEventListener('input', () => { if (!wf.slug.dataset.manual && !wediting) wf.slug.value = slugify(wf.title_en.value); });
  wf.slug.addEventListener('input', () => { wf.slug.dataset.manual = wf.slug.value ? '1' : ''; });

  // 저장은 지금 상태(새 글 = 비공개)를 유지하고, 공개/비공개 전환은 따로 있는 버튼으로만 함
  function updateVisNote() {
    const priv = isPriv(), badge = $('#vis-badge'), note = $('#vis-note');
    badge.textContent = priv ? '비공개' : '공개'; badge.className = priv ? 'badge-private' : 'badge-private badge-public';
    $('#btn-wsave').textContent = priv ? '비공개로 저장' : '공개 글 수정 저장';
    $('#btn-wvis').textContent = priv ? '공개하기' : '비공개로 전환';
    note.textContent = priv
      ? (ghMode ? '나만 볼 수 있습니다. 비공개 저장소에 저장됩니다.' : '나만 볼 수 있습니다. 쓴 뒤 아래 "비공개 글 동기화"로 비공개 저장소에 올려 두세요.')
      : (ghMode ? '공개된 글입니다. 저장하면 바로 gangilyi.xyz/writing/ 에 반영됩니다 (1~3분 뒤).' : '공개 글입니다. 저장한 뒤 "사이트에 올리기"를 해야 사이트에 반영됩니다.');
    $('#img-note').textContent = priv ? '이미지는 _writing/private/img/ 에 저장됩니다 (비공개 저장소). 나중에 공개로 전환할 글이면 이미지는 직접 img/ 로 옮겨야 합니다.' : '⚠ 이미지는 공개 사이트 폴더 img/ 에 저장되어 사이트에 올리면 공개됩니다.';
  }
  updateVisNote();

  // 이미 쓰는 태그를 눌러서 넣고 빼기
  const tagPick = $('#wtag-pick');
  function markTags() { const on = splitTags(wf.tags.value); tagPick.querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', on.includes(b.dataset.tag)); }); }
  tagPick.addEventListener('click', e => {
    const t = e.target.dataset.tag; if (!t) return;
    const on = splitTags(wf.tags.value); wf.tags.value = (on.includes(t) ? on.filter(x => x !== t) : [...on, t]).join(', '); markTags();
  });
  wf.tags.addEventListener('input', markTags); markTags();

  function setWEdit(on) {
    $('#btn-wnew').hidden = !on; wf.slug.readOnly = on;
    if (!on) { wediting = null; wf.reset(); wf.vis.value = 'private'; wf.date.value = today(); wf.slug.dataset.manual = ''; markTags(); $('#wedit-status').textContent = ''; $('#writing-status').textContent = ''; $('#writing-preview').hidden = true; $('#writing-render').hidden = true; $('#writing-open').hidden = true; updateVisNote(); }
  }
  $('#btn-wnew').addEventListener('click', () => setWEdit(false));
  wf.load.addEventListener('change', async () => {
    const slug = wf.load.value; if (!slug) return;
    const priv = !!wf.load.selectedOptions[0].dataset.private, st = $('#wedit-status');
    try {
      await ws.check(false);
      const d = parseWriting(await ws.read(priv, slug));
      setWEdit(true); wediting = { slug, priv, data: d }; wf.load.value = slug;
      for (const k of WKEYS) if (wf[k]) wf[k].value = d.scalars[k] || '';
      wf.date.value = (d.scalars.date || today()).slice(0, 10);
      wf.text_style.value = d.scalars.text_style || 'serif';
      wf.slug.value = slug; wf.slug.dataset.manual = '1';
      wf.vis.value = priv ? 'private' : 'public';
      wf.body.value = d.body;
      wf.tags.value = d.tags.join(', '); markTags();
      st.textContent = `편집 중: ${wDir(priv)}/${slug}.md` + (d.extra.length ? ` (기타 항목 ${d.extra.length}줄은 그대로 유지)` : ''); st.className = 'ok';
      updateVisNote();
    } catch (err) { st.textContent = '오류: ' + err.message; st.className = 'err'; }
  });

  // 이름 자동 생성: 영어 제목 → 없으면 날짜(20261223). 이미 있으면 _2, _3 … (저장된 뒤에는 바뀌지 않음)
  const autoBase = () => slugify(wf.title_en.value) || wf.date.value.replace(/-/g, '');
  async function autoSlug() {
    const base = autoBase(); let s = base, n = 2;
    while (await ws.exists(false, s) || await ws.exists(true, s)) s = `${base}_${n++}`;
    return s;
  }

  function collectWriting() {
    const v = n => wf[n].value.trim(), slug = v('slug') || autoBase(), priv = isPriv();
    const d = wediting ? wediting.data : { scalars: {}, extra: [], body: '' };
    for (const k of WKEYS) d.scalars[k] = k === 'text_style' ? wf.text_style.value : v(k);
    d.tags = splitTags(wf.tags.value);
    if (!d.scalars.date) throw new Error('날짜를 입력하세요.');
    let body = wf.body.value;
    const imgDir = priv ? PRIV + '/img' : 'img', urlBase = priv ? '/' : '/img/'; // 비공개 폴더의 이미지는 Jekyll 이 사이트 루트(/파일명)로 내보냄
    const files = []; let n = 0;
    for (const m of body.matchAll(new RegExp(`${slug}_(\\d+)\\.`, 'g'))) n = Math.max(n, +m[1] + 1);
    const added = [...wf.images.files].map(f => { const name = `${slug}_${n++}${ext(f)}`; files.push({ name, file: f }); return `![](${urlBase}${name})`; });
    if (added.length) body = (body.replace(/\s+$/, '') + '\n\n' + added.join('\n\n')).trim();
    d.body = body;
    return { slug, priv, md: serializeWriting(d), files, imgDir, d };
  }
  $('#btn-wpreview').addEventListener('click', () => {
    try { const pre = $('#writing-preview'); pre.textContent = collectWriting().md; pre.hidden = false; }
    catch (e) { $('#writing-status').textContent = e.message; $('#writing-status').className = 'err'; }
  });
  async function saveWriting() { // 저장에 성공하면 true
    const st = $('#writing-status'), btns = [$('#btn-wsave'), $('#btn-wvis')]; btns.forEach(b => { b.disabled = true; });
    try {
      await ws.check(isPriv());
      if (!wediting && (!wf.slug.dataset.manual || !wf.slug.value.trim())) wf.slug.value = await autoSlug();
      const { slug, priv, md, files, imgDir } = collectWriting(), fname = slug + '.md';
      const moving = !!wediting && wediting.priv !== priv;
      if (!wediting) {
        if (await ws.exists(false, slug) || await ws.exists(true, slug)) throw new Error(`같은 이름의 글(${fname})이 이미 있습니다. 다른 파일 이름을 쓰거나 위에서 불러와 편집하세요.`);
      } else if (moving && await ws.exists(priv, slug)) throw new Error(`옮길 곳에 같은 이름의 글(${fname})이 이미 있습니다.`);
      st.textContent = '저장 중…'; st.className = 'dim';
      if (files.length) {
        const parent = await dir(priv ? PRIV : '');
        await parent.getDirectoryHandle('img', { create: true });
        for (const f of files) { if (await exists(imgDir, f.name) && !confirm(`${imgDir}/${f.name} 가 이미 있습니다. 덮어쓸까요?`)) return; await writeBlob(imgDir, f.name, f.file); }
      }
      await ws.write(priv, slug, md);
      if (moving) await ws.remove(wediting.priv, slug); // 옛 위치에서 삭제 = 공개↔비공개 전환
      wediting = { slug, priv, data: parseWriting(md) };
      wf.slug.readOnly = true; $('#btn-wnew').hidden = false;
      st.textContent = `저장됨: ${wDir(priv)}/${fname}` + (moving ? ' (옛 위치에서 이동)' : '') + (files.length ? ` + 이미지 ${files.length}개` : '') + (priv ? '. 아래 "비공개 글 동기화"로 올려 두세요.' : '. 사이트에 올리려면 맨 아래 "사이트에 올리기".');
      if (ghMode) st.textContent = (priv ? '비공개로 저장됨' : '공개로 저장됨. 1~3분 뒤 사이트에 나옵니다') + (moving ? ' (옛 위치에서 이동)' : '') + '.';
      st.className = 'ok'; wf.images.value = ''; wf.body.value = wediting.data.body;
      const o = $('#writing-open'); o.href = `/writing/${slug.replace(/_/g, '-')}/`; o.hidden = ghMode && priv;
      updateVisNote(); if (ghMode) ghRefreshList().catch(() => {});
      return true;
    } catch (err) { st.textContent = '오류: ' + err.message; st.className = 'err'; return false; }
    finally { btns.forEach(b => { b.disabled = false; }); }
  }
  wf.addEventListener('submit', e => { e.preventDefault(); saveWriting(); });
  $('#btn-wvis').addEventListener('click', async () => {
    if (!wf.reportValidity()) return;
    const priv = isPriv();
    if (!confirm(priv ? (ghMode ? '이 글을 공개할까요? 바로 사이트에 게시됩니다.' : '이 글을 공개로 바꿀까요? "사이트에 올리기"를 하면 게시됩니다.')
                      : '이 글을 비공개로 바꿀까요? 사이트에서는 내려가지만, 이미 올렸던 내용은 공개 저장소의 GitHub 기록에 남습니다.')) return;
    wf.vis.value = priv ? 'public' : 'private';
    if (!(await saveWriting())) { wf.vis.value = wediting ? (wediting.priv ? 'private' : 'public') : (priv ? 'private' : 'public'); updateVisNote(); }
  });
  if ('Translator' in self) addTranslateButton(wf.title, wf.title_en);

  // 화면 안 미리보기 (marked 를 처음 누를 때만 불러옴 — 각주는 표시되지 않음)
  let markedLib = null;
  const loadMarked = () => markedLib || (markedLib = new Promise((res, rej) => { const el = document.createElement('script'); el.src = 'https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js'; el.integrity = 'sha384-/TQbtLCAerC3jgaim+N78RZSDYV7ryeoBCVqTuzRrFec2akfBkHS7ACQ3PQhvMVi'; el.crossOrigin = 'anonymous'; el.onload = () => res(window.marked); el.onerror = () => { markedLib = null; rej(new Error('미리보기 도구를 불러오지 못했습니다.')); }; document.head.appendChild(el); }));
  $('#btn-wrender').addEventListener('click', async () => {
    const box = $('#writing-render'), st = $('#writing-status');
    if (!box.hidden) { box.hidden = true; return; }
    try {
      const m = await loadMarked();
      const art = document.createElement('article'); art.className = 'text'; art.dataset.style = wf.text_style.value;
      const head = document.createElement('header'); head.className = 'text-head';
      const h1 = document.createElement('h1'); h1.textContent = wf.title.value; head.appendChild(h1);
      if (wf.subtitle.value) { const sub = document.createElement('p'); sub.className = 'text-subtitle'; sub.textContent = wf.subtitle.value; head.appendChild(sub); }
      const body = document.createElement('div'); body.className = 'text-body'; body.innerHTML = m.parse(wf.body.value, { gfm: true, breaks: true });
      art.append(head, body); box.replaceChildren(art); box.hidden = false;
    } catch (e) { st.textContent = e.message; st.className = 'err'; }
  });

  // GitHub 모드 화면
  async function ghRefreshList() {
    const cur = wediting && { slug: wediting.slug, priv: wediting.priv };
    const list = await ghStore.list();
    wf.load.replaceChildren(new Option('— 선택 —', ''), ...list.map(w => { const o = new Option(`${w.priv ? '🔒 ' : ''}${w.date.replace(/-/g, '.')} · ${w.title}`, w.slug); o.dataset.private = w.priv ? '1' : ''; return o; }));
    if (cur) { const o = [...wf.load.options].find(x => x.value === cur.slug && !!x.dataset.private === cur.priv); if (o) o.selected = true; }
    return list.length;
  }
  async function ghConnect() {
    const st = $('#gh-status'), has = !!store(TOKEN);
    $('#btn-gh-forget').hidden = !has; $('#gh-token').hidden = has; $('#btn-gh-save').hidden = has;
    if (!has) { st.textContent = ''; return; }
    st.textContent = '연결 확인 중…'; st.className = 'dim';
    try {
      for (const c of [GH.pub, GH.priv]) if (!(await gh('GET', '/repos/' + c.repo))) throw new Error(`${c.repo} 저장소에 접근할 수 없습니다. 토큰의 저장소 선택을 확인하세요.`);
      const n = await ghRefreshList(); st.textContent = `연결됨 · 글 ${n}편`; st.className = 'ok';
    } catch (e) { st.textContent = '오류: ' + e.message; st.className = 'err'; }
  }
  if (ghMode) {
    document.body.classList.add('gh-mode'); $('#gh-connect').hidden = false;
    wf.images.closest('label').hidden = true; $('#img-note').hidden = true;
    wf.load.replaceChildren(new Option('— 선택 —', ''));
    $('.admin-tabs [data-tab=writing]').click();
    ghConnect();
  }
  const ghSwitch = $('#btn-gh-mode');
  if (!window.showDirectoryPicker) $('#gh-switch').hidden = true;
  else if (ghMode) ghSwitch.textContent = '← 폴더 방식으로 돌아가기';
  ghSwitch.addEventListener('click', () => { try { if (ghMode) localStorage.removeItem('gy-gh-mode'); else localStorage.setItem('gy-gh-mode', '1'); } catch (e) {} location.reload(); });
  $('#btn-gh-save').addEventListener('click', () => { const t = $('#gh-token').value.trim(); if (!t) return; localStorage.setItem(TOKEN, t); $('#gh-token').value = ''; ghConnect(); });
  $('#btn-gh-forget').addEventListener('click', () => { localStorage.removeItem(TOKEN); ghConnect(); });

  // 비공개 글 동기화 (도우미 → _writing/private 안에서 git add/commit/pull --rebase/push)
  const psReady = $('#psync-ready'), psFallback = $('#psync-fallback'), psChanges = $('#psync-changes'), psLog = $('#psync-log');
  async function refreshPrivate() {
    try {
      const r = await fetch(HELPER + '/private-status', { cache: 'no-store' }); if (!r.ok) throw 0;
      const j = await r.json();
      psReady.hidden = false; psFallback.hidden = true;
      psChanges.textContent = !j.repo ? '_writing/private 에 git 저장소가 없습니다 (git clone git@github.com:morfant/gangilyi-writing.git _writing/private).' : j.changes.length ? `동기화할 변경 ${j.changes.length}개: ${j.changes.join(' · ')}` : '변경 사항 없음 (비공개 저장소와 같음).';
      $('#btn-psync').disabled = !j.repo;
    } catch { psReady.hidden = true; psFallback.hidden = false; }
  }
  if (!ghMode) { refreshPrivate(); setInterval(refreshPrivate, 5000); }
  $('#btn-psync').addEventListener('click', async () => {
    const b = $('#btn-psync'); b.disabled = true; psLog.hidden = false; psLog.textContent = '동기화 중…'; psLog.className = 'preview';
    try {
      const r = await fetch(HELPER + '/private-sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: $('#psync-message').value }) });
      psLog.textContent = await r.text(); psLog.className = 'preview ' + (r.ok ? 'ok' : 'err'); if (r.ok) $('#psync-message').value = '';
    } catch (e) { psLog.textContent = '도우미 서버에 연결할 수 없습니다: ' + e.message; psLog.className = 'preview err'; }
    b.disabled = false; refreshPrivate();
  });
})();
