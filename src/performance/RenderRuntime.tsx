import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { RenderProfile } from './renderProfile';
import { LiquidGlassRenderer } from './LiquidGlassRenderer';
import { captureIsReady, getSceneCapture, publishCaptureReady, type SceneCapture, type SceneCapturePair } from './captureStatus';
import { adaptResolution, resolutionCeiling, type ResolutionState } from './adaptiveResolution';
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
export function RenderRuntime({ profile, presentation, expectedBackgroundKey, onPresented, openingCover = false }: {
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
  const captureRef = useRef<SceneCapture | null>(null);
  const publishedPresentation = useRef<{ observation: Observation; quality: EarthPresentationQuality } | null>(null);
  const resolution = useRef<ResolutionState>({ dpr: 1, slow: 0, fast: 0 });
  const sample = useRef({ since: 0, frames: 0, fps: 0 });
  const booting = useRef(openingCover && !(window as any).__lubirthOverlayFading);
  const renderTiming = useRef({cpu:[] as number[],gpu:[] as number[],frames:0});
  const validationTimer = useRef<GpuTimer | null>(null);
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
      background.camera.copy(camera as THREE.PerspectiveCamera);
      background.camera.position.set(0, 0, 0);
      background.camera.updateMatrixWorld(true);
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
    if (document.hidden) return;
    // Canvas resize/layout updates can reapply its declarative DPR. Restore the
    // adaptive value before drawing so mode transitions never jump back to the
    // full device DPR for an expensive frame.
    if (Math.abs(gl.getPixelRatio() - resolution.current.dpr) > 0.001) {
      setDpr(resolution.current.dpr);
    }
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
    const geometryReady = presentation !== null && !!earthFrame && earthFrame.observation === presentation
      && backgroundMatches && earthDrawn && earthFrame.previewReady
      && (!earthFrame.expectsMoon || (moon?.userData.frameKey === earthFrame.observerKey
        && moon?.userData.placement === earthFrame.moonPlacement))
      && (!earthFrame.expectsMarker || !!glass.current?.stats.markerDraws);
    const textureReady = geometryReady && earthFrame.baseMapsReady;
    scene.userData.presentedEarthFrameKey = geometryReady ? earthFrame.frameKey : null;
    const captureReady = presentation === undefined || textureReady;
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
    const now = performance.now();
    if (now < sample.current.since) return;
    sample.current.frames++;
    const elapsed = now - sample.current.since;
    // Calibrate aggressively while the opaque loading layer is still present,
    // then use long windows so visible resolution changes remain infrequent.
    if (elapsed < (booting.current ? 500 : 2000)) return;
    sample.current.fps = sample.current.frames * 1000 / elapsed;
    const next = adaptResolution(resolution.current, sample.current.fps, profile.fps, ceiling);
    if (Math.abs(next.dpr - resolution.current.dpr) > 0.001) setDpr(next.dpr);
    resolution.current = next;
    sample.current.since = now;
    sample.current.frames = 0;
  }, 1);
  useEffect(() => {
    let request: number;
    const cadence = new FrameCadence(1000 / profile.fps);
    const tick = (now: number) => {
      if (document.hidden) return;
      if (cadence.take(now)) invalidate();
      request = requestAnimationFrame(tick);
    };
    const update = () => {
      cancelAnimationFrame(request);
      cadence.reset();
      setFrameloop(document.hidden ? 'never' : 'demand');
      sample.current = { since: performance.now(), frames: 0, fps: 0 };
      resolution.current.slow = resolution.current.fast = 0;
      if (!document.hidden) {
        invalidate();
        request = requestAnimationFrame(tick);
      }
    };
    update();
    document.addEventListener('visibilitychange', update);
    // Render and read in the same task: screenshots do not need a persistent buffer.
    function capture(): string;
    function capture(mode: 'original-and-clean'): SceneCapturePair;
    function capture(mode?: 'original-and-clean') {
      scene.updateMatrixWorld(true);
      renderScene();
      const clean = mode === 'original-and-clean' ? gl.domElement.toDataURL('image/png') : undefined;
      glass.current?.render(gl, camera, {
        uiGlass: false,
        includeUi: false,
        highQualityMarker: !profile.mobile && profile.quality !== 'battery',
        moon: scene.getObjectByName('moonMesh'),
      });
      const original = gl.domElement.toDataURL('image/png');
      return clean === undefined ? original : { original, clean };
    }
    const diagnostics = () => ({
      profile,
      frames: frames.current,
      measuredFps: sample.current.fps,
      effectiveDpr: resolution.current.dpr,
      hidden: document.hidden,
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
      document.removeEventListener('visibilitychange', update);
      if (getSceneCapture() === capture) {
        delete (window as any).captureLuBirth;
        delete (window as any).getLuBirthPerformance;
        publishCaptureReady(false);
      }
      if (captureRef.current === capture) captureRef.current = null;
    };
  }, [gl, scene, camera, invalidate, setFrameloop, profile, renderScene]);
  return null;
}
