// Rough sea seen from orbit. The source is a direction in the Earth scene,
// never the composited disc on the screen. The slope distribution broadens
// along the line of sight, with a soft shoulder for unresolved wave facets.
export const oceanReflectionGLSL = /* glsl */ `
  float seaGlitter(vec3 n, vec3 view, vec3 source, vec3 facet, float sharpness) {
    vec3 h = source + view;
    h *= inversesqrt(max(dot(h, h), 1.e-6));
    vec3 offset = h - facet;
    float across = dot(offset, cross(n, view));
    float mismatch = dot(offset, offset) + 2.15 * across * across;
    float core = 1. / (1. + mismatch * shininess * sharpness);
    float veil = 1. / (1. + mismatch * broadShiny * sharpness);
    return specStrength * core * core + broadStrength * veil * veil;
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
      vec2 uv = mat2(59., -7., 12., 83.) * vUv + cloudField.z * vec2(7., -4.);
      vec4 chop = texture2D(cloudRelief, uv + .021 * swell.gb, -.25) * 2. - 1.;
      vec3 east = vEast / max(length(vEast), .05);
      vec2 slope = (.024 * swell.gb + .051 * chop.gb) * smoothstep(.03, .35, nv);
      facet = normalize(n + east * slope.x + cross(n, east) * slope.y);
      wind = swell.r;
      textureGain = clamp(1. + .58 * chop.b + .46 * chop.a - .24 * wind, .27, 1.85);
    #endif
    if (water < .001) return vec3(0.);
    float sharpness = .73 + .18 * wind;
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
        color += tint * solar / (1. + 1.59 * solar);
      }
    }
    #ifdef CLOUD_SAMPLES
      // Apparent phase and Earth's shadow are already in moonHaze.w.
      // Below the horizon of *this patch of ocean* there is no moon path.
      float moon = moonPath * moonlightAt(n) * (1. - smoothstep(-.18, 0., nl));
      if (moon > .0001) {
        float lunar = seaGlitter(n, view, moonHaze.xyz, facet, sharpness);
        lunar *= textureGain * (1.40 + fresnel);
        color += vec3(.63, .80, 1.) * moon * lunar / (1. + 2.06 * lunar);
      }
    #endif
    return color * water;
  }
`;
