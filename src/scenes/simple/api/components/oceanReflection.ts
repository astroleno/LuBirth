// Rough sea seen from orbit. The source is a direction in the Earth scene,
// never the composited disc on the screen. The slope distribution broadens
// along the line of sight, with a soft shoulder for unresolved wave facets.
export const oceanReflectionGLSL = /* glsl */ `
  float seaGlitter(vec3 n, vec3 view, vec3 source, vec3 facet, float sharpness) {
    vec3 h = source + view;
    h *= inversesqrt(max(dot(h, h), 1.e-6));
    vec3 offset = h - facet;
    float across = dot(offset, cross(n, view));
    float mismatch = dot(offset, offset) + 4.65 * across * across;
    // Smooth patches return more light close to the mirror normal and
    // less off-axis. Keep a broad, dim shoulder for rougher water.
    float core = 1. / (1. + mismatch * shininess * (1.7 * sharpness));
    float veil = 1. / (1. + mismatch * broadShiny * sharpness);
    return specStrength * sharpness * core * core + .58 * broadStrength * veil * veil;
  }

  vec3 oceanReflection(vec3 n, vec3 view, vec3 sun, float nv, float nl, float water, float shadow, float moonPath) {
    vec3 facet = n;
    float wind = 0.;
    float textureGain = 1.;
    #ifdef CLOUD_SAMPLES
      // Reuse the mip-filtered slope atlas. Integer U repeats and whole
      // turns of the existing motion clock keep both seams continuous.
      #if CLOUD_SAMPLES <= 2
        vec4 swell = vec4(0.);
      #else
        vec4 swell = texture2D(cloudRelief, vUv * vec2(8., 4.), .5) * 2. - 1.;
      #endif
      // Shear the fine pattern off the geographic grid without opening the seam.
      vec2 uv = mat2(24., -2., 13., 64.) * vUv + cloudField.z * vec2(7., -4.);
      vec4 chop = texture2D(cloudRelief, uv + .012 * swell.gb, .16) * 2. - 1.;
    #endif
    // Keep the mip derivatives above this branch valid at coastlines.
    if (water < .001) return vec3(0.);
    #ifdef CLOUD_SAMPLES
      // Phase, eclipse and cloud transmission all precede the glossy work.
      // Night water away from a risen Moon can skip the facet calculation.
      float moon = moonPath * moonlightAt(n) * (1. - smoothstep(-.18, 0., nl));
      if (nl <= -.09 && moon <= .0001) return vec3(0.);
      vec3 east = vEast / max(length(vEast), .05);
      vec2 slope = (.009 * swell.gb + .024 * chop.gb) * smoothstep(.03, .35, nv);
      facet = normalize(n + east * slope.x + cross(n, east) * slope.y);
      wind = .7 * swell.r + .3 * chop.r;
      textureGain = clamp(1. + .58 * chop.b + .46 * chop.a - .24 * wind, .31, 1.83);
    #endif
    float sharpness = 1.06 - .57 * wind;
    float grazing = 1. - nv;
    float fresnel = specFresnelK > 0. ? .19 + .81 * pow(grazing, specFresnelK) : 1.;
    float horizon = .25 + .75 * grazing * grazing;
    vec3 color = vec3(0.);
    if (nl > -.09) {
      float daylight = smoothstep(-.09, .18, nl);
      float skySide = max(0., dot(reflect(-view, facet), sun));
      float proximity = skySide * skySide;
      // Blue skylight gives way to a narrow band of warm light at dusk.
      vec3 sky = mix(vec3(.115, .225, .35), vec3(.28, .47, .64), horizon);
      sky *= (.65 + .35 * proximity) * (.56 + .44 * max(nl, 0.));
      sky *= horizon * daylight * mix(.48, 1., shadow) * (1. + .40 * wind);
      float sunset = smoothstep(-.09, .025, nl) * (1. - smoothstep(.025, .35, nl));
      sky += vec3(.32, .145, .057) * sunset * proximity * horizon * shadow;
      color = sky;
      if (nl > 0.) {
        float solar = seaGlitter(n, view, sun, facet, sharpness);
        solar *= textureGain * sunI * fresnel * 2.48 * shadow * shadow * smoothstep(0., .11, nl);
        vec3 tint = mix(vec3(1., .58, .32), lightColor, smoothstep(.01, .35, nl));
        color += tint * solar / (1. + 1.33 * solar);
      }
    }
    #ifdef CLOUD_SAMPLES
      if (moon > .0001) {
        float lunar = seaGlitter(n, view, moonHaze.xyz, facet, sharpness);
        lunar *= textureGain * (1.19 + fresnel);
        color += vec3(.78, .89, 1.) * moon * lunar / (1. + 1.15 * lunar);
      }
    #endif
    return color * water;
  }
`;
