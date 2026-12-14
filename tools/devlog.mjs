// 개발일지 잠그기·풀기 — 다이어리의 '개발일지'(주인만 봐요)
//
// book/devlog.bin 은 문제집 글(book/text.bin)과 같은 열쇠(아침 영어 읽기 데이터베이스 bookplan/main.imgKey)로
// AES-GCM 잠금을 해 둔 파일이에요(앞 12바이트 iv). 앱은 주인이 받아 둔 store.bookImgKey 로 풀어요.
// 열쇠는 환경 변수 MB_BOOK_KEY 나 --key <파일> 로만 받아요. 저장소·로그·메시지에 열쇠와 평문을 남기지 마세요.
//
//   node tools/devlog.mjs open <평문.json> --key <열쇠 파일>   book/devlog.bin 을 풀어 평문으로 (저장소 밖 경로에)
//   node tools/devlog.mjs seal <평문.json> --key <열쇠 파일>   평문을 검사하고 book/devlog.bin 으로 잠가요
//
// 평문 모양: { "v": 1, "updated": "YYYY-MM-DD", "days": [ { "d": "YYYY-MM-DD", "t": "그날 제목", "tags": [...], "items": ["한 일", ...] } ] }
// 하루에 한 칸(d 가 겹치지 않게), 오래된 날부터. tags 는 TAGS 에서만 골라요.
import { readFileSync, writeFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const TAGS = ['아침 읽기', '사이트', '위젯 앱', '드라이브', '발표', '보안'];
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BIN = join(ROOT, 'book', 'devlog.bin');

function stop(msg) { console.error('개발일지: ' + msg); process.exit(1); }
function keyBytes() {
  const i = process.argv.indexOf('--key');
  const raw = (i > 0 ? readFileSync(process.argv[i + 1], 'utf8') : process.env.MB_BOOK_KEY || '').trim();
  if (!raw) stop('열쇠가 없어요 (MB_BOOK_KEY 또는 --key <파일>)');
  const b = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  if (b.length !== 32) stop('열쇠 길이가 이상해요');
  return crypto.subtle.importKey('raw', b, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
function check(j) {
  if (!j || j.v !== 1 || !Array.isArray(j.days)) stop('모양이 달라요 (v: 1, days: [])');
  let prev = '';
  j.days.forEach((x, n) => {
    const at = `days[${n}]`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.d || '')) stop(at + ' d 가 YYYY-MM-DD 가 아니에요');
    if (x.d <= prev) stop(at + ' 날짜가 겹치거나 순서가 바뀌었어요: ' + x.d);
    prev = x.d;
    if (typeof x.t !== 'string' || !x.t.trim() || x.t.length > 40) stop(at + ' t(제목)는 1~40자예요');
    if (!Array.isArray(x.tags) || x.tags.some(t => !TAGS.includes(t))) stop(at + ' tags 는 ' + TAGS.join(', ') + ' 에서만');
    if (!Array.isArray(x.items) || !x.items.length || x.items.some(s => typeof s !== 'string' || !s.trim())) stop(at + ' items 가 비었어요');
  });
}

const [cmd, file] = process.argv.slice(2);
if (!['open', 'seal'].includes(cmd) || !file) stop('node tools/devlog.mjs open|seal <평문.json> --key <열쇠 파일>');
if (resolve(file).startsWith(ROOT + '/')) stop('평문은 저장소 밖에 두세요 (공개 저장소예요)');
const key = await keyBytes();
if (cmd === 'open') {
  const buf = readFileSync(BIN);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, key, buf.subarray(12));
  writeFileSync(file, Buffer.from(plain));
  const j = JSON.parse(Buffer.from(plain).toString('utf8'));
  console.log(`풀었어요: ${j.days.length}일, 마지막 ${j.days.length ? j.days[j.days.length - 1].d : '-'}`);
} else {
  const text = readFileSync(file, 'utf8');
  const j = JSON.parse(text);
  check(j);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, Buffer.from(JSON.stringify(j), 'utf8'));
  writeFileSync(BIN, Buffer.concat([Buffer.from(iv), Buffer.from(ct)]));
  console.log(`잠갔어요: book/devlog.bin (${j.days.length}일, 마지막 ${j.days[j.days.length - 1].d})`);
}
