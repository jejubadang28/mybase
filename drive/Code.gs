// MY BASE 드라이브 연결 (Google Apps Script)
//
// 구글 드라이브에 "MY BASE" 폴더를 만들고 그 안에 저장해요.
//   MY BASE/자료실  사이트에서 올린 파일
//   MY BASE/발표    사이트에서 올린 HTML 발표
//   MY BASE/기록    메모·할 일·일정·사이트 (data.json)
//   MY BASE/받은 파일   다른 사람이 '파일 보내기' 링크로 보낸 파일
//   MY BASE/MY BASE 읽기 기록   사이트에서 푼 기록 (readmarks-날짜.json)과
//                   아침 작업이 올리는 그날 읽기 (reading-날짜.json)
//                   주인이 일정을 저장할 때마다 MB 캘린더 일정 (calendar.json)
//                   아침 작업이 읽고 올릴 수 있게 이 폴더만 Claude 에 연결된 구글 계정과 '편집자'로 공유해요.
//
// KEY 는 GitHub 의 DRIVE_KEY 와 똑같아야 해요. 코드에 적지 말고 프로젝트 설정 → 스크립트 속성에 DRIVE_KEY 로 넣어 두세요.
//   그러면 이 코드를 통째로 다시 붙여 넣어도 KEY 가 사라지지 않아요. (예전처럼 아래 KEY 에 직접 적어도 돼요. GitHub 에 올릴 때는 비워 두세요.)
// 코드를 고치면 "배포 → 배포 관리 → 수정(연필) → 버전: 새 버전 → 배포" 를 해야 사이트에 반영돼요.
//
// 앱에서 발표를 공개·나만 보기로 바꾸거나 지우면 사이트를 저절로 다시 올려요.
// 그러려면 프로젝트 설정 → 스크립트 속성에 GITHUB_TOKEN (Actions 읽기·쓰기 권한만 준 GitHub 열쇠)을 넣어요.
// 열쇠는 이 코드에 적지 말고 스크립트 속성에만 두세요. 없으면 예전처럼 다음에 사이트를 올릴 때 반영돼요.
//
// 구글 로그인(계정마다 다른 화면): 구글 클라우드에서 만든 'OAuth 클라이언트 ID'를 GitHub 의 Variables 에
//   GOOGLE_CLIENT_ID 로 넣으면 사이트를 만들 때 여기로 보내 줘요(스크립트 속성 GOOGLE_CLIENT_ID). CLIENT_ID 에 직접 적어도 돼요.
//   이 스크립트를 만든 구글 계정이 관리자(주인)예요. 다른 사람은 처음 로그인하면 '가입 신청'이 되고,
//   주인이 사이트의 '계정 관리'에서 허락해야 들어올 수 있어요. 친구는 자기 메모·일정만 따로 저장해요.
//   KEY 는 GitHub(사이트 만들기)와 위젯 앱만 써요. 사이트 화면에는 KEY 가 들어가지 않아요.
//   친구의 자료실·발표 권한은 계정마다 '공개만 보기 / 비공개까지 보기 / 올리기까지' 중 하나예요(지우기·공개 바꾸기는 주인만).
//
// 캘린더의 학교 시간표(계정마다 자기 학교): 프로젝트 설정 → 스크립트 속성에 NEIS_KEY (나이스 교육정보 개방 포털 인증키)를 넣어요.
//   GitHub 의 NEIS_KEY 와 같은 값이에요. 코드에는 적지 마세요.
const KEY = '';
const CLIENT_ID = '';
const REPO = 'jejubadang28/mybase';
const WORKFLOW = 'deploy.yml';
const ROOT_NAME = 'MY BASE';
const MAX_BYTES = 35 * 1024 * 1024;
const MARKS = 'MY BASE 읽기 기록';
const INBOX = '받은 파일';
const INBOX_MAX_BYTES = 20 * 1024 * 1024;   // 받는 파일 하나의 최대 크기
const INBOX_PER_HOUR = 40;                  // 한 시간에 받을 수 있는 파일 수 (장난 막기)
const INBOX_PER_DAY = 60;                   // 하루에 받을 수 있는 파일 수
const INBOX_DAY_BYTES = 300 * 1024 * 1024;  // 하루에 받을 수 있는 크기 합 (드라이브가 차서 기록 저장이 멈추지 않게)
const FETCH_MAX = 25 * 1024 * 1024;         // 친구가 비공개 파일을 열 때 한 번에 받을 수 있는 크기
const CODE_VERSION = 10;                     // 사이트가 '새 코드를 붙여 넣었는지' 알아보는 번호

// KEY: 코드에 적은 것이 있으면 그것, 없으면 스크립트 속성 DRIVE_KEY
function key_() {
  return KEY || String(PropertiesService.getScriptProperties().getProperty('DRIVE_KEY') || '').trim();
}

// 처음 한 번 ▶ 실행: 폴더를 만들고 드라이브 권한을 받아요.
function setup() {
  if (key_().length < 16) throw new Error('KEY 가 없어요. 프로젝트 설정 → 스크립트 속성에 DRIVE_KEY (GitHub 의 DRIVE_KEY 와 같은 값)를 넣어 주세요.');
  ['자료실', '발표', '기록', MARKS, INBOX].forEach(folder_);
  inboxToken_();
  Logger.log('준비 끝: ' + root_().getUrl());
}

function doGet() {
  return json_({ ok: true, app: 'MY BASE' });
}

