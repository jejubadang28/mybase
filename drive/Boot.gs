// MY BASE 드라이브 코드 · 시작 파일 (저절로 새 코드로 바뀌는 판)
//
// 이 파일은 딱 한 번 붙여 넣어요. 실제 코드는 GitHub(jejubadang28/pawddy 의 drive/Code.gs, 예전 이름 mybase)에 있고,
// 사이트를 올릴 때마다(GitHub Actions) 그 코드가 바뀌었으면 여기로 받아 와서 드라이브에 보관하고 그걸로 일해요.
// 그래서 드라이브 코드가 바뀌어도 다시 붙여 넣거나 '새 버전으로 배포'를 하지 않아도 돼요.
//
// 지키는 것
// - 새 코드는 GitHub Actions 가 KEY(= GitHub 의 DRIVE_KEY)를 들고 와야만 받아요. 커밋 번호와 지문(sha256)이 맞아야 해요.
// - 받은 코드가 읽히지 않으면(문법 오류 등) 바꾸지 않고 전 코드를 그대로 써요.
// - 받은 코드는 드라이브 'MY BASE/기록/드라이브 코드.js' 와 캐시에 두어서, GitHub 가 잠깐 안 돼도 그대로 돌아가요.
// - 이 시작 파일이 쓰는 권한(드라이브, 바깥 주소 열기, 내 이메일)만 쓸 수 있어요. 새 권한이 필요한 코드가 오면 그때만 이 파일을 새로 붙여 넣어요.

const KEY = '';                       // 비워 두면 스크립트 속성 DRIVE_KEY 를 써요
const BOOT_VERSION = 1;
const BOOT_REPO = 'jejubadang28/pawddy';
const BOOT_PATH = 'drive/Code.gs';

function bootKey_() {
  return KEY || String(PropertiesService.getScriptProperties().getProperty('DRIVE_KEY') || '').trim();
}

// ---- 웹 앱 입구: 코드 바꾸기만 여기서 하고, 나머지는 받아 둔 코드에 넘겨요 ----
function doGet(e) { return bootApp_().doGet(e); }

function doPost(e) {
  let p = null;
  try { p = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) {}
  if (p && p.action === 'codeUpdate') {
    let out;
    try { out = bootUpdate_(p); } catch (err) { out = { ok: false, error: String((err && err.message) || err) }; }
    out.boot = BOOT_VERSION;
    return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
  }
  return bootApp_().doPost(e);
}

// 편집기에서 ▶ 실행하는 함수들
function setup() { bootApp_().setup(); }
function testRebuild() { bootApp_().testRebuild(); }
// 지금 쓰는 코드가 어느 커밋인지 실행 로그로 보여 줘요
function codeInfo() {
  const pr = PropertiesService.getScriptProperties();
  Logger.log('시작 파일 ' + BOOT_VERSION + ' · 코드 ' + (pr.getProperty('codeSha') || '(아직 없음)') + ' · 바꾼 때 ' + (pr.getProperty('codeAt') || '-'));
}

// ---- 받아 둔 코드 꺼내기 ----
let BOOT_APP_ = null;
function bootApp_() {
  if (BOOT_APP_) return BOOT_APP_;
  const pr = PropertiesService.getScriptProperties();
  let sha = pr.getProperty('codeSha') || '';
  let src = sha ? bootCacheGet_(sha) : null;
  if (!src && sha) {
    src = bootDriveRead_();
    if (src) bootCachePut_(sha, src);
  }
  if (!src) {   // 처음 한 번: 아직 받아 둔 코드가 없으면 GitHub 의 main 에서 받아요
    src = bootFetch_('main');
    sha = 'main';
    bootSave_(sha, src);
  }
  BOOT_APP_ = bootCompile_(src);
  return BOOT_APP_;
}

function bootCompile_(src) {
  const k = KEY ? 'const KEY = ' + JSON.stringify(KEY) + ';' : null;
  if (k) src = src.replace("const KEY = '';", k);
  const app = new Function(src + '\n;return {' +
    'doGet: typeof doGet === "function" ? doGet : null,' +
    'doPost: typeof doPost === "function" ? doPost : null,' +
    'setup: typeof setup === "function" ? setup : function () {},' +
    'testRebuild: typeof testRebuild === "function" ? testRebuild : function () {}' +
    '};')();
  if (typeof app.doPost !== 'function' || typeof app.doGet !== 'function') throw new Error('받은 코드에 doGet·doPost 가 없어요');
  return app;
}

