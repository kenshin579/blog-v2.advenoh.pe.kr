# translate-article-en 사용법

한국어 블로그 글을 영어로 번역해 같은 폴더에 `index_en.md`를 만드는 스킬이다. 글에 `blog.html`이나 `slides.html`이 있으면 `blog_en.html`, `slides_en.html`도 만든다. 빌드할 때 번역하는 것이 아니라 Claude Code에서 실행한다.

## 실행 방법

블로그 저장소(`blog-v2.advenoh.pe.kr/`)에서 Claude Code 세션을 띄운 뒤 그 안에서 호출한다. `.claude/skills/`의 프로젝트 스킬이라 이 디렉토리에서 실행하면 자동 인식된다.

### 1) 슬래시로 호출
```
/translate-article-en go/go-type-conversion
```

### 2) 자연어로 호출
```
translate-article-en 스킬로 contents/go/jq-json-processor 글을 영어로 번역해줘
```

## 대상 지정 방법

| 지정 | 예시 | 동작 |
|------|------|------|
| 글 slug | `go/go-type-conversion` | 해당 글 1건 번역 |
| `index.md` 경로 | `contents/go/.../index.md` | 그 글 1건 번역 |
| 카테고리 폴더 | `contents/mac` | 폴더 내 글 일괄 번역 — **한 번에 최대 5개** |

- **폴더 지정 시**: `index_en.md`가 없는 글을 우선해 최대 5개만 번역하고, 남은 글 목록을 보고한다. 다시 실행하면 이어서 번역된다.
- 이미 `index_en.md`가 있으면 덮어쓰기 전에 확인한다.

## 동작 흐름

1. 글 폴더의 원문(`index.md`, `blog.html`, `slides.html`)을 읽는다
2. 규칙대로 번역해 영문 파일을 만든다. HTML은 한글이 있는 줄만 바꾼다
3. `node scripts/translate/check.mjs contents/{category}/{slug}`로 원문과 짝이 맞는지 검사한다
4. `npm run build`로 `/en/{slug}/`가 만들어지는지 확인한다

## 스크립트 (`scripts/translate/`)

| 파일 | 하는 일 |
|---|---|
| `find.mjs` | 영문 파일이 없는 글을 `origin/main`에서 찾고, 번역 PR 상태를 보고 다음에 할 일을 정한다. 주간·격주 뉴스는 뺀다 |
| `html-lines.mjs` | HTML에서 한글 줄을 뽑고(`extract`), 번역을 제자리에 넣는다(`apply`). 원문과 번역을 나란히 보여 준다(`pairs`) |
| `check.mjs` | 번역이 원문과 짝이 맞는지 검사한다. 그림 밖으로 넘친 글자는 Chrome으로 잰다 |

## 번역 규칙 요약

자세한 내용은 같은 폴더의 `SKILL.md` 참고.

- **번역**: 본문, `title`/`description`/`series`, 섹션 heading, Mermaid 노드 텍스트, **코드 안의 한글(주석·한글 문자열)**
- **보존**: 코드 로직·식별자·문법, `tags`/`date`/`update`/`seriesOrder`, 이미지/링크/URL, 문단·빈 줄·들여쓰기
- 코드 내 **기능적으로 의미 있는 한글값**(매칭 키, 테스트 기대 출력 등)은 보존

## 주의

- 출력 파일명은 언더스코어로 쓴다(`index_en.md`). `index.en.md` 아님.
- 검사는 구조만 본다. 뜻이 맞는지는 사람이 PR에서 확인한다.