function doPost(e) {
  let p;
  try {
    p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: '요청을 읽지 못했어요' });
  }
  try {
    return json_(route_(p));
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

function route_(p) {
  const action = String(p.action || '');

  // 열쇠 없이 되는 일: 공개한 자료만
  if (action === 'listPublic') return { ok: true, items: list_(true) };
  if (action === 'getPublic') {
    const f = mine_(p.id);
    if (!isPublic_(f) || kindOf_(f) === 'inbox') return { ok: false, error: '공개 자료가 아니에요' };
    return { ok: true, name: f.getName(), text: f.getBlob().getDataAsString('UTF-8') };
  }

  // 열쇠 없이 되는 일: '파일 보내기' 링크로 파일 받기 (링크 안의 받기 표가 맞아야 해요)
  if (action === 'inbox') return withLock_(function () { return inbox_(p); });
  if (action === 'inboxStatus') {
    if (!inboxTokenOk_(p.token)) return { ok: false, error: '받기 링크가 맞지 않아요. 받은 링크를 다시 확인해 주세요.' };
    return { ok: true, public: inboxPublic_() };
  }

  // 구글 로그인: 구글이 준 확인증(idToken)을 확인하고 세션을 줘요
  if (action === 'login') return login_(p);

  const who = auth_(p);
  if (!who) return p.session ? { ok: false, auth: false, error: '다시 로그인해 주세요' } : { ok: false, error: '열쇠가 맞지 않아요' };
  if (who.role !== 'owner') {
    const need = FRIEND_CAN[action];
    const can = need === true || (need && [].concat(need).some(function (m) { return who.menus.indexOf(m) !== -1; }));
    if (!can) return { ok: false, error: '이 계정에서는 쓸 수 없는 기능이에요' };
  }

  switch (action) {
    case 'ping':
      return { ok: true, v: CODE_VERSION };
    case 'me':
      return { ok: true, me: me_(who.email), v: CODE_VERSION };
    case 'logout':
      return withLock_(function () {
        const ss = sessions_();
        delete ss[sha_(String(p.session || ''))];
        saveSessions_(ss);
        return { ok: true };
      });
    case 'accounts':
      return { ok: true, owner: ownerEmail_(), accounts: accountList_() };
    case 'accountSave':
      return withLock_(function () { return accountSave_(p); });
    case 'accountDelete':
      return withLock_(function () { return accountDelete_(p); });
    case 'shared': {
      const f = findFile_(folder_('기록'), 'shared.json');
      const text = f ? f.getBlob().getDataAsString('UTF-8') : '';
      return { ok: true, shared: text ? JSON.parse(text) : {} };
    }
    case 'sharedSave':
      return withLock_(function () {
        const sh = p.shared && typeof p.shared === 'object' ? p.shared : {};
        const text = JSON.stringify(sh);
        if (text.length > 200000) return { ok: false, error: '함께 보는 자료가 너무 커요' };
        writeText_(folder_('기록'), 'shared.json', text);
        return { ok: true };
      });
    case 'widgetToken':
      // 폰 위젯 앱용 열쇠: 계정마다 따로, 오래 가요(400일). 사이트에서 로그아웃해도 위젯은 그대로예요
      return withLock_(function () { return widgetToken_(who); });
    case 'siteKey': {
      if (who.role !== 'owner' && who.level === 'public') return { ok: false, error: '잠긴 발표는 열 수 없는 계정이에요' };
      const h = PropertiesService.getScriptProperties().getProperty('siteHash');
      return h ? { ok: true, hash: h } : { ok: false, error: '잠긴 발표 열쇠가 아직 없어요. 사이트를 한 번 다시 올려 주세요.' };
    }
    case 'tt': {
      // 계정마다 고른 학교가 있으면 그 학교 시간표를 나이스에서 받아요(사이트는 school 을 같이 보내요, 위젯은 저장 파일에서 찾아요)
      const sc = Object.prototype.hasOwnProperty.call(p, 'school') ? cleanSchool_(p.school) : schoolOf_(who);
      if (sc) return { ok: true, tt: schoolTt_(sc), school: sc, v: CODE_VERSION };
      if (who.role !== 'owner') return { ok: true, tt: null, needSchool: true, v: CODE_VERSION };
      const f = findFile_(folder_('기록'), 'timetable-live.json');
      return { ok: true, tt: f ? JSON.parse(f.getBlob().getDataAsString('UTF-8')) : null, v: CODE_VERSION };
    }
    case 'schoolFind':
      return { ok: true, schools: schoolFind_(p.q) };
    case 'schoolClasses':
      return { ok: true, classes: schoolClasses_(p) };
    case 'ciPut':
      // 사이트 만들기(GitHub)가 KEY 로 올려요: 잠긴 발표 열쇠, 나이스 시간표
      if (!p.key) return { ok: false, error: 'KEY 로만 할 수 있어요' };
      return withLock_(function () {
        const props = PropertiesService.getScriptProperties();
        if (p.clientId && /^[\w-]+\.apps\.googleusercontent\.com$/.test(String(p.clientId))) props.setProperty('GOOGLE_CLIENT_ID', String(p.clientId));
        if (p.siteHash) props.setProperty('siteHash', String(p.siteHash));
        if (p.tt) writeText_(folder_('기록'), 'timetable-live.json', JSON.stringify(p.tt));
        // 사이트 만들기가 '구글 로그인을 켜도 되는지' 보는 답이에요
        return { ok: true, auth: (CLIENT_ID || props.getProperty('GOOGLE_CLIENT_ID')) ? 'ready' : 'no-client' };
      });
    case 'list': {
      if (who.role === 'owner') return { ok: true, items: list_(false), quota: quota_() };
      // 친구: 허락받은 메뉴의 것만. '공개만 보기'면 공개한 것만, 그 위 단계면 비공개도
      const every = who.level !== 'public';
      return { ok: true, level: who.level, items: list_(false).filter(function (it) {
        if (it.kind === 'decks') return who.menus.indexOf('slides') !== -1 && (every || it.public);
        if (it.kind === 'files') return who.menus.indexOf('files') !== -1 && (every || it.public);
        return false;
      }) };
    }
    case 'get': {
      const f = mine_(p.id);
      if (who.role !== 'owner' && !friendMay_(who, f)) return { ok: false, error: '이 계정에서는 열 수 없는 파일이에요' };
      return { ok: true, name: f.getName(), text: f.getBlob().getDataAsString('UTF-8') };
    }
    case 'fetch': {
      // 파일 내용을 그대로(base64) 돌려줘요. 친구가 비공개 파일을 열 때 써요(드라이브 링크는 주인만 열려서)
      const f = mine_(p.id);
      if (who.role !== 'owner' && !friendMay_(who, f)) return { ok: false, error: '이 계정에서는 열 수 없는 파일이에요' };
      if (f.getSize() > FETCH_MAX) return { ok: false, error: '파일이 너무 커서 여기서는 열 수 없어요 (25MB까지)' };
      const b = f.getBlob();
      return { ok: true, name: f.getName(), mime: b.getContentType() || 'application/octet-stream', data: Utilities.base64Encode(b.getBytes()) };
    }
    case 'upload':
      if (who.role !== 'owner') {
        if (who.level !== 'upload') return { ok: false, error: '이 계정은 올리기 권한이 없어요' };
        if (who.menus.indexOf(p.kind === 'decks' ? 'slides' : 'files') === -1) return { ok: false, error: '이 계정에서는 쓸 수 없는 기능이에요' };
      }
      return withLock_(function () { return upload_(p, who); });
    case 'inboxInfo':
      return { ok: true, token: inboxToken_(), public: inboxPublic_() };
    case 'inboxReset':
      PropertiesService.getScriptProperties().deleteProperty('inboxToken');
      return { ok: true, token: inboxToken_(), public: inboxPublic_() };
    case 'inboxSetPublic':
      return withLock_(function () {
        const on = !!p.public;
        PropertiesService.getScriptProperties().setProperty('inboxPublic', on ? 'true' : 'false');
        // 끄면 받은 파일을 모두 나만 보기로, 켜면 '공개'로 보냈던 파일만 다시 공개로
        const it = folder_(INBOX).getFiles();
        while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) share_(f, on && inboxWantsPublic_(f)); }
        return { ok: true, public: on };
      });
    case 'keep': {
      const f = mine_(p.id);
      if (kindOf_(f) !== 'inbox') return { ok: false, error: '받은 파일이 아니에요' };
      f.moveTo(folder_('자료실'));
      return { ok: true, item: item_(f, 'files') };
    }
    case 'share': {
      const f = mine_(p.id);
      share_(f, !!p.public);
      return { ok: true, item: item_(f, kindOf_(f)) };
    }
    case 'remove': {
      mine_(p.id).setTrashed(true);
      return { ok: true };
    }
    case 'mark': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.date))) return { ok: false, error: '날짜가 이상해요' };
      return withLock_(function () {
        writeText_(folder_(MARKS), 'readmarks-' + p.date + '.json', JSON.stringify(p.mark || {}, null, 1));
        return { ok: true };
      });
    }
    case 'readings': {
      const r = readings_(p);
      if (who.role !== 'owner') {
        delete r.wordbook; delete r.tests; delete r.streak;
        (r.days || []).forEach(function (d) { if (d) { delete d.book; delete d.bookImgKey; } });
      }
      return r;
    }
    case 'load': {
      const f = findFile_(folder_('기록'), dataName_(who));
      const text = f ? f.getBlob().getDataAsString('UTF-8') : '';
      return { ok: true, data: text ? JSON.parse(text) : null };
    }
    case 'save': {
      const data = p.data || {};
      withLock_(function () {
        writeText_(folder_('기록'), dataName_(who), JSON.stringify(data));
      });
      if (who.role !== 'owner') return { ok: true };
      calendarOut_(data);
      return { ok: true, rebuild: siteDecksChanged_(data.siteDecks) };
    }
    case 'diaryPut':
      // 위젯 앱의 '다이어리 바로 쓰기': 그날 일기 한 칸만 합쳐 넣어요(다른 기록은 그대로)
      return withLock_(function () { return diaryPut_(who, p); });
    default:
      return { ok: false, error: '모르는 요청이에요' };
  }
}

