---
name: translate-article-en
description: Use when translating a Korean blog article (contents/{category}/{slug}/) into English - creates index_en.md, and blog_en.html / slides_en.html when the post has blog.html / slides.html
---

# Translate Article to English

## Overview

한국어 원문과 영어 번역본을 같은 글 폴더에 둔다(이미지 공유). 핵심 원칙: **콘텐츠·의미는 영어로, 코드 로직과 식별자는 보존, 코드 안의 한글은 영어로**.

글 폴더에 있는 원문마다 영문 파일을 하나씩 만든다. **하나라도 빠지면 번역이 끝난 것이 아니다.**

| 원문 | 만들 파일 | 방법 |
|---|---|---|
| `index.md` | `index_en.md` | 전체를 번역해 쓴다 |
| `blog.html` | `blog_en.html` | 한글이 있는 줄만 번역한다 ("HTML 번역" 절) |
| `slides.html` | `slides_en.html` | 위와 같다 |

`blog.html` 글의 `index.md` 에는 frontmatter 와 `<!-- blog html -->` 마커밖에 없다. `index_en.md` 만 만들면 본문이 빈 영문 페이지가 나가고, 빌드는 경고만 내고 성공한다.

## When to Use

- 특정 글의 영어 버전을 만들 때
- 영문 파일이 이미 있으면 덮어쓰기 전에 사용자에게 확인. 사용자가 없는 실행이면 있는 파일은 두고 빠진 것만 만든다

## 대상 지정

- **단일 글**: slug(`go/go-type-conversion`) 또는 `index.md` 경로
- **폴더(카테고리)**: 그 안의 글들을 순회하되 **한 번에 최대 5개까지만** 번역한다.
  - `index_en.md`가 아직 없는 글을 우선 대상으로 한다(이미 번역된 글은 건너뜀).
  - 5개를 초과하면 처음 5개만 처리하고, **남은 글 목록과 "다시 실행하면 이어서 번역됨"을 사용자에게 보고**한다.
  - 사용자가 "전부 번역해줘"라고 명시해도, 한 번에 5개씩 끊어서 진행 상황을 보고하며 처리한다(코드 보존·품질을 배치마다 확인하기 위함).

## Procedure

1. 글 폴더를 보고 만들 파일을 정한다. 원문을 **처음부터 끝까지 읽는다.** `blog.html` 글도 HTML 을 먼저 다 읽어야 용어와 흐름을 맞출 수 있다.
2. 아래 규칙에 따라 번역해 저장한다. 이미지·경로는 그대로 둔다.
3. 검사한다. `✗` 가 없어질 때까지 고친다.
   ```bash
   node scripts/translate/check.mjs contents/{category}/{slug}
   ```
   - 코드 블록·링크·이미지·제목 구조·HTML 태그가 원문과 같은지, 한글이 남았는지, 영어가 길어져 그림 상자 밖으로 넘쳤는지 본다
   - `!` 는 직접 보고 판단한다. "숫자가 번역에 없음"은 `20GB대` 를 `20–29GB` 로 옮긴 것처럼 맞을 때도 있고, 숫자를 잘못 옮긴 것일 때도 있다
   - 일부러 남긴 한글(한글 식별자, 한글이 주제인 예시)은 `--keep "문구"` 로 하나씩 적는다. 검사를 통과하려고 번역할 것을 `--keep` 에 넣지 않는다
4. 영문 파일을 원문과 나란히 한 번 더 읽는다. HTML 은 `html-lines.mjs pairs <원본.html> <영문.html>` 로 본다. 검사는 **뜻이 맞는지 보지 못한다.** 빠진 문장, 뒤집힌 부정, 바뀐 숫자·단위, 번역투를 고친다.
5. `npm run build` 로 `/en/{slug}/` 가 만들어지고 이 글에 대한 `⚠️` 경고가 없는지 본다.

## Translation Rules

