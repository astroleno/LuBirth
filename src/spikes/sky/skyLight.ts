import type { Vec3 } from '../../astro/referenceFrames';

function smoothstep(low: number, high: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

/** Continuous display weights, driven by the Sun's geometric altitude in degrees. */
export function skyLight(sunAltitudeDeg: number) {
  const twilight = smoothstep(-18, -1, sunAltitudeDeg);
  // Diffuse daylight still fills the sky at sunset. Keep the star
  // visibility curve independent of this display exposure.
  const daylight = .72 * smoothstep(-6, 4, sunAltitudeDeg) + .28 * smoothstep(-6, 18, sunAltitudeDeg);
  return {
    starlight: smoothstep(0, 18, -sunAltitudeDeg),
    twilight,
    daylight,
    sunset: smoothstep(-10, 0, sunAltitudeDeg) * (1 - smoothstep(0, 15, sunAltitudeDeg)),
    moonScattering: Math.max(daylight, .88 * smoothstep(-6, -1, sunAltitudeDeg)),
  };
}

export type SkyLight = ReturnType<typeof skyLight>;

// A display weight for diffuse moonlight, independent of the portrait's position.
export function lunarExposure(illuminated: number, shadow?: { offset: Vec3; umbra: number } | null) {
  const exposed = shadow ? smoothstep(-1, 1, Math.hypot(...shadow.offset) - shadow.umbra) : 1;
  return illuminated * illuminated * exposed;
}

export function moonlitHaze(altitude: number, illuminated: number, shadow?: { offset: Vec3; umbra: number } | null) {
  return smoothstep(0, 23, altitude) * lunarExposure(illuminated, shadow);
}
export type SkyAtmosphere = { sunDirection: Vec3; apparentSunDirection: Vec3; moonDirection: Vec3; nightHaze: number; light: SkyLight; ground: boolean };

const NIGHT_GROUND: Vec3 = [2, 6, 12];
const DAY_GROUND: Vec3 = [55, 76, 97];

// Match the haze where the sky shader gives way to the transparent canvas.
export function skyGroundCss(daylight: number) {
  const rgb = NIGHT_GROUND.map((channel, index) => channel + (DAY_GROUND[index] - channel) * daylight);
  return `rgb(${rgb.join(' ')})`;
}

// Display-space colors shared by the background and the scattering in front of the Moon.
export const SKY_ATMOSPHERE_GLSL = `
  const float SKY_HAZE_WIDTH = .052336; // sin(3 degrees)

  vec3 skyAtmosphereColor(vec3 direction, vec3 sunDirection, vec3 apparentSunDirection, vec3 amounts, float ground) {
    vec3 groundColor = mix(vec3(${NIGHT_GROUND.join(', ')}), vec3(${DAY_GROUND.join(', ')}), amounts.y) / 255.;
    bool belowGround = ground > .5 && direction.y < 0.;
    vec3 night = vec3(.002, .005, .011);
    if (amounts.x <= 0.) return belowGround ? groundColor : night;
    vec3 ray = normalize(direction);
    float horizon = pow(1. - clamp(ray.y, 0., 1.), 1.10);
    vec3 twilight = mix(vec3(.040, .082, .182), vec3(.22, .29, .43), horizon);
    vec3 blueSky = mix(vec3(.19, .40, .70), vec3(.46, .64, .81), horizon);
    vec3 sky = mix(mix(night, twilight, amounts.x), blueSky, amounts.y);
    float sunward = max(0., dot(ray, sunDirection));
    float glow = sunward * sunward * sunward;
    // Wide forward scattering remains visible above the warm horizon.
    sky += vec3(.16, .145, .105) * glow * amounts.z * (1. - horizon);
    float warm = (1. - smoothstep(0., .48, ray.y)) * glow * glow * amounts.z;
    sky = mix(sky, vec3(.91, .59, .35), .78 * warm);

    float haze = 1. - smoothstep(0., SKY_HAZE_WIDTH, abs(ray.y));
    vec3 hazeColor = mix(vec3(.57, .63, .69), vec3(.82, .65, .49), amounts.z * sunward);
    sky = mix(sky, hazeColor, .13 * amounts.x * haze);

    // The halo follows the refracted solar disc. Only the solar mesh sets its angular diameter.
    float chordSquared = max(0., 2. * (1. - dot(ray, apparentSunDirection)));
    float halo = .40 * exp2(-7200. * chordSquared) + .22 * exp2(-350. * chordSquared);
    halo *= smoothstep(-.052336, .012, apparentSunDirection.y);
    vec3 haloColor = mix(vec3(.98, .79, .55), vec3(.91, .95, 1.), amounts.y);
    sky = mix(sky, haloColor, halo);

    if (belowGround) {
      float hazeWidth = SKY_HAZE_WIDTH * sqrt(amounts.x);
      return mix(groundColor, sky, smoothstep(-hazeWidth, 0., ray.y));
    }
    return mix(night, sky, smoothstep(-.35, 0., ray.y));
  }

  // Foreground air is visible in front of the Moon too. Do not include
  // the solar disc, stars or galaxy here: the opaque Moon hides those.
  vec3 skyForeground(vec3 direction, vec3 sun, vec3 apparentSun, vec3 skyAmounts,
                     float ground, vec4 moonDirection, float nightHaze) {
    vec3 skyRay = normalize(direction);
    bool belowGround = ground > .5 && skyRay.y < 0.;
    vec3 color = skyAtmosphereColor(skyRay, sun, apparentSun, skyAmounts, ground);
    if (ground > .5 && skyAmounts.x < 1.) {
      float low = 1. - smoothstep(0., .60, skyRay.y);
      float rim = 1. - smoothstep(0., .13, skyRay.y);
      vec3 air = vec3(.006,.016,.040) + low * vec3(.014,.037,.073) + rim * vec3(.020,.031,.045);
      air += nightHaze * (1. + low) * vec3(.022,.040,.062);
      if (moonDirection.w * nightHaze > 0. && !belowGround) {
        vec3 offset = skyRay - moonDirection.xyz;
        float angle2 = dot(offset, offset);
        float scatter = .15 / (1. + 5500. * angle2) + .044 / (1. + 92. * angle2);
        air += nightHaze * scatter * vec3(.88, .93, 1.);
      }
      color += air * (1. - skyAmounts.x) * smoothstep(-SKY_HAZE_WIDTH, 0., skyRay.y);
    }
    return color;
  }
`;
