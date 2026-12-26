#!/usr/bin/env node
// 영문 번역이 원문과 짝이 맞는지 검사한다. 뜻이 맞는지는 보지 않는다(사람이 PR 에서 본다).
//
//   node scripts/translate/check.mjs <글 폴더> [--keep "남겨도 되는 한글"]... [--no-layout]
//
// ✗ 는 고쳐야 하는 것(종료 코드 1), ! 는 직접 보고 판단할 것이다.
// 화면 검사는 Chrome 으로 원문과 번역을 띄워, 번역에서만 그림 상자나 화면 밖으로 넘친 글자를 찾는다.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { PAIRS, die, hasHangul, linesToTranslate, localize } from './lib.mjs';

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const cut = (s, n = 90) => (s.trim().length > n ? s.trim().slice(0, n) + '…' : s.trim());

/** 두 목록의 차이를 "빠짐/더해짐" 으로 낸다 (순서는 보지 않는다) */
function diff(ko, en) {
  const left = [...en];
  const missing = ko.filter((x) => { const i = left.indexOf(x); if (i >= 0) left.splice(i, 1); return i < 0; });
  return { missing, extra: left };
}
function sameList(report, what, ko, en) {
  const { missing, extra } = diff(ko, en);
  if (missing.length) report.error(`${what} 빠짐 ${missing.length}개: ${missing.slice(0, 3).map((s) => cut(s, 70)).join(' · ')}`);
  if (extra.length) report.error(`${what} 더해짐 ${extra.length}개: ${extra.slice(0, 3).map((s) => cut(s, 70)).join(' · ')}`);
}
function leftover(report, lines, keep, offset = 0) {
  lines.forEach((line, i) => {
    // 주소는 원문 그대로 두는 것이라 한글이 있어도 된다 (링크가 같은지는 따로 본다)
    const text = line.replace(/\]\([^)]*\)|\b(?:href|src)=(?:"[^"]*"|'[^']*')|https?:\/\/[^\s"'<>)]+/g, '');
    if (hasHangul(keep.reduce((s, k) => s.replaceAll(k, ''), text))) report.error(`${i + 1 + offset}행에 한글이 남음: ${cut(line)}`);
  });
}

// ---------- 마크다운 ----------

function parseMarkdown(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) die('frontmatter 가 없다', 1);
  const fences = [], prose = [];
  let open = null;
  for (const line of text.slice(m[0].length).split('\n')) {
    const f = line.match(/^\s*(`{3,}|~{3,})\s*([^`\s]*)/);
    if (open) {
      if (f && f[1][0] === open.mark[0] && f[1].length >= open.mark.length && !f[2]) open = null;
      else open.lines.push(line);
    } else if (f) fences.push((open = { mark: f[1], lang: f[2], lines: [] }));
    else prose.push(line);
  }
  // tags 는 여러 줄이라 다음 키까지를 한 값으로 묶는다
  const front = Object.fromEntries([...m[1].matchAll(/^([A-Za-z]\w*):([\s\S]*?)(?=^[A-Za-z]\w*:|(?![\s\S]))/gm)].map((x) => [x[1], x[2].trim()]));
  return { front, fences, prose, bodyLine: m[0].split('\n').length - 1 };
}

