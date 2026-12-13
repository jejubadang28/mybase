// MY BASE 사이트 만들기
// 1) app.html 에 스타일·자료·동작을 모두 합쳐 한 파일로 만들고
// 2) 그 파일을 비밀번호로 잠가 dist/index.html 로 만들어요 (StatiCrypt, 디자인은 login-template.html)
// 3) 공개 자료실(share.html)에는 공개로 표시한 파일과 발표만 따로 넣어요 (dist/public.js)
// 4) slides 폴더의 발표 중 공개가 아닌 것은 같은 비밀번호로 잠가요
// 5) DRIVE_URL·DRIVE_KEY 가 있으면 구글 드라이브에 저장해요 (drive/Code.gs)
// 실행: STATICRYPT_PASSWORD=비밀번호 node build.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

// 멈출 때는 실행 결과 첫 화면(Annotations)에도 이유가 보이게 해요.
function stop(msg) {
  console.error('\n[멈춤] ' + msg + '\n');
  if (process.env.GITHUB_ACTIONS) console.log('::error title=사이트 만들기 멈춤::' + msg);
  process.exit(1);
}
process.on('uncaughtException', (e) => stop(String((e && e.message) || e)));

const password = process.env.STATICRYPT_PASSWORD || '';
if (!password) stop('비밀번호가 없어요. Settings → Secrets and variables → Actions 에서 이름이 정확히 STATICRYPT_PASSWORD 인 Repository secret 을 만들어 주세요.');

// ---------- 구글 드라이브 연결 (없으면 이 기기에만 저장) ----------
const DRIVE_URL = (process.env.DRIVE_URL || '').trim();
const DRIVE_KEY = (process.env.DRIVE_KEY || '').trim();
if (DRIVE_URL && !/^https:\/\/script\.google\.com\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/.test(DRIVE_URL)) stop('DRIVE_URL 이 웹 앱 주소 모양이 아니에요. https://script.google.com/macros/s/ 로 시작하고 /exec 로 끝나는 주소를 넣어 주세요.');
if (DRIVE_URL && DRIVE_KEY.length < 16) stop('DRIVE_KEY 가 없거나 16자보다 짧아요. 드라이브 코드 맨 위 KEY 와 같은 값을 넣어 주세요.');
if (!DRIVE_URL && DRIVE_KEY) stop('DRIVE_KEY 만 있고 DRIVE_URL 이 없어요. 웹 앱 주소를 DRIVE_URL 로 넣어 주세요.');
console.log(DRIVE_URL ? '구글 드라이브 연결: 켜짐' : '구글 드라이브 연결: 없음 (이 기기에만 저장)');
// 구글 로그인: login.json 의 googleClientId(또는 GitHub Variables 의 GOOGLE_CLIENT_ID)가 있으면 사이트 비밀번호 대신 구글 계정으로 들어와요.
// 이때 사이트 화면에는 드라이브 KEY 를 넣지 않고(세션으로 확인), 나이스 시간표도 드라이브에만 올려요.
// 드라이브 코드의 답을 읽어요. JSON 이 아니면(구글 오류 화면) 그 화면의 글을 조금 보여 줘요.
async function driveJson(r) {
  const text = await r.text();
  try { return JSON.parse(text); } catch (e) {
    const t = (text.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
    const body = text.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    throw new Error('드라이브가 JSON 대신 웹페이지로 답했어요 (HTTP ' + r.status + ') ' + (t ? '[' + t + '] ' : '') + body.slice(0, 240));
  }
}
const loginConf = existsSync('login.json') ? JSON.parse(readFileSync('login.json', 'utf8')) : {};
const CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || loginConf.googleClientId || '').trim();
if (CLIENT_ID && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(CLIENT_ID)) stop('GOOGLE_CLIENT_ID 모양이 이상해요. 구글 클라우드에서 받은 "…apps.googleusercontent.com" 으로 끝나는 클라이언트 ID 를 넣어 주세요.');
let AUTH_MODE = !!CLIENT_ID;
if (AUTH_MODE && !(DRIVE_URL && DRIVE_KEY)) { AUTH_MODE = false; console.log('구글 로그인은 드라이브 연결(DRIVE_URL·DRIVE_KEY)이 있어야 해서 이번에는 비밀번호 방식으로 만들어요.'); }
const drivePublic = DRIVE_URL ? `<script>window.DRIVE = ${JSON.stringify({ url: DRIVE_URL })};</script>\n` : '';

