import { TestBed } from '@angular/core/testing';
import {
  GESTURE_SETTLE_TIME,
  GESTURE_THROTTLE_TIME,
  ZoomGestureEvent,
} from './zoom.model';
import { ZoomService } from './zoom.service';

describe(ZoomService.name, () => {
  let service: ZoomService;
  let container: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ZoomService],
    });
    service = TestBed.inject(ZoomService);

    container = document.createElement('div');
    container.style.width = '1000px';
    container.style.height = '1000px';
    container.style.overflow = 'scroll';
    container.innerHTML = '<div style="width: 2000px; height: 2000px;"></div>';
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('initSettings', () => {
    it('should add event listeners to the container', () => {
      const addEventListenerSpy = vi
        .spyOn(container, 'addEventListener')
        .mockReturnValue(undefined);

      service.initSettings(container, true, true);

      expect(addEventListenerSpy).toHaveBeenCalledWith(
        'wheel',
        expect.any(Function),
        { passive: false }
      );
      expect(addEventListenerSpy).toHaveBeenCalledWith(
        'touchstart',
        expect.any(Function),
        { passive: false }
      );
      expect(addEventListenerSpy).toHaveBeenCalledWith(
        'touchmove',
        expect.any(Function),
        { passive: false }
      );
      expect(addEventListenerSpy).toHaveBeenCalledWith(
        'touchend',
        expect.any(Function)
      );
    });
  });

  describe('zoomAtCursor', () => {
    function wheel(init: WheelEventInit): void {
      service['zoomAtCursor'](new WheelEvent('wheel', init));
    }

    it('should zoom by 10% per 100 px and back by the same amount', () => {
      wheel({ deltaY: -100 });
      expect(service.zoom).toBeCloseTo(1.1, 10);

      wheel({ deltaY: 100 });
      expect(service.zoom).toBeCloseTo(1, 10);
    });

    it('should zoom by less for small deltas without Ctrl', () => {
      wheel({ deltaY: -4.5 });

      expect(service.zoom).toBeGreaterThan(1);
      expect(service.zoom).toBeLessThan(1.01);
    });

    it('should treat 3 lines like 100 px', () => {
      wheel({ deltaY: -3, deltaMode: WheelEvent.DOM_DELTA_LINE });

      expect(service.zoom).toBeCloseTo(1.1, 10);
    });

    it('should stay within minZoom and maxZoom', () => {
      service.minZoom = 0.9;
      service.maxZoom = 1.2;

      wheel({ deltaY: -1000 });
      expect(service.zoom).toBe(1.2);

      wheel({ deltaY: 1000 });
      expect(service.zoom).toBe(0.9);
    });

    it('should not trigger the debounced re-layout', () => {
      vi.useFakeTimers();
      try {
        const relayouts = vi.fn();
        const sub = service.triggerUpdateSize$.subscribe(relayouts);
        vi.advanceTimersByTime(1000);
        relayouts.mockClear();

        wheel({ deltaY: -100 });
        vi.advanceTimersByTime(1000);

        expect(relayouts).not.toHaveBeenCalled();
        sub.unsubscribe();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('trackpad pinch', () => {
    afterEach(() => {
      service.removeListeners(container);
    });

    function ctrlWheel(init: WheelEventInit): void {
      container.dispatchEvent(
        new WheelEvent('wheel', { ctrlKey: true, cancelable: true, ...init })
      );
    }

    function key(type: 'keydown' | 'keyup', ctrlKey: boolean): void {
      window.dispatchEvent(
        new KeyboardEvent(type, { key: 'Control', ctrlKey })
      );
    }

    beforeEach(() => {
      service.initSettings(container, true, true);
    });

    it('should zoom a pinch step by e^(-deltaY / 100), and back', () => {
      ctrlWheel({ deltaY: -10 });
      expect(service.zoom).toBeCloseTo(Math.exp(0.1), 10);

      ctrlWheel({ deltaY: 10 });
      expect(service.zoom).toBeCloseTo(1, 10);
    });

    it('should follow fractional pinch deltas', () => {
      for (let i = 0; i < 10; i++) {
        ctrlWheel({ deltaY: -0.75 });
      }

      expect(service.zoom).toBeCloseTo(Math.exp(0.075), 10);
    });

    it('should zoom a pinch about 10 times as fast as the mouse wheel', () => {
      ctrlWheel({ deltaY: -4 });
      const pinch = Math.log(service.zoom);
      service.zoom = 1;

      key('keydown', true);
      ctrlWheel({ deltaY: -4 });

      expect(pinch / Math.log(service.zoom)).toBeCloseTo(1 / Math.log(1.1), 5);
    });

    it('should keep a mouse notch at 10% while Ctrl is held', () => {
      key('keydown', true);
      ctrlWheel({ deltaY: -100 });
      expect(service.zoom).toBeCloseTo(1.1, 10);

      ctrlWheel({ deltaY: 100 });
      expect(service.zoom).toBeCloseTo(1, 10);
    });

    it('should keep a mouse notch at 10% when Ctrl was pressed outside the page', () => {
      ctrlWheel({ deltaY: -100 });

      expect(service.zoom).toBeCloseTo(1.1, 10);
    });

    it('should treat small deltas as the mouse wheel while Ctrl is held', () => {
      key('keydown', true);
      ctrlWheel({ deltaY: -4 });

      expect(service.zoom).toBeCloseTo(Math.pow(1.1, 0.04), 10);
    });

    it('should treat small deltas as a pinch again after Ctrl is released', () => {
      key('keydown', true);
      key('keyup', false);
      ctrlWheel({ deltaY: -4 });

      expect(service.zoom).toBeCloseTo(Math.exp(0.04), 10);
    });

    it('should forget a held Ctrl when the window loses focus', () => {
      key('keydown', true);
      window.dispatchEvent(new Event('blur'));
      ctrlWheel({ deltaY: -4 });

      expect(service.zoom).toBeCloseTo(Math.exp(0.04), 10);
    });

    it('should not treat line or sideways deltas as a pinch', () => {
      ctrlWheel({ deltaY: -3, deltaMode: WheelEvent.DOM_DELTA_LINE });
      expect(service.zoom).toBeCloseTo(1.1, 10);

      service.zoom = 1;
      ctrlWheel({ deltaY: -4, deltaX: 1 });
      expect(service.zoom).toBeCloseTo(Math.pow(1.1, 0.04), 10);
    });

    it('should stay within minZoom and maxZoom', () => {
      service.minZoom = 0.9;
      service.maxZoom = 1.2;

      for (let i = 0; i < 20; i++) {
        ctrlWheel({ deltaY: -20 });
      }
      expect(service.zoom).toBe(1.2);

      for (let i = 0; i < 40; i++) {
        ctrlWheel({ deltaY: 20 });
      }
      expect(service.zoom).toBe(0.9);
    });

    it('should stop listening to keys once the listeners are removed', () => {
      const spy = vi.spyOn(window, 'removeEventListener');

      service.removeListeners(container);

      expect(spy).toHaveBeenCalledWith('keydown', expect.any(Function), true);
      expect(spy).toHaveBeenCalledWith('keyup', expect.any(Function), true);
      expect(spy).toHaveBeenCalledWith('blur', expect.any(Function));
      spy.mockRestore();
    });
  });

  describe('gesture$', () => {
    let events: ZoomGestureEvent[];

    beforeEach(() => {
      vi.useFakeTimers();
      events = [];
      service.gesture$.subscribe((e) => events.push(e));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    function wheel(deltaY: number): void {
      service['zoomAtCursor'](
        new WheelEvent('wheel', { deltaY, clientX: 30, clientY: 40 })
      );
    }

    it('should report each step at once, anchored at the cursor', () => {
      wheel(-100);

      expect(events).toEqual([
        {
          type: 'step',
          anchor: { fromX: 30, fromY: 40, toX: 30, toY: 40 },
        },
      ]);
      expect(service.isGesturing).toBe(true);
    });

    it('should end a single step without a tick', () => {
      wheel(-100);
      vi.advanceTimersByTime(GESTURE_SETTLE_TIME);

      expect(events.map((e) => e.type)).toEqual(['step', 'end']);
      expect(service.isGesturing).toBe(false);
    });

    it('should tick at most once per throttle interval, then end', () => {
      expect(GESTURE_THROTTLE_TIME).toBe(150);

      for (let t = 0; t < 400; t += 20) {
        wheel(-10);
        vi.advanceTimersByTime(20);
      }
      vi.advanceTimersByTime(GESTURE_SETTLE_TIME);

      // steps from 0 to 380 ms: ticks at 150, 310 (first step after 150) and 470
      const types = events.map((e) => e.type).filter((t) => t !== 'step');
      expect(types).toEqual(['tick', 'tick', 'tick', 'end']);
    });

    it('should not start a gesture at a zoom limit', () => {
      service.maxZoom = 1;

      wheel(-100);
      vi.advanceTimersByTime(1000);

      expect(events).toEqual([]);
    });

    it('should stop its timers when destroyed', () => {
      wheel(-100);
      service.ngOnDestroy();
      vi.advanceTimersByTime(1000);

      expect(events.map((e) => e.type)).toEqual(['step']);
    });
  });

  describe('saveScrollPosition', () => {
    it('should save the scroll position ratios', () => {
      container.scrollLeft = 500;
      container.scrollTop = 500;

      service.saveScrollPosition(container);

      expect(service['ratioX']).toBeCloseTo(0.5);
      expect(service['ratioY']).toBeCloseTo(0.5);
    });
  });

  describe('restoreScrollPosition', () => {
    it('should restore the scroll position', async () => {
      service['ratioX'] = 0.25;
      service['ratioY'] = 0.25;

      service.restoreScrollPosition(container);

      await new Promise((resolve) => requestAnimationFrame(resolve));

      expect(container.scrollLeft).toBeCloseTo(0);
      expect(container.scrollTop).toBeCloseTo(0);
    });
  });

  describe('removeListeners', () => {
    it('should remove event listeners from the container', () => {
      const removeEventListenerSpy = vi
        .spyOn(container, 'removeEventListener')
        .mockReturnValue(undefined);
      service['wheelHandler'] = () => {};
      service.removeListeners(container);

      expect(removeEventListenerSpy).toHaveBeenCalledWith(
        'touchstart',
        expect.any(Function)
      );
      expect(removeEventListenerSpy).toHaveBeenCalledWith(
        'touchmove',
        expect.any(Function)
      );
      expect(removeEventListenerSpy).toHaveBeenCalledWith(
        'touchend',
        expect.any(Function)
      );
      expect(removeEventListenerSpy).toHaveBeenCalledWith(
        'wheel',
        expect.any(Function)
      );
    });
  });

  describe('onTouchStart', () => {
    it('should set isPinching to true and calculate distance', () => {
      const touch1 = new Touch({
        identifier: 0,
        target: container,
        clientX: 0,
        clientY: 0,
      });
      const touch2 = new Touch({
        identifier: 1,
        target: container,
        clientX: 100,
        clientY: 0,
      });
      const touchEvent = new TouchEvent('touchstart', {
        touches: [touch1, touch2],
      });

      service['onTouchStart'](touchEvent);

      expect(service['isPinching']).toBe(true);
      expect(service['lastDistance']).toBe(100);
      expect(service['lastMidpoint']).toEqual({ x: 50, y: 0 });
    });
  });

  describe('onTouchMove', () => {
    it('should zoom by the distance ratio, anchored at the moving midpoint', () => {
      const events: ZoomGestureEvent[] = [];
      service.gesture$.subscribe((e) => events.push(e));
      service['isPinching'] = true;
      service['lastDistance'] = 100;
      service['lastMidpoint'] = { x: 50, y: 0 };
      const touch1 = new Touch({
        identifier: 0,
        target: container,
        clientX: 0,
        clientY: 0,
      });
      const touch2 = new Touch({
        identifier: 1,
        target: container,
        clientX: 200,
        clientY: 0,
      });
      const touchEvent = new TouchEvent('touchmove', {
        touches: [touch1, touch2],
      });

      service['onTouchMove'](touchEvent);

      expect(service.zoom).toBe(2);
      expect(service['lastDistance']).toBe(200);
      expect(events[0]).toEqual({
        type: 'step',
        anchor: { fromX: 50, fromY: 0, toX: 100, toY: 0 },
      });
    });
  });

  describe('onTouchEnd', () => {
    it('should reset isPinching and lastDistance', () => {
      service['isPinching'] = true;
      service['lastDistance'] = 100;

      const touchEvent = new TouchEvent('touchend', { touches: [] });

      service['onTouchEnd'](touchEvent);

      expect(service['isPinching']).toBe(false);
      expect(service['lastDistance']).toBe(0);
    });

    it('should end the pinch gesture at once', () => {
      const events: ZoomGestureEvent[] = [];
      service.gesture$.subscribe((e) => events.push(e));
      service['isPinching'] = true;
      service['zoomBy'](2, { fromX: 0, fromY: 0, toX: 0, toY: 0 });

      service['onTouchEnd'](new TouchEvent('touchend', { touches: [] }));

      expect(events.map((e) => e.type)).toEqual(['step', 'end']);
    });
  });

  describe('limitZoom', () => {
    it('should not change zoom if minZoom and maxZoom are 0', () => {
      service.zoom = 2;
      service.minZoom = 0;
      service.maxZoom = 0;

      service.limitZoom();

      expect(service.zoom).toBe(2);
    });

    it('should set zoom to maxZoom if zoom exceeds maxZoom', () => {
      service.zoom = 3;
      service.maxZoom = 2;
      service.minZoom = 0;

      service.limitZoom();

      expect(service.zoom).toBe(2);
    });

    it('should set zoom to minZoom if zoom is below minZoom', () => {
      service.zoom = 0.5;
      service.minZoom = 1;
      service.maxZoom = 0;

      service.limitZoom();

      expect(service.zoom).toBe(1);
    });

    it('should keep zoom within minZoom and maxZoom bounds', () => {
      service.zoom = 1.5;
      service.minZoom = 1;
      service.maxZoom = 2;

      service.limitZoom();

      expect(service.zoom).toBe(1.5);
    });
  });
});
