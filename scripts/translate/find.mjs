#!/usr/bin/env node
// 새벽 번역 자동화가 할 일을 찾는다. 작업 트리가 아니라 origin/main 과 GitHub PR 을 본다.
//
// 사용: node scripts/translate/find.mjs [--precheck]
//   JSON 하나를 낸다: { action, reason, target, missing, open, changes, closed }
//   action: fix(고쳐 달라고 한 PR) · translate(새 글) · none
//   --precheck: 이유 한 줄만 낸다. 종료 코드 0 이면 실행, 1 이면 할 일 없음, 2 면 조회 실패 (Orca --precheck)
import { execFileSync } from 'node:child_process';
import { EXCLUDED_CATEGORIES, PAIRS, die } from './lib.mjs';

const MAX_OPEN = 3;
const LABEL = 'auto:translate';
const CHANGES = 'auto:changes';
const BRANCH = 'dokkaebi/translate-';
const REF = 'origin/main';

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

function findMissing() {
  const files = new Set(run('git', ['ls-tree', '-r', '--name-only', '--full-tree', '-z', REF, 'contents']).split('\0'));
  const posts = [];
  for (const file of files) {
    const m = file.match(/^contents\/([^/]+)\/([^/]+)\/index\.md$/);
    if (!m || EXCLUDED_CATEGORIES.includes(m[1])) continue;
    const dir = `contents/${m[1]}/${m[2]}`;
    const need = Object.entries(PAIRS)
      .filter(([ko, en]) => files.has(`${dir}/${ko}`) && !files.has(`${dir}/${en}`))
      .map(([ko]) => ko);
    if (need.length === 0) continue;
    const head = run('git', ['show', `${REF}:${file}`]).slice(0, 4000);
    posts.push({
      slug: m[2],
      dir,
      title: head.match(/^title:\s*(.+?)\s*$/m)?.[1].replace(/^(["'])(.*)\1$/, '$2') ?? m[2],
      date: head.match(/^date:\s*["']?(\d{4}-\d{2}-\d{2})/m)?.[1] ?? '',
      need,
    });
  }
  return posts.sort((a, b) => b.date.localeCompare(a.date) || a.dir.localeCompare(b.dir));
}

function findPrs() {
  const prs = JSON.parse(run('gh', ['pr', 'list', '--label', LABEL, '--state', 'all', '--limit', '500', '--json', 'number,title,url,state,headRefName,labels,updatedAt']));
  return prs.map(({ labels, ...pr }) => ({ ...pr, labels: labels.map((l) => l.name), slug: pr.headRefName.startsWith(BRANCH) ? pr.headRefName.slice(BRANCH.length) : null }));
}

export function decide(missing, prs) {
  const open = prs.filter((p) => p.state === 'OPEN');
  const changes = open.filter((p) => p.labels.includes(CHANGES)).sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
  // 머지하지 않고 닫은 글은 다시 번역하지 않는다. 같은 글을 나중에 다시 올렸으면 그 PR 이 기준이다
  const closed = prs.filter((p) => p.state === 'CLOSED');
  const skip = new Set([...open, ...closed].map((p) => p.slug));
  const todo = missing.filter((p) => !skip.has(p.slug));
  const base = { missing: todo, open, changes, closed };
  if (changes.length) return { action: 'fix', reason: `고쳐 달라고 한 PR #${changes[0].number}`, target: changes[0], ...base };
  if (open.length >= MAX_OPEN) return { action: 'none', reason: `리뷰를 기다리는 번역 PR ${open.length}개`, target: null, ...base };
  if (todo.length) return { action: 'translate', reason: `번역할 글 ${todo.length}개`, target: todo[0], ...base };
  return { action: 'none', reason: '번역할 글이 없음', target: null, ...base };
}

if (import.meta.main) {
  const precheck = process.argv.includes('--precheck');
  let result;
  try {
    run('git', ['fetch', '-q', 'origin', 'main']);
    result = decide(findMissing(), findPrs());
  } catch (e) {
    die(`조회 실패: ${(e.stderr || e.message).toString().trim()}`);
  }
  if (precheck) {
    console.log(`${result.action === 'none' ? '건너뜀' : '실행'}: ${result.reason}`);
    process.exit(result.action === 'none' ? 1 : 0);
  }
  console.log(JSON.stringify(result, null, 2));
}
