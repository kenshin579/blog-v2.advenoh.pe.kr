// frank.blog 로고 마크: 소문자 f + 초록 점. 블로그 도메인의 점(.)을 마크로 쓴다.
// f 는 Pretendard ExtraBold 글리프를 경로로 바꾼 것이라 글꼴 로딩과 무관하게 같은 모양이다.
// 타일은 bento-ink, 글자는 bento-bg 라 밝은 테마에서는 검은 타일, 어두운 테마에서는 밝은 타일이 된다.
// app/icon.svg 와 같은 도형이다. 모양을 바꾸면 둘을 함께 고친다.
const F_PATH =
  'M719.1 837.9H25.4V1086H719.1ZM544.2 1516Q602.8 1516 648.9 1511.5Q695 1507 738.6 1496.5V1247.4Q670.9 1253.9 645.5 1253.9Q579.7 1253.9 545.2 1226.2Q510.8 1198.5 510.8 1138.6V0H173.8V1146.5Q173.8 1267.7 219.3 1350.3Q264.9 1432.9 347.7 1474.5Q430.5 1516 544.2 1516Z';

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      <rect width="100" height="100" rx="22" className="fill-bento-ink" />
      <path transform="translate(27.193 77.000) scale(0.03562 -0.03562)" d={F_PATH} className="fill-bento-bg" />
      <circle cx="64.30" cy="69.40" r="7.6" className="fill-bento-accent" />
    </svg>
  );
}
