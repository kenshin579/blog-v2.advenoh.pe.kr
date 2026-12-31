# AGENTS.md

AI 코딩 도구(Claude Code, Antigravity, Codex 등)가 이 저장소에서 작업할 때 읽는 규칙이다. `CLAUDE.md`는 이 파일로 가는 심볼릭 링크이니 여기만 고친다. 스킬도 원본은 `.agents/skills`이고 `.claude/skills`가 링크다.

## Project Overview

IT 블로그 플랫폼 - 마크다운 기반 정적 사이트
- Next.js 16 (App Router) + React 19 + TypeScript
- **완전 정적 내보내기** (`output: 'export'`) - 백엔드도 데이터베이스도 없다
- 콘텐츠는 `contents/` 아래 마크다운 파일이고, 빌드 시 JSON으로 뽑아 쓴다
- shadcn/ui 컴포넌트 라이브러리 사용
- 한국어/영어 이중 언어 (`/` 와 `/en/`)

## Development Commands

### Essential Commands
```bash
# 개발 서버 (기본 포트 3000)
npm run dev

# 타입 체크
npm run check

# 프로덕션 빌드 (생성 스크립트 4개 실행 후 next build → out/)
npm run build

# 빌드 결과 미리보기 (out/ 을 정적 서빙, 포트 3000)
npm start
```

빌드 전용 스크립트는 개별 실행도 가능하다. `npm run build`가 아래 순서로 전부 돌린 뒤 `next build`를 호출한다.

```bash
npm run generate:manifest   # contents/ 스캔 → public/content-manifest.json
npm run generate:search     # 검색 인덱스 → public/search-index.json
npm run generate:feeds      # RSS → public/rss.xml, public/en/rss.xml
npm run copy:assets         # 글 폴더의 이미지·슬라이드를 public/ 하위로 복사
```

**lint 스크립트는 없다.** 타입 검사는 `npm run check`(tsc)로 한다.

## Project Structure

```
/app             # Next.js App Router
  layout.tsx     # 루트 레이아웃
  page.tsx       # 홈 (글 목록)
  [slug]/        # 개별 글
  posts/         # 전체 글 목록
  category/[name]/
  series/, series/[slug]/
  tags/, tags/[name]/
  slides/        # 슬라이드 데크 목록
  sitemap.ts     # sitemap.xml 생성
  robots.ts      # robots.txt 생성
  en/            # 영문 라우트 (위 구조를 그대로 미러링)
  dev/tokens/    # 디자인 토큰 확인용 내부 페이지

/components      # UI 컴포넌트
  /ui            # shadcn/ui (47개)
  /article       # 목차, mermaid 렌더러, 시리즈 네비게이션, 읽기 진행바 등
  /home, /posts, /slides, /chat

/lib
  articles.ts    # manifest 로드 + 글 조회 (캐싱)
  markdown.ts    # frontmatter 파싱 + remark/rehype 파이프라인
  i18n/          # dictionaries.ts, lang.ts
  site-config.ts, constants.ts, url.ts
  chat-api.ts    # ai-chatbot.advenoh.pe.kr 연동
  inspireme.ts   # inspire-me widget API 연동

/scripts         # 빌드 시 실행되는 생성기
  generate-content-manifest.ts
  generate-search-index.ts
  generate-feeds.ts
  copy-assets.ts
  translate/     # 영어 번역 도구 (빌드와 무관, 아래 "영어 번역" 참조)
  config.ts      # 블로그 메타데이터 (title, baseUrl, author)

/contents        # 글 원본: {category}/{slug}/index.md
/docs            # 발행 전 초안 (start, read)
/public          # 정적 자산 + 빌드 산출물(content-manifest.json, search-index.json, rss.xml)
/config          # popular-searches.ts, social.ts
```

### Import Aliases
`tsconfig.json`에 정의되어 있고 모두 프로젝트 루트 기준이다.
- `@/*` → `./*`
- `@/components/*` → `./components/*`
- `@/lib/*` → `./lib/*`

### Key Architectural Patterns

**빌드 타임 콘텐츠 파이프라인:**
런타임에 마크다운을 읽지 않는다. 빌드 시 `scripts/generate-content-manifest.ts`가 `contents/`를 스캔해 `public/content-manifest.json`을 만들고, 페이지들은 이 manifest를 통해 글 메타데이터를 얻는다.

