#!/usr/bin/env node
// blog.html · slides.html 에서 한글이 있는 줄만 뽑고, 번역한 줄을 제자리에 넣어 영문 파일을 만든다.
// 나머지 줄은 원본을 그대로 복사하므로 구조·스타일·동작 코드가 바뀌지 않는다.
//
//   node scripts/translate/html-lines.mjs extract <원본.html>                      → "줄번호<TAB>내용"
//   node scripts/translate/html-lines.mjs apply   <원본.html> <번역.tsv> <영문.html>
//   node scripts/translate/html-lines.mjs pairs   <원본.html> <영문.html>           → 원문과 번역을 줄마다 나란히
//
// 번역 파일도 "줄번호<TAB>내용" 이다. 들여쓰기는 빼고 준다(apply 가 원본 들여쓰기를 붙인다).
import { readFileSync, writeFileSync } from 'node:fs';
import { die, linesToTranslate, localize } from './lib.mjs';

const [mode, source, tsv, out] = process.argv.slice(2);
if (!{ extract: source, apply: out, pairs: tsv }[mode]) die('사용: html-lines.mjs extract <원본> | apply <원본> <번역.tsv> <영문> | pairs <원본> <영문>');
const html = readFileSync(source, 'utf8');
const lines = html.split('\n');
const need = [...linesToTranslate(html)];

if (mode === 'extract') {
  need.forEach((n) => console.log(`${n}\t${lines[n - 1].trim()}`));
} else if (mode === 'pairs') {
  const en = readFileSync(tsv, 'utf8').split('\n');
  need.forEach((n) => console.log(`${n}\n  ${lines[n - 1].trim()}\n  ${(en[n - 1] ?? '').trim()}`));
} else {
  const done = new Map();
  readFileSync(tsv, 'utf8').split('\n').forEach((row, i) => {
    if (!row.trim()) return;
    const m = row.match(/^(\d+)\t(.*)$/);
    if (!m) die(`${tsv}:${i + 1}: "줄번호<TAB>내용" 이 아니다: ${row.slice(0, 80)}`);
    if (done.has(+m[1])) die(`${tsv}:${i + 1}: ${m[1]}번 줄이 두 번 나온다`);
    done.set(+m[1], m[2].trim());
  });
  const missing = need.filter((n) => !done.has(n));
  const extra = [...done.keys()].filter((n) => !need.includes(n));
  if (missing.length) die(`번역이 빠진 줄 ${missing.length}개: ${missing.join(', ')}`, 1);
  if (extra.length) die(`번역할 줄이 아님: ${extra.join(', ')}`, 1);
  const result = lines.map((l, i) => localize(done.has(i + 1) ? l.match(/^\s*/)[0] + done.get(i + 1) + (l.endsWith('\r') ? '\r' : '') : l));
  writeFileSync(out, result.join('\n'));
  console.log(`${out}: ${need.length}줄 번역, ${lines.length - need.length}줄 그대로`);
}
