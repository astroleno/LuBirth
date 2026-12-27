import React from 'react';
import * as THREE from 'three';
import { assetUrl } from '../../../utils/assetUrl';
import earthPreviewUrl from './preview/earth.webp';
import moonPreviewUrl from './preview/moon.webp';

type TextureOptions = {
  maxSize?: number;
  anisotropy?: number;
  staged?: boolean;
  delayMs?: number;
  priority?: number;
  upgradePriority?: number;
  exclusive?: boolean;
  retryOnOnline?: boolean;
  optional?: boolean;
  reuseOnly?: boolean;
  pauseUpgrade?: boolean;
  onUnavailable?: (unavailable: boolean) => void;
};

type TextureJob = {
  priority: number;
  order: number;
  exclusive: boolean;
  canceled: boolean;
  finish?: () => void;
  run: (finish: () => void) => void;
};

// Image decode callbacks and the following GPU upload both contend with the
// render thread. Keep only two requests in flight and let critical base maps
// finish before decorative/detail resources start.
const textureQueue: TextureJob[] = [];
let activeTextureJobs = 0;
let exclusiveTextureJob = false;
let textureJobOrder = 0;
const MAX_TEXTURE_JOBS = 2;

function pumpTextureQueue() {
  textureQueue.sort((a, b) => a.priority - b.priority || a.order - b.order);
  while (!exclusiveTextureJob && activeTextureJobs < MAX_TEXTURE_JOBS && textureQueue.length) {
    const job = textureQueue[0];
    if (job.canceled) {
      textureQueue.shift();
      continue;
    }
    if (job.exclusive && activeTextureJobs > 0) return;
    textureQueue.shift();
    activeTextureJobs++;
    exclusiveTextureJob = job.exclusive;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      job.finish = undefined;
      activeTextureJobs--;
      if (job.exclusive) exclusiveTextureJob = false;
      queueMicrotask(pumpTextureQueue);
    };
    job.finish = finish;
    try { job.run(finish); } catch { finish(); }
  }
}

function enqueueTextureJob(priority: number, run: TextureJob['run'], exclusive = false) {
  const job: TextureJob = { priority, order: textureJobOrder++, exclusive, canceled: false, run };
  textureQueue.push(job);
  queueMicrotask(pumpTextureQueue);
  return () => {
    job.canceled = true;
    job.finish?.();
  };
}

function textureTier(path: string) {
  if (path.includes('8k')) return 8192;
  if (path.includes('4k')) return 4096;
  if (path.includes('2k') || path.includes('2048')) return 2048;
  if (path.includes('1k') || path.includes('1024')) return 1024;
  return 2048;
}

const COMPACT_NIGHT = '/textures/4k_earth_nightmap.r8.gz';
const NIGHT_LUMA = '/textures/8k_earth_nightmap.r8.gz';
const WATER_MASK = '/textures/4k_earth_water.r8.gz';

// Linear data in one channel gives four times the pixel count of RGBA8
// for the same texture allocation. The maps are prepared bottom row first.
async function loadScalarMap(path: typeof COMPACT_NIGHT | typeof NIGHT_LUMA | typeof WATER_MASK, controller: AbortController) {
  const width = textureTier(path), height = width / 2;
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(assetUrl(path), { signal: controller.signal });
    if (!response.ok || !response.body) throw new Error('Missing scalar map');
    // Vite preview declares .gz as an HTTP content encoding (already
    // decoded by fetch). The asset CDN serves gzip as the file format.
    const decoded = response.headers.get('content-encoding') === 'gzip'
      ? response.body : response.body.pipeThrough(new DecompressionStream('gzip'));
    const reader = decoded.getReader();
    // Bound the decoded size and reject incomplete data before any GPU upload.
    const bytes = new Uint8Array(width * height);
    let offset = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > bytes.length) {
        controller.abort();
        throw new Error('Oversized scalar map');
      }
      bytes.set(value, offset);
      offset += value.length;
    }
    if (offset !== bytes.length) throw new Error('Incomplete scalar map');
    const texture = new THREE.DataTexture(bytes, width, height, THREE.RedFormat);
    texture.generateMipmaps = true;
    return texture;
  } finally {
    clearTimeout(timeout);
  }
}