- **카테고리는 디렉토리 이름에서 자동으로 결정된다.** `contents/{category}/{slug}/` 구조를 그대로 읽는다.
- 한 글 폴더에 `index.md`(한국어)와 `index_en.md`(영문)가 함께 있으면 같은 slug의 언어 변형으로 묶인다.
- manifest에는 slug, category, lang, title, date, tags, series, seriesOrder, readTime, hasSlides 등이 들어간다. 읽기 시간도 이때 계산된다.

**Article Loading (`lib/articles.ts`):**
- manifest와 개별 글을 모듈 수준에서 캐싱한다 (`manifestCache`, `articleCache`)
- `Frank's IT News` 로 시작하는 시리즈는 뉴스로 따로 취급한다 (`isNewsSeries`). 홈의 뉴스 카드에 나오고 맨 앞 큰 자리에는 나오지 않는다

**Markdown Processing (`lib/markdown.ts`):**
- `gray-matter`로 frontmatter 파싱
- unified 파이프라인: `remark-parse` → `remark-gfm` → `remark-rehype` → `rehype-raw` → `rehype-slug` → `rehype-autolink-headings` → `rehype-prism-plus` → `rehype-stringify`
- 코드 하이라이팅은 `rehype-prism-plus`(빌드 시), Mermaid는 `components/article/mermaid-renderer.tsx`(클라이언트)
- 목차는 `components/article/table-of-contents.tsx`
- 글 본문·목차 레이아웃은 `components/article/article-layout.tsx` 하나를 한국어·영문 글 페이지가 같이 쓴다. 목차는 `xl`(1280px) 이상에서 오른쪽 sticky, 그 미만에서는 본문 위에서 접힌다

**Routing (Next.js App Router):**
- 정적 내보내기라 모든 경로가 빌드 시 생성된다. `trailingSlash: true`
- 한국어가 루트(`/`), 영문이 `/en/` 하위. 영문 라우트는 한국어 구조를 그대로 미러링한다
- 브라우저 언어(`Accept-Language`)로 `/en/`에 보내는 서버 리다이렉트는 없다. 헤더 토글에서 고른 언어를 `localStorage`(`preferred-lang`)에 기억하고 `components/lang-redirect.tsx`가 그 언어 경로로 옮긴다

**Styling:**
- Tailwind CSS + shadcn/ui ("new-york" 스타일, `components.json`)
- `next-themes`로 라이트/다크 모드
- 반응형 디자인 (모바일 우선). 헤더 데스크톱 분기점은 `lg`(1024px)
- **넓게 읽기**: 글 페이지 목차 카드의 접기 버튼을 누르면 목차가 접히고 본문 칸이 1200px까지 넓어진다(`xl` 이상, 목차가 있는 글만). 문단 계열은 900px(`--reading-prose-width`)로 폭만 묶고 왼쪽 끝은 평소 자리에 둔다(접어도 글의 시작선이 그대로다). 표·코드·그림·슬라이드는 칸 끝까지 쓰고, blog.html 임베드는 문단과 같은 900px에 머문다. 상태는 `<html data-reading="wide">` 하나이고 localStorage(`reading-mode`)에 저장된다. 저장값은 `app/layout.tsx` `<head>` 인라인 스크립트가 첫 페인트 전에 달고, 폭 규칙은 `globals.css`의 "넓게 읽기" 절에 있다 (`lib/reading-mode.ts`, `components/article/reading-mode.tsx`)

## Content Management

### Article Structure

**Location:** `contents/{카테고리}/{영어-slug}/index.md`

**글 폴더 이름은 영어 kebab-case로 짓는다** (예: `cloudflare-homelab-migration`). 폴더 이름이 그대로 글 주소 `/{영어-slug}/`(영문판 `/en/{영어-slug}/`)가 된다. 한글은 제목(frontmatter `title`)에만 쓴다.
발행된 글의 폴더 이름을 바꾸면 주소가 바뀐다. 옛 주소를 새 주소로 넘기는 301 규칙을 `cloudflare/_redirects`에 넣는다(한글은 퍼센트 인코딩, 고정 규칙 2,000개·동적 규칙 100개 한도).

한 글은 폴더 하나다. 폴더 안에 들어가는 것들:

| 파일 | 용도 |
|------|------|
| `index.md` | 한국어 본문 (필수) |
| `index_en.md` | 영문 본문 (선택) |
| `cover.png` 등 이미지 | 본문에서 상대 경로로 참조. 빌드 시 `copy-assets.ts`가 `public/` 하위로 복사한다 |
| `slides.html` / `slides_en.html` | 발표용 슬라이드 데크 (선택, 아래 참조) |
| `blog.html` / `blog_en.html` | 본문에 끼워 넣는 HTML (선택, 아래 "HTML 본문 임베드" 참조) |