function diaryPut_(who, p) {
  const date = String(p.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: '날짜가 이상해요' };
  const e = p.entry && typeof p.entry === 'object' ? p.entry : {};
  const folder = folder_('기록'), name = dataName_(who);
  const f = findFile_(folder, name);
  const text = f ? f.getBlob().getDataAsString('UTF-8') : '';
  const data = text ? JSON.parse(text) : {};
  if (!data.diary || typeof data.diary !== 'object') data.diary = {};
  const cur = data.diary[date] && typeof data.diary[date] === 'object' ? data.diary[date] : { text: '', mood: '' };
  if (typeof e.text === 'string') cur.text = e.text.slice(0, 20000);
  if (typeof e.mood === 'string') cur.mood = e.mood.slice(0, 20);
  if (e.meals && typeof e.meals === 'object') {
    const meals = cur.meals && typeof cur.meals === 'object' ? cur.meals : {};
    ['b', 'l', 'd', 'e'].forEach(function (k) { if (typeof e.meals[k] === 'string') meals[k] = e.meals[k].slice(0, 2000); });
    cur.meals = meals;
  }
  cur.at = Date.now();
  data.diary[date] = cur;
  data._t = Date.now();   // 사이트가 '더 새 기록'으로 알고 다시 불러와요
  writeText_(folder, name, JSON.stringify(data));
  return { ok: true, at: cur.at };
}

// 주인의 MB 캘린더 일정을 'MY BASE 읽기 기록' 폴더에 calendar.json 으로 올려요.
// 그 폴더는 Claude 에 연결된 계정과 공유돼 있어서, 채팅·아침 작업이 일정을 보고 공부 시간을 정할 수 있어요.
function calendarOut_(data) {
  try {
    const evs = Array.isArray(data.events) ? data.events : [];
    const slim = evs.map(function (e) {
      return { title: e.title || '', date: e.date || '', start: e.start || '', end: e.end || '', location: e.location || '',
        dday: !!e.dday, repeat: e.repeat || { freq: 'none' }, skip: e.skip || [] };
    });
    const sig = sha_(JSON.stringify(slim));
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('calendarSig') === sig) return;
    writeText_(folder_(MARKS), 'calendar.json', JSON.stringify({ updated: new Date().toISOString(), events: slim }, null, 1));
    props.setProperty('calendarSig', sig);
  } catch (err) {}
}

