import { useCallback, useLayoutEffect, useRef } from 'react';
import { captureIsReady, getSceneCapture } from '../../performance/captureStatus';

// Keep one still while the next sky and its Earth textures are being prepared.
export function useMomentDissolve(earth: boolean, pending: boolean) {
  const cover = useRef<HTMLDivElement>(null);
  const release = useRef<() => void>();
  const hold = useCallback(() => {
    const host = cover.current;
    if (!host || !captureIsReady() || !host.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    release.current?.();
    try {
      const still = getSceneCapture()?.('still');
      if (!still) return;
      host.replaceChildren(still);
      const timeout = window.setTimeout(() => release.current?.(), 3000);
      release.current = () => {
        clearTimeout(timeout);
        host.getAnimations().forEach(animation => animation.cancel());
        still.remove();
        still.width = still.height = 0;
        release.current = undefined;
      };
    } catch { /* A missing frame should never prevent navigation. */ }
  }, []);
  useLayoutEffect(() => {
    if (!earth) release.current?.();
    else if (!pending && cover.current && release.current) {
      const fade = cover.current.animate([{ opacity: 1 }, { opacity: 0 }],
        { duration: 1250, easing: 'ease-in-out', fill: 'forwards' });
      fade.onfinish = release.current;
    }
  }, [earth, pending]);
  useLayoutEffect(() => () => release.current?.(), []);
  return { cover, hold };
}