// 드라이브 코드 저절로 바꾸기: Apps Script 에 시작 파일(drive/Boot.gs)을 붙여 넣어 두었으면,
// 이번 커밋의 drive/Code.gs 로 바꾸라고 알려요. 시작 파일이 아니면(예전 방식) 알림만 남기고 넘어가요.
async function driveCodeUpdate() {
  const sha = (process.env.GITHUB_SHA || '').trim();
  if (!DRIVE_URL || !DRIVE_KEY || !/^[0-9a-f]{40}$/.test(sha)) return;
  try {
    const { createHash } = await import('node:crypto');
    const hash = createHash('sha256').update(readFileSync('drive/Code.gs')).digest('hex');
    const r = await fetch(DRIVE_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'codeUpdate', key: DRIVE_KEY, sha, hash }),
      signal: AbortSignal.timeout(60000),
    });
    const j = await driveJson(r);
    if (j && j.ok) console.log(j.changed ? `드라이브 코드를 새 코드로 바꿨어요 (코드 ${j.v || '?'}).` : '드라이브 코드: 바뀐 것 없음.');
    else if (j && typeof j.boot === 'undefined') console.log('드라이브 코드: 아직 시작 파일(drive/Boot.gs)을 붙여 넣지 않아서 저절로 바꾸지 못해요.');
    else console.log('드라이브 코드를 바꾸지 못했어요: ' + ((j && j.error) || '답이 없어요'));
  } catch (e) {
    console.log('드라이브 코드를 바꾸지 못했어요: ' + ((e && e.message) || e));
  }
}
await driveCodeUpdate();

// 앱에서 발표의 '공개하기'나 '지우기'를 누르면 드라이브 기록(data.json)의 siteDecks 에 적혀요.
// 여기서 그 기록을 읽어 와서 사이트를 그대로 맞춰요. 못 읽으면 data.js 에 적힌 대로만 만들어요.
async function driveStore() {
  if (!DRIVE_URL || !DRIVE_KEY) return null;
  try {
    const r = await fetch(DRIVE_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'load', key: DRIVE_KEY }),
      signal: AbortSignal.timeout(20000),
    });
    const j = await driveJson(r);
    return j && j.ok && j.data && typeof j.data === 'object' ? j.data : null;
  } catch (e) {
    console.log('드라이브 기록을 읽지 못했어요. data.js 에 적힌 대로 만들어요. (' + ((e && e.message) || e) + ')');
    return null;
  }
}
const remembered = await driveStore();
const deckMarks = remembered && remembered.siteDecks && typeof remembered.siteDecks === 'object' ? remembered.siteDecks : {};

const read = (p) => readFileSync(p, 'utf8');
const readJson = (p, fallback) => (existsSync(p) ? JSON.parse(read(p)) : fallback);
const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
function swap(html, from, to, label) {
  if (!html.includes(from)) throw new Error(`[멈춤] ${label}: "${from}" 을(를) 찾지 못했어요.`);
  return html.replace(from, () => to);
}

