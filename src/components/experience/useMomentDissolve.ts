import { useCallback, useLayoutEffect, useRef } from 'react';
import { type CaptureTransition, captureIsReady, getSceneCapture } from '../../performance/captureStatus';

// Keep one still while the next sky and its Earth textures are being prepared.
export function useMomentDissolve(earth: boolean, pending: boolean) {
  const cover = useRef<HTMLDivElement>(null);
  const release = useRef<() => void>();
  const skyFrame = useRef<CaptureTransition>();
  const hold = useCallback(() => {
    const host = cover.current;
    if (!host || !host.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    release.current?.();
    try {
      const still = skyFrame.current ? skyFrame.current() : captureIsReady() ? getSceneCapture()?.('still') : undefined;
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
  // The sky layer reports its first drawn frame per mount. Never reveal a
  // blank WebGL canvas on the strength of a previous visit's frame counter.
  const reveal = useCallback((duration: number) => {
    if (cover.current && release.current) {
      const fade = cover.current.animate([{ opacity: 1 }, { opacity: 0 }],
        { duration, easing: 'ease-in-out', fill: 'forwards' });
      fade.onfinish = release.current;
    }
  }, []);
  const revealSky = useCallback((capture: CaptureTransition) => {
    skyFrame.current = capture;
    reveal(480);
  }, [reveal]);
  useLayoutEffect(() => {
    if (earth) skyFrame.current = undefined;
    if (earth && !pending) reveal(850);
  }, [earth, pending, reveal]);
  useLayoutEffect(() => () => release.current?.(), []);
  return { cover, hold, revealSky };
}
