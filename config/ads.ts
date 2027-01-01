/**
 * 광고 자리. 여기에 적은 화면에만 광고가 나온다. 적지 않은 화면은 광고 스크립트도 부르지 않는다.
 *
 * 애드센스에는 사이트가 advenoh.pe.kr 하나로 등록되어 있어 그쪽 설정(자동 광고)은 하위 주소가 모두 함께 쓴다.
 * 이 블로그만 다르게 하려면 애드센스가 아니라 이 파일을 고친다.
 */
export interface AdUnit {
  /** 애드센스 광고 단위의 번호 (data-ad-slot) */
  slot: string;
}

interface Ads {
  client: string;
  /** 이 주소에서만 광고를 부른다. 개발 화면과 PR 미리보기에는 자리만 표시한다 */
  host: string;
  /** 글이 끝난 자리. 광고를 빼려면 null */
  article: AdUnit | null;
}

export const ADS: Ads = {
  client: 'ca-pub-8868959494983515',
  host: 'blog.advenoh.pe.kr',
  // 애드센스의 BlogArticleBottomAd
  article: { slot: '5560009326' },
};