// ---- 새 코드 받기 (GitHub Actions 가 불러요) ----
function bootUpdate_(p) {
  const key = bootKey_();
  if (key.length < 16 || String(p.key || '') !== key) return { ok: false, error: '열쇠가 맞지 않아요' };
  const sha = String(p.sha || '').toLowerCase(), hash = String(p.hash || '').toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(sha)) return { ok: false, error: '커밋 번호가 이상해요' };
  if (!/^[0-9a-f]{64}$/.test(hash)) return { ok: false, error: '지문이 이상해요' };
  const pr = PropertiesService.getScriptProperties();
  if (pr.getProperty('codeHash') === hash) {   // 내용이 같으면 받지 않아요
    if (pr.getProperty('codeSha') !== sha) pr.setProperty('codeSha', sha);
    return { ok: true, same: true, boot: BOOT_VERSION };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const src = bootFetch_(sha);
    if (bootHash_(src) !== hash) return { ok: false, error: '받은 코드의 지문이 달라서 바꾸지 않았어요' };
    try { bootCompile_(src); } catch (err) { return { ok: false, error: '새 코드를 읽지 못해서 전 코드를 그대로 써요: ' + ((err && err.message) || err) }; }
    bootSave_(sha, src);
    pr.setProperty('codeHash', hash);
    const v = (src.match(/const CODE_VERSION = (\d+)/) || [])[1] || '';
    return { ok: true, changed: true, boot: BOOT_VERSION, v: Number(v) || null };
  } finally {
    lock.releaseLock();
  }
}

function bootFetch_(ref) {
  const url = 'https://raw.githubusercontent.com/' + BOOT_REPO + '/' + ref + '/' + BOOT_PATH;
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  if (res.getResponseCode() !== 200) throw new Error('GitHub 에서 드라이브 코드를 받지 못했어요 (' + res.getResponseCode() + ')');
  return res.getContentText('UTF-8');
}

function bootHash_(src) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, src, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function bootSave_(sha, src) {
  bootDriveWrite_(src);
  bootCachePut_(sha, src);
  const pr = PropertiesService.getScriptProperties();
  pr.setProperty('codeSha', sha);
  pr.setProperty('codeAt', Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'));
}

// 캐시: 한 칸에 100KB 까지라 2만 자씩 나눠 둬요 (6시간)
function bootCacheGet_(sha) {
  const c = CacheService.getScriptCache(), n = Number(c.get('boot:' + sha + ':n') || 0);
  if (!n) return null;
  const keys = [];
  for (let i = 0; i < n; i++) keys.push('boot:' + sha + ':' + i);
  const got = c.getAll(keys), parts = [];
  for (let i = 0; i < n; i++) { if (got[keys[i]] == null) return null; parts.push(got[keys[i]]); }
  return parts.join('');
}

function bootCachePut_(sha, src) {
  try {
    const c = CacheService.getScriptCache(), o = {};
    let n = 0;
    for (let i = 0; i < src.length; i += 20000) o['boot:' + sha + ':' + (n++)] = src.slice(i, i + 20000);
    o['boot:' + sha + ':n'] = String(n);
    c.putAll(o, 21600);
  } catch (e) {}
}

// 드라이브 보관: MY BASE/기록/드라이브 코드.js
function bootFolder_() {
  const top = DriveApp.getRootFolder();
  let it = top.getFoldersByName('MY BASE');
  const root = it.hasNext() ? it.next() : top.createFolder('MY BASE');
  it = root.getFoldersByName('기록');
  return it.hasNext() ? it.next() : root.createFolder('기록');
}

function bootDriveRead_() {
  try {
    const id = PropertiesService.getScriptProperties().getProperty('codeFileId');
    if (!id) return null;
    const f = DriveApp.getFileById(id);
    return f.isTrashed() ? null : f.getBlob().getDataAsString('UTF-8');
  } catch (e) { return null; }
}

function bootDriveWrite_(src) {
  const pr = PropertiesService.getScriptProperties(), id = pr.getProperty('codeFileId');
  if (id) {
    try {
      const f = DriveApp.getFileById(id);
      if (!f.isTrashed()) { f.setContent(src); return; }
    } catch (e) {}
  }
  const f = bootFolder_().createFile('드라이브 코드.js', src, 'text/plain');
  pr.setProperty('codeFileId', f.getId());
}

// 권한 알림용: 받아 온 코드가 쓰는 서비스를 여기 적어 두어야 처음 실행할 때 권한을 함께 물어요 (부르지 않아요)
function bootScopes_() {
  DriveApp.getRootFolder();
  UrlFetchApp.fetch('https://example.com');
  Session.getEffectiveUser().getEmail();
}
