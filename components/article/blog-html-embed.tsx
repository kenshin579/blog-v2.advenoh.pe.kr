'use client';

import { useEffect, type RefObject } from 'react';
import { useTheme } from 'next-themes';

/**
 * 본문의 blog.html 임베드(.blog-html-embed)를 글 본문처럼 보이게 만든다.
 *
 * - 높이: iframe 을 내용 높이에 맞춰 늘려 iframe 안에서 따로 스크롤되지 않게 한다
 * - 테마: 블로그의 라이트/다크 값을 iframe 의 <html data-theme> 로 넘긴다
 * - 글꼴: 블로그가 쓰는 @font-face 를 iframe 에 복사한다 (같은 주소라 다시 받지 않는다)
 * - 목차: 부모 문서의 앵커 제목을 iframe 안 실제 제목 높이로 옮긴다
 * - 링크: iframe 안의 #링크는 부모 페이지를 스크롤하고, 그 밖의 링크는 부모 창에서 연다
 *
 * blog.html 은 같은 오리진(/{글폴더}/blog/)에서 서빙되므로 contentDocument 에 바로 접근한다.
 */
export function useBlogHtmlEmbeds(containerRef: RefObject<HTMLDivElement | null>, html: string) {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const embeds = Array.from(container.querySelectorAll<HTMLElement>('.blog-html-embed'));
    if (embeds.length === 0) return;

    const cleanups: Array<() => void> = [];

    for (const embed of embeds) {
      const iframe = embed.querySelector<HTMLIFrameElement>('iframe.blog-html-embed__frame');
      if (!iframe) continue;

      let detach: (() => void) | null = null;
      const onLoad = () => {
        detach?.();
        detach = attach(embed, iframe, resolvedTheme);
      };

      iframe.addEventListener('load', onLoad);
      // 훅이 붙기 전에 이미 로드가 끝났을 수 있다
      const doc = iframe.contentDocument;
      if (doc && doc.readyState === 'complete' && doc.location.href !== 'about:blank') onLoad();

      cleanups.push(() => {
        iframe.removeEventListener('load', onLoad);
        detach?.();
      });
    }

    return () => cleanups.forEach((fn) => fn());
  }, [containerRef, html, resolvedTheme]);
}

function attach(embed: HTMLElement, iframe: HTMLIFrameElement, theme: string | undefined): () => void {
  const win = iframe.contentWindow;
  const doc = iframe.contentDocument;
  if (!win || !doc || !doc.documentElement) return () => {};
  const root = doc.documentElement;

  if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme);
  copyFonts(doc);

  const anchors = Array.from(
    embed.querySelectorAll<HTMLElement>('.blog-html-embed__anchors > [id]')
  );

  const sync = () => {
    // html 요소의 박스 높이가 곧 내용 높이다 (blog.html 쪽에서 html/body 에 height:100% 를 주지 않는다는 전제)
    const height = Math.ceil(root.getBoundingClientRect().height);
    if (height > 0 && iframe.style.height !== `${height}px`) {
      iframe.style.height = `${height}px`;
      root.style.overflow = 'hidden';
    }
    for (const anchor of anchors) {
      const target = doc.getElementById(anchor.id);
      if (!target) continue;
      const top = iframe.offsetTop + target.getBoundingClientRect().top;
      anchor.style.top = `${Math.round(top)}px`;
    }
  };

  const ro = new ResizeObserver(sync);
  ro.observe(root);
  if (doc.body) ro.observe(doc.body);
  sync();
  // 웹폰트가 늦게 적용되면서 줄바꿈이 바뀌는 경우
  doc.fonts?.ready.then(sync).catch(() => {});

  const onClick = (event: MouseEvent) => {
    const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!link) return;
    const href = link.getAttribute('href') ?? '';
    if (href.startsWith('#')) {
      const target = href.length > 1 ? doc.getElementById(decodeURIComponent(href.slice(1))) : null;
      if (!target) return;
      event.preventDefault();
      const top = iframe.getBoundingClientRect().top + target.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({ top, behavior: 'smooth' });
      history.replaceState(null, '', href);
      return;
    }
    // iframe 안에서 다른 페이지가 열리지 않게 한다. 새 탭 지정(target)은 그대로 둔다
    if (!link.target) link.target = '_top';
  };
  doc.addEventListener('click', onClick);

  return () => {
    ro.disconnect();
    doc.removeEventListener('click', onClick);
  };
}

const FONT_STYLE_ID = 'blog-html-parent-fonts';

/** 블로그의 @font-face 와 글꼴 변수를 iframe 에 넘긴다. blog.html 은 var(--font-sans, 대체글꼴) 로 받는다 */
function copyFonts(doc: Document) {
  if (doc.getElementById(FONT_STYLE_ID)) return;

  const rules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let cssRules: CSSRuleList;
    try {
      cssRules = sheet.cssRules;
    } catch {
      continue; // 다른 오리진 스타일시트는 읽을 수 없다
    }
    // next/font 는 글꼴 주소를 CSS 파일 기준 상대 경로(../media/...)로 쓴다.
    // 그대로 옮기면 iframe 문서(/{글폴더}/blog/) 기준으로 풀려 404 가 나므로 절대 주소로 바꾼다.
    const base = sheet.href ?? document.baseURI;
    for (const rule of Array.from(cssRules)) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      rules.push(
        rule.cssText.replace(/url\((['"]?)([^'")]+)\1\)/g, (match, _q, url: string) => {
          if (url.startsWith('data:')) return match;
          try {
            return `url("${new URL(url, base).href}")`;
          } catch {
            return match;
          }
        })
      );
    }
  }

  const bodyStyle = getComputedStyle(document.body);
  const vars = [
    `--font-sans:${bodyStyle.fontFamily}`,
    `--font-serif:${bodyStyle.getPropertyValue('--font-serif').trim()}`,
    `--font-mono:${bodyStyle.getPropertyValue('--font-mono').trim()}`,
  ].filter((v) => !v.endsWith(':'));

  const style = doc.createElement('style');
  style.id = FONT_STYLE_ID;
  style.textContent = `${rules.join('\n')}\n:root{${vars.join(';')}}`;
  // blog.html 자체 스타일보다 앞에 둬서, blog.html 이 변수를 직접 정하면 그쪽이 이기게 한다
  doc.head.insertBefore(style, doc.head.firstChild);
}
