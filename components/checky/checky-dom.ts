import type { LayoutSnapshot, Rect } from "@/lib/checky/zones";

/**
 * 체키 배회 레이어가 화면을 '읽기만' 하는 DOM 측정 도우미.
 * 측정은 이동 결정·스크롤 끝·리사이즈·DOM 변화(디바운스) 때만 한다(매 프레임 측정 없음).
 */

/** 체키가 절대 가리면 안 되는 것: 버튼·입력·링크·탭·시트·토스트·모달, 그리고 data-checky-avoid */
export const AVOID_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "textarea",
  "select",
  "label",
  "summary",
  '[role="button"]',
  '[role="tab"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="slider"]',
  '[role="dialog"]',
  '[role="alertdialog"]',
  "[contenteditable]",
  "[data-sonner-toast]",
  "[data-checky-avoid]",
].join(",");

/** 이것이 보이면 배회를 멈춘다: 모달·바텀시트·운동 진행 중 화면(data-checky-still) */
export const HOLD_SELECTOR = '[data-checky-still], [role="dialog"], [role="alertdialog"], [aria-modal="true"], .ds-overlay';

/** 로딩·스켈레톤 */
export const LOADING_SELECTOR = '[aria-busy="true"], .animate-pulse';

export const CARD_SELECTOR = ".ds-card, [data-checky-card]";

function toRect(r: DOMRect): Rect {
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

function visibleInViewport(r: DOMRect, width: number, height: number): boolean {
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < height && r.left < width;
}

function isExcluded(el: Element, exclude: Element | null): boolean {
  return Boolean(exclude && exclude.contains(el));
}

export function collectRects(selector: string, exclude: Element | null): Rect[] {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const rects: Rect[] = [];
  document.querySelectorAll(selector).forEach((el) => {
    if (isExcluded(el, exclude)) return;
    const r = el.getBoundingClientRect();
    if (visibleInViewport(r, width, height)) rects.push(toRect(r));
  });
  return rects;
}

export function collectObstacles(exclude: Element | null): Rect[] {
  return collectRects(AVOID_SELECTOR, exclude);
}

export function anyVisible(selector: string, exclude: Element | null): boolean {
  const width = window.innerWidth;
  const height = window.innerHeight;
  for (const el of document.querySelectorAll(selector)) {
    if (isExcluded(el, exclude)) continue;
    if (visibleInViewport(el.getBoundingClientRect(), width, height)) return true;
  }
  return false;
}

/** 해당 높이(y)에 fixed/sticky 로 붙어 있는 막대(탭바·헤더)를 찾는다. */
function dockedRectAt(y: number, width: number, height: number, exclude: Element | null): DOMRect | null {
  let found: DOMRect | null = null;
  for (const x of [width * 0.15, width * 0.5, width * 0.85]) {
    const top = document.elementsFromPoint(x, y).find((el) => !isExcluded(el, exclude));
    let node: Element | null = top ?? null;
    while (node && node !== document.body && node !== document.documentElement) {
      const position = getComputedStyle(node).position;
      if (position === "fixed" || position === "sticky") {
        const r = node.getBoundingClientRect();
        // 화면을 통째로 덮는 오버레이는 막대가 아니다.
        if (r.height < height * 0.5) found = found && found.height >= r.height ? found : r;
        break;
      }
      node = node.parentElement;
    }
  }
  return found;
}

export interface SafeInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export function readSafeInsets(probe: HTMLElement | null): SafeInsets {
  if (!probe) return { top: 0, bottom: 0, left: 0, right: 0 };
  const style = getComputedStyle(probe);
  const n = (value: string) => Number.parseFloat(value) || 0;
  return { top: n(style.paddingTop), bottom: n(style.paddingBottom), left: n(style.paddingLeft), right: n(style.paddingRight) };
}

export function readLayout(probe: HTMLElement | null, exclude: Element | null): LayoutSnapshot {
  const width = document.documentElement.clientWidth || window.innerWidth;
  const height = window.innerHeight;
  const safe = readSafeInsets(probe);

  const bottomBar = dockedRectAt(height - safe.bottom - 2, width, height, exclude);
  const floorY = bottomBar && bottomBar.bottom >= height - safe.bottom - 4 ? bottomBar.top : height - safe.bottom;

  const explicitHeader = document.querySelector("[data-checky-header]");
  const headerRect = explicitHeader
    ? explicitHeader.getBoundingClientRect()
    : dockedRectAt(safe.top + 2, width, height, exclude);
  const header = headerRect && headerRect.top <= safe.top + 4 && headerRect.bottom > 0 ? toRect(headerRect) : null;

  return {
    width,
    height,
    safeTop: Math.max(safe.top, header ? header.y + header.h : 0),
    safeBottom: safe.bottom,
    safeLeft: safe.left,
    safeRight: safe.right,
    floorY,
    header,
    cards: collectRects(CARD_SELECTOR, exclude),
  };
}
