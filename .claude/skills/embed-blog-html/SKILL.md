---
name: embed-blog-html
description: Use when turning an HTML page made with Claude (a local .html file, an artifact, or pasted HTML) into a blog-v2 article - restyles it to the blog theme as blog.html and adds an index.md with frontmatter and the <!-- blog html --> marker
---

# Embed Claude-made HTML as a Blog Article (blog.html)

## Overview

이 블로그는 본문을 HTML로 쓸 수 있다. 글 폴더에 `blog.html`을 두고 `index.md`에 `<!-- blog html -->` 마커를 넣으면, 빌드 시 `{글주소}/blog/`로 배포되고 마커 자리에 iframe이 들어간다. 높이 자동 맞춤, 블로그 목차 연동, 라이트/다크 테마, 글꼴 전달은 블로그 쪽(`lib/blog-html.ts`, `components/article/blog-html-embed.tsx`)이 맡는다. 동작 설명은 `CLAUDE.md`의 "HTML 본문 임베드" 절에 있다.

이 스킬은 Claude가 만든 HTML 하나를 받아 **블로그 테마로 다시 입힌 `blog.html`과 `index.md`를 만들고, 빌드로 확인한 뒤 PR까지** 낸다.

핵심 원칙: **뼈대는 템플릿에서 가져오고, 원본에서는 본문과 고유 컴포넌트만 옮긴다.** 색 토큰·타이포그래피·임베드 규칙은 `assets/blog-html-template.html`에 검증된 채로 있으므로 새로 쓰지 않는다. **문장은 블로그 문체("~다"체)로 바꾸되, 내용(사실·수치·주장)은 바꾸지 않는다.**

표본: `contents/ai/superpowers-to-pstack-migration/` (원본은 민트·Space Grotesk 테마의 독립 페이지였다)

## When to Use

- "Claude에서 만든 HTML을 블로그에 넣어줘", "이 html을 블로그 글로 올려줘"
- 원본: 로컬 파일(`~/Desktop/xxx.html` 등), claude.ai 아티팩트(Artifact 도구 `read`로 받는다), 붙여 넣은 HTML
- 한 번에 **한 글만** 처리한다
- 마크다운으로 충분한 글(문단·표·코드뿐)이면 HTML 임베드보다 일반 `index.md`가 낫다고 먼저 말한다. 임베드는 인터랙티브 요소나 카드 레이아웃이 핵심인 글에 쓴다

## Procedure

### 0. worktree를 만든다

repo 안 `.claude/worktrees`가 아니라 repo 옆 형제 디렉터리에 만든다. `<작업내용>`은 글을 짧게 나타내는 kebab-case다.

```bash
cd /Users/user/src/workspace_blogv2/blog-v2.advenoh.pe.kr
git fetch origin
git worktree add -b feat/<작업내용> ../blog-v2.advenoh.pe.kr-<작업내용>-worktree origin/main
cd ../blog-v2.advenoh.pe.kr-<작업내용>-worktree
git branch --unset-upstream          # push 할 때 -u 로 다시 잡는다
npm ci --legacy-peer-deps            # 빌드 확인에 필요 (약 650MB, 디스크 여유 확인)
```

같은 경로가 이미 다른 작업에 쓰이고 있으면 덮어쓰지 말고 사용자에게 묻는다.

### 1. 원본을 전부 읽고 목록을 만든다

원본 HTML을 **끝까지** 읽는다. 그리고 아래를 표로 정리한다.

| 항목 | 처리 |
|---|---|
| `<h1>` 제목, 날짜·태그 줄 | frontmatter로 옮기고 HTML에서는 지운다 (블로그 히어로 카드가 보여준다) |
| 히어로 밴드의 리드 문단 | 첫 `<section>`의 도입 문단으로 남긴다 |
| 자체 목차 nav, sticky 헤더 | 지운다 (블로그 목차가 대신한다) |
| 절 제목 | `<h2 id="...">`로 바꾼다. 원래 `section`에 붙어 있던 id는 `h2`로 옮긴다 |
| footer의 참고 링크 | `<section class="refs">` + `<h2 id="refs">참고</h2>`로 옮긴다 |
| 인터랙티브 컴포넌트·스크립트 | 그대로 옮기고 스타일만 토큰으로 바꾼다 |
| 외부 글꼴(Google Fonts `<link>`) | 지운다 (블로그 글꼴을 받는다) |
| 외부 스크립트(CDN) | 꼭 필요한 것만 남긴다. 고정 버전 URL인지 확인한다 |

