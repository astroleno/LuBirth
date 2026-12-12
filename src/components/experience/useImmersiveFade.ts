import { useEffect } from 'react';
import type { RefObject } from 'react';
import { previewIsOpen, subscribePreview } from '../../performance/captureStatus';

/** Let the controls recede without causing a React update in either scene. */
export function useImmersiveFade(root: RefObject<HTMLDivElement>, active: boolean) {
  useEffect(() => {
    const el = root.current;
    if (!el || !active) return;
    let timer = 0;
    const wake = () => {
      clearTimeout(timer);
      delete el.dataset.resting;
      if (previewIsOpen() || document.hidden) return;
      timer = window.setTimeout(() => {
        if (!el.querySelector('.experience-chrome :focus-visible, .sky-labels :focus-visible')) el.dataset.resting = 'true';
      }, 7200);
    };
    const events = ['pointerdown', 'pointermove', 'keydown', 'focusin', 'focusout', 'visibilitychange'];
    events.forEach(type => document.addEventListener(type, wake, true));
    const unsubscribe = subscribePreview(wake);
    wake();
    return () => {
      clearTimeout(timer);
      delete el.dataset.resting;
      unsubscribe();
      events.forEach(type => document.removeEventListener(type, wake, true));
    };
  }, [active, root]);
}