| 항목 | 처리 |
|------|------|
| 본문 산문 | 영어로 번역 (자연스러운 기술문서 톤) |
| frontmatter `title` / `description` | 영어로 번역 |
| frontmatter `tags` | **그대로 유지** (번역/추가/삭제 안 함 — 검색 일관성) |
| frontmatter `series` | **영어로 번역** (영어 series 페이지에 그대로 노출됨 — 같은 series는 항상 동일한 영어 이름으로 통일. `grep -rh "^series:" contents --include=index_en.md \| sort -u` 로 이미 쓰는 이름을 찾는다) |
| frontmatter `date` / `update` / `seriesOrder` | **원본 값 유지** |
| 글쓴이의 의견·실측 ("써 보니", "~라고 본다") | 1인칭 `I` 로 쓴다. 독자에게 하는 말은 `you` |
| 범위 `1~2`, `약 5개` | `1–2`(en dash), `about 5` |
| 섹션 heading | 영어로 번역 (`# 참고` → `# References`, `# 들어가며` → `# Introduction` 등) |
| 코드 블록의 코드/식별자/문법 | **보존** (변수명·함수명·키워드 변경 금지) |
| 코드 블록 안의 한글 (주석·한글 문자열·한글 샘플데이터) | **영어로 번역** |
| Mermaid 노드 텍스트 | 영어로 번역 (`<br/>` 등 HTML 태그 추가 금지 — 파서 에러) |
| 이미지 참조 `![](...)` / `<img>` / 링크 / URL | **그대로 보존** (이미지 공유) |
| GitHub 등 외부 링크 | 그대로 유지 |
| 문단 구조·빈 줄·코드 들여쓰기(탭/스페이스) | **원문 그대로 보존** (재배치·정규화 금지) |

`title`과 `description`이 원문에서 동일하더라도, 영어본에서는 `title`은 간결한 제목, `description`은 한 문장 요약으로 자연스럽게 작성한다(둘이 같아도 무방하나 description은 검색 스니펫이므로 의미를 담는 편이 좋다).

## 코드 블록 처리 (가장 주의)

코드는 동작이 깨지면 안 된다. **로직·식별자·문법은 한 글자도 바꾸지 말 것.** 다만 코드 안의 한글만 영어로 바꾼다.

```go
// 예제에서는 int 형을 변환한다   →   // Convert an int value in this example
var 결과 = 1  // (식별자가 한글이면) 그대로 둘지 신중히 — 출력/매칭에 쓰이면 보존, 단순 지역변수면 영어화 가능하나 기본은 보존
```

- 주석(`//`, `#`, `/* */`): 한글 → 영어
- 한글 문자열 리터럴: 영어로 번역하되, **기능적으로 의미 있는 값**(매칭 키, 테스트 기대 출력, `//Output:` 블록의 기대값)은 보존. 애매하면 원문을 주석으로 병기.
- 식별자(변수·함수명)에 한글이 있으면 기본 보존(다른 코드/링크와의 정합성). 확실히 안전할 때만 영어화.

## HTML 번역 (`blog.html` · `slides.html`)

파일 전체를 다시 쓰지 않는다. 한글이 있는 줄만 뽑아 번역하고 제자리에 넣는다. 나머지 줄은 원본이 그대로 복사되어 구조·스타일·동작 코드가 바뀌지 않는다.

```bash
T=$(mktemp -d)
node scripts/translate/html-lines.mjs extract contents/{category}/{slug}/blog.html > "$T/ko.tsv"   # "줄번호<TAB>내용"
# ko.tsv 를 번역해 $T/en.tsv 를 쓴다. 줄번호와 줄 수는 그대로 둔다
node scripts/translate/html-lines.mjs apply contents/{category}/{slug}/blog.html "$T/en.tsv" contents/{category}/{slug}/blog_en.html
```