원본의 디자인 의도(주석의 VOICE/IDEA/PICTURE 같은 메모)가 있으면 읽고, 레이아웃 구조는 최대한 살린다. 바꾸는 건 색·글꼴·모서리·여백이다.

### 2. 글 메타데이터를 정한다

- **카테고리**: `ls contents`에서 고른다. 애매하면 사용자에게 묻는다
- **글 폴더 이름**: 영어 kebab-case (`superpowers-to-pstack-migration`). 폴더 이름이 그대로 글 주소가 된다
- **위치**: 기본은 `contents/{카테고리}/{글폴더}/`에 바로 둔다. 사용자가 초안·리뷰를 원하면 `docs/start/{글폴더}/`
- **title**: 원본 `<h1>` 그대로
- **description**: 원본 리드에서 한두 문장으로 요약한다. 원본에 없는 사실을 지어내지 않는다
- **date / update**: 오늘 날짜 (원본에 날짜가 있으면 그것)
- **tags**: 같은 카테고리에서 이미 쓰는 표기를 재사용한다

```bash
grep -rh "^  - " contents/{카테고리}/*/index.md | sort | uniq -c | sort -rn | head -20
```

### 3. 템플릿을 복사하고 본문을 옮긴다

```bash
mkdir -p "contents/{카테고리}/{글폴더}"
cp .claude/skills/embed-blog-html/assets/blog-html-template.html \
   "contents/{카테고리}/{글폴더}/blog.html"
```

1. `<title>`을 짧은 제목으로 바꾼다
2. 템플릿 `<body>`의 예시 section들을 원본 본문으로 바꾼다
3. 원본 CSS에서 **고유 컴포넌트 스타일만** 템플릿 `<style>` 끝(`@media` 앞)에 옮겨 붙이고, 아래 규칙으로 고친다
4. 원본 `<script>`는 `</body>` 앞에 그대로 둔다. 값·문구는 바꾸지 않는다

### 4. 스타일 변환 규칙

**색** — 원본 색을 역할에 맞는 토큰으로 바꾼다. 16진수 색을 새로 박지 않는다.

| 원본에서 하던 역할 | 토큰 |
|---|---|
| 페이지 배경 | `--bg` (임베드되면 투명) |
| 카드·패널 배경 | `--card` |
| 본문 글자 / 보조 글자 | `--ink` / `--dim` |
| 구분선 | `--line`, `--line-soft` |
| 강조색(브랜드·선택 상태) | `--accent`, 글자에는 `--accent-ink` |
| 강조 배경(요점, 하이라이트 행) | `--accent-soft` |
| 따뜻한 강조 상자 | `--butter` / 주의 상자 `--rose` / 그 밖에 `--sage`, `--lavender` |
| 코드·명령·프롬프트 블록 | `--code-bg` + `--code-ink` (라이트에서도 어두운 카드) |

**모양** — 블로그는 테두리 대신 면으로 나눈다.
- 카드: `background:var(--card); border-radius:20px` (작은 칩은 999px, 상자는 14~20px)
- 테두리 상자(`border:1px solid`)는 카드 면으로 바꾼다. 표와 구분선만 선을 쓴다
- 버튼·칩은 `.pill` 패턴(알약 모양, 선택 시 `--ink` 배경)을 쓴다

**글꼴**
- `font-family`는 `var(--font-sans, …)` / `var(--font-mono, …)`로만 쓴다. `:root`에서 이 두 변수를 정의하지 않는다 (블로그가 넘겨주는 값을 덮는다)
- 제목은 굵기 800~900, `letter-spacing:-.02em ~ -.035em`. 디스플레이 전용 글꼴은 쓰지 않는다

