export const ZOOM_DEBOUNCE_TIME = 150;
/** How often a running gesture reports its zoom and starts a new render. */
export const GESTURE_THROTTLE_TIME = 150;
/** A gesture ends after this long without a wheel or pinch step. */
export const GESTURE_SETTLE_TIME = 150;
/** A tick this close to the gesture's end ends it instead. */
export const TICK_END_SLACK = 20;
/** 100 px of wheel delta zoom by 10%, as one notch of a mouse wheel in Chrome does. */
export const WHEEL_ZOOM_PER_PX = Math.log(1.1) / 100;
/** Firefox reports a mouse wheel notch as 3 lines; make that one 100 px notch too. */
export const WHEEL_LINE_PX = 100 / 3;
export const WHEEL_PAGE_PX = 800;
/**
 * Browsers send a trackpad pinch as wheel events with `ctrlKey` set. Firefox
 * makes deltaY -100 * ln(scale step) (widget/InputData.cpp), so
 * e^(-deltaY / 100) follows the fingers. The pdf.js viewer zooms a pinch by
 * the same factor.
 */
export const PINCH_ZOOM_PER_PX = 1 / 100;
/**
 * A pinch step is a few px (25 px would already be a 28% step), while a mouse
 * notch is about 50 px or more, outside macOS. Without a held Ctrl key, a
 * Ctrl+wheel this small counts as a pinch. A macOS or smooth-scrolling mouse
 * also sends small deltas, but with Ctrl held down, which rules the pinch
 * out. Only if that Ctrl was pressed while another window had focus does
 * such a mouse zoom at pinch speed.
 */
export const PINCH_MAX_DELTA_PX = 25;

/**
 * Client coordinates of the content point under the cursor or pinch midpoint
 * before a step (`from`), and where that point has to be after it (`to`).
 * They differ when the pinching fingers also move.
 */
export interface ZoomAnchor {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

/**
 * - `step`: the zoom changed; show it right away.
 * - `tick`: the gesture is still going; re-render and report the zoom.
 * - `end`: the gesture is over; apply the exact zoom and report it.
 */
export type ZoomGestureEvent =
  | { type: 'step'; anchor: ZoomAnchor }
  | { type: 'tick' }
  | { type: 'end' };

/**
 * pdf.js shows a gesture step as a CSS transform and re-renders this long
 * after the last step. The gesture's own tick and end re-render sooner, so
 * this only matters if they never come.
 */
export const GESTURE_DRAWING_DELAY = 4 * Math.max(GESTURE_THROTTLE_TIME, GESTURE_SETTLE_TIME);

/** A content point, as a fraction of the page element it is on. */
export interface PagePoint {
  page: HTMLElement;
  x: number;
  y: number;
}
