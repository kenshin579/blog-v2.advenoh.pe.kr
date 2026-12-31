'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Search, Rss, Menu, Sun, Moon } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { CommandK } from '@/components/command-k';
import { getLangFromPathname, localizeHref, type Lang } from '@/lib/i18n/lang';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { BrandMark } from '@/components/brand-mark';

const NAV = [
  { key: 'home', href: '/' },
  { key: 'posts', href: '/posts' },
  { key: 'series', href: '/series' },
  { key: 'slides', href: '/slides' },
  { key: 'quiz', href: '/quiz' },
  { key: 'tags', href: '/tags' },
] as const;

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bento-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bento-bg';

/** 끝 슬래시를 떼어 경로를 비교 가능한 형태로 맞춘다.
 *  next.config.js 의 trailingSlash: true 때문에 pathname 과 href 의
 *  끝 슬래시 유무가 어긋날 수 있다. */
function normalizePath(p: string): string {
  return p !== '/' && p.endsWith('/') ? p.slice(0, -1) : p;
}

/**
 * 현재 경로가 이 메뉴 항목에 속하는가.
 *
 * exact 는 홈 전용이다. 홈 주소는 다른 모든 경로의 접두사라서
 * (한국어 `/`, 영문 `/en`) 접두사 규칙을 그대로 적용하면 어느 페이지에서나
 * 홈이 활성으로 켜진다.
 */
function isActive(pathname: string, href: string, exact = false): boolean {
  const p = normalizePath(pathname);
  const h = normalizePath(href);
  if (exact) return p === h;
  return p === h || p.startsWith(h + '/');
}

