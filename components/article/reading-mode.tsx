'use client';

import { useSyncExternalStore } from 'react';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import { getDictionary } from '@/lib/i18n/dictionaries';
import type { Lang } from '@/lib/i18n/lang';
import {
  getReadingMode,
  getServerReadingMode,
  setReadingMode,
  subscribeReadingMode,
  type ReadingMode,
} from '@/lib/reading-mode';

export function useReadingMode(): ReadingMode {
  return useSyncExternalStore(subscribeReadingMode, getReadingMode, getServerReadingMode);
}

// sticky 헤더 아래 첫 줄. 이 줄이 걸친 본문 요소를 기준으로 읽던 자리를 잡는다
const READ_LINE = 96;

type Anchor = { el: HTMLElement; ratio: number; top: number };

function captureAnchor(): Anchor | null {
  const items = document.querySelectorAll<HTMLElement>('.article-layout__body .prose > *');
  for (const el of Array.from(items)) {
    const rect = el.getBoundingClientRect();
    if (rect.bottom <= READ_LINE) continue;
    const ratio = rect.top < READ_LINE && rect.height > 0 ? (READ_LINE - rect.top) / rect.height : 0;
    return { el, ratio, top: rect.top };
  }
  return null;
}

function restoreAnchor({ el, ratio, top }: Anchor) {
  if (!el.isConnected) return;
  const rect = el.getBoundingClientRect();
  // 기준 줄이 요소 안에 있었으면 같은 비율 지점을, 아니면 요소 윗변을 같은 화면 높이에 둔다
  const delta = ratio > 0 ? rect.top + ratio * rect.height - READ_LINE : rect.top - top;
  if (Math.abs(delta) >= 1) window.scrollBy({ top: delta, behavior: 'instant' });
}

/**
 * 넓게 읽기를 켜고 끈다. 폭이 바뀌면 문단 줄바꿈이 달라져 글 높이가 바뀌므로,
 * 읽던 자리가 화면 같은 높이에 남도록 스크롤을 맞춘다.
 * blog.html iframe 은 안쪽 ResizeObserver 가 높이를 늦게 고치므로 몇 번 더 맞춘다.
 */
export function changeReadingMode(mode: ReadingMode) {
  const anchor = captureAnchor();
  setReadingMode(mode);
  if (!anchor) return;
  restoreAnchor(anchor);
  requestAnimationFrame(() => restoreAnchor(anchor));
  window.setTimeout(() => restoreAnchor(anchor), 150);
  window.setTimeout(() => restoreAnchor(anchor), 400);
}

/** 목차 카드 머리의 접기 버튼. 목차가 보일 때만 나오므로 늘 "넓게 읽기"로 바꾼다 */
export function ReadingModeToggle({ lang }: { lang: Lang }) {
  const label = getDictionary(lang).article.wideOn;
  return (
    <button
      type="button"
      onClick={() => changeReadingMode('wide')}
      aria-label={label}
      title={label}
      className="-my-2 -mr-2 inline-flex h-8 w-8 items-center justify-center rounded-full text-bento-dim transition hover:bg-bento-ink/5 hover:text-bento-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bento-accent dark:hover:bg-white/10"
    >
      <PanelRightClose className="h-4 w-4" aria-hidden />
    </button>
  );
}

/** 목차를 접었을 때 화면 오른쪽 가장자리에 붙는 탭. 누르면 목차를 다시 편다 (globals.css 가 넓게 읽기에서만 보인다) */
export function ReadingModeEdgeTab({ lang }: { lang: Lang }) {
  const t = getDictionary(lang).article;
  return (
    <button
      type="button"
      onClick={() => changeReadingMode('normal')}
      aria-label={t.wideOff}
      title={t.wideOff}
      className="reading-edge-tab fixed right-0 top-1/2 z-40 -translate-y-1/2 flex-col items-center gap-2 rounded-l-xl bg-bento-ink px-2 py-3 text-bento-bg shadow-lg transition hover:pr-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bento-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bento-bg"
    >
      <PanelRightOpen className="h-4 w-4" aria-hidden />
      <span className="text-xs font-semibold [writing-mode:vertical-rl]">{t.toc}</span>
    </button>
  );
}