// 앱에서 바꾼 발표 공개·지우기 기록(siteDecks)이 지난번과 다르면 사이트를 다시 올려요.
// 돌려주는 값: 'same'(바뀐 것 없음) / 'off'(GITHUB_TOKEN 없음) / 'started'(다시 올리기 시작) / 그 밖은 실패 이유
function siteDecksChanged_(decks) {
  const sig = JSON.stringify(decks && typeof decks === 'object' ? decks : {});
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('siteDecksSig') === sig) return 'same';
  const r = rebuild_();
  if (r === 'started') props.setProperty('siteDecksSig', sig);
  return r;
}

// GitHub 의 '사이트 올리기'(deploy.yml)를 실행해요.
function rebuild_() {
  const token = String(PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN') || '').trim();
  if (!token) return 'off';
  let res;
  try {
    res = UrlFetchApp.fetch('https://api.github.com/repos/' + REPO + '/actions/workflows/' + WORKFLOW + '/dispatches', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      payload: JSON.stringify({ ref: 'main' }),
      muteHttpExceptions: true
    });
  } catch (e) {
    return 'GitHub에 연결하지 못했어요';
  }
  const code = res.getResponseCode();
  if (code === 204 || code === 200) return 'started';
  if (code === 401) return 'GitHub 열쇠가 맞지 않거나 기한이 지났어요';
  if (code === 403 || code === 404) return 'GitHub 열쇠에 mybase 저장소의 Actions 쓰기 권한이 없어요';
  return 'GitHub 답 ' + code;
}

// GITHUB_TOKEN 을 넣은 뒤 함수 칸에서 testRebuild 를 고르고 ▶ 실행해 보세요.
// 처음이면 '외부 서비스에 연결' 권한을 물어요. 실행 로그에 started 가 나오면 성공이에요 (사이트가 한 번 다시 올라가요).
function testRebuild() {
  Logger.log('사이트 다시 올리기: ' + rebuild_());
}

// ===== 구글 로그인과 계정 =====
// 친구 계정이 할 수 있는 일: true 는 늘, 문자열·배열은 그 메뉴를 허락받았을 때만
const FRIEND_CAN = {
  ping: true, me: true, logout: true, load: true, save: true, shared: true, widgetToken: true, diaryPut: true,
  readings: 'reading',
  list: ['files', 'slides'], get: ['files', 'slides'], fetch: ['files', 'slides'], upload: ['files', 'slides'], siteKey: 'slides',
  tt: 'calendar', schoolFind: 'calendar', schoolClasses: 'calendar'
};
// 자료실·발표 권한 단계: 공개만 보기 / 비공개까지 보기 / 올리기까지 (지우기·공개 바꾸기는 주인만)
const LEVELS = ['public', 'all', 'upload'];
function levelOf_(a) { return LEVELS.indexOf(a && a.level) !== -1 ? a.level : 'public'; }

// 친구가 이 파일을 볼 수 있는지: 그 메뉴를 허락받았고, 공개 파일이거나 '비공개까지 보기' 이상
function friendMay_(who, f) {
  const k = kindOf_(f);
  if (k === 'inbox') return false;
  if (who.menus.indexOf(k === 'decks' ? 'slides' : 'files') === -1) return false;
  return who.level !== 'public' || isPublic_(f);
}
const MENUS = ['calendar', 'reading', 'files', 'slides', 'diary', 'plan'];
const NEW_MENUS = ['calendar', 'diary', 'plan'];   // 처음 허락할 때 켜 두는 메뉴
const SESSION_DAYS = 60;
const WIDGET_DAYS = 400;
const WIDGET_MAX = 3;   // 계정마다 위젯 열쇠는 3개까지 (폰 3대). 넘으면 가장 오래된 것을 지워요
const MAX_PENDING = 20;

function ownerEmail_() {
  return String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
}

function sha_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function propJson_(name) {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(name) || '{}') || {}; } catch (e) { return {}; }
}

function accounts_() { return propJson_('accounts'); }
function saveAccounts_(a) { PropertiesService.getScriptProperties().setProperty('accounts', JSON.stringify(a)); }
function sessions_() { return propJson_('sessions'); }
function saveSessions_(ss) {
  const now = Date.now();
  Object.keys(ss).forEach(function (k) { if (!ss[k] || ss[k].x < now) delete ss[k]; });
  PropertiesService.getScriptProperties().setProperty('sessions', JSON.stringify(ss));
}

function cleanMenus_(m) {
  return (Array.isArray(m) ? m : []).map(String).filter(function (x, i, a) { return MENUS.indexOf(x) !== -1 && a.indexOf(x) === i; });
}

// 누가 보냈는지: KEY → 주인, 세션 → 그 계정 (허락받은 계정만)
function auth_(p) {
  if (p.key) { const k = key_(); return k.length >= 16 && p.key === k ? { role: 'owner', email: ownerEmail_(), menus: MENUS.slice() } : null; }
  if (!p.session) return null;
  const s = sessions_()[sha_(String(p.session))];
  if (!s || s.x < Date.now()) return null;
  const owner = ownerEmail_();
  if (s.e === owner) return { role: 'owner', email: owner, menus: MENUS.slice() };
  const a = accounts_()[s.e];
  if (!a || a.status !== 'ok') return null;
  return { role: 'friend', email: s.e, name: a.name || s.e.split('@')[0], menus: cleanMenus_(a.menus), level: levelOf_(a) };
}

function me_(email) {
  const owner = ownerEmail_(), a = accounts_()[email] || {};
  if (email === owner) return { email: email, name: a.name || '주인', role: 'owner', menus: MENUS.slice(), level: 'upload' };
  return { email: email, name: a.name || email.split('@')[0], role: 'friend', menus: cleanMenus_(a.menus), level: levelOf_(a) };
}

function dataName_(who) {
  return who.role === 'owner' ? 'data.json' : 'u-' + sha_(who.email).slice(0, 16) + '.json';
}

