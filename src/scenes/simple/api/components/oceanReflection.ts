// Rough sea seen from orbit. The source is a direction in the Earth scene,
// never the composited disc on the screen. The slope distribution broadens
// along the line of sight, with a soft shoulder for unresolved wave facets.
export const oceanReflectionGLSL = /* glsl */ `
  vec3 seaHalf(vec3 view, vec3 source) {
    vec3 h = source + view;
    return h * inversesqrt(max(dot(h, h), 1.e-6));
  }

  float seaMismatch(vec3 n, vec3 view, vec3 h, vec3 facet) {
    vec3 offset = h - facet;
    float across = dot(offset, cross(n, view));
    return dot(offset, offset) + 4.65 * across * across;
  }

  float seaGlitter(float mismatch, float sharpness) {
    // Smooth patches return more light close to the mirror normal and
    // less off-axis. Keep a broad, dim shoulder for rougher water.
    float core = 1. / (1. + mismatch * shininess * (2.05 * sharpness));
    float veil = 1. / (1. + mismatch * broadShiny * sharpness);
    return 1.21 * specStrength * sharpness * core * core + .58 * broadStrength * veil * veil;
  }

  vec3 oceanReflection(vec3 n, vec3 view, vec3 sun, float nv, float nl, float water, float shadow, float moonPath) {
    vec3 facet = n;
    float wind = 0.;
    float textureGain = 1.;
    #ifdef CLOUD_SAMPLES
      float moon = 0.;
      vec3 lunarHalf = vec3(0.);
      if (nl < 0. && water >= .001 && moonHaze.w * moonPath > .0001) {
        vec3 localMoon = localMoonRay(n);
        moon = moonPath * moonlightAt(n, localMoon) * (1. - smoothstep(-.18, 0., nl));
        if (moon > .0001) {
          // Taper the far tail of the lunar lobe before sampling waves.
          // Use the unperturbed normal for the envelope so the edge never
          // flickers with individual ripples. Daylight has its own sky fill.
          lunarHalf = seaHalf(view, localMoon);
          float distance2 = seaMismatch(n, view, lunarHalf, n);
          moon *= 1. - smoothstep(.14, .44, distance2);
        }
      }
      bool unlit = water < .001 || (nl <= -.09 && moon <= .0001);
      // Capture the footprint before diverging at the shore. On WebGL 2
      // neither land nor unlit water needs the wave atlas at all.
      // Short, slightly oblique crests break up the glint across its
      // width. Keep the longer pitch along the line of sight and let
      // the texture footprint merge ripples at the horizon.
      const mat2 ripples = mat2(64., -13., 14., 72.);
      const vec2 longWave = vec2(8., 4.);
      #if __VERSION__ >= 300
        vec2 dx = dFdx(vUv);
        vec2 dy = dFdy(vUv);
        if (unlit) return vec3(0.);
      #endif
      // Integer longitude repeats and whole turns of the motion clock
      // keep the slope pattern continuous at both seams.
      #if CLOUD_SAMPLES <= 2
        vec4 swell = vec4(0.);
      #elif __VERSION__ >= 300
        vec4 swell = textureGrad(cloudRelief, vUv * longWave,
          dx * longWave * 1.4142, dy * longWave * 1.4142) * 2. - 1.;
      #else
        vec4 swell = texture2D(cloudRelief, vUv * longWave, .5) * 2. - 1.;
      #endif
      vec2 uv = ripples * vUv + cloudField.z * vec2(7., -4.) + .012 * swell.gb;
      #if __VERSION__ >= 300
        vec4 chop = textureGrad(cloudRelief, uv, ripples * dx, ripples * dy) * 2. - 1.;
      #else
        // Implicit LOD on WebGL 1 needs neighbouring fragments as well.
        vec4 chop = texture2D(cloudRelief, uv) * 2. - 1.;
        if (unlit) return vec3(0.);
      #endif
      vec3 east = vEast / max(length(vEast), .05);
      vec2 slope = (.011 * swell.gb + .028 * chop.gb) * smoothstep(.03, .35, nv);
      facet = normalize(n + east * slope.x + cross(n, east) * slope.y);
      // Calm patches are silver inside the mirror path and dark outside it.
      // Modulate their lobe width, not the brightness of the whole ocean.
      wind = .63 * swell.r + .64 * chop.r;
      textureGain = clamp(1. + .87 * chop.b + .65 * chop.a, .31, 2.18);
    #else
      if (water < .001) return vec3(0.);
    #endif
    float sharpness = max(.36, 1.12 - wind);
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
        float solar = seaGlitter(seaMismatch(n, view, seaHalf(view, sun), facet), sharpness);
        solar *= textureGain * sunI * fresnel * 2.48 * shadow * shadow * smoothstep(0., .11, nl);
        vec3 tint = mix(vec3(1., .58, .32), lightColor, smoothstep(.01, .35, nl));
        color += tint * solar / (1. + 1.33 * solar);
      }
    }
    #ifdef CLOUD_SAMPLES
      if (moon > .0001) {
        float lunar = seaGlitter(seaMismatch(n, view, lunarHalf, facet), sharpness);
        // Calm facets near the mirror point hold narrow pearls of neutral
        // light. Let the rough, dim shoulders keep the blue of the night.
        // Resolve narrow breaks between crests using the existing filtered
        // slope sample. Subpixel ripples average back to unit gain.
        float crest = max(.18, 1.65 * textureGain - .65);
        lunar *= crest * (1.19 + fresnel) * (.82 + .24 * sharpness);
        float light = lunar / (1. + 1.02 * lunar);
        vec3 silver = mix(vec3(.56, .73, .96), vec3(1., .99, .97), smoothstep(.05, .65, light));
        color += silver * moon * light;
      }
    #endif
    return color * water;
  }
`;
