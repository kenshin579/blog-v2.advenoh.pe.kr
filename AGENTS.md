# AGENTS.md

AI 코딩 도구(Claude Code, Antigravity, Codex 등)가 이 저장소에서 작업할 때 읽는 규칙이다. `CLAUDE.md`는 이 파일로 가는 심볼릭 링크이니 여기만 고친다. 스킬도 원본은 `.agents/skills`이고 `.claude/skills`가 링크다.

> **이 파일에는 명령, 규칙, 어디를 볼지만 적는다.** 폴더·라이브러리 목록이나 동작 설명, 바뀐 이력은 적지 않는다. 코드가 원본이다.

## Project Overview

IT 블로그. Next.js 16 App Router 의 정적 내보내기(`output: 'export'`)라 백엔드도 데이터베이스도 없다. 글은 `contents/` 의 마크다운이고 빌드할 때 JSON 으로 뽑아 쓴다. 한국어는 `/`, 영어는 `/en/` 이다.

## 어디에 무엇이 있나

| 찾는 것 | 위치 |
|---|---|
| 글 원본 | `contents/{카테고리}/{영어-slug}/` |
| 초안 | `docs/start/`, `docs/read/` |
| 화면 | `app/` (영문은 `app/en/` 이 같은 구조를 따른다), `components/` |
| 글 읽기, 마크다운 변환 | `lib/articles.ts`, `lib/markdown.ts` |
| 문구, 언어 | `lib/i18n/` |
| 빌드 때 도는 생성기 (manifest, 검색 색인, RSS, 자산 복사) | `scripts/` |
| 영어 번역 도구 | `scripts/translate/` |
| 인기 검색어 | `config/popular-searches.ts` (손으로 고른다) |
| 광고가 나오는 자리 | `config/ads.ts` (애드센스의 자동 광고 설정은 다른 사이트와 함께 쓰므로 여기서 정한다) |
| 외부 서비스 호출 (챗봇, 명언 위젯) | `lib/chat-api.ts`, `lib/inspireme.ts` |
| 주소 옮김(301)과 응답 머리글 | `cloudflare/_redirects`, `cloudflare/_headers` |
| 디자인 지침 | `design_guidelines.md` |

## Development Commands

```bash
npm run dev          # 개발 서버 (포트 3000)
npm run check        # 타입 검사 (lint 스크립트는 없다)
npm run check:quiz   # 퀴즈 검사
npm run build        # 생성 스크립트 4개 → next build → 영문 HTML 의 lang 고치기 → out/
npm start            # out/ 미리보기 (포트 3000)

node scripts/translate/find.mjs                                    # 영문 파일이 없는 글과 번역 PR 상태
node scripts/translate/check.mjs contents/{카테고리}/{영어-slug}   # 번역이 원문과 짝이 맞는지 검사
```

## 스킬로 하는 일

| 할 일 | 스킬 |
|---|---|
| Claude 가 만든 HTML 을 글로 넣기 | `embed-blog-html` |
| 글을 영어로 옮기기 | `translate-article-en` |
| 발표용 슬라이드 만들기 | `generate-slides` |
| 퀴즈를 쓰거나 고치기 | `generate-quiz` |
| 커버 그림 만들기 | `generate-blog-image` |
| 주간 IT 뉴스 쓰기, 나온 글 고치기 | `weekly-news` |

## Content Management

### 글 쓰는 순서

1. feature 브랜치에서 `docs/start/{영어-slug}/index.md` 에 초안을 쓴다. **`contents/` 에 바로 넣지 않는다**
2. PR 로 리뷰하고 머지한다
3. 리뷰가 끝난 글을 `contents/{카테고리}/{영어-slug}/` 로 옮긴다. 발행할 날에 그 PR 을 머지하면 배포된다

코드가 있는 글은 샘플 코드를 `../tutorials-go/` 에 먼저 만들고 테스트를 통과시킨 뒤, 글에서 GitHub 주소로 링크한다.

### 글 폴더

| 파일 | 용도 |
|------|------|
| `index.md` / `index_en.md` | 한국어 본문(필수) / 영문 본문 |
| `cover.png` 등 이미지 | 본문에서 상대 경로로 참조한다 |
| `slides.html` / `slides_en.html` | 슬라이드 데크 (선택) |
| `blog.html` / `blog_en.html` | 본문에 끼워 넣는 HTML (선택) |