function login_(p) {
  const cid = CLIENT_ID || PropertiesService.getScriptProperties().getProperty('GOOGLE_CLIENT_ID') || '';
  if (!cid) return { ok: false, error: '구글 로그인이 아직 설정되지 않았어요' };
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(String(p.idToken || '')), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return { ok: false, error: '구글 로그인을 확인하지 못했어요. 다시 해 주세요.' };
  const t = JSON.parse(res.getContentText());
  if (t.aud !== cid || (t.iss !== 'accounts.google.com' && t.iss !== 'https://accounts.google.com')) return { ok: false, error: '이 사이트의 로그인이 아니에요' };
  if (String(t.email_verified) !== 'true' || !t.email) return { ok: false, error: '확인된 이메일이 없는 구글 계정이에요' };
  if (Number(t.exp) * 1000 < Date.now()) return { ok: false, error: '로그인 시간이 지났어요. 다시 해 주세요.' };
  const email = String(t.email).toLowerCase(), owner = ownerEmail_();
  return withLock_(function () {
    const accs = accounts_();
    let a = accs[email];
    if (email !== owner) {
      if (!a) {
        const waiting = Object.keys(accs).filter(function (k) { return accs[k].status === 'pending'; }).length;
        if (waiting >= MAX_PENDING) return { ok: false, error: '가입 신청이 너무 많아요. 나중에 다시 해 주세요.' };
        a = accs[email] = { name: clean_(t.name || email.split('@')[0], 30), status: 'pending', menus: NEW_MENUS.slice(), created: Date.now() };
      }
      a.last = Date.now();
      saveAccounts_(accs);
      if (a.status !== 'ok') return { ok: true, status: a.status, name: a.name };
    }
    const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    const ss = sessions_();
    ss[sha_(token)] = { e: email, x: Date.now() + SESSION_DAYS * 864e5 };
    saveSessions_(ss);
    return { ok: true, status: 'ok', session: token, me: me_(email) };
  });
}

function widgetToken_(who) {
  const ss = sessions_();
  const mine = Object.keys(ss).filter(function (k) { return ss[k] && ss[k].e === who.email && ss[k].w; })
    .sort(function (a, b) { return (ss[a].c || 0) - (ss[b].c || 0); });
  while (mine.length >= WIDGET_MAX) delete ss[mine.shift()];
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  ss[sha_(token)] = { e: who.email, x: Date.now() + WIDGET_DAYS * 864e5, w: 1, c: Date.now() };
  saveSessions_(ss);
  return { ok: true, token: token, me: me_(who.email), v: CODE_VERSION };
}

function accountList_() {
  const accs = accounts_();
  return Object.keys(accs).map(function (e) {
    const a = accs[e];
    return { email: e, name: a.name || '', status: a.status || 'pending', menus: cleanMenus_(a.menus), level: levelOf_(a), created: a.created || 0, last: a.last || 0 };
  }).sort(function (x, y) { return (x.status === 'pending' ? 0 : 1) - (y.status === 'pending' ? 0 : 1) || y.created - x.created; });
}

function accountSave_(p) {
  const email = String(p.email || '').toLowerCase();
  const accs = accounts_();
  if (!accs[email]) return { ok: false, error: '없는 계정이에요' };
  const a = accs[email];
  if (typeof p.name === 'string' && p.name.trim()) a.name = clean_(p.name, 30);
  if (['ok', 'pending', 'blocked'].indexOf(p.status) !== -1) a.status = p.status;
  if (Array.isArray(p.menus)) a.menus = cleanMenus_(p.menus);
  if (LEVELS.indexOf(p.level) !== -1) a.level = p.level;
  saveAccounts_(accs);
  if (a.status !== 'ok') {
    // 막거나 다시 신청 상태로 돌리면 그 계정의 세션을 모두 끊어요
    const ss = sessions_();
    Object.keys(ss).forEach(function (k) { if (ss[k].e === email) delete ss[k]; });
    saveSessions_(ss);
  }
  return { ok: true, accounts: accountList_() };
}