rmSync('dist', { recursive: true, force: true });
rmSync('.build', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
mkdirSync('.build', { recursive: true });

// ---------- 아침 읽기 자료 모으기 ----------
const idx = readJson('reading/index.json', { streak: 0, days: [] });
const readings = (idx.days || [])
  .filter((d) => existsSync(`reading/${d}.json`))
  .map((d) => readJson(`reading/${d}.json`));
const READING = {
  streak: idx.streak || 0,
  readings,
  wordbook: readJson('reading/wordbook.json', []),
  tests: readJson('reading/tests.json', []),
  roots: readJson('reading/roots.json', { en: [], ko: [] }),
};
console.log(`아침 읽기 ${readings.length}일치, 단어장 ${READING.wordbook.length}개를 넣었어요.`);
// 나이스에서 받은 우리 반 시간표(바뀐 수업 포함). 없으면 data.js 의 기본 시간표만 써요.
let ttLive = null;
try {
  if (process.env.TIMETABLE_LIVE && existsSync(process.env.TIMETABLE_LIVE)) ttLive = JSON.parse(readFileSync(process.env.TIMETABLE_LIVE, 'utf8'));
} catch (e) { ttLive = null; }
console.log(ttLive ? `나이스 시간표: ${Object.keys(ttLive.days || {}).length}일 치 (받은 때 ${ttLive.fetchedAt})` : '나이스 시간표: 없음 (기본 시간표만)');

// ---------- 구글 로그인 준비: 드라이브 코드에 클라이언트 ID·잠긴 발표 열쇠·시간표를 올려요 ----------
// 드라이브 코드가 아직 예전 버전이라 못 받으면, 아무도 못 들어오는 일이 없게 이번에는 비밀번호 방식으로 만들어요.
if (AUTH_MODE) {
  let ok = false, why = '';
  try {
    const salt = JSON.parse(read('.staticrypt.json')).salt;
    const siteHash = await require('staticrypt/lib/cryptoEngine.js').hashPassword(password, salt);
    const r = await fetch(DRIVE_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'ciPut', key: DRIVE_KEY, clientId: CLIENT_ID, siteHash, tt: ttLive }),
      signal: AbortSignal.timeout(30000),
    });
    const j = await driveJson(r);
    ok = !!(j && j.ok && j.auth === 'ready');
    why = (j && j.error) || (j && j.ok ? '드라이브 코드가 예전 버전이에요' : '답이 없어요');
  } catch (e) {
    why = (e && e.message) || String(e);
  }
  if (ok) console.log('드라이브 코드가 구글 로그인을 받을 준비가 됐어요 (클라이언트 ID·잠긴 발표 열쇠·시간표를 올렸어요).');
  else {
    AUTH_MODE = false;
    const msg = '구글 로그인을 켜지 못해서 이번에는 사이트 비밀번호 방식으로 만들어요: ' + why + '. 드라이브 코드를 새 버전으로 붙여 넣고 배포했는지 확인해 주세요.';
    console.log(msg);
    if (process.env.GITHUB_ACTIONS) console.log('::warning title=구글 로그인 꺼짐::' + msg);
  }
}
console.log(AUTH_MODE ? '들어오는 방법: 구글 로그인 (사이트 비밀번호 없음)' : '들어오는 방법: 사이트 비밀번호');
const driveApp = !DRIVE_URL ? '' : AUTH_MODE
  ? `window.DRIVE = ${JSON.stringify({ url: DRIVE_URL })};\nwindow.AUTH = ${JSON.stringify({ clientId: CLIENT_ID })};\n`
  : `window.DRIVE = ${JSON.stringify({ url: DRIVE_URL, key: DRIVE_KEY })};\n`;

// ---------- 자료 목록 읽기 (data.js) ----------
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(read('data.js'), ctx);
const S = ctx.window.SITE || {};
// 앱에서 지운 발표는 빼고, 공개·비공개를 바꾼 발표는 바꾼 대로 써요.
const gone = (S.decks || []).filter((d) => deckMarks[d.id] && deckMarks[d.id].hidden);
const decks = (S.decks || []).filter((d) => gone.indexOf(d) === -1).map((d) => {
  const k = deckMarks[d.id];
  return k && typeof k.public === 'boolean' ? { ...d, public: k.public } : d;
});
for (const d of gone) console.log(`발표 "${d.title}" 은 앱에서 지웠어요. 사이트에 넣지 않아요.`);
for (const d of decks) {
  if (!!d.public !== !!(S.decks || []).filter((x) => x.id === d.id)[0].public) console.log(`발표 "${d.title}" 은 앱에서 ${d.public ? '공개' : '나만 보기'}로 바꿨어요.`);
}
// ---------- 앱 한 파일로 합치기 ----------
let app = read('app.html');
app = swap(app, '<link rel="stylesheet" href="style.css">', `<style>\n${read('style.css')}\n</style>`, 'app.html 스타일');
app = swap(app, '<script src="data.js"></script>', `<script>\n${safe(read('data.js'))}\nwindow.SITE.decks = ${safe(JSON.stringify(decks))};\n${safe(driveApp)}window.READING = ${safe(JSON.stringify(READING))};\nwindow.TT_LIVE = ${safe(JSON.stringify(AUTH_MODE ? null : ttLive))};\n</script>`, 'app.html 자료');
app = swap(app, '<script src="script.js"></script>', `<script>\n${safe(read('script.js'))}\n</script>`, 'app.html 동작');
if (!AUTH_MODE) app = swap(app, 'class="logout" href="index.html"', 'class="logout" href="index.html?staticrypt_logout"', 'app.html 로그아웃');
writeFileSync('.build/index.html', app);

