import React, { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { weatherGLSL, cloudShellFragment, type CloudShell } from './cloudShell';
import { createCloudRelief } from './cloudRelief';
import { nightRadianceGLSL } from './earthSurfaceKernels';
import { useEarthSurfaceCache } from './useEarthSurfaceCache';
import { logger } from '../../../../utils/logger';

// 共享的 1x1 纹理占位，避免 WebGL 报错（无图像数据）
const SOLID = (() => {
  const make = (r: number, g: number, b: number, linear = false) => {
    const data = new Uint8Array([r, g, b, 255]);
    const tex = new THREE.DataTexture(data, 1, 1);
    tex.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  return {
    white: make(255, 255, 255),
    black: make(0, 0, 0),
    neutralNormal: make(128, 128, 255, true), // 线性空间
    zeroLinear: make(0, 0, 0, true),
  } as const;
})();

// Async texture upgrades can swap a material between two renders. Seed the
// replacement with the same Moon, weather and drift as the presented frame.
function syncCloudSurface(material: THREE.ShaderMaterial, shell?: CloudShell, map?: THREE.Texture | null) {
  if (!shell) return;
  const { cloudShadowMap, weather, moonHaze, cloudField } = material.uniforms;
  cloudShadowMap.value = map ?? SOLID.white;
  weather.value.set(...shell.weather);
  moonHaze.value.set(...shell.moon);
  cloudField.value.set(Math.max(.0001, shell.height), map ? shell.strength * 8 : 0, shell.drift.current);
}

// 地球组件 - 完整移植earthDNMaterial着色器，移除分层渲染
export function Earth({ 
  position, 
  size, 
  lightDirection, 
  tiltDeg, 
  yawDeg,
  autoRotate = false,
  segments = 144,
  useTextures,
  lightColor,
  sunIntensity,
  terminatorSoftness,
  nightIntensity,
  shininess,
  specStrength,
  broadStrength,
  specFresnelK = 1.8,
  // 法线贴图控制
  useNormalMap = true,
  normalMapStrength = 0.8,
  normalFlipY = true,
  normalFlipX = false,
  // 高度置换控制（相对地球半径比例）
  displacementScaleRel = 0.0,
  displacementMid = 0.5,
  displacementContrast = 1.0,
  // 新增：地球材质色温和亮度控制
  earthLightTempK = 5600,
  earthLightIntensity = 1.0,
  nightFalloff = 1.6,
  dayAmbient = 0.02,
  dayDiffuseMax = 1.0,
  dayDiffuseGamma = 1.0,
  terminatorLift = 0.01,
  terminatorTint = [1.0, 0.85, 0.75, 0.1],
  nightEarthMapIntensity = 0.3,
  nightEarthMapHue = 200,
  nightEarthMapSaturation = 1.0,
  nightEarthMapLightness = 1.0,
  nightHemisphereBrightness = 1.0,
  dayEarthMapHue = 200,
  dayEarthMapSaturation = 0.30,
  dayEarthMapLightness = 0.30,
  nightGlowBlur = 0.015,
  nightGlowOpacity = 0.60,
  // 大气弧光参数
  rimStrength = 1.46,
  rimWidth = 0.50,
  rimHeight = 0.01,
  rimRadius = 0.005,
  haloWidth = 0.01,
  // 阴影与云影
  receiveShadows = false,
  cloudShadowMap,
  cloudShadowStrength = 0.4,
  enableCloudShadow = false,
  cloudShell,
  // DEM地形参数
  demNormalStrength = 3.0,
  demNormalWeight = 0.05,
  // Debug参数
  debugMode = 0,
  // 地形阴影(AO)参数
  aoHeightThreshold = 0.02,
  aoDistanceAttenuation = 2.0,
  aoMaxOcclusion = 0.3,
  aoSmoothFactor = 0.5,
  // 地形投影(方向性)参数
  enableDirectionalShadow = true,
  directionalShadowStrength = 1.0,
  directionalShadowSoftness = 0.5,
  directionalShadowSharpness = 2.0,
  directionalShadowContrast = 1.5,
  // 纹理参数 - 从父组件传入
  earthMap,
  earthDayStrip,
  earthNight,
  earthNormal,
  earthSpecular,
  earthDisplacement,
  onDrawn,
  children,
}: {
  position: [number, number, number];
  size: number;
  lightDirection: THREE.Vector3;
  tiltDeg: number;
  yawDeg: number;
  autoRotate?: boolean;
  segments?: number;
  useTextures: boolean;
  lightColor: THREE.Color;
  sunIntensity: number;
  terminatorSoftness: number;
  nightIntensity: number;
  shininess: number;
  specStrength: number;
  broadStrength: number;
  specFresnelK?: number;
  // 法线贴图控制
  useNormalMap?: boolean;
  normalMapStrength?: number;
  normalFlipY?: boolean;
  normalFlipX?: boolean;
  // 高度置换控制
  displacementScaleRel?: number;
  displacementMid?: number;
  displacementContrast?: number;
  // 新增：地球材质色温和亮度控制
  earthLightTempK?: number;
  earthLightIntensity?: number;
  nightFalloff?: number;
  dayAmbient?: number;
  dayDiffuseMax?: number;
  dayDiffuseGamma?: number;
  terminatorLift?: number;
  terminatorTint?: [number, number, number, number];
  nightEarthMapIntensity?: number;
  nightEarthMapHue?: number;
  nightEarthMapSaturation?: number;
  nightEarthMapLightness?: number;
  nightHemisphereBrightness?: number;
  dayEarthMapHue?: number;
  dayEarthMapSaturation?: number;
  dayEarthMapLightness?: number;
  nightGlowBlur?: number;
  nightGlowOpacity?: number;
  // 大气弧光参数
  rimStrength?: number;
  rimWidth?: number;
  rimHeight?: number;
  rimRadius?: number;
  haloWidth?: number;
  // 阴影与云影
  receiveShadows?: boolean;
  cloudShadowMap?: THREE.Texture | null | undefined;
  cloudShadowStrength?: number;
  enableCloudShadow?: boolean;
  cloudShell?: CloudShell;
  // DEM地形参数
  demNormalStrength?: number;
  demNormalWeight?: number;
  // Debug参数
  debugMode?: number;
  // 地形投影(AO)参数
  aoHeightThreshold?: number;
  aoDistanceAttenuation?: number;
  aoMaxOcclusion?: number;
  aoSmoothFactor?: number;
  // 地形投影(方向性)参数
  enableDirectionalShadow?: boolean;
  directionalShadowStrength?: number;
  directionalShadowSoftness?: number;
  directionalShadowSharpness?: number;
  directionalShadowContrast?: number;
  // 纹理参数
  earthMap?: THREE.Texture;
  earthDayStrip?: { texture: THREE.Texture; centerU: number };
  earthNight?: THREE.Texture;
  earthNormal?: THREE.Texture;
  earthSpecular?: THREE.Texture;
  earthDisplacement?: THREE.Texture;
  onDrawn?: () => void;
  children?: React.ReactNode;
}) {
  const samples = cloudShell?.samples;
  const hasShell = !!samples;
  const reliefMap = useMemo(() => hasShell ? createCloudRelief() : null, [hasShell]);
  useEffect(() => () => reliefMap?.dispose(), [reliefMap]);
  const rotationRef = React.useRef<THREE.Group>(null);
  React.useLayoutEffect(() => {
    // Panorama animation mutates this group without changing yawDeg. Restore
    // the date's base yaw when it stops, even when the declarative yaw is equal.
    if (!autoRotate && rotationRef.current) {
      rotationRef.current.rotation.set(0, THREE.MathUtils.degToRad(yawDeg), 0);
      rotationRef.current.updateMatrixWorld(true);
    }
  }, [autoRotate, yawDeg]);
  useFrame((_, delta) => {
    if (autoRotate && rotationRef.current) {
      // One turn per hour. Keep the off-limb clouds in the surface's rotating frame.
      rotationRef.current.rotation.y -= Math.min(delta, 0.6) * Math.PI * 2 / 3600;
    }
    if (cloudShell && rotationRef.current) {
      cloudShell.yawTurns = rotationRef.current.rotation.y / (2 * Math.PI);
    }
  }, -0.5);
  // 纹理从父组件传入，不再在这里加载

  // Earth Day/Night 混合着色器 - 完整移植自原Scene.tsx
  const surfaceCacheNeedsHeight = displacementScaleRel !== 0 && !!receiveShadows;
  const surfaceCacheInputsReady = !!earthNight && (!surfaceCacheNeedsHeight || !!earthDisplacement);
  const surfaceCache = useEarthSurfaceCache({
    heightMap: earthDisplacement ?? SOLID.zeroLinear,
    nightMap: earthNight ?? SOLID.black,
    enabled: !!useTextures && surfaceCacheInputsReady,
    aoEnabled: surfaceCacheNeedsHeight && !!earthDisplacement,
    blur: nightGlowBlur,
    heightThreshold: aoHeightThreshold, distanceAttenuation: aoDistanceAttenuation,
    maxOcclusion: aoMaxOcclusion, smoothFactor: aoSmoothFactor,
  });
  const earthDNMaterial = useMemo(() => {
    if (!earthMap) return null;
    
    const hasNight = !!earthNight;
    const hasSpec = !!earthSpecular;
    // 法线贴图需在线性空间
    if (earthNormal) {
      try { (earthNormal as any).colorSpace = THREE.NoColorSpace; (earthNormal as any).needsUpdate = true; } catch {}
    }
    const hasNormal = false; // 禁用传统法线贴图，只使用DEM
    const hasDisp = !!earthDisplacement && (displacementScaleRel ?? 0) !== 0;
    if (earthDisplacement) {
      try { (earthDisplacement as any).colorSpace = THREE.NoColorSpace; (earthDisplacement as any).needsUpdate = true; } catch {}
    }
    
    const material = new THREE.ShaderMaterial({
      lights: true,
      defines: {
        ...(samples ? { CLOUD_SAMPLES: samples } : {}),
        ...(earthMap.image?.width >= 4096 || earthDayStrip ? { DAY_DETAIL: 1 } : {}),
        ...(earthDayStrip ? { DAY_STRIP: 1 } : {}),
        ...(earthNight?.format === THREE.RedFormat ? { NIGHT_LUMA: 1 } : {}),
        ...(earthNight && earthNight.image?.width >= 4096 ? { NIGHT_DETAIL: 1 } : {}),
      },
      uniforms: {
        // Clone mutable light uniforms, but keep textures owned by the loader.
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
        dayMap: { value: earthMap ?? SOLID.white },
        dayStrip: { value: earthDayStrip?.texture ?? null },
        dayStripCenter: { value: earthDayStrip?.centerU ?? 0 },
        nightMap: { value: earthNight ?? SOLID.black },
        surfaceCache: { value: SOLID.black },
        surfaceCacheReady: { value: false },
        specMap: { value: earthSpecular ?? SOLID.black },
        normalMap: { value: hasNormal ? earthNormal : SOLID.neutralNormal },
        displacementMap: { value: hasDisp ? earthDisplacement : SOLID.zeroLinear },
        lightDir: { value: lightDirection.clone() },
        lightColor: { value: lightColor.clone() },
        sunI: { value: sunIntensity },
        dayDiffuseMax: { value: dayDiffuseMax },
        dayDiffuseGamma: { value: dayDiffuseGamma },
        ambient: { value: dayAmbient },
        nightBoost: { value: nightIntensity },
        edge: { value: terminatorSoftness },
        lift: { value: terminatorLift },
        terminatorTint: { value: new THREE.Vector4(...terminatorTint) },
        nightEarthMapIntensity: { value: nightEarthMapIntensity },
        nightEarthMapHue: { value: nightEarthMapHue },
        nightEarthMapSaturation: { value: nightEarthMapSaturation },
        nightEarthMapLightness: { value: nightEarthMapLightness },
        nightHemisphereBrightness: { value: nightHemisphereBrightness },
        nightGlowBlur: { value: nightGlowBlur },
        nightGlowOpacity: { value: nightGlowOpacity },
        hasNight: { value: hasNight ? 1 : 0 },
        hasSpec: { value: hasSpec ? 1 : 0 },
        hasNormal: { value: hasNormal ? 1 : 0 },
        hasDisp: { value: hasDisp ? 1 : 0 },
        specStrength: { value: specStrength },
        shininess: { value: shininess },
        broadStrength: { value: broadStrength },
        broadShiny: { value: 18.0 },
        specFresnelK: { value: specFresnelK },
        nightGamma: { value: 1.1 }, // 固定值
        nightFalloff: { value: nightFalloff },
        normalStrength: { value: normalMapStrength ?? 0.8 },
        normalFlip: { value: new THREE.Vector2(normalFlipX ? -1 : 1, normalFlipY ? -1 : 1) },
        dispScale: { value: (displacementScaleRel ?? 0) * size },
        dispMid: { value: displacementMid ?? 0.5 },
        dispContrast: { value: displacementContrast ?? 1.0 },
        earthRadius: { value: size },
        demTexel: { value: new THREE.Vector2(1 / (earthDisplacement?.image?.width || 1),
          1 / (earthDisplacement?.image?.height || 1)) },
        // 大气弧光参数
        rimStrength: { value: rimStrength },
        rimWidth: { value: rimWidth },
        rimHeight: { value: rimHeight },
        rimRadius: { value: rimRadius },
        haloWidth: { value: haloWidth },
        // 阴影与云影
        enableShadow: { value: receiveShadows ? 1 : 0 },
        cloudShadowMap: { value: cloudShadowMap ?? SOLID.white },
        cloudRelief: { value: reliefMap },
        cloudShadowStrength: { value: cloudShadowStrength ?? 0.4 },
        enableCloudShadow: { value: enableCloudShadow && !!cloudShadowMap ? 1 : 0 },
        weather: { value: new THREE.Vector4() },
        cloudField: { value: new THREE.Vector3() },
        moonHaze: { value: new THREE.Vector4(0, 0, 0, 0) },
        // DEM地形参数 - 只要有高度贴图就启用DEM法线计算
        enableDEMNormal: { value: earthDisplacement ? 1 : 0 },
        demNormalStrength: { value: demNormalStrength },
        demNormalWeight: { value: demNormalWeight },
        enableSelfShadow: { value: (earthDisplacement && receiveShadows) ? 1 : 0 },
        // Debug参数
        debugMode: { value: debugMode },
        // 地形阴影(AO)参数
        aoHeightThreshold: { value: aoHeightThreshold },
        aoDistanceAttenuation: { value: aoDistanceAttenuation },
        aoMaxOcclusion: { value: aoMaxOcclusion },
        aoSmoothFactor: { value: aoSmoothFactor },
        // 地形投影(方向性)参数
        enableDirectionalShadow: { value: enableDirectionalShadow ? 1 : 0 },
        directionalShadowStrength: { value: directionalShadowStrength },
        directionalShadowSoftness: { value: directionalShadowSoftness },
        directionalShadowSharpness: { value: directionalShadowSharpness },
        directionalShadowContrast: { value: directionalShadowContrast },
      },
      vertexShader: `
        #include <common>
        varying vec2 vUv; 
        varying vec3 vNormalW; 
        varying vec3 vViewW;
        varying vec3 vWorldPos;
        varying vec3 vViewPosition; // required by lights system
        uniform sampler2D displacementMap;
        uniform int hasDisp;
        uniform float dispScale;
        uniform float dispMid;
        uniform float dispContrast;
        #ifdef CLOUD_SAMPLES
          ${weatherGLSL}
          uniform vec3 cloudField;
          varying vec2 vWeather;
          varying vec3 vEast;
        #endif

        void main(){
          #ifdef CLOUD_SAMPLES
            vWeather = weatherUV(uv, cloudField.z);
            vEast = mat3(modelMatrix) * vec3(normal.z, 0.0, -normal.x);
          #endif
          vUv = uv;
          vec3 pos = position;
          vec3 nObj = normal;
          float h = 0.5; // 默认高度值
          if (hasDisp == 1 && dispScale != 0.0) {
            h = texture2D(displacementMap, vUv).r;
            // 更保守的高度调整：减少对比度的影响
            float adjustedH = h;
            if (dispContrast != 1.0) {
              // 使用更平滑的曲线，避免极值
              float contrastFactor = min(dispContrast, 3.0); // 限制最大对比度
              adjustedH = clamp((h - dispMid) * contrastFactor + dispMid, 0.0, 1.0);
              // 添加平滑过渡，避免硬边界
              adjustedH = smoothstep(0.0, 1.0, adjustedH);
            }
            // 使用调整后的高度计算位移，但减去中点避免整体偏移
            float d = (adjustedH - 0.5) * dispScale;
            pos += nObj * d;
          }
          vNormalW = normalize(mat3(modelMatrix) * nObj);
          // 手动展开 worldpos/shadowmap 链路，避免 include 带来的重定义问题
          vec3 transformed = pos;
          vec3 transformedNormal = normalize( normalMatrix * nObj );
          vec4 worldPosition = modelMatrix * vec4( transformed, 1.0 );
          vWorldPos = worldPosition.xyz;
          vViewW = normalize(cameraPosition - vWorldPos);
          vec4 mvPosition = viewMatrix * worldPosition;
          vViewPosition = -mvPosition.xyz;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        #include <common>
        #include <lights_pars_begin>
        
        uniform float earthRadius;
        uniform vec2 demTexel;

        // The upright sphere's U and V axes point east and north respectively.
        mat3 terrainFrame(vec3 up) {
          vec3 east = vec3(up.z, 0.0, -up.x);
          east = length(east) > 1e-5 ? normalize(east) : vec3(1.0, 0.0, 0.0);
          return mat3(east, cross(up, east), up);
        }

        // DEM法线计算 - Sobel边缘检测
        vec3 calculateDEMNormal(vec2 uv, sampler2D heightMap, float strength) {
          vec2 texelSize = demTexel;
          
          // Sobel算子
          float h00 = texture2D(heightMap, uv + texelSize * vec2(-1.0, -1.0)).r;
          float h10 = texture2D(heightMap, uv + texelSize * vec2( 0.0, -1.0)).r;
          float h20 = texture2D(heightMap, uv + texelSize * vec2( 1.0, -1.0)).r;
          float h01 = texture2D(heightMap, uv + texelSize * vec2(-1.0,  0.0)).r;
          float h21 = texture2D(heightMap, uv + texelSize * vec2( 1.0,  0.0)).r;
          float h02 = texture2D(heightMap, uv + texelSize * vec2(-1.0,  1.0)).r;
          float h12 = texture2D(heightMap, uv + texelSize * vec2( 0.0,  1.0)).r;
          float h22 = texture2D(heightMap, uv + texelSize * vec2( 1.0,  1.0)).r;
          
          // 计算梯度
          float dx = (h20 - h00) + 2.0 * (h21 - h01) + (h22 - h02);
          float dy = (h02 - h00) + 2.0 * (h12 - h10) + (h22 - h20);
          
          // 降低梯度对比度，避免过度敏感
          dx = sign(dx) * pow(abs(dx), 1.2); // 降低幂次，减少对比度
          dy = sign(dy) * pow(abs(dy), 1.2);
          
          // A flat height field must leave the radial surface normal unchanged.
          return normalize(vec3(-0.5 * strength * vec2(dx, dy), 1.0));
        }

        float calculateDirectionalShadow(vec2 uv, vec3 lightDir, vec3 normal, sampler2D heightMap,
            int steps, float heightScale, float softness, float sharpness, float contrast) {
          vec3 localSun = lightDir * terrainFrame(normal);
          float horizontal = length(localSun.xy);
          float latitudeScale = length(normal.xz);
          if (heightScale <= 0.0 || localSun.z < 0.0 || horizontal < 1e-5 || latitudeScale < 1e-5) return 1.0;

          // Angular distance per texel on an equirectangular map, in local east/north.
          vec2 angularTexel = demTexel * vec2(6.2831853 * latitudeScale, 3.14159265);
          vec2 texels = (localSun.xy / horizontal) / angularTexel;
          float angularStep = 1.0 / length(texels);
          vec2 stepUV = texels * angularStep * demTexel;
          float rise = localSun.z / horizontal;
          float currentHeight = texture2D(heightMap, uv).r;
          float maxBlockage = 0.0;
          for (int i = 1; i <= steps; i++) {
            float arc = float(i) * angularStep;
            // Account for the surface falling away beneath a near-horizontal ray.
            float rayHeight = currentHeight + arc * (rise + 0.5 * arc) / heightScale;
            if (rayHeight >= 1.0) break;
            vec2 sampleUV = uv + stepUV * float(i);
            if (sampleUV.y < 0.0 || sampleUV.y > 1.0) break;
            sampleUV.x = fract(sampleUV.x);
            #if __VERSION__ >= 300
              float sampleHeight = textureLod(heightMap, sampleUV, 0.0).r;
            #else
              float sampleHeight = texture2D(heightMap, sampleUV).r;
            #endif

            // 如果地形高于光线高度，产生阴影
            if (sampleHeight > rayHeight) {
              float heightDiff = sampleHeight - rayHeight;
              float distanceFactor = 1.0 - (float(i) / float(steps)); // 距离衰减
              
              // 使用锐利度参数增强边缘对比
              float edgeSharpness = pow(heightDiff, sharpness);
              float blockage = edgeSharpness * distanceFactor * softness * 15.0; // 增强阴影强度
              
              maxBlockage = max(maxBlockage, blockage);
            }
          }
          
          // 应用法线方向权重 - 背光面阴影更强
          float normalFactor = max(0.0, dot(normal, lightDir));
          float shadowFactor = 1.0 - smoothstep(0.0, 1.0, normalFactor); // 背光面更暗
          
          // 应用对比度参数
          float shadow = 1.0 - clamp(maxBlockage * shadowFactor, 0.0, 0.8); // 限制最大阴影强度
          shadow = pow(shadow, 1.0 / contrast); // 应用对比度：值越小对比度越强
          
          return max(shadow, 0.15); // 确保最小亮度
        }
        
        uniform sampler2D dayMap;
        #ifdef DAY_STRIP
          uniform sampler2D dayStrip;
          uniform float dayStripCenter;
        #endif
        uniform sampler2D nightMap;
        uniform sampler2D surfaceCache;
        uniform bool surfaceCacheReady;
        uniform sampler2D specMap; 
        uniform sampler2D normalMap;
        uniform sampler2D displacementMap;
        uniform int hasDisp;
        uniform float dispScale;
        uniform float dispMid;
        uniform float dispContrast;
        uniform int enableShadow;
        uniform sampler2D cloudShadowMap;
        uniform float cloudShadowStrength;
        uniform int enableCloudShadow;
        // DEM地形参数
        uniform int enableDEMNormal;
        uniform float demNormalStrength;
        uniform float demNormalWeight;
        uniform int enableSelfShadow;
        uniform int debugMode;
        // 地形阴影(AO)参数
        uniform float aoHeightThreshold;
        uniform float aoDistanceAttenuation;
        uniform float aoMaxOcclusion;
        uniform float aoSmoothFactor;
        // 地形投影(方向性)参数
        uniform int enableDirectionalShadow;
        uniform float directionalShadowStrength;
        uniform float directionalShadowSoftness;
        uniform float directionalShadowSharpness;
        uniform float directionalShadowContrast;
        uniform vec3 lightDir; 
        uniform vec3 lightColor; 
        uniform float sunI;
        uniform float dayDiffuseMax;
        uniform float dayDiffuseGamma;
        uniform float ambient; 
        uniform float nightBoost; 
        uniform float edge; 
        uniform float lift; 
        uniform vec4 terminatorTint;
        uniform float nightEarthMapIntensity;
        uniform float nightEarthMapHue;
        uniform float nightEarthMapSaturation;
        uniform float nightEarthMapLightness;
        uniform float nightHemisphereBrightness;
        uniform float nightGlowBlur;
        uniform float nightGlowOpacity;
        uniform float nightFalloff; 
        uniform int hasNight;
        
        // HSL to RGB conversion
        vec3 hslToRgb(float h, float s, float l) {
          h = h / 360.0;
          float c = (1.0 - abs(2.0 * l - 1.0)) * s;
          float x = c * (1.0 - abs(mod(h * 6.0, 2.0) - 1.0));
          float m = l - c / 2.0;
          vec3 rgb;
          if (h < 1.0/6.0) rgb = vec3(c, x, 0.0);
          else if (h < 2.0/6.0) rgb = vec3(x, c, 0.0);
          else if (h < 3.0/6.0) rgb = vec3(0.0, c, x);
          else if (h < 4.0/6.0) rgb = vec3(0.0, x, c);
          else if (h < 5.0/6.0) rgb = vec3(x, 0.0, c);
          else rgb = vec3(c, 0.0, x);
          return rgb + m;
        }
        
        // 高质量高斯模糊采样 - 自适应核大小

        uniform int hasSpec; 
        uniform int hasNormal;
        uniform float specStrength; 
        uniform float shininess; 
        uniform float broadStrength; 
        uniform float broadShiny;
        uniform float specFresnelK; 
        uniform float nightGamma;
        uniform float normalStrength;
        uniform vec2 normalFlip; // xy = (-1 or 1)
        // 大气弧光参数
        uniform float rimStrength;
        uniform float rimWidth;
        uniform float rimHeight;
        uniform float rimRadius;
        uniform float haloWidth;
        
        varying vec2 vUv; 
        varying vec3 vNormalW; 
        varying vec3 vViewW;
        varying vec3 vWorldPos;
        
        ${cloudShellFragment}
        ${nightRadianceGLSL}

        void main(){
          // 基础法线
          vec3 radialNormal = normalize(vNormalW);
          vec3 viewDir = normalize(vViewW);
          vec3 sunDir = normalize(lightDir);
          float viewCosine = clamp(dot(radialNormal, viewDir), 0.0, 1.0);
          vec3 n = radialNormal;
          // 传统法线贴图已禁用，只使用DEM法线
          if (false) { // 永远不执行传统法线贴图逻辑
            // 使用世界空间位置导数构建切线
            vec3 dp1 = dFdx(vWorldPos);
            vec3 dp2 = dFdy(vWorldPos);
            vec2 duv1 = dFdx(vUv);
            vec2 duv2 = dFdy(vUv);
            vec3 t = normalize(dp1 * duv2.y - dp2 * duv1.y);
            vec3 b = normalize(cross(n, t));
            mat3 tbn = mat3(t, b, n);
            vec3 nm = texture2D(normalMap, vUv).xyz * 2.0 - 1.0;
            nm.xy *= normalFlip; // 处理贴图坐标系差异
            vec3 nMapped = normalize(tbn * nm);
            n = normalize(mix(n, nMapped, clamp(normalStrength, 0.0, 2.0)));
          }
          
          // DEM法线计算 - 基于高度贴图的地形法线
          if (enableDEMNormal == 1) {
            vec3 demNormal = calculateDEMNormal(vUv, displacementMap, demNormalStrength);
            vec3 demNormalWorld = terrainFrame(n) * demNormal;

            // 混合DEM法线与现有法线
            n = normalize(mix(n, demNormalWorld, demNormalWeight));
          }
          float ndl = dot(n, sunDir);
          float noise = fract(sin(dot(vUv, vec2(12.9898,78.233))) * 43758.5453);
          float ndl_d = ndl + (noise - 0.5) * edge * 0.055;
          float f = smoothstep(-edge, edge, ndl_d);
          float dayW = f;
          
          // Let the mip filter handle the oblique footprint. Use the same
          // shoreline in highlight, terrain shading and surface-color blends.
          float nearView = smoothstep(.10, .52, viewCosine);
          float surfaceBias = mix(.14, -.56, nearView);
          vec3 baseDay = texture2D(dayMap, vUv, surfaceBias).rgb;
          vec3 dayTex = baseDay;
          #ifdef DAY_STRIP
            // Wrap in geographic space before scaling into the 90° strip.
            // At the date line both halves sample the same interior column.
            float deltaU = fract(vUv.x - dayStripCenter + .5) - .5;
            float detailWeight = 1.0 - smoothstep(.095, .123, abs(deltaU));
            vec2 localUV = vec2(.5 + 4.0 * deltaU, vUv.y);
            dayTex = mix(baseDay, texture2D(dayStrip, localUV, surfaceBias).rgb, detailWeight);
          #endif
          float dayLight = max(ndl, 0.0);
          float waterMask = hasSpec == 1 ? texture2D(specMap, vUv, .16 * (1.0 - nearView)).r : 0.0;
          float water = smoothstep(.08, .92, waterMask);
          float shadowMask = 1.0;
          // 暂时禁用WebGL阴影系统，使用DEM自阴影替代
          // if (enableShadow == 1) {
          //   shadowMask = 0.8; // 简单的全局阴影减弱
          // }
          
          // 地形阴影系统：AO + 方向性投影（独立工作）
          float aoShadow = 1.0;
          float directionalShadow = 1.0;
          
          // 地形阴影(AO) - 环境遮蔽，独立计算
          if (enableSelfShadow == 1) {
            aoShadow = surfaceCacheReady ? texture2D(surfaceCache, vUv).a : 1.0;
            aoShadow = mix(1.0, aoShadow, 2.0);
          }
          
          // 地形投影(方向性) - 基于光照方向，独立计算
          if (enableDirectionalShadow == 1 && hasDisp == 1) {
            directionalShadow = calculateDirectionalShadow(vUv, sunDir, radialNormal, displacementMap, 16, dispScale / earthRadius, directionalShadowSoftness, directionalShadowSharpness, directionalShadowContrast);
            directionalShadow = mix(1.0, directionalShadow, directionalShadowStrength);
          }
          
          // 组合阴影效果：相乘模式，两种阴影可以同时存在
          float terrainShadow = mix(clamp(aoShadow * directionalShadow, 0.0, 1.0), 1.0, water);
          float cloudShadow = 1.0;
          float nightTransmission = 1.0;
          #ifdef CLOUD_SAMPLES
            vec4 clouds = cloudColumn(radialNormal, viewDir, sunDir, cloudShadow, nightTransmission);
          #else
            if (enableCloudShadow == 1) {
              float coverage = texture2D(cloudShadowMap, vUv).r;
              cloudShadow -= cloudShadowStrength * coverage;
              nightTransmission = 1.0 - .85 * smoothstep(.025, .58, coverage);
            }
          #endif
          float sunHeight = dot(radialNormal, sunDir);
          float waterLight = max(sunHeight, 0.0);
          float lightFactor = mix(dayLight, waterLight, water) * sunI * shadowMask * cloudShadow * terrainShadow;
          // A方案：日面漫反射顶亮控制
          if (dayDiffuseGamma != 1.0) {
            lightFactor = pow(max(lightFactor, 0.0), max(dayDiffuseGamma, 0.0001));
          }
          if (dayDiffuseMax > 0.0) {
            lightFactor = min(lightFactor, dayDiffuseMax);
          }
          float dusk = 1.0 - smoothstep(0., .23, abs(sunHeight + .015));
          // Preserve mapped shelf and sediment colors. Keep the uniform
          // open-ocean part of the atlas subdued and let reflected sky vary it.
          float coastalTint = smoothstep(.30, .82, dayTex.g / max(dayTex.b, .022));
          vec3 waterAlbedo = dayTex * mix(vec3(.80, .97, .76), vec3(.94, 1.13, .98), coastalTint);
          waterAlbedo += vec3(.017, .040, .052);
          vec3 landTex = dayTex;
          #ifdef DAY_DETAIL
            #ifdef DAY_STRIP
              vec3 localMean = baseDay;
            #else
              vec3 localMean = texture2D(dayMap, vUv, surfaceBias + 1.75).rgb;
            #endif
            vec3 relief = clamp((dayTex - localMean) * .36, -.13 * dayTex, .17 * dayTex);
            landTex += relief * nearView * (1.0 - smoothstep(.03, .52, waterMask));
          #endif
          vec3 land = mix(landTex, vec3(dot(landTex, vec3(.2126, .7152, .0722))), .22);
          // Lift the toe for dark foliage without bleaching sand or ice.
          land += .115 * sqrt(max(land, vec3(0.))) * (1.0 - smoothstep(.05, .40, land.g));
          vec3 dayAlbedo = mix(land, waterAlbedo, water);
          vec3 dayCol = dayAlbedo * (lightFactor + ambient) * lightColor * dayW;
          dayCol *= mix(vec3(1.), vec3(1.06, .99, .92), dusk);
          
          // 终止线软化 + 夜景随距离衰减
          float nightW = pow(1.0 - f, nightFalloff);
          float rim = 1.0 - smoothstep(0.0, edge*1.5, abs(ndl));
          
          vec3 nightCol = vec3(0.0);
          vec3 nightGlowCol = vec3(0.0);
          if (hasNight == 1) {
            float cityNight = 1.0 - smoothstep(-.12, .025, sunHeight);
          #ifdef NIGHT_LUMA
            const float closeBias = -.48;
          #else
            const float closeBias = -1.13;
          #endif
            float lightBias = mix(-.22, closeBias, smoothstep(.05, .38, viewCosine));
            float radiance = nightRadiance(texture2D(nightMap, vUv, lightBias).rgb);
          #ifdef NIGHT_DETAIL
            float localMean = nightRadiance(texture2D(nightMap, vUv, lightBias + 2.0).rgb);
            // Keep the atlas's individual light peaks and dark spaces between them.
            float detail = clamp((radiance - localMean) * 1.24, -.68 * radiance, .58 * radiance);
            radiance += detail * smoothstep(.07, .28, viewCosine);
          #endif
            // At low elevation the longer air path attenuates distant
            // sources, especially their cooler component. Preserve dark gaps.
            float lightSignal = smoothstep(.0026, .011, radiance) * pow(max(radiance, .001), nightGamma);
            float emitted = lightSignal * nightW * nightBoost * cityNight;
            float range = 1.0 - smoothstep(.0, .31, viewCosine);
            float core = 1.0 - exp(-1.38 * emitted);
            vec3 cityTint = mix(vec3(1.0, .365, .083), vec3(1.0, .825, .52), smoothstep(.16, 2.92, emitted));
            vec3 extinction = mix(vec3(1.0), vec3(.75, .61, .46), range);
            nightCol = cityTint * core * nightTransmission * extinction;

            if (nightGlowBlur > 0.0 && nightGlowOpacity > 0.0) {
              float glowLuma = surfaceCacheReady ? texture2D(surfaceCache, vUv).r : 0.0;
              // Broad halos come from the blurred source map, including over
              // adjacent unlit pixels. Limit them so valleys stay distinct.
            #ifdef NIGHT_DETAIL
              // Mix in a tighter halo so tiny coastal villages do not inherit
              // the square footprint of the coarser surface cache.
              glowLuma = mix(glowLuma, localMean, .70 * smoothstep(.035, .31, viewCosine));
            #endif
              float glow = pow(max(glowLuma - .0015, 0.), .75) / (1. + 2.6 * glowLuma);
              float nightGlowW = pow(1.0 - f, max(nightFalloff * .30, .20));
              // A small fraction of the glow can scatter through cloud cover.
              float glowTransmission = mix(.20, 1.0, nightTransmission);
              nightGlowCol = vec3(1.0, .39, .105) * glow * nightGlowW * nightBoost
                * nightGlowOpacity * cityNight * .82 * glowTransmission * extinction;
            }

            // 应用夜半球整体明度控制
            nightCol *= nightHemisphereBrightness;
            nightGlowCol *= nightHemisphereBrightness;
          }
          
          // 月光下地球贴图叠加：在夜半球叠加正常地球贴图，降低亮度
          vec3 nightEarthCol = vec3(0.0);
          if (nightEarthMapIntensity > 0.0) {
            // 使用HSL调整，模拟月光效果
            vec3 moonTint = hslToRgb(nightEarthMapHue, nightEarthMapSaturation, nightEarthMapLightness);
            // 使用更宽的夜半球权重，确保月光效果可见
            float nightEarthW = pow(1.0 - f, max(nightFalloff * 0.5, 0.3));
            float surfaceLuma = dot(dayTex, vec3(.2126, .7152, .0722));
            vec3 nightAlbedo = mix(dayTex, vec3(surfaceLuma), .50);
            // A dim ambient floor keeps coastlines readable. Only the extra
            // reflected light follows lunar elevation, phase and Earth's shadow.
            float surfaceLight = 1.0;
            #ifdef CLOUD_SAMPLES
              surfaceLight = mix(.26, 1.0, moonlightAt(radialNormal));
            #endif
            nightAlbedo /= 1.0 + 1.9 * surfaceLuma;
            nightEarthCol = nightAlbedo * nightEarthMapIntensity * moonTint * nightEarthW * surfaceLight;
            // 应用夜半球整体明度控制
            nightEarthCol *= nightHemisphereBrightness * (1.26 - .63 * water);
            nightEarthCol += vec3(.002, .005, .012) * nightEarthW * nightEarthMapIntensity;
          }
          
          // Low-frequency roughness modulates sky reflection across large
          // stretches of open water. Sample in geographic space, not cloud UV.
          float seaRoughness = 0.;
          #ifdef CLOUD_SAMPLES
            seaRoughness = texture2D(cloudRelief, vUv * vec2(8., 4.), 1.).r - .5;
          #endif
          // 日侧高光（仅日面，受specMap影响）
          vec3 specCol = vec3(0.0);
          if (waterLight > 0.0 && water > .001) {
            vec3 reflectedSun = reflect(-sunDir, radialNormal);
            float alignedReflection = max(dot(reflectedSun, viewDir), 0.0);
            float s1 = pow(alignedReflection, shininess);
            float s2 = pow(alignedReflection, broadShiny);
            float specLight = sunI * shadowMask * cloudShadow * smoothstep(0.0, 0.06, sunHeight);
            
            // 菲涅尔效果：高光随观察角增强
            float fresnel = 1.0;
            if (specFresnelK > 0.0) {
              // Water retains a small reflection face-on; grazing angles reflect more sky/sun.
              fresnel = 0.10 + 0.90 * pow(1.0 - viewCosine, specFresnelK);
            }
            
            float glint = (s1 * specStrength + s2 * broadStrength) * specLight * fresnel;
            glint *= 1.0 - seaRoughness * .62;
            specCol = lightColor * water * glint / (1.0 + .65 * glint);
            float skyReflection = .23 + .77 * pow(1. - viewCosine, 1.85);
            skyReflection *= max(.42, 1.0 + 1.36 * seaRoughness);
            float reflectedSkySun = .75 + .25 * alignedReflection * alignedReflection;
            specCol += vec3(.14, .26, .39) * water * skyReflection * reflectedSkySun
              * sqrt(waterLight) * mix(.53, 1.0, cloudShadow);
          }
          
          // 在终止线附近做少量亮度提拉，便于手动调节"太暗"情况
          vec3 liftCol = vec3(lift) * rim;
          
          // 终止线暖色调效果
          vec3 tintCol = vec3(0.0);
          if (terminatorTint.a > 0.0) {
            float tintZone = 1.0 - smoothstep(0.0, edge * 2.0, abs(ndl));
            vec3 warmTint = terminatorTint.rgb * terminatorTint.a;
            tintCol = warmTint * tintZone;
          }
          
          // 大气弧光效果 - 优化渐变
          float fresnel = 1.0 - viewCosine;
          
          // 多层渐变效果：内层锐利，外层柔和
          float innerRim = pow(fresnel, max(rimWidth * 1.5, 0.8));
          float outerRim = pow(fresnel, max(rimWidth * 0.8, 0.3));
          
          // 组合渐变：内层更亮，外层更柔和
          float rimEffect = (innerRim * 0.7 + outerRim * 0.3) * rimStrength;
          
          // 根据光照方向调整弧光强度（昼侧更亮，夜侧更柔和）
          float dayNightRim = .098 + .55 * max(sunHeight, 0.) + .09 * dusk;
          rimEffect *= dayNightRim;
          
          // 渐变颜色：从边缘的亮蓝到中心的深蓝
          vec3 innerColor = mix(vec3(.46, .72, .95), vec3(.68, .80, .88), dusk * .68);
          vec3 outerColor = vec3(.11, .27, .51);
          vec3 rimTint = mix(outerColor, innerColor, innerRim);
          vec3 rimColor = rimTint * rimEffect;
          
          vec3 finalColor = dayCol + nightEarthCol + liftCol + specCol + tintCol;
          #ifdef CLOUD_SAMPLES
            finalColor = finalColor * (1.0 - clouds.a) + clouds.rgb;
            rimColor *= 1.0 - 0.44 * smoothstep(0.0, 0.8, ndl);
            rimColor *= 1.0 - 0.45 * clouds.a;
          #endif
          // Haze grows with the air column but remains bounded at the curved limb.
          float slant = .15 / (viewCosine + sqrt(viewCosine * viewCosine + .0225));
          float airPath = smoothstep(.04, .64, slant);
          float sunlitAir = smoothstep(-.075, .38, sunHeight);
          vec3 airTint = mix(vec3(.013, .026, .058), vec3(.50, .68, .88), sunlitAir);
          airTint = mix(airTint, vec3(.17, .24, .34), dusk * .25);
          // A low, continuous veil of scattered light reaches the near ocean as well.
          float airOpacity = airPath * mix(.10, .48, sunlitAir) + .16 * sunlitAir * min(slant, .46);
          finalColor = mix(finalColor + nightCol + nightGlowCol, airTint, airOpacity);
          finalColor += rimColor;
          
          // Debug模式：显示高度信息
          if (debugMode == 1) {
            float currentHeight = texture2D(displacementMap, vUv).r;
            gl_FragColor = vec4(vec3(currentHeight), 1.0); // 纯高度信息
          } else if (debugMode == 2) {
            float currentHeight = texture2D(displacementMap, vUv).r;
            // 显示调整后的高度（使用与vertex shader相同的逻辑）
            float adjustedHeight = currentHeight;
            if (dispContrast != 1.0) {
              float contrastFactor = min(dispContrast, 3.0);
              adjustedHeight = clamp((currentHeight - dispMid) * contrastFactor + dispMid, 0.0, 1.0);
              adjustedHeight = smoothstep(0.0, 1.0, adjustedHeight);
            }
            gl_FragColor = vec4(vec3(adjustedHeight), 1.0);
          } else if (debugMode == 3) {
            // 显示地形阴影(AO)强度
            float shadowStrength = 1.0;
            if (enableSelfShadow == 1) {
              float ao = surfaceCacheReady ? texture2D(surfaceCache, vUv).a : 1.0;
              shadowStrength = ao;
            }
            gl_FragColor = vec4(vec3(1.0 - shadowStrength), 1.0); // AO阴影强度（黑色表示强阴影）
          } else if (debugMode == 4) {
            // 显示地形投影(方向性)强度
            float shadowStrength = 1.0;
            if (enableDirectionalShadow == 1 && hasDisp == 1) {
              float directionalShadow = calculateDirectionalShadow(vUv, normalize(lightDir), normalize(vNormalW), displacementMap, 16, dispScale / earthRadius, directionalShadowSoftness, directionalShadowSharpness, directionalShadowContrast);
              shadowStrength = directionalShadow;
            }
            gl_FragColor = vec4(vec3(1.0 - shadowStrength), 1.0); // 方向性投影强度（黑色表示强投影）
          } else {
            gl_FragColor = vec4(finalColor, 1.0);
          }
        }
      `,
      // 在 WebGL1 下启用导数扩展；WebGL2 不需要
      extensions: { derivatives: true } as any,
      transparent: false,
      depthWrite: true,
      depthTest: true,
      blending: THREE.NoBlending,
    });
    
    // 移除分层渲染逻辑
    // if (material && material.layers) {
    //   material.layers.set(1);
    // }
    syncCloudSurface(material, cloudShell, cloudShadowMap);
    material.needsUpdate = true;
    
    return material;
  }, [
    earthMap, reliefMap, earthDayStrip?.texture, earthDayStrip?.centerU,
    earthNight, 
    earthSpecular, 
    earthNormal,
    earthDisplacement,
    lightDirection, 
    lightColor, 
    sunIntensity, 
    terminatorSoftness, 
    nightIntensity, 
    dayAmbient, 
    terminatorLift, 
    specStrength, 
    shininess, 
    broadStrength, 
    nightFalloff,
    useNormalMap,
    normalMapStrength,
    normalFlipX,
    normalFlipY,
    samples,
    displacementScaleRel,
    displacementMid,
    displacementContrast,
    size
  ]);

  // 修复：始终使用自定义着色器以保留弧光效果，即使接收阴影时
  // 移除了 standardShadowMaterial 回退逻辑
  const useCustomShaderForShadows = true; // 强制使用自定义着色器支持弧光

  // 自定义阴影深度材质：在阴影深度通道复用置换顶点逻辑
  const depthMaterial = useMemo(() => {
    const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    (mat as any).defines = (mat as any).defines || {};
    (mat as any).defines.USE_UV = '';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.displacementMap = { value: earthDisplacement ?? SOLID.zeroLinear };
      shader.uniforms.dispScale = { value: (displacementScaleRel ?? 0) * size };
      shader.uniforms.dispMid = { value: displacementMid ?? 0.5 };
      shader.uniforms.dispContrast = { value: displacementContrast ?? 1.0 };
      shader.uniforms.hasDisp = { value: (earthDisplacement && (displacementScaleRel ?? 0) !== 0) ? 1 : 0 };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <uv_pars_vertex>',
          '#include <uv_pars_vertex>\nuniform sampler2D displacementMap;\nuniform float dispScale;\nuniform float dispMid;\nuniform float dispContrast;\nuniform int hasDisp;'
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\n#ifdef USE_UV\n  if (hasDisp == 1 && dispScale != 0.0) {\n    float h = texture2D(displacementMap, vUv).r;\n    float adjustedH = h;\n    if (dispContrast != 1.0) {\n      float contrastFactor = min(dispContrast, 3.0);\n      adjustedH = clamp((h - dispMid) * contrastFactor + dispMid, 0.0, 1.0);\n      adjustedH = smoothstep(0.0, 1.0, adjustedH);\n    }\n    float d = (adjustedH - 0.5) * dispScale;\n    transformed += normal * d;\n  }\n#endif`
        );
    };
    return mat;
  }, [earthDisplacement, displacementScaleRel, displacementMid, displacementContrast, size]);

  useFrame(() => {
    if (!earthDNMaterial) return;
    syncCloudSurface(earthDNMaterial, cloudShell, cloudShadowMap);
    earthDNMaterial.uniforms.surfaceCache.value = surfaceCache?.target.texture ?? SOLID.black;
    earthDNMaterial.uniforms.surfaceCacheReady.value = !!surfaceCache?.ready;
  });
  useEffect(() => () => earthDNMaterial?.dispose(), [earthDNMaterial]);
  useEffect(() => () => depthMaterial.dispose(), [depthMaterial]);

  // 更新着色器uniforms
  useEffect(() => {
    if (earthDNMaterial) {
      try {
        if (earthDNMaterial.uniforms.lightDir?.value) {
          (earthDNMaterial.uniforms.lightDir.value as THREE.Vector3).copy(lightDirection);
        }
        if (earthDNMaterial.uniforms.sunI) {
          earthDNMaterial.uniforms.sunI.value = sunIntensity;
        }
        if (earthDNMaterial.uniforms.lightColor?.value) {
          earthDNMaterial.uniforms.lightColor.value.copy(lightColor);
        }
        // 更新大气弧光参数
        if (earthDNMaterial.uniforms.rimStrength) {
          earthDNMaterial.uniforms.rimStrength.value = rimStrength;
        }
        if (earthDNMaterial.uniforms.rimWidth) {
          earthDNMaterial.uniforms.rimWidth.value = rimWidth;
        }
        if (earthDNMaterial.uniforms.rimHeight) {
          earthDNMaterial.uniforms.rimHeight.value = rimHeight;
        }
        if (earthDNMaterial.uniforms.rimRadius) {
          earthDNMaterial.uniforms.rimRadius.value = rimRadius;
        }
        if (earthDNMaterial.uniforms.haloWidth) {
          earthDNMaterial.uniforms.haloWidth.value = haloWidth;
        }
        // 法线贴图相关
        if (earthDNMaterial.uniforms.normalStrength) {
          earthDNMaterial.uniforms.normalStrength.value = normalMapStrength ?? 0.8;
        }
        if (earthDNMaterial.uniforms.hasNormal) {
          earthDNMaterial.uniforms.hasNormal.value = 0; // 禁用传统法线贴图
        }
        if (earthDNMaterial.uniforms.normalMap) {
          earthDNMaterial.uniforms.normalMap.value = earthNormal ?? SOLID.neutralNormal;
        }
        if (earthDNMaterial.uniforms.normalFlip) {
          earthDNMaterial.uniforms.normalFlip.value.set(normalFlipX ? -1 : 1, normalFlipY ? -1 : 1);
        }
        // 置换相关
        if (earthDNMaterial.uniforms.displacementMap) {
          earthDNMaterial.uniforms.displacementMap.value = earthDisplacement ?? SOLID.zeroLinear;
          earthDNMaterial.uniforms.demTexel.value.set(1 / (earthDisplacement?.image?.width || 1),
            1 / (earthDisplacement?.image?.height || 1));
          earthDNMaterial.uniforms.earthRadius.value = size;
        }
        if (earthDNMaterial.uniforms.dispScale) {
          earthDNMaterial.uniforms.dispScale.value = (displacementScaleRel ?? 0) * size;
        }
        if (earthDNMaterial.uniforms.dispMid) {
          earthDNMaterial.uniforms.dispMid.value = displacementMid ?? 0.5;
        }
        if (earthDNMaterial.uniforms.dispContrast) {
          earthDNMaterial.uniforms.dispContrast.value = displacementContrast ?? 1.0;
        }
        if (earthDNMaterial.uniforms.hasDisp) {
          earthDNMaterial.uniforms.hasDisp.value = (earthDisplacement && (displacementScaleRel ?? 0) !== 0) ? 1 : 0;
        }
        if ((earthDNMaterial.uniforms as any).enableShadow !== undefined) {
          (earthDNMaterial.uniforms as any).enableShadow.value = receiveShadows ? 1 : 0;
        }
        if ((earthDNMaterial.uniforms as any).enableShadow !== undefined) {
          (earthDNMaterial.uniforms as any).enableShadow.value = receiveShadows ? 1 : 0;
        }
        if ((earthDNMaterial.uniforms as any).cloudShadowMap) {
          (earthDNMaterial.uniforms as any).cloudShadowMap.value = cloudShadowMap ?? SOLID.white;
        }
        if ((earthDNMaterial.uniforms as any).cloudShadowStrength) {
          (earthDNMaterial.uniforms as any).cloudShadowStrength.value = cloudShadowStrength ?? 0.4;
        }
        if ((earthDNMaterial.uniforms as any).enableCloudShadow !== undefined) {
          (earthDNMaterial.uniforms as any).enableCloudShadow.value = enableCloudShadow && !!cloudShadowMap ? 1 : 0;
        }
        // DEM地形参数更新
        if ((earthDNMaterial.uniforms as any).enableDEMNormal !== undefined) {
          (earthDNMaterial.uniforms as any).enableDEMNormal.value = earthDisplacement ? 1 : 0;
        }
        if ((earthDNMaterial.uniforms as any).demNormalStrength !== undefined) {
          (earthDNMaterial.uniforms as any).demNormalStrength.value = demNormalStrength ?? 3.0;
        }
        if ((earthDNMaterial.uniforms as any).demNormalWeight !== undefined) {
          (earthDNMaterial.uniforms as any).demNormalWeight.value = demNormalWeight ?? 0.05;
        }
        if ((earthDNMaterial.uniforms as any).enableSelfShadow !== undefined) {
          (earthDNMaterial.uniforms as any).enableSelfShadow.value = ((earthDisplacement && (displacementScaleRel ?? 0) !== 0) && receiveShadows) ? 1 : 0;
        }
        if ((earthDNMaterial.uniforms as any).debugMode !== undefined) {
          (earthDNMaterial.uniforms as any).debugMode.value = debugMode ?? 0;
        }
        // 更新地形阴影(AO)参数
        if ((earthDNMaterial.uniforms as any).aoHeightThreshold !== undefined) {
          (earthDNMaterial.uniforms as any).aoHeightThreshold.value = aoHeightThreshold ?? 0.02;
        }
        if ((earthDNMaterial.uniforms as any).aoDistanceAttenuation !== undefined) {
          (earthDNMaterial.uniforms as any).aoDistanceAttenuation.value = aoDistanceAttenuation ?? 2.0;
        }
        if ((earthDNMaterial.uniforms as any).aoMaxOcclusion !== undefined) {
          (earthDNMaterial.uniforms as any).aoMaxOcclusion.value = aoMaxOcclusion ?? 0.3;
        }
        if ((earthDNMaterial.uniforms as any).aoSmoothFactor !== undefined) {
          (earthDNMaterial.uniforms as any).aoSmoothFactor.value = aoSmoothFactor ?? 0.5;
        }
        // 更新地形投影(方向性)参数
        if ((earthDNMaterial.uniforms as any).enableDirectionalShadow !== undefined) {
          (earthDNMaterial.uniforms as any).enableDirectionalShadow.value = enableDirectionalShadow ? 1 : 0;
        }
        if ((earthDNMaterial.uniforms as any).directionalShadowStrength !== undefined) {
          (earthDNMaterial.uniforms as any).directionalShadowStrength.value = directionalShadowStrength ?? 1.0;
        }
        if ((earthDNMaterial.uniforms as any).directionalShadowSoftness !== undefined) {
          (earthDNMaterial.uniforms as any).directionalShadowSoftness.value = directionalShadowSoftness ?? 0.5;
        }
        if ((earthDNMaterial.uniforms as any).directionalShadowSharpness !== undefined) {
          (earthDNMaterial.uniforms as any).directionalShadowSharpness.value = directionalShadowSharpness ?? 2.0;
        }
        if ((earthDNMaterial.uniforms as any).directionalShadowContrast !== undefined) {
          (earthDNMaterial.uniforms as any).directionalShadowContrast.value = directionalShadowContrast ?? 1.5;
        }
        // 月光地球贴图参数更新
        if (earthDNMaterial.uniforms.nightEarthMapIntensity) {
          earthDNMaterial.uniforms.nightEarthMapIntensity.value = nightEarthMapIntensity;
        }
        if (earthDNMaterial.uniforms.nightEarthMapHue) {
          earthDNMaterial.uniforms.nightEarthMapHue.value = nightEarthMapHue;
        }
        if (earthDNMaterial.uniforms.nightEarthMapSaturation) {
          earthDNMaterial.uniforms.nightEarthMapSaturation.value = nightEarthMapSaturation;
        }
        if (earthDNMaterial.uniforms.nightEarthMapLightness) {
          earthDNMaterial.uniforms.nightEarthMapLightness.value = nightEarthMapLightness;
        }
        if (earthDNMaterial.uniforms.nightHemisphereBrightness) {
          earthDNMaterial.uniforms.nightHemisphereBrightness.value = nightHemisphereBrightness;
        }
        if (earthDNMaterial.uniforms.nightGlowBlur) {
          earthDNMaterial.uniforms.nightGlowBlur.value = nightGlowBlur;
        }
        if (earthDNMaterial.uniforms.nightGlowOpacity) {
          earthDNMaterial.uniforms.nightGlowOpacity.value = nightGlowOpacity;
        }
      } catch (error) {
        console.error('[SimpleEarth] Error updating uniforms:', error);
      }
    }
  }, [earthDNMaterial, lightDirection, sunIntensity, lightColor, rimStrength, rimWidth, rimHeight, rimRadius, haloWidth, useNormalMap, normalMapStrength, normalFlipX, normalFlipY, earthNormal, earthDisplacement, displacementScaleRel, displacementMid, displacementContrast, size, receiveShadows, cloudShadowMap, cloudShadowStrength, enableCloudShadow, demNormalStrength, demNormalWeight, debugMode, aoHeightThreshold, aoDistanceAttenuation, aoMaxOcclusion, aoSmoothFactor, enableDirectionalShadow, directionalShadowStrength, directionalShadowSoftness, directionalShadowSharpness, directionalShadowContrast, nightEarthMapIntensity, nightEarthMapHue, nightEarthMapSaturation, nightEarthMapLightness, nightGlowBlur, nightGlowOpacity]);

  // 调试信息
  useEffect(() => {
    if (logger.isEnabled()) {
      logger.log('[SimpleEarth]', {
        position,
        size,
        lightDirection: lightDirection.toArray(),
        useTextures,
        hasDayMap: !!earthMap,
        hasNightMap: !!earthNight,
        hasSpecMap: !!earthSpecular,
        hasDisplacement: !!earthDisplacement,
        demParams: {
          demNormalStrength,
          demNormalWeight,
        },
        mode: 'single-render-system'
      });
    }
  }, [position, size, lightDirection, useTextures, earthMap, earthNight, earthSpecular, earthDisplacement, demNormalStrength, demNormalWeight]);

  return (
    <group 
      ref={rotationRef}
      position={position}
      rotation={[0, THREE.MathUtils.degToRad(yawDeg), 0]}
      // 🔧 关键修复：应用yawDeg参数控制地球自转，确保沿地轴（Y轴）旋转
    >
      {/* 地球核心 */}
      <mesh castShadow={receiveShadows} receiveShadow={receiveShadows}
        name="earthSurface"
        onAfterRender={onDrawn}
        // 为阴影接收附加自定义深度材质（支持高度置换）
        customDepthMaterial={receiveShadows ? depthMaterial : undefined}
      >
        <sphereGeometry args={[size, segments, segments]} />
        {earthDNMaterial ? (
          <primitive object={earthDNMaterial} attach="material" />
        ) : (
          <meshPhongMaterial color={new THREE.Color('#9fb3c8')} shininess={6} specular={new THREE.Color('#2a2a2a')} />
        )}
      </mesh>
      
      {/* 位置标记 - 地球表面上方的小点 */}
      <mesh position={[0, size * 1.02, 0]}>
        <sphereGeometry args={[0.012, 16, 16]} />
        <meshStandardMaterial 
          color={new THREE.Color('#0d0d0d')} 
          emissive={new THREE.Color('#151515')} 
          emissiveIntensity={0.6}
        />
      </mesh>
      {children}
    </group>
  );
}
