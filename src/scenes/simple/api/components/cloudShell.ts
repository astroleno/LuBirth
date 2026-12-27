import { EARTH_RADIUS_KM, type CelestialState } from '../../../../astro/celestialState';
import { lunarShadow } from '../../../../astro/lunarShadow';
import { applyFrame, unit, type EarthSceneFrame } from '../../../../astro/referenceFrames';
import { lunarExposure } from '../../../../spikes/sky/skyLight';

export function cloudMoon(state: CelestialState, frame: EarthSceneFrame) {
  const direction = unit(applyFrame(frame.eqjToScene, state.moonEqjKm));
  const exposure = lunarExposure(state.phaseFraction, lunarShadow(state));
  return [...direction, exposure, EARTH_RADIUS_KM / state.moonDistanceKm] as const;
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
    // Compose zonal and meridional shear, instead of pulling both axes
    // toward the same front. Each shear preserves area away from the poles,
    // so an oblique view cannot turn a compressed cloud cell into a streak.
    float v = (uv.y - .5) * 3.14159265;
    float belt = smoothstep(0., .25, min(uv.y, 1. - uv.y));
    float jet = .016 + .003 * sin(50.26548246 * drift);
    float u = uv.x + drift + belt * jet * sin(6. * v + weather.z);
    float a = u * 6.2831853;
    float lift = .014 * sin(4. * a + weather.z) + .003 * sin(9. * a + weather.y);
    float y = uv.y + belt * (lift + weather.w);
    float front = .009 * sin(12.5663706 * (y - .5) + weather.y);
    return vec2(u + weather.x + belt * front, y);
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
  uniform sampler2D cloudRelief;
  uniform vec4 moonHaze;
  uniform vec3 cloudField; // height, optical depth scale, longitude drift

  float moonlightAt(vec3 n, vec3 localMoon) {
    return moonHaze.w * smoothstep(0., .457, dot(n, localMoon));
  }

  // Sine of horizontal parallax. Subtract the surface position in lunar
  // distance units before reflecting the ray. Never use the portrait disc.
  uniform float moonParallax;
  vec3 localMoonRay(vec3 n) {
    vec3 ray = moonHaze.xyz - moonParallax * n;
    return ray * inversesqrt(max(dot(ray, ray), 1.e-6));
  }

  float moonlightAt(vec3 n) {
    return moonlightAt(n, localMoonRay(n));
  }

  float shellDistance(float cosine, float height) {
    return sqrt(cosine * cosine + height * (2.0 + height)) - cosine;
  }

  float coverage(vec2 uv, float lodBias) {
    return sqrt(texture2D(cloudShadowMap, uv, lodBias).r);
  }

  // On the dark side, skip shadow paths without touching the density
  // samples along the view. Derivatives must precede the terminator branch.
  float shadowCoverage(vec2 uv, float lodBias, bool needed) {
    #if __VERSION__ >= 300
      vec2 dx = dFdx(uv), dy = dFdy(uv);
      if (!needed) return 0.;
      float footprint = exp2(lodBias);
      return sqrt(textureGrad(cloudShadowMap, uv, dx * footprint, dy * footprint).r);
    #else
      return coverage(uv, lodBias);
    #endif
  }

  vec4 cloudColumn(vec3 n, vec3 view, vec3 sun, out float shadow, out float viewTransmission, out float moonTransmission) {
    shadow = 1.0;
    viewTransmission = 1.0;
    moonTransmission = 1.0;
    if (cloudField.y <= 0.0) return vec4(0.0);
    float latitudeScale = max(length(vEast), 0.04);
    vec3 east = vEast / latitudeScale;
    vec3 north = cross(n, east);
    vec2 scale = vec2(0.15915494 / latitudeScale, 0.31830989);
    vec2 toEye = vec2(dot(view, east), dot(view, north)) * scale;
    vec2 tangentSun = vec2(dot(sun, east), dot(sun, north));
    vec2 toSun = tangentSun * scale;
    float nv = max(0.0, dot(n, view));
    float nl = dot(n, sun);
    float top = cloudField.x;
    vec2 base = vWeather;
    float viewCosine = sqrt(nv * nv + 0.0529);
    float sunCosine = sqrt(max(nl, 0.0) * max(nl, 0.0) + 0.0100);
    float grazing = 1.0 - smoothstep(0.08, 0.51, nv);
    float lodBias = mix(-.28, .80, grazing);
    // Once the Sun is below the cloud deck, reuse its shadow lookup
    // for the path from the surface to the Moon. The view ray is separate.
    vec3 localMoon = localMoonRay(n);
    float moonCosine = dot(n, localMoon);
    float lunarWeight = (1. - smoothstep(-.12, -.04, nl)) * smoothstep(0., .145, moonCosine);
    vec2 tangentMoon = vec2(dot(localMoon, east), dot(localMoon, north));
    vec2 lightOffset = toSun * shellDistance(sunCosine, top * .60);
    if (lunarWeight > 0.) {
      vec2 moonOffset = tangentMoon * scale * shellDistance(moonCosine, top * .60);
      lightOffset = mix(lightOffset, moonOffset, lunarWeight);
    }
    // A high crown can still see the setting Sun. The two-sample tier
    // shares the ground lookup with that crown, even after surface sunset.
    float dip = max(0., -.032 - nl);
    bool solarPath = dip * dip < top * (2. + top);
    float groundCover = shadowCoverage(base + lightOffset, .12, solarPath || lunarWeight > 0.);
    if (enableCloudShadow == 1) {
      float shadowMass = smoothstep(.14, .81, groundCover);
      float opticalDepth = min(cloudField.y, 1.75) * shadowMass * (0.79 + .45 * (1.0 - sunCosine));
      shadow = 1.0 - cloudShadowStrength * (1.0 - exp(-opticalDepth)) * smoothstep(0.0, .09, nl);
      // Grazing moonlight crosses a longer section of the cloud bank.
      if (lunarWeight > 0.) {
        float depth = cloudField.y * shadowMass / max(.28, moonCosine);
        moonTransmission = mix(1., exp(-depth), lunarWeight * min(1., 2. * cloudShadowStrength));
      }
    }

    // Use the same moving weather at two scales to separate structure from
    // the mass of a cloud bank.
    vec2 center = base + toEye * shellDistance(viewCosine, top * 0.55);
    float centerCover = coverage(center, lodBias);
    float reach = shellDistance(sunCosine, top * 0.55);
    #if CLOUD_SAMPLES <= 2 && !defined(DAY_DETAIL)
      float sunwardCover = groundCover;
    #else
      float sunwardCover = shadowCoverage(center + toSun * reach, lodBias, solarPath);
    #endif
    float bank = centerCover;
    #ifdef DAY_DETAIL
      bank = mix(centerCover, coverage(center, lodBias + 1.75), .66);
    #endif
    // The relief travels with the atlas. It cannot create cloud in clear
    // air, and the mip chain averages out distant, subpixel billows.
    vec2 reliefUV = center * vec2(48., 24.);
    #if __VERSION__ >= 300
      // The relief mask below is exactly zero in clear air. Compute the
      // footprint before the branch so wisps at the boundary keep their mip.
      vec2 reliefDx = dFdx(reliefUV), reliefDy = dFdy(reliefUV);
      vec4 cell = vec4(0.);
      if (centerCover > .04) {
        cell = textureGrad(cloudRelief, reliefUV, reliefDx, reliefDy) * 2.0 - 1.0;
      }
    #else
      vec4 cell = texture2D(cloudRelief, reliefUV) * 2.0 - 1.0;
    #endif

    // Finish the derivative-dependent samples together. Empty rays need no
    // scattering work. Leave the ground shadow intact under an offset bank.
    float previous = shellDistance(viewCosine, top * .16);
    float layerWidth = .84 / float(CLOUD_SAMPLES);
    float densest = centerCover;
    vec2 layers[CLOUD_SAMPLES];
    for (int i = 0; i < CLOUD_SAMPLES; ++i) {
      float next = shellDistance(viewCosine, top * (.16 + layerWidth * float(i + 1)));
      float amount = coverage(base + toEye * (0.5 * (previous + next)), lodBias);
      layers[i] = vec2(amount, (next - previous) / top);
      densest = max(densest, amount);
      previous = next;
    }
    // At <= .04 the relief mask is zero and even the largest possible
    // high-pass contribution falls below the minimum optical density.
    if (densest <= .04) return vec4(0.);

    cell *= (1. - .70 * grazing) * smoothstep(.04, .32, centerCover);
    float detail = (centerCover - bank) * (1.0 - grazing) + .50 * cell.x;
    vec2 slope = -cell.yz;
    // At high noon the tangent of the sun alone gives a flat white top.
    // Let compact ridges catch light and small hollows receive sky fill.
    float sunSlope = dot(slope, tangentSun);
    float relief = .55 * cell.x + .38 * cell.a;
    float sunFace = clamp(.73 + (centerCover - sunwardCover) * 1.18 + sunSlope * .77
      + relief * max(nl, 0.), .25, 1.2);
    float opticalPath = min(3.2, reach / top);
    float forwardScatter = pow(max(0.0, -dot(view, sun)), 3.0);
    float moon = moonlightAt(n, localMoon) * (1.0 - smoothstep(-0.22, 0.0, nl));
    float moonSlope = dot(slope, tangentMoon);
    float moonFace = clamp(.63 + .94 * moonSlope + .21 * cell.x, .18, .98);
    float sunlitCloud = smoothstep(.04, .25, nl);
    vec3 ambientCloud = mix(vec3(.024, .033, .049), vec3(.086, .113, .154), sunlitCloud);
    // Thin, moon-facing fringes take on a silver edge. Keep the blue
    // interior of dense banks and their shadow on the water unchanged.
    float fringe = (1. - bank) * moonFace;
    vec3 moonScatter = (vec3(.213, .262, .323) + vec3(.19, .18, .15) * fringe) * (moon * moonFace);
    // Long paths through dense air warm direct sunlight. The diffuse
    // skylight in the shadow of a cloud stays cool even near sunset.
    float lowSun = 1. - smoothstep(-.055, .33, nl);
    vec3 tint = mix(vec3(.98, .99, 1.), vec3(1.23, .75, .43), lowSun);
    vec3 day = lightColor * (0.52 + 0.48 * sqrt(max(nl, 0.0)));
    day *= .76 + .24 * smoothstep(0., .23, nl);
    vec3 fill = mix(vec3(.25, .34, .47) * tint, vec3(.16, .24, .39), lowSun);
    float opacity = 0.0;
    vec3 radiance = vec3(0.0);
    float deck = mix(.40, .97, smoothstep(.13, .83, bank + .23 * detail)) + .19 * cell.x;
    for (int i = 0; i < CLOUD_SAMPLES; ++i) {
      float layer = .16 + layerWidth * (float(i) + 0.5);
      float amount = layers[i].x;
      float core = smoothstep(.24, .76, amount);
      float topFalloff = 1.0 - smoothstep(deck - layerWidth * .65, deck + layerWidth * .65, layer);
      // Break up thin fringes with the high-frequency band. The same
      // fluctuations are mostly hidden inside optically thick clouds.
      float density = max(0., 1.62 * amount - mix(.13, .085, core) + detail * .60
        + cell.a * mix(.92, .16, core));
      density *= topFalloff * mix(.72, 1.63, core);
      // Low-density wisps have much shorter coherent paths than a cloud
      // bank. Bound their accumulated opacity when viewed along the layer.
      density *= mix(1.0, mix(.31, .92, core), grazing);
      float alpha = 1.0 - exp(-density * layers[i].y * cloudField.y);
      float level = min(layer / deck, 1.0);
      float overhead = max(0.0, deck - layer) * (1.0 - level);
      float upper = level * level;
      vec3 sunlight = vec3(0.);
      if (solarPath) {
        float sunwardMass = mix(amount, sunwardCover, .70);
        float h = top * layer;
        float lit = exp(-8.1 * sunwardMass * overhead * opticalPath);
        // Direct light picks out the sunward face and crown. Scattered sky
        // light holds a cooler floor on the lower and leeward layers.
        float direct = lit * mix(.87, sunFace, .22 + .78 * core);
        float thin = (1.0 - core) * lit * (.02 + .19 * forwardScatter);
        vec3 litCloud = vec3(.98, 1.01, 1.04) + core * upper * vec3(.45, .42, .37);
        vec3 body = mix(fill, litCloud * tint, direct);
        body += thin * tint * vec3(1.0, .96, .85);
        // At grazing incidence a higher cloud can still see the Sun after sunset.
        float horizon = sqrt(h * (2.0 + h)) / (1.0 + h);
        float daylight = smoothstep(-0.032, 0.066, nl + horizon);
        sunlight = day * daylight * body;
      }
      // Moonlit crowns retain a silver edge. Lower cloud receives weaker,
      // cooler fill, leaving depth within even a fully opaque bank.
      float moonThrough = 1.0 - smoothstep(0.0, .43, amount * overhead);
      vec3 light = ambientCloud * (.60 + .63 * level) + moonScatter * moonThrough
        * (.35 + .91 * upper) + sunlight;
      if (sunlitCloud > 0.) {
        float peak = max(light.r, max(light.g, light.b));
        // A soft shoulder keeps gradients in thick, sunlit crowns.
        float excess = max(0., peak - .68);
        light *= 1.0 - sunlitCloud * (excess * excess / ((.46 + excess) * max(.68, peak)));
      }
      // Integrate from the ground toward the eye, with premultiplied color.
      radiance = mix(radiance, light, alpha);
      opacity = mix(opacity, 1.0, alpha);
    }
    // Low light dims the cloud, not its optical depth. Keep the limb
    // blend separate from physical transmission to the sea and city cores.
    float limb = mix(.34, 1., smoothstep(.018, .32, nv));
    float exposure = mix(.36 + .30 * moon, .98, smoothstep(-.10, .04, nl));
    viewTransmission = 1.0 - opacity;
    return vec4(radiance * exposure, opacity * .98) * limb;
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
  uniform float moonParallax;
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
      vec3 localMoon = normalize(moonHaze.xyz - moonParallax * point);
      float moon = moonHaze.w * smoothstep(0., .457, dot(n, localMoon));
      light += density * (tint * daylight + vec3(0.13, 0.18, 0.28) * moon);
      weight += density;
    }
    float edge = 1.0 - smoothstep(0.18, 1.0, (impact - 1.0) / top);
    return glow + (light - 0.36 * weight * glow) * edge * (0.58 * limbField.y);
  }
#endif
`;