// Each hook owns its textures. Requests finishing after unmount are disposed too.
function useManagedTexture(paths: string[], enabled = true, options: TextureOptions = {}) {
  const [texture, setTexture] = React.useState<THREE.Texture | null>(null);
  const currentTexture = React.useRef<THREE.Texture | null>(null);
  // A pre-1900 scene never needs to fetch modern city lights. Keep an
  // already resident atlas for a direct return within the same GL context,
  // but cancel unfinished jobs and leave a newly mounted canvas empty.
  const requested = enabled && (!options.reuseOnly || !!texture);
  const pauseUpgrade = !!(options.pauseUpgrade || options.reuseOnly);
  const paused = React.useRef(pauseUpgrade);
  const deferredUpgrade = React.useRef<(() => void) | undefined>();

  const {
    maxSize = 8192,
    anisotropy = 16,
    staged = false,
    delayMs = 5000,
    priority = 2,
    upgradePriority = priority + 10,
    exclusive = false,
    retryOnOnline = false,
    optional = false,
    onUnavailable,
  } = options;
  React.useEffect(() => {
    setTexture(null);
    onUnavailable?.(false);
    // A quality change can replace the paths while a hidden atlas is
    // resident. Release the old tier without fetching the new one yet.
    if (!requested || options.reuseOnly) return;
    let canceled = false;
    let exhausted = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let scalarRequest: AbortController | undefined;
    const owned = new Set<THREE.Texture>();
    const retired = new Set<THREE.Texture>();
    const retireFrames = new Set<number>();
    const pending = new Set<() => void>();
    const loader = new THREE.TextureLoader();
    const sizeMatchedCandidates = paths.filter(path => textureTier(path) <= maxSize);
    const candidates = sizeMatchedCandidates.length ? sizeMatchedCandidates : paths;
    const availableTiers = candidates.map(textureTier);
    const starterTier = Math.min(...availableTiers);
    const targetTier = Math.max(...availableTiers);
    const starter = candidates.filter(path => textureTier(path) === starterTier);
    const upgrades = candidates
      .filter(path => textureTier(path) > starterTier)
      .sort((a, b) => textureTier(b) - textureTier(a));
    const configure = (t: THREE.Texture) => {
      const img = t.image;
      if (Math.max(img.width, img.height) > maxSize) {
        const scale = maxSize / Math.max(img.width, img.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(img.width * scale));
        canvas.height = Math.max(1, Math.floor(img.height * scale));
        const context = canvas.getContext('2d');
        if (context) { context.drawImage(img, 0, 0, canvas.width, canvas.height); t.image = canvas; }
      }
      t.colorSpace = t.format === THREE.RedFormat ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = anisotropy;
      t.needsUpdate = true;
    };
    const load = (list: string[], index = 0, onReady?: () => void, requestPriority = priority, exclusive = false,
      onExhausted?: () => void) => {
      if (canceled) return;
      if (index >= list.length) {
        if (onExhausted) { onExhausted(); return; }
        if (!currentTexture.current) {
          exhausted = true;
          onUnavailable?.(true);
        }
        if (!optional) window.dispatchEvent(new CustomEvent('lubirth:asset-error', { detail: { path: paths[0] } }));
        return;
      }
      let cancel = () => {};
      cancel = enqueueTextureJob(requestPriority, finish => {
        const settle = () => {
          pending.delete(cancel);
          finish();
        };
        const advance = () => {
          settle();
          load(list, index + 1, onReady, requestPriority, exclusive, onExhausted);
        };
        const ready = (t: THREE.Texture) => {
          settle();
          if (canceled) { t.dispose(); return; }
          t.name = list[index];
          configure(t);
          owned.add(t);
          const previous = currentTexture.current;
          currentTexture.current = t;
          setTexture(t);
          if (previous && previous !== t) {
            owned.delete(previous);
            retired.add(previous);
            const frame = requestAnimationFrame(() => {
              retireFrames.delete(frame);
              retired.delete(previous);
              previous.dispose();
            });
            retireFrames.add(frame);
          }
          onReady?.();
        };
        try {
          const path = list[index];
          if (path === COMPACT_NIGHT || path === NIGHT_LUMA || path === WATER_MASK) {
            scalarRequest = new AbortController();
            void loadScalarMap(path, scalarRequest).then(ready, advance);
          } else {
            loader.load(assetUrl(path), ready, undefined, advance);
          }
        } catch { advance(); }
      }, exclusive);
      pending.add(cancel);
    };
    const start = () => {
      exhausted = false;
      if (staged && starter.length && starterTier < targetTier) {
        load(starter, 0, () => {
          timer = setTimeout(() => {
            const upgrade = () => load(upgrades, 0, undefined, upgradePriority, true);
            if (paused.current) deferredUpgrade.current = upgrade;
            else upgrade();
          }, delayMs);
        }, priority, exclusive, () => load(upgrades, 0, undefined, priority, exclusive));
      } else load(candidates, 0, undefined, priority, exclusive);
    };
    const retry = () => {
      if (exhausted && !currentTexture.current) start();
    };
    if (retryOnOnline) window.addEventListener('online', retry);
    start();
    return () => {
      canceled = true;
      scalarRequest?.abort();
      if (retryOnOnline) window.removeEventListener('online', retry);
      clearTimeout(timer);
      deferredUpgrade.current = undefined;
      // Three's image requests can complete after unmount. Free logical queue
      // slots now and dispose any textures delivered to the retired hook later.
      pending.forEach(cancel => cancel());
      retireFrames.forEach(frame => cancelAnimationFrame(frame));
      owned.forEach(t => t.dispose());
      retired.forEach(t => t.dispose());
      currentTexture.current = null;
    };
  }, [paths, requested, maxSize, staged, delayMs, priority, upgradePriority, exclusive, retryOnOnline, optional, onUnavailable]);
  // The GLB owns its own lunar albedo. Avoid downloading the larger sphere
  // map once terrain is ready, but resume it if the sphere is needed later.
  // The initial 1K request and its failure fallback are never deferred.
  React.useEffect(() => {
    paused.current = pauseUpgrade;
    if (!pauseUpgrade && deferredUpgrade.current) {
      const upgrade = deferredUpgrade.current;
      deferredUpgrade.current = undefined;
      upgrade();
    }
  }, [pauseUpgrade]);
  React.useEffect(() => {
    if (!texture || texture.anisotropy === anisotropy) return;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
  }, [texture, anisotropy]);
  // Detach consumers in the same commit before effect cleanup disposes GPU resources.
  return enabled ? texture : null;
}