function checkMarkdown(ko, en, keep, report) {
  const a = parseMarkdown(ko), b = parseMarkdown(en);
  for (const key of ['date', 'update', 'tags', 'seriesOrder']) {
    if ((a.front[key] ?? '') !== (b.front[key] ?? '')) report.error(`frontmatter ${key} 가 원문과 다름`);
  }
  for (const key of ['title', 'description', 'series']) {
    if (!!a.front[key] !== !!b.front[key]) report.error(`frontmatter ${key} 가 한쪽에만 있음`);
    else if (hasHangul(b.front[key] ?? '')) report.error(`frontmatter ${key} 에 한글이 남음`);
  }
  leftover(report, en.split('\n').map((l, i) => (i < b.bodyLine ? '' : l)), keep);

  if (a.fences.length !== b.fences.length) report.error(`코드 블록 ${a.fences.length}개 → ${b.fences.length}개`);
  else a.fences.forEach((f, i) => {
    const g = b.fences[i], name = `${i + 1}번째 코드 블록(${f.lang || '언어 없음'})`;
    if (f.lang !== g.lang) report.error(`${name} 언어가 ${g.lang || '없음'} 으로 바뀜`);
    if (f.lines.length !== g.lines.length) return report.error(`${name} ${f.lines.length}줄 → ${g.lines.length}줄`);
    f.lines.forEach((line, n) => {
      if (!hasHangul(line) && line.trimEnd() !== g.lines[n].trimEnd()) report.error(`${name} ${n + 1}번째 줄의 코드가 바뀜: ${cut(line, 50)} → ${cut(g.lines[n], 50)}`);
    });
  });

  // 인라인 코드 안의 [ ]( ) 는 링크가 아니다
  const pick = (d, re, f) => [...d.prose.join('\n').replace(/`[^`\n]*`/g, '').matchAll(re)].map(f);
  const url = /(!?)\[(?:[^\[\]]|\[[^\]]*\])*\]\(\s*<?([^)\s>]+)/g;
  sameList(report, '이미지', pick(a, url, (m) => m[1] && m[2]).filter(Boolean), pick(b, url, (m) => m[1] && m[2]).filter(Boolean));
  // 같은 글 안의 #제목 링크는 제목을 번역하면 바뀌므로 개수만 본다
  const links = (d) => pick(d, url, (m) => (m[1] ? '' : m[2].replace(/^#.*/, '#')));
  sameList(report, '링크', links(a).filter(Boolean), links(b).filter(Boolean));
  sameList(report, '마커', pick(a, /^<!--.*-->\s*$/gm, (m) => m[0].trim()).filter((s) => !hasHangul(s)), pick(b, /^<!--.*-->\s*$/gm, (m) => m[0].trim()));
  const levels = (d) => d.prose.filter((l) => /^#{1,6}\s/.test(l)).map((l) => l.match(/^#+/)[0]).join(' ');
  if (levels(a) !== levels(b)) report.error(`제목 구조가 다름: [${levels(a)}] → [${levels(b)}]`);
  const rows = (d) => d.prose.filter((l) => /^\s*\|.*\|\s*$/.test(l)).length;
  if (rows(a) !== rows(b)) report.error(`표 ${rows(a)}줄 → ${rows(b)}줄`);
}

// ---------- HTML ----------

/** 태그를 "이름 + 번역되지 않는 속성" 으로 줄인다. 원문에서 한글이 든 속성은 값 대신 * 로 둔다 */
function tagsOf(line, koTags) {
  return [...line.matchAll(/<\/?([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^<>"'])*)>/g)].map((m, i) => {
    const attrs = [...m[2].matchAll(/([\w:@.-]+)\s*=\s*("[^"]*"|'[^']*')/g)].map((x) => [x[1], x[2]]);
    const masked = koTags ? null : attrs.filter(([, v]) => hasHangul(v)).map(([k]) => k);
    return { name: (m[0][1] === '/' ? '/' : '') + m[1], attrs, masked };
  });
}
function checkTags(koLine, enLine) {
  const left = tagsOf(enLine, true);
  for (const t of tagsOf(koLine)) {
    const i = left.findIndex((u) => u.name === t.name && u.attrs.length === t.attrs.length
      && t.attrs.every(([k, v], n) => u.attrs[n][0] === k && (t.masked.includes(k) || u.attrs[n][1] === v)));
    if (i < 0) return `<${t.name}${t.attrs.map(([k]) => ' ' + k).join('')}>`;
    left.splice(i, 1);
  }
  return left.length ? `더해진 <${left[0].name}>` : null;
}

function checkHtml(ko, en, keep, report) {
  const a = ko.split('\n'), b = en.split('\n');
  const left = linesToTranslate(en), need = linesToTranslate(ko);
  leftover(report, b.map((l, i) => (left.has(i + 1) ? l : '')), keep);
  if (a.length !== b.length) return report.error(`${a.length}줄 → ${b.length}줄. html-lines.mjs 로 다시 만든다`);
  a.forEach((line, i) => {
    if (!need.has(i + 1)) {
      if (!hasHangul(line) && localize(line) !== b[i]) report.error(`${i + 1}행: 한글이 없는 줄이 바뀜: ${cut(b[i])}`);
      return;
    }
    const tag = checkTags(line, b[i]);
    if (tag) report.error(`${i + 1}행: 태그가 원문과 다름 (${tag}): ${cut(b[i])}`);
    const exprs = (s) => [...s.matchAll(/\$\{[^{}]*\}/g)].map((m) => m[0]).filter((s) => !hasHangul(s));
    if (diff(exprs(line), exprs(b[i])).missing.length) report.error(`${i + 1}행: \${…} 가 바뀜: ${cut(b[i])}`);
    // 원문의 숫자가 번역에 없으면 잘못 옮겼을 수 있다 (30대 → thirties 처럼 맞는 경우도 있다). 10만·2억은 풀어서 비교한다
    const nums = (s) => new Set((s.replace(/<[^>]*>/g, ' ').replace(/\d+진/g, '').replace(/(?<![A-Za-z\d.])(\d+(?:\.\d+)?)(만|억)/g, (_, n, u) => String(Math.round(n * (u === '만' ? 1e4 : 1e8)))).replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).filter((n) => n.length > 1));
    const lost = [...nums(line)].filter((n) => !nums(b[i]).has(n));
    if (lost.length) report.warn(`${i + 1}행: 숫자 ${lost.join(', ')} 가 번역에 없음: ${cut(line, 160)} → ${cut(b[i], 160)}`);
  });
  for (const m of en.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\bsrc=|type=["'](?!text\/javascript)/.test(m[1])) continue;
    try { new Script(m[2]); } catch (e) { report.error(`<script> 문법 오류: ${e.message}`); }
  }
}

// ---------- 화면 ----------

/** 페이지 안에서 돈다. 그림(SVG) 글자가 상자·그림 밖으로 나갔는지, 글자끼리 겹치는지, 페이지가 옆으로 넘치는지 잰다 */
function probe() {
  const over = [];
  document.querySelectorAll('svg').forEach((svg, s) => {
    const area = svg.getBoundingClientRect();
    if (!area.width) return;
    const rects = [...svg.querySelectorAll('rect')].map((r) => r.getBoundingClientRect()).filter((r) => r.width > 20 && r.height > 10);
    const texts = [...svg.querySelectorAll('text')].map((t) => ({ t, b: t.getBoundingClientRect() })).filter((x) => x.b.width);
    texts.forEach(({ t, b }, i) => {
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2, id = `${s}:${i}`, text = t.textContent.trim().slice(0, 60);
      if (b.left < area.left - 1 || b.right > area.right + 1) over.push([id, 'svg', text]);
      const box = rects.filter((r) => cx > r.left && cx < r.right && cy > r.top && cy < r.bottom).sort((p, q) => p.width * p.height - q.width * q.height)[0];
      if (box && (b.left < box.left - 1 || b.right > box.right + 1)) over.push([id, 'box', text]);
      texts.slice(i + 1).forEach((o, j) => {
        const w = Math.min(b.right, o.b.right) - Math.max(b.left, o.b.left), h = Math.min(b.bottom, o.b.bottom) - Math.max(b.top, o.b.top);
        if (w > 2 && h > Math.min(b.height, o.b.height) * 0.4) over.push([`${id}+${i + 1 + j}`, 'overlap', `${text} / ${o.t.textContent.trim().slice(0, 40)}`]);
      });
    });
  });
  const page = document.documentElement;
  if (page.scrollWidth > page.clientWidth + 1) over.push(['page', 'page', `${page.scrollWidth}px > ${page.clientWidth}px`]);
  const out = document.createElement('pre');
  out.id = 'translate-probe';
  out.textContent = btoa(unescape(encodeURIComponent(JSON.stringify(over))));
  document.body.append(out);
}

const KIND = { svg: '그림 밖으로 나감', box: '상자 밖으로 넘침', overlap: '글자가 겹침', page: '페이지가 옆으로 넘침' };

function checkLayout(koPath, enPath, report) {
  if (!existsSync(CHROME)) return report.warn('Chrome 이 없어 화면 검사를 건너뜀');
  const tmp = mkdtempSync(join(tmpdir(), 'translate-check-'));
  try {
    const measure = (path, width) => {
      const page = join(tmp, 'page.html');
      const html = readFileSync(path, 'utf8'), script = `<script>addEventListener('load',()=>setTimeout(${probe},600))</script>`;
      writeFileSync(page, html.includes('</body>') ? html.replace(/<\/body>(?![\s\S]*<\/body>)/, () => script + '</body>') : html + script);
      const dom = execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${join(tmp, 'profile')}`, `--window-size=${width},900`, '--virtual-time-budget=5000', '--dump-dom', `file://${page}`],
        { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 90_000, stdio: ['ignore', 'pipe', 'ignore'] });
      const m = dom.match(/<pre id="translate-probe">([^<]*)<\/pre>/);
      if (!m) throw new Error('측정 결과가 없음');
      return JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
    };
    for (const width of [720, 500]) {
      const before = new Set(measure(koPath, width).map(([id, kind]) => id + kind));
      for (const [id, kind, text] of measure(enPath, width)) if (!before.has(id + kind)) report.error(`화면 ${width}px: ${KIND[kind]}: ${text}`);
    }
  } catch (e) {
    report.warn(`화면 검사를 못 함: ${cut(e.message)}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

// ---------- 실행 ----------

const args = process.argv.slice(2), keep = [];
let dir = null, layout = true;
while (args.length) {
  const x = args.shift();
  if (x === '--keep') keep.push(args.shift() ?? die('--keep 뒤에 문구가 없다'));
  else if (x === '--no-layout') layout = false;
  else dir = x.replace(/\/$/, '');
}
if (!dir || !existsSync(join(dir, 'index.md'))) die('사용: check.mjs <글 폴더> [--keep "문구"]... [--no-layout]');

let errors = 0;
for (const [koName, enName] of Object.entries(PAIRS)) {
  const koPath = join(dir, koName), enPath = join(dir, enName);
  if (!existsSync(koPath)) {
    if (existsSync(enPath)) { errors++; console.log(`${enName}\n  ✗ 원문 ${koName} 이 없다`); }
    continue;
  }
  const seen = new Set(), rows = [];
  const add = (mark) => (msg) => { if (!seen.has(msg)) { seen.add(msg); rows.push(`  ${mark} ${msg}`); if (mark === '✗') errors++; } };
  const report = { error: add('✗'), warn: add('!') };
  if (!existsSync(enPath)) report.error('영문 파일이 없다');
  else {
    const ko = readFileSync(koPath, 'utf8'), en = readFileSync(enPath, 'utf8');
    if (koName === 'index.md') checkMarkdown(ko, en, keep, report);
    else {
      checkHtml(ko, en, keep, report);
      if (layout) checkLayout(koPath, enPath, report);
    }
  }
  console.log([`${enName}${rows.length ? '' : '  ✓'}`, ...rows].join('\n'));
}
process.exit(errors ? 1 : 0);
