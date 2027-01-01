import fs from 'fs';
import path from 'path';

/**
 * 영문 페이지(out/en/)의 <html lang> 을 en 으로 바꾼다. next build 뒤에 돈다.
 *
 * 루트 레이아웃은 하나뿐이고 주소를 알 수 없어 lang="ko" 로 고정되어 있다.
 * 사이트 안에서 언어를 옮길 때는 components/html-lang.tsx 가 맞춘다.
 */
const EN_DIR = path.join(process.cwd(), 'out', 'en');

const HTML_TAG = /<html\b[^>]*>/i;
const LANG_ATTR = /\slang=(?:"[^"]*"|'[^']*'|[^\s>]+)/i;

function setLangEn(tag: string): string {
  return LANG_ATTR.test(tag)
    ? tag.replace(LANG_ATTR, ' lang="en"')
    : tag.replace(/^<html/i, '<html lang="en"');
}

function main() {
  const files = fs.existsSync(EN_DIR)
    ? fs
        .readdirSync(EN_DIR, { recursive: true, encoding: 'utf-8' })
        .filter((file) => file.endsWith('.html'))
    : [];

  let changed = 0;
  const withoutTag: string[] = [];

  for (const file of files) {
    const filePath = path.join(EN_DIR, file);
    const html = fs.readFileSync(filePath, 'utf-8');
    const tag = html.match(HTML_TAG)?.[0];
    if (!tag) {
      withoutTag.push(file);
      continue;
    }

    const next = setLangEn(tag);
    if (next === tag) continue; // 슬라이드처럼 원본이 이미 en 인 파일
    fs.writeFileSync(filePath, html.replace(tag, () => next), 'utf-8');
    changed++;
  }

  if (withoutTag.length > 0) {
    console.error(`❌ <html> 태그가 없는 영문 HTML: ${withoutTag.join(', ')}`);
    process.exit(1);
  }
  // Next.js 의 출력 모양이나 폴더가 바뀌어 조용히 지나치는 것을 막는다
  if (changed === 0) {
    console.error(`❌ lang 을 바꿀 영문 HTML 을 찾지 못했습니다 (${EN_DIR}, HTML ${files.length}개)`);
    process.exit(1);
  }

  console.log(`✅ 영문 HTML ${files.length}개 중 ${changed}개의 lang 을 en 으로 바꿨습니다`);
}

main();
