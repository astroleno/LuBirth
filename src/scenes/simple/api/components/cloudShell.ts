import type { CelestialState } from '../../../../astro/celestialState';
import { lunarShadow } from '../../../../astro/lunarShadow';
import { applyFrame, unit, type EarthSceneFrame } from '../../../../astro/referenceFrames';
import { lunarExposure } from '../../../../spikes/sky/skyLight';

export function cloudMoon(state: CelestialState, frame: EarthSceneFrame) {
  const direction = unit(applyFrame(frame.eqjToScene, state.moonEqjKm));
  return [...direction, lunarExposure(state.phaseFraction, lunarShadow(state))] as const;
}

// UTC is shared by every observer. Only the texture coordinates change;
// the density, ground shadow and off-limb samples use the same weather.
export function cloudWeather(instant: Date) {
  const days = +instant / 86400000;
  const cell = days / 2.75;
  const k = Math.floor(cell), t = cell - k;
  const blend = t * t * (3 - 2 * t);
  const value = (index: number) => {
    let bits = Math.imul(index ^ 0x4dc662f1, 0x45d9f3b);
    bits = Math.imul(bits ^ (bits >>> 16), 0x45d9f3b);
    return ((bits ^ (bits >>> 16)) >>> 0) / 4294967296;
  };
  const wind = (lane: number) => (1 - blend) * value(k * 3 + lane) + blend * value((k + 1) * 3 + lane);
  const longitude = days / 16 + .15 * wind(0);
  return [longitude - Math.floor(longitude), 6.283185 * wind(1), 6.283185 * wind(2),
    .011 * Math.sin((days - 80) * (2 * Math.PI / 365.2422))] as const;
}

export const weatherGLSL = /* glsl */ `
  uniform vec4 weather;
  vec2 weatherUV(vec2 uv, float drift) {
    float u = uv.x * 6.2831853;
    float v = (uv.y - 0.5) * 3.1415927;
    float belt = smoothstep(0.0, 0.22, min(uv.y, 1.0 - uv.y));
    float front = sin(3.0 * u + 4.0 * v + weather.y);
    float wind = sin(6.0 * v + weather.z + 0.6 * front);
    float lift = sin(4.0 * u - 3.0 * v + weather.z + 0.8 * wind);
    // Periodic shear keeps the weather continuous across the longitude wrap.
    float shear = 0.006 * sin(50.26548246 * drift) * wind;
    float eddy = sin(11.0 * (u + 6.2831853 * drift) - 9.0 * v + weather.z + 1.1 * front);
    return uv + vec2(weather.x + drift + shear + belt * (0.036 * wind + 0.013 * front + .004 * eddy),
      belt * (0.021 * lift + 0.012 * front + weather.w + .009 * eddy));
  }
`;

export type CloudShell = {
  weather: ReturnType<typeof cloudWeather>;
  moon: ReturnType<typeof cloudMoon>;
  drift: { current: number };
  yawTurns: number;
  samples: 2 | 3 | 4 | 5;
  height: number;
  strength: number;
  speed: number;
};

