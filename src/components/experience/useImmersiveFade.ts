import { useCallback, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { completedTap, movedBeyondTap, tapStart, type TapStart } from '../../performance/momentGesture';
import { previewIsOpen, subscribePreview } from '../../performance/captureStatus';

type Reveal = 'intro' | 'controls' | 'moment';

// The renderer can wake for a drag without uncovering any controls.
export function useImmersiveFade(root: RefObject<HTMLDivElement>, active: boolean,
  view: 'earth' | 'sky', onReveal: (moment: boolean) => void) {
  const introReady = useRef<() => void>();
  const onIntroReady = useCallback(() => introReady.current?.(), []);
  const openReading = useRef<() => void>();
  const revealMoment = useCallback(() => {
    openReading.current?.();
    onReveal(true);
  }, [onReveal]);
  const seenIntro = useRef(false);
  const hitMoon = useRef(false);
  const markMoon = useCallback(() => { hitMoon.current = true; }, []);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !active) return;
    let timer = 0;
    let interacted = false;
    let tap: TapStart | undefined;
    const canvasTouches = new Set<number>();
    const focused = () => el.querySelector('.experience-chrome :focus-visible, .sky-labels :focus-visible');
    const awake = () => {
      clearTimeout(timer);
      delete el.dataset.resting;
    };
    const idle = (delay: number) => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (canvasTouches.size || previewIsOpen() || focused()) return;
        if (!el.dataset.quiet && el.querySelector('.star-passage[data-expanded]')) return;
        el.dataset.quiet = 'true';
        el.dataset.resting = 'true';
      }, delay);
    };
    const show = (mode: Reveal) => {
      awake();
      el.dataset.reveal = mode;
      delete el.dataset.quiet;
      const pairedSky = view === 'sky' && el.dataset.story && el.dataset.hasBirth;
      idle(mode === 'intro' ? (el.querySelector('.portrait-night') ? 16000 : el.dataset.story ? 7200 : 3300) : pairedSky ? 15000 : 6000);
    };
    // Caption and story modules can finish after the WebGL scene on a slow
    // connection. Give a late invitation its full reading time exactly once.
    introReady.current = () => {
      if (interacted || document.hidden || previewIsOpen()) return;
      if (el.dataset.reveal === 'intro') show('intro');
      // Loading stars can take longer than the control timeout. Let visitors
      // see the two epochs together when the first actual sky frame arrives.
      else if (view === 'sky' && el.dataset.story && el.dataset.hasBirth) show('controls');
    };
    openReading.current = () => { show('moment'); idle(18000); };
    const hide = () => {
      el.dataset.quiet = 'true';
      idle(1400);
    };
    const insideWorld = (event: Event) => event.target instanceof HTMLCanvasElement
      && !!event.target.closest('.experience-world');
    const down = (event: PointerEvent) => {
      interacted = true;
      if (previewIsOpen()) return;
      if (!insideWorld(event)) {
        if (event.target instanceof Element && event.target.closest('.experience-chrome')) idle(event.target.closest('.birth-story, .star-passage, .portrait-night, .sky-almanac[data-trail]') ? 18000 : 6000);
        return;
      }
      awake();
      hitMoon.current = false;
      canvasTouches.add(event.pointerId);
      tap = event.isPrimary && event.button === 0 && canvasTouches.size === 1 ? tapStart(event) : undefined;
      if (!tap) hide();
    };
    const move = (event: PointerEvent) => {
      if (event.pointerId !== tap?.pointerId || !movedBeyondTap(tap, event)) return;
      tap = undefined;
      hide();
    };
    const up = (event: PointerEvent) => {
      if (!canvasTouches.delete(event.pointerId)) return;
      const valid = completedTap(tap, event);
      tap = undefined;
      if (canvasTouches.size || previewIsOpen()) return;
      const moon = hitMoon.current;
      if (!valid || (!el.dataset.quiet && el.dataset.reveal === (moon ? 'moment' : 'controls'))) {
        hide();
        return;
      }
      show(moon ? 'moment' : 'controls');
      onReveal(moon);
    };
    const wheel = (event: WheelEvent) => {
      interacted = true;
      if (previewIsOpen() || !insideWorld(event)) return;
      tap = undefined;
      awake();
      hide();
    };
    const key = (event: KeyboardEvent) => {
      interacted = true;
      if (previewIsOpen()) return;
      if (event.key === 'Tab') show('controls');
      else if (insideWorld(event) && /^(Arrow\w+|Home|\+|=|-)$/.test(event.key)) {
        awake();
        hide();
      }
    };
    const focus = () => { if (!previewIsOpen() && focused()) show('controls'); };
    const blur = () => {
      if (!el.dataset.quiet) idle(el.querySelector('.sky-almanac[data-trail]') ? 18000 : 6000);
    };
    const reset = () => {
      interacted = true;
      tap = undefined;
      canvasTouches.clear();
      awake();
      if (!previewIsOpen() && !document.hidden) hide();
    };
    if (focused()) show('controls');
    else if (view === 'earth') {
      if (!seenIntro.current) el.dataset.firstIntro = 'true';
      show('intro');
    }
    else if (el.dataset.story && el.dataset.hasBirth) show('controls');
    else hide();
    const events = new AbortController();
    const options = { signal: events.signal, passive: true };
    el.addEventListener('pointerdown', down, { ...options, capture: true });
    el.addEventListener('pointermove', move, { ...options, capture: true });
    // Canvas hit testing runs before this bubbling listener.
    document.addEventListener('pointerup', up, options);
    document.addEventListener('pointercancel', up, options);
    el.addEventListener('wheel', wheel, options);
    document.addEventListener('keydown', key, { ...options, capture: true });
    el.addEventListener('focusin', focus, options);
    el.addEventListener('focusout', blur, options);
    document.addEventListener('visibilitychange', reset, options);
    window.addEventListener('blur', reset, options);
    const unsubscribe = subscribePreview(reset);
    return () => {
      introReady.current = undefined;
      openReading.current = undefined;
      events.abort();
      unsubscribe();
      awake();
      delete el.dataset.quiet;
      if (el.dataset.firstIntro) {
        seenIntro.current = true;
        delete el.dataset.firstIntro;
      }
      delete el.dataset.reveal;
    };
  }, [active, root, view, onReveal]);
  return { markMoon, revealMoment, onIntroReady };
}
