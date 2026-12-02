import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';

const ZOOM_DEBOUNCE_TIME = 150;
/** How often a running gesture re-renders the pages and reports its zoom. */
export const GESTURE_THROTTLE_TIME = 150;
/** A gesture ends after this long without a wheel or pinch step. */
export const GESTURE_SETTLE_TIME = 150;
const TICK_END_SLACK = 20;
/** 100 px of wheel delta zoom by 10%, as one notch of a mouse wheel in Chrome does. */
const WHEEL_ZOOM_PER_PX = Math.log(1.1) / 100;
/** Firefox reports a mouse wheel notch as 3 lines; make that one 100 px notch too. */
const WHEEL_LINE_PX = 100 / 3;
const WHEEL_PAGE_PX = 800;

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

@Injectable()
export class ZoomService implements OnDestroy {
  private zoomMutex = false;
  private _zoom = 1;
  maxZoom = 0;
  minZoom = 0;

  private lastDistance = 0;
  private lastMidpoint = { x: 0, y: 0 };
  private isPinching = false;
  private ratioX = 0;
  private ratioY = 0;

  private gestureActive = false;
  private lastStepAt = 0;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  private tickTimer: ReturnType<typeof setTimeout> | null = null;

  private triggerUpdateSizeInternal$ = new BehaviorSubject<void>(undefined);

  // Debounce to prevent rapid-fire updates during continuous zoom
  triggerUpdateSize$ = this.triggerUpdateSizeInternal$.pipe(
    debounceTime(ZOOM_DEBOUNCE_TIME), // Wait after last zoom before updating
  );

  /** Wheel and pinch zoom. They don't go through triggerUpdateSize$. */
  readonly gesture$ = new Subject<ZoomGestureEvent>();

  set zoom(value: number) {
    this._zoom = value;
    this.triggerUpdateSizeInternal$.next();
  }

  get zoom(): number {
    return this._zoom;
  }

  get isGesturing(): boolean {
    return this.gestureActive;
  }

  private wheelHandler: ((e: WheelEvent) => void) | null = null;

  initSettings(
    container: HTMLElement,
    isWheelZoom: boolean,
    isWheelCtrlZoom: boolean,
  ): void {
    this.removeListeners(container);

    this.wheelHandler = (e: WheelEvent) => {
      if (isWheelZoom && ((isWheelCtrlZoom && e.ctrlKey) || !isWheelCtrlZoom)) {
        e.preventDefault();
        this.zoomAtCursor(e);
      }
    };

    container.addEventListener('wheel', this.wheelHandler, { passive: false });
    container.addEventListener('touchstart', this.onTouchStart, {
      passive: false,
    });
    container.addEventListener('touchmove', this.onTouchMove, {
      passive: false,
    });
    container.addEventListener('touchend', this.onTouchEnd);
  }

  limitZoom(): void {
    const limited = this.clampZoom(this.zoom);

    if (limited !== this.zoom) {
      this.zoom = limited;
    }
  }

  private clampZoom(value: number): number {
    if (this.maxZoom > 0 && value > this.maxZoom) {
      return this.maxZoom;
    }

    if (this.minZoom > 0 && value < this.minZoom) {
      return this.minZoom;
    }

    return value;
  }

  private zoomAtCursor(event: WheelEvent): void {
    const unit =
      event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? WHEEL_LINE_PX
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? WHEEL_PAGE_PX
          : 1;
    const factor = Math.exp(-event.deltaY * unit * WHEEL_ZOOM_PER_PX);

    this.zoomBy(factor, {
      fromX: event.clientX,
      fromY: event.clientY,
      toX: event.clientX,
      toY: event.clientY,
    });
  }

  private zoomBy(factor: number, anchor: ZoomAnchor): void {
    const zoom = this.clampZoom(this._zoom * factor);
    const moved = anchor.fromX !== anchor.toX || anchor.fromY !== anchor.toY;

    if (zoom === this._zoom && !moved) {
      return;
    }

    this._zoom = zoom;
    this.gestureActive = true;
    this.lastStepAt = Date.now();
    this.gesture$.next({ type: 'step', anchor });

    if (this.settleTimer !== null) {
      clearTimeout(this.settleTimer);
    }
    this.settleTimer = setTimeout(() => this.endGesture(), GESTURE_SETTLE_TIME);

    if (this.tickTimer === null) {
      this.tickTimer = setTimeout(() => this.tick(), GESTURE_THROTTLE_TIME);
    }
  }