**Required Format:**
```markdown
---
title: "글 제목"
description: "글 설명"
date: 2026-01-15
update: 2026-01-15
tags:
  - tag1
  - tag2
series: "시리즈명"  # optional
seriesOrder: 1      # optional
---

Markdown content...
```

**주의:** `category`는 frontmatter에 넣지 않는다. `contents/{category}/` 디렉토리 구조로 자동 결정된다.

**manifest는 수동으로 관리하지 않는다.** `public/content-manifest.json`은 빌드 시 `contents/`를 스캔해 자동 생성된다. 글을 추가할 때 등록할 목록 같은 것은 없다.

### 슬라이드 데크 (선택)

글에 발표용 슬라이드를 붙이려면:

1. 글 폴더에 `slides.html`(한국어) / `slides_en.html`(영문)을 둔다 — 외부 의존성 없는 자기완결형 HTML이어야 한다
2. 본문의 원하는 위치에 `<!-- slides -->`를 **자기 줄에 단독으로** 넣는다 (앞뒤 빈 줄 필수)
3. 빌드하면 `{글주소}/slides/`로 배포되고 마커 자리에 16:9 임베드가 렌더된다

데크를 만들면 `/slides` 목록 페이지에 자동으로 뜬다 — 별도 등록이 필요 없다. 목록에 뜨는 기준은 **`slides.html` 파일의 존재**이고 본문 마커와는 무관하다(마커는 본문 임베드 여부만 정한다).

배포된 데크의 하단 바에는 글로 돌아가는 링크가 붙는다(빌드 시 `copy-assets.ts`가 주입). 글 본문 임베드 안에서는 보이지 않는다.

파일과 마커의 짝이 안 맞으면 빌드 시 경고가 나온다. 모바일(767px 이하)에서는 임베드 대신 새 탭 링크가 표시된다.

**데크 제작 시 주의**: 임베드는 본문 폭에 맞춰 **720×405 정도로 렌더**된다. 1280×720 고정 무대를 스케일하는 방식이면 `transform-origin: 0 0`으로 두고 여백만큼 직접 translate 해야 한다. `transform-origin: center` + grid 중앙 정렬에 맡기면, 무대가 뷰포트보다 클 때 브라우저가 넘치는 항목을 좌상단에 고정(safe alignment)해서 축소 결과가 오른쪽 아래로 쏠린다.

**테마**: 배포된 슬라이드는 블로그의 라이트/다크 설정을 자동으로 따른다(빌드 시 `copy-assets.ts`가 동기화 스크립트를 주입). 슬라이드 쪽에 별도 작업은 필요 없고, 슬라이드 자체 테마 토글(`t` 키)은 그 화면에서만 유효하다.

### HTML 본문 임베드 (선택)

인터랙티브 요소가 많은 글은 본문 자체를 HTML로 쓰고 블로그 레이아웃 안에 끼워 넣을 수 있다.

**Claude가 만든 HTML을 블로그 글로 넣을 때는 `embed-blog-html` skill을 쓴다.** 블로그 테마 뼈대는 `.claude/skills/embed-blog-html/assets/blog-html-template.html`에 있다.

1. 글 폴더에 `blog.html`(한국어) / `blog_en.html`(영문)을 둔다. 자기완결형 HTML(CSS·JS 인라인)
2. `index.md`에는 frontmatter를 그대로 쓰고, 본문 원하는 위치에 `<!-- blog html -->`를 **자기 줄에 단독으로** 넣는다. 마커 앞뒤로 일반 마크다운을 함께 써도 된다
3. 빌드하면 `{글주소}/blog/`로 배포되고, 마커 자리에 iframe이 들어간다