**레이아웃**
- 본문 칼럼 폭 **약 720px** 기준으로 설계한다. 원본이 1200px 넓이였다면 4칸 격자는 2칸으로 줄인다
- 블로그의 넓게 읽기(목차 접기)에서는 iframe이 900px까지 넓어진다(바깥 문단과 같은 폭). 그림·격자는 고정 px 폭 대신 유동 폭으로 만들어 720px과 900px 어느 쪽에서도 깨지지 않게 한다. 문단에 `margin:0 auto` 같은 가운데 여백을 주지 않는다 (바깥 본문처럼 왼쪽에 맞춘다)
- 모바일 분기점은 `max-width:600px` 하나로 충분하다 (iframe 폭 기준이다)
- `html`/`body`에 `height:100%`, `min-height:100vh`, `vh` 단위를 쓰지 않는다. `position:fixed`·`sticky`도 iframe 안에서는 의미가 없으니 지운다
- 세로 flex 목록에서 `flex:1 1 0`에 `min-height`를 같이 주면 항목이 내용보다 작아져 겹친다. 세로 배치로 바꾸는 미디어 쿼리에서는 `flex:none`을 준다

**글** — 블로그 문체로 바꾼다. Claude가 만든 HTML은 반말("~야", "~해")이나 존댓말로 쓰인 경우가 많다
- 설명 문장은 모두 **"~다"체 평서문**으로 바꾼다 (블로그 발행 글 전부가 "~다"체다). 예: "스킬이야" → "스킬이다", "꺼둬" → "꺼 둔다", "~해봐" → "~해 본다"
- **예시 대화 속 인물의 말**(AI의 질문·추천 답, "나"의 답, 프롬프트 예시)은 인용이므로 원래 말투를 둔다. 대화를 설명하는 지문·캡션은 "~다"체로 바꾼다
- 제목(`h2`/`h3`)은 명사구나 "~다" 평서문으로 쓴다. "왜 필요하냐면, ~라서" 같은 구어체 제목은 "~이다" 문장이나 "A와 비교: ~인가" 꼴로 바꾼다. 번호(`1.`)는 붙이지 않는다 (HTML 제목은 content-heading-style 대상이 아니다)
- 표 셀·목록 항목·칩은 명사형으로 끝내도 된다. 목록 끝에 마침표를 찍지 않는다
- 문장 다듬기는 fluent-korean 규칙을 따른다: 조사·어미를 생략하지 않고, 명사구나 연결어미로 문장을 끝내지 않고, 일반 어휘 자리에 비유를 쓰지 않고("돌아다닌다" → "나와 있다"), 엠대시(—)를 쓰지 않는다
- 색을 바꿨으면 색을 가리키는 문장도 고친다 (예: "하늘색은 합의가 끝난 결정" → "초록색은 합의가 끝난 결정")
- 원본의 "출처"·"참고한 자료" 절 제목은 블로그 관례에 따라 "참고"로 쓴다
- **내용은 바꾸지 않는다.** 사실·수치·인명·링크·예시의 내용은 원본 그대로 두고, 원본에 없는 설명·수치를 덧붙이지 않는다
- 바꾼 뒤 남은 구어체 어미를 훑어서 예시 대화만 남았는지 확인한다

```bash
python3 - "contents/{카테고리}/{글폴더}/blog.html" <<'PY'
import re,sys
s=open(sys.argv[1],encoding='utf-8').read()
txt=re.sub(r'<[^>]+>','\n',re.sub(r'<script[\s\S]*?</script>','',s[s.index('<body'):]))
for l in (x.strip() for x in txt.split('\n')):
    if len(l)>3 and re.search(r'(야|해|어|지|봐|돼|줘|래|까)[.?!]?$',l): print(l)
PY
```

스크립트 안 문자열(JS 배열의 설명·캡션)도 같은 기준으로 바꾼다. 위 검사는 `<script>`를 빼고 보므로, 스크립트 쪽은 직접 읽고 확인한다.

### 5. `index.md`를 쓴다

```markdown
---
title: "원본 h1"
description: "한두 문장 요약"
date: YYYY-MM-DD
update: YYYY-MM-DD
tags:
  - 기존 표기 재사용
---

<!-- blog html -->
```