  private tick(): void {
    this.tickTimer = null;

    // When the end is due about now anyway, a tick would only render and
    // report the same zoom twice. Timers may fire a millisecond early or
    // late, hence the slack.
    if (Date.now() - this.lastStepAt >= GESTURE_SETTLE_TIME - TICK_END_SLACK) {
      this.endGesture();
      return;
    }

    this.gesture$.next({ type: 'tick' });
  }

  private endGesture(): void {
    this.clearGestureTimers();

    if (!this.gestureActive) {
      return;
    }

    this.gestureActive = false;
    this.gesture$.next({ type: 'end' });
  }

  private clearGestureTimers(): void {
    if (this.settleTimer !== null) {
      clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }

    if (this.tickTimer !== null) {
      clearTimeout(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private onTouchStart = (event: TouchEvent): void => {
    if (event.touches.length === 2) {
      event.preventDefault(); // prevent default zoom behavior

      this.isPinching = true;
      this.lastDistance = this.getDistance(event.touches[0], event.touches[1]);
      this.lastMidpoint = this.getMidpoint(event.touches[0], event.touches[1]);
    }
  };

  private onTouchMove = (event: TouchEvent): void => {
    if (this.isPinching && event.touches.length === 2) {
      event.preventDefault(); // prevent scroll or native zoom

      const currentDistance = this.getDistance(
        event.touches[0],
        event.touches[1],
      );
      const midpoint = this.getMidpoint(event.touches[0], event.touches[1]);

      if (this.lastDistance !== 0) {
        this.zoomBy(currentDistance / this.lastDistance, {
          fromX: this.lastMidpoint.x,
          fromY: this.lastMidpoint.y,
          toX: midpoint.x,
          toY: midpoint.y,
        });
      }

      this.lastDistance = currentDistance;
      this.lastMidpoint = midpoint;
    }
  };

  private onTouchEnd = (event: TouchEvent): void => {
    if (event.touches.length < 2) {
      event.preventDefault(); // prevent scroll or native zoom

      if (this.isPinching) {
        this.endGesture();
      }

      this.isPinching = false;
      this.lastDistance = 0;
    }
  };

  private getDistance(touch1: Touch, touch2: Touch): number {
    const dx = touch2.clientX - touch1.clientX;
    const dy = touch2.clientY - touch1.clientY;

    return Math.hypot(dx, dy);
  }

  private getMidpoint(touch1: Touch, touch2: Touch): { x: number; y: number } {
    return {
      x: (touch1.clientX + touch2.clientX) / 2,
      y: (touch1.clientY + touch2.clientY) / 2,
    };
  }

  saveScrollPosition(container: HTMLElement): void {
    if (this.zoomMutex) {
      return;
    }

    this.zoomMutex = true;

    const { scrollLeft, scrollTop, scrollWidth, scrollHeight } = container;
    const { width, height } = container.getBoundingClientRect();

    const centerX = scrollLeft + width / 2;
    const centerY = scrollTop + height / 2;

    this.ratioX = centerX / scrollWidth;
    this.ratioY = centerY / scrollHeight;
  }

  restoreScrollPosition(container: HTMLElement): void {
    requestAnimationFrame(() => {
      const { width, height } = container.getBoundingClientRect();

      const centerX = this.ratioX * container.scrollWidth;
      const centerY = this.ratioY * container.scrollHeight;

      container.scrollLeft = centerX - width / 2;
      container.scrollTop = centerY - height / 2;

      this.zoomMutex = false;
    });
  }

  removeListeners(container: HTMLElement): void {
    if (!container) {
      return;
    }

    if (this.wheelHandler) {
      container.removeEventListener('wheel', this.wheelHandler);
      this.wheelHandler = null;
    }

    container.removeEventListener('touchstart', this.onTouchStart);
    container.removeEventListener('touchmove', this.onTouchMove);
    container.removeEventListener('touchend', this.onTouchEnd);
  }

  ngOnDestroy(): void {
    this.clearGestureTimers();
    this.gesture$.complete();
    this.triggerUpdateSizeInternal$.complete();
  }
}