export function useOptionalTexture(path?: string, enabled?: boolean) {
  const paths = React.useMemo(() => path ? [path] : [], [path]);
  return useManagedTexture(paths, !!enabled);
}

export function useFirstAvailableTexture(paths: string[], enabled?: boolean, options?: TextureOptions) {
  return useManagedTexture(paths, !!enabled, options);
}

export function useStagedTextureFromPaths(paths: string[], enabled?: boolean, options?: TextureOptions) {
  return useManagedTexture(paths, !!enabled, { ...options, staged: true });
}

// These two WebP downscales are inlined by the production build. Decode them
// outside the queue so remote image requests cannot delay the geometry frame.
function usePreviewMap(url: string, enabled: boolean) {
  const [texture, setTexture] = React.useState<THREE.Texture | null>();
  React.useEffect(() => {
    setTexture(undefined);
    if (!enabled) return;
    let active = true;
    const preview = new THREE.TextureLoader().load(url, texture => {
      if (!active) return;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      setTexture(texture);
    }, undefined, () => { if (active) setTexture(null); });
    return () => { active = false; preview.dispose(); };
  }, [url, enabled]);
  return texture;
}

// 色温转换工具函数 - 移植自原Scene.tsx
export function kelvinToRGB(k: number): THREE.Color {
  const t = k / 100;
  let r: number, g: number, b: number;
  
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  
  const clamp = (x: number) => Math.max(0, Math.min(255, x));
  return new THREE.Color(clamp(r) / 255, clamp(g) / 255, clamp(b) / 255);
}

