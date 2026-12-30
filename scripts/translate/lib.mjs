// 영어 번역 스크립트가 같이 쓰는 규칙. 새벽 자동화가 npm ci 전에도 부르므로 외부 패키지를 쓰지 않는다.

/** 번역하지 않는 카테고리. 주간 뉴스와 예전 격주 뉴스는 한국어 기사 링크 모음이라 뺀다 */
export const EXCLUDED_CATEGORIES = ['biweekly', 'weekly'];

/** 한국어 원본 → 영문 파일 */
export const PAIRS = { 'index.md': 'index_en.md', 'blog.html': 'blog_en.html', 'slides.html': 'slides_en.html' };

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/;
export const hasHangul = (s) => HANGUL.test(s);

/** 한글이 없어도 영문판에서 바뀌는 것. extract/apply 와 검사가 같은 규칙을 쓴다 */
export const localize = (line) => line.replace(/\blang=(["'])ko(?:-KR)?\1/g, 'lang=$1en$1').replace(/\bko-KR\b/g, 'en-US');

/**
 * 번역할 줄 번호(1부터). <style> 안 주석의 한글은 독자에게 보이지 않으므로 그대로 둔다.
 * 주석은 여러 줄일 수 있어 파일 전체에서 줄 수를 지키며 지운 뒤 찾는다.
 */
export function linesToTranslate(html) {
  const visible = html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, (css) => css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, '')));
  return new Set(visible.split('\n').flatMap((l, i) => (hasHangul(l) ? [i + 1] : [])));
}

export function die(message, code = 2) {
  console.error(message);
  process.exit(code);
}