- **한 줄은 한 줄로 번역한다.** 태그·속성·`${…}`·엔티티(`&nbsp;`)는 그대로 두고 글자만 바꾼다. 어순 때문에 태그의 자리를 옮기는 것은 괜찮지만 더하거나 빼지 않는다
- 화면에 보이거나 읽어 주는 것은 모두 번역한다: 본문, `aria-label`, `alt`, `title`, `data-l`(좁은 화면의 표 머리), 스크립트 안의 문자열과 주석, `<title>`. `<style>` 안 주석은 뽑히지 않는다(보이지 않아 한글로 둔다)
- `id`, `class`, `href`, `src`, 변수·함수·객체 키는 바꾸지 않는다. `lang="ko"` 와 `ko-KR` 은 `apply` 가 바꾼다
- **스크립트에서 비교하는 한글은 짝을 맞춘다.** `m[0]==='없음'` 처럼 데이터와 비교하는 값은 데이터 쪽과 **똑같은 영어**로 바꿔야 동작한다. 번역하기 전에 `===`, `includes(`, 객체 키로 쓰인 한글을 찾아 둔다
- **같은 문구가 HTML 과 스크립트에 둘 다 있으면 똑같이 옮긴다.** 스크립트가 버튼을 누를 때 처음 화면을 다시 그리는 경우가 많아, 다르면 누를 때 문구가 바뀐다
- 숫자만 다른 줄이 이어지면(막대, 표) 같은 틀로 옮긴다
- 슬라이드의 `k === "ㄹ"` 같은 한글 자판 단축키는 번역하지 않는다. 그대로 두고 검사할 때 `--keep "ㄹ"` 처럼 적는다
- JS 문자열 안에서는 따옴표를 조심한다. `'…'` 안에 `don't` 를 쓰면 문법이 깨진다. `don\'t` 나 `do not` 으로 쓴다
- **그림 안의 글자는 짧게 쓴다.** 영어는 한국어보다 길어서 상자 밖으로 넘치기 쉽다. 검사에서 "상자 밖으로 넘침"이 나오면 상자를 키우지 말고 문구를 줄인다. 뜻을 지키며 줄일 수 없으면 본문에 있는 말은 빼도 된다. 막대·카드·표 안에서 줄이 바뀌는 것은 검사가 못 잡으므로 이름표도 짧게 쓴다

## Frontmatter 예시

원문:
```yaml
title: "타입 변환 (Type Conversion)"
description: "타입 변환 (Type Conversion)"
tags:
  - golang
  - 형변환
```
영어본:
```yaml
title: "Type Conversion in Go"
description: "How explicit type conversion works in Go."
tags:
  - golang
  - 형변환
```
(tags는 그대로. title/description은 자연스러운 영어로 — 원문이 단순 반복이면 의미를 살려 의역.)

## Common Mistakes

- ❌ 코드 식별자/로직을 영어로 바꿔 예제가 깨짐 → ✅ 코드는 보존, 한글 주석만 번역
- ❌ tags를 영어로 번역 → ✅ 그대로 유지
- ❌ series를 한국어 원본 그대로 둠 → ✅ 영어로 번역 (같은 series에 속한 글은 모두 동일한 영어 이름으로 통일 — 안 그러면 영어 series 페이지에서 갈라짐)
- ❌ `index.en.md`로 저장 → ✅ **`index_en.md`** (언더스코어)
- ❌ 이미지 파일명을 영어로 바꿈 → ✅ 원본 경로 그대로 (이미지 공유)
- ❌ Mermaid 노드에 `<br/>` 추가 → ✅ 줄바꿈 필요 시 노드 분리/단순화
- ❌ 리스트 항목 끝에 마침표 추가 → ✅ 이 블로그 컨벤션상 리스트 항목 끝 마침표 없음
- ❌ `blog.html` 글에서 `index_en.md` 만 만듦 → ✅ `blog_en.html` 까지 만든다
- ❌ HTML 파일을 통째로 다시 씀 → ✅ `html-lines.mjs` 로 한글 줄만 바꾼다
