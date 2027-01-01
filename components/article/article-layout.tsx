import { AdSlot } from '@/components/ad-slot';
import { ADS } from '@/config/ads';
import type { TOCItem } from '@/lib/markdown';
import type { Lang } from '@/lib/i18n/lang';
import { ArticleBody } from './article-body';
import { TableOfContents } from './table-of-contents';
import { ReadingProgress, ReadingProgressBar } from './reading-progress';
import { ReadingModeEdgeTab, ReadingModeToggle } from './reading-mode';

interface ArticleLayoutProps {
  html: string;
  toc: TOCItem[];
  lang: Lang;
}

/**
 * 글 본문과 목차 레이아웃 (한국어·영문 글 페이지 공용).
 *
 * - xl(1280px) 이상: 본문 칸 920px 안의 본문 720px + 오른쪽 sticky 목차 240px
 * - xl 미만: 목차는 본문 위에서 접히고, 본문 720px 은 가운데에 선다
 * - 넓게 읽기(<html data-reading="wide">, xl 이상): 목차를 접고 본문이 칸 끝(1200px)까지 넓어진다.
 *   폭 규칙은 globals.css 의 "넓게 읽기" 절에 있다. 목차가 없는 글에는 적용하지 않는다
 */
export function ArticleLayout({ html, toc, lang }: ArticleLayoutProps) {
  const hasToc = toc.length > 0;

  return (
    <section
      className={`article-layout mx-auto mt-12 max-w-canvas px-6 md:px-10${hasToc ? ' article-layout--toc' : ''}`}
    >
      {hasToc && (
        <div className="mx-auto mb-6 max-w-prose xl:hidden">
          <TableOfContents items={toc} collapsible />
        </div>
      )}

      <div className="article-layout__grid xl:grid xl:grid-cols-[1fr_240px] xl:gap-10">
        <article className="article-layout__body prose-bento mx-auto max-w-prose xl:mx-0">
          <ArticleBody html={html} lang={lang} />
          {ADS.article && <AdSlot unit={ADS.article} lang={lang} className="mt-12 max-w-prose" />}
        </article>

        {hasToc && (
          <aside className="article-layout__aside hidden xl:block">
            <div className="sticky top-24 flex max-h-[calc(100vh-6rem)] flex-col gap-4 overflow-y-auto">
              <TableOfContents items={toc} headerAction={<ReadingModeToggle lang={lang} />} />
              <ReadingProgress />
            </div>
          </aside>
        )}
      </div>

      {hasToc && (
        <>
          <ReadingModeEdgeTab lang={lang} />
          <ReadingProgressBar />
        </>
      )}
    </section>
  );
}