// 纹理路径常量
export const TEXTURE_PATHS = {
  // 地球贴图
  earthDay: [
    '/textures/1k_earth_daymap.webp',
    '/textures/8k_earth_daymap.webp',
    '/textures/2k_earth_daymap.webp',
    '/textures/2k_earth_daymap.jpg'
  ],
  earthNight: [
    '/textures/8k_earth_nightmap.webp',
    '/textures/4k_earth_nightmap.webp',
    '/textures/2k_earth_nightmap.webp',
    '/textures/2k_earth_nightmap.jpg'
  ],
  earthNormal: [
    // 当前资源仅有 2k 正常贴图
    '/textures/2k_earth_normal_map.jpg'
  ],
  earthSpecular: [
    '/textures/8k_earth_specular_map.webp',
    '/textures/2k_earth_specular_map.webp',
    '/textures/2k_earth_specular_map.jpg'
  ],
  earthDisplacement: [
    // 优先使用JPG格式的高度贴图
    '/textures/8k_earth_displacement_map.jpg',
    '/textures/8k_earth_displacement.jpg',
    '/textures/8k_earth_displacement_map.png',
    '/textures/2k_earth_displacement_map.jpg',
    '/textures/2k_earth_displacement.jpg',
    '/textures/2k_earth_displacement_map.png'
  ],
  earthClouds: [
    '/textures/8k_earth_clouds.webp',
    '/textures/2k_earth_clouds.webp',
    '/textures/2k_earth_clouds.jpg'
  ],
  
  // 月球贴图
  moon: [
    '/textures/1k_moon.webp',
    '/textures/2k_moon.webp',
    '/textures/2k_moon.jpg'
  ],
  moonNormal: [
    '/textures/2k_moon_normal.jpg'
  ],
  moonDisplacement: [
    '/textures/2k_moon_displacement.webp',
    '/textures/2k_moon_displacement.jpg',
    '/textures/moon_height_2k.jpg',
    '/textures/moon_height_2048x1024.jpg',
    '/textures/moon_height.jpg'
  ],
  
  // 星空贴图
  starsMilky: [
    '/textures/8k_stars_milky_way.webp',
    '/textures/2k_stars_milky_way.jpg'
  ]
};

// On a qualified device this replaces the 2K color base without increasing
// GPU storage. If decoding fails, allow the original 2K files to take over.
const BASE_NIGHT_PATHS = [COMPACT_NIGHT, ...TEXTURE_PATHS.earthNight.filter(path => textureTier(path) === 2048)];
// Keep the compact 4K base on a failed 8K upgrade. A second 4K color
// atlas would quadruple GPU storage without adding spatial detail.
const NIGHT_UPGRADE = [NIGHT_LUMA];
const CLOSEUP_NIGHT_PATHS = [NIGHT_LUMA, '/textures/4k_earth_nightmap.webp'];
// Desktop detail mode already stages general maps up to 8K. Use the same
// single-channel radiance there, keeping the existing RGB fallback order.
const DETAIL_NIGHT_PATHS = [NIGHT_LUMA, ...TEXTURE_PATHS.earthNight];

const CLOSEUP_WATER_PATHS = [WATER_MASK];
const CLOSEUP_DAY_PATHS = ['/textures/4k_earth_daymap.webp'];
// Neighboring strips overlap by 45°. The original global day map remains
// visible outside the strip and during any failed or delayed request.
const DAY_STRIPS = Array.from({ length: 8 }, (_, band) =>
  [`/textures/4k_earth_daystrip_${band}.webp`, ...CLOSEUP_DAY_PATHS]);