function accountDelete_(p) {
  const email = String(p.email || '').toLowerCase();
  const accs = accounts_();
  if (!accs[email]) return { ok: false, error: '없는 계정이에요' };
  delete accs[email];
  saveAccounts_(accs);
  const ss = sessions_();
  Object.keys(ss).forEach(function (k) { if (ss[k].e === email) delete ss[k]; });
  saveSessions_(ss);
  const f = findFile_(folder_('기록'), 'u-' + sha_(email).slice(0, 16) + '.json');
  if (f) f.setTrashed(true);
  return { ok: true, accounts: accountList_() };
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function cachedFolder_(prop, make) {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty(prop);
  if (id) {
    try {
      const f = DriveApp.getFolderById(id);
      if (!f.isTrashed()) return f;
    } catch (e) {}
  }
  const f = make();
  props.setProperty(prop, f.getId());
  return f;
}

function root_() {
  return cachedFolder_('root', function () {
    const top = DriveApp.getRootFolder();
    const it = top.getFoldersByName(ROOT_NAME);
    return it.hasNext() ? it.next() : top.createFolder(ROOT_NAME);
  });
}

function folder_(name) {
  return cachedFolder_('folder:' + name, function () {
    const root = root_();
    const it = root.getFoldersByName(name);
    return it.hasNext() ? it.next() : root.createFolder(name);
  });
}

function findFile_(folder, name) {
  const it = folder.getFilesByName(name);
  while (it.hasNext()) {
    const f = it.next();
    if (!f.isTrashed()) return f;
  }
  return null;
}

function writeText_(folder, name, text) {
  const f = findFile_(folder, name);
  if (f) f.setContent(text);
  else folder.createFile(name, text, MimeType.PLAIN_TEXT);
}

function isPublic_(f) {
  try {
    const a = f.getSharingAccess();
    return a === DriveApp.Access.ANYONE || a === DriveApp.Access.ANYONE_WITH_LINK;
  } catch (e) {
    return false;
  }
}

function share_(f, on) {
  if (on) f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  else f.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
}

function kindOf_(f) {
  const decks = folder_('발표').getId(), inbox = folder_(INBOX).getId();
  const ps = f.getParents();
  while (ps.hasNext()) {
    const id = ps.next().getId();
    if (id === decks) return 'decks';
    if (id === inbox) return 'inbox';
  }
  return 'files';
}

// 자료실·발표 폴더 안의 파일만 다뤄요. 다른 드라이브 파일은 건드리지 않아요.
function mine_(id) {
  const f = DriveApp.getFileById(String(id || ''));
  const ok = [folder_('자료실').getId(), folder_('발표').getId(), folder_(INBOX).getId()];
  if (f.isTrashed()) throw new Error('지운 파일이에요');
  const ps = f.getParents();
  while (ps.hasNext()) if (ok.indexOf(ps.next().getId()) !== -1) return f;
  throw new Error('MY BASE 폴더의 파일이 아니에요');
}

function item_(f, kind) {
  let from = '', note = '', by = '';
  try {
    const d = JSON.parse(f.getDescription() || '{}');
    if (kind === 'inbox') { from = d.from || ''; note = d.note || ''; } else by = d.by || '';
  } catch (e) {}
  return {
    from: from,
    note: note,
    by: by,
    id: f.getId(),
    name: f.getName(),
    mime: f.getMimeType(),
    size: f.getSize(),
    updated: f.getLastUpdated().getTime(),
    public: isPublic_(f),
    url: f.getUrl(),
    kind: kind
  };
}

function list_(onlyPublic) {
  const out = [];
  [['files', '자료실'], ['decks', '발표'], ['inbox', INBOX]].forEach(function (pair) {
    const it = folder_(pair[1]).getFiles();
    while (it.hasNext()) {
      const f = it.next();
      if (f.isTrashed()) continue;
      if (onlyPublic && !isPublic_(f)) continue;
      out.push(item_(f, pair[0]));
    }
  });
  out.sort(function (a, b) { return b.updated - a.updated; });
  return out;
}

function upload_(p, who) {
  const bytes = Utilities.base64Decode(String(p.data || ''));
  if (!bytes.length) return { ok: false, error: '빈 파일이에요' };
  if (bytes.length > MAX_BYTES) return { ok: false, error: '파일이 너무 커요' };
  const kind = p.kind === 'decks' ? 'decks' : 'files';
  const blob = Utilities.newBlob(bytes, String(p.mime || 'application/octet-stream'), String(p.name || '이름 없는 파일'));
  const f = folder_(kind === 'decks' ? '발표' : '자료실').createFile(blob);
  if (who && who.role !== 'owner') {
    // 친구가 올린 파일: 누가 올렸는지 적어 두고, 공개는 주인만 바꿔요
    f.setDescription(JSON.stringify({ by: clean_(who.name || who.email, 30), byEmail: who.email, at: Date.now() }));
  } else if (p.public) share_(f, true);
  return { ok: true, item: item_(f, kind) };
}

// '파일 보내기' 링크의 받기 표. 처음 부를 때 만들어 두고, inboxReset 으로 바꿀 수 있어요.
// 보내는 사람이 '공개'를 고를 수 있게 할지(주인 스위치). 처음에는 켜져 있어요.
// 켜져 있으면 '공개'로 보낸 파일만 공개 자료실에 올라가고, '주인에게만'으로 보낸 파일은 나만 봐요.
function inboxPublic_() {
  const v = PropertiesService.getScriptProperties().getProperty('inboxPublic');
  return v === null ? true : v === 'true';
}
// 보낸 사람이 공개를 골랐는지(설명에 pub). 예전 파일(pub 없음)은 공개로 보냈던 것으로 봐요
function inboxWantsPublic_(f) {
  try { const d = JSON.parse(f.getDescription() || '{}'); return d.pub !== false; } catch (e) { return true; }
}

function inboxTokenOk_(t) {
  return !!t && t === PropertiesService.getScriptProperties().getProperty('inboxToken');
}

// 드라이브 저장 공간 (바이트). limit 이 0 이하이면 제한 없음
function quota_() {
  try { return { used: DriveApp.getStorageUsed(), limit: DriveApp.getStorageLimit() }; } catch (e) { return null; }
}

function inboxToken_() {
  const props = PropertiesService.getScriptProperties();
  let t = props.getProperty('inboxToken');
  if (!t) { t = Utilities.getUuid().replace(/-/g, ''); props.setProperty('inboxToken', t); }
  return t;
}

function clean_(text, max) {
  return String(text || '').replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

// 다른 사람이 보낸 파일 받기
function inbox_(p) {
  if (!inboxTokenOk_(p.token)) {
    return { ok: false, error: '받기 링크가 맞지 않아요. 받은 링크를 다시 확인해 주세요.' };
  }
  const cache = CacheService.getScriptCache();
  const count = Number(cache.get('inboxCount') || 0);
  if (count >= INBOX_PER_HOUR) return { ok: false, error: '지금은 파일이 너무 많이 와서 받을 수 없어요. 잠시 뒤에 다시 보내 주세요.' };
  const bytes = Utilities.base64Decode(String(p.data || ''));
  if (!bytes.length) return { ok: false, error: '빈 파일이에요' };
  if (bytes.length > INBOX_MAX_BYTES) return { ok: false, error: '파일이 너무 커요 (20MB까지)' };
  const props = PropertiesService.getScriptProperties();
  const today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
  let day = {};
  try { day = JSON.parse(props.getProperty('inboxDay') || '{}') || {}; } catch (e) { day = {}; }
  if (day.d !== today) day = { d: today, n: 0, b: 0 };
  if (day.n >= INBOX_PER_DAY || day.b + bytes.length > INBOX_DAY_BYTES) return { ok: false, error: '오늘은 더 받을 수 없어요. 내일 다시 보내 주세요.' };
  const from = clean_(p.from, 30) || '이름 없음';
  const note = String(p.note || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, 300);
  const name = clean_(p.name, 120) || '이름 없는 파일';
  const blob = Utilities.newBlob(bytes, String(p.mime || 'application/octet-stream').slice(0, 100), name);
  const f = folder_(INBOX).createFile(blob);
  const pub = inboxPublic_() && p.public !== false;   // 보내는 사람이 고른 것(예전 보내기 화면은 public 이 없어서 공개)
  f.setDescription(JSON.stringify({ from: from, note: note, at: Date.now(), pub: p.public !== false }));
  if (pub) share_(f, true);
  cache.put('inboxCount', String(count + 1), 3600);
  day.n += 1; day.b += bytes.length;
  props.setProperty('inboxDay', JSON.stringify(day));
  return { ok: true, public: pub };
}

// ===== 학교 시간표 (나이스 교육정보 개방 포털) =====
// 계정마다 자기 학교·학년·반을 고르면(저장 파일의 school) 그 반 시간표를 받아요. 인증키는 스크립트 속성 NEIS_KEY.
function neis_(path, params) {
  const key = String(PropertiesService.getScriptProperties().getProperty('NEIS_KEY') || '').trim();
  if (!key) throw new Error('나이스 인증키가 아직 없어요. Apps Script 프로젝트 설정 → 스크립트 속성에 NEIS_KEY 를 넣어 주세요.');
  const q = Object.assign({ KEY: key, Type: 'json', pIndex: 1, pSize: 1000 }, params);
  const url = 'https://open.neis.go.kr/hub/' + path + '?' + Object.keys(q).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&');
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('나이스에 연결하지 못했어요 (' + res.getResponseCode() + ')');
  const data = JSON.parse(res.getContentText());
  if (!data[path]) {
    const r = data.RESULT || {};
    if (r.CODE === 'INFO-200') return [];
    throw new Error('나이스 답: ' + (r.MESSAGE || r.CODE || '알 수 없는 오류'));
  }
  return (data[path][1] && data[path][1].row) || [];
}

function cleanSchool_(s) {
  if (!s || typeof s !== 'object') return null;
  const office = String(s.office || ''), code = String(s.code || '');
  const grade = String(s.grade || ''), cls = String(s.cls || '');
  if (!/^[A-Z]\d{2}$/.test(office) || !/^\d{7}$/.test(code) || !/^\d{1,2}$/.test(grade) || !/^[\w가-힣-]{1,10}$/.test(cls)) return null;
  return { name: clean_(s.name, 40), office: office, code: code, kind: clean_(s.kind, 20), grade: grade, cls: cls };
}

// 그 계정의 저장 파일에 적힌 학교 (위젯처럼 school 을 보내지 않을 때)
function schoolOf_(who) {
  const f = findFile_(folder_('기록'), dataName_(who));
  if (!f) return null;
  try { return cleanSchool_((JSON.parse(f.getBlob().getDataAsString('UTF-8')) || {}).school); } catch (e) { return null; }
}

function schoolFind_(q) {
  q = String(q || '').replace(/\s+/g, '').slice(0, 30);
  if (q.length < 2) throw new Error('학교 이름을 두 글자 이상 적어 주세요');
  return neis_('schoolInfo', { SCHUL_NM: q }).slice(0, 30).map(function (r) {
    return {
      name: r.SCHUL_NM, office: r.ATPT_OFCDC_SC_CODE, code: r.SD_SCHUL_CODE, kind: r.SCHUL_KND_SC_NM || '',
      place: r.LCTN_SC_NM || '', addr: String(r.ORG_RDNMA || '').split(' ').slice(0, 3).join(' ')
    };
  });
}

function schoolYear_() {
  const ym = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM').split('-');
  return Number(ym[1]) >= 3 ? Number(ym[0]) : Number(ym[0]) - 1;
}

// 학년별 반 목록 { "1": ["1","2",…], … }
function schoolClasses_(p) {
  const sc = cleanSchool_({ office: p.office, code: p.code, grade: '1', cls: '1' });
  if (!sc) throw new Error('학교 정보가 이상해요');
  const cache = CacheService.getScriptCache(), ck = 'cls:' + sc.office + sc.code;
  const hit = cache.get(ck);
  if (hit) return JSON.parse(hit);
  let y = schoolYear_(), rows = neis_('classInfo', { ATPT_OFCDC_SC_CODE: sc.office, SD_SCHUL_CODE: sc.code, AY: y });
  if (!rows.length) rows = neis_('classInfo', { ATPT_OFCDC_SC_CODE: sc.office, SD_SCHUL_CODE: sc.code, AY: y - 1 });
  const out = {};
  rows.forEach(function (r) {
    const g = String(r.GRADE || ''), c = String(r.CLASS_NM || '');
    if (!g || !c) return;
    (out[g] = out[g] || []).indexOf(c) === -1 && out[g].push(c);
  });
  Object.keys(out).forEach(function (g) { out[g].sort(function (a, b) { return (Number(a) || 0) - (Number(b) || 0) || (a < b ? -1 : 1); }); });
  cache.put(ck, JSON.stringify(out), 21600);
  return out;
}

// 지난 2주 ~ 다음 주 시간표. 모양은 사이트 만들기(tools/neis.py)의 timetable-live.json 과 같아요.
function schoolTt_(sc) {
  const DAY = 864e5, now = new Date();
  const dow = Number(Utilities.formatDate(now, 'Asia/Seoul', 'u'));   // 1=월 … 7=일
  let monday = now.getTime() - (dow - 1) * DAY;
  if (dow >= 6) monday += 7 * DAY;   // 토·일이면 다가오는 주를 '이번 주'로 봐요
  const ymd = function (ms, f) { return Utilities.formatDate(new Date(ms), 'Asia/Seoul', f || 'yyyy-MM-dd'); };
  const start = monday - 14 * DAY, end = monday + 11 * DAY;
  const cache = CacheService.getScriptCache(), ck = 'tt2:' + [sc.office, sc.code, sc.grade, sc.cls, ymd(start, 'yyyyMMdd')].join(':');
  const hit = cache.get(ck);
  if (hit) return JSON.parse(hit);
  const path = sc.kind.indexOf('초등') !== -1 ? 'elsTimetable' : sc.kind.indexOf('중학') !== -1 ? 'misTimetable' : 'hisTimetable';
  const rows = neis_(path, {
    ATPT_OFCDC_SC_CODE: sc.office, SD_SCHUL_CODE: sc.code, GRADE: sc.grade, CLASS_NM: sc.cls,
    TI_FROM_YMD: ymd(start, 'yyyyMMdd'), TI_TO_YMD: ymd(end, 'yyyyMMdd')
  });
  const days = {};
  rows.forEach(function (r) {
    const d = String(r.ALL_TI_YMD || ''), per = Number(r.PERIO || 0), subj = String(r.ITRT_CNTNT || '').replace(/^-/, '').trim();
    if (d.length !== 8 || per < 1 || per > 12) return;
    const key = d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6);
    const wd = new Date(key + 'T12:00:00+09:00').getUTCDay();
    if (wd === 0 || wd === 6) return;
    (days[key] = days[key] || {})[per] = subj;
  });
  const outDays = {}, count = {};
  Object.keys(days).sort().forEach(function (k) {
    const per = days[k], n = Math.max.apply(null, Object.keys(per).map(Number)), list = [];
    for (let i = 1; i <= n; i++) list.push(per[i] || '');
    outDays[k] = list;
    const wd = new Date(k + 'T12:00:00+09:00').getUTCDay();
    list.forEach(function (s, i) { const c = (count[wd + ':' + i] = count[wd + ':' + i] || {}); c[s] = (c[s] || 0) + 1; });
  });
  const usual = {};
  Object.keys(count).forEach(function (key) {
    const parts = key.split(':'), c = count[key];
    const best = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; })[0];
    (usual[parts[0]] = usual[parts[0]] || [])[Number(parts[1])] = best;
  });
  Object.keys(usual).forEach(function (wd) { for (let i = 0; i < usual[wd].length; i++) if (usual[wd][i] === undefined) usual[wd][i] = ''; });
  const out = {
    fetchedAt: Utilities.formatDate(now, 'Asia/Seoul', 'yyyy-MM-dd HH:mm'), source: 'neis', custom: true,
    school: { name: sc.name, grade: sc.grade, cls: sc.cls }, from: ymd(start), to: ymd(end), days: outDays, usual: usual
  };
  try { out.meals = schoolMeals_(sc, ymd(start, 'yyyyMMdd'), ymd(end, 'yyyyMMdd')); } catch (e) { out.meals = {}; }   // 급식은 못 받아도 시간표는 보여 줘요
  try { cache.put(ck, JSON.stringify(out), 10800); } catch (e) {}
  return out;
}

