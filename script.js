/* MY BASE 공통 동작 */
(function () {
  var SITE = window.SITE || {};
  ['files', 'decks', 'events', 'periods', 'links'].forEach(function (k) { if (!SITE[k]) SITE[k] = []; });
  if (!SITE.timetable) SITE.timetable = {};
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var page = document.body.getAttribute('data-page');
  var root = document.documentElement;
  var now = new Date();
  var DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  var KIND = { exam: '시험', task: '과제', event: '일정' };

  /* ---------- 작은 도구 ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function svgIcon(paths, extra) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    paths.forEach(function (d) { var p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.appendChild(p); });
    if (extra) extra(svg, ns);
    return svg;
  }
  function eyeIcon() {
    return svgIcon(['M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z'], function (svg, ns) {
      var c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', '12'); c.setAttribute('cy', '12'); c.setAttribute('r', '3'); svg.appendChild(c);
    });
  }
  function shareIcon() { return svgIcon(['M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7', 'M12 3v12', 'M7 8l5-5 5 5']); }
  function pubBadge() { var b = el('span', 'pub'); b.appendChild(eyeIcon()); b.appendChild(document.createTextNode('공개')); return b; }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function parseYmd(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function dayLabel(d) { return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DAYS[d.getDay()] + '요일'; }
  var today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  function daysLeft(d) { return Math.round((d - today0) / 86400000); }
  function mins(s) { var p = s.split(':'); return +p[0] * 60 + +p[1]; }
  function fmtSize(b) {
    if (b < 1024) return b + 'B';
    if (b < 1048576) return Math.round(b / 1024) + 'KB';
    if (b < 1073741824) return (b / 1048576).toFixed(1) + 'MB';
    return (b / 1073741824).toFixed(1) + 'GB';
  }

  /* ---------- 알림 ---------- */
  var toastEl = document.getElementById('toast'), toastTimer = null;
  function toast(msg, ms, action) {
    if (!toastEl) return;
    toastEl.textContent = '';
    toastEl.appendChild(el('span', '', msg));
    if (action) {
      var b = el('button', '', action.label); b.type = 'button';
      b.addEventListener('click', function () { toastEl.classList.remove('show'); action.run(); });
      toastEl.appendChild(b);
    }
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, ms || (action ? 5000 : 2400));
  }

  /* ---------- 구글 로그인 (build.mjs 가 window.AUTH = { clientId } 를 넣었을 때만) ----------
     사이트 비밀번호 대신 구글 계정으로 들어와요. 주인(드라이브 코드를 만든 계정)은 모든 메뉴,
     친구는 주인이 '계정 관리'에서 허락한 메뉴만 보이고, 메모·일정은 계정마다 따로 저장돼요. */
  var AUTH = page === 'app' && window.AUTH && window.AUTH.clientId && window.DRIVE && window.DRIVE.url ? window.AUTH : null;
  var SESSION = null, ME = null;
  var USER_KEYS = ['mybase-data', 'mybase-fired', 'mybase-dayplan', 'mybase-reading-drive', 'mybase-tt'];
  if (AUTH) {
    try { SESSION = localStorage.getItem('mybase-session') || null; ME = JSON.parse(localStorage.getItem('mybase-me') || 'null'); } catch (e) {}
    if (!SESSION || !ME || !ME.email) { showLogin(); return; }
  }
  var OWNER = !AUTH || ME.role === 'owner';
  function can(menu) { return OWNER || (ME.menus || []).indexOf(menu) !== -1; }
  /* 자료실·발표 권한 단계(주인이 계정마다 정해요): public 공개만 보기 / all 비공개까지 보기 / upload 올리기까지 */
  var LEVEL = OWNER ? 'upload' : (['public', 'all', 'upload'].indexOf(ME.level) !== -1 ? ME.level : 'public');
  function canUpload(menu) { return OWNER || (LEVEL === 'upload' && can(menu)); }
  var VIEW_MENU = { calendar: 'calendar', event: 'calendar', reading: 'reading', read: 'reading', drill: 'reading', roots: 'reading', test: 'reading', book: 'reading', words: 'reading', files: 'files', slides: 'slides', diary: 'diary', 'diary-day': 'diary', plan: 'plan' };
  function viewAllowed(v) { return v === 'accounts' ? (AUTH && OWNER) : (!VIEW_MENU[v] || can(VIEW_MENU[v])); }
  if (AUTH) {
    document.body.classList.add(OWNER ? 'is-owner' : 'is-guest');
    ['calendar', 'reading', 'files', 'slides', 'diary', 'plan'].forEach(function (m) { if (!can(m)) document.body.classList.add('no-' + m); });
    if (!OWNER && canUpload('files')) document.body.classList.add('can-upload');
  }
  function signOut(msg) {
    try {
      localStorage.removeItem('mybase-session'); localStorage.removeItem('mybase-me');
      USER_KEYS.forEach(function (k) { localStorage.removeItem(k); });
      if (msg) sessionStorage.setItem('mybase-auth-msg', msg);
    } catch (e) {}
    location.replace(location.pathname);
  }
  function showLogin() {
    document.body.setAttribute('data-auth', 'out');
    var box = document.getElementById('auth'); if (!box) return;
    box.hidden = false;
    var msgEl = document.getElementById('auth-msg'), note = document.getElementById('auth-note');
    var again = document.getElementById('auth-again'), btnBox = document.getElementById('auth-google');
    var first = '';
    try { first = sessionStorage.getItem('mybase-auth-msg') || ''; sessionStorage.removeItem('mybase-auth-msg'); } catch (e) {}
    if (first) msgEl.textContent = first;
    var night = root.getAttribute('data-mode') === 'night';
    function draw() {
      if (!window.google || !google.accounts || !google.accounts.id) return false;
      google.accounts.id.initialize({ client_id: AUTH.clientId, callback: onCred, auto_select: false, cancel_on_tap_outside: true, itp_support: true, use_fedcm_for_button: true });
      btnBox.textContent = '';
      google.accounts.id.renderButton(btnBox, { theme: night ? 'filled_black' : 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'ko', width: 260 });
      return true;
    }
    function onCred(resp) {
      msgEl.textContent = '확인하는 중…'; note.hidden = true; btnBox.hidden = true;
      fetch(window.DRIVE.url, { method: 'POST', body: JSON.stringify({ action: 'login', idToken: resp && resp.credential }) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j || !j.ok) throw new Error((j && j.error) || '로그인하지 못했어요');
          if (j.status === 'pending') {
            msgEl.textContent = (j.name ? j.name + '님, ' : '') + '가입 신청을 보냈어요';
            note.textContent = '사이트 주인이 허락하면 다시 로그인해 주세요.'; note.hidden = false; again.hidden = false; return;
          }
          if (j.status === 'blocked') { msgEl.textContent = '들어올 수 없는 계정이에요'; note.hidden = true; again.hidden = false; return; }
          try {
            // 다른 계정이 쓰던 기기면 그 사람 자료를 지워요. 처음 로그인하는 주인은 이 기기에 있던 자료를 그대로 둬요(드라이브와 다시 맞춰요).
            var prevWho = localStorage.getItem('mybase-who');
            if (prevWho ? prevWho !== j.me.email : j.me.role !== 'owner') USER_KEYS.forEach(function (k) { localStorage.removeItem(k); });
            localStorage.setItem('mybase-who', j.me.email);
            localStorage.setItem('mybase-session', j.session);
            localStorage.setItem('mybase-me', JSON.stringify(j.me));
          } catch (e) {}
          location.reload();
        })
        .catch(function (e) { msgEl.textContent = e.message; again.hidden = false; });
    }
    again.addEventListener('click', function () {
      again.hidden = true; btnBox.hidden = false; note.hidden = false;
      msgEl.textContent = '구글 계정으로 들어와요';
      note.textContent = '처음이면 가입 신청이 돼요. 사이트 주인이 허락하면 들어올 수 있어요.';
      try { google.accounts.id.disableAutoSelect(); } catch (e) {}
      draw();
    });
    var gs = document.createElement('script');
    gs.src = 'https://accounts.google.com/gsi/client'; gs.async = true;
    gs.onload = function () { if (!draw()) msgEl.textContent = '구글 로그인을 불러오지 못했어요'; };
    gs.onerror = function () { msgEl.textContent = '구글 로그인을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'; };
    document.head.appendChild(gs);
  }

  /* ---------- 저장: 이 기기 + (연결했으면) 구글 드라이브 ----------
     build.mjs 가 window.DRIVE = { url, key } 를 넣어 줘요(구글 로그인 때는 key 없이 세션으로). 없으면 이 기기에만 저장해요. */
  var STORE_KEY = 'mybase-data';
  var store = {};
  try { store = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { store = {}; }
  var DRIVE = window.DRIVE && window.DRIVE.url ? window.DRIVE : null;
  var driveOn = !!(DRIVE && (AUTH ? SESSION : DRIVE.key));
  function authPart() { return AUTH ? { session: SESSION } : { key: (DRIVE && DRIVE.key) || '' }; }
  function drive(action, payload) {
    if (!DRIVE) return Promise.reject(new Error('드라이브가 연결되지 않았어요'));
    var body = Object.assign({ action: action }, authPart(), payload || {});
    return fetch(DRIVE.url, { method: 'POST', body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (AUTH && j && j.auth === false) { signOut(j.error || '다시 로그인해 주세요'); throw new Error(j.error || '다시 로그인해 주세요'); }
        if (!j || !j.ok) throw new Error((j && j.error) || '드라이브에서 답이 없어요');
        return j;
      });
  }
  /* 드라이브로 보낼 일을 잠깐 모았다가 한 번에 보내요. 화면을 닫을 때는 바로 보내요. */
  var pending = {}, pendTimer = null;
  function queue(id, action, payloadFn) {
    if (!driveOn) return;
    pending[id] = { action: action, fn: payloadFn };
    clearTimeout(pendTimer); pendTimer = setTimeout(function () { flush(false); }, 1200);
  }
  function flush(useBeacon) {
    clearTimeout(pendTimer); pendTimer = null;
    var jobs = pending; pending = {};
    Object.keys(jobs).forEach(function (id) {
      var payload = jobs[id].fn(), action = jobs[id].action;
      if (useBeacon && navigator.sendBeacon) {
        try { if (navigator.sendBeacon(DRIVE.url, JSON.stringify(Object.assign({ action: action }, authPart(), payload)))) return; } catch (e) {}
      }
      drive(action, payload).catch(function () {});
    });
  }
  /* 모아 둔 기록 저장을 기다리지 않고 바로 보내고, 드라이브의 답을 돌려줘요. */
  function saveNow() {
    if (!driveOn) return Promise.resolve(null);
    delete pending.store;
    return drive('save', { data: store });
  }
  var reloaders = [];
  function onStoreReload(fn) { reloaders.push(fn); }
  function writeLocal() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); return true; } catch (e) { return false; }
  }
  function saveStore() {
    store._t = Date.now();
    if (!writeLocal()) toast('이 기기에 저장하지 못했어요');
    queue('store', 'save', function () { return { data: store }; });
  }
  function storeHasData(x) {
    return ['events', 'todos', 'memos', 'links'].some(function (k) { return Array.isArray(x[k]) && x[k].length; }) || !!(x.marks && Object.keys(x.marks).length);
  }
  /* 다른 기기에서 더 나중에 바꾼 내용이 있으면 그걸로 바꿔요. */
  function pullStore() {
    if (!driveOn || page !== 'app') return;
    drive('load').then(function (j) {
      var remote = j.data && typeof j.data === 'object' ? j.data : null;
      var lt = store._t || 0, rt = (remote && remote._t) || 0;
      if (remote && rt > lt) {
        store = remote; writeLocal();
        reloaders.forEach(function (fn) { try { fn(); } catch (e) {} });
      } else if (lt > rt || (!remote && storeHasData(store))) {
        drive('save', { data: store }).catch(function () {});
      }
    }).catch(function () {});
  }
  function xIcon() { return svgIcon(['M6 6l12 12', 'M18 6L6 18']); }
  function delBtn(label, onClick) {
    var b = el('button', 'del-btn'); b.type = 'button'; b.setAttribute('aria-label', label);
    b.appendChild(xIcon());
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); onClick(); });
    return b;
  }

  /* ---------- 밤 모드 ---------- */
  function syncModeButtons() {
    var night = root.getAttribute('data-mode') === 'night';
    document.querySelectorAll('[data-mode-toggle]').forEach(function (b) {
      b.setAttribute('aria-pressed', night ? 'true' : 'false');
      var l = b.querySelector('.lbl'); if (l) l.textContent = night ? '낮 모드' : '밤 모드';
      b.setAttribute('aria-label', night ? '낮 모드로 바꾸기' : '밤 모드로 바꾸기');
    });
  }
  document.querySelectorAll('[data-mode-toggle]').forEach(function (b) {
    b.addEventListener('click', function () {
      var night = root.getAttribute('data-mode') !== 'night';
      if (night) root.setAttribute('data-mode', 'night'); else root.removeAttribute('data-mode');
      try { localStorage.setItem('mybase-mode', night ? 'night' : 'day'); } catch (e) {}
      syncModeButtons();
    });
  });
  syncModeButtons();

  /* ---------- 날짜와 인사 ---------- */
  document.querySelectorAll('[data-today]').forEach(function (n) { n.textContent = dayLabel(now); });
  document.querySelectorAll('[data-greet]').forEach(function (n) {
    var h = now.getHours();
    n.textContent = h < 5 ? '아직 깨어 있네요' : h < 12 ? '좋은 아침이에요' : h < 18 ? '좋은 오후예요' : '좋은 저녁이에요';
  });

  /* ---------- 숫자 올라가는 효과 ---------- */
  function countUp(scope) {
    if (still) return;
    (scope || document).querySelectorAll('[data-count]').forEach(function (n) {
      var target = parseInt(n.getAttribute('data-count'), 10);
      var start = null, dur = 1100, delay = 650;
      n.textContent = '0';
      function step(t) {
        if (start === null) start = t + delay;
        var p = Math.min(Math.max((t - start) / dur, 0), 1);
        n.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }

  /* =========================================================
     파일·발표 목록
     ========================================================= */
  var withShare = page === 'app' && OWNER;
  var driveFiles = [], driveDecks = [], driveInbox = [];
  function allFiles() { return driveInbox.concat(driveFiles, SITE.files); }
  /* 사이트에 들어 있는 발표(data.js). 공개하기·지우기를 누르면 기록에 적어 두고,
     사이트를 다시 올릴 때 build.mjs 가 그 기록을 그대로 따라요. */
  function deckMarks() {
    if (page !== 'app') return {};
    if (!store.siteDecks || typeof store.siteDecks !== 'object') store.siteDecks = {};
    return store.siteDecks;
  }
  var siteDeckList = null;
  function siteDecks() {
    if (!siteDeckList) {
      var m = deckMarks();
      siteDeckList = (SITE.decks || []).map(function (d) {
        var k = m[d.id] || {};
        return Object.assign({}, d, {
          site: true,
          built: !!d.public,
          hidden: !!k.hidden,
          public: typeof k.public === 'boolean' ? k.public : !!d.public
        });
      });
    }
    return siteDeckList.filter(function (d) { return !d.hidden; });
  }
  function markSiteDeck(d, patch) {
    var m = deckMarks(), k = m[d.id] || (m[d.id] = {});
    Object.keys(patch).forEach(function (key) { k[key] = patch[key]; d[key] = patch[key]; });
    saveStore();
  }
  function allDecks() {
    var site = siteDecks();
    if (AUTH && !OWNER && LEVEL === 'public') site = site.filter(function (d) { return d.public; });   // '공개만 보기' 계정은 공개 발표만
    return driveDecks.concat(site);
  }
  onStoreReload(function () { siteDeckList = null; renderDecks(); updateCounts(); });
  function whenText(ms) {
    var d = new Date(ms), k = ymd(d), tk = ymd(new Date());
    if (k === tk) return '오늘';
    if (k === addDays(tk, -1)) return '어제';
    return (d.getMonth() + 1) + '.' + d.getDate();
  }
  function fromDrive(it) {
    var ext = extOf(it.name), base = ext ? it.name.slice(0, -(ext.length + 1)) : it.name;
    if (it.kind === 'decks') return { id: 'g_' + it.id, driveId: it.id, drive: true, title: base, date: (it.by ? it.by + '님이 올림 · ' : '') + whenText(it.updated), slides: 0, public: !!it.public, url: '#' };
    var f = { id: 'g_' + it.id, driveId: it.id, drive: true, name: base, type: (ext || 'FILE').toUpperCase().slice(0, 4), group: GROUP[ext] || 'doc', size: it.size ? fmtSize(it.size) : '', when: whenText(it.updated), public: !!it.public, url: it.url, by: it.by || '', full: it.name };
    if (it.kind === 'inbox') { f.inbox = true; f.from = it.from || ''; f.note = it.note || ''; }
    return f;
  }
  /* 드라이브에 올린 발표(친구가 올린 것 포함)는 사이트와 떨어진 칸(sandbox, allow-same-origin 없음)에서 열어요.
     같은 주소에서 열면 발표 속 코드가 이 기기의 로그인 정보(mybase-session)를 읽을 수 있어서예요.
     칸 안에서는 localStorage 를 못 쓰니, 발표가 멈추지 않게 그 자리에 메모리 저장소를 넣어 줘요. */
  var DECK_SHIM = '<script>(function(){function M(){var d={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}["localStorage","sessionStorage"].forEach(function(n){try{window[n].length}catch(e){try{Object.defineProperty(window,n,{value:M(),configurable:true})}catch(x){}}})})();<\/script>';
  function deckShell(title, text) {
    var t = String(text || ''), m = t.match(/<head\b[^>]*>/i) || t.match(/<html\b[^>]*>/i) || t.match(/<!doctype[^>]*>/i);
    t = m ? t.replace(m[0], m[0] + DECK_SHIM) : DECK_SHIM + t;
    var esc = function (x) { return String(x).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    return '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
      + '<meta name="referrer" content="no-referrer"><title>' + esc(title || '발표') + '</title>'
      + '<style>html,body{margin:0;height:100%;overflow:hidden;background:#000}iframe{display:block;width:100vw;height:100vh;height:100dvh;border:0}</style></head><body>'
      + '<iframe sandbox="allow-scripts allow-popups allow-forms allow-modals allow-downloads" allow="fullscreen; autoplay" allowfullscreen title="' + esc(title || '발표') + '" srcdoc="' + esc(t) + '"></iframe>'
      + '<script>var f=document.querySelector("iframe");f.addEventListener("load",function(){try{f.contentWindow.focus()}catch(e){}});<\/script></body></html>';
  }
  function openDriveDeck(d) {
    var w = null;
    try { w = window.open('', '_blank'); } catch (e) {}
    if (w) {
      try {
        w.document.write('<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0;height:100vh;display:grid;place-content:center;background:#0B1512;color:#C9D7CD;font:16px sans-serif">여는 중…</body>');
        w.document.title = d.title;
      } catch (e) {}
    }
    drive(page === 'share' ? 'getPublic' : 'get', { id: d.driveId }).then(function (j) {
      var html = deckShell(d.title, j.text);
      if (w && !w.closed) { w.document.open(); w.document.write(html); w.document.close(); }
      else location.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    }).catch(function (e) {
      if (w) { try { w.close(); } catch (x) {} }
      toast('발표를 열지 못했어요: ' + e.message);
    });
  }
  /* 구글 로그인일 때 잠긴 사이트 발표: 드라이브에서 잠금 열쇠(비밀번호를 바꾼 값)를 받아 바로 열어요. */
  var lockHash = null;
  function openLockedDeck(d) {
    var w = null;
    try { w = window.open('', '_blank'); } catch (e) {}
    (lockHash ? Promise.resolve(lockHash) : drive('siteKey').then(function (j) { lockHash = j.hash; return j.hash; })).then(function (h) {
      var url = d.url + '#staticrypt_pwd=' + encodeURIComponent(h);
      if (w && !w.closed) w.location.href = url; else location.href = url;
    }).catch(function (e) {
      if (w) { try { w.close(); } catch (x) {} }
      toast('발표를 열지 못했어요: ' + e.message);
    });
  }
  /* 친구 계정이 비공개 파일을 열 때: 드라이브 링크는 주인만 열려서, 내용을 받아 이 기기에서 열어요 */
  function openPrivateFile(f) {
    var w = null;
    try { w = window.open('', '_blank'); } catch (e) {}
    toast('파일을 받는 중…', 1500);
    drive('fetch', { id: f.driveId }).then(function (j) {
      var bin = atob(j.data || ''), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      /* 웹페이지·SVG·XML 은 이 사이트 주소에서 열리면 그 안의 코드가 로그인 정보를 읽을 수 있어서, 보지 않고 내려받기만 해요 */
      var mime = String(j.mime || '').toLowerCase();
      var risky = /html|svg|xml|javascript|ecmascript/.test(mime) || /\.(x?html?|svg|xml|js|mjs)$/i.test(j.name || f.full || f.name || '');
      var url = URL.createObjectURL(new Blob([arr], { type: risky ? 'application/octet-stream' : (mime || 'application/octet-stream') }));
      var viewable = !risky && /^(image\/|text\/plain|application\/pdf|audio\/|video\/)/.test(mime);
      if (viewable && w && !w.closed) { w.location.href = url; return; }
      if (w) { try { w.close(); } catch (x) {} }
      var a = document.createElement('a'); a.href = url; a.download = j.name || f.full || f.name; document.body.appendChild(a); a.click(); a.remove();
    }).catch(function (e) {
      if (w) { try { w.close(); } catch (x) {} }
      toast('파일을 열지 못했어요: ' + e.message, 4000);
    });
  }
  function fileItem(f) {
    var li = el('li', 'in' + (f.fresh ? ' fresh' : ''));
    li.id = f.id;
    li.setAttribute('data-g', f.group);
    if (f.public) li.setAttribute('data-pub', '1');
    var row = el('div', 'frow');
    row.appendChild(el('span', 'ftype' + (f.group === 'media' ? ' media' : f.group === 'pack' ? ' pack' : ''), f.type));
    var a = el('a', 'fmain'); a.href = f.url || '#';
    if (f.url && (f.drive || f.url.indexOf('blob:') === 0)) { a.target = '_blank'; a.rel = 'noopener'; }
    if (AUTH && !OWNER && f.drive && !f.public && page === 'app') a.addEventListener('click', function (e) { e.preventDefault(); openPrivateFile(f); });
    var nm = el('span', 'fname', f.name);
    if (f.fresh) nm.appendChild(el('span', 'newtag', '방금'));
    if (f.inbox) nm.appendChild(el('span', 'newtag', '받음'));
    if (f.public) nm.appendChild(pubBadge());
    a.appendChild(nm); a.appendChild(el('span', 'fmeta', (f.inbox && f.from ? f.from + ', ' : '') + (f.by ? f.by + '님이 올림, ' : '') + f.when));
    if (f.inbox && f.note && page !== 'share') a.appendChild(el('span', 'fnote', f.note));
    row.appendChild(a);
    var side = el('div', 'fside');
    side.appendChild(el('span', 'fsize', f.size));
    if (withShare) {
      var b = el('button', 'share-btn'); b.type = 'button';
      b.appendChild(shareIcon());
      b.setAttribute('aria-label', f.name + ' 공유');
      b.addEventListener('click', function () { openShare('file', f.id, b); });
      side.appendChild(b);
    }
    row.appendChild(side);
    li.appendChild(row);
    return li;
  }
  function deckCard(d) {
    var box = el('div', 'deck'); box.id = d.id;
    var a = el('a', 'deck-link'); a.href = d.url || '#';
    if (d.drive) a.addEventListener('click', function (e) { e.preventDefault(); openDriveDeck(d); });
    else if (AUTH && d.site && !d.built) a.addEventListener('click', function (e) { e.preventDefault(); openLockedDeck(d); });
    var th = el('span', 'thumb'); th.appendChild(el('i')); th.appendChild(el('i'));
    var tt = el('span', 'deck-title', d.title);
    if (d.fresh) tt.appendChild(el('span', 'newtag', '방금'));
    a.appendChild(th); a.appendChild(tt);
    box.appendChild(a);
    var foot = el('div', 'deck-foot');
    var meta = el('span', 'deck-meta', d.date + (d.slides ? ' · ' + d.slides + '장' : ''));
    foot.appendChild(meta);
    if (d.public) foot.appendChild(pubBadge());
    if (withShare) {
      var b = el('button', 'share-btn'); b.type = 'button';
      b.appendChild(shareIcon());
      b.setAttribute('aria-label', d.title + ' 공유');
      b.addEventListener('click', function () { openShare('deck', d.id, b); });
      foot.appendChild(b);
    }
    box.appendChild(foot);
    return box;
  }
  function renderFiles() {
    ['file-list', 'share-files'].forEach(function (id) {
      var box = document.getElementById(id); if (!box) return;
      var onlyPublic = id === 'share-files';
      box.textContent = '';
      allFiles().filter(function (f) { return !onlyPublic || f.public; }).forEach(function (f, i) {
        var li = fileItem(f); li.style.animationDelay = (i * 0.04) + 's'; box.appendChild(li);
      });
    });
    if (typeof applyFiles === 'function') applyFiles();
  }
  function renderDecks() {
    ['deck-list', 'share-decks'].forEach(function (id) {
      var box = document.getElementById(id); if (!box) return;
      var onlyPublic = id === 'share-decks';
      box.textContent = '';
      allDecks().filter(function (d) { return !onlyPublic || d.public; }).forEach(function (d) { box.appendChild(deckCard(d)); });
      if (!onlyPublic && canUpload('slides')) {
        var n = el('button', 'deck new-deck'); n.type = 'button';
        n.appendChild(svgIcon(['M12 5v14', 'M5 12h14']));
        n.appendChild(el('b', '', '발표 올리기'));
        n.addEventListener('click', function () { openUpload('deck', n); });
        box.appendChild(n);
      }
    });
  }
  function updateCounts() {
    var map = {
      files: allFiles().length, decks: allDecks().length,
      'pub-files': allFiles().filter(function (f) { return f.public; }).length,
      'pub-decks': allDecks().filter(function (d) { return d.public; }).length
    };
    Object.keys(map).forEach(function (k) {
      document.querySelectorAll('[data-n="' + k + '"]').forEach(function (n) { n.textContent = map[k]; });
    });
  }

  /* 자료실: 이름 찾기 + 종류 고르기 */
  var applyFiles = null;
  var fileList = document.getElementById('file-list');
  if (fileList) {
    var search = document.getElementById('file-search');
    var empty = document.getElementById('file-empty');
    var kind = 'all';
    applyFiles = function () {
      var q = (search.value || '').trim().toLowerCase();
      var shown = 0;
      fileList.querySelectorAll('li').forEach(function (li) {
        var okKind = kind === 'all' || (kind === 'pub' ? li.hasAttribute('data-pub') : li.getAttribute('data-g') === kind);
        var okText = !q || li.textContent.toLowerCase().indexOf(q) !== -1;
        li.hidden = !(okKind && okText);
        if (!li.hidden) shown += 1;
      });
      empty.hidden = shown !== 0;
      if (shown === 0) empty.textContent = q ? '"' + search.value.trim() + '" 이름의 파일이 없어요.' : '파일이 없어요.';
    };
    search.addEventListener('input', applyFiles);
    document.querySelectorAll('[data-file-filter] button').forEach(function (b, _, all) {
      b.addEventListener('click', function () {
        kind = b.getAttribute('data-f');
        all.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        applyFiles();
      });
    });
  }
  renderFiles(); renderDecks(); updateCounts();

  /* 공개 자료실: 링크의 #이름 자료 찾아가기 */
  function flashTarget() {
    if (page !== 'share' || !location.hash) return;
    var target = document.getElementById(location.hash.slice(1));
    if (target && !target.classList.contains('flash')) {
      target.classList.add('flash');
      setTimeout(function () { target.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' }); }, 300);
    }
  }
  flashTarget();

  /* 드라이브에 있는 파일·발표 불러오기 (공개 자료실은 공개한 것만) */
  function gb(b) { var v = b / 1073741824; return v >= 1 ? (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + 'GB' : Math.max(1, Math.round(b / 1048576)) + 'MB'; }
  function renderQuota(q) {
    var box = document.getElementById('drive-quota'); if (!box) return;
    if (!q || !(q.used >= 0)) { box.hidden = true; return; }
    box.hidden = false;
    var fill = document.getElementById('q-fill'), tx = document.getElementById('q-text');
    if (q.limit > 0) {
      var left = Math.max(0, q.limit - q.used), pct = Math.min(100, q.used / q.limit * 100);
      fill.style.width = pct.toFixed(1) + '%';
      box.classList.toggle('low', pct >= 90);
      tx.textContent = '드라이브 ' + gb(left) + ' 남음 (' + gb(q.limit) + ' 중 ' + gb(q.used) + ' 사용)';
      box.querySelector('.q-bar').hidden = false;
    } else {
      box.querySelector('.q-bar').hidden = true;
      tx.textContent = '드라이브 ' + gb(q.used) + ' 사용 중 (용량 제한 없음)';
    }
  }
  function loadDriveList() {
    if (!DRIVE || (page === 'app' && !driveOn)) return;
    if (page === 'app' && !can('files') && !can('slides')) return;
    drive(page === 'app' ? 'list' : 'listPublic').then(function (j) {
      driveFiles = []; driveDecks = []; driveInbox = [];
      (j.items || []).forEach(function (it) { (it.kind === 'decks' ? driveDecks : it.kind === 'inbox' ? driveInbox : driveFiles).push(fromDrive(it)); });
      renderFiles(); renderDecks(); updateCounts(); flashTarget();
      if (typeof renderGlance === 'function') renderGlance();
      renderQuota(j.quota);
    }).catch(function (e) { if (page === 'app') toast('드라이브 목록을 불러오지 못했어요: ' + e.message, 4000); });
  }
  loadDriveList();

  /* =========================================================
     창 열고 닫기 (올리기·공유)
     ========================================================= */
  var lastOpener = null;
  function openModal(m, opener) {
    lastOpener = opener || null;
    m.hidden = false;
    var f = m.querySelector('[data-autofocus]') || m.querySelector('button, input, a');
    if (f) setTimeout(function () { f.focus(); }, 50);
  }
  function closeModal(m) {
    m.hidden = true;
    if (lastOpener) { try { lastOpener.focus(); } catch (e) {} }
  }
  document.querySelectorAll('.modal').forEach(function (m) {
    m.addEventListener('click', function (e) { if (e.target === m) closeModal(m); });
    m.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { closeModal(m); }); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('.modal').forEach(function (m) { if (!m.hidden) closeModal(m); });
  });

  /* ---------- 올리기 ---------- */
  var upModal = document.getElementById('upload-modal');
  var upMode = 'file', picked = [];
  var GROUP = {
    pdf: 'doc', hwp: 'doc', hwpx: 'doc', doc: 'doc', docx: 'doc', ppt: 'doc', pptx: 'doc', xls: 'doc', xlsx: 'doc', txt: 'doc', md: 'doc', html: 'doc',
    png: 'media', jpg: 'media', jpeg: 'media', gif: 'media', webp: 'media', heic: 'media', mp4: 'media', mov: 'media', mp3: 'media', wav: 'media', m4a: 'media',
    zip: 'pack', '7z': 'pack', rar: 'pack'
  };
  function extOf(name) { var i = name.lastIndexOf('.'); return i > 0 ? name.slice(i + 1).toLowerCase() : ''; }
  function openUpload(mode, opener) {
    if (!upModal) return;
    upMode = mode; picked = [];
    var input = document.getElementById('up-input');
    input.value = '';
    input.accept = mode === 'deck' ? '.html,.htm' : '';
    document.getElementById('up-title').textContent = mode === 'deck' ? '발표 올리기' : '파일 올리기';
    document.getElementById('up-public').checked = false;
    var pubSw = document.querySelector('label[for="up-public"]'); if (pubSw) pubSw.hidden = !OWNER;
    renderPicked();
    openModal(upModal, opener);
  }
  function renderPicked() {
    var list = document.getElementById('up-list');
    var go = document.getElementById('up-go');
    list.textContent = '';
    picked.forEach(function (f, i) {
      var li = el('li');
      var ext = extOf(f.name);
      li.appendChild(el('span', 'ftype' + (GROUP[ext] === 'media' ? ' media' : GROUP[ext] === 'pack' ? ' pack' : ''), (ext || 'FILE').toUpperCase().slice(0, 4)));
      var mid = el('span');
      mid.appendChild(el('span', 'nm', f.name)); mid.appendChild(document.createElement('br'));
      mid.appendChild(el('span', 'sz', fmtSize(f.size)));
      li.appendChild(mid);
      var rm = el('button', 'rm', '빼기'); rm.type = 'button'; rm.setAttribute('aria-label', f.name + ' 빼기');
      rm.addEventListener('click', function () { picked.splice(i, 1); renderPicked(); });
      li.appendChild(rm);
      var pr = el('div', 'prog'); pr.appendChild(el('i')); li.appendChild(pr);
      list.appendChild(li);
    });
    go.disabled = picked.length === 0;
    go.textContent = picked.length ? picked.length + '개 올리기' : '올리기';
  }
  if (upModal) {
    var drop = document.getElementById('up-drop');
    var input = document.getElementById('up-input');
    function addFiles(fl) {
      Array.prototype.forEach.call(fl, function (f) {
        if (upMode === 'deck' && !/\.html?$/i.test(f.name)) { toast('발표는 HTML 파일만 올릴 수 있어요'); return; }
        picked.push(f);
      });
      renderPicked();
    }
    input.addEventListener('change', function () { addFiles(input.files); });
    ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { if (e.dataTransfer) addFiles(e.dataTransfer.files); });
    document.getElementById('up-go').addEventListener('click', function () {
      var go = this;
      if (!picked.length) return;
      go.disabled = true; go.textContent = '올리는 중…';
      var bars = upModal.querySelectorAll('.prog i');
      var done = 0, isPublic = OWNER && document.getElementById('up-public').checked;
      if (driveOn) { uploadToDrive(picked.slice(), isPublic); return; }
      picked.forEach(function (f, i) {
        var p = 0, bar = bars[i];
        var tick = setInterval(function () {
          p = Math.min(100, p + 8 + Math.random() * 18);
          if (bar) bar.style.width = p + '%';
          if (p >= 100) {
            clearInterval(tick); done += 1;
            if (done === picked.length) finishUpload(isPublic);
          }
        }, still ? 10 : 120);
      });
    });
  }
  var MAX_UP = 30 * 1024 * 1024;
  function readB64(f) {
    return new Promise(function (ok, no) {
      var fr = new FileReader();
      fr.onload = function () { var t = String(fr.result || ''); ok(t.slice(t.indexOf(',') + 1)); };
      fr.onerror = function () { no(fr.error || new Error('파일을 읽지 못했어요')); };
      fr.readAsDataURL(f);
    });
  }
  function uploadToDrive(files, isPublic) {
    var bars = upModal.querySelectorAll('.prog'), kind = upMode === 'deck' ? 'decks' : 'files';
    var okN = 0, failN = 0, bigN = 0, chain = Promise.resolve();
    files.forEach(function (f, i) {
      chain = chain.then(function () {
        var bar = bars[i];
        if (f.size > MAX_UP) { bigN += 1; if (bar) bar.classList.add('bad'); return; }
        if (bar) bar.classList.add('busy');
        return readB64(f).then(function (data) {
          return drive('upload', { kind: kind, name: f.name, mime: f.type || (kind === 'decks' ? 'text/html' : 'application/octet-stream'), data: data, public: isPublic });
        }).then(function (j) {
          var it = fromDrive(j.item); it.fresh = true;
          (kind === 'decks' ? driveDecks : driveFiles).unshift(it); okN += 1;
          if (bar) { bar.classList.remove('busy'); bar.classList.add('ok'); }
        }).catch(function () { failN += 1; if (bar) { bar.classList.remove('busy'); bar.classList.add('bad'); } });
      });
    });
    chain.then(function () {
      if (kind === 'decks') renderDecks(); else renderFiles();
      updateCounts();
      closeModal(upModal);
      var msg = okN ? (kind === 'decks' ? '발표 ' : '파일 ') + okN + '개를 드라이브에 올렸어요' : '올리지 못했어요';
      if (failN) msg += ' · 못 올린 파일 ' + failN + '개';
      if (bigN) msg += ' · 30MB가 넘는 ' + bigN + '개는 드라이브 앱으로 MY BASE 폴더에 넣어 주세요';
      toast(msg, bigN || failN ? 6000 : 2400);
    });
  }
  var seqId = 100;
  function finishUpload(isPublic) {
    var n = picked.length;
    picked.forEach(function (f) {
      seqId += 1;
      var ext = extOf(f.name), url = '#';
      try { url = URL.createObjectURL(f); } catch (e) {}
      if (upMode === 'deck') {
        SITE.decks.unshift({ id: 'd' + seqId, title: f.name.replace(/\.html?$/i, ''), date: (now.getMonth() + 1) + '.' + now.getDate(), slides: 0, public: isPublic, url: url, fresh: true });
      } else {
        SITE.files.unshift({ id: 'f' + seqId, name: f.name.replace(/\.[^.]+$/, ''), type: (ext || 'FILE').toUpperCase().slice(0, 4), group: GROUP[ext] || 'doc', size: fmtSize(f.size), when: '방금 올림', public: isPublic, url: url, fresh: true });
      }
    });
    setTimeout(function () {
      closeModal(upModal);
      if (upMode === 'deck') renderDecks(); else renderFiles();
      updateCounts();
      toast((upMode === 'deck' ? '발표 ' : '파일 ') + n + '개를 올렸어요 · 드라이브를 연결하지 않아서 새로 고침하면 사라져요', 4500);
    }, still ? 0 : 350);
  }
  document.querySelectorAll('[data-upload]').forEach(function (b) {
    b.addEventListener('click', function () { openUpload(b.getAttribute('data-upload'), b); });
  });

  /* ---------- 공유 ---------- */
  var shModal = document.getElementById('share-modal');
  var shItem = null;
  function shareUrl(id) {
    var base = location.href.split('#')[0].replace(/[^\/]*$/, '');
    return base + 'share.html#' + id;
  }
  function syncShare() {
    var pub = !!shItem.public;
    var st = document.getElementById('sh-state');
    var link = document.getElementById('sh-link');
    var copy = document.getElementById('sh-copy');
    var sw = document.getElementById('sh-public');
    var mine = !!(shItem.drive || shItem.site);
    /* 사이트에 들어 있는 발표는 바꾼 내용이 다음에 사이트를 올릴 때 들어가요. */
    var waiting = !!shItem.site && shItem.public !== shItem.built;
    var soon = waiting && !!shItem.rebuilding;   // 사이트를 다시 올리는 중
    sw.checked = pub; sw.disabled = !mine;
    var del = document.getElementById('sh-delete'); if (del) del.hidden = !mine;
    var inbox = !!shItem.inbox;
    link.parentNode.hidden = inbox && !pub;
    document.getElementById('sh-keep').hidden = !inbox;
    document.getElementById('sh-done').hidden = inbox;
    document.getElementById('sh-title').textContent = inbox ? '받은 파일' : '공유하기';
    st.className = 'sh-state ' + (pub ? 'public' : 'private');
    st.textContent = (inbox ? '보낸 사람: ' + (shItem.from || '이름 없음') + (shItem.note ? '\n남긴 말: ' + shItem.note : '') + '\n' : '')
      + (soon
        ? (pub ? '공개로 바꿨어요. 사이트를 다시 올리는 중이라 2분쯤 뒤부터 링크가 열려요.' : '나만 보기로 바꿨어요. 사이트를 다시 올리는 중이라 2분쯤 뒤에 공개 자료실에서 내려가요.')
        : waiting
        ? (pub ? '공개로 바꿨어요. 사이트를 다시 올리면 링크가 열려요.' : '나만 보기로 바꿨어요. 사이트를 다시 올리면 공개 자료실에서 내려가요.')
        : (pub ? '공개 자료실에 보여요. 링크가 있으면 누구나 로그인 없이 볼 수 있어요.' : '나만 볼 수 있어요.'));
    var linkOn = pub && (!waiting || soon);
    link.value = linkOn ? shareUrl(shItem.id) : (waiting ? '사이트를 다시 올리면 링크가 생겨요' : '공개로 바꾸면 링크가 생겨요');
    link.disabled = !linkOn; copy.disabled = !linkOn;
  }
  function openShare(type, id, opener) {
    if (!shModal) return;
    var arr = type === 'deck' ? allDecks() : allFiles();
    shItem = arr.filter(function (x) { return x.id === id; })[0];
    if (!shItem) return;
    shItem._type = type;
    document.getElementById('sh-name').textContent = shItem.title || shItem.name;
    syncShare();
    openModal(shModal, opener);
  }
  if (shModal) {
    document.getElementById('sh-public').addEventListener('change', function () {
      var sw = this, want = sw.checked, item = shItem;
      if (item.site) {
        markSiteDeck(item, { public: want });
        item.rebuilding = false;
        if (shItem === item) syncShare();
        renderDecks(); updateCounts();
        var said = want ? '공개로 바꿨어요' : '나만 보기로 바꿨어요';
        var later = want ? '링크가 열려요' : '공개 자료실에서 내려가요';
        if (!driveOn) { toast(said + '. 사이트를 다시 올리면 ' + later, 4500); return; }
        /* 드라이브에 바로 저장하면 드라이브가 사이트를 다시 올려요 (GITHUB_TOKEN 이 있을 때) */
        saveNow().then(function (j) {
          var r = j && j.rebuild;
          if (r === 'started' || (r === 'same' && item.public !== item.built)) {
            item.rebuilding = true;
            if (shItem === item) syncShare();
            toast(said + '. 사이트를 다시 올리고 있어요. 2분쯤 뒤에 ' + later, 5000);
          } else if (r && r !== 'off' && r !== 'same') {
            toast(said + '. 사이트를 저절로 다시 올리지 못했어요: ' + r, 6000);
          } else {
            toast(said + '. 사이트를 다시 올리면 ' + later, 4500);
          }
        }).catch(function (e) {
          toast(said + '. 드라이브에 저장하지 못했어요: ' + e.message, 5000);
        });
        return;
      }
      if (!item.drive) { sw.checked = !!item.public; return; }
      sw.disabled = true;
      drive('share', { id: item.driveId, public: want }).then(function () {
        item.public = want;
        if (shItem === item) syncShare();
        if (item._type === 'deck') renderDecks(); else renderFiles();
        updateCounts();
        toast(want ? '공개로 바꿨어요' : '나만 보기로 바꿨어요');
      }).catch(function (e) {
        sw.checked = !!item.public; sw.disabled = false;
        toast('바꾸지 못했어요: ' + e.message, 4000);
      });
    });
    var shKeep = document.getElementById('sh-keep');
    if (shKeep) shKeep.addEventListener('click', function () {
      var item = shItem; if (!item || !item.inbox) return;
      shKeep.disabled = true;
      drive('keep', { id: item.driveId }).then(function () {
        shKeep.disabled = false;
        driveInbox = driveInbox.filter(function (x) { return x !== item; });
        item.inbox = false; item.fresh = true; driveFiles.unshift(item);
        closeModal(shModal); renderFiles(); updateCounts(); renderGlance();
        toast('자료실로 옮겼어요');
      }).catch(function (e) { shKeep.disabled = false; toast('옮기지 못했어요: ' + e.message, 4000); });
    });

    /* 파일 받기 링크: 이 링크를 받은 사람은 로그인 없이 파일을 보낼 수 있어요 */
    var ibModal = document.getElementById('inbox-modal'), ibOpen = document.getElementById('inbox-open');
    function inboxUrl(t) { return location.href.split('#')[0].replace(/[^\/]*$/, '') + 'send.html#t=' + t; }
    var ibSwitch = document.getElementById('ib-public');
    function ibSync(on) {
      ibSwitch.checked = on; ibSwitch.disabled = false;
      var st = document.getElementById('ib-state');
      st.className = 'sh-state ' + (on ? 'public' : 'private');
      st.textContent = on ? "보내는 사람이 '공개'를 고른 파일은 공개 자료실에 올라가서 로그인 없이 누구나 볼 수 있어요. '주인에게만'으로 보낸 파일은 나만 봐요." : '받은 파일은 모두 나만 볼 수 있어요.';
    }
    if (ibOpen && ibModal && driveOn) {
      ibOpen.hidden = false;
      ibSwitch.addEventListener('change', function () {
        var want = ibSwitch.checked; ibSwitch.disabled = true;
        drive('inboxSetPublic', { public: want }).then(function (j) {
          ibSync(j.public !== false); loadDriveList();
          toast(want ? '공개로 보낸 파일을 다시 공개했어요' : '받은 파일을 모두 나만 보기로 바꿨어요');
        }).catch(function (e) { ibSync(!want); toast('바꾸지 못했어요: ' + e.message, 4000); });
      });
      ibOpen.addEventListener('click', function () {
        var link = document.getElementById('ib-link');
        link.value = '불러오는 중…';
        openModal(ibModal, ibOpen);
        ibSwitch.disabled = true;
        drive('inboxInfo').then(function (j) { link.value = inboxUrl(j.token); ibSync(j.public !== false); })
          .catch(function (e) { link.value = ''; toast('링크를 불러오지 못했어요: ' + e.message, 4000); });
      });
      document.getElementById('ib-copy').addEventListener('click', function () {
        var link = document.getElementById('ib-link');
        if (!/^https?:/.test(link.value)) return;
        var fail = function () { link.focus(); link.select(); toast('링크를 선택해 뒀어요. 길게 눌러 복사하세요'); };
        try { navigator.clipboard.writeText(link.value).then(function () { toast('파일 받기 링크를 복사했어요'); }, fail); } catch (e) { fail(); }
      });
      document.getElementById('ib-reset').addEventListener('click', function () {
        closeModal(ibModal);
        askChoice('링크 바꾸기', '지금 링크는 더 이상 쓸 수 없게 되고 새 링크가 생겨요.', [{ label: '새 링크 만들기', sub: '이미 링크를 받은 사람은 새 링크를 다시 받아야 해요', run: function () {
          drive('inboxReset').then(function (j) {
            document.getElementById('ib-link').value = inboxUrl(j.token); ibSync(j.public !== false);
            openModal(ibModal, ibOpen); toast('새 링크를 만들었어요');
          }).catch(function (e) { toast('바꾸지 못했어요: ' + e.message, 4000); });
        } }]);
      });
    }

    var shDel = document.getElementById('sh-delete');
    if (shDel) shDel.addEventListener('click', function () {
      var item = shItem; if (!item) return;
      if (item.site) {
        closeModal(shModal);
        askChoice('지우기', '"' + (item.title || item.name) + '" 을 지울까요?', [{ label: '지우기', sub: '사이트를 다시 올리면 발표에서 없어져요', danger: true, run: function () {
          markSiteDeck(item, { hidden: true });
          renderDecks(); updateCounts(); renderGlance();
          toast('지웠어요', 6000, { label: '되돌리기', run: function () {
            markSiteDeck(item, { hidden: false });
            renderDecks(); updateCounts(); renderGlance();
            toast('되돌렸어요');
          } });
        } }]);
        return;
      }
      if (!item.drive) return;
      closeModal(shModal);
      askChoice('지우기', '"' + (item.title || item.name) + '" 을 지울까요?', [{ label: '지우기', sub: '드라이브 휴지통으로 옮겨요', danger: true, run: function () {
        drive('remove', { id: item.driveId }).then(function () {
          driveFiles = driveFiles.filter(function (x) { return x !== item; });
          driveDecks = driveDecks.filter(function (x) { return x !== item; });
          driveInbox = driveInbox.filter(function (x) { return x !== item; });
          renderGlance();
          renderFiles(); renderDecks(); updateCounts(); toast('지웠어요');
        }).catch(function (e) { toast('지우지 못했어요: ' + e.message, 4000); });
      } }]);
    });
    document.getElementById('sh-copy').addEventListener('click', function () {
      var link = document.getElementById('sh-link');
      var done = function () { toast('링크를 복사했어요'); };
      var fail = function () { link.focus(); link.select(); toast('링크를 선택해 뒀어요. 길게 눌러 복사하세요'); };
      try { navigator.clipboard.writeText(link.value).then(done, fail); } catch (e) { fail(); }
    });
  }

  /* =========================================================
     캘린더 (반복 일정 포함)
     ========================================================= */
  var COLORS = ['blue', 'teal', 'amber', 'red', 'violet', 'pink'];
  var COLOR_NAME = { blue: '파랑', teal: '초록', amber: '주황', red: '빨강', violet: '보라', pink: '분홍' };
  function normEvents(list) {
    return (list || []).map(function (e) {
      var r = e.repeat || { freq: 'none' };
      return {
        id: e.id, title: e.title, date: e.date, allDay: e.allDay !== false && !e.start, start: e.start || '', end: e.end || '',
        location: e.location || '', color: COLORS.indexOf(e.color) !== -1 ? e.color : 'blue', dday: !!e.dday, memo: e.memo || '',
        repeat: { freq: r.freq || 'none', interval: r.interval || 1, byDay: (r.byDay || []).slice(), until: r.until || '' },
        skip: (e.skip || []).slice(),
        // 알림은 여러 개: alarms = ['10', '20', …]. 예전 자료의 alarm 하나도 그대로 읽어요.
        alarms: Array.isArray(e.alarms) ? e.alarms.map(String).filter(Boolean) : (e.alarm !== undefined && e.alarm !== null && e.alarm !== '' ? [String(e.alarm)] : [])
      };
    });
  }
  function maxSeq(list) { return list.reduce(function (m, e) { var n = parseInt(String(e.id).replace(/\D/g, ''), 10); return isNaN(n) ? m : Math.max(m, n); }, 1000); }
  var events = normEvents(Array.isArray(store.events) ? store.events : SITE.events);
  var evSeq = maxSeq(events);
  function saveEvents() { store.events = events; saveStore(); if (typeof refreshPlan === 'function') refreshPlan(); }
  onStoreReload(function () { events = normEvents(Array.isArray(store.events) ? store.events : SITE.events); evSeq = maxSeq(events); if (calGrid) refreshCalendar(); else renderGlance(); refreshPlan(); });
  // 구글 로그인일 때: 나이스 시간표는 사이트 파일이 아니라 드라이브에서 받아요 (사이트를 만들 때 올려 둬요)
  // 계정마다 학교를 정했으면(store.school) 드라이브 코드가 그 학교 시간표를 나이스에서 받아 줘요.
  function mySchool() { return store.school && store.school.code ? store.school : null; }
  function needSchool() { return AUTH && !OWNER && !mySchool() && !(TT_LIVE && TT_LIVE.custom); }
  function loadTT() {
    if (!driveOn || !can('calendar') || !(AUTH || mySchool())) return Promise.resolve(null);
    return drive('tt', { school: mySchool() || false }).then(function (j) {
      var t = j.tt && j.tt.days ? j.tt : null;
      if (mySchool() && !(t && t.custom)) t = null;   // 예전 드라이브 코드는 학교를 몰라요
      if (JSON.stringify(t) !== JSON.stringify(TT_LIVE)) {
        TT_LIVE = t;
        try { if (t) localStorage.setItem('mybase-tt', JSON.stringify(t)); else localStorage.removeItem('mybase-tt'); } catch (e) {}
        if (calGrid) { refreshCalendar(); renderWeekTable(); } else renderGlance();
        refreshPlan();
        if (typeof renderDySchool === 'function') renderDySchool();
      }
      return j;
    });
  }
  if (AUTH || mySchool()) loadTT().catch(function () {});
  var schoolSig = JSON.stringify(mySchool());
  onStoreReload(function () {   // 다른 기기에서 학교를 바꿨으면 시간표도 다시 받아요
    var sig = JSON.stringify(mySchool()); if (sig === schoolSig) return;
    schoolSig = sig; loadTT().catch(function () {});
  });
  function startOfWeek(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()); }
  function addDays(key, n) { var d = parseYmd(key); d.setDate(d.getDate() + n); return ymd(d); }
  function occursOn(ev, key) {
    if (key < ev.date) return false;
    if (ev.skip.indexOf(key) !== -1) return false;
    var r = ev.repeat;
    if (r.freq === 'none') return key === ev.date;
    if (r.until && key > r.until) return false;
    var d = parseYmd(key), s = parseYmd(ev.date), iv = Math.max(1, r.interval || 1);
    if (r.freq === 'daily') return Math.round((d - s) / 86400000) % iv === 0;
    if (r.freq === 'weekly') {
      var days = r.byDay.length ? r.byDay : [s.getDay()];
      if (days.indexOf(d.getDay()) === -1) return false;
      return Math.round((startOfWeek(d) - startOfWeek(s)) / (7 * 86400000)) % iv === 0;
    }
    if (r.freq === 'monthly') {
      if (d.getDate() !== s.getDate()) return false;
      return ((d.getFullYear() - s.getFullYear()) * 12 + d.getMonth() - s.getMonth()) % iv === 0;
    }
    if (r.freq === 'yearly') {
      if (d.getDate() !== s.getDate() || d.getMonth() !== s.getMonth()) return false;
      return (d.getFullYear() - s.getFullYear()) % iv === 0;
    }
    return false;
  }
  function eventsOn(key) {
    return events.filter(function (e) { return occursOn(e, key); }).sort(function (a, b) {
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      return (a.start || '').localeCompare(b.start || '');
    });
  }
  function nextOccurrence(ev, fromKey) {
    var k = fromKey < ev.date ? ev.date : fromKey;
    for (var n = 0; n < 800; n++) { if (occursOn(ev, k)) return k; k = addDays(k, 1); if (ev.repeat.freq === 'none' && k > ev.date) return null; }
    return null;
  }
  function timeText(ev) { return ev.allDay ? '종일' : ev.start + (ev.end ? '–' + ev.end : ''); }
  var ALARM_TIMED = [['0', '정시에'], ['5', '5분 전'], ['10', '10분 전'], ['20', '20분 전'], ['30', '30분 전'], ['60', '1시간 전'], ['1440', '하루 전']];
  var ALARM_ALLDAY = [['d8', '당일 오전 8시'], ['p20', '전날 오후 8시']];
  function alarmLabel(code, allDay) {
    var list = allDay ? ALARM_ALLDAY : ALARM_TIMED;
    for (var i = 0; i < list.length; i++) if (list[i][0] === code) return list[i][1];
    return '';
  }
  function alarmsText(ev) {
    var list = ev.allDay ? ALARM_ALLDAY : ALARM_TIMED;
    return list.filter(function (o) { return (ev.alarms || []).indexOf(o[0]) !== -1; }).map(function (o) { return o[1]; }).join(', ');
  }
  function alarmAt(ev, key, code) {
    if (!code) return null;
    var d = parseYmd(key);
    if (ev.allDay) {
      if (code === 'd8') { d.setHours(8, 0, 0, 0); return d; }
      if (code === 'p20') { d.setDate(d.getDate() - 1); d.setHours(20, 0, 0, 0); return d; }
      return null;
    }
    if (!ev.start || !/^\d+$/.test(code)) return null;
    var p = ev.start.split(':'); d.setHours(+p[0], +p[1], 0, 0);
    return new Date(d.getTime() - (parseInt(code, 10) || 0) * 60000);
  }
  function bellIcon() { return svgIcon(['M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6', 'M10 19a2 2 0 0 0 4 0']); }
  function shortDate(key) { var d = parseYmd(key); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }
  function repeatText(r, startKey) {
    if (!r || r.freq === 'none') return '반복 안 함';
    var iv = Math.max(1, r.interval || 1), s = parseYmd(startKey), t = '';
    if (r.freq === 'daily') t = iv === 1 ? '매일' : iv + '일마다';
    if (r.freq === 'weekly') {
      var days = (r.byDay.length ? r.byDay : [s.getDay()]).slice().sort();
      t = (iv === 1 ? '매주 ' : iv + '주마다 ') + days.map(function (x) { return DAYS[x]; }).join('·') + '요일';
    }
    if (r.freq === 'monthly') t = (iv === 1 ? '매달 ' : iv + '개월마다 ') + s.getDate() + '일';
    if (r.freq === 'yearly') t = (iv === 1 ? '매년 ' : iv + '년마다 ') + (s.getMonth() + 1) + '월 ' + s.getDate() + '일';
    if (r.until) t += ' · ' + shortDate(r.until) + '까지';
    return t;
  }
  function pinIcon() { return svgIcon(['M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z'], function (svg, ns) { var c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', '12'); c.setAttribute('cy', '9.5'); c.setAttribute('r', '2.5'); svg.appendChild(c); }); }
  function clockIcon() { return svgIcon(['M12 7v5l3 2'], function (svg, ns) { var c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', '12'); c.setAttribute('cy', '12'); c.setAttribute('r', '9'); svg.appendChild(c); }); }
  function repeatIcon() { return svgIcon(['M17 2l3 3-3 3', 'M4 11V9a4 4 0 0 1 4-4h12', 'M7 22l-3-3 3-3', 'M20 13v2a4 4 0 0 1-4 4H4']); }
  function calIcon() { return svgIcon(['M4 6h16v14H4z', 'M4 10h16', 'M8 3v4', 'M16 3v4']); }

  /* 시간표: 나이스에서 받은 날짜별 시간표(window.TT_LIVE)가 있으면 그날 것을, 없으면 data.js 의 기본 시간표를 써요.
     나이스의 평소 시간표(usual)와 그날 과목이 다르면 '바뀜'으로 보여 줘요. 평소대로면 사진 시간표의 과목 이름을 써요. */
  var TT_LIVE = window.TT_LIVE && window.TT_LIVE.days ? window.TT_LIVE : null;
  if (AUTH || (store.school && store.school.code)) { try { var ttc = JSON.parse(localStorage.getItem('mybase-tt') || 'null'); if (ttc && ttc.days && (!store.school || ttc.custom)) TT_LIVE = ttc; } catch (e) {} }
  /* 다른 학교(custom)면 사진 시간표 대신 나이스의 평소 시간표를 기본으로 쓰고, 교시 시간은 모르니 보여 주지 않아요.
     친구 계정은 학교를 정하기 전에는 주인 반 시간표를 보여 주지 않아요. */
  function ttCustom() { return !!(TT_LIVE && TT_LIVE.custom); }
  function lessonsFor(key) {
    var wd = parseYmd(key).getDay();
    var live = TT_LIVE && TT_LIVE.days[key], usual = TT_LIVE && TT_LIVE.usual && TT_LIVE.usual[wd];
    var base = ttCustom() ? (usual || []) : (AUTH && !OWNER ? [] : SITE.timetable[wd] || []);
    if (!live || !live.length) return wd < 1 || wd > 5 ? [] : base.map(function (sj) { return { s: sj, ch: false, o: '' }; });
    var out = [];
    live.forEach(function (cur, i) {
      if (!usual) out.push({ s: cur, ch: false, o: '' });
      else if (cur === (usual[i] || '')) out.push({ s: base[i] || cur, ch: false, o: '' });
      else out.push({ s: cur || '수업 없음', ch: true, o: base[i] || usual[i] || '' });
    });
    if (usual) for (var j = live.length; j < usual.length; j++) if (usual[j]) out.push({ s: '수업 없음', ch: true, o: base[j] || usual[j] });
    return out;
  }
  function periodState(key, isToday) {
    var subjects = lessonsFor(key);
    var cur = now.getHours() * 60 + now.getMinutes(), nextMarked = false;
    return subjects.map(function (sj, i) {
      var pr = (ttCustom() ? null : SITE.periods[i]) || ['', ''], st = 'later';
      if (isToday && pr[0]) {
        if (cur >= mins(pr[1])) st = 'past';
        else if (cur >= mins(pr[0])) { st = 'now'; nextMarked = true; }
        else if (!nextMarked) { st = 'next'; nextMarked = true; }
      }
      return { no: i + 1, subject: sj.s, ch: sj.ch, o: sj.o, from: pr[0], to: pr[1], state: st };
    });
  }
  /* 급식: 나이스 급식 식단 TT_LIVE.meals[날짜] = { b(아침)|l(점심)|d(저녁): { m: [메뉴], k: 열량 } } */
  function mealsOn(key) { var m = TT_LIVE && TT_LIVE.meals && TT_LIVE.meals[key]; return m && typeof m === 'object' ? m : null; }
  function mealCard(label, time, meal) {
    var li = el('li', 'meal'), h = el('div', 'meal-h');
    h.appendChild(el('b', '', label));
    if (time) h.appendChild(el('span', '', time));
    if (meal.k) h.appendChild(el('span', 'meal-k', meal.k + ' kcal'));
    li.appendChild(h);
    li.appendChild(el('div', 'meal-m', (meal.m || []).join(' · ')));
    return li;
  }
  function renderPeriods(box, key, isToday) {
    box.textContent = '';
    var list = periodState(key, isToday), ml = mealsOn(key), lunchDone = false;
    if (ml && ml.b) box.appendChild(mealCard('아침', '', ml.b));
    list.forEach(function (p, i) {
      var li = el('li', 'per' + (p.state === 'later' ? '' : ' ' + p.state) + (p.ch ? ' chg' : ''));
      li.appendChild(el('span', 'no', String(p.no)));
      var s = el('span', 'sj', p.subject);
      if (p.ch) { s.appendChild(el('span', 'tag chg', '바뀜')); if (p.o) s.appendChild(el('small', 'was', '원래 ' + p.o)); }
      if (p.state === 'now') s.appendChild(el('span', 'tag', '지금'));
      if (p.state === 'next') s.appendChild(el('span', 'tag', '다음'));
      li.appendChild(s);
      li.appendChild(el('span', 'tm', p.from ? p.from + '–' + p.to : ''));
      box.appendChild(li);
      if (i === 3 && list.length > 4) {
        var lt = p.to ? p.to + '–' + ((SITE.periods[4] || [''])[0]) : '';
        if (ml && ml.l) { box.appendChild(mealCard('점심', lt, ml.l)); lunchDone = true; }
        else if (lt) box.appendChild(el('li', 'lunch', '점심시간 ' + lt));
      }
    });
    if (ml && ml.l && !lunchDone) box.appendChild(mealCard('점심', '', ml.l));   // 4교시까지만 있는 날은 수업 뒤에
    if (ml && ml.d) box.appendChild(mealCard('저녁', '방과 후', ml.d));
  }

  var calGrid = document.getElementById('cal-grid');
  var viewY = now.getFullYear(), viewM = now.getMonth(), selKey = ymd(now);
  var editState = null;
  function renderMonth(animate) {
    if (!calGrid) return;
    document.getElementById('cal-title').textContent = viewY + '년 ' + (viewM + 1) + '월';
    var ctb = document.getElementById('cal-today'); if (ctb) ctb.hidden = viewY === now.getFullYear() && viewM === now.getMonth() && selKey === ymd(now);
    calGrid.textContent = '';
    calGrid.classList.toggle('anim', !!animate && !still);
    DAYS.forEach(function (d, i) { calGrid.appendChild(el('div', 'cal-dow' + (i === 0 ? ' sun' : i === 6 ? ' sat' : ''), d)); });
    var first = new Date(viewY, viewM, 1);
    var start = new Date(viewY, viewM, 1 - first.getDay());
    var todayKey = ymd(now);
    for (var i = 0; i < 42; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      if (i >= 35 && d.getMonth() !== viewM) break;
      var key = ymd(d), evs = eventsOn(key);
      var b = el('button', 'cal-day' + (d.getMonth() !== viewM ? ' out' : '') + (key === todayKey ? ' today' : '') + (d.getDay() === 0 ? ' sun' : d.getDay() === 6 ? ' sat' : ''));
      b.type = 'button';
      b.setAttribute('data-key', key);
      b.setAttribute('aria-pressed', key === selKey ? 'true' : 'false');
      b.style.animationDelay = (i * 0.008) + 's';
      b.appendChild(el('span', 'dn', String(d.getDate())));
      b.appendChild(el('span', 'sr-only', (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DAYS[d.getDay()] + '요일' + (evs.length ? ', 일정 ' + evs.length + '개' : '')));
      var wrap = el('span', 'evs');
      wrap.setAttribute('aria-hidden', 'true');
      evs.forEach(function (e) { wrap.appendChild(el('span', 'cal-ev cl cl-' + e.color, e.title)); });
      b.appendChild(wrap);
      b.addEventListener('click', function () {
        selKey = this.getAttribute('data-key');
        var sd = parseYmd(selKey);
        if (sd.getMonth() !== viewM) { viewY = sd.getFullYear(); viewM = sd.getMonth(); renderMonth(true); }
        else calGrid.querySelectorAll('.cal-day').forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-key') === selKey ? 'true' : 'false'); });
        renderDay();
      });
      calGrid.appendChild(b);
    }
  }
  function renderDay() {
    var dh = document.getElementById('day-h'); if (!dh) return;
    var d = parseYmd(selKey), isToday = selKey === ymd(now);
    dh.textContent = (isToday ? '오늘, ' : '') + dayLabel(d);
    var ctb2 = document.getElementById('cal-today'); if (ctb2) ctb2.hidden = isToday && viewY === now.getFullYear() && viewM === now.getMonth();
    var evBox = document.getElementById('day-evs');
    evBox.textContent = '';
    var evs = eventsOn(selKey);
    document.getElementById('day-none').hidden = evs.length !== 0;
    evs.forEach(function (e) {
      var li = el('li');
      var b = el('button', 'ev-btn cl-' + e.color); b.type = 'button';
      b.setAttribute('aria-label', e.title + ' 고치기');
      var mid = el('span');
      mid.appendChild(el('span', 'ev-t', e.title));
      var meta = el('span', 'ev-m');
      var t = el('span'); t.appendChild(clockIcon()); t.appendChild(document.createTextNode(timeText(e))); meta.appendChild(t);
      if (e.location) { var l = el('span'); l.appendChild(pinIcon()); l.appendChild(document.createTextNode(e.location)); meta.appendChild(l); }
      if (e.repeat.freq !== 'none') { var r = el('span'); r.appendChild(repeatIcon()); r.appendChild(document.createTextNode(repeatText(e.repeat, e.date))); meta.appendChild(r); }
      if (e.alarms && e.alarms.length) { var al = el('span'); al.appendChild(bellIcon()); al.appendChild(document.createTextNode(alarmsText(e))); meta.appendChild(al); }
      mid.appendChild(meta);
      b.appendChild(mid);
      var right = '';
      if (e.dday) { var left = daysLeft(parseYmd(selKey)); if (left >= 0) right = left === 0 ? 'D-DAY' : 'D-' + left; }
      b.appendChild(el('span', 'ev-r', right));
      b.addEventListener('click', function () { editState = { mode: 'edit', id: e.id, occKey: selKey }; location.hash = 'event-edit'; });
      li.appendChild(b);
      evBox.appendChild(li);
    });
    var wd = d.getDay(), perBox = document.getElementById('day-periods'), noClass = document.getElementById('day-noclass');
    var ttBox = document.getElementById('day-tt'), ttSum = document.getElementById('day-tt-sum');
    var les = lessonsFor(selKey), nch = les.filter(function (x) { return x.ch; }).length;
    if (les.length) {
      noClass.hidden = true; perBox.hidden = false; renderPeriods(perBox, selKey, isToday);
      if (ttBox) ttBox.hidden = false;
      if (ttSum) ttSum.textContent = '수업 ' + les.length + '교시' + (nch ? ', 바뀐 수업 ' + nch + '개' : '');
      if (ttBox && nch) ttBox.open = true;
    } else { perBox.hidden = true; noClass.hidden = false; if (ttBox) ttBox.hidden = true; }
    var ds = document.getElementById('day-school'); if (ds) ds.hidden = !(needSchool() && wd >= 1 && wd <= 5);
  }
  function renderDdays() {
    var box = document.getElementById('ddays'); if (!box) return;
    var tk = ymd(now);
    var items = events.filter(function (e) { return e.dday; }).map(function (e) {
      var k = nextOccurrence(e, tk); return k ? { title: e.title, key: k, left: daysLeft(parseYmd(k)), color: e.color } : null;
    }).filter(Boolean).sort(function (a, b) { return a.left - b.left; });
    box.textContent = '';
    if (!items.length) box.appendChild(el('li', 'empty', '다가오는 D-day가 없어요.'));
    items.forEach(function (d) {
      var li = el('li', 'dd' + (d.left <= 7 ? ' soon' : ''));
      li.appendChild(el('span', 'n', d.left === 0 ? 'D-DAY' : 'D-' + d.left));
      var tx = el('span');
      tx.appendChild(el('span', 't', d.title)); tx.appendChild(document.createElement('br'));
      tx.appendChild(el('span', 'd', dayLabel(parseYmd(d.key))));
      li.appendChild(tx);
      box.appendChild(li);
    });
  }
  function renderWeekTable() {
    var wk = document.getElementById('tt-week'); if (!wk) return;
    var cap = wk.querySelector('caption'); wk.textContent = ''; if (cap) wk.appendChild(cap);
    // 이번 주 월~금 (토·일에는 다음 주)
    var base = new Date(now.getFullYear(), now.getMonth(), now.getDate()), wd0 = base.getDay();
    var mon = addDays(ymd(base), wd0 === 0 ? 1 : wd0 === 6 ? 2 : 1 - wd0);
    var keys = [0, 1, 2, 3, 4].map(function (i) { return addDays(mon, i); });
    var cols = keys.map(lessonsFor), maxP = 0;
    cols.forEach(function (c) { maxP = Math.max(maxP, c.length); });
    var thead = el('thead'), hr = el('tr'); hr.appendChild(el('th', '', '교시'));
    keys.forEach(function (k, i) { var d = parseYmd(k), th = el('th', k === ymd(now) ? 'today-col' : ''); th.appendChild(document.createTextNode(DAYS[i + 1])); th.appendChild(el('small', '', (d.getMonth() + 1) + '/' + d.getDate())); hr.appendChild(th); });
    thead.appendChild(hr);
    var tb = el('tbody');
    for (var p = 0; p < maxP; p++) {
      var r = el('tr'); r.appendChild(el('th', '', String(p + 1)));
      keys.forEach(function (k, i) {
        var x = cols[i][p], td = el('td', (k === ymd(now) ? 'today-col' : '') + (x && x.ch ? ' chg' : ''), x ? x.s : '');
        if (x && x.ch && x.o) td.title = '원래 ' + x.o;
        r.appendChild(td);
      });
      tb.appendChild(r);
    }
    wk.appendChild(thead); wk.appendChild(tb);
    var note = document.getElementById('tt-src');
    if (note) note.textContent = needSchool() ? '학교를 정하면 그 반 시간표가 나와요.' :
      TT_LIVE ? '나이스 시간표 기준, ' + TT_LIVE.fetchedAt.slice(5).replace('-', '/') + '에 받아 왔어요. 색칠된 칸은 바뀐 수업이에요.' + (ttCustom() ? ' 교시 시간은 학교마다 달라서 보여 주지 않아요.' : '') : '사진으로 받은 기본 시간표예요.';
    var sl = document.getElementById('tt-school');
    if (sl) sl.textContent = mySchool() ? schoolLabel(mySchool()) : (AUTH && !OWNER ? '학교를 아직 정하지 않았어요' : '기본 학교(사이트)');
  }

  /* ---------- 학교 정하기: 계정마다 자기 학교·학년·반 (드라이브 코드가 나이스에서 찾아요) ---------- */
  function schoolLabel(sc) { return sc ? sc.name + ' ' + sc.grade + '학년 ' + sc.cls + '반' : ''; }
  var scModal = document.getElementById('school-modal'), scPicked = null;
  function scMsg(t) { var m = document.getElementById('sc-msg'); if (m) m.textContent = t || ''; }
  function scOldCode(e) { return /모르는 요청/.test(String(e && e.message)) ? '드라이브 코드를 새로 붙여 넣고 새 버전으로 배포해야 이 기능을 써요.' : ''; }
  function openSchool(opener) {
    if (!scModal) return;
    if (!driveOn) { toast('드라이브에 연결돼야 학교를 정할 수 있어요'); return; }
    scPicked = null;
    document.getElementById('sc-list').textContent = '';
    document.getElementById('sc-pick').hidden = true;
    document.getElementById('sc-save').disabled = true;
    document.getElementById('sc-reset').hidden = !mySchool();
    document.getElementById('sc-reset').textContent = OWNER ? '기본 시간표로 돌리기' : '학교 지우기';
    document.getElementById('sc-q').value = '';
    scMsg(mySchool() ? '지금: ' + schoolLabel(mySchool()) : '');
    openModal(scModal, opener);
  }
  function scFill(sel, list, cur) {
    sel.textContent = '';
    list.forEach(function (v) { var o = el('option', '', v); o.value = v; if (String(v) === String(cur)) o.selected = true; sel.appendChild(o); });
  }
  function scPick(sc) {
    scPicked = sc;
    var box = document.getElementById('sc-pick'), g = document.getElementById('sc-grade'), c = document.getElementById('sc-cls');
    document.getElementById('sc-name').textContent = sc.name + (sc.place ? ' · ' + sc.place : '');
    box.hidden = false; document.getElementById('sc-save').disabled = true;
    scMsg('반 목록을 받는 중…');
    var same = mySchool() && mySchool().code === sc.code ? mySchool() : null;
    drive('schoolClasses', { office: sc.office, code: sc.code }).then(function (j) {
      var cls = j.classes || {}, grades = Object.keys(cls).sort(function (a, b) { return a - b; });
      if (!grades.length) {   // 반 정보가 없으면 숫자로 골라요
        grades = ['1', '2', '3', '4', '5', '6'];
        grades.forEach(function (x) { cls[x] = Array.from({ length: 20 }, function (_, i) { return String(i + 1); }); });
      }
      scFill(g, grades, same ? same.grade : grades[0]);
      var setCls = function () { scFill(c, cls[g.value] || [], same && same.grade === g.value ? same.cls : ''); };
      g.onchange = setCls; setCls();
      document.getElementById('sc-save').disabled = false;
      scMsg('학년과 반을 고르고 저장하세요.');
    }).catch(function (e) { scMsg(scOldCode(e) || '반 목록을 받지 못했어요: ' + e.message); });
  }
  function scDone(msg) {
    renderWeekTable();
    loadTT().then(function () { closeModal(scModal); toast(msg); renderWeekTable(); if (calGrid) renderDay(); })
      .catch(function (e) { scMsg(scOldCode(e) || '시간표를 받지 못했어요: ' + e.message); renderWeekTable(); });
  }
  if (scModal) {
    document.getElementById('sc-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var q = document.getElementById('sc-q').value.trim(), list = document.getElementById('sc-list');
      if (q.length < 2) { scMsg('학교 이름을 두 글자 이상 적어 주세요'); return; }
      list.textContent = ''; document.getElementById('sc-pick').hidden = true; scMsg('찾는 중…');
      drive('schoolFind', { q: q }).then(function (j) {
        var arr = j.schools || [];
        scMsg(arr.length ? '학교를 고르세요.' : '"' + q + '" 이름의 학교를 찾지 못했어요.');
        arr.forEach(function (sc) {
          var li = el('li'), b = el('button', 'sc-item'); b.type = 'button';
          b.appendChild(el('b', '', sc.name)); b.appendChild(el('span', '', [sc.kind, sc.addr || sc.place].filter(Boolean).join(' · ')));
          b.addEventListener('click', function () { list.querySelectorAll('.sc-item').forEach(function (x) { x.classList.toggle('on', x === b); }); scPick(sc); });
          li.appendChild(b); list.appendChild(li);
        });
      }).catch(function (e) { scMsg(scOldCode(e) || '찾지 못했어요: ' + e.message); });
    });
    document.getElementById('sc-save').addEventListener('click', function () {
      if (!scPicked) return;
      var g = document.getElementById('sc-grade').value, c = document.getElementById('sc-cls').value;
      if (!g || !c) { scMsg('학년과 반을 골라 주세요'); return; }
      store.school = { name: scPicked.name, office: scPicked.office, code: scPicked.code, kind: scPicked.kind || '', grade: g, cls: c };
      saveStore(); scMsg('시간표를 받는 중…');
      scDone(schoolLabel(store.school) + ' 시간표로 바꿨어요');
    });
    document.getElementById('sc-reset').addEventListener('click', function () {
      delete store.school; saveStore();
      TT_LIVE = OWNER && window.TT_LIVE && window.TT_LIVE.days ? window.TT_LIVE : null;
      try { localStorage.removeItem('mybase-tt'); } catch (e) {}
      scDone(OWNER ? '기본 시간표로 돌렸어요' : '학교를 지웠어요');
    });
  }
  document.querySelectorAll('[data-school]').forEach(function (b) { b.addEventListener('click', function () { openSchool(b); }); });
  function refreshCalendar() { renderMonth(false); renderDay(); renderDdays(); renderGlance(); if (typeof renderAlarmPanel === 'function') renderAlarmPanel(); }
  if (calGrid) {
    renderMonth(false); renderDay(); renderDdays(); renderWeekTable();
    document.getElementById('cal-prev').addEventListener('click', function () { viewM -= 1; if (viewM < 0) { viewM = 11; viewY -= 1; } renderMonth(true); });
    document.getElementById('cal-next').addEventListener('click', function () { viewM += 1; if (viewM > 11) { viewM = 0; viewY += 1; } renderMonth(true); });
    document.getElementById('cal-today').addEventListener('click', function () { viewY = now.getFullYear(); viewM = now.getMonth(); selKey = ymd(now); renderMonth(true); renderDay(); });
    document.getElementById('add-ev').addEventListener('click', function () { editState = { mode: 'new', date: selKey }; location.hash = 'event-new'; });
  }

  /* ---------- 일정 추가·고치기 화면 ---------- */
  var ef = document.getElementById('ev-form');
  var efDays = [];
  function $(id) { return document.getElementById(id); }
  function efColor() { var c = ef.querySelector('input[name="ef-color"]:checked'); return c ? c.value : 'blue'; }
  function efData() {
    var freq = $('ef-repeat').value;
    return {
      title: $('ef-title').value.trim(), date: $('ef-date').value, allDay: $('ef-allday').checked,
      start: $('ef-allday').checked ? '' : $('ef-start').value, end: $('ef-allday').checked ? '' : $('ef-end').value,
      location: $('ef-loc').value.trim(), color: efColor(), dday: $('ef-dday').checked, memo: $('ef-memo').value.trim(), alarms: efAlarmsSorted(),
      repeat: { freq: freq, interval: Math.max(1, parseInt($('ef-interval').value, 10) || 1), byDay: freq === 'weekly' ? efDays.slice().sort() : [], until: (freq !== 'none' && $('ef-endtype').value === 'until') ? $('ef-until').value : '' }
    };
  }
  /* 알림 고르기: 여러 개를 켤 수 있어요. 하나도 안 켜면 알림 없음. */
  var efAlarms = [], efAlarmMode = '';
  function efAlarmsSorted() {
    var list = $('ef-allday').checked ? ALARM_ALLDAY : ALARM_TIMED;
    return list.map(function (o) { return o[0]; }).filter(function (c) { return efAlarms.indexOf(c) !== -1; });
  }
  function syncAlarmOptions(want) {
    var box = $('ef-alarms'), allDay = $('ef-allday').checked, mode = allDay ? 'a' : 't';
    var list = allDay ? ALARM_ALLDAY : ALARM_TIMED, codes = list.map(function (o) { return o[0]; });
    if (want !== undefined) efAlarms = want.slice();
    else if (efAlarmMode && efAlarmMode !== mode) {
      // 종일 ↔ 시간 일정으로 바꾸면 맞지 않는 알림은 기본값으로 바꿔요
      var had = efAlarms.length;
      efAlarms = efAlarms.filter(function (c) { return codes.indexOf(c) !== -1; });
      if (had && !efAlarms.length) efAlarms = [allDay ? 'd8' : '10'];
    }
    efAlarmMode = mode;
    box.textContent = '';
    list.forEach(function (o) {
      var b = el('button', '', o[1]); b.type = 'button';
      b.setAttribute('aria-pressed', efAlarms.indexOf(o[0]) !== -1 ? 'true' : 'false');
      b.addEventListener('click', function () {
        var i = efAlarms.indexOf(o[0]);
        if (i === -1) efAlarms.push(o[0]); else efAlarms.splice(i, 1);
        b.setAttribute('aria-pressed', i === -1 ? 'true' : 'false');
        $('ef-alarm-none').hidden = efAlarms.length > 0;
        renderPreview();
      });
      box.appendChild(b);
    });
    $('ef-alarm-none').hidden = efAlarms.length > 0;
  }
  function syncEfVisibility() {
    syncAlarmOptions();
    var freq = $('ef-repeat').value;
    $('g-time').hidden = $('ef-allday').checked;
    $('g-interval').hidden = freq === 'none';
    $('g-wdays').hidden = freq !== 'weekly';
    $('g-end').hidden = freq === 'none';
    $('ef-until').hidden = $('ef-endtype').value !== 'until';
    $('ef-unit').textContent = { daily: '일마다', weekly: '주마다', monthly: '개월마다', yearly: '년마다' }[freq] || '';
    ef.querySelectorAll('#ef-wdays button').forEach(function (b) { b.setAttribute('aria-pressed', efDays.indexOf(+b.getAttribute('data-d')) !== -1 ? 'true' : 'false'); });
  }
  function renderPreview() {
    var d = efData(), pv = $('ef-preview');
    pv.className = 'ev-preview cl-' + d.color;
    $('pv-t').textContent = d.title || '이름 없는 일정';
    var box = $('pv-lines'); box.textContent = '';
    function line(icon, text) { var p = el('p', 'pv-l'); p.style.margin = '0'; p.appendChild(icon); p.appendChild(el('span', '', text)); box.appendChild(p); }
    if (d.date) line(calIcon(), dayLabel(parseYmd(d.date)));
    line(clockIcon(), d.allDay ? '종일' : (d.start || '시작 시간') + '–' + (d.end || '끝 시간'));
    if (d.repeat.freq !== 'none' && d.date) line(repeatIcon(), repeatText(d.repeat, d.date));
    if (d.location) line(pinIcon(), d.location);
    if (d.alarms.length) line(bellIcon(), '알림 ' + alarmsText(d));
    if (d.dday) line(svgIcon(['M5 12l4 4 10-10']), 'D-day로 표시');
  }
  function fillForm(data, mode, isRepeat) {
    $('ef-heading').textContent = mode === 'edit' ? '일정 고치기' : '새 일정';
    $('ef-title').value = data.title || '';
    $('ef-date').value = data.date || ymd(now);
    $('ef-allday').checked = !!data.allDay;
    $('ef-start').value = data.start || '09:00';
    $('ef-end').value = data.end || '10:00';
    $('ef-repeat').value = data.repeat ? data.repeat.freq : 'none';
    $('ef-interval').value = data.repeat ? (data.repeat.interval || 1) : 1;
    efDays = data.repeat && data.repeat.byDay && data.repeat.byDay.length ? data.repeat.byDay.slice() : [parseYmd($('ef-date').value).getDay()];
    $('ef-endtype').value = data.repeat && data.repeat.until ? 'until' : 'never';
    $('ef-until').value = data.repeat && data.repeat.until ? data.repeat.until : '';
    var c = ef.querySelector('input[name="ef-color"][value="' + (data.color || 'blue') + '"]'); if (c) c.checked = true;
    $('ef-loc').value = data.location || '';
    $('ef-dday').checked = !!data.dday;
    $('ef-memo').value = data.memo || '';
    efAlarmMode = '';
    syncAlarmOptions(Array.isArray(data.alarms) ? data.alarms : [data.allDay ? 'd8' : '10']);
    $('ef-err').hidden = true;
    $('ef-delete').hidden = mode !== 'edit';
    syncEfVisibility(); renderPreview();
  }
  function prepareEventForm(name) {
    if (!ef) return false;
    if (name === 'event-edit') {
      if (!editState || editState.mode !== 'edit') return false;
      var ev = events.filter(function (x) { return x.id === editState.id; })[0];
      if (!ev) return false;
      var copy = JSON.parse(JSON.stringify(ev));
      copy.date = ev.repeat.freq === 'none' ? ev.date : editState.occKey;
      fillForm(copy, 'edit', ev.repeat.freq !== 'none');
    } else {
      var dk = editState && editState.mode === 'new' ? editState.date : selKey;
      editState = { mode: 'new', date: dk };
      fillForm({ date: dk, allDay: false, color: 'blue', repeat: { freq: 'none', interval: 1, byDay: [], until: '' } }, 'new', false);
    }
    setTimeout(function () { $('ef-title').focus(); }, 60);
    return true;
  }
  function efError(msg, field) { var e = $('ef-err'); e.textContent = msg; e.hidden = false; if (field) $(field).focus(); }
  function finishEvent(msg, key) {
    editState = null;
    saveEvents();
    if (key) { selKey = key; var sd = parseYmd(key); viewY = sd.getFullYear(); viewM = sd.getMonth(); }
    location.hash = 'calendar';
    refreshCalendar();
    toast(msg);
  }
  function askChoice(title, desc, options) {
    var m = $('choice-modal');
    $('ch-title').textContent = title; $('ch-desc').textContent = desc;
    var list = $('ch-list'); list.textContent = '';
    options.forEach(function (o) {
      var b = el('button'); b.type = 'button';
      b.appendChild(el('b', '', o.label)); if (o.sub) b.appendChild(el('span', '', o.sub));
      if (o.danger) b.style.borderColor = 'var(--danger)';
      b.addEventListener('click', function () { m.hidden = true; o.run(); });
      list.appendChild(b);
    });
    openModal(m, document.activeElement);
  }
  if (ef) {
    var colorBox = $('ef-colors');
    COLORS.forEach(function (c, i) {
      var lab = el('label', 'swatch cl-' + c); lab.title = COLOR_NAME[c];
      var inp = el('input'); inp.type = 'radio'; inp.name = 'ef-color'; inp.value = c; inp.id = 'ef-color-' + c; if (i === 0) inp.checked = true;
      inp.setAttribute('aria-label', COLOR_NAME[c]);
      lab.appendChild(inp); lab.appendChild(el('span'));
      colorBox.appendChild(lab);
    });
    var wbox = $('ef-wdays');
    DAYS.forEach(function (d, i) {
      var b = el('button', '', d); b.type = 'button'; b.setAttribute('data-d', String(i)); b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', d + '요일');
      b.addEventListener('click', function () {
        var k = efDays.indexOf(i);
        if (k === -1) efDays.push(i); else if (efDays.length > 1) efDays.splice(k, 1);
        syncEfVisibility(); renderPreview();
      });
      wbox.appendChild(b);
    });
    ef.addEventListener('input', function () { syncEfVisibility(); renderPreview(); });
    ef.addEventListener('change', function (e) {
      if (e.target.id === 'ef-repeat' && e.target.value === 'weekly' && !efDays.length) efDays = [parseYmd($('ef-date').value || ymd(now)).getDay()];
      syncEfVisibility(); renderPreview();
    });
    ef.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = efData();
      if (!d.title) return efError('일정 이름을 적어 주세요.', 'ef-title');
      if (!d.date) return efError('날짜를 골라 주세요.', 'ef-date');
      if (!d.allDay && (!d.start || !d.end)) return efError('시작 시간과 끝 시간을 넣어 주세요. 시간이 없으면 종일로 바꿔 주세요.', 'ef-start');
      if (!d.allDay && d.end <= d.start) return efError('끝 시간이 시작 시간보다 늦어야 해요.', 'ef-end');
      if (d.repeat.freq !== 'none' && $('ef-endtype').value === 'until' && (!d.repeat.until || d.repeat.until < d.date)) return efError('반복이 끝나는 날은 시작 날짜보다 뒤여야 해요.', 'ef-until');
      if (!editState || editState.mode === 'new') {
        evSeq += 1;
        events.push(Object.assign({ id: 'e' + evSeq, skip: [] }, d));
        return finishEvent('일정을 추가했어요', d.date);
      }
      var ev = events.filter(function (x) { return x.id === editState.id; })[0];
      if (!ev) return finishEvent('일정을 찾지 못했어요', null);
      if (ev.repeat.freq === 'none') { Object.assign(ev, d); return finishEvent('일정을 고쳤어요', d.date); }
      var occ = editState.occKey;
      askChoice('반복 일정 고치기', '이 일정은 ' + repeatText(ev.repeat, ev.date) + ' 반복돼요. 어디까지 바꿀까요?', [
        { label: '이 일정만', sub: shortDate(occ) + ' 일정만 바꾸고 나머지는 그대로 둬요', run: function () {
          ev.skip.push(occ);
          evSeq += 1;
          var one = Object.assign({ id: 'e' + evSeq, skip: [] }, d); one.repeat = { freq: 'none', interval: 1, byDay: [], until: '' };
          events.push(one);
          finishEvent('이 일정만 고쳤어요', d.date);
        } },
        { label: '이 일정과 이후 일정 모두', sub: shortDate(occ) + '부터 앞으로 오는 일정을 모두 바꿔요', run: function () {
          if (occ === ev.date) { var keepSkip = ev.skip; Object.assign(ev, d); ev.skip = keepSkip.filter(function (k) { return k >= d.date; }); }
          else { ev.repeat.until = addDays(occ, -1); evSeq += 1; events.push(Object.assign({ id: 'e' + evSeq, skip: [] }, d)); }
          finishEvent('이후 일정을 모두 고쳤어요', d.date);
        } }
      ]);
    });
    $('ef-delete').addEventListener('click', function () {
      var ev = events.filter(function (x) { return x.id === (editState && editState.id); })[0];
      if (!ev) return;
      var occ = editState.occKey;
      function removeEv() { events = events.filter(function (x) { return x !== ev; }); }
      if (ev.repeat.freq === 'none') {
        askChoice('일정 지우기', ev.title + ' 일정을 지울까요?', [
          { label: '지우기', sub: '지운 일정은 되돌릴 수 없어요', danger: true, run: function () { removeEv(); finishEvent('일정을 지웠어요', ev.date); } }
        ]);
        return;
      }
      askChoice('반복 일정 지우기', '이 일정은 ' + repeatText(ev.repeat, ev.date) + ' 반복돼요. 어디까지 지울까요?', [
        { label: '이 일정만 지우기', sub: shortDate(occ) + ' 일정만 지워요', danger: true, run: function () { ev.skip.push(occ); finishEvent('이 일정만 지웠어요', occ); } },
        { label: '이 일정과 이후 일정 모두 지우기', sub: shortDate(occ) + '부터 앞으로 오는 일정을 모두 지워요', danger: true, run: function () {
          if (occ === ev.date) removeEv(); else ev.repeat.until = addDays(occ, -1);
          finishEvent('이후 일정을 모두 지웠어요', occ);
        } }
      ]);
    });
  }

  /* ---------- 알림 ---------- */
  var alarmCard = document.getElementById('alarm-card');
  var fired = {};
  try { fired = JSON.parse(localStorage.getItem('mybase-fired') || '{}') || {}; } catch (e) { fired = {}; }
  function saveFired() {
    var cut = Date.now() - 3 * 86400000;
    Object.keys(fired).forEach(function (k) { if (fired[k] < cut) delete fired[k]; });
    try { localStorage.setItem('mybase-fired', JSON.stringify(fired)); } catch (e) {}
  }
  function inFrame() { try { return window.self !== window.top; } catch (e) { return true; } }
  function notifySupported() { return 'Notification' in window && !inFrame(); }

  /* ---------- 알림창에 계속 띄우는 것들 (고른 메모, 오늘 일정) ----------
     shadeProviders 의 함수들이 { 태그: { title, body } } 를 돌려주면 알림창을 거기에 맞춰요.
     밀어서 지운 알림은 서비스 워커가 mybase-pins 목록을 보고 다시 띄워요. */
  var shadeProviders = [], shadeReady = false;
  function shadeReg() {
    if (!notifySupported() || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return Promise.resolve(null);
    return navigator.serviceWorker.getRegistration().then(function (reg) { return reg && reg.active ? reg : null; }).catch(function () { return null; });
  }
  function shadeWant() {
    var want = {};
    shadeProviders.forEach(function (fn) { var w = fn() || {}; Object.keys(w).forEach(function (k) { want[k] = w[k]; }); });
    return want;
  }
  function putShadeFile(name, obj) {
    if (!('caches' in window)) return Promise.resolve();
    return caches.open('mybase-pins').then(function (c) {
      return obj === null ? c.delete(name) : c.put(name, new Response(JSON.stringify(obj), { headers: { 'Content-Type': 'application/json' } }));
    }).catch(function () {});
  }
  function syncShade() {
    if (!shadeReady) return Promise.resolve(); // 화면 준비가 끝나면 한 번에 맞춰요
    var want = shadeWant();
    return putShadeFile('pins.json', want).then(shadeReg).then(function (reg) {
      if (!reg || !reg.getNotifications) return;
      return reg.getNotifications().then(function (list) {
        var shown = {};
        list.forEach(function (n) { if (/^(memo-|day-plan)/.test(n.tag)) shown[n.tag] = n; });
        Object.keys(shown).forEach(function (tag) { if (!want[tag]) shown[tag].close(); });
        return Promise.all(Object.keys(want).map(function (tag) {
          var w = want[tag], n = shown[tag];
          if (n && n.title === w.title && (n.body || '') === (w.body || '')) return null;
          return reg.showNotification(w.title, { body: w.body || '', tag: tag, silent: true, renotify: false, requireInteraction: true, icon: 'icons/app-192.png', badge: 'icons/app-192.png', data: { url: w.url || './' } });
        }));
      });
    }).catch(function () {});
  }
  function askNotify(then) {
    if (inFrame()) { toast('미리보기에서는 알림을 쓸 수 없어요'); return; }
    if (!('Notification' in window) || !('serviceWorker' in navigator)) { toast('이 브라우저는 알림을 못 띄워요. 아이폰은 홈 화면에 추가한 MY BASE 아이콘으로 열어 주세요', 6000); return; }
    var go = function () {
      if (Notification.permission !== 'granted') { toast(Notification.permission === 'denied' ? '알림이 막혀 있어요. 폰 설정에서 MY BASE 알림을 허용해 주세요' : '알림을 허용해야 띄울 수 있어요', 6000); return; }
      shadeReg().then(function (reg) { if (!reg) { toast('잠시 뒤 다시 눌러 주세요(앱 준비 중)'); return; } then(); });
    };
    if (Notification.permission === 'default') {
      try { var pr = Notification.requestPermission(function () {}); if (pr && pr.then) pr.then(go); else setTimeout(go, 500); } catch (e) { go(); }
    } else go();
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') syncShade(); });
  function alarmBody(ev, key) {
    var d = parseYmd(key), isToday = key === ymd(new Date());
    var when = (isToday ? '오늘' : (d.getMonth() + 1) + '월 ' + d.getDate() + '일') + ' ' + (ev.allDay ? '종일' : ev.start);
    return when + (ev.location ? ' · ' + ev.location : '');
  }
  function showAlarmCard(title, body, key) {
    if (!alarmCard) return;
    $('al-title').textContent = title;
    $('al-body').textContent = body;
    alarmCard.setAttribute('data-key', key || '');
    alarmCard.classList.remove('show'); void alarmCard.offsetWidth; alarmCard.classList.add('show');
  }
  function fireAlarm(ev, key, isTest, code) {
    var title = (isTest ? '알림 시험 · ' : '') + ev.title, body = alarmBody(ev, key);
    if (code && /^\d+$/.test(code) && +code > 0) body = (+code >= 60 ? (+code === 1440 ? '하루' : (+code / 60) + '시간') : code + '분') + ' 뒤 · ' + body;
    showAlarmCard(title, body, key);
    if (notifySupported() && Notification.permission === 'granted') {
      var opts = { body: body, icon: 'icons/app-192.png', badge: 'icons/app-192.png', tag: ev.id + '-' + key + (code ? '-' + code : ''), data: { key: key } };
      var plain = function () { try { new Notification(title, opts); } catch (e) {} };
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.ready.then(function (reg) { return reg.showNotification(title, opts); }).catch(plain);
      } else plain();
    }
  }
  function checkAlarms() {
    var nowMs = Date.now(), base = ymd(new Date());
    [0, 1, 2].forEach(function (off) {
      var key = addDays(base, off);
      eventsOn(key).forEach(function (ev) {
        (ev.alarms || []).forEach(function (code) {
          var at = alarmAt(ev, key, code); if (!at) return;
          var t = at.getTime(), id = ev.id + '@' + key + '@' + code;
          if (t <= nowMs && nowMs - t < 10 * 60000 && !fired[id]) { fired[id] = nowMs; saveFired(); fireAlarm(ev, key, false, code); }
        });
      });
    });
  }
  function nextAlarmText() {
    var nowMs = Date.now(), base = ymd(new Date()), best = null;
    for (var off = 0; off < 8; off++) {
      var key = addDays(base, off);
      eventsOn(key).forEach(function (ev) {
        (ev.alarms || []).forEach(function (code) {
          var at = alarmAt(ev, key, code); if (!at || at.getTime() <= nowMs) return;
          if (!best || at < best.at) best = { at: at, ev: ev, key: key };
        });
      });
    }
    if (!best) return '앞으로 일주일 안에 울릴 알림이 없어요.';
    var a = best.at;
    return '다음 알림: ' + (a.getMonth() + 1) + '월 ' + a.getDate() + '일 ' + String(a.getHours()).padStart(2, '0') + ':' + String(a.getMinutes()).padStart(2, '0') + ' · ' + best.ev.title;
  }
  function renderAlarmPanel() {
    var st = document.getElementById('al-state'); if (!st) return;
    var btn = $('al-enable'), test = $('al-test');
    btn.hidden = true; test.hidden = true;
    if (inFrame()) st.textContent = '미리보기에서는 폰 알림을 켤 수 없어요. 사이트를 올리면 켤 수 있어요. 지금은 화면 안 알림 카드만 볼 수 있어요.';
    else if (!('Notification' in window)) st.textContent = '이 브라우저는 알림을 지원하지 않아요. 아이폰이라면 사이트를 홈 화면에 추가한 뒤 그 아이콘으로 열어 주세요.';
    else if (Notification.permission === 'granted') { st.textContent = '알림이 켜져 있어요.'; test.hidden = false; }
    else if (Notification.permission === 'denied') st.textContent = '알림이 막혀 있어요. 브라우저나 폰 설정에서 이 사이트의 알림을 허용해 주세요.';
    else { st.textContent = '알림을 켜면 일정 시간이 됐을 때 폰으로 알려 줘요.'; btn.hidden = false; }
    $('al-next').textContent = nextAlarmText();
  }
  if (alarmCard) {
    $('al-ok').addEventListener('click', function () { alarmCard.classList.remove('show'); });
    $('al-open').addEventListener('click', function () {
      var k = alarmCard.getAttribute('data-key');
      alarmCard.classList.remove('show');
      if (k) { selKey = k; var sd = parseYmd(k); viewY = sd.getFullYear(); viewM = sd.getMonth(); }
      if (location.hash === '#calendar') refreshCalendar(); else location.hash = 'calendar';
      setTimeout(refreshCalendar, 50);
    });
  }
  if (document.getElementById('al-state')) {
    $('al-enable').addEventListener('click', function () {
      try {
        var p = Notification.requestPermission(function () { renderAlarmPanel(); });
        if (p && p.then) p.then(function (r) {
          renderAlarmPanel(); notifyAskRender();
          if (r === 'granted') { toast('알림을 켰어요'); setTimeout(function () { writePlanFile(); planBackground(true); syncShade(); }, 300); }
        });
      } catch (e) { renderAlarmPanel(); }
    });
    $('al-test').addEventListener('click', function () { fireAlarm({ id: 'test', title: '알림이 잘 와요', allDay: false, start: String(new Date().getHours()).padStart(2, '0') + ':' + String(new Date().getMinutes()).padStart(2, '0'), location: '' }, ymd(new Date()), true); });
    renderAlarmPanel();
  }
  /* 오늘 일정을 알림창에: 그날 일정과 수업을 한 알림으로 보여 줘요(이 기기에서만). */
  var PLAN_KEY = 'mybase-dayplan', planDay = ymd(new Date());
  function planOn() { return true; } // 오늘 일정 알림은 항상 켜 둬요
  function planFor(key) {
    var d = parseYmd(key), wd = d.getDay(), lines = [];
    eventsOn(key).forEach(function (ev) { lines.push('• ' + timeText(ev) + '  ' + ev.title + (ev.location ? ' (' + ev.location + ')' : '')); });
    var tt = lessonsFor(key);
    if (tt.length) {
      var end = (SITE.periods[tt.length - 1] || [])[1];
      lines.push('• 수업  ' + tt.map(function (x) { return x.ch ? x.s + '(바뀜)' : x.s; }).join(' · ') + (end ? '  (' + end + ' 끝)' : ''));
    }
    return { title: '오늘 일정 · ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DAYS[wd] + '요일', body: lines.length ? lines.join('\n') : '오늘은 일정이 없어요', url: './#calendar' };
  }
  shadeProviders.push(function () { return planOn() ? { 'day-plan': planFor(ymd(new Date())) } : {}; });
  // 휴대폰이 허락하면(안드로이드 크롬, 홈 화면에 설치한 앱) 앱을 열지 않아도 날이 바뀌면 서비스 워커가 바꿔 띄워요.
  function writePlanFile() {
    if (!planOn()) return putShadeFile('plan.json', null);
    var days = {}, k = ymd(new Date());
    for (var i = 0; i < 14; i++) { days[k] = planFor(k); k = addDays(k, 1); }
    return putShadeFile('plan.json', { days: days });
  }
  function planBackground(on) {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg || !reg.periodicSync) return;
      if (on) return reg.periodicSync.register('day-plan', { minInterval: 6 * 60 * 60 * 1000 }).catch(function () {});
      return reg.periodicSync.unregister('day-plan').catch(function () {});
    }).catch(function () {});
  }
  function refreshPlan() { if (!planOn()) return; writePlanFile(); syncShade(); }
  /* 알림을 아직 허락하지 않았으면 홈과 캘린더에서 한 번 물어봐요. 허락하면 메모와 오늘 일정이 알림창에 떠요. */
  function notifyAskRender() {
    var need = notifySupported() && 'serviceWorker' in navigator && Notification.permission === 'default';
    document.querySelectorAll('.notify-ask').forEach(function (n) { n.hidden = !need; });
  }
  function notifyTurnOn() {
    askNotify(function () {
      notifyAskRender(); renderAlarmPanel();
      writePlanFile(); planBackground(true);
      syncShade().then(function () { toast('메모와 오늘 일정을 알림창에 띄웠어요'); });
    });
  }
  document.querySelectorAll('.notify-ask button').forEach(function (b) { b.addEventListener('click', notifyTurnOn); });
  notifyAskRender();
  if (notifySupported() && 'Notification' in window && Notification.permission === 'granted') planBackground(true);
  if (calGrid) {
    checkAlarms(); refreshPlan();
    setInterval(function () {
      checkAlarms(); renderAlarmPanel();
      var k = ymd(new Date()); if (k !== planDay) { planDay = k; refreshPlan(); }
    }, 20000);
  }

  /* ---------- 홈: 오늘 줄 (다음 일정, 가까운 D-day, 새 아침 읽기) ---------- */
  function clockIcon2() { return clockIcon(); }
  function bookIcon() { return svgIcon(['M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z', 'M4 21.5V5.5']); }
  function renderGlance() {
    var box = document.getElementById('today-links'); if (!box) return;
    box.textContent = '';
    var tk = ymd(now), cur = now.getHours() * 60 + now.getMinutes();
    function link(href, icon, parts) {
      var a = el('a'); a.href = href; a.appendChild(icon);
      parts.forEach(function (p) { a.appendChild(typeof p === 'string' ? document.createTextNode(p) : p); });
      box.appendChild(a);
    }
    var upcoming = eventsOn(tk).filter(function (e) { return e.allDay || mins(e.end || e.start) > cur; });
    if (upcoming.length) {
      var e = upcoming[0];
      link('#calendar', clockIcon2(), [(e.allDay ? '오늘 ' : e.start + ' ') + e.title + (upcoming.length > 1 ? ' 외 ' + (upcoming.length - 1) + '개' : '')]);
    }
    var dd = events.filter(function (e) { return e.dday; }).map(function (e) { return { e: e, k: nextOccurrence(e, tk) }; })
      .filter(function (x) { return x.k && x.k !== tk; }).sort(function (a, b) { return a.k < b.k ? -1 : 1; })[0];
    if (dd) {
      var left = daysLeft(parseYmd(dd.k));
      if (left <= 14) link('#calendar', calIcon(), [el('b', '', 'D-' + left), ' ' + dd.e.title]);
    }
    var chg = lessonsFor(tk).map(function (x, i) { return x.ch ? (i + 1) + '교시 ' + x.s : null; }).filter(Boolean);
    if (chg.length) link('#calendar', calIcon(), ['오늘 바뀐 수업: ' + chg.slice(0, 2).join(', ') + (chg.length > 2 ? ' 외 ' + (chg.length - 2) + '개' : '')]);
    var r = readings && readings[0];
    if (r && r.date === tk && !r.result) link('#read-' + r.date, bookIcon(), ['아침 읽기 ' + r.articles.length + '편']);
    var LT = readings && readings.length ? latestTest() : null;
    if (LT && !testDone(LT) && (parseYmd(tk) - parseYmd(LT.date)) / 864e5 <= 6) link('#test', bookIcon(), ['주간 점검']);
    if (driveInbox && driveInbox.length) link('#files', svgIcon(['M4 13h4l2 3h4l2-3h4', 'M4 13l2.5-7h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z']), ['받은 파일 ' + driveInbox.length + '개']);
  }
  renderGlance();

  /* =========================================================
     아침 영어 읽기 (사이트 안에서 보기)
     ========================================================= */
  var R = null, readings = [], routeFn = null, viewHooks = {};
  var STATUS = { known: '외운 단어', shaky: '거의 다 온', learning: '배우는 중', expose: '익히는 중' };
  function setReading(data) {
    R = data || { readings: [], wordbook: [], tests: [] };
    R.readings = R.readings || []; R.wordbook = R.wordbook || []; R.tests = R.tests || [];
    if (!R.roots || typeof R.roots !== 'object') R.roots = {};
    R.roots.en = Array.isArray(R.roots.en) ? R.roots.en : []; R.roots.ko = Array.isArray(R.roots.ko) ? R.roots.ko : [];
    R.readings.forEach(function (r) { r.articles = r.articles || []; r.gloss = r.gloss || {}; r.quiz = r.quiz || []; r.recall = r.recall || []; });
    readings = R.readings.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    applyLocalResults();
  }
  /* 사이트에서 푼 기록: 아침 읽기 페이지의 readmarks 와 같은 모양으로 저장해요. */
  function marksFor(date, create) {
    if (!store.marks || typeof store.marks !== 'object') { if (!create) return null; store.marks = {}; }
    var m = store.marks[date];
    if (!m && create) m = store.marks[date] = {};
    if (m) ['quiz', 'keyq', 'recall', 'gloss', 'book', 'check'].forEach(function (k) { if (!m[k] || typeof m[k] !== 'object') m[k] = {}; });
    if (m && !Array.isArray(m.unknown)) m.unknown = [];
    return m || null;
  }
  function saveMark(date) {
    saveStore();
    if (OWNER) queue('mark:' + date, 'mark', function () { return { date: date, mark: store.marks[date] }; });
  }
  function applyLocalResults() {
    readings.forEach(function (r) { var m = marksFor(r.date, false); if (m && m.result) r.result = m.result; });
  }
  function loadReadingFiles() {
    function get(p) { return fetch(p, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(p); return r.json(); }); }
    return get('reading/index.json').then(function (idx) {
      var days = idx.days || [];
      return Promise.all([
        Promise.all(days.map(function (d) { return get('reading/' + d + '.json').catch(function () { return null; }); })),
        get('reading/wordbook.json').catch(function () { return []; }),
        get('reading/tests.json').catch(function () { return []; }),
        get('reading/roots.json').catch(function () { return {}; })
      ]).then(function (all) { return { streak: idx.streak || 0, readings: all[0].filter(Boolean), wordbook: all[1], tests: all[2], roots: all[3] }; });
    });
  }
  function findReading(key) { return readings.filter(function (r) { return r.date === key; })[0]; }
  function readTitle(r) { var d = parseYmd(r.date); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 아침 읽기'; }
  function resultText(r) {
    if (!r.result) return null;
    return '뜻 고르기 ' + r.result.quiz + '/' + r.result.quizN + ', 떠올리기 ' + r.result.recall + '/' + r.result.recallN;
  }
  function readMinutes(r) { return r.minutes || Math.max(1, Math.round((r.wordCount || 0) / 120)); }
  function titleList(r) {
    var ul = el('ul', 'rd-titles');
    r.articles.forEach(function (a) { var li = el('li'); li.appendChild(el('span', 'tagc', a.tag)); li.appendChild(el('span', '', a.title)); ul.appendChild(li); });
    return ul;
  }
  function chevronIcon() { return svgIcon(['M9 5l7 7-7 7']); }
  function renderReadingList() {
    var latestBox = document.getElementById('rd-latest'); if (!latestBox || !R) return;
    var latest = readings[0];
    var tl = document.getElementById('rd-test-link'), LT = latestTest();
    if (tl) { tl.hidden = !LT; tl.textContent = LT && !testDone(LT) ? '주간 점검 풀기' : '주간 점검'; }
    latestBox.textContent = '';
    var arc = document.getElementById('rd-archive');
    if (!latest) {
      latestBox.appendChild(el('h1', '', '아침 읽기'));
      latestBox.appendChild(el('p', 'muted', '아직 올라온 읽기가 없어요.'));
      if (arc) arc.textContent = '';
      return;
    }
    latestBox.appendChild(el('p', 'kicker', dayLabel(parseYmd(latest.date))));
    latestBox.appendChild(el('h1', '', '아침 읽기'));
    latestBox.appendChild(el('p', 'muted', latest.articles.length + '편, 약 ' + readMinutes(latest) + '분'));
    var st = resultText(latest);
    latestBox.appendChild(el('span', 'state' + (st ? '' : ' todo'), st ? '다 풀었어요. ' + st : ''));
    var go = el('a', 'btn primary lg', st ? '다시 보기' : '읽기 시작'); go.href = '#read-' + latest.date;
    latestBox.appendChild(go);
    arc.textContent = '';
    readings.slice(1).forEach(function (r) {
      var li = el('li'), a = el('a', 'arc'); a.href = '#read-' + r.date;
      var d = parseYmd(r.date);
      var dd = el('span', 'arc-date'); dd.appendChild(el('b', '', (d.getMonth() + 1) + '.' + d.getDate())); dd.appendChild(el('span', '', DAYS[d.getDay()] + '요일'));
      a.appendChild(dd);
      var body = el('span', 'arc-body');
      body.appendChild(el('span', 't', r.articles.map(function (x) { return x.title; }).join(', ')));
      var rt = resultText(r); body.appendChild(el('span', 'arc-res', rt ? rt : '아직 안 풀었어요'));
      a.appendChild(body);
      a.appendChild(chevronIcon());
      li.appendChild(a); arc.appendChild(li);
    });
    if (readings.length < 2) arc.appendChild(el('li', 'empty', '이전 읽기가 아직 없어요.'));
  }
  function renderStatus() {
    if (!R || !document.getElementById('st-tiles')) return;
    var wb = R.wordbook, c = { known: 0, shaky: 0, learning: 0, expose: 0 };
    wb.forEach(function (w) { if (c[w.status] !== undefined) c[w.status] += 1; });
    var tiles = document.getElementById('st-tiles'); tiles.textContent = '';
    ['known', 'shaky', 'learning', 'expose'].forEach(function (k) {
      var t = el('div', 'stat' + (k === 'known' ? ' known' : ''));
      var b = el('b', '', String(c[k])); b.setAttribute('data-count', String(c[k])); t.appendChild(b); t.appendChild(el('span', '', STATUS[k]));
      tiles.appendChild(t);
    });
    var sk = el('div', 'stat streak'); sk.appendChild(el('span', '', '연속으로 읽은 날'));
    var sb = el('b'); var si = el('i', '', String(R.streak || 0)); si.style.fontStyle = 'normal'; si.setAttribute('data-count', String(R.streak || 0)); sb.appendChild(si); sb.appendChild(document.createTextNode('일')); sk.appendChild(sb);
    tiles.appendChild(sk);
    var total = wb.length || 1, bar = document.getElementById('st-bar'); bar.textContent = '';
    [['k', 'known'], ['s', 'shaky'], ['l', 'learning'], ['e', 'expose']].forEach(function (p, i) { var x = el('i', p[0]); x.style.width = (c[p[1]] / total * 100) + '%'; x.style.animationDelay = (0.6 + i * 0.1) + 's'; bar.appendChild(x); });
    bar.setAttribute('aria-label', '단어장 ' + wb.length + '개 중 외운 단어 ' + c.known + '개');
    document.getElementById('st-total').textContent = wb.length;
    var ch = document.getElementById('st-chart'), cx = document.getElementById('st-chart-x'); ch.textContent = ''; cx.textContent = '';
    (R.tests || []).forEach(function (t, i, all) {
      var col = el('div', 'col' + (i === all.length - 1 ? ' last' : ''));
      col.appendChild(el('span', 'v', t.pct + '%'));
      var b = el('div', 'b'); b.style.height = 'calc(' + t.pct + '% - 26px)'; b.style.animationDelay = (0.3 + i * 0.12) + 's'; col.appendChild(b);
      ch.appendChild(col);
      var d = parseYmd(t.date); cx.appendChild(el('span', '', (d.getMonth() + 1) + '.' + d.getDate()));
    });
    var tests = R.tests || [];
    ch.hidden = cx.hidden = !tests.length;
    if (!tests.length) document.getElementById('st-cap').textContent = '일요일 점검을 풀면 여기에 정답률이 쌓여요.';
    if (tests.length >= 2) {
      var diff = tests[tests.length - 1].pct - tests[tests.length - 2].pct, cap = document.getElementById('st-cap'); cap.textContent = '';
      cap.appendChild(document.createTextNode('지난 점검 ' + tests[tests.length - 1].pct + '%, 그 전보다 '));
      cap.appendChild(el('b', '', (diff >= 0 ? '+' : '') + diff + '%p'));
    }
    var tk = ymd(now), rv = document.getElementById('st-review'); rv.textContent = '';
    var due = wb.filter(function (w) { return w.status !== 'expose' && w.due && w.due <= tk; });
    if (!due.length) rv.appendChild(el('p', 'muted', '오늘 복습할 단어가 없어요.'));
    due.forEach(function (w) { var s = el('span', '', w.word); s.appendChild(el('small', '', w.ko)); rv.appendChild(s); });
    var wl = document.getElementById('st-words'); wl.textContent = '';
    wb.forEach(function (w) {
      var li = el('li'); li.setAttribute('data-s', w.status);
      var ww = el('span', 'ww', w.word); if (w.kind === 'idiom') ww.appendChild(el('small', '', '관용어구')); li.appendChild(ww);
      var k = el('span', 'wk', w.ko); if (w.parts) k.appendChild(el('small', '', w.parts));
      var meta = [];
      if (w.status === 'expose') meta.push('익히는 중');
      else if (w.box) meta.push(w.box + '단계');
      if (w.encounters) meta.push('만난 횟수 ' + w.encounters);
      if (w.status !== 'expose' && w.due) { var dd = parseYmd(w.due); meta.push('다음 복습 ' + (dd.getMonth() + 1) + '/' + dd.getDate()); }
      if (meta.length) k.appendChild(el('small', 'wmeta', meta.join(', ')));
      li.appendChild(k);
      li.appendChild(el('span', 'spill ' + w.status, STATUS[w.status]));
      wl.appendChild(li);
    });
  }
  var wFilter = 'all';
  function applyWords() {
    var q = (document.getElementById('st-search').value || '').trim().toLowerCase();
    document.querySelectorAll('#st-words li').forEach(function (li) {
      li.hidden = !((wFilter === 'all' || li.getAttribute('data-s') === wFilter) && (!q || li.textContent.toLowerCase().indexOf(q) !== -1));
    });
  }
  function markNewReading() { renderGlance(); }
  function initReadingUI() { if (R && document.getElementById('rd-latest')) { renderReadingList(); renderStatus(); markNewReading(); renderHomeStudy(); syncShade(); } }
  onStoreReload(function () { if (!R) return; applyLocalResults(); initReadingUI(); });
  /* 아침 작업이 드라이브 'MY BASE 읽기 기록' 폴더에 올린 reading-날짜.json 을 받아 와요.
     받은 것은 이 기기에 저장해 두고, 다음에는 바뀐 날만 다시 받아요. */
  var RC_KEY = 'mybase-reading-drive', rcLast = 0, baseReading = null;
  function rcLoad() {
    try { var c = JSON.parse(localStorage.getItem(RC_KEY) || 'null'); if (c && c.days) { c.roots = c.roots || { en: {}, ko: {} }; return c; } } catch (e) {}
    return { days: {}, roots: { en: {}, ko: {} } };
  }
  function rcSave(c) {
    Object.keys(c.days).sort().reverse().slice(30).forEach(function (k) { delete c.days[k]; });
    try { localStorage.setItem(RC_KEY, JSON.stringify(c)); } catch (e) {}
  }
  function mergeDrive(c) {
    var base = baseReading || { readings: [] }, map = {};
    (base.readings || []).forEach(function (r) { map[r.date] = r; });
    Object.keys(c.days).forEach(function (k) { map[k] = c.days[k]; });
    var roots = { en: ((base.roots && base.roots.en) || []).slice(), ko: ((base.roots && base.roots.ko) || []).slice() };
    ['en', 'ko'].forEach(function (t) {
      var have = {}; roots[t].forEach(function (x) { have[x.date] = 1; });
      Object.keys(c.roots[t] || {}).forEach(function (d) { var x = c.roots[t][d]; if (x && x.form && !have[d]) roots[t].push(Object.assign({ date: d }, x)); });
    });
    setReading({
      streak: typeof c.streak === 'number' ? c.streak : base.streak,
      readings: Object.keys(map).map(function (k) { return map[k]; }),
      wordbook: c.wordbook || base.wordbook || [], tests: c.tests || base.tests || [], roots: roots
    });
  }
  function syncDriveReading(force) {
    if (!driveOn || !baseReading || !can('reading')) return;
    if (!force && Date.now() - rcLast < 10 * 60 * 1000) return;
    rcLast = Date.now();
    var c = rcLoad(), have = {};
    Object.keys(c.days).forEach(function (k) { have[k] = c.days[k].u; });
    drive('readings', { have: have, limit: 21 }).then(function (res) {
      var fresh = [], meta = false;
      (res.days || []).forEach(function (d) {
        if (!d || !d.date || d.same) return;
        if (d.bookImgKey && store.bookImgKey !== d.bookImgKey) { store.bookImgKey = d.bookImgKey; saveStore(); }
        if (!Array.isArray(d.articles)) return;   // 열쇠만 담은 파일은 읽기 목록에 넣지 않아요
        c.days[d.date] = d; fresh.push(d.date);
        if (d.roots) { c.roots.en[d.date] = d.roots.en || null; c.roots.ko[d.date] = d.roots.ko || null; }
      });
      if (Array.isArray(res.wordbook)) { c.wordbook = res.wordbook; meta = true; }
      if (Array.isArray(res.tests)) { c.tests = res.tests; meta = true; }
      if (typeof res.streak === 'number') { c.streak = res.streak; meta = true; }
      if (!fresh.length && !meta) return;
      rcSave(c);
      var before = readings.map(function (r) { return r.date; });
      mergeDrive(c); initReadingUI();
      var h = location.hash, m = /^#read-(.+)$/.exec(h);
      if (routeFn && (h === '#reading' || h === '#roots' || h === '#test' || h === '#book' || h === '#words' || (h === '#drill' && !drill.round) || (m && before.indexOf(m[1]) === -1))) routeFn(true);
    }).catch(function () {});
  }
  function startReading(d) {
    baseReading = d;
    var c0 = rcLoad();
    if (Object.keys(c0.days).length) mergeDrive(c0); else setReading(d);
    initReadingUI();
    syncDriveReading(true);
  }
  if (document.getElementById('rd-latest')) {
    if (driveOn) document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') syncDriveReading(false); });
    if (window.READING) startReading(window.READING);
    else {
      document.getElementById('rd-latest').textContent = '읽기 자료를 불러오는 중이에요…';
      loadReadingFiles().then(function (d) {
        startReading(d);
        if (routeFn && /^#(read-|drill|roots|test|book|words)/.test(location.hash)) routeFn(true);
      }).catch(function () {
        setReading(null);
        document.getElementById('rd-latest').textContent = '읽기 자료를 불러오지 못했어요. reading 폴더에 index.json이 있는지 확인해 주세요.';
      });
    }
    document.querySelectorAll('[data-rtab]').forEach(function (b, _, all) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-rtab'), on = b.getAttribute('aria-pressed') !== 'true';
        all.forEach(function (x) { x.setAttribute('aria-pressed', on && x === b ? 'true' : 'false'); });
        document.getElementById('rd-list').hidden = !(on && t === 'list');
        document.getElementById('rd-status').hidden = !(on && t === 'status');
        if (on && t === 'status') { renderStatus(); applyWords(); countUp(document.getElementById('rd-status')); }
      });
    });
    document.querySelectorAll('[data-wfilter] button').forEach(function (b, _, all) {
      b.addEventListener('click', function () { wFilter = b.getAttribute('data-f'); all.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); applyWords(); });
    });
    document.getElementById('st-search').addEventListener('input', applyWords);
  }

  /* 읽기 화면 */
  var wordCard = document.getElementById('word-card'), wordBtn = null, wcCtx = null;
  function hideWord() {
    if (!wordCard) return; wordCard.classList.remove('show');
    if (wordBtn) { wordBtn.classList.remove('on'); if (wordBtn.tagName === 'BUTTON') wordBtn.setAttribute('aria-expanded', 'false'); }
    wordBtn = null; wcCtx = null;
  }
  function curReading() { return tally && tally.entry; }
  function savedWords() {
    var r = curReading(), m = r && marksFor(r.date, false);
    return ((m && m.unknown) || []).map(function (u) { return String(u.word || '').toLowerCase(); });
  }
  function markSavedWords() {
    var set = savedWords(), box = $('rd-articles'); if (!box) return;
    box.querySelectorAll('.pw, .w').forEach(function (n) {
      var k = (n.getAttribute('data-lem') || n.textContent).toLowerCase();
      n.classList.toggle('saved', set.indexOf(k) !== -1);
    });
  }
  function sentenceOf(node) {
    var p = node.closest('p'); if (!p) return '';
    var t = p.textContent, i = t.indexOf(node.textContent);
    var a = t.lastIndexOf('. ', i); a = a < 0 ? 0 : a + 2;
    var b = t.indexOf('. ', i); b = b < 0 ? t.length : b + 1;
    return t.slice(a, b).trim();
  }
  /* opts.save 가 있으면(오늘의 문제 지문) 그 함수로 저장하고, opts.saved 로 이미 저장했는지 알려 줘요. */
  function openCard(node, word, label, opts) {
    if (wordBtn) { wordBtn.classList.remove('on'); if (wordBtn.tagName === 'BUTTON') wordBtn.setAttribute('aria-expanded', 'false'); }
    wordBtn = node; node.classList.add('on'); if (node.tagName === 'BUTTON') node.setAttribute('aria-expanded', 'true');
    var r = curReading();
    wcCtx = { word: word, node: node, save: opts && opts.save, remove: opts && opts.remove, label: label,
      savedLabel: opts && opts.savedLabel || '모르는 단어에 넣었어요', date: r && r.date };
    if (!opts || !opts.sentence) { $('wc-s').hidden = true; $('wc-s').textContent = ''; }
    var done = opts && opts.save ? !!opts.saved : savedWords().indexOf(word.toLowerCase()) !== -1;
    wcSaveBtn(wcCtx, done);
    wordCard.classList.add('show');
  }
  /* 저장 단추는 누를 때마다 넣기 ↔ 빼기로 바뀌어요(실수로 넣은 단어를 바로 빼게).
     빠르게 두 번 눌러 넣자마자 빠지지 않게, 바뀐 뒤 0.6초는 누름을 받지 않아요. */
  function wcSaveBtn(ctx, saved) {
    ctx.saved = !!saved; ctx.lock = Date.now() + 600;
    if (wcCtx !== ctx) return;
    var sv = $('wc-save'); sv.disabled = false;
    sv.classList.toggle('is-saved', ctx.saved);
    sv.setAttribute('aria-pressed', ctx.saved ? 'true' : 'false');
    sv.textContent = ctx.saved ? '✓ ' + ctx.savedLabel + ' · 빼기' : ctx.label;
    $('wc-hint').textContent = !ctx.saved ? '' : ctx.save ? '모르는 단어 화면에서 문장과 함께 다시 봐요' : '다음 글과 문제에 다시 나와요';
  }
  function showWord(btn, lemma, gloss) {
    var g = gloss[lemma] || {};
    $('wc-w').textContent = lemma;
    $('wc-k').textContent = g.ko || '뜻이 아직 없어요'; $('wc-k').hidden = false;
    $('wc-p').textContent = g.parts || ''; $('wc-p').hidden = !g.parts;
    $('wc-n').textContent = g.note || ''; $('wc-n').hidden = !g.note;
    openCard(btn, lemma, '아직 헷갈려요, 복습에 넣기', { savedLabel: '복습에 넣었어요' });
  }
  function showPlain(span) {
    var w = span.textContent.replace(/[’']s$/, '');
    $('wc-w').textContent = w;
    $('wc-k').hidden = true; $('wc-p').hidden = true; $('wc-n').hidden = true;
    openCard(span, w, '모르는 단어로 저장');
  }
  function saveUnknownWord() {
    var ctx = wcCtx; if (!ctx || Date.now() < (ctx.lock || 0)) return;
    if (ctx.saved) { unsaveWord(ctx); return; }
    if (ctx.save) ctx.save();
    else {
      if (!ctx.date) return;
      var m = marksFor(ctx.date, true), w = ctx.word, art = ctx.node.closest('article');
      if (!m.unknown.some(function (u) { return String(u.word).toLowerCase() === w.toLowerCase(); })) {
        m.unknown.push({ word: w, sentence: sentenceOf(ctx.node), articleId: art ? art.getAttribute('data-a') : '', at: new Date().toISOString() });
        saveMark(ctx.date);
      }
      markSavedWords();
    }
    // 알림(토스트)은 띄우지 않아요: 화면 아래에 떠서 카드의 '빼기' 단추를 가리기 때문이에요. 단추 글자가 바뀌는 것으로 알려요.
    wcSaveBtn(ctx, true);
  }
  function unsaveWord(ctx) {
    if (ctx.remove) ctx.remove();
    else if (ctx.date) {
      var m = marksFor(ctx.date, false), k = ctx.word.toLowerCase();
      if (m && Array.isArray(m.unknown)) {
        var n = m.unknown.length;
        m.unknown = m.unknown.filter(function (u) { return String(u.word || '').toLowerCase() !== k; });
        if (m.unknown.length !== n) saveMark(ctx.date);
      }
      markSavedWords();
    }
    wcSaveBtn(ctx, false);
  }
  /* only 에 기본형을 주면 그 단어만 형광펜으로 칠하고, 나머지 표시 단어는 보통 글자로 둬요. */
  function richText(text, gloss, asButtons, only) {
    var frag = document.createDocumentFragment(), re = /\{\{([^|}]+)\|([^}]+)\}\}/g, last = 0, m;
    // 묻는 단어가 문장에 없으면 예전처럼 모두 칠해요.
    if (only && !new RegExp('\\|\\s*' + String(only).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\}\\}', 'i').test(text)) only = null;
    function plain(t) {
      if (!asButtons) { frag.appendChild(document.createTextNode(t)); return; }
      t.split(/([A-Za-z][A-Za-z'’-]*)/).forEach(function (x, i) {
        if (!x) return;
        if (i % 2) frag.appendChild(el('span', 'pw', x)); else frag.appendChild(document.createTextNode(x));
      });
    }
    while ((m = re.exec(text))) {
      if (m.index > last) plain(text.slice(last, m.index));
      if (asButtons) {
        var b = el('button', 'w', m[1]); b.type = 'button'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('data-lem', m[2]);
        (function (lemma, btn) { btn.addEventListener('click', function () { if (wordBtn === btn) hideWord(); else showWord(btn, lemma, gloss); }); })(m[2], b);
        frag.appendChild(b);
      } else if (only && m[2].toLowerCase() !== String(only).toLowerCase()) frag.appendChild(document.createTextNode(m[1]));
      else frag.appendChild(el('mark', '', m[1]));
      last = re.lastIndex;
    }
    if (last < text.length) plain(text.slice(last));
    return frag;
  }
  var hlOn = true;
  try { hlOn = localStorage.getItem('mb-hl') !== '0'; } catch (e) {}
  function applyHl() {
    var box = $('rd-articles'), b = $('rd-hl'); if (!box || !b) return;
    box.classList.toggle('no-hl', !hlOn);
    b.textContent = hlOn ? '형광펜 끄기' : '형광펜 켜기';
  }
  if ($('rd-articles')) {
    $('rd-articles').addEventListener('click', function (e) {
      var t = e.target;
      if (!t.classList || !t.classList.contains('pw')) return;
      if (String(window.getSelection ? window.getSelection() : '').trim()) return;
      if (wordBtn === t) hideWord(); else showPlain(t);
    });
    $('rd-hl').addEventListener('click', function () { hlOn = !hlOn; try { localStorage.setItem('mb-hl', hlOn ? '1' : '0'); } catch (e) {} applyHl(); });
    applyHl();
    document.querySelectorAll('#rd-lang [data-lang]').forEach(function (b) {
      b.addEventListener('click', function () {
        rdLang = b.getAttribute('data-lang'); try { localStorage.setItem('mb-lang', rdLang); } catch (e) {}
        hideWord(); applyLang();
      });
    });
  }
  /* 한국어 모드: 영어만, 같이 보기(문단마다 해석), 한국어만. 해석이 있는 글에서만 버튼이 보여요. */
  var rdLang = 'en';
  try { rdLang = localStorage.getItem('mb-lang') || 'en'; } catch (e) {}
  function applyLang() {
    var box = $('rd-articles'), seg = $('rd-lang'); if (!box || !seg) return;
    var on = seg.hidden ? 'en' : rdLang;
    box.classList.remove('lang-en', 'lang-both', 'lang-ko'); box.classList.add('lang-' + on);
    seg.querySelectorAll('[data-lang]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-lang') === rdLang ? 'true' : 'false'); });
    $('rd-hl').hidden = on === 'ko';
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  var tally = null;
  function updateTally() {
    if (!tally) return;
    var done = tally.kd === tally.kN && tally.qd === tally.qN && tally.rd === tally.rN;
    if (done && tally.entry && !tally.saved) {
      tally.saved = true;
      var res = { quiz: tally.q, quizN: tally.qN, recall: tally.r, recallN: tally.rN };
      tally.entry.result = res;
      var mk = marksFor(tally.entry.date, true); mk.result = res; mk.doneAt = Date.now(); saveMark(tally.entry.date);
      renderReadingList(); markNewReading();
    }
    return done;
  }
  /* 보기 고르기: 맞으면 correct, 틀리면 wrong, '모르겠어요'는 unknown 으로 알려 줘요. saved 는 { picked, status } */
  function choiceBlock(choices, answer, explain, onDone, saved) {
    var wrap = el('div', 'opts'), fbBox = el('div'), btns = [];
    var idk = el('button', 'idk', '모르겠어요'); idk.type = 'button';
    function reveal(c, status) {
      btns.forEach(function (x) {
        x.disabled = true;
        if (x.textContent === answer) x.classList.add('right');
        if (status === 'wrong' && x.textContent === c) x.classList.add('wrong');
      });
      idk.disabled = true; if (status === 'unknown') idk.classList.add('picked');
      var ok = status === 'correct';
      var f = el('p', 'fb ' + (ok ? 'ok' : 'no')); f.appendChild(el('b', '', ok ? '맞았어요' : '정답은 ' + answer));
      if (explain) f.appendChild(document.createTextNode(explain));
      fbBox.textContent = ''; fbBox.appendChild(f);
    }
    shuffle(choices).forEach(function (c) {
      var b = el('button', '', c); b.type = 'button';
      b.addEventListener('click', function () { var st = c === answer ? 'correct' : 'wrong'; reveal(c, st); onDone(st, c); });
      wrap.appendChild(b); btns.push(b);
    });
    idk.addEventListener('click', function () { reveal(null, 'unknown'); onDone('unknown', null); });
    wrap.appendChild(idk);
    if (saved && saved.status) reveal(saved.picked, saved.status);
    var box = el('div'); box.style.display = 'flex'; box.style.flexDirection = 'column'; box.style.gap = '10px';
    box.appendChild(wrap); box.appendChild(fbBox);
    return box;
  }
  var normAns = function (s) { return String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/[^a-z' -]/g, '').replace(/\s+/g, ' ').trim(); };
  /* 떠올리기 한 문제(빈칸, 뜻 보고 쓰기, 예문 따라 쓰기)를 node 안에 그려요. onResult({ word, type, typed, status }) */
  function buildRecall(node, q, saved, onResult) {
    if (q.type === 'pattern') {
      var ex = el('div', 'pattern-ex'); var e1 = el('p', 'qsent', q.example || ''); e1.setAttribute('lang', 'en'); ex.appendChild(e1); ex.appendChild(el('p', 'hint', q.exampleKo || '')); node.appendChild(ex);
      node.appendChild(el('h2', '', q.prompt || ''));
      if (q.hint) node.appendChild(el('p', 'hint', '힌트: ' + q.hint));
      var ta = el('textarea', 'field'); ta.rows = 2; ta.setAttribute('aria-label', '영어로 쓰기'); ta.setAttribute('lang', 'en'); ta.placeholder = '영어로 쓰기'; node.appendChild(ta);
      var show = el('button', 'btn outline', '모범 답안 보기'); show.type = 'button';
      var box = el('div'); box.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:8px;width:100%';
      var selfBtns = [];
      var judge = function (b, ok) { selfBtns.forEach(function (x) { x.disabled = true; }); b.classList.add(ok ? 'right' : 'wrong'); };
      var showModel = function () {
        show.hidden = true; ta.disabled = true;
        var m = el('p', 'fb ok'); m.appendChild(el('b', '', '모범 답안')); var mt = el('span', '', q.model || ''); mt.setAttribute('lang', 'en'); m.appendChild(mt); box.appendChild(m);
        box.appendChild(el('p', 'hint', '내 문장과 비교해 보세요.'));
        var self = el('div', 'opts');
        [['맞게 썼어요', true], ['고칠 데가 있어요', false]].forEach(function (o) {
          var b = el('button', '', o[0]); b.type = 'button';
          b.addEventListener('click', function () { judge(b, o[1]); onResult({ word: q.word, type: 'pattern', typed: ta.value.trim(), status: o[1] ? 'correct' : 'wrong' }); });
          self.appendChild(b); selfBtns.push(b);
        });
        box.appendChild(self);
      };
      show.addEventListener('click', function () { if (!ta.value.trim()) { ta.focus(); return; } showModel(); });
      node.appendChild(show); node.appendChild(box);
      if (saved && saved.status) { ta.value = saved.typed || ''; showModel(); var ok0 = saved.status === 'correct'; judge(selfBtns[ok0 ? 0 : 1], ok0); }
      return;
    }
    node.appendChild(el('h2', '', q.type === 'ko2en' ? '이 뜻의 영어 단어는?' : '빈칸에 들어갈 단어는?'));
    var pp = el('p', 'qsent', q.prompt); if (q.type !== 'ko2en') pp.setAttribute('lang', 'en'); node.appendChild(pp);
    if (q.hint) node.appendChild(el('p', 'hint', (q.type === 'cloze' ? '뜻: ' : '힌트: ') + q.hint));
    var row = el('form', 'recall-row');
    var inp = el('input', 'field'); inp.type = 'text'; inp.autocomplete = 'off'; inp.autocapitalize = 'off'; inp.spellcheck = false; inp.setAttribute('aria-label', '답'); inp.setAttribute('lang', 'en'); inp.placeholder = '영어로 쓰기';
    var go = el('button', 'btn primary', '확인'); go.type = 'submit';
    row.appendChild(inp); row.appendChild(go);
    var idk = el('button', 'text-btn', '모르겠어요'); idk.type = 'button';
    var fb = el('div');
    function showFb(status, typed) {
      inp.disabled = true; go.disabled = true; idk.hidden = true;
      var ok = status === 'correct';
      var f = el('p', 'fb ' + (ok ? 'ok' : 'no')); f.appendChild(el('b', '', ok ? '맞았어요' : '정답은 ' + q.answer));
      if (!ok && typed) f.appendChild(el('span', 'mine', '내 답: ' + typed));
      if (q.explain) f.appendChild(document.createTextNode(q.explain));
      fb.textContent = ''; fb.appendChild(f);
    }
    var accept = (q.accept && q.accept.length ? q.accept : [q.answer]).map(normAns);
    row.addEventListener('submit', function (e) {
      e.preventDefault();
      var typed = inp.value.trim(); if (!typed) { inp.focus(); return; }
      var st = accept.indexOf(normAns(typed)) !== -1 ? 'correct' : 'wrong';
      showFb(st, typed); onResult({ word: q.word, type: q.type, typed: typed, status: st });
    });
    idk.addEventListener('click', function () { showFb('unknown', ''); onResult({ word: q.word, type: q.type, typed: '', status: 'unknown' }); });
    node.appendChild(row); node.appendChild(idk); node.appendChild(fb);
    if (saved && saved.status) { inp.value = saved.typed || ''; showFb(saved.status, saved.typed); }
  }
  var rdSteps = [], rdIdx = 0;
  function rdStage(name) {
    ['check', 'read', 'quiz', 'done'].forEach(function (n) { $('rd-stage-' + n).hidden = n !== name; });
    if (name !== 'read') hideWord();
    rdHead(name);
    if (name === 'read') ckLabel();
  }
  function rdHead(stage) {
    var r = ck.r || (tally && tally.entry); if (!r) return;
    var isCk = stage === 'check';
    $('rd-date').textContent = dayLabel(parseYmd(r.date)) + (isCk ? ' · 아침 읽기' : '');
    $('rd-h').textContent = isCk ? '단어 체크' : '아침 읽기';
    $('rd-sub').textContent = isCk ? '오늘 배울 단어 가운데 이미 아는 건 패스해요 · 약 1분' : r.articles.length + '편, 약 ' + r.wordCount + '단어, 약 ' + readMinutes(r) + '분';
    var v = document.querySelector('[data-view="read"]'), pn = document.querySelector('[data-page-name]');
    if (v && !v.hidden && location.hash === '#read-' + r.date) {
      if (pn) pn.textContent = $('rd-h').textContent;
      document.title = $('rd-h').textContent + ' · MY BASE';
    }
  }

  /* ----- 단어 체크: 글 읽기 전에, 오늘 배울 단어 가운데 이미 아는 걸 걸러요(약 1분).
     기록은 marks[날짜].check[단어] = { status: 'pass' | 'learn', picked } 로 드라이브 readmarks 에 같이 올라가요.
     다음 날 아침 작업이 pass 는 단어장에서 빼고(다시 안 나와요), learn 인 '내일 배울 후보'는 먼저 배워요.
     건너뛰면 marks[날짜].checkSkip = true (다음에 열 때 바로 글로). ----- */
  var ck = { r: null, items: [], idx: 0 };
  function ckItems(r) {
    var seen = {};
    return (Array.isArray(r.check) ? r.check : []).filter(function (c) {
      if (!c || typeof c.word !== 'string' || !c.word.trim() || !Array.isArray(c.choices) || c.choices.length < 2 || c.choices.indexOf(c.answer) === -1) return false;
      var k = c.word.trim().toLowerCase(); if (seen[k]) return false; seen[k] = 1; return true;
    });
  }
  function ckMark(create) { var m = ck.r && marksFor(ck.r.date, create); return (m && m.check) || {}; }
  function ckStatus(c) { var x = ckMark(false)[c.word]; return x && x.status; }
  function ckAllDone() { return ck.items.length > 0 && ck.items.every(function (c) { return !!ckStatus(c); }); }
  function ckLabel() {
    var b = $('rd-ck'); if (!b) return;
    b.hidden = !ck.items.length; if (b.hidden) return;
    var n = ck.items.filter(function (c) { return ckStatus(c); }).length;
    b.textContent = n === ck.items.length ? '단어 체크 결과' : '단어 체크 ' + n + '/' + ck.items.length;
  }
  function ckDots() {
    var box = $('ck-dots'); box.textContent = '';
    ck.items.forEach(function (c, i) { box.appendChild(el('i', i === ck.idx ? 'cur' : ckStatus(c) ? 'done' : '')); });
    box.setAttribute('aria-label', (ck.idx + 1) + ' / ' + ck.items.length + '번째 단어');
  }
  function ckNextLabel() {
    var nx = $('ck-next'), c = ck.items[ck.idx];
    nx.hidden = !ckStatus(c);
    var rest = ck.items.some(function (x, k) { return k !== ck.idx && !ckStatus(x); });
    nx.textContent = rest ? '다음' : '결과 보기';
  }
  function ckShow(i) {
    ck.idx = i;
    var c = ck.items[i], q = $('ck-q');
    q.hidden = false; $('ck-dots').hidden = false; $('ck-sum').hidden = true; $('ck-read').hidden = true; $('ck-skip').hidden = false;
    q.textContent = '';
    var node = el('div', 'qitem ck-item');
    if (c.tag) node.appendChild(el('p', 'qkind', c.tag));
    var w = el('p', 'ck-word', c.word); w.setAttribute('lang', 'en'); node.appendChild(w);
    node.appendChild(el('h2', 'ck-ask', '이 단어의 뜻은?'));
    var wrap = el('div', 'opts'), btns = [], fb = el('div');
    var idk = el('button', 'idk', '몰라요'); idk.type = 'button';
    function reveal(picked, status) {
      btns.forEach(function (b) {
        b.disabled = true;
        if (b.textContent === c.answer) b.classList.add('right');
        if (status === 'learn' && picked && b.textContent === picked) b.classList.add('wrong');
      });
      idk.disabled = true; if (status === 'learn' && !picked) idk.classList.add('picked');
      fb.textContent = '';
      var box = el('div', 'ck-fb ' + status);
      if (status === 'pass') {
        box.appendChild(el('b', '', '알고 있네요 · 패스'));
        box.appendChild(el('p', 'ck-sub', '내일부터 이 단어는 글과 문제에 안 나와요.'));
      } else {
        box.appendChild(el('b', '', '같이 배워요'));
        if (c.parts) { var pp = el('p', '', c.parts); box.appendChild(pp); }
        else if (c.ko) box.appendChild(el('p', '', c.ko));
        if (c.note) box.appendChild(el('p', 'ck-sub', c.note));
        box.appendChild(el('p', 'ck-sub', c.tag === '내일 배울 후보' ? '내일 새 단어로 먼저 배워요.' : '오늘 글에서 같이 봐요.'));
      }
      fb.appendChild(box);
    }
    function pick(choice) {
      var st = choice === c.answer ? 'pass' : 'learn';
      ckMark(true)[c.word] = { status: st, picked: choice };
      saveMark(ck.r.date);
      reveal(choice, st); ckDots(); ckNextLabel();
      $('ck-next').focus({ preventScroll: true });
      $('ck-next').scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
    }
    shuffle(c.choices).forEach(function (o) {
      var b = el('button', '', o); b.type = 'button';
      b.addEventListener('click', function () { pick(o); });
      wrap.appendChild(b); btns.push(b);
    });
    idk.addEventListener('click', function () { pick(null); });
    wrap.appendChild(idk);
    node.appendChild(wrap); node.appendChild(fb);
    var saved = ckMark(false)[c.word];
    if (saved && saved.status) reveal(saved.picked, saved.status);
    q.appendChild(node);
    ckDots(); ckNextLabel();
  }
  function ckNext() {
    var n = ck.items.length;
    for (var k = 1; k <= n; k++) { var j = (ck.idx + k) % n; if (!ckStatus(ck.items[j])) { ckShow(j); return; } }
    ckSummary();
  }
  function ckSummary() {
    $('ck-q').hidden = true; $('ck-dots').hidden = true; $('ck-next').hidden = true; $('ck-skip').hidden = true; $('ck-read').hidden = false;
    var s = $('ck-sum'); s.hidden = false; s.textContent = '';
    var pass = ck.items.filter(function (c) { return ckStatus(c) === 'pass'; });
    var learn = ck.items.filter(function (c) { return ckStatus(c) === 'learn'; });
    var head = el('div', 'done-head ck-head');
    var ic = el('span', 'done-ic'); ic.setAttribute('aria-hidden', 'true'); ic.appendChild(svgIcon(['M5 12.5l4.5 4.5L19 7.5'])); head.appendChild(ic);
    head.appendChild(el('h2', '', '체크 끝'));
    head.appendChild(el('p', 'muted', ck.items.length + '개 가운데 패스 ' + pass.length + ' · 배울 단어 ' + learn.length));
    s.appendChild(head);
    var card = el('div', 'ck-card');
    [['pass', '패스 — 내일부터 안 나와요', pass, '배울 단어로 옮기기'], ['learn', '배울 단어', learn, '패스로 옮기기']].forEach(function (g) {
      card.appendChild(el('h3', '', g[1]));
      var row = el('div', 'chips');
      if (!g[2].length) row.appendChild(el('span', 'ck-none', '없어요'));
      g[2].forEach(function (c) {
        var b = el('button', 'chip-btn ck-chip ' + g[0], c.word); b.type = 'button'; b.setAttribute('lang', 'en');
        b.setAttribute('aria-label', c.word + ', ' + g[3]);
        b.addEventListener('click', function () {
          var x = ckMark(true)[c.word] || {};
          ckMark(true)[c.word] = { status: x.status === 'pass' ? 'learn' : 'pass', picked: x.picked === undefined ? null : x.picked, moved: true };
          saveMark(ck.r.date); ckSummary();
          var again = document.querySelector('#ck-sum .ck-chip[aria-label^="' + c.word.replace(/"/g, '') + ',"]'); if (again) again.focus({ preventScroll: true });
        });
        row.appendChild(b);
      });
      card.appendChild(row);
    });
    s.appendChild(card);
    s.appendChild(el('p', 'hint ck-hint', '잘못 눌렀으면 단어를 눌러 옮길 수 있어요.'));
  }
  function ckOpen() {
    rdStage('check');
    if (ckAllDone()) { ckSummary(); return; }
    var f = 0; for (var k = 0; k < ck.items.length; k++) if (!ckStatus(ck.items[k])) { f = k; break; }
    ckShow(f);
  }
  function rdDots() {
    var box = $('rd-dots'); box.textContent = '';
    rdSteps.forEach(function (st, i) { box.appendChild(el('i', i === rdIdx ? 'cur' : st.answered ? 'done' : '')); });
    box.setAttribute('aria-label', (rdIdx + 1) + ' / ' + rdSteps.length + '번째 문제');
  }
  function rdShow(i) {
    rdIdx = i;
    var q = $('rd-q'); q.textContent = '';
    q.appendChild(rdSteps[i].node);
    rdDots();
    var next = $('rd-next');
    next.hidden = !rdSteps[i].answered;
    var rest = rdSteps.some(function (st, k) { return k !== i && !st.answered; });
    next.textContent = rest || (tally && tally.reviewing && i < rdSteps.length - 1) ? '다음' : '결과 보기';
  }
  function rdAnswered(i) {
    rdSteps[i].answered = true;
    updateTally();
    if (rdIdx === i) { $('rd-next').hidden = false; rdShow(i); $('rd-next').focus({ preventScroll: true }); }
  }
  function rdNext() {
    var after = -1;
    for (var k = rdIdx + 1; k < rdSteps.length; k++) if (!rdSteps[k].answered) { after = k; break; }
    if (after === -1) for (var k2 = 0; k2 < rdSteps.length; k2++) if (!rdSteps[k2].answered) { after = k2; break; }
    if (after === -1) {
      if (rdIdx < rdSteps.length - 1 && tally && tally.reviewing) { rdShow(rdIdx + 1); return; }
      rdFinish(); return;
    }
    rdShow(after);
  }
  function rdFinish() {
    if (tally) tally.reviewing = false;
    $('rd-result').textContent = resultText(tally.entry) || '';
    rdStage('done');
    window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
  }
  function renderReadingDetail(key) {
    if (!R) return false;
    var r = findReading(key); if (!r) return false;
    hideWord();
    ck.r = r; ck.items = ckItems(r); ck.idx = 0;
    $('rd-date').textContent = dayLabel(parseYmd(r.date));
    $('rd-h').textContent = '아침 읽기';
    $('rd-sub').textContent = r.articles.length + '편, 약 ' + r.wordCount + '단어, 약 ' + readMinutes(r) + '분';
    var gg = $('rd-gloss'); gg.textContent = '';
    var gk = Object.keys(r.gloss);
    $('rd-words').hidden = !gk.length;
    $('rd-words').open = false;
    $('rd-words-sum').textContent = '오늘의 단어 ' + gk.length + '개';
    gk.forEach(function (k) {
      var g = r.gloss[k], c = el('div', 'gcard');
      var w = el('span', 'gw', k); w.setAttribute('lang', 'en'); if (g.isNew) w.appendChild(el('span', 'new-w', '새 단어')); c.appendChild(w);
      c.appendChild(el('span', 'gk', g.ko));
      if (g.parts) c.appendChild(el('span', 'gp', g.parts));
      if (g.note) c.appendChild(el('span', 'gn', g.note));
      gg.appendChild(c);
    });
    var mk = marksFor(r.date, false) || {}, mkq = mk.keyq || {}, mq = mk.quiz || {}, mr = mk.recall || {};
    function rec(section, id, data) { var m = marksFor(r.date, true); m[section][id] = data; saveMark(r.date); }
    tally = { entry: r, saved: !!mk.result, reviewing: false, k: 0, kd: 0, kN: r.articles.filter(function (a) { return a.keyQ; }).length, q: 0, qd: 0, qN: r.quiz.length, r: 0, rd: 0, rN: r.recall.length };
    rdSteps = [];
    function step(kind, build) {
      var idx = rdSteps.length, node = el('div', 'qitem');
      node.appendChild(el('p', 'qkind', kind));
      var st = { node: node, answered: false };
      rdSteps.push(st);
      build(node, function () { rdAnswered(idx); }, st);
    }

    var ab = $('rd-articles'); ab.textContent = '';
    r.articles.forEach(function (a) {
      var art = el('article', 'art'); art.setAttribute('data-a', a.id);
      art.appendChild(el('span', 'art-tag', a.tag));
      var ko = Array.isArray(a.ko) ? a.ko : [];
      var h = el('h2', '', a.title); h.setAttribute('lang', 'en'); art.appendChild(h);
      if (a.titleKo) { h.classList.add('has-ko'); art.appendChild(el('p', 'ko-t', a.titleKo)); }
      a.paragraphs.forEach(function (p, pi) {
        var pe = el('p'); pe.setAttribute('lang', 'en'); pe.appendChild(richText(p, r.gloss, true)); art.appendChild(pe);
        if (ko[pi]) { pe.classList.add('has-ko'); art.appendChild(el('p', 'ko-p', ko[pi])); }
      });
      if (a.source) art.appendChild(el('span', 'src', '출처: ' + a.source));
      ab.appendChild(art);
      if (a.keyQ) step('핵심 질문', function (node, done, st) {
        node.appendChild(el('h2', '', a.keyQ.question));
        var pk = mkq[a.id];
        if (pk && pk.status) { tally.kd += 1; if (pk.status === 'correct') tally.k += 1; st.answered = true; }
        node.appendChild(choiceBlock(a.keyQ.choices, a.keyQ.answer, a.keyQ.explain, function (status, c) {
          tally.kd += 1; if (status === 'correct') tally.k += 1;
          rec('keyq', a.id, { word: a.keyQ.hingesOn || '', status: status, picked: c });
          done();
        }, pk));
      });
    });

    r.quiz.forEach(function (q, i) {
      step('뜻 고르기', function (node, done, st) {
        node.appendChild(el('h2', '', '표시한 단어의 뜻은?'));
        var s2 = el('p', 'qsent'); s2.setAttribute('lang', 'en'); s2.appendChild(richText(q.sentence, r.gloss, false, q.word)); node.appendChild(s2);
        var qid = q.id || 'q' + (i + 1), pq = mq[qid];
        if (pq && pq.status) { tally.qd += 1; if (pq.status === 'correct') tally.q += 1; st.answered = true; }
        node.appendChild(choiceBlock(q.choices, q.answer, q.explain, function (status, c) {
          tally.qd += 1; if (status === 'correct') tally.q += 1;
          rec('quiz', qid, { word: q.word, status: status, picked: c });
          done();
        }, pq));
      });
    });

    r.recall.forEach(function (q, i) {
      var rid = q.id || 'r' + (i + 1), pr = mr[rid];
      step(q.type === 'pattern' ? '예문 따라 쓰기' : '떠올리기', function (node, done, st) {
        if (pr && pr.status) { tally.rd += 1; if (pr.status === 'correct') tally.r += 1; st.answered = true; }
        buildRecall(node, q, pr, function (res) {
          tally.rd += 1; if (res.status === 'correct') tally.r += 1;
          rec('recall', rid, res);
          done();
        });
      });
    });

    var ro = $('rd-roots'); ro.textContent = '';
    [['en', '영어 어근'], ['ko', '한자어']].forEach(function (p) {
      var x = r.roots && r.roots[p[0]]; if (!x) return;
      var c = el('div', 'root-card');
      c.appendChild(el('span', 'tagc', p[1] + (x.part && p[0] === 'en' ? ', ' + x.part : '')));
      var rf = el('span', 'rf', x.form); if (p[0] === 'en') rf.setAttribute('lang', 'en'); c.appendChild(rf);
      c.appendChild(el('span', 'rm', x.meaning));
      var ul = el('ul');
      (x.examples || []).forEach(function (ex) { var li = el('li'); li.appendChild(el('b', '', ex.word)); li.appendChild(el('span', '', ex.ko)); li.appendChild(el('em', '', ex.split)); ul.appendChild(li); });
      c.appendChild(ul);
      if (x.tip) c.appendChild(el('p', 'hint', x.tip));
      ro.appendChild(c);
    });

    markSavedWords();
    $('rd-lang').hidden = !r.articles.some(function (a) { return Array.isArray(a.ko) && a.ko.length; });
    applyLang();
    $('rd-go-quiz').hidden = !rdSteps.length;
    var allDone = rdSteps.length && rdSteps.every(function (st) { return st.answered; });
    if (allDone) { updateTally(); $('rd-result').textContent = resultText(r) || ''; rdStage('done'); }
    else if (ck.items.length && !mk.checkSkip && !ckAllDone() && !rdSteps.some(function (st) { return st.answered; })) ckOpen();
    else rdStage('read');
    return true;
  }
  if ($('rd-go-quiz')) {
    $('rd-go-quiz').addEventListener('click', function () {
      var first = 0; for (var k = 0; k < rdSteps.length; k++) if (!rdSteps[k].answered) { first = k; break; }
      rdStage('quiz'); rdShow(first);
      window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
    });
    $('rd-next').addEventListener('click', function () { rdNext(); window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); });
    $('rd-back-read').addEventListener('click', function () { rdStage('read'); window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); });
    $('rd-reread').addEventListener('click', function () { rdStage('read'); window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); });
    $('rd-review').addEventListener('click', function () { if (tally) tally.reviewing = true; rdStage('quiz'); rdShow(0); window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); });
    $('ck-next').addEventListener('click', function () { ckNext(); window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); });
    $('ck-read').addEventListener('click', function () { rdStage('read'); window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); });
    $('ck-skip').addEventListener('click', function () {
      if (ck.r && !ckAllDone()) { var m = marksFor(ck.r.date, true); m.checkSkip = true; saveMark(ck.r.date); }
      rdStage('read'); window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
    });
    $('rd-ck').addEventListener('click', function () { ckOpen(); window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); });
  }
  if (wordCard) {
    $('wc-close').addEventListener('click', hideWord);
    $('wc-save').addEventListener('click', saveUnknownWord);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hideWord(); });
    /* 단어 카드는 막지 않는 아래 카드(non-modal bottom sheet)라서, 카드 바깥을 누르면 닫히고
       다른 단어를 누르면 그 단어로 바로 바뀌어요. 카드를 아래로 쓸어내려도 닫혀요. */
    document.addEventListener('click', function (e) {
      if (!wordCard.classList.contains('show')) return;
      var t = e.target;
      // 알림의 '되돌리기'처럼 누르자마자 다시 그려진 단추는 문서에서 떨어져 있어서, 바깥 누름으로 치지 않아요.
      if (!t || !t.isConnected) return;
      if (t.closest && t.closest('.word-card, .w, .pw, .toast')) return;
      hideWord();
    });
    var wcY = null, wcX = 0;
    wordCard.addEventListener('touchstart', function (e) { if (e.touches.length === 1) { wcY = e.touches[0].clientY; wcX = e.touches[0].clientX; } }, { passive: true });
    wordCard.addEventListener('touchend', function (e) {
      if (wcY === null) return;
      var t = e.changedTouches[0], dy = t.clientY - wcY, dx = Math.abs(t.clientX - wcX); wcY = null;
      if (dy > 60 && dy > dx * 1.5) hideWord();
    }, { passive: true });
  }

  /* =========================================================
     연습 화면: 반복 테스트, 단어 조각, 주간 점검
     ========================================================= */
  var nk = function (s) { return String(s || '').toLowerCase().replace(/[^a-z]/g, ''); };
  var nw = function (s) { return String(s || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim(); };
  function shortDate(k) { var d = parseYmd(k); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function goTop() { window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); }
  function emptyMsg(box, text) { box.appendChild(el('p', 'empty', text)); }

  /* 배운 단어 조각: roots.json 과 날짜 파일의 roots 를 날짜별로 모아요(오래된 것 먼저). */
  function rootLists() {
    var out = { en: [], ko: [] };
    ['en', 'ko'].forEach(function (t) {
      var byDate = {};
      ((R && R.roots && R.roots[t]) || []).forEach(function (x) { if (x && x.form && x.date) byDate[x.date] = x; });
      readings.forEach(function (r) { var x = r.roots && r.roots[t]; if (x && x.form && !byDate[r.date]) byDate[r.date] = Object.assign({ date: r.date }, x); });
      out[t] = Object.keys(byDate).sort().map(function (k) { return byDate[k]; });
    });
    return out;
  }

  /* ---------- 반복 테스트 ---------- */
  var DMODES = {
    mc: ['영어 보고 뜻 고르기', '영어 단어를 보고 알맞은 뜻을 5개 중에서 골라요.'],
    parts: ['조각 맞춰 쓰기', '뜻을 보고 단어 조각을 하나씩 채워 써요. 배운 조각은 뜻을 숨겨요.'],
    write: ['뜻 보고 통째로 쓰기', '한국어 뜻만 보고 영어 철자를 처음부터 끝까지 써요.']
  };
  var VARIANTS = { con: ['com', 'co', 'col', 'cor'], sub: ['sus', 'suc', 'suf', 'sup'], mit: ['miss', 'mis'], plic: ['ply', 'pli', 'plex'], able: ['ible'], spect: ['spic'], ology: ['logy'], struct: ['stru'] };
  var drill = { range: '2', round: null };
  try { drill.range = localStorage.getItem('mb-drange') === '7' ? '7' : '2'; } catch (e) {}
  function learnedSet() {
    var s = {};
    rootLists().en.forEach(function (r) { var f = nk(r.form); if (!f) return; s[f] = 1; (VARIANTS[f] || []).forEach(function (v) { s[v] = 1; }); });
    return s;
  }
  function parsePieces(word, parts) {
    if (!parts) return null;
    var head = String(parts).split('→')[0];
    if (head.indexOf('+') === -1) return null;
    var ps = head.split('+').map(function (t) { return t.trim(); }).filter(Boolean).map(function (t) {
      var m = t.match(/^([A-Za-z][A-Za-z\- ]*?)\s*(?:\((.*)\))?\s*$/); return m ? { form: m[1].trim(), mean: (m[2] || '').trim() } : null;
    });
    if (!ps.length || ps.some(function (p) { return !p; })) return null;
    if (ps.map(function (p) { return nk(p.form); }).join('') !== nk(word)) return null;
    var L = learnedSet(); ps.forEach(function (p) { p.learned = !!L[nk(p.form)]; });
    return ps;
  }
  function drillDays() { return readings.slice(0, drill.range === '7' ? 7 : 2); }
  function drillPool() {
    var map = {};
    drillDays().forEach(function (r) {
      Object.keys(r.gloss || {}).forEach(function (l) {
        var g = r.gloss[l]; if (map[l] || !g || !g.ko) return;
        map[l] = { word: l, ko: g.ko, parts: g.parts || '', note: g.note || '', idiom: /\s/.test(l),
          alts: (g.choices || []).filter(function (c) { return c && c !== g.ko && c !== g.answer; }) };
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; });
  }
  function drillLog() {
    var tk = ymd(new Date());
    if (!store.drill || store.drill.date !== tk) store.drill = { date: tk, rounds: [] };
    return store.drill;
  }
  function makeChoices(it, pool) {
    var out = [it.ko];
    function add(c) { if (c && out.indexOf(c) === -1 && out.length < 5) out.push(c); }
    shuffle(it.alts || []).forEach(add);
    shuffle(pool.filter(function (p) { return p.word !== it.word; }).map(function (p) { return p.ko; })).forEach(add);
    shuffle(((R && R.wordbook) || []).map(function (w) { return w.ko; })).forEach(add);
    return shuffle(out);
  }
  function renderDrill() {
    var box = $('dr-box'); if (!box) return;
    if (drill.round && !drill.round.over) { renderDrillQ(); return; }
    drill.round = null;
    box.textContent = '';
    if (!R) { emptyMsg(box, '읽기 자료를 불러오는 중이에요…'); return; }
    var seg = el('div', 'seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', '단어 범위');
    [['2', '오늘 + 어제'], ['7', '최근 1주']].forEach(function (o) {
      var b = el('button', '', o[1]); b.type = 'button'; b.setAttribute('aria-pressed', drill.range === o[0] ? 'true' : 'false');
      b.addEventListener('click', function () { drill.range = o[0]; try { localStorage.setItem('mb-drange', o[0]); } catch (e) {} renderDrill(); });
      seg.appendChild(b);
    });
    box.appendChild(seg);
    var pool = drillPool(), log = drillLog(), rounds = log.rounds || [];
    var info = '단어 ' + pool.length + '개, 읽기 ' + drillDays().map(function (r) { return shortDate(r.date); }).join(', ');
    if (rounds.length) info += '. 오늘 ' + rounds.length + '번 했어요(평균 ' + Math.round(rounds.reduce(function (a, r) { return a + r.c / r.n; }, 0) / rounds.length * 100) + '%)';
    box.appendChild(el('p', 'muted center dr-info', info));
    if (pool.length < 3) { emptyMsg(box, '단어가 아직 부족해요. 글이 더 올라오면 다시 열어 주세요.'); return; }
    var list = el('div', 'choice-list dr-modes');
    Object.keys(DMODES).forEach(function (k) {
      var b = el('button'); b.type = 'button';
      b.appendChild(el('b', '', DMODES[k][0])); b.appendChild(el('span', '', DMODES[k][1]));
      b.addEventListener('click', function () { startRound(k, null); });
      list.appendChild(b);
    });
    box.appendChild(list);
    if (rounds.length) {
      box.appendChild(el('h2', 'sec-h', '오늘 기록'));
      var ul = el('ul', 'dr-log');
      rounds.slice(-8).reverse().forEach(function (r) { ul.appendChild(el('li', '', DMODES[r.mode][0] + (r.retry ? ', 틀린 것 다시' : '') + ': ' + r.c + ' / ' + r.n)); });
      box.appendChild(ul);
    }
  }
  function startRound(mode, items) {
    var pool = drillPool();
    var list = items ? items.slice() : shuffle(pool).slice(0, 10);
    drill.round = { mode: mode, retry: !!items, i: 0, res: [], over: false,
      qs: shuffle(list).map(function (it) { return { it: it, choices: mode === 'mc' ? makeChoices(it, pool) : null, pieces: mode === 'parts' ? parsePieces(it.word, it.parts) : null }; }) };
    renderDrillQ(); goTop();
  }
  function renderDrillQ() {
    var box = $('dr-box'), rd = drill.round;
    if (rd.i >= rd.qs.length) { renderDrillEnd(); return; }
    var q = rd.qs[rd.i], it = q.it;
    box.textContent = '';
    var top = el('div', 'dr-top'); top.appendChild(el('span', '', DMODES[rd.mode][0] + (rd.retry ? ', 틀린 것 다시' : ''))); top.appendChild(el('span', '', (rd.i + 1) + ' / ' + rd.qs.length));
    box.appendChild(top);
    var bar = el('div', 'q-bar'), bi = el('i'); bi.style.width = (100 * rd.i / rd.qs.length) + '%'; bar.appendChild(bi); box.appendChild(bar);
    var node = el('div', 'qitem dr-q'); box.appendChild(node);
    var res = el('div', 'dr-res');
    if (rd.mode === 'mc') {
      var w = el('p', 'dr-word', it.word); w.setAttribute('lang', 'en'); node.appendChild(w);
      if (it.idiom) node.appendChild(el('p', 'hint', '관용어구'));
      var opts = el('div', 'opts'), btns = [];
      q.choices.forEach(function (c) { var b = el('button', '', c); b.type = 'button'; opts.appendChild(b); btns.push(b); });
      var idk = el('button', 'idk', '모르겠어요'); idk.type = 'button'; opts.appendChild(idk);
      function pick(c, b) {
        btns.concat([idk]).forEach(function (x) { x.disabled = true; if (x.textContent === it.ko && x !== idk) x.classList.add('right'); });
        var st = c === null ? 'unknown' : c === it.ko ? 'correct' : 'wrong';
        if (st === 'wrong') b.classList.add('wrong'); if (st === 'unknown') idk.classList.add('picked');
        finishQ(st, c, false, res);
      }
      btns.forEach(function (b) { b.addEventListener('click', function () { pick(b.textContent, b); }); });
      idk.addEventListener('click', function () { pick(null, idk); });
      node.appendChild(opts);
    } else {
      node.appendChild(el('p', 'dr-ko', it.ko));
      if (it.idiom) node.appendChild(el('p', 'hint', '관용어구' + (rd.mode === 'write' || !q.pieces ? ', 단어 사이는 띄어 쓰세요' : ', 칸마다 단어 하나씩')));
      var ins = [];
      var form = el('form', 'dr-form');
      if (rd.mode === 'parts' && q.pieces) {
        var pcs = el('div', 'pieces');
        q.pieces.forEach(function (p, i) {
          if (i) pcs.appendChild(el('span', 'plus', '+'));
          var pc = el('div', 'pc');
          var inp = el('input', 'field'); inp.type = 'text'; inp.autocomplete = 'off'; inp.autocapitalize = 'off'; inp.spellcheck = false; inp.setAttribute('lang', 'en');
          inp.setAttribute('aria-label', (i + 1) + '번째 조각'); inp.style.width = 'calc(' + Math.max(3, p.form.length + 1) + 'ch + 28px)';
          pc.appendChild(inp); pc.appendChild(el('small', p.learned ? 'lr' : '', p.learned ? '배운 조각' : (p.mean || ' ')));
          pcs.appendChild(pc); ins.push(inp);
        });
        form.appendChild(pcs);
      } else {
        if (rd.mode === 'parts') node.appendChild(el('p', 'hint', '조각으로 나누기 어려운 표현이에요. 통째로 써 보세요.'));
        var one = el('input', 'field dr-one'); one.type = 'text'; one.autocomplete = 'off'; one.autocapitalize = 'off'; one.spellcheck = false; one.setAttribute('lang', 'en'); one.setAttribute('aria-label', '영어로 쓰기'); one.placeholder = '영어로 쓰기';
        form.appendChild(one); ins.push(one);
      }
      var acts = el('div', 'dr-acts');
      var go = el('button', 'btn primary', '확인'); go.type = 'submit';
      var idk2 = el('button', 'text-btn', '모르겠어요'); idk2.type = 'button';
      acts.appendChild(go); acts.appendChild(idk2);
      var hinted = false, hintP = el('p', 'hint');
      if (rd.mode === 'write') {
        var hb = el('button', 'text-btn', '힌트'); hb.type = 'button';
        hb.addEventListener('click', function () { hinted = true; hb.disabled = true; var ww = it.word; hintP.textContent = ww[0] + '(으)로 시작, ' + ww.replace(/\s/g, '').length + '글자' + (/\s/.test(ww) ? ', ' + ww.split(/\s+/).length + '단어' : ''); });
        acts.appendChild(hb);
      }
      form.appendChild(acts); node.appendChild(form); node.appendChild(hintP);
      function check(isIdk) {
        if (go.disabled) return;
        var ok = false, typed = '';
        if (rd.mode === 'parts' && q.pieces) {
          if (!isIdk && ins.every(function (x) { return !x.value.trim(); })) { ins[0].focus(); return; }
          typed = ins.map(function (x) { return x.value.trim(); }).join(' + ');
          var all = true;
          ins.forEach(function (x, i) { var r2 = nk(x.value) === nk(q.pieces[i].form); all = all && r2; x.classList.add(r2 ? 'r' : 'x'); if (!r2) x.value = q.pieces[i].form; x.disabled = true; });
          ok = all && !isIdk;
        } else {
          typed = ins[0].value.trim(); if (!isIdk && !typed) { ins[0].focus(); return; }
          ok = !isIdk && nw(typed) === nw(it.word); ins[0].disabled = true;
        }
        go.disabled = true; idk2.disabled = true;
        finishQ(ok ? 'correct' : (isIdk ? 'unknown' : 'wrong'), typed, hinted, res);
      }
      form.addEventListener('submit', function (e) { e.preventDefault(); check(false); });
      idk2.addEventListener('click', function () { check(true); });
      setTimeout(function () { if (ins[0]) ins[0].focus({ preventScroll: true }); }, 50);
    }
    node.appendChild(res);
  }
  function finishQ(status, typed, hinted, res) {
    var rd = drill.round, q = rd.qs[rd.i], it = q.it, ok = status === 'correct';
    rd.res.push({ word: it.word, status: status, typed: typed || null, hint: !!hinted });
    res.textContent = '';
    var f = el('div', 'fb ' + (ok ? 'ok' : 'no'));
    f.appendChild(el('b', '', ok ? '맞았어요' : (status === 'unknown' ? '이렇게 기억해요' : '아쉬워요')));
    var line = el('p', 'dr-ans'); var lw = el('span', 'w2', it.word); lw.setAttribute('lang', 'en'); line.appendChild(lw); line.appendChild(document.createTextNode(' ' + it.ko)); f.appendChild(line);
    if (it.parts) f.appendChild(el('p', 'hint', it.parts));
    if (!ok && it.note) f.appendChild(el('p', 'hint', it.note));
    res.appendChild(f);
    var nx = el('button', 'btn primary lg', rd.i + 1 < rd.qs.length ? '다음' : '결과 보기'); nx.type = 'button';
    var cur = rd.i;
    function next() { if (drill.round !== rd || rd.i !== cur) return; rd.i += 1; renderDrillQ(); goTop(); }
    nx.addEventListener('click', next);
    var wrap = el('div', 'center-actions tight'); wrap.appendChild(nx); res.appendChild(wrap);
    nx.focus({ preventScroll: true });
  }
  function renderDrillEnd() {
    var rd = drill.round, box = $('dr-box');
    var c = rd.res.filter(function (r) { return r.status === 'correct'; }).length, n = rd.res.length;
    var wrong = rd.qs.filter(function (q, i) { return rd.res[i].status !== 'correct'; }).map(function (q) { return q.it; });
    if (!rd.over) {
      rd.over = true;
      var log = drillLog(); log.rounds.push({ mode: rd.mode, range: drill.range, retry: rd.retry, n: n, c: c, at: new Date().toISOString() });
      saveStore();
    }
    box.textContent = '';
    var head = el('div', 'done-head');
    head.appendChild(el('p', 'kicker', DMODES[rd.mode][0] + (rd.retry ? ', 틀린 것 다시' : '')));
    var sc = el('h2', 'dr-sum', c + ' / ' + n); head.appendChild(sc);
    head.appendChild(el('p', 'muted', Math.round(100 * c / n) + '%' + (c === n ? ', 모두 맞혔어요' : '')));
    box.appendChild(head);
    if (wrong.length) {
      box.appendChild(el('h2', 'sec-h', '틀리거나 모른 단어 ' + wrong.length + '개'));
      var ul = el('ul', 'wlist');
      wrong.forEach(function (w) {
        var li = el('li'); var ww = el('span', 'ww', w.word); ww.setAttribute('lang', 'en'); li.appendChild(ww);
        var k = el('span', 'wk', w.ko); if (w.parts) k.appendChild(el('small', '', w.parts)); li.appendChild(k); li.appendChild(el('span'));
        ul.appendChild(li);
      });
      box.appendChild(ul);
    }
    var acts = el('div', 'center-actions');
    if (wrong.length) { var a1 = el('button', 'btn primary lg', '틀린 것만 다시'); a1.type = 'button'; a1.addEventListener('click', function () { startRound(rd.mode, wrong); }); acts.appendChild(a1); }
    var a2 = el('button', wrong.length ? 'text-btn' : 'btn primary lg', '새로 섞어서 다시'); a2.type = 'button'; a2.addEventListener('click', function () { startRound(rd.mode, null); }); acts.appendChild(a2);
    var a3 = el('button', 'text-btn', '다른 유형 고르기'); a3.type = 'button'; a3.addEventListener('click', function () { drill.round = null; renderDrill(); goTop(); }); acts.appendChild(a3);
    box.appendChild(acts);
  }

  /* ---------- 단어 조각 ---------- */
  var rtTrack = 'en';
  var RSTAT = { correct: '맞힘', wrong: '틀림', unknown: '모름', unsure: '헷갈림' };
  function rootMarks(date, track, create) {
    var m = marksFor(date, create); if (!m) return {};
    if (!m.roots || typeof m.roots !== 'object') { if (!create) return {}; m.roots = {}; }
    if (!m.roots[track]) { if (!create) return {}; m.roots[track] = {}; }
    return m.roots[track];
  }
  function splitNode(split, form) {
    var key = String(form || '').replace(/-/g, '').toLowerCase(), span = el('span', 'rsplit');
    String(split || '').split('+').forEach(function (p, i) {
      if (i) span.appendChild(document.createTextNode(' + '));
      var t = p.trim(), head = t.replace(/\(.*\)$/, '').replace(/-/g, '').trim().toLowerCase();
      span.appendChild(key && head === key ? el('b', '', t) : document.createTextNode(t));
    });
    return span;
  }
  function rootCardFull(x, label) {
    var c = el('div', 'root-card big');
    c.appendChild(el('span', 'tagc', label + (x.part && rtTrack === 'en' ? ', ' + x.part : '') + (x.date ? ', ' + shortDate(x.date) : '')));
    var rf = el('span', 'rf', x.form); if (rtTrack === 'en') rf.setAttribute('lang', 'en'); c.appendChild(rf);
    c.appendChild(el('span', 'rm', x.meaning || ''));
    if (x.origin) c.appendChild(el('p', 'hint', x.origin));
    var ul = el('ul');
    (x.examples || []).forEach(function (ex) {
      var li = el('li'); li.appendChild(el('b', '', ex.word)); li.appendChild(el('span', '', ex.ko));
      var em = el('em'); em.appendChild(splitNode(ex.split, x.form)); li.appendChild(em);
      if (ex.sentence) { var s = el('em', 'ex-s', ex.sentence); if (rtTrack === 'en') s.setAttribute('lang', 'en'); li.appendChild(s); }
      ul.appendChild(li);
    });
    c.appendChild(ul);
    if (x.tip) c.appendChild(el('p', 'hint', x.tip));
    return c;
  }
  function promptNode(text) {
    var h = el('h2'), parts = String(text || '').split(/'([^']+)'/);
    parts.forEach(function (p, i) { h.appendChild(i % 2 ? el('b', 'qmark', "'" + p + "'") : document.createTextNode(p)); });
    return h;
  }
  function renderRoots() {
    var box = $('rt-box'); if (!box) return;
    document.querySelectorAll('[data-track]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-track') === rtTrack ? 'true' : 'false'); });
    box.textContent = '';
    if (!R) { emptyMsg(box, '읽기 자료를 불러오는 중이에요…'); return; }
    var list = rootLists()[rtTrack], today = list[list.length - 1];
    var label = rtTrack === 'en' ? '오늘의 영어 조각' : '오늘의 한자어';
    if (today) box.appendChild(rootCardFull(today, label)); else emptyMsg(box, '오늘의 조각을 기다리는 중이에요. 아침 7시 반쯤 올라와요.');

    var qday = readings.filter(function (r) { return r.rootQuiz && r.rootQuiz[rtTrack] && r.rootQuiz[rtTrack].length; })[0];
    box.appendChild(el('h2', 'sec-h', rtTrack === 'en' ? '퀴즈: 단어 보고 뜻 맞히기' : '퀴즈: 뜻 맞히기와 같은 뜻 글자 찾기'));
    if (!qday) emptyMsg(box, '퀴즈를 기다리는 중이에요.');
    else {
      var qs = qday.rootQuiz[rtTrack], marks = rootMarks(qday.date, rtTrack, false);
      var score = el('p', 'muted center'); box.appendChild(score);
      var updScore = function () {
        var mk = rootMarks(qday.date, rtTrack, false);
        var done = qs.filter(function (q) { return mk[q.id]; }).length, right = qs.filter(function (q) { return mk[q.id] && mk[q.id].status === 'correct'; }).length;
        score.textContent = shortDate(qday.date) + ' 퀴즈, ' + done + ' / ' + qs.length + ' 풀었어요' + (done ? ', ' + right + '개 맞힘' : '');
      };
      updScore();
      var ql = el('div', 'qlist');
      qs.forEach(function (q, i) {
        var node = el('div', 'qitem');
        node.appendChild(el('p', 'qkind', (i + 1) + ' / ' + qs.length + (q.isReview ? ', 다시 보기' : '')));
        if (q.type === 'pick') node.appendChild(promptNode(q.word));
        else { var w = el('p', 'dr-word sm', q.word); if (rtTrack === 'en') w.setAttribute('lang', 'en'); node.appendChild(w); }
        if (q.hint) node.appendChild(el('p', 'hint', '힌트: ' + q.hint));
        var ex = (q.split ? q.split + ' → ' : '') + (q.explain || q.answer) + (q.rootForm ? ' (조각 ' + q.rootForm + ')' : '');
        var saved = marks[q.id];
        var disp = saved ? { picked: saved.picked, status: saved.picked === q.answer ? 'correct' : (saved.picked ? 'wrong' : 'unknown') } : null;
        var toggle = el('button', 'text-btn small', ''); toggle.type = 'button';
        var setToggle = function () {
          var st = (rootMarks(qday.date, rtTrack, false)[q.id] || {}).status;
          toggle.hidden = !st;
          toggle.textContent = st === 'correct' ? '맞혔지만 헷갈려요, 복습에 넣기' : '이제 알아요, 복습에서 빼기';
        };
        node.appendChild(choiceBlock(q.choices || [], q.answer, ' ' + ex, function (status, c) {
          var mk = rootMarks(qday.date, rtTrack, true); mk[q.id] = { status: status, picked: c, at: new Date().toISOString() };
          saveMark(qday.date); setToggle(); updScore(); renderRootReview();
        }, disp));
        toggle.addEventListener('click', function () {
          var mk = rootMarks(qday.date, rtTrack, true), cur = mk[q.id]; if (!cur) return;
          cur.status = cur.status === 'correct' ? 'unsure' : 'correct'; cur.at = new Date().toISOString();
          saveMark(qday.date); setToggle(); updScore(); renderRootReview();
          toast(cur.status === 'unsure' ? '복습에 넣었어요.' : '복습에서 뺐어요.');
        });
        node.appendChild(toggle); setToggle();
        ql.appendChild(node);
      });
      box.appendChild(ql);
    }

    box.appendChild(el('h2', 'sec-h', '복습할 단어'));
    var rv = el('div', 'rt-review'); box.appendChild(rv);
    renderRootReview();

    var past = list.slice(0, -1).reverse();
    box.appendChild(el('h2', 'sec-h', '지금까지 배운 조각 ' + past.length + '개'));
    if (!past.length) emptyMsg(box, '아직 이전에 배운 조각이 없어요.');
    var pl = el('div', 'past-list');
    past.forEach(function (x) {
      var d = el('details', 'past');
      var sm = el('summary'); var f = el('b', '', x.form); if (rtTrack === 'en') f.setAttribute('lang', 'en'); sm.appendChild(f); sm.appendChild(el('span', '', x.meaning || '')); sm.appendChild(el('small', '', shortDate(x.date)));
      d.appendChild(sm);
      var ul = el('ul');
      (x.examples || []).forEach(function (ex) { var li = el('li'); li.appendChild(el('b', '', ex.word)); li.appendChild(el('span', '', ex.ko)); var em = el('em'); em.appendChild(splitNode(ex.split, x.form)); li.appendChild(em); ul.appendChild(li); });
      d.appendChild(ul);
      if (x.tip) d.appendChild(el('p', 'hint', x.tip));
      pl.appendChild(d);
    });
    box.appendChild(pl);
  }
  function renderRootReview() {
    var rv = document.querySelector('#rt-box .rt-review'); if (!rv) return;
    rv.textContent = '';
    var seen = {}, rows = [];
    readings.forEach(function (r) {
      var qs = (r.rootQuiz && r.rootQuiz[rtTrack]) || [], mk = rootMarks(r.date, rtTrack, false);
      qs.forEach(function (q) {
        var m = mk[q.id]; if (!m || ['wrong', 'unknown', 'unsure'].indexOf(m.status) === -1) return;
        var k = String(q.word).toLowerCase(); if (seen[k]) return; seen[k] = 1; rows.push({ q: q, st: m.status });
      });
    });
    if (!rows.length) { rv.appendChild(el('p', 'empty', '틀리거나 모른 단어가 여기에 모이고, 다음 날 퀴즈에 다시 나와요.')); return; }
    var ul = el('ul', 'wlist');
    rows.forEach(function (x) {
      var li = el('li');
      li.appendChild(el('span', 'ww', x.q.type === 'pick' ? x.q.answer : x.q.word));
      li.appendChild(el('span', 'wk', (x.q.split ? x.q.split + ' → ' : '') + (x.q.explain || x.q.answer)));
      li.appendChild(el('span', 'spill ' + (x.st === 'unsure' ? 'shaky' : ''), RSTAT[x.st]));
      ul.appendChild(li);
    });
    rv.appendChild(ul);
  }
  document.querySelectorAll('[data-track]').forEach(function (b) {
    b.addEventListener('click', function () { rtTrack = b.getAttribute('data-track'); renderRoots(); });
  });

  /* ---------- 주간 점검 ---------- */
  var SEC = { recall: '떠올리기', recog: '뜻 고르기', reading: '읽기', writing: '쓰기', level: '단어 수준' };
  function latestTest() {
    var r = readings.filter(function (x) { return x.test && x.test.items && x.test.items.length; })[0];
    return r ? { date: r.date, T: r.test } : null;
  }
  function secOf(q) { return q.section || (q.type === 'mc' ? 'recog' : (q.type === 'write' || q.type === 'pattern') ? 'writing' : 'recall'); }
  function testSummary(T, items) {
    var by = {};
    T.items.forEach(function (q) { var s = secOf(q); by[s] = by[s] || { c: 0, n: 0 }; by[s].n += 1; if (items[q.id] && items[q.id].status === 'correct') by[s].c += 1; });
    var all = T.items.length, c = T.items.filter(function (q) { return items[q.id] && items[q.id].status === 'correct'; }).length, done = T.items.filter(function (q) { return items[q.id]; }).length;
    return { by: by, all: all, c: c, done: done, pct: all ? Math.round(100 * c / all) : 0 };
  }
  function testDone(L) { var m = L && marksFor(L.date, false); return !!(m && m.test && m.test.summary && m.test.summary.done === L.T.items.length); }
  function sentenceWithWord(s, word) {
    var p = el('p', 'qsent'); p.setAttribute('lang', 'en');
    if (/\{\{/.test(s)) { p.appendChild(richText(s, {}, false, word)); return p; }
    var w = String(word || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), m = w ? new RegExp('\\b(' + w + ')\\b', 'i').exec(s) : null;
    if (!m) { p.textContent = s; return p; }
    p.appendChild(document.createTextNode(s.slice(0, m.index))); p.appendChild(el('mark', '', m[1])); p.appendChild(document.createTextNode(s.slice(m.index + m[1].length)));
    return p;
  }
  function renderTest() {
    var box = $('ts-box'); if (!box) return;
    box.textContent = ''; $('ts-score').textContent = ''; $('ts-date').textContent = '';
    if (!R) { emptyMsg(box, '읽기 자료를 불러오는 중이에요…'); return; }
    var L = latestTest();
    if (!L) { emptyMsg(box, '아직 점검이 없어요. 일요일 아침에 올라와요.'); return; }
    var T = L.T;
    $('ts-date').textContent = dayLabel(parseYmd(L.date));
    var mk0 = marksFor(L.date, false), saved = (mk0 && mk0.test && mk0.test.items) || {};
    function upd() {
      var m = marksFor(L.date, false), items = (m && m.test && m.test.items) || {}, s = testSummary(T, items);
      $('ts-score').textContent = s.done + ' / ' + s.all + ' 풀었어요, ' + s.c + '개 맞힘(' + s.pct + '%)' +
        (s.done === s.all ? '. ' + Object.keys(s.by).map(function (k) { return (SEC[k] || k) + ' ' + s.by[k].c + '/' + s.by[k].n; }).join(', ') : '');
    }
    function save(q, rec) {
      var m = marksFor(L.date, true);
      if (!m.test || typeof m.test !== 'object') m.test = {};
      if (!m.test.items || typeof m.test.items !== 'object') m.test.items = {};
      m.test.items[q.id] = Object.assign({ section: secOf(q), type: q.type, at: new Date().toISOString() }, rec);
      m.test.summary = testSummary(T, m.test.items);
      saveMark(L.date); upd(); renderGlance();
    }
    if (T.passage && T.passage.paragraphs && T.passage.paragraphs.length) {
      var ps = el('div', 'passage');
      ps.appendChild(el('p', 'qkind', '읽기 지문'));
      T.passage.paragraphs.forEach(function (t) { var p = el('p', '', String(t).replace(/\{\{([^|}]+)\|[^}]+\}\}/g, '$1')); p.setAttribute('lang', 'en'); ps.appendChild(p); });
      box.appendChild(ps);
    }
    var last = '', ql = el('div', 'qlist');
    T.items.forEach(function (q) {
      var sec = secOf(q);
      if (sec !== last) { last = sec; ql.appendChild(el('h2', 'sec-h', SEC[sec] || sec)); }
      var node = el('div', 'qitem');
      if (q.type === 'mc') {
        if (q.sentence) node.appendChild(sentenceWithWord(q.sentence, q.word));
        if (q.question) node.appendChild(el('h2', '', q.question));
        node.appendChild(choiceBlock(q.choices || [], q.answer, q.explain ? ' ' + q.explain : '', function (status, c) { save(q, { word: q.word, picked: c, status: status }); }, saved[q.id]));
      } else {
        buildRecall(node, q, saved[q.id], function (res) { save(q, res); });
      }
      ql.appendChild(node);
    });
    box.appendChild(ql);
    upd();
  }
  viewHooks.reading = function () { if (R) renderReadingList(); };
  viewHooks.drill = renderDrill;
  viewHooks.roots = renderRoots;
  viewHooks.test = renderTest;
  viewHooks.book = renderBook;

  /* ---------- 구글 로그인: 내 메뉴(누구인지·로그아웃)와 계정 관리(주인만) ---------- */
  var MENU_LABEL = [['plan', '학습 플랜'], ['diary', '다이어리'], ['calendar', '캘린더·시간표'], ['reading', '아침 읽기·연습'], ['files', '자료실'], ['slides', '발표']];
  var LEVEL_LABEL = [['public', '공개만 보기', '공개한 파일·발표만 봐요'], ['all', '비공개까지 보기', '나만 보기 파일·발표도 열고 내려받아요'], ['upload', '올리기까지', '보기에 더해 파일·발표를 올릴 수 있어요. 지우기·공개 바꾸기는 주인만']];
  var acList = [];
  function markPending(n) {
    var link = $('accounts-link'), mb = $('me-btn');
    if (link) link.textContent = '계정 관리' + (n ? ' · 가입 신청 ' + n : '');
    if (mb) mb.classList.toggle('has-badge', !!n);
  }
  function pendingCount() { return acList.filter(function (a) { return a.status === 'pending'; }).length; }
  function renderAccounts() {
    var box = $('ac-list'); if (!box) return;
    box.textContent = ''; emptyMsg(box, '불러오는 중…');
    drive('accounts').then(function (j) { acList = j.accounts || []; drawAccounts(); })
      .catch(function (e) { box.textContent = ''; emptyMsg(box, '불러오지 못했어요: ' + e.message); });
  }
  // 드라이브 코드가 예전 것이면 계정 목록에 level 이 없어요(권한 단계·학교 기능이 저장되지 않아요)
  function oldDriveCode(list) { return (list || []).length && (list || []).every(function (x) { return !('level' in x); }); }
  var OLD_CODE_MSG = '드라이브 코드가 아직 예전 버전이라 저장되지 않았어요. Apps Script에서 붙여 넣은 뒤 저장하고, 배포 관리 → 연필 → 새 버전으로 배포해 주세요.';
  function acSave(a, patch, msg) {
    drive('accountSave', Object.assign({ email: a.email }, patch)).then(function (j) {
      acList = j.accounts || acList; drawAccounts();
      if (patch.level && oldDriveCode(acList)) { toast(OLD_CODE_MSG, 7000); return; }
      if (msg) toast(msg);
    }).catch(function (e) { toast('저장하지 못했어요: ' + e.message, 4000); renderAccounts(); });
  }
  function drawAccounts() {
    var box = $('ac-list'); if (!box) return;
    box.textContent = '';
    markPending(pendingCount());
    if (!acList.length) { emptyMsg(box, '아직 가입 신청이 없어요. 친구에게 사이트 주소를 알려 주고 구글 계정으로 로그인해 보라고 하세요.'); return; }
    if (oldDriveCode(acList)) box.appendChild(el('p', 'ac-warn', '드라이브 코드가 예전 버전이에요. 자료실·발표 권한 단계와 학교 시간표는 새 코드를 새 버전으로 배포해야 저장돼요.'));
    acList.forEach(function (a) { box.appendChild(acCard(a)); });
  }
  function acCard(a) {
    var card = el('div', 'ac-card ' + a.status);
    var head = el('div', 'ac-head');
    var name = el('input', 'field ac-name'); name.type = 'text'; name.value = a.name; name.maxLength = 30;
    name.setAttribute('aria-label', a.email + ' 이름');
    name.addEventListener('change', function () { var v = name.value.trim(); if (v && v !== a.name) acSave(a, { name: v }, '이름을 바꿨어요'); });
    head.appendChild(name);
    head.appendChild(el('span', 'ac-badge', a.status === 'pending' ? '가입 신청' : a.status === 'blocked' ? '막음' : '허락함'));
    card.appendChild(head);
    card.appendChild(el('p', 'ac-mail', a.email + (a.last ? ' · 마지막 로그인 ' + whenText(a.last) : '')));
    card.appendChild(el('p', 'ac-h', '보이는 메뉴 (홈의 메모는 늘 보여요)'));
    var chips = el('div', 'chips ac-menus');
    MENU_LABEL.forEach(function (m) {
      var b = el('button', 'chip-btn', m[1]); b.type = 'button';
      b.setAttribute('aria-pressed', a.menus.indexOf(m[0]) !== -1 ? 'true' : 'false');
      b.addEventListener('click', function () {
        var on = a.menus.indexOf(m[0]) !== -1;
        a.menus = on ? a.menus.filter(function (x) { return x !== m[0]; }) : a.menus.concat(m[0]);
        b.setAttribute('aria-pressed', on ? 'false' : 'true');
        acSave(a, { menus: a.menus }, (on ? '“' + m[1] + '”을 숨겼어요' : '“' + m[1] + '”을 보이게 했어요'));
      });
      chips.appendChild(b);
    });
    card.appendChild(chips);
    if (a.menus.indexOf('files') !== -1 || a.menus.indexOf('slides') !== -1) {
      var lv = LEVEL_LABEL.some(function (x) { return x[0] === a.level; }) ? a.level : 'public';
      card.appendChild(el('p', 'ac-h', '자료실·발표 권한'));
      var seg = el('div', 'chips ac-level'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', a.name + ' 자료실·발표 권한');
      LEVEL_LABEL.forEach(function (x) {
        var b = el('button', 'chip-btn', x[1]); b.type = 'button'; b.title = x[2];
        b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', x[0] === lv ? 'true' : 'false'); b.setAttribute('aria-pressed', x[0] === lv ? 'true' : 'false');
        b.addEventListener('click', function () { if (x[0] === lv) return; a.level = x[0]; acSave(a, { level: x[0] }, '자료실·발표 권한: ' + x[1]); });
        seg.appendChild(b);
      });
      card.appendChild(seg);
      card.appendChild(el('p', 'ac-note', (LEVEL_LABEL.filter(function (x) { return x[0] === lv; })[0] || LEVEL_LABEL[0])[2]));
    }
    var acts = el('div', 'ac-acts');
    function act(label, cls, fn) { var b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', fn); acts.appendChild(b); }
    if (a.status !== 'ok') act(a.status === 'pending' ? '허락하기' : '다시 허락하기', 'btn primary', function () { acSave(a, { status: 'ok' }, a.name + '님을 허락했어요'); });
    if (a.status !== 'blocked') act(a.status === 'pending' ? '거절하기' : '막기', 'btn outline', function () { acSave(a, { status: 'blocked' }, a.name + '님을 막았어요'); });
    act('지우기', 'text-btn danger', function () {
      askChoice('계정 지우기', '"' + a.name + '" 계정을 지울까요?', [{ label: '지우기', sub: '이 계정의 메모·일정도 드라이브 휴지통으로 옮겨요. 다시 로그인하면 새 가입 신청이 돼요', danger: true, run: function () {
        drive('accountDelete', { email: a.email }).then(function (j) { acList = j.accounts || []; drawAccounts(); toast('지웠어요'); })
          .catch(function (e) { toast('지우지 못했어요: ' + e.message, 4000); });
      } }]);
    });
    card.appendChild(acts);
    return card;
  }

  /* =========================================================
     공지 · 다이어리 · 학습 플랜 · 자동 새로고침
     ========================================================= */
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  function ymdLabel(k) { var d = parseYmd(k); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + DOW[d.getDay()] + ')'; }
  function curView() { return document.body.getAttribute('data-view'); }

  /* ---------- 공지: 주인이 쓰고, 들어온 사람 모두가 봐요 (드라이브의 shared.json) ---------- */
  var shared = null;
  try { shared = JSON.parse(localStorage.getItem('mybase-shared') || 'null'); } catch (e) { shared = null; }
  function noticeList() {
    var list = shared && Array.isArray(shared.notices) ? shared.notices.slice() : [];
    return list.sort(function (a, b) { return (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || (b.at || 0) - (a.at || 0); });
  }
  function setShared(next) {
    shared = next || {};
    try { localStorage.setItem('mybase-shared', JSON.stringify(shared)); } catch (e) {}
    renderNoticeCard();
    if (curView() === 'notices') renderNotices();
  }
  function loadShared() {
    if (!driveOn || page !== 'app') return;
    drive('shared').then(function (j) { setShared(j.shared || {}); }).catch(function () {});
  }
  function renderNoticeCard() {
    var card = $('home-notice'), a = $('hn-link'); if (!card || !a) return;
    var list = noticeList(), seen = store.noticeSeen || 0;
    if (!list.length) { card.hidden = true; return; }
    var unread = list.filter(function (n) { return (n.at || 0) > seen; });
    var n = unread[0] || list[0];
    a.textContent = '';
    a.appendChild(el('span', 'hn-tag', unread.length ? '새 공지' : '공지'));
    a.appendChild(el('b', 'hn-title', n.title));
    if (unread.length > 1) a.appendChild(el('span', 'hn-more', '외 ' + (unread.length - 1) + '개'));
    card.classList.toggle('unread', !!unread.length);
    card.hidden = false;
  }
  function saveShared(next, msg) {
    return drive('sharedSave', { shared: next }).then(function () { setShared(next); if (msg) toast(msg); })
      .catch(function (e) { toast('공지를 저장하지 못했어요: ' + e.message, 4500); });
  }
  function renderNotices() {
    var box = $('nt-list'); if (!box) return;
    var form = $('nt-form'); if (form) form.hidden = !OWNER;
    $('nt-sub').textContent = OWNER ? '여기 올린 공지는 들어오는 사람 모두에게 보여요.' : '사이트 주인이 올린 알림이에요.';
    box.textContent = '';
    var list = noticeList(), seen = store.noticeSeen || 0;
    if (!list.length) emptyMsg(box, OWNER ? '아직 공지가 없어요. 위에서 첫 공지를 올려 보세요.' : '아직 공지가 없어요.');
    list.forEach(function (n) {
      var art = el('article', 'nt-item' + ((n.at || 0) > seen ? ' unread' : '') + (n.pin ? ' pinned' : ''));
      var head = el('div', 'nt-head');
      head.appendChild(el('h2', '', n.title));
      head.appendChild(el('span', 'nt-when', (n.pin ? '고정 · ' : '') + whenText(n.at || 0)));
      art.appendChild(head);
      if (n.body) art.appendChild(el('p', 'nt-body', n.body));
      if (OWNER) {
        var acts = el('div', 'nt-acts');
        var pin = el('button', 'text-btn small', n.pin ? '고정 풀기' : '맨 위에 고정'); pin.type = 'button';
        pin.addEventListener('click', function () {
          var next = Object.assign({}, shared || {}); next.notices = noticeList().map(function (x) { return x.id === n.id ? Object.assign({}, x, { pin: !n.pin }) : x; });
          saveShared(next, n.pin ? '고정을 풀었어요' : '맨 위에 고정했어요');
        });
        var del = el('button', 'text-btn small danger', '지우기'); del.type = 'button';
        del.addEventListener('click', function () {
          askChoice('공지 지우기', '"' + n.title + '" 공지를 지울까요?', [{ label: '지우기', sub: '모든 사람의 화면에서 사라져요', danger: true, run: function () {
            var next = Object.assign({}, shared || {}); next.notices = noticeList().filter(function (x) { return x.id !== n.id; });
            saveShared(next, '공지를 지웠어요');
          } }]);
        });
        acts.appendChild(pin); acts.appendChild(del); art.appendChild(acts);
      }
      box.appendChild(art);
    });
    var top = list.reduce(function (m, n) { return Math.max(m, n.at || 0); }, 0);
    if (top > seen) { store.noticeSeen = top; saveStore(); renderNoticeCard(); }
  }
  if (page === 'app') {
    var ntForm = $('nt-form');
    if (ntForm) ntForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var title = $('nt-title').value.trim(), body = $('nt-body').value.trim();
      if (!title) { $('nt-title').focus(); toast('공지 제목을 적어 주세요'); return; }
      var next = Object.assign({}, shared || {});
      next.notices = [{ id: 'n' + Date.now().toString(36), title: title.slice(0, 60), body: body.slice(0, 2000), at: Date.now(), pin: $('nt-pin').checked }].concat(noticeList()).slice(0, 50);
      saveShared(next, '공지를 올렸어요').then(function () { if (shared === next) { $('nt-title').value = ''; $('nt-body').value = ''; $('nt-pin').checked = false; } });
    });
    viewHooks.notices = renderNotices;
    renderNoticeCard();
    loadShared();
  }

  /* ---------- 다이어리: 계정마다, 나만 봐요 (store.diary) ----------
     store.diary[날짜] = { text, mood, at, meals: { b: 아침, l: 점심, d: 저녁, e: 기타 }, ai: [{ t }] } — 먹은 것은 칸마다 경위 한 덩어리,
     ai 는 그날 AI 와 나눈 대화 요약(첫 줄이 제목). 다이어리는 모두 비공개(그 계정만 봐요).
     #diary = 한눈에 보기(달력 · 목록), #diary-YYYY-MM-DD = 그날 일기(일기 | 먹은 것 탭). */
  /* 기분: 예일대 감성지능센터 무드 미터(How We Feel 앱)처럼 '기운(높음·낮음) × 기분(좋음·불편함)' 네 칸에 넷씩.
     칸 차례도 무드 미터와 같아요(위: 기운 높음, 오른쪽: 기분 좋음). 예전 다섯 키(great·good·soso·down·sad)는 그대로 써요.
     위젯 앱 DiaryActivity.MOODS 와 키·글자를 맞춰 두세요. */
  var MOOD_QUADS = [
    ['red', '날카로운 기분', [['anxious', '😰', '불안해요'], ['annoyed', '😤', '짜증 나요'], ['angry', '😠', '화나요'], ['stressed', '🤯', '스트레스']]],
    ['yellow', '신나는 기분', [['great', '😄', '아주 좋아요'], ['excited', '🤩', '신나요'], ['proud', '😎', '뿌듯해요'], ['flutter', '🥰', '설레요']]],
    ['blue', '가라앉은 기분', [['soso', '😐', '그저 그래요'], ['tired', '🥱', '피곤해요'], ['down', '😕', '별로예요'], ['sad', '😢', '힘들어요']]],
    ['green', '편안한 기분', [['good', '🙂', '좋아요'], ['calm', '😌', '편안해요'], ['grateful', '🤗', '고마워요'], ['relieved', '😮\u200d💨', '후련해요']]]
  ];
  var MOODS = [];
  MOOD_QUADS.forEach(function (q) { q[2].forEach(function (m) { MOODS.push(m); }); });
  var MEALS = [['b', '아침'], ['l', '점심'], ['d', '저녁'], ['e', '기타']];
  var dyDate = ymd(new Date()), dyTimer = null, dyTab = 'write', dySel = ymd(new Date()), dyMonth = null;
  var dyMode = 'cal';
  try { var dym = localStorage.getItem('mb-dy-mode'); dyMode = dym === 'list' || dym === 'dev' ? dym : 'cal'; } catch (e) {}
  function diaryAll() { if (!store.diary || typeof store.diary !== 'object') store.diary = {}; return store.diary; }
  function diaryEntry(k) { return diaryAll()[k] || null; }
  function moodOf(e) { return e ? MOODS.filter(function (m) { return m[0] === e.mood; })[0] || null : null; }
  function mealsOf(e) { return MEALS.filter(function (m) { return e && e.meals && String(e.meals[m[0]] || '').trim(); }); }
  function dowName(k) { return DOW[parseYmd(k).getDay()]; }
  function aiOf(e) { return e && Array.isArray(e.ai) ? e.ai.filter(function (x) { return x && String(x.t || '').trim(); }) : []; }
  var dyAi = [];   // 지금 연 날의 AI 대화 칸들 {t, open} (빈 칸도 화면에는 남겨 둬요)
  function aiTitle(t) { var l = String(t || '').split('\n').filter(function (x) { return x.trim(); })[0] || ''; return l.replace(/^\s*\d+\.\s*/, '').replace(/^\[(.*)\]$/, '$1').trim(); }
  function saveDiaryNow() {
    clearTimeout(dyTimer); dyTimer = null;
    var t = $('dy-text'); if (!t) return;
    var all = diaryAll(), e = all[dyDate] || { text: '', mood: '' }, meals = {};
    e.text = t.value;
    MEALS.forEach(function (m) { var v = $('dy-meal-' + m[0]).value; if (v.trim()) meals[m[0]] = v; });
    if (Object.keys(meals).length) e.meals = meals; else delete e.meals;
    var ai = dyAi.filter(function (x) { return String(x.t || '').trim(); }).map(function (x) { return { t: x.t }; });
    if (ai.length) e.ai = ai; else delete e.ai;
    var dv = $('dy-dev');
    if (dv && dvOn()) { if (dv.value.trim()) e.dev = dv.value; else delete e.dev; }
    e.at = Date.now();
    if (!e.text.trim() && !e.mood && !e.meals && !e.ai && !e.dev) delete all[dyDate]; else all[dyDate] = e;
    saveStore();
    $('dy-saved').textContent = '저장했어요';
    foodCount();
  }
  function foodCount() {
    var n = MEALS.filter(function (m) { var x = $('dy-meal-' + m[0]); return x && x.value.trim(); }).length;
    $('dy-food-n').textContent = n ? ' ' + n : '';
    var a = dyAi.filter(function (x) { return String(x.t || '').trim(); }).length;
    $('dy-ai-n').textContent = a ? ' ' + a : '';
  }
  function renderAiList() {
    var box = $('dy-ai-list'); box.textContent = '';
    dyAi.forEach(function (x, i) {
      var card = el('div', 'dy-ai');
      var head = el('div', 'dy-ai-head');
      head.appendChild(el('span', 'dy-ai-no', String(i + 1)));
      var tt = el('span', 'dy-ai-tt', aiTitle(x.t) || '새 대화 기록');
      head.appendChild(tt);
      var tog = el('button', 'text-btn small', x.open ? '접기' : '펼치기'); tog.type = 'button';
      tog.setAttribute('aria-expanded', x.open ? 'true' : 'false');
      tog.addEventListener('click', function () { x.open = !x.open; renderAiList(); });
      head.appendChild(tog);
      card.appendChild(head);
      if (x.open) {
        var ta = el('textarea', 'field dy-ai-t'); ta.rows = 9; ta.value = x.t || '';
        ta.setAttribute('aria-label', 'AI 대화 ' + (i + 1));
        ta.placeholder = '첫 줄에 제목, 그 아래에 대화 요약을 붙여 넣어요';
        ta.addEventListener('input', function () { x.t = ta.value; tt.textContent = aiTitle(x.t) || '새 대화 기록'; dyInput(); });
        ta.addEventListener('blur', dyBlur);
        card.appendChild(ta);
        var foot = el('div', 'dy-ai-foot');
        var del = el('button', 'text-btn small danger', '지우기'); del.type = 'button';
        del.addEventListener('click', function () {
          var gone = dyAi.splice(i, 1)[0];
          saveDiaryNow(); renderAiList();
          if (String(gone.t || '').trim()) toast('대화 기록을 지웠어요', 5000, { label: '되돌리기', run: function () { dyAi.splice(Math.min(i, dyAi.length), 0, gone); saveDiaryNow(); renderAiList(); } });
        });
        foot.appendChild(del);
        card.appendChild(foot);
      }
      box.appendChild(card);
    });
  }
  function setDyTab(t) {
    dyTab = t;
    $('dy-t-write').setAttribute('aria-selected', t === 'write' ? 'true' : 'false');
    $('dy-t-food').setAttribute('aria-selected', t === 'food' ? 'true' : 'false');
    if (t === 'dev' && !dvOn()) t = dyTab = 'write';
    $('dy-t-ai').setAttribute('aria-selected', t === 'ai' ? 'true' : 'false');
    $('dy-t-dev').setAttribute('aria-selected', t === 'dev' ? 'true' : 'false');
    $('dy-p-write').hidden = t !== 'write';
    $('dy-p-food').hidden = t !== 'food';
    $('dy-p-ai').hidden = t !== 'ai';
    $('dy-p-dev').hidden = t !== 'dev';
  }
  /* 먹은 것: 그날 학교 급식 메뉴를 단추로 보여 줘요. 누른 메뉴는 그 칸 첫 줄(메뉴 줄)에 '메뉴, 메뉴'로 들어가고,
     다시 누르면 빠져요. 첫 줄이 급식 메뉴로만 되어 있을 때 그 줄을 메뉴 줄로 봐요. */
  var DY_SCHOOL = ['b', 'l', 'd'];
  function dyMenuLine(text, items) {
    var parts = String(text || '').split('\n')[0].split(/\s*,\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (!parts.length) return null;
    for (var i = 0; i < parts.length; i++) if (items.indexOf(parts[i]) < 0) return null;
    return parts;
  }
  function dySetMenu(t, items, picked) {
    var lines = t.value.split('\n'), had = dyMenuLine(t.value, items);
    var line = items.filter(function (x, i) { return picked.indexOf(x) >= 0 && items.indexOf(x) === i; }).join(', ');
    if (had) { if (line) lines[0] = line; else lines.shift(); }
    else if (line) { if (!t.value.trim()) lines = []; lines.unshift(line); }
    t.value = lines.join('\n');
    t.dispatchEvent(new Event('input'));
  }
  function renderDySchool() {
    if (!$('dy-meal-l')) return;
    var ml = mealsOn(dyDate);
    DY_SCHOOL.forEach(function (k) {
      var t = $('dy-meal-' + k), box = $('dy-sch-' + k);
      if (!box) { box = el('div', 'dy-sch'); box.id = 'dy-sch-' + k; t.parentNode.insertBefore(box, t); }
      box.textContent = '';
      var meal = ml && ml[k], items = meal && Array.isArray(meal.m) ? meal.m.filter(Boolean) : [];
      box.hidden = !items.length;
      if (!items.length) return;
      var picked = dyMenuLine(t.value, items) || [];
      box.appendChild(el('span', 'dy-sch-l', '급식'));
      items.forEach(function (x) {
        var on = picked.indexOf(x) >= 0;
        var b = el('button', 'chip-btn dy-sch-c', (on ? '✓ ' : '+ ') + x); b.type = 'button';
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.setAttribute('aria-label', x + (on ? ' 빼기' : ' 넣기'));
        b.addEventListener('click', function () {
          var cur = dyMenuLine(t.value, items) || [];
          dySetMenu(t, items, cur.indexOf(x) >= 0 ? cur.filter(function (y) { return y !== x; }) : cur.concat([x]));
        });
        box.appendChild(b);
      });
      if (picked.length < items.length) {
        var all = el('button', 'text-btn dy-sch-all', '다 넣기'); all.type = 'button';
        all.addEventListener('click', function () { dySetMenu(t, items, items.slice()); });
        box.appendChild(all);
      }
    });
  }
  function renderDiaryDay() {
    var t = $('dy-text'); if (!t) return;
    var today = ymd(new Date()), e = diaryEntry(dyDate);
    $('dy-date').textContent = (dyDate === today ? '오늘 · ' : '') + ymdLabel(dyDate);
    $('dy-next').disabled = dyDate >= today;
    t.value = e ? e.text || '' : '';
    MEALS.forEach(function (m) { $('dy-meal-' + m[0]).value = e && e.meals ? e.meals[m[0]] || '' : ''; });
    renderDySchool();
    $('dy-dev').value = e && e.dev ? e.dev : '';
    renderDvDay();
    var list = aiOf(e);
    dyAi = list.map(function (x) { return { t: x.t, open: list.length === 1 }; });
    renderAiList();
    var moods = $('dy-moods'); moods.textContent = '';
    MOOD_QUADS.forEach(function (q) {
      var box = el('div', 'dy-q q-' + q[0]), grid = el('div', 'dy-q-g');
      box.setAttribute('role', 'group'); box.setAttribute('aria-label', q[1]);
      box.appendChild(el('p', 'dy-q-l', q[1]));
      q[2].forEach(function (m) {
        var b = el('button', 'dy-mood'); b.type = 'button';
        var em = el('span', 'dy-emoji', m[1]); em.setAttribute('aria-hidden', 'true');
        b.appendChild(em); b.appendChild(el('span', 'dy-mood-l', m[2]));
        b.setAttribute('aria-pressed', e && e.mood === m[0] ? 'true' : 'false');
        b.addEventListener('click', function () {
          var all = diaryAll(), cur = all[dyDate] || { text: '', mood: '' };
          cur.mood = cur.mood === m[0] ? '' : m[0]; all[dyDate] = cur;
          saveDiaryNow(); renderDiaryDay();
          var again = document.querySelector('#dy-moods [data-mood="' + m[0] + '"]'); if (again) again.focus({ preventScroll: true });
        });
        b.setAttribute('data-mood', m[0]);
        grid.appendChild(b);
      });
      box.appendChild(grid); moods.appendChild(box);
    });
    $('dy-saved').textContent = e && e.at ? whenText(e.at) + ' 저장' : '';
    foodCount();
    setDyTab(dyTab);
  }
  /* 주소(#diary-날짜)로 그날을 열어요. 앞으로 올 날은 못 열어요. */
  window.openDiaryDay = function (k) {
    if (!parseYmd(k) || isNaN(parseYmd(k)) || k > ymd(new Date())) return false;
    if (dyTimer) saveDiaryNow();
    if (dvWant === k) { dyTab = 'dev'; dvWant = null; }
    else if (k !== dyDate) dyTab = 'write';
    dyDate = k; dySel = k;
    renderDiaryDay();
    return true;
  };
  function goDiaryDay(k) { location.replace('#diary-' + k); }

  /* 한눈에 보기 */
  function setDyMode(m) {
    dyMode = m;
    try { localStorage.setItem('mb-dy-mode', m); } catch (e) {}
    $('dy-m-cal').setAttribute('aria-pressed', m === 'cal' ? 'true' : 'false');
    if (m === 'dev' && !dvOn()) m = dyMode = 'cal';
    $('dy-m-list').setAttribute('aria-pressed', m === 'list' ? 'true' : 'false');
    $('dy-m-dev').setAttribute('aria-pressed', m === 'dev' ? 'true' : 'false');
    $('dy-m-dev').hidden = !dvOn();
    $('dy-cal-box').hidden = m !== 'cal';
    $('dy-list-box').hidden = m !== 'list';
    $('dy-dev-box').hidden = m !== 'dev';
    if (m === 'cal') renderDyCal(); else if (m === 'list') renderDyList(); else renderDyDev();
  }

  /* ---------- 개발일지: 주인만 (book/devlog.bin, 문제집 글과 같은 열쇠로 잠금) ----------
     { v, updated, days: [{ d, t, tags: [], items: [] }] } — Claude 가 사이트를 고친 날마다 하루 한 칸씩 써요(tools/devlog.mjs).
     내 메모는 그날 일기의 dev 칸(store.diary[날짜].dev)에 저장돼요(다이어리처럼 나만 봐요). */
  var DV_TAGS = ['아침 읽기', '사이트', '위젯 앱', '드라이브', '발표', '보안'];
  var dvData = null, dvP = null, dvFilter = '', dvWant = null;
  function dvOn() { return OWNER && !!(window.crypto && crypto.subtle && window.TextDecoder); }
  function dvLoad() {
    if (dvData) return Promise.resolve(dvData);
    var k = store.bookImgKey;
    if (!dvOn() || !k) return Promise.resolve(null);
    if (!dvP) {
      dvP = Promise.all([
        fetch('book/devlog.bin', { cache: 'no-cache' }).then(function (res) { if (!res.ok) throw new Error('없음'); return res.arrayBuffer(); }),
        bkCryptoKey(k)
      ]).then(function (x) {
        var buf = new Uint8Array(x[0]);
        return crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, x[1], buf.slice(12));
      }).then(function (plain) {
        var j = JSON.parse(new TextDecoder().decode(plain));
        dvData = j && Array.isArray(j.days) ? j : null;
        return dvData;
      }).catch(function () { dvP = null; return null; });
    }
    return dvP;
  }
  /* 기록한 날(자동 기록 + 내 메모만 있는 날), 최근 날부터 */
  function dvDays() {
    var map = {};
    ((dvData && dvData.days) || []).forEach(function (x) {
      if (x && x.d) map[x.d] = { d: x.d, t: x.t || '', tags: Array.isArray(x.tags) ? x.tags : [], items: Array.isArray(x.items) ? x.items : [] };
    });
    var all = diaryAll();
    Object.keys(all).forEach(function (k) {
      var m = all[k] && String(all[k].dev || '').trim();
      if (!m) return;
      if (!map[k]) map[k] = { d: k, t: '', tags: [], items: [] };
      map[k].memo = all[k].dev;
    });
    return Object.keys(map).sort().reverse().map(function (k) { return map[k]; });
  }
  function dvTag(t) { var x = el('span', 'dv-tag', t); x.setAttribute('data-t', String(DV_TAGS.indexOf(t))); return x; }
  function dvCard(x, inDay) {
    var c = el('article', inDay ? 'dv-card dv-card-day' : 'dv-card');
    var top = el('div', 'dv-top');
    if (!inDay) {
      var a = el('a', 'dv-date', ymdLabel(x.d)); a.href = '#diary-' + x.d;
      a.addEventListener('click', function () { dvWant = x.d; });
      top.appendChild(a);
    }
    x.tags.forEach(function (t) { top.appendChild(dvTag(t)); });
    if (top.childNodes.length) c.appendChild(top);
    if (x.t) c.appendChild(el('h3', 'dv-t', x.t));
    if (x.items.length) {
      var ul = el('ul', 'dv-items');
      x.items.forEach(function (i) { ul.appendChild(el('li', '', i)); });
      c.appendChild(ul);
    }
    if (!inDay && x.memo) {
      var m = el('div', 'dv-memo');
      m.appendChild(el('b', '', '내 메모'));
      m.appendChild(el('p', '', x.memo));
      c.appendChild(m);
    }
    return c;
  }
  function renderDyDev() {
    var box = $('dy-dev-box'); box.textContent = '';
    if (!dvOn()) return;
    if (!dvData) {
      box.appendChild(el('p', 'muted dv-msg', store.bookImgKey ? '여는 중…' : '열쇠를 아직 받지 못했어요. 아침 읽기를 한 번 열면 받아 와요.'));
      if (store.bookImgKey) dvLoad().then(function (j) {
        if (dyMode !== 'dev' || curView() !== 'diary') return;
        if (j) renderDyDev(); else { box.textContent = ''; box.appendChild(el('p', 'muted dv-msg', '개발일지를 열지 못했어요. 잠시 뒤에 다시 열어 주세요.')); }
      });
      return;
    }
    var days = dvDays(), first = days.length ? days[days.length - 1].d : null;
    if (first) {
      var span = Math.round((parseYmd(ymd(new Date())) - parseYmd(first)) / 86400000) + 1;
      box.appendChild(el('p', 'muted dv-sum', ymdLabel(first) + '부터 오늘까지 ' + span + '일 · 기록한 날 ' + days.length + '일 · 나만 봐요'));
    }
    var chips = el('div', 'chips dv-filter');
    [''].concat(DV_TAGS).forEach(function (t) {
      var b = el('button', 'chip-btn', t || '전체'); b.type = 'button';
      b.setAttribute('aria-pressed', dvFilter === t ? 'true' : 'false');
      b.addEventListener('click', function () { dvFilter = t; renderDyDev(); });
      chips.appendChild(b);
    });
    box.appendChild(chips);
    var line = el('div', 'dv-line'), n = 0;
    days.forEach(function (x) {
      if (dvFilter && x.tags.indexOf(dvFilter) === -1) return;
      line.appendChild(dvCard(x, false)); n++;
    });
    if (!n) line.appendChild(el('p', 'muted dv-msg', '이 주제로 기록한 날이 없어요.'));
    box.appendChild(line);
  }
  /* 하루 화면의 '개발' 탭 */
  function renderDvDay() {
    var on = dvOn();
    $('dy-t-dev').hidden = !on;
    if (!on) return;
    var box = $('dv-day'); box.textContent = '';
    var x = null;
    ((dvData && dvData.days) || []).forEach(function (d) { if (d && d.d === dyDate) x = d; });
    if (x) box.appendChild(dvCard({ d: x.d, t: x.t || '', tags: x.tags || [], items: x.items || [] }, true));
    else box.appendChild(el('p', 'muted dv-msg', dvData ? '이날은 개발 기록이 없어요.' : (store.bookImgKey ? '여는 중…' : '열쇠를 아직 받지 못했어요. 아침 읽기를 한 번 열면 받아 와요.')));
    var days = dvDays().map(function (d) { return d.d; }), prev = null, next = null;
    days.forEach(function (d) { if (d < dyDate && (!prev || d > prev)) prev = d; if (d > dyDate && (!next || d < next)) next = d; });
    $('dv-prev').hidden = !prev; if (prev) { $('dv-prev').textContent = '‹ ' + ymdLabel(prev); $('dv-prev').setAttribute('data-k', prev); }
    $('dv-next').hidden = !next; if (next) { $('dv-next').textContent = ymdLabel(next) + ' ›'; $('dv-next').setAttribute('data-k', next); }
    if (!dvData && store.bookImgKey) dvLoad().then(function (j) { if (j && curView() === 'diary-day') renderDvDay(); });
  }
  function renderDyPeek() {
    var box = $('dy-peek'); box.textContent = '';
    var k = dySel, e = diaryEntry(k), today = ymd(new Date()), mood = moodOf(e);
    var top = el('div', 'dy-peek-top');
    top.appendChild(el('span', 'dy-peek-e', mood ? mood[1] : ''));
    var tt = el('div', 'dy-peek-tt');
    tt.appendChild(el('b', '', ymdLabel(k) + (k === today ? ' · 오늘' : '')));
    tt.appendChild(el('span', '', k > today ? '아직 오지 않은 날이에요' : mood ? mood[2] : e ? '기분은 안 골랐어요' : '아직 비어 있어요'));
    top.appendChild(tt);
    if (k <= today) {
      var go = el('a', 'btn primary small', e ? '열기' : '쓰기'); go.href = '#diary-' + k;
      top.appendChild(go);
    }
    box.appendChild(top);
    if (e && e.text && e.text.trim()) box.appendChild(el('p', '', e.text.trim()));
    var ms = mealsOf(e), ai = aiOf(e);
    if (ms.length || ai.length) {
      var chips = el('div', 'dy-chips');
      if (ms.length) chips.appendChild(el('span', 'dy-chip', '먹은 것 · ' + ms.map(function (m) { return m[1]; }).join(' · ')));
      if (ai.length) chips.appendChild(el('span', 'dy-chip ai', 'AI 대화 ' + ai.length + '개'));
      box.appendChild(chips);
    }
  }
  function renderDyCal() {
    var grid = $('dy-grid'); if (!grid) return;
    if (!dyMonth) { var s0 = parseYmd(dySel); dyMonth = new Date(s0.getFullYear(), s0.getMonth(), 1); }
    var y = dyMonth.getFullYear(), mo = dyMonth.getMonth(), today = ymd(new Date());
    $('dy-mlabel').textContent = y + '년 ' + (mo + 1) + '월';
    var nowM = new Date(); $('dy-mnext').disabled = y > nowM.getFullYear() || (y === nowM.getFullYear() && mo >= nowM.getMonth());
    grid.textContent = '';
    var first = new Date(y, mo, 1).getDay(), days = new Date(y, mo + 1, 0).getDate();
    for (var b = 0; b < first; b++) grid.appendChild(el('span'));
    for (var d = 1; d <= days; d++) {
      (function (d) {
        var k = ymd(new Date(y, mo, d)), e = diaryEntry(k), mood = moodOf(e);
        var btn = el('button', 'dy-cell' + (e ? ' has' : '') + (mealsOf(e).length ? ' meal' : '') + (k === today ? ' today' : '') + (new Date(y, mo, d).getDay() === 0 ? ' sun' : ''));
        btn.type = 'button';
        btn.disabled = k > today;
        btn.setAttribute('aria-pressed', k === dySel ? 'true' : 'false');
        btn.setAttribute('aria-label', (mo + 1) + '월 ' + d + '일' + (e ? ', 일기 있음' + (mood ? ', ' + mood[2] : '') : ''));
        btn.appendChild(el('span', 'n', String(d)));
        btn.appendChild(el('span', 'e', mood ? mood[1] : ''));
        var dots = el('span', 'dy-dots');
        if (mealsOf(e).length) dots.appendChild(el('span', 'dy-dot meal'));
        if (aiOf(e).length) dots.appendChild(el('span', 'dy-dot ai'));
        btn.appendChild(dots);
        btn.addEventListener('click', function () {
          if (dySel === k) { goDiaryDay(k); return; }   // 한 번 더 누르면 열어요
          dySel = k; renderDyCal();
        });
        grid.appendChild(btn);
      })(d);
    }
    renderDyPeek();
  }
  function renderDyList() {
    var box = $('dy-months'); if (!box) return;
    box.textContent = '';
    $('dy-new').href = '#diary-' + ymd(new Date());
    var keys = Object.keys(diaryAll()).sort().reverse();
    if (!keys.length) { box.appendChild(el('p', 'muted', '아직 쓴 일기가 없어요. 위에서 오늘 일기를 써 보세요.')); return; }
    var groups = [];
    keys.forEach(function (k) {
      var m = k.slice(0, 7);
      if (!groups.length || groups[groups.length - 1].m !== m) groups.push({ m: m, keys: [] });
      groups[groups.length - 1].keys.push(k);
    });
    groups.forEach(function (g, gi) {
      var det = el('details', 'dy-mon'); if (gi === 0) det.open = true;
      var sum = el('summary');
      sum.appendChild(el('b', '', g.m.slice(0, 4) + '년 ' + (+g.m.slice(5, 7)) + '월'));
      sum.appendChild(el('span', '', g.keys.length + '편' + (gi === 0 ? '' : ' · 누르면 펼쳐져요')));
      det.appendChild(sum);
      var list = el('div', 'dy-entries');
      g.keys.forEach(function (k) {
        var e = diaryEntry(k), mood = moodOf(e), ms = mealsOf(e);
        var a = el('a', 'dy-entry'); a.href = '#diary-' + k;
        var dd = el('div', 'dy-entry-d');
        dd.appendChild(el('b', '', k.slice(8, 10)));
        dd.appendChild(el('span', '', dowName(k) + '요일'));
        a.appendChild(dd);
        var body = el('div', 'dy-entry-b');
        var mrow = el('div', 'dy-entry-m');
        mrow.appendChild(el('span', '', mood ? mood[1] : ''));
        mrow.appendChild(el('span', '', mood ? mood[2] : '기분은 안 골랐어요'));
        body.appendChild(mrow);
        var tx = (e.text || '').trim();
        body.appendChild(el('p', '', tx || (ms.length ? '먹은 것만 적었어요' : aiOf(e).length ? 'AI 대화만 적었어요' : '기분만 골랐어요')));
        var ai = aiOf(e);
        if (ms.length || ai.length) {
          var chips = el('div', 'dy-chips');
          if (ms.length) chips.appendChild(el('span', 'dy-chip', '먹은 것 · ' + ms.map(function (m) { return m[1]; }).join(' · ')));
          if (ai.length) chips.appendChild(el('span', 'dy-chip ai', 'AI 대화 ' + ai.length + '개'));
          body.appendChild(chips);
        }
        a.appendChild(body);
        list.appendChild(a);
      });
      det.appendChild(list);
      box.appendChild(det);
    });
  }

  if (page === 'app' && $('dy-text')) {
    var dyInput = function () { clearTimeout(dyTimer); $('dy-saved').textContent = '적는 중…'; dyTimer = setTimeout(saveDiaryNow, 900); };
    var dyBlur = function () { if (dyTimer) saveDiaryNow(); };
    $('dy-text').addEventListener('input', dyInput);
    $('dy-text').addEventListener('blur', dyBlur);
    MEALS.forEach(function (m) {
      $('dy-meal-' + m[0]).addEventListener('input', dyInput);
      $('dy-meal-' + m[0]).addEventListener('blur', dyBlur);
      if (DY_SCHOOL.indexOf(m[0]) >= 0) $('dy-meal-' + m[0]).addEventListener('input', renderDySchool);
    });
    $('dy-t-write').addEventListener('click', function () { setDyTab('write'); });
    $('dy-t-food').addEventListener('click', function () { setDyTab('food'); });
    $('dy-t-ai').addEventListener('click', function () { setDyTab('ai'); });
    $('dy-t-dev').addEventListener('click', function () { setDyTab('dev'); });
    $('dy-dev').addEventListener('input', dyInput);
    $('dy-dev').addEventListener('blur', dyBlur);
    ['dv-prev', 'dv-next'].forEach(function (id) {
      $(id).addEventListener('click', function () { var k = this.getAttribute('data-k'); if (k) { if (dyTimer) saveDiaryNow(); dvWant = k; goDiaryDay(k); } });
    });
    $('dv-all').addEventListener('click', function () { if (dyTimer) saveDiaryNow(); dyMode = 'dev'; location.hash = '#diary'; });
    $('dy-m-dev').addEventListener('click', function () { setDyMode('dev'); });
    $('dy-ai-add').addEventListener('click', function () {
      dyAi.forEach(function (x) { x.open = false; });
      dyAi.push({ t: '', open: true }); renderAiList();
      var tas = $('dy-ai-list').querySelectorAll('textarea'); if (tas.length) tas[tas.length - 1].focus();
    });
    $('dy-prev').addEventListener('click', function () { var d = parseYmd(dyDate); d.setDate(d.getDate() - 1); goDiaryDay(ymd(d)); });
    $('dy-next').addEventListener('click', function () { var d = parseYmd(dyDate); d.setDate(d.getDate() + 1); if (ymd(d) <= ymd(new Date())) goDiaryDay(ymd(d)); });
    $('dy-date').addEventListener('click', function () { goDiaryDay(ymd(new Date())); });
    $('dy-m-cal').addEventListener('click', function () { setDyMode('cal'); });
    $('dy-m-list').addEventListener('click', function () { setDyMode('list'); });
    $('dy-mprev').addEventListener('click', function () { dyMonth = new Date(dyMonth.getFullYear(), dyMonth.getMonth() - 1, 1); renderDyCal(); });
    $('dy-mnext').addEventListener('click', function () { dyMonth = new Date(dyMonth.getFullYear(), dyMonth.getMonth() + 1, 1); renderDyCal(); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && dyTimer) saveDiaryNow(); });
    viewHooks.diary = function () {
      if (dyTimer) saveDiaryNow();
      var s0 = parseYmd(dySel); dyMonth = new Date(s0.getFullYear(), s0.getMonth(), 1);
      setDyMode(dyMode);
    };
    onStoreReload(function () {
      if (curView() === 'diary') setDyMode(dyMode);
      var a = document.activeElement;
      if (curView() === 'diary-day' && !dyTimer && !(a && (a.id === 'dy-text' || a.id === 'dy-dev' || a.hasAttribute('data-meal') || a.classList.contains('dy-ai-t')))) renderDiaryDay();
    });
  }

  /* ---------- 학습 플랜: 계정마다 요일별 할 공부 (store.plan) ---------- */
  var spDay = new Date().getDay();
  function studyPlan() {
    if (!store.plan || typeof store.plan !== 'object') store.plan = {};
    if (!Array.isArray(store.plan.items)) store.plan.items = [];
    if (!store.plan.done || typeof store.plan.done !== 'object') store.plan.done = {};
    return store.plan;
  }
  function studyItems(dow) { return studyPlan().items.filter(function (it) { return (it.days || []).indexOf(dow) !== -1; }); }
  function dateOfDow(dow) {   // 이번 주(월요일 시작)에서 그 요일의 날짜
    var t = new Date(); t.setHours(0, 0, 0, 0);
    t.setDate(t.getDate() + ((dow + 6) % 7) - ((t.getDay() + 6) % 7));
    return ymd(t);
  }
  function isDone(k, id) { var d = studyPlan().done[k]; return !!(d && d[id]); }
  function setDone(k, id, on) {
    var done = studyPlan().done;
    if (!done[k]) done[k] = {};
    if (on) done[k][id] = 1; else delete done[k][id];
    if (!Object.keys(done[k]).length) delete done[k];
    var keep = ymd(new Date(Date.now() - 60 * 864e5));   // 두 달 지난 체크는 지워요
    Object.keys(done).forEach(function (x) { if (x < keep) delete done[x]; });
    saveStore();
  }
  function daysText(days) {
    var ds = (days || []).slice().sort(function (a, b) { return ((a + 6) % 7) - ((b + 6) % 7); });
    if (ds.length === 7) return '매일';
    if (ds.join() === '1,2,3,4,5') return '평일';
    if (ds.join() === '6,0') return '주말';
    return ds.map(function (d) { return DOW[d]; }).join('·');
  }
  function planRow(it, k, onToggle, withDel) {
    var li = el('li', 'plan-item' + (isDone(k, it.id) ? ' done' : ''));
    var b = el('button', 'check-btn' + (isDone(k, it.id) ? ' on' : '')); b.type = 'button';
    b.setAttribute('aria-pressed', isDone(k, it.id) ? 'true' : 'false');
    b.setAttribute('aria-label', it.title + (isDone(k, it.id) ? ' 안 한 것으로' : ' 했어요'));
    b.appendChild(el('span'));
    b.addEventListener('click', function () { setDone(k, it.id, !isDone(k, it.id)); onToggle(); });
    li.appendChild(b);
    var tx = el('span', 'tx');
    tx.appendChild(el('span', 'plan-t', it.title));
    var meta = [it.min ? it.min + '분' : '', withDel ? daysText(it.days) : ''].filter(Boolean).join(' · ');
    if (meta) tx.appendChild(el('small', 'plan-meta', meta));
    li.appendChild(tx);
    if (withDel) li.appendChild(delBtn(it.title + ' 지우기', function () {
      var p = studyPlan(), at = p.items.indexOf(it);
      p.items.splice(at, 1); saveStore(); renderPlan(); renderHomePlan();
      toast('지웠어요', 5000, { label: '되돌리기', run: function () { p.items.splice(Math.min(at, p.items.length), 0, it); saveStore(); renderPlan(); renderHomePlan(); } });
    }));
    return li;
  }
  function renderHomePlan() {
    var box = $('home-plan'); if (!box) return;
    var dow = new Date().getDay(), k = ymd(new Date()), list = studyItems(dow);
    if (!can('plan') || !list.length) { box.hidden = true; return; }
    box.hidden = false;
    var n = list.filter(function (it) { return isDone(k, it.id); }).length;
    $('hp-h').textContent = '오늘의 학습 플랜 ' + n + '/' + list.length;
    $('hp-bar').style.width = Math.round(n / list.length * 100) + '%';
    var ul = $('hp-list'); ul.textContent = '';
    list.forEach(function (it) { ul.appendChild(planRow(it, k, function () { renderHomePlan(); }, false)); });
  }
  function renderPlanDays(selected) {
    var box = $('pl-days'); if (!box) return;
    box.textContent = '';
    var all = el('button', 'chip-btn', '매일'); all.type = 'button';
    all.setAttribute('aria-pressed', selected.length === 7 ? 'true' : 'false');
    all.addEventListener('click', function () { renderPlanDays(selected.length === 7 ? [spDay] : [1, 2, 3, 4, 5, 6, 0]); });
    box.appendChild(all);
    [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
      var b = el('button', 'chip-btn', DOW[d]); b.type = 'button'; b.dataset.dow = d;
      b.setAttribute('aria-pressed', selected.indexOf(d) !== -1 ? 'true' : 'false');
      b.addEventListener('click', function () {
        var next = selected.indexOf(d) !== -1 ? selected.filter(function (x) { return x !== d; }) : selected.concat(d);
        renderPlanDays(next);
      });
      box.appendChild(b);
    });
    box.dataset.days = selected.join(',');
  }
  function renderPlan() {
    var week = $('pl-week'); if (!week) return;
    week.textContent = '';
    var todayDow = new Date().getDay();
    [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
      var k = dateOfDow(d), list = studyItems(d), n = list.filter(function (it) { return isDone(k, it.id); }).length;
      var b = el('button', 'pl-tab' + (d === todayDow ? ' today' : '')); b.type = 'button';
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', d === spDay ? 'true' : 'false');
      b.appendChild(el('b', '', DOW[d]));
      b.appendChild(el('span', '', list.length ? n + '/' + list.length : '·'));
      b.addEventListener('click', function () { spDay = d; renderPlan(); renderPlanDays([d]); });
      week.appendChild(b);
    });
    var k = dateOfDow(spDay), list = studyItems(spDay);
    $('pl-day-h').textContent = ymdLabel(k) + (spDay === todayDow ? ' · 오늘' : '') + (list.length ? ' · ' + list.filter(function (it) { return isDone(k, it.id); }).length + '/' + list.length + ' 했어요' : '');
    var ul = $('pl-list'); ul.textContent = '';
    if (!list.length) ul.appendChild(el('li', 'empty', '이 요일에 정한 공부가 없어요. 아래에서 더해 보세요.'));
    list.forEach(function (it) { ul.appendChild(planRow(it, k, function () { renderPlan(); renderHomePlan(); }, true)); });
    // 이번 주 합계
    var total = 0, done = 0, mins = 0;
    [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
      var kk = dateOfDow(d);
      studyItems(d).forEach(function (it) { total++; mins += +it.min || 0; if (isDone(kk, it.id)) done++; });
    });
    var sum = $('pl-sum'); sum.textContent = '';
    if (total) sum.appendChild(el('p', '', '이번 주 ' + total + '개 중 ' + done + '개 했어요' + (mins ? ' · 계획한 공부 시간 ' + (mins >= 60 ? Math.floor(mins / 60) + '시간 ' : '') + (mins % 60 ? mins % 60 + '분' : '') : '')));
  }
  if (page === 'app' && $('pl-form')) {
    $('pl-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var title = $('pl-title').value.trim();
      if (!title) { $('pl-title').focus(); toast('할 공부를 적어 주세요'); return; }
      var days = ($('pl-days').dataset.days || '').split(',').filter(function (x) { return x !== ''; }).map(Number);
      if (!days.length) { toast('할 요일을 하나 이상 골라 주세요'); return; }
      var min = Math.max(0, Math.min(600, parseInt($('pl-min').value, 10) || 0));
      studyPlan().items.push({ id: 'p' + Date.now().toString(36), title: title.slice(0, 60), min: min, days: days });
      saveStore();
      $('pl-title').value = ''; $('pl-min').value = '';
      renderPlan(); renderHomePlan();
      toast(daysText(days) + '에 더했어요');
    });
    viewHooks.plan = function () { spDay = new Date().getDay(); renderPlan(); renderPlanDays([spDay]); };
    renderHomePlan();
    onStoreReload(function () { renderHomePlan(); if (curView() === 'plan') renderPlan(); });
  }

  /* ---------- 자동 새로고침: 새 버전이 올라오면 앱으로 돌아올 때 바로 바꿔요 ---------- */
  if (page === 'app' && 'serviceWorker' in navigator) {
    var hadController = !!navigator.serviceWorker.controller, swReloading = false, lastResume = 0;
    var isTyping = function () {
      var a = document.activeElement;
      return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable) && !!(a.value || a.textContent);
    };
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController) { hadController = true; return; }   // 처음 설치될 때는 그대로
      if (swReloading) return;
      if (isTyping() || dyTimer) {
        toast('새 버전이 올라왔어요', 10000, { label: '새로고침', run: function () { if (dyTimer) saveDiaryNow(); flush(false); location.reload(); } });
        return;
      }
      swReloading = true; flush(false);
      setTimeout(function () { location.reload(); }, 200);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible' || Date.now() - lastResume < 30000) return;
      lastResume = Date.now();
      try { navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update(); }).catch(function () {}); } catch (e) {}
      if (driveOn) { loadShared(); if (can('files') || can('slides')) loadDriveList(); }
      renderHomePlan();
    });
  }

  if (page === 'app' && AUTH) {
    viewHooks.accounts = renderAccounts;
    (function () {
      var who = $('me-who'), meSpan = document.querySelector('#me-btn span');
      if (who) { who.hidden = false; who.textContent = ''; who.appendChild(el('b', '', ME.name || '')); who.appendChild(el('span', '', ME.email)); }
      if (meSpan && ME.name) meSpan.textContent = ME.name.trim().charAt(0);
      var out = document.querySelector('#me-menu .logout');
      if (out) out.addEventListener('click', function (e) {
        e.preventDefault();
        flush(false);
        drive('logout').catch(function () {}).then(function () { signOut('로그아웃했어요'); });
      });
      // 주인이 이름·메뉴를 바꿨으면 화면을 다시 맞춰요
      drive('me').then(function (j) {
        if (!j.me || JSON.stringify([ME.name, ME.role, ME.menus, ME.level || 'public']) === JSON.stringify([j.me.name, j.me.role, j.me.menus, j.me.level || 'public'])) return;
        try { localStorage.setItem('mybase-me', JSON.stringify(j.me)); } catch (e) {}
        location.reload();
      }).catch(function () {});
      if (OWNER) {
        var al = $('accounts-link'); if (al) al.hidden = false;
        drive('accounts').then(function (j) { acList = j.accounts || []; markPending(pendingCount()); }).catch(function () {});
      }
    })();
  }

  /* ---------- 오늘의 문제 (기출정식 고2 문제편) ----------
     아침 작업이 그날 읽기 파일의 book 에 문항을 넣어요: { mode, stage, items, bonus, note }.
     문항은 { key, ch, n, label, page, slot, kind, answer, why, choices, words }. 지문은 책에 있고 앱에서는 번호만 눌러요.
     푼 기록은 marks[날짜].book[key] = { status, picked, reason } 으로 드라이브 readmarks 에 같이 올라가요. */
  var BK_NUM = ['①', '②', '③', '④', '⑤'];
  var BK_REASONS = ['단어 뜻', '흐름 방향', '바꿔 말하기', '시간'];
  function bkKey(it) { return it.key || (it.ch + '-' + it.n); }
  function bkMarks(date) { var m = marksFor(date, false); return (m && m.book) || {}; }
  /* 가장 최근 읽기부터 봐요. book.paused 가 있으면(문제집 쉬는 중) 예전 문항도 띄우지 않아요. */
  function bookReading() {
    var list = readings || [];
    for (var i = 0; i < list.length; i++) {
      var x = list[i], b = x.book;
      if (b && b.paused) return null;
      if (b && Array.isArray(b.items) && b.items.length) return (parseYmd(ymd(new Date())) - parseYmd(x.date)) / 864e5 <= 3 ? x : null;
    }
    return null;
  }
  function bookPaused() {
    var list = readings || [];
    for (var i = 0; i < list.length; i++) { var b = list[i].book; if (b) return !!b.paused; }
    return false;
  }
  /* 오늘 몫 = 오늘 문항 + 주제문 요약 영작(있으면 하나) */
  function bkWrite(r) { var w = r && r.book && r.book.write; return w && Array.isArray(w.words) && w.words.length ? w : null; }
  function bkWriteMark(r) { var m = marksFor(r.date, false); return m && m.write && m.write.key === (bkWrite(r) || {}).key ? m.write : null; }
  function bkState(r) {
    var bm = bkMarks(r.date), items = r.book.items;
    var done = items.filter(function (it) { return bm[bkKey(it)] && bm[bkKey(it)].status; });
    var w = bkWrite(r) ? 1 : 0, wd = w && bkWriteMark(r) && bkWriteMark(r).text ? 1 : 0;
    return { n: items.length + w, done: done.length + wd, items: items.length, itemsDone: done.length, write: w, writeDone: wd,
      right: done.filter(function (it) { return bm[bkKey(it)].status === 'correct'; }).length };
  }
  function bkPages(items) {
    var seen = [];
    items.forEach(function (it) { var p = String(it.page || '').replace(/쪽$/, ''); if (p && seen.indexOf(p) === -1) seen.push(p); });
    return seen.length ? seen.join('·') + '쪽' : '';
  }
  function bkTitle(r) {
    var B = r.book, pg = bkPages(B.items);
    return (B.mode === 'review' ? '다시 풀 문제 ' : '오늘의 문제 ') + B.items.length + '개' + (pg ? ' · ' + pg : '');
  }
  function bkAfter() { if (document.body.getAttribute('data-view') === 'book') bkDots(); renderHomeStudy(); syncShade(); }
  function bookItem(r, it, bonus, pic) {
    var key = bkKey(it), saved = bkMarks(r.date)[key] || null;
    var card = el('div', 'bk-item' + (bonus ? ' bonus' : ''));
    var head = el('div', 'bk-head');
    head.appendChild(el('b', '', it.label || (it.ch + '장 ' + it.n + '번')));
    var meta = el('span', 'bk-meta');
    if (it.page) meta.appendChild(el('span', 'bk-chip', String(it.page).replace(/쪽$/, '') + '쪽'));
    if (it.slot) meta.appendChild(el('span', 'bk-chip', '수능 ' + String(it.slot).replace(/번$/, '') + '번'));
    head.appendChild(meta); card.appendChild(head);
    if (it.tip) card.appendChild(el('p', 'bk-tip', it.tip));
    if (Array.isArray(it.words) && it.words.length) {
      var wd = el('div', 'bk-words'); wd.appendChild(el('span', 'bk-wl', '풀기 전에 볼 단어'));
      it.words.forEach(function (w) {
        var c = el('span', 'bk-w'), e = el('b', '', w.w || w.word || ''); e.setAttribute('lang', 'en');
        c.appendChild(e); c.appendChild(document.createTextNode(' ' + (w.ko || ''))); wd.appendChild(c);
      });
      card.appendChild(wd);
    }
    // 문제 사진 (같은 지문을 쓰는 두 번째 문항은 위 사진을 보라고만 해요)
    if (pic && pic.shared) card.appendChild(el('p', 'bk-shared', '위 지문을 보고 풀어요.'));
    else if (pic && pic.files) card.appendChild(bkImages(pic.files, pic.key, pic.zoom));
    function rec(data) {
      var m = marksFor(r.date, true), prev = m.book[key] || {};
      m.book[key] = { label: it.label || key, status: data.status, picked: data.picked === undefined ? null : data.picked,
        reason: data.status === 'correct' || data.status === 'done' ? null : (prev.reason || null), bonus: !!bonus, at: new Date().toISOString() };
      saveMark(r.date); bkAfter();
    }
    // 기출에 적용하기처럼 정답이 책에 있는 부분은 스스로 표시해요.
    if (it.kind === 'self' || !it.answer) {
      card.appendChild(el('p', 'bk-self', pic && pic.files
        ? '사진을 차례로 읽고 문제도 풀어 본 뒤 눌러 주세요. 정답과 해설도 사진 안에 있어요. 사진을 누르면 크게 보여요.'
        : (it.note || '정답과 해설이 책에 있어요. 책으로 채점한 뒤 눌러 주세요.')));
      var row = el('div', 'bk-selfrow');
      [['done', '다 했어요'], ['hard', '어려웠어요']].forEach(function (p) {
        var b = el('button', 'chip-btn', p[1]); b.type = 'button';
        b.setAttribute('aria-pressed', saved && saved.status === p[0] ? 'true' : 'false');
        b.addEventListener('click', function () {
          row.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
          rec({ status: p[0] });
        });
        row.appendChild(b);
      });
      card.appendChild(row);
      return card;
    }
    if (it.choices) card.appendChild(el('p', 'bk-choices', it.choices));
    var nums = el('div', 'bk-nums'), btns = [], fb = el('div', 'bk-fb');
    var idk = el('button', 'idk', '모르겠어요'); idk.type = 'button';
    function reasonRow() {
      var wrap = el('div', 'bk-reason'), cur = (bkMarks(r.date)[key] || {}).reason;
      wrap.appendChild(el('p', 'bk-rq', '어디서 막혔어요? 하나만 골라 주세요'));
      var row = el('div', 'chips');
      BK_REASONS.forEach(function (t) {
        var c = el('button', 'chip-btn', t); c.type = 'button'; c.setAttribute('aria-pressed', cur === t ? 'true' : 'false');
        c.addEventListener('click', function () {
          row.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === c ? 'true' : 'false'); });
          var m = marksFor(r.date, true); if (m.book[key]) { m.book[key].reason = t; saveMark(r.date); }
        });
        row.appendChild(c);
      });
      wrap.appendChild(row);
      return wrap;
    }
    function reveal(pick, status) {
      btns.forEach(function (b) {
        var v = b.getAttribute('data-v'); b.disabled = true;
        if (v === it.answer) b.classList.add('right');
        if (status === 'wrong' && v === pick) b.classList.add('wrong');
      });
      idk.disabled = true; if (status === 'unknown') idk.classList.add('picked');
      var ok = status === 'correct', f = el('p', 'fb ' + (ok ? 'ok' : 'no'));
      f.appendChild(el('b', '', ok ? '맞았어요' : '정답은 ' + it.answer));
      if (it.why) f.appendChild(document.createTextNode(it.why));
      fb.textContent = ''; fb.appendChild(f);
      if (!ok) fb.appendChild(reasonRow());
    }
    BK_NUM.forEach(function (v) {
      var b = el('button', '', v); b.type = 'button'; b.setAttribute('data-v', v); b.setAttribute('aria-label', v + '번 고르기');
      b.addEventListener('click', function () { var st = v === it.answer ? 'correct' : 'wrong'; reveal(v, st); rec({ picked: v, status: st }); });
      nums.appendChild(b); btns.push(b);
    });
    idk.addEventListener('click', function () { reveal(null, 'unknown'); rec({ picked: null, status: 'unknown' }); });
    card.appendChild(nums); card.appendChild(idk); card.appendChild(fb);
    if (saved && saved.status) reveal(saved.picked, saved.status);
    return card;
  }
  /* 주제문 요약 서술형: 핵심 어휘를 보고 지문의 주제를 한 문장으로 영작해요.
     book.write = { key, label, words:[{w,ko}], min, max, model, ko } (모범 답안·주제는 제출한 뒤에 보여요).
     쓴 글은 marks[날짜].write = { key, text, check, self, at } 로 드라이브 readmarks 에 같이 올라가요.
     채팅에서 Claude 에게 '서술형 점검해줘'라고 하면 이 기록을 읽고 첨삭해 줘요. */
  function bkStem(w) {
    w = String(w || '').toLowerCase().trim();
    if (w.length > 4) w = w.replace(/(e|y|ies|es|ed|ing|s)$/, '');
    return w;
  }
  function bkUsed(text, w) {
    var t = ' ' + String(text || '').toLowerCase().replace(/[’']/g, "'") + ' ';
    var parts = String(w || '').toLowerCase().split(/\s+/).filter(function (x) { return x && !/^(a|an|the|to|of|sb|sth|one's|~)$/.test(x); });
    if (!parts.length) return true;
    return parts.every(function (p) { var st = bkStem(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return new RegExp('[^a-z]' + st).test(t); });
  }
  function bkCheck(W, text) {
    var words = (String(text).match(/[A-Za-z][A-Za-z'’-]*/g) || []).length, t = String(text).trim();
    var used = W.words.map(function (x) { return bkUsed(t, x.w || x.word); });
    var ends = (t.match(/[.!?](\s|$)/g) || []).length;
    return { used: used, n: words, inRange: words >= (W.min || 1) && words <= (W.max || 99), one: ends === 1 && /[.!?]$/.test(t), cap: /^[A-Z]/.test(t) };
  }
  function bkWriteCard(r, W) {
    var card = el('div', 'bk-item bk-write'), saved = bkWriteMark(r);
    var head = el('div', 'bk-head'); head.appendChild(el('b', '', '주제문 요약 서술형'));
    var meta = el('span', 'bk-meta'); meta.appendChild(el('span', 'bk-chip', W.label || W.key)); head.appendChild(meta); card.appendChild(head);
    card.appendChild(el('p', 'bk-tip', (W.label || '위') + ' 지문의 주제를 영어 한 문장으로 요약해 쓰세요. 아래 단어를 모두 쓰고, 필요하면 형태를 바꿔도 돼요' +
      (W.min ? ' (' + W.min + '~' + W.max + '단어)' : '') + '.'));
    var wd = el('div', 'bk-words'); wd.appendChild(el('span', 'bk-wl', '핵심 어휘'));
    W.words.forEach(function (w) { var c = el('span', 'bk-w'), e = el('b', '', w.w || w.word || ''); e.setAttribute('lang', 'en'); c.appendChild(e); c.appendChild(document.createTextNode(' ' + (w.ko || ''))); wd.appendChild(c); });
    card.appendChild(wd);
    var ta = el('textarea', 'field bk-ta'); ta.rows = 3; ta.setAttribute('lang', 'en'); ta.setAttribute('aria-label', '주제문 요약 영작');
    ta.placeholder = 'In short, …'; ta.spellcheck = false; ta.autocapitalize = 'sentences';
    if (saved && saved.text) ta.value = saved.text;
    var cnt = el('p', 'bk-cnt muted');
    function count() { var n = (ta.value.match(/[A-Za-z][A-Za-z'’-]*/g) || []).length; cnt.textContent = n + '단어' + (W.min ? ' / ' + W.min + '~' + W.max + '단어' : ''); }
    ta.addEventListener('input', count); count();
    card.appendChild(ta); card.appendChild(cnt);
    var go = el('button', 'btn primary', saved && saved.text ? '다시 제출하기' : '제출하고 점검하기'); go.type = 'button';
    var res = el('div', 'bk-wres');
    card.appendChild(el('div', 'center-actions tight')).appendChild(go);
    card.appendChild(res);
    function show(text, self) {
      var c = bkCheck(W, text); res.textContent = '';
      var ul = el('ul', 'bk-checks');
      function line(ok, t) { var li = el('li', ok ? 'ok' : 'no'); li.appendChild(el('span', 'mk', ok ? '✓' : '✗')); li.appendChild(document.createTextNode(t)); ul.appendChild(li); }
      var miss = W.words.filter(function (_, i) { return !c.used[i]; }).map(function (x) { return x.w || x.word; });
      line(!miss.length, miss.length ? '빠진 핵심 어휘: ' + miss.join(', ') : '핵심 어휘를 모두 썼어요');
      line(c.inRange, c.n + '단어' + (W.min ? (c.inRange ? '' : ' — ' + W.min + '~' + W.max + '단어로 맞춰요') : ''));
      line(c.one, c.one ? '한 문장이에요' : '마침표가 하나인 한 문장으로 써요');
      line(c.cap, c.cap ? '대문자로 시작했어요' : '첫 글자는 대문자로 써요');
      res.appendChild(el('p', 'bk-rq', '자동 점검 (단어 형태는 대략만 봐요)')); res.appendChild(ul);
      var md = el('div', 'bk-model');
      md.appendChild(el('p', 'bk-rq', '모범 답안'));
      var mp = el('p', 'bk-model-en', W.model || ''); mp.setAttribute('lang', 'en'); md.appendChild(mp);
      if (W.ko) md.appendChild(el('p', 'muted', '주제: ' + W.ko));
      res.appendChild(md);
      res.appendChild(el('p', 'bk-rq', '모범 답안과 견줘 보고 하나를 골라요'));
      var row = el('div', 'chips');
      [['good', '뜻이 같아요'], ['close', '조금 달라요'], ['retry', '다시 써 볼래요']].forEach(function (p) {
        var b = el('button', 'chip-btn', p[1]); b.type = 'button'; b.setAttribute('aria-pressed', self === p[0] ? 'true' : 'false');
        b.addEventListener('click', function () {
          row.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
          var m = marksFor(r.date, true); if (m.write) { m.write.self = p[0]; saveMark(r.date); }
          if (p[0] === 'retry') { ta.focus(); ta.select(); }
        });
        row.appendChild(b);
      });
      res.appendChild(row);
      res.appendChild(el('p', 'muted bk-ask', '더 자세한 첨삭은 Claude 채팅에서 "서술형 점검해줘"라고 하면 받아요.'));
    }
    go.addEventListener('click', function () {
      var text = ta.value.replace(/\s+/g, ' ').trim();
      if ((text.match(/[A-Za-z]+/g) || []).length < 3) { toast('영어로 한 문장을 써 주세요'); ta.focus(); return; }
      var c = bkCheck(W, text), m = marksFor(r.date, true), prev = m.write && m.write.key === W.key ? m.write : null;
      m.write = { key: W.key, label: W.label || W.key, text: text, check: { used: c.used.filter(Boolean).length + '/' + c.used.length, n: c.n, one: c.one },
        self: null, tries: (prev && prev.tries || 0) + 1, at: new Date().toISOString() };
      saveMark(r.date); go.textContent = '다시 제출하기'; show(text, null); bkAfter();
    });
    if (saved && saved.text) show(saved.text, saved.self);
    return card;
  }
  /* ---------- 오늘의 문제: 아침 읽기처럼 따로 들어가서 한 문제씩 풀어요 ----------
     처음(start) → 한 문제씩(solve) → 다 풀었어요(done). 지문은 book/text.bin(사진과 같은 열쇠로 잠금)을 풀어서 글로 보여 줘요.
     text.bin 의 문항: { src, q, lead, p:[문단], given, parts:{A,B,C}, box, notes, opts:[5], same }
       p 안의 [[①|worse]] 는 밑줄 친 낱말, [[_]] 는 빈칸. same 이 있으면 그 문항의 지문을 같이 써요(5장 장문).
     지문 속 단어를 누르면 뜻(단어장·읽기에서 아는 경우)과 그 문장이 나오고, '모르는 단어로 저장'하면
     문장째 marks[오늘].unknown 에 들어가요(드라이브 readmarks 로 올라가서 다음 날 아침 단어장에 들어가요). */
  var BK = { stage: 'start', i: 0, date: '' }, bkText = null, bkTextP = null, bkTextK = '', bkCur = null;
  function bkTextLoad(man, k) {
    if (!man || !man.text || !k || !window.TextDecoder) return Promise.resolve(null);
    if (bkText && bkTextK === k) return Promise.resolve(bkText);
    if (!bkTextP || bkTextK !== k) {
      bkTextK = k;
      bkTextP = Promise.all([
        fetch('book/' + man.text).then(function (res) { if (!res.ok) throw new Error('글 없음'); return res.arrayBuffer(); }),
        bkCryptoKey(k)
      ]).then(function (x) {
        var buf = new Uint8Array(x[0]);
        return crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, x[1], buf.slice(12));
      }).then(function (plain) {
        bkText = JSON.parse(new TextDecoder().decode(plain)).items || {};
        return bkText;
      }).catch(function () { bkTextP = null; return null; });
    }
    return bkTextP;
  }
  function bkExtras(B) {
    var extra = [];
    if (Array.isArray(B.bonus) && B.bonus.length) extra.push({ stage: B.stage, items: B.bonus });
    (Array.isArray(B.more) ? B.more : []).forEach(function (g) { if (g && Array.isArray(g.items) && g.items.length) extra.push(g); });
    return extra;
  }
  function bkShown(r, extra) {
    var bm = bkMarks(r.date), shown = 0;
    extra.forEach(function (g, i) { if (g.items.some(function (it) { return bm[bkKey(it)]; })) shown = i + 1; });
    try { shown = Math.max(shown, Number(localStorage.getItem('mb-bk-more:' + r.date)) || 0); } catch (e) {}
    return Math.min(shown, extra.length);
  }
  /* 푸는 차례: 오늘 문항 → 주제문 영작 → 더 풀기로 연 묶음 */
  function bkSeq(r) {
    var B = r.book, seq = B.items.map(function (it) { return { it: it, bonus: false }; });
    if (bkWrite(r)) seq.push({ write: bkWrite(r) });
    var extra = bkExtras(B), shown = bkShown(r, extra);
    for (var g = 0; g < shown; g++) extra[g].items.forEach(function (it) { seq.push({ it: it, bonus: true, group: g }); });
    return seq;
  }
  function bkEntryState(r, e) {
    if (e.write) { var wm = bkWriteMark(r); return wm && wm.text ? 'done' : ''; }
    var m = bkMarks(r.date)[bkKey(e.it)];
    return m && m.status ? m.status : '';
  }
  function bkStage(s) {
    BK.stage = s;
    ['start', 'solve', 'done'].forEach(function (x) { $('bk-stage-' + x).hidden = x !== s; });
    hideWord();
  }
  function bkGo(i) {
    var r = bkCur && bkCur.r; if (!r) return;
    var seq = bkSeq(r);
    if (i >= seq.length) { bkStage('done'); bkRenderDone(); window.scrollTo(0, 0); return; }
    BK.i = Math.max(0, i); bkStage('solve'); bkRenderQ();
    window.scrollTo(0, 0);
  }
  function bkDots() {
    var r = bkCur && bkCur.r, box = $('bk-dots'); if (!r || !box || BK.stage !== 'solve') return;
    var seq = bkSeq(r); box.textContent = '';
    seq.forEach(function (e, i) {
      var d = el('i', i === BK.i ? 'cur' : (bkEntryState(r, e) ? 'done' : ''));
      box.appendChild(d);
    });
    box.setAttribute('aria-label', seq.length + '개 중 ' + (BK.i + 1) + '번째');
    $('bk-pos').textContent = (BK.i + 1) + ' / ' + seq.length;
    var nx = $('bk-next'), cur = seq[BK.i], st = cur && bkEntryState(r, cur);
    nx.textContent = BK.i >= seq.length - 1 ? '다 풀었어요' : '다음';
    nx.classList.toggle('outline', !st); nx.classList.toggle('primary', !!st);
    $('bk-prev').style.visibility = BK.i > 0 ? 'visible' : 'hidden';
  }

  /* ----- 지문 그리기 ----- */
  var BK_TOK = /\[\[_\]\]|\[\[([^|\]]+)\|([^\]]+)\]\]/g;
  function bkWordSpans(parent, text) {
    String(text).split(/([A-Za-z][A-Za-z'’-]*)/).forEach(function (x, i) {
      if (!x) return;
      if (i % 2) parent.appendChild(el('span', 'pw', x)); else parent.appendChild(document.createTextNode(x));
    });
  }
  function bkRich(text) {
    var frag = document.createDocumentFragment(), last = 0, m;
    BK_TOK.lastIndex = 0;
    while ((m = BK_TOK.exec(text))) {
      if (m.index > last) bkWordSpans(frag, text.slice(last, m.index));
      if (m[0] === '[[_]]') { var bl = el('span', 'bk-blank', '     '); bl.setAttribute('aria-label', '빈칸'); frag.appendChild(bl); }
      else {
        var u = el('span', 'bk-ul');
        u.appendChild(el('span', 'bk-ulno', m[1])); u.appendChild(document.createTextNode(' '));
        bkWordSpans(u, m[2]); frag.appendChild(u);
      }
      last = BK_TOK.lastIndex;
    }
    if (last < text.length) bkWordSpans(frag, text.slice(last));
    return frag;
  }
  function bkPassage(t) {
    var box = el('div', 'bk-pass'); box.setAttribute('lang', 'en');
    if (t.given) { var gv = el('div', 'bk-given'); var gp = el('p'); gp.appendChild(bkRich(t.given)); gv.appendChild(gp); box.appendChild(gv); }
    (t.p || []).forEach(function (para) { var p = el('p'); p.appendChild(bkRich(para)); box.appendChild(p); });
    if (t.parts) ['A', 'B', 'C'].forEach(function (k) {
      if (!t.parts[k]) return;
      var d = el('div', 'bk-part'); d.appendChild(el('b', 'bk-plabel', '(' + k + ')'));
      var p = el('p'); p.appendChild(bkRich(t.parts[k])); d.appendChild(p); box.appendChild(d);
    });
    if (t.notes && t.notes.length) {
      var n = el('div', 'bk-notes'); n.setAttribute('lang', 'ko');
      t.notes.forEach(function (x) { n.appendChild(el('span', '', x)); }); box.appendChild(n);
    }
    if (t.box) {
      var bx = el('div', 'bk-box');
      t.box.split(/(\([AB]\))/).forEach(function (x) {
        if (!x) return;
        if (/^\([AB]\)$/.test(x)) {
          var g = el('span', 'bk-gap'); g.setAttribute('data-g', x.charAt(1));
          g.appendChild(el('b', '', x)); g.appendChild(el('span', 'bk-gapw', '    '));
          bx.appendChild(g);
        } else bkWordSpans(bx, x);
      });
      box.appendChild(bx);
    }
    return box;
  }
  /* 누른 단어가 든 문장(밑줄 번호·빈칸은 정리해서) */
  function bkSentence(node) {
    var p = node.closest('p, .bk-box'); if (!p) return '';
    var rg = document.createRange(); rg.setStart(p, 0); rg.setEnd(node, 0);
    var all = p.textContent, at = rg.toString().length, a = 0, b = all.length, re = /[.!?][”’"]?\s+(?=[“"‘(]?[A-Z])/g, m;
    while ((m = re.exec(all))) { var end = m.index + m[0].length; if (end <= at) a = end; else { b = m.index + m[0].trimEnd().length; break; } }
    return all.slice(a, b).replace(/[①②③④⑤]\s?/g, '').replace(/\(([a-e])\)\s/g, '').replace(/ +/g, '_____').replace(/\s+/g, ' ').trim();
  }

  /* ----- 단어 뜻 찾기: 문항 단어 → 단어장 → 읽기 gloss → 내가 적은 뜻 ----- */
  function lemmaCands(w) {
    w = String(w || '').toLowerCase().replace(/’/g, "'").replace(/'s$/, '');
    var c = [w];
    function add(x) { if (x && x.length > 1 && c.indexOf(x) === -1) c.push(x); }
    if (/ies$/.test(w)) add(w.slice(0, -3) + 'y');
    if (/ied$/.test(w)) add(w.slice(0, -3) + 'y');
    if (/es$/.test(w)) add(w.slice(0, -2));
    if (/s$/.test(w)) add(w.slice(0, -1));
    if (/ed$/.test(w)) { add(w.slice(0, -2)); add(w.slice(0, -1)); }
    if (/ing$/.test(w)) { add(w.slice(0, -3)); add(w.slice(0, -3) + 'e'); }
    if (/ly$/.test(w)) add(w.slice(0, -2));
    c.slice().forEach(function (x) { if (/([b-df-hj-np-tv-z])\1$/.test(x)) add(x.slice(0, -1)); });
    return c;
  }
  var wDict = null, wDictSig = '';
  function wordDict() {
    var sig = readings.length + ':' + ((R && R.wordbook) || []).length;
    if (wDict && wDictSig === sig) return wDict;
    wDict = {}; wDictSig = sig;
    function put(k, v) { if (k && v && v.ko) wDict[String(k).toLowerCase()] = v; }
    readings.slice().reverse().forEach(function (r) {
      var B = r.book; if (!B) return;
      [].concat(B.items || [], B.bonus || []).forEach(function (it) { (it.words || []).forEach(function (x) { put(x.w || x.word, { lemma: x.w || x.word, ko: x.ko || '' }); }); });
    });
    readings.slice().reverse().forEach(function (r) {
      Object.keys(r.gloss || {}).forEach(function (k) { var g = r.gloss[k]; if (g) put(k, { lemma: k, ko: g.ko || '', parts: g.parts || '', note: g.note || '' }); });
    });
    ((R && R.wordbook) || []).forEach(function (x) { if (x && x.word) put(x.word, { lemma: x.word, ko: x.ko || '', parts: x.parts || '' }); });
    return wDict;
  }
  function wordInfo(w, it) {
    var c = lemmaCands(w), d = wordDict(), words = it && Array.isArray(it.words) ? it.words : [];
    for (var i = 0; i < c.length; i++) {
      var hit = words.filter(function (x) { return String(x.w || x.word || '').toLowerCase() === c[i]; })[0];
      if (hit && hit.ko) return { lemma: hit.w || hit.word, ko: hit.ko };
      if (d[c[i]]) return d[c[i]];
    }
    var mine = wStudy()[String(w).toLowerCase()];
    if (mine && mine.ko) return { lemma: w, ko: mine.ko, mine: true };
    return null;
  }
  function sentWithWord(parent, sentence, word) {
    var s = String(sentence || ''), i = s.toLowerCase().indexOf(String(word).toLowerCase());
    if (i < 0) { parent.appendChild(document.createTextNode(s)); return parent; }
    parent.appendChild(document.createTextNode(s.slice(0, i)));
    parent.appendChild(el('b', '', s.slice(i, i + word.length)));
    parent.appendChild(document.createTextNode(s.slice(i + word.length)));
    return parent;
  }
  /* ----- 모르는 단어: 모든 날의 marks[날짜].unknown 을 모아요. 외웠는지·내가 적은 뜻은 store.wstudy ----- */
  function wStudy() { if (!store.wstudy || typeof store.wstudy !== 'object') store.wstudy = {}; return store.wstudy; }
  function unkAll() {
    var out = {}, ms = store.marks || {};
    Object.keys(ms).sort().forEach(function (d) {
      ((ms[d] && ms[d].unknown) || []).forEach(function (u) {
        var w = String(u.word || '').trim(); if (!w) return;
        var k = w.toLowerCase(), prev = out[k];
        var src = u.src || (/^book:/.test(u.articleId || '') ? u.articleId.slice(5) : (function () { var dd = parseYmd(d); return (dd.getMonth() + 1) + '/' + dd.getDate() + ' 아침 읽기'; })());
        out[k] = { word: w, k: k, sentence: u.sentence || (prev && prev.sentence) || '', src: src, date: d, at: u.at || d };
      });
    });
    var st = wStudy();
    return Object.keys(out).map(function (k) { var x = out[k]; x.st = st[k] || {}; return x; })
      .filter(function (x) { return !x.st.hide; })
      .sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  }
  function unkHas(w) { return unkAll().some(function (x) { return x.k === String(w).toLowerCase(); }); }
  function unkSave(w, sentence, articleId, label) {
    var d = ymd(new Date()), m = marksFor(d, true), k = String(w).toLowerCase();
    if (!m.unknown.some(function (u) { return String(u.word).toLowerCase() === k; }))
      m.unknown.push({ word: w, sentence: sentence, articleId: articleId, src: label, at: new Date().toISOString() });
    var st = wStudy(); if (st[k] && st[k].hide) delete st[k].hide;
    saveMark(d);
  }
  /* 단어 카드에서 바로 빼기: 그 단어가 들어간 날의 기록에서 모두 빼요. */
  function unkRemove(w) {
    var k = String(w).toLowerCase(), ms = store.marks || {};
    Object.keys(ms).forEach(function (d) {
      var m = ms[d]; if (!m || !Array.isArray(m.unknown)) return;
      var n = m.unknown.length;
      m.unknown = m.unknown.filter(function (u) { return String(u.word || '').toLowerCase() !== k; });
      if (m.unknown.length !== n) saveMark(d);
    });
  }
  function bkShowWord(node, it) {
    var w = node.textContent.replace(/[’']s$/, ''), info = wordInfo(w, it), sent = bkSentence(node);
    $('wc-w').textContent = w;
    $('wc-k').hidden = false; $('wc-k').textContent = info ? info.ko + (info.lemma && info.lemma.toLowerCase() !== w.toLowerCase() ? '  (' + info.lemma + ')' : '') : '뜻을 아직 몰라요';
    $('wc-p').textContent = info && info.parts || ''; $('wc-p').hidden = !(info && info.parts);
    $('wc-n').textContent = info ? (info.note || '') : (OWNER ? '저장해 두면 다음 날 아침 단어장에 뜻이 들어가요.' : '저장해 두고 모르는 단어 화면에서 뜻을 적어 둘 수 있어요.');
    $('wc-n').hidden = !$('wc-n').textContent;
    var ws = $('wc-s'); ws.textContent = ''; sentWithWord(ws, sent, w); ws.hidden = !sent;
    var label = it.label || bkKey(it);
    openCard(node, w, '모르는 단어로 저장', { sentence: true, saved: unkHas(w), save: function () {
      unkSave(w, sent, 'book:' + bkKey(it), label);
      bkMarkSaved(node.closest('.bk-pass'));
    }, remove: function () {
      unkRemove(w);
      bkMarkSaved(node.closest('.bk-pass'));
    } });
  }
  function bkMarkSaved(box) {
    if (!box) return;
    var set = {}; unkAll().forEach(function (x) { set[x.k] = 1; });
    box.querySelectorAll('.pw').forEach(function (n) { n.classList.toggle('saved', !!set[n.textContent.replace(/[’']s$/, '').toLowerCase()]); });
  }
  function bkReasonRow(r, key) {
    var wrap = el('div', 'bk-reason'), cur = (bkMarks(r.date)[key] || {}).reason;
    wrap.appendChild(el('p', 'bk-rq', '어디서 막혔어요? 하나만 골라 주세요'));
    var row = el('div', 'chips');
    BK_REASONS.forEach(function (t) {
      var c = el('button', 'chip-btn', t); c.type = 'button'; c.setAttribute('aria-pressed', cur === t ? 'true' : 'false');
      c.addEventListener('click', function () {
        row.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === c ? 'true' : 'false'); });
        var m = marksFor(r.date, true); if (m.book[key]) { m.book[key].reason = t; saveMark(r.date); }
      });
      row.appendChild(c);
    });
    wrap.appendChild(row);
    return wrap;
  }
  function bkRec(r, it, bonus, data) {
    var key = bkKey(it), m = marksFor(r.date, true), prev = m.book[key] || {};
    m.book[key] = { label: it.label || key, status: data.status, picked: data.picked === undefined ? null : data.picked,
      reason: data.status === 'correct' || data.status === 'done' ? null : (prev.reason || null), bonus: !!bonus, at: new Date().toISOString() };
    saveMark(r.date); bkAfter();
  }
  function bkTextOf(it) {
    var t = bkText && bkText[bkKey(it)]; if (!t) return null;
    if (t.same && bkText[t.same]) { var s = bkText[t.same]; t = Object.assign({}, s, { q: t.q, opts: t.opts, src: t.src || s.src }); }
    return t;
  }
  function bkPicFor(it) {
    var man = bkCur && bkCur.man, files = man && man.items && man.items[bkKey(it)];
    return files && files.length ? { files: files, key: bkCur.k, zoom: man.zoom || [], shared: false } : null;
  }
  /* 글로 된 한 문항 */
  function bkTextCard(r, e, t) {
    var it = e.it, key = bkKey(it), saved = bkMarks(r.date)[key] || null;
    var card = el('div', 'bk-solve');
    var head = el('div', 'bk-head');
    head.appendChild(el('b', '', it.label || key));
    var meta = el('span', 'bk-meta');
    if (e.bonus) meta.appendChild(el('span', 'bk-chip', '더 풀기'));
    if (it.page) meta.appendChild(el('span', 'bk-chip', String(it.page).replace(/쪽$/, '') + '쪽'));
    if (t.src) meta.appendChild(el('span', 'bk-chip', t.src.replace(/학년도 /, '년 ').replace(/^20/, '')));
    head.appendChild(meta); card.appendChild(head);
    if (it.tip) card.appendChild(el('p', 'bk-tip', it.tip));
    if (Array.isArray(it.words) && it.words.length) {
      var wd = el('div', 'bk-words'); wd.appendChild(el('span', 'bk-wl', '풀기 전에 볼 단어'));
      it.words.forEach(function (w) {
        var c = el('span', 'bk-w'), b = el('b', '', w.w || w.word || ''); b.setAttribute('lang', 'en');
        c.appendChild(b); c.appendChild(document.createTextNode(' ' + (w.ko || ''))); wd.appendChild(c);
      });
      card.appendChild(wd);
    }
    if (t.lead) card.appendChild(el('p', 'bk-lead', t.lead));
    card.appendChild(el('p', 'bk-stem', t.q || ''));
    card.appendChild(el('p', 'bk-tap', '모르는 단어를 누르면 뜻과 문장이 나와요. 저장하면 문장째 모아 둬요.'));
    var pass = bkPassage(t); card.appendChild(pass);
    pass.addEventListener('click', function (ev) {
      var n = ev.target.closest && ev.target.closest('.pw'); if (!n || !pass.contains(n)) return;
      if (String(window.getSelection ? window.getSelection() : '').trim()) return;
      if (wordBtn === n) hideWord(); else bkShowWord(n, it);
    });
    bkMarkSaved(pass);
    var opts = el('div', 'opts bk-opts'), btns = [], fb = el('div', 'bk-fb');
    var idk = el('button', 'idk', '모르겠어요'); idk.type = 'button';
    function fill() {
      var a = BK_NUM.indexOf(it.answer), o = a >= 0 && t.opts ? String(t.opts[a] || '') : '', parts = o.split(/\s*…+\s*/);
      if (parts.length < 2) return;
      pass.querySelectorAll('.bk-gap').forEach(function (g) { g.querySelector('.bk-gapw').textContent = parts[g.getAttribute('data-g') === 'A' ? 0 : 1]; g.classList.add('filled'); });
    }
    function reveal(pick, status) {
      btns.forEach(function (b) {
        var v = b.getAttribute('data-v'); b.disabled = true;
        if (v === it.answer) b.classList.add('right');
        if (status === 'wrong' && v === pick) b.classList.add('wrong');
      });
      idk.disabled = true; if (status === 'unknown') idk.classList.add('picked');
      var ok = status === 'correct', f = el('p', 'fb ' + (ok ? 'ok' : 'no'));
      f.appendChild(el('b', '', ok ? '맞았어요' : '정답은 ' + it.answer));
      if (it.why) f.appendChild(document.createTextNode(it.why));
      fb.textContent = ''; fb.appendChild(f);
      if (!ok) fb.appendChild(bkReasonRow(r, key));
      fill();
    }
    (t.opts || []).forEach(function (o, i) {
      var v = BK_NUM[i], b = el('button', 'bk-opt'); b.type = 'button'; b.setAttribute('data-v', v);
      b.appendChild(el('span', 'bk-on', v));
      var tx = el('span', 'bk-ot', o); tx.setAttribute('lang', 'en'); b.appendChild(tx);
      b.addEventListener('click', function () {
        if (!it.answer) return;
        var st = v === it.answer ? 'correct' : 'wrong'; reveal(v, st); bkRec(r, it, e.bonus, { picked: v, status: st });
      });
      opts.appendChild(b); btns.push(b);
    });
    idk.addEventListener('click', function () { reveal(null, 'unknown'); bkRec(r, it, e.bonus, { picked: null, status: 'unknown' }); });
    card.appendChild(opts); card.appendChild(idk); card.appendChild(fb);
    if (saved && saved.status) reveal(saved.picked, saved.status);
    var pic = bkPicFor(it);
    if (pic) {
      var holder = el('div', 'bk-picbox'), tg = el('button', 'text-btn small', '사진으로 보기'); tg.type = 'button';
      tg.addEventListener('click', function () {
        if (!holder.firstChild) holder.appendChild(bkImages(pic.files, pic.key, pic.zoom));
        holder.hidden = !holder.hidden; tg.textContent = holder.hidden ? '사진으로 보기' : '사진 접기';
      });
      holder.hidden = true;
      var row = el('div', 'center-actions tight'); row.appendChild(tg);
      card.appendChild(row); card.appendChild(holder);
    }
    return card;
  }
  /* 주제문 영작: 지문이 글로 있으면 접어 둔 채 같이 보여 줘요 */
  function bkWriteScreen(r, W) {
    var wrap = el('div', 'bk-wwrap');
    var keys = [W.key, String(W.key || '').replace(/~.*$/, ''), String(W.key || '').replace(/^(\d+)-(\d+).*$/, '$1-$2')];
    var t = null; for (var i = 0; i < keys.length && !t; i++) if (bkText && bkText[keys[i]]) t = bkTextOf({ key: keys[i] });
    if (t) {
      var det = el('details', 'fold bk-wpass');
      var sm = el('summary'); sm.appendChild(el('span', '', (W.label || '') + ' 지문 다시 보기')); det.appendChild(sm);
      var pass = bkPassage(t); det.appendChild(pass);
      pass.addEventListener('click', function (ev) {
        var n = ev.target.closest && ev.target.closest('.pw'); if (!n) return;
        if (wordBtn === n) hideWord(); else bkShowWord(n, { key: keys[0], label: W.label, words: W.words });
      });
      wrap.appendChild(det);
    }
    wrap.appendChild(bkWriteCard(r, W));
    return wrap;
  }
  function bkRenderQ() {
    var r = bkCur && bkCur.r, box = $('bk-q'); if (!r || !box) return;
    var seq = bkSeq(r), e = seq[BK.i]; box.textContent = '';
    if (!e) { bkGo(seq.length); return; }
    if (e.write) box.appendChild(bkWriteScreen(r, e.write));
    else {
      var t = e.it.kind === 'self' ? null : bkTextOf(e.it);
      box.appendChild(t ? bkTextCard(r, e, t) : bookItem(r, e.it, e.bonus, bkPicFor(e.it)));
    }
    bkDots();
  }
  function bkStartBtn(label, fn, cls) { var b = el('button', 'btn ' + (cls || 'primary lg'), label); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function bkWordsLink() {
    var n = unkAll().filter(function (x) { return !x.st.known; }).length;
    var a = el('a', 'text-btn', '모르는 단어' + (n ? ' ' + n + '개' : '')); a.href = '#words'; return a;
  }
  function bkRenderStart() {
    var r = bkCur && bkCur.r, box = $('bk-start'); if (!box) return;
    box.textContent = '';
    if (!r) {
      $('bk-kicker').textContent = ''; $('bk-h').textContent = '오늘의 문제'; $('bk-sub').textContent = '';
      box.appendChild(el('p', 'muted center bk-empty', bookPaused()
        ? '오늘의 문제는 잠시 쉬고 있어요. 다시 시작하면 아직 안 푼 문제부터 이어서 나와요.'
        : '추천 문제가 아직 없어요. 평일 아침 읽기와 함께 골라 둬요.'));
      var lk = el('div', 'quiet-row'); lk.appendChild(bkWordsLink()); box.appendChild(lk);
      return;
    }
    var B = r.book, s = bkState(r), seq = bkSeq(r);
    $('bk-kicker').textContent = dayLabel(parseYmd(r.date)) + (B.stage ? ' · ' + B.stage : '');
    $('bk-h').textContent = B.mode === 'review' ? '다시 풀기' : '오늘의 문제';
    $('bk-sub').textContent = s.items + '문제' + (s.write ? '와 주제문 영작' : '') + (bkPages(B.items) ? ' · ' + bkPages(B.items) : '') + ' · 약 ' + Math.max(5, s.n * 5) + '분';
    var ring = el('div', 'bk-ring'); ring.style.setProperty('--p', String(Math.round(s.done / Math.max(1, s.n) * 100)));
    ring.appendChild(el('span', '', s.done + '/' + s.n)); box.appendChild(ring);
    if (B.note) box.appendChild(el('p', 'bk-note', B.note));
    var first = 0; while (first < seq.length && bkEntryState(r, seq[first])) first++;
    if (s.done >= s.n) {
      box.appendChild(bkStartBtn('결과 보기', function () { bkGo(seq.length); }));
      box.appendChild(bkStartBtn('처음부터 다시 보기', function () { bkGo(0); }, 'text-btn'));
    } else box.appendChild(bkStartBtn(s.done ? '이어서 풀기' : '풀기 시작', function () { bkGo(Math.min(first, seq.length - 1)); }));
    if (!bkCur.text) box.appendChild(el('p', 'muted center bk-wait', bkCur.loading ? '지문을 준비하는 중…' : '지문 글을 열지 못해서 사진으로 보여 줘요.'));
    box.appendChild(el('p', 'muted center bk-how', '한 문제씩 화면이 넘어가요. 지문 속 모르는 단어를 누르면 문장째 저장돼요.'));
    var lk2 = el('div', 'quiet-row'); lk2.appendChild(bkWordsLink()); box.appendChild(lk2);
  }
  function bkRenderDone() {
    var r = bkCur && bkCur.r; if (!r) return;
    var seq = bkSeq(r), s = bkState(r), rows = $('bk-rows'), acts = $('bk-acts');
    rows.textContent = ''; acts.textContent = '';
    var left = seq.filter(function (e) { return !bkEntryState(r, e); }).length;
    var allSelf = r.book.items.every(function (it) { return it.kind === 'self' || !it.answer; });
    $('bk-done-h').textContent = left ? '아직 ' + left + '개 남았어요' : '다 풀었어요';
    var right = seq.filter(function (e) { return !e.write && bkEntryState(r, e) === 'correct'; }).length;
    var tried = seq.filter(function (e) { return !e.write && e.it.answer && e.it.kind !== 'self'; }).length;
    $('bk-result').textContent = allSelf && !tried ? '오늘 몫을 확인했어요' : tried + '문제 중 ' + right + '문제 맞았어요' + (s.write ? (s.writeDone ? ' · 영작도 썼어요' : ' · 영작이 남았어요') : '');
    var MARK = { correct: ['✓', 'ok'], wrong: ['✕', 'no'], unknown: ['?', 'no'], done: ['✓', 'ok'], hard: ['!', 'no'] };
    seq.forEach(function (e, i) {
      var st = bkEntryState(r, e), b = el('button', 'bk-row'); b.type = 'button';
      if (e.write) {
        b.appendChild(el('span', 'bk-mk ' + (st ? 'ok' : 'wait'), st ? '✓' : '✎'));
        b.appendChild(el('span', 'bk-rl', '주제문 영작'));
        b.appendChild(el('span', 'bk-rr', st ? '썼어요' : '아직'));
      } else {
        var mk = MARK[st] || ['–', 'wait'], m = bkMarks(r.date)[bkKey(e.it)] || {};
        b.appendChild(el('span', 'bk-mk ' + mk[1], mk[0]));
        b.appendChild(el('span', 'bk-rl', (e.it.label || bkKey(e.it)) + (e.bonus ? ' · 더 풀기' : '')));
        b.appendChild(el('span', 'bk-rr', st === 'hard' ? '어려웠어요' : (m.reason || (st ? '' : '안 풀었어요'))));
      }
      b.addEventListener('click', function () { bkGo(i); });
      rows.appendChild(b);
    });
    var wi = -1; seq.forEach(function (e, i) { if (e.write && !bkEntryState(r, e)) wi = i; });
    if (wi >= 0) acts.appendChild(bkStartBtn('주제문 영작하기', function () { bkGo(wi); }));
    var extra = bkExtras(r.book), shown = bkShown(r, extra);
    if (shown < extra.length) acts.appendChild(bkStartBtn('한 묶음 더 풀기 (' + extra[shown].items.length + '문제)', function () {
      var at = bkSeq(r).length;
      try { localStorage.setItem('mb-bk-more:' + r.date, String(shown + 1)); } catch (e) {}
      bkGo(at);
    }, wi >= 0 ? 'outline' : 'primary lg'));
    else if (extra.length) acts.appendChild(el('p', 'muted center', '오늘 준비된 문제를 다 열었어요. 내일 아침에 이어서 나와요.'));
    if (!allSelf && right < tried) acts.appendChild(el('p', 'muted center', '틀린 문제는 일요일에 다시 나와요.'));
    var lk = el('div', 'quiet-row');
    lk.appendChild(bkStartBtn('문제 다시 보기', function () { bkGo(0); }, 'text-btn'));
    lk.appendChild(bkWordsLink());
    acts.appendChild(lk);
  }
  function renderBook() {
    var r = bookReading();
    if (!r || !r.book) { bkCur = { r: null }; bkStage('start'); bkRenderStart(); return; }
    if (BK.date !== r.date) { BK = { stage: bkState(r).done >= bkState(r).n ? 'done' : 'start', i: 0, date: r.date }; }
    var k = bkImgKey(r), turn = ++bkTurn;
    bkCur = { r: r, k: k, man: bkMan, text: bkText && bkTextK === k ? bkText : null, loading: true };
    var draw = function () {
      bkStage(BK.stage);
      if (BK.stage === 'solve') bkRenderQ(); else if (BK.stage === 'done') bkRenderDone(); else bkRenderStart();
    };
    if (bkCur.text && bkCur.man) { bkCur.loading = false; draw(); return; }
    draw();
    (k && window.crypto && crypto.subtle ? bkManifest() : Promise.resolve(null)).then(function (man) {
      return bkTextLoad(man, k).then(function (t) { return [man, t]; });
    }).then(function (x) {
      if (turn !== bkTurn) return;
      bkCur.man = x[0]; bkCur.text = x[1]; bkCur.loading = false;
      if (BK.stage === 'solve') bkRenderQ(); else if (BK.stage === 'start') bkRenderStart();
    });
  }
  if ($('bk-next')) {
    $('bk-next').addEventListener('click', function () { bkGo(BK.i + 1); });
    $('bk-prev').addEventListener('click', function () { if (BK.i > 0) bkGo(BK.i - 1); });
    $('bk-home').addEventListener('click', function () { bkStage('start'); bkRenderStart(); window.scrollTo(0, 0); });
  }

  /* ---------- 모르는 단어: 목록과 카드로 외우기 ---------- */
  var uw = { mode: 'list', f: 'learn', q: null, i: 0, open: false };
  try { uw.mode = localStorage.getItem('mb-uw-mode') === 'card' ? 'card' : 'list'; } catch (e) {}
  function uwSet(k, patch) {
    var st = wStudy(), x = st[k] || (st[k] = {});
    Object.keys(patch).forEach(function (p) { if (patch[p] === null) delete x[p]; else x[p] = patch[p]; });
    if (!Object.keys(x).length) delete st[k];
    saveStore();
  }
  function uwMeaning(x) { return wordInfo(x.word, null) || (x.st.ko ? { lemma: x.word, ko: x.st.ko, mine: true } : null); }
  function uwKoEditor(x, after) {
    var f = el('form', 'uw-ko-form'), inp = el('input', 'field'); inp.type = 'text'; inp.placeholder = '찾은 뜻을 적어 둬요'; inp.value = x.st.ko || '';
    inp.setAttribute('aria-label', x.word + ' 뜻 적기');
    var b = el('button', 'btn outline small', '저장'); b.type = 'submit';
    f.appendChild(inp); f.appendChild(b);
    f.addEventListener('submit', function (ev) { ev.preventDefault(); uwSet(x.k, { ko: inp.value.trim() || null }); x.st = wStudy()[x.k] || {}; after(); });
    return f;
  }
  function renderWords() {
    var all = unkAll(), learn = all.filter(function (x) { return !x.st.known; });
    $('uw-sub').textContent = all.length ? '저장한 단어 ' + all.length + '개 · 외우는 중 ' + learn.length + '개' : '';
    $('uw-m-list').setAttribute('aria-pressed', uw.mode === 'list' ? 'true' : 'false');
    $('uw-m-card').setAttribute('aria-pressed', uw.mode === 'card' ? 'true' : 'false');
    $('uw-list-box').hidden = uw.mode !== 'list'; $('uw-card-box').hidden = uw.mode !== 'card';
    if (uw.mode === 'list') uwList(all); else uwCard(learn);
  }
  function uwList(all) {
    var ul = $('uw-list'); ul.textContent = '';
    document.querySelectorAll('#uw-filter [data-f]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-f') === uw.f ? 'true' : 'false'); });
    var list = all.filter(function (x) { return uw.f === 'all' || (uw.f === 'known' ? x.st.known : !x.st.known); });
    if (!list.length) {
      ul.appendChild(el('li', 'muted center uw-empty', all.length ? (uw.f === 'known' ? '아직 외운 단어가 없어요.' : '다 외웠어요!')
        : '아직 저장한 단어가 없어요. 오늘의 문제나 아침 읽기에서 모르는 단어를 누르고 저장해 보세요.'));
      return;
    }
    list.forEach(function (x) {
      var li = el('li', 'uw-item' + (x.st.known ? ' known' : '')), top = el('div', 'uw-top');
      var w = el('b', 'uw-w', x.word); w.setAttribute('lang', 'en'); top.appendChild(w);
      var info = uwMeaning(x);
      top.appendChild(el('span', 'uw-ko' + (info ? '' : ' none'), info ? info.ko + (info.lemma && info.lemma.toLowerCase() !== x.k ? ' (' + info.lemma + ')' : '') : '뜻 아직 없음'));
      top.appendChild(el('span', 'bk-chip', x.src));
      li.appendChild(top);
      if (x.sentence) { var s = el('p', 'uw-s'); s.setAttribute('lang', 'en'); sentWithWord(s, x.sentence, x.word); li.appendChild(s); }
      var row = el('div', 'uw-acts');
      var kb = el('button', 'text-btn small', x.st.known ? '다시 외우기' : '외웠어요'); kb.type = 'button';
      kb.addEventListener('click', function () { uwSet(x.k, { known: x.st.known ? null : 1 }); renderWords(); });
      var eb = el('button', 'text-btn small', info && !info.mine ? '' : (x.st.ko ? '뜻 고치기' : '뜻 적기')); eb.type = 'button';
      eb.addEventListener('click', function () { if (li.querySelector('form')) return; li.appendChild(uwKoEditor(x, renderWords)); li.querySelector('input').focus(); });
      var hb = el('button', 'text-btn small', '빼기'); hb.type = 'button';
      hb.addEventListener('click', function () { uwSet(x.k, { hide: 1 }); toast(x.word + ' 을(를) 목록에서 뺐어요'); renderWords(); });
      row.appendChild(kb); if (eb.textContent) row.appendChild(eb); row.appendChild(hb);
      li.appendChild(row);
      ul.appendChild(li);
    });
  }
  function uwCard(learn) {
    var box = $('uw-card-box'); box.textContent = '';
    if (!learn.length) {
      box.appendChild(el('p', 'muted center uw-empty', unkAll().length ? '외울 단어를 다 외웠어요!' : '아직 저장한 단어가 없어요.'));
      return;
    }
    if (!uw.q) {
      uw.q = learn.slice().sort(function (a, b) { return ((a.st.seen || 0) - (b.st.seen || 0)) || (a.at < b.at ? 1 : -1); }).map(function (x) { return x.k; });
      uw.i = 0; uw.open = false;
    }
    if (uw.i >= uw.q.length) {
      box.appendChild(el('p', 'center uw-fin', '한 바퀴 다 봤어요'));
      var again = bkStartBtn('다시 하기', function () { uw.q = null; renderWords(); }); var row0 = el('div', 'center-actions'); row0.appendChild(again); box.appendChild(row0);
      return;
    }
    var x = learn.filter(function (y) { return y.k === uw.q[uw.i]; })[0];
    if (!x) { uw.i++; uwCard(learn); return; }
    var head = el('div', 'uw-chead');
    head.appendChild(el('span', 'muted', (uw.i + 1) + ' / ' + uw.q.length));
    var bar = el('div', 'uw-bar'), fillb = el('i'); fillb.style.width = Math.round(uw.i / uw.q.length * 100) + '%'; bar.appendChild(fillb);
    box.appendChild(head); box.appendChild(bar);
    var card = el('button', 'uw-card' + (uw.open ? ' open' : '')); card.type = 'button';
    card.setAttribute('aria-expanded', uw.open ? 'true' : 'false');
    card.appendChild(el('span', 'bk-chip', x.src + '에서'));
    var s = el('span', 'uw-cs'); s.setAttribute('lang', 'en'); sentWithWord(s, x.sentence || x.word, x.word); card.appendChild(s);
    var back = el('span', 'uw-back'), info = uwMeaning(x);
    var bw = el('b', 'uw-bw', info && info.lemma ? info.lemma : x.word); bw.setAttribute('lang', 'en'); back.appendChild(bw);
    back.appendChild(el('span', 'uw-bk', info ? info.ko : '뜻이 아직 없어요'));
    if (info && info.parts) back.appendChild(el('span', 'uw-bp', info.parts));
    card.appendChild(back);
    card.appendChild(el('span', 'uw-hint', uw.open ? '' : '문장을 보고 뜻을 떠올린 뒤 눌러 보세요'));
    card.addEventListener('click', function () { uw.open = !uw.open; renderWords(); });
    box.appendChild(card);
    if (uw.open && !info) box.appendChild(uwKoEditor(x, renderWords));
    var row = el('div', 'uw-judge');
    var no = el('button', 'btn outline lg uw-no', '아직 몰라요'); no.type = 'button';
    var yes = el('button', 'btn primary lg', '알아요'); yes.type = 'button';
    no.addEventListener('click', function () {
      uwSet(x.k, { seen: (x.st.seen || 0) + 1, miss: (x.st.miss || 0) + 1, at: new Date().toISOString() });
      if (uw.q.indexOf(x.k, uw.i + 1) === -1) uw.q.push(x.k);
      uw.i++; uw.open = false; renderWords();
    });
    yes.addEventListener('click', function () {
      uwSet(x.k, { seen: (x.st.seen || 0) + 1, known: 1, at: new Date().toISOString() });
      uw.i++; uw.open = false; renderWords();
    });
    row.appendChild(no); row.appendChild(yes); box.appendChild(row);
  }
  if ($('uw-m-list')) {
    ['list', 'card'].forEach(function (m) {
      $('uw-m-' + m).addEventListener('click', function () { uw.mode = m; uw.open = false; try { localStorage.setItem('mb-uw-mode', m); } catch (e) {} renderWords(); });
    });
    document.querySelectorAll('#uw-filter [data-f]').forEach(function (b) { b.addEventListener('click', function () { uw.f = b.getAttribute('data-f'); renderWords(); }); });
    viewHooks.words = function () { uw.q = null; renderWords(); };
  }

  /* 문제 사진: 저장소 book/ 폴더의 사진은 잠겨 있어요(AES-GCM). 열쇠는 아침 읽기 파일의 book.imgKey 로 오고,
     한 번 받으면 store.bookImgKey 에 보관해요(드라이브로 같이 올라가요). */
  var bkTurn = 0, bkMan = null, bkManP = null, bkKeyP = null, bkKeyRaw = '', bkUrls = {};
  function bkImgKey(r) {
    var k = r && r.book && r.book.imgKey;
    if (k && store.bookImgKey !== k) { store.bookImgKey = k; saveStore(); }
    return k || store.bookImgKey || '';
  }
  function bkManifest() {
    if (bkMan) return Promise.resolve(bkMan);
    if (!bkManP) {
      bkManP = fetch('book/index.json', { cache: 'no-cache' })
        .then(function (res) { if (!res.ok) throw new Error('목록 없음'); return res.json(); })
        .then(function (j) { bkMan = j; return j; })
        .catch(function () { bkManP = null; return null; });
    }
    return bkManP;
  }
  function bkBytes(b64) {
    b64 = String(b64).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bkCryptoKey(k) {
    if (!bkKeyP || bkKeyRaw !== k) { bkKeyRaw = k; bkKeyP = crypto.subtle.importKey('raw', bkBytes(k), 'AES-GCM', false, ['decrypt']); }
    return bkKeyP;
  }
  function bkImage(file, k) {
    if (bkUrls[file]) return Promise.resolve(bkUrls[file]);
    return Promise.all([
      fetch('book/' + file).then(function (res) { if (!res.ok) throw new Error('사진 없음'); return res.arrayBuffer(); }),
      bkCryptoKey(k)
    ]).then(function (x) {
      var buf = new Uint8Array(x[0]);
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, x[1], buf.slice(12));
    }).then(function (plain) {
      var url = URL.createObjectURL(new Blob([plain], { type: (bkMan && bkMan.type) || 'image/webp' }));
      bkUrls[file] = url;
      return url;
    });
  }
  function bkImages(files, k, zoom) {
    var box = el('div', 'bk-imgs');
    files.forEach(function (f, i) {
      var fig = el('button', 'bk-img' + (zoom.indexOf(f) !== -1 ? ' page' : '')); fig.type = 'button';
      fig.setAttribute('aria-label', '문제 사진 ' + (i + 1) + ' 크게 보기');
      var ph = el('span', 'bk-ph', '문제 사진 불러오는 중…'); fig.appendChild(ph);
      box.appendChild(fig);
      bkImage(f, k).then(function (url) {
        var img = new Image(); img.alt = '문제 사진 ' + (i + 1); img.decoding = 'async'; img.src = url;
        fig.textContent = ''; fig.appendChild(img);
        fig.addEventListener('click', function () { bkZoom(url); });
      }).catch(function () { ph.textContent = '사진을 열지 못했어요. 인터넷을 확인하거나 책으로 풀어 주세요.'; fig.disabled = true; });
    });
    return box;
  }
  function bkZoom(url) {
    var ov = el('div', 'bk-zoom'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '문제 크게 보기');
    var bar = el('div', 'bk-zoom-bar');
    var size = el('button', 'text-btn', '더 크게'); size.type = 'button';
    var close = el('button', 'text-btn', '닫기'); close.type = 'button';
    bar.appendChild(size); bar.appendChild(close);
    var sc = el('div', 'bk-zoom-sc'), img = new Image(); img.src = url; img.alt = '문제 사진'; sc.appendChild(img);
    ov.appendChild(bar); ov.appendChild(sc);
    var big = false;
    size.addEventListener('click', function () { big = !big; ov.classList.toggle('big', big); size.textContent = big ? '화면에 맞추기' : '더 크게'; });
    function onKey(e) { if (e.key === 'Escape') done(); }
    function done() { ov.remove(); document.removeEventListener('keydown', onKey); }
    close.addEventListener('click', done);
    document.addEventListener('keydown', onKey);
    document.body.appendChild(ov);
    close.focus();
  }

  /* ---------- 홈: 오늘의 문제 메모, 오늘의 단어 메모, 오늘의 우리말 카드 ---------- */
  /* 본 단어는 store.wordsSeen 에 날짜별로 저장해요(드라이브로 올라가서 위젯도 같이 빼요). */
  function wsLoad() { var o = store.wordsSeen; return o && typeof o === 'object' ? JSON.parse(JSON.stringify(o)) : {}; }
  function wsSave(o) {
    Object.keys(o).sort().reverse().slice(7).forEach(function (k) { delete o[k]; });
    store.wordsSeen = o; saveStore();
  }
  function homeReading() {
    var r = readings && readings[0]; if (!r) return null;
    return (parseYmd(ymd(new Date())) - parseYmd(r.date)) / 864e5 <= 1 ? r : null;
  }
  function wordsLeft(r) {
    if (!r) return [];
    var g = r.gloss || {}, ks = Object.keys(g), sd = wsLoad()[r.date] || {};
    var pick = ks.filter(function (k) { return g[k] && g[k].isNew; });
    if (!pick.length) pick = ks.slice(0, 5);
    return pick.filter(function (k) { return !sd[k]; }).map(function (k) { return { w: k, ko: g[k].ko || '' }; });
  }
  function koParts(x) {
    if (Array.isArray(x.parts)) return x.parts.map(function (p) { return { s: p.s || '', m: p.m || '' }; }).filter(function (p) { return p.s; });
    return String(x.split || '').split('+').map(function (t) {
      t = t.trim(); var mm = /^(.+?)\s*\((.+)\)$/.exec(t);
      return mm ? { s: mm[1], m: mm[2] } : { s: t, m: '' };
    }).filter(function (p) { return p.s; });
  }
  function koCard(x, i) {
    var b = el('button', 'kocard'); b.type = 'button'; b.setAttribute('aria-expanded', 'false');
    b.appendChild(el('span', 'ko-no', String(i + 1).padStart(2, '0')));
    b.appendChild(el('span', 'ko-word', x.word || ''));
    var ps = el('span', 'ko-parts');
    koParts(x).forEach(function (p, j) {
      if (j) ps.appendChild(el('span', 'ko-plus', '+'));
      var c = el('span', 'ko-part'); c.appendChild(el('b', '', p.s)); if (p.m) c.appendChild(el('small', '', p.m)); ps.appendChild(c);
    });
    b.appendChild(ps);
    var back = el('span', 'ko-back');
    if (x.meaning) back.appendChild(el('span', 'ko-mean', x.meaning));
    if (x.trap) { var tr = el('span', 'ko-trap'); tr.appendChild(el('b', '', '헷갈리는 점 ')); tr.appendChild(document.createTextNode(x.trap)); back.appendChild(tr); }
    if (x.example) back.appendChild(el('span', 'ko-ex', x.example));
    if (x.en) { var en = el('span', 'ko-en', '영어로 '); var ew = el('b', '', x.en); ew.setAttribute('lang', 'en'); en.appendChild(ew); back.appendChild(en); }
    b.appendChild(back);
    b.appendChild(el('span', 'ko-hint', '뜻 보기'));
    b.addEventListener('click', function () { var on = b.classList.toggle('open'); b.setAttribute('aria-expanded', on ? 'true' : 'false'); });
    return b;
  }
  function renderHomeStudy() {
    var root = document.getElementById('home-study'); if (!root) return;
    var any = false;
    // 오늘의 문제
    var bR = bookReading(), hb = $('hs-book'); hb.textContent = '';
    var bs = bR && bkState(bR);
    hb.hidden = !bs || bs.done >= bs.n;
    if (!hb.hidden) {
      any = true;
      var ring = el('span', 'ring'); ring.style.setProperty('--p', String(Math.round(bs.done / bs.n * 100)));
      ring.appendChild(el('span', '', bs.done + '/' + bs.n)); hb.appendChild(ring);
      var tx = el('span', 'tx', '📒 ' + bkTitle(bR));
      tx.appendChild(el('small', '', bR.book.items.map(function (it) { return it.label || bkKey(it); }).join(', ') + (bR.book.mode === 'review' ? ' · 일요일 다시 풀기' : ' · 저녁에 풀어요')));
      hb.appendChild(tx); hb.appendChild(chevronIcon());
    }
    // 오늘의 단어 (메모처럼, 봤으면 체크)
    var r = homeReading(), left = wordsLeft(r), wl = $('hs-wlist'); wl.textContent = '';
    $('hs-words').hidden = !left.length;
    if (left.length) {
      any = true;
      $('hs-words-h').textContent = '오늘의 단어 ' + left.length + '개';
      $('hs-words-all').href = '#read-' + r.date;
      left.forEach(function (x) {
        var li = el('li', 'wm');
        var cb = el('button', 'check-btn'); cb.type = 'button'; cb.setAttribute('aria-label', x.w + ' 봤어요'); cb.appendChild(el('span'));
        cb.addEventListener('click', function () {
          cb.classList.add('on'); li.classList.add('leaving');
          setTimeout(function () {
            var s = wsLoad(); s[r.date] = s[r.date] || {}; s[r.date][x.w] = 1; wsSave(s);
            renderHomeStudy(); syncShade();
            toast('봤어요', 4000, { label: '되돌리기', run: function () { var s2 = wsLoad(); if (s2[r.date]) delete s2[r.date][x.w]; wsSave(s2); renderHomeStudy(); syncShade(); } });
          }, still ? 0 : 220);
        });
        li.appendChild(cb);
        var t = el('span', 'tx'), w = el('b', 'wm-w', x.w); w.setAttribute('lang', 'en');
        t.appendChild(w); t.appendChild(el('span', 'wm-k', x.ko));
        li.appendChild(t); wl.appendChild(li);
      });
    }
    // 오늘의 우리말 (뜻을 잘못 알기 쉬운 말을 글자 뜻으로 나눠 보기)
    var kr = (readings || []).filter(function (x) { return Array.isArray(x.kowords) && x.kowords.length; })[0];
    if (kr && (parseYmd(ymd(new Date())) - parseYmd(kr.date)) / 864e5 > 3) kr = null;
    var row = $('hs-ko-row'); row.textContent = '';
    $('hs-ko').hidden = !kr;
    if (kr) { any = true; kr.kowords.slice(0, 3).forEach(function (x, i) { row.appendChild(koCard(x, i)); }); }
    root.hidden = !any;
  }
  /* 위젯 앱 연결: 안드로이드에서 '나' 메뉴의 '위젯 연결'을 누르면 위젯 앱에 드라이브 주소와 이 계정의 위젯 열쇠를 넘겨요.
     구글 로그인이면 계정마다 따로 만든 위젯 열쇠(widgetToken, 400일)를, 예전 비밀번호 방식이면 주인 KEY 를 넘겨요.
     위젯 앱이 없으면 설치 파일(APK)을 받아요. 설치한 뒤 한 번 더 누르면 연결돼요. */
  (function () {
    var wl = document.getElementById('widget-link');
    if (!wl || !driveOn || !/Android/i.test(navigator.userAgent)) return;
    if (!AUTH && !OWNER) return;
    var APK = 'https://github.com/jejubadang28/pawddy/releases/download/widget/mybase-widget.apk';
    function openWidgetApp(q) {
      location.href = 'intent://setup?u=' + encodeURIComponent(DRIVE.url) + q +
        '#Intent;scheme=mybasewidget;package=io.github.jejubadang28.mybasewidget;S.browser_fallback_url=' + encodeURIComponent(APK) + ';end';
    }
    wl.hidden = false;
    var busy = false;
    wl.addEventListener('click', function (e) {
      e.preventDefault();
      if (!AUTH) {
        if (!DRIVE.key) { toast('위젯 열쇠가 없어요. 사이트를 다시 올린 뒤 해 주세요'); return; }
        openWidgetApp('&k=' + encodeURIComponent(DRIVE.key));
        return;
      }
      if (busy) return;
      busy = true;
      toast('위젯 열쇠를 만드는 중이에요…', 2500);
      drive('widgetToken').then(function (j) {
        if (!j.token) throw new Error('열쇠가 오지 않았어요');
        var who = (j.me && j.me.name) || (ME && ME.name) || '이';
        askChoice('위젯 연결', who + ' 계정으로 폰 위젯을 연결해요. 위젯에는 이 계정의 메모·일정·학습 플랜과 허락된 메뉴만 나와요.', [
          { label: '위젯 앱 열기', sub: '위젯 앱이 열리면서 연결돼요. 앱이 없으면 설치 파일을 먼저 받아요', run: function () { openWidgetApp('&t=' + encodeURIComponent(j.token)); } }
        ]);
      }).catch(function (err) {
        toast(/모르는 요청/.test(String(err && err.message)) ? '드라이브 코드를 새로 붙여 넣고 새 버전으로 배포해야 위젯을 연결할 수 있어요' : '위젯 열쇠를 받지 못했어요: ' + err.message, 5000);
      }).then(function () { busy = false; });
    });
  })();

  /* 알림창: 남은 오늘의 단어와 오늘의 문제를 메모처럼 띄워요. 다 보거나 다 풀면 사라져요. */
  shadeProviders.push(function () {
    var out = {}, r = homeReading(), left = wordsLeft(r);
    if (left.length) {
      var lines = left.slice(0, 8).map(function (x) { return '• ' + x.w + '  ' + x.ko; });
      if (left.length > 8) lines.push('… 외 ' + (left.length - 8) + '개');
      out['memo-words'] = { title: '오늘의 단어 ' + left.length + '개', body: lines.join('\n'), url: './' };
    }
    var b = bookReading(), s = b && bkState(b);
    if (s && s.done < s.n) {
      out['memo-book'] = { title: '📒 ' + bkTitle(b), body: b.book.items.map(function (it) { return '• ' + (it.label || bkKey(it)) + (it.page ? '  ' + String(it.page).replace(/쪽$/, '') + '쪽' : ''); }).join('\n'), url: './#book' };
    }
    return out;
  });

  /* ---------- 자주 가는 사이트 (메뉴 안) ---------- */
  var siteBox = document.getElementById('sites');
  var lkBox = document.getElementById('links');
  var siteModal = document.getElementById('site-modal');
  if (siteBox) {
    var links = Array.isArray(store.links) ? store.links : (SITE.links || []).filter(function (l) { return l.url; });
    function saveLinks() { store.links = links; saveStore(); }
    function host(u) { return u.replace(/^https?:\/\//i, '').replace(/^www\./, '').replace(/\/$/, ''); }
    function renderLinks() {
      siteBox.textContent = '';
      links.forEach(function (l) {
        var a = el('a', 'site'); a.href = l.url; a.target = '_blank'; a.rel = 'noopener';
        a.appendChild(el('span', 'site-ic', l.name.charAt(0).toUpperCase()));
        a.appendChild(el('span', '', l.name));
        siteBox.appendChild(a);
      });
      var add = el('button', 'site'); add.type = 'button';
      var ic = el('span', 'site-ic'); ic.appendChild(svgIcon(links.length ? ['M4 20h4L19 9l-4-4L4 16z'] : ['M12 5v14', 'M5 12h14'])); add.appendChild(ic);
      add.appendChild(el('span', '', links.length ? '고치기' : '사이트 추가'));
      add.addEventListener('click', function () { closeMenus(); openModal(siteModal, document.getElementById('apps-btn')); });
      siteBox.appendChild(add);
      lkBox.textContent = '';
      links.forEach(function (l) {
        var li = el('li');
        li.appendChild(el('span', 'site-ic', l.name.charAt(0).toUpperCase()));
        var nm = el('span', 'nm'); nm.appendChild(el('b', '', l.name)); nm.appendChild(el('span', '', host(l.url))); li.appendChild(nm);
        li.appendChild(delBtn(l.name + ' 지우기', function () { links.splice(links.indexOf(l), 1); saveLinks(); renderLinks(); }));
        lkBox.appendChild(li);
      });
    }
    var linkForm = document.getElementById('link-form');
    if (linkForm) linkForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var nm = document.getElementById('link-name'), ur = document.getElementById('link-url');
      var url = ur.value.trim();
      if (!url) { ur.focus(); return; }
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      links.push({ name: nm.value.trim() || host(url).split(/[\/?#]/)[0], url: url });
      saveLinks(); renderLinks();
      nm.value = ''; ur.value = ''; nm.focus();
    });
    renderLinks();
    onStoreReload(function () { links = Array.isArray(store.links) ? store.links : []; renderLinks(); });
  }

  /* ---------- 할 일·메모 (한 목록) ---------- */
  var itemList = document.getElementById('items');
  if (itemList) {
    var capForm = document.getElementById('cap-form'), capIn = document.getElementById('cap-in');
    var moreBtn = document.getElementById('items-more');
    var showAll = false, SHOW = 3;
    var items = [];
    // 예전에 따로 있던 메모와 할 일을 한 목록으로 합쳐요 (끝낸 일은 빼요).
    function loadItems() {
      var list = Array.isArray(store.todos) ? store.todos : [];
      var changed = false;
      if (Array.isArray(store.memos) && store.memos.length) {
        list = store.memos.map(function (m) { return { text: m.text, at: m.at || Date.now() }; }).concat(list);
        delete store.memos; changed = true;
      }
      var open = list.filter(function (t) { return t && t.text && !t.done; });
      if (open.length !== list.length) changed = true;
      items = open;
      store.todos = items;
      if (changed) saveStore();
    }
    function saveItems() { store.todos = items; saveStore(); syncShade(); }
    function renderItems(fresh) {
      itemList.textContent = '';
      var shown = showAll ? items : items.slice(0, SHOW);
      shown.forEach(function (t) {
        var li = el('li', fresh === t ? 'new' : '');
        var b = el('button', 'check-btn'); b.type = 'button'; b.setAttribute('aria-label', t.text + ' 끝내기'); b.appendChild(el('span'));
        b.addEventListener('click', function () {
          b.classList.add('on'); li.classList.add('leaving');
          var at = items.indexOf(t);
          setTimeout(function () {
            items.splice(items.indexOf(t), 1); saveItems(); renderItems(); syncPins();
            toast('끝냈어요', 5000, { label: '되돌리기', run: function () { items.splice(Math.min(at, items.length), 0, t); saveItems(); renderItems(t); syncPins(); } });
          }, still ? 0 : 220);
        });
        li.appendChild(b);
        li.appendChild(el('span', 'tx', t.text));
        itemList.appendChild(li);
      });
      var extra = items.length - SHOW;
      moreBtn.hidden = extra <= 0;
      moreBtn.textContent = showAll ? '접기' : extra + '개 더 보기';
    }
    capForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = capIn.value.trim();
      if (!text) { capIn.focus(); return; }
      var t = { text: text, at: Date.now() };
      items.unshift(t); saveItems(); renderItems(t);
      capIn.value = '';
    });
    moreBtn.addEventListener('click', function () { showAll = !showAll; renderItems(); });

    /* 알림창: 남은 메모를 모두 알림 하나에 목록으로 보여 줘요. 메모를 끝내면 목록에서 빠져요. */
    shadeProviders.push(function () {
      if (!items.length) return {};
      var lines = items.slice(0, 10).map(function (t) { return '• ' + t.text.slice(0, 120); });
      if (items.length > 10) lines.push('… 외 ' + (items.length - 10) + '개');
      return { 'memo-list': { title: '메모 ' + items.length + '개', body: lines.join('\n'), url: './' } };
    });
    function syncPins() { return syncShade(); }
    try { localStorage.removeItem('mybase-pins'); } catch (e) {}
    loadItems(); renderItems(); syncPins();
    onStoreReload(function () { loadItems(); renderItems(); syncPins(); });
  }

  /* ---------- 위쪽 줄: 내리면 숨고, 조금 올리면 다시 나와요 ---------- */
  var topbar = document.getElementById('topbar') || document.querySelector('.topbar');
  var appsBtn = document.getElementById('apps-btn'), appsMenu = document.getElementById('apps-menu');
  var meBtn = document.getElementById('me-btn'), meMenu = document.getElementById('me-menu');
  function closeMenus() {
    [[appsBtn, appsMenu], [meBtn, meMenu]].forEach(function (p) { if (p[0] && p[1]) { p[1].hidden = true; p[0].setAttribute('aria-expanded', 'false'); } });
  }
  function toggleMenu(btn, menu) {
    var open = menu.hidden;
    closeMenus();
    if (open) { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); showBar(); }
  }
  if (appsBtn && appsMenu) appsBtn.addEventListener('click', function (e) { e.stopPropagation(); toggleMenu(appsBtn, appsMenu); });
  if (meBtn && meMenu) meBtn.addEventListener('click', function (e) { e.stopPropagation(); toggleMenu(meBtn, meMenu); });
  document.addEventListener('click', function (e) {
    if ((appsMenu && appsMenu.contains(e.target) && !e.target.closest('a, button')) || (meMenu && meMenu.contains(e.target) && !e.target.closest('a, button'))) return;
    closeMenus();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenus(); });
  var barHidden = false;
  function showBar() { if (!topbar || !barHidden) return; barHidden = false; topbar.classList.remove('hide'); }
  function hideBar() {
    if (!topbar || barHidden) return;
    if ((appsMenu && !appsMenu.hidden) || (meMenu && !meMenu.hidden) || topbar.contains(document.activeElement)) return;
    barHidden = true; topbar.classList.add('hide');
  }
  if (topbar) {
    var lastY = window.scrollY, upAcc = 0;
    window.addEventListener('scroll', function () {
      var y = window.scrollY, dy = y - lastY; lastY = y;
      topbar.classList.toggle('lifted', y > 4);
      if (y < 80) { upAcc = 0; showBar(); return; }
      if (dy > 0) { upAcc = 0; hideBar(); }
      else if (dy < 0) { upAcc -= dy; if (upAcc > 32) showBar(); }
    }, { passive: true });
    topbar.addEventListener('focusin', showBar);
  }

  /* ---------- 홈과 기능 화면: 주소의 #이름으로 바꾸기 ---------- */
  if (page === 'app') {
    var views = document.querySelectorAll('[data-view]');
    var navs = document.querySelectorAll('[data-nav]');
    var pageName = document.querySelector('[data-page-name]');
    function route(first) {
      var name = (location.hash || '').replace('#', '');
      var viewName = name, navName = name, dynTitle = null;
      if (/^read-\d{4}-\d{2}-\d{2}$/.test(name) && typeof renderReadingDetail === 'function' && renderReadingDetail(name.slice(5))) {
        viewName = 'read'; navName = 'reading'; dynTitle = document.getElementById('rd-h').textContent;
      } else if (/^diary-\d{4}-\d{2}-\d{2}$/.test(name) && viewAllowed('diary') && typeof window.openDiaryDay === 'function' && window.openDiaryDay(name.slice(6))) {
        viewName = 'diary-day'; navName = 'diary';
      } else if ((name === 'event-new' || name === 'event-edit') && prepareEventForm(name)) {
        viewName = 'event'; navName = 'calendar';
      } else {
        var valid = ['read', 'event', 'diary-day'].indexOf(name) === -1 && Array.prototype.some.call(views, function (v) { return v.getAttribute('data-view') === name; });
        if (!valid) { viewName = (name === 'event-edit' || name === 'event-new') ? 'calendar' : 'home'; navName = viewName; }
      }
      if (!viewAllowed(viewName)) { viewName = 'home'; navName = 'home'; dynTitle = null; }
      if (['drill', 'roots', 'test', 'book', 'words'].indexOf(viewName) !== -1) navName = 'reading';
      if (viewName !== 'read' && typeof hideWord === 'function') hideWord();
      closeMenus(); showBar();
      document.body.setAttribute('data-view', viewName);
      views.forEach(function (v) {
        var on = v.getAttribute('data-view') === viewName;
        v.hidden = !on;
        if (on) {
          countUp(v);
          var tt = dynTitle || v.getAttribute('data-title') || '';
          if (pageName) pageName.textContent = tt;
          document.title = viewName === 'home' ? 'MY BASE' : tt + ' · MY BASE';
        }
      });
      if (viewHooks[viewName]) viewHooks[viewName]();
      navs.forEach(function (a) {
        if (a.getAttribute('data-nav') === navName) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      if (!first) window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
    }
    window.addEventListener('hashchange', function () { route(false); });
    /* 홈에서 화면을 왼쪽으로 밀면 캘린더, 캘린더에서 오른쪽으로 밀면 홈으로 가요. */
    var sw0 = null;
    document.addEventListener('touchstart', function (e) {
      sw0 = null;
      if (e.touches.length !== 1) return;
      var t = e.touches[0], tg = e.target;
      if (t.clientX < 24 || t.clientX > window.innerWidth - 24) return; // 폰의 '뒤로 가기' 밀기와 겹치지 않게
      if (tg.closest && tg.closest('input, textarea, select, [contenteditable="true"], .tt-scroll, .modal, .word-card, .pop, .toast')) return;
      sw0 = { x: t.clientX, y: t.clientY, t: Date.now() };
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (!sw0) return;
      var t = e.changedTouches[0], dx = t.clientX - sw0.x, dy = t.clientY - sw0.y, dt = Date.now() - sw0.t;
      sw0 = null;
      if (dt > 700 || Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      if (String(window.getSelection ? window.getSelection() : '').trim()) return;
      if (document.querySelector('.modal:not([hidden])')) return;
      var v = document.body.getAttribute('data-view'), to = null;
      if (dx < 0 && v === 'home') to = 'calendar';
      else if (dx > 0 && v === 'calendar') to = 'home';
      if (!to) return;
      document.body.setAttribute('data-swipe', dx < 0 ? 'left' : 'right');
      location.hash = to;
      setTimeout(function () { document.body.removeAttribute('data-swipe'); }, 400);
    }, { passive: true });

    routeFn = route;
    route(true);
    shadeReady = true; syncShade();
    // 알림을 누르면 서비스 워커가 열 화면(#calendar 등)을 알려 줘요.
    if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.hash) location.hash = e.data.hash; });
  } else {
    countUp(document);
  }

  /* ---------- 드라이브와 맞추기 ---------- */
  if (driveOn) {
    pullStore();
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flush(true); else pullStore();
    });
    window.addEventListener('pagehide', function () { flush(true); });
  }

  /* ---------- 앱 설치용 파일 (manifest.json, sw.js) ---------- */
  if ('serviceWorker' in navigator && location.protocol === 'https:' && window.self === window.top) {
    try { navigator.serviceWorker.register('sw.js').catch(function () {}); } catch (e) {}
    /* 2026-12-26 주소가 /mybase/ 에서 /pawddy/ 로 바뀌었어요. 예전 주소에 남은 서비스 워커는 할 일이 없어서 지워요. */
    try {
      navigator.serviceWorker.getRegistrations().then(function (rs) {
        rs.forEach(function (r) { if (/\/mybase\/$/.test(r.scope)) r.unregister(); });
      }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- 로그인 ---------- */
  var loginForm = document.getElementById('login-form');
  if (loginForm) {
    var pw = document.getElementById('pw');
    var err = document.getElementById('pw-err');
    var toggle = document.getElementById('pw-toggle');
    var btn = document.getElementById('login-btn');
    toggle.addEventListener('click', function () {
      var show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      toggle.textContent = show ? '숨기기' : '보기';
      toggle.setAttribute('aria-pressed', show ? 'true' : 'false');
    });
    pw.addEventListener('input', function () { pw.classList.remove('bad'); err.hidden = true; });
    loginForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!pw.value) {
        err.textContent = '비밀번호를 입력해 주세요.';
        err.hidden = false;
        pw.classList.remove('bad'); void pw.offsetWidth; pw.classList.add('bad');
        pw.focus();
        return;
      }
      btn.disabled = true;
      btn.textContent = '여는 중…';
      document.body.classList.add('unlocked');
      setTimeout(function () { location.href = 'app.html'; }, still ? 0 : 900);
    });
  }
})();
