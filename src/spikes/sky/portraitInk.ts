// Screen-space center and inverse radii of the enlarged portrait Moon.
// The physical sky has no such disk. Star directions and brightness are
// independent of the decorative ink in both views.
export type PortraitDisk = [number, number, number, number];

export const portraitInk = /* glsl */ `
  varying vec3 inkClip;
  uniform vec4 portraitDisk;
  float inkVisibility() {
    if (portraitDisk.z <= 0.) return 1.;
    vec2 ndc = inkClip.xy / inkClip.z;
    vec2 offset = (ndc - portraitDisk.xy) * portraitDisk.zw;
    float edge = max(abs(ndc.x), abs(ndc.y));
    return smoothstep(1.08, 1.83, length(offset)) * (1. - smoothstep(.77, 1., edge));
  }
`;
