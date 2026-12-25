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
    return uv + vec2(weather.x + drift + shear + belt * (0.036 * wind + 0.013 * front),
      belt * (0.021 * lift + 0.012 * front + weather.w));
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

  float coverage(vec2 uv) {
    return sqrt(texture2D(cloudShadowMap, uv, -.72).r);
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
    vec2 shadowUv = base + toSun * shellDistance(max(nl, 0.0), top * 0.68);
    float groundCover = coverage(shadowUv);
    if (enableCloudShadow == 1) {
      float extinction = cloudShadowStrength * 1.46 * smoothstep(0.10, 0.79, groundCover)
        * smoothstep(0.0, 0.09, nl) * min(cloudField.y, 1.0);
      shadow = 1.0 - clamp(extinction, 0.0, 1.0);
    }

    // Reuse fine detail and sunward occlusion across the short column.
    vec2 center = base + toEye * shellDistance(nv, top * 0.55);
    vec2 detailUv = vec2(center.x * 13.0, abs(fract(center.y * 6.5 + .27) * 2.0 - 1.0));
    float detail = coverage(detailUv);
    float reach = shellDistance(max(nl, 0.0), top * 0.38);
    #if CLOUD_SAMPLES <= 2
      float occlusion = groundCover * min(4.0, reach / top);
    #else
      float occlusion = coverage(center + toSun * reach) * min(4.0, reach / top);
    #endif
    float moon = moonHaze.w * smoothstep(0.017, 0.47, dot(n, moonHaze.xyz)) * (1.0 - smoothstep(-0.22, 0.0, nl));
    float sunlitCloud = smoothstep(.04, .25, nl);
    vec3 night = vec3(.072, .091, .123) + moon * vec3(.15, .17, .20);
    vec3 ambientCloud = mix(night, vec3(.078, .106, .162), sunlitCloud);
    vec3 tint = mix(vec3(1., .77, .61), vec3(.98, .99, 1.), smoothstep(-.055, .33, nl));
    vec3 day = lightColor * tint * (0.52 + 0.48 * sqrt(max(nl, 0.0)));
    float opacity = 0.0;
    vec3 radiance = vec3(0.0);
    // A shallow deck with a varying top keeps the view-ray integration from
    // dragging the same cloud edge across the surface at grazing angles.
    float deck = mix(.63, .92, smoothstep(.14, .78, detail));
    float previous = shellDistance(nv, top * .20);
    for (int i = 0; i < CLOUD_SAMPLES; ++i) {
      float level = (float(i) + 0.5) / float(CLOUD_SAMPLES);
      float h = top * mix(.20, deck, level);
      float next = shellDistance(nv, top * mix(.20, deck, float(i + 1) / float(CLOUD_SAMPLES)));
      float amount = coverage(base + toEye * (0.5 * (previous + next)));
      // Break up the high, thin edges while keeping the base of dense clouds coherent.
      float erosion = (detail - .39) * (.19 + .40 * level);
      float density = max(0., amount * (1.57 + erosion) - .125 - level * level * .48);
      density *= .80 + .72 * smoothstep(.18, .70, amount);
      float alpha = 1.0 - exp(-density * (next - previous) / top * cloudField.y);
      previous = next;
      float lit = exp(-occlusion * (1.0 - level) * 4.55);
      vec3 body = mix(vec3(.18, .24, .36), vec3(1.12, 1.13, 1.16), lit);
      body += vec3(.39, .37, .32) * level * smoothstep(.18, .68, amount)
        * mix(.62, 1.12, detail);
      // At grazing incidence a higher cloud can still see the Sun after sunset.
      float horizon = sqrt(h * (2.0 + h)) / (1.0 + h);
      float daylight = smoothstep(-0.032, 0.066, nl + horizon);
      daylight *= 0.62 + 0.38 * smoothstep(0.0, 0.23, nl);
      vec3 light = ambientCloud * (0.76 + 0.54 * level) + day * daylight * body;
      float peak = max(light.r, max(light.g, light.b));
      light /= 1.0 + 0.15 * max(peak - 0.62, 0.0) * sunlitCloud;
      // Integrate from the ground toward the eye, with premultiplied color.
      radiance = mix(radiance, light, alpha);
      opacity = mix(opacity, 1.0, alpha);
    }
    float haze = mix(0.12, 1.0, smoothstep(0.0, 0.32, nv))
      * mix(0.48 + 0.31 * moon, 0.97, smoothstep(-0.10, 0.04, nl));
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
    float edge = 1.0 - smoothstep(0.58, 1.0, (impact - 1.0) / top);
    return glow + (light - 0.36 * weight * glow) * edge * limbField.y;
  }
#endif
`;