if (AUTH_MODE) {
  // 구글 로그인: 앱은 잠그지 않고 그대로 올려요. 대신 드라이브 코드가 계정마다 확인해요.
  writeFileSync('dist/index.html', app);
} else {
// ---------- 비밀번호로 잠그기 ----------
execFileSync('npx', [
  'staticrypt', '.build/index.html',
  '-d', 'dist',
  '--template', 'login-template.html',
  '--template-error', '비밀번호가 맞지 않아요. 다시 입력해 주세요.',
  '--remember', '30',
  '--short',
], { stdio: 'inherit', env: process.env });
}
if (!existsSync('dist/index.html')) throw new Error('[멈춤] 사이트 첫 파일(dist/index.html)이 만들어지지 않았어요.');

// ---------- 공개 자료실 ----------
const pub = {
  name: S.name || 'MY BASE',
  files: (S.files || []).filter((f) => f.public),
  decks: decks.filter((d) => d.public),
  events: [], periods: [], timetable: {}, links: [],
};
writeFileSync('dist/public.js', `/* 공개로 표시한 자료만 들어 있어요. build.mjs 가 만들어요. */\nwindow.SITE = ${JSON.stringify(pub, null, 2)};\n`);
// 위젯 앱이 읽는 기본 시간표 (data.js 에 이미 공개된 교시·과목만, 학교·반·선생님은 없어요)
writeFileSync('dist/widget.json', JSON.stringify({ periods: S.periods || [], timetable: S.timetable || {} }));
writeFileSync('dist/share.html', swap(read('share.html'), '<script src="data.js"></script>', `${drivePublic}<script src="public.js"></script>`, 'share.html 자료'));
writeFileSync('dist/send.html', swap(read('send.html'), '<!-- DRIVE -->', drivePublic, 'send.html 드라이브 주소'));
console.log(`공개 자료실: 파일 ${pub.files.length}개, 발표 ${pub.decks.length}개`);

// ---------- 나머지 파일 ----------
for (const f of ['style.css', 'script.js', 'manifest.json', 'sw.js', 'privacy.html']) cpSync(f, `dist/${f}`);
cpSync('icons', 'dist/icons', { recursive: true });
if (existsSync('book')) cpSync('book', 'dist/book', { recursive: true });   // 문제편 사진(잠금, 열쇠는 드라이브 쪽에만)

// ---------- 발표 (slides 폴더) ----------
if (existsSync('slides')) {
  const fileOf = (d) => (/^slides\/[^/]+$/.test(d.url || '') ? d.url.slice('slides/'.length) : null);
  const open = new Set(decks.filter((d) => d.public).map(fileOf).filter(Boolean));
  const dropped = new Set(gone.map(fileOf).filter(Boolean));
  const all = readdirSync('slides').filter((f) => !dropped.has(f));
  const locked = all.filter((f) => /\.html?$/i.test(f) && !open.has(f));
  mkdirSync('dist/slides', { recursive: true });
  for (const f of all) if (!locked.includes(f)) cpSync(`slides/${f}`, `dist/slides/${f}`, { recursive: true });
  if (locked.length) {
    // 잠금 화면이 한 칸 아래 폴더에서도 스타일·아이콘을 찾도록 주소 앞에 ../ 를 붙여요
    const tpl = read('login-template.html').replace(/\b(href|src)="(?!https?:|#|data:|\/)([^"]+)"/g, '$1="../$2"');
    writeFileSync('.build/login-template-sub.html', tpl);
    execFileSync('npx', [
      'staticrypt', ...locked.map((f) => `slides/${f}`),
      '-d', 'dist/slides',
      '--template', '.build/login-template-sub.html',
      '--template-error', '비밀번호가 맞지 않아요. 다시 입력해 주세요.',
      '--remember', '30',
      '--short',
    ], { stdio: 'inherit', env: process.env });
  }
  console.log(`발표: 잠금 ${locked.length}개, 공개 ${all.length - locked.length}개`);
}
rmSync('.build', { recursive: true, force: true });

console.log('\n다 만들었어요. dist 폴더가 실제로 올라가는 사이트예요.\n');
