import { chooseLoadingVariant } from '../../keepsake/loadingVariants';
import { mountInkHandwriting } from './inkHandwriting';

type Opening = {
  element: HTMLDivElement;
  readyToPaint: Promise<void>;
  mountedAt?: number;
  complete: Promise<void>;
  dispose: () => void;
};

declare global {
  interface Window { __lubirthOpening?: Opening }
}

const query = new URLSearchParams(location.search);
const base = document.currentScript?.getAttribute('data-base');
if (base && query.get('scene') !== 'sky' && query.get('dev') !== '1') {
  const title = query.get('opening') !== 'ink';
  const element = document.createElement('div');
  const attached = new Promise<void>(resolve => {
    const observer = new MutationObserver(() => {
      const shell = document.getElementById('opening-boot');
      if (!shell) return;
      observer.disconnect();
      shell.append(element);
      shell.hidden = false;
      resolve();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  });

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (title) {
    element.className = 'opening-title';
    element.innerHTML = '<div class="opening-wordmark" lang="en"><b>LuBirth</b><small>Moon Earth You</small></div>'
      + '<i class="opening-dawn" aria-hidden="true"></i>';
    const opening: Opening = {
      element, readyToPaint: attached,
      complete: attached.then(() => {
        opening.mountedAt = performance.now();
        if (!reducedMotion) return new Promise<void>(resolve => setTimeout(resolve, 1350));
      }),
      dispose() {
        element.remove();
        document.getElementById('opening-boot')?.remove();
        delete window.__lubirthOpening;
      },
    };
    window.__lubirthOpening = opening;
  } else {
    const { variant, seed } = chooseLoadingVariant();
    element.className = 'loading-handwriting';
    element.dataset.loadingVariant = variant.id;
    element.dataset.inkState = 'pending';
    element.style.aspectRatio = `${variant.width} / ${variant.height}`;
    const glyph = new Image(variant.width, variant.height);
    glyph.alt = variant.text;
    glyph.crossOrigin = 'anonymous';
    glyph.fetchPriority = 'high';
    element.append(glyph);
    const mask = reducedMotion ? undefined : new Image();
    if (mask) {
      mask.crossOrigin = 'anonymous';
      mask.fetchPriority = 'high';
      mask.src = base + variant.index;
    }

    let firstInk!: () => void;
    const readyToPaint = new Promise<void>(resolve => { firstInk = resolve; });
    let finish!: () => void;
    const complete = new Promise<void>(resolve => { finish = resolve; });
    const placeholder = document.createElement('p');
    placeholder.className = 'loading-handwriting-fallback';
    placeholder.textContent = variant.text;
    const placeholderTimer = setTimeout(() => element.append(placeholder), 4000);
    const removePlaceholder = () => {
      clearTimeout(placeholderTimer);
      placeholder.remove();
    };
    let disposed = false;
    let disposeInk: (() => void) | undefined;
    const dispose = () => {
      disposed = true;
      clearTimeout(placeholderTimer);
      glyph.onload = glyph.onerror = null;
      disposeInk?.();
      element.remove();
      document.getElementById('opening-boot')?.remove();
      delete window.__lubirthOpening;
    };
    window.__lubirthOpening = { element, readyToPaint, complete, dispose };
    const showStatic = () => {
      removePlaceholder();
      element.dataset.inkState = 'static';
      firstInk();
      finish();
    };
    glyph.onerror = () => {
      showStatic();
      glyph.replaceWith(placeholder);
    };
    glyph.onload = async () => {
      await attached;
      if (disposed) return;
      if (!mask) {
        showStatic();
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      element.append(canvas);
      disposeInk = mountInkHandwriting({
        canvas, glyph, mask, indexUrl: base + variant.index,
        characters: variant.characters, durationMs: variant.durationMs, seed,
        onFirstInk: firstInk,
        onState: state => {
          removePlaceholder();
          element.dataset.inkState = state === 'revealing' ? 'revealing' : 'static';
          if (state !== 'revealing') firstInk();
        },
        onComplete: finish,
      });
    };
    glyph.src = base + variant.glyph;
  }
}