- **폴더 이름은 영어 kebab-case 로 짓는다.** 폴더 이름이 글 주소가 된다. 한글은 제목에만 쓴다.
- **발행한 글의 폴더 이름을 바꾸면 `cloudflare/_redirects` 에 301 규칙을 넣는다**(한글은 퍼센트 인코딩, 고정 규칙 2,000개·동적 규칙 100개 한도).
- Frontmatter 는 `title`, `description`, `date`, `update`, `tags`, `series`(선택), `seriesOrder`(선택)다. **`category` 는 넣지 않는다.** 폴더로 정해진다.
- `public/content-manifest.json` 은 빌드가 만든다. 손으로 고치거나 글을 등록할 곳은 없다.
- `blog.html` 글에서 `index_en.md` 만 만들면 본문이 빈 영문 페이지가 나간다. 원문 파일마다 영문 파일을 만든다.

### 슬라이드 데크

`slides.html` 은 외부 의존성이 없는 HTML 이다. 본문에 `<!-- slides -->` 를 자기 줄에 단독으로(앞뒤 빈 줄) 넣으면 그 자리에 16:9 로 끼워지고, 파일이 있으면 `/slides` 목록에 저절로 뜬다.

임베드는 **720×405 정도로 렌더**된다. 1280×720 무대를 줄이는 방식이면 `transform-origin: 0 0` 으로 두고 여백만큼 직접 translate 한다. `center` 와 grid 가운데 정렬에 맡기면 오른쪽 아래로 쏠린다. 테마 동기화와 글로 돌아가는 링크는 빌드가 넣는다.

### HTML 본문 임베드

`blog.html` 은 CSS·JS 를 안에 넣은 HTML 이다. `index.md` 본문에 `<!-- blog html -->` 를 자기 줄에 단독으로 넣는다. 높이, 목차, 테마, 글꼴은 블로그가 맞춘다(`lib/blog-html.ts`, `components/article/blog-html-embed.tsx`). 표본은 `contents/ai/superpowers-to-pstack-migration/`.

- 제목·날짜·태그·자체 목차를 넣지 않는다. `id` 가 붙은 `h2`/`h3` 만 블로그 목차에 오른다
- 폭은 720px 에 맞추되 900px(넓게 읽기)에서도 깨지지 않게 유동 폭으로 만든다. 문단에 `margin:0 auto` 를 주지 않는다
- 테마 색은 `:root` 와 `:root[data-theme=dark]` 에 정하고, `html[data-framed]` 일 때 배경을 투명하게 둔다. 글꼴은 `var(--font-sans, 대체글꼴)`, `var(--font-mono, 대체글꼴)` 로 받는다
- **`html`/`body` 에 `height:100%` 나 `vh` 를 쓰지 않는다.** 높이 자동 맞춤이 깨진다

`next dev` 는 `/{글폴더}/blog/`, `/slides/` 를 서빙하지 않는다. 임베드는 `npm run build && npm start` 로 확인한다. 파일과 마커의 짝이 안 맞으면 빌드가 경고한다.

### 다이어그램

ASCII art 를 쓰지 않는다. 반드시 Mermaid 코드 블록을 쓴다. 노드 텍스트에 `<br/>` 같은 HTML 태그를 넣지 않는다(문법 오류가 난다).

### 수학 공식 (LaTeX)

글쓴이가 쓰는 편집기 markora 에서도 수식으로 보이는 표기만 쓴다.

- 디스플레이 수식은 `$$...$$` 가 아니라 ` ```math ` 코드펜스로 쓴다
- 인라인은 `$x$`. 여는 `$` 뒤와 닫는 `$` 앞에 공백을 두지 않고, `\frac` 대신 `1/m` 처럼 쓴다
- **산문의 달러 금액은 `\$` 로 이스케이프한다.** `$5에서 $10 사이` 는 수식으로 읽힌다
- 제목에는 수식을 쓰지 않는다(목차에서 빠진다)
- 코드인 것(`h1 + i*h2`)은 인라인 코드로 둔다

### 인코딩

마크다운은 모두 UTF-8 이다. 만든 뒤 `file -I <파일>` 이 `charset=binary` 면 다시 쓴다.

## 배포

- `main` 에 머지하면 `.github/workflows/deploy.yml` 이 Cloudflare Workers 에 배포한다. PR 마다 `preview.yml` 이 미리보기 주소를 댓글로 단다. **두 파일의 빌드 단계는 같게 유지한다.**
- 무료 플랜은 파일이 20,000개까지다. 그래서 태그 화면의 미리 읽기 파일을 지우고 올린다. 태그 화면으로 가는 링크와 언어 전환 링크에는 `prefetch={false}` 를 준다.
- `claude-review.yml` 은 Claude 가 PR 을 읽고 critical 문제만 코드 줄에 댓글로 단다. 글만 바뀐 PR 은 건너뛴다.

## Git Workflow

- 브랜치는 `feat/#이슈번호-설명`, `fix/#이슈번호-설명`, `docs/#이슈번호-설명`.
- 커밋은 한국어로 쓴다. 형식은 `.github/git-commit-instructions.md` 에 있다.
