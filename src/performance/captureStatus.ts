export const CAPTURE_STATUS_EVENT = 'lubirth:capture-status';

export type SceneCapturePair = Readonly<{ original: string; clean: string }>;
export type SceneCapture = {
  (): string;
  (mode: 'original-and-clean'): SceneCapturePair;
  (mode: 'still'): HTMLCanvasElement | undefined;
};

type CaptureWindow = Window & {
  captureLuBirth?: SceneCapture;
  __luBirthCaptureReady?: boolean;
};

export function getSceneCapture(): SceneCapture | undefined {
  return typeof window === 'undefined' ? undefined : (window as CaptureWindow).captureLuBirth;
}

export function captureIsReady(): boolean {
  if (typeof window === 'undefined') return false;
  const source = window as CaptureWindow;
  return source.__luBirthCaptureReady === true && typeof source.captureLuBirth === 'function';
}

export function publishCaptureReady(ready: boolean): void {
  const source = window as CaptureWindow;
  if (source.__luBirthCaptureReady === ready) return;
  source.__luBirthCaptureReady = ready;
  window.dispatchEvent(new Event(CAPTURE_STATUS_EVENT));
}

export function subscribeCaptureStatus(listener: () => void): () => void {
  window.addEventListener(CAPTURE_STATUS_EVENT, listener);
  return () => window.removeEventListener(CAPTURE_STATUS_EVENT, listener);
}

// The full-screen preview owns a frozen PNG. Keep the existing WebGL resources
// alive, but stop scheduling scene frames until the last preview unmounts.
const previewListeners = new Set<() => void>();
let previews = 0;
export const previewIsOpen = () => previews > 0;
export function subscribePreview(listener: () => void) {
  previewListeners.add(listener);
  return () => { previewListeners.delete(listener); };
}
export function holdSceneForPreview() {
  if (++previews === 1) previewListeners.forEach(listener => listener());
  return () => {
    if (--previews === 0) previewListeners.forEach(listener => listener());
  };
}

// Copy a single rendered frame in the same task. Never retain a second
// WebGL context or enable preserveDrawingBuffer for a view transition.
export function copyTransitionFrame(source: HTMLCanvasElement, background?: string) {
  if (!source.width || !source.height) return;
  const scale = Math.min(1, Math.sqrt(1_500_000 / (source.width * source.height)));
  const still = document.createElement('canvas');
  still.width = Math.round(source.width * scale);
  still.height = Math.round(source.height * scale);
  const context = still.getContext('2d', { alpha: false });
  if (!context) return;
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, still.width, still.height);
  }
  context.drawImage(source, 0, 0, still.width, still.height);
  return still;
}

export type CaptureTransition = () => ReturnType<typeof copyTransitionFrame>;