동작 (`lib/blog-html.ts`, `components/article/blog-html-embed.tsx`):
- iframe 높이는 내용에 맞춰 자동으로 늘어나서 글 본문처럼 한 번에 스크롤된다
- **목차**: `blog.html` 안의 `id`가 붙은 `h2`/`h3`가 블로그 목차에 오른다. 클릭·현재 위치 표시도 동작한다 (id 없는 제목은 목차에서 빠진다)
- **테마**: 블로그 라이트/다크 설정이 `<html data-theme="light|dark">`로 넘어간다. 배포 사본에는 `copy-assets.ts`가 동기화 스크립트를 주입하고, 원본은 건드리지 않는다
- **글꼴**: 블로그의 Pretendard/JetBrains Mono `@font-face`가 iframe으로 복사된다. `blog.html`에서는 `var(--font-sans, 대체글꼴)`, `var(--font-mono, 대체글꼴)`로 받는다
- 읽기 시간·검색 색인에 `blog.html`의 정적 텍스트가 포함된다 (JS가 그리는 내용은 빠진다)
- iframe 안 `#링크`는 부모 페이지를 스크롤하고, 다른 링크는 부모 창에서 열린다

`blog.html` 작성 규칙:
- 제목·날짜·태그는 블로그 히어로 카드가 보여주므로 `blog.html`에 다시 넣지 않는다. 자체 목차 nav도 넣지 않는다
- 본문 칼럼 폭(약 720px)에 맞춰 설계한다. 모바일에서는 iframe 폭이 화면 폭에 맞춰 줄어든다
- **넓게 읽기에서는 iframe이 900px까지 넓어진다**(바깥 문단과 같은 폭). 카드·하위 절·FAQ 안에 감싼 문단이 많아 1200px까지 넓히면 줄이 너무 길어지므로 칸 끝까지 넓히지 않는다. 그림·격자는 720px과 900px 어느 쪽에서도 깨지지 않게 유동 폭으로 만들고, 문단에 `margin:0 auto` 같은 가운데 여백을 주지 않는다
- 테마 토큰은 `:root`(라이트)와 `:root[data-theme=dark]`(다크)에 정의하고, `html[data-framed]`일 때 배경을 투명하게 둔다
- **`html`/`body`에 `height:100%`나 `vh` 단위를 쓰지 않는다.** 높이 자동 맞춤이 `<html>` 박스 높이를 읽는다
- 표본: `contents/ai/superpowers-to-pstack-migration/`

파일과 마커의 짝이 안 맞으면 빌드 시 경고가 나온다. `next dev`는 `/{글폴더}/blog/` 같은 디렉터리 주소를 서빙하지 않으므로(슬라이드도 같다) 임베드 확인은 `npm run build && npm start`로 한다.

### 영어 번역

**글을 영어로 옮길 때는 `translate-article-en` skill을 쓴다.** 원문마다 영문 파일을 하나씩 만든다(`index_en.md`, `blog_en.html`, `slides_en.html`). `blog.html` 글에서 `index_en.md`만 만들면 본문이 빈 영문 페이지가 나간다.

```bash
node scripts/translate/find.mjs               # 영문 파일이 없는 글과 번역 PR 상태 (주간·격주 뉴스는 뺀다)
node scripts/translate/check.mjs contents/{카테고리}/{영어-slug}   # 번역이 원문과 짝이 맞는지 검사
```

### 주간 IT 뉴스

**`weekly-news` skill 이 만든다.** Orca 가 월요일 06:00 에 부르면 Summora 구독(IT·개발 폴더)의 지난 한 주 글에서 최대 15개를 골라 요약하고, 확인을 거쳐 PR 을 올려 머지까지 한다. 글은 `contents/weekly/news-{날짜}/` 에 있고 라벨은 `auto:news` 다. 나온 글을 고칠 때도 이 skill 을 쓴다. 맨 위 세 글의 카드(`news-top`)와 분류별 목록(`news-group`) 모양은 `globals.css` 의 "주간 뉴스" 절에 있다. `contents/biweekly/` 는 2026년 7월까지 나온 격주 뉴스다.

### 퀴즈 (선택)

