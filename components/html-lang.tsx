'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { getLangFromPathname } from '@/lib/i18n/lang';

/** 한국어와 영어 화면을 오갈 때 <html lang> 을 맞춘다. 루트 레이아웃은 다시 그려지지 않는다.
 *  처음 받는 HTML 의 값은 scripts/set-html-lang.ts 가 빌드 때 정한다. */
export function HtmlLang() {
  const lang = getLangFromPathname(usePathname());
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return null;
}