마커는 **자기 줄에 단독으로** 둔다. 마커 앞뒤에 일반 마크다운을 함께 써도 된다. 저장한 뒤 인코딩을 확인한다.

```bash
file -I "contents/{카테고리}/{글폴더}/index.md" "contents/{카테고리}/{글폴더}/blog.html"
# charset=utf-8 이어야 한다
```

### 6. 빌드해서 브라우저로 확인한다

`next dev`로는 확인할 수 없다. 디렉터리 주소(`/{글폴더}/blog/`)를 서빙하지 않고, turbopack은 Google 글꼴을 못 찾아 500을 내기도 한다. 반드시 정적 빌드로 본다.

```bash
npm run check
npm run build                # 매니페스트 단계에서 blog.html·마커 짝 경고가 없는지 본다
npx serve out -l 3124        # 백그라운드로 띄운다
```

chrome-devtools MCP로 `http://localhost:3124/{URL 인코딩한 글폴더}/`를 열고, 1~2초 기다린 뒤 아래를 실행한다.

```js
() => {
  const f = document.querySelector('.blog-html-embed__frame');
  const d = f.contentDocument;
  return {
    frameH: f.style.height,                                    // 비어 있으면 높이 맞춤 실패
    docH: Math.ceil(d.documentElement.getBoundingClientRect().height),
    theme: d.documentElement.dataset.theme,
    framed: d.documentElement.hasAttribute('data-framed'),
    font404: f.contentWindow.performance.getEntriesByType('resource')
      .filter(e => e.responseStatus >= 400).map(e => e.name),  // 비어 있어야 한다
    toc: document.querySelectorAll('aside a[href^="#"]').length,
    anchors: [...document.querySelectorAll('.blog-html-embed__anchors > [id]')].map(a => a.style.top),
    overflowX: d.documentElement.scrollWidth - d.documentElement.clientWidth,  // 0 이어야 한다
  };
}
```

넓게 읽기도 본다. `resize_page`로 창을 1440×900으로 넓히고 아래를 실행한다. 목차 카드의 접기 버튼을 눌러 넓게 읽기로 바꾼 뒤 잰다.

```js
async () => {
  if (document.documentElement.dataset.reading !== 'wide')
    document.querySelector('.article-layout__aside button[aria-label]')?.click();  // 목차 접기
  await new Promise(r => setTimeout(r, 800));
  const f = document.querySelector('.blog-html-embed__frame');
  const d = f.contentDocument;
  const css = el => d.defaultView.getComputedStyle(el);
  const px = v => parseFloat(v) || 0;
  const name = el => el.tagName.toLowerCase() + [...el.classList].map(c => '.' + c).join('');
  return {
    wide: document.documentElement.dataset.reading === 'wide',               // true 여야 한다
    frameW: Math.round(f.getBoundingClientRect().width),                     // 900 이어야 한다
    overflowX: d.documentElement.scrollWidth - d.documentElement.clientWidth, // 0 이어야 한다
    // 720px 언저리에 멈춘 블록: 고정 px 폭 후보. 화면으로 보고 의도한 폭인지 판단한다
    stuck: [...d.querySelectorAll('body > section > *')]
      .filter(el => { const w = el.getBoundingClientRect().width; return w > 0 && w <= 760; })
      .map(el => `${name(el)} w=${Math.round(el.getBoundingClientRect().width)}`),
    // 가운데로 몰린 문단(margin:0 auto): 비어 있어야 한다
    centered: [...d.querySelectorAll('body > section > :is(p,h2,h3,ul,ol)')]
      .filter(el => { const cs = css(el); return px(cs.marginLeft) > 0 && Math.abs(px(cs.marginLeft) - px(cs.marginRight)) < 1; })
      .map(name),
  };
}
```

다 보면 오른쪽 가장자리의 "목차" 탭을 눌러 목차를 다시 편다. 상태가 localStorage에 남아 다음 확인에도 넓게 읽기로 열린다.

화면으로 볼 것:

- [ ] iframe 영역 배경이 글 배경과 같다 (사각형으로 튀면 `color-scheme` 문제다)
- [ ] 사이드바 목차 항목을 누르면 그 제목으로 가고, 스크롤하면 현재 위치가 따라온다
- [ ] 헤더의 테마 버튼을 누르면 iframe도 라이트/다크가 바뀐다
- [ ] 모바일 390px(`emulate viewport 390x844x2,mobile,touch`)에서 겹치거나 가로로 넘치는 곳이 없다
- [ ] 1440px에서 목차를 접으면 iframe이 900px로 넓어지고, 그림·격자가 깨지거나 720px에 멈춘 채 오른쪽이 비는 곳이 없다
- [ ] 인터랙티브 컴포넌트(탭, 토글, 복사 버튼)가 동작한다
- [ ] `/{글폴더}/blog/`를 단독으로 열면 "← 글 보기" 링크가 보이고 배경이 칠해져 있다

브라우저 MCP가 막히면 headless Chrome `--screenshot`으로 넘침만이라도 본다.

### 7. 커밋하고 PR을 낸다

```bash
git add "contents/{카테고리}/{글폴더}"
git commit   # 한국어 메시지, 예: "docs: <글 제목> 글 추가 (blog.html 임베드)" + Co-Authored-By
```

macOS 키체인에 회사 GitHub 계정이 저장돼 있어 그냥 `git push`는 403이 난다. gh 활성 계정이 `kenshin579`인지 확인하고, gh 자격 증명으로 push한다.

```bash
gh auth status | grep -A1 "github.com account"   # kenshin579 가 Active account: true 인지
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push -u origin feat/<작업내용>
```

PR은 `gh pr create` + HEREDOC으로 만든다. 리뷰어는 지정하지 않는다. 만든 직후 PR 주소를 보고하고, **머지는 사용자가 요청할 때만** 한다.

### 8. 정리한다

- `serve`를 끈다
- 머지가 끝나고 사용자가 정리를 요청하면 worktree를 지운다: `git worktree remove ../blog-v2.advenoh.pe.kr-<작업내용>-worktree && git branch -d feat/<작업내용>`
- 원격 브랜치는 머지할 때 자동으로 지워진다

## 영문판

`index_en.md`가 있는 글이면 같은 방식으로 `blog_en.html`을 만든다. 한국어 `blog.html`을 번역하는 것이지 새로 설계하지 않는다. 번역은 `translate-article-en` 스킬의 "HTML 번역" 절을 따른다. 한글이 있는 줄만 바꾸므로 구조와 코드가 그대로 남는다.

## 자주 하는 실수

| 증상 | 원인 | 해결 |
|---|---|---|
| iframe 높이가 화면 높이(85vh)에 멈춤 | `html`/`body`에 `height:100%`·`vh` | 지운다 |
| 다크 모드에서 iframe만 다른 배경 사각형 | iframe 문서 `color-scheme`이 부모와 다름 | 토큰 블록의 `color-scheme`을 템플릿 그대로 둔다 |
| 글꼴이 시스템 글꼴로 보임 | `:root`에서 `--font-sans`를 정의함 | 변수는 쓰기만 하고 정의하지 않는다 |
| 목차에 절이 안 뜸 | `id`가 `section`에 있고 `h2`에 없음 | `h2`에 `id`를 단다 |
| 모바일에서 항목이 겹침 | 세로 flex에서 `flex:1 1 0` + `min-height` | 미디어 쿼리에서 `flex:none` |
| 원본 상단에 제목이 두 번 | 원본 `<h1>`·날짜 줄을 남김 | 지운다 (히어로 카드가 보여준다) |
| 넓게 읽기에서 그림·격자가 720px에 멈추고 오른쪽이 빔 | `width:720px` 같은 고정 px 폭 | `width:100%`로 바꾸고 필요하면 `max-width`를 준다. SVG는 `viewBox`를 두고 `width:100%;height:auto` |
| 넓게 읽기에서 문단만 가운데로 몰림 | 문단에 `margin:0 auto` | 가로 여백을 지운다. 바깥 본문처럼 왼쪽에 맞춘다 |
| 한 글만 반말이라 블로그에서 튐 | 원본 문체를 그대로 둠 | 설명 문장을 "~다"체로 바꾼다. 예시 대화만 원래 말투로 둔다 |
