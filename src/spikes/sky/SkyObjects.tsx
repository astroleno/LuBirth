import { useEffect, useLayoutEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { cultureGeometry, starDirection } from './skyModel';
import { applyFrame } from '../../astro/referenceFrames';
import type { SkyCulture, SkyFrame } from './skyModel';
import { createStarMaterial, starColor } from './starAppearance';
import type { StarAppearance } from './starAppearance';
import { skyCatalog as catalog } from './skyCatalog';
import { isMajorCulture } from './skyPresentation';
import type { SkyView } from './SkyRuntime';
import { MansionLines } from './MansionLines';
import { portraitInk, type PortraitDisk } from './portraitInk';

const vertex = `
  varying float altitude;
  varying vec3 sightLine;
  varying vec3 inkClip;
  void main() {
    altitude = position.y;
    sightLine = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position * 100.0, 1.0);
    inkClip = gl_Position.xyw;
  }
`;
const lineFragment = `
  precision highp float;
  varying float altitude;
  uniform float daylight;
  uniform float ground;
  varying vec3 sightLine;
  uniform vec4 earthDisk;
  uniform vec3 color;
  uniform float intensity;
  ${portraitInk}
  void main() {
    if (ground > .5 && altitude < 0.0) discard;
    // Clip per fragment so that even a long chord between two visible
    // stars cannot cut across the luminous atmospheric limb.
    float clearSky = smoothstep(.004, .043, earthDisk.w - dot(normalize(sightLine), earthDisk.xyz));
    gl_FragColor = vec4(color, clearSky * intensity * daylight * inkVisibility() * (ground > .5 ? smoothstep(0.0, .025, altitude) : 1.0));
  }
`;

// Static CPU arrays are shared read-only; each geometry owns its GPU attributes.
let starAttributes: { magnitude: Float32Array; tint: Float32Array } | undefined;

function catalogStarAttributes() {
  if (!starAttributes) {
    const magnitude = new Float32Array(catalog.stars.length);
    const tint = new Float32Array(catalog.stars.length * 3);
    catalog.stars.forEach((star, index) => {
      const color = starColor(star[5]);
      magnitude[index] = star[4];
      tint[index * 3] = color.r;
      tint[index * 3 + 1] = color.g;
      tint[index * 3 + 2] = color.b;
    });
    starAttributes = { magnitude, tint };
  }
  return starAttributes;
}

const noHighlightedStars = new Uint8Array(catalog.stars.length);

function starEmphasis(hipIndex: SkyFrame['hipIndex'], featured: SkyCulture[] = []) {
  const emphasis = featured.length ? new Uint8Array(catalog.stars.length) : noHighlightedStars;
  for (const item of featured) for (const hip of item.lines.flat()) {
    const index = typeof hip === 'number' ? hipIndex.get(hip) : undefined;
    if (index !== undefined) emphasis[index] = 255;
  }
  return emphasis;
}

export function createStarGeometry(frame: SkyFrame, featured: SkyCulture[] = []) {
  if (frame.positions.length !== catalog.stars.length * 3) throw new Error('Sky frame and star attributes must use the same catalog');
  const geometry = new THREE.BufferGeometry();
  const { magnitude, tint } = catalogStarAttributes();
  // Both projection frames rotate unit vectors. Allow Float32 rounding
  // and avoid rescanning every star for the renderer's transparent sort.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.000001);
  geometry.setAttribute('position', new THREE.BufferAttribute(frame.positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('magnitude', new THREE.BufferAttribute(magnitude, 1));
  geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  const emphasis = starEmphasis(frame.hipIndex, featured);
  geometry.setAttribute('emphasis', new THREE.BufferAttribute(emphasis, 1, true));
  return geometry;
}

function lineGeometry(items: SkyCulture[], frame: SkyFrame, selected = 'all') {
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(cultureGeometry(items, frame, selected), 3));
}

export function SkyObjects({ frame, magnitude, culture, items, lines, daylight, dpr, ground, chinese, appearance, view,
  earthDaylight, earthDisk, portraitDisk, highlighted, diagramVisibility = 0, lineOpacityScale = 1, lineColor = '#97b9da' }: {
  portraitDisk?: PortraitDisk;
  frame: SkyFrame; magnitude: number; culture: string; items: SkyCulture[]; lines: boolean; daylight: number; dpr: number; ground: boolean; chinese: boolean;
  appearance: StarAppearance;
  view: React.MutableRefObject<SkyView>;
  earthDaylight?: React.RefObject<number>;
  earthDisk?: THREE.Vector4;
  highlighted?: ReadonlySet<string>;
  lineOpacityScale?: number; diagramVisibility?: number;
  lineColor?: string;
}) {
  const { gl, invalidate } = useThree();
  const { brightness, colorStrength, glow } = appearance;
  useEffect(() => { invalidate(); }, [frame, magnitude, culture, items, lines, daylight, dpr, ground, chinese,
    brightness, colorStrength, glow, highlighted, diagramVisibility, lineOpacityScale, lineColor, invalidate]);
  const featured = useMemo(() => lines && highlighted ? items.filter(item => highlighted.has(item.id)) : undefined,
    [items, lines, highlighted]);
  // One set of GPU buffers per mounted sky. Epoch changes must not upload
  // magnitudes, tints or highlights. Rebind only after React commits the frame,
  // before the next draw, so an abandoned render cannot change the visible sky.
  const stars = useMemo(() => createStarGeometry(frame), []);
  useLayoutEffect(() => {
    const position = stars.getAttribute('position') as THREE.BufferAttribute;
    if (position.array === frame.positions) return;
    if (position.array.length !== frame.positions.length) throw new Error('Sky frame and star attributes must use the same catalog');
    position.array = frame.positions;
    position.needsUpdate = true;
  }, [stars, frame.positions]);
  useLayoutEffect(() => {
    const emphasis = stars.getAttribute('emphasis') as THREE.BufferAttribute;
    const values = starEmphasis(frame.hipIndex, featured);
    if (emphasis.array === values) return;
    emphasis.array = values;
    emphasis.needsUpdate = true;
  }, [stars, frame.hipIndex, featured]);
  const baseGeometries = useMemo(() => lines ? [
    lineGeometry(items.filter(item => !highlighted?.has(item.id) && isMajorCulture(item)), frame),
    lineGeometry(items.filter(item => !highlighted?.has(item.id) && !isMajorCulture(item)), frame),
  ] : null, [frame, items, lines, highlighted]);
  const selectedGeometry = useMemo(() => featured?.length ? lineGeometry(featured, frame)
    : lines && culture !== 'all' ? lineGeometry(items, frame, culture) : null, [frame, items, lines, culture, featured]);
  const material = useMemo(() => {
    const context = gl.getContext();
    return createStarMaterial(context.getParameter(context.ALIASED_POINT_SIZE_RANGE)[1]);
  }, [gl]);
  const lineMaterial = useMemo(() => new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: lineFragment,
    transparent: true, depthTest: false, depthWrite: false, uniforms: { daylight: { value: 1 }, ground: { value: 1 },
      earthDisk: { value: new THREE.Vector4(0, 0, 0, 1) },
      portraitDisk: { value: new THREE.Vector4(0, 0, 0, 0) }, intensity: { value: .3 }, color: { value: new THREE.Color() } } }), []);
  const minorMaterial = useMemo(() => lineMaterial.clone(), [lineMaterial]);
  const selectedMaterial = useMemo(() => lineMaterial.clone(), [lineMaterial]);
  useEffect(() => () => stars.dispose(), [stars]);
  useEffect(() => () => baseGeometries?.forEach(geometry => geometry.dispose()), [baseGeometries]);
  useEffect(() => () => selectedGeometry?.dispose(), [selectedGeometry]);
  useEffect(() => () => { material.dispose(); lineMaterial.dispose(); minorMaterial.dispose(); selectedMaterial.dispose(); }, [material, lineMaterial, minorMaterial, selectedMaterial]);
  const disk = earthDisk ?? material.uniforms.earthDisk.value;
  material.uniforms.earthDisk.value = disk;
  material.uniforms.limit.value = magnitude;
  material.uniforms.daylight.value = daylight;
  material.uniforms.diagramVisibility.value = diagramVisibility;
  material.uniforms.dpr.value = dpr;
  material.uniforms.ground.value = ground ? 1 : 0;
  material.uniforms.brightness.value = brightness;
  material.uniforms.colorStrength.value = colorStrength;
  material.uniforms.glow.value = glow;
  for (const line of [lineMaterial, minorMaterial, selectedMaterial]) {
    line.uniforms.earthDisk.value = disk;
    line.uniforms.daylight.value = daylight;
    line.uniforms.ground.value = ground ? 1 : 0;
    line.uniforms.color.value.set(lineColor);
    line.uniforms.portraitDisk.value.fromArray(portraitDisk ?? [0, 0, 0, 0]);
  }
  lineMaterial.uniforms.intensity.value = Math.min(1, (highlighted ? .10 : chinese ? .42 : .26) * lineOpacityScale);
  selectedMaterial.uniforms.intensity.value = .65;
  useFrame(() => {
    material.uniforms.earthDaylight.value = earthDaylight?.current ?? 0;
    minorMaterial.uniforms.intensity.value = Math.min(1, (highlighted ? .08 : .22) * lineOpacityScale)
      * (1 - THREE.MathUtils.smoothstep(view.current.fov, 35, 85));
  });
  return <>
    {/* Keep point-source cores above every illustration and line endpoint. */}
    <points name="skyStars" geometry={stars} material={material} frustumCulled={false} renderOrder={10} dispose={null}
      userData={{ frameKey: frame.key, projection: frame.projection,
        samples: [11767,32349,91262,69673,65474,30343].map(hip => {
          const index = frame.hipIndex.get(hip)!;
          return { hip, index, localDirection: applyFrame(frame.observer.eqjToSky, starDirection(catalog.stars[index], frame.years, frame.motion)) };
        }) }} />
    {baseGeometries && <>
      <lineSegments name="skyConstellationLines" geometry={baseGeometries[0]} material={lineMaterial} frustumCulled={false} dispose={null} />
      <lineSegments name="skyMinorConstellationLines" geometry={baseGeometries[1]} material={minorMaterial} frustumCulled={false} dispose={null} />
      {selectedGeometry && (featured?.length
        ? <MansionLines segments={selectedGeometry} ground={ground} visibility={Math.max(daylight, diagramVisibility)} />
        : <lineSegments geometry={selectedGeometry} material={selectedMaterial} frustumCulled={false} renderOrder={1} dispose={null} />)}
    </>}
  </>;
}


export function HorizonGuide({ twilight, subdued = false }: { twilight: number; subdued?: boolean }) {
  const material = useMemo(() => new THREE.LineBasicMaterial({ color: '#71899b', transparent: true, opacity: .42,
    depthTest: false, depthWrite: false }), []);
  const geometry = useMemo(() => {
    const vertices: number[] = [];
    for (let i = 0; i <= 144; i++) {
      const angle = i * Math.PI / 72;
      vertices.push(99 * Math.sin(angle), 0, -99 * Math.cos(angle));
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  // In an unmasked diagram the horizon may run through the figure's face.
  material.opacity = THREE.MathUtils.lerp(.42, .18, twilight) * (subdued ? .30 : 1);
  return <lineLoop geometry={geometry} material={material} frustumCulled={false} dispose={null} />;
}
