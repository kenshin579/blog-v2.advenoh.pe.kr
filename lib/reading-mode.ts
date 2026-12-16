/**
 * 글 페이지의 "넓게 읽기" 상태.
 *
 * 목차를 접으면 본문 칸이 넓어진다(문단 900px, 표·코드·그림은 칸 끝까지).
 * 상태는 <html data-reading="wide"> 하나로 표현하고, 레이아웃은 CSS(globals.css 의
 * "넓게 읽기" 절)가 그 값만 보고 바꾼다. 정적 사이트라 HTML 은 늘 기본 폭으로 나가므로,
 * 저장된 값은 <head> 인라인 스크립트(READING_MODE_INIT_SCRIPT)가 첫 페인트 전에 단다.
 */

export type ReadingMode = 'normal' | 'wide';

export const READING_MODE_STORAGE_KEY = 'reading-mode';
const CHANGE_EVENT = 'reading-mode-change';

/** app/layout.tsx 의 <head> 에 그대로 들어간다. 첫 페인트 전에 실행돼 화면이 튀지 않는다 */
export const READING_MODE_INIT_SCRIPT = `(function(){try{if(localStorage.getItem(${JSON.stringify(
  READING_MODE_STORAGE_KEY,
)})==="wide")document.documentElement.setAttribute("data-reading","wide")}catch(e){}})()`;

export function getReadingMode(): ReadingMode {
  return document.documentElement.dataset.reading === 'wide' ? 'wide' : 'normal';
}

/** 서버 렌더와 하이드레이션 중에는 늘 기본 폭으로 본다 */
export function getServerReadingMode(): ReadingMode {
  return 'normal';
}

function applyReadingMode(mode: ReadingMode) {
  const root = document.documentElement;
  if (mode === 'wide') root.dataset.reading = 'wide';
  else delete root.dataset.reading;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function setReadingMode(mode: ReadingMode) {
  try {
    localStorage.setItem(READING_MODE_STORAGE_KEY, mode);
  } catch {
    // 저장소를 못 쓰면 이번 페이지에서만 바뀐다
  }
  applyReadingMode(mode);
}

/** useSyncExternalStore 용 구독. 다른 탭에서 바꾼 값도 따라간다 */
export function subscribeReadingMode(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== READING_MODE_STORAGE_KEY) return;
    applyReadingMode(event.newValue === 'wide' ? 'wide' : 'normal');
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}