// Height and ray lengths are in Earth radii. The ground is the back of
// the integration interval, so no extra depth target or transparent mesh.
export const cloudShellFragment = /* glsl */ `
#ifdef CLOUD_SAMPLES
  varying vec3 vEast;
  varying vec2 vWeather;
  uniform vec4 moonHaze;
  uniform vec3 cloudField; // height, optical depth scale, longitude drift

  float shellDistance(float cosine, float height) {
    return sqrt(cosine * cosine + height * (2.0 + height)) - cosine;
  }

  float coverage(vec2 uv, float lodBias) {
    return sqrt(texture2D(cloudShadowMap, uv, lodBias).r);
  }

  vec4 cloudColumn(vec3 n, vec3 view, vec3 sun, out float shadow) {
    shadow = 1.0;
    if (cloudField.y <= 0.0) return vec4(0.0);
    float latitudeScale = max(length(vEast), 0.04);
    vec3 east = vEast / latitudeScale;
    vec3 north = cross(n, east);
    vec2 scale = vec2(0.15915494 / latitudeScale, 0.31830989);
    vec2 toEye = vec2(dot(view, east), dot(view, north)) * scale;
    vec2 toSun = vec2(dot(sun, east), dot(sun, north)) * scale;
    float nv = max(0.0, dot(n, view));
    float nl = dot(n, sun);
    float top = cloudField.x;
    vec2 base = vWeather;
    float viewCosine = sqrt(nv * nv + 0.0529);
    float sunCosine = sqrt(max(nl, 0.0) * max(nl, 0.0) + 0.0100);
    float grazing = 1.0 - smoothstep(0.04, 0.38, nv);
    float lodBias = mix(-.42, .42, grazing);
    vec2 shadowUv = base + toSun * shellDistance(sunCosine, top * 0.60);
    float groundCover = coverage(shadowUv, .12);
    if (enableCloudShadow == 1) {
      float shadowMass = smoothstep(.14, .81, groundCover);
      float opticalDepth = min(cloudField.y, 1.75) * shadowMass * (0.79 + .45 * (1.0 - sunCosine));
      shadow = 1.0 - cloudShadowStrength * (1.0 - exp(-opticalDepth)) * smoothstep(0.0, .09, nl);
    }

    // Let coverage shape the cloud tops at the same scale as the weather map.
    vec2 center = base + toEye * shellDistance(viewCosine, top * 0.55);
    float centerCover = coverage(center, lodBias);
    float reach = shellDistance(sunCosine, top * 0.55);
    #if CLOUD_SAMPLES <= 2 && !defined(DAY_DETAIL)
      float sunwardCover = groundCover;
    #else
      float sunwardCover = coverage(center + toSun * reach, lodBias);
    #endif
    float detail = 0.0;
    #ifdef DAY_DETAIL
    // Sample the same moving weather field at a finer scale inside cloud banks.
    // Mirror latitude to keep the lookup continuous across the poles.
    vec2 fineUV = vec2(center.x * 6.0 + center.y * .64,
      .11 + .78 * abs(fract(center.y * 2.5 + .19 * sin(center.x * 12.566371)) * 2.0 - 1.0));
    detail = (coverage(fineUV, .25) - .29) * (1.0 - .72 * grazing);
    #endif
    float relief = clamp((centerCover - sunwardCover) * 2.2 + detail * .56, -.48, .55);
    float opticalPath = min(3.2, reach / top);
    float forwardScatter = pow(max(0.0, -dot(view, sun)), 3.0);
    float moon = moonHaze.w * smoothstep(0.017, 0.47, dot(n, moonHaze.xyz)) * (1.0 - smoothstep(-0.22, 0.0, nl));
    float sunlitCloud = smoothstep(.04, .25, nl);
    vec3 night = vec3(.043, .056, .09) + moon * vec3(.11, .14, .19);
    vec3 ambientCloud = mix(night, vec3(.092, .122, .175), sunlitCloud);
    vec3 tint = mix(vec3(1., .77, .61), vec3(.98, .99, 1.), smoothstep(-.055, .33, nl));
    vec3 day = lightColor * tint * (0.52 + 0.48 * sqrt(max(nl, 0.0)));
    float opacity = 0.0;
    vec3 radiance = vec3(0.0);
    // A shorter effective chord keeps shallow views from stretching cloud bands.
    float deck = mix(.41, .98, smoothstep(.18, .83, centerCover + detail * .29));
    float previous = shellDistance(viewCosine, top * .20);
    for (int i = 0; i < CLOUD_SAMPLES; ++i) {
      float level = (float(i) + 0.5) / float(CLOUD_SAMPLES);
      float h = top * mix(.20, deck, level);
      float next = shellDistance(viewCosine, top * mix(.20, deck, float(i + 1) / float(CLOUD_SAMPLES)));
      float amount = coverage(base + toEye * (0.5 * (previous + next)), lodBias);
      float core = smoothstep(.27, .78, amount);
      amount *= 1.0 + detail * mix(1.08, .41, core);
      float density = max(0., 1.66 * amount - mix(.095, .045, core) - level * level * mix(.60, .29, core));
      density *= mix(.78, 1.58, core);
      float alpha = 1.0 - exp(-density * (next - previous) / top * cloudField.y);
      previous = next;
      float sunwardMass = mix(amount, sunwardCover, .70);
      float overhead = deck * (1.0 - level) * (1.0 - level);
      float lit = exp(-6.1 * sunwardMass * overhead * opticalPath);
      vec3 body = mix(vec3(.32, .40, .54), vec3(1.04, 1.065, 1.10), lit);
      float crown = core * level * level * lit;
      float thin = (1.0 - core) * lit * (.08 + .28 * forwardScatter);
      body *= 1.0 + relief * mix(.46, 1.0, core);
      body += crown * vec3(.47, .45, .40) + thin * vec3(1.0, .96, .85);
      // At grazing incidence a higher cloud can still see the Sun after sunset.
      float horizon = sqrt(h * (2.0 + h)) / (1.0 + h);
      float daylight = smoothstep(-0.032, 0.066, nl + horizon);
      daylight *= 0.76 + 0.24 * smoothstep(0.0, 0.23, nl);
      vec3 light = ambientCloud * (0.68 + 0.68 * level) + day * daylight * body;
      float peak = max(light.r, max(light.g, light.b));
      light /= 1.0 + 0.34 * max(peak - 0.64, 0.0) * sunlitCloud;
      // Integrate from the ground toward the eye, with premultiplied color.
      radiance = mix(radiance, light, alpha);
      opacity = mix(opacity, 1.0, alpha);
    }
    float haze = mix(0.34, 1.0, smoothstep(0.018, 0.32, nv))
      * mix(.36 + .30 * moon, 0.98, smoothstep(-0.10, 0.04, nl));
    return vec4(radiance, opacity) * haze;
  }
#endif
`;

