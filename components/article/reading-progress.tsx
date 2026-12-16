'use client';

import { useEffect, useState } from 'react';

function useReadingProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const scrollTop = window.scrollY;
      const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = scrollHeight > 0 ? (scrollTop / scrollHeight) * 100 : 0;
      setProgress(Math.min(100, Math.max(0, pct)));
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return progress;
}

/** 목차 아래 카드 */
export function ReadingProgress() {
  const progress = useReadingProgress();

  return (
    <div className="rounded-card-lg bg-bento-card p-5 shadow-sm dark:bg-white/5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-bento-ink">Reading</span>
        <span className="text-base font-bold text-bento-ink">{Math.round(progress)}%</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-bento-ink/10 dark:bg-white/10">
        <div
          className="h-full rounded-full bg-bento-accent transition-[width] duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

/** 목차를 접었을 때 화면 맨 위에 붙는 얇은 막대 (globals.css 가 넓게 읽기에서만 보인다) */
export function ReadingProgressBar() {
  const progress = useReadingProgress();

  return (
    <div className="reading-progress-bar pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]" aria-hidden>
      <div className="h-full bg-bento-accent transition-[width] duration-150" style={{ width: `${progress}%` }} />
    </div>
  );
}