const CLOSEUP_CLOUD_PATHS = ['/textures/4k_earth_clouds.webp'];

export function useTextureLoader(config: {
  useTextures: boolean; useClouds?: boolean; useMilkyWay?: boolean; useMoon?: boolean;
  loadMoonFallbackDetails?: boolean; moonTerrainReady?: boolean; stagedLowFirst?: boolean; maxSize?: number; anisotropy?: number;
  closeupNightMaxSize?: number; scalarMaps?: boolean; closeupDay?: boolean; cloudAnisotropy?: number;
  stripLongitude?: number; compactNight?: boolean; useNightLights?: boolean;
}) {
  const enabled = !!config.useTextures;
  const options = { maxSize: config.maxSize, anisotropy: config.anisotropy, staged: config.stagedLowFirst };
  const baseOptions = { ...options, delayMs: 5000, retryOnOnline: true };
  const earthMap = useManagedTexture(TEXTURE_PATHS.earthDay, enabled, { ...baseOptions, priority: 0 });
  const moonEnabled = enabled && config.useMoon !== false;
  const moonMap = useManagedTexture(TEXTURE_PATHS.moon, moonEnabled, {
    ...baseOptions, priority: 0, pauseUpgrade: config.moonTerrainReady,
  });
  // 128×64 from 1k_earth_daymap.webp and 64×32 from 1k_moon.webp.
  const earthPreview = usePreviewMap(earthPreviewUrl, enabled);
  const moonPreview = usePreviewMap(moonPreviewUrl, moonEnabled);
  const previewReady = (!enabled || !!earthMap || earthPreview !== undefined)
    && (!moonEnabled || !!moonMap || moonPreview !== undefined);
  const baseReady = !!earthMap && (!moonEnabled || !!moonMap);
  const baseMapsReady = !enabled || baseReady;
  const closeupNightEnabled = enabled && (config.closeupNightMaxSize ?? 0) > (config.maxSize ?? 8192);
  // The compact base already covers daytime close-ups. Skip the duplicate
  // color download and keep it visible until any 8K upgrade is ready.
  const needsUpgrade = closeupNightEnabled && !(config.compactNight && config.closeupNightMaxSize === 4096);
  const omitLights = config.useNightLights === false;
  const closeupNight = useManagedTexture(config.compactNight ? NIGHT_UPGRADE : CLOSEUP_NIGHT_PATHS, needsUpgrade, {
    maxSize: config.closeupNightMaxSize, anisotropy: config.anisotropy, priority: 12,
    exclusive: true, optional: true, reuseOnly: omitLights,
  });
  const nightPaths = config.compactNight ? BASE_NIGHT_PATHS
    : config.scalarMaps && config.maxSize === 8192 ? DETAIL_NIGHT_PATHS : TEXTURE_PATHS.earthNight;
  const baseNight = useManagedTexture(nightPaths, enabled && !closeupNight, {
    ...(config.compactNight ? { maxSize: 4096, anisotropy: config.anisotropy } : options),
    priority: 1, reuseOnly: omitLights,
  });
  const earthNight = omitLights ? null : closeupNight ?? baseNight;
  // Earth derives its surface normals from DEM; the normal-map shader branch is disabled.
  const earthNormal = null;
  const earthDisplacement = useManagedTexture(TEXTURE_PATHS.earthDisplacement, enabled && baseReady, { ...options, priority: 1 });
  // Upgrade one layer at a time. Keep the base scene usable during download or failure.
  const daylightDetail = closeupNightEnabled && baseReady && !!config.closeupDay;
  // A 4096×2048 R8 coast and a 2048×1024 RGBA mask both occupy 8 MiB
  // before mipmaps. On balanced devices load the former directly by day.
  // Reuse it for moonlight across a change of date without making a cold
  // night request, or retaining any additional atlas.
  const compactCoast = enabled && baseReady && !!config.compactNight && !!config.scalarMaps;
  const directCoast = compactCoast && !!config.closeupDay;
  const [coastMissing, setCoastMissing] = React.useState(false);
  const [coastSlow, setCoastSlow] = React.useState(false);
  const coastDetail = useManagedTexture(CLOSEUP_WATER_PATHS, compactCoast || (daylightDetail && !!config.scalarMaps), {
    maxSize: 4096, anisotropy: config.anisotropy, priority: compactCoast ? 2 : 15, exclusive: !compactCoast,
    reuseOnly: compactCoast && !directCoast, optional: compactCoast, onUnavailable: setCoastMissing,
  });
  React.useEffect(() => {
    setCoastSlow(false);
    if (!directCoast || coastDetail || coastMissing) return;
    // Do not leave the sea without a reflection for the entire 15s timeout.
    const timer = setTimeout(() => setCoastSlow(true), 1200);
    return () => clearTimeout(timer);
  }, [directCoast, coastDetail, coastMissing]);
  const baseSpecular = useManagedTexture(TEXTURE_PATHS.earthSpecular, enabled && baseReady && !coastDetail, {
    ...options, priority: 2, reuseOnly: directCoast && !coastMissing && !coastSlow,
  });
  const earthSpecular = coastDetail ?? baseSpecular;
  const stripIndex = config.stripLongitude === undefined ? -1 : Math.round((config.stripLongitude + 180) / 45) % 8;
  const closeupDay = useManagedTexture(DAY_STRIPS[stripIndex] ?? CLOSEUP_DAY_PATHS, daylightDetail,
    { ...options, maxSize: 4096, priority: 13, exclusive: true });
  // Derive the center from the texture actually decoded, even if the user
  // changed location while the old request was finishing.
  const band = DAY_STRIPS.findIndex(([path]) => path === closeupDay?.name);
  const earthDayStrip = band >= 0 && closeupDay ? { texture: closeupDay, centerU: band / 8 } : undefined;
  const cloudDetail = useManagedTexture(CLOSEUP_CLOUD_PATHS, daylightDetail && !!config.useClouds,
    { maxSize: 4096, anisotropy: config.cloudAnisotropy ?? options.anisotropy, priority: 14, exclusive: true });
  const baseClouds = useManagedTexture(TEXTURE_PATHS.earthClouds, enabled && baseReady && !!config.useClouds && !cloudDetail,
    { ...options, anisotropy: config.cloudAnisotropy ?? options.anisotropy, priority: 2 });
  const earthClouds = cloudDetail ?? baseClouds;
  const moonDetailsEnabled = moonEnabled && baseReady && !!config.loadMoonFallbackDetails;
  const moonNormalMap = useManagedTexture(TEXTURE_PATHS.moonNormal, moonDetailsEnabled, { ...options, priority: 3 });
  const moonDisplacementMap = useManagedTexture(TEXTURE_PATHS.moonDisplacement, moonDetailsEnabled, { ...options, priority: 2 });
  const starsMilky = useManagedTexture(TEXTURE_PATHS.starsMilky, enabled && !!config.useMilkyWay, { ...options, priority: 3 });
  React.useEffect(() => {
    const progress = { loaded: Number(!!earthMap) + Number(moonEnabled && !!moonMap), total: moonEnabled ? 2 : 1 };
    (window as any).__lubirthAssetProgress = progress;
    (window as any).__lubirthAssetsReady = baseMapsReady;
    window.dispatchEvent(new CustomEvent('lubirth:asset-progress', { detail: progress }));
    if (baseMapsReady) {
      window.dispatchEvent(new CustomEvent('lubirth:assets-ready'));
    }
  }, [earthMap, moonMap, moonEnabled, baseMapsReady]);
  const globalDay = earthDayStrip ? earthMap : closeupDay ?? earthMap;
  return { baseMapsReady, previewReady, earthDayStrip, earthMap: enabled ? globalDay ?? earthPreview : null,
    earthNight, earthNormal, earthSpecular, earthDisplacement, earthClouds,
    moonMap: moonEnabled ? moonMap ?? moonPreview : null, moonNormalMap, moonDisplacementMap, starsMilky };
}