// The existing back-facing atmosphere pass is depth-tested against Earth.
// Sample only the short chord above the silhouette, in the same geographic frame.
export const cloudLimbFragment = /* glsl */ `
#ifdef CLOUD_LIMB
  ${weatherGLSL}
  uniform vec4 limbField; // top, strength, drift, Earth rotation (turns)
  uniform sampler2D limbMap;
  uniform vec4 moonHaze;

  vec3 cloudLimb(vec3 ray, float impact, vec3 glow) {
    float top = limbField.x;
    if (limbField.y <= 0.0 || impact >= 1.0 + top) return glow;
    vec3 foot = (cameraPosition - dot(cameraPosition, ray) * ray) / earthRadius;
    float halfChord = sqrt(max(0.0, (1.0 + top) * (1.0 + top) - impact * impact));
    vec3 sun = normalize(lightDir);
    vec3 light = vec3(0.0);
    float weight = 0.0;
    for (int i = -1; i <= 1; i++) {
      vec3 point = foot + ray * (float(i) * 0.63 * halfChord);
      vec3 n = normalize(point);
      float h = max(0.0, length(point) - 1.0);
      vec2 uv = vec2(atan(n.z, -n.x) * 0.15915494 - limbField.w, asin(clamp(n.y, -1.0, 1.0)) * 0.31830989 + 0.5);
      float cloud = sqrt(texture2D(limbMap, weatherUV(uv, limbField.z)).r);
      float density = smoothstep(0.06, 0.8, cloud - 0.5 * pow(h / top, 2.0));
      float altitude = dot(n, sun);
      float daylight = smoothstep(-0.032, 0.066, altitude + sqrt(h * (2.0 + h)) / (1.0 + h));
      vec3 tint = mix(vec3(1.0, 0.72, 0.54), vec3(0.85, 0.93, 1.0), smoothstep(-0.055, 0.32, altitude));
      float moon = moonHaze.w * smoothstep(0.017, 0.47, dot(n, moonHaze.xyz));
      light += density * (tint * daylight + vec3(0.13, 0.18, 0.28) * moon);
      weight += density;
    }
    float edge = 1.0 - smoothstep(0.18, 1.0, (impact - 1.0) / top);
    return glow + (light - 0.36 * weight * glow) * edge * (0.58 * limbField.y);
  }
#endif
`;