글에 인터랙티브 퀴즈를 넣으려면 본문에 ` ```quiz ` 코드펜스를 열고 YAML로 문항을 적는다. 클라이언트에서 퀴즈 UI로 렌더되며, 보기를 고르면 즉시 판정·해설이 나오고 세트 단위로 점수가 집계된다. 표본: `contents/go/golang-generics-1-overview-and-syntax/index.md`의 6장.

**퀴즈를 새로 쓰거나 고칠 때는 `generate-quiz` skill을 쓴다.** 형식·품질 규칙과 정답 노출 사례는 `.claude/skills/generate-quiz/references/quiz-rules.md`에, 검증은 `npm run check:quiz`에 있다.

### 샘플 코드 작성 규칙
- 코드 관련 블로그 글의 샘플 코드는 블로그 내부가 아닌 `../tutorials-go/`에 작성
- 블로그 글에서 GitHub 저장소 코드를 참조/링크하는 방식으로 연동
- 코드를 먼저 작성하고 테스트 통과 확인 후 블로그 글 작성

### Adding New Articles
1. `contents/{카테고리}/{영어-slug}/index.md` 생성 (초안 단계라면 `docs/start/{영어-slug}/index.md`)
2. YAML frontmatter 작성 (위 형식 참조)
3. `npm run dev`로 확인. manifest는 자동 생성되므로 따로 등록할 곳이 없다

#### 블로그 글 작성 워크플로우

**Draft → Review → Publish** 단계로 진행한다.

**1단계: Draft 작성 (Claude Code 작업)**
- `docs/start/{영어-slug}/index.md`에 초안 작성 (**`contents/`에 직접 넣지 않는다**)
- feature 브랜치에서 작업 후 PR 생성

**2단계: PR Review & Merge**
- PR 리뷰 후 merge

**3단계: Publish (발행)**
- 리뷰가 끝난 글을 `docs/start/{영어-slug}/` → `contents/{카테고리}/{영어-slug}/`으로 이동
- 발행할 날에 PR을 직접 머지한다 (`main`에 머지하면 배포된다)

## Diagram Style

**다이어그램은 반드시 Mermaid 형식으로 작성한다.**
- ASCII art 다이어그램 사용 금지
- 마크다운 코드블록에 ```mermaid 사용
- flowchart, sequence, class, state 등 적절한 Mermaid 다이어그램 타입 선택
- **노드 텍스트에 `<br/>`, `<br>` 등 HTML 태그 사용 금지** → Mermaid 파서 syntax error 발생. 줄바꿈이 필요하면 노드 텍스트를 단순화하거나 별도 노드로 분리할 것

## 수학 공식 (LaTeX)

수식은 LaTeX로 쓴다. 빌드 시 KaTeX가 HTML로 렌더링하므로 클라이언트 JS는 실리지 않는다.

**표기법은 markora(JetBrains 마크다운 에디터) 기준으로 통일한다.** 글쓴이가 markora로 편집하므로, 거기서 수식 블록으로 인식되지 않는 표기는 쓰지 않는다.

````markdown
인라인 수식은 $p = (1 - e^{-kn/m})^k$ 처럼 문장에 섞어 쓴다.

디스플레이 수식은 math 코드펜스로 쓴다:

```math
m = -\frac{n \ln p}{(\ln 2)^2}
```
````