// 급식 식단 { 날짜: { b(아침)|l(점심)|d(저녁): { m: [메뉴], k: 열량 } } }. 모양은 tools/neis.py 와 같아요.
function schoolMeals_(sc, from, to) {
  const rows = neis_('mealServiceDietInfo', { ATPT_OFCDC_SC_CODE: sc.office, SD_SCHUL_CODE: sc.code, MLSV_FROM_YMD: from, MLSV_TO_YMD: to });
  const KIND = { '1': 'b', '2': 'l', '3': 'd' }, out = {};
  rows.forEach(function (r) {
    const d = String(r.MLSV_YMD || ''), k = KIND[String(r.MMEAL_SC_CODE || '')];
    if (d.length !== 8 || !k) return;
    const m = String(r.DDISH_NM || '').split(/<br\s*\/?>/i).map(mealDish_).filter(Boolean).slice(0, 20);
    if (!m.length) return;
    const meal = { m: m }, kcal = parseFloat(String(r.CAL_INFO || '').replace(/[^\d.]/g, ''));
    if (kcal > 0) meal.k = Math.round(kcal);
    const key = d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6);
    (out[key] = out[key] || {})[k] = meal;
  });
  return out;
}

// 메뉴 한 줄에서 알레르기 번호(예: '(5.6.13)', '*5.6.16.')와 표시 기호를 떼요.
function mealDish_(s) {
  return String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s*\(\s*\d{1,2}(?:\s*[.,]\s*\d{1,2})*\s*\.?\s*\)/g, '')
    .replace(/\s*\d{1,2}(?:\.\d{1,2})+\.?\s*$/, '')
    .replace(/([가-힣)])\d{1,2}\.\s*$/, '$1')
    .replace(/[*#@^＊＃]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

// 아침 작업이 'MY BASE 읽기 기록' 폴더에 올린 reading-날짜.json 을 최근 것부터 돌려줘요.
// have 에 { 날짜: 마지막 수정 시각 } 을 보내면 바뀌지 않은 날은 내용 없이 돌려줘요.
function readings_(p) {
  const it = folder_(MARKS).getFiles();
  const byName = {};
  while (it.hasNext()) {
    const f = it.next();
    const n = f.getName();
    if (!/^reading-\d{4}-\d{2}-\d{2}\.json$/.test(n) || f.isTrashed()) continue;
    if (!byName[n] || byName[n].getLastUpdated() < f.getLastUpdated()) byName[n] = f;
  }
  const have = p.have && typeof p.have === 'object' ? p.have : {};
  const limit = Math.min(Math.max(Number(p.limit) || 21, 1), 40);
  const names = Object.keys(byName).sort().reverse().slice(0, limit);
  const out = { ok: true, days: [] };
  names.forEach(function (n, i) {
    const f = byName[n];
    const date = n.slice(8, 18);
    const u = f.getLastUpdated().getTime();
    if (have[date] === u) {
      out.days.push({ date: date, u: u, same: true });
      return;
    }
    let d;
    try {
      d = JSON.parse(f.getBlob().getDataAsString('UTF-8'));
    } catch (e) {
      return;
    }
    if (!d || typeof d !== 'object') return;
    if (i === 0) {
      if (Array.isArray(d.wordbook)) out.wordbook = d.wordbook;
      if (Array.isArray(d.tests)) out.tests = d.tests;
      if (typeof d.streak === 'number') out.streak = d.streak;
    }
    delete d.wordbook;
    delete d.tests;
    delete d.streak;
    d.date = date;
    d.u = u;
    out.days.push(d);
  });
  return out;
}

// ===== MY BASE 코드 끝 (이 줄 아래에는 아무것도 없어야 해요) =====
