import { useEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { skyCatalog } from '../../../../spikes/sky/skyCatalog';
import { SKY_SYSTEMS } from '../../../../spikes/sky/skyCultures';
import { createWorldSkyFrame } from '../../../../spikes/sky/skyModel';
import { SkyObjects } from '../../../../spikes/sky/SkyObjects';
import { SkyArtwork } from '../../../../spikes/sky/SkyArtwork';
import type { PortraitDisk } from '../../../../spikes/sky/portraitInk';
import { MilkyWay } from '../../../../spikes/sky/MilkyWay';
import { DEFAULT_STAR_APPEARANCE } from '../../../../spikes/sky/starAppearance';
import { disposeArtCache } from '../../../../spikes/sky/artTextureCache';
import type { SkyView } from '../../../../spikes/sky/SkyRuntime';
import type { CelestialState, ObserverState } from '../../../../astro/celestialState';
import type { EarthSceneFrame } from '../../../../astro/referenceFrames';
import type { CultureVersion } from '../../../../history/journeyStore';

const NORTH = new THREE.Vector3(0, 1, 0);
const BACKGROUND_STAR_APPEARANCE = { ...DEFAULT_STAR_APPEARANCE, brightness: 1.8, glow: 1.05 };

/** One canvas, direction-only background pass before the spatial Earth/Moon pass. */
export default function AstronomicalSky({ celestial, observer, frame, culture, galaxy, artwork, drift, lightDirection, earthRadius, portraitDisk }: {
  earthRadius: number;
  portraitDisk?: PortraitDisk;
  celestial: CelestialState; observer: ObserverState; frame: EarthSceneFrame;
  culture: CultureVersion; galaxy: number; artwork: boolean; drift: boolean;
  lightDirection: THREE.Vector3;
}) {
  const { scene, camera, gl, invalidate } = useThree();
  const background = useMemo(() => ({ scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera() }), []);
  const projection = useMemo(() => createWorldSkyFrame(skyCatalog, celestial, observer, frame), [celestial, observer, frame]);
  const view = useRef<SkyView>({ azimuth: 0, altitude: 0, fov: 45 });
  const forward = useMemo(() => new THREE.Vector3(), []);
  const earthToCamera = useMemo(() => new THREE.Vector3(), []);
  const earthDisk = useMemo(() => new THREE.Vector4(), []);
  const earthDaylight = useRef(0);
  // The observer can still be in twilight when the camera faces the dark hemisphere.
  // Meter that glow separately from the sunlit fraction, only in the Earth portrait.
  const twilight = THREE.MathUtils.smoothstep(observer.sun.altitudeDeg, -12, 3);
  const items = SKY_SYSTEMS[culture].items;
  const yaw = useRef(0);
  // Use the same direction-only camera for culling, artwork and the background pass.
  // Never rotate the catalog, the observation frame or the Earth/Moon camera.
  useFrame((_, delta) => {
    // Meter the sunlit side of the Earth from the live portrait camera.
    camera.getWorldPosition(earthToCamera);
    const radiusRatio = earthRadius / earthToCamera.length();
    earthToCamera.normalize();
    const sunlit = THREE.MathUtils.smoothstep(earthToCamera.dot(lightDirection), -.12, .78);
    earthDaylight.current = Math.max(sunlit, .68 * twilight);
    yaw.current = drift ? (yaw.current + Math.min(delta, 0.6) * THREE.MathUtils.degToRad(0.18)) % (2 * Math.PI) : 0;
    const sky = background.camera;
    sky.copy(camera as THREE.PerspectiveCamera);
    sky.position.set(0, 0, 0);
    sky.rotateOnWorldAxis(NORTH, yaw.current);
    // Carry the occluding sphere into the drifting sky camera's frame.
    earthToCamera.negate().applyAxisAngle(NORTH, yaw.current);
    earthDisk.set(earthToCamera.x, earthToCamera.y, earthToCamera.z, Math.sqrt(Math.max(0, 1 - radiusRatio * radiusRatio)));
    sky.updateMatrixWorld(true);
    sky.getWorldDirection(forward);
    view.current = { azimuth: (Math.atan2(forward.x, -forward.z) * 180 / Math.PI + 360) % 360,
      altitude: Math.asin(THREE.MathUtils.clamp(forward.y, -1, 1)) * 180 / Math.PI,
      fov: sky.fov };
  }, -0.25);
  useEffect(() => {
    scene.userData.astronomicalBackground = background;
    return () => {
      if (scene.userData.astronomicalBackground === background) delete scene.userData.astronomicalBackground;
      disposeArtCache();
    };
  }, [scene, background]);
  useEffect(() => { background.scene.userData.frameKey = frame.key; invalidate(); }, [background, frame, invalidate]);
  useEffect(() => { background.scene.userData.culture = culture; invalidate(); }, [background, culture, invalidate]);
  return createPortal(<>
    {galaxy > 0 && <MilkyWay frame={projection} ground={false} daylight={1 - .92 * twilight} strength={galaxy} />}
    {artwork && <SkyArtwork items={items} frame={projection} projectionCamera={background.camera} portraitDisk={portraitDisk}
      ground={false} daylight={1} selected="all" earthDisk={earthDisk} opacityScale={.82} />}
    <SkyObjects frame={projection} magnitude={6.5} culture="all" items={items} lines={artwork} daylight={1}
      dpr={gl.getPixelRatio()} ground={false} chinese={culture !== 'modern'} appearance={BACKGROUND_STAR_APPEARANCE} view={view}
      earthDaylight={earthDaylight} earthDisk={earthDisk} portraitDisk={portraitDisk}
      lineColor={culture === 'song' ? '#b8a991' : undefined} lineOpacityScale={culture === 'song' ? .74 : 1.05} />
  </>, background.scene, { camera: background.camera });
}
