/**
 * 글 폴더의 blog.html(en: blog_en.html)을 본문에 끼워 넣는 기능의 공용 규칙.
 *
 * 본문에 `<!-- blog html -->` 마커를 자기 줄에 단독으로 두면, 그 자리에 blog.html 이
 * iframe 으로 들어간다. iframe 높이는 클라이언트 훅(components/article/blog-html-embed.tsx)이
 * 내용에 맞춰 늘려서 글 본문처럼 한 번에 스크롤된다.
 *
 * 이 파일은 빌드 스크립트(tsx 단독 프로세스)에서도 상대 경로로 import 한다.
 * 그래서 @/ 별칭이나 Node 전용 모듈을 쓰지 않는다.
 */

export type BlogHtmlLang = 'ko' | 'en';

/** 본문 마커. 코드펜스 안 예시와 구분하는 방법은 markdown.ts 의 replaceSlidesMarker 주석 참고 */
export const BLOG_HTML_MARKER_RE = /<!--\s*blog[\s_-]?html\s*-->/;
const BLOG_HTML_MARKER_RE_GLOBAL = /<!--\s*blog[\s_-]?html\s*-->/g;

/** 언어별 원본 파일 이름 */
export function blogHtmlFileName(lang: BlogHtmlLang): string {
  return lang === 'en' ? 'blog_en.html' : 'blog.html';
}

/**
 * 배포 주소. slides 와 같은 규칙으로 카테고리를 떼고 글 폴더만 쓴다.
 * ko: /{글폴더}/blog/ , en: /en/{글폴더}/blog/
 */
export function blogHtmlUrl(slug: string, lang: BlogHtmlLang): string {
  const articleDir = slug.split('/').pop() ?? slug;
  return lang === 'en' ? `/en/${articleDir}/blog/` : `/${articleDir}/blog/`;
}

export interface BlogHtmlHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, '&');
}

/** <body> 안쪽만 돌려준다. body 가 없으면 전체를 그대로 쓴다 */
function bodyOf(html: string): string {
  const m = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  return m ? m[1] : html;
}

/** 스크립트·스타일·주석을 뺀 body 마크업 */
function visibleMarkup(html: string): string {
  return bodyOf(html)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '');
}

/**
 * id 가 붙은 h2/h3 를 목차 항목으로 뽑는다.
 * id 없는 제목은 목차에 오르지 않는다 — 넣을지 말지를 blog.html 작성자가 정한다.
 */
export function extractBlogHtmlHeadings(html: string): BlogHtmlHeading[] {
  const re = /<h([23])\b([^>]*)>([\s\S]*?)<\/h\1>/gi;
  const headings: BlogHtmlHeading[] = [];
  const markup = visibleMarkup(html);
  let m: RegExpExecArray | null;
  while ((m = re.exec(markup)) !== null) {
    const idMatch = m[2].match(/\bid\s*=\s*["']([^"']+)["']/);
    if (!idMatch) continue;
    const text = decodeEntities(m[3].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    headings.push({ id: idMatch[1], text, level: m[1] === '2' ? 2 : 3 });
  }
  return headings;
}

/** 검색 색인·읽기 시간 계산용 평문. JS 가 그리는 내용은 들어가지 않는다 */
export function blogHtmlToText(html: string): string {
  return decodeEntities(
    visibleMarkup(html)
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section)[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 렌더링된 본문 HTML 의 마커를 임베드 블록으로 바꾼다. 마커가 없으면 그대로 돌려준다.
 *
 * 목차용 제목은 부모 문서에 "앵커 제목"으로 복제해 둔다. extractTOC() 정규식이
 * `<hN id="...">텍스트</hN>` 꼴만 읽으므로 속성은 id 하나만 둔다. 앵커는 화면에 보이지
 * 않고, 클라이언트 훅이 iframe 안 실제 제목 위치로 옮겨서 목차 클릭·현재 위치 표시가
 * 그대로 동작하게 한다.
 */
export function replaceBlogHtmlMarker(
  html: string,
  options: {
    blogHtml: string | undefined;
    slug: string;
    lang: BlogHtmlLang;
    title: string;
    frameLabel: string;
    openLabel: string;
  }
): string {
  if (!BLOG_HTML_MARKER_RE.test(html)) return html;
  // 파일이 없으면 마커만 지운다 (빌드 경고는 generate-content-manifest 가 낸다)
  if (!options.blogHtml) return html.replace(BLOG_HTML_MARKER_RE_GLOBAL, '');

  const src = blogHtmlUrl(options.slug, options.lang);
  const headings = extractBlogHtmlHeadings(options.blogHtml);
  const anchors = headings
    .map((h) => `<h${h.level} id="${escapeHtml(h.id)}">${escapeHtml(h.text)}</h${h.level}>`)
    .join('\n');

  const embed = [
    '<div class="blog-html-embed">',
    anchors ? `<div class="blog-html-embed__anchors" aria-hidden="true">\n${anchors}\n</div>` : '',
    `<iframe class="blog-html-embed__frame" src="${src}" allow="clipboard-write" title="${escapeHtml(options.title)} ${escapeHtml(options.frameLabel)}"></iframe>`,
    `<a class="blog-html-embed__open" href="${src}" target="_blank" rel="noopener">${escapeHtml(options.openLabel)}</a>`,
    '</div>',
  ]
    .filter(Boolean)
    .join('\n');

  // 마커는 한 번만 의미가 있다. 두 번째부터는 지운다 (같은 문서가 두 번 박히고 id 가 겹치는 것을 막는다)
  let used = false;
  return html.replace(BLOG_HTML_MARKER_RE_GLOBAL, () => {
    if (used) return '';
    used = true;
    return embed;
  });
}