export function SiteHeader() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const pathname = usePathname();
  const lang: Lang = getLangFromPathname(pathname);
  const t = getDictionary(lang);

  const koHref = pathname.replace(/^\/en(?=\/|$)/, '') || '/';
  const enHref = lang === 'en' ? pathname : (pathname === '/' ? '/en' : `/en${pathname}`);

  const toggleTheme = () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-50 w-full bg-bento-bg/95 backdrop-blur supports-[backdrop-filter]:bg-bento-bg/60">
        <div className="mx-auto flex max-w-canvas items-center justify-between gap-4 px-6 py-4 md:px-10">
          {/* Logo + wordmark */}
          <Link
            href={localizeHref('/', lang)}
            className={`flex items-center gap-3 no-underline text-bento-ink ${FOCUS_RING}`}
            aria-label="frank.blog 홈"
          >
            <BrandMark className="h-9 w-9 flex-none" />
            <span className="text-base font-bold tracking-tight">
              frank<span className="text-bento-accent">.</span>blog
            </span>
          </Link>

          {/* Desktop pill nav */}
          <nav
            aria-label="주요 메뉴"
            className="hidden gap-1 rounded-full bg-bento-ink/[0.06] p-1 dark:bg-white/10 lg:flex"
          >
            {NAV.map((n) => {
              const href = localizeHref(n.href, lang);
              const active = isActive(pathname, href, n.key === 'home');
              return (
                <Link
                  key={n.key}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={[
                    'rounded-full px-4 py-1.5 text-[13px] font-medium no-underline transition',
                    active
                      ? 'bg-bento-ink text-white dark:bg-white dark:text-bento-bg'
                      : 'text-bento-ink hover:bg-bento-ink/5 dark:text-white',
                    FOCUS_RING,
                  ].join(' ')}
                >
                  {t.nav[n.key]}
                </Link>
              );
            })}
          </nav>

          {/* Right cluster */}
          <div className="flex items-center gap-2">
            {/* Search trigger — desktop full button, mobile icon only */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="검색 열기"
              className={`hidden items-center gap-2.5 rounded-full bg-bento-ink/[0.06] px-3.5 py-2 text-[13px] text-bento-dim transition hover:bg-bento-ink/10 lg:flex dark:bg-white/10 dark:hover:bg-white/15 ${FOCUS_RING}`}
            >
              <Search aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Search</span>
              <kbd className="rounded border border-bento-ink/10 bg-bento-card px-1.5 py-0 font-mono text-[10px] font-semibold text-bento-ink dark:border-white/10">
                ⌘K
              </kbd>
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setSearchOpen(true)}
              aria-label="검색 열기"
              className="lg:hidden"
            >
              <Search aria-hidden="true" className="h-5 w-5" />
            </Button>

            {/* Language toggle (desktop) */}
            <div
              className="hidden items-center gap-1.5 px-1 text-[13px] lg:flex"
              aria-label="Language"
            >
              <Link
                href={enHref}
                prefetch={false}
                onClick={() => { try { localStorage.setItem('preferred-lang', 'en'); } catch {} }}
                aria-current={lang === 'en' ? 'true' : undefined}
                className={[
                  'no-underline transition hover:text-bento-ink dark:hover:text-white',
                  lang === 'en' ? 'font-bold text-bento-ink dark:text-white' : 'text-bento-dim',
                  FOCUS_RING,
                ].join(' ')}
              >
                EN
              </Link>
              <span aria-hidden className="text-bento-dim">│</span>
              <Link
                href={koHref}
                prefetch={false}
                onClick={() => { try { localStorage.setItem('preferred-lang', 'ko'); } catch {} }}
                aria-current={lang === 'ko' ? 'true' : undefined}
                className={[
                  'no-underline transition hover:text-bento-ink dark:hover:text-white',
                  lang === 'ko' ? 'font-bold text-bento-ink dark:text-white' : 'text-bento-dim',
                  FOCUS_RING,
                ].join(' ')}
              >
                KR
              </Link>
            </div>

            {/* Theme toggle */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="테마 변경"
              className="rounded-full bg-bento-ink/[0.06] text-bento-ink hover:bg-bento-ink/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
            >
              <Sun aria-hidden="true" className="h-4 w-4 dark:hidden" />
              <Moon aria-hidden="true" className="hidden h-4 w-4 dark:block" />
            </Button>

            {/* RSS — desktop pill, mobile icon */}
            <Link
              href="/rss.xml"
              aria-label="RSS 피드"
              className={`hidden rounded-full bg-bento-ink px-4 py-2 text-[13px] font-medium text-white no-underline lg:inline-block dark:bg-white dark:text-bento-bg ${FOCUS_RING}`}
            >
              RSS
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              asChild
              className="lg:hidden"
            >
              <Link href="/rss.xml" aria-label="RSS 피드">
                <Rss aria-hidden="true" className="h-5 w-5" />
              </Link>
            </Button>

            {/* Mobile hamburger */}
            <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="메뉴 열기"
                  className="lg:hidden"
                >
                  <Menu aria-hidden="true" className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-72 bg-bento-bg">
                <SheetHeader>
                  <SheetTitle className="text-left text-bento-ink">메뉴</SheetTitle>
                </SheetHeader>
                <nav aria-label="모바일 메뉴" className="mt-6 flex flex-col gap-1">
                  {NAV.map((n) => {
                    const href = localizeHref(n.href, lang);
                    const active = isActive(pathname, href, n.key === 'home');
                    return (
                      <Link
                        key={n.key}
                        href={href}
                        onClick={() => setMobileNavOpen(false)}
                        aria-current={active ? 'page' : undefined}
                        className={[
                          'rounded-card-sm px-4 py-3 text-base font-medium no-underline transition',
                          active
                            ? 'bg-bento-ink text-white dark:bg-white dark:text-bento-bg'
                            : 'text-bento-ink hover:bg-bento-ink/5 dark:text-white',
                          FOCUS_RING,
                        ].join(' ')}
                      >
                        {t.nav[n.key]}
                      </Link>
                    );
                  })}

                  {/* Language toggle (mobile) */}
                  <div
                    className="mt-4 flex items-center gap-1.5 border-t border-bento-ink/10 px-4 pt-4 text-sm dark:border-white/10"
                    aria-label="Language"
                  >
                    <Link
                      href={enHref}
                      prefetch={false}
                      onClick={() => {
                        try { localStorage.setItem('preferred-lang', 'en'); } catch {}
                        setMobileNavOpen(false);
                      }}
                      aria-current={lang === 'en' ? 'true' : undefined}
                      className={[
                        'no-underline',
                        lang === 'en' ? 'font-bold text-bento-ink dark:text-white' : 'text-bento-dim',
                        FOCUS_RING,
                      ].join(' ')}
                    >
                      EN
                    </Link>
                    <span aria-hidden className="text-bento-dim">│</span>
                    <Link
                      href={koHref}
                      prefetch={false}
                      onClick={() => {
                        try { localStorage.setItem('preferred-lang', 'ko'); } catch {}
                        setMobileNavOpen(false);
                      }}
                      aria-current={lang === 'ko' ? 'true' : undefined}
                      className={[
                        'no-underline',
                        lang === 'ko' ? 'font-bold text-bento-ink dark:text-white' : 'text-bento-dim',
                        FOCUS_RING,
                      ].join(' ')}
                    >
                      KR
                    </Link>
                  </div>
                </nav>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <CommandK open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
