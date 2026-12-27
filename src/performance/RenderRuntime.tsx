import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { RenderProfile } from './renderProfile';
import { LiquidGlassRenderer } from './LiquidGlassRenderer';
import { completedTap, movedBeyondTap, tapStart, type TapStart } from './momentGesture';
import { projectCameraSphereBounds } from './glassMarkerLayout';
import { copyTransitionFrame, captureIsReady, getSceneCapture, previewIsOpen, publishCaptureReady, subscribePreview, type SceneCapture, type SceneCapturePair } from './captureStatus';
import { adaptResolution, drawingDpr, resolutionCeiling, type ResolutionState } from './adaptiveResolution';
import { FrameCadence, GpuTimer, percentile } from '../spikes/sky/skyPerformance';
import type { Observation } from '../history/observation';
import type { MoonPlacement } from '../history/journeyStore';

export type EarthPresentationQuality = 'basic' | 'textured';

export type EarthCompositionFrame = {
  observation?: Observation | null;
  frameKey: string;
  observerKey: string;
  moonPlacement: MoonPlacement;
  expectsMoon: boolean;
  expectsMarker: boolean;
  previewReady: boolean;
  baseMapsReady: boolean;
};

/** Drive only the requested frames; stop GPU work while the tab is hidden. */
export function RenderRuntime({ profile, restingFps, presentation, expectedBackgroundKey, onPresented, openingCover = false, onMomentTap }: {
  onMomentTap?: () => void;
  restingFps?: number;
  profile: RenderProfile;
  // Undefined preserves standalone scene callers; null means the requested composition is pending.
  presentation?: Observation | null;
  expectedBackgroundKey?: string | null;
  onPresented?: (observation: Observation, quality: EarthPresentationQuality) => void;
  openingCover?: boolean;
}) {
  const { gl, scene, camera, invalidate, setFrameloop, setDpr, size } = useThree();
  const glass = useRef<LiquidGlassRenderer | null>(null);
  const sceneStats = useRef({ triangles: 0, calls: 0 });
  const frames = useRef(0);
  const starDeadline = useRef<number>();
  const resting = useRef(false);
  const captureRef = useRef<SceneCapture | null>(null);
  const publishedPresentation = useRef<{ observation: Observation; quality: EarthPresentationQuality } | null>(null);
  const resolution = useRef<ResolutionState>({ dpr: 1, slow: 0, fast: 0 });
  const sample = useRef({ since: 0, frames: 0, fps: 0 });
  const booting = useRef(openingCover && !(window as any).__lubirthOverlayFading);
  const renderTiming = useRef({cpu:[] as number[],gpu:[] as number[],frames:0});
  const validationTimer = useRef<GpuTimer | null>(null);
  useEffect(() => {
    if (!onMomentTap) return;
    const canvas = gl.domElement;
    // Project only on demand. A mouse move never invalidates the scene.
    const hit = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left, y = event.clientY - rect.top;
      const marker = glass.current?.stats.markerBounds;
      if (marker && Math.hypot(x - (marker.left + marker.right) / 2, y - (marker.top + marker.bottom) / 2) < 24) {
        return true;
      }
      const moon = scene.getObjectByName('moonMesh');
      if (!(moon instanceof THREE.Mesh) || !moon.visible || moon.userData.placement !== 'portrait') return false;
      if (!moon.geometry.boundingSphere) moon.geometry.computeBoundingSphere();
      const sphere = moon.geometry.boundingSphere?.clone().applyMatrix4(moon.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const bounds = sphere && projectCameraSphereBounds(sphere, camera.projectionMatrix.elements, rect.width, rect.height);
      if (!bounds) return false;
      const { left, right, top, bottom } = bounds;
      return Math.hypot((2*x-left-right)/Math.max(44,right-left), (2*y-top-bottom)/Math.max(44,bottom-top)) <= 1;
    };
    let down: TapStart | null = null;
    let hover: PointerEvent | null = null;
    let frame = 0;
    const cancel = () => {
      down = hover = null;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      canvas.removeAttribute('data-moment-hit');
    };
    const start = (event: PointerEvent) => {
      cancel();
      if (event.isPrimary && event.button === 0 && !previewIsOpen()) down = tapStart(event);
    };
    const move = (event: PointerEvent) => {
      if (down && movedBeyondTap(down, event)) down = null;
      if (event.pointerType !== 'mouse' || event.buttons) return;
      hover = event;
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        canvas.toggleAttribute('data-moment-hit', !!hover && !previewIsOpen() && hit(hover));
        hover = null;
      });
    };
    const end = (event: PointerEvent) => {
      const first = down;
      down = null;
      if (completedTap(first, event) && !previewIsOpen() && hit(event)) onMomentTap();
    };
    const events = new AbortController();
    const options = { signal: events.signal, passive: true };
    canvas.addEventListener('pointerdown', start, options);
    canvas.addEventListener('pointermove', move, options);
    canvas.addEventListener('pointercancel', cancel, options);
    canvas.addEventListener('pointerleave', cancel, options);
    canvas.addEventListener('pointerup', end, options);
    window.addEventListener('blur', cancel, options);
    return () => { events.abort(); cancel(); };
  }, [gl, scene, camera, onMomentTap]);
  useEffect(() => {
    if (!import.meta.env.DEV || new URLSearchParams(location.search).get('spatialtest') !== '1') return;
    validationTimer.current = new GpuTimer(gl.getContext());
    return () => { validationTimer.current?.dispose(); validationTimer.current=null; };
  }, [gl]);
  const renderScene = useCallback(() => {
    const background = scene.userData.astronomicalBackground as { scene: THREE.Scene; camera: THREE.PerspectiveCamera } | undefined;
    if (!background) { gl.render(scene, camera); return { calls: gl.info.render.calls, triangles: gl.info.render.triangles }; }
    const autoClear = gl.autoClear;
    let calls = 0, triangles = 0;
    try {
      gl.autoClear = false;
      gl.clear();
      gl.render(background.scene, background.camera);
      calls = gl.info.render.calls; triangles = gl.info.render.triangles;
      gl.clearDepth();
      gl.render(scene, camera);
      return { calls: calls + gl.info.render.calls, triangles: triangles + gl.info.render.triangles };
    } finally { gl.autoClear = autoClear; }
  }, [scene, camera, gl]);
  const ceiling = resolutionCeiling(size.width, size.height, window.devicePixelRatio || 1, profile.dpr,
    profile.quality === 'battery' ? 1_000_000 : profile.quality === 'detail' ? 3_500_000 : profile.mobile ? 1_500_000 : 2_500_000);
  useEffect(() => {
    resolution.current = { dpr: ceiling, slow: 0, fast: 0 };
    sample.current = { since: performance.now(), frames: 0, fps: 0 };
    setDpr(ceiling);
  }, [ceiling, profile, setDpr]);
  useEffect(() => {
    const finishBoot = () => {
      booting.current = false;
      sample.current = { since: performance.now(), frames: 0, fps: sample.current.fps };
      resolution.current.slow = resolution.current.fast = 0;
    };
    if (!openingCover) {
      if (booting.current) finishBoot();
      return;
    }
    window.addEventListener('lubirth:overlay-fade-start', finishBoot);
    return () => window.removeEventListener('lubirth:overlay-fade-start', finishBoot);
  }, [openingCover]);
  useEffect(() => {
    glass.current = new LiquidGlassRenderer(gl.domElement);
    return () => { glass.current?.dispose(); glass.current = null; };
  }, [gl]);
  useLayoutEffect(() => {
    publishedPresentation.current = null;
    if (captureRef.current && getSceneCapture() === captureRef.current) publishCaptureReady(false);
    invalidate();
  }, [presentation, expectedBackgroundKey, invalidate]);
  useFrame(() => {
    // R3F can still deliver an already queued frame after a visibility change.
    if (document.hidden || previewIsOpen()) return;
    // A slow loading window must not leave a resting portrait permanently
    // undersampled. On interaction, resume the measured rendering budget.
    const dpr = drawingDpr(resolution.current.dpr, ceiling, resting.current, profile.quality === 'battery');
    if (Math.abs(gl.getPixelRatio() - dpr) > 0.001) setDpr(dpr);
    if (validationTimer.current) {
      renderTiming.current.gpu.push(...validationTimer.current.poll());
      renderTiming.current.gpu=renderTiming.current.gpu.slice(-240);
      validationTimer.current.begin();
    }
    const renderStart = performance.now();
    const rendered = renderScene();
    const earthDrawn = scene.userData.earthDrawnFrame === gl.info.render.frame;
    const background = scene.userData.astronomicalBackground?.scene as THREE.Scene | undefined;
    const renderedBackgroundKey = background?.userData.frameKey ?? null;
    frames.current++;
    sceneStats.current.triangles = rendered.triangles;
    sceneStats.current.calls = rendered.calls;
    const moon = scene.getObjectByName('moonMesh');
    glass.current?.render(gl, camera, {
      uiGlass: profile.quality !== 'battery',
      highQualityMarker: !profile.mobile && profile.quality !== 'battery',
      moon,
    });
    if (validationTimer.current) {
      validationTimer.current.end();
      renderTiming.current.cpu.push(performance.now()-renderStart);
      renderTiming.current.cpu=renderTiming.current.cpu.slice(-240); renderTiming.current.frames++;
    }
    const backgroundMatches = expectedBackgroundKey === undefined || (renderedBackgroundKey === expectedBackgroundKey
      && (expectedBackgroundKey === null || background?.getObjectByName('skyStars')?.userData.frameKey === expectedBackgroundKey));
    const earthFrame = scene.userData.earthCompositionFrame as EarthCompositionFrame | undefined;
    // A lazy sky chunk can take much longer than the portrait. Allow a
    // textured Earth and Moon against empty space after a short grace
    // period. Never accept a background from another time or location.
    const waitingForStars = !!presentation && !!expectedBackgroundKey && !background;
    if (waitingForStars) starDeadline.current ??= renderStart + 1500;
    else starDeadline.current = undefined;
    const emptySky = starDeadline.current !== undefined && renderStart >= starDeadline.current
      && earthFrame?.baseMapsReady === true;
    const geometryReady = presentation !== null && !!earthFrame && earthFrame.observation === presentation
      && (backgroundMatches || emptySky) && earthDrawn && earthFrame.previewReady
      && (!earthFrame.expectsMoon || (moon?.userData.frameKey === earthFrame.observerKey
        && moon?.userData.placement === earthFrame.moonPlacement))
      && (!earthFrame.expectsMarker || !!glass.current?.stats.markerDraws);
    const textureReady = geometryReady && earthFrame.baseMapsReady;
    scene.userData.presentedEarthFrameKey = geometryReady ? earthFrame.frameKey : null;
    // Keepsakes and transition stills always require the requested sky.
    const captureReady = presentation === undefined || (textureReady && backgroundMatches);
    if (captureRef.current && getSceneCapture() === captureRef.current && captureReady !== captureIsReady()) {
      publishCaptureReady(captureReady);
    }
    if (presentation && geometryReady) {
      const quality = textureReady ? 'textured' : 'basic';
      if (publishedPresentation.current?.observation !== presentation || publishedPresentation.current.quality !== quality) {
        publishedPresentation.current = { observation: presentation, quality };
        onPresented?.(presentation, quality);
      }
    }
    if (booting.current && textureReady) return;
    const now = performance.now();
    if (now < sample.current.since) return;
    sample.current.frames++;
    const elapsed = now - sample.current.since;
    // Calibrate aggressively while the opaque loading layer is still present,
    // then use long windows so visible resolution changes remain infrequent.
    if (elapsed < (booting.current ? 500 : 2000)) return;
    sample.current.fps = sample.current.frames * 1000 / elapsed;
    // A deliberate pause or slow cloud drift is not a missed frame budget.
    if (resting.current) {
      sample.current.since = now;
      sample.current.frames = 0;
      return;
    }
    const next = adaptResolution(resolution.current, sample.current.fps, profile.fps, ceiling);
    if (Math.abs(next.dpr - resolution.current.dpr) > 0.001) setDpr(next.dpr);
    resolution.current = next;
    sample.current.since = now;
    sample.current.frames = 0;
  }, 1);
  useEffect(() => {
    let request: number, timer: number;
    const host = gl.domElement.closest('[data-experience-root]');
    const drift = () => {
      if (document.hidden || previewIsOpen() || !resting.current || !restingFps) return;
      invalidate();
      timer = window.setTimeout(drift, 1000 / restingFps);
    };
    const cadence = new FrameCadence(1000 / profile.fps);
    const tick = (now: number) => {
      if (document.hidden || previewIsOpen()) return;
      // Once the textured shot is ready, the opaque ink opening still covers it.
      // Asset changes invalidate independently. Resume cadence at the first fade.
      if ((!booting.current || publishedPresentation.current?.quality !== 'textured') && cadence.take(now)) invalidate();
      request = requestAnimationFrame(tick);
    };
    const update = () => {
      cancelAnimationFrame(request);
      clearTimeout(timer);
      resting.current = restingFps !== undefined && !!host?.hasAttribute('data-resting');
      cadence.reset();
      const paused = document.hidden || previewIsOpen();
      setFrameloop(paused ? 'never' : 'demand');
      sample.current = { since: performance.now(), frames: 0, fps: 0 };
      resolution.current.slow = resolution.current.fast = 0;
      if (!paused) {
        invalidate();
        if (resting.current) {
          if (restingFps) timer = window.setTimeout(drift, 1000 / restingFps);
        } else request = requestAnimationFrame(tick);
      }
    };
    const observer = new MutationObserver(update);
    if (host && restingFps !== undefined) observer.observe(host, { attributes: true, attributeFilter: ['data-resting'] });
    update();
    const unsubscribePreview = subscribePreview(update);
    document.addEventListener('visibilitychange', update);
    // Render and read in the same task: screenshots do not need a persistent buffer.
    function capture(): string;
    function capture(mode: 'original-and-clean'): SceneCapturePair;
    function capture(mode: 'still'): HTMLCanvasElement | undefined;
    function capture(mode?: 'original-and-clean' | 'still') {
      if (mode === 'still' && profile.quality === 'battery') return;
      scene.updateMatrixWorld(true);
      renderScene();
      const clean = mode === 'original-and-clean' ? gl.domElement.toDataURL('image/png') : undefined;
      glass.current?.render(gl, camera, {
        uiGlass: false,
        includeUi: false,
        highQualityMarker: !profile.mobile && profile.quality !== 'battery',
        moon: scene.getObjectByName('moonMesh'),
      });
      if (mode === 'still') return copyTransitionFrame(gl.domElement);
      const original = gl.domElement.toDataURL('image/png');
      return clean === undefined ? original : { original, clean };
    }
    const diagnostics = () => ({
      profile,
      frames: frames.current,
      measuredFps: sample.current.fps,
      resting: resting.current,
      targetFps: resting.current ? restingFps : profile.fps,
      effectiveDpr: gl.getPixelRatio(),
      interactiveDpr: resolution.current.dpr,
      hidden: document.hidden,
      previewPaused: previewIsOpen(),
      drawingBuffer: [gl.domElement.width, gl.domElement.height],
      triangles: sceneStats.current.triangles,
      calls: sceneStats.current.calls,
      glass: glass.current?.stats,
      textures: gl.info.memory.textures,
      geometries: gl.info.memory.geometries,
      programs: gl.info.programs?.length ?? 0,
      renderTiming: validationTimer.current ? {frames:renderTiming.current.frames,cpuSamples:renderTiming.current.cpu.length,
        gpuSamples:renderTiming.current.gpu.length,cpuP95:percentile(renderTiming.current.cpu,.95),gpuP95:percentile(renderTiming.current.gpu,.95),
        cpuMean:renderTiming.current.cpu.reduce((a,b)=>a+b,0)/Math.max(1,renderTiming.current.cpu.length),
        gpuMean:renderTiming.current.gpu.reduce((a,b)=>a+b,0)/Math.max(1,renderTiming.current.gpu.length),
        gpuSupported:validationTimer.current.supported,scope:'Scene drawing and glass pass on the same context; excludes asset loading and other React work'} : null,
      backgroundFrameKey: scene.userData.astronomicalBackground?.scene.userData.frameKey ?? null,
      moonTriangles: (() => {
        const moon = scene.getObjectByName('moonMesh');
        if (!moon || !('geometry' in moon)) return 0;
        const geometry = moon.geometry as THREE.BufferGeometry;
        return (geometry.index?.count ?? geometry.getAttribute('position')?.count ?? 0) / 3;
      })(),
      cameraPosition: camera.position.toArray(),
      projectionAspect: camera.projectionMatrix.elements[5] / camera.projectionMatrix.elements[0],
      framing: (() => {
        let earthSurface: THREE.Mesh | undefined;
        scene.getObjectByName('earthRoot')?.traverse(object => {
          if (object instanceof THREE.Mesh && object.material instanceof THREE.ShaderMaterial
            && object.material.uniforms.nightBoost) earthSurface = object;
        });
        const material = earthSurface?.material instanceof THREE.ShaderMaterial ? earthSurface.material : undefined;
        const nightImage = material?.uniforms.nightMap?.value?.image;
        const moon = scene.getObjectByName('moonMesh');
        const moonMaterial = moon instanceof THREE.Mesh && moon.material instanceof THREE.ShaderMaterial
          ? moon.material : undefined;
        const project = (object: THREE.Object3D | undefined) => object
          ? object.getWorldPosition(new THREE.Vector3()).project(camera).toArray() : null;
        return {
          earthCenterNdc: project(earthSurface),
          earthYaw: earthSurface?.parent?.rotation.y,
          skyQuaternion: scene.userData.astronomicalBackground?.camera.quaternion.toArray(),
          cloudDrift: material?.uniforms.cloudField?.value.z,
          earthRadius: material?.uniforms.earthRadius?.value ?? null,
          moonNdc: project(moon),
          moonMaterialIntensity: moonMaterial?.uniforms.sunIntensity?.value ?? null,
          moonPhaseIntensityRatio: moonMaterial?.uniforms.moonIntensityRatio?.value ?? null,
          nightLightIntensity: material?.uniforms.nightBoost?.value ?? null,
          hasNightMap: material?.uniforms.hasNight?.value === 1,
          nightMapSize: nightImage ? [nightImage.width, nightImage.height] : null,
          nightGlowOpacity: material?.uniforms.nightGlowOpacity?.value ?? null,
        };
      })(),
    });
    Object.assign(window, { captureLuBirth: capture, getLuBirthPerformance: diagnostics });
    captureRef.current = capture;
    publishCaptureReady(false);
    invalidate();
    return () => {
      cancelAnimationFrame(request);
      clearTimeout(timer);
      observer.disconnect();
      unsubscribePreview();
      document.removeEventListener('visibilitychange', update);
      if (getSceneCapture() === capture) {
        delete (window as any).captureLuBirth;
        delete (window as any).getLuBirthPerformance;
        publishCaptureReady(false);
      }
      if (captureRef.current === capture) captureRef.current = null;
    };
  }, [gl, scene, camera, invalidate, setFrameloop, profile, restingFps, renderScene]);
  return null;
}