- **디스플레이 수식은 `$$...$$`가 아니라 ` ```math ` 펜스로 쓴다.** `$$`도 blog에서는 렌더되지만 markora는 이를 수식으로 인식하지 못해 편집기에서 그냥 텍스트로 보인다 (markora는 `frontend/src/markdown/customParse.ts`에서 `codeBlock('math', ...)`로 직렬화한다)
- 인라인은 양쪽 다 `$...$`로 같다. 단 markora의 정규식이 더 엄격하니 **여는 `$` 뒤와 닫는 `$` 앞에 공백을 두지 않는다** (`$ x $` ✗ / `$x$` ✓)

**주의사항:**
- **산문에서 달러 금액을 쓸 때는 `\$`로 이스케이프한다.** `$5에서 $10 사이` 처럼 쓰면 그 사이가 수식으로 해석된다. (markora는 `$` 뒤 숫자를 통화로 보고 넘어가지만 blog의 remark-math는 수식으로 잡으므로, blog 기준에 맞춰 이스케이프할 것)
- 코드펜스(```)와 인라인 코드(`` ` ``) 안의 `$`는 변환되지 않는다. shell 변수·MongoDB 연산자 등은 그대로 두면 된다
- **제목(heading)에는 수식을 쓰지 않는다.** 목차 추출 정규식이 매칭하지 못해 TOC에서 빠진다
- **인라인 수식에 `\frac`을 쓰지 않는다.** 행 높이가 튀어 문단이 들쭉날쭉해진다. `1/m` 같은 슬래시 형태를 쓰고, `\frac`은 디스플레이 수식에만 쓴다
- RSS 피드는 경량 파이프라인을 쓰므로 수식이 원문 그대로 나간다
- 수식이 아니라 코드인 것(`h1 + i*h2`, `pos%64` 등)은 인라인 코드로 두고 수식으로 바꾸지 않는다

## Design System

**Component Library:** shadcn/ui (Radix UI primitives)
- `components/ui/` - shadcn 컴포넌트
- `components.json` - shadcn 설정 ("new-york" 스타일)

**Design Guidelines:** `design_guidelines.md` 참조
- Medium/Dev.to 스타일 개발자 중심 디자인
- 콘텐츠 가독성 최우선
- 코드 블록 최적화 (복사 버튼, 언어 레이블, 라인 넘버)

## Git Workflow

**Branch Naming:**
- `feat/#이슈번호-설명` - 새 기능
- `fix/#이슈번호-설명` - 버그 수정
- `docs/#이슈번호-설명` - 문서

**Commit Messages (한국어):**
```
[#이슈번호] 간결한 설명

* 변경 사항 상세 설명 (bullet points)
* 기술적 세부사항이나 맥락 추가
```

**Commit Types (선택):** feat, fix, docs, style, refactor, test, chore

상세 가이드라인: `.github/git-commit-instructions.md` 참조

## Database

**없다.** 이 블로그에는 데이터베이스도 백엔드도 없다. 모든 콘텐츠는 `contents/` 아래 마크다운 파일이고, 빌드 시 JSON으로 뽑아 정적 사이트로 내보낸다.

외부 서비스 연동이 두 개 있지만 별도 서비스의 공개 API를 호출하는 것뿐이다.
- `lib/chat-api.ts` → `ai-chatbot.advenoh.pe.kr` (블로그 Q&A 챗봇)
- `lib/inspireme.ts` → `inspire-me.advenoh.pe.kr` (명언 위젯)

## Search

**Library:** MiniSearch (클라이언트 사이드 전문 검색)
- 인덱스는 빌드 시 `scripts/generate-search-index.ts`가 `public/search-index.json`으로 생성한다
- 검색 UI는 `components/command-k.tsx` (Cmd+K)
- 인기 검색어는 `config/popular-searches.ts`에 수동 큐레이션되어 있다 (분석 연동 없음)

## Build System

**Development:**
- `next dev` (기본 포트 3000)

**Production:**
- `npm run build` → 생성 스크립트 4개 실행 후 `next build`
- `output: 'export'`이므로 결과물은 `out/` 디렉토리의 정적 파일
- `npm start`는 `npx serve out -l 3000`으로 결과물을 미리보기한다

**Deployment (Cloudflare Workers):**
- `main`에 push 되면 `.github/workflows/deploy.yml`이 빌드해서 Workers 정적 자산으로 올린다 (`wrangler-action`, 시크릿 `CLOUDFLARE_API_TOKEN`·`CLOUDFLARE_ACCOUNT_ID`)
- Node 22, `npm ci --legacy-peer-deps` → `npm run build` → 태그 화면(`out/tags/*/`, `out/en/tags/*/`)의 미리 읽기 파일 `__next.*.txt` 삭제(무료 플랜 파일 20,000개 한도. 태그 화면으로 가는 링크와 언어 전환 링크에는 `prefetch={false}`를 준다) → `cloudflare/_headers`·`_redirects`를 `out/`에 복사 → `wrangler deploy`
- 설정은 `wrangler.jsonc`: 운영 주소는 `routes`(`blog.advenoh.pe.kr/*`), 없는 주소는 `404.html`(`not_found_handling`)
- 옛 주소(레거시 `-en` 접미사 글, 한글 폴더 이름 글)는 `cloudflare/_redirects`에서 새 주소로 301 리다이렉트
- DNS 레코드는 charts 저장소 external-dns가 관리하며 proxied여야 Route로 들어온다

**GitHub Actions (`.github/workflows/`):**
- `preview.yml` - PR마다 미리보기 주소(`pr-<번호>-blog-v2.….workers.dev`)를 만들어 댓글로 달고, PR을 닫으면 지운다. 주소는 누구나 열 수 있지만 검색에는 잡히지 않는다. 빌드 단계는 `deploy.yml`과 같게 유지한다
- `label-merge-conflict.yml`
- `claude-review.yml` - Claude 가 PR 을 읽고 critical 문제만 코드 줄에 댓글로 단다. 글만 바뀐 PR 은 건너뛴다

## Korean Content Encoding

**IMPORTANT:** All markdown files MUST be UTF-8 encoded

**Verify encoding:**
```bash
file -I contents/{카테고리}/{영어-slug}/index.md
# Expected: text/plain; charset=utf-8
```

**If encoding broken, use heredoc:**
```bash
cat > file.md << 'EOF'
한글 내용...
EOF
```
